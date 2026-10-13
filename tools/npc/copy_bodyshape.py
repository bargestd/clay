"""Copy spiderbench's bodyShape (GLSL) into src/npc/bodyShape.ts, byte for byte.

    python3 tools/npc/copy_bodyshape.py [--spiderbench=/path/to/spiderbench]
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SB = Path(next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--spiderbench=")), "/Users/kobina/WebstormProjects/spiderbench"))
src = (SB / "src/world/npc/crowd.js").read_text()
a = src.index("    vec3 bodyShape(vec3 p) {")
b = src.index("    // (peds r2) optional parts (hairstyles, hat, glasses, bag, scarf)")
body = src[a:b].rstrip() + "\n"
assert "`" not in body and "${" not in body
head = """// Body types: spiderbench's bodyShape, as it is (src/world/npc/crowd.js, skinningGLSL): the rest pose reshaped before
// skinning, per bone group, so a heavy person is wider and deeper in the torso with a belly, thicker in the neck, arms
// and legs, and keeps the head's size. It reads the build from `iM.z` (girth = 0.8 + floor(iM.z) / 100) and the
// bones from `aSI` / `aSW`: the people's shader (src/npc/materials.ts) gives it those names.
// Copied by tools/npc/copy_bodyshape.py; do not edit here.
export const BODY_SHAPE = /* glsl */ `
"""
(ROOT / "src/npc/bodyShape.ts").write_text(head + body + "`;\n")
