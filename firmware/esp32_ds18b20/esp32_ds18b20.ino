/*
 * Food Safety Control - ESP32 + DS18B20 temperature probe firmware (v2.0.0)
 * ---------------------------------------------------------------------------
 * This firmware measures AIR / STORAGE temperature only. It cannot detect
 * bacteria, toxins, chemicals or spoilage and does not certify food as safe.
 *
 * Board:            ESP32 DevKit (or compatible)
 * Sensor:           DS18B20 on GPIO 4 (4.7k pull-up to 3.3V required)
 * Server:           Food Safety Control API, POST /api/ingest/reading
 *
 * Required libraries (Arduino Library Manager):
 *   - OneWire                by Paul Stoffregen
 *   - DallasTemperature      by Miles Burton
 *   - ArduinoJson            by Benoit Blanchon (v7)
 *
 * Behaviour:
 *   - Connects to Wi-Fi with reconnect + exponential backoff.
 *   - Syncs time over NTP so timestamps are trustworthy UTC ISO-8601.
 *   - Sends readings with X-Device-Key authentication.
 *   - On network/server failure, buffers readings in NVS (survives reboot)
 *     and flushes them in order using POST /api/ingest/batch.
 *   - De-duplicates by timestamp on the server, so retries are safe.
 *   - Uses HTTP timeouts and never blocks forever.
 *
 * SECURITY:
 *   - Do not commit real Wi-Fi passwords or device keys to source control.
 *   - Prefer HTTPS in production. Set USE_HTTPS true and provide a CA cert.
 *   - Rotate a leaked device key from the dashboard immediately.
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <Preferences.h>
#include <ArduinoJson.h>
#include <time.h>

// ===========================================================================
// 1. CONFIGURATION - change these values for your site
// ===========================================================================
#define WIFI_SSID       "YOUR_WIFI_NAME"
#define WIFI_PASSWORD   "YOUR_WIFI_PASSWORD"

// Base URL without a trailing slash. Use https:// in production.
#define SERVER_BASE_URL "http://192.168.1.10:8015"
#define USE_HTTPS       false

// Registered device code in Food Safety Control (must match exactly).
#define DEVICE_CODE     "FRIDGE-001"

// Device key shown once when the device is registered. Never publish it.
#define DEVICE_KEY      "demo-device-key-change-me"

// Hardware
#define ONE_WIRE_BUS    4
#define SENSOR_CODE     "temp-1"
#define FIRMWARE_VERSION "2.0.0"

// Sampling / connectivity tuning
const uint32_t READING_INTERVAL_MS = 60UL * 1000UL; // one reading per minute
const uint32_t WIFI_RETRY_MS       = 15UL * 1000UL;
const uint32_t HTTP_TIMEOUT_MS     = 8000;
const uint16_t MAX_BUFFERED        = 120;           // ~2 hours of offline data
const uint8_t  MAX_SEND_ATTEMPTS   = 3;

// Optional TLS certificate (PEM). Leave empty to skip verification ONLY in
// controlled pilots. Production deployments should pin the server CA.
static const char *ROOT_CA_CERT = R"EOF(
-----BEGIN CERTIFICATE-----
PASTE_YOUR_SERVER_OR_CA_CERTIFICATE_HERE
-----END CERTIFICATE-----
)EOF";

// NTP
const char *NTP_SERVER_1 = "pool.ntp.org";
const char *NTP_SERVER_2 = "time.google.com";
const long  GMT_OFFSET_S = 0;      // send UTC; display/localisation is server-side
const int   DST_OFFSET_S = 0;

// ===========================================================================
// 2. GLOBALS
// ===========================================================================
OneWire oneWire(ONE_WIRE_BUS);
DallasTemperature sensors(&oneWire);
DeviceAddress probeAddress;
bool probeFound = false;
Preferences prefs;

struct BufferedReading {
  char recordedAt[25];
  float temperatureC;
};

BufferedReading buffer[MAX_BUFFERED];
uint16_t bufferCount = 0;
uint32_t lastReadingAt = 0;
uint32_t wifiBackoffMs = 2000;

// ===========================================================================
// 3. HELPERS
// ===========================================================================
void logLine(const char *level, const String &message) {
  Serial.printf("[%lu] %s %s\n", (unsigned long)millis(), level, message.c_str());
}

bool timeIsReady() {
  return time(nullptr) > 1700000000; // after Nov 2023
}

String isoTimestampNow() {
  time_t now = time(nullptr);
  struct tm utc;
  gmtime_r(&now, &utc);
  char out[25];
  strftime(out, sizeof(out), "%Y-%m-%dT%H:%M:%SZ", &utc);
  return String(out);
}

void syncTime() {
  configTime(GMT_OFFSET_S, DST_OFFSET_S, NTP_SERVER_1, NTP_SERVER_2);
  logLine("INFO", "Waiting for NTP time...");
  uint32_t started = millis();
  while (!timeIsReady() && millis() - started < 20000) {
    delay(500);
  }
  if (timeIsReady()) {
    logLine("INFO", "Time synced: " + isoTimestampNow());
  } else {
    logLine("WARN", "NTP unavailable; timestamps will be unreliable until synced.");
  }
}

void connectWifi() {
  if (WiFi.status() == WL_CONNECTED) return;
  logLine("INFO", "Connecting to Wi-Fi: " + String(WIFI_SSID));
  WiFi.mode(WIFI_STA);
  WiFi.setHostname(("fsc-" + String(DEVICE_CODE)).c_str());
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  uint32_t started = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - started < 20000) {
    delay(500);
    Serial.print('.');
  }
  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    logLine("INFO", "Wi-Fi connected, IP " + WiFi.localIP().toString());
    wifiBackoffMs = 2000;
    syncTime();
  } else {
    logLine("WARN", "Wi-Fi connection failed; will retry with backoff.");
    delay(wifiBackoffMs);
    wifiBackoffMs = min<uint32_t>(wifiBackoffMs * 2, 60000);
  }
}

// ---------------------------------------------------------------------------
// NVS-backed offline buffer
// ---------------------------------------------------------------------------
void persistBuffer() {
  prefs.putUShort("count", bufferCount);
  prefs.putBytes("readings", buffer, sizeof(BufferedReading) * bufferCount);
}

void loadBuffer() {
  prefs.begin("fsc-buffer", false);
  uint16_t stored = prefs.getUShort("count", 0);
  if (stored > MAX_BUFFERED) stored = MAX_BUFFERED;
  size_t expected = sizeof(BufferedReading) * stored;
  size_t actual = prefs.getBytesLength("readings");
  if (stored > 0 && actual == expected) {
    prefs.getBytes("readings", buffer, expected);
    bufferCount = stored;
    logLine("INFO", "Restored " + String(bufferCount) + " buffered reading(s) from NVS.");
  } else {
    bufferCount = 0;
  }
  prefs.end();
}

void enqueueReading(const String &timestamp, float temperatureC) {
  if (bufferCount >= MAX_BUFFERED) {
    // Drop the oldest sample so the most recent evidence is retained.
    memmove(&buffer[0], &buffer[1], sizeof(BufferedReading) * (MAX_BUFFERED - 1));
    bufferCount = MAX_BUFFERED - 1;
  }
  BufferedReading &slot = buffer[bufferCount++];
  timestamp.toCharArray(slot.recordedAt, sizeof(slot.recordedAt));
  slot.temperatureC = temperatureC;
  persistBuffer();
}

void removeSentPrefix(uint16_t sent) {
  if (sent == 0) return;
  if (sent >= bufferCount) {
    bufferCount = 0;
  } else {
    memmove(&buffer[0], &buffer[sent], sizeof(BufferedReading) * (bufferCount - sent));
    bufferCount -= sent;
  }
  persistBuffer();
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------
bool beginHttp(HTTPClient &http, WiFiClient &plainClient, WiFiClientSecure &tlsClient) {
  String url = String(SERVER_BASE_URL);
  if (USE_HTTPS || url.startsWith("https://")) {
    if (strlen(ROOT_CA_CERT) < 64) {
      logLine("ERROR", "HTTPS enabled but ROOT_CA_CERT is not configured.");
      return false;
    }
    tlsClient.setCACert(ROOT_CA_CERT);
    if (!http.begin(tlsClient, url + "/api/ingest/reading")) return false;
  } else {
    if (!http.begin(plainClient, url + "/api/ingest/reading")) return false;
  }
  http.setConnectTimeout(HTTP_TIMEOUT_MS);
  http.setTimeout(HTTP_TIMEOUT_MS);
  http.setReuse(false);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Key", DEVICE_KEY);
  http.addHeader("X-Device-Code", DEVICE_CODE);
  return true;
}

bool postReading(const String &timestamp, float temperatureC) {
  if (WiFi.status() != WL_CONNECTED) return false;

  WiFiClient plainClient;
  WiFiClientSecure tlsClient;
  HTTPClient http;
  if (!beginHttp(http, plainClient, tlsClient)) {
    logLine("ERROR", "Could not start HTTP client.");
    return false;
  }

  String body = String("{\"device_code\":\"") + DEVICE_CODE +
                "\",\"sensor_code\":\"" + SENSOR_CODE +
                "\",\"temperature_c\":" + String(temperatureC, 2) +
                ",\"firmware_version\":\"" FIRMWARE_VERSION "\"";
  if (timestamp.length() > 0) {
    body += ",\"recorded_at\":\"" + timestamp + "\"";
  }
  body += "}";

  int status = http.POST(body);
  String response = http.getString();
  http.end();

  if (status == 200) {
    logLine("INFO", "Reading accepted: " + String(temperatureC, 2) + " C");
    return true;
  }
  logLine("WARN", "POST failed (" + String(status) + "): " + response.substring(0, 160));
  return false;
}

bool postBatch() {
  if (bufferCount == 0) return true;
  if (WiFi.status() != WL_CONNECTED) return false;

  WiFiClient plainClient;
  WiFiClientSecure tlsClient;
  HTTPClient http;

  String url = String(SERVER_BASE_URL) + "/api/ingest/batch";
  if (USE_HTTPS || url.startsWith("https://")) {
    if (strlen(ROOT_CA_CERT) < 64) return false;
    tlsClient.setCACert(ROOT_CA_CERT);
    if (!http.begin(tlsClient, url)) return false;
  } else {
    if (!http.begin(plainClient, url)) return false;
  }
  http.setConnectTimeout(HTTP_TIMEOUT_MS);
  http.setTimeout(HTTP_TIMEOUT_MS);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Key", DEVICE_KEY);
  http.addHeader("X-Device-Code", DEVICE_CODE);

  JsonDocument doc;
  JsonArray readings = doc["readings"].to<JsonArray>();
  for (uint16_t i = 0; i < bufferCount; i++) {
    JsonObject item = readings.add<JsonObject>();
    item["device_code"] = DEVICE_CODE;
    item["sensor_code"] = SENSOR_CODE;
    item["temperature_c"] = buffer[i].temperatureC;
    item["recorded_at"] = buffer[i].recordedAt;
    item["firmware_version"] = FIRMWARE_VERSION;
  }

  String body;
  serializeJson(doc, body);
  int status = http.POST(body);
  String response = http.getString();
  http.end();

  if (status == 200) {
    logLine("INFO", "Flushed " + String(bufferCount) + " buffered reading(s).");
    removeSentPrefix(bufferCount);
    return true;
  }
  logLine("WARN", "Batch flush failed (" + String(status) + "): " + response.substring(0, 160));
  return false;
}

// ---------------------------------------------------------------------------
// Sensor
// ---------------------------------------------------------------------------
void initSensor() {
  sensors.begin();
  int count = sensors.getDeviceCount();
  logLine("INFO", "DS18B20 devices found: " + String(count));
  if (count > 0 && sensors.getAddress(probeAddress, 0)) {
    probeFound = true;
    sensors.setResolution(probeAddress, 12);
    sensors.setWaitForConversion(true);
  } else {
    probeFound = false;
    logLine("ERROR", "No DS18B20 found. Check wiring and the 4.7k pull-up.");
  }
}

float readTemperature(bool &ok) {
  ok = false;
  if (!probeFound) return DEVICE_DISCONNECTED_C;
  sensors.requestTemperatures();
  float value = sensors.getTempC(probeAddress);
  if (value == DEVICE_DISCONNECTED_C || value < -55.0f || value > 125.0f) {
    return DEVICE_DISCONNECTED_C;
  }
  ok = true;
  return value;
}

// ===========================================================================
// 4. ARDUINO LIFECYCLE
// ===========================================================================
void setup() {
  Serial.begin(115200);
  delay(500);
  logLine("INFO", "Food Safety Control firmware " FIRMWARE_VERSION " booting");
  logLine("INFO", "Device: " DEVICE_CODE);

  loadBuffer();
  initSensor();

  WiFi.setAutoReconnect(true);
  WiFi.persistent(false);
  connectWifi(); // also syncs NTP on a successful connection

  // Flush anything captured before a reboot.
  if (bufferCount > 0) {
    postBatch();
  }
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    connectWifi();
    delay(1000);
    return;
  }

  if (!timeIsReady()) {
    syncTime();
  }

  uint32_t now = millis();
  if (lastReadingAt != 0 && now - lastReadingAt < READING_INTERVAL_MS) {
    delay(1000);
    return;
  }
  lastReadingAt = now;

  bool ok = false;
  float temperature = readTemperature(ok);
  if (!ok) {
    logLine("ERROR", "Sensor read failed; no reading submitted.");
    delay(5000);
    return;
  }

  String timestamp = timeIsReady() ? isoTimestampNow() : String("");

  bool sent = false;
  for (uint8_t attempt = 1; attempt <= MAX_SEND_ATTEMPTS && !sent; attempt++) {
    sent = postReading(timestamp, temperature);
    if (!sent) {
      logLine("WARN", "Send attempt " + String(attempt) + " failed.");
      delay(1000 * attempt);
      if (WiFi.status() != WL_CONNECTED) connectWifi();
    }
  }

  if (!sent) {
    if (timestamp.length() == 0) {
      logLine("ERROR", "Cannot buffer reading without a valid timestamp.");
    } else {
      enqueueReading(timestamp, temperature);
      logLine("WARN", "Reading buffered offline (" + String(bufferCount) + "/" + String(MAX_BUFFERED) + ").");
    }
  } else if (bufferCount > 0) {
    postBatch();
  }

  // Small delay so the watchdog and Wi-Fi stack stay responsive.
  delay(50);
}
