"""DeltaView - fit the forecast model (notebook 04, cells 1.1, 1.2, 1.3 and 4.1), once.

Seasonal formula: forecast(h days ahead) = normal for the target date
                  + w1*anomaly today + w2*anomaly yesterday + w3*mean anomaly days 2-6 before
                  + w4*mean anomaly days 7-13 before + w5,
with one set of 5 weights per horizon (1, 3, 7), season and zone (coast / offshore). All in log10(chl-a) of Copernicus L4.
Same steps and the same box as the notebook (BBOX = [28.5, 43.3, 31.0, 45.2]), so the model is notebook 04's model.

Saves data/forecast/model.npz. Run from the workflow with "fit forecast" ticked (about 10-20 minutes).
"""
import argparse
import json
import os
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.ndimage import distance_transform_edt

HERE = Path(__file__).parent
MY_L4 = 'cmems_obs-oc_blk_bgc-plankton_my_l4-gapfree-multi-1km_P1D'
BBOX = [28.5, 43.3, 31.0, 45.2]                     # notebook 04, 4.2: west, south, east, north
HORIZONS = [1, 3, 7]
SEASON_OF_MONTH = {12: 'winter', 1: 'winter', 2: 'winter', 3: 'spring', 4: 'spring', 5: 'spring',
                   6: 'summer', 7: 'summer', 8: 'summer', 9: 'autumn', 10: 'autumn', 11: 'autumn'}
SEASONS = ['winter', 'spring', 'summer', 'autumn']
LAMBDA = 1.0

parser = argparse.ArgumentParser()
parser.add_argument('--out', default='data')
args = parser.parse_args()

# 1.1 - 12 years of daily L4 maps (2014-2025), sea pixels only, log10
import copernicusmarine
print('Downloading Copernicus L4 2014-2025 ...')
l4 = copernicusmarine.open_dataset(
    dataset_id=MY_L4, variables=['CHL'],
    minimum_longitude=BBOX[0], maximum_longitude=BBOX[2],
    minimum_latitude=BBOX[1], maximum_latitude=BBOX[3],
    start_datetime='2014-01-01T00:00:00', end_datetime='2025-12-31T23:59:59',
    service='arco-time-series',
    username=os.environ.get('CMEMS_USER'), password=os.environ.get('CMEMS_PASSWORD'))
grid_lat = l4['latitude'].values
grid_lon = l4['longitude'].values
days = pd.DatetimeIndex(pd.to_datetime(l4['time'].values)).normalize()
log_chl = np.log10(l4['CHL'].values.astype('float32'))
print('Days:', len(days), '|', days[0].date(), 'to', days[-1].date(), '| map', log_chl.shape[1], 'x', log_chl.shape[2])

valid_share = np.isfinite(log_chl).mean(axis=0)
median_chl = 10 ** np.nanmedian(log_chl, axis=0)
sea_mask = (valid_share > 0.95) & (median_chl < 20)
sea_log = log_chl[:, sea_mask]
del log_chl
year = days.year.values
is_train = year <= 2022
print('Sea pixels:', int(sea_mask.sum()))

# 1.2 - normal value of every pixel for every day of the year (2014-2022, smoothed +-7 days)
day_of_year = np.minimum(days.dayofyear.values, 365) - 1
normal_raw = np.zeros((365, sea_log.shape[1]), dtype='float32')
for d in range(365):
    normal_raw[d] = np.nanmean(sea_log[is_train & (day_of_year == d)], axis=0)
padded = np.concatenate([normal_raw[-7:], normal_raw, normal_raw[:7]])
normal = np.zeros_like(normal_raw)
for d in range(365):
    normal[d] = np.nanmean(padded[d:d + 15], axis=0)
anomaly = sea_log - normal[day_of_year]

# 1.3 - coast = sea pixels within 20 km of land
is_coast = distance_transform_edt(sea_mask)[sea_mask] <= 20
print('Coast pixels:', int(is_coast.sum()), '| offshore:', int((~is_coast).sum()))

# 4.1 - the final weights, fitted on all years 2014-2025
season_of_day = np.array([SEASON_OF_MONTH[m] for m in days.month.values])
fit_pixels = np.random.default_rng(5).choice(anomaly.shape[1], size=5000, replace=False)
a_fit = np.nan_to_num(anomaly[:, fit_pixels]).astype('float32')
weights = np.zeros((len(HORIZONS), len(SEASONS), 2, 5))           # horizon, season, zone (0 offshore, 1 coast), 5 weights
rows = []
for hi, h in enumerate(HORIZONS):
    issue = np.arange(13, len(days) - h)
    for si, season in enumerate(SEASONS):
        train = issue[season_of_day[issue] == season]
        for coast in [True, False]:
            local = is_coast[fit_pixels] == coast
            X = np.stack([a_fit[train][:, local], a_fit[train - 1][:, local],
                          np.mean([a_fit[train - j][:, local] for j in range(2, 7)], axis=0),
                          np.mean([a_fit[train - j][:, local] for j in range(7, 14)], axis=0),
                          np.ones((len(train), int(local.sum())))], axis=-1).reshape(-1, 5).astype('float64')
            y = a_fit[train + h][:, local].reshape(-1).astype('float64')
            w = np.linalg.solve(X.T @ X + LAMBDA * np.eye(5), X.T @ y)
            weights[hi, si, int(coast)] = w
            rows.append({'h': h, 'season': season, 'zone': 'coast' if coast else 'offshore',
                         'today': round(w[0], 2), 'yesterday': round(w[1], 2), 'days 2-6': round(w[2], 2),
                         'days 7-13': round(w[3], 2), 'kept': round(w[:4].sum(), 2)})
print(pd.DataFrame(rows).to_string(index=False))     # compare with notebook 04, table 4.1

out = Path(args.out) / 'forecast'
out.mkdir(parents=True, exist_ok=True)
np.savez_compressed(out / 'model.npz', grid_lat=grid_lat, grid_lon=grid_lon, sea_mask=sea_mask,
                    is_coast=is_coast, normal=normal.astype('float16'), weights=weights)
print('Saved', out / 'model.npz', round((out / 'model.npz').stat().st_size / 1e6, 1), 'MB')
