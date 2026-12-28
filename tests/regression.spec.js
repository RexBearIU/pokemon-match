const { test:base, expect }=require('@playwright/test');
const path=require('node:path');
const test=base.extend({
  app:async({page},use)=>{
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)});
    await page.addInitScript(()=>{
      window.shares=0;
      Object.defineProperty(navigator,'share',{value:async()=>window.shares++});
      Object.defineProperty(navigator,'canShare',{value:()=>true});
    });
    await page.goto('/');
    await page.locator('#mystery').waitFor();
    await use(page);
    expect(errors).toEqual([]);
  }
});
const fill=async(p,prefix='')=>{
  await p.fill('#'+prefix+'h',prefix?'155':'170');
  await p.fill('#'+prefix+'w',prefix?'47':'65');
};
const submit=async p=>{await p.click('.go');await expect(p.locator('.profile .portrait')).toBeVisible()};
const rootDir=path.resolve(__dirname,process.env.MATCH_ROOT||"..");
const artwork=path.resolve(rootDir,'app-512.png');
async function photo(p,prefix=''){
  await p.setInputFiles('#'+prefix+'photo',artwork);
  await p.uncheck('#'+prefix+'personOnly');
  await expect(p.locator('#'+prefix+'palette')).toContainText('60%');
}
async function fits(p){
  expect(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
}
test('invalid form, preview and reset do not create history',async({app:p})=>{
  await p.fill('#h','29');await p.click('.go');
  await expect(p.locator('#err')).toContainText('身高');
  await fill(p);await expect(p.locator('#mystery p')).toContainText('揭曉');
  expect(await p.evaluate(()=>localStorage.getItem('pm-log'))).toBeNull();
  await submit(p);await p.click('#homeLink');
  await expect(p.locator('#h')).toHaveValue('');
  await expect(p.locator('.profile')).toHaveCount(0);
  expect(await p.evaluate(()=>JSON.parse(localStorage['pm-log']))).toHaveLength(1);
});
test('weights, extremes and species uniqueness across modes',async({app:p})=>{
  const report=await p.evaluate(()=>{
    const issues=[],u=answers();
    Object.assign(u,{h:1.68,w:62});
    const capacity=()=>score(D[0],u).parts.map(x=>x[2]);
    const weights=[capacity()];u.photo=VISUAL[25];weights.push(capacity());
    for(const key of ['p','c',...Object.keys(LIFE)])u[key]='0';
    weights.push(capacity());
    for(const [h,w] of [[.3,2],[1.68,62],[2.72,650]])for(const evolution of ['all','base','mega'])for(const tone of ['normal','shiny']){
      const top=matchForms({...u,h,w,evolution,tone});
      if(top.length!==5||new Set(top.map(r=>r.p.base||r.p.id)).size!==5||
        top.some(r=>!(r.v>=0&&r.v<=1)||!!r.p.shiny!==(tone==='shiny')||
          evolution==='mega'&&r.p.kind!=='mega'))issues.push({h,w,evolution,tone});
    }
    return {weights,issues};
  });
  expect(report).toEqual({weights:[[100],[80,20],[60,15,15,10]],issues:[]});
});
for(const width of [320,390,900,901,1280]){
  test('independent trainers and stable navigation '+width,async({app:p})=>{
    await p.setViewportSize({width,height:780});await p.click('#together');
    await expect(p.locator('.trainerCard:visible')).toHaveCount(2);
    const [a,b]=await p.locator('.trainerCard').evaluateAll(cards=>cards.map(c=>{
      const r=c.getBoundingClientRect();
      return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,field:c.querySelector('input[type=number]').getBoundingClientRect().y};
    }));
    if(width>900){expect(a.right).toBeLessThan(b.x);expect(Math.abs(a.field-b.field)).toBeLessThan(2)}
    else expect(a.bottom).toBeLessThan(b.y);
    await fill(p);await fill(p,'b');
    await p.locator('#partner summary').click();
    await expect(p.locator('#tone')).not.toBeVisible();
    await p.selectOption('#btone','shiny');await p.selectOption('#bevolution','mega');
    await expect(p.locator('#evolution')).toHaveValue('all');await fits(p);
    await submit(p);
    expect(await p.evaluate(()=>!!duo.p.shiny&&duo.p.kind==='mega')).toBe(true);
    const member=p.locator('.member').nth(1);
    await member.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
    const before=await member.boundingBox();
    await member.click();await expect(member).toHaveAttribute('aria-pressed','true');
    await expect(p.locator('.profile h2')).toContainText('第二位');
    await expect(p.locator('.ranking h2')).toContainText('第二位');
    await expect(member).toBeFocused();
    expect(Math.abs((await member.boundingBox()).y-before.y)).toBeLessThan(4);
    await fits(p);
  });
}
test('direct partner does not require a second height or photo',async({app:p})=>{
  await p.click('#together');await fill(p);await p.locator('.partnerMode button').last().click();
  await p.click('.go');await expect(p.locator('#err')).toContainText('選擇');
  await p.fill('#partnerSearch','025');await p.locator('.pickOption').first().click();
  await submit(p);await expect(p.locator('.chosenMember')).toContainText('皮卡丘');
  await expect(p.locator('.partners b')).toHaveText(/^\d{1,3}%$/);
});
test('preview first, real PNG dimensions, no automatic sharing',async({app:p})=>{
  await fill(p);await submit(p);await p.click('.quickShare');
  for(const h of [1080,1350,1920]){
    await p.selectOption('#ratio',String(h));
    await expect.poll(()=>p.locator('.shareDialog img').first().evaluate(e=>[e.naturalWidth,e.naturalHeight])).toEqual([1080,h]);
  }
  expect(await p.evaluate(()=>window.shares)).toBe(0);
  await p.click('.closePreview');await expect(p.locator('dialog[open]')).toHaveCount(0);
});
test('solo avatar during reveal and result, no overlap, no permanent animation',async({app:p})=>{
  await p.emulateMedia({reducedMotion:'no-preference'});
  await fill(p);await photo(p);await p.click('.go');
  await expect(p.locator('.openingFaces canvas')).toBeVisible();await p.click('.skipOpen');
  const face=p.locator('.profile .resultFace');
  await expect(face).toBeVisible();
  expect((await face.boundingBox()).y+(await face.boundingBox()).height).toBeLessThanOrEqual((await p.locator('.name').first().boundingBox()).y);
  expect(await p.evaluate(()=>document.getAnimations().filter(a=>a.effect.getTiming().iterations===Infinity).length)).toBe(0);
});
test('photo storage requires consent and unfavorite removes it',async({app:p})=>{
  const suspicious=[];
  p.on('request',r=>{if(/^https?:/.test(r.url())&&(r.method()!=='GET'||new URL(r.url()).origin!==new URL(p.url()).origin))suspicious.push(r.method())});
  await fill(p);await photo(p);await submit(p);
  const key=()=>p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('pm-photo-')).length);
  const star=p.locator('.resultBar .fav');
  p.once('dialog',d=>d.dismiss());await star.click();expect(await key()).toBe(0);await star.click();
  p.once('dialog',d=>d.accept());await star.click();expect(await key()).toBe(1);await star.click();expect(await key()).toBe(0);
  expect(suspicious).toEqual([]);
});
test('duo photos and privacy controls are independent',async({app:p})=>{
  await p.click('#together');await fill(p);await fill(p,'b');await photo(p);await photo(p,'b');
  await p.uncheck('#bshowPhoto');await submit(p);
  await expect(p.locator('.pairFace')).toHaveCount(2);await p.click('.quickShare');
  await expect(p.locator('.shareDialog img')).toBeVisible();
  await expect(p.locator('#shareAvatar')).toBeChecked();await expect(p.locator('#shareAvatar2')).not.toBeChecked();
});
test('synthetic mask rejects background and isolates the closest subject',async({app:p})=>{
  const data=await p.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=320;
    const ctx=canvas.getContext('2d');ctx.fillStyle='red';ctx.fillRect(90,70,100,230);
    ctx.fillStyle='lime';ctx.fillRect(190,70,100,230);
    centeredRegion(ctx,[{x:.47,y:.37,r:.1},{x:.78,y:.37,r:.1}],[0,0,320,320]);
    return [ctx.getImageData(148,125,1,1).data[3],ctx.getImageData(250,125,1,1).data[3]];
  });
  expect(data).toEqual([255,0]);
});
test('paste and drop target only the requested trainer, crop leaves analysis unchanged',async({app:p})=>{
  await p.click('#together');
  await p.evaluate(async()=>{
    const blob=await (await fetch('app-512.png')).blob();
    const dt=new DataTransfer();
    dt.items.add(new File([blob],'fixture.png',{type:'image/png'}));
    document.querySelector('#bh').dispatchEvent(new ClipboardEvent('paste',{bubbles:true,clipboardData:dt}));
  });
  await expect(p.locator('#bavatar')).toBeVisible();await expect(p.locator('#avatar')).not.toBeVisible();
  await p.evaluate(async()=>{
    const dt=new DataTransfer();
    dt.items.add(new File([await (await fetch('app-180.png')).blob()],'fixture2.png',{type:'image/png'}));
    document.querySelector('.identity').dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:dt}));
  });
  await expect(p.locator('#avatar')).toBeVisible();
  await p.uncheck('#personOnly');await p.uncheck('#bpersonOnly');
  await p.evaluate(()=>{
    const fn=describePhoto;window.reads=0;window.previousFeatures=identity.features;
    describePhoto=(...args)=>{window.reads++;return fn(...args)};
    const z=document.querySelector('#zoom');
    for(let i=0;i<50;i++){z.value=1+i*.05;z.dispatchEvent(new Event('input',{bubbles:true}))}
  });
  await p.dispatchEvent('#zoom','change');
  expect(await p.evaluate(()=>reads===0&&previousFeatures===identity.features&&!!previousFeatures)).toBe(true);
  const crop=()=>p.evaluate(()=>document.querySelector('#avatar').toDataURL());
  const old=await crop(),r=await p.locator('#avatar').boundingBox();
  await p.mouse.move(r.x+24,r.y+24);await p.mouse.down();await p.mouse.move(r.x+45,r.y+39,{steps:4});await p.mouse.up();
  expect(await crop()!==old).toBe(true);
  await p.click('#homeLink');await expect(p.locator('#bavatar')).not.toBeVisible();
  expect(await p.evaluate(()=>!identity.avatar&&!partnerIdentity.avatar)).toBe(true);
});
test('real segmenter excludes non-person fixture, full crop is opt-in',async({app:p})=>{
  await p.setInputFiles('#photo',artwork);
  await expect(p.locator('#palette')).toContainText('未能確認人物',{timeout:16000});
  expect(await p.evaluate(()=>identity.features)).toBeNull();
  await p.uncheck('#personOnly');await expect(p.locator('#palette')).toContainText('60%');
});
test('result editing, theme, ranking, history and catalog transitions',async({app:p})=>{
  await fill(p);await submit(p);
  await p.click('#night');await p.locator('.analysisFold summary').first().click();
  await p.locator('#rest button').nth(2).click();
  await expect(p.locator('#rest button').nth(2)).toHaveAttribute('aria-pressed','true');
  await expect(p.locator('.analysisFold')).toHaveJSProperty('open',true);
  await p.click('#editMatch');await expect(p.locator('#mystery')).toBeVisible();
  await expect(p.locator('#h')).toHaveValue('170');
  await p.click('#editMatch');await expect(p.locator('.profile')).toBeVisible();
  await p.click('#dex');await p.fill('#q','025');await expect(p.locator('#tb')).toContainText('皮卡丘');
  await p.click('#journal');await expect(p.locator('#shelf')).toBeVisible();
  await p.click('#quiz');await expect(p.locator('.profile')).toBeVisible();
  await p.click('.retryMatch');await expect(p.locator('#h')).toHaveValue('');
});
test('local-only portrait check with actual MediaPipe and contrasting backgrounds',async({app:p})=>{
  test.skip(!process.env.MATCH_PORTRAIT,'Provide a local test portrait to opt in');
  if(process.env.MATCH_URL)throw new Error('Portrait fixtures require the local test server');
  await p.setInputFiles('#photo',path.resolve(process.env.MATCH_PORTRAIT));
  await expect(p.locator('#palette')).toContainText('照片基準 60%',{timeout:16000});
  const result=await p.evaluate(async()=>{
    const original=identity.original;
    const measure=async(color)=>{
      const c=document.createElement('canvas');c.width=820;c.height=640;
      const ctx=c.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,820,640);
      ctx.drawImage(original,154,0,512,640);
      const mask=await isolatePerson(c);
      if(!mask)return null;
      const {data}=mask.getContext('2d').getImageData(0,0,mask.width,mask.height);
      let outside=0,total=0;
      for(let i=0;i<data.length/4;i++)if(data[i*4+3]){
        total++;const x=(i%mask.width)/mask.width;
        if(x<.18||x>.82)outside++;
      }
      return {spill:outside/total,coverage:total/(data.length/4)};
    };
    return {hair:!!identity.features.hair,clothes:!!identity.features.clothes,
      results:[await measure('#ff0099'),await measure('#00ff88')]};
  });
  expect(result.hair&&result.clothes).toBe(true);
  for(const r of result.results){expect(r).not.toBeNull();expect(r.coverage).toBeGreaterThan(.05);expect(r.spill).toBeLessThan(.04)}
});
test('every selectable form has data and both local artwork styles',async({app:p})=>{
  const fs=require('node:fs');
  const root=path.resolve(__dirname,process.env.MATCH_ROOT || '..');
  const rows=await p.evaluate(()=>pairs.flat().map(m=>[m.id,!!VISUAL[m.id]]));
  const missing=rows.filter(([id,data])=>!data||['art','home'].some(dir=>!fs.existsSync(path.join(root,dir,id+'.webp'))));
  expect(rows.length).toBeGreaterThan(2000);
  expect(missing.slice(0,10)).toEqual([]);
});
test('dual reveal, member change, stored choices and reset',async({app:p})=>{
  await p.click('#together');await fill(p);await fill(p,'b');
  await p.click('#partner summary');await p.selectOption('#btone','shiny');
  await photo(p);await photo(p,'b');
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.click('.go');
  await expect(p.locator('.openingFaces canvas')).toHaveCount(2);
  await p.keyboard.press('Escape');
  await expect(p.locator('.member')).toHaveCount(2);
  await p.locator('.member').last().click();await p.locator('#rest button').nth(1).click();
  const name=await p.locator('.profile .name').textContent();
  await p.locator('.member').first().click();await p.locator('.member').last().click();
  await expect(p.locator('.profile .name')).toHaveText(name);
  await p.click('#homeLink');await p.click('#together');
  await expect(p.locator('#btone')).toHaveValue('auto');
  await expect(p.locator('#partner summary')).toBeVisible();
  await expect(p.locator('#partner details')).toHaveJSProperty('open',false);
});
test('privacy link, no popup on load and capped history',async({app:p})=>{
  const link=p.locator('.privacyCode');
  await expect(link.locator('..')).toHaveText(/^照片只在裝置上分析。/);
  await expect(link).toHaveAttribute('href','https://github.com/RexBearIU/pokemon-match');
  await expect(link).toHaveAttribute('rel',/noopener/);
  expect(p.context().pages()).toHaveLength(1);
  await fill(p);await submit(p);
  const records=await p.evaluate(()=>{
    for(let i=0;i<12;i++)recordMatch();
    return JSON.parse(localStorage.getItem('pm-log'));
  });
  expect(records).toHaveLength(10);
  expect(Object.keys(records[0]).sort()).toEqual(['id','score','time']);
});
test('segmentation excludes a held object while retaining uncertain hair edges',async({app:p})=>{
  const result=await p.evaluate(()=>{
    const c=document.createElement('canvas');c.width=c.height=100;
    const ctx=c.getContext('2d');ctx.fillRect(0,0,100,100);
    const fields=Array.from({length:6},()=>new Float32Array(10000));
    for(let i=0;i<10000;i++){
      const x=i%100;
      if(x===30){fields[1][i]=.49;fields[0][i]=.41;fields[2][i]=.1}
      else fields[x<30?0:x<60?1:x<75?4:5][i]=1;
    }
    const model={segment:()=>({confidenceMasks:fields.map(a=>({getAsFloat32Array:()=>a})),close(){}})};
    const mask=segmentFrame(model,c,ctx);
    return [10,30,40,70,80].map(x=>mask.getContext('2d').getImageData(x,50,1,1).data[3]);
  });
  expect(result).toEqual([0,255,255,255,0]);
});
test('small subject retry projects mask and hair back to a wide image',async({app:p})=>{
  const result=await p.evaluate(async()=>{
    let calls=0,closed=0;
    segmenter=Promise.resolve({segment(c){
      calls++;
      const n=c.width*c.height,fields=Array.from({length:6},()=>new Float32Array(n));
      for(let i=0;i<n;i++){
        const x=(i%c.width)/c.width,y=Math.floor(i/c.width)/c.height;
        const body=Math.abs(x-.5)<.15&&y>.3&&y<.8;
        fields[!body?0:calls===1||y>.5?4:1][i]=1;
      }
      return {confidenceMasks:fields.map(a=>({getAsFloat32Array:()=>a})),close(){closed++}};
    }});
    const img=document.createElement('canvas');img.width=640;img.height=400;
    img.getContext('2d').fillRect(0,0,640,400);
    const mask=await isolatePerson(img);
    const alpha=(c,x,y)=>c.getContext('2d').getImageData(x,y,1,1).data[3];
    return [calls,closed,mask.width,mask.height,alpha(mask,320,180),alpha(mask,250,180),
      alpha(mask.regions[0],320,180),alpha(mask.regions[1],320,235)];
  });
  expect(result).toEqual([2,2,640,400,255,0,255,255]);
});

test('style, outline and close-up weights use consistent reference dimensions',async({app:p})=>{
  const report=await p.evaluate(()=>{
    const c=document.createElement('canvas');c.width=c.height=64;
    const ctx=c.getContext('2d');
    ctx.fillStyle='#dddddd';ctx.fillRect(0,0,64,32);ctx.fillRect(16,32,32,32);
    const a=describePhoto(c);
    ctx.clearRect(0,0,64,64);ctx.fillRect(16,0,32,32);ctx.fillRect(0,32,64,32);
    const b=describePhoto(c);
    ctx.fillStyle='#111111';ctx.fillRect(0,32,64,32);
    const d=describePhoto(c);
    const weights=[a,{closeUp:true},{fullScene:true}].map(f=>photoWeights(f));
    return {
      valid:Object.values(VISUAL).every(f=>f.length===344&&f.every(Number.isFinite)),
      sums:weights.map(w=>w.reduce((a,b)=>a+b)),
      preset:weights[0].join(',')==='12,12,12,8,6,10'&&weights[1][4]<weights[0][4]&&weights[2][2]<weights[0][2],
      bands:a[18]===b[18]&&a[19]===b[19]&&a[47]>b[47]&&a[49]<b[49],
      contrast:styleAxes(d)[1]>styleAxes(b)[1]&&styleAxes(d)[0]<styleAxes(b)[0],
      identical:photoScore({id:25},VISUAL[25])
    };
  });
  expect(report.identical).toBeCloseTo(60,1);
  expect(report).toMatchObject({valid:true,sums:[60,60,60],preset:true,bands:true,contrast:true});
});

test('single reveal uses the avatar and full-frame analysis survives zoom',async({app:p})=>{
  await fill(p);await photo(p);
  const before=await p.evaluate(()=>JSON.stringify(identity.features));
  await p.evaluate(()=>{
    const z=document.getElementById('zoom');
    z.value=2.6;z.dispatchEvent(new Event('input'));z.dispatchEvent(new Event('change'));
  });
  expect(await p.evaluate(()=>JSON.stringify(identity.features))).toEqual(before);
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.click('.go');
  await expect(p.locator('.openingFaces canvas')).toHaveCount(1);
  await p.keyboard.press('Escape');
  await expect(p.locator('.photoBreakdown progress')).toHaveCount(6);
  await fits(p);
  await p.setViewportSize({width:360,height:740});
  await fits(p);
});

test('paired regions are colour independent and unpaired objects are ignored',async({app:p})=>{
  const report=await p.evaluate(()=>{
    const probe=(count,colour)=>{
      const c=document.createElement('canvas');c.width=c.height=160;
      c.heads=[{x:.5,y:.55,r:.125}];
      const ctx=c.getContext('2d');ctx.fillStyle='#888';ctx.fillRect(0,0,160,160);
      ctx.fillStyle=colour;
      for(let i=0;i<count;i++)ctx.fillRect(56+32*i,40,12,26);
      headwear(c,[],ctx.getImageData(0,0,160,160).data);
      return c.heads[0].pieces?.length||0;
    };
    return ['white','black','blue','red'].map(c=>[probe(1,c),probe(2,c)]);
  });
  expect(report).toEqual(Array(4).fill([0,2]));
});
test('upper profiles for all forms, no manual headwear controls or species overrides',async({app:p})=>{
  const report=await p.evaluate(()=>{
    const forms=pairs.flat(),ids=new Set(forms.map(p=>p.id));
    const photo=VISUAL[forms[0].id].slice(),u={h:1.7,w:65};
    const less=bodyFit(D[24],{...u,photo})>bodyFit(D[24],u);
    const valid=forms.every(p=>{
      const f=VISUAL[p.id],parts=photoParts(p,photo);
      return f?.length===344&&f.slice(53).some(v=>v>0)&&
        f.slice(53).every(v=>v>=0&&v<=1)&&Math.abs(upperFit(f,f)-1)<1e-12&&
        parts.length===visualNames.length&&parts.every(v=>v>=0&&v<=1.000001)&&
        JSON.stringify(parts)===JSON.stringify(photoParts({id:p.id,base:-1},photo));
    });
    return [ids.size===forms.length&&ids.size===Object.keys(VISUAL).length,less,valid];
  });
  expect(report).toEqual([true,true,true]);
  await p.click('#together');await fill(p);await fill(p,'b');
  for(const prefix of ['','b'])await photo(p,prefix);
  await expect(p.locator('.gearChoice')).toHaveCount(0);
  await p.setViewportSize({width:360,height:740});await fits(p);
  await submit(p);await expect(p.locator('.photoBreakdown progress')).toHaveCount(6);
  await expect(p.locator('body')).not.toContainText('頭飾');
});
test('silhouettes respond to shape but ignore hue and reflection',async({app:p})=>{
  const result=await p.evaluate(()=>{
    const shape=(tall,mirror,colour)=>{
      const c=document.createElement('canvas');c.width=c.height=64;
      const ctx=c.getContext('2d');ctx.fillStyle=colour;
      if(mirror){ctx.translate(64,0);ctx.scale(-1,1)}
      ctx.fillRect(4,27,56,35);
      for(const x of [8,42])ctx.fillRect(x,2,tall?7:19,28);
      return describePhoto(c).slice(53,62);
    };
    const a=shape(true,false,'blue'),b=shape(true,true,'orange'),d=shape(false,false,'blue');
    return [JSON.stringify(a)===JSON.stringify(b),a[0]>d[0],a[4]<d[4]];
  });
  expect(result).toEqual([true,true,true]);
});
test('a costume can replace a weak head anchor only with paired extensions and clothing',async({app:p})=>{
  const cases=await p.evaluate(()=>{
    function probe(wings,shirt){
      const c=document.createElement('canvas');c.width=c.height=160;
      const fields=Array.from({length:6},()=>new Float32Array(160*160));
      const ctx=c.getContext('2d');ctx.fillStyle='#edbb48';ctx.fillRect(60,43,40,40);
      for(let i=0;i<wings;i++)ctx.fillRect(40+56*i,23,24,17);
      ctx.fillStyle='#ca2020';
      for(let i=0;i<2;i++)ctx.fillRect(61+31*i,71,8,9);
      const data=ctx.getImageData(0,0,160,160).data;
      for(let i=0;i<160*160;i++){
        const x=i%160,y=Math.floor(i/160);
        if(x>=60&&x<100&&y>=43&&y<83)fields[5][i]=1;
        if(shirt&&y>90)fields[4][i]=1;
        data[4*i+3]=0;
      }
      c.heads=[{x:.9,y:.3,r:.04}];headwear(c,fields,data);
      return [!!c.heads[0].covered,data[4*(60*160+80)+3]];
    }
    return [probe(1,true),probe(2,false),probe(2,true)];
  });
  expect(cases).toEqual([[false,0],[false,0],[true,255]]);
});

test('no extra model, private local requests and reset',async({app:p})=>{
  const siteOrigin=new URL(p.url()).origin;
  const calls=[];
  await p.context().route('**/*',r=>{
    const q=r.request(),url=new URL(q.url());
    calls.push([url.origin,q.method(),url.pathname,q.postDataBuffer()?.length||0]);
    if(url.origin!==siteOrigin||q.method()!=='GET')return r.abort();
    return r.continue();
  });
  await fill(p);
  expect(calls.filter(a=>a[2].startsWith('/clip/'))).toHaveLength(0);
  await photo(p);
  expect(await p.evaluate(()=>identity.features.length)).toBe(344);
  await p.click('#together');await fill(p,'b');await photo(p,'b');
  expect(await p.evaluate(()=>partnerIdentity.features!==identity.features)).toBeTruthy();
  expect(calls.filter(a=>a[2].includes('clip'))).toHaveLength(0);
  expect(calls.every(([origin,m,_,body])=>origin===siteOrigin&&m==='GET'&&!body)).toBeTruthy();
  await p.click('#homeLink');
  expect(await p.evaluate(()=>[identity.features,partnerIdentity.features])).toEqual([null,null]);
  expect(await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('pm-photo-')))).toEqual([]);
});
test('all partial answer combinations normalize to 100',async({app:p})=>{
 const ok=await p.evaluate(()=>{
   const keys=['c','p',...Object.keys(LIFE)];
   for(let mask=0;mask<2**(keys.length+1);mask++){
     const u={...answers(),h:1.7,w:65,photo:mask&1?VISUAL[1]:null};
     keys.forEach((k,i)=>u[k]=mask&(2<<i)?'0':'');
     const {sum,parts}=score(D[0],u);
     if(!Number.isFinite(sum)||sum<0||sum>100.00001||Math.abs(parts.reduce((s,r)=>s+r[2],0)-100)>.00001)return false;
   }
   return true;
 });
 expect(ok).toBeTruthy();
});

test('grid distinguishes equal-area poses and is mirror invariant',async({app:p})=>{
 const scores=await p.evaluate(()=>{
   const measure=(flip,up)=>{
     const c=document.createElement('canvas');c.width=c.height=64;
     const ctx=c.getContext('2d');
     if(flip){ctx.translate(64,0);ctx.scale(-1,1)}
     ctx.fillRect(16,0,32,64);ctx.fillRect(0,up?8:48,16,8);ctx.fillRect(48,24,16,8);
     return describePhoto(c);
   };
   const a=measure(false,true),b=measure(true,true),c=measure(false,false);
   return [silhouetteFit(a,b),crestFit(a,b),silhouetteFit(a,c),a[19]===c[19]];
 });
 expect(scores[0]).toBeCloseTo(1);expect(scores[1]).toBeCloseTo(1);
 expect(scores[2]).toBeLessThan(.95);expect(scores[3]).toBe(true);
});
test('compact index stays under one decimal MB and retains reference detail',async({app:p})=>{
 const fs=require('node:fs');
 expect(fs.statSync(path.join(rootDir,'features.js')).size).toBeLessThan(1000000);
 const drift=await p.evaluate(async()=>{
   let worst=0;
   for(let i=0;i<36;i++){
     const id=pairs[i*37%pairs.length][i%2].id;
     const img=new Image();img.src='home/'+id+'.webp';await img.decode();
     const f=describePhoto(img);
     worst=Math.max(worst,...f.map((v,j)=>Math.abs(v-VISUAL[id][j])));
   }
   return worst;
 });
 expect(drift).toBeLessThan(.002);
});

test('all scores and ranks ignore catalogue names and animal categories',async({app:p})=>{
 const report=await p.evaluate(()=>{
   const f=Object.values(VISUAL).find(row=>row[213]>.6);
   const photo=Object.assign(f.slice(),{crown:f,closeUp:true});
   const u={...answers(),h:1.7,w:65,photo};
   const ids=()=>matchForms(u).map(r=>[r.p.id,r.sum]);
   const before=ids(),forms=pairs.flat(),scores=forms.map(p=>score(p,u).sum);
   for(const [i,p] of forms.entries()){
     p.n=String(i);p.g=['兔子寶可夢','鼠寶可夢','狐狸寶可夢',''][i%4];
   }
   return {consistent:forms.every((p,i)=>score(p,u).sum===scores[i]),same:JSON.stringify(ids())===JSON.stringify(before)};
 });
 expect(report).toEqual({consistent:true,same:true});
});
test('paired length, tilt, symmetry and surface variation follow pixels',async({app:p})=>{
 const ok=await p.evaluate(()=>{
   function draw(height=18,lean=0,uneven=false,striped=false){
     const c=document.createElement('canvas');c.width=c.height=64;
     const ctx=c.getContext('2d');ctx.fillStyle='#666';ctx.fillRect(4,24,56,36);
     for(const sign of [1,-1])for(let i=0;i<height;i++){
       if(uneven&&sign<0&&i>10)continue;
       ctx.fillStyle=striped&&i%2?'#fff':'#666';
       ctx.fillRect(28+sign*(13+Math.round(i*lean)),23-i,8,1);
     }
     return describePhoto(c);
   }
   const f=draw(),variants=[draw(10),draw(18,.4),draw(18,0,true),draw(18,0,false,true)];
   return [f[213]>.5,variants[0][214]<f[214],variants[1][215]>f[215],variants[2][216]<f[216],variants[3][217]>f[217],variants.every(g=>projectionFit(f,g)<projectionFit(f,f))];
 });
 expect(ok).toEqual([true,true,true,true,true,true]);
});
test('switched outfit colours are distinguishable even at equal full-image colour ratios',async({app:p})=>{
 const r=await p.evaluate(()=>{
   const draw=swap=>{
     const c=document.createElement('canvas');c.width=c.height=64;
     const ctx=c.getContext('2d');ctx.fillStyle=swap?'red':'blue';ctx.fillRect(0,0,64,32);
     ctx.fillStyle=swap?'blue':'red';ctx.fillRect(0,32,64,32);
     return describePhoto(c);
   };
   const f=draw(true),b=draw(false);
   return [paletteFit(f,b),paletteFit(f,b,142,142),paletteFit(f,b,157,157)];
 });
 expect(r[0]).toBeCloseTo(1);expect(r[1]).toBeLessThan(.5);expect(r[2]).toBeLessThan(.5);
});
test('same outline and palette, different stripe directions and positions',async({app:p})=>{
 const checks=await p.evaluate(()=>{
   const draw=(horizontal,reverse=false)=>{
     const c=document.createElement('canvas');c.width=c.height=64;
     const ctx=c.getContext('2d');
     for(let i=0;i<8;i++){
       ctx.fillStyle=(i%2)^reverse?'#ffad00':'#181842';
       ctx.fillRect(horizontal?0:i*8,horizontal?i*8:0,horizontal?64:8,horizontal?8:64);
     }
     return describePhoto(c);
   };
   const a=draw(true),b=draw(false),c=draw(true,true);
   const id=pairs[0][0].id;VISUAL[id]=a;
   const fit=f=>photoScore({id},f);
   return [silhouetteFit(a,b)===1,paletteFit(a,b)>.99,surfaceFit(a,b)[1]<.9,
     surfaceFit(a,c)[2]<.99,fit(a)>fit(b),fit(a)>fit(c)];
 });
 expect(checks).toEqual(Array(6).fill(true));
});
test('local markings survive exposure shifts but respond to polarity',async({app:p})=>{
 const result=await p.evaluate(()=>{
   const draw=(offset,reverse=false)=>{
     const c=document.createElement('canvas');c.width=c.height=64;
     const ctx=c.getContext('2d');
     for(let i=0;i<2;i++){
       const v=offset+((i^reverse)?130:20);
       ctx.fillStyle='rgb('+[v,v,v].join(',')+')';
       ctx.fillRect(0,32*i,64,32);
     }
     return describePhoto(c);
   };
   const a=draw(0);
   return [markingFit(a,draw(60)),markingFit(a,draw(0,true))];
 });
 expect(result[0]).toBeGreaterThan(.99);expect(result[1]).toBeLessThan(.4);
});
test('tip, base and lining colours survive changes in angle and length',async({app:p})=>{
 const ok=await p.evaluate(()=>{
   const draw=(lean,h,flip=false,lining=false)=>{
     const c=document.createElement('canvas');c.width=c.height=64;
     const ctx=c.getContext('2d');ctx.fillStyle='#008866';ctx.fillRect(4,26,56,36);
     for(const sign of [-1,1])for(let i=0;i<h;i++){
       const x=27+sign*(12+Math.round(i*lean));
       ctx.fillStyle=((i>=h*.7)^flip)?'#241444':'#33cc99';
       ctx.fillRect(x,25-i,10,1);
       if(lining&&i<h*.7){ctx.fillStyle='#641146';ctx.fillRect(x+2,25-i,6,1)}
     }
     return describePhoto(c);
   };
   const a=draw(0,20),b=draw(.3,16),c=draw(0,20,true),d=draw(0,20,false,true);
   return [detailFit(a,a)===1,detailFit(a,b)>detailFit(a,c),detailFit(a,d)<.95,
     a[280]<a[283],d[287]<d[290],silhouetteFit(a,c)===1];
 });
 expect(ok).toEqual(Array(6).fill(true));
});
test('small accent changes with patch hue across different base colours',async({app:p})=>{
 expect(await p.evaluate(()=>['#22cc33','#1144dd'].every(base=>{
   const draw=accent=>{
     const c=document.createElement('canvas');c.width=c.height=64;
     const ctx=c.getContext('2d');ctx.fillStyle=base;ctx.fillRect(0,0,64,64);
     ctx.fillStyle=accent;ctx.fillRect(15,30,8,8);return describePhoto(c);
   };
   const f=draw('#ff0088');return f[294]>.5&&accentFit(f,draw('#ffcc00'))<.75;
 }))).toBe(true);
});
test('log channel ratios resist a common cast and distinguish equal area patterns',async({app:p})=>{
 const values=await p.evaluate(()=>{
   const draw=(cast,stride)=>{
     const c=document.createElement('canvas');c.width=c.height=64;
     const ctx=c.getContext('2d');
     for(let i=0;i<64;i++){
       const colour=Math.floor(i/stride)%2?[180,60,40]:[40,120,180];
       ctx.fillStyle='rgb('+colour.map((v,k)=>v*cast[k]).join(',')+')';
       ctx.fillRect(i,0,1,64);
     }
     return describePhoto(c);
   };
   const a=draw([1,1,1],32),b=draw([1.15,.9,.75],32),c=draw([1,1,1],4);
   return [relationFit(a,b)[0],paletteFit(a,c),relationFit(a,c)[1],relationFit(a,c)[2],
     photoWeights(Object.assign(a,{crown:{213:.9}}))];
 });
 expect(values[0]).toBeGreaterThan(.99);
 expect(values[1]).toBeGreaterThan(.99);
 expect(values[2]).toBeLessThan(.85);
 expect(values[3]).toBeLessThan(.9);
 expect(values[4]).toEqual([11,12,17,9,3,8]);
});
test('rare colour pairs carry more evidence than common pairs; solid colours remain finite',async({app:p})=>{
 expect(await p.evaluate(()=>{
   const f=VISUAL[1].slice();f.fill(0,296);
   const blank=relationFit(f,f);const freq=new Map();
   for(const row of Object.values(VISUAL))for(let k=301;k<307;k+=2){
     if(row[k+1]>.05)freq.set(row[k],(freq.get(row[k])||0)+1);
   }
   const ids=Array.from(freq.keys()).sort((a,b)=>freq.get(a)-freq.get(b));
   function confidence(id){f[301]=id;f[302]=.7;return relationFit(f,f)[3]}
   return blank.every(Number.isFinite)&&blank[3]===0&&confidence(ids[0])>confidence(ids.at(-1));
 })).toBe(true);
});
test('neighbouring hues score between unrelated and identical pairs',async({app:p})=>{
 const scores=await p.evaluate(()=>{
   const pair=id=>{const f=VISUAL[1].slice();f.fill(0,296);f[301]=id/255;f[302]=.6;return f};
   return [6,14,30].map(id=>relationFit(pair(6),pair(id))[2]);
 });
 expect(scores[0]).toBeCloseTo(1);
 expect(scores[1]).toBeGreaterThan(scores[2]);
 expect(scores[1]).toBeLessThan(scores[0]);
});
test('local colours and texture stay in their own windows',async({app:p})=>{
 const ok=await p.evaluate(()=>{
   const draw=(a,b)=>{
     const c=document.createElement('canvas');c.width=c.height=64;
     const ctx=c.getContext('2d');
     ctx.fillStyle=a;ctx.fillRect(0,0,64,32);ctx.fillStyle=b;ctx.fillRect(0,32,64,32);
     return describePhoto(c);
   };
   const a=draw('blue','red'),b=draw('red','blue');
   const hat=packPatch(draw('blue','blue')),wear=packPatch(draw('red','red'));
   const local={patches:{hat,wear}};
   const different=hat.slice();different[2]=15;
   return [localMatch(local,a)>localMatch(local,b),patchFit(hat,a,329)>patchFit(different,a,329),
     localMatch({patches:{}},a)===null,
     Object.values(VISUAL).every(f=>Number.isFinite(localMatch(local,f)))];
 });
 expect(ok).toEqual(Array(4).fill(true));
});
test('photo patches are stable under zoom and disabled for full scenes',async({app:p})=>{
 await fill(p);
 test.skip(!process.env.MATCH_PORTRAIT,'Provide a local test portrait to opt in');
 if(process.env.MATCH_URL)throw new Error('Portrait fixtures require the local test server');
 await p.setInputFiles('#photo',path.resolve(process.env.MATCH_PORTRAIT));
 await p.waitForFunction(()=>identity.features?.patches&&!identity.busy);
 const before=await p.evaluate(()=>identity.features.patches);
 expect(before.face).toHaveLength(3);
 await p.evaluate(()=>{$('zoom').value=2.5;$('zoom').dispatchEvent(new Event('input'));$('zoom').dispatchEvent(new Event('change'))});
 expect(await p.evaluate(()=>identity.features.patches)).toEqual(before);
 await p.uncheck('#personOnly');
 await p.waitForFunction(()=>identity.features?.fullScene);
 expect(await p.evaluate(()=>!!identity.features.patches)).toBe(false);
});
test('costume requires supporting clothing and a paired accessory; 90 points remain bounded',async({app:p})=>{
 const checks=await p.evaluate(()=>{
   const base=VISUAL[1];
   const f=base.slice();f.crown=base.slice();f.crown[213]=.8;f.crown[214]=.3;f.crown[216]=.85;
   f.clothes=base.slice();f.clothes.fill(0,0,15);f.clothes[5]=1;
   const hat=packPatch(f.clothes);f.patches={hat,wear:hat,face:packPatch(f)};
   const u={...answers(),h:1.7,w:65,photo:f};
   const other=f.clothes.slice();other[5]=0;other[11]=1;
   const checks=[hasCostume(f),!hasCostume({...f,clothes:other}),!hasCostume({...f,fullScene:true}),!hasCostume({...f,crown:null}),
    photoWeights(f).reduce((a,b)=>a+b)===90,score(D[0],u).parts[1][2]===10];
   for(const key of ['p','c',...Object.keys(LIFE)])u[key]='0';
   checks.push(pairs.flat().every(p=>{
     const r=score(p,u);
     return r.sum>=0&&r.sum<=100&&r.parts[0][2]===90&&Math.abs(r.parts.reduce((n,x)=>n+x[2],0)-100)<.0001&&
       photoScore({id:p.id,n:'test',base:123},f)===photoScore(p,f);
   }));
   return checks;
 });
 expect(checks).toEqual(Array(7).fill(true));
});
test('paired accessory symmetry and accent strength respond to visual changes',async({app:p})=>{
 const ok=await p.evaluate(()=>{
  const ref=Object.values(VISUAL).find(v=>v[213]>.75&&v[294]>.45);
  const f=Object.assign(ref.slice(),{crown:ref.slice(),clothes:ref,patches:{hat:packPatch(ref),face:packPatch(ref),wear:packPatch(ref)}});
  const before=costumeParts(f,ref);
  const altered=ref.slice();
  altered[216]=ref[216]>.5?0:1;
  altered[294]=0;
  const after=costumeParts(f,altered);
  f[15]=1-f[15];f[17]=1-f[17];
  return [before[0]>after[0],before[2]>after[2],before[5]===costumeParts(f,ref)[5]];
 });
 expect(ok).toEqual([true,true,true]);
});
test('attached peaks require two occupied sides and a lower centre',async({app:p})=>{
 const report=await p.evaluate(()=>{
   const c=document.createElement('canvas');c.width=c.height=128;
   const ctx=c.getContext('2d');ctx.fillRect(25,48,78,65);
   const flat=joinedHeadwear(c);
   ctx.fillRect(18,16,24,45);const single=joinedHeadwear(c);
   ctx.fillRect(86,16,24,45);const pair=joinedHeadwear(c);
   return [flat,single,pair];
 });
 expect(report).toEqual([false,false,true]);
});
test('local profile encodes aspect, bend, tip width and abrupt internal edges',async({app:p})=>{
 const checks=await p.evaluate(()=>{
   const draw=mode=>{
     const c=document.createElement('canvas');c.width=c.height=64;
     const ctx=c.getContext('2d');ctx.fillStyle='#666';ctx.fillRect(0,25,64,39);
     for(let y=0;y<25;y++){
       ctx.fillStyle=mode==='stripe'&&y%2?'#eee':'#666';
       const w=mode==='wide'?16:mode==='tip'&&y<7?3:8;
       const offset=mode==='curve'?Math.round(6*Math.sin(y/25*Math.PI)):0;
       for(const x of [14,50])ctx.fillRect(x-w/2+offset,y,w,1);
     }
     return describePhoto(c);
   };
   const a=draw('');
   return ['wide','curve','tip','stripe'].map(m=>partProfileFit(a,draw(m))<partProfileFit(a,a));
 });
 expect(checks).toEqual([true,true,true,true]);
});
test('head covering and held prop must contact the selected body, loose scenery ignored',async({app:p})=>{
 const results=await p.evaluate(()=>{
   const blank=()=>{const c=document.createElement('canvas');c.width=c.height=128;return c.getContext('2d')};
   const body=blank(),gear=blank(),garment=blank(),head={x:.5,y:.35,r:.1};
   body.fillRect(52,37,24,80);
   gear.fillRect(4,16,18,20);
   const read=()=>outfitRegions(body.canvas,gear.canvas,garment.canvas,head);
   const scene=read();
   gear.fillRect(41,11,46,27);
   const helmet=read();
   gear.fillRect(76,68,25,9);
   const both=read();
   return [!scene.helmet&&!scene.accessory,!!helmet.helmet&&!helmet.accessory,!!both.helmet&&!!both.accessory];
 });
 expect(results).toEqual([true,true,true]);
});
test('matching printed motifs beat unrelated ones and both modes stay bounded',async({app:p})=>{
 const checks=await p.evaluate(()=>{
   const draw=colour=>{
     const c=document.createElement('canvas');c.width=c.height=64;
     const ctx=c.getContext('2d');ctx.fillStyle='#eeeeee';ctx.fillRect(0,0,64,64);
     ctx.fillStyle=colour;ctx.fillRect(12,24,6,6);ctx.fillRect(46,24,6,6);
     return describePhoto(c);
   };
   const a=draw('#1133bb'),b=draw('#dd2211'),pa=packPatch(a);
   const f=Object.assign(a.slice(),{helmet:a,prop:b,print:b,clothes:a,patches:{hat:pa,face:pa,wear:pa}});
   return [a[343]>.3,printFit(a,a)>printFit(a,b),hasCostume(f),!hasCostume({...f,fullScene:true}),
    pairs.flat().every(p=>photoParts(p,f).every(v=>v>=0&&v<=1.000001))];
 });
 expect(checks).toEqual([true,true,true,true,true]);
});
test('blend responds to missing foreground, rejects noise and preserves geometry',async({app:p})=>{
 const checks=await p.evaluate(()=>{
   const plane=()=>new Uint8ClampedArray(64*64*4);
   const mask=plane(),prob=plane(),raw=plane();
   for(let i=0;i<4096;i++){
     mask[4*i+3]=i<2048?255:0;
     prob[4*i+3]=raw[4*i+3]=255;
     prob[4*i]=i<2048?255:0;
   }
   const measure=()=>contextEvidence(mask,prob,raw,64);
   const background=measure();
   for(let i=2048;i<3200;i++)prob[4*i]=255;
   const weight=measure();
   for(let i=3200;i<4096;i++)raw[4*i]=i%2*255;
   const noise=measure();
   const photo=VISUAL[25].slice();const p={id:1},a=photoParts(p,photo);
   photo.context={features:VISUAL[3],weight,head:true};
   const b=photoParts(p,photo);
   return [background===0,weight>noise&&weight<=.3,a[2]===b[2]&&a[4]===b[4],
     a.some((v,i)=>v!==b[i]),pairs.flat().every(m=>photoParts(m,photo).every(x=>x>=0&&x<=1.00001))];
 });
 expect(checks).toEqual(Array(5).fill(true));
});
test('context is not drawn from a neighbouring subject',async({app:p})=>{
 const ok=await p.evaluate(()=>{
   const make=(h)=>{const c=document.createElement('canvas');c.width=c.height=100;
     const ctx=c.getContext('2d');ctx.fillStyle='red';ctx.fillRect(0,0,100,h);return c};
   const f=make(100),seg=make(50),head={x:.45,y:.5,r:.2};
   const cut={heads:[head],regions:[null,null,null,f]};
   const sample=()=>unmaskedContext(f,seg,cut,0,[0,0,100,100]);
   const a=sample();cut.heads.push({x:.62,y:.5,r:.16});return !!a&&!sample();
 });
 expect(ok).toBe(true);
});
test('artwork upload uses pixels, ignores trainer stats, and can switch back',async({app:p})=>{
 const fs=require('node:fs');
 const buffer=fs.readFileSync(path.join(rootDir,'home','25.webp'));
 await p.setInputFiles('#photo',{name:'arbitrary.webp',mimeType:'image/webp',buffer});
 await expect(p.locator('#palette')).toContainText('100%');
 expect(await p.evaluate(()=>{
   const f=identity.features;
   const winners=[{h:1,w:24},{h:2,w:124}].map(v=>matchForms({...answers(),...v,photo:f})[0]);
   return [winners[0].p.id,winners[0].sum===winners[1].sum,winners[0].parts.length];
 })).toEqual([25,true,1]);
 await p.uncheck('#personOnly');await expect(p.locator('#palette')).toContainText('60%');
 await p.check('#personOnly');await submit(p);
 await expect(p.locator('.profile .name')).toContainText('皮卡丘');
 await expect(p.locator('.photoBreakdown')).toContainText('100.0%');
});
test('cross ranking only uses local support for candidates and keeps shape intact',async({app:p})=>{
 const ok=await p.evaluate(()=>{
   const f=VISUAL[7].slice(),patch=packPatch(f);
   f.patches={face:patch,wear:patch};f.context={head:true,weight:.2,features:VISUAL[9]};
   const before=photoParts({id:7},f);
   f.scene=Object.assign(VISUAL[7].slice(),{fullScene:true});
   const result=crossEvidence(f),after=photoParts({id:7},f);
   return [result.size>=32&&result.size<=64,result.get(7).both,before[2]===after[2]&&before[4]===after[4],
     result===crossEvidence(f),pairs.flat().every(m=>photoParts(m,f).every(x=>x>=0&&x<=1.00001))];
 });
 expect(ok).toEqual(Array(5).fill(true));
});

test('multi-mark geometry tolerates mirrors, rejects missing or misplaced marks',async({app:p})=>{
 const checks=await p.evaluate(()=>{
   const photo={motif:[4,[],[[2,4,6],[2,10,6],[8,7,2]]],tool:[7,3]};
   const score=marks=>motifFit(photo,[4,[[7,3]],marks]).layout;
   const exact=score([[2,11,8],[2,5,8],[8,8,4]]);
   return [exact>.99,score([[2,11,8],[2,5,8]])<exact,
     score([[2,11,8],[2,5,8],[8,8,13]])<exact,score([[2,11,8]])===0,
     motifFit(photo,[4,[[1,3]],[]]).tool===0,
     Object.keys(MOTIFS).length===pairs.flat().length,
     pairs.flat().every(x=>MOTIFS[x.id]?.length===3)];
 });
 expect(checks).toEqual(Array(7).fill(true));
});
test('detached background stripes do not qualify as held gear',async({app:p})=>{
 const checks=await p.evaluate(()=>{
   const t=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
   t.canvas.width=t.canvas.height=100;t.fillStyle='cyan';t.fillRect(30,18,40,20);
   t.fillRect(70,52,6,40);
   const raw=t.getImageData(0,0,100,100).data;
   const test=()=>!!recoverGear(raw,t.getImageData(0,0,100,100).data,100,100,50,40,9);
   const attached=test();t.clearRect(60,50,40,50);const detached=test();
   t.clearRect(0,0,100,100);
   return [attached,detached,test()];
 });
 expect(checks).toEqual([true,false,false]);
});

test('mirror recovery preserves original coordinates and mask layers',async({app:p})=>{
 const out=await p.evaluate(()=>{
   const c=document.createElement('canvas');c.width=24;c.height=12;
   c.getContext('2d').fillRect(0,0,6,12);
   c.heads=[{x:.25,y:.5,pieces:[{x:.125,y:.1}]}];c.regions=[c];
   const mask=reflectMask(c),alpha=(c,x)=>c.getContext('2d').getImageData(x,3,1,1).data[3];
   return [mask.heads[0].x,mask.heads[0].pieces[0].x,alpha(mask,22),alpha(mask.regions[0],2),alpha(c,2)];
 });
 expect(out).toEqual([.75,.875,255,0,255]);
});

test('forehead accessory helps a matching landmark, clothing, lips and scenery do not',async({app:p})=>{
 const results=await p.evaluate(()=>{
   function read(x,y){
     const t=document.createElement('canvas').getContext('2d');
     t.canvas.width=t.canvas.height=144;
     t.fillStyle='#cbbca9';t.fillRect(0,0,144,144);
     t.fillStyle='#ed174b';t.beginPath();t.arc(x,y,7,0,2*Math.PI);t.fill();
     return ornamentMap(t.canvas,true);
   }
   const marks=read(72,45),ref=ORNAMENTS[196];
   const plain=VISUAL[7].slice(),test=Object.assign(plain.slice(),{ornaments:marks});
   const bonus=photoScore({id:196},test)-photoScore({id:196},plain);
   return [marks.length===1,read(72,103).length===0&&read(72,68).length===0,read(72,133).length===0,read(4,52).length===0,
     jewelleryFit(marks,ref)>0,bonus>0&&bonus<=1.50001,photoMaximum(test)===60,!hasCostume(test)];
 });
 expect(results).toEqual(Array(8).fill(true));
});
test('structural matches use relative placement and colour, independent of species',async({app:p})=>{
 const checks=await p.evaluate(()=>{
   const row=(c,x,y)=>[c,x,y,12,0,5,11];
   return Array.from({length:12},(_,h)=>{
     const c=(h+5)%12,marks=[row(h,14,20),row(h,34,20),row(c,24,11)];
     const f={helmet:true,marks};
     const same=[row(h,40,26),row(h,20,26),row(c,30,17)];
     const wrong=[same[0],same[1],row(c,30,35)];
     const fit=ref=>frameMatch(f,ref).reduce((a,b)=>a*b,1);
     return hasStructure(f)&&fit(same)>.99&&fit(wrong)===0&&fit(same.slice(0,2))===0&&
       fit([same[0],same[1],row((c+4)%12,30,17)])===0;
   });
 });
 expect(checks.every(Boolean)).toBe(true);
});

test('held object profiles stay stable across rotation and distinguish tapers and surface stripes',async({app:p})=>{
 const results=await p.evaluate(()=>{
   function draw(kind,angle,background){
     const t=document.createElement('canvas').getContext('2d');
     t.canvas.width=t.canvas.height=160;
     if(background){t.fillStyle='navy';t.fillRect(0,0,160,160)}
     t.translate(80,80);t.rotate(angle);
     t.fillStyle='lime';
     t.fillRect(-50,-6,100,12);
     if(kind==='flared'){t.beginPath();t.arc(-45,0,17,0,2*Math.PI);t.fill()}
     if(kind==='taper'){t.beginPath();t.moveTo(-50,-20);t.lineTo(50,0);t.lineTo(-50,20);t.fill()}
     const px=t.getImageData(0,0,160,160).data;
     return shaftProfile(colourBlobs(px,160,160,20).find(b=>b.key===4),160,px);
   }
   const flare=draw('flared',0),bar=draw('bar',0);
   const rank=x=>shaftFit(flare,x);
   // Compare with the same isolated shape. No body contact means even a
   // self-match has less than full confidence that this object is held.
   return [Math.abs(rank(draw('flared',Math.PI))-rank(flare))<.015,rank(draw('flared',.7))>rank(bar),
     rank(flare)>rank(draw('taper',0)),shaftFit(bar,bar)>shaftFit(bar,draw('bar',0,true)),
     Object.keys(SHAFTS).length===pairs.flat().length,
     Object.values(SHAFTS).flat().every(p=>p.length===11&&p.every(n=>Number.isInteger(n)&&n>=0&&n<=15)),
     Object.values(SHAFTS).flat().every(p=>rank(p)>=0&&rank(p)<=1)];
 });
 expect(results).toEqual(Array(7).fill(true));
});

test('auto palette is a display choice after the species score',async({app:p})=>{
 const checks=await p.evaluate(()=>{
   const f=Object.assign(VISUAL[7].slice(),{headSample:VISUAL[9],clothes:VISUAL[15]});
   const u={...answers(),h:1.7,w:65,tone:'auto',photo:f};
   const species=rankedForms(u),shown=matchForms(u);
   const distinct=new Set(species.map(r=>r.p.base||r.p.id));
   const all=species.map(r=>choosePalette(r,u));
   return [distinct.size===species.length,all.some(r=>r.p.shiny),all.some(r=>!r.p.shiny),
     all.every((r,i)=>r.sum===species[i].sum&&r.p.autoRef===species[i].p.id),
     all.every(r=>Math.abs(photoScore(r.p,f)*80/60-r.parts[0][1])<1e-6),
     shown[0].p.id===all[0].p.id,shown[0].sum===all[0].sum,
     ['normal','shiny'].every(tone=>matchForms({...u,tone}).every(r=>!!r.p.shiny===(tone==='shiny')))];
 });
 expect(checks).toEqual(Array(8).fill(true));
});
test('opposite upload directions select the same analysis view without altering preview',async({app:p})=>{
 const values=await p.evaluate(()=>{
   const ctx=document.createElement('canvas').getContext('2d');ctx.canvas.width=ctx.canvas.height=64;
   ctx.fillStyle='white';ctx.fillRect(0,0,20,64);
   const x=analyseMirrored(ctx.canvas);
   ctx.clearRect(0,0,64,64);ctx.fillRect(44,0,20,64);
   const y=analyseMirrored(ctx.canvas);
   return [x!==y,ctx.getImageData(60,20,1,1).data[3]===255];
 });
 expect(values).toEqual([true,true]);
});
test('portrait style axes and component weights are bounded',async({app:p})=>{
 const checks=await p.evaluate(()=>{
   const values=Object.values(VISUAL);
   return [values.every(v=>portraitAxes(v).every(x=>x>=0&&x<=1)),
     [true,false].every(closeUp=>photoWeights({closeUp,headSample:values[0]}).reduce((a,b)=>a+b)===60),
     portraitSimilarity(values[0],values[0])===1,portraitSimilarity(values[0],values[1])<1];
 });
 expect(checks).toEqual([true,true,true,true]);
});

test('matching hat and shirt need independent costume evidence',async({app:p})=>{
 const checks=await p.evaluate(()=>{
   const helmet=Array(350).fill(0);helmet[12]=1;
   const f={helmet,clothes:helmet,patches:{hat:[1]},headSample:helmet};
   const basic=photoMaximum(f);
   helmet[343]=.6;
   const print=photoMaximum(f);
   f.prop={};
   return [basic,print,photoMaximum(f),photoMaximum({...f,fullScene:true})];
 });
 expect(checks).toEqual([60,60,90,60]);
});
test('auto shiny requires consistent regions, strong single colour or explicit override',async({app:p})=>{
 const checks=await p.evaluate(()=>{
   const u={...answers(),h:1.7,w:65,c:'1'};
   return [!supportsShiny(.08,.08,.08,1),!supportsShiny(.2,.16,-.12,1),
     !supportsShiny(.08,null,null),supportsShiny(.15,null,null),supportsShiny(.15,.14,.13),
     matchForms(u).every(r=>!r.p.shiny),
     ['normal','shiny'].every(roll=>matchForms({...u,tone:'lucky',roll}).every(r=>!!r.p.shiny===(roll==='shiny')))];
 });
 expect(checks).toEqual(Array(7).fill(true));
});
test('form margins preserve strong matches, artwork, raw scores and manual filters',async({app:p})=>{
 const checks=await p.evaluate(()=>{
   const u={...answers(),h:1.7,w:65,evolution:'all'};
   const rows=[['base',70],['mega',71],['mega',71.25],['gmax',71.4],['gmax',71.5]].map(([kind,sum])=>({p:{kind},sum}));
   return [eligibleForms(rows,u).map(r=>r.sum),eligibleForms(rows,{...u,photo:{artwork:true}}).length,
     ['mega','gmax'].every(evolution=>matchForms({...u,evolution,tone:'shiny'}).every(r=>r.p.kind===evolution&&r.p.shiny))];
 });
 expect(checks).toEqual([[70,71,71.25,71.5],5,true]);
});

test('Mega style similarity responds to detail and stays bounded',async({app:p})=>{
 const checks=await p.evaluate(()=>{
   const a=Array(62).fill(.15),b=Array(62).fill(.8);
   const normal=megaStyleFit(a,b);
   return [megaStyleFit(a,a)===1,normal>0&&normal<1,
     Number.isFinite(megaStyleFit(a.slice(0,53),b)),window.MEGA.every(m=>[m.id,m.id+20000].every(id=>megaVisuals.has(id)))];
 });
 expect(checks).toEqual([true,true,true,true]);
});
