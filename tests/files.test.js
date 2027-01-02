const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), sw = read('sw.js');

test('CACHE in sw.js passt zur Version in app.js', () => {
  assert.equal(/const CACHE = 'daily-([\d.]+)'/.exec(sw)[1], /Version ([\d.]+)<\/p>/.exec(read('app.js'))[1]);
});
test('Alles, was die Seite lädt, liegt im Zwischenspeicher', () => {
  const files = [...sw.split('const FILES = [')[1].split(']')[0].matchAll(/'([^']+)'/g)].map(m => m[1]);
  for (const f of files) if (f !== './') assert.ok(fs.existsSync(path.join(__dirname, '..', f)), f);
  const used = [...read('index.html').matchAll(/(?:src|href)="([^"]+)"/g), ...read('style.css').matchAll(/url\(([^)]+)\)/g)].map(m => m[1]);
  for (const f of used) assert.ok(files.includes(f), f);
});

test('Tracker: eigener Zwischenspeicher, passend zur Version und vollständig', () => {
  const t = f => read('tracker/' + f), tsw = t('sw.js');
  assert.equal(/const CACHE = 'eingebaut-tracker-([\d.]+)'/.exec(tsw)[1], /const VERSION = '([\d.]+)'/.exec(t('app.js'))[1]);
  const files = [...tsw.split('const FILES = [')[1].split(']')[0].matchAll(/'([^']+)'/g)].map(m => m[1]);
  for (const f of files) if (f !== './') assert.ok(fs.existsSync(path.join(__dirname, '..', 'tracker', f)), f);
  const used = [...t('index.html').matchAll(/(?:src|href)="([^"#]+)"/g), ...t('style.css').matchAll(/url\(([^)]+)\)/g)].map(m => m[1]);
  for (const f of used) assert.ok(f.startsWith('../') ? fs.existsSync(path.join(__dirname, '..', 'tracker', f)) : files.includes(f), f);
});
