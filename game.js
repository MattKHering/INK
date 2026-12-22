'use strict';
const {InkEngine,CHAIN_SECONDS,SOLIDIFY_SECONDS,TAIL_REACH,TAIL_ROOT,tailTransition,tailGeometry,tailPrefix,contactInfo,MAGNETISM,SPEED_MULTIPLIER}=InkGame,game=new InkEngine(),canvas=document.querySelector('#world'),ctx=canvas.getContext('2d'),$=id=>document.getElementById(id);
const overlay=$('overlay'),start=$('start'),pulse=$('pulse'),meter=$('meter'),progress=$('progress');
let W=0,H=0,DPR=1,arena={},wallCanvas=document.createElement('canvas'),wallCtx=wallCanvas.getContext('2d'),ambient=[],waterSeeds=[],ripples=[],clock=0,last=0,level=1,completed=0,mode='intro',transition=0,muted=false,audio=null,flash=0;
const TAU=Math.PI*2;function rng(seed){return()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}
function pathRound(c,x,y,w,h,r=4){c.beginPath();c.roundRect(x,y,w,h,Math.min(r,w/2,h/2));}
function bounds(){return {x:0,y:0,w:W,h:H};}
function edgeInfo(x,y){const edges=[{depth:y,nx:0,ny:1,tx:1,ty:0},{depth:W-x,nx:-1,ny:0,tx:0,ty:1},{depth:H-y,nx:0,ny:-1,tx:-1,ty:0},{depth:x,nx:1,ny:0,tx:0,ty:-1}];return edges.reduce((a,b)=>b.depth<a.depth?b:a);}
function edgeBand(r){return Math.min(Math.min(W,H)*.29,Math.max(Math.min(W,H)*.21,r*2.6));}
function ambientSpawn(inScene=false){const r=game.r||Math.max(14,Math.min(36,H*.062)),side=Math.floor(Math.random()*4),direction=Math.random()<.5?-1:1,m=r*4.8,depth=inScene?r*.65+Math.random()*Math.max(1,edgeBand(r)-r*.8):-m;let x,y;
 if(side===0){x=Math.random()*W;y=depth;}else if(side===1){x=W-depth;y=Math.random()*H;}else if(side===2){x=Math.random()*W;y=H-depth;}else{x=depth;y=Math.random()*H;}
 const e=edgeInfo(x,y),inward=inScene?(Math.random()-.5)*.55:1.25;return{x,y,r,phase:Math.random()*TAU,angle:Math.atan2(e.ty*direction+e.ny*inward,e.tx*direction+e.nx*inward),direction,age:0,exitAt:12+Math.random()*20,frequency:.55+Math.random()*.55,speedFactor:1.55+Math.random()*.65,trail:[],trailTime:0,avoidSide:Math.random()<.5?-1:1};}
function nearestInk(b){let closest={d:Infinity,x:b.x,y:b.y};for(const solid of game.solids){const c=contactInfo(b,solid);if(c.d<closest.d)closest=c;}return closest;}
function ambientGoal(){return Math.max(6,Math.min(13,Math.round(W*H/53000)));}
function initAmbient(){const n=ambientGoal();ambient=Array.from({length:n},()=>{let b=ambientSpawn(true);for(let i=0;i<40&&nearestInk(b).d<b.r+24;i++)b=ambientSpawn(true);return b;});game.edgeBlobs=ambient;}
function updateAmbient(dt){while(ambient.length<ambientGoal())ambient.push(ambientSpawn());for(let i=0;i<ambient.length;i++){
 const b=ambient[i];b.age+=dt;b.r+=(game.r-b.r)*Math.min(1,dt*2);const e=edgeInfo(b.x,b.y),band=edgeBand(b.r),exiting=b.age>b.exitAt;
 const target=exiting?-b.r*6.2:band*(.52+.32*Math.sin(b.age*b.frequency+b.phase));const radial=Math.max(-1.8,Math.min(1.8,(target-e.depth)/Math.max(16,band*.42)));
 let vx=e.tx*b.direction+e.nx*radial,vy=e.ty*b.direction+e.ny*radial;const nearest=nearestInk(b),gap=nearest.d-b.r;
 // Perimeter swimmers are capturable too. They follow the edges but never dodge solid ink.
 if(!exiting&&gap<Math.max(60,b.r*4)){const dx=nearest.x-b.x,dy=nearest.y-b.y,dist=Math.hypot(dx,dy)||1,len=Math.hypot(vx,vy)||1;vx=vx/len*(1-MAGNETISM)+dx/dist*MAGNETISM;vy=vy/len*(1-MAGNETISM)+dy/dist*MAGNETISM;}
 const desired=Math.atan2(vy,vx),diff=Math.atan2(Math.sin(desired-b.angle),Math.cos(desired-b.angle));b.angle+=diff*Math.min(1,dt*4.2);const step=b.r*(b.speedFactor+level*.055)*SPEED_MULTIPLIER*dt;
 const oldDepth=e.depth,allowed=q=>edgeInfo(q.x,q.y).depth<=Math.max(band,oldDepth+.01);let px=b.x,py=b.y;
 for(const offset of [0,.45*b.avoidSide,-.45*b.avoidSide,.9*b.avoidSide,-.9*b.avoidSide,Math.PI/2,-Math.PI/2,Math.PI]){const a=b.angle+offset,q={x:b.x+Math.cos(a)*step,y:b.y+Math.sin(a)*step};if(allowed(q)){px=q.x;py=q.y;b.angle=a;break;}}
 b.trailTime+=dt;if(b.trailTime>=.035){b.trailTime=0;b.trail.unshift({x:b.x,y:b.y});if(b.trail.length>78)b.trail.pop();}b.x=px;b.y=py;const m=b.r*5.2;if(b.x<-m||b.x>W+m||b.y<-m||b.y>H+m)ambient[i]=ambientSpawn();
}}
function resize(){const view=window.visualViewport,root=document.documentElement;const w=Math.max(1,Math.round(view?.width||window.innerWidth)),h=Math.max(1,Math.round(view?.height||window.innerHeight)),dpr=Math.min(window.devicePixelRatio||1,2);root.style.setProperty('--view-w',`${w}px`);root.style.setProperty('--view-h',`${h}px`);root.style.setProperty('--view-x',`${view?.offsetLeft||0}px`);root.style.setProperty('--view-y',`${view?.offsetTop||0}px`);root.classList.toggle('viewport-landscape',w>h);root.classList.toggle('viewport-portrait',w<=h);if(W===w&&H===h&&DPR===dpr)return;W=w;H=h;DPR=dpr;canvas.width=Math.round(W*DPR);canvas.height=Math.round(H*DPR);ctx.setTransform(DPR,0,0,DPR,0,0);arena=bounds(level);if(game.w&&W>H)game.resize(arena.w,arena.h);drawWalls();initAmbient();}
function enterFullscreen(){const root=document.documentElement;if(document.fullscreenElement||document.webkitFullscreenElement||navigator.standalone||window.matchMedia?.('(display-mode: fullscreen)').matches)return;try{const full=root.requestFullscreen||root.webkitRequestFullscreen;if(!full)return;const result=full.call(root);if(result?.then)result.then(resize).catch(()=>{});else resize();}catch{}}
function drawWalls(){wallCanvas.width=Math.ceil(W*DPR);wallCanvas.height=Math.ceil(H*DPR);const c=wallCtx;c.setTransform(DPR,0,0,DPR,0,0);const rand=rng(57);c.fillStyle='#343b39';c.fillRect(0,0,W,H);
 const bh=H<480?25:36,bw=H<480?65:92;
 for(let row=-1;row<H/bh+1;row++)for(let col=-1;col<W/bw+1;col++){
   const x=col*bw+(row%2?bw/2:0),y=row*bh,stone=66+Math.floor(rand()*22),g=c.createLinearGradient(x,y,x+bw*.24,y+bh);
   g.addColorStop(0,`rgb(${stone+12},${stone+15},${stone+10})`);g.addColorStop(.25,`rgb(${stone+5},${stone+8},${stone+3})`);g.addColorStop(1,`rgb(${stone-8},${stone-4},${stone-9})`);
   c.fillStyle=g;pathRound(c,x+1,y+1,bw-3,bh-3,2.5);c.fill();c.strokeStyle='#252e2b';c.lineWidth=1.2;c.stroke();
   c.strokeStyle='#c2c3ad40';c.beginPath();c.moveTo(x+3,y+bh-5);c.lineTo(x+3,y+3);c.lineTo(x+bw-5,y+3);c.stroke();
   c.strokeStyle='#1824225c';c.beginPath();c.moveTo(x+bw-4,y+4);c.lineTo(x+bw-4,y+bh-4);c.lineTo(x+4,y+bh-4);c.stroke();
   for(let k=0;k<16;k++){c.fillStyle=rand()>.45?'#d1d1b515':'#0d181e1b';c.fillRect(x+3+rand()*(bw-8),y+4+rand()*(bh-8),2+rand()*10,1+rand()*1.5);}
   if(rand()>.64){c.strokeStyle='#1d27274a';c.beginPath();c.moveTo(x+bw*.4,y+2);c.lineTo(x+bw*.44,y+bh*.35);c.lineTo(x+bw*.39,y+bh*.7);c.stroke();}
 }
 // The exact same brickwork continues underneath the water, with no stone frame hiding it.
 const shadow=c.createRadialGradient(W/2,H/2,Math.min(W,H)*.28,W/2,H/2,Math.max(W,H)*.67);shadow.addColorStop(0,'#0000');shadow.addColorStop(1,'#10171966');c.fillStyle=shadow;c.fillRect(0,0,W,H);
 waterSeeds=Array.from({length:115},()=>({x:rand(),y:rand(),len:.018+rand()*.08,phase:rand()*TAU,speed:.1+rand()*.4}));
}
function water(t){
 // Uniform jade water over the continuous ancient brick floor, no central rectangle or frame.
 const gr=ctx.createLinearGradient(0,0,W,H);gr.addColorStop(0,'rgba(106,181,180,.54)');gr.addColorStop(.38,'rgba(143,201,186,.57)');gr.addColorStop(.8,'rgba(89,169,174,.55)');gr.addColorStop(1,'rgba(147,204,188,.58)');ctx.fillStyle=gr;ctx.fillRect(0,0,W,H);
 const rows=Math.max(9,Math.round(H/24));for(let j=0;j<rows;j++){const yy=(j+.5)*H/rows;ctx.beginPath();ctx.moveTo(0,yy);for(let k=0;k<=46;k++){const xx=W*k/46;ctx.lineTo(xx,yy+4*Math.sin(k*.55+t*.65+j*1.8)+2*Math.sin(k*.9-t*.42));}ctx.strokeStyle='#d2f3df15';ctx.lineWidth=9;ctx.stroke();}
 for(const s of waterSeeds){const xx=((s.x+t*s.speed*.008)%1)*W,yy=s.y*H+Math.sin(t*.8+s.phase)*3,l=W*s.len;ctx.strokeStyle=`rgba(224,249,237,${.05+.14*(.5+.5*Math.sin(t+s.phase))})`;ctx.lineWidth=1.1;ctx.beginPath();ctx.moveTo(xx-l/2,yy);ctx.quadraticCurveTo(xx,yy+3*Math.sin(t+s.phase),xx+l/2,yy);ctx.stroke();}
}
function organic(c,x,y,r,t,phase,solid=false){c.beginPath();for(let i=0;i<=64;i++){let a=i*TAU/64;let wave=1+(solid?.020:.047)*Math.sin(a*5+t*1.4+phase)+(solid?.013:.032)*Math.cos(a*3-t*1.2+phase);let px=x+Math.cos(a)*r*wave,py=y+Math.sin(a)*r*wave;if(!i)c.moveTo(px,py);else c.lineTo(px,py);}c.closePath();}
function drawTail(b,opacity=1,collapse=0,solid=0){
 const points=solid>0&&b.tailPoints?.length?b.tailPoints:tailGeometry(b,collapse);if(points.length<2||opacity<=0)return;
 function edges(line){const left=[],right=[];for(let i=0;i<line.length;i++){const p=line[i],next=line[Math.min(i+1,line.length-1)],prior=line[Math.max(0,i-1)],dx=next.x-prior.x,dy=next.y-prior.y,mag=Math.hypot(dx,dy)||1;left.push({x:arena.x+p.x-dy/mag*p.width,y:arena.y+p.y+dx/mag*p.width});right.push({x:arena.x+p.x+dy/mag*p.width,y:arena.y+p.y-dx/mag*p.width});}return{left,right};}
 function smooth(line){for(let i=1;i<line.length-1;i++)ctx.quadraticCurveTo(line[i].x,line[i].y,(line[i].x+line[i+1].x)/2,(line[i].y+line[i+1].y)/2);ctx.lineTo(line.at(-1).x,line.at(-1).y);}
 function shape(line){const {left,right}=edges(line);ctx.beginPath();ctx.moveTo(left[0].x,left[0].y);smooth(left);const back=right.reverse();ctx.lineTo(back[0].x,back[0].y);smooth(back);ctx.closePath();}
 ctx.save();ctx.globalAlpha=opacity;if(solid<1){shape(points);ctx.fillStyle='rgba(7,19,20,.29)';ctx.fill();}
 if(solid>0){const prefix=tailPrefix(points,solid);if(prefix.length>1){shape(prefix);ctx.fillStyle='#080e0f';ctx.fill();ctx.strokeStyle='#172d2c';ctx.lineWidth=1;ctx.stroke();if(solid<1){const {left,right}=edges(prefix);ctx.beginPath();ctx.moveTo(left.at(-1).x,left.at(-1).y);ctx.lineTo(right.at(-1).x,right.at(-1).y);ctx.strokeStyle='#c6e1d0a8';ctx.lineWidth=1.5;ctx.stroke();}}}ctx.restore();
}
function drawBlob(b,t,solid){
 const x=arena.x+b.x,y=arena.y+b.y,r=b.r,transitioning=solid&&b.age<SOLIDIFY_SECONDS;
 ctx.save();
 if(!solid||transitioning){ctx.strokeStyle='#d4e8cd18';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(x,y,r*1.26,r*1.1,0,0,TAU);ctx.stroke();ctx.shadowColor='#10242140';ctx.shadowBlur=5;ctx.shadowOffsetY=3;organic(ctx,x,y,r,t,b.phase);const grad=ctx.createRadialGradient(x-r*.27,y-r*.35,r*.05,x,y,r*1.08);grad.addColorStop(0,'rgba(8,15,16,.14)');grad.addColorStop(.65,'rgba(8,15,16,.22)');grad.addColorStop(1,'rgba(8,15,16,.46)');ctx.fillStyle=grad;ctx.fill();ctx.shadowBlur=0;ctx.shadowOffsetY=0;ctx.strokeStyle='#132c2d99';ctx.lineWidth=1.6;ctx.stroke();organic(ctx,x,y,r*.77,t+.6,b.phase);ctx.strokeStyle='#d1dfca27';ctx.lineWidth=1;ctx.stroke();ctx.beginPath();ctx.arc(x-r*.04,y-r*.02,r*.42,Math.PI*1.05,Math.PI*1.75);ctx.strokeStyle='#080f1125';ctx.stroke();}
 if(solid){
   if(transitioning){
     // Paint the crescent from the side that contacted the source, sweeping across to the far edge.
     const f=Math.max(0,Math.min(1,b.age/SOLIDIFY_SECONDS)),sweep=f*f*(3-2*f),front=r*(-1.28+2.64*sweep),a=b.captureAngle||0;
     ctx.save();organic(ctx,x,y,r,t,b.phase);ctx.clip();ctx.translate(x,y);ctx.rotate(a);
     const ink=ctx.createRadialGradient(-r*.3,-r*.36,0,0,0,r*1.15);ink.addColorStop(0,'#161c1c');ink.addColorStop(.7,'#080e0f');ink.addColorStop(1,'#060e0f');
     ctx.beginPath();ctx.moveTo(-r*1.5,-r*1.4);ctx.lineTo(front-r*.19,-r*1.4);ctx.quadraticCurveTo(front+r*.34,0,front-r*.19,r*1.4);ctx.lineTo(-r*1.5,r*1.4);ctx.closePath();ctx.fillStyle=ink;ctx.fill();
     ctx.beginPath();ctx.moveTo(front-r*.19,-r*1.4);ctx.quadraticCurveTo(front+r*.34,0,front-r*.19,r*1.4);ctx.strokeStyle=`rgba(187,218,198,${.52*Math.sin(Math.PI*f)})`;ctx.lineWidth=Math.max(1.3,r*.075);ctx.stroke();
     ctx.beginPath();ctx.moveTo(front-r*.42,-r*1.4);ctx.quadraticCurveTo(front+r*.11,0,front-r*.42,r*1.4);ctx.strokeStyle=`rgba(153,189,171,${.17*Math.sin(Math.PI*f)})`;ctx.lineWidth=Math.max(1,r*.038);ctx.stroke();ctx.restore();
   }else{
     ctx.shadowColor='#0b2428a0';ctx.shadowBlur=9;ctx.shadowOffsetY=4;organic(ctx,x,y,r,t*.5,b.phase,true);const g=ctx.createRadialGradient(x-r*.3,y-r*.36,0,x,y,r*1.15);g.addColorStop(0,'#161c1c');g.addColorStop(.7,'#080e0f');g.addColorStop(1,'#060e0f');ctx.fillStyle=g;ctx.fill();ctx.shadowBlur=0;ctx.shadowOffsetY=0;ctx.strokeStyle='#172d2c';ctx.lineWidth=1.5;ctx.stroke();
   }
   if(game.chain>0&&!transitioning){ctx.strokeStyle=`rgba(224,202,140,${.25+Math.sin(t*6)*.075})`;ctx.lineWidth=1;ctx.beginPath();ctx.arc(x,y,r+3+Math.sin(t*5)*1.5,0,TAU);ctx.stroke();}
 }
 ctx.restore();
}
function drawRipple(p){const a=p.angle,x=arena.x+p.x,y=arena.y+p.y;for(let i=0;i<2;i++){const f=(p.age-i*.095)/p.life;if(f<=0||f>=1)continue;const radius=p.r*(.15+3.9*f);ctx.beginPath();ctx.arc(x,y,radius,a-1.35,a+1.35);ctx.strokeStyle=`rgba(217,235,212,${(1-f)*.60*(i?.47:1)})`;ctx.lineWidth=Math.max(.6,2.2*(1-f));ctx.stroke();}}
function draw(){ctx.drawImage(wallCanvas,0,0,W,H);water(clock);ctx.save();for(const s of game.solids)if(s.trail?.length){const phase=tailTransition(s);drawTail(s,1,phase.collapse,phase.solid);}for(const s of game.solids)drawBlob(s,clock,true);const swimmers=[...ambient,...game.blobs];for(const b of swimmers)drawTail(b);for(const b of swimmers)drawBlob(b,clock,false);for(const p of ripples)drawRipple(p);ctx.restore();if(flash>0){ctx.fillStyle=`rgba(132,43,36,${flash*.18})`;ctx.fillRect(0,0,W,H);}}
function updateHUD(){progress.replaceChildren();for(let i=1;i<=9;i++){const sq=document.createElement('div');sq.className='square'+(i<=completed?' complete':i===level?' current':'');sq.textContent=i<=completed?'✓':i===level?i:'';sq.setAttribute('aria-label',`Level ${i}: ${i<=completed?'completed':i===level?'current':'not yet reached'}`);progress.append(sq);}updateCount();}
function updateCount(){$('count').textContent=`${Math.min(game.target,game.captured)} / ${game.target}`;let active=game.chain>0&&mode==='play';pulse.classList.toggle('chain',active);pulse.disabled=mode!=='play'||active;meter.style.transform=`scaleX(${active?game.chain/CHAIN_SECONDS:0})`;}
function loadLevel(n){level=n;arena=bounds(n);game.setup(n,arena.w,arena.h);ripples=[];mode='play';transition=0;drawWalls();updateHUD();overlay.hidden=true;}
function showDialog(kind){mode=kind;overlay.hidden=false;const data=kind==='lost'?['Run ended', 'Missed.',`You reached level ${level}. All nine levels must be completed in one run.`, 'Try again','Back to level 1.']:kind==='won'?['All nine levels complete','Perfect flow.','You reached the capture goal on all nine levels.','Play again','Nine levels. One life.']:['Nine levels · One life','INK','Tap when a drifting blob touches solid ink. Reach the capture goal to advance. One missed tap ends the run.','Begin','Timing is everything.'];$('eyebrow').textContent=data[0];$('dialog-title').textContent=data[1];$('dialog-text').textContent=data[2];start.textContent=data[3];$('dialog-hint').textContent=data[4];updateCount();}
function begin(){if(W<=H)return;enterFullscreen();try{if(!muted){audio ||= new (window.AudioContext||window.webkitAudioContext)();audio.resume().catch(()=>{});}}catch{}completed=0;loadLevel(1);}
function tone(freq,duration=.13,vol=.035){if(muted||!audio)return;try{const o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.setValueAtTime(freq,audio.currentTime);o.frequency.exponentialRampToValueAtTime(freq*.72,audio.currentTime+duration);g.gain.setValueAtTime(vol,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+duration);}catch{}}
function processEvents(){for(const e of game.events.splice(0)){if(e.type==='capture'){const a=e.blob.captureAngle||0,r=e.blob.r;ripples.push({x:e.blob.hitX??e.blob.x-Math.cos(a)*r,y:e.blob.hitY??e.blob.y-Math.sin(a)*r,r,angle:a,age:0,life:.63});tone(270+game.solids.length*36,.2);}
 if(e.type==='lost'){flash=1;tone(105,.4,.055);mode='failure';transition=.36;if(navigator.vibrate)navigator.vibrate(90);}
 if(e.type==='cleared'){completed=level;mode='clear';transition=1.15;updateHUD();$('toast').textContent=level===9?'Complete':'Level cleared';$('toast').classList.add('show');tone(520,.25,.045);}}
 updateCount();}
function act(){if(mode!=='play'||W<=H)return;game.press();processEvents();}
function frame(now){const dt=Math.min(.035,(now-last)/1000||0);last=now;if(W>H){clock+=dt;updateAmbient(dt);if(mode==='play'||mode==='clear'){game.tick(dt);processEvents();}if(mode==='clear'||mode==='failure'){transition-=dt;if(transition<=0){$('toast').classList.remove('show');if(mode==='failure')showDialog('lost');else if(level===9)showDialog('won');else loadLevel(level+1);}}ripples=ripples.filter(p=>(p.age+=dt)<p.life+.095);flash=Math.max(0,flash-dt*2);draw();}requestAnimationFrame(frame);}
start.addEventListener('click',begin);pulse.addEventListener('click',act);document.addEventListener('keydown',e=>{if(e.code==='Space'&&!e.repeat&&e.target.tagName!=='BUTTON'){e.preventDefault();if(mode==='intro'||mode==='lost'||mode==='won')begin();else act();}});$('sound').addEventListener('click',()=>{muted=!muted;$('sound').setAttribute('aria-label',muted?'Turn sound on':'Turn sound off');$('sound').innerHTML=muted?'<svg viewBox="0 0 24 24"><path d="M11 5 6 9H3v6h3l5 4zM15 9l6 6m0-6-6 6"/></svg>':'<svg viewBox="0 0 24 24"><path d="M11 5 6 9H3v6h3l5 4zM15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/></svg>';if(!muted&&audio)audio.resume().catch(()=>{});});window.addEventListener('resize',resize);window.visualViewport?.addEventListener('resize',resize);window.visualViewport?.addEventListener('scroll',resize);document.addEventListener('fullscreenchange',resize);document.addEventListener('webkitfullscreenchange',resize);window.addEventListener('orientationchange',()=>requestAnimationFrame(resize));resize();game.setup(1,arena.w,arena.h);initAmbient();updateHUD();showDialog('intro');requestAnimationFrame(frame);
