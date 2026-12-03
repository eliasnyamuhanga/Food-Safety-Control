"""Explainable risk indicators and anomaly detection.

This module is decision support, not a food-safety verdict. It analyses
temperature telemetry, device availability and alert frequency. It cannot
detect pathogens, toxins, chemicals or spoilage.
"""

from __future__ import annotations

import math
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any

import numpy as np
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Alert, Device, FoodItem, TemperatureReading

DISCLAIMER = (
    "Risk indicators are estimates from equipment telemetry and must be verified by a "
    "qualified person using approved food-safety procedures. This system does not detect "
    "bacteria, toxins, chemicals or spoilage and does not certify food as safe."
)

MODEL_INFO = {
    "name": "FSC Explainable Risk Engine",
    "version": "1.0",
    "methods": [
        "Threshold exceedance and approximate degree-hours",
        "Rolling z-score anomaly detection",
        "Isolation Forest anomaly detection for sufficient samples",
        "Linear temperature trend",
        "Recurring-alert frequency",
    ],
    "minimum_samples_for_isolation_forest": 20,
    "risk_levels": {
        "low": "0-24",
        "medium": "25-49",
        "high": "50-74",
        "critical": "75-100",
    },
    "validated_for_food_safety_decisions": False,
    "disclaimer": DISCLAIMER,
}


def _utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def _risk_level(score: float) -> str:
    if score >= 75:
        return "critical"
    if score >= 50:
        return "high"
    if score >= 25:
        return "medium"
    return "low"


def detect_reading_anomaly(
    previous_temperatures: list[float], new_temperature: float
) -> bool:
    """Lightweight online anomaly check used during ingestion."""
    if len(previous_temperatures) < 8:
        return False
    values = np.asarray(previous_temperatures[-30:], dtype=float)
    median = float(np.median(values))
    mad = float(np.median(np.abs(values - median)))
    scale = max(mad * 1.4826, 0.25)
    z_score = abs(new_temperature - median) / scale
    return z_score > 3.5 and abs(new_temperature - median) > 1.5


def _anomaly_indexes(temperatures: np.ndarray) -> set[int]:
    if len(temperatures) < 20:
        median = float(np.median(temperatures))
        mad = float(np.median(np.abs(temperatures - median)))
        scale = max(mad * 1.4826, 0.25)
        return {
            i
            for i, value in enumerate(temperatures)
            if abs(value - median) / scale > 3.5
        }
    try:
        from sklearn.ensemble import IsolationForest

        contamination = min(0.1, max(0.02, 3 / len(temperatures)))
        model = IsolationForest(
            n_estimators=120,
            contamination=contamination,
            random_state=42,
        )
        prediction = model.fit_predict(temperatures.reshape(-1, 1))
        return {i for i, value in enumerate(prediction) if value == -1}
    except Exception:
        median = float(np.median(temperatures))
        mad = float(np.median(np.abs(temperatures - median)))
        scale = max(mad * 1.4826, 0.25)
        return {
            i
            for i, value in enumerate(temperatures)
            if abs(value - median) / scale > 3.5
        }


def _degree_hours(
    timestamps: list[datetime],
    temperatures: list[float],
    lower: float | None,
    upper: float,
) -> tuple[float, float]:
    """Approximate high/low exposure. Intervals are capped at 2 hours to avoid
    over-weighting long telemetry gaps."""
    high = 0.0
    low = 0.0
    for index in range(1, len(timestamps)):
        start, end = timestamps[index - 1], timestamps[index]
        if end <= start:
            continue
        hours = min((end - start).total_seconds() / 3600, 2.0)
        midpoint = (temperatures[index - 1] + temperatures[index]) / 2
        if midpoint > upper:
            high += (midpoint - upper) * hours
        if lower is not None and midpoint < lower:
            low += (lower - midpoint) * hours
    return high, low


def _device_alert_count(db: Session, device_id: int, days: int = 30) -> int:
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    return int(
        db.scalar(
            select(func.count(Alert.id)).where(
                Alert.device_id == device_id,
                Alert.created_at >= cutoff,
            )
        )
        or 0
    )


def analyze_device_risk(
    db: Session,
    device: Device,
    hours: int = 168,
    alert_count: int | None = None,
) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(hours=hours)
    readings = db.scalars(
        select(TemperatureReading)
        .where(
            TemperatureReading.device_id == device.id,
            TemperatureReading.recorded_at >= cutoff,
        )
        .order_by(TemperatureReading.recorded_at.asc())
    ).all()

    last_seen = _utc(device.last_seen_at) or _utc(device.created_at)
    stale_minutes = int((now - last_seen).total_seconds() / 60) if last_seen else 0
    stale = stale_minutes > device.offline_after_minutes
    count = len(readings)
    factors: list[dict[str, Any]] = []
    recommendations: list[str] = []
    score = 3.0
    latest_temperature = readings[-1].temperature_c if readings else None
    latest_recorded = _utc(readings[-1].recorded_at) if readings else None
    mean_temperature = min_temperature = max_temperature = None
    exceedance_pct = 0.0
    high_degree_hours = low_degree_hours = 0.0
    anomaly_count = 0
    anomaly_rate = 0.0
    trend_per_hour: float | None = None
    recent_anomaly = False

    if alert_count is None:
        alert_count = _device_alert_count(db, device.id)

    if count == 0:
        score = 42 if stale else 30
        factors.append(
            {
                "code": "no_telemetry",
                "label": "No recent telemetry",
                "detail": "No readings were recorded in the analysis window.",
                "points": int(score),
            }
        )
        recommendations.extend(
            [
                "Check device power, network connection and sensor cabling.",
                "Measure storage temperature manually with a calibrated thermometer and follow the site SOP.",
            ]
        )
    else:
        timestamps = [_utc(row.recorded_at) or now for row in readings]
        temperatures = np.asarray([row.temperature_c for row in readings], dtype=float)
        mean_temperature = round(float(np.mean(temperatures)), 2)
        min_temperature = round(float(np.min(temperatures)), 2)
        max_temperature = round(float(np.max(temperatures)), 2)

        anomalies = _anomaly_indexes(temperatures)
        anomaly_count = len(anomalies)
        anomaly_rate = anomaly_count / count
        recent_anomaly = (count - 1) in anomalies

        high_degree_hours, low_degree_hours = _degree_hours(
            timestamps,
            [float(v) for v in temperatures],
            device.alert_min_c,
            device.alert_max_c,
        )
        exceedance_pct = round(
            float(np.mean(temperatures > device.alert_max_c)) * 100, 1
        )

        if float(np.max(temperatures)) > device.alert_max_c:
            excess = float(np.max(temperatures)) - device.alert_max_c
            points = min(30, 8 + excess * 5)
            score += points
            factors.append(
                {
                    "code": "temperature_high",
                    "label": "Temperature above configured maximum",
                    "detail": f"Peak {max_temperature} °C versus maximum {device.alert_max_c:.1f} °C.",
                    "points": round(points, 1),
                }
            )
        if (
            device.alert_min_c is not None
            and float(np.min(temperatures)) < device.alert_min_c
        ):
            deficit = device.alert_min_c - float(np.min(temperatures))
            points = min(20, 6 + deficit * 4)
            score += points
            factors.append(
                {
                    "code": "temperature_low",
                    "label": "Temperature below configured minimum",
                    "detail": f"Low {min_temperature} °C versus minimum {device.alert_min_c:.1f} °C.",
                    "points": round(points, 1),
                }
            )
        if exceedance_pct:
            points = min(20, exceedance_pct * 0.4)
            score += points
            factors.append(
                {
                    "code": "exposure_frequency",
                    "label": "Repeated out-of-range readings",
                    "detail": f"{exceedance_pct}% of readings exceeded the configured maximum.",
                    "points": round(points, 1),
                }
            )
        if high_degree_hours or low_degree_hours:
            points = min(15, math.log1p(high_degree_hours + low_degree_hours) * 4)
            score += points
            factors.append(
                {
                    "code": "degree_hours",
                    "label": "Estimated thermal exposure",
                    "detail": (
                        f"Approximately {high_degree_hours:.1f} high and "
                        f"{low_degree_hours:.1f} low degree-hours in the window."
                    ),
                    "points": round(points, 1),
                }
            )
        if anomaly_rate > 0:
            points = min(10, anomaly_rate * 100 * 0.8)
            score += points
            factors.append(
                {
                    "code": "anomaly",
                    "label": "Unusual temperature pattern",
                    "detail": f"{anomaly_count} of {count} readings were statistically unusual.",
                    "points": round(points, 1),
                }
            )

        recent_cutoff = now - timedelta(hours=24)
        recent_points = [
            (t, temp) for t, temp in zip(timestamps, temperatures) if t >= recent_cutoff
        ]
        if len(recent_points) >= 5:
            x = np.asarray(
                [
                    (t - recent_points[0][0]).total_seconds() / 3600
                    for t, _ in recent_points
                ],
                dtype=float,
            )
            y = np.asarray([temp for _, temp in recent_points], dtype=float)
            slope = float(np.polyfit(x, y, 1)[0])
            trend_per_hour = round(slope, 3)
            if slope > 0.08:
                points = min(8, slope * 30)
                score += points
                factors.append(
                    {
                        "code": "warming_trend",
                        "label": "Warming trend",
                        "detail": f"Recent trend is +{slope:.2f} °C per hour.",
                        "points": round(points, 1),
                    }
                )

    if stale:
        points = 25 if stale_minutes > device.offline_after_minutes * 2 else 12
        score += points
        factors.append(
            {
                "code": "stale_device",
                "label": "Monitoring gap",
                "detail": f"No reading for {stale_minutes} minutes; expected every {device.reading_interval_seconds}s.",
                "points": points,
            }
        )
        recommendations.extend(
            [
                "Restore power/network and confirm sensor connection.",
                "Perform and document a manual temperature check.",
            ]
        )

    if alert_count:
        points = min(10, alert_count * 2)
        score += points
        factors.append(
            {
                "code": "recurring_alerts",
                "label": "Repeated equipment alerts",
                "detail": f"{alert_count} alerts for this device in the last 30 days.",
                "points": points,
            }
        )
        if alert_count >= 3:
            recommendations.append(
                "Arrange preventive maintenance and review door seals, airflow and defrost cycles."
            )

    if exceedance_pct or high_degree_hours:
        recommendations.extend(
            [
                "Verify the reading with a calibrated thermometer and inspect product condition against the approved SOP.",
                "Check door seals, loading, airflow and compressor operation; move product to a verified cold store if needed.",
                "Record a corrective action and have the decision reviewed by a qualified food-safety lead.",
            ]
        )
    if anomaly_count and not recent_anomaly:
        recommendations.append(
            "Review defrost cycles, door openings and sensor placement before treating the pattern as equipment failure."
        )
    if trend_per_hour is not None and trend_per_hour > 0.08:
        recommendations.append("Investigate gradual warming across the recent window.")

    score = round(min(100.0, max(0.0, score)), 1)
    level = _risk_level(score)
    seen: set[str] = set()
    unique_recommendations = []
    for item in recommendations:
        if item not in seen:
            seen.add(item)
            unique_recommendations.append(item)

    return {
        "device_id": device.id,
        "device_code": device.device_code,
        "device_name": device.name,
        "location_name": device.location.name if device.location else None,
        "window_hours": hours,
        "generated_at": now.isoformat(),
        "latest_temperature_c": latest_temperature,
        "latest_recorded_at": latest_recorded.isoformat() if latest_recorded else None,
        "risk_score": score,
        "risk_level": level,
        "factors": sorted(factors, key=lambda item: item["points"], reverse=True),
        "recommendations": unique_recommendations[:5],
        "metrics": {
            "reading_count": count,
            "mean_temperature_c": mean_temperature,
            "min_temperature_c": min_temperature,
            "max_temperature_c": max_temperature,
            "exceedance_percent": exceedance_pct,
            "high_degree_hours": round(high_degree_hours, 2),
            "low_degree_hours": round(low_degree_hours, 2),
            "anomaly_count": anomaly_count,
            "anomaly_rate_percent": round(anomaly_rate * 100, 1),
            "trend_c_per_hour": trend_per_hour,
            "stale_minutes": stale_minutes,
            "alerts_last_30_days": alert_count,
        },
        "disclaimer": DISCLAIMER,
    }


def _trend(db: Session, organization_id: int | None, days: int) -> list[dict[str, Any]]:
    start = datetime.now(timezone.utc) - timedelta(days=days)
    query = select(TemperatureReading).where(TemperatureReading.recorded_at >= start)
    if organization_id is not None:
        query = query.where(TemperatureReading.organization_id == organization_id)
    rows = db.scalars(query.order_by(TemperatureReading.recorded_at.asc())).all()
    buckets: dict[str, list[float]] = defaultdict(list)
    for row in rows:
        recorded = _utc(row.recorded_at)
        if recorded:
            buckets[recorded.date().isoformat()].append(row.temperature_c)

    dates = [
        (datetime.now(timezone.utc).date() - timedelta(days=offset)).isoformat()
        for offset in range(days - 1, -1, -1)
    ]
    return [
        {
            "date": date,
            "average_c": round(sum(buckets[date]) / len(buckets[date]), 2)
            if buckets[date]
            else None,
            "min_c": round(min(buckets[date]), 2) if buckets[date] else None,
            "max_c": round(max(buckets[date]), 2) if buckets[date] else None,
            "reading_count": len(buckets[date]),
        }
        for date in dates
    ]


def build_overview(
    db: Session, organization_id: int | None, days: int = 7
) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    device_query = select(Device).where(Device.is_active.is_(True))
    if organization_id is not None:
        device_query = device_query.where(Device.organization_id == organization_id)
    devices = db.scalars(device_query.order_by(Device.name.asc())).all()

    risks = [
        analyze_device_risk(db, device, hours=min(days * 24, 24 * 30))
        for device in devices
    ]
    risks.sort(key=lambda item: item["risk_score"], reverse=True)
    distribution = Counter(item["risk_level"] for item in risks)
    overall_score = (
        round(sum(item["risk_score"] for item in risks) / len(risks), 1)
        if risks
        else 0.0
    )
    trend = _trend(db, organization_id, days)
    populated_trend = [
        item["average_c"] for item in trend if item["average_c"] is not None
    ]
    average_temperature = (
        round(sum(populated_trend) / len(populated_trend), 2)
        if populated_trend
        else None
    )

    reading_query = select(func.count(TemperatureReading.id)).where(
        TemperatureReading.recorded_at >= now - timedelta(days=days)
    )
    if organization_id is not None:
        reading_query = reading_query.where(
            TemperatureReading.organization_id == organization_id
        )
    reading_count = int(db.scalar(reading_query) or 0)

    alert_query = select(Alert).where(Alert.created_at >= now - timedelta(days=30))
    if organization_id is not None:
        alert_query = alert_query.where(Alert.organization_id == organization_id)
    alerts = db.scalars(alert_query).all()
    pattern_counts: Counter[tuple[str | None, str]] = Counter(
        (alert.device_id, alert.alert_type) for alert in alerts
    )
    device_map = {device.id: device for device in devices}
    failure_patterns = []
    for (device_id, alert_type), count in pattern_counts.most_common(8):
        device = device_map.get(device_id)
        failure_patterns.append(
            {
                "device_id": device_id,
                "device_name": device.name if device else "Unassigned",
                "alert_type": alert_type,
                "count": count,
                "indicator": "recurring" if count >= 3 else "isolated",
            }
        )

    food_query = select(FoodItem).where(FoodItem.status == "stored")
    if organization_id is not None:
        food_query = food_query.where(FoodItem.organization_id == organization_id)
    food_items = db.scalars(food_query).all()
    expiring = 0
    for item in food_items:
        expiry = _utc(item.expires_at)
        if expiry and (expiry - now).days <= 3:
            expiring += 1

    anomaly_rows = db.scalars(
        select(TemperatureReading)
        .where(
            TemperatureReading.is_anomaly.is_(True),
            TemperatureReading.recorded_at >= now - timedelta(days=days),
            *(
                [TemperatureReading.organization_id == organization_id]
                if organization_id is not None
                else []
            ),
        )
        .order_by(TemperatureReading.recorded_at.desc())
        .limit(10)
    ).all()

    recommendations = []
    for risk in risks:
        if risk["risk_level"] in ("high", "critical"):
            recommendations.append(
                f"{risk['device_name']}: {risk['recommendations'][0] if risk['recommendations'] else 'Investigate the monitoring gap.'}"
            )
    if not recommendations:
        recommendations.append(
            "Continue scheduled monitoring. No high-risk telemetry pattern was detected in this window; this is not proof of food safety."
        )

    return {
        "generated_at": now.isoformat(),
        "window_days": days,
        "organization_id": organization_id,
        "overall_risk_score": overall_score,
        "overall_risk_level": _risk_level(overall_score),
        "device_count": len(devices),
        "reading_count": reading_count,
        "average_temperature_c": average_temperature,
        "food_items_expiring": expiring,
        "risk_summary": {
            "low": distribution.get("low", 0),
            "medium": distribution.get("medium", 0),
            "high": distribution.get("high", 0),
            "critical": distribution.get("critical", 0),
        },
        "device_risks": risks,
        "trend": trend,
        "failure_patterns": failure_patterns,
        "recent_anomalies": [
            {
                "id": row.id,
                "device_id": row.device_id,
                "temperature_c": row.temperature_c,
                "recorded_at": (_utc(row.recorded_at) or now).isoformat(),
            }
            for row in anomaly_rows
        ],
        "recommendations": recommendations[:6],
        "disclaimer": DISCLAIMER,
        "model": MODEL_INFO,
    }
