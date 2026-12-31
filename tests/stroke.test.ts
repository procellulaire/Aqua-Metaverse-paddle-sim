import test from "node:test";
import assert from "node:assert/strict";
import { CATCH_FRAME, StrokeClock, STROKE_DURATION, strokeDrive } from "../src/sim/stroke";

test("a requested stroke runs catch, power, and a splash at the catch", () => {
  const clock = new StrokeClock();
  assert.equal(clock.request(), true);
  let sawCatch = false;
  let sawSplash = false;
  let peak = 0;
  for (let t = 0; t < STROKE_DURATION + 0.05; t += 1 / 60) {
    const sample = clock.update(1 / 60);
    if (sample.catch) sawCatch = true;
    if (sample.splash) sawSplash = true;
    peak = Math.max(peak, sample.power);
  }
  assert.equal(sawCatch, true);
  assert.equal(sawSplash, true);
  assert.ok(peak > 0.8, `power ${peak}`);
  assert.equal(clock.strokes, 1);
  assert.equal(clock.active, false);
});

test("holding paddle keeps a drive pulse only while a stroke is active or held", () => {
  const idle = strokeDrive(
    { active: false, phase: 0, frame: 0, side: 1, catch: false, power: 0, splash: false, justStarted: false },
    false,
  );
  const held = strokeDrive(
    { active: false, phase: 0, frame: 0, side: 1, catch: false, power: 0, splash: false, justStarted: false },
    true,
  );
  assert.equal(idle, 0);
  assert.ok(held > 0);
  assert.ok(CATCH_FRAME > 0);
});
