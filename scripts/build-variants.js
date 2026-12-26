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

global.window={};require('../data.js');
(async()=>{
const [mons,stats,types]=await Promise.all(['pokemon','pokemon_stats','pokemon_types'].map(get));
const forms=mons.filter(m=>/-mega($|-)/.test(m.identifier)).map(m=>{
const base=window.POKEMON[+m.species_id-1];
const suffix=m.identifier.match(/-mega-([xyz])$/)?.[1].toUpperCase()||Object.entries({'-female-':'♀','-male-':'♂','-original-':'（原色）','-curly-':'（上弓）','-droopy-':'（下垂）','-stretchy-':'（平挺）'}).find(([k])=>m.identifier.includes(k))?.[1]||'';
return {...base,id:+m.id,base:base.id,n:'超級'+base.n+suffix,h:m.height/10,w:m.weight/10,t:types.filter(t=>t.pokemon_id===m.id).sort((a,b)=>a.slot-b.slot).map(t=>+t.type_id),s6:stats.filter(s=>s.pokemon_id===m.id).sort((a,b)=>a.stat_id-b.stat_id).map(s=>+s.base_stat).slice(0,6)}
});
console.log(forms.length,forms.filter(p=>!p.h||!p.w||!p.t.length||p.s6.length!==6));
fs.writeFileSync('mega.js','window.MEGA='+JSON.stringify(forms)+';');
const pending=[];
for(const p of [...window.POKEMON,...forms])for(const shiny of [false,true])for(const style of ['home','art']){
 if(!p.base&&!shiny)continue;
 const key=p.id+(shiny?20000:0),file=style+'/'+key+'.png';
 if(fs.existsSync(file))continue;
 const src='https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/'+(style==='art'?'official-artwork':'home')+'/'+(shiny?'shiny/':'')+p.id+'.png';
 pending.push({src,file});
}
async function worker(){
while(pending.length){
const {src,file}=pending.shift();
for(let i=0;i<3;i++){
try{
const r=await fetch(src,{signal:AbortSignal.timeout(20000)});
if(!r.ok)throw Error(r.status);
const bytes=Buffer.from(await r.arrayBuffer());if(bytes.toString('ascii',bytes.length-8,bytes.length-4)!=='IEND')throw Error('png');
fs.writeFileSync(file,bytes);break;
}catch(e){if(i===2)console.log(file,e.message);else await new Promise(r=>setTimeout(r,800))}
}
}
}
await Promise.all(Array.from({length:10},worker));
})();
