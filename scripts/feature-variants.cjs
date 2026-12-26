const fs=require('fs');
const {chromium}=require('playwright');
global.window={};require('../extra.js');require('../mega.js');require('../data.js');
const ids=[...window.POKEMON,...window.MEGA,...window.EXTRA].flatMap(p=>[p.id,p.id+20000]);
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{
const page=await browser.newPage();
await page.goto(require('url').pathToFileURL(process.cwd()+'/site-match/dist/index.html').href);

await page.addScriptTag({path:require('path').resolve('offline-home.js')});const data=await page.evaluate(async(ids)=>{
 const rows={};
 for(let i=0;i<ids.length;i+=15){
 await Promise.all(ids.slice(i,i+15).map(async id=>{
 const img=new Image();img.src='data:image/webp;base64,'+offlinehome[id];await img.decode();rows[id]=describePhoto(img);
 if(!rows[id])throw Error('empty '+id);
 }));
 }return rows
},ids);
console.log(Object.keys(data).length);
fs.writeFileSync('site-match/dist/features.js','const VISUAL='+JSON.stringify(data)+';');
for(const folder of ['home','art']){
const offline={};
for(const id of ids)offline[id]=fs.readFileSync('site-match/dist/'+folder+'/'+id+'.webp').toString('base64');
fs.writeFileSync('offline-'+folder+'.js','window.offline'+folder+'='+JSON.stringify(offline));
}
}finally{await browser.close()}})()



