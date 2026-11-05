# How I worked with AI  (Sandbox data)

## Tools
* **Claude Code** (Anthropic, model Claude Opus 5.5) in my terminal: explored the sandbox APIs, wrote all the code, ran the checks, took headless-browser screenshots to review the screens, and drafted these documents.
* **Chrome (headless, via Playwright)**: screenshots for review and the screen recording for the video.
* Video: screen recording driven by a Playwright script in headless Chrome (so every click is reproducible), English subtitles burnt in with ffmpeg; no voice-over.
* By default no AI runs inside the tool. The summary, fatigue flags and recommendations are fixed rules written in code (`public/js/insights.js`) so every statement can be traced to a number.
* Optional AI summary (my own addition, off until switched on in Settings): the server sends the report's aggregated numbers to a provider the marketer chooses (Anthropic Claude, OpenAI, Google Gemini, Mistral, Groq, OpenRouter, Azure OpenAI, or a local Ollama model) and shows the returned paragraph labelled with the provider and model and with a note to check it against the figures. A “Summarise with AI” button sits on each section that warrants one (Overview chart, stage block, funnel, Creatives table, attribution, creative panel, report), each with its own prompt and only that section's numbers. The model never sees API keys or creative previews. Code: `src/settings.js`.

## Where I decided
* Build a separate, small tool instead of adding it to my own product, so the repository holds only this entry and the judges can run it with one command.
* The look of the tool. Five UI versions from the AI were rejected as generic ("AI slop"): a warm-paper theme, a Stripe-like theme, copies of Reddit Ads Manager, Shopify Analytics and Pinterest Ads. I then picked two reference dashboards (Finexy and Monetra, fintech dashboards on Dribbble) and asked for that shape with our data mapped onto it, and reviewed every section one by one: separate blocks for each top creative, a stage table for the funnel, platform logos, one quiet blue instead of lime, darker text, the blue stat card acting as the chart selector.
* What marketers can mix on the chart: I asked for mix-and-match metrics and for the AI to work out which combinations read correctly; the rules it proposed (totals as bars, rates as lines, up to three metrics on two axes, shared axis only for a shared unit) and the six presets are what shipped.
* Keeping Triple Whale Triple Attribution, lifetime window as the default, and showing the same creative from the platform, Triple Whale and GA4 side by side rather than picking one truth.

## Where the AI decided, and I checked
* How to read each API (fields, joins between Meta / Google / Triple Whale / GA4), the funnel-stage rules, the metric definitions, and the layout. Each rule is shown in the tool (hover a stage, a column or an "n/a").

## How the numbers were checked
1. **Independent totals.** `npm run verify` asks the APIs again, at a different level (Meta account, Google customer, Triple Whale SQL totals), and compares with the dashboard for the latest week, the 4 weeks before, and all data. 39/39 checks match to the penny.
2. **A real bug it caught.** The first run was £115 short on Meta for all data. Cause: like the real Meta API, ad-level reports hide deleted, archived and "with issues" ads unless every status is requested. Fixed; three missing ads now appear.
3. **Non-additive numbers.** Reach and frequency are requested from Meta for each exact period instead of being summed, and totals say so.
4. **Spot checks** of single creatives in the creative panel against raw API rows (spend, add to carts, Triple Whale orders), and Triple Whale spend against platform spend per platform (shown in the Attribution tab).
5. **Data-quality flags** found while checking: Meta sends no purchases; Google's purchase value is pennies per order; some Meta ads share a name; many Meta sessions in GA4 have no ad tag. The tool shows these instead of hiding them.
6. **A second, deeper pass.** `npm run verify:deep` asks the raw APIs for 159 more figures (every Google channel, all five Triple Whale models, funnel steps, GA4, Meta reach per ad, the daily and weekly series). All matched. A separate AI code review of the screen logic then found bugs in how numbers were compared, not in the numbers: comparison totals dropped ads that had since stopped (spend showed +44% instead of +34%), funnel step rates divided one platform's purchases by another's checkouts, and reach was compared across a 7-day and a 28-day window. I fixed them and re-checked every page, period, source and filter in a headless browser.
7. **The MCP server** reuses the dashboard's code, and `npm run mcp:check` compares its answers with the dashboard and checks the interactive view resource (45 checks). The interactive view was tested in a small MCP Apps host written for the purpose (sandboxed frame, the spec's default CSP, handshake, tool results, tool calls from the view), in light and dark themes and at chat width; I also compared funnel rates, stage winners and channel changes on screen with the MCP answers for three periods and sources.

## Limits
Rules use thresholds I picked, not Fabergé's targets. Joins depend on IDs and UTM tags; where a session can't be tied to one ad, it is counted as unmatched, not guessed.
