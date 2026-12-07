"""Part 8: train the SignBridge models.

Run from the project folder with (venv) on:
    python ml/train.py                                   <- uses ml/data/samples.json (your real data)
    python ml/train.py ml/data/fake_samples.json         <- uses the fake practice data

What it does:
  1. Loads the samples and turns each one into features (130 numbers, or 30 x 130) with landmarks.py.
  2. Splits by PERSON: the last signer (e.g. S03) is the test set the model never sees while learning.
  3. Still signs: trains a Random Forest AND an MLP, keeps the better one.
  4. Moving signs: trains a Random Forest baseline AND an LSTM, saves the LSTM.
  5. Prints accuracy, precision, recall, F1 and a confusion matrix, and saves them in ml/models/report.txt.
"""
import json
import sys
from pathlib import Path

import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
from sklearn.model_selection import train_test_split
from sklearn.neural_network import MLPClassifier

from landmarks import dynamic_features, static_features

ML = Path(__file__).resolve().parent
MODELS = ML / "models"
report_lines = []  # everything we print is also saved to models/report.txt


def say(text=""):
    print(text)
    report_lines.append(text)


def split_by_signer(X, y, signers):
    """Test on the LAST signer (a person the model never saw). Train on everyone else."""
    names = sorted(set(signers))
    if len(names) < 2:
        say("  Only one signer so far: using a random 80/20 split (accuracy will look higher than it really is).")
        return train_test_split(X, y, test_size=0.2, random_state=42)
    test_signer = names[-1]
    is_test = np.array([s == test_signer for s in signers])
    say(f"  Train on {', '.join(names[:-1])}  |  test on {test_signer} (never seen in training)")
    return X[~is_test], X[is_test], y[~is_test], y[is_test]


def add_noise(X, y, copies=3):
    """Data augmentation: extra training copies with tiny random shakes.
    Zeros (a missing hand) stay zero. Then shuffle everything."""
    rng = np.random.default_rng(0)
    noisy = [X + rng.normal(0, 0.02, X.shape) * (X != 0) for _ in range(copies)]
    X_all = np.concatenate([X] + noisy)
    y_all = np.concatenate([y] * (copies + 1))
    order = rng.permutation(len(y_all))
    return X_all[order], y_all[order]


def show_results(title, y_true, y_pred, labels):
    acc = accuracy_score(y_true, y_pred)
    say(f"\n=== {title}: accuracy {acc:.1%} ===")
    say(classification_report(y_true, y_pred, labels=labels, zero_division=0))
    say("Confusion matrix (rows = real sign, columns = predicted sign):")
    say("  " + " | ".join(labels))
    for name, row in zip(labels, confusion_matrix(y_true, y_pred, labels=labels)):
        say(f"  {name:>12}: {row.tolist()}")
    return acc


def train_still_signs(rows):
    rows = [r for r in rows if r["sign_type"] == "static"]
    if not rows:
        say("\nNo still (static) signs in the data: skipping the still-sign model.")
        return
    say(f"\n##### STILL SIGNS: {len(rows)} samples #####")
    X = np.array([static_features(r["landmarks"][0]) for r in rows])  # each sample = 130 numbers
    y = np.array([r["english"] for r in rows])
    labels = sorted(set(y))
    X_train, X_test, y_train, y_test = split_by_signer(X, y, [r["signer"] for r in rows])
    X_train, y_train = add_noise(X_train, y_train)

    models = {
        "Random Forest": RandomForestClassifier(n_estimators=300, random_state=42),
        "MLP": MLPClassifier(hidden_layer_sizes=(128, 64), early_stopping=True, max_iter=500, random_state=42),
    }
    best_name, best_acc = None, -1.0
    for name, model in models.items():
        model.fit(X_train, y_train)
        acc = show_results(f"Still signs, {name}", y_test, model.predict(X_test), labels)
        if acc > best_acc:
            best_name, best_acc = name, acc
    joblib.dump(models[best_name], MODELS / "static.joblib")
    say(f"Saved the {best_name} ({best_acc:.1%}) as ml/models/static.joblib")


def train_moving_signs(rows):
    rows = [r for r in rows if r["sign_type"] == "dynamic"]
    if not rows:
        say("\nNo moving (dynamic) signs in the data: skipping the LSTM.")
        return
    say(f"\n##### MOVING SIGNS: {len(rows)} samples #####")
    X = np.array([dynamic_features(r["landmarks"]) for r in rows])  # each sample = 30 x 130 numbers
    labels = sorted(set(r["english"] for r in rows))
    y = np.array([labels.index(r["english"]) for r in rows])        # Keras needs numbers: 0, 1, 2…
    X_train, X_test, y_train, y_test = split_by_signer(X, y, [r["signer"] for r in rows])
    X_train, y_train = add_noise(X_train, y_train)
    words = lambda numbers: [labels[i] for i in numbers]

    # Baseline: a Random Forest that only sees the average and spread of each number over the 30 frames.
    summary = lambda A: np.concatenate([A.mean(axis=1), A.std(axis=1)], axis=1)
    rf = RandomForestClassifier(n_estimators=300, random_state=42).fit(summary(X_train), y_train)
    show_results("Moving signs, Random Forest baseline", words(y_test), words(rf.predict(summary(X_test))), labels)

    # The LSTM reads the 30 frames in order, so it can learn the movement.
    import tensorflow as tf  # imported here because it is slow to load

    tf.random.set_seed(42)
    model = tf.keras.Sequential([
        tf.keras.Input(shape=(30, 130)),
        tf.keras.layers.LSTM(64, return_sequences=True),  # reads frames one by one, remembers what came before
        tf.keras.layers.Dropout(0.3),                     # switches off 30% of neurons while training: less overfitting
        tf.keras.layers.LSTM(64),                         # sums up the whole movement
        tf.keras.layers.Dropout(0.3),
        tf.keras.layers.Dense(64, activation="relu"),
        tf.keras.layers.Dense(len(labels), activation="softmax"),  # one probability per sign, adding up to 100%
    ])
    model.compile(optimizer="adam", loss="sparse_categorical_crossentropy", metrics=["accuracy"])
    print("\nTraining the LSTM (this can take a few minutes)…")
    stop_early = tf.keras.callbacks.EarlyStopping(monitor="val_loss", patience=12, restore_best_weights=True)
    history = model.fit(X_train, y_train, validation_split=0.15, epochs=100, batch_size=32,
                        callbacks=[stop_early], verbose=0)
    say(f"LSTM trained for {len(history.history['loss'])} epochs")
    predicted = model.predict(X_test, verbose=0).argmax(axis=1)
    show_results("Moving signs, LSTM", words(y_test), words(predicted), labels)

    model.save(MODELS / "dynamic.keras")
    (MODELS / "dynamic_labels.json").write_text(json.dumps(labels), encoding="utf-8")
    say("Saved the LSTM as ml/models/dynamic.keras")


def main():
    data_file = Path(sys.argv[1]) if len(sys.argv) > 1 else ML / "data" / "samples.json"
    if not data_file.exists():
        sys.exit(f"{data_file} not found. Download samples.json from the Record page (Part 7), "
                 "or run: python tools/make_fake_data.py")
    rows = json.loads(data_file.read_text(encoding="utf-8"))
    MODELS.mkdir(exist_ok=True)
    say(f"Loaded {len(rows)} samples from {data_file.name}")

    # The server needs each word's Urdu.
    urdu = {r["english"]: r["urdu"] for r in rows}
    (MODELS / "urdu.json").write_text(json.dumps(urdu, ensure_ascii=False), encoding="utf-8")

    train_still_signs(rows)
    train_moving_signs(rows)
    (MODELS / "report.txt").write_text("\n".join(report_lines), encoding="utf-8")
    print("\nDone. Results saved in ml/models/report.txt")


if __name__ == "__main__":
    main()