// Pure, deterministic creator tools. No network, no API keys.

/** Count user-perceived characters (emoji/combining marks count once). */
function charLen(s: string): number {
  return Array.from(s).length;
}

export interface TimingScene {
  scene: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  role: string;
}

/** Split a short-form video into a scene timing plan. */
export function reelTimingPlan(
  totalSeconds: number,
  sceneCount: number,
  pace: "fast" | "even" | "calm",
): { scenes: TimingScene[]; avgSceneSec: number; note: string } {
  if (totalSeconds <= 0) throw new Error("totalSeconds must be > 0");
  if (sceneCount < 1) throw new Error("sceneCount must be >= 1");
  const weights: number[] = [];
  for (let i = 0; i < sceneCount; i++) {
    const t = sceneCount === 1 ? 0 : i / (sceneCount - 1);
    if (pace === "fast") weights.push(0.6 + 0.8 * t); // short hook, longer tail
    else if (pace === "calm") weights.push(1.3 - 0.5 * t); // long opening, settle
    else weights.push(1);
  }
  const sum = weights.reduce((a, b) => a + b, 0);
  const scenes: TimingScene[] = [];
  let cursor = 0;
  for (let i = 0; i < sceneCount; i++) {
    const dur = (weights[i] / sum) * totalSeconds;
    const role =
      i === 0 ? "hook" : i === sceneCount - 1 ? "ending / call to action" : "body";
    scenes.push({
      scene: i + 1,
      startSec: round2(cursor),
      endSec: round2(cursor + dur),
      durationSec: round2(dur),
      role,
    });
    cursor += dur;
  }
  // Rounding must not drift the plan away from the requested total.
  const last = scenes[scenes.length - 1];
  last.endSec = round2(totalSeconds);
  last.durationSec = round2(last.endSec - last.startSec);
  return {
    scenes,
    avgSceneSec: round2(totalSeconds / sceneCount),
    note:
      pace === "fast"
        ? "First scene is the shortest: put the strongest visual in scene 1."
        : pace === "calm"
          ? "Long opening take: one place, one movement, let it breathe."
          : "Even pacing: keep one idea per scene.",
  };
}

/** Break subtitle text into balanced lines that fit a vertical video. */
export function subtitleBreak(
  text: string,
  maxCharsPerLine = 16,
  maxLines = 2,
): { lines: string[]; fits: boolean; suggestion: string } {
  const clean = text.trim().replace(/\s+/g, " ");
  if (!clean) return { lines: [], fits: true, suggestion: "Empty text." };
  // Korean captions often have no spaces; chunk over-long words by character.
  const words = clean.split(" ").flatMap((w) => {
    if (charLen(w) <= maxCharsPerLine) return [w];
    const chars = Array.from(w);
    const chunks: string[] = [];
    for (let i = 0; i < chars.length; i += maxCharsPerLine)
      chunks.push(chars.slice(i, i + maxCharsPerLine).join(""));
    return chunks;
  });
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if (line && charLen(line + " " + w) > maxCharsPerLine) {
      lines.push(line);
      line = w;
    } else {
      line = line ? line + " " + w : w;
    }
  }
  if (line) lines.push(line);
  // Balance two lines when possible so neither is a widow.
  if (lines.length === 2 && Math.abs(charLen(lines[0]) - charLen(lines[1])) > 6) {
    const all = clean.split(" ");
    let best = 1;
    let bestDiff = Infinity;
    for (let i = 1; i < all.length; i++) {
      const a = charLen(all.slice(0, i).join(" "));
      const b = charLen(all.slice(i).join(" "));
      if (a <= maxCharsPerLine && b <= maxCharsPerLine && Math.abs(a - b) < bestDiff) {
        bestDiff = Math.abs(a - b);
        best = i;
      }
    }
    if (bestDiff !== Infinity) {
      lines[0] = all.slice(0, best).join(" ");
      lines[1] = all.slice(best).join(" ");
    }
  }
  const fits = lines.length <= maxLines && lines.every((l) => charLen(l) <= maxCharsPerLine);
  return {
    lines,
    fits,
    suggestion: fits
      ? "Fits. Place subtitles in the middle band of a 9:16 frame; the bottom third is covered by platform UI."
      : `Needs ${lines.length} lines at ${maxCharsPerLine} chars. Shorten the text or split it into two subtitle cues.`,
  };
}

const SAFE_ZONES: Record<string, { topPct: number; bottomPct: number; note: string }> = {
  "instagram-reel": {
    topPct: 12.5,
    bottomPct: 25,
    note: "Profile grid crops top/bottom 240px of 1080x1920; caption and buttons cover the bottom third in the Reel view.",
  },
  "youtube-shorts": {
    topPct: 10,
    bottomPct: 22,
    note: "Title, channel row and action buttons cover the bottom; keep key text in the middle band.",
  },
  tiktok: {
    topPct: 10,
    bottomPct: 25,
    note: "Caption, music ticker and right-side buttons cover bottom and right edges.",
  },
};

/** Check whether an element at a vertical position survives platform UI. */
export function safeZoneCheck(
  platform: string,
  topPercent: number,
  heightPercent: number,
): { platform: string; verdict: string; safeBand: string; note: string; basis: string } {
  const z = SAFE_ZONES[platform];
  if (!z) {
    throw new Error(
      `Unknown platform "${platform}". Use one of: ${Object.keys(SAFE_ZONES).join(", ")}`,
    );
  }
  const bottom = topPercent + heightPercent;
  const safeTop = z.topPct;
  const safeBottom = 100 - z.bottomPct;
  const verdict =
    topPercent >= safeTop && bottom <= safeBottom
      ? "safe"
      : bottom <= safeTop || topPercent >= safeBottom
        ? "hidden by UI / crop"
        : "partially covered";
  return {
    platform,
    verdict,
    safeBand: `Keep elements between ${safeTop}% and ${safeBottom}% of frame height.`,
    note: z.note,
    basis: "Recommended safe-zone percentages based on typical platform UI; not a platform guarantee. UI layouts change, so verify in the app preview.",
  };
}

/** Split long text into carousel slides with per-slide character limits. */
export function carouselSplit(
  text: string,
  slideCount: number,
  maxCharsPerSlide = 220,
): { slides: { slide: number; text: string; chars: number; overLimit: boolean }[]; note: string } {
  const sentences = text
    .trim()
    .split(/(?<=[.!?。])\s+/)
    .filter(Boolean);
  if (sentences.length === 0) throw new Error("text is empty");
  const per = Math.max(1, Math.ceil(sentences.length / slideCount));
  const slides = [];
  for (let i = 0; i < slideCount; i++) {
    const chunk = sentences.slice(i * per, (i + 1) * per).join(" ");
    if (!chunk && i > 0) break;
    slides.push({
      slide: i + 1,
      text: chunk,
      chars: chunk.length,
      overLimit: chunk.length > maxCharsPerSlide,
    });
  }
  return {
    slides,
    note: "Slide 1 is the cover: keep it under 8 words if possible. Last slide: summary + one call to action.",
  };
}

const CAPTION_LIMITS: Record<string, { maxChars: number; maxHashtags: number }> = {
  instagram: { maxChars: 2200, maxHashtags: 30 },
  threads: { maxChars: 500, maxHashtags: 1 },
  tiktok: { maxChars: 2200, maxHashtags: 100 },
  "youtube-shorts": { maxChars: 5000, maxHashtags: 15 },
};

/** Assemble and validate a caption for a platform. */
export function captionFormat(
  platform: string,
  hook: string,
  body: string,
  hashtags: string[],
): { caption: string; chars: number; withinLimit: boolean; warnings: string[] } {
  const lim = CAPTION_LIMITS[platform];
  if (!lim) {
    throw new Error(
      `Unknown platform "${platform}". Use one of: ${Object.keys(CAPTION_LIMITS).join(", ")}`,
    );
  }
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const h of hashtags) {
    const cleanTag = h.trim().replace(/^#+/, "").replace(/\s+/g, "");
    if (!cleanTag || seen.has(cleanTag.toLowerCase())) continue;
    seen.add(cleanTag.toLowerCase());
    tags.push("#" + cleanTag);
  }
  const caption = [hook.trim(), body.trim(), tags.join(" ")].filter(Boolean).join("\n\n");
  const warnings: string[] = [];
  if (caption.length > lim.maxChars)
    warnings.push(`Caption is ${caption.length} chars; ${platform} limit is ${lim.maxChars}.`);
  if (tags.length > lim.maxHashtags)
    warnings.push(`${tags.length} hashtags; ${platform} allows ${lim.maxHashtags}.`);
  if (hook.trim().length > 80)
    warnings.push("Hook is over 80 chars; the first line gets truncated in feed. Shorten it.");
  return { caption, chars: caption.length, withinLimit: warnings.length === 0, warnings };
}

/** Compute the largest centered crop box for a target aspect ratio. */
export function aspectCrop(
  sourceWidth: number,
  sourceHeight: number,
  targetRatio: string,
): { cropWidth: number; cropHeight: number; offsetX: number; offsetY: number; scaleTo: string } {
  const m = targetRatio.match(/^(\d+(?:\.\d+)?)[:x](\d+(?:\.\d+)?)$/);
  if (!m) throw new Error('targetRatio must look like "9:16", "4:5" or "1:1"');
  const ratio = parseFloat(m[1]) / parseFloat(m[2]);
  let cropWidth = sourceWidth;
  let cropHeight = Math.round(sourceWidth / ratio);
  if (cropHeight > sourceHeight) {
    cropHeight = sourceHeight;
    cropWidth = Math.round(sourceHeight * ratio);
  }
  // H.264/HEVC need even dimensions; an odd crop box fails or shifts on encode.
  cropWidth = Math.max(2, cropWidth - (cropWidth % 2));
  cropHeight = Math.max(2, cropHeight - (cropHeight % 2));
  return {
    cropWidth,
    cropHeight,
    offsetX: Math.round((sourceWidth - cropWidth) / 2),
    offsetY: Math.round((sourceHeight - cropHeight) / 2),
    scaleTo:
      targetRatio === "9:16"
        ? "1080x1920"
        : targetRatio === "4:5"
          ? "1080x1350"
          : targetRatio === "1:1"
            ? "1080x1080"
            : "keep crop size",
  };
}

/** Rule-based hook checklist score (0-100). Not a virality prediction. */
export function hookScore(text: string): {
  score: number;
  checks: { rule: string; pass: boolean }[];
  fixes: string[];
} {
  const t = text.trim();
  const checks = [
    { rule: "Under 60 characters (readable in 1 second)", pass: t.length > 0 && t.length <= 60 },
    { rule: "Contains a number or specific detail", pass: /\d/.test(t) },
    { rule: "Opens a loop (question, contrast or 'but/why/how')", pass: /[?？]|\b(but|why|how|stop|never|secret)\b|왜|하지만|비밀|멈춰/i.test(t) },
    { rule: "Speaks to one viewer ('you' / 당신 / 너)", pass: /\byou\b|당신|여러분|(^|\s)너(는|가|의|를|도|에게)?(\s|[?!.,]|$)/i.test(t) },
    { rule: "No vague hype words (amazing, best ever, 대박)", pass: !/amazing|best ever|incredible|대박|최고의/i.test(t) },
    { rule: "One idea only (no comma-stacked claims)", pass: (t.match(/,/g) ?? []).length <= 1 },
  ];
  const passed = checks.filter((c) => c.pass).length;
  return {
    score: Math.round((passed / checks.length) * 100),
    checks,
    fixes: checks.filter((c) => !c.pass).map((c) => `Fix: ${c.rule}`),
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// ---------- Pre-publish QC: measured media + caption checks ----------

export interface QcCheck {
  rule: string;
  status: "pass" | "warn" | "fail";
  detail: string;
  fix?: string;
}

export interface MediaQcInput {
  platform: string; // instagram-reel | youtube-shorts | tiktok
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  videoCodec?: string;
  loudnessLufs?: number;
  truePeakDbtp?: number;
  leadingSilenceSec?: number;
  audioIntent?: "present" | "intentional-silence";
}

const DURATION_LIMITS: Record<string, number> = {
  "instagram-reel": 180,
  "youtube-shorts": 180,
  tiktok: 600,
};

function scoreChecks(checks: QcCheck[]): number {
  let score = 100;
  for (const c of checks) {
    if (c.status === "fail") score -= 20;
    else if (c.status === "warn") score -= 7;
  }
  return Math.max(0, score);
}

export interface NotCheckedItem {
  item: string;
  input: string;
  howToMeasure: string;
}

export interface Coverage {
  complete: boolean;
  checked: string[];
  notChecked: NotCheckedItem[];
  notApplicable: string[];
  contradictions: string[];
  note: string;
}

function verdictOf(checks: QcCheck[]): "pass" | "review" | "fail" {
  if (checks.some((c) => c.status === "fail")) return "fail";
  if (checks.some((c) => c.status === "warn")) return "review";
  return "pass";
}

/**
 * QC a rendered short-form file from measured values (ffprobe / loudnorm output).
 * Deterministic thresholds; returns concrete fixes and FFmpeg repair commands.
 */
export function mediaQcCheck(input: MediaQcInput): {
  platform: string;
  score: number;
  verdict: string;
  checks: QcCheck[];
  basis: string;
  coverage: Coverage;
  ffmpegFixCommands: string[];
} {
  const limit = DURATION_LIMITS[input.platform];
  if (!limit) {
    throw new Error(
      `Unknown platform "${input.platform}". Use one of: ${Object.keys(DURATION_LIMITS).join(", ")}`,
    );
  }
  const checks: QcCheck[] = [];
  const cmds: string[] = [];

  const ratio = input.width / input.height;
  const target = 9 / 16;
  checks.push({
    rule: "9:16 vertical aspect",
    status: Math.abs(ratio - target) / target <= 0.01 ? "pass" : "fail",
    detail: `${input.width}x${input.height} (ratio ${ratio.toFixed(3)}, target 0.562)`,
    fix: "Crop/pad to 1080x1920 before export; letterboxed uploads get cropped by the feed.",
  });
  if (Math.abs(ratio - target) / target > 0.01) {
    cmds.push("ffmpeg -i input.mp4 -vf \"crop=ih*9/16:ih,scale=1080:1920\" -c:a copy output.mp4");
  }

  checks.push({
    rule: "Resolution at least 720x1280 (1080x1920 preferred)",
    status: input.width >= 1080 && input.height >= 1920 ? "pass" : input.width >= 720 && input.height >= 1280 ? "warn" : "fail",
    detail: `${input.width}x${input.height}`,
    fix: "Export 1080x1920 and enable highest-quality upload in the app; lower resolutions are re-compressed harder.",
  });

  checks.push({
    rule: "Frame rate 30fps or higher",
    status: input.fps >= 29.9 ? "pass" : input.fps >= 23.9 ? "warn" : "fail", // 29.97/23.976 are nominal 30/24
    detail: `${input.fps}fps`,
    fix: "Export at 30fps minimum for smooth motion on Reels/Shorts/TikTok.",
  });

  checks.push({
    rule: `Duration within ${input.platform} limit (${limit}s)`,
    status: input.durationSec <= limit ? "pass" : "fail",
    detail: `${input.durationSec}s`,
    fix: `Trim to ${limit}s or split into parts.`,
  });

  if (input.videoCodec) {
    const codec = input.videoCodec.toLowerCase();
    checks.push({
      rule: "Video codec H.264 / HEVC / AV1",
      status: ["h264", "hevc", "h265", "av1"].includes(codec) ? "pass" : "warn",
      detail: input.videoCodec,
      fix: "Re-encode to H.264 (yuv420p) for the most predictable platform handling.",
    });
    if (!["h264", "hevc", "h265", "av1"].includes(codec)) {
      cmds.push("ffmpeg -i input.mp4 -c:v libx264 -pix_fmt yuv420p -profile:v high -c:a aac output.mp4");
    }
  }

  if (input.loudnessLufs !== undefined) {
    const dev = Math.abs(input.loudnessLufs - -14);
    checks.push({
      rule: "Integrated loudness near -14 LUFS",
      status: dev <= 2 ? "pass" : dev <= 4 ? "warn" : "fail",
      detail: `${input.loudnessLufs} LUFS (target -14)`,
      fix: "Normalize loudness; platforms turn loud audio down but do not turn quiet audio up.",
    });
    if (dev > 2) {
      cmds.push("ffmpeg -i input.mp4 -af loudnorm=I=-14:TP=-1.5:LRA=11 -c:v copy output.mp4");
    }
  }

  if (input.truePeakDbtp !== undefined) {
    checks.push({
      rule: "True peak at or below -1 dBTP",
      status: input.truePeakDbtp <= -1 ? "pass" : input.truePeakDbtp <= 0 ? "warn" : "fail",
      detail: `${input.truePeakDbtp} dBTP`,
      fix: "Apply a limiter at -1.5 dBTP to avoid clipping after platform re-encode.",
    });
    if (input.truePeakDbtp > -1) {
      cmds.push("ffmpeg -i input.mp4 -af loudnorm=I=-14:TP=-1.5:LRA=11 -c:v copy output.mp4");
    }
  }

  if (input.leadingSilenceSec !== undefined) {
    checks.push({
      rule: "No dead air before the hook (<=0.3s leading silence)",
      status: input.leadingSilenceSec <= 0.3 ? "pass" : input.leadingSilenceSec <= 1 ? "warn" : "fail",
      detail: `${input.leadingSilenceSec}s of leading silence`,
      fix: "Trim leading silence; the first second decides the swipe.",
    });
    if (input.leadingSilenceSec > 0.3) {
      cmds.push("ffmpeg -i input.mp4 -af silenceremove=start_periods=1:start_threshold=-45dB -c:v copy output.mp4");
    }
  }

  const notChecked: NotCheckedItem[] = [];
  if (!input.videoCodec) notChecked.push({ item: "Video codec", input: "videoCodec", howToMeasure: "ffprobe stream codec_name" });
  const intentionalSilence = input.audioIntent === "intentional-silence";
  if (!intentionalSilence && input.loudnessLufs === undefined) notChecked.push({ item: "Integrated loudness", input: "loudnessLufs", howToMeasure: "ffmpeg loudnorm print_format=json, input_i; or set audioIntent=intentional-silence" });
  if (!intentionalSilence && input.truePeakDbtp === undefined) notChecked.push({ item: "True peak", input: "truePeakDbtp", howToMeasure: "ffmpeg loudnorm print_format=json, input_tp; or set audioIntent=intentional-silence" });
  if (!intentionalSilence && input.leadingSilenceSec === undefined) notChecked.push({ item: "Leading silence", input: "leadingSilenceSec", howToMeasure: "ffmpeg silencedetect, first silence_end when silence starts at 0; or set audioIntent=intentional-silence" });
  const contradictions: string[] = [];
  if (intentionalSilence && (input.loudnessLufs !== undefined || input.truePeakDbtp !== undefined || input.leadingSilenceSec !== undefined)) {
    contradictions.push("audioIntent=intentional-silence conflicts with provided audio measurements; remove the declaration or the measurements");
  }
  const baseVerdict = verdictOf(checks);
  return {
    platform: input.platform,
    score: scoreChecks(checks),
    verdict: baseVerdict === "pass" && (notChecked.length > 0 || contradictions.length > 0) ? "review" : baseVerdict,
    checks,
    basis: "Score uses recommended thresholds (fail -20, warn -7) for pre-publish triage; it is not a platform guarantee or a prediction of reach.",
    coverage: {
      complete: notChecked.length === 0 && contradictions.length === 0,
      checked: checks.map((c) => c.rule),
      notChecked,
      notApplicable: intentionalSilence && contradictions.length === 0 ? ["Audio loudness, true peak, leading silence: intentional silence declared"] : [],
      contradictions,
      note: notChecked.length === 0
        ? "All media checks ran. Score covers every media item."
        : "Score covers checked items only. Unchecked or contradictory items are not a pass; resolve them for a complete verdict.",
    },
    ffmpegFixCommands: cmds,
  };
}

interface Cue {
  index: number;
  startSec: number;
  endSec: number;
  lines: string[];
}

function parseTimestamp(ts: string): number {
  const m = ts.trim().match(/(?:(\d+):)?(\d+):(\d+)[,.](\d+)/);
  if (!m) return NaN;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, "0").slice(0, 3)) / 1000;
}

export function parseCaptions(text: string): Cue[] {
  const cues: Cue[] = [];
  const blocks = text.replace(/\r\n/g, "\n").split(/\n\s*\n/);
  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    const tsLine = lines.findIndex((l) => l.includes("-->"));
    if (tsLine === -1) continue;
    const [start, end] = lines[tsLine].split("-->");
    const startSec = parseTimestamp(start);
    const endSec = parseTimestamp(end);
    if (Number.isNaN(startSec) || Number.isNaN(endSec)) continue;
    const body = lines
      .slice(tsLine + 1)
      .map((l) => l.replace(/<[^>]+>/g, "").trim())
      .filter(Boolean);
    cues.push({ index: cues.length + 1, startSec, endSec, lines: body });
  }
  return cues;
}

/**
 * QC an SRT/VTT caption file: reading speed (CPS), flash cues, overlaps,
 * line count/length. Korean defaults to a stricter CPS and line length.
 */
export function captionQcCheck(
  captionText: string,
  language: "ko" | "en" = "en",
  maxCharsPerLine?: number,
): {
  cueCount: number;
  score: number;
  verdict: string;
  maxCps: number;
  avgCps: number;
  issues: { cue: number; kind: string; status: string; detail: string; fix: string }[];
} {
  const cues = parseCaptions(captionText);
  const maxCpsLimit = language === "ko" ? 17 : 20;
  const lineLimit = maxCharsPerLine ?? (language === "ko" ? 16 : 32);
  const issues: { cue: number; kind: string; status: string; detail: string; fix: string }[] = [];

  if (cues.length === 0) {
    return {
      cueCount: 0,
      score: 0,
      verdict: "fail",
      maxCps: 0,
      avgCps: 0,
      issues: [{ cue: 0, kind: "no-cues", status: "fail", detail: "No SRT/VTT cues could be parsed.", fix: "Check the file is valid SRT or VTT with --> timestamps." }],
    };
  }

  let cpsSum = 0;
  let maxCps = 0;
  cues.forEach((cue, i) => {
    const dur = cue.endSec - cue.startSec;
    const chars = charLen(cue.lines.join(" "));
    const cps = dur > 0 ? chars / dur : Infinity;
    cpsSum += Math.min(cps, 99);
    maxCps = Math.max(maxCps, Math.min(cps, 99));

    if (dur <= 0) {
      issues.push({ cue: cue.index, kind: "invalid-duration", status: "fail", detail: `Cue ends at ${cue.endSec.toFixed(2)}s, at or before its start ${cue.startSec.toFixed(2)}s.`, fix: "Fix the timestamps so the cue ends after it starts." });
    } else if (dur < 0.5) {
      issues.push({ cue: cue.index, kind: "flash-cue", status: "fail", detail: `Cue shows for ${dur.toFixed(2)}s; viewers cannot read it.`, fix: "Extend to at least 0.8s or merge with the next cue." });
    }
    if (cue.lines.length === 0) {
      issues.push({ cue: cue.index, kind: "empty-cue", status: "warn", detail: "Cue has timestamps but no text.", fix: "Remove the empty cue or add its text." });
    }
    if (dur > 0 && cps > maxCpsLimit) {
      issues.push({ cue: cue.index, kind: "reading-speed", status: "fail", detail: `${cps.toFixed(1)} chars/sec exceeds ${maxCpsLimit} CPS (${language}).`, fix: "Shorten the line or give the cue more time." });
    } else if (dur > 0 && cps > maxCpsLimit * 0.85) {
      issues.push({ cue: cue.index, kind: "reading-speed", status: "warn", detail: `${cps.toFixed(1)} chars/sec is close to the ${maxCpsLimit} CPS limit.`, fix: "Trim a few characters for comfort." });
    }
    if (cue.lines.length > 2) {
      issues.push({ cue: cue.index, kind: "too-many-lines", status: "warn", detail: `${cue.lines.length} lines in one cue.`, fix: "Keep at most 2 lines; split the cue." });
    }
    for (const line of cue.lines) {
      if (charLen(line) > lineLimit) {
        issues.push({ cue: cue.index, kind: "line-too-long", status: "warn", detail: `Line is ${charLen(line)} chars (limit ${lineLimit}): "${line.slice(0, 40)}..."`, fix: "Break the line or shorten it so it fits the vertical frame." });
      }
    }
    const next = cues[i + 1];
    if (next && next.startSec < cue.endSec) {
      issues.push({ cue: cue.index, kind: "overlap", status: "fail", detail: `Cue ends at ${cue.endSec.toFixed(2)}s but next starts at ${next.startSec.toFixed(2)}s.`, fix: "End this cue before the next one starts." });
    }
  });

  const checks: QcCheck[] = issues.map((i) => ({
    rule: i.kind,
    status: i.status as QcCheck["status"],
    detail: i.detail,
  }));
  return {
    cueCount: cues.length,
    score: scoreChecks(checks),
    verdict: verdictOf(checks),
    maxCps: round2(maxCps),
    avgCps: round2(cpsSum / cues.length),
    issues,
  };
}

/**
 * One-call pre-publish gate: media QC + caption QC + subtitle safe-zone.
 * Returns a single verdict with blockers first.
 */
export function prePublishQc(input: MediaQcInput & {
  captionText?: string;
  captionIntent?: "present" | "none-intentional";
  captionLanguage?: "ko" | "en";
  subtitleTopPercent?: number;
  subtitleHeightPercent?: number;
}): {
  score: number;
  verdict: string;
  blockers: string[];
  basis: string;
  coverage: Coverage;
  media: ReturnType<typeof mediaQcCheck>;
  captions: ReturnType<typeof captionQcCheck> | null;
  safeZone: ReturnType<typeof safeZoneCheck> | null;
} {
  const media = mediaQcCheck(input);
  const captions = input.captionText
    ? captionQcCheck(input.captionText, input.captionLanguage ?? "en")
    : null;
  const safeZone =
    input.subtitleTopPercent !== undefined
      ? safeZoneCheck(input.platform, input.subtitleTopPercent, input.subtitleHeightPercent ?? 8)
      : null;

  // Height-omitted boundary classification: an assumed height must not
  // manufacture a fail when the outcome depends on the real height.
  const zone = SAFE_ZONES[input.platform] ?? SAFE_ZONES["instagram-reel"];
  const safeTop = zone.topPct;
  const safeBottom = 100 - zone.bottomPct;
  const heightOmitted = input.subtitleTopPercent !== undefined && input.subtitleHeightPercent === undefined;
  const top = input.subtitleTopPercent ?? -1;
  const heightDependent = heightOmitted && top >= safeTop && top < safeBottom;
  const topPartialCertain = heightOmitted && top < safeTop;

  const blockers: string[] = [];
  for (const c of media.checks) if (c.status === "fail") blockers.push(`media: ${c.rule} — ${c.detail}`);
  if (captions) for (const i of captions.issues) if (i.status === "fail") blockers.push(`caption cue ${i.cue}: ${i.detail}`);
  if (safeZone && safeZone.verdict !== "safe" && !heightDependent) {
    blockers.push(topPartialCertain
      ? `safe-zone: subtitle top at ${top}% starts in the top UI zone, so partial covering is certain regardless of height; measure subtitleHeightPercent for the full extent. ${safeZone.safeBand}`
      : `safe-zone: subtitles ${safeZone.verdict}. ${safeZone.safeBand}`);
  }

  const parts = [media.score];
  if (captions) parts.push(captions.score);
  if (safeZone && !heightDependent && !topPartialCertain) parts.push(safeZone.verdict === "safe" ? 100 : safeZone.verdict === "partially covered" ? 60 : 20);
  const score = Math.round(parts.reduce((a, b) => a + b, 0) / parts.length);
  const notChecked: NotCheckedItem[] = [...media.coverage.notChecked];
  const noCaptionsIntended = input.captionIntent === "none-intentional";
  const contradictions: string[] = [...media.coverage.contradictions];
  if (noCaptionsIntended && (input.captionText || input.subtitleTopPercent !== undefined)) {
    contradictions.push("captionIntent=none-intentional conflicts with provided caption text or subtitle position; remove the declaration or the caption inputs");
  }
  if (!noCaptionsIntended && input.subtitleTopPercent !== undefined && input.subtitleHeightPercent === undefined) {
    notChecked.push({ item: "Subtitle height (assumed 8% for safe-zone estimate)", input: "subtitleHeightPercent", howToMeasure: "Measure subtitle block height as percent of frame height; the 8% assumption is not a measurement" });
  }
  if (!noCaptionsIntended && input.subtitleTopPercent === undefined && input.subtitleHeightPercent !== undefined) {
    notChecked.push({ item: "Subtitle top position", input: "subtitleTopPercent", howToMeasure: "Measure subtitle top edge as percent of frame height" });
  }
  if (!captions && !noCaptionsIntended) notChecked.push({ item: "Caption file QC", input: "captionText", howToMeasure: "Provide the SRT/VTT caption text; or set captionIntent=none-intentional" });
  if (!safeZone && !noCaptionsIntended) notChecked.push({ item: "Subtitle safe zone", input: "subtitleTopPercent", howToMeasure: "Measure subtitle top position as percent of frame height; or set captionIntent=none-intentional" });
  const checked = [
    ...media.coverage.checked.map((r) => `media: ${r}`),
    ...(captions ? ["captions: reading speed, flash cues, overlaps, line length"] : []),
    ...(safeZone ? [heightDependent ? "safe-zone: estimated with assumed 8% height (not measured)" : "safe-zone: subtitle position vs platform UI"] : []),
  ];
  const subVerdicts = [media.verdict, captions?.verdict, heightDependent ? undefined : safeZone?.verdict];
  const verdict = blockers.length > 0 || subVerdicts.includes("fail")
    ? "fail"
    : notChecked.length > 0 || contradictions.length > 0 || subVerdicts.includes("review") || safeZone?.verdict === "partially covered"
      ? "review"
      : score >= 90 ? "pass" : "review";
  return {
    score,
    verdict,
    blockers,
    basis: "Score averages checked parts using recommended thresholds; verdict inherits the worst sub-verdict. Recommended guidance, not a platform guarantee.",
    coverage: {
      complete: notChecked.length === 0 && contradictions.length === 0,
      checked,
      notChecked,
      notApplicable: [
        ...media.coverage.notApplicable,
        ...(noCaptionsIntended && !contradictions.some((c) => c.startsWith("captionIntent")) ? ["Caption QC and subtitle safe zone: no captions intended declared"] : []),
      ],
      contradictions,
      note: notChecked.length === 0 && contradictions.length === 0
        ? "All applicable pre-publish checks ran."
        : "Score covers checked items only. Unchecked or contradictory items cannot pass; verdict is review unless a measured blocker makes it fail.",
    },
    media,
    captions,
    safeZone,
  };
}
