# Breakline

Browser 3D surf simulator for Lake Ontario wind swell and ocean breaks. The first vertical slice loads **Sandbanks** with live Open-Meteo conditions, a past/now/forecast scrubber, tunable board physics, and a playable chase or first-person camera. Presqu'ile and four ocean spots (Nazaré, Mavericks, Waimea, Jaws) use the same renderer with a separate ocean wave track.

## Run

```bash
npm install
npm test
npm run build
npm start
```

The production server listens on `0.0.0.0:$PORT` (default `4173`) and serves the built app plus `/api/conditions`.

GitHub Pages build. The workflow sets `PAGES_BASE` from the repository name, so a later rename does not need a hardcoded path:

```bash
npm run build:pages
```

The Pages workflow builds and deploys on every push to `main`. The scheduled cache workflow commits refreshed snapshots with `GITHUB_TOKEN`, which does not start that Pages push trigger, so a successful cache run starts Pages through `workflow_run` and publishes the updated `main` snapshots. Live Open-Meteo, NOAA, and USGS requests run in the browser. The NTWC tsunami feed has no CORS headers, so Pages uses `public/data/hazards.json`, refreshed by the scheduled cache workflow. If a live request fails, the app falls back to `public/data/conditions-<spot>.json`.

Live site: `https://procellulaire.github.io/Aqua-Metaverse-paddle-sim/`

The full simulator is the Pages root. The self-contained Sandbanks HTML5 demo stays at `https://procellulaire.github.io/Aqua-Metaverse-paddle-sim/sandbanks-demo.html`. That demo is the Outlet section only; other spots stay locked in that file.

Development:

```bash
npm run dev
```

Vite serves the UI on port `5173` and proxies `/api` to the cache server on `8787`.

## What you can do

- Switch spots: Sandbanks, Presqu'ile, Nazaré, Mavericks, Waimea, Jaws. A location switch pauses the session and offers live data or a verified past swell for that spot, plus related videos when they are available.
- Scrub hourly conditions from three past days through seven forecast days.
- Drive the sea with live data or scenarios: classic southwest lake swell, XL groundswell, tsunami train, rogue set.
- Edit board length, width, thickness, volume, rocker, rails, bottom, tail, fins, construction, and glass weight. Presets follow the Great Lakes design study: lake egg, lake fish, shortboard, longboard, gun, and a 10'3" lake SUP fish.
- Watch the ride: Follow, Overhead, Cockpit, or Free. **W** paddle, **A/D** turn, **Space** paddle stroke and pop up on the face, **Enter** pop up, **Shift** pump or e-fin throttle, **S** stall, **Ctrl** duck dive, **Q** cutback, **R** lineup. On a phone, use the on-screen Paddle / Left / Right / Pop up / Stall / Pump buttons. Session, map, radar, and wind stay available without covering the rider.
- Fit 1–4 electric fins, a battery, and compare twin vs single vs quad layouts on the same southwest lake swell. Defaults are a twin Blue Robotics T200-class pair plus an unpowered centre tracking fin. A Bixpy K-1-class preset is also in `public/data/efin-presets.json`. Thruster numbers are adjustable estimates.

## Physics models

Lake and ocean share rendering, terrain, the board engine, and the UI. Wave generation and water density stay on separate tracks.

### Lake track

Fetch-limited wind swell, typically 2–8 s, steep and close-spaced. The spectrum is a JONSWAP shape with peak enhancement `γ = 5`, narrower directional spread than open ocean, plus a short wind-chop partition when wind is up. Fresh-water density is about 1000 kg/m³ and peaks near 4 °C, so the same board sits lower while paddling than it would in salt water.

### Ocean track

Multi-partition field: primary swell, optional secondary swell, and wind sea. Swell partitions use a milder JONSWAP peak and tight directional spread so lines stay organized. Groundswell periods of 10–20 s are the default when the feed reports them. Optional tsunami and rogue scenarios add a long-period train or a focused large wave on top of the background sea.

### Shared wave transform

Each spectral component is a Gerstner wave. Finite-depth wavenumber comes from the linear dispersion relation. Amplitude shoals with a phase-speed ratio and is capped near the McCowan breaking limit `H ≈ 0.78 h`. Direction bends toward the local shore normal as depth drops. Foam is a slope and `H/h` heuristic.

This is a real-time approximation, not CFD, not a Boussinesq solver, and not a spectral wave model run on the GPU.

### Terrain

Offshore and coastal elevations come from GEBCO 2020 grids stored in `public/data`. Lake Ontario depths are GEBCO elevation relative to a 74.6 m lake surface. GEBCO is about 450 m resolution, so the last ~180 m of beach slope and a simple bar pattern are reconstructed. If a grid fails to load, a procedural facing-beach fallback is used.

### Board physics

A parametric shape derives area, mass, buoyancy, paddle sink, planing speed, glide, drag, turn rate, hold, chop handling, and pearl risk. Fresh versus salt density changes buoyancy. Surfboards use an 80 kg rider plus suit mass. The lake SUP uses a 125 kg all-up estimate: 90 kg rider, 10 kg winter suit and gear, about 15 kg board, and drive plus battery. The numbers are a ride-feel model for comparing shapes, not a tank-tested hydrofoil polar.

### Electric fins

The lake SUP can carry 1, 2, 3, or 4 powered fins. The recommended default is a twin: two drives under the tail, one each side, plus an unpowered centre tracking fin. Each unit has a position along the board and an offset from the stringer, plus max thrust in kgf or N, electrical power, efficiency, unpowered drag, and weight. Product presets cover a Blue Robotics T200-class drive, using the published 16 V thrust and power curve (5.25 kgf and 390 W at full throttle), and a Bixpy K-1-class drive (up to 17.2 kgf, 1.3 kg). Design-study estimates put cruise at 6–8 kgf and 400–600 W around 8–9 km/h, takeoff bursts at 10–17 kgf, and a 400–650 Wh battery for 30–60 min. A battery drains with throttle and reports remaining runtime. Twin and quad layouts can steer with differential thrust. Thrust is added to the existing glide model: mass, fresh-water buoyancy, planing, drag, and trim from battery and fin placement. Auto-catch uses an 8–10 km/h takeoff estimate while the HUD still shows wave celerity; **Space** still forces a takeoff. Compare twin vs single vs quad on the same southwest lake swell to log time-to-catch, top speed, runtime, and stability. All thruster figures are labelled adjustable estimates and live in `public/data/efin-presets.json`. Lake and ocean wave tracks stay separate.

## Data sources

Primary scrubber feeds. The local server proxies and caches them for eight minutes. The GitHub Pages build fetches the CORS-enabled feeds directly in the browser:

- Open-Meteo Marine: `https://marine-api.open-meteo.com/v1/marine` with `past_days=3` and `forecast_days=7`
- Open-Meteo Weather: `https://api.open-meteo.com/v1/forecast`, with `https://historical-forecast-api.open-meteo.com/v1/forecast` as the fallback when the forecast endpoint is rate-limited

Lake water temperature: Open-Meteo SST is often empty on Lake Ontario, so the app tries NOAA CO-OPS stations 9052058, 9052000, and 9052030, then falls back to 5.5 °C.

Hazard strip:

- NTWC atom: `https://www.tsunami.gov/events/xml/PAAQAtom.xml`
- USGS M4.5+ week: `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson`

Lake Ontario NDBC buoys are usually offline in winter. The app does not depend on them.

Other feeds verified for this project, not yet wired into the scrubber: NWS Buffalo marine products, Environment Canada marine collections, NOAA GLWU Great Lakes WW3 bulletins, NOAA GFS-Wave GRIB2, NDBC `latest_obs`, PTWC atom, IPMA warnings.

Open-Meteo wave height is model significant wave height, not the breaking face.

## Next steps

1. Pull NWS Buffalo GLF/NSH text and Environment Canada marine items into the lake HUD beside Open-Meteo.
2. Decode a GLWU or GFS-Wave GRIB2 partition at the spot instead of relying only on Open-Meteo's blended marine product.
3. Replace the reconstructed surf zone with a higher-resolution nearshore DEM or a surveyed bar profile for Sandbanks and Presqu'ile.
4. Add a second-order or Boussinesq nearshore step for set grouping and infragravity on the ocean track.
5. Log ride metrics (paddle sink, makeable takeoffs, speed) so lake board recipes can be compared against sessions.
6. Wire IPMA and NWS high-surf products into the ocean hazard strip.
7. Replace the electric-fin estimates in `public/data/efin-presets.json` with measured thrust, power, and battery figures from on-water tests.
