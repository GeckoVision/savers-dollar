<p align="center"><img src="docs/images/banner.png" alt="The Saver's Dollar: local money against digital dollars, for apps and agents. A box where you ask a question and get the number back." width="720" /></p>

# The Saver's Dollar

![Data](https://img.shields.io/badge/data-CoinGecko%20API-8DC63F)
![Solana](https://img.shields.io/badge/Solana-on--chain%20data-black?logo=solana)
![API](https://img.shields.io/badge/API-free%20%C2%B7%20no%20key-2563EB)
![License](https://img.shields.io/badge/license-Apache--2.0-blue)

**Local money against digital dollars, for apps and agents.**

The Saver's Dollar is a free API and a page. Ask what 1,000 pesos, lira or naira became after a year in digital dollars (USDC), and get the number, the dates and the CoinGecko address it was read from.

**[Open the page](https://savers-dollar.vercel.app)** · **[Ask the API](https://savers-dollar.vercel.app/api/ask?q=What%20did%20the%20dollar%20do%20in%20Argentina%3F)** · Demo video: _added after upload_

Track: Analytics, Data & Media (Superteam Long Tail).

## The Saver's Dollar in 30 seconds

| | |
| --- | --- |
| **The question** | If I had turned my money into dollars, what would it be worth in my own money today? |
| **What you do** | Type the question, or call one address. The answer is one sentence and the data behind it. |
| **Who it is for** | An app that shows a saver their own country. A writer who needs one honest number. An AI assistant that must not guess. |
| **What it costs** | Nothing. No key, no sign-in. Any site may call it from the browser. |
| **Where it says no** | Bolivia and Paraguay are not priced by CoinGecko, so the API gives no number for them. Where the dollar lost, it says so. |
| **CoinGecko** | Every number. Daily USDC prices in eight currencies, USDC's own price, and Solana on-chain data through GeckoTerminal. |

## How it works, in four steps

1. **Ask.** A question in plain words is matched by keyword to the data. No language model writes the answer.
2. **See every country.** 1,000 of local money, turned into digital dollars a year ago, ranked.
3. **Embed a card.** One country as a picture that stays current.
4. **Call it from code or from an assistant.** Six addresses, and a Model Context Protocol server with four tools.

<table>
  <tr>
    <th align="center">1. Ask</th>
    <th align="center">2. See every country</th>
    <th align="center">3. Embed a card</th>
  </tr>
  <tr>
    <td align="center" valign="top"><img src="docs/images/ask.png" width="290" alt="The ask box: the question What did the dollar do in Argentina, the one-sentence answer, the request that was sent and the JSON" /></td>
    <td align="center" valign="top"><img src="docs/images/ranked.png" width="290" alt="Ranked bars: Turkey +19.9%, Chile +12.3%, Argentina +12.2%, down to Nigeria -5.8%, with the CoinGecko credit" /></td>
    <td align="center" valign="top"><img src="docs/images/card-argentina.png" width="290" alt="Argentina's card: 1,000 pesos turned into digital dollars a year ago are worth 1,122 pesos today, with the CoinGecko logo" /></td>
  </tr>
</table>

## Who it is for

A saver in a country whose money loses value hears "buy dollars" and has no number for their own money. The apps and writers who serve that saver have the same gap: a price feed gives USDC in pesos today, not what a year of holding did, how deep it fell on the way, or whether the token in the wallet is the real one. This API gives those three answers and shows the working.

## Try it in three minutes

1. Open [savers-dollar.vercel.app](https://savers-dollar.vercel.app) and press a question under the box, or type your own.
2. Press the **Country**, **Dollar**, **Look-alikes** and **Card** tabs. Each sends a real request and shows the answer.
3. Ask about Bolivia. The API refuses to give a number, and says why.
4. Scroll to the ranked chart, then to "Is the digital dollar still a dollar?" and the look-alike table.
5. From a terminal:

```bash
curl "https://savers-dollar.vercel.app/api/country?c=ars"
curl "https://savers-dollar.vercel.app/api/ask?q=Is%20USDC%20still%20a%20dollar%3F"
```

## The API

Free, no key. Every answer carries `attribution`, `served` and `built_at`, and the CoinGecko address each number was read from.

| Request | What comes back |
| --- | --- |
| `GET /api/ask?q=…` | A question in plain words, answered in one sentence, with the data and the direct address for it. |
| `GET /api/country?c=ars&y=1` | What 1,000 of a country's money became: change, dates, low, high, deepest fall. Without `c`: every priced currency, ranked. |
| `GET /api/dollar` | USDC's lowest and highest daily price in a year, the days it closed more than half a cent from $1, and its price on Solana. |
| `GET /api/lookalikes?symbol=USDC` | Tokens on Solana that use a real digital dollar's name, and the address of the real one. Without `symbol`: all five. |
| `GET /api/card?c=ars` | The country's card as an SVG picture, to embed with an `<img>` tag. |
| `GET /api/data` | The whole dataset in one file. |
| `POST /api/mcp` | The same answers as tools for an AI assistant: `ask`, `country`, `dollar`, `lookalikes` (Model Context Protocol, JSON-RPC over HTTP). |

```json
{
  "country": "Argentina", "code": "ars", "unit": "pesos", "years": 1,
  "change_pct": 12.2, "thousand_today": 1122,
  "start_date": "2025-12-16", "end_date": "2026-12-15",
  "worst_drop_pct": -8.5,
  "sources": [{ "what": "daily price of 1 USDC in this currency", "url": "https://api.coingecko.com/api/v3/coins/usd-coin/market_chart?vs_currency=ars&days=365&interval=daily", "read_at": "2026-12-15T17:14:18.855Z" }],
  "attribution": "Price data provided by CoinGecko",
  "served": "snapshot", "built_at": "2026-12-15T17:14:18.855Z"
}
```

`/api/ask` answers three kinds of question: a country, USDC's own price, and look-alike tokens. A question outside them gets `"matched": false` and examples, not an invented answer ([lib/answers.js](lib/answers.js)).

`served` is `live` when the host has a CoinGecko key and rebuilt the data, and `snapshot` when it is the saved copy in this repository. A part that could not be read is listed in `errors` and left out; the API never fills a gap with a guess.

## How the CoinGecko API is used

CoinGecko data is the whole product. Nothing on the page or in the API comes from anywhere else ([lib/dollar.js](lib/dollar.js)).

| Endpoint | Where it is read | What it feeds |
| --- | --- | --- |
| `/coins/usd-coin/market_chart?vs_currency={ars,try,ngn,brl,mxn,clp,eur,gbp}&days=365&interval=daily` | `lib/dollar.js`, `build` | The ranked chart, each country card, `/api/country`, `/api/ask`, `/api/card` |
| `/coins/usd-coin/market_chart?vs_currency=usd&days=365&interval=daily` | `lib/dollar.js`, `pegRecord` | "Is the digital dollar still a dollar?", `/api/dollar` |
| `/simple/supported_vs_currencies` | read by hand on 15 Dec 2026, recorded in `NOT_PRICED` in `lib/dollar.js` | Why Bolivia and Paraguay are listed as not priced, with no number |
| On-chain (GeckoTerminal) `/networks/solana/tokens/<mint>` | `lib/dollar.js`, `solanaRecord` | USDC's price and 24 hour volume on Solana |
| On-chain (GeckoTerminal) `/search/pools?query=<symbol>&network=solana` | [copycats/build_copycats.py](copycats/build_copycats.py) | The look-alike count, `/api/lookalikes` |
| `/coins/solana/contract/<mint>` | `copycats/build_copycats.py` | Confirms each real mint's name and CoinGecko id |

The data is rebuilt from CoinGecko every hour by a scheduled job (`.github/workflows/refresh.yml`), with no key: the public plan gives one year of history. The API reads the newest file and says which one it served (`"served": "hourly"`, or `"snapshot"` when the newest file cannot be reached). With `COINGECKO_PRO_API_KEY` on the host, the 3 and 5 year windows open and each answer is rebuilt from CoinGecko (`"served": "live"`).

### Attribution

The credit follows [CoinGecko's attribution guide](https://brand.coingecko.com/resources/attribution-guide):

- **On the page:** "Price data provided by" with the CoinGecko logo, linked to coingecko.com, above the headline, under the ranked chart and under each answer in the ask box. "On-chain data provided by" with the GeckoTerminal logo, linked to geckoterminal.com, under the look-alike table.
- **On every card:** "Price data provided by" with the CoinGecko logo. The embed code adds a linked text credit, because a link inside a picture does not work.
- **In every API answer:** the `attribution` field.
- **The logos** are the official files from the brand kit, unchanged ([brand/](brand/)).

Nothing here says or suggests that CoinGecko approves of this project.

## How Solana is used

The API reads Solana on-chain data through CoinGecko's on-chain API:

- **USDC on Solana**, by its mint `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`: the price it trades at across Solana pools, and the 24 hour volume.
- **Look-alike dollars on Solana**: 166 tokens trade under the exact name of USDC, USDT, PYUSD, USDS or USDG without being it (read 15 Dec 2026; three of the five counts are floors). One calls itself "USD Coin" and its pools report $5.7 billion. A pool prices a look-alike at its own made-up price, so that is not money anyone can take out. The mint address tells the real dollar from a copy, and the API returns it.

There is no wallet and no transaction: this is a reading product.

## Run it

You need Node 20 or newer. There are no dependencies to install.

```bash
git clone https://github.com/GeckoVision/savers-dollar.git && cd savers-dollar
node scripts/dev.js          # page and API on http://localhost:4173, from data/latest.json
node --test                  # the arithmetic, the answers and the assistant tools
node scripts/build.js        # rebuild data/latest.json from CoinGecko (no key needed)
```

A key is optional: copy `.env.example` to `.env` and set `COINGECKO_PRO_API_KEY`. Without one the build waits between calls, because the public plan allows only a few a minute.

| Path | What it holds |
| --- | --- |
| `lib/dollar.js` | Every number: fetch, windows, deepest fall, chart points. |
| `lib/answers.js` | Every answer the API gives, as pure functions over the dataset, and the question matcher. |
| `api/` | One small file per address: `ask`, `country`, `dollar`, `lookalikes`, `card`, `data`, `mcp`. |
| `data/latest.json` | The saved dataset the host serves when it has no key. |
| `copycats/` | The look-alike count and its script. |
| `index.html` | The landing: what it does in four steps and how it works. No framework, no third-party script. |
| `demo.html` | The demo at `/demo`: the ask box, the ranked chart, the country cards, the dollar check and the API reference. |
| `brand/` | CoinGecko's and GeckoTerminal's official logos, unchanged. |

## Built during the hackathon

Everything in this repository was written on 15 December 2026.

## Limitations

- One year of history without a paid CoinGecko plan.
- Eight currencies. Bolivia and Paraguay are not priced by CoinGecko yet.
- `/api/ask` matches keywords in English. It does not understand a question outside its three subjects, and says so.
- The look-alike count reads at most 10 pages of search results per name, so three of the five counts are floors. Reported pool value is not liquidity.
- Prices are market prices as CoinGecko reports them. Where a country has an official and a parallel exchange rate, this is the rate CoinGecko's sources traded at.
- The assistant server is checked with tests, direct JSON-RPC calls and the official MCP inspector client. It has not been tried inside each assistant app.

## License

Apache License 2.0. See [LICENSE](LICENSE). The logos in `brand/` belong to CoinGecko and are not covered by this license.

## Disclaimer

Nothing here is financial advice. These are past prices, not a promise. A change in local money is not purchasing power: local prices rose too, and this project does not measure inflation. USDC depends on its issuer, Circle.
