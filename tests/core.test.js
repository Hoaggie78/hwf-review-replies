const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../src/Core.js');
const ai = require('../src/Ai.js');
const S = require('../src/Sample.js');

const SETTINGS = { business: 'Sample Café', type: 'café', signOff: 'Sam & the café crew', maxWords: 80 };

test('stars in the ways sites and people write them', () => {
  const p = core.parseStars;
  assert.equal(p('★★★★☆'), 4); assert.equal(p('4 stars'), 4); assert.equal(p('Rated 2 out of 5'), 2);
  assert.equal(p('3/5'), 3); assert.equal(p('5'), 5); assert.equal(p(1), 1); assert.equal(p('one-star review'), 1);
  assert.equal(p('4.0 stars'), 4); assert.equal(p(''), ''); assert.equal(p('great!'), ''); assert.equal(p(7), '');
});

test('"call the guest" for low reviews, at the threshold in Settings', () => {
  assert.equal(core.needsCall(3, 3), true);
  assert.equal(core.needsCall(4, 3), false);
  assert.equal(core.needsCall(2, ''), true, 'defaults to 3 stars');
  assert.equal(core.needsCall('', 3), false, 'unknown stars are not flagged');
});

test('the AI prompt has the business, rules, tone, examples and only the reviewer\'s first name', () => {
  const pr = core.buildPrompt({ source: 'Yelp', reviewer: 'Tom Baker', stars: 2, text: S.SAMPLE_REVIEWS[1][4] }, SETTINGS, S.SAMPLE_TONE, S.SAMPLE_EXAMPLES);
  assert.match(pr.system, /replies to online customer reviews for Sample Café \(café\)/);
  assert.match(pr.system, /Under 80 words/);
  assert.match(pr.system, /don't admit legal fault/);
  assert.match(pr.system, /Never invent facts/);
  assert.match(pr.system, /Sign off as: Sam & the café crew/);
  assert.match(pr.system, /We never offer free food/);
  assert.match(pr.system, /Reply 2: Sorry about the wait, Chris/);
  assert.match(pr.user, /^Review on Yelp from Tom \(2 stars\):/);
  assert.doesNotMatch(pr.user, /Baker/);
  assert.match(pr.user, /Waited 25 minutes/);
  assert.equal(pr.text, pr.system + '\n\n' + pr.user, 'the paste-in prompt is the same instructions');
});

test('a stars-only review still gets a sensible prompt', () => {
  const pr = core.buildPrompt({ reviewer: 'Lena', stars: 5, text: '' }, {}, '', []);
  assert.match(pr.user, /\(no written review\)/);
  assert.match(pr.system, /small local business/);
  assert.match(pr.system, /No sign-off name/);
});

test('tidying what an AI sends back', () => {
  assert.equal(core.tidyReply('"Thanks so much, Maya!"'), 'Thanks so much, Maya!');
  assert.equal(core.tidyReply("Here's a reply: Thanks, Tom."), 'Thanks, Tom.');
  assert.equal(core.tidyReply('```\nThanks!\n```'), 'Thanks!');
  assert.equal(core.tidyReply('x'.repeat(2000)).length, 1500);
});

test('request shapes for Claude, ChatGPT and Gemini', () => {
  const pr = { system: 'SYS', user: 'USER' };
  const c = ai.aiRequest('Claude', '', 'sk-ant-x', pr);
  assert.equal(c.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(c.headers['x-api-key'], 'sk-ant-x');
  assert.equal(c.headers['anthropic-version'], '2026-10-21');
  assert.equal(c.payload.model, 'claude-opus-5-5');
  assert.equal(c.payload.system, 'SYS');
  assert.deepEqual(c.payload.messages, [{ role: 'user', content: 'USER' }]);
  assert.equal(c.payload.temperature, undefined, 'no sampling parameters');
  assert.equal(c.payload.thinking, undefined, 'thinking is always on for this model; never disable it');
  const o = ai.aiRequest('ChatGPT', 'my-model', 'sk-x', pr);
  assert.equal(o.headers.Authorization, 'Bearer sk-x');
  assert.equal(o.payload.model, 'my-model');
  assert.deepEqual(o.payload.messages.map((m) => m.role), ['system', 'user']);
  const g = ai.aiRequest('Gemini', '', 'AIza', pr);
  assert.match(g.url, /models\/gemini-2\.5-flash:generateContent$/);
  assert.equal(g.headers['x-goog-api-key'], 'AIza');
  assert.equal(g.payload.systemInstruction.parts[0].text, 'SYS');
  assert.throws(() => ai.aiRequest('Clippy', '', 'k', pr), /Unknown AI service/);
});

test('reading replies and errors from each service, in plain English', () => {
  const claude = JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '"Thanks, Maya!"' }] });
  assert.deepEqual(ai.aiResponse('Claude', 200, claude), { text: 'Thanks, Maya!' });
  assert.match(ai.aiResponse('Claude', 200, JSON.stringify({ stop_reason: 'refusal', content: [] })).error, /declined/);
  assert.deepEqual(ai.aiResponse('ChatGPT', 200, JSON.stringify({ choices: [{ message: { content: 'Thanks, Tom.' } }] })), { text: 'Thanks, Tom.' });
  assert.deepEqual(ai.aiResponse('Gemini', 200, JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Thanks, ' }, { text: 'Priya.' }] } }] })), { text: 'Thanks, Priya.' });
  assert.match(ai.aiResponse('Claude', 401, '{"error":{"type":"authentication_error"}}').error, /refused the key/);
  assert.match(ai.aiResponse('ChatGPT', 429, '{}').error, /slow down or add credit/);
  assert.match(ai.aiResponse('Claude', 529, '{"error":{"type":"overloaded_error"}}').error, /busy/);
  assert.match(ai.aiResponse('Gemini', 404, '{"error":{"message":"models/x is not found"}}').error, /Clear the Model cell/);
  assert.match(ai.aiResponse('ChatGPT', 200, '{"choices":[]}').error, /empty reply/);
});

test('reading a review notification email (best effort, nothing lost)', () => {
  const n = core.parseNotification({
    from: 'Google Business Profile <businessprofile-noreply@google.com>',
    subject: 'Maya R. left a 5-star review for Sample Café',
    body: 'Maya R. left a review\n★★★★★\n"Best clam chowder on the coast. The sourdough bowl was perfect."\nReply to this review',
    date: '2026-12-03',
  });
  assert.deepEqual(n, { date: '2026-12-03', source: 'Google', reviewer: 'Maya R.', stars: 5, text: 'Best clam chowder on the coast. The sourdough bowl was perfect.' });
  const y = core.parseNotification({ from: 'no-reply@yelp.com', subject: 'You have a new review', body: 'Someone reviewed your business. Read it on Yelp.' });
  assert.equal(y.source, 'Yelp');
  assert.equal(y.stars, '');
  assert.equal(y.text, 'Someone reviewed your business. Read it on Yelp.');
});

test('weekly email: waiting reviews, worst first, flagged, drafts shown, safe HTML', () => {
  const rows = S.SAMPLE_REVIEWS.map((r) => [r[0], r[1], r[2], r[3], r[4], 'New', '', '', '', '']);
  rows[0][core.COL.status] = 'Replied';
  rows[1][core.COL.draft] = 'Sorry about the wait, Tom. <b>Email us</b>.';
  rows[1][core.COL.status] = 'Drafted';
  const mail = core.weeklyEmail('Sample Café', rows, 3, 'https://docs.google.com/x');
  assert.equal(mail.subject, 'Sample Café: 4 reviews to answer (2 to call about)');
  const order = mail.text.split('\n').filter((l) => /^★/.test(l));
  assert.match(order[0], /^★☆☆☆☆ Tripadvisor · Dave K\. · CALL THE GUEST/);
  assert.match(order[1], /^★★☆☆☆ Yelp · Tom B\./);
  assert.match(mail.text, /Draft: Sorry about the wait, Tom/);
  assert.match(mail.html, /&lt;b&gt;Email us&lt;\/b&gt;/);
  assert.doesNotMatch(mail.html, /<b>Email us<\/b>/);
  assert.equal(core.weeklyEmail('X', rows.map((r) => { r[core.COL.status] = 'Replied'; return r; }), 3), null);
});
