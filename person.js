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
 const full=segmentFrame(model,canvas,ctx);
 if(full||!canvas.hasBody)return full;
 // A small subject may disappear in the downscaled frame. Retry once using
 // the central window, then map all outputs back to the same crop coordinates.
 const side=Math.min(img.width,img.height)*.56;
 const tile=document.createElement('canvas');tile.width=tile.height=448;
 const tc=tile.getContext('2d',{willReadFrequently:true});
 tc.drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,448,448);
 const found=segmentFrame(model,tile,tc);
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
function segmentFrame(model,canvas,ctx){
 const result=model.segment(canvas);
 try{
   const masks=result.confidenceMasks,fields=masks.map(m=>m.getAsFloat32Array());
   const {width,height}=canvas;
   const pixels=ctx.getImageData(0,0,width,height);
   const details=[1,4].map(()=>ctx.createImageData(width,height));
   // Foreground is the union of the body classes. A boundary between hair
   // and skin can be confidently foreground even if neither class wins by 70%.
   const heads=new Uint8Array(width*height);
   let kept=0,body=0;
   for(let i=0;i<heads.length;i++){
     let category=1;
     for(let j=2;j<fields.length;j++)if(fields[j][i]>fields[category][i])category=j;
     // Class 5 covers carried objects and accessories, not clothing.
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
     if(canvas.heads[0].gear==='pointed'&&fields[5][i]>.45)continue;
     if(!pixels.data[j+3]||fields[1][i]+fields[3][i]>.55)continue;
     const x=i%width,y=Math.floor(i/width);
     if(!canvas.heads.some(a=>a.r>.035&&Math.hypot(x-a.x*width,y-a.y*height)<1.65*a.r*Math.min(width,height)))continue;
     if(fields[4][i]<.8)details[1].data[j+3]=0;
     const red=pixels.data[j],green=pixels.data[j+1],blue=pixels.data[j+2];
     const chroma=Math.max(red,green,blue)-Math.min(red,green,blue);
     if(fields[5][i]>.045&&fields[4][i]<.8||chroma>95&&fields[2][i]<.85&&fields[4][i]<.8)pixels.data[j+3]=0;
   }
   ctx.putImageData(pixels,0,0);
   canvas.regions=details.map(data=>{const a=document.createElement('canvas');a.width=width;a.height=height;a.getContext('2d',{willReadFrequently:true}).putImageData(data,0,0);return a});
   return canvas;
 }finally{result.close()}
}
// A large central accessory above a garment can obscure the entire face.
// Require paired extensions in the same colour before promoting it to an anchor.
function headwear(canvas,fields,px){
 const {width:w,height:h,heads}=canvas,side=Math.min(w,h);
 const colours=i=>[px[4*i],px[4*i+1],px[4*i+2]];
 const hints=[];
 function tone(samples){
   let l=0,c=0;
   for(const i of samples){
     const [red,g,b]=colours(i);
     l+=.213*red+.715*g+.072*b;
     c+=Math.max(red,g,b)-Math.min(red,g,b);
   }
   return [l/(255*samples.length),c/(255*samples.length)];
 }
 if(!heads.some(a=>a.r>.08)){
   components(w,h,i=>fields[5][i]>.45,(_,q,n)=>{
     if(heads[0]?.gear||n<w*h*.012||n>w*h*.2)return;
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
         if(j<y-r&&Math.abs(k-x)>r*1.12)wings[+(k>x)]++;
         if(j<y-.7*r||Math.abs(k-x)<1.18*r)mask.push(i);
       }
     }
     if(Math.min(...wings)<.14*r*r)return;
     // Distinct paired warm accents on the sides of a costume mask.
     const patches=[0,0];
     for(let j=Math.floor(y+.3*r);j<y+1.28*r;j++){
       for(let k=Math.max(0,Math.floor(x-1.55*r));k<Math.min(w,x+1.55*r);k++){
         if(Math.abs(k-x)<.58*r)continue;
         const [a,b,c]=colours(j*w+k);
         if(a>90&&a-b>45&&a-c>28&&b-c<24)patches[+(k>x)]++;
       }
     }
     const accents=Math.min(...patches)>.035*r*r;
     const anchor={accents,x:x/w,y:y/h,r:r/side,gear:'pointed',tone:tone(mask),priority:Math.sqrt(n)};
     heads.unshift(anchor);
     for(const i of q.subarray(0,n))px[4*i+3]=255;
     for(const i of mask)px[4*i+3]=255;
   });
 }
 const head=heads[0];
 if(!head||head.gear||head.r<.045)return;
 const x=head.x*w,y=head.y*h,r=head.r*side;
 if(y<2*r)return;
 // Recover two bright, elongated pieces above the hair. Reject walls, windows
 // and a single bright patch, even when the segmentation labels them as props.
 components(w,h,i=>px[i*4]>165&&px[i*4+1]>165&&px[i*4+2]>165,(_,q,n)=>{
   if(n<.12*r*r||n>1.1*r*r)return;
   let l=w,t=h,b=0,right=0;
   for(const i of q.subarray(0,n)){
     const u=i%w,v=Math.floor(i/w);
     l=Math.min(l,u);right=Math.max(right,u);t=Math.min(t,v);b=Math.max(b,v);
   }
   if(!l||!t||right===w-1||l<x-2.6*r||right>x+2.6*r||b>y-.55*r||b<y-1.55*r||t>y-1.8*r||b-t<.85*r||right-l>b-t)return;
   hints.push({x:(l+right)/2,t,b,n,mask:q.slice(0,n)});
 });
 for(const a of hints)for(const b of hints){
   if(a.x>=x||b.x<=x||b.x-a.x<r||b.x-a.x>3*r||Math.abs(a.t-b.t)>.7*r||Math.abs(a.n-b.n)>.6*Math.max(a.n,b.n))continue;
   head.pieces=[a,b].map(v=>({x:(v.mask[0]%w)/w,y:Math.floor(v.mask[0]/w)/h}));
   head.gear='long';head.tone=tone([...a.mask,...b.mask]);
   for(const part of [a,b])for(const i of part.mask)px[i*4+3]=255;
   return;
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
   if(heads[index].gear==='pointed'&&n>.1*head.r**2){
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
function analyzeSource(source,cutout,ctx,index=0){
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
 data.gear=cutout?.heads[index]?.gear;
 data.accents=cutout?.heads[index]?.accents;
 data.gearTone=cutout?.heads[index]?.tone;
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
 const [hair,clothes]=cutout.regions.map((src,i)=>{
   ctx.clearRect(0,0,320,320);ctx.drawImage(src,...geometry);
   ctx.globalCompositeOperation='destination-in';ctx.drawImage(mask,0,0);
   ctx.globalCompositeOperation='source-over';
   return describePhoto(a,false,i===0?'hair':'clothes');
 });
 data.hair=hair;data.clothes=clothes;
 return [hair?'髮色 '+regionColor(hair,true):'未辨識到頭髮',clothes?'服裝 '+regionColor(clothes,false):'未辨識到服裝'].join(' · ');
}
