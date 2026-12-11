# DeltaView: daily satellite maps of the Romanian Black Sea coast

**Live site:** https://www.thedeltaviewproject.com

The website of **DeltaView Andromeda**, a ROSPIN 2026 Satellite Data Processing Masterclass project. Every day it shows chlorophyll-a and turbidity between Sulina and Vama Veche, from Sentinel-3 OLCI (300 m) via Copernicus Marine. It also shows our local chlorophyll correction, a 1 / 3 / 7-day forecast, and a check of the maps against lab samples and buoys.

**What is on the page**

- **Map:** chlorophyll-a and turbidity for each day, the last 7 days and the field-campaign days. Each map also shows which day every pixel comes from.
- **Validation:** satellite against 57 lab stations (GEM 2021, GEM 2022, ASTRA 2025), turbidity against EMODnet samples, and chlorophyll against the EUXINUS coastal buoys.
- **Storm:** the 6-8 February 2020 storm, when the area with turbidity above 2 FNU grew about 7 times.
- **Forecast:** chlorophyll 1, 3 and 7 days ahead.
- **Project:** aims, methods step by step, limits and possible improvements, in Romanian and English.

**How it updates**

The GitHub Action `update-maps.yml` runs every day at 10:07 UTC:

1. `pipeline/build_days.py` downloads the newest Copernicus L3 / L4 chlorophyll and L3 reflectance. It saves one small PNG per day (L3 chl, L4 chl, turbidity) and `index.json`.
2. `pipeline/forecast.py` makes the 1 / 3 / 7-day forecast. The forecast model is fitted once by `pipeline/fit_forecast.py`.
3. The maps are saved on the `data` branch, then the page (`site/`) and the maps are published to GitHub Pages.

You can also start it by hand (Actions → Update maps → Run workflow):
- fill in `start` / `end` to backfill older days;
- tick `events` to make the campaign and storm days;
- tick `fit_forecast` to fit the forecast again.

A push that changes `site/` only republishes the page.

It needs the repository secrets `CMEMS_USER` and `CMEMS_PASSWORD` (Copernicus Marine account).

**Repository layout**

| folder | what is inside |
|---|---|
| `site/` | the page: `index.html`, `app.js` (maps and charts), `hero.js` (top figure), `texts.js` (all texts, RO + EN), `static/` (campaign-day maps, buoy data) |
| `pipeline/` | daily download, map building, forecast; `config.json` holds the grid, datasets and the fitted local line |
| `tools/` | one-off scripts: turbidity check, hero figure |
| `.github/workflows/` | daily update and turbidity check |

**Methods in short**

- **Chlorophyll-a:** taken from the Copernicus Black Sea product. Our local correction is a line, `log10(chl) = a + b·log10(satellite)`, fitted on 57 lab stations. Typical error is 41% with L3 and 51% with L4.
- **Turbidity:** computed from water reflectance with Nechad et al. (2009), switching to the infrared band in very turbid water (Novoa et al., 2017). Against EMODnet samples: ×0.94, typical error ×1.6, r = 0.76 (17 samples).
- **Forecast:** the normal value for the date plus a share of the recent anomaly, with weights per season and zone. It is within ×1.5 of the L4 map for 83% / 75% / 69% of the sea at 1 / 3 / 7 days.

**Related**

- Analysis notebooks 01-04 (data, matchups, local correction, forecast): https://github.com/MihaelaCatan04/Satellite-Data-Masterclass
- Turbidity, satellite data and validation: https://github.com/catalingabrielcioroiu/deltaview

**Team Andromeda**

- **Cătălin-Gabriel Cioroiu:** satellite data, turbidity, validation, original website texts
- **Mihaela Catan:** local correction, forecast, machine learning, daily pipeline

Data: Copernicus Marine Service, SeaDataNet, EMODnet Chemistry, GeoEcoMar (GEM campaigns), EUXINUS buoys.
