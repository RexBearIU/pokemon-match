let duo=null,second=null,paired=false;
function answers(prefix=''){
 const value=id=>$(prefix+id).value;
 const u={h:+value('h')/100,w:+value('w'),tone:value('tone'),evolution:value('evolution')};
 for(const key of ['c','p',...Object.keys(LIFE)])u[key]=value(key);
 return u;
}
// The preview is a draft. It never records a match or changes an existing ranking.
let guessTimer,rolls=[],guessEpoch=0;
let examples=[];
function shuffleExamples(){
 // Keep a pair stable during editing, and avoid the prior pair on refresh.
 let previous=examples.map(p=>p.id);
 if(!previous.length)try{previous=(sessionStorage.getItem('pm-examples')||'').split(',').map(Number)}catch{}
 const pool=D.filter(p=>!previous.includes(p.id));
 const pick=()=>pool.splice(Math.floor(Math.random()*pool.length),1)[0];
 examples=[pick(),pick()];
 try{sessionStorage.setItem('pm-examples',examples.map(p=>p.id).join(','))}catch{}
}
const compactGuess=matchMedia('(max-width:900px)');
function positionGuess(){
 const panel=$('mystery');
 if(paired||compactGuess.matches)$('err').before(panel);
 else $('res').before(panel);
}
function draft(prefix){
 const u=answers(prefix),index=prefix?1:0;
 u.photo=(index?partnerIdentity:identity).features;
 if(u.tone==='lucky')u.roll=rolls[index]??=(Math.random()<1/16?'shiny':'normal');
 return u;
}
function updateGuess(){
 if(opening||!$('mystery'))return;
 const panel=$('mystery'),epoch=++guessEpoch;
 const profiles=paired?[draft(''),draft('b')]:[draft('')];
 const grid=panel.querySelector('.shadows');
 grid.classList.toggle('twoShadows',paired);
 const items=profiles.map((u,i)=>{
   const complete=u.photo?.artwork||u.h>=.3&&u.h<=2.72&&u.w>=2&&u.w<=650;
   const manual=i&&directPartner();
   const busy=!manual&&(i?partnerIdentity:identity).busy;
   const match=manual?picked:complete&&!busy?matchForms(u)[0].p:null;
   const frame=el('div','shadowFrame');
   const img=art(match||examples[i],'mysteryArt');
   img.alt='';img.draggable=false;
   img.onerror=()=>{if(epoch===guessEpoch)img.remove()};
   frame.append(img,el('span','mysteryMark','?'));
   const item=el('div','mysteryItem',frame);
   const status=manual?(picked?'自選':'待選擇'):busy?'分析中':match?'待揭曉':'示意剪影';
   if(paired)item.append(el('small','',(i?'第二位':'第一位')+' · '+status));
   return item;
 });
 grid.replaceChildren(...items);
 const ready=profiles.every((u,i)=>i&&directPartner()?!!picked:u.photo?.artwork||u.h>=.3&&u.h<=2.72&&u.w>=2&&u.w<=650);
 panel.querySelector('h2').textContent=paired?'猜猜我們是誰？':'猜猜我是誰？';
 panel.querySelector('p').textContent=photosBusy()?'正在分析照片…':ready?(paired?'按「看看契合度」揭曉你們的夥伴。':'按「開始配對」揭曉答案。'):directPartner()?'填好第一位資料，再選一隻寶可夢。':'填好身高和體重，看看你的專屬剪影。';
}
function previewDraft(changed=true){
 if(!$('mystery'))return;
 if(changed&&last.length){
   stopOpening();last=[];rankings=[];duo=second=null;clearResult();
   setEditing(false);
 }
 const cols=$('f').closest('.cols');
 cols.classList.add('guessing');
 clearTimeout(guessTimer);
 guessTimer=setTimeout(updateGuess,110);
}
function hideGuess(){
 clearTimeout(guessTimer);
 $('f').closest('.cols').classList.remove('guessing');
}
function setupGuess(){
 shuffleExamples();positionGuess();compactGuess.addEventListener('change',positionGuess);
 $('f').addEventListener('input',e=>{
   if(!['photo','bphoto','showPhoto','bshowPhoto','zoom','bzoom'].includes(e.target.id))previewDraft();
 });
 $('f').addEventListener('reset',()=>{rolls=[];shuffleExamples();previewDraft(false)});
 updateGuess();
}
let chooseMode=false,picked=null;
function directPartner(){return paired&&chooseMode}
function setupPicker(){
 const switches=el('div','switches partnerMode');
 const custom=button('填寫資料',()=>setMode(false)),direct=button('自選寶可夢',()=>setMode(true));
 switches.setAttribute('role','group');switches.setAttribute('aria-label','第二位配對方式');
 switches.append(custom,direct);
 const panel=el('div','partnerPicker'),query=el('input'),choices=el('div','pickList'),note=el('small','sub');
 panel.id='partnerPicker';query.id='partnerSearch';query.type='search';query.placeholder='輸入名稱或圖鑑編號';
 query.setAttribute('aria-label','搜尋第二位的寶可夢');
 note.setAttribute('role','status');
 const more=button('顯示更多',()=>{limit+=12;render()});
 let limit=6;
 panel.append(query,note,choices,more);
 $('partnerTitle').append(switches);
 $('partnerFields').before(panel);
 function setMode(on){
   chooseMode=on;pasteTarget='';
   direct.setAttribute('aria-pressed',on);custom.setAttribute('aria-pressed',!on);
   panel.hidden=!on;$('partnerFields').hidden=on;
   $('err').textContent='';updateBusy();previewDraft();
   if(on)render();
 }
 function select(p){
   picked=p;query.value='';$('err').textContent='';render();previewDraft();
 }
 function render(){
   const q=query.value.trim().replace(/^#|^編號\s*/,'').replace(/mega\s*/ig,'超級');
   const numeric=/^\d+$/.test(q);
   choices.replaceChildren();query.hidden=!!picked;more.hidden=true;
   if(picked){
     note.textContent='第二位已選定，將依兩隻寶可夢的能力和屬性計算契合度。';
     const change=button('重選',()=>{select(null);query.focus()});
     choices.append(el('div','pickChosen',art(picked),el('div','',el('strong','',picked.n),el('small','',no(picked))),change));
     return;
   }
   const ids=[...stars,25,133,6,39,150,700,1,7,94,143,151,448];
   const list=q?[...book.values()].filter(p=>numeric?(p.base||p.id)===Number(q):p.n.includes(q))
       .sort((a,b)=>Number(b.n===q)-Number(a.n===q)||Number(!!a.shiny)-Number(!!b.shiny))
     :[...new Set(ids)].map(id=>book.get(id)).filter(Boolean);
   note.textContent=q?(list.length?'找到 '+list.length+' 種，點一下選取。':'查無結果，請換個名稱或編號。'):stars.size?'優先顯示我的收藏':'直接選一隻，或搜尋其他寶可夢。';
   for(const p of list.slice(0,limit)){
     const b=button('',()=>select(p),'pickOption');
     b.append(art(p),el('span','',p.n));b.title=no(p);choices.append(b);
   }
   more.hidden=limit>=list.length;
 }
 query.oninput=()=>{limit=6;render()};
 query.onkeydown=e=>{
   if(e.key==='Enter'&&!e.isComposing){e.preventDefault();choices.querySelector('button')?.click()}
 };
 $('f').addEventListener('reset',()=>{picked=null;limit=6;setMode(false)});
 setMode(false);
}
function setupDuo(){
 for(const key of ['c','d','k','m','p','social','habit']){
   const node=$(key).closest('label').cloneNode(true);
   node.querySelector('select').id='b'+key;
   $('secondPrefs').append(node);
 }
 for(const id of ['solo','together'])$(id).onclick=()=>{
   pasteTarget='';document.querySelectorAll('.pasteHere').forEach(e=>e.classList.remove('pasteHere'));
   paired=id==='together';updateBanner(paired);$('partner').hidden=!paired;
   $('solo').setAttribute('aria-pressed',!paired);$('together').setAttribute('aria-pressed',paired);
   $('submitLabel').textContent=paired?'看看契合度':'開始配對';
   $('firstTitle').textContent=paired?'第一位訓練家':'訓練家資料';
   $('f').classList.toggle('dual',paired);positionGuess();
   updateBusy();
   if(last.length){stopOpening();last=[];second=duo=null;clearResult()}
   previewDraft(false);
 };
}
function bond(a,b){
 const values=second.chosen?[]:Object.keys(LIFE).concat(['c','p']).filter(k=>user[k]!==''&&second[k]!=='');
 const agreement=values.length?values.filter(k=>user[k]===second[k]).length/values.length:0;
 const spread=a.s6.reduce((sum,n,i)=>sum+Math.abs(n-b.s6[i]),0)/6;
 const similar=1-Math.min(1,spread/90);
 const variation=a.t.some(t=>b.t.includes(t))?1:.65;
 const score=Math.round(100*(.6*similar+.4*variation+(values.length?.6*agreement:0))/(values.length?1.6:1));
 return {score,spread,values,agreement,similar,variation};
}
function comparePanel(a,b){
 const info=bond(a,b),card=el('div','bond');
 const member=(m,profile,score,name)=>{
   const i=profile===identity?0:1;
   const manual=i&&second.chosen;
   const item=button('',()=>{if(manual){detail(m);return}if(i!==active)switchResult(i,selected[i],item,'.member',i)},'member');
   item.setAttribute('aria-pressed',i===active);item.setAttribute('aria-label','查看'+name+'的配對結果');
   const pair=el('span','linkedPics');
   if(manual){
     item.classList.add('chosenMember');item.removeAttribute('aria-pressed');
     item.setAttribute('aria-label','查看'+m.n+'圖鑑');
   }
   if(!manual&&profile.avatar){
     pair.append(trainerPhoto(profile,'pairFace',name));
   }
   pair.append(art(m));item.append(el('small','',name),pair,el('strong','',m.n),el('small','',manual?'自選寶可夢':'相似度 '+Math.round(score*100)+'%'));
   return item
 };
 const heading=info.score>=80?'默契十足':info.score>=60?'各有所長':'反差拍檔';
 card.append(el('div','partners',member(a,identity,last.find(r=>r.p.id===a.id).v,"第一位"),el('div','',el('b','',info.score+'%'),el('small','',heading)),member(b,partnerIdentity,duo.v,"第二位")),
 el('p','small','雙人契合度 · '+(info.values.length?'共同作答 '+info.values.length+' 題，答案一致 '+Math.round(info.agreement*100)+'%。':'這次依兩隻寶可夢的能力和屬性計算。')),
 el('details','',el('summary','','契合度怎麼算？'),el('p','small','能力相似度 '+Math.round(100*info.similar)+'%（六項能力平均差每 90 點扣滿），權重 60。屬性有重疊得 100%，無重疊得 65%，權重 40。若有共同作答，另加答案一致率，權重 60。以加權平均計算，僅供娛樂。')));
 if(user.photo||second.photo)card.append(el('p','small','照片得分 · 第一位 '+(user.photo?photoScore(a,user.photo).toFixed(1)+'/'+photoMaximum(user.photo):'未計分')+(second.chosen?'':' · 第二位 '+(second.photo?photoScore(b,second.photo).toFixed(1)+'/'+photoMaximum(second.photo):'未計分'))));
 return card;
}
const temperaments=['沉著的守護者','果決的行動派','可靠的規劃者','靈活的點子王','冷靜的觀察家','敏捷的探險家'];
const behavior=['你願意為在乎的事慢慢累積，朋友遇到難關時也能靠你撐場。','遇到挑戰時，你常常是第一個站出來試的人。','你擅長先想好退路，讓同行的人放心往前走。','你喜歡換個角度思考，常在意想不到的地方發現解法。','你不急著回應，觀察到關鍵細節再開口。','你喜歡把想法立刻化成行動，邊試邊調整。'];
function character(p,u){
 const best=p.s6.indexOf(Math.max(...p.s6)),style=u.p===''?best:+u.p;
 const extra=u.social!==''?['在團體裡，你會主動把大家聚在一起。','你更喜歡和熟悉的人聊得深入。','你習慣先聽，再找適合的時機加入。'][+u.social]:u.d!==''?'你的充電方式是「'+LIFE.d[u.d][0]+'」。':'';
 return {title:temperaments[style],text:behavior[style]+extra};
}
function explanation(r,user){
 const p=r.p,traits=Object.keys(LIFE).filter(q=>user[q]!==''&&LIFE[q][user[q]][1].some(t=>p.t.includes(t)));
 const notes=traits.map(q=>LIFE[q][user[q]][0]);
 if(user.c!==''&&p.c==user.c)notes.push(COLOR[p.c]+'色系');
 if(user.photo){
   const values=photoParts(p,user.photo);
   notes.unshift(comparisonLabels(user.photo)[values.indexOf(Math.max(...values))]+'相近');
 }
 if(!user.photo?.artwork&&bodyFit(p,user)>.8)notes.push('相對體型接近');
 return [...notes,...p.t.map(t=>TYPE[t]+'屬性'),SHAPE[p.s]].slice(0,2).join(' · ');

}
// In-place result navigation preserves the control's viewport position and focus.
function switchResult(member,rank,trigger,selector,index){
 const y=trigger.getBoundingClientRect().top;
 const expanded=document.querySelector('.analysisFold')?.open;
 const explain=document.querySelector('.bond details')?.open;
 active=member;
 show(rank);
 document.querySelector('.analysisFold').open=!!expanded;
 const details=document.querySelector('.bond details');
 if(details)details.open=!!explain;
 const next=document.querySelectorAll(selector)[index];
 next.focus({preventScroll:true});
 window.scrollBy({top:next.getBoundingClientRect().top-y,behavior:'instant'});
}
function resultsList(k,rows,user){
 const rest=el('div');rest.id='rest';
 rows.forEach((r,i)=>{
   const b=button('',()=>{switchResult(active,i,b,'#rest button',i)});
   b.setAttribute('aria-pressed',i===k);
   b.append(el('small','rank',String(i+1).padStart(2,'0')),art(r.p),el('span','',el('strong','',r.p.n),el('small','',explanation(r,user))),el('b','',Math.round(r.v*100)+'%'));
   rest.append(b);
 });
 return rest;
}
const mobileResults=matchMedia('(max-width:900px)');
function placeBond(){
 const card=document.querySelector('.cols .bond');
 if(!card)return;
 if(mobileResults.matches)$('res').prepend(card);
 else $('f').after(card);
}
mobileResults.addEventListener('change',placeBond);
function enhanceResult(p,k,user,first,math){
 const profile=$('res').querySelector('.profile');
 const id=p.t[0],glyph=['','●','◆','〰','◌','⬟','⬢','✧','☾','✦','♨','○','❧','ϟ','◎','❄','✴','☽','✧'][id];
 const layer=el('div','motif element'+id);
 layer.setAttribute('aria-hidden','true');
 for(let i=0;i<11;i++){
   const dot=el('i','',glyph);
   dot.style.cssText='left:'+(i*31%99)+'%;top:'+(i*47%91)+'%;font-size:'+(12+i%4*7)+'px';
   layer.append(dot);
 }
 profile.append(layer);
 if(!duo&&identity.avatar)profile.querySelector('h2').prepend(trainerPhoto(identity,'resultFace','你的'));
 profile.classList.toggle('foil',!!p.shiny);
 profile.style.setProperty('--light',TC[p.t[1]||((id+5)%18+1)]);
 const retry=button('重新測驗',()=>{
   $('reset').click();$('f').scrollIntoView();$('h').focus({preventScroll:true});
 },'retryMatch');
 retry.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4v6h6M3.4 10a9 9 0 1 1 .7 6"/></svg>');
 const read=character(p,user),options=el('div','resultBar',fav(p,active?partnerIdentity:identity),button('圖鑑詳情',()=>detail(p)),retry);
 const summary=el('div','traits',el('strong','',read.title),el('p','',read.text));
 if(user.tone==='lucky')summary.append(el('small','sub',p.shiny?'隨機邂逅成功！這次是異色。':'這次是一般色，再配對一次試試！'));
 if(user.p===''&&user.social===''&&user.d==='')summary.append(el('small','sub','靈感來自這隻寶可夢最突出的能力。'));
 if(duo){
   const compare=comparePanel(first.p,duo.p);
   compare.classList.add('extra','card');
   $('f').after(compare);placeBond();
 }
 profile.after(options,summary);
 const share=$('res').querySelector('.sharePanel'),refs=$('res').querySelector('.references');
 const tools=el('div','resultTools',share.querySelector('.quickShare'),refs.querySelector('.languages'),share.querySelector('.shareDialog'));
 share.remove();
 options.after(tools);
 const more=el('details','fold analysisFold',el('summary','',duo?(active?'第二位':'第一位')+'的配對分析':'配對分析'));
 more.open=false;
 while(summary.nextElementSibling && summary.nextElementSibling!==refs)more.append(summary.nextElementSibling);
 tools.after(more);
 more.append(math);
 profile.append(modeButton());
}
function clearResult(){
 document.querySelectorAll('.extra').forEach(e=>e.remove());
 $('res').classList.remove('on','spark');$('res').innerHTML=blank;
}
function configureLayout(){
 setupBook();
 const life=$('c').closest('.two');life.previousElementSibling.remove();
 const variants=$('tone').closest('.two');
 $('tone').add(new Option('隨機邂逅','lucky'));
 const secondVariants=variants.cloneNode(true);
 for(const node of secondVariants.querySelectorAll('[id]'))node.id='b'+node.id;
 const group=el('div','trainerGrid');
 const first=el('section','trainerCard');
 first.setAttribute('aria-labelledby','firstTitle');
 const title=$('firstTitle').closest('h2');
 title.before(group);
 const settings=(controls,questions)=>el('details','fold trainerSettings',
   el('summary','','進階設定'),controls,el('h3','','生活與性格'),questions);
 const prefs=el('div','two');prefs.id='secondPrefs';
 first.append(title,document.querySelector('.personal'),$('h').closest('.two'),settings(variants,life));
 group.append(first,$('partner'));
 $('partnerFields').append(settings(secondVariants,prefs));
 setupDuo();setupPicker();setupGuess();
 function updateNote(prefix){
   const note=$(prefix+'toneNote');
   const labels={auto:'通常為一般色，照片配色明顯更接近異色時才會切換。',lucky:'每次配對有 1/16 的機會遇到異色，這是本站設定的機率。'};
   note.textContent=labels[$(prefix+'tone').value]||'';
   if(['gmax','eternamax'].includes($(prefix+'evolution').value))note.textContent+='身高和體重採用巨大化前的數值。';
   note.parentElement.hidden=!note.textContent;
 }
 for(const prefix of ['','b']){
   for(const id of ['tone','evolution'])$(prefix+id).addEventListener('change',()=>updateNote(prefix));
   updateNote(prefix);
 }
 $('f').addEventListener('reset',()=>{
   duo=second=null;$('solo').click();
   group.querySelectorAll('details').forEach(d=>d.open=false);
   sharePrefs={ratio:'1080',shareIG:true,shareHeight:false,shareWeight:false};
   setTimeout(()=>{updateNote('');updateNote('b');updateGuess()},0);
 });
}
