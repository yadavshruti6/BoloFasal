// BoloFasal app — wires the mic, chips, sensor feed and advice UI.
// Voice uses the browser Web Speech API (Chrome: SpeechRecognition +
// speechSynthesis, hi-IN). Everything works without it too: type or tap.
//
// Production seam: set `window.BOLOFASAL_API_URL` to a POST endpoint
// that accepts { crop, symptoms, moisture, humidity } and returns the same
// shape as BoloFasalEngine.advise() — e.g. AgriSense-AI's Flask /predict.
// When unset, the local demo engine answers (no network, no keys).
(function () {
  'use strict';
  var E = window.BoloFasalEngine;
  var I18n = window.BoloFasalI18n;

  // ------------------------------------------------------------ language
  // 'hi' (Hinglish, default) or 'en' (English). Persists in localStorage.
  var lang = 'hi';
  try { lang = (window.localStorage && localStorage.getItem(I18n.STORAGE_KEY)) || 'hi'; } catch (e) { lang = 'hi'; }
  if (lang !== 'en') lang = 'hi';
  function S(key) { return I18n.strings(lang)[key]; }
  var lastInput = null;   // last advice input, so a language switch can re-render advice
  var lastQuestion = '';

  // ------------------------------------------------------------ state
  var moisture = 28;            // demo sensor reading (%)
  var humidity = 62;            // demo humidity reading (%) — DHT22 also measures this
  var temperature = 31;         // demo temperature reading (°C) — DHT22 also measures this
  var moistureManual = false;   // true once the user moves the slider
  var selectedCrop = null;
  var selectedSymptoms = [];
  var lastReply = '';
  var lastResult = null;
  var listening = false;
  var recognition = null;
  var sensorTimer = null;
  var lastSensorUpdate = Date.now();

  // ------------------------------------------------------------ helpers
  function $(id) { return document.getElementById(id); }
  function show(el) { el.hidden = false; }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function timeAgo(ts) {
    var s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (s < 5) return S('justNow');
    if (s < 60) return s + S('secondsAgo');
    return Math.floor(s / 60) + S('minutesAgo');
  }

  // Apply the current language to every static string on the page, the
  // chip labels, the mic/sensor labels and the document language. Called
  // on load and on every toggle. Re-renders shown advice in the new
  // language from the stored input (no new sensor reading needed).
  function applyLang() {
    document.documentElement.lang = S('htmlLang');
    $('langBtn').textContent = S('langName');
    var els = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < els.length; i++) els[i].textContent = S(els[i].getAttribute('data-i18n'));
    var htmlEls = document.querySelectorAll('[data-i18n-html]');
    for (var j = 0; j < htmlEls.length; j++) htmlEls[j].innerHTML = S(htmlEls[j].getAttribute('data-i18n-html'));
    var phEls = document.querySelectorAll('[data-i18n-ph]');
    for (var k = 0; k < phEls.length; k++) phEls[k].setAttribute('placeholder', S(phEls[k].getAttribute('data-i18n-ph')));
    $('micBtn').setAttribute('aria-label', S('micAria'));
    $('textInput').setAttribute('aria-label', S('textAria'));
    syncChips();
    if (!listening) $('micLabel').textContent = S('micLabel');
    if (!speechSupported()) $('micHint').textContent = S('micHintNoVoice');
    else $('micHint').textContent = S('micHint');
    renderSensor();
    if (lastInput) {
      var result = E.advise(lastInput, lang);
      lastResult = result;
      renderAdvice(result);
    }
  }

  function toggleLang() {
    lang = (lang === 'en') ? 'hi' : 'en';
    try { if (window.localStorage) localStorage.setItem(I18n.STORAGE_KEY, lang); } catch (e) {}
    stopSpeaking();
    applyLang();
  }

  // ------------------------------------------------------------ speech
  function speak(text) {
    lastReply = text;
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      var target = S('speechLang');   // 'hi-IN' or 'en-IN'
      u.lang = target;
      u.rate = 0.95;
      var voices = window.speechSynthesis.getVoices() || [];
      var prefix = target.slice(0, 2).toLowerCase();
      for (var i = 0; i < voices.length; i++) {
        if (voices[i].lang && voices[i].lang.toLowerCase().indexOf(prefix) === 0) { u.voice = voices[i]; break; }
      }
      window.speechSynthesis.speak(u);
    } catch (err) { /* speech is best-effort */ }
  }
  function stopSpeaking() {
    if ('speechSynthesis' in window) { try { window.speechSynthesis.cancel(); } catch (e) {} }
  }
  if ('speechSynthesis' in window) {
    try { window.speechSynthesis.getVoices(); } catch (e) {}
  }

  function speechSupported() {
    return ('SpeechRecognition' in window) || ('webkitSpeechRecognition' in window);
  }

  function setListening(on) {
    listening = on;
    var btn = $('micBtn');
    btn.classList.toggle('listening', on);
    $('micLabel').textContent = on ? S('listening') : S('micLabel');
    $('listenStatus').textContent = on ? S('listenStatusListening') : S('listenStatusIdle');
  }

  function startListening() {
    if (!speechSupported()) {
      $('listenStatus').textContent = S('noVoice');
      return;
    }
    if (listening) { stopListening(); return; }
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    recognition = new SR();
    recognition.lang = S('speechLang');
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    var finalText = '';
    recognition.onresult = function (ev) {
      var interim = '';
      for (var i = ev.resultIndex; i < ev.results.length; i++) {
        if (ev.results[i].isFinal) finalText += ev.results[i][0].transcript;
        else interim += ev.results[i][0].transcript;
      }
      showTranscript(finalText || interim);
    };
    recognition.onerror = function (ev) {
      setListening(false);
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        $('listenStatus').textContent = S('micDenied');
      } else if (ev.error === 'no-speech') {
        $('listenStatus').textContent = S('noSpeech');
      } else {
        $('listenStatus').textContent = S('voiceError') + ' (' + ev.error + ')' + S('voiceErrorSuffix');
      }
    };
    recognition.onend = function () {
      setListening(false);
      if (finalText.trim()) handleTranscript(finalText.trim());
    };
    try {
      recognition.start();
      setListening(true);
    } catch (err) {
      setListening(false);
      $('listenStatus').textContent = S('micStartFail');
    }
  }
  function stopListening() {
    if (recognition) { try { recognition.stop(); } catch (e) {} }
    setListening(false);
  }

  function showTranscript(text) {
    show($('transcriptBox'));
    $('transcriptText').textContent = text;
  }

  // ------------------------------------------------------------ advice
  function renderAdvice(result) {
    lastResult = result;
    show($('adviceSection'));
    $('adviceReply').textContent = result.reply;
    if (result.irrigation) {
      $('adviceIrrigation').textContent = result.irrigation.decision;
      $('adviceIrrigationDetail').textContent = result.irrigation.detail;
    } else {
      $('adviceIrrigation').textContent = '—';
      $('adviceIrrigationDetail').textContent = '';
    }
    $('adviceFertilizer').textContent = result.fertilizer || '—';
    if (result.risk) {
      $('adviceRisk').textContent = result.risk.level + S('riskSuffix');
      $('adviceRiskDetail').textContent = result.risk.detail;
    } else {
      $('adviceRisk').textContent = '—';
      $('adviceRiskDetail').textContent = '';
    }
    $('adviceNext').textContent = result.nextStep || '';
    $('adviceSection').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function addHistory(question, result) {
    show($('historySection'));
    var li = document.createElement('li');
    var cropLabel = result.crop ? result.crop.label : '—';
    li.innerHTML = '<b>' + esc(cropLabel) + '</b> — ' + esc(question) +
      '<br><span>' + esc(result.reply.slice(0, 160)) + (result.reply.length > 160 ? '…' : '') + '</span>';
    var list = $('historyList');
    list.insertBefore(li, list.firstChild);
    while (list.children.length > 3) list.removeChild(list.lastChild);
  }

  function runAdvice(questionText, parsed) {
    var input = { crop: parsed.crop, symptoms: parsed.symptoms, moisture: moisture, temperature: temperature, humidity: humidity };
    lastInput = input;
    lastQuestion = questionText;
    var apiUrl = window.BOLOFASAL_API_URL || null;
    if (apiUrl) {
      fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input)
      }).then(function (res) { return res.json(); })
        .then(function (data) { finishAdvice(questionText, data); })
        .catch(function () { finishAdvice(questionText, E.advise(input, lang)); }); // fall back to local engine
    } else {
      finishAdvice(questionText, E.advise(input, lang));
    }
  }

  function finishAdvice(questionText, result) {
    renderAdvice(result);
    addHistory(questionText, result);
    speak(result.reply);
  }

  function handleTranscript(text) {
    var parsed = E.parseTranscript(text);
    runAdvice(text, parsed);
  }

  // ------------------------------------------------------------ chips
  // Chip labels follow the language: crop chips show the Hinglish roman
  // name in 'hi' and the English name in 'en'; symptom chips show roman
  // in 'hi' and the English label in 'en'. The emoji is kept from the
  // button's data-emoji attribute so switching never drops it.
  function chipName(btn) {
    var emoji = btn.getAttribute('data-emoji') || '';
    var id = btn.getAttribute('data-crop');
    if (id) {
      for (var i = 0; i < E.CROPS.length; i++) {
        if (E.CROPS[i].id === id) return emoji + ' ' + (lang === 'en' ? E.CROPS[i].en : E.CROPS[i].roman);
      }
      return emoji + ' ' + id;
    }
    var sid = btn.getAttribute('data-symptom');
    for (var j = 0; j < E.SYMPTOMS.length; j++) {
      if (E.SYMPTOMS[j].id === sid) return emoji + ' ' + (lang === 'en' ? E.SYMPTOMS[j].label : E.SYMPTOMS[j].roman);
    }
    return emoji + ' ' + sid;
  }

  function syncChips() {
    var cropBtns = document.querySelectorAll('#cropChips .chip');
    for (var i = 0; i < cropBtns.length; i++) {
      cropBtns[i].textContent = chipName(cropBtns[i]);
      cropBtns[i].classList.toggle('selected', cropBtns[i].getAttribute('data-crop') === selectedCrop);
    }
    var symBtns = document.querySelectorAll('#symptomChips .chip');
    for (var j = 0; j < symBtns.length; j++) {
      symBtns[j].textContent = chipName(symBtns[j]);
      symBtns[j].classList.toggle('selected', selectedSymptoms.indexOf(symBtns[j].getAttribute('data-symptom')) !== -1);
    }
  }

  function onCropChip(btn) {
    var id = btn.getAttribute('data-crop');
    selectedCrop = (selectedCrop === id) ? null : id;
    syncChips();
  }
  function onSymptomChip(btn) {
    var id = btn.getAttribute('data-symptom');
    var at = selectedSymptoms.indexOf(id);
    if (at === -1) selectedSymptoms.push(id);
    else selectedSymptoms.splice(at, 1);
    syncChips();
  }

  function askFromChips() {
    if (!selectedCrop && selectedSymptoms.length === 0) {
      $('listenStatus').textContent = S('pickFirst');
      return;
    }
    var cropLabel = selectedCrop ? (function () {
      for (var i = 0; i < E.CROPS.length; i++) {
        if (E.CROPS[i].id === selectedCrop) return lang === 'en' ? E.CROPS[i].en : E.CROPS[i].roman;
      }
      return selectedCrop;
    })() : S('questionFallbackCrop');
    var symLabels = selectedSymptoms.map(function (s) {
      for (var i = 0; i < E.SYMPTOMS.length; i++) {
        if (E.SYMPTOMS[i].id === s) return lang === 'en' ? E.SYMPTOMS[i].label : E.SYMPTOMS[i].roman;
      }
      return s;
    }).join(', ');
    var question = S('questionPrefix') + cropLabel + S('questionCropSuffix') + (symLabels || S('questionFallbackSymptom')) + S('questionSymptomsSuffix');
    showTranscript(question);
    runAdvice(question, { crop: selectedCrop, symptoms: selectedSymptoms.slice() });
  }

  // ------------------------------------------------------------ sensor
  function renderSensor() {
    $('moistureValue').textContent = moisture;
    $('moistureMeter').style.width = Math.min(100, Math.max(0, moisture)) + '%';
    $('moistureSliderValue').textContent = moisture + '%';
    if (!$('moistureSlider').matches(':active')) $('moistureSlider').value = moisture;
    $('tempValue').textContent = temperature;
    $('humidityValue').textContent = humidity;
    $('humidityMeter').style.width = Math.min(100, Math.max(0, humidity)) + '%';
    $('sensorUpdated').textContent = S('updatedPrefix') + timeAgo(lastSensorUpdate);
  }

  function tickSensor() {
    if (moistureManual) { $('sensorUpdated').textContent = S('updatedPrefix') + timeAgo(lastSensorUpdate); return; }
    // small random drift, clamped by the engine
    var step = (Math.random() * 4 - 2);
    moisture = E.demoMoistureTick(moisture, step);
    humidity = E.demoHumidityTick(humidity, (Math.random() * 4 - 2));
    temperature = E.demoTemperatureTick(temperature, (Math.random() * 2 - 1));
    lastSensorUpdate = Date.now();
    renderSensor();
  }

  // ------------------------------------------------------------ wire up
  document.addEventListener('DOMContentLoaded', function () {
    $('langBtn').addEventListener('click', toggleLang);
    $('micBtn').addEventListener('click', startListening);
    $('replayBtn').addEventListener('click', function () { if (lastReply) speak(lastReply); });
    $('stopBtn').addEventListener('click', stopSpeaking);
    $('textBtn').addEventListener('click', function () {
      var t = $('textInput').value.trim();
      if (!t) { $('listenStatus').textContent = S('emptyText'); return; }
      showTranscript(t);
      handleTranscript(t);
    });
    $('textInput').addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') $('textBtn').click();
    });
    var cropBtns = document.querySelectorAll('#cropChips .chip');
    for (var i = 0; i < cropBtns.length; i++) {
      cropBtns[i].addEventListener('click', (function (b) { return function () { onCropChip(b); }; })(cropBtns[i]));
    }
    var symBtns = document.querySelectorAll('#symptomChips .chip');
    for (var j = 0; j < symBtns.length; j++) {
      symBtns[j].addEventListener('click', (function (b) { return function () { onSymptomChip(b); }; })(symBtns[j]));
    }
    $('chipAskBtn').addEventListener('click', askFromChips);
    $('moistureSlider').addEventListener('input', function (ev) {
      moisture = parseInt(ev.target.value, 10);
      moistureManual = true;
      lastSensorUpdate = Date.now();
      renderSensor();
    });

    if (!speechSupported()) {
      $('micHint').textContent = S('micHintNoVoice');
    }
    applyLang();
    renderSensor();
    sensorTimer = setInterval(tickSensor, 5000);
    setInterval(function () { $('sensorUpdated').textContent = S('updatedPrefix') + timeAgo(lastSensorUpdate); }, 10000);
  });
})();
