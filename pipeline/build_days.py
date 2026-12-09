"""DeltaView - build the daily chl-a maps for the web page.

For every day it saves ONE small PNG on the page grid (826 x 667 pixels, 300 m):
    red channel   = Copernicus L3 chl-a as delivered (0 = cloud / no data)
    green channel = Copernicus L4 chl-a as delivered (0 = no data)
    blue channel  = turbidity, FNU, from L3 reflectance with Cătălin-Gabriel's formula (0 = no data; log scale 0.1..100)
Values are stored on a log scale: code 1..254 between 0.05 and 50 mg/m3 (~2.8% steps).
Our local line is NOT baked in: the page applies it, so refitting the line never needs a re-download.

It also keeps data/index.json: which days exist, NRT or MY, and how much of the sea L3 saw clearly.

Usage:
    python pipeline/build_days.py --out data                                   # daily run: newest days
    python pipeline/build_days.py --out data --start 2025-01-01 --end 2025-06-30  # backfill a range
    python pipeline/build_days.py --out data --events                          # campaign / storm days
Login: environment variables CMEMS_USER and CMEMS_PASSWORD (Copernicus Marine).
"""
import argparse
import datetime as dt
import json
import os
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).parent
CONFIG = json.loads((HERE / 'config.json').read_text())
GRID = CONFIG['grid']
LOW, HIGH = CONFIG['scale_mg_m3']
DAILY_LOOKBACK = 10          # the daily run (re)makes the last 10 days Copernicus has
MAX_UPGRADES_PER_RUN = 60    # NRT days re-made as MY per run, once the final version exists

# centre of every pixel of the page grid (rows go north -> south, like the PNG)
GRID_LONS = GRID['lon_w'] + (np.arange(GRID['nx']) + 0.5) * (GRID['lon_e'] - GRID['lon_w']) / GRID['nx']
GRID_LATS = GRID['lat_n'] - (np.arange(GRID['ny']) + 0.5) * (GRID['lat_n'] - GRID['lat_s']) / GRID['ny']
SEA = np.array(Image.open(HERE.parent / 'site' / 'static' / 'legacy' / 'masca.png')) > 0      # same mask as the page


def encode(chl):
    """mg/m3 -> codes 1..254 on a log scale; 0 = no value."""
    codes = np.zeros(chl.shape, dtype=np.uint8)
    good = np.isfinite(chl) & (chl > 0)
    scaled = 1 + 253 * (np.log10(chl[good]) - np.log10(LOW)) / (np.log10(HIGH) - np.log10(LOW))
    codes[good] = np.clip(np.round(scaled), 1, 254).astype(np.uint8)
    return codes


TURB = CONFIG['turbidity']


def turbidity(rrs665, rrs709):
    """Nechad formula, 665 nm; above the switch value, 709 nm (config.json -> turbidity)."""
    def nechad(rrs, band):
        rho = np.pi * rrs
        return band['A'] * rho / (1 - rho / band['C'])
    t = nechad(rrs665, TURB['band_665'])
    high = t > TURB['switch_fnu']
    t709 = nechad(rrs709, TURB['band_709'])
    t = np.where(high & np.isfinite(t709), t709, t)
    return np.where(t > 0, t, np.nan)


def encode_scale(values, low, high):
    codes = np.zeros(values.shape, dtype=np.uint8)
    good = np.isfinite(values) & (values > 0)
    scaled = 1 + 253 * (np.log10(values[good]) - np.log10(low)) / (np.log10(high) - np.log10(low))
    codes[good] = np.clip(np.round(scaled), 1, 254).astype(np.uint8)
    return codes


def open_product(dataset_id, variables=('CHL',)):
    """Lazy view of one Copernicus dataset over our box (nothing is downloaded yet). None if it fails."""
    import copernicusmarine
    try:
        product = copernicusmarine.open_dataset(
            dataset_id=dataset_id, variables=list(variables),
            minimum_longitude=GRID['lon_w'] - 0.05, maximum_longitude=GRID['lon_e'] + 0.05,
            minimum_latitude=GRID['lat_s'] - 0.05, maximum_latitude=GRID['lat_n'] + 0.05,
            service='arco-geo-series',          # stored map by map -> fast to read one day at a time
            username=os.environ.get('CMEMS_USER'), password=os.environ.get('CMEMS_PASSWORD'))
    except Exception as error:
        print('  could not open', dataset_id, '->', error)
        return None
    days = {str(day)[:10] for day in product['time'].values}
    print('  ', dataset_id, '|', min(days), '->', max(days), '|', len(days), 'days')
    return {'id': dataset_id, 'ds': product, 'chl': product[variables[0]], 'days': days}


def day_on_grid(product, day, variable=None):
    """One day of one product, on the page grid (nearest pixel; L4 1 km -> 300 m)."""
    for attempt in range(3):
        try:
            field = product['ds'][variable] if variable else product['chl']
            one_day = field.sel(time=np.datetime64(day), method='nearest')
            on_grid = one_day.sel(latitude=GRID_LATS, longitude=GRID_LONS, method='nearest')
            return on_grid.values.astype('float32')
        except Exception as error:
            print('    retry', attempt + 1, product['id'], day, '->', error)
            time.sleep(10 * (attempt + 1))
    raise RuntimeError('download failed: ' + product['id'] + ' ' + day)


def days_between(start, end):
    first, last = dt.date.fromisoformat(start), dt.date.fromisoformat(end)
    return [str(first + dt.timedelta(days=n)) for n in range((last - first).days + 1)]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', default='data')
    parser.add_argument('--start')
    parser.add_argument('--end')
    parser.add_argument('--events', action='store_true', help='make the campaign / storm days')
    parser.add_argument('--force', action='store_true', help='re-make days that already exist')
    args = parser.parse_args()

    out = Path(args.out)
    (out / 'days').mkdir(parents=True, exist_ok=True)
    index_path = out / 'index.json'
    index = json.loads(index_path.read_text()) if index_path.exists() else {'zile': {}}

    print('Opening Copernicus products...')
    products = {}
    for level in ['l3', 'l4']:
        for version in ['nrt', 'my']:
            products[level, version] = open_product(CONFIG['datasets'][level][version])
    for version in ['nrt', 'my']:
        products['rrs', version] = open_product(CONFIG['datasets']['rrs'][version],
                                                (TURB['band_665']['var'], TURB['band_709']['var']))
    if products['l4', 'nrt'] is None and products['l4', 'my'] is None:
        sys.exit('No L4 product could be opened - check CMEMS_USER / CMEMS_PASSWORD.')

    def available(level, version):
        product = products[level, version]
        return product['days'] if product else set()

    # 1. which days to make
    if args.start or args.end:
        wanted = days_between(args.start, args.end or str(dt.date.today()))
    elif args.events:
        wanted = [day for first, last in CONFIG['event_days']['ranges'] for day in days_between(first, last)]
        wanted.append('2025-06-25')
    else:
        newest = max(available('l4', 'nrt') | available('l3', 'nrt'))
        wanted = days_between(str(dt.date.fromisoformat(newest) - dt.timedelta(days=DAILY_LOOKBACK - 1)), newest)
        # older days saved as NRT whose final (MY) version now exists -> re-make them
        upgrades = [day for day, info in sorted(index['zile'].items())
                    if info['s'] == 'NRT' and day in available('l3', 'my') and day not in wanted]
        wanted += upgrades[:MAX_UPGRADES_PER_RUN]
        args.force = True        # the newest NRT days can still change, so always re-make them

    made = 0
    for day in sorted(set(wanted)):
        old = index['zile'].get(day)
        my_now = day in available('l3', 'my') or day in available('l4', 'my')
        if old and 't' in old and not args.force and (old['s'] == 'MY' or not my_now):
            continue
        layers = {}
        versions = {}
        for level in ['l3', 'l4']:
            version = 'my' if day in available(level, 'my') else ('nrt' if day in available(level, 'nrt') else None)
            versions[level] = version
            if version is None:
                layers[level] = np.full((GRID['ny'], GRID['nx']), np.nan, dtype='float32')
            else:
                layers[level] = day_on_grid(products[level, version], day)
        if versions['l3'] is None and versions['l4'] is None:
            print(day, '- not in Copernicus, skipped')
            continue

        l3_codes = np.where(SEA, encode(layers['l3']), 0)
        l4_codes = np.where(SEA, encode(layers['l4']), 0)
        rrs_version = 'my' if day in available('rrs', 'my') else ('nrt' if day in available('rrs', 'nrt') else None)
        tur = np.full((GRID['ny'], GRID['nx']), np.nan, dtype='float32')
        if rrs_version:
            rrs = products['rrs', rrs_version]
            tur = turbidity(day_on_grid(rrs, day, TURB['band_665']['var']), day_on_grid(rrs, day, TURB['band_709']['var']))
        tur_codes = np.where(SEA, encode_scale(tur, *TURB['scale_fnu']), 0)
        rgb = np.dstack([l3_codes, l4_codes, tur_codes])
        Image.fromarray(rgb, 'RGB').save(out / 'days' / (day + '.png'), optimize=True)

        sea_pixels = SEA.sum()
        clear_l3 = layers['l3'][SEA & (l3_codes > 0)]
        index['zile'][day] = {
            'med3': round(float(np.median(clear_l3)), 3) if clear_l3.size else None,   # median of Copernicus L3, mg/m3
            's': 'NRT' if 'nrt' in versions.values() else 'MY',      # NRT if any layer is still provisional
            'l3': round(float((l3_codes > 0).sum() / sea_pixels * 100), 1),
            'l4': round(float((l4_codes > 0).sum() / sea_pixels * 100), 1),
            't': round(float((tur_codes > 0).sum() / sea_pixels * 100), 1),
            'tmed': round(float(np.median(tur[SEA & (tur_codes > 0)])), 3) if (tur_codes > 0).any() else None,
        }
        made += 1
        print(day, '| L3', versions['l3'], index['zile'][day]['l3'], '% clear | L4', versions['l4'], index['zile'][day]['l4'], '%')
        if made % 20 == 0:                                   # save progress on long backfills
            index_path.write_text(json.dumps(index, separators=(',', ':'), sort_keys=True))

    index['zile'] = dict(sorted(index['zile'].items()))
    # the page reads the grid, the scale and our line from here -> one place to change them (config.json)
    index['grila'] = GRID
    index['scala'] = CONFIG['scale_mg_m3']
    index['linii'] = {level: CONFIG['local_line'][level] for level in ['l3', 'l4']}
    index['eroare_livrat'] = CONFIG['as_delivered_typical_error_pct']
    index['generat'] = dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%d %H:%M UTC')
    index_path.write_text(json.dumps(index, separators=(',', ':'), sort_keys=True))
    print('Done:', made, 'days made |', len(index['zile']), 'days in the archive')


if __name__ == '__main__':
    main()
