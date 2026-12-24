// Checks a content catalog before release and writes the credits file.
//   node check-catalog.mjs <content dir> [catalog.json] [CREDITS.md]
// Item: { id, kind, name, file, credit: { title, author, license, url } }. Exits 1 on any error.
import fs from 'node:fs';
import path from 'node:path';
const [dir, name = 'catalog.json', out] = process.argv.slice(2), items = [].concat(JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'))).flatMap((c) => c.items || c);
// Add a licence here only after reading it. NonCommercial, NoDerivatives, "editorial" and "personal use" do not belong in a published app.
const OK = /^(CC0|CC BY( \d\.\d)?|CC BY-SA( \d\.\d)?|MIT|Apache-2\.0|BSD|OFL|Public domain)/i, BAD = /\bNC\b|\bND\b|noncommercial|editorial|personal use|unknown/i, err = [], warn = [], ids = new Set();
let bytes = 0; const big = [];
for (const i of items) {
  if (!i.id || ids.has(i.id)) err.push(`missing or repeated id: ${i.id}`); ids.add(i.id);
  const f = i.file && path.join(dir, i.file);
  if (!f || !fs.existsSync(f)) err.push(`${i.id}: file not found: ${i.file}`); else { const s = fs.statSync(f).size; bytes += s; big.push([s, i.id]); if (s < 200) err.push(`${i.id}: ${s} bytes, probably a Git LFS pointer`); }
  const c = i.credit || {};
  if (!c.license) err.push(`${i.id}: no licence`); else if (BAD.test(c.license)) err.push(`${i.id}: licence not allowed: ${c.license}`); else if (!OK.test(c.license)) warn.push(`${i.id}: read this licence yourself: ${c.license}`);
  if (!c.author || !c.url) err.push(`${i.id}: credit needs an author and a url`);
}
if (out) { const seen = new Set(), L = ['# Credits', '']; for (const { credit: c } of items) { const l = `- ${c?.title}, by ${c?.author}. ${c?.license}. ${c?.url}`; if (c && !seen.has(l)) { seen.add(l); L.push(l); } } fs.writeFileSync(out, L.join('\n') + '\n'); }
const kinds = Object.entries(items.reduce((o, i) => ({ ...o, [i.kind]: (o[i.kind] || 0) + 1 }), {})).map(([k, n]) => `${k} ${n}`).join(', ');
console.log(`${items.length} items (${kinds}), ${(bytes / 1e6).toFixed(1)} MB`); console.log('largest:', big.sort((a, b) => b[0] - a[0]).slice(0, 5).map(([s, i]) => `${i} ${(s / 1e6).toFixed(1)} MB`).join(', '));
warn.forEach((w) => console.log('CHECK', w)); err.forEach((e) => console.log('ERROR', e)); process.exit(err.length ? 1 : 0);
