// BoloFasal engine tests — run with: node tests/engine.test.js
// No dependencies. Exits non-zero on the first failure.
var E = require('../engine.js');

var passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok  - ' + name);
  } catch (err) {
    console.error('FAIL - ' + name + ': ' + err.message);
    process.exit(1);
  }
}
function eq(actual, expected, msg) {
  if (actual !== expected) throw new Error(msg + ' (expected ' + JSON.stringify(expected) + ', got ' + JSON.stringify(actual) + ')');
}
function includes(arr, val, msg) {
  if (arr.indexOf(val) === -1) throw new Error(msg + ' (missing ' + val + ' in ' + JSON.stringify(arr) + ')');
}
function contains(str, sub, msg) {
  if (String(str).indexOf(sub) === -1) throw new Error(msg + ' (missing "' + sub + '" in "' + str + '")');
}

// ------------------------------------------------------------- parsing
test('parses a full Hindi sentence', function () {
  var p = E.parseTranscript('Meri gehun ki fasal mein patte peele pad rahe hain');
  eq(p.crop, 'gehun', 'crop');
  includes(p.symptoms, 'yellowLeaves', 'symptoms');
});

test('parses Hinglish', function () {
  var p = E.parseTranscript('tamatar me keede lage hain aur mitti sookhi hai');
  eq(p.crop, 'tamatar', 'crop');
  includes(p.symptoms, 'pests', 'pests');
  includes(p.symptoms, 'drySoil', 'dry soil');
});

test('parses English', function () {
  var p = E.parseTranscript('my potato crop has yellow leaves');
  eq(p.crop, 'aalu', 'crop');
  includes(p.symptoms, 'yellowLeaves', 'symptoms');
});

test('parses Devanagari crop names', function () {
  var p = E.parseTranscript('मेरी धान की फसल में पानी खड़ा है');
  eq(p.crop, 'dhaan', 'crop');
  includes(p.symptoms, 'waterlogging', 'waterlogging');
});

test('unknown crop returns null, unknown text returns no symptoms', function () {
  var p = E.parseTranscript('hello how are you');
  eq(p.crop, null, 'crop');
  eq(p.symptoms.length, 0, 'symptoms');
});

// ---------------------------------------------------------- irrigation
test('dry soil for wheat means irrigate now', function () {
  var d = E.irrigationDecision('gehun', 20);
  eq(d.decision, 'Irrigate now', 'decision');
});

test('mid moisture means irrigate soon', function () {
  var d = E.irrigationDecision('tamatar', 30);
  eq(d.decision, 'Irrigate soon', 'decision');
});

test('wet soil means no irrigation', function () {
  var d = E.irrigationDecision('aalu', 48);
  eq(d.decision, 'No irrigation needed', 'decision');
});

test('rice needs more water than other crops', function () {
  eq(E.irrigationDecision('dhaan', 35).decision, 'Irrigate now', 'dhaan at 35%');
  eq(E.irrigationDecision('dhaan', 45).decision, 'No irrigation needed', 'dhaan at 45%');
  eq(E.irrigationDecision('gehun', 35).decision, 'Irrigate soon', 'gehun at 35%');
});

test('missing moisture reading is handled', function () {
  var d = E.irrigationDecision('gehun', null);
  eq(d.decision, 'Unknown', 'decision');
});

// --------------------------------------------------------- advice flow
test('full advice: yellow leaves + dry wheat', function () {
  var r = E.advise({ crop: 'gehun', symptoms: ['yellowLeaves', 'drySoil'], moisture: 20 });
  eq(r.understood, true, 'understood');
  eq(r.irrigation.decision, 'Irrigate now', 'irrigation');
  contains(r.fertilizer, 'urea', 'fertilizer mentions urea');
  eq(r.risk.level, 'Low', 'risk');
  contains(r.reply, 'Gehun', 'reply names the crop');
});

test('waterlogging blocks fertilizer', function () {
  var r = E.advise({ crop: 'dhaan', symptoms: ['waterlogging'], moisture: 44 });
  contains(r.fertilizer, 'khaad na dein', 'fertilizer blocked');
});

test('spots + wilting is high risk', function () {
  var r = E.advise({ crop: 'tamatar', symptoms: ['spots', 'wilting'], moisture: 30 });
  eq(r.risk.level, 'High', 'risk');
  contains(r.nextStep, 'krishi kendra', 'next step sends to krishi kendra');
});

test('no crop and no symptoms is not understood', function () {
  var r = E.advise({ crop: null, symptoms: [], moisture: 28 });
  eq(r.understood, false, 'understood');
  contains(r.reply, 'Maaf kijiye', 'reply apologises');
});

test('symptoms without a crop asks for the crop name', function () {
  var r = E.advise({ crop: null, symptoms: ['pests'], moisture: 28 });
  eq(r.understood, false, 'understood');
  contains(r.reply, 'fasal ka naam', 'reply asks for crop name');
});

test('reply stays short (under 90 words)', function () {
  var r = E.advise({ crop: 'tamatar', symptoms: ['yellowLeaves', 'pests'], moisture: 22 });
  var words = r.reply.split(/\s+/).filter(Boolean).length;
  if (words >= 90) throw new Error('reply too long: ' + words + ' words');
});

// --------------------------------------------------------- sensor drift
test('demo moisture tick stays in 18–45%', function () {
  for (var i = 0; i < 200; i++) {
    var v = E.demoMoistureTick(18, -5);
    if (v < 18 || v > 45) throw new Error('moisture out of range: ' + v);
    v = E.demoMoistureTick(45, 5);
    if (v < 18 || v > 45) throw new Error('moisture out of range: ' + v);
  }
});

// ------------------------------------------- v2: new symptoms + humidity
test('parses leaf curl', function () {
  var p = E.parseTranscript('tamatar ke patte sikud rahe hain');
  eq(p.crop, 'tamatar', 'crop');
  includes(p.symptoms, 'leafCurl', 'leafCurl');
});

test('parses white powder', function () {
  var p = E.parseTranscript('gehun par safed powder hai');
  eq(p.crop, 'gehun', 'crop');
  includes(p.symptoms, 'whitePowder', 'whitePowder');
});

test('parses fruit rot', function () {
  var p = E.parseTranscript('tamatar ke phal sad rahe hain');
  eq(p.crop, 'tamatar', 'crop');
  includes(p.symptoms, 'fruitRot', 'fruitRot');
});

test('spots + white powder is high risk', function () {
  var r = E.advise({ crop: 'tamatar', symptoms: ['spots', 'whitePowder'], moisture: 30 });
  eq(r.risk.level, 'High', 'risk');
});

test('high humidity + spots is high risk (fungal conditions)', function () {
  var r = E.advise({ crop: 'gehun', symptoms: ['spots'], moisture: 30, humidity: 80 });
  eq(r.risk.level, 'High', 'risk');
  contains(r.risk.detail, '80%', 'risk mentions the humidity reading');
});

test('low humidity does not raise risk on its own', function () {
  var r = E.advise({ crop: 'gehun', symptoms: ['drySoil'], moisture: 20, humidity: 30 });
  eq(r.understood, true, 'understood');
  eq(r.risk.level, 'Low', 'risk');
});

test('leaf curl fertilizer advice checks for pests first', function () {
  var r = E.advise({ crop: 'tamatar', symptoms: ['leafCurl'], moisture: 30 });
  contains(r.fertilizer, 'keede', 'fertilizer mentions keede');
});

test('fruit rot + waterlogging is high risk', function () {
  var r = E.advise({ crop: 'tamatar', symptoms: ['fruitRot', 'waterlogging'], moisture: 40 });
  eq(r.risk.level, 'High', 'risk');
});

test('reply stays short with all three new symptoms + high humidity', function () {
  var r = E.advise({ crop: 'tamatar', symptoms: ['leafCurl', 'whitePowder', 'fruitRot'], moisture: 25, humidity: 80 });
  var words = r.reply.split(/\s+/).filter(Boolean).length;
  if (words >= 90) throw new Error('reply too long: ' + words + ' words');
});

test('advise passes humidity through', function () {
  var r = E.advise({ crop: 'gehun', symptoms: [], moisture: 28, humidity: 70 });
  eq(r.humidity, 70, 'humidity passthrough');
});

test('demo humidity tick stays in 45–80%', function () {
  for (var i = 0; i < 200; i++) {
    var v = E.demoHumidityTick(45, -5);
    if (v < 45 || v > 80) throw new Error('humidity out of range: ' + v);
    v = E.demoHumidityTick(80, 5);
    if (v < 45 || v > 80) throw new Error('humidity out of range: ' + v);
  }
});

// ------------------------------------------- v2.2: English language
test('English advice: full reply in English, no Hindi words', function () {
  var r = E.advise({ crop: 'gehun', symptoms: ['yellowLeaves', 'drySoil'], moisture: 20 }, 'en');
  eq(r.understood, true, 'understood');
  eq(r.irrigation.decision, 'Irrigate now', 'irrigation');
  contains(r.reply, 'Wheat', 'reply names the crop in English');
  contains(r.reply, 'Soil moisture is 20 percent', 'reply states moisture in English');
  contains(r.fertilizer, 'urea', 'fertilizer mentions urea');
  if (r.reply.indexOf('Gehun') !== -1 || r.reply.indexOf('nami') !== -1) {
    throw new Error('English reply leaked Hindi: "' + r.reply + '"');
  }
});

test('English irrigation detail is in English', function () {
  var d = E.irrigationDecision('tamatar', 30, 'en');
  eq(d.decision, 'Irrigate soon', 'decision');
  contains(d.detail, 'Moisture is 30%', 'detail in English');
});

test('English not-understood reply apologises in English', function () {
  var r = E.advise({ crop: null, symptoms: [], moisture: 28 }, 'en');
  eq(r.understood, false, 'understood');
  contains(r.reply, 'Sorry', 'reply apologises in English');
});

test('English high-risk next step is in English', function () {
  var r = E.advise({ crop: 'tamatar', symptoms: ['spots', 'wilting'], moisture: 30 }, 'en');
  eq(r.risk.level, 'High', 'risk');
  contains(r.nextStep, 'agriculture centre', 'next step in English');
});

test('no language argument keeps the previous Hindi behaviour', function () {
  var r = E.advise({ crop: 'gehun', symptoms: ['yellowLeaves'], moisture: 20 });
  contains(r.reply, 'Gehun', 'reply stays Hindi by default');
  contains(r.fertilizer, 'urea', 'fertilizer still mentions urea');
});

test('English reply stays short (under 90 words)', function () {
  var r = E.advise({ crop: 'tamatar', symptoms: ['leafCurl', 'whitePowder', 'fruitRot'], moisture: 25, humidity: 80 }, 'en');
  var words = r.reply.split(/\s+/).filter(Boolean).length;
  if (words >= 90) throw new Error('reply too long: ' + words + ' words');
});

console.log(passed + ' engine tests passed');
