// Export a self-contained PNG. Only include trainer measurements on explicit opt-in.
async function resultPNG(p,v,trainer,illustrated){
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
  label('我是哪一隻寶可夢？',540,119,54,white);
  for(const [x,y,s] of [[181,315,70],[832,475,52],[905,237,78],[247,510,42]])label('✦',x,y,s,'#ffeb61');
  rect(282,147,516,516,258,'#ffffff48');
  rect(307,172,466,466,233,'#ffffffb0');
  c.save();c.shadowColor='#0d2e6555';c.shadowBlur=26;c.shadowOffsetY=20;
  c.drawImage(img,275,130,530,530);c.restore();
  rect(382,608,316,78,39,'#ffde38');
  label('相似度 '+Math.round(v*100)+'%',540,663,43);
  label(p.n,540,790,94,ink,875);
  label(no(p)+'   ·   '+p.g+'   ·   '+p.t.map(t=>TYPE[t]).join('／')+'屬性',540,859,36,blue);
  label('寶可夢身高 '+p.h+' 公尺    體重 '+p.w+' 公斤',540,923,32,'#526681');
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
  group.append(row,el('div','shareFoot',el('label','',include,'圖中包含我的身高體重'),status));
  return group;
}
