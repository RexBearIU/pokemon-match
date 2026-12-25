// MediaPipe Tasks Vision 0.10.14, SelfieSegmenter float16. All inference is local.
let segmenter;
const unpack64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function createPersonModel(){
 if(!window.portraitKit)await new Promise((ok,fail)=>{
  const tag=document.createElement('script');tag.src='portrait-kit.js';
  tag.onload=ok;tag.onerror=fail;document.head.append(tag);
 });
 const compressed=window.localWasm?new Blob([unpack64(window.localWasm)]).stream():(await fetch('person.bin')).body;
 const bytes=await new Response(compressed.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 const loader=window.localLoader?URL.createObjectURL(new Blob([localLoader],{type:'text/javascript'})):new URL('portrait-loader.js',location.href).href;
 const wasm=URL.createObjectURL(new Blob([bytes],{type:'application/wasm'}));
 try{
  return await portraitKit.ImageSegmenter.createFromOptions({
    wasmLoaderPath:loader,wasmBinaryPath:wasm
  },{baseOptions:{modelAssetBuffer:unpack64(personModel),delegate:'CPU'},runningMode:'IMAGE',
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
   const mask=result.confidenceMasks.at(-1),data=mask.getAsFloat32Array();
   const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
   let kept=0;
   for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
     const i=Math.floor(y*mask.height/canvas.height)*mask.width+Math.floor(x*mask.width/canvas.width);
     if(data[i]<.83)pixels.data[4*(y*canvas.width+x)+3]=0;
     else kept++;
   }
   if(kept<.015*canvas.width*canvas.height)return null;
   ctx.putImageData(pixels,0,0);
   return canvas;
 }finally{result.close()}
}

