(()=>{
const header=document.querySelector('header'),result=document.querySelector('#res');
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const landscape=document.createElement('div');
landscape.className='landscape';
landscape.setAttribute('aria-hidden','true');
header.prepend(landscape);
let seed=221;
const rand=()=> (seed=seed*16807%2147483647)/2147483647;
function plane(depth,content){
  landscape.insertAdjacentHTML('beforeend','<svg viewBox="0 0 1600 400" preserveAspectRatio="none" style="--depth:'+depth+'">'+content+'</svg>');
}
const cloud=(x,y,s)=>`<g transform="translate(${x} ${y}) scale(${s})"><path fill="url(#mist)" d="M0 100Q0 69 56 68Q70 39 100 47C108 -16 216 -17 232 47Q289 28 305 68Q358 58 376 100Z"/></g>`;
plane(.27,`<defs><linearGradient id="mist" x2="0" y2="1"><stop stop-color="white"/><stop offset="1" stop-color="white" stop-opacity=".3"/></linearGradient></defs>`+
  [[-90,83,.8],[572,66,.42],[800,93,.85],[1270,2,1.2],[1180,95,.7],[366,152,.6],[-30,165,1.1]].map(v=>cloud(...v)).join(''));
plane(.58,`<path fill="#83cdf5" d="M0 130L98 194 143 165 319 277 570 245 670 197 700 212 865 96 927 161 968 146 1090 248 1320 186 1410 110 1440 134 1475 113 1600 192V420H0Z"/>
<path fill="#d9f7ff" d="M790 150L865 96 927 161 862 127 869 146 847 132ZM1360 153L1410 110 1440 134 1411 126 1418 138Z"/>
<path fill="#58a9de" d="M865 96L927 161 968 146 1090 248 982 230 891 174 934 191ZM1410 110L1440 134 1475 113 1600 192V265L1470 154 1480 187Z"/>
<path fill="#429ed3" d="M0 200Q200 206 310 309Q640 300 800 200Q835 173 957 253T1373 201T1600 221V420H0Z"/>`);
function trees(y,scale,fill){
 let d='';
 for(let x=-5;x<1620;x+=4+rand()*6){
   const b=y(x)+15,t=scale*(17+rand()*58);
   d+='M'+x+' '+b+'l'+(-.26*t)+' 0 '+(.26*t)+' '+(-t)+' '+(.26*t)+' '+t+'Z';
 }
 return '<path fill="'+fill+'" d="'+d+'M0 '+y(0)+Array.from({length:161},(_,i)=>'L'+i*10+' '+y(i*10)).join('')+'V450H0Z"/>';
}
plane(.95,trees(x=>279+31*Math.sin(x/138)-Math.cos(x/84)*14,.72,'#299da9')+trees(x=>312+30*Math.sin(x/145)-Math.cos(x/90)*10,1.1,'#127e8c'));
plane(1.25,`<defs><linearGradient id="meadow" x2="0" y2="1"><stop stop-color="#ddf66a"/><stop offset=".44" stop-color="#7bcf53"/><stop offset="1" stop-color="#1b998a"/></linearGradient></defs>
<path fill="url(#meadow)" d="M0 272Q280 268 605 318C837 350 930 258 1200 278S1430 326 1600 255V450H0Z"/>`+
 Array.from({length:210},()=>{let x=1600*rand(),y=318+rand()*70;return '<ellipse cx="'+x+'" cy="'+y+'" rx="'+(rand()*9+2)+'" ry="2" fill="'+(rand()>.55?'#f4ff8c':'#47b758')+'"/>'}).join(''));
plane(1.8,trees(x=>440-145*Math.pow(Math.abs(x-800)/800,5),1.35,'#116d76'));
const canvas=document.createElement('canvas');
canvas.width=canvas.height=480;
canvas.setAttribute('aria-hidden','true');
const gl=canvas.getContext('webgl',{alpha:true,antialias:false,premultipliedAlpha:false});
let draw=()=>{};
function init(){
 if(!gl)return;
 const program=gl.createProgram();
 function compile(type,src){
   const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
   gl.attachShader(program,s);gl.deleteShader(s);
 }
 compile(gl.VERTEX_SHADER,'attribute vec2 p; varying vec2 uv; void main(){uv=p*1.025;gl_Position=vec4(p,0.,1.);}');
 compile(gl.FRAGMENT_SHADER,`
 precision highp float;
 varying vec2 uv;
 uniform vec2 mouse;
 uniform float reveal;
 void main(){
   float r=length(uv);
   if(r>1.)discard;
   vec3 n=vec3(uv,sqrt(max(0.,1.-r*r)));
   vec3 sun=normalize(vec3(-.53+mouse.x*.6,.78+mouse.y*.5,.85));
   vec3 eye=vec3(0,0,1);
   vec3 axis=normalize(vec3(-.31+mouse.x*.12,.96,.135+mouse.y*.12));
   vec3 front=normalize(vec3(-.19+mouse.x*.22,0.,1.));
   front=normalize(front-axis*dot(axis,front));
   float d=length(n-front),belt=dot(n,axis);
   float metal=max(1.-smoothstep(.066,.073,abs(belt)),1.-smoothstep(.347,.355,d));
   vec3 base=mix(vec3(.93,.965,1.),vec3(1.,.031,.045),step(0.,belt));
   base=mix(base,vec3(.035,.061,.118),metal);
   float button=1.-smoothstep(.253,.26,d);
   base=mix(base,vec3(.96,.98,1.),button);
   base*=1.-.44*exp(-160.*abs(d-.192));
   vec3 nb=normalize(front+(n-front)*2.3);
   n=mix(n,nb,button);
   float key=max(0.,dot(n,sun));
   vec3 col=base*(vec3(.39,.45,.61)+key*vec3(.86,.81,.76));
   float rim=pow(1.-max(n.z,0.),2.);
   col+=vec3(.35,.72,1.)*(rim*.75+.18*max(-n.y,0.));
   vec3 h=normalize(sun+eye);
   float spec=max(0.,dot(h,n));
   col+=vec3(1.,.91,.85)*(.32*pow(spec,18.)+.69*pow(spec,135.));
   vec3 refl=reflect(-eye,n);
   col+=vec3(.65,.86,1.)*.47*smoothstep(.89,.96,dot(refl,normalize(vec3(.87,.58,-.23))));
   col+=.19*exp(-60.*abs(r-.94))*vec3(.56,.8,1.);
   if(reveal>.5){
     float glow=pow(max(0.,dot(normalize(vec3(uv,.3)),sun)),3.);
     gl_FragColor=vec4(.93,.99,1.,(.32+glow*.54+rim*.3)*(1.-smoothstep(.97,1.,r)));
   }else gl_FragColor=vec4(col,1.-smoothstep(.992,1.,r));
 }`);
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
 const loc=gl.getAttribLocation(program,'p');
 gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
 const pointer=gl.getUniformLocation(program,'mouse'),mode=gl.getUniformLocation(program,'reveal');
 draw=(x,y)=>{
   gl.uniform2f(pointer,x,-y);gl.uniform1f(mode,result.classList.contains('on')?1:0);
   gl.drawArrays(gl.TRIANGLES,0,3);
 };
 mount();
}
function mount(){
 const holder=result.querySelector('.stage,.profile');
 if(!holder||!gl||gl.isContextLost())return;
 holder.append(canvas);holder.classList.add('lit');draw(0,0);
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();canvas.parentElement?.classList.remove('lit')});
canvas.addEventListener('webglcontextrestored',init);
try{init()}catch(e){console.warn(e)}
new MutationObserver(mount).observe(result,{childList:true});
let x=0,y=0,tx=0,ty=0,raf=0;
function frame(){
 raf=0;
 if(motion.matches)x=y=tx=ty=0;
 x+=(tx-x)*.16;y+=(ty-y)*.16;
 const depth=motion.matches?0:Math.min(1,scrollY/380);
 header.style.setProperty('--dx',x*17+'px');
 header.style.setProperty('--dy',y*7-depth*13+'px');
 result.style.setProperty('--sx',x*8+'px');
 result.style.setProperty('--sy',y*5+'px');
 draw(x,y);
 if(Math.abs(x-tx)+Math.abs(y-ty)>.005)request();
}
function request(){if(!raf)raf=requestAnimationFrame(frame)}
function reset(){x=y=tx=ty=0;request()}
addEventListener('pointermove',e=>{
 if(motion.matches||header.hidden)return;
 tx=e.clientX/innerWidth*2-1;ty=e.clientY/innerHeight*2-1;request();
},{passive:true});
addEventListener('scroll',()=>{if(!motion.matches&&!header.hidden)request()},{passive:true});
document.documentElement.addEventListener('pointerleave',reset);
motion.addEventListener('change',()=>{if(raf)cancelAnimationFrame(raf);raf=0;reset()});
addEventListener('pageshow',reset);
})();

