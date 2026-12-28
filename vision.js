// One descriptor for both the reference artwork and the selected subject.
function describePhoto(image,portrait=false,region=""){
 const size=64,canvas=document.createElement('canvas');
 canvas.width=canvas.height=size;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 ctx.drawImage(image,0,0,size,size);
 const pixels=ctx.getImageData(0,0,size,size).data;
 const bins=Array(15).fill(0);
 let minX=64,maxX=0,minY=64,maxY=0,count=0;
 let light2=0,weight=0,light=0,sat=0,texture=0,edges=0;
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
   light+=w*l;light2+=w*l*l;sat+=w*s;weight+=w;
   for(const step of [4,size*4]){
     if((step===4&&x===0)||j<step||pixels[j-step+3]<128)continue;
     texture+=w*Math.min(1,(Math.abs(pixels[j]-pixels[j-step])+Math.abs(pixels[j+1]-pixels[j-step+1])+Math.abs(pixels[j+2]-pixels[j-step+2]))/138);
     edges+=w;
   }
 }
 if(count<(region==='clothes'?85:32))return null;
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
 // Width profile and edge variation in the subject's own bounding box.
 const widths=[0,0,0],rows=[0,0,0];
 let mirrored=0,variation=0,prev=null;
 for(let y=minY;y<=maxY;y++){
   let left=maxX+1,right=minX-1;
   for(let x=minX;x<=maxX;x++){
     if(pixels[4*(y*size+x)+3]<128)continue;
     left=Math.min(left,x);right=x;
     if(pixels[4*(y*size+minX+maxX-x)+3]>=128)mirrored++;
   }
   const band=Math.floor((y-minY)*3/bh);
   widths[band]+=Math.max(0,right-left+1)/bw;rows[band]++;
   if(right<left){prev=null;continue}
   if(prev)variation+=Math.abs(left-prev[0])+Math.abs(right-prev[1]);
   prev=[left,right];
 }
 const shape=[...widths.map((v,i)=>v/Math.max(1,rows[i])),mirrored/count,Math.min(1,variation/(4*bw))];
 return [...bins.map(n=>n/weight),light/weight,sat/weight,texture/(edges||1),bw/(bw+bh),count/(bw*bh),...spatial,...shape,Math.sqrt(Math.max(0,light2/weight-(light/weight)**2)),...(!region&&!portrait?upperProfile(pixels,size,minX,minY,bw,bh):[])].map(v=>+v.toFixed(4));
}
// Measure upper silhouette projections across multiple horizontal cuts.
// Scores describe visible geometry, not anatomical labels. Dimensions are
// normalized to the occupied box and do not depend on colour or species.
function upperProfile(pixels,size,x0,y0,bw,bh){
 const clamp=n=>Math.min(1,Math.max(0,n));
 const best=[0,0,0,0],sections=[];
 for(const level of [.14,.22,.30,.38,.46]){
   const height=Math.round(level*bh);
   let count=0;
   for(let x=x0;x<x0+bw;x++){
     if(pixels[4*((y0+Math.max(0,height-1))*size+x)+3]>=128)count++;
   }
   sections.push(count/bw);
   if(height<3)continue;
   const parts=[];
   components(bw,height,i=>pixels[4*((y0+Math.floor(i/bw))*size+x0+i%bw)+3]>=128,(_,q,n)=>{
     if(n<Math.max(4,bw*bh*.003))return;
     let top=height,bottom=-1,l=bw,r=-1,centre=0;
     const widths=new Uint16Array(height);
     for(let j=0;j<n;j++){
       const x=q[j]%bw,y=Math.floor(q[j]/bw);
       top=Math.min(top,y);bottom=Math.max(bottom,y);
       l=Math.min(l,x);r=Math.max(r,x);centre+=x; widths[y]++;
     }
     const h=bottom-top+1,w=r-l+1;
     if(h<3||w<2||w>bw*.65)return;
     const band=Math.max(1,Math.round(h/3));
     let tip=0,base=0;
     for(let j=0;j<band;j++){tip+=widths[top+j];base+=widths[bottom-j]}
     const elong=clamp((h/w-.65)/1.65);
     const taper=clamp(1-tip/Math.max(1,base));
     const fill=n/(w*h),square=Math.min(h/w,w/h);
     parts.push({centre:centre/n,h,n,values:[
       elong*clamp(h/(bh*.32)),clamp(taper*1.65),
       square*clamp(1-Math.abs(fill-.78)*3)*(1-taper),
       clamp(w/h-.45)*clamp(1.35-fill)*clamp(tip/Math.max(1,base))
     ]});
   });
   // A single projection (e.g. side view) is weaker evidence than a pair.
   for(const p of parts)for(let i=0;i<best.length;i++){
     best[i]=Math.max(best[i],.45*p.values[i]*clamp(p.h/(bh*.22)));
   }
   for(let a=0;a<parts.length;a++)for(let b=0;b<a;b++){
     const p=parts[a],q=parts[b];
     const span=Math.abs(p.centre-q.centre)/bw;
     const strength=clamp(span/.32)*Math.sqrt(Math.min(p.n,q.n)/Math.max(p.n,q.n))*clamp(Math.min(p.h,q.h)/(bh*.17));
     for(let i=0;i<best.length;i++)best[i]=Math.max(best[i],strength*(p.values[i]+q.values[i])/2);
   }
 }
 return [...best,...sections];
}
function upperFit(photo,ref){
 // Compare evidence of projections. Smooth contours rely on the width samples alone.
 let overlap=0,total=0;
 for(let i=53;i<57;i++){
   overlap+=Math.min(photo[i],ref[i]);total+=Math.max(photo[i],ref[i]);
 }
 let difference=0;
 for(let i=57;i<62;i++)difference+=Math.abs(photo[i]-ref[i]);
 return total ? .7*(overlap/total)+.3*Math.exp(-difference) : Math.exp(-difference);
}
// Style is a visual resemblance, not a personality label. Scale every
// axis to 0..1 and compare the same cues on both sides.
const moods=['柔和可愛','俐落帥氣','清雅','圓潤呆萌','強烈霸氣','深色神祕'];
function moodAxes(f){
 const [soft,sharp,energy]=styleAxes(f);
 const light=f[15],round=Math.min(1,f[19]/.78)*(1-Math.abs(2*f[18]-1));
 return [.5*soft+.3*light+.2*energy,.45*sharp+.3*f[50]+.25*(1-light),
   .35*soft+.35*(1-f[16])+.3*light,.45*round+.35*soft+.2*f[50],
   .45*energy+.4*sharp+.15*f[51],.55*(1-light)+.25*sharp+.2*(1-f[16])];
}
function moodName(f){
 const values=moodAxes(f);
 return moods[values.indexOf(Math.max(...values))];
}
function photoParts(p,photo){
 const ref=VISUAL[p.id];
 const overlap=data=>Math.min(1,ref.slice(0,15).reduce((s,n,i)=>s+Math.min(n,data[i]),0));
 const color=.35*overlap(photo)+.2*overlap(photo.hair||photo)+.45*overlap(photo.clothes||photo);
 const near=(a,b,k)=>Math.exp(-k*Math.abs(a-b));
 const width=[47,48,49].reduce((sum,i)=>sum+near(photo[i],ref[i],4),0)/3;
 // Match contrast relative to each image, independently of exposure.
 let delta=0,ab=0,aa=0,bb=0;
 for(let i=20;i<Math.min(47,photo.length,ref.length);i+=3){
   const overlap=Math.min(photo[i],ref[i]);
   const a=photo[i+1]-photo[15],b=ref[i+1]-ref[15];
   aa+=overlap*a*a;bb+=overlap*b*b;ab+=overlap*a*b;
   delta+=.32*Math.abs(photo[i]-ref[i])+overlap*(Math.abs(photo[i+1]-ref[i+1])+.7*Math.abs(photo[i+2]-ref[i+2]));
 }
 const energy=Math.sqrt(aa*bb);
 const contrast=energy>0?Math.min(1,(1+ab/energy)/2):1;
 const blend=.7*Math.min(1,energy/.025);
 const pattern=(1-blend)*Math.exp(-delta/2.4)+blend*contrast;
 const evidence=photo.fullScene?0:(photo.closeUp ? .3:1)*(.25+.75*Math.max(...photo.slice(53,57)));
 const similarity=upperFit(photo,ref);
 const blendProfile=(n,share)=>n+share*evidence*(similarity-n);
 const style=styleAxes(photo),target=styleAxes(ref);
 const mood=moodAxes(photo),other=moodAxes(ref);
 const styleFit=Math.exp(-5*mood.reduce((sum,v,i)=>sum+Math.abs(v-other[i]),0)/mood.length);
 return [color,near(photo[15],ref[15],3),near(photo[16],ref[16],3),
   near(photo[18],ref[18],6),near(photo[19],ref[19],4),blendProfile(width,.7),
   blendProfile(near(photo[50],ref[50],4),.5),blendProfile(near(photo[51],ref[51],3),.5),pattern,
   ...style.map((v,i)=>{
     const basic=.7*near(v,target[i],4)+.3*styleFit;
     return megaVisuals.has(p.id)&&!photo.fullScene ? .68*basic+.32*megaStyleFit(photo,ref) : basic;
   })];
}
// Photographic style, not a prediction of personality.
function styleAxes(f){
 const unit=x=>Math.max(0,Math.min(1,x));
 const contrast=unit(f[52]*3.5),edge=unit(f[17]*2.4);
 return [.4*f[15]+.3*(1-contrast)+.3*(1-edge),.55*edge+.45*contrast,.7*f[16]+.3*contrast];
}
const visualNames=['配色','明暗','鮮豔度','寬高比','填滿度','分段寬度','對稱度','邊緣起伏','局部明暗','柔和感','銳利感','活力感'];
const visualWeights=[14,3,3,4,3,5,3,2,8,5,5,5];
const portraitWeights=[14,4,3,1,1,2,1,1,10,8,8,7];
function photoWeights(photo){return photo.closeUp||photo.fullScene?portraitWeights:visualWeights}
// Compare visual complexity within the existing style budget.
const megaVisuals=new Set(window.MEGA.flatMap(p=>[p.id,p.id+20000]));
function megaStyleFit(photo,ref){
 const axes=f=>[Math.min(1,2.4*f[17]),Math.min(1,3.5*f[52]),f[51],
   Math.max(0,...f.slice(53,57)),.6*f[16]+.4*f[51]];
 const a=axes(photo),b=axes(ref);
 const weight=[1,1,1,photo.closeUp ? .2:1,1];
 const distance=a.reduce((s,x,i)=>s+weight[i]*Math.abs(x-b[i]),0)/(4+weight[3]);
 return Math.exp(-2*distance);
}
function photoScore(p,photo){
 const weights=photoWeights(photo);
 return photoParts(p,photo).reduce((sum,n,i)=>sum+n*weights[i],0);
}
function palette(photo){
 return photo.slice(0,15).map((v,i)=>[v,i]).sort((a,b)=>b[0]-a[0]).filter(([v])=>v>.045).slice(0,3).map(([,i])=>['紅','橘','黃','黃綠','綠','青綠','青','天藍','藍','紫','洋紅','粉紅','黑','灰','白'][i]+'色').join('、');
}
