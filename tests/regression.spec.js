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
const artwork=path.resolve(__dirname,'../app-512.png');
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
  expect(report).toEqual({weights:[[100],[60,40],[60,12,18,10]],issues:[]});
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
  await expect(p.locator('#palette')).toContainText('照片占 60%',{timeout:16000});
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
      valid:Object.values(VISUAL).every(f=>f.length===62&&f.every(Number.isFinite)),
      sums:weights.map(w=>w.reduce((a,b)=>a+b)),
      less:weights[1][3]<weights[0][3],
      bands:a[18]===b[18]&&a[19]===b[19]&&a[47]>b[47]&&a[49]<b[49],
      contrast:styleAxes(d)[1]>styleAxes(b)[1]&&styleAxes(d)[0]<styleAxes(b)[0],
      identical:photoScore({id:25},VISUAL[25])
    };
  });
  expect(report.identical).toBeCloseTo(60,1);
  expect(report).toMatchObject({valid:true,sums:[60,60,60],less:true,bands:true,contrast:true});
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
  await expect(p.locator('.photoBreakdown progress')).toHaveCount(12);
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
      return f?.length===62&&f.slice(53).some(v=>v>0)&&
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
  await submit(p);await expect(p.locator('.photoBreakdown progress')).toHaveCount(12);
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
      return describePhoto(c).slice(53);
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
