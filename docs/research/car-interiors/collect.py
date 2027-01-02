"""Fetches finished pictures onto the page: collect.py <folder for part files> < lines of "<name> <url>" (the job id is read from the url; a new id replaces the picture).
Resumes and retries when the connection drops, and keeps jobs.json after each one. Run with pipeline/.venv/bin/python -I."""
import io, json, pathlib, re, subprocess, sys, threading, time
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
here = pathlib.Path(__file__).resolve().parent
names = {p["file"].split("/")[-1].rsplit(".", 1)[0] for p in json.loads((here / "pictures.json").read_text())}
TRIM = {"S3-bonnet": .955, "S1-bonnet": .985, "M1-bonnet": .985}  # how much of the height is kept: the bottom edge caught part of a maker's badge or lettering
out = here / "page/img/designs"; out.mkdir(parents=True, exist_ok=True)
parts = pathlib.Path(sys.argv[1]); parts.mkdir(parents=True, exist_ok=True)
jf = here / "jobs.json"; jobs = json.loads(jf.read_text()) if jf.exists() else {}; lock = threading.Lock()
def fetch(line):
    name, *_, url = line.split(); job = re.search(r'_([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.', url)[1]
    if name not in names or not url.startswith("https://d8j0ntlcm91z4.cloudfront.net/"): return print("skipped", name)
    if jobs.get(name) == job and (out / f"{name}.jpg").exists(): return
    part = parts / f"{job[:8]}.png"
    for _ in range(40):
        done = subprocess.run(["curl", "-s", "-f", "-C", "-", "--connect-timeout", "15", "--speed-limit", "1000", "--speed-time", "40", "-o", str(part), url]).returncode
        try: im = Image.open(io.BytesIO(part.read_bytes())).convert("RGB"); break
        except Exception:
            if done == 0: part.unlink(missing_ok=True)
            time.sleep(5)
    else: return print("failed", name, flush=True)
    if name in TRIM: im = im.crop((0, 0, im.width, int(im.height * TRIM[name])))
    im.save(out / f"{name}.jpg", quality=90, optimize=True); part.unlink()
    with lock: jobs[name] = job; jf.write_text(json.dumps(jobs, indent=1) + "\n"); print(name, im.size, len(jobs), "of", len(names), flush=True)
with ThreadPoolExecutor(4) as pool: list(pool.map(fetch, [l for l in sys.stdin if l.strip()]))
