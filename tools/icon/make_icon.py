"""Draws the app icon (original art): a folded map, a dashed route and a marker with a compass star.
Usage: python3 make_icon.py <out_dir>"""
import math, sys
from PIL import Image, ImageDraw, ImageFilter

S = 4                      # supersampling
N = 512 * S


def p(pts):
    return [(x * S, y * S) for x, y in pts]


def bezier(a, b, c, d, n=80):
    out = []
    for i in range(n + 1):
        t = i / n
        u = 1 - t
        out.append(tuple(u**3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t**3 * d[k] for k in (0, 1)))
    return out


def stroke(draw, pts, width, fill):
    r = width * S / 2
    q = p(pts)
    for (x0, y0), (x1, y1) in zip(q, q[1:]):
        steps = int(math.dist((x0, y0), (x1, y1)) / S) + 1
        for i in range(steps + 1):
            x, y = x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps
            draw.ellipse([x - r, y - r, x + r, y + r], fill=fill)


# background: deep teal gradient
bg = Image.new("RGB", (N, N))
d = ImageDraw.Draw(bg)
top, bot = (30, 92, 105), (16, 41, 54)
for y in range(N):
    t = y / (N - 1)
    d.line([(0, y), (N, y)], fill=tuple(round(top[k] + (bot[k] - top[k]) * t) for k in range(3)))

# folded map: three panels, zigzag top and bottom
panels = [
    [(88, 188), (200, 154), (200, 372), (88, 406)],
    [(200, 154), (312, 188), (312, 406), (200, 372)],
    [(312, 188), (424, 154), (424, 372), (312, 406)],
]
outline = [(88, 188), (200, 154), (312, 188), (424, 154), (424, 372), (312, 406), (200, 372), (88, 406)]

shadow = Image.new("L", (N, N), 0)
ImageDraw.Draw(shadow).polygon(p([(x + 6, y + 16) for x, y in outline]), fill=110)
shadow = shadow.filter(ImageFilter.GaussianBlur(12 * S))
bg.paste((5, 16, 22), (0, 0), shadow)

# map artwork drawn flat, then shaded per panel
art = Image.new("RGB", (N, N), (244, 236, 212))
a = ImageDraw.Draw(art)
# forest patches and a lake
a.ellipse(p([(60, 130), (210, 250)]), fill=(184, 205, 148))
a.ellipse(p([(330, 290), (470, 440)]), fill=(184, 205, 148))
lake = bezier((88, 318), (130, 270), (196, 300), (180, 346)) + bezier((180, 346), (165, 392), (110, 420), (60, 392))
a.polygon(p(lake), fill=(112, 180, 200))
# river out of the lake
stroke(a, bezier((172, 320), (250, 300), (250, 390), (340, 420)), 10, (112, 180, 200))
# contour lines
for off in (0, 22):
    stroke(a, bezier((300, 178 + off), (340, 225 + off), (392, 185 + off), (440, 240 + off)), 5, (205, 178, 128))
# dashed route to the marker
route = bezier((136, 372), (210, 350), (196, 236), (262, 254), 200) + bezier((262, 254), (304, 262), (292, 310), (330, 312), 200)
acc, on, seg = 0.0, True, [route[0]]
for u, v in zip(route, route[1:]):
    acc += math.dist(u, v)
    seg.append(v)
    if acc >= (20 if on else 17):
        if on:
            stroke(a, seg, 11, (196, 66, 24))
        acc, on, seg = 0.0, not on, [v]
if on and len(seg) > 1:
    stroke(a, seg, 11, (196, 66, 24))
# start dot
a.ellipse(p([(122, 358), (150, 386)]), fill=(196, 66, 24))

for i, quad in enumerate(panels):
    mask = Image.new("L", (N, N), 0)
    ImageDraw.Draw(mask).polygon(p(quad), fill=255)
    layer = art if i != 1 else Image.blend(art, Image.new("RGB", (N, N), (60, 50, 30)), 0.13)
    bg.paste(layer, (0, 0), mask)

d = ImageDraw.Draw(bg)

# marker: teardrop with its tip at the end of the route
cx, cy, r, tip = 330, 160, 74, (330, 312)
ang = math.asin(r / (tip[1] - cy))           # half-angle at the tip
th = math.pi / 2 - ang                       # tangent points, measured from straight down
left = math.pi / 2 + th
right = math.pi / 2 - th + 2 * math.pi
pin = [tip] + [(cx + r * math.cos(left + (right - left) * i / 120), cy + r * math.sin(left + (right - left) * i / 120)) for i in range(121)]

sh = Image.new("L", (N, N), 0)
ImageDraw.Draw(sh).ellipse(p([(cx - 40, tip[1] - 12), (cx + 40, tip[1] + 14)]), fill=120)
bg.paste((30, 30, 20), (0, 0), sh.filter(ImageFilter.GaussianBlur(5 * S)))
d = ImageDraw.Draw(bg)
d.polygon(p(pin), fill=(244, 104, 24))
d.line(p(pin + [pin[0]]), fill=(255, 255, 255), width=8 * S, joint="curve")
# white face with a four-point compass star
d.ellipse(p([(cx - 47, cy - 47), (cx + 47, cy + 47)]), fill=(255, 251, 240))


def star(long, short, rot, fill):
    pts = []
    for i in range(8):
        t = rot + i * math.pi / 4
        rad = long if i % 2 == 0 else short
        pts.append((cx + rad * math.sin(t), cy - rad * math.cos(t)))
    d.polygon(p(pts), fill=fill)


star(40, 11, 0, (20, 58, 72))
d.polygon(p([(cx, cy - 40), (cx - 8, cy - 8), (cx, cy), (cx + 8, cy - 8)]), fill=(196, 40, 20))

out = sys.argv[1]
for size in (512, 192, 180):
    bg.resize((size, size), Image.LANCZOS).save(f"{out}/icon-{size}.png", optimize=True)
