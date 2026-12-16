#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express from "express";
import { z } from "zod";
import { aspectCrop, captionFormat, captionQcCheck, carouselSplit, hookScore, mediaQcCheck, prePublishQc, reelTimingPlan, safeZoneCheck, subtitleBreak, } from "./tools.js";
function buildServer() {
    const server = new McpServer({ name: "creator-toolkit", version: "1.2.4" }, {
        instructions: "Pre-publish QA gate for short-form video. Before posting a Reel/Short/TikTok, call pre_publish_qc with ffprobe/loudnorm measurements and caption text if available. Treat verdict=pass as covering only the measured inputs and completed coverage; fix blockers first, resolve review items, then re-check and verify in the app preview. Use media_qc_check or caption_qc_check for single-aspect checks, safe_zone_check for on-screen text placement, hook_score for the opening line. All tools are read-only and deterministic: same input, same verdict.",
    });
    const ann = (title) => ({
        title,
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
    });
    const text = (v) => ({
        content: [{ type: "text", text: JSON.stringify(v, null, 2) }],
        structuredContent: v,
    });
    server.registerTool("reel_timing_plan", {
        description: "Creator Toolkit: Purpose: split a short-form video into a scene-by-scene timing plan with start/end seconds and roles (hook, body, ending). Use when planning a Reel/Short/TikTok structure before editing. Pace fast = short hook scene, calm = long opening take, even = equal scenes. Read-only, deterministic, no network. For checking a finished file use media_qc_check instead.",
        annotations: ann("Reel Timing Plan"),
        inputSchema: {
            totalSeconds: z.number().positive().describe("Total video length in seconds"),
            sceneCount: z.number().int().min(1).max(60).describe("Number of scenes"),
            pace: z.enum(["fast", "even", "calm"]).default("even").describe("Scene pacing: fast hook, even split, or calm long opening"),
        },
    }, async ({ totalSeconds, sceneCount, pace }) => text(reelTimingPlan(totalSeconds, sceneCount, pace)));
    server.registerTool("subtitle_break", {
        description: "Creator Toolkit: Purpose: break subtitle text into balanced lines for vertical video (default max 16 chars/line, 2 lines) and report whether it fits or must split into two cues. Use when writing on-screen subtitles. Supports Korean and English. Read-only, deterministic, no network. For checking an existing SRT/VTT file use caption_qc_check instead.",
        annotations: ann("Subtitle Line Break"),
        inputSchema: {
            text: z.string().describe("Subtitle text (Korean or English)"),
            maxCharsPerLine: z.number().int().min(6).max(60).default(16).describe("Max characters per subtitle line"),
            maxLines: z.number().int().min(1).max(4).default(2).describe("Max subtitle lines per cue"),
        },
    }, async ({ text: t, maxCharsPerLine, maxLines }) => text(subtitleBreak(t, maxCharsPerLine, maxLines)));
    server.registerTool("safe_zone_check", {
        description: "Creator Toolkit: Purpose: check whether on-screen text/graphics at a given vertical position survive platform UI and profile-grid cropping on instagram-reel, youtube-shorts, or tiktok. Use before placing titles or subtitles. Positions are percent of frame height from the top. Read-only, deterministic, no network. For the full pre-post gate use pre_publish_qc instead.",
        annotations: ann("Safe Zone Check"),
        inputSchema: {
            platform: z.enum(["instagram-reel", "youtube-shorts", "tiktok"]).describe("Target platform"),
            topPercent: z.number().min(0).max(100).describe("Element top edge, % from frame top"),
            heightPercent: z.number().min(0).max(100).describe("Element height, % of frame height"),
        },
    }, async ({ platform, topPercent, heightPercent }) => text(safeZoneCheck(platform, topPercent, heightPercent)));
    server.registerTool("carousel_split", {
        description: "Creator Toolkit: Purpose: split long text into Instagram carousel slides by sentence, with per-slide character counts and over-limit flags. Use when turning a post or script into a carousel. Read-only, deterministic, no network. For caption text under the post use caption_format instead.",
        annotations: ann("Carousel Split"),
        inputSchema: {
            text: z.string().describe("Full carousel text"),
            slideCount: z.number().int().min(1).max(20).describe("Number of slides"),
            maxCharsPerSlide: z.number().int().min(40).max(2000).default(220).describe("Max characters per carousel slide"),
        },
    }, async ({ text: t, slideCount, maxCharsPerSlide }) => text(carouselSplit(t, slideCount, maxCharsPerSlide)));
    server.registerTool("caption_format", {
        description: "Creator Toolkit: Purpose: assemble a caption (hook + body + hashtags) and validate it against platform limits for instagram, threads, tiktok, or youtube-shorts. Use before posting to avoid truncation or hashtag overflow. Read-only, deterministic, no network. For on-screen subtitle lines use subtitle_break instead.",
        annotations: ann("Caption Format"),
        inputSchema: {
            platform: z.enum(["instagram", "threads", "tiktok", "youtube-shorts"]).describe("Target platform"),
            hook: z.string().describe("First line"),
            body: z.string().default("").describe("Caption body after the hook line"),
            hashtags: z.array(z.string()).default([]).describe("Hashtags without #"),
        },
    }, async ({ platform, hook, body, hashtags }) => text(captionFormat(platform, hook, body, hashtags)));
    server.registerTool("aspect_crop", {
        description: "Creator Toolkit: Purpose: compute the largest centered crop box to convert a source frame to a target aspect ratio such as 9:16, 4:5, or 1:1, plus the recommended export size. Use when reframing footage for vertical platforms. Read-only, deterministic, no network.",
        annotations: ann("Aspect Crop"),
        inputSchema: {
            sourceWidth: z.number().int().positive().describe("Source width in pixels"),
            sourceHeight: z.number().int().positive().describe("Source height in pixels"),
            targetRatio: z.string().describe('e.g. "9:16"'),
        },
    }, async ({ sourceWidth, sourceHeight, targetRatio }) => text(aspectCrop(sourceWidth, sourceHeight, targetRatio)));
    server.registerTool("hook_score", {
        description: "Creator Toolkit: Purpose: score a short-form hook line 0-100 against a rule checklist (length, specificity, open loop, direct address, no vague hype, one idea) with concrete fixes. Use when drafting the first line or first 2 seconds. Not a virality prediction. Read-only, deterministic, no network.",
        annotations: ann("Hook Score"),
        inputSchema: { text: z.string().describe("Hook line to score") },
    }, async ({ text: t }) => text(hookScore(t)));
    const mediaShape = {
        platform: z.enum(["instagram-reel", "youtube-shorts", "tiktok"]).describe("Target platform"),
        width: z.number().int().positive().describe("Video width in pixels"),
        height: z.number().int().positive().describe("Video height in pixels"),
        fps: z.number().positive().describe("Frames per second"),
        durationSec: z.number().positive().describe("Duration in seconds"),
        videoCodec: z.string().optional().describe('e.g. "h264" from ffprobe'),
        loudnessLufs: z.number().optional().describe("Integrated loudness, target -14 LUFS"),
        truePeakDbtp: z.number().optional().describe("True peak, should be <= -1 dBTP"),
        leadingSilenceSec: z.number().min(0).optional().describe("Silence before first audio"),
        audioIntent: z.enum(["present", "intentional-silence"]).optional().describe("Set intentional-silence for a deliberately silent video so loudness checks are skipped by declaration"),
    };
    server.registerTool("media_qc_check", {
        description: "Creator Toolkit: Purpose: QC a rendered Reel/Short/TikTok file from measured values (ffprobe + loudnorm): 9:16 aspect, resolution, fps, duration limit, codec, loudness vs -14 LUFS, true peak, leading dead air. Use after rendering, before posting. Returns score, pass/review/fail verdict, coverage (checked vs notChecked items; incomplete coverage is review, never pass), per-check fixes and ready-to-run FFmpeg repair commands. Read-only, deterministic, no network. For media+captions+safe-zone together use pre_publish_qc instead.",
        annotations: ann("Media QC Check"),
        inputSchema: mediaShape,
    }, async (input) => text(mediaQcCheck(input)));
    server.registerTool("caption_qc_check", {
        description: "Creator Toolkit: Purpose: QC an SRT/VTT caption file before publishing: reading speed (CPS, stricter for Korean), flash cues under 0.5s, overlaps, line count and line length for vertical video. Use when a caption file exists. Returns score, verdict and per-cue issues with fixes. Read-only, deterministic, no network. For breaking new subtitle text into lines use subtitle_break instead.",
        annotations: ann("Caption QC Check"),
        inputSchema: {
            captionText: z.string().describe("Full SRT or VTT file contents"),
            language: z.enum(["ko", "en"]).default("en").describe("Caption language; ko uses stricter reading-speed limits"),
            maxCharsPerLine: z.number().int().min(6).max(60).optional().describe("Max characters per caption line; defaults by language"),
        },
    }, async ({ captionText, language, maxCharsPerLine }) => text(captionQcCheck(captionText, language, maxCharsPerLine)));
    server.registerTool("pre_publish_qc", {
        description: "Creator Toolkit: Purpose: one-call pre-publish gate for AI-agent pipelines combining media QC, caption QC, and subtitle safe-zone into a single verdict. Use immediately before posting; blockers are listed first, coverage lists checked vs notChecked items and incomplete or contradictory coverage stays review; pass covers measured inputs only. Same input, same verdict, every run. Read-only, deterministic, no network. For single-aspect checks use media_qc_check or caption_qc_check instead.",
        annotations: ann("Pre-Publish QC Gate"),
        inputSchema: {
            ...mediaShape,
            captionText: z.string().optional().describe("Optional SRT/VTT contents"),
            captionIntent: z.enum(["present", "none-intentional"]).optional().describe("Set none-intentional for a video deliberately without captions so caption and safe-zone checks are skipped by declaration"),
            captionLanguage: z.enum(["ko", "en"]).default("en").describe("Caption language; ko uses stricter reading-speed limits"),
            subtitleTopPercent: z.number().min(0).max(100).optional().describe("Subtitle top edge, % from frame top"),
            subtitleHeightPercent: z.number().min(0).max(100).optional().describe("Subtitle block height, % of frame height"),
        },
    }, async (input) => text(prePublishQc(input)));
    server.registerPrompt("pre-publish-check", {
        title: "Pre-publish check",
        description: "Workflow template: run the full pre-publish QC gate before posting a short-form video.",
        argsSchema: {
            platform: z.enum(["instagram-reel", "youtube-shorts", "tiktok"]).describe("Target platform"),
        },
    }, async ({ platform }) => ({
        messages: [
            {
                role: "user",
                content: {
                    type: "text",
                    text: `Before posting this ${platform} video, measure it with ffprobe and loudnorm, then call pre_publish_qc with the measurements and caption text. Fix every blocker, resolve review and coverage items, re-check, and verify in the app preview before posting.`,
                },
            },
        ],
    }));
    server.registerResource("platform-rules", "creator-toolkit://platform-rules", {
        title: "Platform rules",
        description: "Safe-zone bands and caption limits used by Creator Toolkit checks.",
        mimeType: "text/markdown",
    }, async (uri) => ({
        contents: [
            {
                uri: uri.href,
                mimeType: "text/markdown",
                text: [
                    "# Platform rules (Creator Toolkit)",
                    "",
                    "## Safe zones (percent of frame height from top)",
                    "- instagram-reel: keep text between 12.5% and 75%; profile grid crops top/bottom 240px of 1920.",
                    "- youtube-shorts: keep text between 10% and 78%.",
                    "- tiktok: keep text between 10% and 75%.",
                    "",
                    "## Caption limits",
                    "- instagram: 2200 chars, 30 hashtags. threads: 500 chars, 1 hashtag.",
                    "- tiktok: 2200 chars. youtube-shorts: 5000 chars (title 100).",
                    "",
                    "## Media targets",
                    "- 1080x1920, 30fps+, H.264, loudness -14 LUFS, true peak <= -1 dBTP, no leading dead air.",
                ].join("\n"),
            },
        ],
    }));
    return server;
}
async function main() {
    const port = process.env.PORT ? Number(process.env.PORT) : undefined;
    if (port || process.argv.includes("--http")) {
        const app = express();
        app.use(express.json());
        app.get("/health", (_req, res) => res.json({ ok: true }));
        app.post("/mcp", async (req, res) => {
            const server = buildServer();
            const transport = new StreamableHTTPServerTransport({
                sessionIdGenerator: undefined,
            });
            res.on("close", () => {
                transport.close();
                server.close();
            });
            await server.connect(transport);
            await transport.handleRequest(req, res, req.body);
        });
        app.listen(port ?? 8080, () => {
            console.error(`creator-toolkit MCP listening on ${port ?? 8080}`);
        });
    }
    else {
        const server = buildServer();
        await server.connect(new StdioServerTransport());
    }
}
main().catch((err) => {
    console.error(err);
    process.exit(1);
});
