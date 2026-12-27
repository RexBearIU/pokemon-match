// MediaPipe Tasks Vision 0.10.14, SelfieMulticlass float32. All inference is local.
let segmenter;
const unpack64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function createPersonModel(){
 if(!window.portraitKit)await new Promise((ok,fail)=>{
  const tag=document.createElement('script');tag.src='portrait-kit.js';
  tag.onload=ok;tag.onerror=fail;document.head.append(tag);
 });
 if(location.protocol==='file:'&&!window.localMulti)await new Promise((ok,fail)=>{
   const tag=document.createElement('script');tag.src='multi-local.js';tag.onload=ok;tag.onerror=fail;document.head.append(tag);
 });
 const modelBytes=window.localMulti?unpack64(localMulti):new Uint8Array(await (await fetch('multi.bin')).arrayBuffer());
 const compressed=window.localWasm?new Blob([unpack64(window.localWasm)]).stream():(await fetch('person.bin')).body;
 const bytes=await new Response(compressed.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 const loader=window.localLoader?URL.createObjectURL(new Blob([localLoader],{type:'text/javascript'})):new URL('portrait-loader.js',location.href).href;
 const wasm=URL.createObjectURL(new Blob([bytes],{type:'application/wasm'}));
 try{
  return await portraitKit.ImageSegmenter.createFromOptions({
    wasmLoaderPath:loader,wasmBinaryPath:wasm
  },{baseOptions:{modelAssetBuffer:modelBytes,delegate:'CPU'},runningMode:'IMAGE',
      outputCategoryMask:false,outputConfidenceMasks:true});
 }finally{URL.revokeObjectURL(wasm);if(window.localLoader)URL.revokeObjectURL(loader)}
}
async function isolatePerson(img){
 if(!segmenter)segmenter=createPersonModel().catch(err=>{segmenter=null;throw err});
 const model=await segmenter;
 const canvas=document.createElement('canvas'),k=Math.min(1,640/Math.max(img.width,img.height));
 canvas.width=Math.max(1,Math.round(img.width*k));canvas.height=Math.max(1,Math.round(img.height*k));
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 ctx.drawImage(img,0,0,canvas.width,canvas.height);
 const result=model.segment(canvas);
 try{
   const masks=result.confidenceMasks,fields=masks.map(m=>m.getAsFloat32Array());
   const {width,height}=canvas;
   const pixels=ctx.getImageData(0,0,width,height);
   const details=[1,4].map(()=>ctx.createImageData(width,height));
   // Foreground is the union of the body classes. A boundary between hair
   // and skin can be confidently foreground even if neither class wins by 70%.
   const heads=new Uint8Array(width*height);
   let kept=0;
   for(let i=0;i<heads.length;i++){
     let category=1;
     for(let j=2;j<fields.length;j++)if(fields[j][i]>fields[category][i])category=j;
     const fg=1-fields[0][i];
     if(fg<.65||pixels.data[4*i+3]<128){pixels.data[4*i+3]=0;continue}
     kept++;
     if(fields[3][i]+fields[1][i]>.65)heads[i]=1;
     if((category===1||category===4)&&fields[category][i]>.52&&fg>.8)
       details[category===1?0:1].data.set(pixels.data.subarray(i*4,i*4+4),i*4);
   }
   if(kept<.008*width*height)return null;
   canvas.heads=headRegions(heads,width,height);
   if(!canvas.heads.length)return null;
   ctx.putImageData(pixels,0,0);
   canvas.regions=details.map(data=>{const a=document.createElement('canvas');a.width=width;a.height=height;a.getContext('2d').putImageData(data,0,0);return a});
   return canvas;
 }finally{result.close()}
}
// Connected regions use four neighbours and never wrap across image rows.
function components(width,height,inside,visit){
 const labels=new Int32Array(width*height),q=new Int32Array(labels.length);
 let id=0;
 for(let i=0;i<labels.length;i++){
   if(labels[i]||!inside(i))continue;
   labels[i]=++id;q[0]=i;
   let n=1;
   for(let j=0;j<n;j++){
     const k=q[j],x=k%width;
     for(const l of [k-width,k+width,x?k-1:-1,x<width-1?k+1:-1]){
       if(l>=0&&l<labels.length&&!labels[l]&&inside(l)){q[n++]=l;labels[l]=id}
     }
   }
   visit(id,q,n);
 }
 return labels;
}
function headRegions(mask,w,h){
 const heads=[];
 components(w,h,i=>mask[i],(_,q,n)=>{
   if(n<Math.max(30,w*h*.001))return;
   let x=0,y=0;
   for(let j=0;j<n;j++){x+=q[j]%w;y+=Math.floor(q[j]/w)}
   x/=n*w;y/=n*h;
   heads.push({x,y,r:Math.sqrt(n/Math.PI)/Math.min(w,h),
     priority:Math.sqrt(n)/(1+8*((x-.5)**2+(y-.4)**2))});
 });
 return heads.sort((a,b)=>b.priority-a.priority).slice(0,8);
}
// Use the chosen head to anchor a connected subject, even on a crowded background.
function centeredRegion(ctx,heads,geometry){
 const [x0,y0,w,h]=geometry;
 const points=heads.map(a=>({x:x0+a.x*w,y:y0+a.y*h,r:a.r*Math.min(w,h)}))
   .filter(a=>Math.hypot(a.x-160,a.y-160)<165+a.r);
 const distance=a=>Math.hypot(a.x-160,a.y-130)/(65+a.r);
 points.sort((a,b)=>distance(a)-distance(b));
 const head=points[0];
 if(!head){ctx.clearRect(0,0,320,320);return}
 const img=ctx.getImageData(0,0,320,320),px=img.data;
 const others=points.slice(1).filter(b=>Math.hypot(head.x-b.x,head.y-b.y)>1.3*(head.r+b.r)&&b.r>head.r*.4);
 let best=0,weight=0;
 const labels=components(320,320,i=>{
   if(px[i*4+3]<128)return false;
   const x=i%320,y=Math.floor(i/320);
   if((x-160)**2+(y-160)**2>25600)return false;
   const cost=a=>(x-a.x)**2+(y-a.y)**2*(y > a.y ? .16 : 1);
   return !others.some(b=>cost(b)<cost(head));
 },(id,q,n)=>{
   let score=0;
   for(let j=0;j<n;j++){
     const x=q[j]%320,y=Math.floor(q[j]/320);
     const d=((x-head.x)**2+(y-head.y)**2)/Math.max(400,head.r**2);
     score+=1/(1+d*d);
   }
   if(n>=500&&score>weight){best=id;weight=score}
 });
 for(let i=0;i<labels.length;i++)if(!best||weight<55||labels[i]!==best)px[i*4+3]=0;
 ctx.putImageData(img,0,0);
}
function regions(cutout,geometry,data,mask){
 const a=document.createElement('canvas');a.width=a.height=320;
 const ctx=a.getContext('2d',{willReadFrequently:true});
 const [hair,clothes]=cutout.regions.map(src=>{
   ctx.clearRect(0,0,320,320);ctx.drawImage(src,...geometry);
   ctx.globalCompositeOperation='destination-in';ctx.drawImage(mask,0,0);
   ctx.globalCompositeOperation='source-over';
   return describePhoto(a,true);
 });
 data.hair=hair;data.clothes=clothes;
 return [hair?'髮色 '+palette(hair):'未辨識到頭髮',clothes?'服裝 '+palette(clothes):'未辨識到服裝'].join(' · ');
}
