# The Saver's Dollar

**If I had turned my money into dollars, what would it be worth in my own money today?**

One page and one open data file that answer that question for savers outside the United States,
country by country, from CoinGecko's daily prices. Every number names the CoinGecko address it was
read from and when. Where the dollar lost against local money, the page shows that too.

Built for the Long Tail hackathon, **Analytics, Data & Media** track.

- Live page: https://savers-dollar.vercel.app
- Data: https://savers-dollar.vercel.app/api/data
- A card: https://savers-dollar.vercel.app/api/card?c=ars
- Demo video: _added after upload_

## What you see in 30 seconds

1. **A ranked chart.** 1,000 of local money turned into digital dollars a year ago, and what it is
   worth in local money today: Argentina, Turkey, Nigeria, Brazil, Mexico, Chile, with the euro and
   the pound for contrast.
2. **A card per country.** The path over the period, the deepest fall on the way, the low and the
   high. Each card is also a picture you can embed, and it stays current.
3. **Is the digital dollar still a dollar?** USDC's lowest and highest daily price in a year, the
   days it closed more than half a cent from $1, and what it trades at on Solana now.
4. **Look-alike dollars on Solana.** 166 tokens trade under the exact name of USDC, USDT, PYUSD,
   USDS or USDG without being it (read 15 Dec 2026; three of the five counts are floors). One calls
   itself "USD Coin" and its pools claim $5.7 billion. The page explains why that number is not
   real money, and gives the one address that is the real dollar.

## Who it is for

- A saver in a country whose money loses value, deciding whether dollars are worth holding.
- A writer or newsletter that wants one honest, current number for their country, as an embed.
- A builder who wants the same numbers as a file: `GET /api/data`.

## How CoinGecko API is used

CoinGecko data is the whole product. Nothing on the page comes from anywhere else.

| Endpoint | Used for |
|---|---|
| `/coins/usd-coin/market_chart?vs_currency=<ars, try, ngn, brl, mxn, clp, eur, gbp>&days=365&interval=daily` | The daily price of one USDC in each local currency: the change, the worth of 1,000, the low, the high, the deepest fall and the chart. With a paid key the same call asks for 1,825 days and adds the 3 and 5 year windows. |
| `/coins/usd-coin/market_chart?vs_currency=usd&days=365&interval=daily` | Did the digital dollar stay a dollar: the lowest and highest daily price, and the days more than half a cent from $1. |
| `/simple/supported_vs_currencies` | Checked while building: bolivianos and guaraníes are not on the list, so Bolivia and Paraguay are named as "not priced" and never guessed. |
| Onchain (GeckoTerminal) `/networks/solana/tokens/<USDC mint>` | USDC's price and 24 hour volume on Solana. |
| Onchain (GeckoTerminal) `/search/pools?query=<symbol>&network=solana` | The look-alike count: tokens whose symbol is exactly a real digital dollar's but whose mint is not (`copycats/`). |
| `/coins/solana/contract/<mint>` | Confirms each real mint's name and CoinGecko id. |

Attribution follows CoinGecko's guide: "Price data provided by CoinGecko" on the page, on every
card and in the data file.

## How Solana is used

The page reads Solana onchain data, through CoinGecko's onchain API:

- **USDC on Solana**, by its mint `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`: the price it
  trades at across Solana pools, and the 24 hour volume.
- **Copycat dollars on Solana**: tokens on the Solana network that carry the name of a real digital
  dollar, with their mint addresses and what their Solana pools report. The mint address is
  what tells a real dollar from a copy, and the page says so.

There is no wallet and no transaction: this is a reading product.

## Run it

Node 20 or newer. No dependencies to install.

```bash
git clone <this repo> && cd savers-dollar
node scripts/dev.js          # http://localhost:4173, served from data/latest.json
node --test                  # the arithmetic: change, worth of 1,000, deepest fall
node scripts/build.js        # rebuild data/latest.json from CoinGecko (no key needed)
```

A key is optional. Copy `.env.example` to `.env` and set `COINGECKO_PRO_API_KEY` to add the 3 and 5
year windows. Without a key the public plan gives one year, and the build waits between calls
because the public plan allows only a few a minute.

## The data file

`GET /api/data` (or `data/latest.json` in this repo):

```json
{
  "built_at": "2026-12-15T17:12:39.716Z",
  "currencies": [
    {
      "code": "ars", "country": "Argentina", "unit": "pesos",
      "price_now": 1627.9,
      "windows": [
        { "years": 1, "start_date": "2025-12-16", "end_date": "2026-12-15",
          "change_pct": 12.2, "thousand_today": 1122, "worst_drop_pct": -8.5 }
      ],
      "_sources": [ { "what": "daily price of 1 USDC in this currency", "url": "https://api.coingecko.com/...", "read_at": "..." } ]
    }
  ],
  "peg": { "low": 0.0, "high": 0.0, "days_more_than_half_cent_from_1": 0 },
  "solana": { "mint": "EPjF...", "price_usd": 0.9983 },
  "copycats": { "symbols": [] },
  "errors": []
}
```

- A part that could not be read is listed in `errors` and left out. The page then says "could not
  be read". It never fills a gap with a guess.
- `served` is `live` when the host has a CoinGecko key and rebuilt the data within the hour, and
  `snapshot` when it is the saved copy from this repo.

`GET /api/card?c=ars&y=1` returns the country's card as an SVG picture:

```html
<img src="https://<host>/api/card?c=ars" alt="Argentina: the saver's dollar" width="600">
```

## What the numbers are, and are not

- They are market prices of USDC in each currency, as CoinGecko reports them. Where a country has
  an official and a parallel exchange rate, this is the rate CoinGecko's sources traded at.
- A change in local money is not purchasing power. Local prices rose too, and this project does not
  measure inflation.
- The past is not a promise. Nigeria's naira gained on the dollar in the last year, and the page
  leads with that next to Turkey's fall.

## Layout

| Path | What it holds |
|---|---|
| `lib/dollar.js` | Every number: fetch, windows, deepest fall, chart points. One module for the script and the API. |
| `api/data.js`, `api/card.js` | The JSON and the embeddable card. |
| `scripts/build.js` | Writes `data/latest.json`. |
| `copycats/` | The copycat dollars count and its script. |
| `index.html` | The page: no framework, no third-party script. |
| `test/` | Tests for the arithmetic. |

## Built during the hackathon

Everything in this repository was written on 15 December 2026.

## Licence

Apache-2.0. Price data provided by [CoinGecko](https://www.coingecko.com). Onchain data provided by
[GeckoTerminal](https://www.geckoterminal.com).
