/* Saving to the account. Each project is one document only its owner can read (see firestore.rules).
   Every device remembers the version it last saw, so two devices can't silently overwrite each other: if both changed, both are kept. */
window.Cloud=(()=>{
const ROOT='https://firestore.googleapis.com/v1/',DOCS=()=>`projects/${Account.project()}/databases/(default)/documents`,B=()=>ROOT+DOCS()+`/users/${Account.uid()}/`,on=()=>!!(Account.project()&&Account.uid());
const sum=s=>{let a=0xdeadbeef,b=0x41c6ce57;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}return(a>>>0).toString(36)+(b>>>0).toString(36)+s.length};
const raw=id=>Room.get('exo-p-'+id),mine=p=>!p.own||p.own==Account.uid(),show=t=>{const e=$('saved');e.textContent=t;e.classList.toggle('busy',/^Saving|Offline|again|full/.test(t));e.title='Everything saves by itself. Click for earlier versions.'};
const pick=j=>JSON.stringify([j.name,j.aspect,j.clips,j.titles,j.audio,j.over]),demo=pick(sample()),idle=s=>{try{const j=JSON.parse(s);return!j.clips.length&&!j.titles.length&&!j.audio.length||pick(j)==demo}catch(e){return true}};
let running=null,again=false,clash=false,timer=0,last=0;
async function api(path,o={}){const r=await fetch(path[0]==':'?ROOT+DOCS()+path:B()+path,{...o,headers:{authorization:'Bearer '+await Account.token(),...(o.body?{'content-type':'application/json'}:{})}}),j=await r.json().catch(()=>({}));if(r.ok)return j;throw Object.assign(Error(j.error&&j.error.message||'save'),{code:r.status,clash:r.status==409||r.status==412||j.error&&j.error.status=='FAILED_PRECONDITION'})}
/* a write names the version it replaces, and is refused if someone else got there first */
const put=async(path,fields,rev)=>(await api(':commit',{method:'POST',body:JSON.stringify({writes:[{update:{name:`${DOCS()}/users/${Account.uid()}/${path}`,fields},currentDocument:rev?{updateTime:rev}:{exists:false}}]})})).writeResults[0];
const gone=e=>{if(e.code!=404)throw e;return null};
async function list(){const out=new Map;let page='';do{const j=await api('projects?pageSize=100&mask.fieldPaths=name'+(page?'&pageToken='+encodeURIComponent(page):''));for(const d of j.documents||[])out.set(d.name.split('/').pop(),d.updateTime);page=j.nextPageToken||''}while(page);return out}
const note=()=>keep('exo-projects',shelf);
async function push(p,data,rev){if(new Blob([data]).size>9e5)throw Object.assign(Error('big'),{big:p.name});const d=await put('projects/'+p.id,{name:{stringValue:String(p.name||'Project').slice(0,100)},at:{integerValue:String(Math.round(p.at||Date.now()))},data:{stringValue:data}},rev);p.rev=d.updateTime;p.sum=sum(data);p.own=Account.uid();note()}
async function pull(id,p){const d=await api('projects/'+encodeURIComponent(id)),c=clean(JSON.parse(d.fields.data.stringValue));if(!c)return;const data=JSON.stringify(c.s);if(!p){p={id};shelf.list.push(p)}if(!keep('exo-p-'+id,c.s)){shelf.list=shelf.list.filter(x=>x!=p||x.rev);throw Error('full')}Object.assign(p,{name:c.s.name,at:+d.fields.at.integerValue||Date.now(),len:total(c.s),rev:d.updateTime,own:Account.uid()});
 if(shelf.now==id){show0(c.s);toast('Updated with your changes from another device')}p.sum=sum(raw(id)||data);note()}
/* favorites and text styles */
async function extras(){const k='exo-extras-'+Account.uid(),was=mem(k,{}),here=()=>JSON.stringify({favs:[...favs].sort(),text:mine1()}),d=await api('settings/main').catch(gone);let h=here();const use=(f,t)=>{favs=new Set(f);keep('exo-favs',f);window.setText(t);library()};
 if(d&&d.updateTime!=was.rev){let j={};try{j=JSON.parse(d.fields.data.stringValue)}catch(e){}const f=(Array.isArray(j.favs)?j.favs:[]).filter(x=>typeof x=='string'&&/^[\w:-]{1,60}$/.test(x)),t=(Array.isArray(j.text)?j.text:[]).filter(x=>x&&typeof x.n=='string'&&x.o&&typeof x.o=='object').map(x=>({n:x.n.slice(0,40),o:Object.fromEntries(Object.entries(x.o).filter(([q,v])=>/^[a-z]\w{0,15}$/i.test(q)&&(typeof v=='number'&&isFinite(v)||typeof v=='boolean'||typeof v=='string'&&/^[#\w .:-]{0,60}$/.test(v))))}));
  if(was.rev&&sum(h)==was.sum)use(f,t);else{const seen=new Set(t.map(x=>JSON.stringify(x)));use([...new Set([...f,...favs])],[...t,...mine1().filter(x=>!seen.has(JSON.stringify(x)))].slice(0,24))}h=here();if(h==JSON.stringify({favs:[...f].sort(),text:t}))return keep(k,{rev:d.updateTime,sum:sum(h)})}
 else if(d?sum(h)==was.sum:h=='{"favs":[],"text":[]}')return;
 const r=await put('settings/main',{data:{stringValue:h}},d&&d.updateTime);keep(k,{rev:r.updateTime,sum:sum(h)})}
async function round(){const uid=Account.uid(),same=()=>{if(Account.uid()!=uid)throw Error('changed')};
 const away=(shelf.gone||[]).filter(g=>g.own==uid);for(const g of away){await api('projects/'+g.id,{method:'DELETE'}).catch(gone);shelf.gone=shelf.gone.filter(x=>x!=g);note()}
 const far=await list();same();let big='';
 for(const p of[...shelf.list]){if(!mine(p)||!shelf.list.includes(p))continue;let data=raw(p.id);if(!data)continue;
  /* 'p1' and anything else first made before accounts gets an id of its own */
  if(!p.rev){if(idle(data))continue;if(p.id=='p1'||far.has(p.id)){const id=newId();if(!keep('exo-p-'+id,JSON.parse(data)))continue;Room.drop('exo-p-'+p.id);if(shelf.now==p.id)shelf.now=id;p.id=id;note()}}
  const rev=far.get(p.id),changed=sum(data)!=p.sum;far.delete(p.id);
  try{if(!p.rev||!rev&&changed)await push(p,data);
   else if(!rev){/* deleted on another device */const open=shelf.now==p.id;if(open&&P)continue;shelf.list=shelf.list.filter(x=>x!=p);if(open){const q=shelf.list.find(mine);if(q){shelf.now=q.id;show0((clean(mem('exo-p-'+q.id,null))||{s:blank()}).s)}else{shelf.now=newId();shelf.list.unshift({id:shelf.now});show0(blank())}toast('That project was deleted on another device')}Room.drop('exo-p-'+p.id);note()}
   else if(rev==p.rev){if(changed)await push(p,data,rev)}
   else if(!changed){if(!(shelf.now==p.id&&P))await pull(p.id,p)}
   else{/* changed here and somewhere else: keep both */if(shelf.now==p.id&&P)continue;const id=newId(),open=shelf.now==p.id,j=JSON.parse(data);j.name=(p.name||'Project').slice(0,60)+' (this device)';if(!keep('exo-p-'+id,j))throw Error('full');const q={id,name:j.name,at:p.at,len:p.len,own:uid};shelf.list.splice(shelf.list.indexOf(p),0,q);if(open){shelf.now=id;S.name=j.name;$('proj').value=S.name;localStorage.setItem('exo-project',JSON.stringify(S));toast('This project also changed on another device, so both versions are kept')}note();await push(q,raw(id));await pull(p.id,p)}
  }catch(e){if(e.big){big=e.big;continue}if(e.clash){again=clash=true;continue}throw e}same()}
 const hold=new Set((shelf.gone||[]).map(g=>g.id));for(const id of far.keys())if(!hold.has(id)&&/^[\w-]{1,60}$/.test(id)&&!shelf.list.some(p=>p.id==id)){await pull(id);same()}
 await extras().catch(e=>{if(e.clash)again=clash=true;else throw e});show(big?'Too big for your account, saved here':'Saved to your account')}
function sync(){if(!on()||booting)return Promise.resolve();if(running){again=true;return running}clearTimeout(timer);last=Date.now();show('Saving');let tries=0;
 running=(async()=>{await Room.ready;do{again=clash=false;await round()}while(again&&++tries<4);if(clash)throw Error('clash')})().catch(e=>{show(e.message=='full'?'This device\'s storage is full':navigator.onLine===false||e instanceof TypeError?'Offline, saved here':'Saved here, will try again');if(on()&&e.message!='full')timer=setTimeout(sync,60000)}).finally(()=>{running=null});return running}
/* wait for a quiet moment rather than saving every drag */
function touch(){if(!on())return show(booting?'':'Saved');const now=shelf.list.find(p=>p.id==shelf.now);if(now&&!now.own){now.own=Account.uid();note()}if(running){again=true;return}show('Saving');clearTimeout(timer);timer=setTimeout(sync,4000)}
/* on a shared computer, people only see their own projects */
function enter(){if(booting)return setTimeout(enter,300);if(!Account.uid())return;if(on())for(const p of shelf.list)p.own=p.own||Account.uid();note();const p=shelf.list.find(p=>p.id==shelf.now);if(p&&!mine(p)){const q=shelf.list.find(mine);if(P)act('drop');stow();if(q){shelf.now=q.id;show0((clean(mem('exo-p-'+q.id,null))||{s:sample()}).s)}else{shelf.now=newId();shelf.list.unshift({id:shelf.now});show0(sample())}}sync();member()}
addEventListener('online',sync);document.addEventListener('visibilitychange',()=>{if(document.hidden?timer:Date.now()-last>20000)sync()});
/* One Discord account, one Exo account. The first to link it keeps it: the database refuses anyone else. */
const LK=()=>'exo-claim-'+Account.uid();
function holds(id){return!Account.on()||!Account.project()||!!id&&!!Account.uid()&&mem(LK(),{}).id==id}
async function claim(id,user){if(!on())return'offline';const name=`${DOCS()}/discord/${id}`;try{await api(':commit',{method:'POST',body:JSON.stringify({writes:[{update:{name,fields:{uid:{stringValue:Account.uid()},user:{stringValue:String(user||'').slice(0,40)}}}}]})})}catch(e){return e.code==403?'taken':'offline'}const old=mem(LK(),{}).id;keep(LK(),{id,user});if(old&&old!=id)await free(old).catch(()=>{});return''}
const free=id=>api(':commit',{method:'POST',body:JSON.stringify({writes:[{delete:`${DOCS()}/discord/${id}`}]})});
/* A short code that lets a friend find this computer. It holds only the connection details, and it's deleted once used. */
const CH='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',RM=c=>`${DOCS()}/rooms/${c}`,seen1=async c=>{const r=await fetch(ROOT+RM(c),{headers:{authorization:'Bearer '+await Account.token()}});if(!r.ok)throw Error('room');return r.json()},room={
 async make(offer){const c=[...crypto.getRandomValues(new Uint8Array(8))].map(b=>CH[b%32]).join('');await api(':commit',{method:'POST',body:JSON.stringify({writes:[{update:{name:RM(c),fields:{uid:{stringValue:Account.uid()},offer:{stringValue:offer},at:{integerValue:String(Date.now())}}},currentDocument:{exists:false}}]})});return c},
 async read(c){return(await seen1(c)).fields.offer.stringValue},
 async answer(c,a){await api(':commit',{method:'POST',body:JSON.stringify({writes:[{update:{name:RM(c),fields:{answer:{stringValue:a}}},updateMask:{fieldPaths:['answer']},currentDocument:{exists:true}}]})})},
 async answered(c){const f=(await seen1(c)).fields;return f.answer&&f.answer.stringValue},
 drop:c=>api(':commit',{method:'POST',body:JSON.stringify({writes:[{delete:RM(c)}]})})};
return{on,mine,room,sync,touch,enter,holds,claim,discord:()=>mem(LK(),{}).user||'',drop(id){const p=shelf.list.find(p=>p.id==id);if(p&&p.rev&&p.own)(shelf.gone=shelf.gone||[]).push({id,own:p.own});setTimeout(touch)},
 async wipe(){if(!on())return;if(running)await running;clearTimeout(timer);for(const id of(await list()).keys())await api('projects/'+id,{method:'DELETE'}).catch(gone);await api('settings/main',{method:'DELETE'}).catch(gone);{const q=await api(':runQuery',{method:'POST',body:JSON.stringify({structuredQuery:{from:[{collectionId:'discord'}],where:{fieldFilter:{field:{fieldPath:'uid'},op:'EQUAL',value:{stringValue:Account.uid()}}}}})});for(const x of q)if(x.document)await free(x.document.name.split('/').pop());localStorage.removeItem(LK())}for(const p of shelf.list)if(p.own==Account.uid()){delete p.own;delete p.rev;delete p.sum}note()}}})();
