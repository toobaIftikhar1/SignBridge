"""Part 8 (optional): make FAKE practice data, so you can test training and the server
before you have recorded real signs.

Run from the project folder:   python tools/make_fake_data.py
It writes ml/data/fake_samples.json. Real data from the Record page goes in ml/data/samples.json.
"""
import json
import math
import random
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "ml" / "data" / "fake_samples.json"

SIGNERS = ["S01", "S02", "S03"]
SAMPLES_PER_SIGN = 15

# 3 fake moving signs (each moves the hand in its own direction) and 2 fake still signs.
MOVING = {"Hello": (1, 0), "Thank you": (0, 1), "Water": (1, 1)}
STILL = {"A": 0.6, "B": 1.4}
URDU = {"Hello": "السلام علیکم", "Thank you": "شکریہ", "Water": "پانی", "A": "اے", "B": "بی"}


def fake_hand(cx, cy, size, spread):
    """21 points: a wrist and 5 fingers of 4 points each. `spread` opens or closes the fingers."""
    points = [[cx, cy, 0.0]]
    for finger in range(5):
        angle = -math.pi / 2 + (finger - 2) * 0.35 * spread   #Calculates the direction of each finger
        for joint in range(1, 5):
            r = size * joint / 4
            #calculates the X,Y and Z coordinates of each point
            points.append([cx + r * math.cos(angle) + random.gauss(0, 0.004),
                           cy + r * math.sin(angle) + random.gauss(0, 0.004),
                           random.gauss(0, 0.01)])
    return [[round(v, 4) for v in p] for p in points]


def main():
    random.seed(0)
    rows = []
    for signer in SIGNERS:
        size = random.uniform(0.12, 0.2)  # every signer has a different hand size
        for _ in range(SAMPLES_PER_SIGN):
            for word, (dx, dy) in MOVING.items():
                n = random.randint(35, 50)  # frames in 1.5 s
                frames = [[fake_hand(0.4 + 0.2 * dx * i / n, 0.6 - 0.2 * dy * i / n, size, 1.0)] for i in range(n)]
                rows.append({"english": word, "urdu": URDU[word], "sign_type": "dynamic", "signer": signer, "landmarks": frames})
            for letter, spread in STILL.items():
                frame = [fake_hand(random.uniform(0.4, 0.6), random.uniform(0.5, 0.7), size, spread)]
                rows.append({"english": letter, "urdu": URDU[letter], "sign_type": "static", "signer": signer, "landmarks": [frame]})
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {len(rows)} fake samples to {OUT}")


if __name__ == "__main__":
    main()