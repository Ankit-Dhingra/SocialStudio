"""Joins gallery stills into one labelled sheet: python scripts/qa/contact-sheet.py <folder> [columns]."""
import sys, pathlib
from PIL import Image, ImageDraw
folder = pathlib.Path(sys.argv[1]); cols = int(sys.argv[2]) if len(sys.argv) > 2 else 5
files = sorted(p for p in folder.glob('*.jpg') if p.name != 'sheet.jpg')
w, h = 270, 480
rows = (len(files) + cols - 1) // cols
sheet = Image.new('RGB', (cols * w, rows * (h + 24)), 'white')
draw = ImageDraw.Draw(sheet)
for i, f in enumerate(files):
    x, y = (i % cols) * w, (i // cols) * (h + 24)
    sheet.paste(Image.open(f).convert('RGB').resize((w, h)), (x, y + 24))
    draw.text((x + 6, y + 6), f.stem, fill='black')
sheet.save(folder / 'sheet.jpg', quality=85)
print(folder / 'sheet.jpg')
