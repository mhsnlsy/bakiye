#!/usr/bin/env python3
"""Record the daily portfolio snapshot from the Worker’s unified valuation."""
import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

DASHBOARD_FILE = Path("/tmp/dashboard.json")
HISTORY_FILE = Path("/tmp/history.json")
RETENTION_DAYS = 700
ISTANBUL = ZoneInfo("Europe/Istanbul")
SNAPSHOT_CUTOFF = timedelta(hours=18, minutes=40)


def snapshot_date(now_utc):
    """Day key of the 18:40 Istanbul snapshot.

    GitHub's scheduled runs are often hours late (sometimes after midnight), so the
    calendar date of the run time cannot be used. A run belongs to the day whose
    18:40 mark most recently passed: 18:45 same day -> that day, 01:40 next day ->
    the previous day.
    """
    return (now_utc.astimezone(ISTANBUL) - SNAPSHOT_CUTOFF).date()


def main():
    dashboard = json.loads(DASHBOARD_FILE.read_text(encoding="utf-8"))
    summary = dashboard.get("summary") or {}
    positions = dashboard.get("positions") or []
    quotes = dashboard.get("quotes") or {}
    tlref = dashboard.get("tlref") or {}

    now = datetime.now(timezone.utc)
    today = snapshot_date(now)
    today_key = today.isoformat()

    # The first COMPLETE snapshot of a day locks it: late retries must not overwrite it, but a day
    # recorded with fallback prices (e.g. Mynet was down at 18:40) is replaced by a complete one.
    existing_history = dashboard.get("history") or {}
    existing_today = next(
        (row for row in (existing_history.get("snapshots") or []) if row.get("date") == today_key), None
    )
    new_is_complete = bool(summary.get("complete", True)) and not (summary.get("purchasePriceFallbackSymbols") or [])
    if existing_today and not os.environ.get("SNAPSHOT_FORCE"):
        existing_complete = existing_today.get("valuationComplete", True) and not existing_today.get("purchasePriceFallbackSymbols")
        if existing_complete or not new_is_complete:
            HISTORY_FILE.write_text(json.dumps(existing_history, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            print(f"18:40 snapshot already exists for {today_key}; keeping the first one.")
            return
        print(f"Replacing incomplete snapshot of {today_key} with a complete one.")

    if not positions:
        raise SystemExit("Snapshot refused: unified dashboard has no positions.")
    if not summary:
        raise SystemExit("Snapshot refused: unified dashboard summary is missing.")

    missing = summary.get("missingPriceSymbols") or []
    if missing:
        raise SystemExit("Snapshot refused; missing prices: " + ", ".join(missing))

    components = {
        key: round(float(summary.get(key) or 0), 2)
        for key in ("stocks", "funds", "try", "bnc", "cashFx", "bankFx", "gold", "receivable")
    }
    total = round(sum(components.values()), 2)
    reported_total = round(float(summary.get("total") or 0), 2)
    if abs(total - reported_total) >= 0.01:
        raise SystemExit(
            f"Snapshot refused: component sum {total:.2f} differs from dashboard total {reported_total:.2f}."
        )

    fallback = summary.get("fallbackPriceSymbols") or []
    purchase_fallback = summary.get("purchasePriceFallbackSymbols") or []
    stale = summary.get("stalePriceSymbols") or []
    if fallback:
        print(
            "WARNING: closing archive fallback used for "
            + ", ".join(fallback)
            + " (archive date "
            + str(summary.get("fallbackPriceDate") or "unknown")
            + ")."
        )
    if purchase_fallback:
        print(
            "WARNING: purchase-cost fallback used for "
            + ", ".join(purchase_fallback)
            + "; these are not live market prices."
        )
    if stale:
        print(
            "WARNING: stale cached prices used for "
            + ", ".join(stale)
            + "; these are not current quotes."
        )

    snapshot = {
        "date": today_key,
        "capturedAt": now.astimezone(ISTANBUL).isoformat(timespec="seconds"),
        "capturedBy": "github-fallback",
        "snapshotTime": "18:40 Europe/Istanbul",
        **components,
        "total": reported_total,
        "realCostTotal": round(float(summary.get("realCostTotal") or 0), 2),
        "nominalCostTotal": round(float(summary.get("nominalCostTotal") or 0), 2),
        "tlrefCostAdded": (
            round(float(summary["tlrefDailyCostAdded"]), 2)
            if summary.get("dailyTlrefComplete") and summary.get("tlrefDailyCostAdded") is not None
            else None
        ),
        "tlrefDailyCostAdded": (
            round(float(summary["tlrefDailyCostAdded"]), 2)
            if summary.get("dailyTlrefComplete") and summary.get("tlrefDailyCostAdded") is not None
            else None
        ),
        "tlrefDailyCostAvailable": bool(summary.get("dailyTlrefComplete")),
        "tlrefCumulativeCostAdded": round(float(summary.get("tlrefCumulativeCostAdded") or 0), 2),
        "tlrefAsOf": tlref.get("asOf"),
        "tlrefGrossAnnualRate": tlref.get("grossAnnualRate"),
        "tlrefNetAnnualRate": tlref.get("netAnnualRate"),
        "quoteLastRefresh": quotes.get("lastRefresh"),
        "quoteSource": quotes.get("source") or "OYAK Yatırım",
        "valuationComplete": bool(summary.get("complete", True)),
        "fallbackPriceSymbols": fallback,
        "purchasePriceFallbackSymbols": purchase_fallback,
        "stalePriceSymbols": stale,
        "fallbackPriceDate": summary.get("fallbackPriceDate"),
    }

    history = dashboard.get("history") or {
        "version": 1,
        "frequency": "daily",
        "startDate": today_key,
        "retentionDays": RETENTION_DAYS,
        "snapshots": [],
        "weeklySnapshots": [],
    }
    snapshots = [row for row in (history.get("snapshots") or []) if row.get("date") != today_key]
    snapshots.append(snapshot)
    snapshots.sort(key=lambda row: row.get("date", ""))

    cutoff = today - timedelta(days=RETENTION_DAYS - 1)
    snapshots = [
        row for row in snapshots
        if datetime.fromisoformat(row["date"]).date() >= cutoff
    ][-RETENTION_DAYS:]

    history["version"] = 1
    history["frequency"] = "daily"
    history["retentionDays"] = RETENTION_DAYS
    history["snapshots"] = snapshots
    history["startDate"] = snapshots[0]["date"] if snapshots else today_key
    history["updatedAt"] = now.isoformat(timespec="seconds")

    if today.weekday() == 6:
        weekly = [row for row in (history.get("weeklySnapshots") or []) if row.get("date") != today_key]
        weekly.append(snapshot)
        weekly.sort(key=lambda row: row.get("date", ""))
        history["weeklySnapshots"] = weekly[-RETENTION_DAYS:]

    HISTORY_FILE.write_text(json.dumps(history, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(
        f"Unified 18:40 snapshot saved: {today_key}; total={reported_total:.2f}; "
        f"stocks={components['stocks']:.2f}; funds={components['funds']:.2f}; "
        f"positions={len(positions)}; snapshots={len(snapshots)}"
    )


if __name__ == "__main__":
    main()
