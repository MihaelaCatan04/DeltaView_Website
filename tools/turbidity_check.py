"""One-off check: which formula made Cătălin-Gabriel's turbidity maps?
Compares his stored maps (site/static/legacy/tur_<day>.png) with Copernicus L3 reflectance of the same day, pixel by pixel,
and fits Nechad's form T = A * rho / (1 - rho / C), rho = pi * Rrs, for every band."""
import json, os
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.optimize import curve_fit
import copernicusmarine

ROOT = Path(__file__).parent.parent
GRID = json.loads((ROOT / 'pipeline' / 'config.json').read_text())['grid']
LON = GRID['lon_w'] + (np.arange(GRID['nx']) + 0.5) * (GRID['lon_e'] - GRID['lon_w']) / GRID['nx']
LAT = GRID['lat_n'] - (np.arange(GRID['ny']) + 0.5) * (GRID['lat_n'] - GRID['lat_s']) / GRID['ny']
DAYS = ['2021-08-16', '2022-07-29', '2025-09-20', '2020-02-12', '2020-02-10']
ds = copernicusmarine.open_dataset(dataset_id='cmems_obs-oc_blk_bgc-reflectance_my_l3-olci-300m_P1D',
    minimum_longitude=GRID['lon_w'], maximum_longitude=GRID['lon_e'], minimum_latitude=GRID['lat_s'], maximum_latitude=GRID['lat_n'],
    start_datetime='2020-02-01T00:00:00', end_datetime='2025-12-31T00:00:00', service='arco-geo-series',
    username=os.environ['CMEMS_USER'], password=os.environ['CMEMS_PASSWORD'])
bands = [v for v in ds.data_vars if v.upper().startswith('RRS')]
print('Reflectance bands:', bands)
nechad = lambda rho, A, C: A * rho / (1 - rho / C)
lo, hi = 0.1, 100
rows = {b: ([], []) for b in bands}
for day in DAYS:
    code = np.array(Image.open(ROOT / 'site' / 'static' / 'legacy' / f'tur_{day}.png').convert('L')).astype(float)
    tur = np.where(code > 0, 10 ** (np.log10(lo) + (code - 1) / 253 * (np.log10(hi) - np.log10(lo))), np.nan)   # stored value (before x1.067)
    one = ds.sel(time=np.datetime64(day), method='nearest').sel(latitude=LAT, longitude=LON, method='nearest')
    for b in bands:
        rho = np.pi * one[b].values
        ok = np.isfinite(rho) & np.isfinite(tur) & (rho > 0)
        rows[b][0].append(rho[ok]); rows[b][1].append(tur[ok])
    print(day, '| his turbidity pixels:', int(np.isfinite(tur).sum()), '| median', round(float(np.nanmedian(tur)), 3))
for b in bands:
    rho = np.concatenate(rows[b][0]); t = np.concatenate(rows[b][1])
    if len(t) < 1000: continue
    r = np.corrcoef(np.log(rho), np.log(t))[0, 1]
    for name, sel in [('all', t > 0), ('T<2', t < 2), ('2<T<10', (t > 2) & (t < 10)), ('T>10', t > 10)]:
        if sel.sum() < 200: continue
        try:
            (A, C), _ = curve_fit(nechad, rho[sel], t[sel], p0=[200, 0.2], maxfev=20000)
            pred = nechad(rho[sel], A, C); err = np.median(np.abs(np.log(pred / t[sel])))
            print(f'{b:10s} {name:7s} n={sel.sum():7d}  log-corr={r:.3f}  A={A:9.2f}  C={C:.4f}  median |log error|={err:.4f}')
        except Exception as e:
            print(b, name, 'fit failed', e)
