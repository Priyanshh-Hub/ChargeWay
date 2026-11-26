import math, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__))   # run: pip install pillow numpy imageio-ffmpeg ; python tools/render_reel.py
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import imageio_ffmpeg

W, H, FPS, SCENE, XF = 1280, 720, 24, 4.0, 0.6
N = int(SCENE * 4 * FPS)
SRC = os.path.join(HERE, '..', 'Frontend') + os.sep
GREEN, TEAL = (34, 224, 122), (18, 181, 203)

def font(size, w=500):
    f = ImageFont.truetype(os.path.join(HERE, 'Outfit.ttf'), size); f.set_variation_by_axes([w]); return f
F = {k: font(*v) for k, v in dict(h1=(40, 600), h2=(30, 600), body=(22, 400), small=(18, 400), big=(96, 700), tag=(17, 500), pin=(64, 700), btn=(26, 600)).items()}
MONO = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf', 30)

def cover(path):
    im = Image.open(SRC + path).convert('RGB'); s = max(W * 1.28 / im.width, H * 1.28 / im.height)
    return im.resize((int(im.width * s), int(im.height * s)), Image.LANCZOS)
IMGS = [cover('Background.png'), cover('Reference3.png'), cover('Reference1.png'), cover('Reference5.png')]
# per-scene camera: (start zoom, end zoom, focus x, focus y) focus as fraction of the source image
CAM = [(1.00, 1.10, .62, .52), (1.10, 1.00, .58, .55), (1.00, 1.12, .50, .45), (1.08, 1.00, .56, .55)]


import re as _re
_RUP = {}
def _rupee_font(size):
    if size not in _RUP: _RUP[size] = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', size)
    return _RUP[size]
def txt(d, xy, s, font=None, fill=None, anchor='la'):
    # Outfit has no rupee sign, so draw it with DejaVu and keep the rest in Outfit.
    if '\u20b9' not in s: return d.text(xy, s, font=font, fill=fill, anchor=anchor)
    parts = [p for p in _re.split('(\u20b9)', s) if p]; fonts = [_rupee_font(int(font.size)) if p == '\u20b9' else font for p in parts]
    ws = [d.textlength(p, font=f) for p, f in zip(parts, fonts)]; total = sum(ws); x, y = xy
    x0 = x if anchor[0] == 'l' else x - total / 2 if anchor[0] == 'm' else x - total
    asc, desc = font.getmetrics(); base = y + (asc - desc) / 2 if anchor[1] == 'm' else y
    for p, f, w in zip(parts, fonts, ws): d.text((x0, base), p, font=f, fill=fill, anchor='ls'); x0 += w

def ease(x): x = max(0, min(1, x)); return x * x * (3 - 2 * x)
def seg(t, a, b): return ease((t - a) / (b - a))

def base(i, t):
    im = IMGS[i]; z0, z1, fx, fy = CAM[i]; z = z0 + (z1 - z0) * (t / SCENE)
    vw, vh = im.width / (1.28 * z) * 1.0, im.height / (1.28 * z) * 1.0   # visible window in source px
    vw, vh = W * 1.0 / z * (im.width / (W * 1.28)) * 1.28, H * 1.0 / z * (im.width / (W * 1.28)) * 1.28
    vh = vw * H / W
    cx = fx * im.width + (t - SCENE / 2) * 12; cy = fy * im.height
    x0 = min(max(cx - vw / 2, 0), im.width - vw); y0 = min(max(cy - vh / 2, 0), im.height - vh)
    return im.crop((int(x0), int(y0), int(x0 + vw), int(y0 + vh))).resize((W, H), Image.BILINEAR)

def shade(img):
    a = np.asarray(img).astype(np.float32)
    xs = np.linspace(0, 1, W)[None, :, None]; ys = np.linspace(0, 1, H)[:, None, None]
    dark = 0.20 + 0.55 * np.clip(1 - xs / 0.62, 0, 1) + 0.25 * np.clip((ys - 0.7) / 0.3, 0, 1)   # left + bottom
    return Image.fromarray((a * (1 - dark)).clip(0, 255).astype(np.uint8))

def card(d, x, y, w, h, alpha=1.0):
    d.rounded_rectangle((x, y, x + w, y + h), 30, fill=(8, 15, 12, int(225 * alpha)), outline=(255, 255, 255, int(38 * alpha)), width=2)

def chip(d, x, y, text, on=False, a=1.0, f=None):
    f = f or F['body']; tw = d.textlength(text, font=f); w = int(tw + 40)
    d.rounded_rectangle((x, y, x + w, y + 46), 23, fill=(GREEN + (int(255 * a),)) if on else (255, 255, 255, int(24 * a)), outline=None if on else (255, 255, 255, int(46 * a)))
    txt(d, (x + 20, y + 23), text, font=f, fill=((4, 19, 11, int(255 * a)) if on else (226, 232, 240, int(255 * a))), anchor='lm'); return x + w + 12

def label(d, n, word, t):
    a = int(255 * seg(t, .2, .7)); txt(d, (1230, 650), f"0{n} / 04   {word}", font=F['tag'], fill=(255, 255, 255, int(190 * a / 255)), anchor='rm')
    txt(d, (1230, 678), "Illustrative reel", font=F['tag'], fill=(255, 255, 255, int(90 * a / 255)), anchor='rm')

def ui(i, t, img):
    d = ImageDraw.Draw(img, 'RGBA')
    a = seg(t, .3, .9); dy = int((1 - a) * 36)
    X, Y, CW = 700, 300 + dy, 520
    if i == 0:                                                   # FIND: pin + station card
        px, py = 1010, 190
        for k in range(3):
            p = ((t * 0.55 + k / 3) % 1); r = 16 + p * 70
            d.ellipse((px - r, py - r, px + r, py + r), outline=GREEN + (int(150 * (1 - p) * a),), width=3)
        d.ellipse((px - 11, py - 11, px + 11, py + 11), fill=GREEN + (int(255 * a),))
        card(d, X, Y, CW, 250, a)
        txt(d, (X + 34, Y + 36), "Pimpri Hub", font=F['h1'], fill=(255, 255, 255, int(255 * a)), anchor='lm')
        txt(d, (X + 34, Y + 78), "Pimpri, Pune  ·  Open now", font=F['body'], fill=(148, 163, 184, int(255 * a)), anchor='lm')
        x = X + 34
        for s in ("DC 60 kW", "CCS2", "₹18 / kWh"): x = chip(d, x, Y + 112, s, a=a, f=F['small'])
        txt(d, (X + 34, Y + 205), "2 of 4 free now", font=F['h2'], fill=GREEN + (int(255 * a),), anchor='lm')
        txt(d, (X + CW - 34, Y + 205), "Live status", font=F['small'], fill=(148, 163, 184, int(255 * a)), anchor='rm')
    elif i == 1:                                                 # BOOK: slot, UPI, PIN
        card(d, X, Y - 20, CW, 330, a)
        txt(d, (X + 34, Y + 14), "Reserve a slot", font=F['h1'], fill=(255, 255, 255, int(255 * a)), anchor='lm')
        sel = seg(t, 1.1, 1.4) > 0.5; x = X + 34
        for s, on in (("05:00 PM", False), ("05:30 PM", sel), ("06:00 PM", False)): x = chip(d, x, Y + 52, s, on=on, a=a, f=F['small'])
        pay = seg(t, 1.6, 2.0)
        if pay < 1:
            d.rounded_rectangle((X + 34, Y + 130, X + CW - 34, Y + 190), 30, fill=GREEN + (int(255 * a * (1 - pay)),))
            txt(d, (X + CW / 2, Y + 160), "Pay ₹216 with UPI", font=F['btn'], fill=(4, 19, 11, int(255 * a * (1 - pay))), anchor='mm')
        if pay > 0:
            txt(d, (X + 34, Y + 160), "✓  Paid by UPI", font=F['h2'], fill=GREEN + (int(255 * pay),), anchor='lm')
            pin = seg(t, 2.3, 2.9)
            txt(d, (X + 34, Y + 214), "Your check-in PIN", font=F['small'], fill=(148, 163, 184, int(255 * pin)), anchor='lm')
            for k, ch in enumerate("4821"):
                bx = X + 34 + k * 84
                d.rounded_rectangle((bx, Y + 236, bx + 70, Y + 306), 16, fill=(255, 255, 255, int(26 * pin)), outline=GREEN + (int(220 * pin),), width=2)
                txt(d, (bx + 35, Y + 271), ch, font=F['pin'], fill=(255, 255, 255, int(255 * pin)), anchor='mm')
    elif i == 2:                                                 # CHARGE: live meter
        pct = 18 + 64 * ease((t - 0.5) / 3.2)
        card(d, X, Y - 20, CW, 300, a)
        txt(d, (X + 34, Y + 14), "Charging", font=F['h1'], fill=(255, 255, 255, int(255 * a)), anchor='lm')
        txt(d, (X + CW - 34, Y + 14), "60 kW", font=F['h2'], fill=TEAL + (int(255 * a),), anchor='rm')
        txt(d, (X + 34, Y + 110), f"{int(pct)}%", font=F['big'], fill=GREEN + (int(255 * a),), anchor='lm')
        bar = (X + 34, Y + 176, X + CW - 34, Y + 200)
        d.rounded_rectangle(bar, 12, fill=(255, 255, 255, int(28 * a)))
        fw = (bar[2] - bar[0]) * pct / 100
        d.rounded_rectangle((bar[0], bar[1], bar[0] + fw, bar[3]), 12, fill=GREEN + (int(255 * a),))
        txt(d, (X + 34, Y + 240), f"{pct * .3:4.1f} kWh   ·   ₹{pct * 2.7:3.0f} so far", font=F['body'], fill=(203, 213, 225, int(255 * a)), anchor='lm')
    else:                                                        # GO: complete
        card(d, X, Y, CW, 250, a)
        d.ellipse((X + 34, Y + 34, X + 94, Y + 94), fill=GREEN + (int(255 * a),))
        d.line((X + 50, Y + 64, X + 61, Y + 76, X + 80, Y + 52), fill=(4, 19, 11, int(255 * a)), width=7, joint='curve')
        txt(d, (X + 116, Y + 56), "Session complete", font=F['h1'], fill=(255, 255, 255, int(255 * a)), anchor='lm')
        txt(d, (X + 34, Y + 130), "24 kWh  ·  28 min  ·  ₹216", font=F['h2'], fill=GREEN + (int(255 * a),), anchor='lm')
        txt(d, (X + 34, Y + 186), "Invoice sent. You paid only for what you used.", font=F['body'], fill=(148, 163, 184, int(255 * a)), anchor='lm')
    label(d, i + 1, ("Find", "Book", "Charge", "Go")[i], t)

def scene(i, t):
    img = shade(base(i, t)).convert('RGB'); ui(i, t, img)
    return img

def frame(n):
    t = n / FPS; k = int(t // SCENE) % 4; lt = t - int(t // SCENE) * SCENE
    cur = scene(k, lt)
    if lt < XF:                                                  # crossfade from the previous scene (its time keeps running)
        prev = scene((k - 1) % 4, SCENE + lt); return Image.blend(prev, cur, ease(lt / XF))
    return cur

if __name__ == '__main__':
    ff = imageio_ffmpeg.get_ffmpeg_exe(); outs = []
    def enc(args, path):
        return subprocess.Popen([ff, '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-'] + args + [path], stdin=subprocess.PIPE)
    out = os.path.join(HERE, '..', 'Frontend', 'public', 'videos') + os.sep
    os.makedirs(out, exist_ok=True)
    p1 = enc(['-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-pix_fmt', 'yuv420p', '-movflags', '+faststart'], out + 'hero-reel.mp4')
    p2 = enc(['-an', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '38', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '4'], out + 'hero-reel.webm')
    for n in range(N):
        im = frame(n)
        if n == 0: im.save(out + 'hero-poster.jpg', quality=86)
        if n == int(5.3 * FPS): im.save(out + 'poster_book.jpg', quality=86)
        b = im.tobytes(); p1.stdin.write(b); p2.stdin.write(b)
        if n % 48 == 0: print('frame', n, '/', N, flush=True)
    p1.stdin.close(); p2.stdin.close(); p1.wait(); p2.wait(); print('done')
