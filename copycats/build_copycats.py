#!/usr/bin/env python3
"""Copycat dollars on Solana: tokens that trade under a dollar stablecoin's symbol but are not it.

Reads only public, keyless CoinGecko endpoints (GeckoTerminal onchain search + CoinGecko contract
lookup) and writes copycats.json next to this file. Python standard library only.
A number that cannot be worked out is written as null, never guessed.
"""
import json, os, sys, time, urllib.error, urllib.parse, urllib.request
from datetime import datetime, timezone

GT = "https://api.geckoterminal.com/api/v2"
CG = "https://api.coingecko.com/api/v3"
NETWORK = "solana"
MAX_PAGES = 10          # the public search stops serving pages after this
PAUSE = 2.3             # seconds between calls: the keyless limit is about 30 a minute
# The real mints, as published by each issuer and confirmed below through CoinGecko's contract lookup.
REAL = {
    "USDC": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    "USDT": "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
    "PYUSD": "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo",
    "USDS": "USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA",
    "USDG": "2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH",
}

def now():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

def get(url):
    """Returns (json or None, http status or None). Retries once on a rate limit."""
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"accept": "application/json", "user-agent": "savers-dollar/1"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r), r.status
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < 2:
                time.sleep(30)
                continue
            return None, e.code
        except Exception:
            if attempt < 2:
                time.sleep(5)
                continue
            return None, None
        finally:
            time.sleep(PAUSE)
    return None, None

def num(x):
    try:
        v = float(x)
        return v if v == v else None
    except (TypeError, ValueError):
        return None

def symbol_entry(symbol, real_mint):
    sources, copies, pages_read, hit_page_limit = [], {}, 0, False
    for page in range(1, MAX_PAGES + 1):
        url = f"{GT}/search/pools?query={urllib.parse.quote(symbol)}&network={NETWORK}&include=base_token,quote_token&page={page}"
        data, status = get(url)
        sources.append({"url": url, "read_at": now(), "status": status})
        if not data or not data.get("data"):
            break
        pages_read += 1
        tokens = {t["id"]: t["attributes"] for t in data.get("included", []) if t.get("type") == "token"}
        for pool in data["data"]:
            a = pool["attributes"]
            for side in ("base_token", "quote_token"):
                tid = pool["relationships"][side]["data"]["id"]
                tok = tokens.get(tid)
                if not tok or (tok.get("symbol") or "").strip().upper() != symbol:
                    continue
                mint = tok["address"]
                if mint == real_mint:
                    continue
                c = copies.setdefault(mint, {"mint": mint, "name": tok.get("name"), "liquidity_usd": None, "pool_created_at": None, "pools": 0})
                c["pools"] += 1
                liq = num(a.get("reserve_in_usd"))
                if liq is not None:
                    c["liquidity_usd"] = (c["liquidity_usd"] or 0.0) + liq
                created = a.get("pool_created_at")
                if created and (c["pool_created_at"] is None or created < c["pool_created_at"]):
                    c["pool_created_at"] = created
        if page == MAX_PAGES:
            hit_page_limit = True
    cg_url = f"{CG}/coins/{NETWORK}/contract/{real_mint}"
    cg, status = get(cg_url)
    sources.append({"url": cg_url, "read_at": now(), "status": status})
    real = {"mint": real_mint, "name": (cg or {}).get("name"), "coingecko_id": (cg or {}).get("id")}
    if pages_read == 0:
        return {"symbol": symbol, "real": real, "copies_count": None, "copies_with_liquidity_over_1000_usd": None,
                "copy_liquidity_usd_total": None, "copies_with_reported_pool_value_over_1000_usd": None,
                "copy_reported_pool_value_usd_total": None, "top_copies": [], "pages_read": 0, "search_page_limit_reached": False, "_sources": sources}
    rows = list(copies.values())
    known = [c["liquidity_usd"] for c in rows if c["liquidity_usd"] is not None]
    top = sorted(rows, key=lambda c: -(c["liquidity_usd"] or 0))[:5]
    return {
        "symbol": symbol,
        "real": real,
        "copies_count": len(rows),
        # Real liquidity cannot be worked out from the search: a pool's reserve_in_usd prices the copy
        # itself at the pool's own price, so a pool of worthless copies can report billions. Null, not a guess.
        "copies_with_liquidity_over_1000_usd": None,
        "copy_liquidity_usd_total": None,
        "copies_with_reported_pool_value_over_1000_usd": sum(1 for v in known if v > 1000),
        "copy_reported_pool_value_usd_total": round(sum(known), 2) if known else (0.0 if not rows else None),
        "top_copies": [{"mint": c["mint"], "name": c["name"], "liquidity_usd": None, "reported_pool_value_usd": None if c["liquidity_usd"] is None else round(c["liquidity_usd"], 2), "pool_created_at": c["pool_created_at"]} for c in top],
        "pages_read": pages_read,
        "search_page_limit_reached": hit_page_limit,
        "_sources": sources,
    }

METHOD = (
    "For each symbol we ask CoinGecko's onchain (GeckoTerminal) pool search for that word on Solana and read every "
    "page the public search serves (20 pools a page, at most 10 pages). A copy is a token in one of those pools whose "
    "symbol is exactly the stablecoin's symbol but whose mint address is not the real one. Its reported pool value is the "
    "sum of reserve_in_usd over the pools we saw it in; the date is its oldest pool we saw. Reported pool value is NOT "
    "money a saver could take out: the pool prices the copy at its own price, so a pool holding billions of worthless "
    "copies reports billions of dollars. Real liquidity cannot be worked out from this source, so the liquidity fields "
    "are null and the reported value is given under its own name. The real mint is the issuer's "
    "published address, and its name and CoinGecko id come from CoinGecko's contract lookup. What this cannot see: "
    "tokens that have no trading pool, pools beyond the search's page limit (when search_page_limit_reached is true the "
    "count is a floor, not a total), look-alike symbols that are not an exact match (USDC.e, USDCet, USD Coin spelled "
    "differently), and a pool's liquidity when the source gives none (then it is null and left out of sums). "
    "A copy is not proof of fraud; it is a token a saver could "
    "mistake for the real one."
)

def main():
    out = {"built_at": now(), "network": NETWORK, "symbols": [], "method": METHOD,
           "attribution": "Price data provided by CoinGecko"}
    for symbol, mint in REAL.items():
        entry = symbol_entry(symbol, mint)
        print(symbol, entry["copies_count"], entry["copies_with_liquidity_over_1000_usd"], entry["copy_liquidity_usd_total"], file=sys.stderr)
        out["symbols"].append(entry)
    out["built_at"] = now()
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "copycats.json")
    with open(path, "w") as f:
        json.dump(out, f, indent=2)
        f.write("\n")
    print(path)

if __name__ == "__main__":
    main()
