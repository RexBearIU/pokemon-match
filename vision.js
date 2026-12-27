// One descriptor for both the reference artwork and the local crop.
function describePhoto(image,portrait=false,region=""){
 const size=64,canvas=document.createElement('canvas');
 canvas.width=canvas.height=size;
 const ctx=canvas.getContext('2d');
 ctx.drawImage(image,0,0,size,size);
 const pixels=ctx.getImageData(0,0,size,size).data;
 const bins=Array(15).fill(0);
 let minX=64,maxX=0,minY=64,maxY=0,count=0;
 let weight=0,light=0,sat=0,texture=0,edges=0;
 for(let i=0;i<size*size;i++){
   const j=i*4,x=i%size,y=Math.floor(i/size);
   const radius=((x-31.5)**2+(y-31.5)**2)/1024;
   if(pixels[j+3]<128||(portrait&&radius>1))continue;
   count++;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
   const w=portrait?1-.72*radius:1;
   const r=pixels[j]/255,g=pixels[j+1]/255,b=pixels[j+2]/255;
   const hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo;
   const l=.2126*r+.7152*g+.0722*b,s=hi?d/hi:0;
   let hue=0;
   if(d)hue=((hi===r?(g-b)/d:hi===g?2+(b-r)/d:4+(r-g)/d)+6)%6*2;
   const a=Math.floor(hue),f=hue-a;
   // Dark hair often reflects the lighting. Attenuate weak tints without
   // losing strongly saturated dyed hair or changing reference artwork.
   const strength=region==='hair'?Math.min(1,d/.22):1;
   const chroma=Math.min(1,s*3,d*5)*strength;
   bins[a%12]+=w*chroma*(1-f);bins[(a+1)%12]+=w*chroma*f;
   bins[l<.25?12:l<.75?13:14]+=w*(1-chroma);
   light+=w*l;sat+=w*s;weight+=w;
   for(const step of [4,size*4]){
     if((step===4&&x===0)||j<step||pixels[j-step+3]<128)continue;
     texture+=w*Math.min(1,(Math.abs(pixels[j]-pixels[j-step])+Math.abs(pixels[j+1]-pixels[j-step+1])+Math.abs(pixels[j+2]-pixels[j-step+2]))/138);
     edges+=w;
   }
 }
 if(count<32)return null;
 const bw=maxX-minX+1,bh=maxY-minY+1;
 // Nine normalized zones capture spatial differences without identifying people.
 const zones=Array.from({length:9},()=>[0,0,0,0]);
 for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
   const z=zones[3*Math.floor((y-minY)*3/bh)+Math.floor((x-minX)*3/bw)];
   z[0]++;
   const j=(y*size+x)*4;
   if(pixels[j+3]<128||(portrait&&(x-31.5)**2+(y-31.5)**2>1024))continue;
   z[1]++;
   const r=pixels[j],g=pixels[j+1],b=pixels[j+2];
   z[2]+=(.213*r+.715*g+.072*b)/255;
   z[3]+=(Math.max(r,g,b)-Math.min(r,g,b))/255;
 }
 const spatial=zones.flatMap(([area,n,l,c])=>[n/(area||1),l/(n||1),c/(n||1)]);
 return [...bins.map(n=>n/weight),light/weight,sat/weight,texture/(edges||1),bw/(bw+bh),count/(bw*bh),...spatial].map(v=>+v.toFixed(4));
}
function photoParts(p,photo){
 const ref=VISUAL[p.id];
 const overlap=data=>Math.min(1,ref.slice(0,15).reduce((s,n,i)=>s+Math.min(n,data[i]),0));
 const color=.4*overlap(photo)+.3*overlap(photo.hair||photo)+.3*overlap(photo.clothes||photo);
 const roundness=a=>Math.min(1,a[19]/.785)*Math.max(0,1-2*Math.abs(a[18]-.5));
 const softness=a=>.45*a[15]+.3*(1-a[16])+.25*(1-a[17]);
 const near=(a,b,k)=>Math.max(0,1-k*Math.abs(a-b));
 const outline=.5*near(photo[18],ref[18],2)+.5*near(photo[19],ref[19],1.4);
 // Match contrast relative to each image, independently of exposure.
 let delta=0,ab=0,aa=0,bb=0;
 for(let i=20;i<Math.min(47,photo.length,ref.length);i+=3){
   const overlap=Math.min(photo[i],ref[i]);
   const a=photo[i+1]-photo[15],b=ref[i+1]-ref[15];
   aa+=overlap*a*a;bb+=overlap*b*b;ab+=overlap*a*b;
   delta+=.32*Math.abs(photo[i]-ref[i])+overlap*(Math.abs(photo[i+1]-ref[i+1])+.7*Math.abs(photo[i+2]-ref[i+2]));
 }
 const energy=Math.sqrt(aa*bb);
 const contrast=(1+ab/Math.max(.001,energy))/2;
 const blend=.7*Math.min(1,energy/.025);
 const pattern=ref.length<47||photo.length<47?outline:(1-blend)*Math.exp(-delta/3.4)+blend*contrast;
 return [color,near(photo[15],ref[15],1.6),near(photo[16],ref[16],1.4),
   near(photo[17],ref[17],3),outline,near(roundness(photo),roundness(ref),1.3),
   near(softness(photo),softness(ref),2),pattern];
}
const visualNames=['配色','明暗','鮮豔度','紋理','輪廓','圓潤度','柔和度','局部明暗'],visualWeights=[14,5,4,6,6,5,4,16];
function photoScore(p,photo){return photoParts(p,photo).reduce((sum,n,i)=>sum+n*visualWeights[i],0)}
function palette(photo){
 return photo.slice(0,15).map((v,i)=>[v,i]).sort((a,b)=>b[0]-a[0]).filter(([v])=>v>.045).slice(0,3).map(([,i])=>['紅','橘','黃','黃綠','綠','青綠','青','天藍','藍','紫','洋紅','粉紅','黑','灰','白'][i]+'色').join('、');
}
