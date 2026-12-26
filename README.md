# SignBridge

**Pakistan Sign Language (PSL) to Urdu/English translator.** SignBridge watches a person sign in front of a webcam, recognises the word, and shows it as Urdu and English text. It also speaks it aloud and saves it to a history.

Built for the AI Lab course (CMPE-341L), Computer Engineering, UET Lahore.

## Features

- **Live Translate:** sign in front of the webcam and get the word in Urdu and English, with voice output.
- **Record Samples:** record your own signs to build the training dataset (hand points only, no video is stored).
- **Reverse Mode:** search a word and see its Urdu, type and reference video or picture.
- **History:** every accepted translation is saved per user (protected by Row Level Security).
- **Login:** sign up and log in with email and password (Supabase Auth).

## How it works

```
Webcam -> MediaPipe (21 hand points) -> features (130 numbers per frame)
       -> FastAPI model server (Random Forest / LSTM) -> answer + confidence
       -> voting (6 of the last 10 answers, at least 80% confident)
       -> Urdu + English text, speech, History
```

- **Features:** the 21 points of each hand are moved so the wrist is the origin and scaled by hand size, then the wrist position is added (65 numbers per hand, 130 per frame). A moving sign is 30 frames, so 30 x 130 numbers.
- **Models:** moving signs (words) use an LSTM, still signs (letters) use a Random Forest or MLP, whichever scores higher.
- **Same maths in two languages:** the browser (JavaScript) and training (Python) compute identical features. `tools/parity_test.py` checks this (difference 0).
- **Voting:** one answer is never trusted alone. A sign is accepted only when the model is at least 80% confident and 6 of the last 10 answers agree.

## Tech stack

| Part | Technology |
|---|---|
| Frontend | React, Vite, MediaPipe Hand Landmarker |
| Backend | Python, FastAPI, Uvicorn |
| Machine learning | TensorFlow (LSTM), scikit-learn (Random Forest, MLP) |
| Database and login | Supabase (PostgreSQL, Auth, Storage) |

## Project structure

```
api/        FastAPI prediction server (main.py)
ml/         Feature code (landmarks.py) and training script (train.py)
tools/      Fake data maker, parity test, helper scripts
web/        React web app (pages, components, lib)
supabase/   Database schema (schema.sql)
```

## Setup

### 1. Database (Supabase)
1. Create a free project at supabase.com.
2. In the SQL Editor, run `supabase/schema.sql`, then add your signs to the `signs` table.
3. Copy the Project URL and the anon public key (never the service_role key).

### 2. Web app
```
cd web
npm install
```
Create `web/.env`:
```
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
VITE_API_URL=http://127.0.0.1:8000
```
Start it:
```
npm run dev
```

### 3. Python (models and server), Python 3.11
```
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

### 4. Train the models
Record samples in the Record Samples tab, download `samples.json` into `ml/data/`, then:
```
python ml/train.py
```
To only check that the code runs, make practice data first:
```
python tools/make_fake_data.py
python ml/train.py ml/data/fake_samples.json
```
The trained models go to `ml/models/` and the training results to `ml/models/report.txt`. Model files and data are not stored on GitHub.

### 5. Run the prediction server
```
cd api
uvicorn main:app --reload --port 8000
```
Open http://127.0.0.1:8000/health to check that the models are loaded.

## Current status and limits

- Trained on a small self-recorded dataset of 5 words (Hello, Thank you, Water, Yes, Never).
- Accuracy on a random split of one signer is optimistic. For a real number, the test set should be a different signer (the training script supports this by holding out the last signer).
- Letters (still signs) are implemented but not yet trained on real data.
- The more people and samples per sign, the better the accuracy.

## Team

- Tooba Iftikhar
- Syeda Tehreem Fatima
