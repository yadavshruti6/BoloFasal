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
    if (s < 5) return 'abhi';
    if (s < 60) return s + ' second pehle';
    return Math.floor(s / 60) + ' minute pehle';
  }

  // ------------------------------------------------------------ speech
  function speak(text) {
    lastReply = text;
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'hi-IN';
      u.rate = 0.95;
      var voices = window.speechSynthesis.getVoices() || [];
      for (var i = 0; i < voices.length; i++) {
        if (voices[i].lang && voices[i].lang.toLowerCase().indexOf('hi') === 0) { u.voice = voices[i]; break; }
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
    $('micLabel').textContent = on ? 'Sun raha hoon…' : 'Bolein — Mic dabayein';
    $('listenStatus').textContent = on ? '● Sun raha hoon — bolein…' : '';
  }

  function startListening() {
    if (!speechSupported()) {
      $('listenStatus').textContent = 'Is browser mein voice input nahi hai — neeche likhkar ya chip dabakar poochhein.';
      return;
    }
    if (listening) { stopListening(); return; }
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    recognition = new SR();
    recognition.lang = 'hi-IN';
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
        $('listenStatus').textContent = 'Mic ki permission nahi mili — browser settings mein mic allow karein, ya likhkar poochhein.';
      } else if (ev.error === 'no-speech') {
        $('listenStatus').textContent = 'Kuch sunai nahi diya — dobara mic dabakar bolein.';
      } else {
        $('listenStatus').textContent = 'Voice mein dikkat aayi (' + ev.error + ') — likhkar ya chip se poochhein.';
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
      $('listenStatus').textContent = 'Mic start nahi hua — likhkar ya chip se poochhein.';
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
      $('adviceRisk').textContent = result.risk.level + ' khatra';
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
    var apiUrl = window.BOLOFASAL_API_URL || null;
    if (apiUrl) {
      fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input)
      }).then(function (res) { return res.json(); })
        .then(function (data) { finishAdvice(questionText, data); })
        .catch(function () { finishAdvice(questionText, E.advise(input)); }); // fall back to local engine
    } else {
      finishAdvice(questionText, E.advise(input));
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
  function syncChips() {
    var cropBtns = document.querySelectorAll('#cropChips .chip');
    for (var i = 0; i < cropBtns.length; i++) {
      cropBtns[i].classList.toggle('selected', cropBtns[i].getAttribute('data-crop') === selectedCrop);
    }
    var symBtns = document.querySelectorAll('#symptomChips .chip');
    for (var j = 0; j < symBtns.length; j++) {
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
      $('listenStatus').textContent = 'Pehle fasal ya samasya chunein — phir salah lein.';
      return;
    }
    var cropLabel = selectedCrop ? (function () {
      for (var i = 0; i < E.CROPS.length; i++) if (E.CROPS[i].id === selectedCrop) return E.CROPS[i].label;
      return selectedCrop;
    })() : 'Fasal';
    var symLabels = selectedSymptoms.map(function (s) {
      for (var i = 0; i < E.SYMPTOMS.length; i++) if (E.SYMPTOMS[i].id === s) return E.SYMPTOMS[i].hi;
      return s;
    }).join(', ');
    var question = 'Meri ' + cropLabel + ' ki fasal mein ' + (symLabels || 'samasya') + ' hai.';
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
    $('sensorUpdated').textContent = 'Updated: ' + timeAgo(lastSensorUpdate);
  }

  function tickSensor() {
    if (moistureManual) { $('sensorUpdated').textContent = 'Updated: ' + timeAgo(lastSensorUpdate); return; }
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
    $('micBtn').addEventListener('click', startListening);
    $('replayBtn').addEventListener('click', function () { if (lastReply) speak(lastReply); });
    $('stopBtn').addEventListener('click', stopSpeaking);
    $('textBtn').addEventListener('click', function () {
      var t = $('textInput').value.trim();
      if (!t) { $('listenStatus').textContent = 'Pehle apni samasya likhein.'; return; }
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
      $('micHint').textContent = 'Is browser mein voice input nahi hai — neeche likhkar ya chip dabakar poochhein. (Chrome mein mic kaam karega.)';
    }
    renderSensor();
    sensorTimer = setInterval(tickSensor, 5000);
    setInterval(function () { $('sensorUpdated').textContent = 'Updated: ' + timeAgo(lastSensorUpdate); }, 10000);
  });
})();
