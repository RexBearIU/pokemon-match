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
  const data=await page.evaluate(async()=>{
    const rows={},ids=pairs.flat().map(p=>p.id);
    for(let start=0;start<ids.length;start+=12){
      await Promise.all(ids.slice(start,start+12).map(async id=>{
        const img=new Image();img.src='home/'+id+'.webp';await img.decode();
        const f=describePhoto(img);
        if(!f||f.length!==62||!f.every(Number.isFinite))throw Error('Invalid feature set '+id);
        rows[id]=f;
      }));
    }
    if(Object.keys(rows).length!==ids.length)throw Error('Repeated form IDs');
    return rows;
  });
  console.log(Object.keys(data).length+' reference images');
  fs.writeFileSync(path.join(root,'features.js'),'const VISUAL='+JSON.stringify(data)+';');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
