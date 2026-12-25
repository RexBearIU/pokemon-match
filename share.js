const identity={handle:'',avatar:null,features:null,busy:false};
function setupIdentity(){
 const field=$('ig'),picker=$('photo'),thumb=$('avatar'),message=$('photoMsg'),link=$('igLink'),zoom=$('zoom');
 let source=null,version=0,x=0,y=0,drag=null;
 function update(){
   const raw=field.value.trim();
   const match=raw.match(/^(?:(?:https?:\/\/)?(?:www\.)?instagram\.com\/|@)?([a-zA-Z0-9_.]{1,30})\/?(?:\?[^\s]*)?$/i);
   const valid=match&&!/^\.|\.$|\.\./.test(match[1])&&!/^(p|reel|stories|explore|direct|accounts)$/i.test(match[1]);
   identity.handle=valid?'@'+match[1]:'';
   field.setCustomValidity(!raw||valid?'':'請輸入 IG 帳號或個人頁網址');
   $('igWarning').hidden=!raw||!!valid;
   link.hidden=!valid;
   if(valid)link.href='https://www.instagram.com/'+match[1]+'/';
   else link.removeAttribute('href');
 }
 let timer,cutout=null,phase='',loading=false;
 const preview=$('sample'),only=$('personOnly');
 const context=preview.getContext('2d');
 function busy(){
   identity.busy=loading||!!(identity.avatar&&$('usePhoto').checked&&only.checked&&phase==='pending');
   const btn=document.querySelector('#f .go');btn.disabled=identity.busy;
   btn.setAttribute('aria-busy',String(identity.busy));
 }
 async function separate(img,id){
   try{
    const foreground=await isolatePerson(img);
    if(id!==version)return;
    cutout=foreground;phase=cutout?'ready':'empty';
   }catch(err){if(id!==version)return;phase='failed';console.warn('人物分割無法使用',err)}
   render();
 }
 let geometry;
 only.onchange=syncPhoto;
 document.getElementById('f').addEventListener('submit',()=>clearTimeout(timer),true);
 function syncPhoto(){
   $('options').hidden=!identity.avatar;
   busy();
   const active=identity.avatar&&$('usePhoto').checked;
   preview.parentElement.hidden=!active;
   context.clearRect(0,0,320,320);
   if(active&&only.checked&&cutout)context.drawImage(cutout,...geometry);
   if(active&&!only.checked)context.drawImage(thumb,0,0);
   const data=active?describePhoto(preview,true):null;
   identity.features=data;preview.hidden=!data;
   const note=phase==='pending'?'正在裝置上分離人物…':phase==='failed'?'人物分割無法使用。':cutout?'裁切範圍內沒有人物。':'未偵測到人物。';
   $('palette').textContent=data?'採樣色調 · '+palette(data)+'（25 分）':!active?'':note+(phase==='pending'?'':'照片暫不計分。取消勾選可改用整張裁切圖。');
   clearTimeout(timer);
   if(last.length)timer=setTimeout(()=>{if(last.length)rankMatches()},120);
 }
 $('usePhoto').onchange=syncPhoto;
 function render(){
   const ctx=thumb.getContext('2d');
   ctx.clearRect(0,0,320,320);
   thumb.hidden=!source;$('placeholder').toggleAttribute('hidden',!!source);
   $('crop').hidden=!source;
   $('upload').textContent=source?'更換照片':'上傳照片';
   if(!source){identity.avatar=null;syncPhoto();return}
   const factor=320/Math.min(source.width,source.height)*Number(zoom.value);
   const w=source.width*factor,h=source.height*factor;
   const limit=(d,n)=>Math.max(-d,Math.min(d,n));
   x=limit((w-320)/2,x);y=limit((h-320)/2,y);
   
   geometry=[(320-w)/2+x,(320-h)/2+y,w,h];ctx.drawImage(source,...geometry);
   identity.avatar=describePhoto(thumb,true)?thumb:null;syncPhoto();
 }
 function clear(){
   ++version;loading=false;cutout=null;phase='';source=null;picker.value='';message.textContent='';zoom.value=1;x=y=0;render();
 }
 field.oninput=update;
 field.onblur=()=>{if(identity.handle)field.value=identity.handle};
 $('upload').onclick=()=>picker.click();
 $('remove').onclick=clear;
 zoom.oninput=render;
 thumb.onpointerdown=e=>{e.preventDefault();thumb.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,x,y]};
 thumb.onlostpointercapture=()=>drag=null;thumb.onpointercancel=()=>drag=null;
 thumb.onpointermove=e=>{
   if(!drag||!thumb.hasPointerCapture(e.pointerId))return;
   const ratio=320/thumb.clientWidth;
   x=drag[2]+(e.clientX-drag[0])*ratio;y=drag[3]+(e.clientY-drag[1])*ratio;render();
 };
 picker.onchange=async()=>{
   const file=picker.files[0];if(!file)return;
   picker.value='';
   if(!/^image\/(jpeg|png|webp)$/i.test(file.type)||file.size>12*1024*1024){message.textContent='請選擇 12 MB 以內的 JPG、PNG 或 WebP 圖片。';return}
   const id=++version;loading=true;busy();const url=URL.createObjectURL(file);
   message.textContent='正在讀取照片…';
   try{
     const img=new Image();img.src=url;await img.decode();
     if(id!==version)return;
     loading=false;cutout=null;phase='pending';source=img;x=y=0;zoom.value=1.2;render();message.textContent=identity.avatar?'':'裁切範圍內沒有可分析的圖片，請調整位置。';
     separate(img,id);
   }catch{if(id===version){loading=false;if(phase==='pending')phase='failed';syncPhoto();}if(id===version)message.textContent='無法讀取這張照片，請換一張圖片。'}
   finally{URL.revokeObjectURL(url)}
 };
 $('f').addEventListener('reset',()=>{clear();field.value='';update()});
 update();render();
}
document.addEventListener('DOMContentLoaded',setupIdentity);
// Export a self-contained PNG. Only include trainer measurements on explicit opt-in.
async function resultPNG(p,v,trainer,illustrated){
  const handle=identity.handle,avatar=$('showPhoto').checked?identity.avatar:null;
  const style=illustrated?'art':'home';
  const img=new Image();
  if(location.protocol==='file:'){
    const key='offline'+style;
    if(!window[key]) await new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='offline-'+style+'.js';script.onload=resolve;script.onerror=reject;document.head.append(script);
    });
    img.src='data:image/webp;base64,'+window[key][p.id];
  }else img.src=style+'/'+p.id+'.webp';
  await img.decode();
  const canvas=el('canvas');canvas.width=1080;canvas.height=1080;
  const c=canvas.getContext('2d'),ink='#112e58',blue='#145ad0',white='#fff',tone=TC[p.t[0]];
  function rect(x,y,w,h,r,color){
    c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill();
  }
  function label(text,x,y,size,color=ink,width=930){
    c.font='900 '+size+'px "Microsoft JhengHei","PingFang TC",sans-serif';c.textAlign='center';c.fillStyle=color;c.fillText(text,x,y,width);
  }
  const sky=c.createLinearGradient(0,0,1080,690);
  sky.addColorStop(0,'#173db5');sky.addColorStop(.52,'#188cf6');sky.addColorStop(1,tone);
  rect(0,0,1080,1080,0,sky);
  for(let a=0;a<24;a++){
    c.save();c.translate(540,440);c.rotate(a*Math.PI/12);c.beginPath();c.moveTo(0,0);c.lineTo(-60,-850);c.lineTo(60,-850);c.fillStyle='#ffffff10';c.fill();c.restore();
  }
  rect(32,32,1016,1016,56,'#ffffff22');
  rect(46,610,988,424,46,white);
  label(handle||'我是哪一隻寶可夢？',540,119,54,white,876);
  for(const [x,y,s] of [[181,315,70],[832,475,52],[905,237,78],[247,510,42]])label('✦',x,y,s,'#ffeb61');
  if(avatar){
    for(const x of [289,791]){
      rect(x-214,166,428,428,214,'#ffffff55');
      rect(x-196,184,392,392,196,'#f0f9ff');
    }
    c.save();c.beginPath();c.arc(289,380,187,0,Math.PI*2);c.clip();
    c.drawImage(avatar,102,193,374,374);c.restore();
    c.drawImage(img,584,173,414,414);
    rect(491,331,98,98,49,'#ffdf3b');label('×',540,401,66);
  }else{
  rect(282,147,516,516,258,'#ffffff48');
  rect(307,172,466,466,233,'#ffffffb0');
  c.save();c.shadowColor='#0d2e6555';c.shadowBlur=26;c.shadowOffsetY=20;
  c.drawImage(img,275,130,530,530);c.restore();
  }
  rect(382,608,316,78,39,'#ffde38');
  label('相似度 '+Math.round(v*100)+'%',540,663,43);
  label(p.n,540,790,94,ink,875);
  label(no(p)+'   ·   '+p.g+'   ·   '+p.t.map(t=>TYPE[t]).join('／')+'屬性',540,859,36,blue);
  label('寶可夢身高 '+p.h+' 公尺    體重 '+(p.giant?'不明':p.w+' 公斤'),540,923,32,'#526681');
  label(trainer?'我的身高 '+ +(trainer.h*100).toFixed(1)+' 公分    體重 '+trainer.w+' 公斤':'寶可夢配對  ·  來測測你像哪一隻！',540,987,32,ink);
  return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG')),'image/png'));
}
function shareControls(p,v,trainer){
  const group=el('div','share'),row=el('div','actions'),status=el('span','feedback');
  const include=el('input');include.type='checkbox';
  status.setAttribute('role','status');
  const filename=p.n+'-配對結果.png';
  const native=!!navigator.canShare?.({files:[new File(['x'],filename,{type:'image/png'})]});
  function action(title,path,kind){
    const b=el('button',kind,title);b.type='button';
    b.insertAdjacentHTML('afterbegin','<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>');
    b.onclick=async()=>{
      const png=resultPNG(p,v,include.checked?trainer:null,flat);
      status.textContent='正在製作圖片…';b.disabled=true;
      try{
        if(kind==='copy'){
          if(!navigator.clipboard?.write||!window.ClipboardItem)throw Error('clipboard');
          await navigator.clipboard.write([new ClipboardItem({'image/png':png})]);
          status.textContent='已複製，可直接貼上！';
        }else if(kind==='save'){
          const a=el('a');a.href=URL.createObjectURL(await png);a.download=filename;
          document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
          status.textContent='已開始下載 PNG 圖片';
        }else{
          await navigator.share({files:[new File([await png],filename,{type:'image/png'})]});
          status.textContent='已開啟分享';
        }
      }catch(error){
        await png.catch(()=>{});
        status.textContent=error.name==='AbortError'?'':kind==='save'?'圖片製作失敗，請重新整理後再試。':'無法'+title+'，請改用下載圖片。';
      }finally{b.disabled=false}
    };
    row.append(b);
  }
  action('複製結果圖','M8 8H21V21H8ZM4 16H3V3H16V4','copy');
  action('下載圖片','M12 3V15M7 10L12 15 17 10M3 16V21H21V16','save');
  if(native)action('分享','M12 15V3M7 8L12 3 17 8M5 11H3V21H21V11H19','native');
  include.onchange=()=>status.textContent='';
  const preview=el('button','previewShare','預覽分享圖');preview.type='button';
  preview.onclick=async()=>{
    try{
      const png=await resultPNG(p,v,include.checked?trainer:null,flat);
      const img=new Image();img.src=URL.createObjectURL(png);img.alt='配對分享圖預覽';
      const close=el('button','','關閉預覽'),dialog=el('dialog','shareDialog',img,close);
      close.onclick=()=>dialog.close();
      dialog.onclose=()=>{URL.revokeObjectURL(img.src);dialog.remove()};
      document.body.append(dialog);dialog.showModal();
    }catch{status.textContent='無法產生預覽，請重試。'}
  };
  group.append(row,el('div','shareFoot',el('label','',include,'圖中包含我的身高體重'),preview,status));
  return group;
}





