#!/usr/bin/env python3
import json
import time
import urllib.request

API = "https://bakiye.muhsin-ulusoy.workers.dev/api/quotes"

def fetch(force=False):
    url = API + "?snapshot=" + str(int(time.time())) + ("&force=1" if force else "")
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "BakiyeSnapshot/1.0",
            "Accept": "application/json",
            "Cache-Control": "no-cache",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))

ALTINS1_PROVIDERS = {"Midas", "Midas Reader", "Midas Piyasa Listesi", "Mynet Finans", "Paratic", "Döviz.com"}

def altins1_is_live(q):
    status = (q.get("quoteStatusBySymbol") or {}).get("ALTINS1") or {}
    price = (q.get("quotes") or {}).get("ALTINS1")
    return (
        isinstance(price, (int, float))
        and price > 0
        and status.get("status") == "fresh"
        and status.get("provider") in ALTINS1_PROVIDERS
        and bool(status.get("sourceUrl"))
    )


def main():
    q = fetch()
    # ALTINS1 must be a live Midas price, never the purchase-cost fallback: force the Worker
    # to re-query Midas (it has several routes) and wait between attempts.
    for attempt in range(1, 7):
        if altins1_is_live(q):
            break
        print(f"ALTINS1 live quote not ready (attempt {attempt}/6); retrying all configured providers...")
        time.sleep(15)
        try:
            q = fetch(force=True)
        except Exception as exc:  # network blip: keep the previous payload and retry
            print("Refresh attempt failed:", exc)
    prices = q.get("quotes", {})
    required = ["TAVHL", "KARSN", "THYAO", "CGCAM", "SISE", "ZPLIB.F", "ALTINS1"]
    missing = [s for s in required if not isinstance(prices.get(s), (int, float)) or prices[s] <= 0]
    if missing:
        raise SystemExit("Live quote API missing: " + ",".join(missing))

    altins1_status = (q.get("quoteStatusBySymbol") or {}).get("ALTINS1") or {}
    altins1_price = prices.get("ALTINS1")
    altins1_live = (
        isinstance(altins1_price, (int, float))
        and altins1_price > 0
        and altins1_status.get("status") == "fresh"
        and altins1_status.get("provider") in ALTINS1_PROVIDERS and bool(altins1_status.get("sourceUrl"))
    )
    if not altins1_live:
        raise SystemExit("ALTINS1 live market quote unavailable from all configured providers; refusing to archive a purchase-cost fallback.")

    gold = q.get("goldGramTRY")
    if not isinstance(gold, (int, float)) or gold <= 0:
        raise SystemExit("Live Doviz.com gram-gold price missing")

    fx = q.get("fx", {})
    missing_fx = [c for c in ["USDTRY", "EURTRY", "GBPTRY"] if not isinstance(fx.get(c), (int, float)) or fx[c] <= 0]
    if missing_fx:
        raise SystemExit("Live FX missing: " + ",".join(missing_fx))

    with open("/tmp/quotes.json", "w", encoding="utf-8") as f:
        json.dump(q, f, ensure_ascii=False, indent=2)

    print("Live quotes loaded from Worker API")
    print("Stocks:", {s: prices[s] for s in required})
    print("Gold:", gold)
    print("FX:", {c: fx[c] for c in ["USDTRY", "EURTRY", "GBPTRY"]})
    print("lastRefresh:", q.get("lastRefresh"))
    print("goldPriceFetchedAt:", q.get("goldPriceFetchedAt"))

if __name__ == "__main__":
    main()
