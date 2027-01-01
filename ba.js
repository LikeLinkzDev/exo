/* Ba's body: a soft slime made of points on springs. It can be dragged, stretched, thrown and bounced, and then it finds its own way home. */
const Slime=(()=>{
const N=22,NS='http://www.w3.org/2000/svg',calm=matchMedia('(prefers-reduced-motion:reduce)');
const r=Array(N).fill(0),v=Array(N).fill(0),ang=r.map((_,i)=>i/N*Math.PI*2);
const b={x:0,y:0,vx:0,vy:0,mode:'home',rest:0,snapped:false},look={x:0,y:0},hold={x:0,y:0};
let R=18,svg,hit,o,raf=0,last=0,busy=false,down=null,flat=null,blinkAt=0;
const mk=(t,a,p)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);p.append(e);return e};
const clamp=(x,a,z)=>Math.min(z,Math.max(a,x)),fx=x=>x.toFixed(1);
const home=()=>{const h=o.home.getBoundingClientRect();return{x:h.left+h.width/2,y:h.top+h.height/2+1}};
/* push the surface in where it was hit and let it bulge at the sides */
const splat=(a,power)=>{for(let i=0;i<N;i++){const c=Math.cos(ang[i]-a);v[i]+=power*(c>0?-c*1.2:0)+power*.55*(1-Math.abs(c))}};
function step(dt){const h=home(),W=innerWidth,H=innerHeight;
 /* small in the dock, bigger once off it */
 R+=((b.mode=='home'||b.mode=='back'&&Math.hypot(b.x-h.x,b.y-h.y)<90?18:30)-R)*Math.min(1,dt*9);
 if(b.mode=='drag'){const ax=(hold.x-b.x)*420-b.vx*32,ay=(hold.y-b.y)*420-b.vy*32;b.vx+=ax*dt;b.vy+=ay*dt;if(!b.snapped&&Math.hypot(b.x-h.x,b.y-h.y)>150){b.snapped=true;splat(Math.atan2(h.y-b.y,h.x-b.x),160)}}
 if(b.mode=='back'){b.vx+=((h.x-b.x)*70-b.vx*12)*dt;b.vy+=((h.y-b.y)*70-b.vy*12)*dt;if(Math.hypot(b.x-h.x,b.y-h.y)<2&&Math.hypot(b.vx,b.vy)<40){b.mode='home';splat(-Math.PI/2,70)}}
 if(b.mode=='free')b.vy+=2100*dt;
 const py=b.y;if(b.mode=='home'){b.x=h.x;b.y=h.y;b.vx=b.vy=0}else{b.x+=b.vx*dt;b.y+=b.vy*dt}
 flat=null;
 if(b.mode=='free'){const ledge=o.ledge(),wall=(hitIt,a,speed)=>{if(hitIt&&speed>90)splat(a,Math.min(330,speed*.22))};
  if(b.x<R){wall(1,Math.PI,-b.vx);b.x=R;b.vx=Math.abs(b.vx)*.72}if(b.x>W-R){wall(1,0,b.vx);b.x=W-R;b.vx=-Math.abs(b.vx)*.72}if(b.y<R){wall(1,-Math.PI/2,-b.vy);b.y=R;b.vy=Math.abs(b.vy)*.6}
  const floor=ledge&&py+R<=ledge+4&&b.x>0?ledge:H;if(b.y+R>=floor){const s=b.vy;wall(1,Math.PI/2,s);b.y=floor-R;b.vy=s>150?-s*.58:0;b.vx*=s>150?.86:1-Math.min(1,5*dt);flat=floor}
  b.rest=flat!=null&&Math.hypot(b.vx,b.vy)<30?b.rest+dt:0;if(b.rest>2.6){b.rest=0;b.mode='back';b.vy=-500;splat(Math.PI/2,140)}}
 const sp=Math.hypot(b.vx,b.vy),dir=Math.atan2(b.vy,b.vx),s=Math.min(9,sp/190)*R/18;
 for(let i=0;i<N;i++){const to=s*Math.cos(2*(ang[i]-dir))+(busy?Math.sin(last/90+ang[i]*3)*1.6:0),a=r[(i+N-1)%N],c=r[(i+1)%N];v[i]+=((to-r[i])*300-v[i]*8.5+(a+c-2*r[i])*380)*dt}
 for(let i=0;i<N;i++)r[i]=clamp(r[i]+v[i]*dt,-R*.6,R*.95)}
function draw(){const p=ang.map((a,i)=>{const q=R*(1+.07*Math.sin(a))+r[i];let y=Math.sin(a)*q*.96,x=Math.cos(a)*q;if(flat!=null&&y>flat-b.y){x*=1.06;y=flat-b.y}return[clamp(x,-b.x,innerWidth-b.x),y]});
 let d='';for(let i=0;i<N;i++){const c=p[i],n=p[(i+1)%N],m=[(c[0]+n[0])/2,(c[1]+n[1])/2];d+=(i?'':`M${fx((p[N-1][0]+c[0])/2)} ${fx((p[N-1][1]+c[1])/2)}`)+`Q${fx(c[0])} ${fx(c[1])} ${fx(m[0])} ${fx(m[1])}`}
 svg.body.setAttribute('d',d+'Z');svg.g.setAttribute('transform',`translate(${fx(b.x)} ${fx(b.y)})`);const z=R/18;svg.inner.setAttribute('transform',`scale(${z.toFixed(3)})`);hit.style.transform=`translate(${fx(b.x-25)}px,${fx(b.y-23)}px) scale(${z.toFixed(3)})`;
 /* the strand that still holds on to the dock while it is being pulled off */
 const h=home(),dx=b.x-h.x,dy=b.y-h.y,L=Math.hypot(dx,dy);if(b.mode=='drag'&&!b.snapped&&L>12){const w=clamp(13-L*.07,2.2,12),nx=-dy/L,ny=dx/L,mx=h.x+dx*.45,my=h.y+dy*.45,q=(x,y,k)=>`${fx(x+nx*k)} ${fx(y+ny*k)}`;svg.strand.setAttribute('d',`M${q(h.x,h.y,14)}Q${q(mx,my,w*.35)} ${q(b.x,b.y,14)}L${q(b.x,b.y,-14)}Q${q(mx,my,-w*.35)} ${q(h.x,h.y,-14)}ZM${fx(h.x-14)} ${fx(h.y)}a14 14 0 1 0 28 0a14 14 0 1 0-28 0Z`)}else svg.strand.removeAttribute('d');
 const sp=Math.hypot(b.vx,b.vy),fxx=b.mode=='home'||b.mode=='back'?look.x*3:clamp(b.vx/130,-4,4),fyy=b.mode=='home'||b.mode=='back'?(busy?-3:look.y*2.4):clamp(b.vy/150,-4,4),wide=b.mode=='drag'||sp>500;
 svg.face.setAttribute('transform',`translate(${fx(fxx)} ${fx(fyy)})`);const shut=last-blinkAt<130;svg.eyes.forEach((e,i)=>{e.setAttribute('ry',shut?.5:wide?4.300:3.600);e.setAttribute('rx',wide?3.500:2.900);svg.glints[i].setAttribute('opacity',shut?0:1)});
 svg.mouth.setAttribute('d',sp>500?'M-3 7.500a3 3.600 0 1 0 6 0a3 3.600 0 1 0-6 0':busy?'M-2.500 7.500h5':'M-4 6Q0 10 4 6');svg.mouth.setAttribute('fill',sp>500?'#4a1458':'none')}
function loop(t){raf=0;let dt=Math.min(.034,(t-last)/1000||.016);last=t;const n=Math.ceil(dt/.006);for(let i=0;i<n;i++)step(dt/n);draw();
 let e=0;for(let i=0;i<N;i++)e+=Math.abs(v[i])+Math.abs(r[i])*4;if(b.mode!='home'||busy||e>6||Math.abs(R-18)>.1||t-blinkAt<200)wake()}
const wake=()=>{if(!raf)raf=requestAnimationFrame(loop)};
const settle=()=>{R=18;r.fill(0);v.fill(0);b.mode='home';b.vx=b.vy=0;const h=home();b.x=h.x;b.y=h.y;flat=null;draw()};
function init(el,opt){o=opt;hit=el;const s=document.getElementById('goo');
 s.innerHTML='<defs><radialGradient id="slime" cx=".36" cy=".26" r=".95"><stop offset="0" stop-color="#ffc4f6"/><stop offset=".38" stop-color="#df78ea"/><stop offset="1" stop-color="#a53cc4"/></radialGradient></defs>';
 svg={strand:mk('path',{fill:'#cc62dc'},s),g:mk('g',{},s)};svg.body=mk('path',{fill:'url(#slime)'},svg.g);svg.inner=mk('g',{},svg.g);mk('ellipse',{cx:-7,cy:-10.500,rx:5.200,ry:2.700,fill:'#fff',opacity:.62,transform:'rotate(-28 -7 -10.500)'},svg.inner);mk('circle',{cx:11,cy:8,r:2.200,fill:'#ffd3fa',opacity:.5},svg.inner);mk('circle',{cx:-11.500,cy:7,r:1.400,fill:'#ffd3fa',opacity:.5},svg.inner);
 svg.face=mk('g',{},svg.inner);svg.eyes=[-6,6].map(cx=>mk('ellipse',{cx,cy:-.5,rx:2.900,ry:3.600,fill:'#260d33'},svg.face));svg.glints=[-5,7].map(cx=>mk('circle',{cx,cy:-1.900,r:1.100,fill:'#fff'},svg.face));svg.mouth=mk('path',{d:'',stroke:'#260d33','stroke-width':1.700,'stroke-linecap':'round'},svg.face);
 settle();
 hit.addEventListener('pointerdown',e=>{if(e.button)return;e.preventDefault();hit.setPointerCapture(e.pointerId);down={x:e.clientX,y:e.clientY,ox:e.clientX-b.x,oy:e.clientY-b.y,far:false,was:b.mode};splat(Math.atan2(e.clientY-b.y,e.clientX-b.x),110);wake()});
 hit.addEventListener('pointermove',e=>{if(!down)return;if(!down.far&&Math.hypot(e.clientX-down.x,e.clientY-down.y)<6)return;if(!down.far){down.far=true;if(!calm.matches){b.snapped=b.mode!='home';b.mode='drag';hit.classList.add('held')}}hold.x=e.clientX-down.ox;hold.y=e.clientY-down.oy;wake()});
 const up=e=>{if(!down)return;const d=down;down=null;hit.classList.remove('held');if(!d.far){if(e.type=='pointerup')o.tap();if(b.mode=='free')b.mode='back';wake();return}if(b.mode!='drag')return;const s=Math.hypot(b.vx,b.vy),h=home();if(s>2600){b.vx*=2600/s;b.vy*=2600/s}b.rest=0;
  if(e.type=='pointerup'&&s<160&&o.drop(e.clientX,e.clientY))b.mode='back';else b.mode=!b.snapped||s<160&&Math.hypot(b.x-h.x,b.y-h.y)<70?'back':'free';wake()};
 hit.addEventListener('pointerup',up);hit.addEventListener('pointercancel',up);
 addEventListener('pointermove',e=>{const dx=e.clientX-b.x,dy=e.clientY-b.y,L=Math.hypot(dx,dy)||1,k=Math.min(1,L/160);look.x=dx/L*k;look.y=dy/L*k;if(b.mode=='home'&&!raf)draw()},{passive:true});
 setInterval(()=>{if(document.hidden||calm.matches)return;blinkAt=performance.now();if(b.mode=='home'&&Math.random()<.4)splat(Math.random()*6.300,26);wake()},4200)}
return{init,place(){if(o&&b.mode=='home'){const h=home();b.x=h.x;b.y=h.y;draw()}},work(x){if(busy==x)return;busy=x&&!calm.matches;wake()},hop(){if(calm.matches)return;splat(Math.PI/2,170);wake()},at:()=>({x:b.x,y:b.y,mode:b.mode})}})();
