"""Extract a downloaded zip into a new, empty folder, refusing anything that could land outside it.

    node tools/py.mjs tools/human/safe_unzip.py <archive.zip> <empty-folder>

Downloads are untrusted data: every member is checked before anything is written (no absolute paths, no "..", no
symlinks, no device files), and the total size is capped. Prints the member count, bytes and the top-level folders.
"""
from __future__ import annotations

import stat
import sys
import zipfile
from pathlib import Path, PurePosixPath

MAX_BYTES = 4 << 30  # 4 GiB unpacked, far above any asset pack we use


def main(archive: str, dest: str) -> None:
    out = Path(dest).resolve()
    if out.exists() and any(out.iterdir()):
        sys.exit(f"refusing: {out} is not empty")
    out.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(archive) as z:
        members = z.infolist()
        total = 0
        for m in members:
            name = PurePosixPath(m.filename)
            mode = m.external_attr >> 16
            if name.is_absolute() or ".." in name.parts or "\\" in m.filename or ":" in m.filename:
                sys.exit(f"refusing member {m.filename!r}: path escapes the folder")
            if mode and (stat.S_ISLNK(mode) or stat.S_ISCHR(mode) or stat.S_ISBLK(mode) or stat.S_ISFIFO(mode)):
                sys.exit(f"refusing member {m.filename!r}: not a regular file or folder")
            total += m.file_size
        if total > MAX_BYTES:
            sys.exit(f"refusing: {total} bytes unpacked is over the cap")
        for m in members:
            target = (out / m.filename).resolve()
            if not (target == out or str(target).startswith(str(out) + "/")):
                sys.exit(f"refusing member {m.filename!r}: resolves outside the folder")
            if m.is_dir():
                target.mkdir(parents=True, exist_ok=True)
                continue
            target.parent.mkdir(parents=True, exist_ok=True)
            with z.open(m) as src, open(target, "wb") as dst:
                while chunk := src.read(1 << 20):
                    dst.write(chunk)
    tops = sorted({PurePosixPath(m.filename).parts[0] for m in members if m.filename.strip("/")})
    print(f"{len(members)} members, {total / 1e6:.1f} MB unpacked into {out}")
    print("top level:", ", ".join(tops[:20]))


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
