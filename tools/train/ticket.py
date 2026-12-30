"""The station's two machines. The ticket machine: Kobina's "Ticket Machine (Mid-Poly)" (his drive; its licence still to be confirmed) in our colours, with our words where it had a German city's.

  python -I tools/train/ticket.py paint <its folder> <out folder>       its picture painted, its metal and roughness put together: for tools/models/source.py
  python -I tools/train/ticket.py vend <folder>                         the vending machine's shell in Komkom's colours, after source.py
  python -I tools/train/ticket.py pack <ticket step> <vending step> <basisu>    the steps chosen of tools/models/stepdown.mjs (a path each, less its .bin) -> public/models/train/machines*"""
import json
import struct
import subprocess
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
S = 4096 / 1400                                  # (places are read off a picture 1400 wide)
GREEN, CREAM, GOLD, RED, INK = (20, 86, 58), (244, 239, 226), (217, 164, 65), (190, 36, 34), (34, 40, 38)


def font(px, bold=True):
    return ImageFont.truetype('/System/Library/Fonts/Avenir Next.ttc', round(px), index=0 if bold else 5)


def paint(src, out):
    im = np.asarray(Image.open(src / 'Ticket_Vending_Machine_Col.png').convert('RGB'), np.float32).copy()
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    k = np.clip((b - np.maximum(r, g) - 25) / 45, 0, 1) * (b > 60)
    k[round(955 * S):round(1240 * S), round(1290 * S):round(1400 * S)] = 0     # (the camera's sign on the red plate goes with the plate)
    body = np.array(GREEN, np.float32) * (np.clip(b / 160, 0, 1.35))[..., None]
    im += (body - im) * k[..., None]
    q = lambda *a: [round(x * S) for x in a]

    def smooth(x0, y0, x1, y1, row, tall=2):
        """a plate cleared of its words: each column as it is at `row`, where it has none"""
        x0, y0, x1, y1, a, n = q(x0, y0, x1, y1, row, tall)
        im[y0:y1, x0:x1] = im[a:a + n, x0:x1].mean(0)[None]
    smooth(1204, 1239, 1255, 1287, 1237.2, 1)
    smooth(1316, 1240, 1349, 1284, 1236.4, 1)
    smooth(1262, 1312.4, 1351, 1381, 1311.6, .6)
    x0, y0, x1, y1 = q(622, 984, 638, 1030); im[y0:y1, x0:x1] = im[y1 + 8, x0:x1].mean(0)
    x0, y0, x1, y1 = q(70, 1224, 120, 1344); im[y0:y1, x0:x1] = im[y0 - 20:y0 - 10, x0:x1].mean((0, 1))
    x0, y0, x1, y1 = q(140, 20, 312, 64); im[y0:y1, x0:x1] = im[y0:y1, x0 - 60:x0 - 30].mean((0, 1))
    x0, y0, x1, y1 = q(1186, 545, 1329, 743); im[y0:y1, x0:x1] = (9, 11, 13)
    im = Image.fromarray(np.clip(im, 0, 255).astype(np.uint8))

    def art(x0, y0, x1, y1, draw, ground=None, turn=-90):
        """drawn upright, then turned as its picture lies"""
        x0, y0, x1, y1 = q(x0, y0, x1, y1)
        w, h = (y1 - y0, x1 - x0) if turn != 180 else (x1 - x0, y1 - y0)
        a = Image.new('RGBA', (w * 2, h * 2), ground or (0, 0, 0, 0)); draw(ImageDraw.Draw(a), w * 2, h * 2)
        a = a.resize((w, h), Image.LANCZOS).rotate(turn, expand=True); im.paste(a, (x0, y0), a)

    def info(d, w, h):
        d.rectangle([0, 0, w, h * .17], fill=(*GREEN, 255)); d.text((w * .03, h * .085), 'How to buy a ticket', font=font(h * .1), fill=CREAM, anchor='lm')
        d.text((w * .97, h * .085), 'Cash, card and MoCa', font=font(h * .052, False), fill=CREAM, anchor='rm')
        for i, (a, b) in enumerate([('Touch the screen', 'and choose where you are going'), ('Pay', 'with coins, notes, a card or MoCa'), ('Take your ticket', 'and your change from the tray'), ('Hold it to the gate', 'and keep it till you leave the station')]):
            y = h * (.27 + .155 * i); e = h * .052
            d.ellipse([w * .03, y - e, w * .03 + 2 * e, y + e], fill=GOLD); d.text((w * .03 + e, y), str(i + 1), font=font(h * .07), fill=INK, anchor='mm')
            d.text((w * .03 + e * 2.9, y - h * .025), a, font=font(h * .068), fill=INK, anchor='lm'); d.text((w * .03 + e * 2.9, y + h * .036), b, font=font(h * .046, False), fill=(80, 84, 82), anchor='lm')
        x = w * .60; d.rounded_rectangle([x, h * .22, w * .97, h * .80], h * .03, fill=(232, 226, 210)); d.text((x + w * .025, h * .285), 'Fares', font=font(h * .07), fill=INK, anchor='lm')
        for i, (a, b) in enumerate([('One way, any stop', '₵5'), ('There and back', '₵9'), ('Day ticket', '₵15'), ('School, over 60', '₵2.50'), ('Under 5', 'Free')]):
            y = h * (.385 + .088 * i); d.line([x + w * .025, y + h * .042, w * .945, y + h * .042], fill=(205, 197, 178), width=2)
            d.text((x + w * .025, y), a, font=font(h * .047, False), fill=INK, anchor='lm'); d.text((w * .945, y), b, font=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf', round(h * .05)), fill=INK, anchor='rm')
        d.line([w * .03, h * .87, w * .97, h * .87], fill=(205, 197, 178), width=2); d.text((w * .03, h * .93), 'Trouble with a ticket? Ask at the ticket windows beside you.', font=font(h * .046, False), fill=(80, 84, 82), anchor='lm')
    art(1209, 997, 1344, 1216, info, (250, 249, 245, 255))
    one = lambda t, k=.5, c=CREAM, b=True: lambda d, w, h: d.text((w / 2, h / 2), t, font=font(h * k, b), fill=c, anchor='mm')
    yellow = (250, 214, 60)
    art(1236, 1236, 1258, 1288, one('HELP', .72, yellow)); art(1222, 1236, 1240, 1288, one('112', .85, yellow)); art(1206, 1236, 1216, 1288, one('Misuse is an offence', .5, yellow, False))
    art(1316, 1238, 1348, 1286, lambda d, w, h: (d.text((w / 2, h * .32), 'Press, then', font=font(h * .24), fill=yellow, anchor='mm'), d.text((w / 2, h * .66), 'speak', font=font(h * .24), fill=yellow, anchor='mm')))

    def say(d, w, h):
        d.text((w * .07, h * .13), 'In an emergency', font=font(h * .10), fill=yellow, anchor='lm')
        for i, t in enumerate(['Stay calm', 'Say where you are', 'Say what happened', 'Say who is hurt', 'Wait for an answer']):
            y = h * (.31 + .145 * i); d.ellipse([w * .07, y - h * .02, w * .07 + h * .04, y + h * .02], fill=yellow); d.text((w * .15, y), t, font=font(h * .078, False), fill=yellow, anchor='lm')
    art(1262, 1311, 1350, 1381, say)
    art(76, 1090, 112, 1344, one('Cash  ·  Card  ·  MoCa', .56), None, 90)
    # (the city's own: its mark at the left of the band)
    logo = Image.open(ROOT / 'public/brand/chale-city-white.png').convert('RGBA'); logo = logo.crop(logo.getbbox()); h = round(44 * S); logo = logo.resize((round(logo.width * h / logo.height), h), Image.LANCZOS).rotate(90, expand=True); im.paste(logo, (round(94 * S) - logo.width // 2, round(1040 * S) - logo.height // 2), logo)
    art(110, 10, 345, 70, one('TICKETS', .62, GREEN), None, 180)
    im.save(out / 'ticket_col.png')
    n = {c: np.asarray(Image.open(src / f'TicketVendingMachine_Met-TicketVendingMachine_Ro@channels={c}.png').convert('RGB'))[..., 0] for c in 'GB'}
    o = np.stack([np.full_like(n['G'], 255), n['G'], n['B']], -1); x0, y0, x1, y1 = q(1186, 545, 1329, 743); o[y0:y1, x0:x1, 1:] = (30, 0); Image.fromarray(o).save(out / 'ticket_orm.png')
    print('metal', n['B'].mean(), 'rough', n['G'].mean())


def vend(d):
    """the vending machine (Emanuel Silva, CC BY 4.0), after source.py: less deep, and in the colours of Komkom, the city's general store. Its goods, all real brands in a photograph, were left out:
    the mall's own stand in it (station.rs)"""
    p = d / 'vend_src.bin'; b = bytearray(p.read_bytes()); nv = struct.unpack('<I', b[4:8])[0]; v = np.frombuffer(b, '<f4', nv * 3, 12).reshape(-1, 3).copy()
    v[:, 2] = (v[:, 2] - v[:, 2].min()) * .8 if np.ptp(v[:, 2]) > .8 else v[:, 2]; b[12:12 + nv * 12] = v.astype('<f4').tobytes(); p.write_bytes(b); print(v.min(0), v.max(0))
    look = {'Outside_box': ((24, 34, 58), 110, 0), 'Outside_plastic_color_material': ((236, 186, 22), 90, 0), 'Main_Materials_black_portion': ((26, 28, 32), 70, 0), 'Main_Materials_black_portion_Money_slot': ((60, 62, 66), 90, 255), 'Main_Materials': ((20, 33, 61), 110, 0), 'Metal_keyhole': ((190, 192, 194), 60, 255), 'Keyhole': ((20, 20, 20), 160, 0), 'Buttons': ((206, 208, 210), 80, 255)}
    j = json.loads((d / 'vend_src.json').read_text())
    for k, m in enumerate(j['materials']):
        if m['name'] in look:
            c, r, e = look[m['name']]; w, h = m['albedo']; (d / f'vend_albedo{k}.rgba').write_bytes(bytes((*c, 255)) * (w * h)); w, h = m['orm']; (d / f'vend_orm{k}.rgba').write_bytes(bytes((255, r, e, 255)) * (w * h))


def pack(ticket, vending, basisu):
    b = b''; both = [Path(ticket), Path(vending)]
    for k, f in enumerate(both):
        a = Path(f'{f}.bin').read_bytes(); nv, ni = struct.unpack('<II', a[4:12]); o = 12; take = lambda t, n: np.frombuffer(a, t, n, o)
        p = take('<f4', nv * 3); o += nv * 12; n = take('<f4', nv * 3).reshape(-1, 3); o += nv * 12; u = take('<f4', nv * 2).copy(); o += nv * 8; i = take('<u4', ni)
        u[0::2] = np.clip(u[0::2], 0, .99999) + k  # (a layer of the picture each)
        q = np.zeros((nv, 4), np.int8); q[:, :3] = np.round(n * 127); t = np.zeros((nv, 4), np.uint8); t[:, 1] = 110
        b += struct.pack('<II', nv, ni) + p.tobytes() + q.tobytes() + u.astype('<f4').tobytes() + t.tobytes() + i.astype('<u2').tobytes() + (b'\0\0' if ni % 2 else b'')
    (ROOT / 'public/models/train/machines.bin').write_bytes(b); print('machines.bin', len(b))
    how = {'color': ['-q', '255', '-comp_level', '2', '-srgb'], 'normal': ['-uastc', '-uastc_level', '2', '-uastc_rdo_l', '3.0', '-ktx2_zstandard_level', '18', '-linear', '-normal_map'], 'orm': ['-q', '255', '-comp_level', '2', '-linear']}
    for k, h in how.items():
        for tag, side in (('', 2048 if k == 'color' else 1024), ('_small', 1024 if k == 'color' else 512)):
            fs = []
            for f in both:
                a = np.frombuffer(Path(f'{f}_{k}.rgba').read_bytes(), np.uint8); s = round((len(a) / 4) ** .5); a = a.reshape(s, s, 4)[..., :3].copy()
                if k == 'orm':
                    a[..., 2] = 128 + a[..., 2] // 2 * (a[..., 2] > 100)     # (src/mall/home.ts: a half as painted, over it metal)
                g = Path(f'{f}_{k}{tag}.png'); Image.fromarray(a).resize((side,) * 2, Image.LANCZOS).save(g); fs += ['-file', str(g)]
            t = ROOT / f'public/models/train/machines_{k}{tag}.ktx2'; subprocess.run([basisu, '-ktx2', *h, '-mipmap', '-tex_type', '2darray', *fs, '-output_file', str(t)], check=True, stdout=subprocess.DEVNULL); print(t.name, round(t.stat().st_size / 1e6, 2), 'MB')


if sys.argv[1] == 'paint':
    Path(sys.argv[3]).mkdir(parents=True, exist_ok=True); paint(Path(sys.argv[2]), Path(sys.argv[3]))
elif sys.argv[1] == 'vend':
    vend(Path(sys.argv[2]))
else:
    pack(*sys.argv[2:5])
