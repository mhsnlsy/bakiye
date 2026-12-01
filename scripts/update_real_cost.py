#!/usr/bin/env python3
"""Daily TLREF opportunity-cost accrual ("reel maliyet") for every position.

Real cost per share = purchase cost compounded daily at the net TLREF rate
(gross TLREF x (1 - 17.5% stopaj) / 365), for every calendar day since the
purchase. Real P/L = market value - real cost.

Two ways to describe a position in data/positions.json:

* Legacy: ``qty`` / ``avgCost`` / ``realCost`` / ``realCostUpdatedAt``. The stored
  realCost is accrued day by day from ``realCostUpdatedAt``.
* Lots (preferred whenever shares were bought at different times): a ``lots`` list,
  each lot ``{"qty", "cost", "date"}``. A lot that predates lot tracking may carry
  ``"realCost"`` + ``"realCostDate"`` (its real cost per share at the start of that
  day) instead of relying on ``date``. ``qty``, ``avgCost``, ``realCost`` and the
  daily figures are then derived from the lots on every run (idempotent), so a new
  purchase accrues TLREF cost only from its own purchase date instead of inheriting
  the older shares' accumulated cost.

Accrual uses the TLREF rate published for each day (carried forward over weekends
and holidays), not today's rate for every past day.
"""
import json
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

POSITIONS = Path("data/positions.json")
TLREF = Path("data/tlref.json")
STOPAJ = 0.175
DAYS_PER_YEAR = 365

positions = json.loads(POSITIONS.read_text(encoding="utf-8"))
tlref = json.loads(TLREF.read_text(encoding="utf-8"))

today = datetime.now(ZoneInfo("Europe/Istanbul")).date()
latest_rate = float(tlref["grossAnnualRate"])

_history = sorted(
    (str(x["date"]), float(x["rate"]))
    for x in (tlref.get("historical") or [])
    if x.get("date") and x.get("rate") is not None
)


def rate_for_day(day):
    """Gross annual TLREF in force on ``day``; the latest published rate at or before
    it (weekends/holidays carry the previous rate), the first known rate for earlier
    days, and the latest rate if there is no history at all."""
    if not _history:
        return latest_rate
    key = day.isoformat()
    rate = _history[0][1]
    for row_date, row_rate in _history:
        if row_date > key:
            break
        rate = row_rate
    return rate


def accrue(value, start, end):
    """Compound ``value`` over the calendar days start .. end-1."""
    day = start
    while day < end:
        value *= 1 + rate_for_day(day) * (1 - STOPAJ) / DAYS_PER_YEAR
        day += timedelta(days=1)
    return value


def parse_day(text, fallback):
    try:
        return date.fromisoformat(str(text))
    except (TypeError, ValueError):
        return fallback


def update_from_lots(p):
    lots = p["lots"]
    total_qty = cost_total = real_total = daily_total = 0.0
    yesterday = today - timedelta(days=1)
    for lot in lots:
        qty = float(lot.get("qty") or 0)
        cost = float(lot.get("cost") or 0)
        if qty <= 0 or cost <= 0:
            raise SystemExit(f"{p.get('symbol')}: lot needs positive qty and cost: {lot}")
        if lot.get("realCost") is not None:
            base_value = float(lot["realCost"])
            base_day = parse_day(lot.get("realCostDate") or lot.get("date"), today)
        else:
            base_value = cost
            base_day = parse_day(lot.get("date"), today)
        real_now = accrue(base_value, base_day, today)
        real_prev = accrue(base_value, base_day, max(base_day, yesterday))
        total_qty += qty
        cost_total += qty * cost
        real_total += qty * real_now
        daily_total += qty * (real_now - real_prev)
    avg_cost = cost_total / total_qty
    real_cost = real_total / total_qty
    p["qty"] = int(total_qty) if float(total_qty).is_integer() else total_qty
    p["avgCost"] = avg_cost
    p["realCost"] = round(real_cost, 4)
    p["tlrefCostAdded"] = round(real_cost - avg_cost, 4)
    p["dailyTlrefCostAdded"] = round(daily_total / total_qty, 4)


def update_legacy(p):
    avg_cost = float(p.get("avgCost") or 0)
    previous_value = float(p.get("realCost") or avg_cost)
    last_date = parse_day(p.get("realCostUpdatedAt"), today)

    value = previous_value
    daily_added = float(p.get("dailyTlrefCostAdded") or 0) if last_date == today else 0.0

    if last_date < today:
        yesterday = today - timedelta(days=1)
        value_before_today = accrue(previous_value, last_date, yesterday)
        value = accrue(value_before_today, yesterday, today)
        # Backfill every missing day in the real cost, but keep the dashboard's
        # "daily increase" metric limited to the most recent calendar day.
        daily_added = value - value_before_today

    p["realCost"] = round(value, 4)
    p["tlrefCostAdded"] = round(value - avg_cost, 4)
    p["dailyTlrefCostAdded"] = round(daily_added, 4)


for p in positions:
    if p.get("lots"):
        update_from_lots(p)
    else:
        update_legacy(p)
    p["dailyTlrefCostUpdatedAt"] = today.isoformat()
    p["realCostUpdatedAt"] = today.isoformat()

POSITIONS.write_text(json.dumps(positions, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

total_daily = sum(float(p.get("dailyTlrefCostAdded", 0) or 0) * float(p.get("qty", 0) or 0) for p in positions)
total_cumulative = sum(float(p.get("tlrefCostAdded", 0) or 0) * float(p.get("qty", 0) or 0) for p in positions)
print(
    f"Real cost updated: {today.isoformat()} | TLREF gross {latest_rate*100:.4f}% | "
    f"net {latest_rate*(1-STOPAJ)*100:.4f}% | daily increase {total_daily:.2f} TL | "
    f"cumulative increase {total_cumulative:.2f} TL | {len(positions)} positions"
)
