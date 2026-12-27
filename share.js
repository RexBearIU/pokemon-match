let sharePrefs={ratio:'1080',shareIG:true,shareHeight:false,shareWeight:false};
const identity={handle:'',avatar:null,features:null,busy:false};
const partnerIdentity={...identity};
function photosBusy(){return identity.busy||(paired&&!directPartner()&&partnerIdentity.busy)}
function updateBusy(){
 const btn=document.querySelector('#f .go');
 btn.disabled=photosBusy();btn.setAttribute('aria-busy',String(btn.disabled));
}
function fileDrag(e){return e.dataTransfer?.types.includes('Files')}
for(const name of ['dragover','drop'])window.addEventListener(name,e=>{
 if(!fileDrag(e)||e.defaultPrevented)return;
 e.preventDefault();
 if(name==='dragover')e.dataTransfer.dropEffect='none';
});
let pasteTarget='';
document.addEventListener('paste',event=>{
 if(document.querySelector('dialog[open]')||!$('f').getClientRects().length)return;
 const images=Array.from(event.clipboardData?.files||[]).filter(f=>f.type.startsWith('image/'));
 if(!images.length)return;
 event.preventDefault();
 const inside=event.target.closest?.('#partner');
 const firstField=event.target.closest?.('#h,#w');
 if(directPartner()&&inside)return;
 const prefix=paired&&!directPartner()&&(inside||(!firstField&&pasteTarget))?'b':'';

 if(images.length>1){$(prefix+'photoMsg').textContent='一次請貼上一張照片。';return}
 (prefix?partnerIdentity:identity).receive(images[0]);
 $(prefix+'upload').scrollIntoView({block:'nearest'});
});
function setupIdentity(identity,prefix){
 const $=key=>document.getElementById(key==='f'?key:prefix+key);
 const field=$('ig'),picker=$('photo'),thumb=$('avatar'),message=$('photoMsg'),link=$('igLink'),zoom=$('zoom');
 const warning=$('igWarning');
 const social=identity.social=field.closest('.socialFields');
 social.remove();
 const box=thumb.parentElement;
 box.querySelector('svg').style.pointerEvents='none';
 box.onclick=()=>{if(!source)picker.click()};
 box.parentElement.querySelector('.photoTitle').remove();
 const upload=$('upload');
 upload.setAttribute('aria-label','上傳照片（選填）');
 let source=null,version=0,x=0,y=0,drag=null;
 function update(){
   const raw=field.value.trim();
   const match=raw.match(/^(?:(?:https?:\/\/)?(?:www\.)?instagram\.com\/|@)?([a-zA-Z0-9_.]{1,30})\/?(?:\?[^\s]*)?$/i);
   const valid=match&&!/^\.|\.$|\.\./.test(match[1])&&!/^(p|reel|stories|explore|direct|accounts)$/i.test(match[1]);
   identity.handle=valid?'@'+match[1]:'';
   field.setCustomValidity(!raw||valid?'':'請輸入 IG 帳號或個人頁網址');
   warning.hidden=!raw||!!valid;
   link.hidden=!valid;
   if(valid)link.href='https://www.instagram.com/'+match[1]+'/';
   else link.removeAttribute('href');
 }
 let cutout=null,phase='',loading=false,adjusted=false;
 const preview=$('sample'),only=$('personOnly');
 const context=preview.getContext('2d',{willReadFrequently:true});
 let subject=0,choices=[];
 const choose=el('button','nextSubject','切換分析人物');
 choose.type='button';choose.hidden=true;
 const gear=el('select','gearChoice');
 gear.setAttribute('aria-label',prefix?'第二位頭飾造型':'第一位頭飾造型');
 for(const [key,title] of Object.entries({auto:'頭飾 · 自動',none:'不計頭飾',...gearNames})){
   gear.add(new Option(title,key));
 }
 gear.onchange=syncPhoto;
 $('palette').after(choose,gear);
 choose.onclick=()=>{gear.value="auto";subject=choices[(choices.indexOf(subject)+1)%choices.length];syncPhoto()};
 function busy(){
   identity.busy=loading||!!(identity.avatar&&$('usePhoto').checked&&only.checked&&phase==='pending');
   updateBusy();
 }
 async function separate(img,id){
   try{
    const foreground=await isolatePerson(img);
    if(id!==version)return;
    cutout=foreground;phase=cutout?'ready':'empty';
    if(cutout){
      const first=cutout.heads[0];
      choices=cutout.heads.map((a,i)=>i).filter(i=>{
        const a=cutout.heads[i];
        return !i||a.r>=.4*first.r&&Math.hypot((a.x-first.x)*cutout.width,(a.y-first.y)*cutout.height)>1.3*(first.r+a.r)*Math.min(cutout.width,cutout.height);
      });
    }
    if(cutout&&!adjusted&&only.checked&&$('usePhoto').checked){
      const head=cutout.heads[0];
      // Keep room below the face for clothing. Never move a manually edited crop.
      const scale=Math.min(4,Math.max(1,.205/head.r));
      zoom.value=String(Math.round(scale*20)/20);
      const k=320*Number(zoom.value)/Math.min(img.width,img.height);
      x=(.5-head.x)*k*img.width;y=(.5-head.y)*k*img.height-40;
    }
   }catch(err){if(id!==version)return;phase='failed';console.warn('人物分割無法使用',err)}
   // A late segmentation must not replace results that use the full image.
   if(only.checked&&$('usePhoto').checked)render();
   else busy();
 }
 let cropFrame=0;
 // Crop gestures only repaint the avatar. Analysis is cached until the source or subject changes.
 function queueCrop(){
   if(!source)return;
   adjusted=true;
   if(!cropFrame)cropFrame=requestAnimationFrame(()=>{cropFrame=0;drawCrop()});

 }
 function commitCrop(){
   if(cropFrame){cancelAnimationFrame(cropFrame);cropFrame=0;drawCrop()}
 }
 $('f').addEventListener('submit',commitCrop,true);
 only.onchange=syncPhoto;

 function syncPhoto(){
   $('options').hidden=!identity.avatar;
   busy();
   const active=identity.avatar&&$('usePhoto').checked;
   preview.parentElement.hidden=!active;
   context.clearRect(0,0,320,320);
   const result=active&&(!only.checked||cutout)?analyzeSource(source,only.checked?cutout:null,context,subject):null;
   gear.hidden=!(result&&only.checked);
   const detected=result?.data.gear;
   gear.options[0].textContent=detected?'自動 · '+gearNames[detected]:'頭飾 · 自動';
   if(result&&only.checked&&gear.value!=='auto'){
     result.data.gear=gear.value==='none'?null:gear.value;
     if(result.data.gear!==detected){
       delete result.data.gearTone;delete result.data.accents;
     }
   }
   identity.features=result?.data||null;preview.hidden=!result;
   choose.hidden=!(active&&only.checked&&cutout&&choices.length>1);
   const note=phase==='pending'?'正在分析人物…':phase==='failed'?'人物分割無法使用。':'未能確認人物。';
   $('palette').textContent=result?result.label+' · 照片占 60%':!active?'':note+(phase==='pending'?'':'照片暫不計分。取消「只分析人物」可改用含背景的原圖。');
   if(!prefix||paired&&!directPartner())previewDraft();
 }
 $('usePhoto').onchange=syncPhoto;
 function render(){
   cancelAnimationFrame(cropFrame);cropFrame=0;
   const ctx=thumb.getContext('2d');
   ctx.clearRect(0,0,320,320);
   identity.original=source;thumb.hidden=!source;$('placeholder').toggleAttribute('hidden',!!source);
   $('crop').hidden=!source;
   upload.textContent=source?'更換照片':'上傳照片（選填）';
   upload.setAttribute('aria-label',upload.textContent);
   box.classList.toggle('vacant',!source);
   if(!source){identity.avatar=null;syncPhoto();return}
   drawCrop();
   identity.avatar=describePhoto(thumb,true)?thumb:null;syncPhoto();
 }
 function drawCrop(){
   const ctx=thumb.getContext('2d');
   ctx.clearRect(0,0,320,320);
   const factor=320/Math.min(source.width,source.height)*Number(zoom.value);
   const w=source.width*factor,h=source.height*factor;
   const limit=(d,n)=>Math.max(-d,Math.min(d,n));
   x=limit((w-320)/2,x);y=limit((h-320)/2,y);
   
   ctx.drawImage(source,(320-w)/2+x,(320-h)/2+y,w,h);
 }
 function clear(){
   ++version;gear.value='auto';loading=false;cutout=null;phase='';source=null;picker.value='';message.textContent='';zoom.value=1;x=y=0;render();
 }
 field.oninput=update;
 field.onblur=()=>{if(identity.handle)field.value=identity.handle};
 $('upload').onclick=()=>picker.click();
 $('remove').onclick=clear;
 zoom.oninput=queueCrop;zoom.onchange=commitCrop;
 thumb.onpointerdown=e=>{e.preventDefault();thumb.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,x,y]};
 thumb.onlostpointercapture=thumb.onpointercancel=()=>{drag=null;commitCrop()};
 thumb.onpointermove=e=>{
   if(!drag||!thumb.hasPointerCapture(e.pointerId))return;
   const ratio=320/thumb.clientWidth;
   x=drag[2]+(e.clientX-drag[0])*ratio;y=drag[3]+(e.clientY-drag[1])*ratio;queueCrop();
 };
 const zone=box.closest('.identity');
 const prompt='拖曳圖片或按 Ctrl + V 貼上';
 const hint=el('span','dropHint',prompt);
 identity.receive=loadPhoto;
 zone.tabIndex=0;zone.setAttribute('aria-label',(prefix?'第二位':'第一位')+'照片，按 Ctrl + V 貼上');
 function target(){
   pasteTarget=prefix;
   document.querySelectorAll('.identity').forEach(node=>node.classList.toggle('pasteHere',node===zone));
 }
 zone.addEventListener('focusin',target);zone.addEventListener('pointerdown',target);
 zone.onkeydown=e=>{if(e.target===zone&&e.key==='Enter'){e.preventDefault();picker.click()}};
 $('f').addEventListener('reset',()=>{pasteTarget='';zone.classList.remove('pasteHere')});

 zone.append(hint);
 function highlight(active){
   zone.classList.toggle('dropActive',active);
   hint.textContent=active?(source?'放開以更換照片':'放開以上傳照片'):prompt;
 }
 for(const name of ['dragenter','dragover'])zone.addEventListener(name,e=>{
   if(!fileDrag(e))return;
   e.preventDefault();e.dataTransfer.dropEffect='copy';
   if(!zone.classList.contains('dropActive'))highlight(true);
 });
 zone.ondragleave=e=>{if(!zone.contains(e.relatedTarget))highlight(false)};
 zone.ondrop=e=>{
   if(!fileDrag(e))return;
   e.preventDefault();highlight(false);
   const files=e.dataTransfer.files;
   if(files.length!==1){message.textContent='一次請拖入一張照片。';return}
   loadPhoto(files[0]);
 };
 picker.onchange=()=>{
   const file=picker.files[0];picker.value='';
   if(file)loadPhoto(file);
 };
 async function loadPhoto(file){
   target();
   if(!/^image\/(jpeg|png|webp)$/i.test(file.type)||file.size>12*1024*1024){message.textContent='請選擇 12 MB 以內的 JPG、PNG 或 WebP 圖片。';return}
   const id=++version;loading=true;busy();const url=URL.createObjectURL(file);
   message.textContent='正在讀取照片…';
   try{
     const img=new Image();img.src=url;await img.decode();
     if(id!==version)return;
     loading=false;cutout=null;phase='pending';source=img;gear.value='auto';adjusted=false;subject=0;choices=[];x=y=0;zoom.value=1.05;render();message.textContent=identity.avatar?'':'裁切範圍內沒有可分析的圖片，請調整位置。';
     separate(img,id);
   }catch{if(id===version){loading=false;if(phase==='pending')phase='failed';syncPhoto();}if(id===version)message.textContent='無法讀取這張照片，請換一張圖片。'}
   finally{URL.revokeObjectURL(url)}
 }
 $('f').addEventListener('reset',()=>{clear();field.value='';update()});
 update();render();
}
document.addEventListener('DOMContentLoaded',()=>{
 const section=document.querySelector('.personal').cloneNode(true);
 section.querySelectorAll('[id]').forEach(node=>node.id='b'+node.id);
 section.classList.add('secondPhoto');
 $('partnerFields').prepend(section);
 setupIdentity(identity,'');setupIdentity(partnerIdentity,'b');
});
// Export a self-contained PNG. Only include trainer measurements on explicit opt-in.
function photoSource(profile,prefix,full){
 if(!$(prefix+'showPhoto').checked||!profile.avatar)return null;
 if(full)return profile.original;
 const snap=el('canvas');snap.width=snap.height=320;
 snap.getContext('2d').drawImage(profile.avatar,0,0);
 return snap;
}
function drawPhoto(c,img,x,y,w,h){
 const scale=Math.min(w/img.width,h/img.height);
 const width=img.width*scale,height=img.height*scale;
 c.drawImage(img,x-width/2,y-height/2,width,height);
}
function duoPNG(h,players,score,full){
 const canvas=el('canvas');canvas.width=1080;canvas.height=h;
 const c=canvas.getContext('2d'),white='#fff',ink='#10254c';
 const story=h===1920,small=h===1080,top=story?185:48;
 const base=h-(story?425:278),start=top+(small?154:207);
 function rect(x,y,w,height,r,color){
  c.beginPath();c.roundRect(x,y,w,height,r);c.fillStyle=color;c.fill();
 }
 function label(txt,x,y,size,color=ink,width=910,align='center'){
  c.font='900 '+size+'px "Microsoft JhengHei","PingFang TC",sans-serif';c.fillStyle=color;
  c.textAlign=align;c.fillText(txt,x,y,width);
 }
 const bg=c.createLinearGradient(0,0,1080,h);
 bg.addColorStop(0,'#062b68');bg.addColorStop(.49,'#216dd6');bg.addColorStop(1,'#562f9b');
 rect(0,0,1080,h,0,bg);
 for(let k=0;k<13;k++){
   c.beginPath();c.arc(540,h*.48,260+k*48,0,Math.PI*2);
   c.lineWidth=2;c.strokeStyle='#ffffff15';c.stroke();
 }
 rect(24,24,1032,h-48,55,'#ffffff12');
 label('寶可夢配對   /   雙人契合度',540,top+37,36,white);
 label(score+'%',540,top+(small?129:166),small?96:124,'#ffdf54');
 for(const x of [250,830])label('✦',x,top+99,42,'#ffe876');
 players.forEach(({p,image,avatar,handle,v,measurements},i)=>{
   const x=53+i*496,mid=x+239;
   const tint=TC[p.t[0]];
   rect(x,start,478,base-start,36,white);
   const bottom=base-(small?143:182);
   const panel=c.createLinearGradient(x,start,x+460,bottom);
   panel.addColorStop(0,tint+'55');panel.addColorStop(1,'#eff7ff');
   rect(x+10,start+10,458,bottom-start-10,29,panel);
   label(handle||('第'+(i?'二':'一')+'位訓練家'),mid,start+57,32,ink,416);
   const y=start+72,space=bottom-y;
   if(avatar){
     const radius=Math.min(181,space*.228);
     const cy=y+radius+4;
     if(full){
       c.save();rect(mid-199,y,398,2*radius+6,18,'#ffffff99');
       drawPhoto(c,avatar,mid,cy,386,2*radius);c.restore();
     }else{
       rect(mid-radius-5,cy-radius-5,2*radius+10,2*radius+10,radius+5,white);
       c.save();c.beginPath();c.arc(mid,cy,radius,0,Math.PI*2);c.clip();
       c.drawImage(avatar,mid-radius,cy-radius,2*radius,2*radius);c.restore();
     }
   }
   const picSize=Math.min(409,space*(avatar ? .49 : .93));
   c.save();c.shadowColor='#13346f40';c.shadowOffsetY=10;c.shadowBlur=16;
   drawPhoto(c,image,mid,avatar?bottom-picSize*.52:y+space*.5,picSize,picSize);
   c.restore();
   label(p.n,mid,bottom+(small?48:60),small?40:46,ink,425);
   label((v===null?'自選寶可夢':'相似度 '+Math.round(v*100)+'%')+'   ·   '+p.t.map(t=>TYPE[t]).join('／'),mid,bottom+(small?87:110),28,'#224e96',424);
   label(measurements||no(p)+'  '+p.g,mid,base-(small?17:27),24,'#536887',418);
 });
 rect(495,(start+base)/2-45,90,90,45,'#ffdc42');label('×',540,(start+base)/2+21,58);
 const footer=base+26;
 rect(55,footer,970,207,32,'#f7fbff');
 label(score>=80?'默契十足':score>=60?'各有所長':'反差拍檔',101,footer+80,48,ink,620,'left');
 label('掃描 QR Code，找出你們的寶可夢',101,footer+146,31,'#2c5595',636,'left');
 const step=Math.floor(202/(QR.length+8)),size=(QR.length+8)*step;
 const qx=892-size/2,qy=footer+Math.floor((207-size)/2);
 rect(qx,qy,size,size,0,white);
 c.fillStyle=ink;
 QR.forEach((row,y)=>row.split('').forEach((bit,x)=>{if(bit==='1')c.fillRect(qx+(x+4)*step,qy+(y+4)*step,step,step)}));
 return new Promise((ok,fail)=>canvas.toBlob(b=>b?ok(b):fail(Error('PNG')),'image/png'));
}
async function resultPNG(p,v,trainer,illustrated){
  const full=$('originalPhoto').checked;
  const handle=$('shareIG').checked?identity.handle:"",avatar=photoSource(identity,'',full);
  const partner=duo,other=second;
  const score=partner?bond(p,partner.p).score:0;
  const right=other?.chosen?{handle:'第二位 · 自選',avatar:null}:partner?{handle:$('shareIG2').checked?partnerIdentity.handle:'',avatar:photoSource(partnerIdentity,'b',full)}:null;
  const settings={h:$('shareHeight').checked,w:$('shareWeight').checked,ratio:Number($('ratio').value),member:duo,owner:user};
  const style=illustrated?'art':'home';
  if(location.protocol==='file:'){
    const key='offline'+style;
    if(!window[key]) await new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='offline-'+style+'.js';script.onload=resolve;script.onerror=reject;document.head.append(script);
    });
  }
  async function getImage(mon){
    const image=new Image();
    image.src=location.protocol==='file:'?'data:image/webp;base64,'+window['offline'+style][mon.id]:style+'/'+mon.id+'.webp';
    await image.decode();return image;
  }
  const img=await getImage(p);
  if(partner){
    const dimensions=u=>[settings.h?+(u.h*100).toFixed(1)+' 公分':'',settings.w?u.w+' 公斤':''].filter(Boolean).join(' · ');
    return duoPNG(settings.ratio,[
      {p,v,image:img,avatar,handle,measurements:dimensions(trainer)},
      {...right,p:partner.p,v:partner.v,image:await getImage(partner.p),measurements:other.chosen?null:dimensions(other)}
    ],score,full);
  }
  const h=settings.ratio,story=h===1920,offset=story?165:0;
  const canvas=el('canvas');canvas.width=1080;canvas.height=h;
  const c=canvas.getContext('2d'),ink='#10254c',white='#fff',tone=TC[p.t[0]];
  function rect(x,y,w,height,r,color){
    c.beginPath();c.roundRect(x,y,w,height,r);c.fillStyle=color;c.fill();
  }
  function label(text,x,y,size,color=ink,width=930,align='center'){
    c.font='900 '+size+'px "Microsoft JhengHei","PingFang TC",sans-serif';c.textAlign=align;c.fillStyle=color;c.fillText(text,x,y,width);
  }
  const sky=c.createLinearGradient(60,0,1060,h);
  sky.addColorStop(0,'#10224b');sky.addColorStop(.37,tone);sky.addColorStop(.76,TC[p.t[1]]||'#3969c7');sky.addColorStop(1,'#101b3b');
  rect(0,0,1080,h,0,sky);
  const base=h-422-offset;let center=(base+138+offset)/2;
  for(let i=0;i<19;i++){
    c.save();c.translate(540,center);c.rotate(i*2*Math.PI/19);
    c.fillStyle='#ffffff0f';c.beginPath();c.moveTo(0,0);c.lineTo(1220,-100);c.lineTo(1220,100);c.fill();c.restore();
  }
  if(p.shiny){
    const sheen=c.createLinearGradient(0,0,1080,h);
    ['#5bfff941','#fff16765','#ff84d776','#80aaff40','#6bf6cc88'].forEach((s,i)=>sheen.addColorStop(i/4,s));
    rect(0,0,1080,h,0,sheen);
  }
  rect(26,26,1028,h-52,52,'#ffffff37');
  rect(39,39,1002,h-78,44,'#091b3838');
  rect(60,64+offset,960,82,41,'#0d234bdb');
  label(handle||'寶可夢配對',95,120+offset,38,white,640,'left');
  label(no(p),980,120+offset,34,'#ffe78b',265,'right');
  const radius=Math.min(338,(base-168)*(h===1080?.405:.39));
  function coin(x,r,source,clip){
    rect(x-r-12,center-r-12,r*2+24,r*2+24,r+12,'#ffffff51');
    rect(x-r,center-r,2*r,2*r,r,'#ffffffdd');
    c.save();c.beginPath();c.arc(x,center,r,0,Math.PI*2);
    if(clip&&full){
      rect(x-r,center-r,2*r,2*r,22,'#fff');
      drawPhoto(c,source,x,center,2*r-10,2*r-10);c.restore();return;
    }
    if(clip)c.clip();else{c.shadowColor='#13244d44';c.shadowBlur=25;c.shadowOffsetY=16}
    const d=clip?r:r*1.06;
    c.drawImage(source,x-d,center-d,d*2,d*2);c.restore();
  }
  if(avatar){
    if(story){
      const mid=center-55;
      const prev=center;center=mid-226;coin(540,185,avatar,true);
      center=mid+222;coin(540,213,img,false);center=prev;
      label('×',540,mid+4,48,white);
    }else{
      coin(293,Math.min(194,radius),avatar,true);coin(787,Math.min(194,radius),img,false);
      label('×',540,center+23,72,white);
    }
  }else coin(540,radius,img,false);
  for(const [x,y] of [[127,center-195],[946,center+175],[827,center-204],[230,center+191]])label('✦',x,y,51,'#ffe889');
  const special=[p.shiny?'異色':'',kinds[p.kind]||'',p.r===1?'傳說':p.r===2?'幻之寶可夢':''].filter(Boolean).join(' · ');
  if(h>1080){rect(292,base-118,496,66,33,'#10254cdb');label(special||'我的寶可夢夥伴',540,base-73,34,white,456)}
  rect(53,base,974,365+offset,38,'#f7fbff');
  rect(350,base-40,380,80,40,'#ffdc43');label('相似度 '+Math.round(v*100)+'%',540,base+16,42);
  const text=(str,y,size,color=ink)=>label(str,96,base+y,size,color,657,'left');
  text(p.n,128,72);text(p.t.map(i=>TYPE[i]).join('／')+'屬性 · '+p.g,183,32,'#295493');
  text(character(p,settings.owner).title+'  ·  '+sizeText(p),233,30);
  const privacy=[];
  if(trainer&&settings.h)privacy.push('身高 '+ +(trainer.h*100).toFixed(1)+' 公分');
  if(trainer&&settings.w)privacy.push('體重 '+trainer.w+' 公斤');
  text(privacy.length?'我的'+privacy.join(' · '):'我是哪一隻寶可夢？',282,29,'#485c7e');
  text(settings.member?'與'+settings.member.p.n+'的契合度 '+bond(p,settings.member.p).score+'%':'掃描 QR Code，看看你像誰',328,27,'#295493');
  const step=Math.floor(224/(QR.length+8)),width=(QR.length+8)*step;
  rect(772,base+80,width,width,0,white);
  c.fillStyle='#0e1d3c';QR.forEach((row,y)=>row.split('').forEach((bit,x)=>{if(bit==='1')c.fillRect(772+(x+4)*step,base+80+(y+4)*step,step,step)}));
  return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG')),'image/png'));
}
function shareControls(p,v,trainer){
  const group=el('div','share'),row=el('div','actions'),status=el('span','feedback');
  const settings=el('div','shareSettings');
  const toggle=el('summary','','IG 與隱私設定（選填）');
  const panel=el('details','previewOptions',toggle,group);
  const socials=duo&&!second.chosen?[identity.social,partnerIdentity.social]:[identity.social];
  socials.forEach((node,i)=>{
    node.hidden=false;
    node.querySelector('label').firstChild.nodeValue=(duo?(i?'第二位':'第一位')+' · ':'')+'IG 帳號（選填）';
  });
  const ratio=el('select');ratio.id='ratio';ratio.setAttribute('aria-label','卡片比例');
  opts(ratio,'正方形 1:1',[[1350,'IG 貼文 4:5'],[1920,'IG 限時動態 9:16']]);ratio.options[0].value='1080';
  const options=el('div','checks');
  const fields=duo&&!second.chosen?[['shareAvatar','第一位照片'],['shareAvatar2','第二位照片'],['shareIG','第一位 IG'],['shareIG2','第二位 IG'],['shareHeight','雙方身高'],['shareWeight','雙方體重']]:[['shareIG','IG 帳號'],['shareHeight','身高'],['shareWeight','體重'],['shareAvatar','照片']];
  fields.push(['originalPhoto','完整原照（不裁切）']);
  for(const [id,title] of fields){
    const input=el('input');input.type='checkbox';input.id=id;input.checked=sharePrefs[id]??(id==='shareIG2');
    const target=id==='shareAvatar'?'showPhoto':id==='shareAvatar2'?'bshowPhoto':null;
    if(target)input.checked=$(target).checked;
    input.onchange=()=>{sharePrefs[id]=input.checked;if(target)$(target).checked=input.checked;status.textContent=''};
    const wrap=el('label','',input,title);
    if(id==='shareAvatar')wrap.hidden=!identity.avatar;
    if(id==='shareAvatar2')wrap.hidden=!partnerIdentity.avatar;
    if(id==='originalPhoto')wrap.hidden=!(identity.avatar||duo&&!second.chosen&&partnerIdentity.avatar);
    options.append(wrap);
  }
  $('showPhoto').onchange=()=>{$('shareAvatar').checked=$('showPhoto').checked};
  $('bshowPhoto').onchange=()=>{if($('shareAvatar2'))$('shareAvatar2').checked=$('bshowPhoto').checked};
  ratio.value=sharePrefs.ratio;ratio.onchange=()=>sharePrefs.ratio=ratio.value;
  settings.append(...socials,el('strong','','分享卡顯示內容'),options);
  if(identity.avatar||(duo&&!second.chosen&&partnerIdentity.avatar))settings.append(el('p','notice','照片會保留背景。勾選「完整原照」會顯示裁切範圍外的內容，分享前請先預覽。'));
  status.setAttribute('role','status');
  const filename=duo?p.n+'-'+duo.p.n+'-雙人契合度.png':p.n+'-配對結果.png';
  const native=!!navigator.canShare?.({files:[new File(['x'],filename,{type:'image/png'})]});
  function action(title,path,kind){
    const b=el('button',kind,title);b.type='button';
    b.insertAdjacentHTML('afterbegin','<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>');
    b.onclick=async event=>{
      if(!dialog.open||!ready||img.hidden||!img.complete||!img.naturalWidth)return;
      if(event.detail>1)return;
      const png=ready;
      status.textContent='正在製作圖片…';b.disabled=true;
      try{
        if(kind==='copy'){
          if(!navigator.clipboard?.write||!window.ClipboardItem)throw Error('clipboard');
          await navigator.clipboard.write([new ClipboardItem({'image/png':png})]);
          status.textContent='已複製分享卡，可直接貼上。';
        }else if(kind==='save'){
          const a=el('a');a.href=URL.createObjectURL(png);a.download=filename.replace('.png','-1080x'+img.naturalHeight+'.png');
          document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
          status.textContent='已開始下載 PNG 圖片';
        }else{
          await navigator.share({files:[new File([png],filename,{type:'image/png'})]});
          status.textContent='已開啟分享';
        }
      }catch(error){

        status.textContent=error.name==='AbortError'?'':kind==='save'?'圖片製作失敗，請重新整理後再試。':'無法'+title+'，請改用下載圖片。';
      }finally{b.disabled=!ready}
    };
    row.append(b);
  }
  action('複製','M8 8H21V21H8ZM4 16H3V3H16V4','copy');
  action('下載','M12 3V15M7 10L12 15 17 10M3 16V21H21V16','save');
  if(native)action('分享','M12 15V3M7 8L12 3 17 8M5 11H3V21H21V11H19','native');

  const primary=el('button','quickShare','預覽分享卡');
  primary.type='button';primary.setAttribute('aria-haspopup','dialog');
  const close=el('button','closePreview','關閉');close.type='button';
  const title=el('strong','',duo?'雙人分享卡預覽':'分享卡預覽');
  const img=new Image();img.alt='配對分享圖預覽';
  group.append(settings);
  const styleSwitch=modeButton(),dimensions=el('small','dimensions');
  const dialog=el('dialog','shareDialog',el('div','previewTitle',title,close),el('div','previewFormats',ratio,styleSwitch),img,dimensions,panel,status,row);
  styleSwitch.addEventListener('stylechange',refresh);
  ratio.onchange=()=>{sharePrefs.ratio=ratio.value;refresh()};
  dialog.setAttribute('aria-label','分享卡預覽');
  let ready=null,version=0,timer,url;
  function resetPreview(){
    clearTimeout(timer);version++;ready=null;dimensions.textContent='';
    row.hidden=true;
    for(const b of row.children)b.disabled=true;
    img.hidden=true;img.removeAttribute('src');
    if(url)URL.revokeObjectURL(url);
    url=null;
  }
  function refresh(){
    resetPreview();
    status.textContent='正在製作預覽…';
    const current=version;
    timer=setTimeout(async()=>{
      try{
        const blob=await resultPNG(p,v,trainer,flat);
        if(current!==version||!dialog.isConnected)return;
        url=URL.createObjectURL(blob);img.src=url;
        await img.decode();
        if(current!==version||!dialog.open)return;
        img.hidden=false;status.textContent='';
        dimensions.textContent=img.naturalWidth+' × '+img.naturalHeight+' px';
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        if(current!==version||!dialog.open)return;
        ready=blob;row.hidden=false;
        for(const b of row.children)b.disabled=false;
      }catch{
        if(current===version)status.textContent='無法產生預覽，請關閉後重試。';
      }
    },90);
  }
  settings.addEventListener('input',refresh);

  close.onclick=()=>dialog.close();
  dialog.onclose=()=>{resetPreview();panel.open=false};
  primary.onclick=()=>{refresh();dialog.showModal()};
  return el('div','sharePanel',primary,dialog);
}
