"""Cuts the pictures the 2D home page uses out of the project screenshots, in the three widths responsiveImage() expects.

    python3 scripts/site-images.py

Raise the version in the file name whenever a picture changes: /images is cached for a year.
"""
import os, sys
from PIL import Image

OUT = "public/images/site/"
P = "public/images/projects/"
CROPS = {
    "meals-phones-v1": (P + "meals-mobile-C-17i31l.png", (32, 36, 1396, 718)),
    "apex-storybook-v1": (P + "apex-design-systems-2-z2M07PuW.png", (0, 90, 1500, 746)),
    "mivi-campaign-v1": (P + "mivi-brand-section.png", (553, 48, 1293, 588)),
}


def save(image, name, quality=84, widths=(800, 1200, None)):
    for width in widths:
        out = image if not width or width >= image.width else image.resize((width, round(image.height * width / image.width)), Image.LANCZOS)
        out.save(f"{OUT}{name}{f'-{width}' if width else ''}.webp", quality=quality, method=6, alpha_quality=100)


# A working dashboard: rows and counts are made unreadable on purpose.
def departures():
    from PIL import ImageFilter
    image = Image.open(P + "admin-pannel-1.png").convert("RGB")
    k = image.width / Image.open(P + "admin-pannel-1.webp").width
    image = image.crop([round(v * k) for v in (22, 33, 758, 559)])
    u = image.width / 856
    for box in [(174, 238, 836, 554), (190, 114, 210, 134), (338, 114, 362, 134), (486, 114, 508, 134), (634, 114, 658, 134)]:
        box = tuple(round(v * u) for v in box)
        piece = image.crop(box)
        # Shrinking throws the detail away; the blur only makes what is left look calm.
        small = piece.resize((max(2, round(piece.width / u / 11)), max(2, round(piece.height / u / 8))), Image.BOX)
        image.paste(small.resize(piece.size, Image.BICUBIC).filter(ImageFilter.GaussianBlur(2 * u)), box[:2])
    save(image, "apex-departures-v2")
    print("apex-departures-v2", image.size)


def crops():
    departures()
    for name, (source, box) in CROPS.items():
        image = Image.open(source).convert("RGB")
        # Boxes are measured on the 1600 px copies; the PNG originals can be larger.
        small = Image.open(source.replace(".png", ".webp"))
        k = image.width / small.width
        save(image.crop([round(v * k) for v in box]), name)
        print(name, image.size, "scale", round(k, 2))


# Pages of one brand set next to each other. Only the pages meant to be shown are used.
PAIRS = {
    "meals-second-v1": (P + "meals-1-C0zKTUM2.png", [(22, 25, 516, 653), (1055, 25, 1558, 653)]),
    "meals-third-v1": (P + "meals-4-BsYL2M5F.png", [(23, 27, 396, 651), (855, 54, 1229, 651)]),
}


def pairs():
    for name, (source, boxes) in PAIRS.items():
        image = Image.open(source).convert("RGB")
        k = image.width / Image.open(source.replace(".png", ".webp")).width
        pages = [image.crop([round(v * k) for v in box]) for box in boxes]
        height, gap = min(page.height for page in pages), 28
        sheet = Image.new("RGB", (sum(page.width for page in pages) + gap * 3, height + gap), "#e9e8e3")
        x = gap
        for page in pages:
            sheet.paste(page.crop((0, 0, page.width, height)), (x, gap))
            x += page.width + gap
        save(sheet, name)
        print(name, sheet.size)


crops()
pairs()
