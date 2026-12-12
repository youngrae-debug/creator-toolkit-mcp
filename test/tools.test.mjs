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
