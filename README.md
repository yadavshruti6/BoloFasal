# BoloFasal — Voice-First Crop Advisor

**Bolkar poochhein, fasal ki salah sunein.** A voice-first crop advisor for small farmers: speak a crop problem in Hindi, Hinglish or English, get spoken advice back in under 30 seconds. Built for the Wispr Flow Hackathon, Round 2 (solo entry, Shruti Yadav, IIIT Kota), on top of AgriSense-AI.

**Live demo:** https://yadavshruti6.github.io/BoloFasal/

![Screenshot](docs/screenshots/BoloFasal-screenshot.png)

## The one core flow

1. **Bolo** — tap the mic and speak: *"Meri gehun ki fasal mein patte peele pad rahe hain"* (or type it, or tap the crop + problem chips).
2. **Samjho** — BoloFasal recognises the crop and the problem, and reads the khet sensor (soil moisture + temperature + air humidity, simulated in the demo).
3. **Salah suno** — spoken + on-screen advice: irrigation decision, fertilizer guidance, pest/disease risk, and one clear next step.

## What the demo understands

- **6 crops:** Gehun, Dhaan, Tamatar, Aalu, Pyaaz, Sabzi
- **10 problems:** peele patte (yellow leaves), sookhi mitti (dry soil), keede (pests), patton par daag (spots), murjhana (wilting), dheemi badhat (slow growth), paani khada (waterlogging), patte sikudna (leaf curl), safed powder (white powder / powdery mildew), phal sadna (fruit rot)
- **Demo sensor feed:** soil moisture (18–45%) + temperature (22–38°C) + air humidity (45–80%), drifting every 5 seconds and labelled "Demo feed — simulated ESP32". The moisture slider lets you set a value yourself and see the advice change. Humidity matters: damp air + spots or white powder raises the disease risk to High.

## Demo engine — read this before judging it

The prototype's advice comes from a **small retrained ML model plus transparent rules** (`engine.js`, version 2.2.0-demo).

**Irrigation — real ML:** a decision tree (max depth 3, 8 leaves) retrained on the AgriSense-AI dataset (`final_dataset.csv`, 20,000 rows) on four features the demo can honestly supply — crop, soil moisture %, temperature °C, humidity % — predicting `Water_Needed` (irrigate yes/no). Holdout accuracy (20% split, random_state 42): **85.2%**. The tree is exported as plain JavaScript in `engine.js` — **no `.pkl` model is bundled or loaded**. The fitted tree splits on moisture only, and its least certain zone is moisture 31–35% (one leaf there is only 51% pure), so the spoken advice says "model ke hisaab se" and the rule engine's "Irrigate soon" band remains the safer human reading there.

**Coverage — honest limit:** the dataset contains only 5 crops (Wheat, Rice, Maize, Cotton, Soybean — verified by joining the encoded dataset to the raw master CSV on row order, 0 conflicts). Of the demo's 6 crops, only **wheat (gehun) and rice (dhaan)** are in the dataset, so only they get model decisions. **Tomato, potato, onion and mixed vegetables fall back to the rule engine** — the demo never pretends the model covers them.

**Fertilizer and disease risk — rules:** transparent, readable rules in `engine.js` (same decision shapes as the production models), so the end-to-end flow is real and testable today.

**To wire the real AgriSense-AI API:** AgriSense-AI's Flask `/predict` API — 10 Random Forest models (crop recommendation, yield, disease, heat stress, soil health, fertilizer, irrigation decision, irrigation timing, rain impact, farm efficiency), trained on 20,000 rows, with a 106-test suite. Set `window.BOLOFASAL_API_URL` to a POST endpoint that accepts `{ crop, symptoms, moisture, humidity }` and returns the same shape as `BoloFasalEngine.advise()`. The UI never changes; if the API fails, the local engine answers as a fallback.

**What it is NOT:**

- Not a replacement for a field visit or a krishi kendra — every High-risk answer sends the farmer to one.
- Not the full production models — only the irrigation decision for wheat and rice is trained-model output; fertilizer and risk are rules, and the other four crops use rules too.
- No invented statistics: the 85.2% is a measured holdout accuracy on the real dataset; irrigation thresholds in the rule fallback are the demo's own documented rules; no user numbers, pilot results or team members are claimed anywhere.

## Tech stack

- Vanilla JavaScript (UMD engine module — same code runs in the browser and in Node), HTML5, CSS3
- Web Speech API (speech recognition + synthesis, hi-IN / en-IN)
- Decision tree model exported as plain JavaScript (retrained from the AgriSense-AI dataset)
- No build step, no server, no secrets, no API keys — all files are static

## Run it

```bash
git clone https://github.com/yadavshruti6/BoloFasal.git
cd BoloFasal
python3 -m http.server 8000
# open http://localhost:8000 — mic works in Chrome (Web Speech API, hi-IN)
```

The UI is Hindi-first with a full Hindi + English toggle (top right); the choice persists in localStorage.

## Tests

```bash
node tests/engine.test.js
# 34 engine tests pass (28 original + 6 English-language tests), no dependencies
```

The engine is a UMD module: it works in the browser (`window.BoloFasalEngine`) and in Node (`require('./engine.js')`), so the same code is tested and shipped.

## Files

| File | What it is |
| --- | --- |
| `index.html` | Hindi-first, phone-first UI: mic hero, chips, sensor, advice, history |
| `styles.css` | Warm, high-contrast, phone-first styles |
| `engine.js` | Advisory engine: retrained ML irrigation (wheat/rice) + rules (rest) + Hindi/Hinglish/English parsing; advice in Hindi (default) or English |
| `lang.js` | Hindi + English UI strings; language toggle (top right), saved in localStorage; speech recognition/synthesis switch locale (hi-IN / en-IN) |
| `app.js` | Mic, speech synthesis, chips, sensor feed, advice rendering |
| `tests/engine.test.js` | 34 engine tests, no dependencies (28 original + 6 English-language tests) |

## Version history

- **2.2.0-demo** — Multilingual: full Hindi (Hinglish) + English toggle — every UI string, chip label and spoken advice translates, and voice recognition/synthesis switch locale too; choice persists in localStorage; 34 tests (6 new English tests, all 28 original tests unchanged).
- **2.1.0-demo** — Decision tree retrained on the AgriSense-AI dataset (85.2% holdout accuracy, plain-JS export, no `.pkl`); temperature sensor card wired in; other crops fall back to rules; 28 tests.
- **2.0.0-demo** — 10 symptoms (added leaf curl, white powder, fruit rot), humidity-aware disease risk, humidity sensor card, 28 tests.
- **1.0.0-demo** — 6 crops, 7 symptoms, moisture-driven irrigation, 17 tests.

## Author

Built by **Shruti Yadav** — B.Tech ECE, IIIT Kota (Class of 2027). [GitHub](https://github.com/yadavshruti6) · [LinkedIn](https://www.linkedin.com/in/shruti-yadav-57108a2a3/)
