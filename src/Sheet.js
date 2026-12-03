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
