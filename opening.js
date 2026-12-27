// One finite reveal per explicit form submission. No animation for live edits.
function trainerPhoto(profile,cls,name){
 const photo=el('canvas',cls);photo.width=photo.height=160;
 photo.setAttribute('role','img');photo.setAttribute('aria-label',name+'大頭貼');
 photo.getContext('2d').drawImage(profile.avatar,0,0,160,160);
 return photo;
}
let opening=null;
function stopOpening(){
 if(!opening)return;
 const run=opening;
 opening=null;
 cancelAnimationFrame(run.frame);
 clearTimeout(run.timer);
 clearTimeout(run.tick);
 document.removeEventListener('visibilitychange',run.visibility);
 run.motion.removeEventListener('change',run.finish);
 document.removeEventListener('keydown',run.key);
 $('res').removeAttribute('aria-busy');
}
function startOpening(){
 stopOpening();
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 if(motion.matches||document.hidden)return show(0);
 const box=$('res'),surface=el('canvas','openingSurface'),c=surface.getContext('2d');
 if(!c)return show(0);
 const mobile=matchMedia('(max-width:680px)').matches;
 surface.width=surface.height=Math.round(Math.min(720,(mobile?295:370)*devicePixelRatio));surface.setAttribute('aria-hidden','true');
 box.classList.remove('on','spark');
 document.querySelectorAll('.extra').forEach(e=>e.remove());
 box.innerHTML=blank;
 const stage=box.querySelector('.stage');
 stage.className='openingStage';
 stage.replaceChildren(surface);
 const faces=el('div','openingFaces');
 if(identity.avatar)faces.append(trainerPhoto(identity,'resultFace','第一位'));
 if(duo&&!second.chosen&&partnerIdentity.avatar)faces.append(trainerPhoto(partnerIdentity,'resultFace','第二位'));
 if(faces.childElementCount)stage.append(faces);
 const winner=last[0].p;
 const mega=winner.kind==='mega',shiny=!!winner.shiny;
 const duration=mega||shiny||winner.r?2.18:1.85;
 stage.style.setProperty('--reveal-time',duration+'s');
 stage.style.setProperty('--reveal-light',TC[winner.t[0]]);
 stage.style.setProperty('--reveal-edge',duo?TC[duo.p.t[0]]:TC[winner.t[1]]||'#55caff');
 const title=box.querySelector('h3');
 title.textContent='配對揭曉中…';
 const skip=el('button','skipOpen','跳過動畫');
 skip.type='button';box.querySelector('p').replaceChildren(skip);
 box.setAttribute('aria-busy','true');
 const run=opening={motion};
 run.finish=()=>{
   if(opening!==run)return;
   const focus=document.activeElement===skip;
   stopOpening();show(0);
   if(focus){box.tabIndex=-1;box.focus({preventScroll:true})}
 };
 skip.onclick=run.finish;
 run.key=e=>{if(e.key==='Escape')run.finish()};
 document.addEventListener('keydown',run.key);
 motion.addEventListener('change',run.finish);
 run.visibility=()=>{if(document.hidden)run.finish()};
 document.addEventListener('visibilitychange',run.visibility);
 const interval=1000/(mobile?30:45);
 let nextFrame=performance.now();
 const start=performance.now();
 function frame(now){
   if(opening!==run)return;
   const t=(now-start)/1000;
   if(t>=duration)return run.finish();
   if(t>.68&&!run.unlocked){
     run.unlocked=true;
     title.textContent=winner.r===2?'幻之光域！':winner.r===1?'傳說降臨！':mega&&shiny?'異色 × Mega 進化！':shiny?'異色現身！':mega?'Mega 進化！':'即將揭曉！';
   }
   paintReveal(c,t,shiny,mega,duration);
   if(winner.r&&t>.48){
     c.save();c.translate(0,-10);c.scale(.5,.5);c.globalAlpha=Math.min(1,(t-.48)*3,(duration-t)*4);
     const myth=winner.r===2;c.strokeStyle=myth?'#bd72fe':'#fcb323';c.lineWidth=5;
     c.shadowColor=c.strokeStyle;c.shadowBlur=12;
     for(let i=0;i<3;i++){
       c.rotate(t*.65+i*2.1);c.beginPath();
       if(myth)c.ellipse(0,0,300,109,0,0,Math.PI*2);
       else c.arc(0,0,232+24*i,t,t+4.8);
       c.stroke();c.fillStyle='#fff';c.fillRect(265,-9,18,18);
     }c.restore();
   }
   nextFrame=Math.max(nextFrame+interval,now);
   run.tick=setTimeout(()=>{if(opening===run)run.frame=requestAnimationFrame(frame)},Math.max(0,nextFrame-performance.now()-6));
 }
 frame(start);
 run.timer=setTimeout(run.finish,duration*1000+300);
}
function paintReveal(c,t,shiny,mega,duration){
 const clamp=x=>Math.max(0,Math.min(1,x));
 const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
 const open=smooth((t-.49)/.41),light=smooth((t-.43)/.36),exit=smooth((t-duration+.22)/.22);
 const ellipse=(x,y,w,h,fill)=>{c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fillStyle=fill;c.fill()};
 function glow(x,y,r,color){
   const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'rgba(84,196,255,0)');ellipse(x,y,r,r,g);
 }
 function star(x,y,r,color){
   c.save();c.translate(x,y);c.beginPath();
   for(let i=0;i<8;i++){const a=Math.PI*i/4,s=i%2?r*.28:r;c.lineTo(Math.cos(a)*s,Math.sin(a)*s*1.2)}
   c.closePath();c.fillStyle=color;c.fill();c.restore();
 }
 const scale=c.canvas.width/400;
 c.setTransform(scale,0,0,scale,c.canvas.width/2,c.canvas.height/2);c.clearRect(-200,-200,400,400);
 c.save();c.globalAlpha=1-exit;
 glow(0,0,198,'#80dcffbb');
 for(let i=0;i<3;i++)ellipse(0,114-i*6,147,32,['#2560c7','#60c6ff','#e6f8ff'][i]);
 ellipse(0,102,128,25,'#98dbfb');glow(0,100,70,'#0c489199');
 c.save();
 c.translate(0,12+38*smooth((t-.74)/.46)-16*Math.sin(Math.PI*clamp(t/.5))+open*17);
 c.rotate(-.22*(1-smooth(t/.48))+.15*Math.sin(t*30)*(1-smooth(t/.5)));
 const r=86;
 function shell(top){
   const g=c.createRadialGradient(-33,-57,4,0,0,90);
   const colors=top?['#ffd3b9','#ff5257','#ed173d','#951438']:['#fff','#fff','#dce9ff','#7298ce'];
   [0,.24,.72,1].forEach((v,i)=>g.addColorStop(v,colors[i]));
   c.beginPath();c.arc(0,0,r,top?Math.PI:0,top?2*Math.PI:Math.PI);
   c.closePath();c.fillStyle=g;c.fill();
 }
 shell(false);
 ellipse(0,0,r,6+open*18,'#10264c');
 ellipse(0,-2,r-6,4+open*15,'#3378a8');
 ellipse(0,-2,r-12,3+open*12,'#d8ffff');
 // The lid pivots around the rear rim, foreshortening as its inner face turns forward.
 c.save();c.translate(0,-86*open);c.scale(1,1-.22*open);
 shell(true);
 ellipse(0,0,r,6+open*32,'#13274a');
 ellipse(0,0,r-5,3+open*29,'#f9bb38');
 ellipse(0,0,r-9,2+open*26,'#20487e');
 ellipse(0,0,r-16,1+open*21,'#98edff');
 ellipse(-8,-3,24,24,'#173058');ellipse(-8,-3,19,19,'#fff3b2');
 star(-8,-3,13,light>.1?'#fff':'#f58d23');
 glow(-8,-3,48*light+.01,'#fffccd');c.restore();c.restore();
 if(light>0){
   c.save();c.globalAlpha*=light;
   for(let i=0;i<3;i++){
     const f=clamp((t-.52-i*.13)/.68);
     c.strokeStyle='rgba(88,194,255,'+(1-f)+')';c.lineWidth=3*(1-f)+.3;
     c.beginPath();c.arc(0,-7,24+169*f,0,Math.PI*2);c.stroke();
   }
   for(let i=0;i<16;i++){
     const a=i*2.4+t*.19,f=clamp((t-.51-(i%4)*.06)/.88),d=35+(i%3*17+116)*(1-(1-f)**3);
     star(Math.cos(a)*d,Math.sin(a)*d-10,Math.sin(f*Math.PI)*(i%3+1)*4,i%2?'#ffbc28':'#38bfff');
   }
   glow(0,-9,138,mega?'#cd76ff':shiny?'#ffdb56':'#70edff');glow(0,-9,94,'#fff');
   ellipse(0,-9,27*light,27*light,'#fff');
   star(0,-9,(50+19*Math.sin(t*9))*(1-smooth((t-.72)/.23)),'white');
   c.restore();
 }

 // A luminous seed springs out in a parabolic arc, then lands on the display.
 const u=clamp((t-.68)/.84),bounce=clamp((t-1.52)/.26);
 const x=26*Math.sin(u*Math.PI*2),y=-9-122*4*u*(1-u)+u*46-19*4*bounce*(1-bounce);
 if(u>0){
   const power=smooth(u*5),burst=smooth((t-duration+.45)/.45);
   c.save();c.globalAlpha*=power;
   const tint=shiny?'#ffb827':mega?'#a16cff':'#44dfff';
   if(mega){
     c.save();c.translate(0,y);c.rotate(-.28);c.globalCompositeOperation='lighter';
     for(let side=0;side<2;side++){
       const grad=c.createLinearGradient(-100,0,100,0);
       grad.addColorStop(0,'#43eeff');grad.addColorStop(.5,'#bb6bff');grad.addColorStop(1,'#ff56b1');
       c.strokeStyle=grad;c.shadowColor=side?'#9843ff':'#0089ff';c.shadowBlur=13;
       c.lineWidth=4;c.beginPath();
       for(let i=-92;i<=92;i++){
         const wave=Math.sin(i*.039+t*6+Math.PI*side);
         c.lineTo(65*wave*Math.cos(i/65),i);
       }
       c.stroke();
     }
     c.restore();
     for(let i=0;i<10;i++){
       const a=i*.628+t*2.7;
       c.save();c.translate(Math.cos(a)*109,y*.5+Math.sin(a)*88);c.rotate(a);
       c.fillStyle=i%2?'#a65bfe':'#18deee';c.beginPath();c.moveTo(-9,0);c.lineTo(0,-5);c.lineTo(12,0);c.lineTo(0,5);c.fill();c.restore();
     }
   }
   if(shiny){
     for(let i=0;i<23;i++){
       const a=i*2.4+t*.65,f=(t*1.12+i*.618)%1,d=45+f*(105+i%4*6);
       const sx=x*.45+Math.cos(a)*d,sy=y*.36+Math.sin(a)*d;
       const size=(5+i%4*4)*Math.sin(Math.PI*f);
       glow(sx,sy,size*2.3,'#ffe99d');star(sx,sy,size,'#ffb116');star(sx,sy,size*.58,'#fffcef');
     }
   }
   for(let j=10;j>=1;j--){
     const v=Math.max(0,u-j*.014);
     glow(26*Math.sin(v*Math.PI*2),-9-488*v*(1-v)+v*46,23-j,tint);
   }
   const radius=power*(27+burst*105);
   glow(x,y,radius*2.2,tint);
   ellipse(x,y,radius,radius*(1+.15*Math.sin(u*6.28)),'#fff');
   star(x,y,radius*.72,tint);
   c.restore();
 }
 c.restore();
}
