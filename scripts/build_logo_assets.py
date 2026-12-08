"""
Builds the web logo files from the official MK Jewels logo supplied in mk-jewels-logos/
(gold monogram on black, 1920x1080; kept out of git). Nothing is redrawn: the gold shapes are lifted
off the black background as an alpha mask (anti-aliasing kept) and filled with the
logo's own gold, measured from the artwork.

Outputs
  public/brand/mk-logo-full-gold.png  monogram + JEWELS + 1999 + Mumbai | Ahmedabad (customer header, login)
  public/brand/mk-jewels-gold.png     monogram + JEWELS (dashboard header)
  src/app/icon.png, src/app/apple-icon.png   gold MK monogram on black

Run:  python scripts/build_logo_assets.py
"""
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SRC = next((ROOT / "mk-jewels-logos").glob("ChatGPT Image*.jpg"))
OUT = ROOT / "public" / "brand"
APP = ROOT / "src" / "app"
BLACK = (10, 10, 10)


def gold_of(img: Image.Image) -> tuple:
    """Average colour of the solid gold pixels."""
    px = [p for p in img.get_flattened_data() if sum(p) > 3 * 170]
    return tuple(round(sum(c[i] for c in px) / len(px)) for i in range(3))


def lift(img: Image.Image, box, gold) -> Image.Image:
    """Gold-on-black region -> flat gold on transparent, trimmed to the artwork."""
    region = img.crop(box)
    lum = region.convert("L")
    # black (~10) -> 0, solid gold (~190) -> 255
    alpha = lum.point(lambda v: 0 if v < 25 else min(255, round((v - 25) * 255 / 160)))
    out = Image.new("RGBA", region.size, gold + (0,))
    out.putalpha(alpha)
    return out.crop(alpha.getbbox())


def pad(img: Image.Image, px: int) -> Image.Image:
    canvas = Image.new("RGBA", (img.width + 2 * px, img.height + 2 * px), (0, 0, 0, 0))
    canvas.paste(img, (px, px), img)
    return canvas


def height(img: Image.Image, h: int) -> Image.Image:
    return img.resize((round(img.width * h / img.height), h), Image.LANCZOS)


def icon(mark: Image.Image, size: int) -> Image.Image:
    bg = Image.new("RGBA", (size, size), BLACK + (255,))
    m = mark.copy()
    m.thumbnail((round(size * 0.62), round(size * 0.62)), Image.LANCZOS)
    bg.paste(m, ((size - m.width) // 2, (size - m.height) // 2), m)
    return bg


def main():
    src = Image.open(SRC).convert("RGB")
    gold = gold_of(src)
    print("logo gold:", "#%02x%02x%02x" % gold)

    full = lift(src, (740, 200, 1180, 880), gold)          # everything
    with_jewels = lift(src, (740, 200, 1180, 785), gold)   # monogram + JEWELS (above the 1999 rule)
    monogram = lift(src, (740, 200, 1180, 705), gold)      # MK + ®

    OUT.mkdir(parents=True, exist_ok=True)
    pad(height(full, 360), 8).save(OUT / "mk-logo-full-gold.png", optimize=True)
    pad(height(with_jewels, 240), 6).save(OUT / "mk-jewels-gold.png", optimize=True)
    icon(monogram, 512).save(APP / "icon.png", optimize=True)
    icon(monogram, 180).convert("RGB").save(APP / "apple-icon.png", optimize=True)
    print("done")


if __name__ == "__main__":
    main()
