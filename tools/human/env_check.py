"""Clay's Python environment as Adam sees it: the interpreter, where it lives, and the packages the offline
human tools will lean on (numpy, scipy, trimesh...). Prints numbers, never just "ok" (PROMPT.md section 15).
Run: node tools/py.mjs tools/human/env_check.py"""
import importlib, json, os, sys

out = {"python": sys.version.split()[0], "executable": sys.executable, "prefix": sys.prefix,
       "dont_write_bytecode": sys.dont_write_bytecode, "packages": {}}
for name in ["numpy", "scipy", "trimesh", "PIL", "shapely", "pyproj", "rasterio", "pygltflib", "networkx", "sklearn"]:
    try:
        m = importlib.import_module(name)
        out["packages"][name] = getattr(m, "__version__", "present")
    except Exception as e:  # not in Clay's environment
        out["packages"][name] = None
print(json.dumps(out, indent=1))
