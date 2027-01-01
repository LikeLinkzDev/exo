/* Sample footage, painted live at 1600x900. Each scene is (g, t) => void, t in seconds. */
const SCENES=(()=>{
const lin=(g,y0,y1,...c)=>{const l=g.createLinearGradient(0,y0,0,y1);c.forEach((k,i)=>l.addColorStop(i/(c.length-1),k));return l}
const glow=(g,x,y,r,c)=>{const l=g.createRadialGradient(x,y,0,x,y,r);l.addColorStop(0,c);l.addColorStop(1,c.slice(0,7)+'00');g.fillStyle=l;g.fillRect(x-r,y-r,r*2,r*2)}
const ridge=(g,y,a,f,s,c,b=900)=>{g.fillStyle=c;g.beginPath();g.moveTo(-10,b);for(let x=-10;x<=1610;x+=10)g.lineTo(x,y+Math.sin(x*f+s)*a+Math.sin(x*f*2.3+s*1.7)*a*.45+Math.sin(x*f*5.1+s*3)*a*.14);g.lineTo(1610,b);g.fill()}
const rnd=i=>{const v=Math.sin(i*127.1)*43758.5453;return v-Math.floor(v)}
return{
dunes(g,t){g.fillStyle=lin(g,0,620,'#5a3f63','#d9705a','#f7c27a');g.fillRect(0,0,1600,900);
 glow(g,1080,430+t*3,460,'#ffe9b0aa');g.fillStyle='#fff0c4';g.beginPath();g.arc(1080,430+t*3,82,0,7);g.fill();
 ridge(g,560,26,.004,1+t*.004,'#b45f56');ridge(g,620,34,.0032,3+t*.008,'#8c4650');ridge(g,705,50,.0024,5.2+t*.014,'#5d2f42');
 const x=430+t*17,y=705+Math.sin(x*.0024+5.2+t*.014)*50+Math.sin(x*.0024*2.3+(5.2+t*.014)*1.7)*22,s=Math.sin(t*6);
 g.strokeStyle='#1f1222';g.lineCap='round';g.lineWidth=10;g.beginPath();g.moveTo(x,y-46);g.lineTo(x-14*s,y+4);g.moveTo(x,y-46);g.lineTo(x+14*s,y+4);g.stroke();
 g.fillStyle='#1f1222';g.beginPath();g.roundRect(x-15,y-104,30,64,12);g.roundRect(x-27,y-98,18,40,7);g.fill();g.beginPath();g.arc(x+3,y-118,13,0,7);g.fill();
 g.strokeStyle='#c8364a';g.lineWidth=9;g.beginPath();g.moveTo(x+2,y-101);g.quadraticCurveTo(x-24,y-104+4*s,x-50,y-92+9*s);g.stroke();
 ridge(g,850,34,.003,2+t*.03,'#38203a')},
viaduct(g,t){g.fillStyle=lin(g,0,640,'#213a5c','#6f83a3','#f0c3a2');g.fillRect(0,0,1600,900);
 for(let i=0;i<34;i++){g.fillStyle='#ffffff'+(i%3?'55':'aa');g.fillRect(rnd(i)*1600,rnd(i+50)*240,3,3)}
 ridge(g,400,86,.0038,1.2+t*.002,'#7f88a3');ridge(g,500,72,.005,4+t*.004,'#566383');glow(g,800,650,620,'#f3cdb455');ridge(g,610,44,.006,2+t*.007,'#3a4869');
 g.fillStyle='#1d2742';g.fillRect(0,548,1600,24);for(let i=0;i<9;i++){const x=i*200-20;g.beginPath();g.moveTo(x,560);g.lineTo(x,900);g.lineTo(x+40,900);g.lineTo(x+40,680);g.arc(x+120,680,80,Math.PI,0);g.lineTo(x+200,560);g.fill()}
 const X=-620+t*150;for(let c=0;c<5;c++){const x=X+c*212;g.fillStyle=c==4?'#c24a40':'#9c3a3c';g.beginPath();g.roundRect(x,486,202,60,[10,c==4?34:10,4,4]);g.fill();g.fillStyle='#ffe1a0';for(let w=0;w<(c==4?3:5);w++)g.fillRect(x+16+w*36,500,24,20)}
 glow(g,X+1055,525,190,'#ffe9b588');ridge(g,840,34,.005,7+t*.02,'#121a30')},
window(g,t){g.fillStyle=lin(g,0,900,'#0e1a2b','#1d3448','#0d1722');g.fillRect(0,0,1600,900);
 const cs=['#ffb35c','#ff6f61','#7fd0e8','#ffe2a1','#e88bb0'];for(let i=0;i<30;i++){const sp=30+rnd(i)*70,x=((rnd(i+9)*2000-t*sp)%2000+2000)%2000-200,y=330+rnd(i+20)*330,r=22+rnd(i+30)*52;g.globalAlpha=.28+rnd(i+3)*.4;g.fillStyle=cs[i%5];g.beginPath();g.arc(x,y,r,0,7);g.fill()}g.globalAlpha=1;
 for(let i=0;i<70;i++){const y=((rnd(i)*900+t*(12+rnd(i+7)*70))%960)-30,x=rnd(i+40)*1600+Math.sin(y*.03+i)*7,r=3+rnd(i+80)*7;g.fillStyle='#d6ecf744';g.fillRect(x-1,y-r*8,2,r*8);g.fillStyle='#e4f3fbbb';g.beginPath();g.ellipse(x,y,r*.8,r,0,0,7);g.fill()}
 g.fillStyle='#0a0d14';g.fillRect(0,0,1600,74);g.fillRect(0,790,1600,110);g.fillRect(0,0,110,900);g.fillStyle='#2b2430';g.fillRect(110,782,1490,12);
 const b=Math.sin(t*1.2)*4;g.fillStyle='#07090f';g.beginPath();g.moveTo(980,900);g.bezierCurveTo(1000,640+b,1100,640+b,1150,610+b);g.lineTo(1310,610+b);g.bezierCurveTo(1460,650+b,1530,760,1540,900);g.fill();g.beginPath();g.ellipse(1225,470+b,112,136,-.08,0,7);g.fill();g.beginPath();g.moveTo(1118,455+b);g.lineTo(1094,508+b);g.lineTo(1122,516+b);g.fill();
 g.strokeStyle='#ffb98a';g.lineWidth=5;g.beginPath();g.ellipse(1225,470+b,111,135,-.08,2.7,4.4);g.stroke();
 g.fillStyle='#b9353f';g.beginPath();g.roundRect(1120,588+b,212,56,26);g.fill()},
headland(g,t){g.fillStyle=lin(g,0,600,'#0b1530','#24406b','#5d86a0');g.fillRect(0,0,1600,900);for(let i=0;i<80;i++){g.globalAlpha=.3+.6*Math.abs(Math.sin(t+i));g.fillStyle='#fff';g.fillRect(rnd(i)*1600,rnd(i+99)*440,2.5,2.5)}g.globalAlpha=1;
 const a=Math.sin(t*.7)*.5+2.95;g.save();g.translate(1177,268);for(const k of[.15,.07]){const l=g.createRadialGradient(0,0,20,0,0,1300);l.addColorStop(0,'#fff0b8aa');l.addColorStop(1,'#fff0b800');g.fillStyle=l;g.beginPath();g.moveTo(0,0);g.arc(0,0,1300,a-k,a+k);g.fill()}g.restore();
 for(let i=0;i<8;i++)ridge(g,585+i*42,5+i*2.4,.011-i*.0009,t*(.7+i*.12)+i*2,['#2f5872','#294f6a','#244660','#1f3d56','#1a344b','#162c41','#122437','#0e1c2d'][i]);
 g.fillStyle='#0a1220';g.beginPath();g.moveTo(860,700);g.bezierCurveTo(960,590,1040,520,1180,510);g.bezierCurveTo(1380,510,1500,560,1610,540);g.lineTo(1610,900);g.lineTo(920,900);g.fill();
 g.fillStyle='#e9e2d4';g.beginPath();g.moveTo(1148,300);g.lineTo(1206,300);g.lineTo(1224,516);g.lineTo(1130,516);g.fill();g.fillStyle='#b9403c';g.beginPath();g.moveTo(1143,350);g.lineTo(1210,350);g.lineTo(1215,410);g.lineTo(1139,410);g.fill();g.fillStyle='#8f9099';g.beginPath();g.moveTo(1185,300);g.lineTo(1206,300);g.lineTo(1224,516);g.lineTo(1190,516);g.globalAlpha=.45;g.fill();g.globalAlpha=1;
 g.fillStyle='#fff3c0';g.fillRect(1154,248,46,42);g.fillStyle='#1a1f2c';g.fillRect(1140,290,74,12);g.beginPath();g.moveTo(1146,250);g.lineTo(1177,216);g.lineTo(1208,250);g.fill();glow(g,1177,268,170,'#fff0b899')},
home(g,t){g.fillStyle=lin(g,0,620,'#39527e','#a98fae','#f5bda0');g.fillRect(0,0,1600,900);ridge(g,470,60,.0042,2,'#8c83a6');ridge(g,560,36,.006,5,'#6a6a93');
 const tree=(x,y,s,c)=>{g.fillStyle=c;for(let i=0;i<4;i++){g.beginPath();g.moveTo(x,y-s*(1-i*.17));g.lineTo(x-s*(.15+i*.06),y-s*(.62-i*.2));g.lineTo(x+s*(.15+i*.06),y-s*(.62-i*.2));g.fill()}};
 for(let i=0;i<22;i++)tree(i*78+rnd(i)*40,652,120+rnd(i+4)*90,'#434a72');ridge(g,655,18,.003,1,'#d9d3e4');for(const[x,s]of[[150,330],[330,260],[1370,300],[1520,390]])tree(x,760,s,'#262c4b');
 ridge(g,735,26,.0028,4,'#f1ebf3');glow(g,830,650,360,'#ffc87066');
 g.fillStyle='#5b3440';g.fillRect(690,570,280,180);g.fillStyle='#432633';g.fillRect(890,570,80,180);g.fillStyle='#fbf6fa';g.beginPath();g.moveTo(660,580);g.lineTo(830,450);g.lineTo(1000,580);g.lineTo(975,592);g.lineTo(830,482);g.lineTo(685,592);g.fill();g.fillStyle='#5b3440';g.beginPath();g.moveTo(690,588);g.lineTo(830,482);g.lineTo(970,588);g.fill();
 g.fillStyle='#ffd98a';g.fillRect(724,622,56,56);g.fillRect(800,622,56,56);g.fillStyle='#5b3440';g.fillRect(750,622,4,56);g.fillRect(826,622,4,56);g.fillStyle='#2c1822';g.fillRect(896,640,46,110);
 for(let i=0;i<7;i++){const k=(t*.25+i/7)%1;g.fillStyle=`rgba(255,246,246,${.5*(1-k)})`;g.beginPath();g.arc(915+Math.sin(k*5+i)*18+k*60,455-k*190,14+k*34,0,7);g.fill()}g.fillStyle='#432633';g.fillRect(900,452,30,70);
 g.fillStyle='#fff';for(let i=0;i<90;i++){const y=(rnd(i)*900+t*(40+rnd(i+5)*70))%900;g.globalAlpha=.75;g.beginPath();g.arc(rnd(i+31)*1600+Math.sin(t+i)*20,y,2+rnd(i+8)*4,0,7);g.fill()}g.globalAlpha=1}
}})();
