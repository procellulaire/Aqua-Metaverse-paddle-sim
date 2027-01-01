import test from "node:test";
import assert from "node:assert/strict";
import { HISTORICAL_SWELLS, SPOT_VIDEOS, swellsForSpot, videosForSpot } from "../src/data/historicalSwells";
import { SPOTS } from "../src/spots";

test("every spot has at least one verified past swell of the matching track", () => {
  for (const spot of SPOTS) {
    const events = swellsForSpot(spot.id);
    assert.ok(events.length >= 1, `${spot.id} needs a past swell`);
    for (const event of events) {
      assert.equal(event.track, spot.track);
      assert.equal(event.swellKind, spot.track === "lake" ? "wind-swell" : "groundswell");
      assert.equal(event.reconstructed, true);
      assert.match(event.date, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(event.hsM > 0 && event.tpS > 0);
    }
  }
});

test("lake wind-swell events stay off ocean spots and ocean groundswell stays off the lake", () => {
  const lakeIds = new Set(SPOTS.filter((s) => s.track === "lake").map((s) => s.id));
  const oceanIds = new Set(SPOTS.filter((s) => s.track === "ocean").map((s) => s.id));
  for (const event of HISTORICAL_SWELLS) {
    if (event.swellKind === "wind-swell") assert.equal(lakeIds.has(event.spotId), true);
    if (event.swellKind === "groundswell") assert.equal(oceanIds.has(event.spotId), true);
  }
});

test("listed videos belong to a known spot and use verified YouTube watch URLs", () => {
  const ids = new Set(SPOTS.map((s) => s.id));
  for (const video of SPOT_VIDEOS) {
    assert.equal(ids.has(video.spotId), true);
    assert.equal(video.url, `https://www.youtube.com/watch?v=${video.videoId}`);
  }
  assert.equal(videosForSpot("presquile").length, 0);
  assert.ok(videosForSpot("sandbanks").length >= 1);
  assert.ok(videosForSpot("nazare").length >= 1);
  assert.ok(videosForSpot("waimea").length >= 1);
});
