// Pure, deterministic creator tools. No network, no API keys.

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
  const words = clean.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if (line && (line + " " + w).length > maxCharsPerLine) {
      lines.push(line);
      line = w;
    } else {
      line = line ? line + " " + w : w;
    }
  }
  if (line) lines.push(line);
  // Balance two lines when possible so neither is a widow.
  if (lines.length === 2 && Math.abs(lines[0].length - lines[1].length) > 6) {
    const all = clean.split(" ");
    let best = 1;
    let bestDiff = Infinity;
    for (let i = 1; i < all.length; i++) {
      const a = all.slice(0, i).join(" ").length;
      const b = all.slice(i).join(" ").length;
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
  const fits = lines.length <= maxLines && lines.every((l) => l.length <= maxCharsPerLine);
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
): { platform: string; verdict: string; safeBand: string; note: string } {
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
  const tags = hashtags.map((h) => (h.startsWith("#") ? h : "#" + h.replace(/\s+/g, "")));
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
    { rule: "Speaks to one viewer ('you' / 당신 / 너)", pass: /\byou\b|당신|여러분/i.test(t) },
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
