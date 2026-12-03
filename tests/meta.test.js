// Checks every Hoagie Work Force tool repo the same way: the one-file paste version is up to date and loads,
// the menu functions exist, and the Claude skill and ChatGPT instructions are in sync and within limits.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

test('the one-file paste version is up to date and defines the menu functions', () => {
  const { bundle, OUT } = require('../tools/bundle.js');
  assert.equal(fs.readFileSync(OUT, 'utf8'), bundle(), 'run npm run bundle');
  const ctx = { console };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(OUT, 'utf8'), ctx, { filename: path.basename(OUT) });
  for (const fn of ['onOpen'].concat(pkg.hwf.menu || [])) assert.equal(typeof ctx[fn], 'function', fn);
});

test('the Claude skill and ChatGPT instructions are in sync and within limits', () => {
  const ai = require('../tools/build_ai.js');
  const skill = fs.readFileSync(path.join(root, 'ai', 'claude', ai.name, 'SKILL.md'), 'utf8');
  assert.match(skill, /^---\nname: [a-z0-9-]{1,64}\ndescription: .{40,1024}\n---\n/, 'skill frontmatter');
  assert.equal(fs.readFileSync(path.join(root, 'ai', 'chatgpt', 'instructions.md'), 'utf8'), ai.gptInstructions(), 'run npm run build-ai');
  assert.ok(ai.gptInstructions().length < 8000, 'ChatGPT instructions are limited to 8,000 characters');
  assert.ok(fs.existsSync(path.join(root, 'dist', ai.name + '-claude-skill.zip')), 'run npm run build-ai');
  assert.ok(fs.existsSync(path.join(root, 'ai', 'README.md')), 'ai/README.md explains how to install the helpers');
});

test('README has the sections every tool needs', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  for (const h of ['The problem this fixes', 'What it does', 'Set it up', 'If something goes wrong', 'Questions people ask', 'Safety', 'Ask Claude or ChatGPT', 'done for you', 'License']) {
    assert.ok(readme.toLowerCase().includes(h.toLowerCase()), 'README section: ' + h);
  }
});

test('no two source files define the same top-level function (Apps Script shares one namespace)', () => {
  const seen = {};
  for (const f of pkg.hwf.bundle) {
    const src = fs.readFileSync(path.join(root, 'src', f), 'utf8');
    for (const m of src.matchAll(/^function (\w+)/gm)) {
      assert.ok(!seen[m[1]], 'function ' + m[1] + ' is defined in both ' + seen[m[1]] + ' and ' + f);
      seen[m[1]] = f;
    }
  }
});
