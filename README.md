# Creator Toolkit MCP

**The pre-publish QA gate for AI-agent short-form pipelines.** Seven deterministic tools that check a Reel, Short, or TikTok before it ships — scene timing, subtitle fit, platform safe zones, caption limits, crop math, hook quality. Same input, same verdict, every run. No guessing, no hallucinated platform rules.

Built for operators running creator accounts with AI agents (Claude, Cursor, ChatGPT), where a caption hidden under the Instagram UI or a subtitle line that overflows the frame costs a repost.

**Use it hosted (free tier):** https://mcpize.com/mcp/creator-toolkit — Free 100 calls/mo, Pro unlimited. Get an API key there and point your MCP client at `https://creator-toolkit.mcpize.run/mcp`.

## Tools

| Tool | What it checks |
|---|---|
| `reel_timing_plan` | Scene-by-scene timing for a Reel/Short/TikTok (fast / even / calm pacing) |
| `subtitle_break` | Balanced subtitle lines for vertical video, Korean + English |
| `safe_zone_check` | Will this text survive Instagram Reel / YouTube Shorts / TikTok UI and grid cropping? |
| `carousel_split` | Split text into carousel slides with character limits |
| `caption_format` | Assemble + validate captions and hashtags per platform |
| `aspect_crop` | Centered crop box math for 9:16, 4:5, 1:1 conversions |
| `hook_score` | Rule-based hook checklist score with concrete fixes |

## Example

`safe_zone_check` with an element at 85% height on Instagram Reel returns a "hidden by UI / crop" verdict with the exact safe bounds — the kind of platform rule an LLM routinely gets wrong.

`hook_score` on "The secret to doubling your sales in under a week." returns score 67 with per-check pass/fail and concrete fixes (add a number, speak to one viewer).

## Run locally (stdio)

```bash
npm ci && npm run build
node dist/index.js
```

## Run as HTTP (remote)

```bash
PORT=8080 node dist/index.js
# POST /mcp  (Streamable HTTP, stateless)
# GET  /health
```

No external API keys, no network calls in tool logic, no data stored.

## Test

```bash
npm test   # 7 tests
```

Tags: instagram, reels, youtube-shorts, tiktok, subtitles, carousel, captions, hook, safe-zone, creator-tools, mcp-server
