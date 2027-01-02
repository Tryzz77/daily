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

test('Auch das Stylesheet der Habits liegt im Zwischenspeicher', () => {
  const css = /href="([^"]+)"/.exec(read('habits/app.js').split('const SHELL')[1])[1]; assert.ok(sw.includes(`'${css}'`)); assert.ok(fs.existsSync(path.join(__dirname, '..', css)));
  assert.ok(!/url\(/.test(read(css)));
});
