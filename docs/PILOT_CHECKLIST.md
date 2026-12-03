# Supervised pilot checklist

Use this before exposing the system to real food operations. A pilot is a
controlled evaluation of temperature monitoring and record-keeping, **not** a
food-safety certification.

## 1. Governance

- [ ] Site manager and a qualified food-safety/environmental-health professional
      approve the pilot in writing.
- [ ] The applicable storage SOP, critical limits and corrective actions are
      documented and reviewed against local regulations.
- [ ] Roles and responsibilities are assigned: owner, inspector, staff, and a
      technical contact for devices/network.
- [ ] Data-retention, privacy and access rules are agreed.
- [ ] A stop/pause procedure exists if readings, alerts or staff workflows fail.

## 2. Scientific and operational limits

- [ ] Everyone understands that the system measures **air/storage temperature
      only** and cannot detect bacteria, toxins, chemicals, spoilage or
      pathogens.
- [ ] The dashboard risk score is treated as an indicator, never as proof that
      food is safe or unsafe.
- [ ] Alert thresholds are set per product/process, not copied blindly.
- [ ] Staff know that smell, taste and appearance are not reliable pathogen
      tests, and never taste suspect food.
- [ ] Product disposition follows the approved SOP and qualified judgement.
- [ ] Sensor readings are verified against a calibrated reference thermometer.

## 3. Hardware and installation

- [ ] Sensor model, probe placement and cable routing are documented per unit.
- [ ] Probe is placed to measure representative storage air/product temperature,
      away from doors, fans, defrost cycles and direct product contact where
      inappropriate.
- [ ] DS18B20 pull-up resistor (4.7k) and power are correct.
- [ ] ESP32 has stable power, Wi-Fi coverage and a protected enclosure.
- [ ] Device codes are unique and match the registered device exactly.
- [ ] Each device has its own key; the demo bootstrap key is not used.
- [ ] HTTPS with a pinned CA is configured for any network beyond a trusted lab.
- [ ] Offline buffering and reboot recovery have been tested.
- [ ] Clock/NTP behaviour and timezone assumptions are verified.

## 4. Software and security

- [ ] Production `.env` has strong unique secrets and `SEED_DEMO_DATA=false`.
- [ ] Demo accounts are removed or disabled.
- [ ] HTTPS, HSTS, firewall and reverse proxy are configured.
- [ ] PostgreSQL is not published to untrusted networks.
- [ ] Backups run and a restore has been tested.
- [ ] Audit logs are enabled, retained and monitored.
- [ ] Device key rotation procedure is documented.
- [ ] Rate limits suit expected traffic.
- [ ] All tests pass and the frontend production build succeeds.

## 5. People and process

- [ ] Staff are trained on login, alert acknowledgement, corrective actions and
      escalation.
- [ ] Inspectors are trained on checklists, findings and verification.
- [ ] A daily routine covers device health, stale devices, expiring stock and
      open actions.
- [ ] A weekly review covers trends, repeated excursions and overdue actions.
- [ ] Paper/manual fallback is defined for network or platform outages.
- [ ] Contact and escalation paths are posted.

## 6. Validation before go-live

- [ ] At least 48–72 hours of pilot telemetry collected with no unexplained gaps.
- [ ] Known excursions (for example door open, power loss) produce expected
      alerts and can be resolved with notes.
- [ ] Expiry and inspection workflows create the expected corrective actions.
- [ ] CSV exports open correctly and match the on-screen data.
- [ ] Role boundaries verified with real accounts (staff cannot administer).
- [ ] Restore-from-backup and key-rotation drills completed.
- [ ] Users confirm the English/Kiswahili labels they need.
- [ ] Go/no-go review signed by the site manager and food-safety professional.

## 7. During the pilot

- [ ] Review devices and alerts at least daily.
- [ ] Record outages, door events, defrost cycles and power failures.
- [ ] Document every corrective action and verification.
- [ ] Capture false alarms, missed alarms and usability issues.
- [ ] Do not expand scope or claim certification without formal approval.

## 8. Exit criteria

- [ ] Agreed success metrics met (uptime, alert quality, response time, data
      completeness).
- [ ] Open defects triaged; critical defects fixed or accepted with a workaround.
- [ ] Data retained or deleted per the agreed policy.
- [ ] Final report shared with stakeholders, including limitations.
- [ ] Decision recorded: stop, extend pilot, or move to supported operations.
