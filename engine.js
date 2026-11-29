// BoloFasal advisory engine — transparent, rule-based demo engine.
//
// What this is: the decision logic for the BoloFasal Round 2 prototype.
// It is NOT the production AgriSense-AI Random Forest models. The
// production path is AgriSense-AI's Flask `/predict` API (10 Random
// Forest models: crop recommendation, yield, disease, heat stress,
// soil health, fertilizer, irrigation decision, irrigation timing,
// rain impact, farm efficiency). This file implements the same
// *decision shapes* those models produce — irrigation yes/no/when,
// fertilizer guidance, pest/disease risk — as readable rules, so the
// prototype works end to end with zero secrets and zero servers.
// Swap it for the real API by setting `window.BOLOFASAL_API_URL`
// (see app.js); the UI never changes.
//
// Version 2.1.0-demo: irrigation for wheat and rice now comes from a small
// decision tree retrained on the AgriSense-AI dataset (20,000 rows;
// 85.2% holdout accuracy) and exported as plain JavaScript below —
// no .pkl is bundled or loaded. Fertilizer and disease risk are still
// transparent rules, and crops the dataset does not cover (tomato,
// potato, onion, mixed vegetables) fall back to the rule engine.
//
// No data leaves the browser. No API keys. No invented statistics:
// thresholds below are the demo's own documented rules, and the UI
// labels them as demo guidance.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BoloFasalEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------------------------------------------------------------- crops
  var CROPS = [
    { id: 'gehun',   label: 'Gehun (Wheat)',   hi: 'गेहूं',  roman: 'Gehun',   names: ['gehun', 'gehu', 'wheat', 'गेहूं', 'केहू'] },
    { id: 'dhaan',   label: 'Dhaan (Rice)',    hi: 'धान',   roman: 'Dhaan',   names: ['dhaan', 'dhan', 'rice', 'paddy', 'धान'] },
    { id: 'tamatar', label: 'Tamatar (Tomato)', hi: 'टमाटर', roman: 'Tamatar', names: ['tamatar', 'tomato', 'टमाटर'] },
    { id: 'aalu',    label: 'Aalu (Potato)',   hi: 'आलू',   roman: 'Aalu',    names: ['aalu', 'aloo', 'potato', 'आलू'] },
    { id: 'pyaaz',   label: 'Pyaaz (Onion)',   hi: 'प्याज़', roman: 'Pyaaz',   names: ['pyaaz', 'pyaz', 'onion', 'प्याज', 'प्याज़'] },
    { id: 'sabzi',   label: 'Sabzi (Vegetables)', hi: 'सब्ज़ी', roman: 'Sabzi', names: ['sabzi', 'sabji', 'sabzee', 'vegetable', 'veg', 'सब्जी', 'सब्ज़ी'] }
  ];

  // ------------------------------------------------------------- symptoms
  var SYMPTOMS = [
    { id: 'yellowLeaves', label: 'Yellow leaves',  hi: 'पीले पत्ते',  roman: 'peele patte',  names: ['peele', 'peela', 'peela pad', 'peele patte', 'yellow', 'पीले', 'पत्ते पीले'] },
    { id: 'drySoil',      label: 'Dry soil',       hi: 'सूखी मिट्टी', roman: 'sookhi mitti', names: ['sookhi', 'sukhi', 'sukha', 'sookha', 'dry', 'sookh', 'सूखी', 'सूखा'] },
    { id: 'pests',        label: 'Pests / insects', hi: 'कीड़े',      roman: 'keede',        names: ['keede', 'keeda', 'keet', 'kide', 'pest', 'insect', 'keeton', 'कीड़े', 'कीट'] },
    { id: 'spots',        label: 'Spots on leaves', hi: 'पत्तों पर दाग', roman: 'patton par daag', names: ['daag', 'dhaag', 'dhabbe', 'dhabba', 'spot', 'spots', 'दाग', 'धब्बे'] },
    { id: 'wilting',      label: 'Wilting',        hi: 'मुरझाना',    roman: 'murjhana',      names: ['murjha', 'murjhana', 'wilt', 'wilting', 'मुरझा'] },
    { id: 'slowGrowth',   label: 'Slow growth',    hi: 'धीमी बढ़त',   roman: 'dheemi badhat', names: ['dheemi', 'dheema', 'slow', 'badhat', 'growth', 'धीमी'] },
    { id: 'waterlogging', label: 'Waterlogging',   hi: 'जलभराव',     roman: 'paani khada',   names: ['paani khada', 'paani bhara', 'paani jama', 'waterlog', 'waterlogging', 'जलभराव', 'पानी खड़ा', 'पानी भरा', 'पानी जमा'] },
    { id: 'leafCurl',     label: 'Leaves curling', hi: 'पत्ते सिकुड़ना', roman: 'patte sikudna', names: ['sikud', 'sikudna', 'sikud rahe', 'sukad', 'mudna', 'mud rahe', 'curl', 'curling', 'सिकुड़', 'मुड़'] },
    { id: 'whitePowder',  label: 'White powder on leaves', hi: 'सफेद पाउडर', roman: 'safed powder', names: ['safed powder', 'safed parat', 'safed daag', 'safed', 'powder', 'powdery', 'सफेद'] },
    { id: 'fruitRot',     label: 'Fruit rotting',  hi: 'फल सड़ना',    roman: 'phal sadna',    names: ['phal sad', 'sadna', 'phal sadna', 'sad raha', 'rot', 'rotting', 'सड़'] }
  ];

  // ------------------------------------------------------------ parsing
  function normalize(text) {
    return (text || '').toLowerCase().replace(/[.,!?;:'"()]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  // Find a crop id in free text (Hindi, Hinglish or English).
  function parseCrop(text) {
    var t = ' ' + normalize(text) + ' ';
    for (var i = 0; i < CROPS.length; i++) {
      for (var j = 0; j < CROPS[i].names.length; j++) {
        if (t.indexOf(' ' + CROPS[i].names[j] + ' ') !== -1 || t.indexOf(CROPS[i].names[j]) !== -1) return CROPS[i].id;
      }
    }
    return null;
  }

  // Find every symptom mentioned in free text.
  function parseSymptoms(text) {
    var t = ' ' + normalize(text) + ' ';
    var found = [];
    for (var i = 0; i < SYMPTOMS.length; i++) {
      for (var j = 0; j < SYMPTOMS[i].names.length; j++) {
        if (t.indexOf(SYMPTOMS[i].names[j]) !== -1) { found.push(SYMPTOMS[i].id); break; }
      }
    }
    return found;
  }

  function parseTranscript(text) {
    return { crop: parseCrop(text), symptoms: parseSymptoms(text), raw: text || '' };
  }

  function cropById(id) {
    for (var i = 0; i < CROPS.length; i++) if (CROPS[i].id === id) return CROPS[i];
    return null;
  }
  function symptomById(id) {
    for (var i = 0; i < SYMPTOMS.length; i++) if (SYMPTOMS[i].id === id) return SYMPTOMS[i];
    return null;
  }

  // ------------------------------------------------------------ advice
  // Demo irrigation thresholds (documented demo rules, not field data).
  // Rice (dhaan) grows in standing water, so its bar is higher.
  function irrigationDecision(cropId, moisture) {
    var m = (typeof moisture === 'number') ? moisture : null;
    if (m === null) return { decision: 'Unknown', detail: 'Mitti ki nami ka reading nahi mila — sensor se jodein ya slider se set karein.' };
    if (cropId === 'dhaan') {
      if (m < 40) return { decision: 'Irrigate now', detail: 'Dhaan ko khada paani chahiye — nami ' + m + '% hai, aaj hi paani dein.' };
      return { decision: 'No irrigation needed', detail: 'Nami ' + m + '% hai — dhaan ke liye theek hai, abhi paani na dein.' };
    }
    if (m < 25) return { decision: 'Irrigate now', detail: 'Mitti mein nami sirf ' + m + '% hai — aaj shaam ko halki sinchai karein.' };
    if (m <= 40) return { decision: 'Irrigate soon', detail: 'Nami ' + m + '% hai — kal subah tak paani dein, aaj ruk sakte hain.' };
    return { decision: 'No irrigation needed', detail: 'Nami ' + m + '% hai — mitti mein kaafi paani hai, abhi sinchai na karein.' };
  }

  // ------------------------------------------------- retrained ML model
  // Retrained irrigation model — small decision tree (max_depth 3,
  // min_samples_leaf 200), trained on AgriSense-AI final_dataset.csv
  // (20,000 rows). Features: crop code, soil moisture %, temperature C,
  // humidity %. Target: Water_Needed (0 = no irrigation, 1 = irrigate).
  // Holdout accuracy (20% split, random_state 42): 85.2%.
  // Exported as plain JavaScript — no .pkl is bundled or loaded.
  // Covers Wheat (code 4) and Rice (code 2) only — the demo crops present
  // in the dataset. Tomato, potato, onion and mixed vegetables are NOT in
  // the dataset, so they fall back to the rule engine.
  function mlIrrigationTree(cropCode, moisture, temperature, humidity) {
    if (moisture <= 31.2) {
      if (moisture <= 25.7) {
        if (moisture <= 21.4) {
          return 1; // leaf: 5855/5871 training rows say Water_Needed=1 (100% pure)
        } else {
          return 1; // leaf: 1913/2025 training rows say Water_Needed=1 (94% pure)
        }
      } else {
        if (moisture <= 28.5) {
          return 1; // leaf: 995/1187 training rows say Water_Needed=1 (84% pure)
        } else {
          return 1; // leaf: 728/1056 training rows say Water_Needed=1 (69% pure)
        }
      }
    } else {
      if (moisture <= 38.3) {
        if (moisture <= 34.5) {
          return 1; // leaf: 683/1329 training rows say Water_Needed=1 (51% pure)
        } else {
          return 0; // leaf: 1019/1563 training rows say Water_Needed=0 (65% pure)
        }
      } else {
        if (moisture <= 42.0) {
          return 0; // leaf: 1072/1333 training rows say Water_Needed=0 (80% pure)
        } else {
          return 0; // leaf: 1521/1636 training rows say Water_Needed=0 (93% pure)
        }
      }
    }
  }

  // Demo crops present in the AgriSense-AI dataset (verified by joining
  // final_dataset.csv to the raw master CSV on row order — 0 conflicts):
  // Wheat = 4 (gehun), Rice = 2 (dhaan). Tomato, potato, onion and mixed
  // vegetables are NOT in the dataset, so they use the rule engine.
  var CROP_CODES = { gehun: 4, dhaan: 2 };

  // ML irrigation decision. Returns null when the model cannot answer
  // (crop not covered, or no moisture reading) — the caller then falls
  // back to the rule engine. The fitted tree splits on moisture only:
  // temperature and humidity carried no extra signal in the training data,
  // so they are accepted (the model was trained on all four features)
  // but unused at inference. The model's least certain zone is moisture
  // 31–35% (the 31.2–34.5 leaf is only 51% pure) — there the rule engine's
  // "Irrigate soon" band is the safer human reading.
  function mlIrrigationDecision(cropId, moisture, temperature, humidity) {
    if (typeof moisture !== 'number' || !CROP_CODES.hasOwnProperty(cropId)) return null;
    var need = mlIrrigationTree(CROP_CODES[cropId], moisture, temperature, humidity);
    if (need === 1) return { decision: 'Irrigate now', detail: 'Retrained model ke hisaab se nami ' + moisture + '% par paani ki zaroorat hai — aaj hi paani dein.', source: 'ml' };
    return { decision: 'No irrigation needed', detail: 'Retrained model ke hisaab se nami ' + moisture + '% par abhi paani ki zaroorat nahi hai.', source: 'ml' };
  }

  function fertilizerAdvice(cropId, symptoms) {
    var has = function (id) { return symptoms.indexOf(id) !== -1; };
    if (has('waterlogging')) return 'Abhi khaad na dein — pehle khada paani nikalein, khaad geeli mitti mein nuksaan karegi.';
    if (has('whitePowder')) return 'Safed powder aksar powdery mildew hota hai — prabhavit patte hatayein, hawa ka bahav badhayein; khaad abhi na dein.';
    if (has('fruitRot')) return 'Sade phal turant hatayein — pehle sadna rokein, khaad baad mein dein.';
    if (has('leafCurl')) return 'Patte sikudna aksar ras choosne wale keedon ya paani ki kami se hota hai — pehle keede check karein, khaad baad mein.';
    if (has('yellowLeaves')) return 'Peele patte aksar nitrogen ki kami dikhate hain — urea ki halki khurak dein (matra ke liye apne sthaniya krishi kendra se poochhein).';
    if (has('slowGrowth')) return 'Dheemi badhat par santulit NPK khaad dein, aur sinchai ka samay niyamit rakhein.';
    if (has('spots') || has('wilting')) return 'Pehle bimari/keede ka ilaaj karein, uske baad hi khaad dein — beemar podhe ko khaad nuksaan pahuncha sakti hai.';
    return 'Khaad ki abhi zaroorat nahi dikh rahi — sinchai aur dekhbhal par dhyaan dein.';
  }

  // Disease risk. Humidity matters: fungal disease spreads fast in damp
  // air, so high humidity + spots or white powder raises the risk.
  // (Demo rule — the DHT22 sensor measures humidity, so this uses a
  // real sensor reading in production, a simulated one in the demo.)
  function pestRisk(symptoms, humidity) {
    var has = function (id) { return symptoms.indexOf(id) !== -1; };
    var humid = (typeof humidity === 'number') ? humidity : null;
    if (has('spots') && has('wilting')) return { level: 'High', detail: 'Daag aur murjhana ek saath — bimari ka khatra zyada hai. Aaj hi patton ki photo lekar krishi kendra ko dikhayein.' };
    if (has('spots') && has('whitePowder')) return { level: 'High', detail: 'Daag aur safed powder ek saath — fungal bimari ka khatra zyada hai. Prabhavit patte turant hatayein aur krishi kendra ko dikhayein.' };
    if (has('fruitRot') && has('waterlogging')) return { level: 'High', detail: 'Paani khada hai aur phal sad rahe hain — sadna tezi se badhega. Khada paani turant nikalein aur sade phal hatayein.' };
    if (humid !== null && humid >= 75 && (has('spots') || has('whitePowder'))) return { level: 'High', detail: 'Hawa mein nami ' + humid + '% hai — fungal bimari tezi se badh sakti hai. Aaj hi krishi kendra ko dikhayein.' };
    if (has('pests')) return { level: 'Medium', detail: 'Keede dikh rahe hain — neem tel ka chhidkav karein aur roz subah keede ginein.' };
    if (has('spots')) return { level: 'Medium', detail: 'Patton par daag hain — bimari shuru ho sakti hai. Prabhavit patte hatayein aur nazar rakhein.' };
    if (has('whitePowder')) return { level: 'Medium', detail: 'Safed powder dikh raha hai — powdery mildew ho sakta hai. Hawa ka bahav badhayein aur prabhavit patte hatayein.' };
    if (has('leafCurl')) return { level: 'Medium', detail: 'Patte sikud rahe hain — keede ya paani ki kami ho sakti hai. Patton ke neeche keede check karein.' };
    if (has('fruitRot')) return { level: 'Medium', detail: 'Phal sad rahe hain — sade phal hatayein aur paani khada na hone dein.' };
    if (has('wilting')) return { level: 'Medium', detail: 'Murjhana paani ki kami ya jad ki bimari ho sakti hai — pehle nami check karein.' };
    return { level: 'Low', detail: 'Abhi keede ya bimari ka koi sanket nahi hai.' };
  }

  // Build the spoken reply (Hindi). Kept short: under ~30 seconds spoken.
  function buildReply(crop, symptoms, moisture, humidity, irrigation, fertilizer, risk) {
    var parts = [];
    if (crop) parts.push(crop.roman + ' ki fasal mein ' + symptoms.map(function (s) { return symptomById(s).roman; }).join(', ') + ' ki shikayat mili.');
    else parts.push('Aapki fasal ki samasya samajh aayi.');
    if (typeof moisture === 'number') parts.push('Khet ki mitti mein nami ' + moisture + ' pratishat hai.');
    if (typeof humidity === 'number') parts.push('Hawa mein nami ' + humidity + ' pratishat hai.');
    parts.push(irrigation.detail);
    if (fertilizer) parts.push(fertilizer);
    if (risk && risk.level !== 'Low') parts.push('Khatra: ' + risk.detail);
    return parts.join(' ');
  }

  // Main entry: { crop: id|null, symptoms: [ids], moisture: number|null, temperature: number|null, humidity: number|null }
  function advise(input) {
    input = input || {};
    var crop = cropById(input.crop) || null;
    var symptoms = (input.symptoms || []).filter(function (s) { return !!symptomById(s); });
    var moisture = (typeof input.moisture === 'number') ? input.moisture : null;
    var temperature = (typeof input.temperature === 'number') ? input.temperature : null;
    var humidity = (typeof input.humidity === 'number') ? input.humidity : null;

    if (!crop && symptoms.length === 0) {
      return {
        understood: false,
        reply: 'Maaf kijiye, main samajh nahi payi. Apni fasal ka naam aur samasya bolein — jaise "meri gehun ki fasal mein patte peele pad rahe hain".',
        nextStep: 'Fasal ka naam (gehun, dhaan, tamatar, aalu, pyaaz, sabzi) aur samasya bolein.',
        crop: null, symptoms: [], moisture: moisture, temperature: temperature, humidity: humidity,
        irrigation: null, fertilizer: null, risk: null
      };
    }
    if (!crop) {
      return {
        understood: false,
        reply: 'Samasya samajh aayi, lekin fasal ka naam nahi mila. Kaun si fasal hai — gehun, dhaan, tamatar, aalu, pyaaz ya sabzi?',
        nextStep: 'Fasal ka naam bolein.',
        crop: null, symptoms: symptoms, moisture: moisture, temperature: temperature, humidity: humidity,
        irrigation: null, fertilizer: null, risk: null
      };
    }

    // Irrigation: retrained ML model first (wheat, rice); the rule engine
    // answers for every other crop and whenever the model cannot.
    var irrigation = mlIrrigationDecision(crop.id, moisture, temperature, humidity) || irrigationDecision(crop.id, moisture);
    var fertilizer = fertilizerAdvice(crop.id, symptoms);
    var risk = pestRisk(symptoms, humidity);
    var reply = buildReply(crop, symptoms, moisture, humidity, irrigation, fertilizer, risk);

    var nextStep;
    if (irrigation.decision === 'Irrigate now') nextStep = 'Aaj shaam ko halki sinchai karein, phir kal subah fasal ko dobara dekhein.';
    else if (risk.level === 'High') nextStep = 'Aaj hi patton ki photo lekar paas ke krishi kendra ko dikhayein.';
    else if (symptoms.indexOf('fruitRot') !== -1) nextStep = 'Sade phal hatayein aur khet mein paani khada na hone dein.';
    else if (symptoms.indexOf('whitePowder') !== -1) nextStep = 'Prabhavit patte hatayein aur 2 din baad dobara check karein.';
    else if (symptoms.indexOf('leafCurl') !== -1) nextStep = 'Patton ke neeche keede check karein aur neem tel ka chhidkav karein.';
    else if (symptoms.indexOf('yellowLeaves') !== -1) nextStep = 'Urea ki halki khurak dein aur 2 din baad patton ka rang dobara check karein.';
    else if (irrigation.decision === 'Irrigate soon') nextStep = 'Kal subah paani dein aur mitti ki nami dobara check karein.';
    else nextStep = 'Fasal par nazar rakhein — agle 2 din mein koi badlav dikhe to dobara poochhein.';

    return {
      understood: true,
      reply: reply,
      nextStep: nextStep,
      crop: crop,
      symptoms: symptoms.map(function (s) { return symptomById(s); }),
      moisture: moisture,
      temperature: temperature,
      humidity: humidity,
      irrigation: irrigation,
      fertilizer: fertilizer,
      risk: risk
    };
  }

  // Demo ESP32 sensor feed: a slow, deterministic drift around 28%.
  // Clearly labelled "demo" in the UI — this is NOT a live field sensor.
  function demoMoistureTick(prev, step) {
    var next = prev + (step || 0);
    if (next < 18) next = 18 + (18 - next);
    if (next > 45) next = 45 - (next - 45);
    return Math.round(next * 10) / 10;
  }

  // Demo humidity feed: drifts slowly around 62%, clamped 45–80%.
  function demoHumidityTick(prev, step) {
    var next = prev + (step || 0);
    if (next < 45) next = 45 + (45 - next);
    if (next > 80) next = 80 - (next - 80);
    return Math.round(next * 10) / 10;
  }

  // Demo temperature feed: drifts slowly around 31°C, clamped 22–38°C.
  // The DHT22 measures temperature as well as humidity; in the demo the
  // value is simulated and labelled as such.
  function demoTemperatureTick(prev, step) {
    var next = prev + (step || 0);
    if (next < 22) next = 22 + (22 - next);
    if (next > 38) next = 38 - (next - 38);
    return Math.round(next * 10) / 10;
  }

  return {
    CROPS: CROPS,
    SYMPTOMS: SYMPTOMS,
    CROP_CODES: CROP_CODES,
    ML_MODEL_INFO: {
      kind: 'decision-tree',
      maxDepth: 3,
      leaves: 8,
      holdoutAccuracy: 0.852,
      trainedOn: 'AgriSense-AI final_dataset.csv (20,000 rows)',
      features: ['crop_type', 'soil_moisture_%', 'temperature_C', 'humidity_%'],
      target: 'Water_Needed',
      coversCrops: ['gehun', 'dhaan']
    },
    parseTranscript: parseTranscript,
    parseCrop: parseCrop,
    parseSymptoms: parseSymptoms,
    advise: advise,
    irrigationDecision: irrigationDecision,
    mlIrrigationDecision: mlIrrigationDecision,
    fertilizerAdvice: fertilizerAdvice,
    pestRisk: pestRisk,
    demoMoistureTick: demoMoistureTick,
    demoHumidityTick: demoHumidityTick,
    demoTemperatureTick: demoTemperatureTick,
    VERSION: '2.1.0-demo'
  };
});
