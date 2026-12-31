"""Two pictures of one size held against each other: uv run --no-project --with pillow --with numpy python hold.py <a.rgba> <b.rgba> <width> <height> <sheet.jpg>"""
import sys, numpy as np
from PIL import Image
a, b, w, h, out = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
A, B = (np.fromfile(p, np.uint8).reshape(h, w, 4)[::-1, :, :3].astype(int) for p in (a, b)); d = np.abs(A - B).max(2)
print(f"the same: {(d == 0).mean():.2%}; off by 1 or 2 of 255: {((d > 0) & (d <= 2)).mean():.2%}; by 3 to 8: {((d > 2) & (d <= 8)).mean():.2%}; by more: {(d > 8).mean():.3%}; most {d.max()}; mean {np.abs(A - B).mean():.4f}")
s = Image.new("RGB", (w, h * 3)); [s.paste(Image.fromarray(x.astype(np.uint8)), (0, h * i)) for i, x in enumerate((A, B, np.repeat(np.minimum(d * 16, 255)[..., None], 3, 2)))]; s.resize((w * 2 // 3, h * 2)).save(out, quality=88)
