<a href="https://faberge-creative-dashboard.vercel.app"><img src="docs/banner.png" alt="Fabergé live creative dashboard (Sandbox data)" width="100%"></a>

<p align="center">
  <a href="https://faberge-creative-dashboard.vercel.app"><img alt="Open the live dashboard" src="https://img.shields.io/badge/Live_dashboard-Open-2b4a7e?style=for-the-badge&logo=vercel&logoColor=white"></a>
  <a href="https://faberge-creative-dashboard.vercel.app/#tour"><img alt="Take the 60-second guided tour" src="https://img.shields.io/badge/Guided_tour-60_s-15803d?style=for-the-badge"></a>
  <a href="https://youtu.be/lgh_o7oj1Nw"><img alt="Watch the 81 second video" src="https://img.shields.io/badge/Video-81_s-c4302b?style=for-the-badge&logo=youtube&logoColor=white"></a>
  <a href="https://faberge-creative-dashboard.vercel.app/#view=connect"><img alt="Connect ChatGPT or Claude (MCP)" src="https://img.shields.io/badge/Connect_AI-MCP-6d28d9?style=for-the-badge&logo=modelcontextprotocol&logoColor=white"></a>
  <a href="docs/diagram.png"><img alt="Diagram" src="https://img.shields.io/badge/Diagram-How_it_works-0f172a?style=for-the-badge"></a>
</p>

<p align="center"><b>Sandbox data</b> · AI Marketing Kombat Season 1 final · Node 20, no build step, no dependencies</p>

> **Sandbox data.** Every number in this tool comes from the AI Marketing Kombat sandbox: synthetic data generated for the final, not real Fabergé results. Every preview is a placeholder.

# Fabergé · Live creative dashboard

A working tool that shows every Meta and Google Ads creative for Fabergé in one place, with its numbers from **Meta, Google Ads, Triple Whale and GA4**. It reads the four APIs once an hour, **stores the result**, and serves every page and AI chat from that stored copy, so the next week (and new ads or campaigns) appears on its own, with no code changes.

## For the judges

> **Which HTML file to open:** [`dashboard.html`](dashboard.html), in the repository root (with `dashboard_files/` beside it). It needs no server and calls no API. The hosted link below is the same tool, live.

| Deliverable | Where |
|---|---|
| 🟢 **The tool (hosted)** | [faberge-creative-dashboard.vercel.app](https://faberge-creative-dashboard.vercel.app), no login. Run it yourself: [Run it](#run-it) |
| 🧭 **Guided tour (60 s)** | [faberge-creative-dashboard.vercel.app/#tour](https://faberge-creative-dashboard.vercel.app/#tour): seven steps over the real screens; also the **Take the tour** button in the top bar |
| 📄 **Dashboard for the judges (static)** | **Open [`dashboard.html`](dashboard.html) in a browser** (keep the [`dashboard_files/`](dashboard_files) folder next to it: it holds the preview images). It calls no API. Clickable like the tool: every period (presets, any single week, or typed-in dates), filters, comparisons, the creatives, weekly report and attribution, with the new week (26 Oct – 1 Nov) included. Made by `npm run snapshot` from the sandbox; numbers identical to the tool. Sandbox data |
| 🎬 **Video (81 s)** | In the repo: [`docs/video.mp4`](docs/video.mp4) (1080p, 20 MB) · also on YouTube: [youtu.be/lgh_o7oj1Nw](https://youtu.be/lgh_o7oj1Nw) |
| 🗺️ **Diagram** | [`docs/diagram.png`](docs/diagram.png) (also [below](#how-it-works)) |
| 🤖 **How I worked with AI** | [`AI.md`](AI.md) |
| 🚀 **What's next** | [`WHATS_NEXT.md`](WHATS_NEXT.md) (200 words) |
| 💬 **Ask ChatGPT or Claude about the data** | Paste `https://faberge-creative-dashboard.vercel.app/mcp` into a custom connector; step by step on the [Connect AI page](https://faberge-creative-dashboard.vercel.app/#view=connect) |

**Try in 2 minutes:** take the [guided tour](https://faberge-creative-dashboard.vercel.app/#tour), or open the [Overview](https://faberge-creative-dashboard.vercel.app/#view=overview) → click a channel card to filter → open [Creatives](https://faberge-creative-dashboard.vercel.app/#view=creatives) and click any row → read the [Weekly report](https://faberge-creative-dashboard.vercel.app/#view=report) → compare models on [Attribution](https://faberge-creative-dashboard.vercel.app/#view=attribution) → connect your AI on [Connect AI](https://faberge-creative-dashboard.vercel.app/#view=connect).

## Contents

1. [How it works](#how-it-works)
2. [Screens](#screens)
3. [What a marketer can do](#what-a-marketer-can-do) (the brief, need by need)
4. [Why the data is stored](#why-the-data-is-stored)
5. [Run it](#run-it)
6. [Ask Claude or ChatGPT about the data (MCP)](#ask-claude-or-chatgpt-about-the-data-mcp)
7. [Host it on Vercel](#host-it-on-vercel)
8. [How the numbers are built and checked](#how-the-numbers-are-built-and-checked)
9. [Files](#files)

## How it works

[![How it works: four data sources, read once an hour and saved, worked out by rules, and read by the dashboard and by ChatGPT or Claude through MCP (Sandbox data)](docs/diagram.png)](docs/diagram.png)

<p align="right"><a href="#contents">↑ contents</a></p>

## Screens

<table>
<tr>
<td width="50%"><a href="https://faberge-creative-dashboard.vercel.app/#view=overview"><img src="docs/screens/overview.png" alt="Overview (Sandbox data)"></a><br><b>Overview</b>: spend by channel, headline metrics, weekly chart, funnel, stage winners</td>
<td width="50%"><a href="https://faberge-creative-dashboard.vercel.app/#view=creatives"><img src="docs/screens/creatives.png" alt="Creatives (Sandbox data)"></a><br><b>Creatives</b>: every ad and asset group on its own row, with its ID</td>
</tr>
<tr>
<td><a href="https://faberge-creative-dashboard.vercel.app/#view=report"><img src="docs/screens/report.png" alt="Weekly report (Sandbox data)"></a><br><b>Weekly report</b>: 11 sections, print to PDF or CSV</td>
<td><a href="https://faberge-creative-dashboard.vercel.app/#view=attribution"><img src="docs/screens/attribution.png" alt="Attribution (Sandbox data)"></a><br><b>Attribution</b>: platform vs Triple Whale vs GA4, five models side by side</td>
</tr>
<tr>
<td colspan="2" align="center"><a href="https://faberge-creative-dashboard.vercel.app/#view=connect"><img src="docs/screens/connect.png" alt="Connect AI (Sandbox data)" width="70%"></a><br><b>Connect AI</b>: copy the MCP link, test it, step-by-step setup for ChatGPT, Claude, Claude Code and Codex</td>
</tr>
</table>

<p align="right"><a href="#contents">↑ contents</a></p>

## What a marketer can do

Layout: a rounded app frame with an icon rail on the left and a pill menu on top (Overview, Creatives, Weekly report, Attribution, Data). Every page shares one control row: search by name or ID, date range (presets or any dates), comparison period, filters (channel, funnel stage, market, format, campaign, status) and the Triple Whale attribution model and window. The **Overview** shows total spend by channel, four headline metrics (click one to graph it), performance by week or by day where up to three metrics can be compared on two axes (totals as bars, rates as lines, with presets such as Impressions + CTR for fatigue or Spend + Revenue + ROAS), the impression-to-purchase funnel with step rates and the largest drop, the creatives table, and the top creatives with their previews. **Creatives** is the full table with tabs for campaigns, channels, funnel stages, markets and formats, column sets, grouping and CSV export. Click any creative for its insights panel: performance by week, the preview and copy, every metric, and the same creative as seen by the platform, Triple Whale and GA4. The bell lists creatives that need attention (fatigue, spend with no orders).


| Need (from the brief) | Where |
|---|---|
| See every Meta and Google creative on its own: name, **ID**, channel, campaign, format, preview | **Creatives** tab (table or gallery). One row per Meta ad, Google ad, or Performance Max asset group. Never merged; same names are flagged and the ID is always shown. Click a row for the full preview, copy, IDs and trend. |
| Pick any period, from one week to all data, and compare with another period | **Date** pill (last week, any single week, last 2/4/8 weeks, all data, custom dates) and **Compare** pill (previous 4 weeks, previous period of the same length, any custom dates such as the same week last month, or none). Every number shows its change against the comparison; when the two periods differ in length, comparison sums are scaled to the period's length, and rates (CTR, ROAS) are compared as they are. The weekly chart highlights the selected weeks. |
| Filter and compare by channel, campaign and funnel stage | Channel chips (Meta, Performance Max, Demand Gen, Shopping, YouTube, Search), stage chips (Awareness / Consideration / Conversion), campaign, market, format, status, search by name or ID. Group the table by campaign, channel, stage, market or format. |
| Spend, impressions, clicks, CTR, add to carts, purchases, revenue, Triple Whale ROAS — and say when data is missing | All columns, plus reach, frequency, CPM, CPC, landing page views, sessions, checkouts, cost per purchase, appointments and enquiries. Missing numbers show **n/a** with the reason on hover (for example "Google Ads does not report reach per ad"). |
| Show the new week on Thursday without code changes | Dates, weeks, campaigns and ads are all read from the APIs. A scheduled refresh re-reads them every hour and saves the result; the open page picks up new data within a minute. |
| Their weekly report | **Weekly report** tab: exact dates and time zone, summary, by platform / stage / market / campaign, an *Every creative* table (every creative on its own row, grouped by funnel stage, with preview, ID, format, product featured, share of the stage's spend and every metric in their request: spend, impressions, reach, frequency, CPM, clicks, CTR, CPC, sessions, landing page views, add to carts, checkouts, purchases, revenue, cost per purchase, TW ROAS, appointments, enquiries; prints on landscape pages), fatigue watch, suggested next steps, attribution check, limitations. Print to PDF or download CSV. |
| Which creatives work, at which stage, where people drop off | **Funnel** tab (impression → click → session → add to cart → checkout → purchase, by channel, stage and format) and stage-aware rankings in the report. |
| Triple Whale vs Meta and Google | **Attribution** tab. Choose any Triple Whale model and window. Cross-channel block: the same orders under First Click, Linear, Triple Attribution, Last Click and Total Impact side by side, credit-shift bars per model, and an opener / closer / balanced role per channel; says plainly when the models agree (single-touch orders) or the sample is too small. |

<p align="right"><a href="#contents">↑ contents</a></p>

## Why the data is stored

The tool does not call the ad platforms every time someone opens a page or asks an AI a question. Once an hour, one scheduled refresh reads Meta, Google Ads, Triple Whale and GA4, checks that every core source answered, and saves the result. Everything else reads that saved copy.

* **No rate limits.** Ad platforms cap how often one account can be called. While each copy of the tool (the dashboard, the hosted site, every AI chat) called the APIs itself, Meta replied "too many calls from this ad-account", and one chat showed £0 spend for a creative that had spent £1,689. Now one job per hour calls the APIs, however many people use the tool.
* **More users at no extra cost.** One person or a hundred, any number of ChatGPT or Claude chats: they all read the same stored copy. API calls stay at one refresh an hour, every screen and chat shows the same numbers, and pages load from storage instead of waiting on four APIs.
* **Larger analysis is easy.** The stored copy holds every creative's daily numbers from all four sources for the whole history, plus all five Triple Whale attribution models and Meta reach for the standard periods. Any period, comparison, grouping, report or AI question is worked out from it straight away with no new API calls, so heavier analysis adds no load on the platforms.
* **Never half-loaded.** A refresh where Meta, Google Ads or Triple Whale did not answer is not saved; the last complete copy stays in use and the next run tries again.

Where it lives: a private Vercel Blob store on the live site, refreshed hourly by a GitHub Actions job (Vercel's free plan only schedules daily jobs); a file in `.cache/` when run locally, refreshed hourly by `npm start` and shared by every local AI chat. Details under [Host it on Vercel](#host-it-on-vercel). It is a saved JSON copy rather than a SQL database; keeping years of history or many brands would be the next step (see What's next).

<p align="right"><a href="#contents">↑ contents</a></p>

## Run it

Needs Node.js 20 or newer. No packages to install. The first start reads the APIs once and saves the result in `.cache/`; after that the tool works from the saved copy and re-reads the APIs every hour.

```bash
cp .env.example .env      # then paste your own sandbox keys into .env (never commit it)
npm start                 # http://localhost:3000
npm run verify            # (second terminal) checks the dashboard's totals against the APIs
npm run verify:deep       # 159 deeper checks: channels, every attribution model, funnel, GA4, daily/weekly, comparisons
npm run snapshot          # reads the sandbox now and writes dashboard.html + dashboard_files/ (the static dashboard for the judges)
```

Settings (in `.env` or as environment variables, or from the **Settings** page in the tool, which tests a new key against the API before saving it): `META_TOKEN`, `GOOGLE_TOKEN`, `GOOGLE_DEV_TOKEN`, `TW_KEY` (required); `META_ACCOUNT`, `GOOGLE_CUSTOMER`, `GOOGLE_MANAGER`, `TW_SHOP`, `GA4_PROPERTY`, `SANDBOX_BASE` (default `https://api.aimk.tech`), `PORT`, `REFRESH_EVERY_MINUTES` (default 60). Keys stay on the server and are never sent to the browser.

Optional AI summary: on the Settings page choose a provider (Anthropic Claude, OpenAI, Google Gemini, Mistral, Groq, OpenRouter, Azure OpenAI or local Ollama), add its key and switch it on; a “Summarise with AI” button then appears on the Overview chart, the funnel-stage block, the funnel, the Creatives table, the cross-channel attribution block, each creative's panel and the Weekly report. Each call sends only that section's figures and the text is shown labelled with the provider and model, with a Hide link. Environment names: `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL`, `AI_BASE_URL`, `AI_ENABLED`.

Deploy: the same code runs as one Vercel function (`api/index.js`, `vercel.json`) with the settings above as environment variables.

<p align="right"><a href="#contents">↑ contents</a></p>

## Ask Claude or ChatGPT about the data (MCP)

The repo includes a local MCP server, so Claude can answer questions such as "which conversion creative should we cut this week?" from the same numbers as the dashboard. It runs on your machine over stdio, uses the keys in `.env`, needs no hosting and has no dependencies. The dashboard does not have to be running.

**Claude Code:** open this folder; `.mcp.json` already registers the server (approve it when asked). **Claude Desktop:** add this to `claude_desktop_config.json`, with your own path:

```json
{ "mcpServers": { "faberge-dashboard": { "command": "node", "args": ["/full/path/to/faberge-creative-dashboard/mcp/stdio.js"] } } }
```

Ten read-only tools: `get_data_status`, `get_performance_summary`, `list_creatives`, `get_creative`, `get_funnel`, `get_stage_winners`, `get_group_performance`, `compare_attribution_models`, `get_weekly_report`, and `show_panel` (see below). Each takes the same period, comparison, site source, attribution model and filters as the dashboard, and every answer carries the Sandbox data label.

**Interactive panel, only when wanted (MCP Apps).** The nine data tools return data and the AI answers in text. A tenth tool, `show_panel`, opens an interactive panel in the chat, and the AI calls it only when the user asks to see something ("show me", "open it") or a visual is clearly easier than text. The panel shows just what was being discussed: a ranked list titled after the question (e.g. "Top 5 creatives by TW ROAS"), one creative with its weekly chart and three-source table, the attribution slope chart, the funnel, stage winners, groups, a summary or the full weekly report. Inside it, clicks change the period, sort, regroup or open a creative (the panel calls the data tools through the host); "Ask about this creative" posts a follow-up question into the chat; "Open dashboard" jumps to the same view on the live site.

For best-of questions the list only ranks creatives with ≥100 clicks and ≥£100 spend and leaves out those with nothing on the chosen measure, saying how many. The panel is one self-contained page (`mcp/app.html`) with the dashboard's chart code and logos inlined; hosts without MCP Apps just show text. They call the same code as the screens (`src/report.js`, `public/js/metrics.js`, `public/js/insights.js`), so Claude and the dashboard cannot disagree.

`npm run mcp:check` starts the server, speaks MCP to it, calls every tool, checks the interactive view resource and compares the answers with the dashboard (45 checks). The tools are separate from the transport (`mcp/tools.js`), and the same tools are served over HTTP at `/mcp` when the dashboard is hosted (see below).

<p align="right"><a href="#contents">↑ contents</a></p>

## Host it on Vercel

The repo deploys to Vercel as it is: `api/index.js` sends every path through the same handler as the local server.

**Stored data on Vercel** (why: see [Why the data is stored](#why-the-data-is-stored)). A private Blob store connected to the project holds the copy. The hourly GitHub Actions job `.github/workflows/refresh-data.yml` calls `/api/cron/refresh` with `CRON_SECRET`; that route is the only regular caller of the four APIs. Only one refresh runs at a time (a lock in the store), API replies asking to slow down are retried, and on-request lookups (Meta reach for a custom period, another Triple Whale model, breakdowns) are fetched once, saved, and capped at 40 new fetches an hour.

1. On vercel.com, **Add New → Project** and import this GitHub repository. Framework preset **Other**; leave the build and output settings empty.
2. Add the environment variables (Settings → Environment Variables), then deploy:

| Variable | Needed | What it is |
|---|---|---|
| `META_TOKEN`, `GOOGLE_TOKEN`, `GOOGLE_DEV_TOKEN`, `TW_KEY` | yes | the sandbox keys from the brief |
| `MCP_PUBLIC` | for the Connect AI page | `1` opens `/mcp` to anyone (read-only); leave empty to require `MCP_TOKEN` |
| `MCP_TOKEN` | for a private MCP link | a long random string (`openssl rand -hex 24`); required for `/mcp` unless `MCP_PUBLIC=1` |
| `CRON_SECRET` | for the hourly refresh | a long random string; also add it as a GitHub Actions secret of the same name |
| Blob store | for stored data | Storage → Create → Blob → **Private**, connected to the project (adds `BLOB_STORE_ID`) |
| `META_ACCOUNT`, `GOOGLE_CUSTOMER`, `GOOGLE_MANAGER`, `TW_SHOP`, `GA4_PROPERTY` | no | default to the sandbox IDs in `.env.example` |
| `ALLOWED_HOSTS`, `SETTINGS_TOKEN`, `AI_*` | no | only to allow Settings changes or the AI summary on the hosted site |

On Vercel the file system is read-only, so the Settings page shows the keys but cannot save them: change them in Vercel and redeploy. Without `ALLOWED_HOSTS`, the hosted Settings page and AI summary refuse changes, which is the safe default.

**Connect AI page.** The dashboard has a **Connect AI** page (in the top menu) that anyone can open: it shows the MCP link with a Copy button, a **Test connection** button, step-by-step instructions for ChatGPT, Claude, Claude Code, Codex and other MCP apps, and example questions to paste. On the live site the link is `https://faberge-creative-dashboard.vercel.app/mcp`, open without a token because `MCP_PUBLIC=1` is set: the tools are read-only and serve the same sandbox data as the public dashboard, and custom lookups stay capped per hour.

**MCP from a hosted deployment.** The same ten tools answer at `https://<your-deployment>/mcp`. Clients send `Authorization: Bearer <MCP_TOKEN>`; for connector screens that only take a URL (Claude and ChatGPT custom connectors), use `https://<your-deployment>/mcp/<MCP_TOKEN>` and keep that URL private. It speaks Streamable HTTP with JSON responses and no sessions, so it works on serverless.

<p align="right"><a href="#contents">↑ contents</a></p>

## How the numbers are built and checked

* **Meta Marketing API**: ads with their creatives (all statuses, including archived and deleted), daily ad insights with actions, custom conversions (appointments, enquiries). Reach and frequency are asked from Meta for the exact period, because they can't be added up across days or ads.
* **Google Ads API (GAQL)**: ads (Search, Shopping, YouTube, Demand Gen) and Performance Max asset groups, daily metrics, conversions per conversion action category, assets for previews, shopping products, locations.
* **Triple Whale** (`pixel_joined_tvf` via the SQL endpoint): orders, revenue, sessions, add to carts, checkouts and leads per ad per day, for the chosen attribution model and window. Joined on the same ad ID (asset group ID for Performance Max).
* **GA4 Data API**: sessions, add to carts, checkouts, purchases. Joined on the Google Ads creative ID, or on the UTM ad content (ad name) plus the UTM campaign for Meta.
* "Data through" = the day before the ad account's today, in the account's time zone (Europe/London). Weeks run Monday to Sunday.

`npm run verify` (39 account-level checks) and `npm run verify:deep` (159 checks: every channel, every Triple Whale attribution model, funnel steps, GA4 ceilings, the daily and weekly endpoints, comparison periods, Meta reach per ad) compares the dashboard with fresh API totals for the latest week, the 4 weeks before it, and all data. Spend, impressions and clicks (Meta account level, Google customer level), Meta reach and add to carts for the top ad, Google add to carts, Triple Whale spend, revenue and orders all match to the penny (39/39 checks).

<p align="right"><a href="#contents">↑ contents</a></p>

## Files

```
src/sources/   meta.js · google.js · triplewhale.js · ga4.js   — API readers (same requests as the real APIs)
src/store.js   builds one snapshot: creatives + daily numbers from all four sources
src/persist.js saves and loads the stored copy (private Vercel Blob, or .cache/ locally), one refresh at a time
.github/workflows/refresh-data.yml   the hourly refresh of the live site
src/classify.js  channel, funnel stage (with the reason), format, market, product rules
src/report.js  numbers for any period, weekly series, breakdowns
src/app.js     JSON API + static files     src/server.js  local server     api/index.js  Vercel entry
public/        the dashboard (plain HTML, CSS and JavaScript modules; no build step)
dashboard.html the static dashboard for the judges (data frozen inside; previews in dashboard_files/) · scripts/snapshot.js + snapshot-shim.js build it
scripts/verify.js · verify-deep.js  check the dashboard against the APIs
mcp/tools.js   the MCP tools     mcp/protocol.js  MCP messages     mcp/stdio.js  local MCP server     mcp/app.html · ui.js  interactive view (MCP Apps)     scripts/mcp-check.js  checks it
docs/          diagram.png (+ .html source) · video.mp4 · banner.png · screens/
```

<p align="right"><a href="#contents">↑ contents</a></p>
