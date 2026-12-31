import test from "node:test";
import assert from "node:assert/strict";
import { coachHint, createRider } from "../src/sim/rider";
import { controlRows } from "../src/ui/controls";
import { takeoffActive, wantsTouchUi } from "../src/ui/touch";

test("touch UI is requested on a phone-sized screen", () => {
  assert.equal(wantsTouchUi(390, false, 0), true);
  assert.equal(wantsTouchUi(1440, false, 0), false);
  assert.equal(wantsTouchUi(1440, true, 5), true);
});

test("a short pop-up tap still counts during the input buffer", () => {
  assert.equal(takeoffActive(false, 1000, 900), true);
  assert.equal(takeoffActive(false, 1000, 1000), false);
  assert.equal(takeoffActive(true, 0, 5000), true);
});

test("touch control labels replace the keyboard card", () => {
  const rows = controlRows("touch");
  assert.ok(rows.some((row) => row.keys === "Paddle"));
  assert.ok(rows.some((row) => row.keys === "Pop up"));
  assert.equal(rows.some((row) => row.keys === "W / ↑"), false);
});

test("coach hints name touch buttons when the phone overlay is active", () => {
  const rider = createRider(0, 20, 45);
  const surf = { height: 0.2, dx: 0.04, dz: 0.01, vx: 0, vy: 0, vz: 0, foam: 0.1, depth: 3 };
  assert.match(coachHint(rider, surf, true, true), /Paddle|Pop up/);
  assert.match(coachHint(rider, surf, true, false), /W|Space|click/);
});
