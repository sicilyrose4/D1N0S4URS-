#!/usr/bin/env python3
"""Writes the app icon (the C clock face) and the riso grain tile (480 px @3x) into Assets.xcassets. Stdlib only.
Run: python3 ios-app/tools/make_assets.py"""
import json, math, os, random, struct, zlib

ASSETS = os.path.join(os.path.dirname(__file__), "..", "TeamAlarm", "Assets.xcassets")

def png(path, w, h, rows, alpha):
    """rows: list of bytes, each w*(4 if alpha else 3) long."""
    raw = b"".join(b"\0" + r for r in rows)
    def chunk(t, d): return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    data = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6 if alpha else 2, 0, 0, 0))
    data += chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    with open(path, "wb") as f: f.write(data)

def icon(size=1024):
    # web/logo.svg: 9 bulbs on a 100 box (12-bulb ring, 3 rightmost removed), 3 leftmost lime, rest white at 28%.
    bg = (0x12, 0x12, 0x12)
    lime = (0xd5, 0xf8, 0xa0)
    dim = tuple(round(0x12 + (255 - 0x12) * 0.28) for _ in range(3))
    k = 0.82  # a little padding around the ring
    bulbs = []
    for i in range(12):
        x, y = 50 - 36 * math.sin(math.radians(30 * i)), 50 - 36 * math.cos(math.radians(30 * i))
        if i in (2, 3, 4): col = lime                 # 10, 9, 8 o'clock: the 3 leftmost
        elif i in (8, 9, 10): continue                # 4, 3, 2 o'clock: removed
        else: col = dim
        bulbs.append(((50 + (x - 50) * k) * size / 100, (50 + (y - 50) * k) * size / 100, 6.2 * k * size / 100, col))
    rows = []
    for py in range(size):
        row = bytearray(bg * size)
        for cx, cy, r, col in bulbs:
            if abs(py + 0.5 - cy) > r + 1: continue
            for px in range(int(cx - r - 1), int(cx + r + 2)):
                d = math.hypot(px + 0.5 - cx, py + 0.5 - cy)
                c = max(0.0, min(1.0, r + 0.5 - d))   # 1 px anti-aliased edge
                if c <= 0: continue
                for ch in range(3):
                    row[px * 3 + ch] = round(bg[ch] + (col[ch] - bg[ch]) * c)
        rows.append(bytes(row))
    return rows

def grain(size=480, seed=415):
    # Nathan's pick: riso specks, one device pixel each (480 px tile shown at @3x = 160 pt).
    # 11.5% pure black, 11.5% pure white, the rest mid gray 128 (neutral under soft light).
    rnd = random.Random(seed)
    rows = []
    for _ in range(size):
        row = bytearray()
        for _ in range(size):
            r = rnd.random()
            g = 0 if r < 0.115 else 255 if r < 0.23 else 128
            row += bytes((g, g, g, 255))
        rows.append(bytes(row))
    return rows

if __name__ == "__main__":
    out = os.path.join(ASSETS, "AppIcon.appiconset", "icon-1024.png")
    png(out, 1024, 1024, icon(), alpha=False)
    gdir = os.path.join(ASSETS, "Grain.imageset"); os.makedirs(gdir, exist_ok=True)
    png(os.path.join(gdir, "grain.png"), 480, 480, grain(), alpha=True)
    with open(os.path.join(gdir, "Contents.json"), "w") as f:
        json.dump({"images": [{"filename": "grain.png", "idiom": "universal", "scale": "3x"}], "info": {"author": "xcode", "version": 1}}, f, indent=2)
    print("wrote", out, "and Grain.imageset")
