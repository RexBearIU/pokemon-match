const fs=require('fs'),rows=require('./forms.json');
const extra=[];
for(const p of rows){
 if(/starter|totem|power-construct|battle-bond|own-tempo|limited-build|swimming-build|low-power-mode|aquatic-mode/.test(p.key))continue;
 for(const id of [p.id,p.id+20000])for(const [a,b] of [['home','art'],['art','home']]){
  const dest=a+'/'+id+'.png';
  if(!fs.existsSync(dest))fs.copyFileSync(b+'/'+id+'.png',dest);
 }
 const region=/-(alola|galar|hisui|paldea)(-|$)/.test(p.key);
 p.kind=p.tag==='gmax'?'gmax':p.tag==='eternamax'?'eternamax':region?'region':p.tag==='primal'?'primal':'special';
 let label=({'rock-star':'搖滾','belle':'貴婦','pop-star':'偶像','phd':'博士','libre':'摔角','cosplay':'換裝'})[p.tag]||p.label;
 if(p.tag==='galar-zen')label='伽勒爾達摩模式';
 if(p.key.includes('-meteor'))label=['橙','黃','綠','淺藍','藍','紫'][['orange','yellow','green','blue','indigo','violet'].indexOf(p.key.split('-')[1])]+'色流星';
 if(p.kind==='gmax'){
  const sub=p.key.includes('single-strike')?'一擊流':p.key.includes('rapid-strike')?'連擊流':p.key.includes('amped')?'高調':p.key.includes('low-key')?'低調':'';
  p.n='超極巨化'+p.n+(sub?'（'+sub+'）':'');
 }else if(p.kind==='primal')p.n='原始'+p.n;
 else if(p.kind==='eternamax')p.n='無極巨化'+p.n;
 else if(label.includes(p.n))p.n=label;
 else p.n+='（'+label.replace('的樣子','')+'）';
 if(['gmax','eternamax'].includes(p.kind)){p.giant=true;p.w=null}
 delete p.title;delete p.label;delete p.tag;delete p.key;
 extra.push(p);
}
console.log(extra.length,extra.filter(p=>p.kind==='gmax').length);
fs.writeFileSync('extra.js','window.EXTRA='+JSON.stringify(extra)+';window.PARENTS='+JSON.stringify(Object.fromEntries(require('./parents.json')))+';');
