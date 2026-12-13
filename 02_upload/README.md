# Iran ClimateScope — Rainfall v2

Fresh static GitHub Pages project. Open index.html via HTTP (not file://).

- Real monthly rainfall: CHIRPS V3 and ERA5-Land 1986–2024; native IMERG V07 1998–2024.
- Leaflet 1.9.4, pinned CDN dependency; base map optional, off by default.
- Original 0.1° grid and center-based province mask, clipped to the supplied GAUL 2025 polygon. No interpolation.
- 1/3/6/12 month rolling sums; anomaly and percent normal use 1999–2020, 22 complete reference years.
- Five station locations and gridded estimates only; no raw station observations, drought data or forecasts.
- Gray = missing or uncovered boundary fragments, not zero.
- Sources and boundary attribution: see rainfall.html and data/manifest.json.

Deployment: extract release ZIP, upload the CONTENTS of 01_upload, commit, then the CONTENTS of 02_upload, commit; enable Pages main /(root). Keep both uploads at repository root.
