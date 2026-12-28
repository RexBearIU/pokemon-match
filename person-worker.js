'use strict';
importScripts('portrait-kit.js','person.js?v=54');
let sequence=Promise.resolve();
onmessage=({data:{id,pixels}})=>{
 sequence=sequence.then(async()=>{
   const {width,height}=pixels;
   const canvas=new OffscreenCanvas(width,height);
   const ctx=canvas.getContext('2d',{willReadFrequently:true});
   ctx.putImageData(pixels,0,0);
   const mask=segmentFrame(await (segmenter??=createPersonModel()),canvas,ctx);
   const layers=mask?[mask,...mask.regions].map(c=>c.getContext('2d').getImageData(0,0,width,height)):[];
   postMessage({id,heads:mask?.heads,body:canvas.hasBody,layers},layers.map(l=>l.data.buffer));
 }).catch(e=>{console.warn('Segmentation worker unavailable',e.message);postMessage({id,error:true})});
};
