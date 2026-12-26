const book=new Map(pairs.flat().map(p=>[p.id,p]));
function stored(key){
 try{const value=JSON.parse(localStorage.getItem(key));return Array.isArray(value)?value:[]}catch{return []}
}
const stars=new Set(stored('pm-stars').filter(id=>book.has(id)));
let records=stored('pm-log').filter(r=>r&&book.has(r.id)).slice(0,10);
if(stored('pm-log').length>10)persist();
function persist(){
 try{localStorage.setItem('pm-stars',JSON.stringify([...stars]));localStorage.setItem('pm-log',JSON.stringify(records))}
 catch{$('storageHelp').textContent='瀏覽器已停用儲存，本次資料只能暫時保留。'}
}
function button(text,click,cls=''){
 const b=el('button',cls,text);b.type='button';b.onclick=click;return b;
}
function removeSavedPhoto(id){
 try{localStorage.removeItem('pm-photo-'+id)}catch{}
}
function savedPhoto(id){
 try{const src=localStorage.getItem('pm-photo-'+id);return src?.startsWith('data:image/jpeg;base64,')?src:null}catch{return null}
}
function fav(p,trainer){
 const b=button('',()=>{
   if(stars.has(p.id)){stars.delete(p.id);removeSavedPhoto(p.id)}
   else{
     stars.add(p.id);
     if(trainer?.avatar&&confirm('要一起保存裁切後的大頭貼嗎？只存於此瀏覽器，使用同一個瀏覽器的人也能看到。取消則只收藏寶可夢。')){
       const small=el('canvas');small.width=small.height=160;
       const ctx=small.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,160,160);ctx.beginPath();ctx.arc(80,80,80,0,2*Math.PI);ctx.clip();ctx.drawImage(trainer.avatar,0,0,160,160);
       try{localStorage.setItem('pm-photo-'+p.id,small.toDataURL('image/jpeg',.83))}
       catch{alert('瀏覽器空間不足或停用儲存，無法保存照片。')}
     }
   }
   persist();document.querySelectorAll('[data-fav="'+p.id+'"]').forEach(refreshFav);
   if(!$('shelf').hidden)renderShelf();
 },'fav');
 b.dataset.fav=p.id;refreshFav(b);return b;
}
function refreshFav(b){
 const p=book.get(+b.dataset.fav),on=stars.has(p.id);
 b.textContent=on?'★':'☆';b.setAttribute('aria-pressed',on);b.setAttribute('aria-label',(on?'取消收藏':'收藏')+p.n);
 b.title=b.getAttribute('aria-label');
}
function recordMatch(){
 const row={id:last[0].p.id,score:Math.round(last[0].v*100),time:Date.now()};
 if(duo){row.partner=duo.p.id;row.bond=bond(last[0].p,duo.p).score}
 records.unshift(row);records=records.slice(0,10);persist();
}
function renderShelf(){
 $('savedTitle').textContent='我的收藏（'+stars.size+'）';
 $('savedGrid').replaceChildren(...Array.from(stars,id=>tile(book.get(id))));
 for(const card of $('savedGrid').children){
   const id=card.querySelector('[data-fav]').dataset.fav,src=savedPhoto(id);
   if(!src)continue;
   const avatar=new Image();avatar.src=src;avatar.alt='收藏的大頭貼';
   card.append(el('div','savedFace',avatar,button('移除照片',()=>{removeSavedPhoto(id);renderShelf()})));
 }
 if(!stars.size)$('savedGrid').append(el('p','empty','點選圖鑑或配對結果上的星號，就能收藏寶可夢。'));
 $('logList').replaceChildren(...records.map(r=>{
   const p=book.get(r.id),q=book.get(r.partner);
   const item=button('',()=>detail(p),'logEntry');
   item.append(art(p),el('span','',p.n+(q?' ＋ '+q.n:''),el('small','',new Date(r.time).toLocaleString('zh-TW'))),el('b','',q?'契合 '+r.bond+'%':r.score+'%'));
   return item;
 }));
 $('clearLog').disabled=!records.length;
 if(!records.length)$('logList').append(el('p','empty','還沒有配對紀錄。完成測驗後，結果會出現在這裡。'));
}
function tile(p){
 const main=button('',()=>detail(p),'tileBody');main.setAttribute('aria-label','查看'+p.n+'詳情');
 main.append(el('small','',no(p)),art(p),el('strong','',p.n),el('div','',...p.t.map(t=>ty(t))),el('small','',sizeText(p)));
 const card=el('article','tile'+(p.shiny?' foil':''),main,fav(p));card.style.setProperty('--hue',TC[p.t[0]]);return card;
}
function familyTree(p){
 const species=p.base||p.id;
 let root=species;
 while(PARENTS[root])root=PARENTS[root];
 function branch(id){
   const mon=D[id-1],b=button('',()=>detail(mon),id===species?'selected':'');
   b.append(art(mon),el('span','',mon.n));
   const node=el('li','',b),kids=D.filter(m=>PARENTS[m.id]===id);
   if(kids.length)node.append(el('ul','',...kids.map(m=>branch(m.id))));
   return node;
 }
 return el('ul','branch',branch(root));
}
function detail(p){
 const panel=$('drawer'),species=p.base||p.id,header=el('div','dialogTop',el('strong','',no(p)),fav(p),button('關閉',()=>panel.close()));
 const choices=el('select');choices.setAttribute('aria-label','選擇型態');
 for(const pair of pairs)if((pair[0].base||pair[0].id)===species){
    const mon=pair[p.shiny?1:0];choices.add(new Option(mon.n,mon.id,false,p.id===mon.id));
 }
 choices.onchange=()=>detail(book.get(+choices.value));
 const alternate=button(p.shiny?'查看一般色':'✦ 查看異色',()=>detail(book.get(p.id+(p.shiny?-20000:20000))),'switchColor');
 const stats=el('div','stats');
 p.s6.forEach((v,i)=>{const meter=el('progress');meter.max=255;meter.value=v;stats.append(el('div','breakRow',['HP','攻擊','防禦','特攻','特防','速度'][i],meter,el('b','',String(v))))});
 const top=el('div','specimen',art(p),el('div','',el('h2','',p.n),...formTag(p),...p.t.map(t=>ty(t)),el('p','',p.g+' · '+sizeText(p)),el('small','',COLOR[p.c]+'色 · '+SHAPE[p.s]+' · 第 '+p.gen+' 世代')));
 top.style.setProperty('--hue',TC[p.t[0]]);
 panel.replaceChildren(header,top,el('div','chooser',choices,alternate),el('h3','','種族值'),stats,el('h3','','物種進化樹'),familyTree(p),el('div','references',languageMenu(p),link(p,'神奇寶貝百科')));
 if(!panel.open)panel.showModal();
 panel.scrollTop=0;
}
function goPage(id){
 if(opening)opening.finish();
 for(const key of ['quiz','dex','journal'])$(key).setAttribute('aria-pressed',key===id);
 $('catalog').hidden=id!=='dex';$('shelf').hidden=id!=='journal';
 document.querySelector('.cols').hidden=id!=='quiz';document.querySelector('header').hidden=id!=='quiz';
 if(id==='journal')renderShelf();if(id==='dex')list();
 window.scrollTo(0,0);
}
function setupBook(){
 $('homeLink').onclick=e=>{
   if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
   e.preventDefault();
   $('reset').click();
   $('q').value='';$('ft').selectedIndex=$('so').selectedIndex=$('dexForm').selectedIndex=$('dexTone').selectedIndex=0;lim=60;
   goPage('quiz');
   window.scrollTo(0,0);
 };
 for(const id of ['quiz','dex','journal'])$(id).onclick=()=>goPage(id);
 $('clearLog').onclick=()=>{if(confirm('要清除本機所有配對紀錄嗎？收藏會保留。')){records=[];persist();renderShelf()}};
 $('drawer').onclick=e=>{if(e.target===$('drawer')&&e.clientX<$('drawer').getBoundingClientRect().left)$('drawer').close()};
}
