"""DeltaView - daily forecast (notebook 04, forecast_from + 4.3).

Takes the newest Copernicus L4 map as "today", applies the seasonal formula for 1, 3 and 7 days ahead,
applies our L4 line (config.json -> local_line.l4) to today and to every forecast,
and saves the four maps on the page grid: data/forecast/h0.png, h1.png, h3.png, h7.png + data/forecast/forecast.json.
"""
import argparse
import datetime as dt
import json
import os
from pathlib import Path

import numpy as np
import pandas as pd
from PIL import Image

HERE = Path(__file__).parent
CONFIG = json.loads((HERE / 'config.json').read_text())
GRID = CONFIG['grid']
LOW, HIGH = CONFIG['scale_mg_m3']
LINE = CONFIG['local_line']['l4']
NRT_L4 = CONFIG['datasets']['l4']['nrt']
HORIZONS = [1, 3, 7]
SEASON_OF_MONTH = {12: 'winter', 1: 'winter', 2: 'winter', 3: 'spring', 4: 'spring', 5: 'spring',
                   6: 'summer', 7: 'summer', 8: 'summer', 9: 'autumn', 10: 'autumn', 11: 'autumn'}
SEASONS = ['winter', 'spring', 'summer', 'autumn']

parser = argparse.ArgumentParser()
parser.add_argument('--out', default='data')
args = parser.parse_args()
out = Path(args.out) / 'forecast'
model_path = out / 'model.npz'
if not model_path.exists():
    print('No forecast model yet - run the workflow once with "fit forecast" ticked.')
    raise SystemExit(0)
model = np.load(model_path)
grid_lat, grid_lon, sea_mask, is_coast = model['grid_lat'], model['grid_lon'], model['sea_mask'], model['is_coast']
normal = model['normal'].astype('float32')
weights = model['weights']

# the last 25 days of near-real-time L4, on the model's grid
import copernicusmarine
recent = copernicusmarine.open_dataset(
    dataset_id=NRT_L4, variables=['CHL'],
    minimum_longitude=float(grid_lon.min()) - 0.01, maximum_longitude=float(grid_lon.max()) + 0.01,
    minimum_latitude=float(grid_lat.min()) - 0.01, maximum_latitude=float(grid_lat.max()) + 0.01,
    start_datetime=(dt.date.today() - dt.timedelta(days=25)).isoformat() + 'T00:00:00',
    service='arco-geo-series',
    username=os.environ.get('CMEMS_USER'), password=os.environ.get('CMEMS_PASSWORD'))['CHL']
recent = recent.sel(latitude=grid_lat, longitude=grid_lon, method='nearest')
recent_days = pd.DatetimeIndex(pd.to_datetime(recent['time'].values)).normalize()
recent_log = np.log10(recent.values.astype('float32'))[:, sea_mask]
recent_anomaly = np.nan_to_num(recent_log - normal[np.minimum(recent_days.dayofyear.values, 365) - 1])
issue_day = recent_days[-1]
season = SEASON_OF_MONTH[issue_day.month]
print('Newest L4 map (today of the forecast):', issue_day.date(), '| season:', season, '| days used:', len(recent_days))

# inputs: today, yesterday, mean of days 2-6 before, mean of days 7-13 before, constant
x_now = np.stack([recent_anomaly[-1], recent_anomaly[-2], recent_anomaly[-7:-2].mean(axis=0),
                  recent_anomaly[-14:-7].mean(axis=0), np.ones(recent_anomaly.shape[1])], axis=-1)
log_maps = {0: recent_log[-1]}
for hi, h in enumerate(HORIZONS):
    target_doy = min((issue_day + pd.Timedelta(days=h)).dayofyear, 365) - 1
    forecast = np.zeros(recent_log.shape[1], dtype='float32')
    for coast in [True, False]:
        zone = is_coast == coast
        forecast[zone] = normal[target_doy, zone] + x_now[zone] @ weights[hi, SEASONS.index(season), int(coast)]
    log_maps[h] = forecast

# page grid: nearest model pixel for every page pixel (outside the model's sea -> no value)
page_lon = GRID['lon_w'] + (np.arange(GRID['nx']) + 0.5) * (GRID['lon_e'] - GRID['lon_w']) / GRID['nx']
page_lat = GRID['lat_n'] - (np.arange(GRID['ny']) + 0.5) * (GRID['lat_n'] - GRID['lat_s']) / GRID['ny']
col = np.abs(grid_lon[None, :] - page_lon[:, None]).argmin(axis=1)
row = np.abs(grid_lat[None, :] - page_lat[:, None]).argmin(axis=1)
index_in_sea = np.full(sea_mask.shape, -1)
index_in_sea[sea_mask] = np.arange(int(sea_mask.sum()))
page_index = index_in_sea[row[:, None], col[None, :]]                     # (ny, nx), -1 = not sea in the model
page_mask = np.array(Image.open(HERE.parent / 'site' / 'static' / 'legacy' / 'masca.png')) > 0

info = {'zi_emitere': str(issue_day.date()), 'sezon': season, 'linie_l4': LINE,
        'generat': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%d %H:%M UTC'), 'harti': []}
for h, log_values in log_maps.items():
    corrected = LINE['a'] + LINE['b'] * log_values                        # our L4 line (notebook 03, 4.4)
    page = np.full(page_index.shape, np.nan, dtype='float32')
    ok = (page_index >= 0) & page_mask
    page[ok] = corrected[page_index[ok]]
    codes = np.zeros(page.shape, dtype=np.uint8)
    good = np.isfinite(page)
    scaled = 1 + 253 * (page[good] - np.log10(LOW)) / (np.log10(HIGH) - np.log10(LOW))
    codes[good] = np.clip(np.round(scaled), 1, 254).astype(np.uint8)
    Image.fromarray(codes, 'L').save(out / f'h{h}.png', optimize=True)
    info['harti'].append({'h': h, 'zi': str((issue_day + pd.Timedelta(days=h)).date()), 'fisier': f'h{h}.png',
                          'mediana': round(float(10 ** np.median(page[good])), 3) if good.any() else None})
    print('h', h, '|', info['harti'][-1]['zi'], '| median', info['harti'][-1]['mediana'], 'mg/m3 (corrected)')
(out / 'forecast.json').write_text(json.dumps(info))
