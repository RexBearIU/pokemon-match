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
 return [...bins.map(n=>n/weight),light/weight,sat/weight,texture/(edges||1),bw/(bw+bh),count/(bw*bh),...spatial,...shape,Math.sqrt(Math.max(0,light2/weight-(light/weight)**2))].map(v=>+v.toFixed(4));
}
// Optional silhouette tags are shared by species and their colour variants.
// Partial catalogue: untagged artwork gets a neutral prior, never exclusion.
const earShapes={
 long:new Set([29,30,32,33,39,40,133,134,135,136,196,197,311,312,327,427,428,470,471,531,659,660,700,813,814,815]),
 pointed:new Set([25,26,27,28,35,36,37,38,52,53,58,59,63,64,65,94,104,105,125,172,173,183,184,190,209,215,228,229,246,261,262,300,301,309,310,359,403,404,405,417,431,432,447,448,461,479,494,506,507,508,509,510,570,571,572,573,587,653,654,655,677,678,702,725,726,727,744,745,777,778,807,827,828,835,836,877,906,907,908,921,922,923]),
 round:new Set([19,20,56,57,143,161,162,179,180,181,216,217,231,263,264,298,325,363,399,400,446,498,499,500,501,502,613,614,674,675,759,760,819,820,862,924,925,926,927]),
 ribbon:new Set([12,35,36,39,40,173,174,175,176,182,200,238,267,281,282,303,315,406,407,420,421,429,468,478,490,531,546,547,549,572,573,648,666,669,670,671,700,719,730,742,743,764,801,858,869,926,927])
};
const cheekMarks=new Set([25,26,172,311,312,327,417,587,702,777,778,877,921,922,923]);
function gearFit(p,photo){
 const tag=photo.gear;
 const id=p.base||p.id;
 if(earShapes[tag]?.has(id)){
   if(!photo.gearTone)return 1;
   // Compare the accessory with occupied cells in the top third of the art.
   const [light,chroma]=photo.gearTone,ref=VISUAL[p.id];
   let area=0,d=0;
   for(const i of [20,23,26]){
     area+=ref[i];
     d+=ref[i]*(Math.abs(ref[i+1]-light)+.55*Math.abs(ref[i+2]-chroma));
   }
   const colour=.6+.4*Math.exp(-3*d/Math.max(.001,area));
   return photo.accents ? .55*colour+.45*Number(cheekMarks.has(id)):colour;
 }
 if(tag==='pointed'&&earShapes.long.has(id))return .72;
 if(tag==='long'&&earShapes.pointed.has(id))return .49;
 return .24;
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
const gearNames={pointed:'尖耳',long:'長耳',round:'圓耳',ribbon:'蝴蝶結／花飾'};
function photoLabels(f){return f.gear?[...visualNames,'頭飾造型']:visualNames}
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
 const style=styleAxes(photo),target=styleAxes(ref);
 const mood=moodAxes(photo),other=moodAxes(ref);
 const styleFit=Math.exp(-5*mood.reduce((sum,v,i)=>sum+Math.abs(v-other[i]),0)/mood.length);
 return [color,near(photo[15],ref[15],3),near(photo[16],ref[16],3),
   near(photo[18],ref[18],6),near(photo[19],ref[19],4),width,
   near(photo[50],ref[50],4),near(photo[51],ref[51],3),pattern,
   ...style.map((v,i)=>.7*near(v,target[i],4)+.3*styleFit),...(photo.gear?[gearFit(p,photo)]:[])];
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
const gearWeights=[14,2,2,2,2,3,2,1,4,4,3,3,18];
function photoWeights(photo){return photo.gear?gearWeights:photo.closeUp||photo.fullScene?portraitWeights:visualWeights}
function photoScore(p,photo){
 const weights=photoWeights(photo);
 return photoParts(p,photo).reduce((sum,n,i)=>sum+n*weights[i],0);
}
function palette(photo){
 return photo.slice(0,15).map((v,i)=>[v,i]).sort((a,b)=>b[0]-a[0]).filter(([v])=>v>.045).slice(0,3).map(([,i])=>['紅','橘','黃','黃綠','綠','青綠','青','天藍','藍','紫','洋紅','粉紅','黑','灰','白'][i]+'色').join('、');
}
