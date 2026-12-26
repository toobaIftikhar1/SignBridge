import json
import collections
from pathlib import Path

f = Path("ml/data/samples.json")
rows = json.loads(f.read_text(encoding="utf-8"))
rows = [r for r in rows if r["signer"] != "S01"]
f.write_text(json.dumps(rows), encoding="utf-8")

counts = collections.Counter((r["english"], r["signer"]) for r in rows)
for key, n in sorted(counts.items()):
    print(key, n)
print("total", len(rows))