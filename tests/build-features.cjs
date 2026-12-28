// Run with Node from the public repository after npm ci in tests.
const fs=require('node:fs'),path=require('node:path');

const {chromium}=require('@playwright/test');
const root=path.resolve(__dirname,process.env.MATCH_ROOT||'..');
(async()=>{
 const browser=await chromium.launch({channel:process.env.MATCH_BROWSER||'chrome'});
 try{
  const page=await browser.newPage();
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!=='http://localhost')return route.abort();
    return route.fulfill({path:path.join(root,url.pathname)});
  });
  await page.goto('http://localhost/index.html');
  const {data,motifs}=await page.evaluate(async()=>{
    const tables={MOTIFS:{},ORNAMENTS:{},SHAFTS:{}};
    const rows={},ids=pairs.flat().map(p=>p.id);
    for(let start=0;start<ids.length;start+=12){
      await Promise.all(ids.slice(start,start+12).map(async id=>{
        const img=new Image();img.src='home/'+id+'.webp';await img.decode();
        const f=describePhoto(img);
        if(!f||f.length!==344||!f.every(Number.isFinite))throw Error('Invalid feature set '+id);
        rows[id]=f;
        tables.MOTIFS[id]=motifSignature(img);
        tables.ORNAMENTS[id]=ornamentMap(img);
        tables.SHAFTS[id]=catalogueShafts(img);
      }));
    }
    if(Object.keys(rows).length!==ids.length)throw Error('Repeated form IDs');
    return {data:rows,motifs:tables};
  });
  console.log(Object.keys(data).length+' reference images');
  // One byte per normalized measurement.
  const rows=Object.entries(data), bytes=Buffer.alloc(rows.length*346);
  let at=0;
  for(const [id,f] of rows){
    bytes.writeUInt16LE(+id,at);at+=2;
    for(let i=0;i<344;i++)bytes[at++]=Math.round(255*f[i]);
  }
  // Separate alphabets for colour, occupancy, continuous values and pair IDs.
  const group=i=>i<2?0:i<17||i>=144&&i<174?1:i>=64&&i<144||i>=183&&i<215?2:
      i>=238&&i<250?6:i>=250&&i<282?7:i>=220&&i<238?5:i>=341||i>=282&&i<294?3:i>=298&&i<331&&[5,7,9].includes((i-298)%11)?4:0;
  const groups=Array.from({length:346},(_,i)=>group(i));
  const trees=[],codes=[],roots=[];
  for(let g=0;g<8;g++){
    const freq=Array(256).fill(0);
    for(let i=0;i<bytes.length;i++)if(groups[i%346]===g)freq[bytes[i]]++;
    const queue=freq.map((n,i)=>({n,i})).filter(v=>v.n);
    codes[g]=[];
    while(queue.length>1){
      queue.sort((a,b)=>b.n-a.n);
      const a=queue.pop(),b=queue.pop();
      queue.push({n:a.n+b.n,i:256+trees.length/2});
      trees.push(a.i,b.i);
    }
    function visit(i,path){
      if(i<256){codes[g][i]=path;return}
      visit(trees[(i-256)*2],path+'0');visit(trees[(i-256)*2+1],path+'1');
    }
    roots.push(queue[0].i);visit(queue[0].i,'');
  }
  const encoded=Buffer.alloc(bytes.length*4);
  let pos=0;
  for(let i=0;i<bytes.length;i++)for(const bit of codes[groups[i%346]][bytes[i]]){
    if(bit==='1')encoded[pos>>3]|=1<<(pos&7);
    pos++;
  }
  const script=`const VISUAL=(()=>{const b=atob('${encoded.subarray(0,Math.ceil(pos/8)).toString('base64')}'),tree=[${trees}],root=[${roots}],group=[${groups}],out={};
let k=0;
function next(j){let i=root[group[j]];while(i>=256){i=tree[(i-256)*2+((b.charCodeAt(k>>3)>>(k&7))&1)];k++}return i}
for(let n=0;n<${rows.length};n++){const id=next(0)+256*next(1),row=[];for(let i=2;i<346;i++)row.push(next(i)/255);out[id]=row}
return out})();`;
  const restored=require('node:vm').runInNewContext(script+';VISUAL',{atob});
  for(const [id,f] of rows)if(f.some((v,i)=>Math.abs(v-restored[id][i])>.002))throw Error('Encoding drift '+id);
  const source=Object.entries(motifs).map(([key,table])=>'const '+key+'='+JSON.stringify(table)+';\n').join('');
  for(const [name,value] of [['features.js',script],['motifs.js',source]]){
    const file=path.join(root,name);
    if(process.argv.includes('--check')){
      if(fs.readFileSync(file,'utf8').replaceAll('\r\n','\n')!==value.replaceAll('\r\n','\n')){
        console.error('Generated data differs:',name);process.exitCode=1;
      }
    }else fs.writeFileSync(file,value);
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
