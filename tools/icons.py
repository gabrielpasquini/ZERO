# Disegna le icone dell'app (python3 tools/icons.py): la fetta d'arancia rossa del logo.
from math import atan2, hypot, pi
from pathlib import Path
from PIL import Image

NIGHT, RIND, PITH, PULP, LIGHT = '#17233a', '#f26a21', '#fff0d0', '#b81f35', '#dc3b45'
OUT = Path(__file__).parent.parent / 'icons'


def icon(grid, size, name):
    img = Image.new('RGB', (grid, grid), NIGHT)
    c = (grid - 1) / 2
    for y in range(grid):
        for x in range(grid):
            dx, dy = (x - c) / 10, (y - c) / 12.5
            r = hypot(dx, dy)
            if r > 1:
                continue
            wedge = (atan2(dy, dx) / (2 * pi) * 8) % 1
            if r > 0.87:
                tone = RIND
            elif r > 0.77:
                tone = PITH
            elif r < 0.14 or min(wedge, 1 - wedge) * r * 2 * pi / 8 < 0.05:
                tone = PITH
            else:
                tone = LIGHT if dx + dy < -0.45 else PULP
            img.putpixel((x, y), tuple(int(tone[i:i + 2], 16) for i in (1, 3, 5)))
    img.resize((size, size), Image.NEAREST).save(OUT / name)


icon(32, 32, 'icon-32.png')
icon(36, 180, 'icon-180.png')
icon(32, 192, 'icon-192.png')
icon(32, 512, 'icon-512.png')
