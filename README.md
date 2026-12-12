# Creator Toolkit MCP

Short-form creator tools for AI assistants (Claude, Cursor, ChatGPT). Deterministic, no API keys, no network calls.

## Tools

| Tool | What it does |
|---|---|
| `reel_timing_plan` | Scene-by-scene timing for a Reel/Short/TikTok (fast / even / calm pacing) |
| `subtitle_break` | Balanced subtitle lines for vertical video, Korean + English |
| `safe_zone_check` | Will this text survive Instagram Reel / YouTube Shorts / TikTok UI and grid cropping? |
| `carousel_split` | Split text into carousel slides with character limits |
| `caption_format` | Assemble + validate captions and hashtags per platform |
| `aspect_crop` | Centered crop box math for 9:16, 4:5, 1:1 conversions |
| `hook_score` | Rule-based hook checklist score with concrete fixes |

## Run locally (stdio)

```bash
npm ci && npm run build
node dist/index.js
```

## Run as HTTP (MCPize / remote)

```bash
PORT=8080 node dist/index.js
# POST /mcp  (Streamable HTTP, stateless)
# GET  /health
```

## Deploy to MCPize

```bash
npm install -g mcpize
mcpize login        # account owner does this once
mcpize deploy
```

Suggested pricing: $9/month subscription or $0.01 per call. Creator keeps 80%.

## Listing copy

**Title:** Creator Toolkit — Reel Timing, Safe Zones, Subtitles & Hook Scoring

**Description:** Seven deterministic tools that stop AI assistants from guessing creator math: scene timing plans for 10-60s vertical videos, subtitle line breaking that fits the frame, platform safe-zone checks (Instagram grid crop, Shorts/TikTok UI), carousel slide splitting, caption and hashtag limit validation, aspect-ratio crop boxes, and a hook checklist scorer. Built from real short-form production rules. No API keys, instant answers.

**Tags:** instagram, reels, youtube-shorts, tiktok, subtitles, carousel, captions, video, creator, social-media

## Test

```bash
npm test   # 7 tests
```
