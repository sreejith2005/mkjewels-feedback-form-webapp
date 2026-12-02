"""
Builds web-ready MK Jewels logo assets from the OFFICIAL supplied logo sheet.

Source: reference/brand-assets/WhatsApp Image 2026-06-24 at 13.01.41.jpeg
        (2x2 sheet: gold/black monogram with "JEWELS" and with "MK JEWELS").

Nothing is redrawn or re-typeset. Each mark is cropped from the sheet, its shape is
extracted as an alpha mask (anti-aliasing preserved), and it is filled with a FLAT
official colour (ink #1A1A1A or logo gold #D9B774 — the gold measured from the
supplied artwork). Proportions are untouched; only transparent clear-space is added.

Run:  python scripts/build_brand_assets.py
"""
from pathlib import Path
from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "reference" / "brand-assets" / "WhatsApp Image 2026-06-24 at 13.01.41.jpeg"
OUT = ROOT / "public" / "brand"
APP = ROOT / "src" / "app"

INK = (26, 26, 26)
GOLD = (217, 183, 116)

# Sheet cells (inside the black grid lines). Column 3 = monogram + "JEWELS".
CELLS = {
    "gold": (449, 194, 683, 431),
    "ink": (449, 439, 683, 675),
}


def mask_from_cell(sheet: Image.Image, box, kind: str) -> Image.Image:
    cell = sheet.crop(box)
    r, g, b = cell.split()
    if kind == "ink":
        # black on white: darkness = 255 - luminance
        dark = ImageChops.invert(cell.convert("L"))
    else:
        # gold on white: the blue channel separates gold (~118) from white (255)
        dark = ImageChops.invert(b)
    lo, hi = (25, 215) if kind == "ink" else (22, 125)
    alpha = dark.point(lambda v: 0 if v <= lo else 255 if v >= hi else int((v - lo) * 255 / (hi - lo)))
    bbox = alpha.getbbox()
    return alpha.crop(bbox)


def fill(alpha: Image.Image, colour, pad_ratio=0.0) -> Image.Image:
    w, h = alpha.size
    pad = int(round(max(w, h) * pad_ratio))
    canvas = Image.new("RGBA", (w + 2 * pad, h + 2 * pad), colour + (0,))
    solid = Image.new("RGBA", (w, h), colour + (255,))
    solid.putalpha(alpha)
    canvas.alpha_composite(solid, (pad, pad))
    return canvas


def split_monogram(alpha: Image.Image) -> Image.Image:
    """Monogram only (above the 'JEWELS' word) for small icon use."""
    w, h = alpha.size
    rows = [max(alpha.crop((0, y, w, y + 1)).getdata()) for y in range(h)]
    # find the last empty band separating the monogram from the word "JEWELS"
    gap_start = None
    for y in range(int(h * 0.6), h):
        if rows[y] < 30:
            gap_start = y
            break
    mono = alpha.crop((0, 0, w, gap_start or h))
    return mono.crop(mono.getbbox())


def square_icon(alpha: Image.Image, size: int, bg, fg, inset=0.18) -> Image.Image:
    icon = Image.new("RGBA", (size, size), bg + (255,))
    inner = int(size * (1 - 2 * inset))
    w, h = alpha.size
    scale = inner / max(w, h)
    a = alpha.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.LANCZOS)
    mark = Image.new("RGBA", a.size, fg + (255,))
    mark.putalpha(a)
    icon.alpha_composite(mark, ((size - a.size[0]) // 2, (size - a.size[1]) // 2))
    return icon


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    sheet = Image.open(SRC).convert("RGB")
    ink_alpha = mask_from_cell(sheet, CELLS["ink"], "ink")
    gold_alpha = mask_from_cell(sheet, CELLS["gold"], "gold")

    fill(ink_alpha, INK).save(OUT / "mk-jewels-ink.png", optimize=True)
    # Gold variant uses the same official shape (the black sheet scan is the cleanest edge)
    fill(ink_alpha, GOLD).save(OUT / "mk-jewels-gold.png", optimize=True)
    fill(gold_alpha, GOLD).save(OUT / "mk-jewels-gold-sheet.png", optimize=True)

    mono = split_monogram(ink_alpha)
    fill(mono, INK).save(OUT / "mk-monogram-ink.png", optimize=True)

    # App icons: gold monogram on brand ink, as on the official dark artwork
    square_icon(mono, 512, INK, GOLD).save(APP / "icon.png", optimize=True)
    square_icon(mono, 180, INK, GOLD).save(APP / "apple-icon.png", optimize=True)
    fav = square_icon(mono, 64, INK, GOLD, inset=0.14)
    fav.save(APP / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])

    for p in sorted(OUT.glob("*.png")):
        print(p.name, Image.open(p).size)


if __name__ == "__main__":
    main()
