import test from "node:test";
import assert from "node:assert/strict";
import { crestPeaks, formatLatLng, localToLatLng, upcomingCrests } from "../src/ui/dashboard";
import {
  captureAccessToken,
  loginUrl,
  photoUrlFromUser,
  profileFromUser,
  readTokenFromUrl,
  stripTokenFromUrl,
} from "../src/data/profile";
import { buildSpectrum } from "../src/physics/spectrum";
import { emptyWaveField } from "../src/physics/waves";
import { SPOTS } from "../src/spots";

test("rider position converts to the spot latitude and longitude", () => {
  const spot = SPOTS[0];
  const origin = localToLatLng(spot, 0, 0);
  assert.equal(origin.lat, spot.lat);
  assert.equal(origin.lng, spot.lng);
  const north = localToLatLng(spot, 0, -111.32);
  assert.ok(north.lat > spot.lat);
  assert.match(formatLatLng(spot.lat, spot.lng), /N/);
});

test("crest peaks pick local maxima along the incoming ray", () => {
  const peaks = crestPeaks([
    { distanceM: 0, heightM: 0.1 },
    { distanceM: 6, heightM: 0.4 },
    { distanceM: 12, heightM: 0.2 },
    { distanceM: 18, heightM: 0.05 },
    { distanceM: 24, heightM: 0.5 },
    { distanceM: 30, heightM: 0.1 },
  ]);
  assert.equal(peaks.length, 2);
  assert.equal(peaks[0].distanceM, 6);
  assert.equal(peaks[1].distanceM, 24);
});

test("wave radar finds upcoming crests on a lake spectrum", () => {
  const waves = emptyWaveField();
  waves.waves = buildSpectrum({ track: "lake", hs: 1.15, tp: 5.4, fromDeg: 225, windMs: 9, seed: 42 });
  const terrain = {
    sampleDepth: () => 3.2,
    sampleGrad: () => ({ dx: 0, dz: 0 }),
  };
  const crests = upcomingCrests(waves, terrain, 0, 80, 4, 225, 5.4);
  assert.ok(crests.length >= 1, `crests ${crests.length}`);
  assert.ok(crests[0].etaS >= 0);
  assert.ok(crests[0].heightM > 0.08);
});

test("social profile uses a photo when one is present and otherwise stays empty", () => {
  assert.equal(photoUrlFromUser({ email: "rider@example.com" }), null);
  assert.equal(
    photoUrlFromUser({ picture: "https://lh3.googleusercontent.com/a/photo" }),
    "https://lh3.googleusercontent.com/a/photo",
  );
  const profile = profileFromUser({
    email: "rider@example.com",
    full_name: "Lake Rider",
    data: { avatar_url: "https://media.base44.com/images/public/rider.jpg" },
  });
  assert.equal(profile.signedIn, true);
  assert.equal(profile.name, "Lake Rider");
  assert.equal(profile.photoUrl, "https://media.base44.com/images/public/rider.jpg");
});

test("sign-on token is read from the return URL and then stripped", () => {
  const href = "https://procellulaire.github.io/Aqua-Metaverse-paddle-sim/?access_token=abc123&is_new_user=false";
  assert.equal(readTokenFromUrl(href), "abc123");
  assert.equal(stripTokenFromUrl(href), "https://procellulaire.github.io/Aqua-Metaverse-paddle-sim/");
  const store = new Map<string, string>();
  const storage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
  assert.equal(captureAccessToken(storage, href), "abc123");
  assert.match(loginUrl("https://example.com/breakline/"), /from_url=/);
});
