(function (root) {
'use strict';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

const CHAIN_SECONDS=1.35, MAGNETISM=.30, SPEED_MULTIPLIER=2.016, SOLIDIFY_SECONDS=.48, TAIL_REACH=4.4, TAIL_ROOT=.82;
const TAIL_RETRACTION=.45;
function tailTransition(s){const f=clamp(s.age/SOLIDIFY_SECONDS,0,1),wave=f*f*(3-2*f),arrival=s.tailArrival??.5;const post=clamp((wave-arrival)/(1-arrival),0,1);return {wave,collapse:TAIL_RETRACTION*Math.min(1,wave/arrival),solid:clamp((wave-arrival)/Math.min(.12,1-arrival),0,1),growth:post};}
function tailGeometry(b,collapse=0){
 const history=b.trail||[];if(history.length<3)return [];const r=b.baseR||b.r,raw=[{x:b.x,y:b.y},...history],samples=[{...raw[0],d:0}];let dist=0;
 for(let i=1;i<raw.length;i++){const seg=Math.hypot(raw[i].x-raw[i-1].x,raw[i].y-raw[i-1].y);if(seg<.01)continue;dist+=seg;samples.push({...raw[i],d:dist});if(dist>r*TAIL_REACH)break;}
 const from=r*TAIL_ROOT,fullTo=Math.min(dist,r*TAIL_REACH),to=from+(fullTo-from)*(1-collapse);if(to-from<r*.09)return [];
 function sample(d){for(let i=1;i<samples.length;i++)if(samples[i].d>=d){const a=samples[i-1],z=samples[i],f=(d-a.d)/(z.d-a.d);return{x:a.x+(z.x-a.x)*f,y:a.y+(z.y-a.y)*f,d};}return samples.at(-1);}
 return [sample(from),...samples.filter(p=>p.d>from&&p.d<to),sample(to)].map(p=>{const portion=clamp((p.d-from)/(to-from),0,1);return{...p,portion,width:r*.55*(1+.30*Math.sin(Math.PI*collapse))*Math.pow(1-portion,.66)};});
}
function tailPrefix(points,progress){if(!points.length||progress<=0)return [];if(progress>=1)return points;const result=[points[0]];for(let i=1;i<points.length;i++){const p=points[i],a=points[i-1];if(p.portion<=progress){result.push(p);continue;}const f=clamp((progress-a.portion)/(p.portion-a.portion),0,1);result.push({x:a.x+(p.x-a.x)*f,y:a.y+(p.y-a.y)*f,width:a.width+(p.width-a.width)*f,portion:progress});break;}return result;}
function contactInfo(a,b){let best={x:b.x,y:b.y,d:Math.hypot(a.x-b.x,a.y-b.y)-b.r};if(b.tailPoints?.length){const points=tailPrefix(b.tailPoints,tailTransition(b).solid);for(let i=1;i<points.length;i++){const p=points[i-1],q=points[i],dx=q.x-p.x,dy=q.y-p.y,len=dx*dx+dy*dy,t=len?clamp(((a.x-p.x)*dx+(a.y-p.y)*dy)/len,0,1):0,x=p.x+t*dx,y=p.y+t*dy,r=p.width+(q.width-p.width)*t,d=Math.hypot(a.x-x,a.y-y)-r;if(d<best.d)best={x,y,d};}}return best;}
function pointOnSegment(p,a,b){const dx=b.x-a.x,dy=b.y-a.y,den=dx*dx+dy*dy,t=den?clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/den,0,1):0;return{x:a.x+dx*t,y:a.y+dy*t,width:a.width+(b.width-a.width)*t};}
function segmentsNearby(a,b,c,d){const ar=Math.max(a.width,b.width),br=Math.max(c.width,d.width),m=ar+br;return !(Math.max(a.x,b.x)+m<Math.min(c.x,d.x)||Math.max(c.x,d.x)+m<Math.min(a.x,b.x)||Math.max(a.y,b.y)+m<Math.min(c.y,d.y)||Math.max(c.y,d.y)+m<Math.min(a.y,b.y));}
function captureContact(a,b,movingTail=tailGeometry(a)){
 const body=contactInfo(a,b),bodyHit={x:body.x,y:body.y,d:body.d-a.r,kind:'body'};if(bodyHit.d<=0||movingTail.length<2)return bodyHit;
 if(Math.hypot(a.x-b.x,a.y-b.y)>(a.baseR||a.r)*TAIL_REACH+(b.baseR||b.r)*TAIL_REACH+4)return bodyHit;
 let best=bodyHit;const solidTail=b.tailPoints?.length?tailPrefix(b.tailPoints,tailTransition(b).solid):[];
 function test(p,q){const d=Math.hypot(p.x-q.x,p.y-q.y)-p.width-q.width;if(d<best.d)best={x:q.x,y:q.y,d,kind:'tail',hitX:p.x,hitY:p.y};}
 const center={x:b.x,y:b.y,width:b.r};
 for(let i=1;i<movingTail.length;i++){const p=movingTail[i-1],q=movingTail[i];test(pointOnSegment(center,p,q),center);test(p,center);test(q,center);if(best.d<=0)return best;
   for(let j=1;j<solidTail.length;j++){const c=solidTail[j-1],d=solidTail[j];if(!segmentsNearby(p,q,c,d))continue;
     test(p,pointOnSegment(p,c,d));test(q,pointOnSegment(q,c,d));test(pointOnSegment(c,p,q),c);test(pointOnSegment(d,p,q),d);
     // Crossing centerlines count even if all four endpoints lie outside the opposite ribbon.
     const ax=q.x-p.x,ay=q.y-p.y,bx=d.x-c.x,by=d.y-c.y,det=ax*by-ay*bx;
     if(Math.abs(det)>1e-8){const cx=c.x-p.x,cy=c.y-p.y,t=(cx*by-cy*bx)/det,u=(cx*ay-cy*ax)/det;if(t>=0&&t<=1&&u>=0&&u<=1){const x=p.x+ax*t,y=p.y+ay*t;test({x,y,width:p.width+(q.width-p.width)*t},{x,y,width:c.width+(d.width-c.width)*u});}}
     if(best.d<=0)return best;
   }
 }return best;
}
const touching=(a,b)=>captureContact(a,b).d<=0;
class InkEngine {
  constructor(random=Math.random){this.random=random;this.level=1;this.blobs=[];this.edgeBlobs=[];this.solids=[];this.state='idle';this.chain=0;this.events=[];}
  setup(level,w,h){this.level=level;this.target=level*2;this.total=this.target+4;this.captured=0;this.w=w;this.h=h;this.chain=0;this.state='playing';this.events=[];const referenceHeight=Math.max(85,Math.min(h-(h<480?114:174),610)*(.68+.32*(level-1)/8));const r=clamp(Math.min(w,referenceHeight)*.105,14,36);this.r=r;this.solids=[{x:w/2,y:h/2,r:r*1.13,phase:this.random()*6.28,age:99}];this.blobs=[];
    for(let i=0;i<this.total;i++){let x,y;for(let j=0;j<100;j++){x=r+this.random()*(w-2*r);y=r+this.random()*(h-2*r);if(!this.solids.some(s=>Math.hypot(s.x-x,s.y-y)<r+s.r+7)&&!this.blobs.some(b=>Math.hypot(b.x-x,b.y-y)<r*1.45))break;}
      const angle=level===1?Math.atan2(h/2-y,w/2-x)+(this.random()-.5)*.8:this.random()*Math.PI*2;this.blobs.push({x,y,r,angle,phase:this.random()*6.28,turn:(this.random()<.5?-1:1)*(level===1?.28+this.random()*.5:.65+this.random()*1.45),trail:[],trailTime:0,speed:(1.55+this.random()*.65+level*.055)*r*SPEED_MULTIPLIER,wander:.5+this.random()*1.5});}
  }
  resize(w,h){if(!this.w||!this.h)return;const ratio=Math.min(w,h)/Math.min(this.w,this.h);for(const b of [...this.blobs,...this.solids]){b.r=clamp(b.r*ratio,10,45);b.x=clamp(b.x/this.w*w,b.r,w-b.r);b.y=clamp(b.y/this.h*h,b.r,h-b.r);if(b.speed)b.speed*=ratio;if(b.baseR)b.baseR*=ratio;if(b.targetR)b.targetR*=ratio;if(b.trail){if(b.targetR){b.trail=b.trail.map(p=>({x:p.x/this.w*w,y:p.y/this.h*h}));b.tailPoints=tailGeometry(b,TAIL_RETRACTION);}else b.trail=[];}}this.r*=ratio;this.w=w;this.h=h;}
  capture(){let total=0,changed=true;while(changed){changed=false;for(const pool of [this.blobs,this.edgeBlobs])for(let i=pool.length-1;i>=0;i--){const b=pool[i],trail=tailGeometry(b);const contacts=this.solids.map(s=>captureContact(b,s,trail)).filter(c=>c.d<=0);if(contacts.length){const source=contacts.reduce((a,c)=>c.d<a.d?c:a);const dx=b.x-source.x,dy=b.y-source.y;const captureAngle=Math.hypot(dx,dy)>.001?Math.atan2(dy,dx):b.angle;pool.splice(i,1);this.captured++;let tailLength=0,prior=b,root=null;for(const point of b.trail){const seg=Math.hypot(point.x-prior.x,point.y-prior.y);if(!root&&tailLength+seg>=b.r*TAIL_ROOT&&seg>0){const mix=(b.r*TAIL_ROOT-tailLength)/seg;root={x:prior.x+(point.x-prior.x)*mix,y:prior.y+(point.y-prior.y)*mix};}tailLength+=seg;prior=point;if(tailLength>=b.r*TAIL_REACH)break;}const tailMass=clamp((tailLength/b.r-TAIL_ROOT)/(TAIL_REACH-TAIL_ROOT),0,1);const projection=root?((root.x-b.x)*Math.cos(captureAngle)+(root.y-b.y)*Math.sin(captureAngle))/b.r:0;const tailArrival=clamp((projection+1.28-.06)/2.64,.08,.92);const solid={...b,age:0,captureAngle,tailArrival,hitX:source.hitX,hitY:source.hitY,baseR:b.r,targetR:b.r*(1+.055*tailMass)};solid.tailPoints=tailGeometry(solid,TAIL_RETRACTION);this.solids.push(solid);this.events.push({type:'capture',blob:solid});total++;changed=true;}}}if(total)this.chain=CHAIN_SECONDS;return total;}
  press(){if(this.state!=='playing'||this.chain>0)return 'ignored';if(![...this.blobs,...this.edgeBlobs].some(b=>{const trail=tailGeometry(b);return this.solids.some(s=>captureContact(b,s,trail).d<=0);})){this.state='lost';this.events.push({type:'lost'});return 'lost';}this.events.push({type:'pulse'});this.capture();this.check();return 'hit';}
  check(){if(this.captured>=this.target&&this.state==='playing'){this.state='cleared';this.events.push({type:'cleared'});}}
  tick(dt){if(this.state!=='playing'&&this.state!=='cleared')return;for(const s of this.solids){s.age+=dt;if(s.targetR){const {growth}=tailTransition(s);s.r=s.baseR+(s.targetR-s.baseR)*growth;}}if(this.state==='cleared')return;
    for(const b of this.blobs){b.wander-=dt;if(b.wander<=0){b.wander=1.05+this.random()*1.75;b.turn=(this.random()<.5?-1:1)*(.65+this.random()*1.5);}
      let near=this.solids[0];for(const s of this.solids)if(Math.hypot(b.x-s.x,b.y-s.y)<Math.hypot(b.x-near.x,b.y-near.y))near=s;
      b.angle+=b.turn*dt;const mx=near.x-b.x,my=near.y-b.y,md=Math.hypot(mx,my)||1;const vx=Math.cos(b.angle)*(1-MAGNETISM)+mx/md*MAGNETISM,vy=Math.sin(b.angle)*(1-MAGNETISM)+my/md*MAGNETISM;const mag=Math.hypot(vx,vy)||1;
      b.trailTime+=dt;if(b.trailTime>=.035){b.trailTime=0;b.trail.unshift({x:b.x,y:b.y});if(b.trail.length>78)b.trail.pop();}b.x+=vx/mag*b.speed*dt;b.y+=vy/mag*b.speed*dt;
      if(b.x<b.r){b.x=b.r;b.angle=Math.atan2(Math.sin(b.angle),Math.abs(Math.cos(b.angle)));}else if(b.x>this.w-b.r){b.x=this.w-b.r;b.angle=Math.atan2(Math.sin(b.angle),-Math.abs(Math.cos(b.angle)));}
      if(b.y<b.r){b.y=b.r;b.angle=Math.atan2(Math.abs(Math.sin(b.angle)),Math.cos(b.angle));}else if(b.y>this.h-b.r){b.y=this.h-b.r;b.angle=Math.atan2(-Math.abs(Math.sin(b.angle)),Math.cos(b.angle));}
    }
    if(this.chain>0){this.chain=Math.max(0,this.chain-dt);if(this.chain>0)this.capture();}this.check();
  }
}
const api={InkEngine,touching,CHAIN_SECONDS,MAGNETISM,SPEED_MULTIPLIER,SOLIDIFY_SECONDS,TAIL_REACH,TAIL_ROOT,tailTransition,tailGeometry,tailPrefix,contactInfo,captureContact};if(typeof module!=='undefined')module.exports=api;else root.InkGame=api;
})(typeof globalThis!=='undefined'?globalThis:this);
