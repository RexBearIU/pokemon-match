// One descriptor for both the reference artwork and the local crop.
function describePhoto(image,portrait=false){
 const size=64,canvas=document.createElement('canvas');
 canvas.width=canvas.height=size;
 const ctx=canvas.getContext('2d');
 ctx.drawImage(image,0,0,size,size);
 const pixels=ctx.getImageData(0,0,size,size).data;
 const bins=Array(15).fill(0);
 let weight=0,light=0,sat=0,texture=0,edges=0;
 for(let i=0;i<size*size;i++){
   const j=i*4,x=i%size,y=Math.floor(i/size);
   const radius=((x-31.5)**2+(y-31.5)**2)/1024;
   if(pixels[j+3]<128||(portrait&&radius>1))continue;
   const w=portrait?1-.72*radius:1;
   const r=pixels[j]/255,g=pixels[j+1]/255,b=pixels[j+2]/255;
   const hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo;
   const l=.2126*r+.7152*g+.0722*b,s=hi?d/hi:0;
   let hue=0;
   if(d)hue=((hi===r?(g-b)/d:hi===g?2+(b-r)/d:4+(r-g)/d)+6)%6*2;
   const a=Math.floor(hue),f=hue-a;
   const chroma=Math.min(1,s*3,d*5);
   bins[a%12]+=w*chroma*(1-f);bins[(a+1)%12]+=w*chroma*f;
   bins[l<.25?12:l<.75?13:14]+=w*(1-chroma);
   light+=w*l;sat+=w*s;weight+=w;
   for(const step of [4,size*4]){
     if((step===4&&x===0)||j<step||pixels[j-step+3]<128)continue;
     texture+=w*Math.min(1,(Math.abs(pixels[j]-pixels[j-step])+Math.abs(pixels[j+1]-pixels[j-step+1])+Math.abs(pixels[j+2]-pixels[j-step+2]))/138);
     edges+=w;
   }
 }
 if(!weight)return null;
 return [...bins.map(n=>n/weight),light/weight,sat/weight,texture/(edges||1)].map(v=>+v.toFixed(4));
}
function photoParts(p,photo){
 const ref=VISUAL[p.id];
 const color=ref.slice(0,15).reduce((s,n,i)=>s+Math.min(n,photo[i]),0);
 return [Math.min(color,1),...[15,16,17].map(i=>Math.max(0,1-Math.abs(ref[i]-photo[i])*(i===17?3:1)))];
}
function photoScore(p,photo){
 const [color,light,sat,texture]=photoParts(p,photo);
 return 13*color+5*light+4*sat+3*texture;
}
function palette(photo){
 return photo.slice(0,15).map((v,i)=>[v,i]).sort((a,b)=>b[0]-a[0]).filter(([v])=>v>.045).slice(0,3).map(([,i])=>['紅','橘','黃','黃綠','綠','青綠','青','天藍','藍','紫','洋紅','粉紅','黑','灰','白'][i]+'色').join('、');
}
