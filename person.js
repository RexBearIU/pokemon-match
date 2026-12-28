// MediaPipe Tasks Vision 0.10.14, SelfieMulticlass float32. All inference is local.
let segmenter;
const unpack64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function createPersonModel(){
 if(!globalThis.portraitKit)await new Promise((ok,fail)=>{
  const tag=document.createElement('script');tag.src='portrait-kit.js';
  tag.onload=ok;tag.onerror=fail;document.head.append(tag);
 });
 if(location.protocol==='file:'&&!globalThis.localMulti)await new Promise((ok,fail)=>{
   const tag=document.createElement('script');tag.src='multi-local.js';tag.onload=ok;tag.onerror=fail;document.head.append(tag);
 });
 const modelBytes=globalThis.localMulti?unpack64(localMulti):new Uint8Array(await (await fetch('multi.bin')).arrayBuffer());
 const compressed=globalThis.localWasm?new Blob([unpack64(globalThis.localWasm)]).stream():(await fetch('person.bin')).body;
 const bytes=await new Response(compressed.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 const loader=globalThis.localLoader?URL.createObjectURL(new Blob([localLoader],{type:'text/javascript'})):new URL('portrait-loader.js',location.href).href;
 const wasm=URL.createObjectURL(new Blob([bytes],{type:'application/wasm'}));
 try{
  return await portraitKit.ImageSegmenter.createFromOptions({
    wasmLoaderPath:loader,wasmBinaryPath:wasm
  },{baseOptions:{modelAssetBuffer:modelBytes,delegate:'CPU'},runningMode:'IMAGE',
      outputCategoryMask:false,outputConfidenceMasks:true});
 }finally{URL.revokeObjectURL(wasm);if(globalThis.localLoader)URL.revokeObjectURL(loader)}
}
let portraitWorker,workerIdle,workerDisabled=false,frameId=0;
const pendingFrames=new Map();
function stopPortraitWorker(){
 clearTimeout(workerIdle);
 portraitWorker?.terminate();portraitWorker=null;
 for(const job of pendingFrames.values()){clearTimeout(job.timer);job.reject(Error('worker stopped'))}
 pendingFrames.clear();
}
function runInBackground(ctx){
 return new Promise((resolve,reject)=>{
   clearTimeout(workerIdle);
   if(!portraitWorker){
     portraitWorker=new Worker('person-worker.js?v=54');
     portraitWorker.onerror=portraitWorker.onmessageerror=stopPortraitWorker;
     portraitWorker.onmessage=({data})=>{
       if(data.error)return stopPortraitWorker();
       const job=pendingFrames.get(data.id);
       if(!job)return;
       pendingFrames.delete(data.id);clearTimeout(job.timer);job.resolve(data);
       if(!pendingFrames.size)workerIdle=setTimeout(stopPortraitWorker,45000);
     };
   }
   const {width,height}=ctx.canvas;
   const pixels=ctx.getImageData(0,0,width,height),id=++frameId;
   pendingFrames.set(id,{resolve,reject,timer:setTimeout(stopPortraitWorker,18000)});
   portraitWorker.postMessage({id,pixels},[pixels.data.buffer]);
 });
}
async function localFrame(canvas,ctx){
 if(!segmenter&&!workerDisabled&&window.Worker&&window.OffscreenCanvas&&location.protocol!=='file:'){
   try{
     const {body,heads,layers}=await runInBackground(ctx);
     canvas.hasBody=body;
     if(!heads)return null;
     ctx.putImageData(layers[0],0,0);
     canvas.heads=heads;
     canvas.regions=layers.slice(1).map(p=>{
       const c=document.createElement('canvas');c.width=p.width;c.height=p.height;
       c.getContext('2d',{willReadFrequently:true}).putImageData(p,0,0);
       return c;
     });
     return canvas;
   }catch{workerDisabled=true;stopPortraitWorker()}
 }
 if(!segmenter)segmenter=createPersonModel().catch(err=>{segmenter=null;throw err});
 return segmentFrame(await segmenter,canvas,ctx);
}
// Choose one analysis direction from low-frequency image luminance.
// A reflection reverses this signed moment. Keep uploads and previews intact.
function analyseMirrored(img){
 const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
 ctx.canvas.width=ctx.canvas.height=32;ctx.drawImage(img,0,0,32,32);
 const v=ctx.getImageData(0,0,32,32).data;
 let moment=0;
 for(let i=0;i<1024;i++){
   const j=4*i;
   moment+=(i%32-15.5)*v[j+3]*(v[j]+2*v[j+1]+v[j+2]);
 }
 return moment<0;
}
async function isolatePerson(img){
 const reflect=analyseMirrored(img);
 const k=Math.min(1,1024/Math.max(img.width,img.height));
 const canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(img.width*k));canvas.height=Math.max(1,Math.round(img.height*k));
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 if(reflect){ctx.translate(canvas.width,0);ctx.scale(-1,1)}
 ctx.drawImage(img,0,0,canvas.width,canvas.height);ctx.resetTransform();
 const mask=await segmentCanonical(canvas);
 if(!mask)return null;
 if(!reflect){mask.analysisInput=canvas;return mask}
 const mapped=reflectMask(mask);
 mapped.directionFrame=mask;mapped.analysisInput=canvas;
 return mapped;
}
async function segmentCanonical(img){
 const primary=false;
 const full=await segmentDirection(img,primary);
 const first=full?.heads[0];
 const uncertain=first&&!first.covered&&!first.pieces&&first.r<.1;
 const peripheral=uncertain&&Math.abs(first.x-.5)>.30;
 const gap=uncertain&&gearStatus(img,full,primary)===1;
 let mask=full,flip=primary;
 if(!full||peripheral||gap){
   const frame=await segmentDirection(img,!primary).catch(()=>null),candidate=frame?.heads[0];
   const stronger=peripheral&&candidate&&(candidate.covered||candidate.pieces)&&candidate.r>first.r&&candidate.priority>first.priority;
   const restored=gap&&candidate&&Math.hypot(candidate.x+first.x-1,candidate.y-first.y)<first.r&&gearStatus(img,frame,!primary)===2;
   if(!full||stronger||restored){mask=frame;flip=!primary}
 }
 if(!mask||!flip)return mask;
 const mapped=reflectMask(mask);
 mapped.analysisFrame=mask;
 return mapped;
}
async function segmentDirection(img,flip){
 const canvas=document.createElement('canvas'),k=Math.min(1,640/Math.max(img.width,img.height));
 canvas.width=Math.max(1,Math.round(img.width*k));canvas.height=Math.max(1,Math.round(img.height*k));
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 if(flip){ctx.translate(canvas.width,0);ctx.scale(-1,1)}
 ctx.drawImage(img,0,0,canvas.width,canvas.height);ctx.resetTransform();
 const full=await localFrame(canvas,ctx);
 if(full||!canvas.hasBody)return full;
 // A small subject may disappear in the downscaled frame. Retry once using
 // the central window, then map all outputs back to the same crop coordinates.
 const side=Math.min(img.width,img.height)*.56;
 const tile=document.createElement('canvas');tile.width=tile.height=448;
 const tc=tile.getContext('2d',{willReadFrequently:true});
 if(flip){tc.translate(tile.width,0);tc.scale(-1,1)}
 tc.drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,448,448);
 tc.resetTransform();
 const found=await localFrame(tile,tc);
 if(!found)return null;
 const w=canvas.width,h=canvas.height,d=.56*Math.min(w,h);
 function project(source){
   const a=document.createElement('canvas');a.width=w;a.height=h;
   a.getContext('2d').drawImage(source,(w-d)/2,(h-d)/2,d,d);
   return a;
 }
 const mask=project(found);
 mask.heads=found.heads.map(a=>({...a,x:.5+(a.x-.5)*d/w,y:.5+(a.y-.5)*d/h,r:a.r*.56}));
 for(const a of mask.heads)if(a.pieces)a.pieces=a.pieces.map(t=>({x:.5+(t.x-.5)*d/w,y:.5+(t.y-.5)*d/h}));
 mask.regions=found.regions.map(project);
 return mask;
}
// A detached region can request a second segmentation, never score by itself.
function gearStatus(image,frame,flip){
 const k=Math.min(1,192/Math.max(frame.width,frame.height));
 const w=Math.round(frame.width*k),h=Math.round(frame.height*k),a=frame.heads[0];
 const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
 ctx.canvas.width=w;ctx.canvas.height=h;
 ctx.drawImage(frame,0,0,w,h);
 const mask=ctx.getImageData(0,0,w,h).data;
 ctx.clearRect(0,0,w,h);
 if(flip){ctx.translate(w,0);ctx.scale(-1,1)}
 ctx.drawImage(image,0,0,w,h);
 const args=[ctx.getImageData(0,0,w,h).data,mask,w,h,a.x*w,a.y*h,Math.max(4,a.r*Math.min(w,h))];
 return recoverGear(...args)?2:recoverGear(...args,true)?1:0;
}
function reflectMask(frame){
 const reflect=src=>{
   const c=document.createElement('canvas');c.width=src.width;c.height=src.height;
   const t=c.getContext('2d');t.translate(c.width,0);t.scale(-1,1);t.drawImage(src,0,0);t.resetTransform();
   return c;
 };
 const result=reflect(frame);
 result.heads=frame.heads.map(a=>({...a,x:1-a.x,pieces:a.pieces?.map(b=>({...b,x:1-b.x}))}));
 let layers;
 Object.defineProperty(result,'regions',{get:()=>layers??=frame.regions.map(reflect)});
 result.hasBody=frame.hasBody;
 return result;
}
function segmentFrame(model,canvas,ctx){
 const result=model.segment(canvas);
 try{
   const masks=result.confidenceMasks,fields=masks.map(m=>m.getAsFloat32Array());
   const {width,height}=canvas;
   const pixels=ctx.getImageData(0,0,width,height);
   const details=[1,4,5,0].map(()=>ctx.createImageData(width,height));
   // Foreground is the union of the body classes. A boundary between hair
   // and skin can be confidently foreground even if neither class wins by 70%.
   const heads=new Uint8Array(width*height);
   // Preserve only a downsampled foreground confidence plane for fallback.
   const probability=details[3].data;
   let kept=0,body=0;
   for(let i=0;i<heads.length;i++){
     probability[4*i]=Math.round((1-fields[0][i])*255);
     probability[4*i+3]=pixels.data[4*i+3];
     let category=1;
     for(let j=2;j<fields.length;j++)if(fields[j][i]>fields[category][i])category=j;
     // Class 5 covers carried objects and accessories, not clothing.
     if(fields[5][i]>.50&&pixels.data[4*i+3]>=128)
       details[2].data.set(pixels.data.subarray(i*4,i*4+4),i*4);
     const fg=fields[1][i]+fields[2][i]+fields[3][i]+fields[4][i];
     if(fields[4][i]+fields[2][i]>.65)body++;
     const hairEdge=category===1&&fields[1][i]>.43&&fields[1][i]>fields[0][i];
     if((fg<.72&&!hairEdge)||pixels.data[4*i+3]<128){pixels.data[4*i+3]=0;continue}
     kept++;
     if(fields[3][i]+fields[1][i]>.65)heads[i]=1;
     if((category===1||category===4)&&fields[category][i]>.52&&fg>.8)
       details[category===1?0:1].data.set(pixels.data.subarray(i*4,i*4+4),i*4);
   }
   canvas.hasBody=body>=width*height*.006;
   if(kept<.008*width*height)return null;
   canvas.heads=headRegions(heads,width,height);
   headwear(canvas,fields,pixels.data);
   if(!canvas.heads.length)return null;
   // Hands and held props near the face can be classified as fabric. Avoid
   // sampling those pixels as wardrobe or mixing vivid accessories into skin.
   for(let i=0;i<width*height;i++){
     const j=i*4;
     if(canvas.heads[0].covered&&fields[5][i]>.45)continue;
     if(!pixels.data[j+3]||fields[1][i]+fields[3][i]>.55)continue;
     const x=i%width,y=Math.floor(i/width);
     if(!canvas.heads.some(a=>a.r>.035&&Math.hypot(x-a.x*width,y-a.y*height)<1.65*a.r*Math.min(width,height)))continue;
     if(fields[4][i]<.8)details[1].data[j+3]=0;
     const red=pixels.data[j],green=pixels.data[j+1],blue=pixels.data[j+2];
     const chroma=Math.max(red,green,blue)-Math.min(red,green,blue);
     if(fields[5][i]>.045&&fields[4][i]<.8||chroma>95&&fields[2][i]<.85&&fields[4][i]<.8)pixels.data[j+3]=0;
   }
   ctx.putImageData(pixels,0,0);
   canvas.regions=details.map(data=>{const a=typeof document==='undefined'?new OffscreenCanvas(width,height):document.createElement('canvas');a.width=width;a.height=height;a.getContext('2d',{willReadFrequently:true}).putImageData(data,0,0);return a});
   return canvas;
 }finally{result.close()}
}
// A large central accessory above a garment can obscure the entire face.
// Require paired extensions in the same colour before promoting it to an anchor.
function headwear(canvas,fields,px){
 const {width:w,height:h,heads}=canvas,side=Math.min(w,h);
 const colours=i=>[px[4*i],px[4*i+1],px[4*i+2]];
 if(!heads.some(a=>a.r>.08)){
   components(w,h,i=>fields[5][i]>.45,(_,q,n)=>{
     if(heads[0]?.covered||n<w*h*.012||n>w*h*.2)return;
     let x=0,y=0,red=0,green=0,blue=0;
     for(const i of q.subarray(0,n)){
       x+=i%w;y+=Math.floor(i/w);
       red+=px[4*i];green+=px[4*i+1];blue+=px[4*i+2];
     }
     x/=n;y/=n;
     const r=Math.sqrt(n/Math.PI);
     if(Math.abs(x/w-.5)>.23||y>h*.57||y<1.6*r||y+2.4*r>=h)return;
     let garment=0;
     for(let k=-2;k<=2;k++)garment+=fields[4][Math.floor(y+2.4*r)*w+Math.floor(x+k*r*.3)]||0;
     if(garment<2.5)return;
     const mean=[red/n,green/n,blue/n];
     const hue=rgb=>rgb.map(v=>v/Math.max(1,...rgb));
     const target=hue(mean);
     const same=i=>{
       const rgb=colours(i);
       return Math.max(...rgb)>Math.max(...mean)*.78&&hue(rgb).every((v,k)=>Math.abs(v-target[k])<.23);
     };
     const wings=[0,0],mask=[];
     for(let j=Math.floor(y-2.4*r);j<=y+1.2*r;j++){
       if(j<0)continue;
       for(let k=Math.max(0,Math.floor(x-2.15*r));k<Math.min(w,x+2.15*r);k++){
         const i=j*w+k;
         if(!same(i))continue;
         if(j<y-r&&Math.abs(k-x)>r*1.12){
           wings[+(k>x)]++;
         }
         if(j<y-.7*r||Math.abs(k-x)<1.18*r)mask.push(i);
       }
     }
     if(Math.min(...wings)<.14*r*r)return;
     const anchor={x:x/w,y:y/h,r:r/side,covered:true,priority:Math.sqrt(n)};
     heads.unshift(anchor);
     for(const i of q.subarray(0,n))px[4*i+3]=255;
     for(const i of mask)px[4*i+3]=255;
   });
 }
 for(const head of heads){
   if(head.covered||head.r<.045)continue;
   const x=head.x*w,y=head.y*h,r=head.r*side;
   if(y<1.45*r)continue;
   // Seek separated, similar-coloured regions near the head. Test contrast
   // in both directions and isolate saturated regions regardless of hue.
   const hints=[];
   for(const kind of ['light','dark','vivid']){
     const ox=Math.max(0,Math.floor(x-2.8*r)),oy=Math.max(0,Math.floor(y-3.5*r));
     const W=Math.min(w-ox,Math.ceil(x+2.8*r)-ox),H=Math.min(h-oy,Math.ceil(y)-oy);
     const at=i=>(oy+Math.floor(i/W))*w+ox+i%W;
     components(W,H,i=>{
       const j=4*at(i),a=px[j],b=px[j+1],c=px[j+2];
       const high=Math.max(a,b,c),low=Math.min(a,b,c);
       return kind==='light'?low>165:kind==='dark'?high<85:high-low>80;
     },(_,q,n)=>{
       if(n<.12*r*r||n>1.1*r*r)return;
       let l=w,t=h,b=0,right=0;
       const mask=q.slice(0,n),rgb=[0,0,0];
       for(let j=0;j<n;j++){
         const i=mask[j]=at(q[j]),u=i%w,v=Math.floor(i/w);
         for(let k=0;k<3;k++)rgb[k]+=px[i*4+k]/n;
         l=Math.min(l,u);right=Math.max(right,u);t=Math.min(t,v);b=Math.max(b,v);
       }
       if(l<=ox||t<=oy||right>=ox+W-1||b>y-.55*r||b<y-1.55*r||t>y-1.35*r||b-t<.45*r||right-l<.25*r||right-l>1.55*r)return;
       hints.push({x:(l+right)/2,t,b,n,mask,rgb});
     });
   }
   let best=null;
   for(const a of hints)for(const b of hints){
     if(a.x>=x||b.x<=x||b.x-a.x<r||b.x-a.x>3*r||Math.abs(a.t-b.t)>.7*r)continue;
     const balance=Math.min(a.n,b.n)/Math.max(a.n,b.n);
     const contrast=Math.max(...a.rgb.map((v,i)=>Math.abs(v-b.rgb[i])));
     if(balance<.4||contrast>60)continue;
     const score=balance*(1-contrast/128)/(1+Math.abs(a.b-b.b)/r);
     if(!best||score>best.score)best={score,parts:[a,b]};
   }
   if(!best)continue;
   head.pieces=best.parts.map(v=>({x:(v.mask[0]%w)/w,y:Math.floor(v.mask[0]/w)/h}));
   for(const part of best.parts){
     // Fill short gaps enclosed by the same piece along several axes.
     // Never bridge two pieces or grow the outline into the background.
     for(const i of part.mask)px[i*4+3]=255;
     for(const [dx,dy] of [[1,0],[0,1],[1,1],[-1,1]]){
       const lines=new Map(),step=dy*w+dx;
       for(const i of part.mask){
         const key=(i%w)*dy-Math.floor(i/w)*dx;
         const [a,b]=lines.get(key)||[i,i];
         lines.set(key,[Math.min(a,i),Math.max(b,i)]);
       }
       for(const [a,b] of lines.values())if((b-a)*Math.hypot(dx,dy)<=step*r*1.2)
         for(let i=a;i<=b;i+=step)px[4*i+3]=255;
     }
   }
 }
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
// Work in original mask coordinates. Only an explicit subject selection can
// change the anchor. The avatar crop never defines the analysis boundary.
function centeredRegion(ctx,heads,geometry,index=0){
 const {width,height}=ctx.canvas;
 const [x0,y0,w,h]=geometry;
 const points=heads.map(a=>({x:x0+a.x*w,y:y0+a.y*h,r:a.r*Math.min(w,h)}));
 const head=points[index];
 if(!head){ctx.clearRect(0,0,width,height);return null}
 const img=ctx.getImageData(0,0,width,height),px=img.data;
 const others=points.filter(b=>Math.hypot(head.x-b.x,head.y-b.y)>1.3*(head.r+b.r)&&b.r>head.r*.4);
 const cost=(x,y,a)=>(x-a.x)**2+(y-a.y)**2*(y>a.y ? .16 : 1);
 const extra=new Set();
 let best=0,weight=0;
 const labels=components(width,height,i=>{
   if(px[i*4+3]<128)return false;
   const x=i%width,y=Math.floor(i/width);
   for(const b of others)if(cost(x,y,b)<cost(x,y,head))return false;
   return true;
 },(id,q,n)=>{
   if(heads[index].covered&&n>.1*head.r**2){
     let above=true;
     for(let j=0;j<n;j++){
       if(Math.abs(q[j]%width-head.x)>2.6*head.r||Math.floor(q[j]/width)>head.y-.5*head.r){above=false;break}
     }
     if(above)extra.add(id);
   }
   let score=0;
   for(let j=0;j<n;j++){
     const x=q[j]%width,y=Math.floor(q[j]/width);
     const d=((x-head.x)**2+(y-head.y)**2)/Math.max(36,head.r**2);
     score+=1/(1+d*d);
   }
   if(n>=Math.max(20,width*height*.0008)&&score>weight){best=id;weight=score}
 });
 if(!best||weight<Math.min(55,head.r**2*.2)){ctx.clearRect(0,0,width,height);return null}
 for(const piece of heads[index].pieces||[]){
   const id=labels[Math.floor(y0+piece.y*h)*width+Math.floor(x0+piece.x*w)];
   if(id)extra.add(id);
 }
 let left=width,right=0,top=height,bottom=0;
 for(let i=0;i<labels.length;i++){
   if(labels[i]!==best&&!extra.has(labels[i])){px[i*4+3]=0;continue}
   const x=i%width,y=Math.floor(i/width);
   left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
 }
 ctx.putImageData(img,0,0);
 return [left,top,right-left+1,bottom-top+1];
}
// A hood can be part of the clothing mask. Look for two substantial
// raised sections straddling the head, separated by a lower centre.
// A solid cap, one-sided prop or sparse noise supplies no pair evidence.
function joinedHeadwear(tile){
 const w=tile.width,h=tile.height;
 const a=tile.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data;
 const heights=[];
 for(let x=0;x<w;x++){
   let y=0;
   while(y<h&&(a[4*(y*w+x)+3]<128||y+2>=h||a[4*((y+2)*w+x)+3]<128))y++;
   heights.push(y/h);
 }
 const quantile=(l,r,q)=>{
   const v=heights.slice(Math.floor(w*l),Math.ceil(w*r)).sort((a,b)=>a-b);
   return v[Math.floor(v.length*q)];
 };
 const left=quantile(.04,.37,.24),right=quantile(.63,.96,.24);
 const mid=quantile(.42,.58,.5);
 return mid<.68&&Math.max(left,right)<.5&&mid-Math.max(left,right)>.045&&Math.abs(left-right)<.18;
}
// Keep accessories separate from both the body mask and avatar.
// Assign by contact with the selected body, never by image colour.
function outfitRegions(source,items,clothing,head,raw,others=[],mirrored=null){
 if(!items||!head)return null;
 const k=Math.min(1,192/Math.max(source.width,source.height));
 const w=Math.round(source.width*k),h=Math.round(source.height*k);
 const layer=src=>{
   const c=document.createElement('canvas');c.width=w;c.height=h;
   const ctx=c.getContext('2d',{willReadFrequently:true});
   if(src)ctx.drawImage(src,0,0,w,h);
   return [ctx,ctx.getImageData(0,0,w,h)];
 };
 const [,body]=layer(source),[,objects]=layer(items),[,fabric]=layer(clothing);
 const [cap,hood]=layer(),[held,prop]=layer();
 const x=head.x*w,y=head.y*h,r=Math.max(4,head.r*Math.min(w,h));
 const radius=Math.max(r,Math.min(w,h)*.09);
 const near=i=>{
   for(const d of [-2,2,-2*w,2*w,-1,1,-w,w]){
     const j=i+d;
     if(j>=0&&j<w*h&&Math.abs(i%w-j%w)<=2&&body.data[4*j+3]>=128)return true;
   }
   return false;
 };
 let cover=0,attached=0,largest=0;
 // Include hood fabric above the face, excluding the rest of the garment.
 for(let i=0;i<w*h;i++){
   const j=i*4;
   if(Math.abs(i%w-x)>3.6*radius||Math.floor(i/w)>y-.6*r||Math.floor(i/w)<y-4*radius)continue;
   if(body.data[j+3]>=128){
     hood.data.set(body.data.subarray(j,j+4),j);
     if(fabric.data[j+3]>=128)attached++;
   }
 }
 components(w,h,i=>objects.data[4*i+3]>=128,(_,q,n)=>{
   if(n<Math.max(8,.12*r*r)||n>w*h*.38)return;
   let touch=0,above=0,proximal=0,centre=0,lower=0;
   for(let j=0;j<n;j++){
     const i=q[j],dx=Math.abs(i%w-x),dy=Math.floor(i/w)-y;
     if(near(i))touch++;
     if(dx<3.6*radius&&dy<-.25*r&&dy>-4*radius)above++;
     if(dx<1.3*radius&&dy<0&&dy>-2*radius)centre++;
     if(dx<5*radius&&dy>-radius&&dy<9*radius)proximal++;
     if(dy>r)lower++;
   }
   if(touch<Math.max(2,Math.sqrt(n)*.15))return;
   let dst;
   if(above>.50*n&&centre>.12*r*r){
     cover+=above;dst=hood;
   }else if(proximal>.6*n&&lower>.4*n&&n>Math.max(largest,.32*r*r)){
     largest=n;dst=prop;dst.data.fill(0);
   }else return;
   for(let j=0;j<n;j++){
     const i=4*q[j];dst.data.set(objects.data.subarray(i,i+4),i);
   }
 });
 const read=(ctx,img)=>{ctx.putImageData(img,0,0);return describePhoto(ctx.canvas)};
 let recovered=null;
 if(raw&&cover<.7*r*r&&!largest){
   const [tc,src]=layer(raw);
   if(mirrored){
     // Sample the original directly to avoid a second resampling of fine edges.
     tc.clearRect(0,0,w,h);tc.translate(w,0);tc.scale(-1,1);tc.drawImage(mirrored,0,0,w,h);
     src.data.set(tc.getImageData(0,0,w,h).data);
   }
   for(const a of others){
     const ax=a.x*w,ay=a.y*h,ar=1.6*a.r*Math.min(w,h);
     if(Math.hypot(ax-x,ay-y)<r+ar)continue;
     for(let i=0;i<w*h;i++)if((i%w-ax)**2+(Math.floor(i/w)-ay)**2<ar*ar)src.data[i*4+3]=0;
   }
   recovered=recoverGear(src.data,body.data,w,h,x,y,r);
   if(recovered){
     const {cap:a,tool:b}=recovered;
     hood.data.fill(0);
     // Fill internal markings only when bounded by the cap on both axes.
     // A rectangular crop can admit an arm, loose hair, or backdrop.
     const left=new Int16Array(h).fill(w),right=new Int16Array(h).fill(-1);
     const upper=new Int16Array(w).fill(h),lower=new Int16Array(w).fill(-1);
     for(const i of a.indices){
       const u=i%w,v=Math.floor(i/w);
       left[v]=Math.min(left[v],u);right[v]=Math.max(right[v],u);
       upper[u]=Math.min(upper[u],v);lower[u]=Math.max(lower[u],v);
     }
     for(let v=a.top;v<=a.bottom;v++)for(let u=left[v];u<=right[v];u++){
       if(v<upper[u]||v>lower[u])continue;
       const j=(v*w+u)*4;hood.data.set(src.data.subarray(j,j+4),j);
     }
     for(const part of [a,b])for(const i of part.indices)
       (part===a?hood:prop).data.set(src.data.subarray(i*4,i*4+4),i*4);
     largest=b.n;cover=a.n;
   }
 }
 const accessory=largest?read(held,prop):null;
 const rod=recovered?.tool||(accessory&&colourBlobs(prop.data,w,h,12).find(b=>b.ratio<.45&&b.length>2*r&&b.n>=largest*.4));
 const profile=rod?shaftProfile(rod,w):null;
 if(cover<.7*r*r&&attached<r*r)return {accessory,profile};
 const helmet=read(cap,hood);
 return {accessory,profile,helmet,motif:helmet?motifSignature(cap.canvas):null,marks:helmet?ornamentMap(cap.canvas):null,
   tool:recovered?[recovered.tool.key,Math.round(recovered.tool.ratio*16)]:null,covered:cover>=.7*r*r};
}
// Blend only when the model sees foreground omitted by the selected mask.
// This is a bounded evidence weight, not a calibrated recognition probability.
function contextEvidence(subject,confidence,raw,size){
 let kept=0,missing=0,noise=0,edges=0,background=0,visible=0;
 for(let i=0;i<size*size;i++){
   const j=i*4;
   if(raw[j+3]<128||confidence[j+3]<128)continue;
   visible++;
   const fg=confidence[j]/255;
   if(subject[j+3]>=128){kept++;continue}
   missing+=Math.max(0,(fg-.3)/.7);
   background+=1-fg;
   if(fg<.35&&i%size&&confidence[j-4]<90){
     edges++;noise+=Math.min(1,(Math.abs(raw[j]-raw[j-4])+Math.abs(raw[j+1]-raw[j-3])+Math.abs(raw[j+2]-raw[j-2]))/150);
   }
 }
 if(visible<size*size*.45||kept<.08*visible||missing<.025*visible)return 0;
 const spill=background/visible;
 const reliability=Math.max(0,1-spill/.53)*(1-.75*noise/Math.max(1,edges));
 return Math.min(.30,missing/visible*1.2)*reliability;
}
function unmaskedContext(source,subject,cutout,index,bounds){
 const confidence=cutout.regions[3],head=cutout.heads[index];
 if(!confidence||!head||head.r<.035)return null;
 const w=subject.width,h=subject.height,cx=head.x*w,cy=head.y*h;
 const r=Math.max(head.r*Math.min(w,h),Math.min(bounds[2],bounds[3])*.11);
 const size=64,canvas=document.createElement('canvas');
 canvas.width=canvas.height=size;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 const sample=(x,y,bw,bh)=>{
   const left=Math.max(x,0),top=Math.max(y,0),right=Math.min(w,x+bw),bottom=Math.min(h,y+bh);
   if(right-left<16||bottom-top<16)return null;
   for(const other of cutout.heads){
     if(other===head||other.r<head.r*.4)continue;
     const ox=other.x*w,oy=other.y*h,margin=other.r*Math.min(w,h);
     if(ox>=left-margin&&ox<=right+margin&&oy>=top-margin&&oy<=bottom+margin)return null;
   }
   const read=img=>{
     const sx=(img.naturalWidth||img.width)/w,sy=(img.naturalHeight||img.height)/h;
     ctx.clearRect(0,0,size,size);
     ctx.drawImage(img,left*sx,top*sy,(right-left)*sx,(bottom-top)*sy,0,0,size,size);
     return ctx.getImageData(0,0,size,size).data;
   };
   const mask=read(subject),prob=read(confidence),raw=read(source);
   const weight=contextEvidence(mask,prob,raw,size);
   if(weight<.025)return null;
   const features=describePhoto(canvas);
   return features?{weight,features}:null;
 };
 const face=sample(cx-2.4*r,cy-3.4*r,4.8*r,4.7*r);
 const centre=sample(cx-1.45*r,cy-1.9*r,2.9*r,3.1*r);
 const upper=Math.max(cy-r,bounds[1]);
 const torso=sample(bounds[0],upper,bounds[2],Math.min(6*r,bounds[1]+bounds[3]-upper));
 // The rectangles overlap. Do not add their confidence weights.
 const strongest=[centre,face,torso].filter(Boolean).sort((a,b)=>b.weight-a.weight)[0];
 if(!strongest)return null;
 return {weight:strongest.weight,features:strongest.features,head:strongest!==torso};
}
function analyzeSource(source,cutout,ctx,index=0,mirrored=null){
 if(cutout?.directionFrame){
   ctx.save();ctx.translate(ctx.canvas.width,0);ctx.scale(-1,1);
   try{return analyzeSource(cutout.analysisInput,cutout.directionFrame,ctx,index)}finally{ctx.restore()}
 }
 if(cutout?.analysisInput)source=cutout.analysisInput;
 if(cutout?.analysisFrame){
   // Analyse in the recovered frame's coordinates. Mirror the preview only.
   const frame=cutout.analysisFrame,raw=document.createElement('canvas');
   raw.width=frame.width;raw.height=frame.height;
   const t=raw.getContext('2d');t.translate(raw.width,0);t.scale(-1,1);
   t.drawImage(source,0,0,raw.width,raw.height);
   ctx.save();ctx.translate(ctx.canvas.width,0);ctx.scale(-1,1);
   try{return analyzeSource(raw,frame,ctx,index,source)}finally{ctx.restore()}
 }
 const input=cutout||source,w=input.width,h=input.height;
 let subject=input,bounds=[0,0,w,h];
 if(cutout){
   subject=document.createElement('canvas');subject.width=w;subject.height=h;
   const layer=subject.getContext('2d',{willReadFrequently:true});
   layer.drawImage(input,0,0);
   bounds=centeredRegion(layer,cutout.heads,[0,0,w,h],index);
   if(!bounds)return null;
 }
 const [x,y,bw,bh]=bounds,k=308/Math.max(bw,bh);
 const rect=[(320-bw*k)/2,(320-bh*k)/2,bw*k,bh*k];
 const geometry=[...bounds,...rect];
 const sample=document.createElement('canvas');sample.width=sample.height=320;
 const sc=sample.getContext('2d',{willReadFrequently:true});
 sc.drawImage(subject,...geometry);
 ctx.drawImage(sample,0,0);
 const data=describePhoto(sample);
 if(!data)return null;
 const label=cutout?regions(cutout,geometry,data,sample):'全圖色調 · '+palette(data);
 data.fullScene=!cutout;
 data.closeUp=!!cutout&&cutout.heads[index].r*Math.min(w,h)/bh>.21;
 const head=cutout?.heads[index];
 if(head&&head.r>.035){
   const radius=head.r*Math.min(w,h);
   const side=5*radius,tx=head.x*w-side/2,ty=Math.max(0,head.y*h-3.5*radius);
   const tile=document.createElement('canvas');tile.width=tile.height=128;
   tile.getContext('2d',{willReadFrequently:true}).drawImage(subject,tx,ty,side,side,0,0,128,128);
   if(head.pieces||head.covered)data.crown=describePhoto(tile);
   else if(joinedHeadwear(tile)){
     const candidate=describePhoto(tile);
     if(candidate&&candidate[213]>.5&&candidate[214]>.10)data.crown=candidate;
   }
 }
 if(head){
   // Always crop from the selected mask, never from the draggable avatar.
   const r=head.r*Math.min(w,h),cx=head.x*w,cy=head.y*h;
   const tile=document.createElement('canvas');tile.width=tile.height=64;
   const tc=tile.getContext('2d',{willReadFrequently:true});
   const patch=(half,lo,hi)=>{
     tc.clearRect(0,0,64,64);
     tc.drawImage(subject,cx-half*r,cy+lo*r,2*half*r,(hi-lo)*r,0,0,64,64);
     const f=describePhoto(tile,false,'patch');
     return f?packPatch(f):null;
   };
   if(r>=12){
     const face=document.createElement('canvas');face.width=face.height=144;
     face.getContext('2d').drawImage(subject,cx-1.5*r,cy-1.5*r,3*r,3*r,0,0,144,144);
     data.ornaments=ornamentMap(face,true);
     data.headSample=describePhoto(face,false,"patch");
   }
   data.patches={hat:data.crown?patch(2.45,-3.5,-.95):null,
     face:patch(1.1,-.95,1.1),wear:data.clothes?packPatch(data.clothes):null};
 }
 if(head&&data.clothes&&data.patches?.face){
   const extras=outfitRegions(subject,cutout.regions[2],cutout.regions[1],head,source,cutout.heads.filter(a=>a!==head),mirrored);
   if(extras?.accessory){data.prop=extras.accessory;data.profile=extras.profile}
   // Never replace an established paired-headwear match.
   if(extras?.helmet&&!hasCostume(data)){
     const top=extras.helmet;
     const printed=(Math.round(top[343]*255)>>4)>=5;
     const supported=wardrobeFit(top,data.clothes)>.48;
     if((extras.covered&&(printed||supported||data.prop))||
        (printed&&supported&&top[213]>.25)){
       data.helmet=top;data.motif=extras.motif;data.marks=extras.marks;data.tool=extras.tool;data.patches.hat=packPatch(top);
     }
   }
 }
 if(cutout){
   data.context=unmaskedContext(source,subject,cutout,index,bounds);
   if(data.context&&cutout.heads.length===1){
     data.scene=describePhoto(source);
     if(data.scene)data.scene.fullScene=true;
   }
 }
 return {data,label};
}
function regionColor(data,hair){
 const warm=data[0]+data[1];
 if(hair&&data[15]<.42&&warm>.23&&data[1]>.08&&data[12]>.16)return '深棕色';
 if(data[12]>.58)return '黑色';
 // Limit the label to meaningful colors. The score still uses every bin.
 const labels=palette(data).split('、');
 const bins=data.slice(0,15).sort((a,b)=>b-a);
 if(bins[0]>.7||bins[1]<.12)return labels[0];
 if(data[1]+data[2]>.65&&data[2]>.2)return '黃橘色';
 return labels.slice(0,2).join('、');
}
function regions(cutout,geometry,data,mask){
 const a=document.createElement('canvas');a.width=a.height=320;
 const ctx=a.getContext('2d',{willReadFrequently:true});
 const [hair,clothes]=cutout.regions.slice(0,2).map((src,i)=>{
   ctx.clearRect(0,0,320,320);ctx.drawImage(src,...geometry);
   ctx.globalCompositeOperation='destination-in';ctx.drawImage(mask,0,0);
   ctx.globalCompositeOperation='source-over';
   const value=describePhoto(a,false,i===0?'hair':'clothes');
   if(i===1&&value&&value[52]>.07){
     const fabric=describePhoto(a);
     if(fabric&&(Math.round(fabric[343]*255)>>4)>=5)data.print=fabric;
   }
   return value;
 });
 data.hair=hair;data.clothes=clothes;
 return [hair?'髮色 '+regionColor(hair,true):'未辨識到頭髮',clothes?'服裝 '+regionColor(clothes,false):'未辨識到服裝'].join(' · ');
}

// Recover a missed accessory only when two separate, similarly coloured
// components both touch the selected subject and show different geometry.
function recoverGear(raw,body,w,h,x,y,r,allowGap=false){
 const blobs=colourBlobs(raw,w,h,Math.max(12,r*r*.22));
 const touches=b=>{
   let n=0;
   // Segmentation often erodes the edge between a hand and its prop.
   for(const i of b.indices){
     if(body[4*i+3]>=128)n++;
     else if(body[4*(i-w)+3]>=128||body[4*(i+w)+3]>=128||
         body[4*(i-1)+3]>=128||body[4*(i+1)+3]>=128)n+=.5;
   }
   return n>=Math.max(4,Math.sqrt(b.n)*.5);
 };
 const interior=b=>b.left>0&&b.top>0&&b.right<w-1&&b.bottom<h-1;
 const unit=Math.max(r,Math.min(w,h)*.09);
 for(const a of blobs){
   if(!interior(a)||Math.abs(a.x-x)>unit||a.y>=y-.45*r||a.y<y-3*unit||
      a.right-a.left<2*r||a.right-a.left>7*unit||a.bottom<y-2*r||
      a.n<1.3*r*r||a.ratio<.32||!touches(a))continue;
   const tool=blobs.find(b=>b!==a&&interior(b)&&b.y>y+r&&Math.abs(b.x-x)<5*unit&&
     b.length>3*r&&b.ratio<.36&&patchColours(a.key,b.key)>.6&&(touches(b)||allowGap));
   if(!tool)continue;
   return {cap:a,tool};
 }
 return null;
}
