// Run with Node after installing @playwright/test and Chrome.
const {chromium}=require('@playwright/test');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({channel:process.env.MATCH_BROWSER||'chrome'});
 try{
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
  await page.goto(pathToFileURL(path.join(__dirname,'index.html')).href);
  const count=await page.evaluate(()=>{
   const user={...answers(),h:1.7,w:65,photo:VISUAL[25]};
   let total=0;
   for(const evolution of ['all','mega','gmax'])for(const tone of ['auto','normal','shiny']){
    const picks=matchForms({...user,evolution,tone});
    if(picks.length!==5||new Set(picks.map(r=>r.p.base||r.p.id)).size!==5||
       picks.some(r=>!Number.isFinite(r.sum)||(evolution!=='all'&&r.p.kind!==evolution)||
         (tone!=='auto'&&!!r.p.shiny!==(tone==='shiny'))))throw Error(evolution+' '+tone);
    total++;
   }
   return total;
  });
  assert.deepEqual(errors,[]);
  console.log(count+' offline combinations passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
