# Рисует иконку игры (пиксель-арт 64x64, масштабируется без размытия) и раскладывает по папкам Android.
from PIL import Image, ImageDraw
import os, sys
root = os.path.join(os.path.dirname(__file__), '..')
N = 64

def background():
    im = Image.new('RGBA', (N, N))
    d = ImageDraw.Draw(im)
    bands = ['#3fa6ee', '#55b5f3', '#6fc4f6', '#8ad2f8', '#a9e0fb', '#c9ecfc', '#e8f4e0', '#fff0c0']
    for i, c in enumerate(bands): d.rectangle([0, i * 6, N, i * 6 + 6], fill=c)
    d.ellipse([40, 20, 56, 36], fill='#fff3b0'); d.ellipse([44, 24, 52, 32], fill='#fffbe0')   # солнце
    for (x, y, w) in [(6, 10, 14), (34, 6, 12), (20, 18, 10)]:                                   # облака
        d.rectangle([x, y + 2, x + w, y + 5], fill='#ffffff'); d.rectangle([x + 3, y, x + w - 4, y + 3], fill='#ffffff')
    # холмы
    d.polygon([(0, 46), (14, 40), (30, 44), (46, 38), (64, 44), (64, 64), (0, 64)], fill='#7fd35a')
    d.polygon([(0, 54), (18, 49), (36, 53), (52, 48), (64, 52), (64, 64), (0, 64)], fill='#58b447')
    return im

def foreground():
    im = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # дворец: основание и колонны
    d.rectangle([14, 42, 50, 54], fill='#f4efe2'); d.rectangle([13, 40, 51, 42], fill='#d9d1bc'); d.rectangle([13, 54, 51, 56], fill='#cfc6ae')
    for x in range(16, 48, 6): d.rectangle([x, 44, x + 2, 54], fill='#e1dac6'); d.rectangle([x + 2, 44, x + 3, 54], fill='#c9c0a8')
    d.rectangle([22, 32, 42, 40], fill='#f8f4ea'); d.rectangle([26, 34, 38, 38], fill='#8fd0f0')
    # золотой купол
    d.rectangle([24, 26, 40, 32], fill='#e9b32a'); d.rectangle([27, 22, 37, 26], fill='#f5c63a'); d.rectangle([30, 19, 34, 22], fill='#ffd95a')
    d.rectangle([26, 27, 28, 31], fill='#c98f14')
    d.rectangle([31, 10, 32, 19], fill='#d0d0d0')
    d.rectangle([33, 10, 40, 14], fill='#e8483a'); d.rectangle([40, 11, 42, 13], fill='#e8483a')           # флаг
    d.rectangle([33, 13, 40, 14], fill='#b8281c')
    # тёмная окантовка по низу для читаемости
    return im

def compose(size):
    bg, fg = background(), foreground()
    full = bg.copy(); full.alpha_composite(fg)
    return full

def up(im, size): return im.resize((size, size), Image.NEAREST)

def rounded(im, size, radius):
    im = up(im, size).convert('RGBA'); m = Image.new('L', (size, size), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=255)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0)); out.paste(im, (0, 0), m); return out

def circle(im, size):
    im = up(im, size).convert('RGBA'); m = Image.new('L', (size, size), 0)
    ImageDraw.Draw(m).ellipse([0, 0, size - 1, size - 1], fill=255)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0)); out.paste(im, (0, 0), m); return out

full = compose(N)
os.makedirs(os.path.join(root, 'www'), exist_ok=True)
rounded(full, 512, 90).save(os.path.join(root, 'www', 'icon.png'))
rounded(full, 1024, 180).save(os.path.join(root, 'icon-1024.png'))

dens = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
res = os.path.join(root, 'android-res')
for name, px in dens.items():
    d = os.path.join(res, 'mipmap-' + name); os.makedirs(d, exist_ok=True)
    rounded(full, px, px // 6).save(os.path.join(d, 'ic_launcher.png'))
    circle(full, px).save(os.path.join(d, 'ic_launcher_round.png'))
    ad = px * 108 // 48   # адаптивная иконка 108dp; содержимое в центральных 66%
    big = Image.new('RGBA', (N * 108 // 66, N * 108 // 66), (0, 0, 0, 0))
    bgfull = background().resize(big.size, Image.NEAREST)
    fgl = Image.new('RGBA', big.size, (0, 0, 0, 0)); off = (big.size[0] - N) // 2
    fgl.alpha_composite(foreground(), (off, off))
    up(bgfull, ad).save(os.path.join(d, 'ic_launcher_background.png'))
    up(fgl, ad).save(os.path.join(d, 'ic_launcher_foreground.png'))
any_dir = os.path.join(res, 'mipmap-anydpi-v26'); os.makedirs(any_dir, exist_ok=True)
xml = '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@mipmap/ic_launcher_background"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n'
for f in ('ic_launcher.xml', 'ic_launcher_round.xml'): open(os.path.join(any_dir, f), 'w').write(xml)
print('иконки готовы')
