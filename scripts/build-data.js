// 從 PokeAPI 的公開 CSV 產生 ../data.js（只含數值與分類，不含圖片）
// 用法：node pokemon-match/scripts/build-data.js
const fs = require('fs'), path = require('path');
const BASE = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/';
function parse(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift();
  return rows.filter(r => r.length === head.length).map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}
async function get(name) {
  const r = await fetch(BASE + name + '.csv');
  if (!r.ok) throw new Error(name + ' HTTP ' + r.status);
  return parse(await r.text());
}
(async () => {
  const [mons, species, names, types, stats] = await Promise.all(
    ['pokemon', 'pokemon_species', 'pokemon_species_names', 'pokemon_types', 'pokemon_stats'].map(get));
  const byMon = new Map(mons.filter(m => m.is_default === '1').map(m => [m.species_id, m]));
  const zh = new Map(names.filter(n => n.local_language_id === '4').map(n => [n.pokemon_species_id, n]));
  const en = new Map(names.filter(n => n.local_language_id === '9').map(n => [n.pokemon_species_id, n]));
  const group = (rows, fn) => { const m = new Map(); for (const r of rows) { if (!m.has(r.pokemon_id)) m.set(r.pokemon_id, []); m.get(r.pokemon_id).push(fn(r)); } return m; };
  const T = group(types.sort((a, b) => a.slot - b.slot), r => +r.type_id);
  const S = group(stats.sort((a, b) => a.stat_id - b.stat_id), r => +r.base_stat);
  const miss = { zh: [], shape: [], color: [], types: [], stats: [], size: [] };
  const out = species.map(s => {
    const m = byMon.get(s.id), z = zh.get(s.id), e = en.get(s.id);
    const o = { id: +s.id, n: z?.name || e?.name || s.identifier, g: z?.genus || '',
      h: +m.height / 10, w: +m.weight / 10, t: T.get(m.id) || [], c: +s.color_id, s: +s.shape_id, s6: (S.get(m.id) || []).slice(0, 6),
      gen: +s.generation_id, r: s.is_mythical === '1' ? 2 : s.is_legendary === '1' ? 1 : 0 };
    if (!z) miss.zh.push(o.id); if (!o.s) miss.shape.push(o.id); if (!o.c) miss.color.push(o.id);
    if (!o.t.length) miss.types.push(o.id); if (o.s6.length !== 6) miss.stats.push(o.id); if (!(o.h > 0 && o.w > 0)) miss.size.push(o.id);
    return o;
  }).sort((a, b) => a.id - b.id);
  fs.writeFileSync(path.join(__dirname, '..', 'data.js'), 'window.POKEMON=[\n' + out.map(o => JSON.stringify(o)).join(',\n') + '\n];\n');
  console.log('共', out.length, '隻；缺漏', Object.fromEntries(Object.entries(miss).map(([k, v]) => [k, v.length + ':' + v.slice(0, 8)])));
})().catch(e => { console.error(e); process.exit(1); });
