# How I worked with AI  (Sandbox data)

## Tools I used
* **Claude Code** (Anthropic; models Claude Opus 5.5 and Claude Fable 5.1) in my terminal: read the sandbox APIs, wrote all the code and these documents, ran the checks, reviewed screens with headless-browser screenshots, and ran separate AI code and security reviews of its own work.
* **Playwright with headless Chrome**: screenshots for review, PDF checks, and a small test host for the in-chat panel.
* **GitHub and Vercel**: private repository, live site, hourly data refresh (GitHub Actions) and private Vercel Blob storage.
* **For the video** (made in a separate Claude Code session): a scripted 4K screen take of the live site with Playwright in Chrome; **Recordly** for the cursor and export; a real screen recording of the **ChatGPT** desktop app using our MCP; motion graphics in HTML with **GSAP**; an **ElevenLabs** AI voice-over with English subtitles; **ffmpeg** to assemble; hosted unlisted on **YouTube**.
* **Inside the tool, no AI makes the numbers or the advice.** Summaries, fatigue flags and next steps are fixed rules in code (`public/js/insights.js`). Two optional AI parts: a "Summarise with AI" button (off until a provider is chosen in Settings; it sends only that section's figures and labels the answer with the provider and model), and an MCP server so ChatGPT or Claude can answer from the same stored numbers.

## Where I decided
* A separate, small tool rather than part of my own product, so the repository holds only this entry.
* The look: I rejected five AI-made designs as generic, picked two reference dashboards myself, and reviewed every section one by one (blocks, colours, logos, readable text).
* Keeping the data honest: Triple Whale Triple Attribution, lifetime window, as the default, with the platform, Triple Whale and GA4 numbers shown side by side instead of picking one truth.
* Storing the data: after a rate-limit bug, I chose to read the APIs once an hour, save the result and have everything read the saved copy.
* MCP: the AI's first version opened a panel on every answer; I changed it so answers are text and a panel opens only when someone asks to see something. I dropped a team-management idea and made a Connect AI page anyone can use.
* The video: an AI voice, a real ChatGPT clip, and the script and shots approved by me before recording.

## Where the AI decided, and I checked
How to read and join the four APIs, the funnel-stage rules, the metric definitions and which chart metrics can be mixed. Each rule is visible in the tool (hover a stage, a column or a "–").

## How I checked the numbers
1. **Against the raw APIs.** `npm run verify` (39 checks) and `npm run verify:deep` (159 checks: every channel, all five Triple Whale models, funnel steps, GA4, Meta reach per ad, daily and weekly series) ask the APIs directly and compare with the dashboard. All match, on my machine and on the live site, including after the new week arrived on 5 November.
2. **Bugs the checks found, now fixed.** Meta was £115 short until deleted and archived ads were requested too. A code review found the comparison showing spend +44% instead of +34% and funnel rates mixing two sources. In use, Meta's "too many calls" reply made one chat show £0 for a creative that had spent £1,689; storing the data fixed it, tested by forcing the error.
3. **The AI chat tools.** `npm run mcp:check` (45 checks) compares every MCP answer with the dashboard, and I compared on-screen funnel rates, stage winners and channel changes with the MCP answers.
4. **What the data cannot say.** Meta sends no purchases; Google's purchase values are pennies; some Meta ads share a name; many GA4 sessions have no ad tag. The tool shows these instead of hiding them.

## Limits
Rules use thresholds I picked, not Fabergé's targets. Joins depend on IDs and UTM tags; a session that can't be tied to one ad is counted as unmatched, not guessed.
