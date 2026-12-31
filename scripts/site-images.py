"""Cuts the pictures the 2D home page uses out of the project screenshots, in the three widths responsiveImage() expects.

    python3 scripts/site-images.py                  # crops of project screenshots
    python3 scripts/site-images.py assembly RENDERS # the open and closed object, from scripts/blender/assembly/build.py
    python3 scripts/site-images.py stages RENDERS   # its six steps, from the same script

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


def soften(image):
    """The floor shadow must be gone before the picture ends."""
    from PIL import ImageChops, ImageDraw, ImageFilter
    w, h = image.size
    mask = Image.new("L", (w // 8, h // 8), 0)
    ImageDraw.Draw(mask).ellipse((w // 80, h // 30, w // 8 - w // 80, h // 8 - h // 50), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(w // 110)).resize((w, h), Image.BICUBIC)
    solid = image.getchannel("A").point(lambda a: 255 if a > 250 else 0)
    image.putalpha(ImageChops.lighter(ImageChops.multiply(image.getchannel("A"), mask), solid))
    return image


def grade(image):
    """Brings Blender's soft AgX colours to those of the live object: deeper darks, a fuller orange."""
    from PIL import ImageEnhance
    alpha = image.getchannel("A")
    rgb = ImageEnhance.Color(image.convert("RGB")).enhance(1.2)
    curve = [round(255 * min(1, (.86 * (i / 255) + .14 * (3 * (i / 255) ** 2 - 2 * (i / 255) ** 3)) ** 1.13 * 1.02)) for i in range(256)]
    rgb = rgb.point(curve * 3)
    rgb.putalpha(alpha)
    return rgb


def assembly(renders):
    """The object: open for the hero, closed for the contact section."""
    load = lambda n: grade(soften(Image.open(os.path.join(renders, n + ".png")).convert("RGBA")))
    whole = load("poster")
    save(whole, "assembly-v2", quality=82, widths=(1200, None))
    small = whole.resize((700, round(whole.height * 700 / whole.width)), Image.LANCZOS)
    small.save(OUT + "assembly-v2-700.webp", quality=74, method=6, alpha_quality=85)  # The first thing a phone shows.
    save(load("closed"), "assembly-closed-v2", quality=82)


def stages(renders):
    """The steps of the build, for phones and reduced motion."""
    from PIL import ImageDraw
    for i in range(1, 7):
        image = Image.open(os.path.join(renders, f"build-{i}.png")).convert("RGBA")
        image = grade(soften(image) if i < 6 else image)
        if i == 6:
            # Seen from the front the opening is a plain rectangle: 2.87 by 1.87 units in a picture 3.5 units wide.
            u, big = image.width / 3.5, 4
            w, h = round(2.87 * u), round(1.87 * u)
            shot = Image.open(P + "staffly_page-3.webp").convert("RGB")
            shot = shot.crop((0, 0, round(shot.height * w / h), shot.height)).resize((w, h), Image.LANCZOS)
            mask = Image.new("L", (w * big, h * big), 0)
            ImageDraw.Draw(mask).rounded_rectangle((0, 0, w * big - 1, h * big - 1), .09 * u * big, fill=255)
            image.paste(shot, ((image.width - w) // 2, (image.height - h) // 2), mask.resize((w, h), Image.LANCZOS))
        image.save(f"{OUT}build-{i}-v1.webp", quality=76, method=6, alpha_quality=80)


jobs = {"assembly": assembly, "stages": stages}
if sys.argv[1:2] and sys.argv[1] in jobs:
    jobs[sys.argv[1]](sys.argv[2])
else:
    crops()
    pairs()
