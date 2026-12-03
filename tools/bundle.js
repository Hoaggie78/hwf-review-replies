// Builds dist/<Name>.gs: every file in src/ (in the order package.json "hwf.bundle" lists) joined into one
// file, so setting it up by hand means pasting ONE file into Extensions > Apps Script.
// Run: npm run bundle (the tests check it's up to date).
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const ORDER = pkg.hwf.bundle;
const OUT = path.join(root, 'dist', pkg.hwf.gsName);

function bundle() {
  const head = [
    '/**',
    ' * @OnlyCurrentDoc',
    ' * ' + pkg.hwf.title + ' ' + pkg.version + ': a free Hoagie Work Force tool. https://github.com/Hoaggie78/' + pkg.name,
    ' * Paste this whole file into Extensions > Apps Script (replacing what is there), save, then reload the sheet.',
    ' * Generated from src/ by tools/bundle.js. Edit src/, not this file.',
    ' */',
    '',
  ].join('\n');
  return head + ORDER.map((f) => '// ===== ' + f + ' =====\n' + fs.readFileSync(path.join(root, 'src', f), 'utf8')).join('\n');
}

if (require.main === module) {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, bundle());
  console.log('wrote ' + path.relative(process.cwd(), OUT));
}
module.exports = { bundle, ORDER, OUT };
