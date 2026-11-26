import json
import os
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

ARCHIVE="/tmp/stock-closing-history.json"
SYMBOLS=["TAVHL","KARSN","THYAO","CGCAM","SISE","ZPLIB.F"]
ISTANBUL=ZoneInfo("Europe/Istanbul")
CUTOFF=timedelta(hours=18, minutes=40)
ALTINS1_PROVIDERS={"Midas", "Midas Reader", "Midas Piyasa Listesi", "Mynet Finans", "Paratic", "Döviz.com"}

def main():
    with open("/tmp/quotes.json", encoding="utf-8") as f:
        q=json.load(f)

    prices=q.get("quotes", {})
    missing=[s for s in SYMBOLS if not isinstance(prices.get(s), (int,float)) or prices[s] <= 0]
    if missing:
        raise SystemExit("Missing closing prices: "+",".join(missing))

    now=datetime.now(timezone.utc)
    # GitHub schedules can run hours late (even after midnight): key the entry by the
    # day whose 18:40 Istanbul mark most recently passed, not by the run's UTC date.
    date=(now.astimezone(ISTANBUL)-CUTOFF).date().isoformat()
    entry={
        "date":date,
        "capturedAt":now.isoformat().replace("+00:00","Z"),
        "capturedBy":"github-fallback",
        "source":q.get("source","OYAK Yatırım"),
        "sourceUrl":q.get("sourceUrl",""),
        "stockSourceUrls":q.get("stockSourceUrls",{}),
        "altins1Provider":(q.get("quoteStatusBySymbol") or {}).get("ALTINS1",{}).get("provider"),
        "altins1SourceUrl":(q.get("quoteStatusBySymbol") or {}).get("ALTINS1",{}).get("sourceUrl"),
        "prices":{**{s:float(prices[s]) for s in SYMBOLS},"ALTINS1":float(prices["ALTINS1"]) if isinstance(prices.get("ALTINS1"),(int,float)) and prices["ALTINS1"]>0 and (q.get("quoteStatusBySymbol") or {}).get("ALTINS1",{}).get("status")=="fresh" and (q.get("quoteStatusBySymbol") or {}).get("ALTINS1",{}).get("provider") in ALTINS1_PROVIDERS and bool((q.get("quoteStatusBySymbol") or {}).get("ALTINS1",{}).get("sourceUrl")) else None}
    }

    try:
        with open(ARCHIVE, encoding="utf-8") as f:
            archive=json.load(f)
    except FileNotFoundError:
        archive={"version":1,"retentionDays":30,"updatedAt":None,"entries":[]}

    existing_entry = next((e for e in archive.get("entries",[]) if e.get("date") == date), None)
    # A day archived without a live ALTINS1 price may be completed by a later run.
    upgrade = bool(existing_entry) and existing_entry.get("prices",{}).get("ALTINS1") is None and entry["prices"].get("ALTINS1") is not None
    if existing_entry and not upgrade and not os.environ.get("SNAPSHOT_FORCE"):
        # First successful run of a day locks it; late retries keep the archive as is.
        with open(ARCHIVE,"w",encoding="utf-8") as f:
            json.dump(archive,f,ensure_ascii=False,indent=2)
        print("Closing archive already has", date, "- keeping the first entry.")
        return

    entries=[e for e in archive.get("entries",[]) if e.get("date") != date]
    entries.append(entry)
    entries.sort(key=lambda e:e.get("date",""))
    entries=entries[-30:]

    archive={"version":1,"retentionDays":30,"updatedAt":now.isoformat().replace("+00:00","Z"),"entries":entries}
    with open(ARCHIVE,"w",encoding="utf-8") as f:
        json.dump(archive,f,ensure_ascii=False,indent=2)

    print("Archived:", date)
    print("Prices:", entry["prices"])
    print("Archive entries:", len(entries))

if __name__=="__main__":
    main()
