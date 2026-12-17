# Creator Toolkit MCP

[![Creator Toolkit MCP server](https://glama.ai/mcp/connectors/io.github.youngrae-debug/creator-toolkit/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.youngrae-debug/creator-toolkit) [![mcptry](https://mcptry.com/badge/io.github.youngrae-debug/creator-toolkit)](https://mcptry.com/servers/io.github.youngrae-debug/creator-toolkit) [![M8ven Score](https://m8ven.ai/badge/mcp/youngrae-debug/creator-toolkit-mcp)](https://m8ven.ai/mcp/youngrae-debug/creator-toolkit-mcp?s=readme)

**The pre-publish QA gate for AI-agent short-form pipelines.** Ten deterministic tools that check a Reel, Short, or TikTok before it ships — scene timing, subtitle fit, platform safe zones, caption limits, crop math, hook quality, measured media QC, caption-file QC, and a one-call pre-publish gate. Same input, same verdict, every run. No guessing, no hallucinated platform rules.

Built for operators running creator accounts with AI agents (Claude, Cursor, ChatGPT), where a caption hidden under the Instagram UI or a subtitle line that overflows the frame costs a repost.

**Use it hosted (free tier):** https://mcpize.com/mcp/creator-toolkit — Free 100 calls/mo, Pro $5/mo. Get an API key there and point your MCP client at `https://creator-toolkit.mcpize.run/mcp`.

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
| `media_qc_check` | QC a rendered file from ffprobe/loudnorm values: aspect, resolution, fps, duration, codec, -14 LUFS loudness, true peak, leading dead air + FFmpeg repair commands |
| `caption_qc_check` | QC an SRT/VTT file: reading speed (CPS, Korean-aware), flash cues, overlaps, line length |
| `pre_publish_qc` | One-call gate combining media QC + caption QC + subtitle safe-zone; blockers first; pass covers measured inputs and completed coverage only |

## Example

**Example — one call before you post.** A 28s Reel exported at 1080×1920 looked fine, but `pre_publish_qc` returned `verdict: "fail"` (score 60): loudness measured -19.2 LUFS against the -14 target, and subtitles at 82% of frame height would be hidden under the Instagram UI. It returned the exact FFmpeg loudnorm command to fix the audio. After the fixes, the same call returned `verdict: "pass"` (score 100) for the measured inputs. Pass covers checked items only; unchecked or contradictory inputs stay review, and the app preview remains the final check.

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
npm test   # 17 tests
```

Tags: instagram, reels, youtube-shorts, tiktok, subtitles, carousel, captions, hook, safe-zone, creator-tools, mcp-server
