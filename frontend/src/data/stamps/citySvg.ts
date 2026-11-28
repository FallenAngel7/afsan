type V = [number, number, number];
type P = [number, number];
const ink='{{INK}}', stone='{{STONE}}', roof='{{ROOF_PRIMARY}}', shade='{{ROOF_SHADE}}', accent='{{ACCENT}}';
const outline='stroke="'+ink+'" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"';
const fine='stroke="'+ink+'" stroke-width="1" stroke-opacity="0.8" stroke-linejoin="round" stroke-linecap="round"';
const fmt=(n:number)=>+n.toFixed(2);
const pt=(p:P)=>p.map(fmt).join(' ');
const line=(a:P,b:P)=>'<path d="M'+pt(a)+'L'+pt(b)+'" fill="none" '+fine+'/>';
const contour=(points:P[])=>'M'+points.map(pt).join('L')+'Z';
const poly=(points:P[],fill:string)=>'<path d="'+contour(points)+'" fill="'+fill+'" '+outline+'/>';
const oval=(x:number,y:number,r:number,h:number)=>'M'+pt([x-r,y])+'a'+pt([r,h])+' 0 1 0 '+pt([2*r,0])+'a'+pt([r,h])+' 0 1 0 '+pt([-2*r,0])+'Z';
const ellipse=(x:number,y:number,r:number,h:number,fill:string)=>'<path d="'+oval(x,y,r,h)+'" fill="'+fill+'" '+outline+'/>';
const mix=(a:V,b:V,t:number):V=>a.map((v,i)=>v+(b[i]-v)*t) as V;
export const isoCos=Math.sqrt(3)/2;
export function ground(x:number,z:number,yaw:number):P {
 const a=yaw*Math.PI/180, u=x*Math.cos(a)-z*Math.sin(a), v=x*Math.sin(a)+z*Math.cos(a);
 return [(u-v)*isoCos,(u+v)/2];
}
export class CityScene {
 private parts:{depth:number;svg:string}[]=[];
 private shadows:string[]=[];
 constructor(readonly size:number,readonly yaw:number){}
 project(x:number,z:number,h=0):P {const [u,v]=ground(x,z,this.yaw);return [this.size/2+u,this.size*.70+v-h];}
 private point=(v:V)=>this.project(...v);
 private add(x:number,z:number,svg:string,layer=0){this.parts.push({depth:ground(x,z,this.yaw)[1]+layer,svg});}
 private ring(x:number,z:number,w:number,d:number,h:number):V[]{return [[x,z,h],[x+w,z,h],[x+w,z+d,h],[x,z+d,h]];}
 private face(v:V[],fill:string){return poly(v.map(this.point),fill);}
 private shadow(v:V[]){this.shadows.push('<path d="'+contour(v.map(this.point))+'"/>');}
 box(x:number,z:number,w:number,d:number,h:number,style:'stone'|'timber'|'plain'='stone',base=0,fill=stone){
 const feet=this.ring(x,z,w,d,base), top=this.ring(x,z,w,d,base+h);
 if(!base)this.shadow(feet);
 let art='';
 for(let i=0;i<4;i++){
 const j=(i+1)%4,a=feet[i],b=feet[j],pa=this.point(a),pb=this.point(b);
 if(pb[0]>=pa[0])continue;
 const on=(t:number,y:number):P=>this.project(...mix(a,b,t).slice(0,2) as P,base+y);
 const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
 art+=this.face([a,b,top[j],top[i]],fill);
 if(pb[1]>pa[1])art+='<path d="'+contour([a,b,top[j],top[i]].map(this.point))+'" fill="{{SHADOW}}" opacity=".18"/>';
 if(style==='stone')for(let y=4;y<h-1;y+=5){
 art+=line(on(.02,y),on(.98,y));
 for(let n=(y%2?.4:.9)*8;n<length;n+=8){
   art+=line(on(n/length,y),on((n-.55)/length,Math.min(y+5,h)));
   if(n+4<length)art+=line(on((n+1.1)/length,y+1.1),on((n+3.9)/length,y+1.35));
 }
 }
 if(style==='stone' && h>=22 && length>=15){
 const count=Math.max(1,Math.floor(length/12));
 for(let n=0;n<count;n++){
 const mid=(n+.5)/count, span=2.3/length, sill=h*.43, head=h*.77;
 art+='<path d="M'+pt(on(mid-span,sill))+'L'+pt(on(mid-span,head-2))+'Q'+pt(on(mid,head+3))+' '+pt(on(mid+span,head-2))+'L'+pt(on(mid+span,sill))+'Z" fill="{{ROOF_SHADE}}" '+fine+'/>';
 art+=line(on(mid,sill),on(mid,head))+line(on(mid-span,sill+3),on(mid+span,sill+3));
 }}
 if(style==='timber'){
 const bays=Math.max(1,Math.floor(length/11));
 for(let n=0;n<bays;n++){
 const l=n/bays,r=(n+1)/bays;
 art+=line(on(l,1),on(l,h-1))+line(on(l,h*.56),on(r,h*.56))+line(on(l,h*.57),on(r,h-1));
 art+=line(on(l+.11/bays,h*.60),on(r-.11/bays,h*.92))+line(on(l,h*.62),on(r,h*.62));
 art+=poly([on(l+.25/bays,h*.2),on(l+.68/bays,h*.2),on(l+.68/bays,h*.46),on(l+.25/bays,h*.46)],shade);
 art+=line(on(l+.47/bays,h*.21),on(l+.47/bays,h*.46))+line(on(l+.26/bays,h*.33),on(l+.67/bays,h*.33));
 }}
 }
 art+=this.face(top,fill);
 this.add(x+w/2,z+d/2,art,!base&&h<=5&&w*d>400?-100:base*.004);
 }
 pavement(r:number,octagon:boolean){
 const vertices=(radius:number,n:number)=>Array.from({length:n},(_,i)=>this.project(radius*Math.cos(i*2*Math.PI/n),radius*Math.sin(i*2*Math.PI/n)));
 const n=octagon?8:64;
 let art=poly(vertices(r,n),stone);
 for(let radius=r-3;radius>5;radius-=6){
 art+=poly(vertices(radius,n),'none');
 for(let i=0;i<24;i++){const a=(i+(radius%2)*.5)*Math.PI/12;
 art+=line(this.project(radius*Math.cos(a),radius*Math.sin(a)),this.project((radius+3)*Math.cos(a),(radius+3)*Math.sin(a)));}
 }
 this.shadows.push('<path d="'+contour(vertices(r,n))+'"/>');this.add(0,0,art,-120);
 }
 spiral(x:number,z:number,r:number,h:number){
 const [u,b]=this.project(x,z);
 let art='';
 for(let i=0;i<3;i++){const v=b-i*h/3;
 art+='<path d="M'+pt([u-r,v-2])+'Q'+pt([u,v-2])+' '+pt([u+r,v-h/3])+'L'+pt([u+r,v-h/3-3])+'Q'+pt([u,v-5])+' '+pt([u-r,v-6])+'Z" fill="{{ROOF_SHADE}}" '+fine+'/>';}
 this.add(x,z,art,.5);
 }
 house(x:number,z:number,w:number,d:number,h:number,rise:number,roofOnly=false){
 if(!roofOnly){this.box(x,z,w,d,3);this.box(x,z,w,d,h,'timber',3);}
 const e=h+3, f=this.ring(x-1,z-1,w+2,d+2,e), l:V=[x-1,z+d/2,e+rise],r:V=[x+w+1,z+d/2,e+rise];
 const faces=[{v:[f[0],f[1],r,l],color:shade},{v:[f[3],f[2],r,l],color:roof},{v:[f[0],f[3],l],color:stone},{v:[f[1],f[2],r],color:stone}];
 const depth=(v:V[])=>v.reduce((s,p)=>s+ground(p[0],p[1],this.yaw)[1],0)/v.length;
 let art='';
 for(const {v,color} of faces.sort((a,b)=>depth(a.v)-depth(b.v))){
 art+=this.face(v,color===roof?'url(#roofLight)':color===shade?'url(#roofShade)':color);
 if(v.length===4){
 for(let t=.18;t<1;t+=.2){
 const a=mix(v[0],v[3],t), b=mix(v[1],v[2],t);
 art+=line(this.point(a),this.point(b));
 const trim=Math.min(.94,t+.035);
 art+=line(this.point(mix(v[0],v[3],trim)),this.point(mix(v[1],v[2],trim)));
 for(let u=(Math.round(t*5)%2?2:5)/w;u<1;u+=7/w)
 art+=line(this.point(mix(a,b,u)),this.point(mix(mix(v[0],v[3],t-.13),mix(v[1],v[2],t-.13),u)));
 }}else art+=line(this.point(mix(v[0],v[1],.5)),this.point(v[2]));
 }
 this.add(x+w/2,z+d/2,art,.1);
 }
 tower(x:number,z:number,r:number,h:number,cap:'spire'|'dome'|'battlement'|'bowl',base=0){
 const [u,bottom]=this.project(x,z,base), y=bottom-h,k=r*.48;
 const arc=(v:number)=>'Q'+pt([u,v+k*1.8])+' '+pt([u+r,v]);
 let art='<path d="M'+pt([u-r,y])+'V'+fmt(bottom)+arc(bottom)+'V'+fmt(y)+'Z" fill="'+stone+'" '+outline+'/>';
 for(let v=bottom-3;v>y;v-=5){
 art+='<path d="M'+pt([u-r,v])+arc(v)+'" fill="none" '+fine+'/>';
 for(let i=-.75+(Math.round((bottom-v)/5)%2)*.22;i<1;i+=.58){const j=v+k*.9*(1-i*i);art+=line([u+r*i,j],[u+r*i,j-3]);}
 }
 art+='<path d="M'+pt([u+r*.6,y])+'Q'+pt([u+r*.55,(bottom+y)/2])+' '+pt([u+r*.46,bottom+k*.7])+'Q'+pt([u+r*.82,bottom+k*.6])+' '+pt([u+r,bottom])+'V'+fmt(y)+'Z" fill="{{SHADOW}}" opacity=".24"/>';
 art+=ellipse(u,y,r,k,cap==='bowl'?accent:stone);
 if(h>15)for(const i of [-.62,.25]){const a=u+i*r,v=y+k+5;art+='<path d="M'+pt([a,v+5])+'v-4q1-5 3-2v6Z" fill="'+ink+'"/>';}
 if(cap==='battlement')for(let i=0;i<12;i++){const t=i*Math.PI/6,a=u+r*Math.cos(t),b=y+k*Math.sin(t);art+=poly([[a-1.6,b],[a-1.6,b-3],[a+1.6,b-3],[a+1.6,b]],stone);}
 if(cap==='dome'||cap==='spire'){
 const height=r*(cap==='spire'?2.25:1.18), peak=y-height;
 const side=cap==='dome'?'Q'+pt([u-r,peak+2]):'L';
 art+='<path d="M'+pt([u-r,y])+side+pt([u,peak])+(cap==='dome'?'Q'+pt([u+r,peak+2]):'L')+pt([u+r,y])+'Q'+pt([u,y+2*k])+' '+pt([u-r,y])+'Z" fill="'+(cap==='dome'?'url(#dome)':'url(#roofLight)')+'" '+outline+'/>';
 for(const i of [-.72,-.34,.28,.68])art+='<path d="M'+pt([u,peak])+'Q'+pt([u+i*r,peak+height*.46])+' '+pt([u+i*r,y+k*(1-i*i)])+'" fill="none" '+fine+'/>';
 for(let t=.3;t<.96;t+=.17){
 const extent=r*(cap==='dome'?Math.sqrt(t*(2-t)):t),v=peak+height*t;
 art+='<path d="M'+pt([u-extent,v])+'Q'+pt([u,v+extent*.74])+' '+pt([u+extent,v])+'" fill="none" '+fine+'/>';
 }
 art+=ellipse(u,peak,1.8,2,stone);
 }
 if(!base)this.shadows.push('<path d="'+oval(u,bottom,r,k)+'"/>');
 this.add(x,z,art,base*.02+.001);
 }
 wall(x:number,z:number,w:number,d:number,h:number){
 this.box(x,z,w,d,h);this.box(x-1,z-1,w+2,d+2,2,'plain',h);
 const along=w>d, length=Math.max(w,d), count=Math.max(1,Math.round(length/8));
 for(let i=0;i<count;i++){
 const n=(i+.2)*length/count;
 this.box(x+(along?n:0),z+(along?0:n),along?4:w,along?d:4,4,'plain',h+2);
 }}
 tent(x:number,z:number,w:number,d:number,color:string){
 const top=14, foot=this.ring(x,z,w,d,0),eave=this.ring(x,z,w,d,top);
 const tip:V=[x+w*.48,z+d*.47,top+8];
 this.shadow(foot);
 let art=foot.map((p,i)=>line(this.point(p),this.point(eave[i]))).join('');
 for(const i of [0,1,2,3].sort((a,b)=>{
 const depth=(n:number)=>{const p=mix(eave[n],eave[(n+1)%4],.5);return ground(p[0],p[1],this.yaw)[1];};
 return depth(a)-depth(b);
 })){
 const a=eave[i],b=eave[(i+1)%4];
 for(let j=0;j<4;j++){
 const l=mix(a,b,j/4),r=mix(a,b,(j+1)/4);
 art+=this.face([l,r,tip],j%2?color:stone);
 art+=this.face([l,r,[r[0],r[1],top-2],[l[0],l[1],top-3]],j%2?color:stone);
 }}
 this.add(x+w/2,z+d/2,art);
 }
 cart(x:number,z:number){
 this.box(x,z,10,6,4,'timber',3);
 const [a,b]=this.project(x+5,z+7,3);
 let art=ellipse(a,b,3.3,3.6,stone);
 for(let i=0;i<4;i++){const t=i*Math.PI/4;art+=line([a-3*Math.cos(t),b-3*Math.sin(t)],[a+3*Math.cos(t),b+3*Math.sin(t)]);}
 art+=line(this.project(x+9,z+2,5),this.project(x+17,z+2,3));
 this.add(x+5,z+7,art);
 }
 tree(x:number,z:number,r:number,kind:'oak'|'pine'|'shrub'='oak'){
 const [a,b]=this.project(x,z);
 const shrub=kind==='shrub', tall=kind==='pine';
 const height=r*(shrub?1.05:tall?2.85:2.15);
 this.shadows.push('<path d="'+oval(a,b,r*.76,r*.27)+'"/>');
 let art=poly([[a-r*.29,b],[a-r*.1,b-r*.46],[a-r*.07,b-height*.68],[a+r*.12,b-height*.72],[a+r*.13,b-r*.27],[a+r*.26,b]],'url(#roofShade)');
 const clusters=tall?[[0,.83,.38],[0,.66,.56],[0,.49,.7],[0,.33,.83]]:
   [[-.42,.54,.49],[.35,.55,.54],[.1,.78,.57],[-.23,.82,.46],[.45,.72,.36],[0,.54,.54]];
 for(const [dx,dy,m] of clusters){
   const u=a+r*dx,v=b-height*dy,k=r*m;
   const foliage=tall
    ? 'M'+pt([u,v-k])+[[-.32,-.35],[-.27,-.36],[-.69,.12],[-.55,.05],[-1,.5],[-.5,.42],[-.25,.56],[0,.46],[.46,.57],[.66,.41],[1,.49],[.57,.04],[.71,.12],[.28,-.37]].map(([j,l])=>'L'+pt([u+k*j,v+k*l])).join('')+'Z'
    : 'M'+pt([u-k,v])+Array.from({length:12},(_,i)=>{
      const t=Math.PI+(i+1)*Math.PI/6, mid=t-Math.PI/12;
      return 'Q'+pt([u+Math.cos(mid)*k*1.15,v+Math.sin(mid)*k*.89])+' '+pt([u+Math.cos(t)*k,v+Math.sin(t)*k*.72]);
     }).join('')+'Z';
   art+='<path d="'+foliage+'" fill="url(#leaves)" '+outline+'/>';
   for(let i=0;i<11;i++){
     const t=i*2.399, j=Math.cos(t)*k*.67,l=Math.sin(t)*k*.39;
     art+=tall?line([u+j,v+l],[u+j*.52,v+l-k*.18]):
       '<path d="M'+pt([u+j-1.3,v+l])+'q1.4 -2.2 2.8 0" fill="none" '+fine+'/>';
   }
 }
 if(shrub)for(let i=0;i<6;i++){
   const u=a-r*.65+i*r*.24,v=b-r*(.18+(i%3)*.12);
   art+=line([u,v],[u-.6,v+2.4])+ellipse(u,v,1,.9,roof);
 }
 this.add(x,z,art);
 }
 road(dirt:boolean){
 const half=dirt?5:9;
 const bend=(x:number)=>7*Math.cos(x*Math.PI/40);
 const edge=(offset:number)=>Array.from({length:17},(_,i)=>{
   const x=-40+i*5;return this.project(x,bend(x)+offset);
 });
 const footprint=[...edge(-half),...edge(half).reverse()];
 this.shadows.push('<path d="'+contour(footprint)+'"/>');
 let art=poly(footprint,dirt?'url(#dirt)':stone);
 if(dirt){
   for(const lane of [-2.6,2.6])art+='<path d="M'+edge(lane).map(pt).join('L')+'" fill="none" '+fine+' stroke-dasharray="5 3 1 3"/>';
   for(let i=0;i<25;i++){const x=-38+i*3,z=bend(x)+Math.sin(i*7)*4;art+=line(this.project(x,z),this.project(x+1,z+.5));}
 }else{
   for(const row of [-6,-2,2,6])art+='<path d="M'+edge(row).map(pt).join('L')+'" fill="none" '+fine+'/>';
   for(let row=0;row<5;row++)for(let x=-38+row%2*2;x<39;x+=4){
     const z=bend(x)+[-9,-6,-2,2,6][row];
     art+=line(this.project(x,z),this.project(x-.4,z+3.4));
   }
 }
 this.add(0,0,art,-130);
 }
 bench(x:number,z:number){
 this.box(x,z,10,4,2,'plain',4,'{{ROOF_SHADE}}');
 for(const leg of [0,8])this.box(x+leg,z,2,3,4,'plain');
 this.box(x,z,10,1,3,'plain',6,'{{ROOF_PRIMARY}}');
 }
 bucket(x:number,z:number,height:number){
 const [a,b]=this.project(x,z,height);
 const [,floor]=this.project(x,z,5);
 this.add(x,z,line([a,b],[a,floor-4]),1);
 this.tower(x,z,2.7,4,'bowl',5);
 }
 arch(x:number,z:number,w:number,d:number,h:number,gate=false){
 const face=(side:number)=>{
 const p=(u:number,v:number)=>pt(this.project(x+u*w,z+side*d,v*h));
 let joints='';
 for(let i=0;i<=10;i++){
 const a=Math.PI*i/10, u=.5+.30*Math.cos(a), v=.72*Math.sin(a);
 joints+=line(this.project(x+w*u,z+side*d,v*h),this.project(x+w*(.5+.39*Math.cos(a)),z+side*d,(.08+.78*Math.sin(a))*h));
 }
 const door=gate?'<path d="M'+p(.2,0)+'Q'+p(.5,1.45)+' '+p(.8,0)+'Z" fill="'+shade+'" '+outline+'/>'
   +[.27,.34,.42,.5,.58,.66,.73].map(u=>'<path d="M'+p(u,0)+'L'+p(u,.7*(1-((u-.5)/.3)**2))+'" '+fine+'/>').join('')
   +[.17,.37].map(v=>'<path d="M'+p(.29,v)+'L'+p(.71,v)+'" '+fine+'/>').join(''):'';
 return door+'<path d="M'+p(0,0)+'L'+p(0,1)+'L'+p(1,1)+'L'+p(1,0)+'L'+p(.8,0)+'Q'+p(.5,1.45)+' '+p(.2,0)+'Z" fill="'+stone+'" '+outline+'/>'+joints;
 };
 const near=ground(0,d,this.yaw)[1]>=0?1:0;
 this.shadow(this.ring(x,z,w,d,0));
 this.add(x+w/2,z+d/2,face(1-near)+this.face(this.ring(x,z,w,d,h),stone)+face(near));
 }
 ornament(x:number,z:number,h:number,star=false){
 const [u,v]=this.project(x,z,h);
 const art=line([u,v],[u,v-12])+(star?poly(Array.from({length:10},(_,i)=>[u+Math.sin(i*Math.PI/5)*(i%2?2:5),v-12-Math.cos(i*Math.PI/5)*(i%2?2:5)]),accent):poly([[u,v-12],[u+10,v-10],[u+7,v-7],[u,v-8]],roof));
 this.add(x,z,art,.9);
 }
 finish(){
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+this.size+' '+this.size+'" width="'+this.size*3+'" height="'+this.size*3+'"><g fill="{{SHADOW}}" opacity="0.32" transform="translate(6, 8)">'+this.shadows.join('')+'</g><defs>'+[['roofLight',roof,shade],['roofShade',shade,'{{SHADOW}}'],['dome',accent,shade],['leaves','{{FOLIAGE}}','{{SHADOW}}'],['dirt',stone,roof]].map(([id,light,dark])=>'<linearGradient id="'+id+'" x2="0%" y2="100%"><stop stop-color="'+light+'"/><stop offset=".38" stop-color="'+light+'"/><stop offset="1" stop-color="'+dark+'"/></linearGradient>').join('')+'<pattern id="earth" width="7" height="6" patternUnits="userSpaceOnUse"><path d="M0 5l4-2m1-2 2-1" '+fine+'/></pattern></defs><g transform="translate(4, 6)" fill="url(#earth)" opacity=".32">'+this.shadows.join('')+'</g>'+this.parts.sort((a,b)=>a.depth-b.depth).map(p=>p.svg).join('')+'</svg>';
 }
}
