const fs = require('node:fs');
const path = require('node:path');
global.window = {};
require('../data.js');
const dir = path.join(__dirname, '..', 'art');
fs.mkdirSync(dir, {recursive:true});
const pending = window.POKEMON.slice();
let count = 0;
async function worker(){
  while (pending.length) {
    const {id} = pending.shift();
    const file = path.join(dir, id+'.png');
    if(fs.existsSync(file)) continue;
    for(let attempt=1;attempt<=4;attempt++){
      try {
        const res = await fetch('https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/'+id+'.png',{signal:AbortSignal.timeout(25000)});
        if(!res.ok) throw Error(String(res.status));
        const bytes = Buffer.from(await res.arrayBuffer());
        if(bytes.toString('hex',0,8)!=='89504e470d0a1a0a'||bytes.toString('ascii',bytes.length-8,bytes.length-4)!=='IEND') throw Error('PNG 不完整');
        fs.writeFileSync(file,bytes);
        if(++count%100===0) console.log(count);
        break;
      } catch(e) {
        if(attempt===4){console.error(id,e.message);process.exitCode=1}
        else await new Promise(resolve=>setTimeout(resolve,attempt*1500));
      }
    }
  }
}
Promise.all(Array.from({length:8},worker));
