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
