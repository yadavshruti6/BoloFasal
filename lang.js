// BoloFasal i18n — Hindi (Hinglish, default) + English UI strings.
//
// `hi` is the language farmers speak: roman Hinglish, the same wording the
// Round 2 prototype shipped with. `en` is a full translation of every
// user-facing string, including the spoken advice (see engine.js, which
// takes the same language code). Speech recognition and speech synthesis
// switch locale with the language (hi-IN / en-IN).
// Choice persists in localStorage under 'bolofasal-lang'.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BoloFasalI18n = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STRINGS = {
    hi: {
      langName: 'English',
      htmlLang: 'hi',
      speechLang: 'hi-IN',
      tagline: 'Bolkar poochhein, salah sunein',
      heroLine: 'Apni fasal ki samasya <strong>bolkar</strong> batayein —<br>jawab bhi <strong>bolkar</strong> milega.',
      heroSub: 'No typing. No English. Bas bolna hai.',
      micLabel: 'Bolein — Mic dabayein',
      micAria: 'Bolein — mic chalu karein',
      micHint: 'Jaise: “Meri gehun ki fasal mein patte peele pad rahe hain”',
      micHintNoVoice: 'Is browser mein voice input nahi hai — neeche likhkar ya chip dabakar poochhein. (Chrome mein mic kaam karega.)',
      listening: 'Sun raha hoon…',
      listenStatusListening: '● Sun raha hoon — bolein…',
      listenStatusIdle: '',
      transcriptLabel: 'Aapne kaha:',
      textPlaceholder: 'Ya yahan likhein — gehun, peele patte…',
      textAria: 'Apni samasya likhein',
      textBtn: 'Salah lein',
      cropsHeading: 'Fasal chunein',
      symptomsHeading: 'Samasya chunein',
      chipAskBtn: 'Chuni hui fasal ki salah lein',
      sensorTitle: '🌱 Khet ka sensor',
      moistureLabel: 'Mitti ki nami (soil moisture)',
      tempLabel: 'Hawa ka tapman (demo)',
      humidityLabel: 'Hawa ki nami (humidity, demo)',
      sensorNote: 'Sensor har kuch second mein naya reading deta hai. Demo ke liye nami khud bhi set kar sakte hain:',
      sliderLabel: 'Nami set karein:',
      updatedPrefix: 'Updated: ',
      justNow: 'abhi',
      secondsAgo: ' second pehle',
      minutesAgo: ' minute pehle',
      adviceTitle: '💬 BoloFasal ki salah',
      irrigationLabel: '💧 Sinchai',
      fertilizerLabel: '🌿 Khaad',
      riskLabel: '🐛 Keede / Bimari ka khatra',
      riskSuffix: ' khatra',
      nextStepLabel: 'Agla kadam:',
      replayBtn: '🔊 Dobara suniye',
      stopBtn: '⏹️ Rokein',
      historyTitle: '📜 Aaj ke sawaal',
      howTitle: 'Kaise kaam karta hai?',
      step1: '<strong>1. Bolo</strong> — Mic dabayein aur apni fasal ki samasya Hindi ya Hinglish mein bolein.',
      step2: '<strong>2. Samjho</strong> — BoloFasal fasal aur samasya pehchanta hai aur khet ke sensor se mitti ki nami, hawa ka tapman aur hawa ki nami padhta hai.',
      step3: '<strong>3. Salah suno</strong> — Sinchai, khaad aur keede/bimari par chhoti, saaf salah — 30 second se kam mein, ek agle kadam ke saath.',
      worksNote: 'Production mein salah AgriSense-AI ke Flask <code>/predict</code> API se aayegi — 10 Random Forest models (fasal, upaj, bimari, sinchai, khaad aur zyada). Is prototype mein sinchai ki salah AgriSense-AI ke data par retrained chhote decision-tree model se aati hai (gehun aur dhaan ke liye; 85% holdout accuracy) — khaad aur keede/bimari ki salah transparent rules se aati hai, taaki bina server aur bina secret keys ke bhi end-to-end flow dikhaya ja sake. Engine ko API se jodne ke liye <code>window.BOLOFASAL_API_URL</code> set karein — UI wahi rahega.',
      footSmall: 'Prototype demo — sinchai ki salah retrained model se (gehun, dhaan), baaki salah demo niyam par based hai; khet ki jaanch ka vikalp nahi. Koi data browser se bahar nahi jata. Koi secret key nahi chahiye.',
      noVoice: 'Is browser mein voice input nahi hai — neeche likhkar ya chip dabakar poochhein.',
      micDenied: 'Mic ki permission nahi mili — browser settings mein mic allow karein, ya likhkar poochhein.',
      noSpeech: 'Kuch sunai nahi diya — dobara mic dabakar bolein.',
      voiceError: 'Voice mein dikkat aayi',
      voiceErrorSuffix: ' — likhkar ya chip se poochhein.',
      micStartFail: 'Mic start nahi hua — likhkar ya chip se poochhein.',
      emptyText: 'Pehle apni samasya likhein.',
      pickFirst: 'Pehle fasal ya samasya chunein — phir salah lein.',
      questionPrefix: 'Meri ',
      questionCropSuffix: ' ki fasal mein ',
      questionSymptomsSuffix: ' hai.',
      questionFallbackCrop: 'Fasal',
      questionFallbackSymptom: 'samasya'
    },
    en: {
      langName: 'हिन्दी',
      htmlLang: 'en',
      speechLang: 'en-IN',
      tagline: 'Speak up, hear advice',
      heroLine: 'Tell us your crop problem by <strong>speaking</strong> —<br>you will hear the answer back too.',
      heroSub: 'No typing. Just speak.',
      micLabel: 'Speak — Tap the mic',
      micAria: 'Speak — turn on the mic',
      micHint: 'Try: “My wheat crop has yellow leaves”',
      micHintNoVoice: 'Voice input is not available in this browser — type below or tap a chip instead. (The mic works in Chrome.)',
      listening: 'Listening…',
      listenStatusListening: '● Listening — speak now…',
      listenStatusIdle: '',
      transcriptLabel: 'You said:',
      textPlaceholder: 'Or type here — wheat, yellow leaves…',
      textAria: 'Type your problem',
      textBtn: 'Get advice',
      cropsHeading: 'Choose a crop',
      symptomsHeading: 'Choose a problem',
      chipAskBtn: 'Get advice for the selected crop',
      sensorTitle: '🌱 Field sensor',
      moistureLabel: 'Soil moisture',
      tempLabel: 'Air temperature (demo)',
      humidityLabel: 'Air humidity (demo)',
      sensorNote: 'The sensor sends a new reading every few seconds. For the demo you can set the moisture yourself:',
      sliderLabel: 'Set moisture:',
      updatedPrefix: 'Updated: ',
      justNow: 'just now',
      secondsAgo: ' seconds ago',
      minutesAgo: ' minutes ago',
      adviceTitle: '💬 BoloFasal advice',
      irrigationLabel: '💧 Irrigation',
      fertilizerLabel: '🌿 Fertilizer',
      riskLabel: '🐛 Pests / Disease risk',
      riskSuffix: ' risk',
      nextStepLabel: 'Next step:',
      replayBtn: '🔊 Listen again',
      stopBtn: '⏹️ Stop',
      historyTitle: '📜 Today’s questions',
      howTitle: 'How does it work?',
      step1: '<strong>1. Speak</strong> — Tap the mic and speak your crop problem in Hindi, Hinglish or English.',
      step2: '<strong>2. Understand</strong> — BoloFasal recognises the crop and the problem, and reads soil moisture, air temperature and air humidity from the field sensor.',
      step3: '<strong>3. Hear advice</strong> — Short, clear advice on irrigation, fertilizer and pests/disease — in under 30 seconds, with one next step.',
      worksNote: 'In production, advice will come from AgriSense-AI’s Flask <code>/predict</code> API — 10 Random Forest models (crop, yield, disease, irrigation, fertilizer and more). In this prototype, irrigation advice comes from a small decision-tree model retrained on AgriSense-AI data (wheat and rice; 85% holdout accuracy) — fertilizer and pest/disease advice comes from transparent rules, so the end-to-end flow works with no server and no secret keys. To connect the engine to the API, set <code>window.BOLOFASAL_API_URL</code> — the UI stays the same.',
      footSmall: 'Prototype demo — irrigation advice from the retrained model (wheat, rice); other advice follows demo rules, not a substitute for field inspection. No data leaves the browser. No secret key needed.',
      noVoice: 'Voice input is not available in this browser — type below or tap a chip instead.',
      micDenied: 'Mic permission was not granted — allow the mic in browser settings, or type instead.',
      noSpeech: 'I did not hear anything — tap the mic and speak again.',
      voiceError: 'There was a problem with voice',
      voiceErrorSuffix: ' — type or use the chips instead.',
      micStartFail: 'The mic did not start — type or use the chips instead.',
      emptyText: 'First type your problem.',
      pickFirst: 'First choose a crop or a problem — then get advice.',
      questionPrefix: 'My ',
      questionCropSuffix: ' crop has ',
      questionSymptomsSuffix: '.',
      questionFallbackCrop: 'crop',
      questionFallbackSymptom: 'a problem'
    }
  };

  function strings(lang) {
    return STRINGS[lang] || STRINGS.hi;
  }

  return {
    STRINGS: STRINGS,
    strings: strings,
    LANGS: ['hi', 'en'],
    DEFAULT_LANG: 'hi',
    STORAGE_KEY: 'bolofasal-lang'
  };
});
