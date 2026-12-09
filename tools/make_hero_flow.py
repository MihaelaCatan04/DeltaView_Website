"""Schematic surface flow for the hero animation (not data).

Southward coastal current (coast on the right), strongest near shore,
plus outflow from the Danube mouths and two gentle offshore eddies.
Writes site/static/hero/flow.png: R=u, G=v (128 = 0), B=255 sea / 0 land.
"""
import numpy as np
from PIL import Image
from scipy import ndimage

STEP = 2  # flow grid = mask grid / 2
LAT0, LAT1, LON0, LON1 = 43.60189, 45.39946, 28.40091, 31.49715

sea = np.array(Image.open("site/static/legacy/masca.png"))[::STEP, ::STEP] == 255
ny, nx = sea.shape
km_per_px = (LAT1 - LAT0) * 111 / ny

# distance from the coast, in km
dist = ndimage.distance_transform_edt(sea) * km_per_px
smooth = ndimage.gaussian_filter(dist, 6)

# offshore direction = gradient of distance; along-shore = rotated so flow goes south
gy, gx = np.gradient(smooth)
norm = np.hypot(gx, gy) + 1e-9
ox, oy = gx / norm, gy / norm
ax, ay = oy, -ox            # rotate 90°
flip = ay < 0               # y grows southward: keep ay > 0
ax[flip], ay[flip] = -ax[flip], -ay[flip]

speed = 0.25 + 0.85 * np.exp(-dist / 30)
u = ax * speed
v = ay * speed

# Danube mouths: Chilia, Sulina, Sf. Gheorghe
yy, xx = np.mgrid[0:ny, 0:nx]
def px(lat, lon):
    return (lon - LON0) / (LON1 - LON0) * nx, (LAT1 - lat) / (LAT1 - LAT0) * ny
for lat, lon, s in [(45.33, 29.78, 0.7), (45.155, 29.73, 1.0), (44.885, 29.62, 0.8)]:
    cx, cy = px(lat, lon)
    dx, dy = xx - cx, yy - cy
    r = np.hypot(dx, dy) + 1e-6
    w = s * np.exp(-(r * km_per_px) / 18)
    u += dx / r * w
    v += dy / r * w

# two weak offshore eddies (anticyclonic = clockwise)
for lat, lon, s, rad in [(44.45, 30.55, 0.35, 28), (44.0, 30.0, 0.25, 22)]:
    cx, cy = px(lat, lon)
    dx, dy = xx - cx, yy - cy
    r = np.hypot(dx, dy) * km_per_px + 1e-6
    w = s * (r / rad) * np.exp(1 - r / rad)
    u += -dy / np.hypot(dx, dy).clip(1e-6) * w * -1
    v += dx / np.hypot(dx, dy).clip(1e-6) * w * -1

u = ndimage.gaussian_filter(u, 2)
v = ndimage.gaussian_filter(v, 2)
mag = np.hypot(u, v).max()
u, v = u / mag, v / mag
u[~sea] = 0
v[~sea] = 0

rgb = np.dstack([
    np.clip(u * 127 + 128, 0, 255),
    np.clip(v * 127 + 128, 0, 255),
    sea * 255,
]).astype(np.uint8)
Image.fromarray(rgb).save("site/static/hero/flow.png", optimize=True)
print("flow", nx, ny)
