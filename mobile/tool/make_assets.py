#!/usr/bin/env python3
"""Make the Android app icon, splash logo and in-app logo from the ERP's logo.

Run from the mobile/ folder:  python3 tool/make_assets.py   (needs Pillow)
Reads ../media/logo.png and writes into android-overlay/ and assets/.
"""
from collections import deque
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent.parent
LOGO = HERE.parent / "media" / "logo.png"
RES = HERE / "android-overlay" / "app" / "src" / "main" / "res"

WHITE = (255, 255, 255, 255)
GREEN = (125, 190, 74, 255)  # the "Foods & Beverages" green


def smooth_upscale(img: Image.Image, scale: int) -> Image.Image:
    """Upscale a flat-colour logo and re-sharpen its edges."""
    img = img.convert("RGBA")
    w, h = img.size
    big = img.resize((w * scale, h * scale), Image.LANCZOS)
    alpha = big.getchannel("A").filter(ImageFilter.GaussianBlur(scale * 0.45))
    alpha = alpha.point(lambda v: 255 if v > 140 else (0 if v < 100 else int((v - 100) * 255 / 40)))
    rgb = img.convert("RGB").resize((w * scale, h * scale), Image.NEAREST).filter(ImageFilter.MedianFilter(5))
    out = rgb.convert("RGBA")
    out.putalpha(alpha)
    return out


def logo_y() -> Image.Image:
    """The orange 'Y' that starts the YATHARTHA wordmark, cut out on its own."""
    logo = Image.open(LOGO).convert("RGBA")
    box_w, box_h = 110, 142
    a = logo.getchannel("A")
    solid = [[a.getpixel((x, y)) > 110 for x in range(box_w)] for y in range(box_h)]
    seed = next((x, y) for x in range(box_w) for y in range(box_h) if solid[y][x])
    keep = {seed}
    queue = deque([seed])
    while queue:
        x, y = queue.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < box_w and 0 <= ny < box_h and solid[ny][nx] and (nx, ny) not in keep:
                keep.add((nx, ny))
                queue.append((nx, ny))
    mask = Image.new("L", (box_w, box_h), 0)
    for x, y in keep:
        mask.putpixel((x, y), 255)
    mask = mask.filter(ImageFilter.MaxFilter(5))  # keep the soft edge pixels
    crop = logo.crop((0, 0, box_w, box_h))
    alpha = Image.composite(crop.getchannel("A"), Image.new("L", crop.size, 0), mask)
    crop.putalpha(alpha)
    crop = crop.crop(alpha.point(lambda v: 255 if v > 40 else 0).getbbox())
    return smooth_upscale(crop, 10)


def wordmark(width: int) -> Image.Image:
    logo = smooth_upscale(Image.open(LOGO), 6)
    logo = logo.crop(logo.getchannel("A").getbbox())
    return logo.resize((width, round(logo.height * width / logo.width)), Image.LANCZOS)


def paste_glyph(canvas: Image.Image, size: int, glyph_frac: float):
    g = logo_y()
    gh = round(size * glyph_frac)
    gw = round(g.width * gh / g.height)
    g = g.resize((gw, gh), Image.LANCZOS)
    bar_h = max(2, round(size * 0.035))
    gap = round(size * 0.045)
    top = (size - (gh + gap + bar_h)) // 2
    canvas.alpha_composite(g, ((size - gw) // 2, top))
    bar_w = round(gw * 0.95)
    x0 = (size - bar_w) // 2
    y0 = top + gh + gap
    ImageDraw.Draw(canvas).rounded_rectangle((x0, y0, x0 + bar_w, y0 + bar_h), radius=bar_h // 2, fill=GREEN)


def icon(size: int, circle: bool) -> Image.Image:
    scale = 4
    mask = Image.new("L", (size * scale, size * scale), 0)
    d = ImageDraw.Draw(mask)
    if circle:
        d.ellipse((0, 0, size * scale - 1, size * scale - 1), fill=255)
    else:
        d.rounded_rectangle((0, 0, size * scale - 1, size * scale - 1), radius=size * scale * 0.22, fill=255)
    mask = mask.resize((size, size), Image.LANCZOS)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    canvas.paste(Image.new("RGBA", (size, size), WHITE), (0, 0), mask)
    paste_glyph(canvas, size, 0.56)
    return canvas


def main():
    for name, f in {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}.items():
        folder = RES / f"mipmap-{name}"
        folder.mkdir(parents=True, exist_ok=True)
        icon(round(48 * f), circle=False).save(folder / "ic_launcher.png")
        icon(round(48 * f), circle=True).save(folder / "ic_launcher_round.png")
        fg_size = round(108 * f)
        fg = Image.new("RGBA", (fg_size, fg_size), (0, 0, 0, 0))
        paste_glyph(fg, fg_size, 0.38)  # inside the adaptive icon safe zone
        fg.save(folder / "ic_launcher_foreground.png")

    splash_dir = RES / "drawable-xxhdpi"
    splash_dir.mkdir(parents=True, exist_ok=True)
    wordmark(660).save(splash_dir / "splash_logo.png")  # 220dp wide

    (HERE / "assets").mkdir(exist_ok=True)
    wordmark(880).save(HERE / "assets" / "logo.png")

    # Play Store listing icon (512 x 512, no transparency)
    store = Image.new("RGBA", (512, 512), WHITE)
    paste_glyph(store, 512, 0.56)
    (HERE / "store").mkdir(exist_ok=True)
    store.convert("RGB").save(HERE / "store" / "play-icon-512.png")
    print("Assets written.")


if __name__ == "__main__":
    main()
