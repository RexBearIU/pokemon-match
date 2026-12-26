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
   let kept=0,skin=0,hair=0;
   for(let i=0;i<width*height;i++){
     let category=0;
     for(let j=1;j<fields.length;j++)if(fields[j][i]>fields[category][i])category=j;
     if(!category||fields[category][i]<.7){pixels.data[4*i+3]=0;continue}
     kept++;if(category===3)skin++;if(category===1)hair++;
     if(category===1||category===4)details[category===1?0:1].data.set(pixels.data.subarray(i*4,i*4+4),i*4);
   }
   if(kept<.025*width*height||skin<.006*kept&&hair<.045*kept)return null;
   ctx.putImageData(pixels,0,0);
   canvas.regions=details.map(data=>{const a=document.createElement('canvas');a.width=width;a.height=height;a.getContext('2d').putImageData(data,0,0);return a});
   return canvas;
 }finally{result.close()}
}
// Select a connected foreground region after cropping so dragging can change the subject.
function centeredRegion(ctx){
 const img=ctx.getImageData(0,0,320,320),px=img.data;
 const seen=new Int32Array(320*320),queue=new Int32Array(seen.length);
 let best=0,weight=0,label=0;
 for(let i=0;i<seen.length;i++){
   if(seen[i]||px[i*4+3]<128)continue;
   seen[i]=++label;queue[0]=i;
   let size=1,score=0;
   for(let j=0;j<size;j++){
     const k=queue[j],x=k%320,y=(k/320)|0;
     score+=Math.max(0,1-((x-160)**2+(y-160)**2)/25600)**2;
     for(const l of [k-320,k+320,x?k-1:-1,x<319?k+1:-1]){
       if(l>=0&&l<seen.length&&!seen[l]&&px[l*4+3]>=128){queue[size++]=l;seen[l]=label}
     }
   }
   if(score>weight){best=label;weight=score}
 }
 for(let i=0;i<seen.length;i++)if(!best||weight<600||seen[i]!==best)px[i*4+3]=0;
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
