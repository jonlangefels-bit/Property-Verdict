"""Builds index.html from template.html + engine.js + rent_table_ga.csv (one self-contained page)."""
import csv, json, os, sys
here = os.path.dirname(os.path.abspath(__file__))
src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, "rent_table_ga.csv")
d = {}
for r in csv.DictReader(open(src)):
    d[r["zip"]] = [int(r[f"safmr{b}"]) for b in range(5)] + [float(r["adj"]), float(r["ppsf"]) if r["ppsf"] else 0, r["city"], r["county"].replace(" County", "")]
rt = json.dumps(d, separators=(",", ":")).replace("<", "\\u003c")
eng = open(os.path.join(here, "engine.js")).read()
html = open(os.path.join(here, "template.html")).read().replace("__RT__", rt).replace("__ENGINE__", eng)
open(os.path.join(here, "index.html"), "w").write(html)
print("index.html", len(html), "bytes")
