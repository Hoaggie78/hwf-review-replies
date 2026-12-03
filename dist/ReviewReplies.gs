/**
 * @OnlyCurrentDoc
 * Review Reply Helper 0.1.0: a free Hoagie Work Force tool. https://github.com/Hoaggie78/hwf-review-replies
 * Paste this whole file into Extensions > Apps Script (replacing what is there), save, then reload the sheet.
 * Generated from src/ by tools/bundle.js. Edit src/, not this file.
 */
// ===== Core.js =====
/**
 * Review Reply Helper: the parts that don't need Google or an AI service, so they're unit-tested in Node.
 * Stars, the prompt that asks an AI for a reply, the "call the guest" flag, Gmail notification parsing,
 * and the weekly email.
 */

var REVIEW_HEADERS = ['Date', 'Source', 'Reviewer', 'Stars', 'Review', 'Status', 'Draft reply', 'Call the guest?', 'Prompt (paste into ChatGPT or Claude)', 'Notes'];
var COL = { date: 0, source: 1, reviewer: 2, stars: 3, review: 4, status: 5, draft: 6, call: 7, prompt: 8, notes: 9 };
var STATUSES = ['New', 'Drafted', 'Replied', 'Skipped'];

/** "★★★★☆", "4 stars", "4/5", "Rated 4 out of 5", 4 → 4. Unknown → ''. */
function parseStars(v) {
  if (typeof v === 'number') return v >= 1 && v <= 5 ? Math.round(v) : '';
  var s = String(v || '');
  var filled = (s.match(/★/g) || []).length;
  if (filled) return Math.min(5, filled);
  var m = s.match(/([1-5])(?:\.\d)?\s*(?:\/\s*5|out of 5|-?\s*stars?|★)/i) || s.match(/^\s*([1-5])\s*$/) || s.match(/\b(one|two|three|four|five)[- ]stars?\b/i);
  if (!m) return '';
  var words = { one: 1, two: 2, three: 3, four: 4, five: 5 };
  return words[m[1].toLowerCase()] || Number(m[1]);
}

/** Reviews at or below this many stars are flagged "Call the guest?". */
function needsCall(stars, threshold) {
  var t = Number(threshold) || 3;
  return stars !== '' && stars <= t;
}

function clean(s, max) {
  s = String(s || '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
  return max && s.length > max ? s.slice(0, max) + '…' : s;
}

/**
 * The instructions an AI gets. settings: {business, signOff, type, maxWords}; tone: free text from the Tone tab;
 * examples: [[review, reply], ...] from the Examples tab.
 * Returns {system, user} for an API, and text: one block to paste into ChatGPT or Claude.
 */
function buildPrompt(review, settings, tone, examples) {
  var maxWords = Number(settings.maxWords) || 80;
  var system = [
    'You write replies to online customer reviews for ' + (settings.business || 'a small local business') + (settings.type ? ' (' + settings.type + ')' : '') + ', on behalf of the owner.',
    'Write ONE reply the owner can post publicly. Output only the reply text: no quotes, no headings, no options.',
    'Rules:',
    '- Under ' + maxWords + ' words. Warm, specific and human; mention one concrete thing the reviewer said.',
    '- Write in the same language as the review.',
    '- Thank them by first name if they gave one. Never use their last name or any private details.',
    '- For praise: thank them, and invite them back.',
    '- For complaints: apologize for their experience without arguing or making excuses, don\'t admit legal fault, and invite them to contact the business directly so it can be made right. Don\'t promise refunds, discounts or freebies unless the owner\'s notes below allow it.',
    '- Never invent facts about the business (menu items, policies, staff names, events) that aren\'t in the review or the notes below.',
    '- No hashtags, no more than one exclamation mark, no emoji unless the owner\'s notes ask for them.',
    '- If the review contains no real text (just stars), write a short thank-you.',
    settings.signOff ? '- Sign off as: ' + settings.signOff : '- No sign-off name.',
  ];
  var t = clean(tone, 1500);
  if (t) system.push('', 'How this business talks (from the owner):', t);
  var ex = (examples || []).filter(function (e) { return e && e[0] && e[1]; }).slice(0, 5);
  if (ex.length) {
    system.push('', 'Example replies the owner liked:');
    ex.forEach(function (e, i) { system.push('Review ' + (i + 1) + ': ' + clean(e[0], 400), 'Reply ' + (i + 1) + ': ' + clean(e[1], 400)); });
  }
  var stars = parseStars(review.stars);
  var user = [
    'Review' + (review.source ? ' on ' + review.source : '') + (review.reviewer ? ' from ' + String(review.reviewer).trim().split(/\s+/)[0] : '') + (stars ? ' (' + stars + ' star' + (stars === 1 ? '' : 's') + ')' : '') + ':',
    '"""', clean(review.text, 4000) || '(no written review)', '"""',
    'Write the reply.',
  ].join('\n');
  var systemText = system.join('\n');
  return { system: systemText, user: user, text: systemText + '\n\n' + user };
}

/** Clean up what an AI returned: strip quotes, "Reply:" labels and code fences; trim to a sane length. */
function tidyReply(s) {
  s = String(s || '').trim()
    .replace(/^```[a-z]*\n?|\n?```$/g, '')
    .replace(/^(here'?s (a|the|my) (suggested )?reply:?|reply:)\s*/i, '')
    .trim();
  if (/^["“].*["”]$/.test(s)) s = s.slice(1, -1).trim();
  return s.length > 1500 ? s.slice(0, 1500) : s;
}

/** Guess the source from a sender address. */
function sourceFromSender(from) {
  var f = String(from || '').toLowerCase();
  if (/google|business\.google/.test(f)) return 'Google';
  if (/yelp/.test(f)) return 'Yelp';
  if (/tripadvisor/.test(f)) return 'Tripadvisor';
  if (/facebook|meta/.test(f)) return 'Facebook';
  if (/airbnb/.test(f)) return 'Airbnb';
  if (/opentable/.test(f)) return 'OpenTable';
  return 'Email';
}

/**
 * Best-effort read of a "new review" notification email. Platforms change their emails, so anything not
 * found is left blank for the owner to fill in; the whole text is kept so nothing is lost.
 * Returns {date, source, reviewer, stars, text}.
 */
function parseNotification(msg) {
  var body = clean(msg.body, 6000);
  var subject = String(msg.subject || '');
  var reviewer = '';
  var m = (subject + '\n' + body).match(/(?:^|\n|\s)([A-Z][\w'’.-]+(?: [A-Z][\w'’.-]*\.?)?) (?:left|wrote|posted|gave you) (?:a |an )?(?:new )?(?:[1-5][- ]star )?review/);
  if (m) reviewer = m[1];
  var stars = parseStars(subject) || parseStars(body);
  // The review text is usually the longest quoted or paragraph block; keep the body if unsure.
  var quoted = body.match(/["“]([^"”]{15,2000})["”]/);
  var text = quoted ? quoted[1] : body;
  return { date: msg.date || '', source: sourceFromSender(msg.from), reviewer: reviewer, stars: stars, text: clean(text, 4000) };
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
}

/**
 * Weekly email: reviews waiting for the owner (Status New or Drafted), worst first.
 * rows: Reviews tab rows (without header). Returns null when there's nothing to send.
 */
function weeklyEmail(business, rows, threshold, sheetUrl) {
  var waiting = rows.map(function (r, i) { return { r: r, i: i }; })
    .filter(function (x) { return /^(new|drafted)$/i.test(String(x.r[COL.status] || 'New')) && String(x.r[COL.review] || x.r[COL.stars] || '').trim(); })
    .sort(function (a, b) { return (parseStars(a.r[COL.stars]) || 6) - (parseStars(b.r[COL.stars]) || 6); });
  if (!waiting.length) return null;
  var calls = waiting.filter(function (x) { return needsCall(parseStars(x.r[COL.stars]), threshold); }).length;
  var subject = business + ': ' + waiting.length + ' review' + (waiting.length === 1 ? '' : 's') + ' to answer' + (calls ? ' (' + calls + ' to call about)' : '');
  var text = [subject, ''];
  var html = ['<h2 style="margin:0 0 8px">' + escapeHtml(subject) + '</h2><p>Copy each reply, edit it if you like, and post it on the site. Then mark it <b>Replied</b> in the sheet.</p>'];
  waiting.forEach(function (x) {
    var r = x.r, st = parseStars(r[COL.stars]);
    var head = (st ? '★'.repeat(st) + '☆'.repeat(5 - st) + ' ' : '') + (r[COL.source] || '') + (r[COL.reviewer] ? ' · ' + r[COL.reviewer] : '') + (needsCall(st, threshold) ? ' · CALL THE GUEST' : '');
    text.push(head, 'Review: ' + clean(r[COL.review], 500), 'Draft: ' + (r[COL.draft] || '(no draft yet: use Draft replies, or the prompt column)'), '');
    html.push('<div style="border-top:1px solid #ddd;padding:10px 0"><p style="margin:0"><b>' + escapeHtml(head) + '</b></p><p style="margin:6px 0;color:#555">' + escapeHtml(clean(r[COL.review], 500)) + '</p><p style="margin:6px 0;background:#f3f7f4;padding:8px">' + escapeHtml(r[COL.draft] || 'No draft yet: use Review replies > Draft replies, or copy the prompt column into ChatGPT or Claude.') + '</p></div>');
  });
  if (sheetUrl) { text.push('Open the sheet: ' + sheetUrl); html.push('<p><a href="' + escapeHtml(sheetUrl) + '">Open the sheet</a></p>'); }
  return { subject: subject, text: text.join('\n'), html: html.join('') };
}

if (typeof module !== 'undefined') {
  module.exports = {
    REVIEW_HEADERS: REVIEW_HEADERS, COL: COL, STATUSES: STATUSES, parseStars: parseStars, needsCall: needsCall,
    buildPrompt: buildPrompt, tidyReply: tidyReply, sourceFromSender: sourceFromSender, parseNotification: parseNotification,
    weeklyEmail: weeklyEmail,
  };
}

// ===== Sample.js =====
/**
 * Review Reply Helper: made-up sample reviews, tone notes and example replies. No real people or businesses.
 */

var SAMPLE_REVIEWS = [
  ['2026-11-29', 'Google', 'Maya R.', 5, 'Best clam chowder on the coast. The sourdough bowl was perfect and the staff remembered our order from last time!'],
  ['2026-11-30', 'Yelp', 'Tom B.', 2, 'Waited 25 minutes for two lattes on a Saturday morning and nobody said anything. Coffee was good once it came.'],
  ['2026-12-01', 'Google', 'Priya S.', 4, 'Cozy spot, great pie. A little loud when it\'s busy.'],
  ['2026-12-02', 'Tripadvisor', 'Dave K.', 1, 'Ordered a breakfast burrito and it was cold in the middle. Asked for a new one and the cashier rolled her eyes.'],
  ['2026-12-02', 'Google', 'Lena', 5, ''],
];

var SAMPLE_TONE = [
  'We\'re a small family café in Arcata. Friendly and down to earth, never corporate.',
  'Use first names. Keep it short.',
  'For complaints: say sorry, and invite them to email hello@example.com or ask for Sam (the owner).',
  'We never offer free food in a public reply.',
  'Sign off as "Sam & the café crew".',
].join('\n');

var SAMPLE_EXAMPLES = [
  ['Great coffee and friendly people!', 'Thanks so much, Jo! We\'re glad the coffee hit the spot. See you next time. Sam & the café crew'],
  ['Took forever to get our food.', 'Sorry about the wait, Chris. That\'s not how we want your visit to go. Please email hello@example.com or ask for Sam next time so we can make it right. Sam & the café crew'],
];

if (typeof module !== 'undefined') {
  module.exports = { SAMPLE_REVIEWS: SAMPLE_REVIEWS, SAMPLE_TONE: SAMPLE_TONE, SAMPLE_EXAMPLES: SAMPLE_EXAMPLES };
}

// ===== Ai.js =====
/**
 * Review Reply Helper: asking an AI service for a draft (Apps Script only for the call itself; the request
 * and response shapes are plain functions so they're tested in Node).
 * Providers: Claude (Anthropic), ChatGPT (OpenAI), Gemini (Google). The key lives in Script Properties (AI_KEY).
 * With no key, the sheet writes a ready-to-paste prompt instead, so the tool works for free.
 */

var AI_PROVIDERS = {
  'Claude': { model: 'claude-opus-5-5', keyHint: 'starts with sk-ant-', keyUrl: 'https://platform.claude.com/settings/keys' },
  'ChatGPT': { model: 'gpt-4.1-mini', keyHint: 'starts with sk-', keyUrl: 'https://platform.openai.com/api-keys' },
  'Gemini': { model: 'gemini-2.5-flash', keyHint: 'starts with AIza', keyUrl: 'https://aistudio.google.com/app/apikey' },
};

/** {url, headers, payload} for one draft. */
function aiRequest(provider, model, key, prompt) {
  if (!AI_PROVIDERS[provider]) throw new Error('Unknown AI service "' + provider + '". Pick Claude, ChatGPT or Gemini in Settings (or None).');
  model = model || AI_PROVIDERS[provider].model;
  if (provider === 'Claude') {
    return {
      url: 'https://api.anthropic.com/v1/messages',
      headers: { 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-beta': 'server-side-fallback-2026-07-01' },
      payload: {
        model: model, max_tokens: 4000, system: prompt.system,
        output_config: { effort: 'low' },
        fallbacks: 'default',
        messages: [{ role: 'user', content: prompt.user }],
      },
    };
  }
  if (provider === 'ChatGPT') {
    return {
      url: 'https://api.openai.com/v1/chat/completions',
      headers: { Authorization: 'Bearer ' + key },
      payload: { model: model, messages: [{ role: 'system', content: prompt.system }, { role: 'user', content: prompt.user }] },
    };
  }
  if (provider === 'Gemini') {
    return {
      url: 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent',
      headers: { 'x-goog-api-key': key },
      payload: { systemInstruction: { parts: [{ text: prompt.system }] }, contents: [{ role: 'user', parts: [{ text: prompt.user }] }] },
    };
  }
  throw new Error('Unknown AI service "' + provider + '". Pick Claude, ChatGPT or Gemini in Settings (or None).');
}

/**
 * Turns an HTTP status and body into {text} or {error} in plain English.
 */
function aiResponse(provider, code, body) {
  var data = {};
  try { data = JSON.parse(body || '{}'); } catch (e) { /* not JSON */ }
  var msg = (data.error && (data.error.message || data.error.type)) || (data.error && data.error.status) || '';
  if (code === 401 || code === 403) return { error: provider + ' refused the key (' + code + '). Make a new key and use Review replies > Connect an AI service.' };
  if (code === 404) return { error: provider + ' doesn\'t know the model in Settings (' + msg + '). Clear the Model cell to use the default.' };
  if (code === 429) return { error: provider + ' says slow down or add credit (429). Try again in a minute, or check your billing.' };
  if (code === 402 || /credit|billing|quota/i.test(msg)) return { error: provider + ' says the account needs credit: ' + msg };
  if (code === 529 || code >= 500) return { error: provider + ' is busy right now (' + code + '). Try again in a few minutes.' };
  if (code >= 300) return { error: provider + ' error ' + code + ': ' + msg };
  var text = '';
  if (provider === 'Claude') {
    if (data.stop_reason === 'refusal') return { error: 'Claude declined to write a reply for this review. Write this one yourself.' };
    text = (data.content || []).filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('\n');
  } else if (provider === 'ChatGPT') {
    text = data.choices && data.choices[0] && data.choices[0].message ? data.choices[0].message.content : '';
  } else if (provider === 'Gemini') {
    var c = data.candidates && data.candidates[0];
    if (c && c.finishReason === 'SAFETY') return { error: 'Gemini declined to write a reply for this review. Write this one yourself.' };
    text = c && c.content && c.content.parts ? c.content.parts.map(function (p) { return p.text || ''; }).join('') : '';
  }
  text = tidyReply(text);
  return text ? { text: text } : { error: provider + ' sent back an empty reply. Try again.' };
}

/** Apps Script: one draft. */
function aiDraft_(provider, model, key, prompt) {
  var req = aiRequest(provider, model, key, prompt);
  var res = UrlFetchApp.fetch(req.url, {
    method: 'post', contentType: 'application/json', headers: req.headers,
    payload: JSON.stringify(req.payload), muteHttpExceptions: true,
  });
  return aiResponse(provider, res.getResponseCode(), res.getContentText());
}

if (typeof module !== 'undefined') {
  var core = require('./Core.js');
  tidyReply = core.tidyReply; // eslint-disable-line no-global-assign
  module.exports = { AI_PROVIDERS: AI_PROVIDERS, aiRequest: aiRequest, aiResponse: aiResponse };
}

// ===== Sheet.js =====
/**
 * Review Reply Helper: the spreadsheet (Apps Script only).
 * Tabs: Settings, Tone (how you talk), Examples (replies you liked), Reviews (one row per review).
 * Nothing is ever posted anywhere: the owner copies each reply, edits it, and posts it themselves.
 */

var SETTINGS_ROWS = [
  ['Business name', 'Sample Café', 'Used in the AI instructions and the weekly email.'],
  ['Type of business', 'café', 'For example: café, taproom, B&B, salon, plumber.'],
  ['Sign off as', 'Sam & the café crew', 'How replies end. Leave blank for no sign-off.'],
  ['Longest reply (words)', 80, 'Short replies read best. 50–100 is typical.'],
  ['Call the guest at or below (stars)', 3, 'Reviews with this many stars or fewer are flagged "Call the guest?".'],
  ['AI service', 'None', 'None = the sheet writes a prompt you paste into ChatGPT or Claude (free). Or Claude, ChatGPT or Gemini with your own key (a few cents a month).'],
  ['Model', '', 'Optional. Blank uses the default for the AI service.'],
  ['Weekly email to', '', 'Your email. Every Monday morning you get the reviews waiting for a reply, with drafts.'],
  ['Gmail label to import', 'Reviews', 'Optional: put review notification emails under this Gmail label and use Import review emails.'],
];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Review replies')
    .addItem('Set up (first time)', 'setUp')
    .addItem('Draft replies for new reviews', 'draftReplies')
    .addItem('Import review emails from Gmail', 'importFromGmail')
    .addItem('Send the weekly email now', 'sendWeeklyEmail')
    .addSeparator()
    .addItem('Connect an AI service (optional)…', 'connectAi')
    .addItem('Load sample reviews (demo)', 'loadSampleData')
    .addItem('Turn off the weekly email', 'turnOff')
    .addToUi();
}

function setUp() {
  var s = sheet_('Settings');
  if (s.getLastRow() < 2) {
    s.getRange(1, 1, 1, 3).setValues([['Setting', 'Value', 'What it means']]).setFontWeight('bold');
    s.getRange(2, 1, SETTINGS_ROWS.length, 3).setValues(SETTINGS_ROWS);
    s.getRange(7, 2).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['None', 'Claude', 'ChatGPT', 'Gemini']).build());
    s.setColumnWidth(1, 240); s.setColumnWidth(2, 200); s.setColumnWidth(3, 620);
  }
  var t = sheet_('Tone');
  if (t.getLastRow() < 1) {
    t.getRange('A1').setValue('Write a few lines about how your business talks: friendly or formal, first names, what to say to unhappy customers, what never to offer in public. The AI follows this.').setFontWeight('bold');
    t.getRange('A3').setValue(SAMPLE_TONE).setWrap(true);
    t.setColumnWidth(1, 700);
  }
  var e = sheet_('Examples');
  if (e.getLastRow() < 1) {
    e.getRange(1, 1, 1, 2).setValues([['A review', 'The reply you liked']]).setFontWeight('bold');
    e.getRange(2, 1, SAMPLE_EXAMPLES.length, 2).setValues(SAMPLE_EXAMPLES);
    e.setColumnWidth(1, 350); e.setColumnWidth(2, 450); e.getRange('A:B').setWrap(true);
  }
  var r = sheet_('Reviews');
  if (r.getLastRow() < 1) {
    r.getRange(1, 1, 1, REVIEW_HEADERS.length).setValues([REVIEW_HEADERS]).setFontWeight('bold');
    r.setFrozenRows(1);
    r.getRange('F2:F').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATUSES).build());
    [100, 90, 120, 50, 380, 80, 420, 80, 300, 200].forEach(function (w, i) { r.setColumnWidth(i + 1, w); });
    r.getRange('E:E').setWrap(true); r.getRange('G:G').setWrap(true);
  }
  scheduleWeekly_();
  SpreadsheetApp.getActive().setActiveSheet(r);
  SpreadsheetApp.getUi().alert('Set up. Paste new reviews into the Reviews tab (date, source, name, stars, review text), then use Review replies > Draft replies for new reviews. Fill in your own Tone and Settings first.');
}

function settings_() {
  var s = sheet_('Settings').getDataRange().getValues();
  var o = {};
  s.slice(1).forEach(function (r) { o[r[0]] = r[1]; });
  return {
    business: o['Business name'], type: o['Type of business'], signOff: o['Sign off as'], maxWords: o['Longest reply (words)'],
    threshold: o['Call the guest at or below (stars)'], provider: String(o['AI service'] || 'None'), model: o['Model'],
    email: o['Weekly email to'], label: o['Gmail label to import'],
  };
}

function draftReplies() {
  SpreadsheetApp.getUi().alert(draftAll_());
}

/** Drafts every New review; returns a plain-English summary. Used by the menu and the weekly run. */
function draftAll_() {
  var st = settings_();
  var tone = sheet_('Tone').getRange('A3').getValue();
  var ex = sheet_('Examples');
  var examples = ex.getLastRow() < 2 ? [] : ex.getRange(2, 1, ex.getLastRow() - 1, 2).getValues();
  var r = sheet_('Reviews');
  if (r.getLastRow() < 2) return 'No reviews yet. Paste some into the Reviews tab first.';
  var rows = r.getRange(2, 1, r.getLastRow() - 1, REVIEW_HEADERS.length).getValues();
  var key = PropertiesService.getScriptProperties().getProperty('AI_KEY');
  var useAi = st.provider !== 'None' && AI_PROVIDERS[st.provider];
  if (useAi && !key) return 'Settings says ' + st.provider + ', but no key is connected. Use Review replies > Connect an AI service…, or set AI service to None.';
  var done = 0, problems = [];
  var started = Date.now();
  rows.forEach(function (row, i) {
    var status = String(row[COL.status] || '').trim() || 'New';
    if (status !== 'New' || !String(row[COL.review] + row[COL.stars]).trim()) return;
    if (Date.now() - started > 4.5 * 60 * 1000) return; // stay inside Google's 6-minute limit; run again for the rest
    var stars = parseStars(row[COL.stars]);
    var prompt = buildPrompt({ source: row[COL.source], reviewer: row[COL.reviewer], stars: stars, text: row[COL.review] }, st, tone, examples);
    row[COL.call] = needsCall(stars, st.threshold) ? 'Yes' : '';
    row[COL.prompt] = prompt.text;
    if (useAi) {
      var out = aiDraft_(st.provider, st.model, key, prompt);
      if (out.error) { row[COL.notes] = out.error; problems.push('Row ' + (i + 2) + ': ' + out.error); return; }
      row[COL.draft] = out.text;
      row[COL.notes] = '';
    }
    row[COL.status] = useAi ? 'Drafted' : 'New';
    if (row[COL.status] === 'New' && !useAi) row[COL.notes] = 'Copy the prompt into ChatGPT or Claude, paste its reply into Draft reply, and set Status to Drafted.';
    rows[i] = row;
    done++;
  });
  r.getRange(2, 1, rows.length, REVIEW_HEADERS.length).setValues(rows);
  var msg = useAi ? done + ' draft' + (done === 1 ? '' : 's') + ' written by ' + st.provider + '.' : done + ' prompt' + (done === 1 ? '' : 's') + ' ready in the Prompt column: copy one into ChatGPT or Claude, then paste the reply into Draft reply.';
  return msg + (problems.length ? '\n\nProblems:\n' + problems.slice(0, 5).join('\n') : '') + '\n\nNothing has been posted. You copy, edit and post each reply yourself.';
}

function connectAi() {
  var ui = SpreadsheetApp.getUi();
  var st = settings_();
  if (!AI_PROVIDERS[st.provider]) { ui.alert('First pick Claude, ChatGPT or Gemini in Settings > AI service.'); return; }
  var p = AI_PROVIDERS[st.provider];
  var r = ui.prompt('Connect ' + st.provider, 'Paste your ' + st.provider + ' API key (' + p.keyHint + '). Make one at ' + p.keyUrl + '. It is stored in this script\'s private properties, not in the sheet.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK || !r.getResponseText().trim()) return;
  var key = r.getResponseText().trim();
  var test = aiDraft_(st.provider, st.model, key, buildPrompt({ text: 'Lovely place, will be back!', stars: 5 }, st, '', []));
  if (test.error) { ui.alert('That key didn\'t work: ' + test.error); return; }
  PropertiesService.getScriptProperties().setProperty('AI_KEY', key);
  ui.alert('Connected to ' + st.provider + '. A test reply came back:\n\n' + test.text);
}

/** Pulls review notification emails from the Gmail label in Settings. Each email is read once. */
function importFromGmail() {
  var st = settings_();
  var label = GmailApp.getUserLabelByName(String(st.label || 'Reviews'));
  if (!label) { SpreadsheetApp.getUi().alert('No Gmail label called "' + st.label + '". In Gmail, make that label and a filter that puts review emails (from Google, Yelp, Tripadvisor…) under it.'); return; }
  var props = PropertiesService.getScriptProperties();
  var seen = JSON.parse(props.getProperty('GMAIL_SEEN') || '{}');
  var r = sheet_('Reviews');
  var added = 0;
  label.getThreads(0, 50).forEach(function (th) {
    th.getMessages().forEach(function (m) {
      if (seen[m.getId()]) return;
      var n = parseNotification({ from: m.getFrom(), subject: m.getSubject(), body: m.getPlainBody(), date: Utilities.formatDate(m.getDate(), SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'yyyy-MM-dd') });
      r.appendRow([n.date, n.source, n.reviewer, n.stars, n.text, 'New', '', '', '', 'Imported from email: check the name, stars and text.']);
      seen[m.getId()] = 1;
      added++;
    });
  });
  props.setProperty('GMAIL_SEEN', JSON.stringify(seen));
  SpreadsheetApp.getUi().alert(added + ' review email' + (added === 1 ? '' : 's') + ' added. Check each row (emails differ by site), then Draft replies.');
}

function sendWeeklyEmail() {
  var st = settings_();
  if (!String(st.email || '').trim()) return;
  var r = sheet_('Reviews');
  var rows = r.getLastRow() < 2 ? [] : r.getRange(2, 1, r.getLastRow() - 1, REVIEW_HEADERS.length).getValues();
  var mail = weeklyEmail(String(st.business || 'Your business'), rows, st.threshold, SpreadsheetApp.getActive().getUrl());
  if (!mail) return;
  MailApp.sendEmail({ to: String(st.email), subject: mail.subject, body: mail.text, htmlBody: mail.html, name: 'Review replies' });
}

function weeklyRun() {
  var st = settings_();
  if (st.provider !== 'None' && PropertiesService.getScriptProperties().getProperty('AI_KEY')) {
    try { draftAll_(); } catch (e) { console.warn(e.message); }
  }
  sendWeeklyEmail();
}

function loadSampleData() {
  setUp();
  var r = sheet_('Reviews');
  var rows = SAMPLE_REVIEWS.map(function (s) { return [s[0], s[1], s[2], s[3], s[4], 'New', '', '', '', '']; });
  r.getRange(r.getLastRow() + 1, 1, rows.length, REVIEW_HEADERS.length).setValues(rows);
  SpreadsheetApp.getUi().alert('Five made-up reviews added. Use Review replies > Draft replies for new reviews.');
}

function scheduleWeekly_() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'weeklyRun') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('weeklyRun').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(8).create();
}

function turnOff() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'weeklyRun') ScriptApp.deleteTrigger(t); });
  SpreadsheetApp.getUi().alert('The weekly email is off. Use Set up to turn it back on.');
}

function sheet_(name) {
  var ss = SpreadsheetApp.getActive();
  return ss.getSheetByName(name) || ss.insertSheet(name);
}
