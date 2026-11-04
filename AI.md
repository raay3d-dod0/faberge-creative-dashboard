# How I worked with AI  (Sandbox data)

## Tools
* **Claude Code** (Anthropic, model Claude Opus 5.5) in my terminal: explored the sandbox APIs, wrote all the code, ran the checks, took headless-browser screenshots to review the screens, and drafted these documents.
* **Chrome (headless, via Playwright)**: screenshots for review and the screen recording for the video.
* Video: _to fill in — recording, voice / subtitles tools used_.
* No AI runs inside the tool. The summary, fatigue flags and suggested next steps are fixed rules written in code (`public/js/insights.js`) so every statement can be traced to a number.

## Where I decided
* Build a separate, small tool instead of adding it to my own product, so the repository holds only this entry and the judges can run it with one command.
* _To fill in: the other calls you made (e.g. default Triple Whale model, which rules to keep, what to show first)._

## Where the AI decided, and I checked
* How to read each API (fields, joins between Meta / Google / Triple Whale / GA4), the funnel-stage rules, the metric definitions, and the layout. Each rule is shown in the tool (hover a stage, a column or an "n/a").

## How the numbers were checked
1. **Independent totals.** `npm run verify` asks the APIs again, at a different level (Meta account, Google customer, Triple Whale SQL totals), and compares with the dashboard for the latest week, the 4 weeks before, and all data. 39/39 checks match to the penny.
2. **A real bug it caught.** The first run was £115 short on Meta for all data. Cause: like the real Meta API, ad-level reports hide deleted, archived and "with issues" ads unless every status is requested. Fixed; three missing ads now appear.
3. **Non-additive numbers.** Reach and frequency are requested from Meta for each exact period instead of being summed, and totals say so.
4. **Spot checks** of single creatives in the creative panel against raw API rows (spend, add to carts, Triple Whale orders), and Triple Whale spend against platform spend per platform (shown in the Attribution tab).
5. **Data-quality flags** found while checking: Meta sends no purchases; Google's purchase value is pennies per order; some Meta ads share a name; many Meta sessions in GA4 have no ad tag. The tool shows these instead of hiding them.

## Limits
Rules use thresholds I picked, not Fabergé's targets. Joins depend on IDs and UTM tags; where a session can't be tied to one ad, it is counted as unmatched, not guessed.
