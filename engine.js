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
  // `hi` = Devanagari name, `roman` = Hinglish name (default UI language),
  // `en` = English name (shown when the language toggle is English).
  var CROPS = [
    { id: 'gehun',   label: 'Gehun (Wheat)',   hi: 'गेहूं',  roman: 'Gehun',   en: 'Wheat',      names: ['gehun', 'gehu', 'wheat', 'गेहूं', 'केहू'] },
    { id: 'dhaan',   label: 'Dhaan (Rice)',    hi: 'धान',   roman: 'Dhaan',   en: 'Rice',       names: ['dhaan', 'dhan', 'rice', 'paddy', 'धान'] },
    { id: 'tamatar', label: 'Tamatar (Tomato)', hi: 'टमाटर', roman: 'Tamatar', en: 'Tomato',     names: ['tamatar', 'tomato', 'टमाटर'] },
    { id: 'aalu',    label: 'Aalu (Potato)',   hi: 'आलू',   roman: 'Aalu',    en: 'Potato',     names: ['aalu', 'aloo', 'potato', 'आलू'] },
    { id: 'pyaaz',   label: 'Pyaaz (Onion)',   hi: 'प्याज़', roman: 'Pyaaz',   en: 'Onion',      names: ['pyaaz', 'pyaz', 'onion', 'प्याज', 'प्याज़'] },
    { id: 'sabzi',   label: 'Sabzi (Vegetables)', hi: 'सब्ज़ी', roman: 'Sabzi', en: 'Vegetables', names: ['sabzi', 'sabji', 'sabzee', 'vegetable', 'veg', 'सब्जी', 'सब्ज़ी'] }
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

  // ------------------------------------------------------- advice strings
  // Every user-facing advice string in Hindi (Hinglish, default) and
  // English. `{m}` = moisture %, `{h}` = humidity %, `{d}` = detail text,
  // `{crop}` / `{symptoms}` are filled by buildReply. Decisions and risk
  // levels ('Irrigate now', 'High'…) are English in both languages.
  var T = {
    hi: {
      irrUnknown: 'Mitti ki nami ka reading nahi mila — sensor se jodein ya slider se set karein.',
      irrRiceLow: 'Dhaan ko khada paani chahiye — nami {m}% hai, aaj hi paani dein.',
      irrRiceOk: 'Nami {m}% hai — dhaan ke liye theek hai, abhi paani na dein.',
      irrLow: 'Mitti mein nami sirf {m}% hai — aaj shaam ko halki sinchai karein.',
      irrSoon: 'Nami {m}% hai — kal subah tak paani dein, aaj ruk sakte hain.',
      irrOk: 'Nami {m}% hai — mitti mein kaafi paani hai, abhi sinchai na karein.',
      mlNeed: 'Retrained model ke hisaab se nami {m}% par paani ki zaroorat hai — aaj hi paani dein.',
      mlNoNeed: 'Retrained model ke hisaab se nami {m}% par abhi paani ki zaroorat nahi hai.',
      fertWaterlogging: 'Abhi khaad na dein — pehle khada paani nikalein, khaad geeli mitti mein nuksaan karegi.',
      fertWhitePowder: 'Safed powder aksar powdery mildew hota hai — prabhavit patte hatayein, hawa ka bahav badhayein; khaad abhi na dein.',
      fertFruitRot: 'Sade phal turant hatayein — pehle sadna rokein, khaad baad mein dein.',
      fertLeafCurl: 'Patte sikudna aksar ras choosne wale keedon ya paani ki kami se hota hai — pehle keede check karein, khaad baad mein.',
      fertYellowLeaves: 'Peele patte aksar nitrogen ki kami dikhate hain — urea ki halki khurak dein (matra ke liye apne sthaniya krishi kendra se poochhein).',
      fertSlowGrowth: 'Dheemi badhat par santulit NPK khaad dein, aur sinchai ka samay niyamit rakhein.',
      fertSpotsWilting: 'Pehle bimari/keede ka ilaaj karein, uske baad hi khaad dein — beemar podhe ko khaad nuksaan pahuncha sakti hai.',
      fertDefault: 'Khaad ki abhi zaroorat nahi dikh rahi — sinchai aur dekhbhal par dhyaan dein.',
      riskSpotsWilting: 'Daag aur murjhana ek saath — bimari ka khatra zyada hai. Aaj hi patton ki photo lekar krishi kendra ko dikhayein.',
      riskSpotsWhitePowder: 'Daag aur safed powder ek saath — fungal bimari ka khatra zyada hai. Prabhavit patte turant hatayein aur krishi kendra ko dikhayein.',
      riskFruitRotWaterlogging: 'Paani khada hai aur phal sad rahe hain — sadna tezi se badhega. Khada paani turant nikalein aur sade phal hatayein.',
      riskHumidSpots: 'Hawa mein nami {h}% hai — fungal bimari tezi se badh sakti hai. Aaj hi krishi kendra ko dikhayein.',
      riskPests: 'Keede dikh rahe hain — neem tel ka chhidkav karein aur roz subah keede ginein.',
      riskSpots: 'Patton par daag hain — bimari shuru ho sakti hai. Prabhavit patte hatayein aur nazar rakhein.',
      riskWhitePowder: 'Safed powder dikh raha hai — powdery mildew ho sakta hai. Hawa ka bahav badhayein aur prabhavit patte hatayein.',
      riskLeafCurl: 'Patte sikud rahe hain — keede ya paani ki kami ho sakti hai. Patton ke neeche keede check karein.',
      riskFruitRot: 'Phal sad rahe hain — sade phal hatayein aur paani khada na hone dein.',
      riskWilting: 'Murjhana paani ki kami ya jad ki bimari ho sakti hai — pehle nami check karein.',
      riskLow: 'Abhi keede ya bimari ka koi sanket nahi hai.',
      replyCropFound: '{crop} ki fasal mein {symptoms} ki shikayat mili.',
      replyNoCrop: 'Aapki fasal ki samasya samajh aayi.',
      replyMoisture: 'Khet ki mitti mein nami {m} pratishat hai.',
      replyHumidity: 'Hawa mein nami {h} pratishat hai.',
      replyRisk: 'Khatra: {d}',
      notUnderstood: 'Maaf kijiye, main samajh nahi payi. Apni fasal ka naam aur samasya bolein — jaise "meri gehun ki fasal mein patte peele pad rahe hain".',
      notUnderstoodNext: 'Fasal ka naam (gehun, dhaan, tamatar, aalu, pyaaz, sabzi) aur samasya bolein.',
      noCropName: 'Samasya samajh aayi, lekin fasal ka naam nahi mila. Kaun si fasal hai — gehun, dhaan, tamatar, aalu, pyaaz ya sabzi?',
      noCropNameNext: 'Fasal ka naam bolein.',
      nextIrrigateNow: 'Aaj shaam ko halki sinchai karein, phir kal subah fasal ko dobara dekhein.',
      nextHighRisk: 'Aaj hi patton ki photo lekar paas ke krishi kendra ko dikhayein.',
      nextFruitRot: 'Sade phal hatayein aur khet mein paani khada na hone dein.',
      nextWhitePowder: 'Prabhavit patte hatayein aur 2 din baad dobara check karein.',
      nextLeafCurl: 'Patton ke neeche keede check karein aur neem tel ka chhidkav karein.',
      nextYellowLeaves: 'Urea ki halki khurak dein aur 2 din baad patton ka rang dobara check karein.',
      nextIrrigateSoon: 'Kal subah paani dein aur mitti ki nami dobara check karein.',
      nextDefault: 'Fasal par nazar rakhein — agle 2 din mein koi badlav dikhe to dobara poochhein.'
    },
    en: {
      irrUnknown: 'No soil-moisture reading — connect the sensor or set it with the slider.',
      irrRiceLow: 'Rice needs standing water — moisture is {m}%, irrigate today.',
      irrRiceOk: 'Moisture is {m}% — fine for rice, no need to irrigate now.',
      irrLow: 'Soil moisture is only {m}% — irrigate lightly this evening.',
      irrSoon: 'Moisture is {m}% — irrigate by tomorrow morning; you can wait today.',
      irrOk: 'Moisture is {m}% — the soil has enough water, no need to irrigate now.',
      mlNeed: 'The retrained model says water is needed at {m}% moisture — irrigate today.',
      mlNoNeed: 'The retrained model says no water is needed at {m}% moisture right now.',
      fertWaterlogging: 'Do not add fertilizer yet — first drain the standing water; fertilizer harms wet soil.',
      fertWhitePowder: 'White powder is often powdery mildew — remove affected leaves, improve airflow; do not fertilize yet.',
      fertFruitRot: 'Remove rotting fruit at once — stop the rot first, fertilize later.',
      fertLeafCurl: 'Curling leaves are often caused by sap-sucking pests or lack of water — check for pests first, fertilize later.',
      fertYellowLeaves: 'Yellow leaves often show a nitrogen shortage — give a light dose of urea (ask your local agriculture centre for the quantity).',
      fertSlowGrowth: 'For slow growth, give a balanced NPK fertilizer and keep watering times regular.',
      fertSpotsWilting: 'Treat the disease/pests first, then fertilize — fertilizer can harm a sick plant.',
      fertDefault: 'No fertilizer seems needed right now — focus on watering and care.',
      riskSpotsWilting: 'Spots and wilting together — disease risk is high. Take a photo of the leaves to the agriculture centre today.',
      riskSpotsWhitePowder: 'Spots and white powder together — fungal disease risk is high. Remove affected leaves at once and show them to the agriculture centre.',
      riskFruitRotWaterlogging: 'Water is standing and fruit is rotting — the rot will spread fast. Drain the standing water at once and remove rotting fruit.',
      riskHumidSpots: 'Air humidity is {h}% — fungal disease can spread fast. Show the leaves to the agriculture centre today.',
      riskPests: 'Pests are visible — spray neem oil and count pests every morning.',
      riskSpots: 'There are spots on the leaves — disease may be starting. Remove affected leaves and keep watch.',
      riskWhitePowder: 'White powder is visible — it may be powdery mildew. Improve airflow and remove affected leaves.',
      riskLeafCurl: 'Leaves are curling — it may be pests or lack of water. Check under the leaves for pests.',
      riskFruitRot: 'Fruit is rotting — remove rotting fruit and do not let water stand in the field.',
      riskWilting: 'Wilting may be lack of water or a root disease — check moisture first.',
      riskLow: 'No sign of pests or disease right now.',
      replyCropFound: 'Found {symptoms} in your {crop} crop.',
      replyNoCrop: 'I understood your crop problem.',
      replyMoisture: 'Soil moisture is {m} percent.',
      replyHumidity: 'Air humidity is {h} percent.',
      replyRisk: 'Risk: {d}',
      notUnderstood: 'Sorry, I could not understand. Please speak your crop name and problem — for example, "my wheat crop has yellow leaves".',
      notUnderstoodNext: 'Speak the crop name (wheat, rice, tomato, potato, onion, vegetables) and the problem.',
      noCropName: 'I understood the problem, but not the crop name. Which crop is it — wheat, rice, tomato, potato, onion or vegetables?',
      noCropNameNext: 'Speak the crop name.',
      nextIrrigateNow: 'Irrigate lightly this evening, then check the crop again tomorrow morning.',
      nextHighRisk: 'Take a photo of the leaves to the nearest agriculture centre today.',
      nextFruitRot: 'Remove rotting fruit and do not let water stand in the field.',
      nextWhitePowder: 'Remove affected leaves and check again in 2 days.',
      nextLeafCurl: 'Check under the leaves for pests and spray neem oil.',
      nextYellowLeaves: 'Give a light dose of urea and check the leaf colour again in 2 days.',
      nextIrrigateSoon: 'Water tomorrow morning and check soil moisture again.',
      nextDefault: 'Keep an eye on the crop — if anything changes in the next 2 days, ask again.'
    }
  };

  // Look up an advice string in the requested language ('hi' default),
  // filling {m}, {h}, {d}, {crop} and {symptoms} placeholders.
  function t(lang, key, vars) {
    var table = T[lang] || T.hi;
    var s = table[key] || T.hi[key] || key;
    if (vars) {
      for (var k in vars) {
        if (Object.prototype.hasOwnProperty.call(vars, k)) {
          s = s.split('{' + k + '}').join(String(vars[k]));
        }
      }
    }
    return s;
  }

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
  function irrigationDecision(cropId, moisture, lang) {
    var m = (typeof moisture === 'number') ? moisture : null;
    if (m === null) return { decision: 'Unknown', detail: t(lang, 'irrUnknown') };
    if (cropId === 'dhaan') {
      if (m < 40) return { decision: 'Irrigate now', detail: t(lang, 'irrRiceLow', { m: m }) };
      return { decision: 'No irrigation needed', detail: t(lang, 'irrRiceOk', { m: m }) };
    }
    if (m < 25) return { decision: 'Irrigate now', detail: t(lang, 'irrLow', { m: m }) };
    if (m <= 40) return { decision: 'Irrigate soon', detail: t(lang, 'irrSoon', { m: m }) };
    return { decision: 'No irrigation needed', detail: t(lang, 'irrOk', { m: m }) };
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
  function mlIrrigationDecision(cropId, moisture, temperature, humidity, lang) {
    if (typeof moisture !== 'number' || !CROP_CODES.hasOwnProperty(cropId)) return null;
    var need = mlIrrigationTree(CROP_CODES[cropId], moisture, temperature, humidity);
    if (need === 1) return { decision: 'Irrigate now', detail: t(lang, 'mlNeed', { m: moisture }), source: 'ml' };
    return { decision: 'No irrigation needed', detail: t(lang, 'mlNoNeed', { m: moisture }), source: 'ml' };
  }

  function fertilizerAdvice(cropId, symptoms, lang) {
    var has = function (id) { return symptoms.indexOf(id) !== -1; };
    if (has('waterlogging')) return t(lang, 'fertWaterlogging');
    if (has('whitePowder')) return t(lang, 'fertWhitePowder');
    if (has('fruitRot')) return t(lang, 'fertFruitRot');
    if (has('leafCurl')) return t(lang, 'fertLeafCurl');
    if (has('yellowLeaves')) return t(lang, 'fertYellowLeaves');
    if (has('slowGrowth')) return t(lang, 'fertSlowGrowth');
    if (has('spots') || has('wilting')) return t(lang, 'fertSpotsWilting');
    return t(lang, 'fertDefault');
  }

  // Disease risk. Humidity matters: fungal disease spreads fast in damp
  // air, so high humidity + spots or white powder raises the risk.
  // (Demo rule — the DHT22 sensor measures humidity, so this uses a
  // real sensor reading in production, a simulated one in the demo.)
  function pestRisk(symptoms, humidity, lang) {
    var has = function (id) { return symptoms.indexOf(id) !== -1; };
    var humid = (typeof humidity === 'number') ? humidity : null;
    if (has('spots') && has('wilting')) return { level: 'High', detail: t(lang, 'riskSpotsWilting') };
    if (has('spots') && has('whitePowder')) return { level: 'High', detail: t(lang, 'riskSpotsWhitePowder') };
    if (has('fruitRot') && has('waterlogging')) return { level: 'High', detail: t(lang, 'riskFruitRotWaterlogging') };
    if (humid !== null && humid >= 75 && (has('spots') || has('whitePowder'))) return { level: 'High', detail: t(lang, 'riskHumidSpots', { h: humid }) };
    if (has('pests')) return { level: 'Medium', detail: t(lang, 'riskPests') };
    if (has('spots')) return { level: 'Medium', detail: t(lang, 'riskSpots') };
    if (has('whitePowder')) return { level: 'Medium', detail: t(lang, 'riskWhitePowder') };
    if (has('leafCurl')) return { level: 'Medium', detail: t(lang, 'riskLeafCurl') };
    if (has('fruitRot')) return { level: 'Medium', detail: t(lang, 'riskFruitRot') };
    if (has('wilting')) return { level: 'Medium', detail: t(lang, 'riskWilting') };
    return { level: 'Low', detail: t(lang, 'riskLow') };
  }

  // Build the spoken reply (short: under ~30 seconds spoken) in the
  // requested language. Crop/symptom names follow the language: Hinglish
  // roman in 'hi', English in 'en'.
  function buildReply(crop, symptoms, moisture, humidity, irrigation, fertilizer, risk, lang) {
    var parts = [];
    var symNames = symptoms.map(function (s) {
      var sym = symptomById(s);
      return lang === 'en' ? sym.label : sym.roman;
    }).join(', ');
    var cropName = lang === 'en' ? crop ? crop.en : '' : crop ? crop.roman : '';
    if (crop) parts.push(t(lang, 'replyCropFound', { crop: cropName, symptoms: symNames }));
    else parts.push(t(lang, 'replyNoCrop'));
    if (typeof moisture === 'number') parts.push(t(lang, 'replyMoisture', { m: moisture }));
    if (typeof humidity === 'number') parts.push(t(lang, 'replyHumidity', { h: humidity }));
    parts.push(irrigation.detail);
    if (fertilizer) parts.push(fertilizer);
    if (risk && risk.level !== 'Low') parts.push(t(lang, 'replyRisk', { d: risk.detail }));
    return parts.join(' ');
  }

  // Main entry: { crop: id|null, symptoms: [ids], moisture: number|null, temperature: number|null, humidity: number|null }
  // Optional second argument: language code 'hi' (default, Hinglish) or 'en' (English).
  // Existing callers that pass no language get exactly the previous Hindi behaviour.
  function advise(input, lang) {
    lang = (lang === 'en') ? 'en' : 'hi';
    input = input || {};
    var crop = cropById(input.crop) || null;
    var symptoms = (input.symptoms || []).filter(function (s) { return !!symptomById(s); });
    var moisture = (typeof input.moisture === 'number') ? input.moisture : null;
    var temperature = (typeof input.temperature === 'number') ? input.temperature : null;
    var humidity = (typeof input.humidity === 'number') ? input.humidity : null;

    if (!crop && symptoms.length === 0) {
      return {
        understood: false,
        reply: t(lang, 'notUnderstood'),
        nextStep: t(lang, 'notUnderstoodNext'),
        crop: null, symptoms: [], moisture: moisture, temperature: temperature, humidity: humidity,
        irrigation: null, fertilizer: null, risk: null
      };
    }
    if (!crop) {
      return {
        understood: false,
        reply: t(lang, 'noCropName'),
        nextStep: t(lang, 'noCropNameNext'),
        crop: null, symptoms: symptoms, moisture: moisture, temperature: temperature, humidity: humidity,
        irrigation: null, fertilizer: null, risk: null
      };
    }

    // Irrigation: retrained ML model first (wheat, rice); the rule engine
    // answers for every other crop and whenever the model cannot.
    var irrigation = mlIrrigationDecision(crop.id, moisture, temperature, humidity, lang) || irrigationDecision(crop.id, moisture, lang);
    var fertilizer = fertilizerAdvice(crop.id, symptoms, lang);
    var risk = pestRisk(symptoms, humidity, lang);
    var reply = buildReply(crop, symptoms, moisture, humidity, irrigation, fertilizer, risk, lang);

    var nextStep;
    if (irrigation.decision === 'Irrigate now') nextStep = t(lang, 'nextIrrigateNow');
    else if (risk.level === 'High') nextStep = t(lang, 'nextHighRisk');
    else if (symptoms.indexOf('fruitRot') !== -1) nextStep = t(lang, 'nextFruitRot');
    else if (symptoms.indexOf('whitePowder') !== -1) nextStep = t(lang, 'nextWhitePowder');
    else if (symptoms.indexOf('leafCurl') !== -1) nextStep = t(lang, 'nextLeafCurl');
    else if (symptoms.indexOf('yellowLeaves') !== -1) nextStep = t(lang, 'nextYellowLeaves');
    else if (irrigation.decision === 'Irrigate soon') nextStep = t(lang, 'nextIrrigateSoon');
    else nextStep = t(lang, 'nextDefault');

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
    VERSION: '2.2.0-demo'
  };
});
