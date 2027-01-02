# The plan of what is solid round a station, from tools/services/drive.mjs's <id>.json: pipeline/.venv/bin/python tools/services/plan.py OUT.png <id>.json [x,y,heading ...]   (a car's place, city metres and degrees)
# Grey: what is solid between 0.12 and 1.5 m over the ground (a mesh's triangle as its box), red: a box of the street furniture, blue: the pumps; north up, a line every 5 m.
import json, math, sys
from PIL import Image, ImageDraw
d = json.load(open(sys.argv[2])); S, R = 24, 20; im = Image.new('RGB', (2 * R * S, 2 * R * S), 'white'); g = ImageDraw.Draw(im)
P = lambda x, y: ((x - d['x'] + R) * S, (R - (y - d['y'])) * S)
for k in range(-R, R + 1, 5): g.line([*P(d['x'] + k, d['y'] - R), *P(d['x'] + k, d['y'] + R)], '#ddd'); g.line([*P(d['x'] - R, d['y'] + k), *P(d['x'] + R, d['y'] + k)], '#ddd')
for s in d['solids']:
    if s[0].startswith('mesh'):
        x0, x1, y0, y1 = s[2]; g.rectangle([*P(x0, y1), *P(x1 + 0.03, y0 - 0.03)], outline={'mesh 0': '#8a5', 'mesh 1': '#555', 'mesh 2': '#b60'}.get(s[0], '#a0a'))
    else: x, y = s[3]; g.ellipse([*P(x - 0.25, y + 0.25), *P(x + 0.25, y - 0.25)], fill='#e00'); g.text(P(x + 0.3, y), str(s[2][10:12] if len(s[2]) > 11 else ''), fill='#a00')
for q in d['d']: g.ellipse([*P(q['x'] - 0.3, q['y'] + 0.3), *P(q['x'] + 0.3, q['y'] - 0.3)], fill='#06f')
for a in sys.argv[3:]:
    x, y, h = map(float, a.split(',')); h = math.radians(h); u, v = (math.sin(h), math.cos(h)), (math.cos(h), -math.sin(h)); c = [(2.35, .95), (2.35, -.95), (-2.35, -.95), (-2.35, .95)]
    g.polygon([P(x + u[0] * a + v[0] * b, y + u[1] * a + v[1] * b) for a, b in c], outline='#090', width=3)
im.save(sys.argv[1])
