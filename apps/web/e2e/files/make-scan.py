"""
Makes e2e/files/scansione.pdf: one A4 page of Italian notes on the cardiac
cycle as an image only, at 200 dpi, slightly blurred and tilted like a scan.
It has no text layer, so the app must recognise it (OCR) in the browser.

    python3 e2e/files/make-scan.py e2e/files/scansione.pdf   (needs Pillow and DejaVu fonts)
"""
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

out = sys.argv[1]
W, H = 1654, 2339  # A4 at 200 dpi
img = Image.new('L', (W, H), 250)
draw = ImageDraw.Draw(img)
title = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf', 46)
body = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf', 34)
draw.text((150, 170), 'Il ciclo cardiaco', font=title, fill=20)
lines = [
    "Il ciclo cardiaco comprende una fase di contrazione, la sistole, e una fase di",
    "rilasciamento, la diastole. All'inizio della sistole ventricolare la valvola mitrale",
    "si chiude e si ode il primo tono cardiaco.",
    "",
    "Durante la contrazione isovolumetrica tutte le valvole sono chiuse: la pressione",
    "nel ventricolo sinistro sale rapidamente finché supera quella aortica e la",
    "valvola aortica si apre.",
    "",
    "La gittata sistolica è la differenza tra il volume telediastolico e il volume",
    "telesistolico. Il precarico aumenta la forza di contrazione secondo la legge",
    "di Frank-Starling.",
]
y = 300
for line in lines:
    draw.text((150, y), line, font=body, fill=25)
    y += 58
img = img.rotate(0.4, resample=Image.BICUBIC, fillcolor=250).filter(ImageFilter.GaussianBlur(0.6))
img.convert('RGB').save(out, 'PDF', resolution=200.0)
