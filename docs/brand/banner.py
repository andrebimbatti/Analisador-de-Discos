"""Gera docs/brand/banner.png.  Uso: python docs/brand/banner.py app-icon.png docs/brand/banner.png"""
import math, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
W, H, S = 1600, 480, 2
img = Image.new('RGB', (W*S, H*S), (14, 15, 20))
d = ImageDraw.Draw(img)
# brilho de fundo
glow = Image.new('RGB', (W*S, H*S), (0, 0, 0)); g = ImageDraw.Draw(glow)
g.ellipse((900*S, -200*S, 1700*S, 700*S), fill=(60, 40, 120)); glow = glow.filter(ImageFilter.GaussianBlur(160*S))
img = Image.blend(img, glow, 0.45); d = ImageDraw.Draw(img)
pal = [(124,92,255),(34,211,182),(255,122,89),(255,92,138),(59,166,255),(255,181,71),(150,214,74),(178,112,255)]
cx, cy = 1230*S, 240*S
def ring(r0, r1, parts, light):
    a = -90; tot = sum(parts); parts = [p/tot for p in parts]
    for i, frac in enumerate(parts):
        sweep = frac*360
        c = pal[i % len(pal)]; c = tuple(int(v + (255-v)*light) for v in c)
        d.pieslice((cx-r1, cy-r1, cx+r1, cy+r1), a+0.6, a+sweep-0.6, fill=c)
        a += sweep
    d.ellipse((cx-r0, cy-r0, cx+r0, cy+r0), fill=(14, 15, 20))
ring(150*S, 205*S, [.12,.06,.08,.05,.07,.04,.08,.06,.05,.04,.1,.05,.04,.06,.06], 0.35)
ring(100*S, 147*S, [.33,.27,.24,.06,.04,.03,.03], 0.15)
d.ellipse((cx-97*S, cy-97*S, cx+97*S, cy+97*S), fill=(22, 24, 32))
F = "C:/Windows/Fonts/segoeuib.ttf"; R = "C:/Windows/Fonts/segoeui.ttf"
f1 = ImageFont.truetype(F, 34*S); d.text((cx, cy), "258 GB", font=f1, fill=(240,240,248), anchor="mm")
icon = Image.open(sys.argv[1]).convert('RGBA').resize((96*S, 96*S), Image.LANCZOS)
img.paste(icon, (110*S, 112*S), icon)
d.text((228*S, 160*S), "Analisador de Disco", font=ImageFont.truetype(F, 64*S), fill=(244,244,250), anchor="lm")
d.text((112*S, 262*S), "Veja o que ocupa espaço no seu disco", font=ImageFont.truetype(R, 34*S), fill=(196,198,214), anchor="lm")
d.text((112*S, 306*S), "e libere espaço com segurança.", font=ImageFont.truetype(R, 34*S), fill=(196,198,214), anchor="lm")
x = 112*S
for t, c in [("Sunburst", pal[0]), ("Treemap", pal[1]), ("Lixeira", pal[2])]:
    f = ImageFont.truetype(F, 22*S); w = d.textlength(t, font=f)
    d.rounded_rectangle((x, 362*S, x+w+36*S, 402*S), radius=20*S, fill=tuple(int(v*0.25) for v in c), outline=c, width=2*S)
    d.text((x+18*S, 382*S), t, font=f, fill=c, anchor="lm"); x += w + 52*S
img.resize((W, H), Image.LANCZOS).save(sys.argv[2])
