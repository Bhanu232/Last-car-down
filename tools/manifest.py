"""Writes the real asset sizes into main.js so the loading bar shows true progress."""

import os, re, json

S = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "site")
d = {}
for f in ("data", "tex"):
    for n in sorted(os.listdir(f"{S}/{f}")):
        d[f"{f}/{n}"] = os.path.getsize(f"{S}/{f}/{n}")
p = f"{S}/js/main.js"
s = open(p).read()
s = re.sub(
    r"/\*SIZES\*/.*?/\*END\*/",
    "/*SIZES*/const SIZES = " + json.dumps(d).replace('"', "'") + ";/*END*/",
    s,
    flags=re.S,
)
open(p, "w").write(s)
print(sum(d.values()) / 1e6, "MB", d)
