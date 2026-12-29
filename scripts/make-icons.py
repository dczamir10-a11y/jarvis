"""Make the Jarvis app icons (no extra packages). Run: python3 scripts/make-icons.py

Draws the blue arc-reactor orb from the orb theme on a deep-space background.
Output: public/icons/icon-192.png, icon-512.png, icon-180.png, maskable-512.png
"""
import math
import os
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'icons')


def clamp(v, lo=0.0, hi=1.0):
    return lo if v < lo else hi if v > hi else v


def mix(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def orb_pixel(nx, ny, scale, shift_y=0.0):
    """Colour for a point. nx, ny are in -1..1 across the icon; scale shrinks the orb."""
    x = nx / scale
    y = (ny - shift_y) / scale
    r = math.hypot(x, y)
    # Background: deep space.
    bg_in, bg_out = (8, 30, 54), (1, 6, 13)
    t = clamp(r / 1.42) ** 0.85
    col = mix(bg_in, bg_out, t)
    # Soft outer glow.
    glow = math.exp(-((r / 0.56) ** 2))
    col = mix(col, (30, 120, 205), glow * 0.55)
    # Thin outer rings.
    ring1 = math.exp(-(((r - 0.56) / 0.018) ** 2))
    ring2 = math.exp(-(((r - 0.70) / 0.010) ** 2))
    col = mix(col, (110, 205, 255), clamp(ring1 * 0.80 + ring2 * 0.45))
    # Inner halo around the core.
    halo = math.exp(-(((r - 0.30) / 0.075) ** 2))
    col = mix(col, (70, 180, 250), halo * 0.55)
    # Bright core: white centre fading to cyan.
    core_t = clamp(1.0 - r / 0.30)
    if core_t > 0:
        core = mix((60, 170, 245), (235, 252, 255), core_t ** 0.55)
        col = mix(col, core, clamp(core_t ** 0.45 + 0.12))
    return col


def make(size, orb_scale=1.0, shift_y=0.0, radius_frac=0.0):
    rows = []
    cx = cy = size / 2.0
    for py in range(size):
        row = bytearray()
        for px in range(size):
            nx = (px + 0.5 - cx) / (size / 2.0)
            ny = (py + 0.5 - cy) / (size / 2.0)
            # Optional rounded corners (radius_frac in 0..0.5 of the icon width).
            if radius_frac > 0:
                ax, ay = abs(nx), abs(ny)
                lim = 1.0 - radius_frac * 2.0
                if ax > lim and ay > lim:
                    d = math.hypot(ax - lim, ay - lim)
                    if d > radius_frac * 2.0:
                        row += bytes((0, 0, 0, 0))
                        continue
            col = orb_pixel(nx, ny, orb_scale, shift_y)
            row += bytes((col[0], col[1], col[2], 255))
        rows.append(bytes(row))
    return rows


def write_png(path, size, rows):
    raw = b''.join(b'\x00' + r for r in rows)

    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)

    png = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0))
    png += chunk(b'IDAT', zlib.compress(raw, 9))
    png += chunk(b'IEND', b'')
    with open(path, 'wb') as f:
        f.write(png)


def main():
    os.makedirs(OUT, exist_ok=True)
    jobs = [
        ('icon-512.png', 512, 1.0, 0.0, 0.0),
        ('icon-192.png', 192, 1.0, 0.0, 0.0),
        ('icon-180.png', 180, 1.0, 0.0, 0.0),
        ('maskable-512.png', 512, 0.72, 0.0, 0.0),
    ]
    for name, size, scale, shift, rad in jobs:
        rows = make(size, orb_scale=scale, shift_y=shift, radius_frac=rad)
        write_png(os.path.join(OUT, name), size, rows)
        print('wrote', name, size)


if __name__ == '__main__':
    main()
