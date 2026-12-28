// One descriptor for both the reference artwork and the selected subject.
function describePhoto(image,portrait=false,region=""){
 const size=64,canvas=document.createElement('canvas');
 canvas.width=canvas.height=size;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 ctx.drawImage(image,0,0,size,size);
 const pixels=ctx.getImageData(0,0,size,size).data;
 const bins=Array(15).fill(0);
 const stats=new Float32Array(size*5);
 const bands=Array.from({length:size},()=>new Float32Array(15));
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
   const row=bands[y];
   row[a%12]+=chroma*(1-f);row[(a+1)%12]+=chroma*f;
   row[l<.25?12:l<.75?13:14]+=1-chroma;
   stats[5*y]++;stats[5*y+1]+=l;stats[5*y+2]+=l*l;
   light+=w*l;light2+=w*l*l;sat+=w*s;weight+=w;
   for(const step of [4,size*4]){
     if((step===4&&x===0)||j<step||pixels[j-step+3]<128)continue;
     const rough=Math.min(1,(Math.abs(pixels[j]-pixels[j-step])+Math.abs(pixels[j+1]-pixels[j-step+1])+Math.abs(pixels[j+2]-pixels[j-step+2]))/138);
     texture+=w*rough;stats[5*y+3]+=rough;stats[5*y+4]++;edges+=w;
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
 // Locate the upper mass separately so legs and wide bases do not set its scale.
 const split=minY+Math.ceil(.55*bh);
 const colours=(lo,hi)=>{
   const v=Array(15).fill(0);
   for(let y=lo;y<hi;y++)for(let j=0;j<15;j++)v[j]+=bands[y][j];
   const n=v.reduce((a,b)=>a+b,0);
   return n?v.map(x=>x/n):bins.map(x=>x/weight);
 };
 const windows=[[0,.32],[.15,.53],[.34,.75],[.60,1]].map(([lo,hi])=>[minY+Math.floor(bh*lo),minY+Math.ceil(bh*hi)]);
 const regions=[],pair=Array(19).fill(0);
 if(!portrait&&!region){
   let l=maxX,r=minX;
   for(let y=minY;y<split;y++)for(let x=minX;x<=maxX;x++){
     if(pixels[4*(y*size+x)+3]<128)continue;
     l=Math.min(l,x);r=Math.max(r,x);
   }
   const upper=silhouette(pixels,size,l,minY,r-l+1,split-minY);
   const mid=minY+Math.ceil(bh/2);
   regions.push(...colours(minY,mid),...colours(mid,maxY+1),
      ...upperProfile(pixels,size,l,minY,r-l+1,split-minY),...upper.slice(64));
   for(let j=0;j<64;j+=16)for(let i=j;i<j+8;i+=2)
     regions.push((upper[i]+upper[i+1]+upper[i+8]+upper[i+9])/4);
 }
 const shape=[...widths.map((v,i)=>v/Math.max(1,rows[i])),mirrored/count,Math.min(1,variation/(4*bw))];
 return [...bins.map(n=>n/weight),light/weight,sat/weight,texture/(edges||1),bw/(bw+bh),count/(bw*bh),...spatial,...shape,Math.sqrt(Math.max(0,light2/weight-(light/weight)**2)),...(!region&&!portrait?[...upperProfile(pixels,size,minX,minY,bw,bh,pair),...silhouette(pixels,size,minX,minY,bw,bh),...regions,...pair.slice(0,5),...surfaceFeatures(pixels,size,minX,minY,bw,bh),...pair.slice(5,17),...accent(pixels,size),...colourRelations(pixels,size,minX,minY,bw,bh),
    ...windows.flatMap(([lo,hi])=>packPatch(colours(lo,hi))),
    ...[0,2].map(i=>(windowTexture(stats,...windows[i])*16+windowTexture(stats,...windows[i+1]))/255),...pair.slice(17),...printedFeatures(pixels,size,minX,minY,bw,bh)]:[])].map(v=>+v.toFixed(4));
}
// Measure upper silhouette projections across multiple horizontal cuts.
// Scores describe visible geometry, not anatomical labels. Dimensions are
// normalized to the occupied box and do not depend on colour or species.
// Follow the direction of each component, independently of its scale.
// Estimate tip, base, inner and rim colours in its own coordinate system.
// Tiny high-chroma patches can be lost in a whole-image histogram.
// Use the strongest local colour departure after removing common lighting.
function accent(px,size){
 const counts=new Float32Array(36);
 let x=0,y=0,n=0;
 for(let j=0;j<px.length;j+=4){
   if(px[j+3]<128)continue;
   n++;
   const r=px[j],g=px[j+1],b=px[j+2];
   const u=r-(g+b)/2,v=.866*(g-b);
   const strength=Math.max(0,Math.hypot(u,v)-36)/200;
   if(!strength)continue;
   const theta=Math.atan2(v,u);
   x+=strength*Math.cos(theta);y+=strength*Math.sin(theta);
   counts[(36+Math.round(18*theta/Math.PI))%36]+=strength;
 }
 const mean=Math.atan2(y,x);
 let max=0,angle=0;
 for(let i=0;i<36;i++){
   const theta=i*Math.PI/18;
   const area=counts[i]+.5*(counts[(i+35)%36]+counts[(i+1)%36]);
   const score=Math.min(1,area/Math.max(3,n*.012))*Math.min(1,Math.abs(Math.sin((theta-mean)/2))*2);
   if(score>max){max=score;angle=theta}
 }
 return [.5+.5*Math.cos(angle),.5+.5*Math.sin(angle),max,Math.min(1,Math.hypot(x,y)/Math.max(1,n))];
}
function accentFit(a,b){
 const d=Math.hypot(a[292]-b[292],a[293]-b[293]);
 return Math.exp(-4*d-2*Math.abs(a[294]-b[294])-Math.abs(a[295]-b[295]));
}
function partColours(px,size,x0,y0,bw,q,n,dx,dy){
 const length=Math.hypot(dx,dy)||1;
 const axis=dx/length,up=dy/length;
 let lo=Infinity,hi=-Infinity;
 const along=[],across=[];
 for(let i=0;i<n;i++){
   const x=q[i]%bw,y=Math.floor(q[i]/bw);
   const t=x*axis-y*up;
   along.push(t);across.push(x*up+y*axis);
   lo=Math.min(lo,t);hi=Math.max(hi,t);
 }
 const cuts=Math.max(2,Math.round((hi-lo)/2));
 const left=Array(cuts).fill(Infinity),right=Array(cuts).fill(-Infinity);
 for(let i=0;i<n;i++){
   const t=along[i]=(along[i]-lo)/Math.max(.001,hi-lo);
   const j=Math.min(cuts-1,Math.floor(t*cuts));
   left[j]=Math.min(left[j],across[i]);right[j]=Math.max(right[j],across[i]);
 }
 const groups=Array.from({length:5},()=>[0,0,0,0]);
 for(let i=0;i<n;i++){
   const t=along[i],j=Math.min(cuts-1,Math.floor(t*cuts));
   const pos=4*((y0+Math.floor(q[i]/bw))*size+x0+q[i]%bw);
   const add=g=>{for(let c=0;c<3;c++)groups[g][c]+=px[pos+c]/255;groups[g][3]++};
   add(4);
   if(t>.74)add(0);
   if(t<.35)add(1);
   const span=right[j]-left[j];
   if(t>.1&&t<.9&&span>=2)add(Math.abs(across[i]-(left[j]+right[j])/2)<span*.28?2:3);
 }
 return groups.slice(0,4).flatMap(g=>{
   const row=g[3]?g:groups[4];
   return row.slice(0,3).map(v=>v/row[3]);
 });
}
function detailFit(a,b){
 if(!a[213]||!b[213])return 0;
 let diff=0,hue=0;
 for(let k=280;k<292;k+=3){
   const x=Math.max(.2,a[k],a[k+1],a[k+2]),y=Math.max(.2,b[k],b[k+1],b[k+2]);
   for(let i=k;i<k+3;i++)hue+=Math.abs(a[i]/x-b[i]/y)+.45*Math.abs(a[i]-b[i]);
   if(k===280||k===286)for(let i=k;i<k+3;i++)diff+=Math.abs((a[i]-a[i+3])-(b[i]-b[i+3]));
 }
 return Math.exp(-hue/3-diff/2)*Math.min(1,b[213]/a[213]*2);
}
function upperProfile(pixels,size,x0,y0,bw,bh,pair){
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
     // Tilt is measured between the centres of the top and bottom thirds.
     // Texture samples only adjacent opaque pixels within the projection.
     let dx=0,rough=0,steps=0,hard=0,xt=0,xb=0;
     if(pair)for(let j=0;j<n;j++){
       const x=q[j]%bw,y=Math.floor(q[j]/bw);
       if(y<top+band)xt+=x/tip;
       if(y>bottom-band)xb+=x/base;
       const k=4*((y0+y)*size+x0+x);
       for(const d of [4,size*4]){
         if((d===4?x:y)===0||pixels[k-d+3]<128)continue;
         const change=Math.min(1,(Math.abs(pixels[k]-pixels[k-d])+Math.abs(pixels[k+1]-pixels[k-d+1])+Math.abs(pixels[k+2]-pixels[k-d+2]))/138);
         rough+=change;hard+=change*change;steps++;
       }
     }
     dx=xt-xb;
     const angle=Math.atan2(dx,h-band)/(Math.PI/2);
     // Width/height is independent of which side of the head a piece sits on.
     // Estimate bend from the middle centroid against the straight chord.
     const mid=(centre-xt*tip-xb*base)/Math.max(1,n-tip-base);
     const bend=n>tip+base&&h>=5?clamp(3*Math.abs(mid-(xt+xb)/2)/Math.hypot(w,h)):0;
     const profile=[w/(w+h),bend,tip/(tip+base),hard/Math.max(.001,rough)];
     const colours=pair&&partColours(pixels,size,x0,y0,bw,q,n,dx,h-band);
     parts.push({profile,colours,centre:centre/n,h,n,angle,rough:rough/Math.max(1,steps),values:[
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
     if(pair&&strength>pair[0]){
       const direction=Math.sign(p.centre-q.centre);
       pair[0]=strength;
       pair[1]=(p.h+q.h)/(2*bh);
       pair[2]=.5+direction*(p.angle-q.angle)/4;
       pair[3]=Math.min(p.h,q.h)/Math.max(p.h,q.h)*(1-Math.abs(p.angle+q.angle)/2);
       pair[4]=(p.rough+q.rough)/2;
       // Four 4-bit measurements. Missing pairs are gated by pair[0].
       const code=i=>Math.round(7.5*(p.profile[i]+q.profile[i]));
       pair[17]=(16*code(0)+code(1))/255;
       pair[18]=(16*code(2)+code(3))/255;
       for(let i=0;i<12;i++)pair[5+i]=(p.colours[i]+q.colours[i])/2;
     }
     for(let i=0;i<best.length;i++)best[i]=Math.max(best[i],strength*(p.values[i]+q.values[i])/2);
   }
 }
 return [...best,...sections];
}
// Normalized 8 x 8 occupancy plus the upper contour in sixteen strips.
// Sample bin centres evenly, including when the subject is narrower than 64px.
function silhouette(pixels,size,x0,y0,w,h){
 const grid=new Array(64).fill(0),top=new Array(16).fill(0);
 for(let x=0;x<64;x++){
   const u=x0+Math.floor((x+.5)*w/64);
   let found=false;
   for(let y=0;y<64;y++){
     const v=y0+Math.floor((y+.5)*h/64);
     if(pixels[(v*size+u)*4+3]<128)continue;
     grid[(y>>3)*8+(x>>3)]+=1/64;
     if(!found){top[x>>2]+=(64-y)/256;found=true}
   }
 }
 return [...grid,...top];
}
function silhouetteFit(a,b){
 let direct=0,flip=0,mass=0;
 for(let i=0;i<64;i++){
   const x=a[62+i],y=b[62+i];
   mass+=x+y;direct+=Math.abs(x-y);flip+=Math.abs(x-b[62+(i^7)]);
 }
 const overlap=1-Math.min(direct,flip)/Math.max(.001,mass);
 return overlap*overlap;
}
function crestFit(a,b){
 let direct=0,flip=0;
 for(let i=0;i<16;i++){
   direct+=Math.abs(a[126+i]-b[126+i]);
   flip+=Math.abs(a[126+i]-b[141-i]);
 }
 return .55*upperFit(a,b)+.45*Math.exp(-Math.min(direct,flip)/4);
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
 const values=f.headSample&&!hasCostume(f)?tonalProfile(f):moodAxes(f);
 return moods[values.indexOf(Math.max(...values))];
}
function localParts(p,photo){
 const ref=VISUAL[p.id];
 // Adjacent hue bins overlap under minor changes in lighting.
 const overlap=data=>{
   let exact=0,nearby=0;
   for(let i=0;i<15;i++){
     const smooth=v=>i>=12?v[i]:.6*v[i]+.2*(v[(i+11)%12]+v[(i+1)%12]);
     exact+=Math.min(data[i],ref[i]);nearby+=Math.min(smooth(data),smooth(ref));
   }
   return Math.min(1,.5*(exact+nearby));
 };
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
 const style=styleAxes(photo),target=styleAxes(ref);
 const mood=moodAxes(photo),other=moodAxes(ref);
 const styleFit=Math.exp(-5*mood.reduce((sum,v,i)=>sum+Math.abs(v-other[i]),0)/mood.length);
 return [color,near(photo[15],ref[15],3),near(photo[16],ref[16],3),
   near(photo[18],ref[18],6),near(photo[19],ref[19],4),width,
   near(photo[50],ref[50],4),near(photo[51],ref[51],3),pattern,
   ...style.map((v,i)=>.7*near(v,target[i],4)+.3*styleFit)];
}
// Photographic style, not a prediction of personality.
function styleAxes(f){
 const unit=x=>Math.max(0,Math.min(1,x));
 const contrast=unit(f[52]*3.5),edge=unit(f[17]*2.4);
 return [.4*f[15]+.3*(1-contrast)+.3*(1-edge),.55*edge+.45*contrast,.7*f[16]+.3*contrast];
}
// The same five continuous measurements are used for both inputs.
// No pair means no evidence, not a reason to reward a smooth silhouette.
function projectionFit(a,b){
 const length=Math.abs(a[214]-b[214]);
 const tilt=Math.abs(a[215]-b[215]);
 const symmetry=Math.abs(a[216]-b[216]);
 const texture=Math.abs(a[217]-b[217]);
 return Math.exp(-2*Math.abs(a[213]-b[213])-3*length-2*tilt-symmetry-texture);
}
// Stored indices 142..171 are upper and lower palettes, 172..196
// upper projections and contour, 197..212 the 4x4 upper occupancy.
function regionalFit(a,b){
 let d=0,f=0,top=0,mirror=0,edge=0;
 for(let i=0;i<16;i++){
   d+=Math.abs(a[197+i]-b[197+i]);
   f+=Math.abs(a[197+i]-b[197+(i^3)]);
   top+=Math.abs(a[181+i]-b[181+i]);
   mirror+=Math.abs(a[181+i]-b[196-i]);
 }
 for(let i=172;i<181;i++)edge+=Math.abs(a[i]-b[i]);
 return Math.exp(-.16*Math.min(d,f)-.13*Math.min(top,mirror)-.17*edge);
}
function paletteFit(a,b,i=0,j=0){
 let fit=0;
 for(let k=0;k<15;k++){
   // Bhattacharyya coefficient keeps small, distinctive accents visible.
   const x=a[i+k],y=b[j+k];
   fit+=Math.sqrt(x*y);
 }
 return Math.min(1,fit);
}
// 218..235 opponent colours, 236..247 directional texture,
// 248..271 colour accents by height, 272..279 luminance histogram.
function surfaceFeatures(px,size,x0,y0,w,h){
 const zones=Array.from({length:9},()=>[0,0,0]);
 const stats=new Float32Array(size*5);
 const bands=Array.from({length:3},()=>Array(8).fill(0)),tones=Array(8).fill(0);
 const energy=Array(12).fill(0),counts=energy.slice();
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=4*((y+y0)*size+x+x0);
   if(px[i+3]<128)continue;
   const r=px[i]/255,g=px[i+1]/255,b=px[i+2]/255;
   const z=zones[3*Math.floor(y*3/h)+Math.floor(x*3/w)];
   z[0]+=r-g;z[1]+=(r+g)/2-b;z[2]++;
   const l=.213*r+.715*g+.072*b;
   tones[Math.min(7,Math.floor(l*8))]++;
   const row=bands[y<h*.2?0:y<h*.55?1:2];
   const hi=Math.max(r,g,b),d=hi-Math.min(r,g,b);
   const chroma=Math.min(1,2*d);
   if(d){
     const hue=((hi===r?(g-b)/d:hi===g?2+(b-r)/d:4+(r-g)/d)+6)%6;
     const k=Math.floor(hue),u=hue-k;
     row[k]+=chroma*(1-u);row[(k+1)%6]+=chroma*u;
   }
   row[6]+=(1-chroma)*(1-l)**2;row[7]+=(1-chroma)*l*l;
   for(let k=0;k<12;k++){
     const step=1<<(2*Math.floor(k/4)),dir=k%4;
     const dx=dir===1?0:dir===3?-step:step,dy=dir===0?0:step;
     if(x+dx<0||x+dx>=w||y+dy>=h)continue;
     const j=i+4*(dx+dy*size);
     if(px[j+3]<128)continue;
     energy[k]+=Math.min(1,(Math.abs(px[i]-px[j])+Math.abs(px[i+1]-px[j+1])+Math.abs(px[i+2]-px[j+2]))/260);
     counts[k]++;
   }
 }
 const norm=v=>{const n=v.reduce((a,b)=>a+b,0)||1;return v.map(x=>x/n)};
 return [...zones.flatMap(([u,v,n])=>[.5+.5*u/(n||1),.5+.5*v/(n||1)]),
   ...energy.map((x,k)=>x/(counts[k]||1)),...bands.flatMap(norm),...norm(tones)];
}
function surfaceFit(a,b){
 let direct=0,flip=0;
 for(let mirror=0;mirror<2;mirror++){
   let d=0,n=0;
   for(let k=0;k<9;k++){
     const m=mirror?k+2-2*(k%3):k;
     const w=Math.min(a[20+3*k],b[20+3*m]);
     d+=w*(Math.abs(a[218+2*k]-b[218+2*m])+Math.abs(a[219+2*k]-b[219+2*m]));
     n+=w;
   }
   const v=n?Math.exp(-5*d/n):0;
   if(mirror)flip=v;else direct=v;
 }
 let delta=0;
 for(let i=236;i<248;i++)delta+=Math.abs(a[i]-b[i]);
 const hist=i=>{
   let d=0;
   for(let k=i;k<i+8;k++)d+=(Math.sqrt(a[k])-Math.sqrt(b[k]))**2;
   return Math.exp(-2*d);
 };
 return [Math.max(direct,flip),Math.exp(-delta/2),hist(248),hist(256),hist(264),hist(272)];
}
function markingFit(a,b){
 let best=0;
 for(let mirror=0;mirror<2;mirror++){
   let error=0,total=0;
   for(let k=0;k<9;k++){
     const i=20+3*k,j=20+3*(mirror?k+2-2*(k%3):k);
     const w=Math.min(a[i],b[j]);
     const x=(a[i+1]-a[15])/Math.max(.08,a[52]);
     const y=(b[j+1]-b[15])/Math.max(.08,b[52]);
     error+=w*Math.abs(x-y);
     total+=w;
   }
   if(total)best=Math.max(best,Math.exp(-1.5*error/total));
 }
 return best;
}
// Compare only opaque pixel pairs. Log channel ratios cancel a shared
// multiplicative colour cast. Quantize the most frequent colour pairs
// separately at three distances, normalized to the occupied bounds.
function colourRelations(px,size,x0,y0,w,h){
 const bins=new Int8Array(w*h).fill(-1),logs=new Float32Array(w*h*3);
 for(let i=0;i<bins.length;i++){
   const j=((y0+Math.floor(i/w))*size+x0+i%w)*4;
   if(px[j+3]<128)continue;
   const r=px[j],g=px[j+1],b=px[j+2];
   const hi=Math.max(r,g,b),d=hi-Math.min(r,g,b);
   const hue=d?((hi===r?(g-b)/d:hi===g?2+(b-r)/d:4+(r-g)/d)+6)%6:0;
   bins[i]=d<Math.max(28,hi*.25)||hi<55 ? (r+2*g+b<540?6:7) : Math.round(hue)%6;
   for(let c=0;c<3;c++)logs[i*3+c]=Math.log(Math.max(8,px[j+c]));
 }
 const result=[];
 for(const fraction of [.05,.2,.45]){
   const step=Math.max(1,Math.round(Math.min(w,h)*fraction));
   const counts=new Uint16Array(64),ratios=[0,0,0,0,0];
   let n=0;
   for(let i=0;i<bins.length;i++){
     if(bins[i]<0)continue;
     for(let dir=0;dir<2;dir++){
       if(!dir&&i%w+step>=w)continue;
       const j=i+(dir?w:1)*step;
       if(j>=bins.length||bins[j]<0)continue;
       const a=bins[i],b=bins[j];
       counts[Math.min(a,b)*8+Math.max(a,b)]++;n++;
       const dr=logs[i*3]-logs[j*3],dg=logs[i*3+1]-logs[j*3+1],db=logs[i*3+2]-logs[j*3+2];
       const contrast=Math.abs((dr+dg+db)/3);
       ratios[0]+=Math.min(1,contrast);
       ratios[1]+=Math.min(1,Math.abs(dr-dg));
       ratios[2]+=Math.min(1,Math.abs(dg-db));
       ratios[3]+=Math.min(1,Math.abs(db-dr));
       ratios[4]+=a===b?1:0;
     }
   }
   result.push(...ratios.map(v=>v/(n||1)));
   // Cross-colour pairs only. Square roots keep small accents visible.
   for(let k=0;k<3;k++){
     let best=0;counts[0]=0;
     for(let j=1;j<64;j++)if(j%9&&counts[j]>counts[best])best=j;
     result.push(best/255,Math.sqrt(counts[best]/(n||1)));
     counts[best]=0;
   }
 }
 return result;
}
// Adjacent hue bins receive partial credit. Never count one patch twice.
function channelNear(a,b){
 if(a===b)return 1;
 if(a>=6||b>=6)return 0;
 const gap=Math.abs(a-b);
 return gap===1||gap===5 ? .65 : 0;
}
const pairNear=Float32Array.from({length:4096},(_,i)=>{
 const a=i>>6,b=i&63,x=a>>3,y=a&7,u=b>>3,v=b&7;
 return Math.max(channelNear(x,u)*channelNear(y,v),channelNear(x,v)*channelNear(y,u));
});
let pairFrequency;
function relationFit(a,b){
 if(!pairFrequency){
   const rows=Object.values(VISUAL);
   pairFrequency=new Float32Array(192);
   for(const f of rows)for(let d=0;d<3;d++)for(let i=301+d*11;i<307+d*11;i+=2){
     if(f[i+1]>.05)pairFrequency[64*d+Math.round(f[i]*255)]++;
   }
   pairFrequency=pairFrequency.map(n=>1+Math.min(3,Math.log((rows.length+1)/(n+1))));
 }
 let ratio=0,spatial=0,intersection=0,total=0,confidence=0,area=0;
 for(let d=0;d<3;d++){
   const start=296+d*11;
   for(let k=start;k<start+4;k++)ratio+=Math.abs(a[k]-b[k]);
   spatial+=Math.abs(a[start+4]-b[start+4]);
   let used=0,matched=0;
   for(let i=start+5;i<start+11;i+=2){
     const id=Math.round(a[i]*255),w=pairFrequency[d*64+id];
     confidence+=a[i+1]*(w-1)/3;
     area+=a[i+1];
     total+=w*a[i+1]+pairFrequency[d*64+Math.round(b[i]*255)]*b[i+1];
     if(!id)continue;
     for(let j=start+5;j<start+11;j+=2)if(id===Math.round(b[j]*255)){
       intersection+=2*w*Math.min(a[i+1],b[j+1]);
       matched|=1<<(i-start);used|=1<<(j-start);break;
     }
   }
   for(let i=start+5;i<start+11;i+=2){
     if((matched&(1<<(i-start)))||!a[i+1])continue;
     const id=Math.round(a[i]*255);
     let best=0,mask=0;
     for(let j=start+5;j<start+11;j+=2){
       if(used&(1<<(j-start)))continue;
       const other=Math.round(b[j]*255);
       const overlap=pairNear[id*64+other]*Math.min(a[i+1],b[j+1])*
         (pairFrequency[d*64+id]+pairFrequency[d*64+other]);
       if(overlap>best){best=overlap;mask=1<<(j-start)}
     }
     used|=mask;intersection+=best;
   }
 }
 const relative=Math.exp(-ratio/1.6),spacing=Math.exp(-spatial/1.4);
 return [relative,spacing,total?Math.min(1,intersection/total):spacing,confidence/Math.max(1,area)];
}
// Four overlapping windows let the position of a marking vary with pose.
// Each window stores its two dominant colours and their absolute shares.
function windowTexture(stats,lo,hi){
 let n=0,l=0,l2=0,rough=0,count=0;
 for(let y=lo;y<hi;y++){
   n+=stats[5*y];l+=stats[5*y+1];l2+=stats[5*y+2];
   rough+=stats[5*y+3];count+=stats[5*y+4];
 }
 return n?textureCode(Math.sqrt(Math.max(0,l2/n-(l/n)**2)),rough/(count||1)):0;
}
function textureCode(contrast,rough){
 return 4*Math.min(3,Math.floor(contrast*12))+Math.min(3,Math.floor(rough*10));
}
function packPatch(hist){
 let a=0,b=1;
 for(let i=1;i<15;i++)if(hist[i]>hist[a])a=i;
 b=a===0?1:0;
 for(let i=0;i<15;i++)if(i!==a&&hist[i]>hist[b])b=i;
 const result=[(16*a+b)/255,(16*Math.round(hist[a]*15)+Math.round(hist[b]*15))/255];
 if(hist.length>=53)result.push(textureCode(hist[52],hist[17]));
 return result;
}
function patchColours(a,b){
 if(a===b)return 1;
 if(a>=12||b>=12)return a>=12&&b>=12&&Math.abs(a-b)===1 ? .35:0;
 const d=Math.abs(a-b);
 return [1,.75,.3][Math.min(d,12-d)]||0;
}
function patchFit(p,ref,i){
 const ids=Math.round(p[0]*255),areas=Math.round(p[1]*255);
 const other=Math.round(ref[i]*255),weights=Math.round(ref[i+1]*255);
 const a=ids>>4,b=ids&15,x=other>>4,y=other&15;
 const u=areas>>4,v=areas&15,m=weights>>4,n=weights&15;
 const same=patchColours(a,x)*Math.min(u,m)+patchColours(b,y)*Math.min(v,n);
 const flip=patchColours(a,y)*Math.min(u,n)+patchColours(b,x)*Math.min(v,m);
 const palette=2*Math.max(same,flip)/Math.max(1,u+v+m+n);
 const j=(i-329)/2,packed=Math.round(ref[337+(j>>1)]*255);
 const code=(j&1)?packed&15:packed>>4;
 const d=Math.abs((code>>2)-(p[2]>>2))+Math.abs((code&3)-(p[2]&3));
 return .65*palette+.35*Math.exp(-d*.55);
}
function localMatch(photo,ref){
 const {hat,face,wear}=photo.patches;
 let score=0,weight=0;
 function add(p,first,last,w){
   if(!p)return;
   let best=0;
   for(let j=first;j<=last;j++)best=Math.max(best,patchFit(p,ref,329+2*j));
   score+=w*best;weight+=w;
 }
 add(hat,0,1,2);
 add(face,1,2,1);
 add(wear,2,3,1.5);
 return weight?score/weight:null;
}
const visualNames=['相對配色','色彩分布','局部造型','配色組合','輪廓比例','風格質感'];
const visualWeights=[12,12,12,8,6,10];
// Triggered only by a segmented accessory AND independent garment evidence.
// The catalogue and the user's answers never affect mode selection.
function hasCostume(f){
 if(f?.helmet&&f.clothes&&f.patches?.hat&&!f.fullScene){
   // A coordinated hat or a covered forehead alone is common in portraits.
   // Require a structured motif or a print corroborated by a prop.
   const printed=(Math.round(f.helmet[343]*255)>>4)>=5;
   if(hasStructure(f)||(printed&&f.prop))return true;
 }
 if(!f?.crown||f.fullScene||!f.patches?.hat||!f.clothes||!f.patches.face)return false;
 const top=f.crown;
 if(top[213]<.45||top[214]<.10)return false;
 const hat=f.patches.hat,wear=f.patches.wear;
 if(!wear)return false;
 const colour=Math.round(hat[0]*255)>>4;
 const garment=f.clothes;
 let support=0;
 for(let i=0;i<15;i++)support+=patchColours(colour,i)*garment[i];
 const contrast=Math.abs(top[280]-top[283])+Math.abs(top[281]-top[284])+Math.abs(top[282]-top[285]);
 return support>.20&&(top[294]>.12||contrast>.18||top[216]>.65);
}
function photoMaximum(f){return f?.artwork?100:hasCostume(f)?90:60}
// Compare both palettes using the same segmented regions for ranking and display.
function portraitPalette(f,ref){
 const whole=wardrobeFit(f,ref),head=f.hair||f.headSample;
 const upper=head ? paletteFit(head,ref,0,142) : whole;
 const garment=f.clothes;
 if(!garment||f.closeUp)return .7*whole+.3*upper;
 // Give colourful garments more say than neutral fabrics in mixed lighting.
 const weight=.3+.2*Math.min(1,garment[16]);
 return (.8-weight)*whole+weight*wardrobeFit(garment,ref)+.2*upper;
}
function wardrobeFit(a,b){
 // Smoothed histogram overlap, tolerant of exposure and neighbouring hues.
 let overlap=0;
 for(let i=0;i<15;i++){
   const x=i>=12?a[i]:.5*a[i]+.25*(a[(i+11)%12]+a[(i+1)%12]);
   const y=i>=12?b[i]:.5*b[i]+.25*(b[(i+11)%12]+b[(i+1)%12]);
   overlap+=Math.sqrt(x*y);
 }
 return Math.min(1,overlap);
}
// Strongest compact contrasting component, and a pair at similar height.
// Work inside the opaque area. Coordinates are relative to its own bounds.
function printedFeatures(px,size,x0,y0,w,h){
 const at=i=>4*((y0+Math.floor(i/w))*size+x0+i%w);
 const mark=new Uint8Array(w*h),step=Math.max(2,Math.round(Math.min(w,h)*.10));
 let total=0;
 for(let i=0;i<mark.length;i++){
   const j=at(i);
   if(px[j+3]<128)continue;
   total++;
   let count=0,diff=0;
   for(const off of [-step,step,-step*w,step*w]){
     const k=i+off;
     if(k<0||k>=w*h||Math.abs(k%w-i%w)>step)continue;
     const t=at(k);
     if(px[t+3]<128)continue;
     count++;
     if(Math.abs(px[j]-px[t])+Math.abs(px[j+1]-px[t+1])+Math.abs(px[j+2]-px[t+2])>144)diff++;
   }
   if(count>=3&&diff>=3)mark[i]=1;
 }
 const spots=[];
 components(w,h,i=>mark[i],(_,q,n)=>{
   if(n<3||n>total*.12)return;
   let x=0,y=0,r=0,g=0,b=0;
   for(let k=0;k<n;k++){
     const i=q[k],j=at(i);
     x+=i%w;y+=Math.floor(i/w);r+=px[j];g+=px[j+1];b+=px[j+2];
   }
   const high=Math.max(r,g,b),d=high-Math.min(r,g,b);
   const hue=d<32*n?(high<135*n?12:13):Math.round(((high===r?(g-b)/d:high===g?2+(b-r)/d:4+(r-g)/d)+6)*2)%12;
   spots.push({x:x/n/w,y:y/n/h,hue,n});
 });
 spots.sort((a,b)=>b.n-a.n);
 let pair=0,space=0;
 for(let i=0;i<Math.min(spots.length,12);i++)for(let j=0;j<i;j++){
   const a=spots[i],b=spots[j],span=Math.abs(a.x-b.x);
   if(span<.14||Math.abs(a.y-b.y)>.1||a.hue!==b.hue)continue;
   const score=Math.min(1,100*a.n/total)*Math.sqrt(a.n/b.n);
   if(score>pair){pair=score;space=span}
 }
 const m=spots[0];
 if(!m)return [0,0,0];
 const pack=(a,b)=>(Math.round(15*a)*16+Math.round(15*b))/255;
 return [pack(m.hue/15,Math.min(1,Math.sqrt(m.n/total)*4)),pack(Math.abs(2*m.x-1),m.y),pack(pair,space)];
}
function printFit(a,b){
 const x=Math.round(a[341]*255),y=Math.round(b[341]*255);
 if(!(x&15)||!(y&15))return 0;
 const c=Math.round(a[342]*255),d=Math.round(b[342]*255);
 const l=Math.round(a[343]*255),r=Math.round(b[343]*255);
 const scale=Math.abs((x&15)-(y&15)),position=Math.abs((c>>4)-(d>>4))+Math.abs((c&15)-(d&15));
 const pair=Math.abs((l>>4)-(r>>4))+Math.abs((l&15)-(r&15));
 return (.4+.6*patchColours(x>>4,y>>4))*Math.exp(-.05*scale-.06*position-.05*pair);
}
function partProfileFit(a,b){
 if(!a[213]||!b[213])return 0;
 let delta=0;
 for(let i=339;i<=340;i++){
   const u=Math.round(a[i]*255),v=Math.round(b[i]*255);
   delta+=Math.abs((u>>4)-(v>>4))+Math.abs((u&15)-(v&15));
 }
 return Math.exp(-delta/10);
}
// Compare a carried object's colour, axial proportions and contrast with
// the outer cells of the reference. Single silhouettes cannot name objects.
function propFit(item,ref){
 const colour=Math.max(paletteFit(item,ref,0,142),paletteFit(item,ref,0,157));
 let best=0;
 for(const cell of [0,2,3,5,6,8]){
   const j=20+3*cell;
   if(ref[j]<.08)continue;
   const distance=Math.abs(item[15]-ref[j+1])+Math.abs(item[16]*item[15]-ref[j+2]);
   const edge=cell%3?7:0;
   let columns=0,rows=0;
   for(let i=0;i<8;i++){
     if(ref[62+i*8+edge]>.1)rows++;
     if(ref[62+Math.floor(cell/3)*24+i]>.1)columns++;
   }
   const aspect=rows/(rows+columns||1);
   const shape=Math.min(Math.abs(aspect-item[18]),Math.abs(1-aspect-item[18]));
   best=Math.max(best,Math.exp(-2*distance-2*shape));
 }
 return .5*colour+.5*best;
}
function outfitParts(photo,ref,id){
 const top=photo.helmet;
 const main=.55*wardrobeFit(photo.clothes,ref)+.45*paletteFit(top,ref,0,142);
 const patch=localMatch(photo,ref);
 const pattern=printFit(top,ref);
 // A reconstructed cap can contain small holes and isolated shadow spots.
 // Prefer regional colours unless independent markings support the pattern.
 const textureShare=photo.profile&&photo.tool&&!hasStructure(photo) ? .15 : .50;
 let detail=(Math.round(top[341]*255)&15)>0 ? textureShare*pattern+(1-textureShare)*patch:patch;
 if(photo.print)detail=.8*detail+.2*printFit(photo.print,ref);
 const shape=crestFit(top,ref);
 const accessory=photo.prop?propFit(photo.prop,ref):shape;
 let gear=.35*regionalFit(top,ref)+.30*shape+.35*accessory;
 const motif=catalogueMotif(photo,id);
 if(motif){
   if(motif.layout!==null)detail=.6*detail+.4*motif.layout;
   const object=objectEvidence(photo,id);
   if(object!==null){
     const contribution=photo.tool?.length ? .65 : .35;
     gear+=contribution*(object-gear);
   }
   else if(motif.tool!==null)gear=.55*gear+.45*motif.tool;
   gear=.82*gear+.18*motif.paint;
 }
 const combo=Math.cbrt(main*gear*detail);
 const style=styleAxes(top),target=styleAxes(ref);
 if(hasStructure(photo)&&typeof ORNAMENTS!=='undefined'){
   const [form,placement,pigment]=frameMatch(photo,ORNAMENTS[id]);
   // Paired marks form a local coordinate system even if an outer ear
   // is foreshortened. Discount chance alignments in unrelated colours.
   const geometry=.3*gear+.15*partProfileFit(top,ref)+.55*form*pigment;
   const position=.3*detail+.7*placement*pigment;
   const local=.25*combo+.15*detailFit(top,ref)+.6*pigment;
   return [main,position,geometry,local,shape,style.reduce((sum,v,i)=>sum+Math.exp(-3*Math.abs(v-target[i])),0)/3];
 }
 return [main,detail,gear,combo,shape,style.reduce((sum,v,i)=>sum+Math.exp(-3*Math.abs(v-target[i])),0)/3];
}
function costumeParts(photo,ref,id){
 if(photo.helmet)return outfitParts(photo,ref,id);
 const top=photo.crown;
 const main=wardrobeFit(photo.clothes,ref);
 const hueDistance=Math.hypot(top[292]-ref[292],top[293]-ref[293]);
 const accent=Math.exp(-4*hueDistance*hueDistance)*Math.exp(-1.5*Math.abs(top[294]-ref[294]));
 // Missing or nearly neutral accents should not imply a default hue.
 const palette=main+.35*Math.min(1,top[294]*3)*(accent-main);
 // A change of scale or pose can change the apparent tilt and length.
 // Give paired parts credit for their surface, direction and proportions.
 const length=Math.abs(top[214]-ref[214]),tilt=Math.abs(top[215]-ref[215]);
 const grain=Math.abs(top[217]-ref[217]);
 // Pair confidence includes the area balance of the two components.
 // Compare it relatively, so one-sided poses can still match.
 const paired=Math.min(1,ref[213]*2.5)*Math.exp(-.5*Math.abs(top[213]-ref[213]));
 const symmetry=Math.abs(top[216]-ref[216]);
 const geometry=paired*Math.exp(-3*length-1.5*tilt-4*grain-1.6*symmetry);
 const material=paired*Math.exp(-2*Math.abs(top[286]-ref[286])-2*Math.abs(top[287]-ref[287])-2*Math.abs(top[288]-ref[288]));
 let gear=.68*(.7*geometry+.3*material)+.32*partProfileFit(top,ref);
 if(photo.prop)gear=.85*gear+.15*(objectEvidence(photo,id)??propFit(photo.prop,ref));
 let placement=localMatch(photo,ref);
 if((Math.round(top[343]*255)>>4)>=5)placement=.8*placement+.2*printFit(top,ref);
 // Reward multiple agreements without a name, type or species lookup.
 if(photo.print)placement=.8*placement+.2*printFit(photo.print,ref);
 const agreement=Math.cbrt(palette*gear*placement);
 const style=styleAxes(top),target=styleAxes(ref);
 const mood=style.reduce((sum,v,i)=>sum+Math.exp(-3*Math.abs(v-target[i])),0)/3;
 return [palette,placement,gear,agreement,crestFit(top,ref),mood];
}
// Check transparent or nearly uniform borders before running the person model.
// Flood only from the perimeter. Enclosed markings must stay opaque.
function artworkCandidate(source){
 const c=document.createElement('canvas'),n=128;
 c.width=c.height=n;
 const ctx=c.getContext('2d',{willReadFrequently:true});
 ctx.drawImage(source,0,0,n,n);
 const img=ctx.getImageData(0,0,n,n),a=img.data,border=[];
 for(let i=0;i<n;i++)border.push(i,n*(n-1)+i,n*i,n*i+n-1);
 const transparent=border.filter(i=>a[4*i+3]<128).length>border.length*.75;
 if(!transparent){
   const bg=[0,1,2].map(k=>border.map(i=>a[4*i+k]).sort((x,y)=>x-y)[2*n]);
   const close=i=>Math.max(Math.abs(a[i*4]-bg[0]),Math.abs(a[i*4+1]-bg[1]),Math.abs(a[i*4+2]-bg[2]))<20;
   if(border.filter(close).length<border.length*.86)return null;
   const q=[];
   const visit=i=>{if(a[4*i+3]&&close(i)){a[4*i+3]=0;q.push(i)}};
   border.forEach(visit);
   for(let j=0;j<q.length;j++){
     const i=q[j];if(i%n)visit(i-1);if(i%n<n-1)visit(i+1);
     if(i>=n)visit(i-n);if(i<n*(n-1))visit(i+n);
   }
   ctx.putImageData(img,0,0);
 }
 let mass=0;
 for(let i=3;i<a.length;i+=4)if(a[i]>=128)mass++;
 if(mass<n*n*.05||mass>n*n*.90)return null;
 let f=describePhoto(transparent?source:c);
 if(!f||f[19]>.92)return null;
 const mirrored=document.createElement('canvas');mirrored.width=mirrored.height=n;
 const flip=mirrored.getContext('2d');
 flip.translate(n,0);flip.scale(-1,1);flip.drawImage(c,0,0);
 let g=describePhoto(mirrored);
 function quality(f,g){
 let best=0;
 for(const ref of Object.values(VISUAL)){
   const shape=silhouetteFit(f,ref);
   if(shape<.49)continue;
   const colour=paletteFit(f,ref);
   if(colour<.74)continue;
   const pattern=Math.max(markingFit(f,ref),g?markingFit(g,ref):0);
   const texture=Math.exp(-6*Math.abs(f[17]-ref[17])-5*Math.abs(f[52]-ref[52]));
   best=Math.max(best,.37*shape+.30*colour+.18*pattern+.15*texture);
 }
 return best;
 }
 let best=quality(f,g);
 if(best<.87&&best>.48){
   for(const angle of [-.19,.19]){
     const tile=document.createElement('canvas');tile.width=tile.height=n;
     const t=tile.getContext('2d');t.translate(n/2,n/2);t.rotate(angle);
     t.drawImage(c,-n*.43,-n*.43,n*.86,n*.86);
     const trial=describePhoto(tile);
     if(!trial)continue;
     flip.clearRect(0,0,n,n);flip.drawImage(tile,0,0);
     const reversed=describePhoto(mirrored),score=quality(trial,reversed);
     if(score>best){best=score;f=trial;g=reversed}
   }
 }
 if(best<.81)return null;
 f.artwork=true;f.mirror=g;
 return {data:f,preview:c,label:'圖鑑圖片比對'};
}
function artworkParts(f,ref){
 const mirror=f.mirror;
 const pattern=Math.max(markingFit(f,ref),mirror?markingFit(mirror,ref):0);
 const texture=surfaceFit(f,ref);
 const local=Math.max(crestFit(f,ref),mirror?crestFit(mirror,ref):0);
 return [paletteFit(f,ref),pattern,local,
   (paletteFit(f,ref,142,142)+paletteFit(f,ref,157,157))/2,
   silhouetteFit(f,ref),.5*texture[1]+.5*texture[5]];
}
function photoWeights(f){
 if(f.artwork)return [22,18,10,10,30,10];
 if(hasStructure(f)&&hasCostume(f))return [13.5,22.5,22.5,18,4.5,9];
 if(hasCostume(f))return [30,12,25,8,5,10];
 if(f.fullScene)return [16,14,5,7,3,15];
 if(f.headSample)return f.closeUp?[10,9,9,7,5,20]:[10,10,11,7,6,16];
 if(f.crown?.[213]>.4)return [11,12,17,9,3,8];
 if(f.closeUp)return [14,13,9,8,2,14];
 return visualWeights;
}
// Rectangular crops have artificial edges. Leave the silhouette and
// accessory geometry entirely to the segmented branch.
function contextParts(raw,ref,head){
 const offset=head?142:157;
 const palette=.6*paletteFit(raw,ref,0,offset)+.4*wardrobeFit(raw,ref);
 const [relative,spacing,pairs,confidence]=relationFit(raw,ref);
 const map=markingFit(raw,ref);
 const pattern=(Math.round(raw[341]*255)&15)?printFit(raw,ref):relative;
 const style=styleAxes(raw),target=styleAxes(ref);
 const mood=style.reduce((sum,v,i)=>sum+Math.exp(-3*Math.abs(v-target[i])),0)/3;
 return [palette,.4*spacing+.35*map+.25*pattern,null,
   relative+confidence*(pairs-relative),null,mood];
}
// Compare independent shortlists once per photo, never across participants.
// A full-scene candidate needs support from the selected foreground too.
const crossCache=new WeakMap();
function crossEvidence(photo){
 if(crossCache.has(photo))return crossCache.get(photo);
 const weights=photoWeights(photo),broad=photo.scene,rows=[],otherWeights=photoWeights(broad);
 for(const id in VISUAL){
   const p={id},primary=maskedParts(p,photo),secondary=maskedParts(p,broad);
   let a=0,b=0;
   for(let i=0;i<6;i++){
     a+=primary[i]*weights[i];
     b+=secondary[i]*otherWeights[i];
   }
   rows.push({id:+id,a,b});
 }
 const top=new Map();
 for(const axis of ['a','b']){
   rows.sort((r,s)=>s[axis]-r[axis]);
   for(let i=0;i<32;i++){
     const r=rows[i];
     r[axis+'Rank']=i+1;top.set(r.id,r);
   }
 }
 const out=new Map();
 for(const r of top.values()){
   const ref=VISUAL[r.id];
   const detail=localMatch(photo,ref);
   if(detail===null)continue;
   const both=!!(r.aRank&&r.bRank);
   const evidence=both?Math.sqrt((33-r.aRank)*(33-r.bRank))/32:0;
   // Rank agreement alone cannot establish a match. Check the actual patches.
   const support=.55*detail+.25*wardrobeFit(photo.clothes||photo,ref)+.2*evidence;
   out.set(r.id,{support,both});
 }
 crossCache.set(photo,out);
 return out;
}
function photoParts(p,photo){
 // In auto mode each form contributes one score. The selected display
 // palette never changes rank, score breakdown or another participant.
 if(p.autoRef&&!photo.artwork){
   const a=photoParts({id:p.autoRef},photo),alt=alternatePalette.get(p.autoRef);
   if(!alt)return a;
   if(hasCostume(photo)){
     const b=photoParts(alt,photo);
     // Avoid assembling a fictitious outfit out of unrelated colour regions.
     const weights=photoWeights(photo);
     const better=b.reduce((n,x,i)=>n+(x-a[i])*weights[i],0)>0;
     return a.map((v,i)=>better ? .9*b[i]+.1*v:.9*v+.1*b[i]);
   }
   // Preserve ordinary silhouette and texture across both colour variants.
   if(photo.headSample&&!photo.fullScene){
     const gain=portraitPalette(photo,VISUAL[alt.id])-portraitPalette(photo,VISUAL[p.autoRef]);
     if(gain>0){
       const b=photoParts(alt,photo);
       const mix=Math.min(.9,6*gain);
       for(const i of [0,1,3])a[i]+=mix*(b[i]-a[i]);
     }
     return a;
   }
   const garment=photo.clothes||photo;
   const gain=wardrobeFit(garment,VISUAL[alt.id])-wardrobeFit(garment,VISUAL[p.autoRef]);
   if(gain>.04){
     const b=photoParts(alt,photo),amount=Math.min(.65,2*gain);
     for(const i of [0,1,3])a[i]+=amount*(b[i]-a[i]);
   }
   return a;
 }
 if(photo.artwork)return artworkParts(photo,VISUAL[p.id]);
 const main=maskedParts(p,photo),context=photo.context;
 if(!context||photo.fullScene)return main;
 const {features,weight,head}=context;
 const other=contextParts(features,VISUAL[p.id],head);
 const blended=main.map((value,i)=>other[i]===null?value:value+weight*(other[i]-value));
 if(photo.scene&&photo.patches){
   const item=crossEvidence(photo).get(+p.id);
   if(item){
     const effect=weight*(item.both?1:.35);
     blended[1]+=effect*(item.support-blended[1]);
     blended[3]+=effect*(item.support-blended[3]);
   }
 }
 return blended;
}
function maskedParts(p,photo){
 if(hasCostume(photo)){
   const ref=VISUAL[p.id],parts=costumeParts(photo,ref,p.id);
   if(!photo.profile&&!hasStructure(photo)&&!photo.crown){
     const [colour,layout]=outfitSupport(photo,ref);
     parts[0]+=.28*(colour-parts[0]);
     parts[1]+=.25*(layout-parts[1]);
   }
   return parts;
 }
 const a=localParts(p,photo),ref=VISUAL[p.id];
 const basicStyle=(a[9]+a[10]+a[11])/3;
 const shape=photo.closeUp||photo.fullScene?
   (a[3]+a[4]+2*a[5]+a[6]+a[7])/6:
   (4*a[3]+3*a[4]+5*a[5]+3*a[6]+2*a[7])/17;
 const top=photo.crown||photo;
 const headColor=paletteFit(top,ref,142,142);
 const lowerColor=paletteFit(photo.clothes||photo,ref,photo.clothes?0:157,157);
 const hue=.55*a[0]+.25*headColor+.2*lowerColor;
 const colour=(11*hue+2*a[1]+2*a[2])/15;
 // A head crop is anchored to the segmentation, never to the avatar.
 const crest=crestFit(photo.crown||photo,ref);
 const outline=silhouetteFit(photo,ref);
 const regional=regionalFit(top,ref);
 let overall=photo.fullScene ? .65*a[8]+.35*colour :
   photo.closeUp ? .35*regional+.15*crest+.15*outline+.35*a[8] :
   .34*regional+.23*crest+.28*outline+.15*a[8];
 if(!photo.fullScene&&top[213]>0){
   const influence=(photo.crown ? .55 : .25)*top[213];
   overall+=influence*(.45*projectionFit(top,ref)+.55*detailFit(top,ref)-overall);
 }
 const [map,texture,tip,mid,base,tones]=surfaceFit(photo,ref);
 const focus=photo.crown ? surfaceFit(top,ref) : null;
 const accents=focus ? .4*focus[2]+.35*focus[3]+.25*base:.25*tip+.4*mid+.35*base;
 // Compare the arrangement of light/dark patches relative to the subject.
 // A uniformly brighter exposure should preserve the pattern.
 const motif=markingFit(top,ref);
 const style=portraitStyleFit(photo,ref,.55*basicStyle+.25*texture+.2*tones);
 const baseColour=.60*colour+.25*accents+.15*map;
 const confidence=top[294]*Math.min(1,top[295]*4);
 const outfit=baseColour+.35*confidence*(accentFit(top,ref)-baseColour);
 const [relative,spacing,combination,evidence]=relationFit(photo,ref);
 const head=photo.crown?relationFit(top,ref):null;
 // Common pairs (e.g. light and dark neutrals) are weak evidence.
 // Fall back to texture and silhouette when little colour information survives.
 const prior=.30*overall+.15*motif+.30*shape+.25*style;
 const pairScore=prior+evidence*(combination-prior);
 const localScore=head ? prior+head[3]*(head[2]-prior) : pairScore;
 const parts=[.65*outfit+.35*relative,.25*spacing+.45*motif+.30*map,
   overall,.55*localScore+.45*pairScore,shape,style];
 if(photo.patches&&!photo.fullScene){
   const match=localMatch(photo,ref);
   if(match!==null){
     // Keep this coarse signal below three points of the photo score.
     const strength=photo.patches.hat ? .16 : .08;
     const combined=parts[0]+parts[1]+parts[2]+parts[3]+parts[4]+parts[5];
     parts[2]+=strength*(match-combined/6);
     parts[2]=Math.max(0,Math.min(1,parts[2]));
   }
 }
 // If only one accessory cue survives, retain normal portrait weights.
 // A paired silhouette plus coordinated clothing can still contribute.
 if(photo.headSample&&photo.clothes&&!photo.fullScene){
   // Saturated garments carry more reliable hue than skin or deep shadows.
   const garment=photo.clothes;
   const vivid=Math.min(.45,Math.max(0,garment[16]-.28));
   parts[0]+=vivid*(wardrobeFit(garment,ref)-parts[0]);
   const split=.45*paletteFit(photo.hair||photo.headSample,ref,0,142)+.55*paletteFit(garment,ref,0,157);
   parts[1]+=.2*(split-parts[1]);
 }
 if(photo.crown&&photo.clothes&&photo.headSample&&!photo.fullScene){
   const [colour,layout]=outfitSupport(photo,ref);
   const weight=Math.min(.35,photo.crown[213]*.35);
   parts[0]+=weight*(colour-parts[0]);
   parts[1]+=weight*(layout-parts[1]);
 }
 if(photo.ornaments?.length&&!photo.fullScene&&typeof ORNAMENTS!=='undefined'){
   const support=jewelleryFit(photo.ornaments,ORNAMENTS[p.id]);
   parts[2]+=Math.min(1-parts[2],1.5*support/photoWeights(photo)[2]);
 }
 if(photo.print&&!photo.fullScene)parts[1]+=.1*(printFit(photo.print,ref)-parts[1]);
 if(photo.prop&&!photo.fullScene)parts[2]+=.1*((objectEvidence(photo,p.id)??propFit(photo.prop,ref))-parts[2]);
 if(megaVisuals.has(p.id)&&!photo.fullScene){
   const detail=megaStyleFit(photo,ref);
   parts[5]+=.32*(detail-parts[5]);
 }
 return parts;
}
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

// Quantise contiguous colour regions, retaining geometry independently of pose.
function colourBlobs(px,w,h,minArea){
 const labels=new Uint8Array(w*h);
 for(let i=0;i<labels.length;i++){
   const j=i*4;
   if(px[j+3]<128)continue;
   const r=px[j],g=px[j+1],b=px[j+2],hi=Math.max(r,g,b),d=hi-Math.min(r,g,b);
   const l=(r+2*g+b)/4;
   labels[i]=1+(l<48?12:d<Math.max(30,.19*hi)?(l<95?12:l<177?13:14):
     Math.round(2*(6+(hi===r?(g-b)/d:hi===g?2+(b-r)/d:4+(r-g)/d)))%12);
 }
 const q=new Int32Array(w*h),out=[];
 for(let i=0;i<labels.length;i++){
   const key=labels[i];if(!key)continue;
   let n=1,x=0,y=0,xx=0,xy=0,yy=0,left=w,right=0,top=h,bottom=0;
   q[0]=i;labels[i]=0;
   for(let k=0;k<n;k++){
     const t=q[k],a=t%w,b=Math.floor(t/w);
     x+=a;y+=b;xx+=a*a;yy+=b*b;xy+=a*b;
     left=Math.min(left,a);right=Math.max(right,a);top=Math.min(top,b);bottom=Math.max(bottom,b);
     for(const j of [t-w,t+w,a?t-1:-1,a<w-1?t+1:-1]){
       if(labels[j]===key){labels[j]=0;q[n++]=j}
     }
   }
   if(n<minArea)continue;
   x/=n;y/=n;xx=xx/n-x*x;yy=yy/n-y*y;xy=xy/n-x*y;
   const spread=Math.hypot(xx-yy,2*xy),length=Math.sqrt(6*(xx+yy+spread));
   const ratio=Math.sqrt((xx+yy-spread+1)/(xx+yy+spread+1));
   out.push({x,y,n,left,right,top,bottom,length,ratio,key:key-1,indices:q.slice(0,n)});
 }
 return out.sort((a,b)=>b.n-a.n);
}
// A compact description for all forms. Small high-contrast marks in the upper
// region and long outer regions are kept separately from the base colour.
function motifSignature(image){
 const t=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
 t.canvas.width=t.canvas.height=96;t.drawImage(image,0,0,96,96);
 const px=t.getImageData(0,0,96,96).data;
 const blobs=colourBlobs(px,96,96,4);
 if(!blobs.length)return [];
 let l=96,r=0,u=96,d=0,n=0;
 for(const b of blobs){l=Math.min(l,b.left);r=Math.max(r,b.right);u=Math.min(u,b.top);d=Math.max(d,b.bottom);n+=b.n}
 const w=r-l+1,h=d-u+1,upper=new Uint16Array(15),marks=[],tools=[];
 for(const b of blobs){
   const x=(b.x-l)/w,y=(b.y-u)/h;
   for(const i of b.indices)if(Math.floor(i/96)<u+h*.52)upper[b.key]++;
   if(b.n>.006*n&&b.length>.24*Math.max(w,h)&&b.ratio<.52&&Math.abs(x-.5)>.15)
     tools.push([b.key,Math.round(b.ratio*16)]);
   if(y>.73||b.n>n*.065||b.ratio<.35||b.n<n*.0015)continue;
   let diff=0,count=0;
   const step=Math.max(2,Math.round(Math.sqrt(b.n)*.95));
   for(const off of [-step,step,-step*96,step*96]){
     const j=(Math.round(b.y)*96+Math.round(b.x)+off)*4;
     if(!(px[j+3]>=128))continue;
     const i=b.indices[0]*4;count++;
     diff+=Math.abs(px[i]-px[j])+Math.abs(px[i+1]-px[j+1])+Math.abs(px[i+2]-px[j+2]);
   }
   if(count>=3&&diff/count>104)marks.push([b.key,Math.round(x*15),Math.round(y*15)]);
 }
 const base=upper.indexOf(Math.max(...upper));
 return [base,tools.slice(0,4),marks.filter(a=>a[0]!==base).slice(0,9)];
}

// Match spots one-to-one, allowing a different face scale, tilt and mirroring.
// Keep the base and carried-object evidence independent of mark count.
function motifFit(photo,target){
 if(!photo.motif||!target?.length)return null;
 const [base,,allMarks]=photo.motif,[other,tools,spots]=target;
 const marks=allMarks.slice(0,5),paint=patchColours(base,other);
 let layout=0;
 for(let i=0;i<marks.length;i++)for(let j=0;j<i;j++){
   const [c,x,y]=marks[i],[d,u,v]=marks[j];
   if(Math.hypot(x-u,y-v)<2)continue;
   for(const a of spots)for(const b of spots){
     if(a===b)continue;
     const pair=Math.sqrt(patchColours(c,a[0])*patchColours(d,b[0]));
     if(!pair||pair<=layout)continue;
     const dx=a[1]-b[1],dy=a[2]-b[2];
     const scale=Math.hypot(dx,dy)/Math.hypot(x-u,y-v);
     if(scale<.32||scale>2)continue;
     const error=Math.abs(Math.abs(dx)-Math.abs(x-u)*scale)+Math.abs(dy-(y-v)*scale);
     const seed=pair*Math.exp(-.35*error-.25*Math.abs(Math.log(scale)));
     if(seed<=layout)continue;
     const flip=dx*(x-u)<0?-1:1;
     let used=0,total=0;
     for(let k=0;k<marks.length;k++){
       if(k===i||k===j)continue;
       const [colour,mx,my]=marks[k];
       const tx=a[1]+flip*scale*(mx-x),ty=a[2]+scale*(my-y);
       let best=0,bit=0;
       for(let t=0;t<spots.length;t++){
         const point=spots[t];
         if(point===a||point===b||(used&(1<<t)))continue;
         const fit=patchColours(colour,point[0])*Math.exp(-.6*Math.hypot(tx-point[1],ty-point[2]));
         if(fit>best){best=fit;bit=1<<t}
       }
       used|=bit;total+=best;
     }
     layout=Math.max(layout,seed*(2+total)/marks.length);
   }
 }
 let tool=0;
 if(photo.tool)for(const [key,width] of tools)
   tool=Math.max(tool,patchColours(photo.tool[0],key)*Math.exp(-.12*Math.abs(photo.tool[1]-width)));
 return {paint,layout:marks.length>=2?layout:null,tool:photo.tool?tool:null};
}

const motifCache=new WeakMap();
function catalogueMotif(photo,id){
 if(!photo.motif||typeof MOTIFS==='undefined'||!MOTIFS[id])return null;
 let cache=motifCache.get(photo);
 if(!cache)motifCache.set(photo,cache=new Map());
 if(!cache.has(id))cache.set(id,motifFit(photo,MOTIFS[id]));
 return cache.get(id);
}

// Upper-region colour islands. Encode hue, centre, elongation, axis, area,
// and compactness in a shared coordinate system, independent of species.
function ornamentMap(image,portrait=false){
 const size=144,t=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
 t.canvas.width=t.canvas.height=size;t.drawImage(image,0,0,size,size);
 const px=t.getImageData(0,0,size,size).data;
 const blobs=colourBlobs(px,size,size,5);
 if(!blobs.length)return [];
 let left=size,right=0,top=size,bottom=0,total=0;
 for(const b of blobs){
   left=Math.min(left,b.left);right=Math.max(right,b.right);
   top=Math.min(top,b.top);bottom=Math.max(bottom,b.bottom);total+=b.n;
 }
 if(portrait){left=top=0;right=bottom=size-1}
 const w=right-left+1,h=bottom-top+1,out=[];
 for(const b of blobs){
   const x=(b.x-left)/w,y=(b.y-top)/h;
   if(b.key>=12||y>.68||b.n>total*.095||b.n<total*.0008)continue;
   const fill=b.n/((b.right-b.left+1)*(b.bottom-b.top+1));
   if(b.ratio<.12||fill<.22)continue;
   let r=0,g=0,blue=0,xy=0,diff=0;
   for(const i of b.indices){
     r+=px[4*i];g+=px[4*i+1];blue+=px[4*i+2];
     const dx=i%size-b.x,dy=Math.floor(i/size)-b.y;
     xy+=2*dx*dy;diff+=dx*dx-dy*dy;
   }
   const chroma=(Math.max(r,g,blue)-Math.min(r,g,blue))/b.n;
   if(chroma<37)continue;
   const radius=Math.max(3,Math.sqrt(b.n)*.93);
   let visible=0,contrast=0;
   for(let j=0;j<12;j++){
     const a=j*Math.PI/6,u=Math.round(b.x+Math.cos(a)*radius),v=Math.round(b.y+Math.sin(a)*radius);
     if(u<0||u>=size||v<0||v>=size)continue;
     const k=(v*size+u)*4;if(px[k+3]<128)continue;
     visible++;
     if(Math.abs(r/b.n-px[k])+Math.abs(g/b.n-px[k+1])+Math.abs(blue/b.n-px[k+2])>112)contrast++;
   }
   if(visible<6||contrast<5)continue;
   // Portrait crop spans three head radii. Ignore the lower face and large
   // fabric patches. A small mark is evidence only, never a costume trigger.
   if(portrait&&(b.ratio<.48||fill<.43||visible<10||contrast<8||chroma<64||
     b.n>size*size*.012||y>.54||y<.10||Math.abs(x-.5)>.39||
     (Math.abs(x-.5)<.25&&y>.41)))continue;
   out.push([b.key,Math.round(x*63),Math.round(y*63),Math.round(b.ratio*15),
     Math.round(Math.atan2(xy,diff)*8/Math.PI),Math.round(Math.sqrt(b.n/total)*64),Math.round(fill*15)]);
 }
 return out.slice(0,12);
}

// Search for paired islands and a third, independent landmark in their
// coordinate frame. A rotated head or a mirrored image keeps this relation.
function markFrames(points){
 const frames=[];
 for(const a of points)for(const b of points){
   const dx=b[1]-a[1],dy=b[2]-a[2],span=Math.hypot(dx,dy);
   if(dx<5||Math.abs(dy)>dx*.75||a[0]!==b[0]||Math.min(a[5],b[5])<.4*Math.max(a[5],b[5]))continue;
   const extras=[];
   for(const m of points){
     if(m===a||m===b||m[0]===a[0])continue;
     const x=m[1]-a[1],y=m[2]-a[2];
     const across=Math.abs((x*dx+y*dy)/(span*span)-.5),up=(x*dy-y*dx)/(span*span);
     if(across<.52&&Math.abs(up)<1.4&&Math.abs(up)>.08)extras.push({m,across,up});
   }
   if(!extras.length)continue;
   // Distinct outer panels are independent of the three central marks.
   const panels=points.filter(m=>m!==a&&m!==b&&m[3]<8&&m[5]>=Math.min(a[5],b[5])&&
     (m[1]<a[1]||m[1]>b[1])&&m[2]<=Math.max(a[2],b[2]));
   frames.push({a,b,extras,panels,aspect:(a[3]+b[3])/2,fill:(a[6]+b[6])/2,tilt:Math.abs(a[4]-b[4])});
 }
 return frames;
}
const frameCache=new WeakMap();
function framesOf(points){
 if(!frameCache.has(points))frameCache.set(points,markFrames(points));
 return frameCache.get(points);
}
function hasStructure(f){
 return !!f.helmet&&f.marks?.length>=3&&framesOf(f.marks).some(p=>p.extras.length);
}
function frameMatch(photo,ref){
 let best=0,shape=0,placement=0,colour=0;
 if(ref)for(const a of framesOf(photo.marks))for(const b of framesOf(ref)){
   const hue=patchColours(a.a[0],b.a[0]);
   if(!hue)continue;
   const slope=Math.abs(a.tilt-b.tilt);
   const pair=Math.exp(-.09*Math.abs(a.aspect-b.aspect)-.06*Math.abs(a.fill-b.fill)-.04*Math.min(slope,16-slope));
   for(const u of a.extras)for(const v of b.extras){
     if(u.up*v.up<=0)continue;
     const pigment=Math.sqrt(hue*patchColours(u.m[0],v.m[0]));
     const offset=Math.exp(-1.6*(u.across-v.across)**2-1.4*(u.up-v.up)**2);
     const form=Math.sqrt(pair*Math.exp(-.1*Math.abs(u.m[3]-v.m[3])-.05*Math.abs(u.m[6]-v.m[6])));
     let panel=0;
     for(const m of a.panels)for(const n of b.panels){
       if(m===u.m||n===v.m)continue;
       panel=Math.max(panel,patchColours(m[0],n[0])*Math.exp(-.12*Math.abs(m[3]-n[3])));
     }
     const support=a.panels.length ? .8+.2*panel:1;
     const score=pigment*form*offset*support;
     if(score>best){best=score;shape=form;placement=offset;colour=pigment*support}
   }
 }
 return [shape,placement,colour];
}
// Isolated forehead/side jewellery receives a small bounded bonus. No
// person is switched into the costume branch solely because of jewellery.
function jewelleryFit(marks,ref){
 let best=0;
 if(!ref)return 0;
 for(const a of marks)for(const b of ref){
   if(b[3]<6||b[6]<6)continue;
   const hue=patchColours(a[0],b[0]);
   const dx=Math.abs(Math.abs(a[1]-31.5)-Math.abs(b[1]-31.5));
   const dy=Math.abs(a[2]-b[2]);
   const similarity=hue*Math.exp(-.06*dx-.045*dy-.13*Math.abs(a[3]-b[3])-.08*Math.abs(a[6]-b[6]));
   best=Math.max(best,similarity);
   // Allow a turned face in the reference. A centred mark above a pair
   // is stronger evidence than a similarly coloured patch elsewhere.
   if(hue&&Math.abs(a[1]-31.5)<8&&a[2]<30&&b[3]>=8){
     for(const frame of framesOf(ref))for(const m of frame.extras){
       if(m.m===b&&m.across<.32&&m.up>0)
         best=Math.max(best,hue*Math.exp(-.12*Math.abs(a[3]-b[3])-.06*Math.abs(a[6]-b[6])-m.across));
     }
   }
 }
 return best;
}

function comparisonLabels(photo){
 return hasStructure(photo)&&hasCostume(photo)
   ? ['整體配色','相對位置','部位形狀','局部配色','外部輪廓','風格質感']
   : visualNames;
}

// Project a component onto its own principal axis. Six cross-sections
// describe the change in width, including taper, a narrow grip or a broad end.
// The camera may shorten the apparent length, so widths are relative.
function shaftProfile(b,w,rgba){
 let xy=0,diff=0;
 for(const i of b.indices){
   const x=i%w-b.x,y=Math.floor(i/w)-b.y;
   xy+=2*x*y;diff+=x*x-y*y;
 }
 const angle=.5*Math.atan2(xy,diff),c=Math.cos(angle),s=Math.sin(angle);
 let lo=Infinity,hi=-Infinity;
 for(const i of b.indices){
   const u=(i%w)*c+Math.floor(i/w)*s;
   lo=Math.min(lo,u);hi=Math.max(hi,u);
 }
 if(hi-lo<10)return null;
 const widths=Array(6).fill(0),sums=Array(6).fill(0),contact=Array(6).fill(0);
 let exposed=0,edge=0;
 const inside=rgba?new Set(b.indices):null;
 for(const i of b.indices){
   const x=i%w,y=Math.floor(i/w);
   // Symmetric pixel-centre bins. Split exact boundary pixels between
   // neighbours so that reversing the axis just reverses the trace.
   const pos=6*(x*c+y*s-lo+.5)/(hi-lo+1);
   const k=Math.floor(pos+1e-7),split=k>0&&Math.abs(pos-k)<1e-7;
   const portion=split ? .5 : 1;
   widths[k]+=portion;sums[k]+=portion*(y*c-x*s);
   if(split){widths[k-1]+=.5;sums[k-1]+=.5*(y*c-x*s)}
   if(!rgba)continue;
   for(const j of [i-w,i+w,x?i-1:-1,x<w-1?i+1:-1]){
     if(!(rgba[4*j+3]>=128)){exposed++;edge++}
     else if(!inside.has(j)&&Math.abs(rgba[i*4]-rgba[j*4])+Math.abs(rgba[i*4+1]-rgba[j*4+1])+Math.abs(rgba[i*4+2]-rgba[j*4+2])>85){
       contact[k]++;edge++;
     }
   }
 }
 const centres=sums.map((v,i)=>v/Math.max(1,widths[i]));
 const bend=(Math.max(...centres)-Math.min(...centres))/(hi-lo);
 const peak=Math.max(...widths);
 const free=rgba?exposed/Math.max(1,edge):1;
 // A grasp usually interrupts the outline in one neighbourhood. Stripes
 // remain in contact with the body along the length of both sides.
 const grip=contact.slice(0,4).map((v,i)=>v+contact[i+1]+contact[i+2]);
 const focus=Math.max(...grip)/Math.max(1,edge-exposed);
 return [b.key,Math.round(b.ratio*20),Math.min(15,Math.round(bend*40)),Math.round(free*15),
   ...widths.map(x=>Math.round(15*x/peak)),Math.round(15*focus)];
}
function catalogueShafts(image){
 const w=160,ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
 ctx.canvas.width=ctx.canvas.height=w;ctx.drawImage(image,0,0,w,w);
 const px=ctx.getImageData(0,0,w,w).data;
 // Bridge neutral shading: a lit surface often spans multiple lightness bins.
 const flat=px.slice();
 for(let j=0;j<flat.length;j+=4){
   const hi=Math.max(px[j],px[j+1],px[j+2]),lo=Math.min(px[j],px[j+1],px[j+2]);
   if(hi-lo<Math.max(30,.19*hi)&&lo>85)flat[j]=flat[j+1]=flat[j+2]=210;
 }
 const blobs=colourBlobs(flat,w,w,12);
 const area=blobs.reduce((sum,b)=>sum+b.n,0),scale=Math.sqrt(area);
 const out=[];
 for(const b of blobs){
   if(b.n<area*.005||b.n>area*.24||b.length<scale*.25||b.ratio>.63)continue;
   const profile=shaftProfile(b,w,px);
   if(profile&&profile[3]>=5){
     if(b.key===14){
       let lum=0;for(const i of b.indices)lum+=px[i*4+1];
       if(lum/b.n<177)profile[0]=13;
     }
     out.push(profile);
   }
 }
 return out.slice(0,8);
}

// Compare in either direction. A uniformly wide shaft, a taper and a
// flared end can have the same bounding box but different width traces.
function shaftFit(item,ref){
 let direct=0,reverse=0;
 for(let i=0;i<6;i++){
   direct+=Math.abs(item[4+i]-ref[4+i]);
   reverse+=Math.abs(item[4+i]-ref[9-i]);
 }
 const profile=Math.exp(-Math.min(direct,reverse)/42);
 const proportions=Math.exp(-Math.abs(item[1]-ref[1])/16-Math.abs(item[2]-ref[2])/20);
 const attachment=(ref[3]/15)*(.4+.6*ref[10]/15);
 return patchColours(item[0],ref[0])*(.42*profile+.23*proportions+.35*attachment);
}
function objectEvidence(photo,id){
 if(!photo.profile||typeof SHAFTS==='undefined')return null;
 // Repeated same-colour projections (legs, feathers, spines) provide
 // weaker evidence for a single distinct object. Retain partial support.
 let best=0,alternatives=0;
 for(const ref of SHAFTS[id]||[]){
   const similarity=shaftFit(photo.profile,ref);
   best=Math.max(best,similarity);
   alternatives+=similarity*similarity;
 }
 return best/(1+alternatives-best*best);
}

// Visual style describes the photo, never a personality or identity.
function portraitAxes(f){
 const unit=x=>Math.max(0,Math.min(1,x));
 // Smooth ramps avoid labelling every high-resolution photograph sharp.
 const light=unit((f[15]-.2)/.6),soft=1-unit((f[17]-.10)/.40);
 const contrast=unit((f[52]-.08)/.26),vivid=unit((f[16]-.10)/.55);
 const round=unit(f[19]/.85)*(1-Math.abs(2*f[18]-1));
 const symmetry=unit(f[50]),angles=unit(f[51]);
 return [
   .45*light+.3*soft+.15*round+.1*vivid,
   .4*(1-soft)+.3*angles+.3*contrast,
   .35*light+.4*(1-vivid)+.25*(1-contrast),
   .45*round+.2*symmetry+.2*soft+.15*(1-angles),
   .5*vivid+.35*contrast+.15*angles,
   .65*(1-light)+.2*(1-vivid)+.15*contrast
 ];
}
const styleCache=new WeakMap();
function tonalProfile(f){
 if(!styleCache.has(f)){
   const axes=portraitAxes(f);
   if(f.headSample){
     const face=portraitAxes(f.headSample);
     const amount=f.closeUp ? .25 : .4;
     for(let i=0;i<axes.length;i++)axes[i]+=amount*(face[i]-axes[i]);
   }
   styleCache.set(f,axes);
 }
 return styleCache.get(f);
}
function portraitSimilarity(f,ref){
 const a=tonalProfile(f),b=tonalProfile(ref);
 let d=0,meanA=0,meanB=0;
 for(let i=0;i<a.length;i++){meanA+=a[i]/6;meanB+=b[i]/6}
 for(let i=0;i<a.length;i++){
   const gap=a[i]-b[i];
   d+=Math.abs(gap)+Math.abs(gap-meanA+meanB);
 }
 return Math.exp(-.8*d);
}

function portraitStyleFit(photo,ref,basic){
 if(!photo.headSample||photo.fullScene)return basic;
 return .35*basic+.65*portraitSimilarity(photo,ref);
}

// Compare clothing with both body and lower palette, and headwear with
// the upper palette. Keep uncommon accents from disappearing in averages.
function outfitSupport(photo,ref){
 const head=photo.helmet||photo.crown,wear=photo.clothes;
 const upper=paletteFit(head,ref,0,142);
 const lower=.5*paletteFit(wear,ref,0,157)+.5*wardrobeFit(wear,ref);
 let common=0,total=0;
 for(let i=0;i<12;i++){
   const accent=Math.max(head[i],wear[i]);
   if(accent<.04)continue;
   const strength=Math.sqrt(accent);
   total+=strength;
   const presence=Math.max(ref[142+i],ref[157+i]);
   common+=strength*Math.min(1,Math.sqrt(presence/accent));
 }
 const alignment=Math.sqrt(upper*lower);
 return [(upper+lower)/2,total ? .55*alignment+.45*common/total:alignment];
}
