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
