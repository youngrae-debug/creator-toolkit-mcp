import assert from "node:assert";
import test from "node:test";
import {
  aspectCrop,
  captionFormat,
  carouselSplit,
  hookScore,
  reelTimingPlan,
  safeZoneCheck,
  subtitleBreak,
} from "../dist/tools.js";

test("reelTimingPlan sums to total, fast hook is shortest", () => {
  const p = reelTimingPlan(60, 14, "fast");
  assert.equal(p.scenes.length, 14);
  assert.ok(Math.abs(p.scenes[13].endSec - 60) < 0.05);
  assert.ok(p.scenes[0].durationSec < p.scenes[13].durationSec);
  assert.equal(p.scenes[0].role, "hook");
});

test("subtitleBreak fits Korean line and flags overflow", () => {
  const ok = subtitleBreak("우리가 머문 모든 순간", 16, 2);
  assert.equal(ok.fits, true);
  const long = subtitleBreak("이 문장은 자막 한 줄에 들어가기에는 너무 길어서 여러 줄이 필요합니다 정말로요", 10, 2);
  assert.equal(long.fits, false);
});

test("safeZoneCheck verdicts", () => {
  assert.equal(safeZoneCheck("instagram-reel", 40, 10).verdict, "safe");
  assert.equal(safeZoneCheck("instagram-reel", 85, 10).verdict, "hidden by UI / crop");
  assert.equal(safeZoneCheck("instagram-reel", 70, 10).verdict, "partially covered");
  assert.throws(() => safeZoneCheck("myspace", 40, 10));
});

test("carouselSplit distributes sentences", () => {
  const r = carouselSplit("One. Two. Three. Four. Five. Six.", 3, 220);
  assert.equal(r.slides.length, 3);
  assert.ok(r.slides.every((s) => !s.overLimit));
});

test("captionFormat validates limits", () => {
  const ok = captionFormat("instagram", "Hook line", "Body", ["reels", "#film"]);
  assert.equal(ok.withinLimit, true);
  assert.ok(ok.caption.includes("#reels #film"));
  const bad = captionFormat("threads", "x".repeat(600), "", []);
  assert.equal(bad.withinLimit, false);
});

test("aspectCrop 16:9 to 9:16", () => {
  const c = aspectCrop(1920, 1080, "9:16");
  assert.equal(c.cropHeight, 1080);
  assert.equal(c.cropWidth, 608);
  assert.equal(c.scaleTo, "1080x1920");
});

test("hookScore rewards specific open loop", () => {
  const good = hookScore("Why your first 3 seconds lose 70% of viewers");
  const bad = hookScore("Amazing best ever incredible video, you will love it, watch now, subscribe");
  assert.ok(good.score > bad.score);
});

import { captionQcCheck, mediaQcCheck, prePublishQc } from "../dist/tools.js";

test("mediaQcCheck passes a clean 1080x1920 render", () => {
  const r = mediaQcCheck({
    platform: "instagram-reel", width: 1080, height: 1920, fps: 30,
    durationSec: 27, videoCodec: "h264", loudnessLufs: -14.2,
    truePeakDbtp: -1.5, leadingSilenceSec: 0.1,
  });
  assert.equal(r.verdict, "pass");
  assert.equal(r.score, 100);
});

test("mediaQcCheck fails wrong aspect, quiet audio, dead air with ffmpeg fixes", () => {
  const r = mediaQcCheck({
    platform: "youtube-shorts", width: 1920, height: 1080, fps: 24,
    durationSec: 200, loudnessLufs: -24, truePeakDbtp: 0.5, leadingSilenceSec: 2,
  });
  assert.equal(r.verdict, "fail");
  assert.ok(r.ffmpegFixCommands.some((c) => c.includes("loudnorm")));
  assert.ok(r.ffmpegFixCommands.some((c) => c.includes("crop")));
});

test("captionQcCheck flags flash cue, fast CPS and overlap (Korean)", () => {
  const srt = [
    "1", "00:00:00,000 --> 00:00:00,300", "너무 빨리 지나가는 자막입니다", "",
    "2", "00:00:00,200 --> 00:00:02,000", "겹치는 자막", "",
    "3", "00:00:02,500 --> 00:00:04,500", "정상 자막", "",
  ].join("\n");
  const r = captionQcCheck(srt, "ko");
  assert.equal(r.cueCount, 3);
  assert.equal(r.verdict, "fail");
  const kinds = r.issues.map((i) => i.kind);
  assert.ok(kinds.includes("flash-cue"));
  assert.ok(kinds.includes("overlap"));
});

test("captionQcCheck passes readable English captions", () => {
  const srt = "1\n00:00:00,000 --> 00:00:02,000\nWe stayed a little longer\n\n2\n00:00:02,200 --> 00:00:04,200\nin the evening light\n";
  const r = captionQcCheck(srt, "en");
  assert.equal(r.verdict, "pass");
});

test("prePublishQc combines media, captions and safe zone", () => {
  const good = prePublishQc({
    platform: "instagram-reel", width: 1080, height: 1920, fps: 30,
    durationSec: 27, videoCodec: "h264", loudnessLufs: -14, truePeakDbtp: -1.5, leadingSilenceSec: 0.1,
    captionText: "1\n00:00:00,000 --> 00:00:02,000\n우리가 머문 순간\n",
    captionLanguage: "ko", subtitleTopPercent: 45, subtitleHeightPercent: 8,
  });
  assert.equal(good.verdict, "pass");
  assert.equal(good.blockers.length, 0);

  const bad = prePublishQc({
    platform: "instagram-reel", width: 1080, height: 1920, fps: 30,
    durationSec: 27, subtitleTopPercent: 88,
  });
  assert.equal(bad.verdict, "fail");
  assert.ok(bad.blockers.some((b) => b.includes("safe-zone")));
});

test("detail: 29.97fps is nominal 30, not a warning", () => {
  const r = mediaQcCheck({ platform: "instagram-reel", width: 1080, height: 1920, fps: 29.97, durationSec: 27 });
  assert.equal(r.checks.find((c) => c.rule.includes("Frame")).status, "pass");
});

test("detail: spaceless Korean subtitle chunks by character", () => {
  const r = subtitleBreak("우리가머문모든순간은영화속주인공이었어요", 16, 2);
  assert.ok(r.lines.every((l) => Array.from(l).length <= 16));
  assert.equal(r.fits, true);
});

test("detail: hashtags are cleaned and deduped", () => {
  const r = captionFormat("instagram", "Hook", "", ["#my tag", "reels", "Reels", " ", "#"]);
  assert.ok(r.caption.includes("#mytag #reels"));
  assert.ok(!r.caption.includes("# #"));
});

test("detail: crop box uses even dimensions for codecs", () => {
  const c = aspectCrop(1000, 1000, "9:16");
  assert.equal(c.cropWidth % 2, 0);
  assert.equal(c.cropHeight % 2, 0);
});

test("detail: hook direct address, timestamp padding, invalid cue", () => {
  assert.ok(hookScore("너는 왜 3초 만에 나가?").checks[3].pass);
  const bad = captionQcCheck("1\n00:00:03,000 --> 00:00:01,000\nhello\n", "en");
  assert.ok(bad.issues.some((i) => i.kind === "invalid-duration"));
  assert.ok(!bad.issues.some((i) => i.detail.includes("Infinity")));
});

test("mediaQcCheck incomplete coverage is review, not pass", () => {
  const r = mediaQcCheck({
    platform: "instagram-reel", width: 1080, height: 1920, fps: 30, durationSec: 27,
  });
  assert.equal(r.score, 100);
  assert.equal(r.verdict, "review");
  assert.equal(r.coverage.complete, false);
  assert.deepEqual(
    r.coverage.notChecked.map((i) => i.input),
    ["videoCodec", "loudnessLufs", "truePeakDbtp", "leadingSilenceSec"],
  );
  assert.ok(r.coverage.checked.length >= 4);
});

test("prePublishQc incomplete coverage lists missing caption and safe zone", () => {
  const r = prePublishQc({
    platform: "youtube-shorts", width: 1080, height: 1920, fps: 30,
    durationSec: 27, videoCodec: "h264", loudnessLufs: -14.2,
    truePeakDbtp: -1.5, leadingSilenceSec: 0.1,
  });
  assert.equal(r.verdict, "review");
  assert.equal(r.coverage.complete, false);
  assert.deepEqual(
    r.coverage.notChecked.map((i) => i.input),
    ["captionText", "subtitleTopPercent"],
  );
});

test("prePublishQc inherits worst sub-verdict: 24fps warning is not buried", () => {
  const r = prePublishQc({
    platform: "instagram-reel", width: 1080, height: 1920, fps: 24,
    durationSec: 27, videoCodec: "h264", loudnessLufs: -14.2,
    truePeakDbtp: -1.5, leadingSilenceSec: 0.1,
    captionText: "1\n00:00:00,000 --> 00:00:02,000\nWe stayed a little longer\n",
    captionLanguage: "en", subtitleTopPercent: 45,
  });
  assert.equal(r.media.verdict, "review");
  assert.equal(r.verdict, "review");
  assert.ok(r.basis.includes("recommended"));
});

test("intentional silence and no captions can complete coverage", () => {
  const r = prePublishQc({
    platform: "instagram-reel", width: 1080, height: 1920, fps: 30,
    durationSec: 27, videoCodec: "h264",
    audioIntent: "intentional-silence", captionIntent: "none-intentional",
  });
  assert.equal(r.coverage.complete, true);
  assert.equal(r.verdict, "pass");
  assert.ok(r.coverage.notApplicable.some((c) => c.includes("intentional silence")));
  assert.ok(r.coverage.notApplicable.some((c) => c.includes("no captions intended")));
});

test("subtitle height omission is an assumption, not complete coverage", () => {
  const r = prePublishQc({
    platform: "instagram-reel", width: 1080, height: 1920, fps: 30,
    durationSec: 27, videoCodec: "h264", loudnessLufs: -14.2,
    truePeakDbtp: -1.5, leadingSilenceSec: 0.1,
    captionText: "1\n00:00:00,000 --> 00:00:02,000\nWe stayed a little longer\n",
    captionLanguage: "en", subtitleTopPercent: 66,
  });
  assert.equal(r.verdict, "review");
  assert.equal(r.coverage.complete, false);
  assert.ok(r.coverage.notChecked.some((i) => i.input === "subtitleHeightPercent"));
});

test("intent declarations contradicting measurements stay review", () => {
  const silent = prePublishQc({
    platform: "instagram-reel", width: 1080, height: 1920, fps: 30,
    durationSec: 27, videoCodec: "h264", loudnessLufs: -14,
    audioIntent: "intentional-silence", captionIntent: "none-intentional",
  });
  assert.equal(silent.verdict, "review");
  assert.ok(silent.coverage.contradictions.length >= 1);
  const captioned = prePublishQc({
    platform: "instagram-reel", width: 1080, height: 1920, fps: 30,
    durationSec: 27, videoCodec: "h264",
    audioIntent: "intentional-silence", captionIntent: "none-intentional",
    captionText: "1\n00:00:00,000 --> 00:00:02,000\nHello\n",
  });
  assert.equal(captioned.verdict, "review");
  assert.ok(captioned.coverage.contradictions.some((c) => c.startsWith("captionIntent")));
});

test("height-omitted boundary cases do not manufacture fail or pass", () => {
  const base = {
    platform: "instagram-reel", width: 1080, height: 1920, fps: 30,
    durationSec: 27, videoCodec: "h264", loudnessLufs: -14.2,
    truePeakDbtp: -1.5, leadingSilenceSec: 0.1,
    captionText: "1\n00:00:00,000 --> 00:00:02,000\nWe stayed a little longer\n",
    captionLanguage: "en",
  };
  assert.equal(prePublishQc({ ...base, subtitleTopPercent: 72 }).verdict, "review");
  assert.equal(prePublishQc({ ...base, subtitleTopPercent: 72, subtitleHeightPercent: 2 }).verdict, "pass");
  assert.equal(prePublishQc({ ...base, subtitleTopPercent: 82 }).verdict, "fail");
  assert.equal(prePublishQc({ ...base, subtitleTopPercent: 72, loudnessLufs: -19.2 }).verdict, "fail");
  const topZone = prePublishQc({ ...base, subtitleTopPercent: 5 });
  assert.equal(topZone.verdict, "fail");
  assert.ok(topZone.blockers.some((b) => b.includes("partial covering is certain")));
});
