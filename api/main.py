"""Part 9: the prediction server.

Run it from the api folder with (venv) on:
    cd api
    uvicorn main:app --reload --port 8000

The browser sends numbers (never video) and gets back the word:
    POST /predict/static   body {"features": [130 numbers]}            -> still sign (letter)
    POST /predict/dynamic  body {"features": [[130 numbers] x 30]}     -> moving sign (word)
    answer: {"english": "Water", "urdu": "پانی", "confidence": 0.91}
Open http://127.0.0.1:8000/docs to try it in the browser.
"""
import json
from pathlib import Path

import joblib
import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

MODELS = Path(__file__).resolve().parent.parent / "ml" / "models"

app = FastAPI(title="SignBridge API")
# Allow our React app (any localhost port) to call this server.
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---- Load the trained models once, when the server starts ----
urdu_file = MODELS / "urdu.json"
urdu = json.loads(urdu_file.read_text(encoding="utf-8")) if urdu_file.exists() else {}

still_model = joblib.load(MODELS / "static.joblib") if (MODELS / "static.joblib").exists() else None

moving_model, moving_labels = None, []
if (MODELS / "dynamic.keras").exists():
    import tensorflow as tf  # slow to load, so only when there is an LSTM to load

    moving_model = tf.keras.models.load_model(MODELS / "dynamic.keras")
    moving_labels = json.loads((MODELS / "dynamic_labels.json").read_text(encoding="utf-8"))


# ---- What the browser sends ----
class StillSign(BaseModel):
    features: list[float]  # 130 numbers


class MovingSign(BaseModel):
    features: list[list[float]]  # 30 rows of 130 numbers


def answer(word, confidence):
    return {"english": str(word), "urdu": urdu.get(str(word), ""), "confidence": round(float(confidence), 3)}


# ---- The three endpoints ----
@app.get("/health")
def health():
    """Quick check: which models are loaded and which signs they know."""
    return {
        "still_model": still_model is not None,
        "moving_model": moving_model is not None,
        "still_signs": [str(c) for c in still_model.classes_] if still_model is not None else [],
        "moving_signs": moving_labels,
    }


@app.post("/predict/static")
def predict_static(sign: StillSign):
    if still_model is None:
        raise HTTPException(503, "No still-sign model yet. Run: python ml/train.py, then restart the server.")
    if len(sign.features) != 130:
        raise HTTPException(400, f"Expected 130 numbers, got {len(sign.features)}.")
    probabilities = still_model.predict_proba([sign.features])[0]  # one probability per sign
    best = int(np.argmax(probabilities))
    return answer(still_model.classes_[best], probabilities[best])


@app.post("/predict/dynamic")
def predict_dynamic(sign: MovingSign):
    if moving_model is None:
        raise HTTPException(503, "No moving-sign model yet. Run: python ml/train.py, then restart the server.")
    x = np.array([sign.features], dtype=np.float32)
    if x.shape != (1, 30, 130):
        raise HTTPException(400, f"Expected 30 x 130 numbers, got {x.shape[1:]}.")
    probabilities = moving_model(x, training=False).numpy()[0]
    best = int(np.argmax(probabilities))
    return answer(moving_labels[best], probabilities[best])