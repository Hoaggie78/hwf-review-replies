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
