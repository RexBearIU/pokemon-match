// One finite reveal per explicit form submission. No animation for live edits.
let opening=null;
function stopOpening(){
 if(!opening)return;
 const run=opening;
 opening=null;
 cancelAnimationFrame(run.frame);
 clearTimeout(run.timer);
 run.motion.removeEventListener('change',run.finish);
 document.removeEventListener('keydown',run.key);
 $('res').removeAttribute('aria-busy');
}
function startOpening(){
 stopOpening();
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 if(motion.matches)return show(0);
 const box=$('res'),surface=el('canvas','openingSurface'),c=surface.getContext('2d');
 if(!c)return show(0);
 surface.width=surface.height=800;surface.setAttribute('aria-hidden','true');
 box.classList.remove('on','spark');
 document.querySelectorAll('.extra').forEach(e=>e.remove());
 box.innerHTML=blank;
 const stage=box.querySelector('.stage');
 stage.className='openingStage';
 stage.replaceChildren(surface);
 box.querySelector('h3').textContent='配對揭曉中…';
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
 const img=new Image();img.src=art(last[0].p,'portrait').src;
 const start=performance.now();
 function frame(now){
   if(opening!==run)return;
   const t=(now-start)/1000;
   if(t>=1.48)return run.finish();
   paintReveal(c,t);
   run.frame=requestAnimationFrame(frame);
 }
 frame(start);
 run.timer=setTimeout(run.finish,1800);
}
function paintReveal(c,t){
 const clamp=x=>Math.max(0,Math.min(1,x));
 const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
 const open=smooth((t-.49)/.41),light=smooth((t-.43)/.36),exit=smooth((t-1.16)/.32);
 const ellipse=(x,y,w,h,fill)=>{c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fillStyle=fill;c.fill()};
 function glow(x,y,r,color){
   const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'rgba(84,196,255,0)');ellipse(x,y,r,r,g);
 }
 function star(x,y,r,color){
   c.save();c.translate(x,y);c.beginPath();
   for(let i=0;i<8;i++){const a=Math.PI*i/4,s=i%2?r*.28:r;c.lineTo(Math.cos(a)*s,Math.sin(a)*s*1.2)}
   c.closePath();c.fillStyle=color;c.fill();c.restore();
 }
 c.setTransform(2,0,0,2,400,400);c.clearRect(-200,-200,400,400);
 c.save();c.globalAlpha=1-exit;
 glow(0,0,198,'#80dcffbb');
 for(let i=0;i<3;i++)ellipse(0,114-i*6,147,32,['#2560c7','#60c6ff','#e6f8ff'][i]);
 ellipse(0,102,128,25,'#98dbfb');glow(0,100,70,'#0c489199');
 c.save();
 c.translate(0,12-16*Math.sin(Math.PI*clamp(t/.5))+open*17);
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
   glow(0,-9,138,'#70edff');glow(0,-9,94,'#fff');
   ellipse(0,-9,27*light,27*light,'#fff');
   star(0,-9,50+19*Math.sin(t*9),'white');
   c.restore();
 }
 c.restore();
}
