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
    durationSec: 27, loudnessLufs: -14, truePeakDbtp: -1.5,
    captionText: "1\n00:00:00,000 --> 00:00:02,000\n우리가 머문 순간\n",
    captionLanguage: "ko", subtitleTopPercent: 45,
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
