# DeltaView Andromeda: algae in the Romanian Black Sea, today and in the next days (WIP)

Project for the **Satellite Data Processing Masterclass Ideathon** by the Romanian Space Initiative (ROSPIN), 2026. Track: Scientific Research, Oceans, Coasts & Maritime.

**The idea:** satellites see the colour of the sea every day, and greener water means more algae (chlorophyll-a, or chl-a). The Danube feeds the Romanian coast with nutrients, so algal blooms are common there. This project uses real water samples to make satellite chl-a reliable on this coast, then forecasts it a few days ahead.

**What's inside**

`DeltaView_Final.ipynb` is the full pipeline in one notebook:

- **A. Lab samples:** cleans the in situ chl-a from GeoEcoMar cruises (2021, 2022) and SeaDataNet ASTRA (2025). This is the "truth".
- **B. Satellite data:** downloads Sentinel-3 OLCI L2, Copernicus Black Sea L3 and L4, and 12 years (2014 to 2025) of Danube and sea drivers (salinity, currents, river inflow, wind, temperature)
- **C. Matching:** pairs every sample with the satellite pixels above it (within ±1 day, 5x5 box)
- **Part 1, today's map:** a simple local correction of Sentinel-3, compared with every existing product
- **Part 2, forecast:** a CNN predicts the map 1, 3 and 7 days ahead, with and without Danube information, compared with standard methods
- **Part 3:** our forecast compared with the official Copernicus Black Sea model (NEMO-BAMHBI)

**Key results**

- Raw Sentinel-3 reads chl-a **3–4× too high** on this coast. A simple local correction brings the typical error down to **about 38–42%** with almost no bias. This is more accurate than Copernicus L4 and comparable to or better than the official regional L3 product.
- The CNN forecast beats all standard methods at 1, 3 and 7 days (on test years 2024–2025), but only modestly
- Adding Danube information barely changes the map forecast, but it tends to improve bloom warnings
- The forecast matches the satellite maps better than the Copernicus model's same-day estimate does. This doesn't prove it predicts the real sea better, because the CNN was trained on those same satellite maps.

**How to run**

1. Open the notebook in Colab. Data and results are stored in Google Drive.
2. Add these Colab Secrets: `CDSE_USER` and `CDSE_PASSWORD` (Copernicus Data Space), and `CMEMS_USER` and `CMEMS_PASSWORD` (Copernicus Marine).
3. Upload the in situ files (the two GEM Excel files and the SeaDataNet zip) to `/content`. They are not included in this repo.
4. Run all cells. Anything already downloaded or trained is skipped. A full run takes about 30–60 minutes, and a GPU speeds up Part 2.

Main libraries: `pandas`, `numpy`, `xarray`, `matplotlib`, `cartopy`, `scipy`, `scikit-learn`, `torch`, `copernicusmarine`.

**Team:** Mihaela Catan, Cătălin-Gabriel Cioroiu

**License:** MIT

**Live website (GitHub Pages, updated daily)**

`site/` is the page, `pipeline/build_days.py` makes the maps, `.github/workflows/update-maps.yml` runs it every day at 12:07 (Chișinău).

- Each day is saved as one PNG on the `data` branch: red = Copernicus L3, green = Copernicus L4, both as delivered (log scale, 0.05–50 mg/m³).
- The page applies our local line (`pipeline/config.json` → `local_line`), builds the 7-day composite and the lab check in the browser.
- Change the line: edit `local_line` in `pipeline/config.json`; the next daily run publishes it, no re-download needed.

One-time setup:
1. Settings → Secrets and variables → Actions: add `CMEMS_USER` and `CMEMS_PASSWORD` (Copernicus Marine login).
2. Settings → Pages → Source: **GitHub Actions**.
3. Actions → Update maps → Run workflow: tick **events** once, then run again with start `2025-01-01` (backfill). After that it runs by itself.
