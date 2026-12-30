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

Development:

```bash
npm run dev
```

Vite serves the UI on port `5173` and proxies `/api` to the cache server on `8787`.

## What you can do

- Switch spots: Sandbanks, Presqu'ile, Nazaré, Mavericks, Waimea, Jaws.
- Scrub hourly conditions from three past days through seven forecast days.
- Drive the sea with live data or scenarios: classic southwest lake swell, XL groundswell, tsunami train, rogue set.
- Edit board length, width, thickness, volume, rocker, rails, bottom, tail, fins, construction, and glass weight. Presets follow the Great Lakes design study: lake egg, lake fish, shortboard, longboard, gun.
- Watch the ride: orbit observer, chase cam, or first person. **W** paddle, **A/D** turn, **Space** takeoff.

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

A parametric shape derives area, mass, buoyancy, paddle sink, planing speed, glide, drag, turn rate, hold, chop handling, and pearl risk. Fresh versus salt density changes buoyancy. Rider mass is 80 kg; a cold-water suit adds extra mass. The numbers are a ride-feel model for comparing shapes, not a tank-tested hydrofoil polar.

## Data sources

Primary scrubber feeds, proxied and cached for eight minutes:

- Open-Meteo Marine: `https://marine-api.open-meteo.com/v1/marine` with `past_days=3` and `forecast_days=7`
- Open-Meteo Weather: `https://api.open-meteo.com/v1/forecast`, with `https://historical-forecast-api.open-meteo.com/v1/forecast` as the fallback when the forecast endpoint is rate-limited

Lake water temperature: Open-Meteo SST is often empty on Lake Ontario, so the proxy tries NOAA CO-OPS stations 9052000, 9052030, and 9052058, then falls back to 5.5 °C.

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
