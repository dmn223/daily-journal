'use strict';
const $=s=>document.querySelector(s);
const defaults=[
 {id:'mood',text:'Cum te-ai simțit astăzi?',type:'scale',active:true,low:'Foarte rău',high:'Foarte bine'},
 {id:'happy',text:'Cât de fericită ai fost?',type:'scale',active:true,low:'Deloc',high:'Foarte fericită'},
 {id:'cry',text:'Ai plâns astăzi?',type:'bool',active:true},
 {id:'stress',text:'Cât de stresată ai fost?',type:'scale',active:true,low:'Deloc',high:'Foarte stresată'},
 {id:'sleep',text:'Cât de bine ai dormit?',type:'scale',active:true,low:'Foarte rău',high:'Foarte bine'},
 {id:'energy',text:'Câtă energie ai avut?',type:'scale',active:true,low:'Foarte puțină',high:'Foarte multă'},
 {id:'loved',text:'Cât de iubită te-ai simțit?',type:'scale',active:true,low:'Deloc',high:'Foarte iubită'},
 {id:'laugh',text:'Ai râs astăzi?',type:'bool',active:true},
 {id:'people',text:'Ai petrecut timp cu persoane dragi?',type:'bool',active:true},
 {id:'best',text:'Care a fost cel mai frumos moment al zilei?',type:'text',active:true},
 {id:'calm',text:'Cât de liniștită te-ai simțit?',type:'scale',active:true,low:'Deloc',high:'Foarte liniștită'},
 {id:'sad',text:'Cât de tristă ai fost?',type:'scale',active:true,low:'Deloc',high:'Foarte tristă'},
 {id:'anxious',text:'Cât de neliniștită te-ai simțit?',type:'scale',active:true,low:'Deloc',high:'Foarte neliniștită'},
 {id:'confidence',text:'Câtă încredere ai avut în tine?',type:'scale',active:true,low:'Foarte puțină',high:'Foarte multă'},
 {id:'satisfaction',text:'Cât de mulțumită ai fost de ziua ta?',type:'scale',active:true,low:'Deloc',high:'Foarte mulțumită'},
 {id:'support',text:'Te-ai simțit înțeleasă și sprijinită?',type:'bool',active:true},
 {id:'lonely',text:'Te-ai simțit singură astăzi?',type:'bool',active:true},
 {id:'selftime',text:'Ai avut timp doar pentru tine?',type:'bool',active:true},
 {id:'activity',text:'Ai făcut o plimbare sau altă activitate care ți-a plăcut?',type:'bool',active:true},
 {id:'close',text:'Cât de apropiată te-ai simțit de persoana iubită?',type:'scale',active:true,low:'Deloc',high:'Foarte apropiată'},
 {id:'difficult',text:'A fost ceva care te-a întristat sau te-a deranjat astăzi?',type:'text',active:true},
 {id:'gratitude',text:'Pentru ce ești recunoscătoare astăzi?',type:'text',active:true}
];
// The calculated score deliberately excludes the personal mood rating.
const DEFAULT_WEIGHTS={happy:5,satisfaction:5,stress:4,sad:4,anxious:3,calm:3,loved:3,confidence:3,sleep:2,energy:2,close:2};
const NEGATIVE_IDS=new Set(['stress','sad','anxious']);
const WEIGHTED_ID=':weighted',BOTH_ID=':both';
function scoring(q){
 return {weight:Number.isInteger(q.weight)&&q.weight>=0&&q.weight<=5?q.weight:(Object.hasOwn(DEFAULT_WEIGHTS,q.id)?DEFAULT_WEIGHTS[q.id]:1),reverse:typeof q.reverse==='boolean'?q.reverse:NEGATIVE_IDS.has(q.id)};
}
function withScoring(q){return q.type==='scale'&&q.id!=='mood'?{...q,...scoring(q)}:{...q};}
const fresh=()=>({version:4,questions:defaults.map(withScoring),entries:{}});
let data=fresh(),db,route='today',draft=null,dirty=false,month=new Date(),period='7',customFrom='',customTo='',chartQuestion=BOTH_ID,toastTimer;
let memoryPeriod='all',memoryQuestion='all',memoryFrom='',memoryTo='';
const LOCAL_BACKUP_LIMIT=14;
let localBackups={days:[],previous:null},backupIssue='',storagePersistent=null,preparedFile=null,pendingEncrypted=null,externalConfirmed=null,recoveryOnly=false;

const fmt=(date,opts)=>new Intl.DateTimeFormat('ro-RO',opts).format(date);
const dateKey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const parseDate=k=>new Date(k+'T12:00:00');
const today=()=>dateKey(new Date());
const validDate=k=>typeof k==='string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && !Number.isNaN(parseDate(k).getTime()) && dateKey(parseDate(k))===k;
function addDays(date,n){const d=new Date(date);d.setDate(d.getDate()+n);return d;}
const niceDate=k=>fmt(parseDate(k),{weekday:'long',day:'numeric',month:'long',year:'numeric'});
const shortDate=k=>fmt(parseDate(k),{day:'numeric',month:'short'});
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ico={
today:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 15h2m4 0h2m-8 3h2"/>',
stats:'<path d="M3 3v18h18M7 16l4-5 4 3 6-7"/>',
settings:'<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.4-2.4 2.4-1.4-1.4-.1-.1a7 7 0 0 1-2 .8V20h-3.5v-1.8a7 7 0 0 1-2-.8l-1.4 1.5-2.4-2.4 1.5-1.4a7 7 0 0 1-.8-2H4.6V9.6h1.8a7 7 0 0 1 .8-2L5.7 6.2l2.4-2.4 1.4 1.5a7 7 0 0 1 2-.8V2.7H15v1.8a7 7 0 0 1 2 .8l1.4-1.5 2.4 2.4-1.5 1.4a7 7 0 0 1 .8 2h1.8v3.5h-1.8a7 7 0 0 1-.7 1.9z"/>',
memories:'<path d="M4 19V5a2 2 0 0 1 2-2h13v17H6a2 2 0 0 1-2-2m0 0a2 2 0 0 1 2-2h13M10 7c1-1 2.5 0 2.5 1 0-1 1.5-2 2.5-1 1.5 1.5-2.5 4-2.5 4S8.5 8.5 10 7z"/>',
heart:'<path d="M20.8 8.6c0 4.1-8.8 9.6-8.8 9.6s-8.8-5.5-8.8-9.6c0-5.1 6.3-6.1 8.8-1.9 2.5-4.2 8.8-3.2 8.8 1.9z"/>',
smile:'<circle cx="12" cy="12" r="9"/><path d="M8 14c2 3 6 3 8 0M9 9h.01M15 9h.01"/>',
left:'<path d="m15 6-6 6 6 6"/>',right:'<path d="m9 6 6 6-6 6"/>',
edit:'<path d="m4 17 12-12 3 3L7 20H4zM14 7l3 3"/>',
check:'<path d="m5 12 4 4L19 6"/>',
download:'<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>'
};
const icon=name=>'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">'+(ico[name]||'')+'</svg>';
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open('patri-journal',1);req.onupgradeneeded=()=>req.result.createObjectStore('state');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
function readKey(key){return new Promise((resolve,reject)=>{const req=db.transaction('state').objectStore('state').get(key);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
function writeKey(key,value){return new Promise((resolve,reject)=>{const tx=db.transaction('state','readwrite');tx.objectStore('state').put(value,key);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}
function readDB(){return readKey('journal');}
function writeDB(value){return writeKey('journal',value);}
function nextLocalBackups(current,value,date=today(),savedAt=new Date().toISOString()){
 const days=[...(Array.isArray(current?.days)?current.days:[]).filter(s=>s&&s.date!==date),{date,savedAt,journal:structuredClone(value)}].sort((a,b)=>a.date.localeCompare(b.date)).slice(-LOCAL_BACKUP_LIMIT);
 return {days,previous:current?.previous||null};
}
async function recordDailyBackup(value,force=false){
 if(!force&&localBackups.days.some(s=>s.date===today()))return true;
 try{const next=nextLocalBackups(localBackups,value);await writeKey('local-backups',next);localBackups=next;backupIssue='';return true;}
 catch(e){backupIssue='Copia locală nu a putut fi creată. Exportă un fișier criptat cât mai repede.';console.warn('Local backup failed',e);return false;}
}
async function protectBeforeChange(){
 if(recoveryOnly||!Object.keys(data.entries).length)return;
 const next={...localBackups,previous:{date:today(),savedAt:new Date().toISOString(),journal:structuredClone(data)}};
 await writeKey('local-backups',next);localBackups=next;
}
async function commit(next){
 await writeDB(next);data=next;preparedFile=null;recoveryOnly=false;
 if(externalConfirmed){externalConfirmed={...externalConfirmed,current:false};try{await writeKey('external-confirmed',externalConfirmed);}catch{}}

 await recordDailyBackup(next,true);
}
async function loadBackupState(){
 try{
  const saved=await readKey('local-backups');
  if(saved&&Array.isArray(saved.days)){
   localBackups={days:saved.days.filter(s=>s&&validDate(s.date)&&typeof s.savedAt==='string'&&s.journal).slice(-LOCAL_BACKUP_LIMIT),previous:saved.previous?.journal?saved.previous:null};
  }
  const confirmed=await readKey('external-confirmed');if(confirmed&&typeof confirmed.savedAt==='string')externalConfirmed=confirmed;
 }catch(e){backupIssue='Copiile locale nu au putut fi citite.';}
 try{if(navigator.storage?.persisted)storagePersistent=await navigator.storage.persisted();}catch{}
}
function backupDue(){return Object.keys(data.entries).length>0&&(!externalConfirmed||externalConfirmed.date!==today()||!externalConfirmed.current);}
async function restoreJournal(raw){
 const imported=validateBackup(raw);
 if(!confirm('Restaurarea înlocuiește întrebările, ponderile și jurnalul actual. Continuăm?'))return false;
 await protectBeforeChange();await commit(imported);pendingEncrypted=null;route='settings';render();notify('Backup restaurat.');return true;
}

function notify(msg){const el=$('#toast');el.textContent=msg;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,3500);}
function rangeEntries(from,to){return Object.entries(data.entries).filter(([k])=>k>=from&&k<=to).sort(([a],[b])=>a.localeCompare(b));}
function avg(vals){return vals.length?(vals.reduce((s,n)=>s+n,0)/vals.length):null;}
function numberText(n){return n===null?'—':n.toLocaleString('ro-RO',{minimumFractionDigits:1,maximumFractionDigits:1});}
function weightedDetails(answers,questions=data.questions){
 let sum=0,weightSum=0,count=0;
 for(const q of questions){
  if(q.type!=='scale'||q.id==='mood')continue;
  const v=answers[q.id],{weight,reverse}=scoring(q);
  if(!validScore(v)||weight===0)continue;
  const tenths=Math.round(v*10);
  sum+=(reverse?110-tenths:tenths)*weight;weightSum+=weight;count++;
 }
 return {value:weightSum?Math.round(sum/weightSum)/10:null,count,weightSum};
}
function weightedScore(answers,questions=data.questions){return weightedDetails(answers,questions).value;}
function scores(entries,id){return entries.map(([k,e])=>({date:k,value:id===WEIGHTED_ID?weightedScore(e.answers):e.answers[id]})).filter(x=>Number.isFinite(x.value));}
function scoreDisplay(v){return validScore(v)?numberText(v):'—';}
function pairScores(answers){
 const automatic=weightedDetails(answers);
 return '<div class="score-pair"><div><span>Nota ta</span><strong class="own-score">'+scoreDisplay(answers.mood)+' <small>/10</small></strong></div><div><span>Nota calculată</span><strong class="calc-score">'+scoreDisplay(automatic.value)+' <small>/10</small></strong><small class="muted">'+(automatic.count?automatic.count+' răspunsuri luate în calcul':'Fără punctaje suficiente')+'</small></div></div>';
}
function updateDraftScores(){const target=$('#draft-scores');if(route==='entry'&&draft&&target)target.innerHTML=pairScores(draft.answers);}
function scoreLegend(){return '<div class="score-legend"><span><i class="legend-dot"></i>Nota ta</span><span class="calc-score"><i class="legend-dot calc-dot"></i>Nota calculată</span></div>';}
function validScore(v){return typeof v==='number'&&Number.isFinite(v)&&v>=1&&v<=10&&Math.abs(v*10-Math.round(v*10))<1e-8;}
function moodColor(v){return ['#744267','#81476f','#8e4e76','#a45a84','#b66691','#ca75a4','#d989b4','#ed9bc6','#f4acd0','#f7c2dc'][Math.round(v)-1]||'#352438';}
function dayCircle(k){const e=data.entries[k],v=e?.answers?.mood;return '<span class="day-circle '+(e?'filled':'')+'"'+(Number.isFinite(v)?' style="background:'+moodColor(v)+';color:#251622"':'')+'>'+(e?(Number.isFinite(v)?numberText(v):'✓'):'·')+'</span>';}
function nav(){const tabs=[['today','Astăzi'],['calendar','Calendar'],['stats','Statistici'],['memories','Amintiri'],['settings','Setări']];const html=tabs.map(([id,label])=>'<button '+(recoveryOnly&&id!=='settings'?'disabled ':'')+'class="nav-button '+((route===id||(route==='entry'&&id==='today'))?'active':'')+'" data-nav="'+id+'" '+((route===id||(route==='entry'&&id==='today'))?'aria-current="page"':'')+'>'+icon(id)+'<span>'+label+'</span></button>').join('');$('#desktop-nav').innerHTML=html;$('#mobile-nav').innerHTML=html;}
function head(title,subtitle='',extra=''){return '<div class="page-head"><div><h1>'+title+'</h1>'+(subtitle?'<p class="muted">'+subtitle+'</p>':'')+'</div>'+extra+'</div>';}
function button(label,attrs='',cls=''){return '<button class="btn '+cls+'" '+attrs+'>'+label+'</button>';}
function metric(symbol,label,value,suffix=''){return '<div class="metric">'+icon(symbol)+'<div class="metric-label">'+label+'</div><div class="metric-value">'+value+(suffix?' <small>'+suffix+'</small>':'')+'</div></div>';}
function chart(points,from,to,second=null,firstColor='#f4a1c8'){
 const compare=second!==null,series=compare?[{points,color:'#f4a1c8',label:'Nota ta'},{points:second,color:'#b9a2ff',label:'Nota calculată'}]:[{points,color:firstColor,label:'Punctaj'}];
 if(!series.some(s=>s.points.length))return '<div class="empty">Graficul va apărea după primul răspuns.</div>'+(compare?scoreLegend():'');
 const start=parseDate(from).getTime(),end=parseDate(to).getTime(),w=420,h=160,x0=27,x1=411,y0=124,y1=9;
 const xy=p=>[end===start?(x0+x1)/2:x0+(parseDate(p.date).getTime()-start)/(end-start)*(x1-x0),y0-(p.value-1)/9*(y0-y1)];
 let svg='<svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="Evoluție în timp a punctajelor de la 1 la 10">';
 for(const v of [1,4,7,10]){let y=y0-(v-1)/9*(y0-y1);svg+='<line class="chart-grid" x1="'+x0+'" x2="'+x1+'" y1="'+y+'" y2="'+y+'"/><text class="chart-label" x="0" y="'+(y+4)+'">'+v+'</text>';}
 for(const item of series){const coords=item.points.map(xy);
  if(coords.length>1){let path=coords.map(([x,y])=>x+','+y).join(' ');if(!compare)svg+='<polygon points="'+coords[0][0]+','+y0+' '+path+' '+coords.at(-1)[0]+','+y0+'" fill="'+item.color+'" opacity=".11"/>';
   svg+='<polyline points="'+path+'" stroke="'+item.color+'" fill="none" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round" '+(compare&&item.label==='Nota calculată'?'stroke-dasharray="6 4"':'')+'/>';}
  for(let i=0;i<coords.length;i++){const [x,y]=coords[i];svg+='<circle cx="'+x+'" cy="'+y+'" r="'+(coords.length>65?1.8:3.3)+'" fill="'+item.color+'"><title>'+esc(item.label+' · '+shortDate(item.points[i].date)+': '+numberText(item.points[i].value)+'/10')+'</title></circle>';}
 }
 svg+='<text class="chart-label" x="'+x0+'" y="151">'+esc(shortDate(from))+'</text>'+(to!==from?'<text class="chart-label" text-anchor="end" x="'+x1+'" y="151">'+esc(shortDate(to))+'</text>':'')+'</svg>';
 return '<div class="chart-wrap">'+svg+'</div>'+(compare?scoreLegend():'');
}
function entriesList(entries,empty='Nu ai completat încă nicio zi.'){
 if(!entries.length)return '<div class="empty">'+empty+'</div>';
 return '<div class="entry-list">'+entries.slice().reverse().map(([k,e])=>'<button class="entry-row" data-date="'+k+'"><span class="date-tile">'+parseDate(k).getDate()+'</span><span><strong>'+esc(cap(fmt(parseDate(k),{weekday:'long',day:'numeric',month:'long'})))+'</strong><small>'+Object.keys(e.answers).length+' răspunsuri'+(e.notes?' · notiță':'')+'</small></span><span class="right entry-scores"><span class="own-score">P '+scoreDisplay(e.answers.mood)+'</span><span class="calc-score">C '+scoreDisplay(weightedScore(e.answers))+'</span></span>'+icon('right')+'</button>').join('')+'</div>';
}
function dashboard(){
 const now=today(),exists=!!data.entries[now],from=dateKey(addDays(new Date(),-6)),entries=rangeEntries(from,now);
 const monday=addDays(new Date(),-((new Date().getDay()+6)%7)),recent=Object.entries(data.entries).sort(([a],[b])=>a.localeCompare(b)).slice(-3);
 let week=['L','Ma','Mi','J','V','S','D'].map((l,i)=>{const k=dateKey(addDays(monday,i));return '<button class="day-btn" data-date="'+k+'" '+(k===now?'aria-current="date"':'')+' '+(k>now?'disabled':'')+'><span>'+l+'</span>'+dayCircle(k)+'<span class="week-calc calc-score">'+(data.entries[k]?scoreDisplay(weightedScore(data.entries[k].answers)):'·')+'</span></button>';}).join('');
 return head('Bună, Patri ♡','Cum te simți astăzi?','<span class="heart-outline">'+icon('heart')+'</span>')+
 '<div class="dashboard-grid"><div class="stack"><section class="card hero"><div class="big-heart">♡</div><div class="eyebrow">'+(exists?'JURNAL COMPLETAT':'JURNALUL DE ASTĂZI')+'</div><h2>'+(exists?'Ți-ai luat timp pentru tine.':'Cum a fost ziua ta?')+'</h2><p>'+(exists?'Răspunsurile tale sunt salvate. Le poți modifica oricând.':'Un moment doar pentru tine, fără grabă și fără judecată.')+'</p>'+(exists?pairScores(data.entries[now].answers):'')+button((exists?icon('edit')+' Editează ziua':'Începe jurnalul'), 'data-date="'+now+'"','full')+'</section>'+
 '<section class="card"><div class="section-title"><h2>Săptămâna ta</h2><button data-nav="calendar">Calendar '+icon('right')+'</button></div><div class="week">'+week+'</div><p class="footnote">Cercul roz indică nota ta; punctajul mov de sub el este nota calculată.</p></section>'+
 '<section class="card"><div class="section-title"><h2>Evoluția stării tale</h2><span class="muted small">7 zile</span></div>'+chart(scores(entries,'mood'),from,now,scores(entries,WEIGHTED_ID))+'</section></div>'+
 '<div class="stack"><div class="metrics">'+metric('smile','Nota ta medie',numberText(avg(scores(entries,'mood').map(x=>x.value))),'/10')+metric('stats','Nota calculată medie',numberText(avg(scores(entries,WEIGHTED_ID).map(x=>x.value))),'/10')+metric('calendar','Zile completate',entries.length,'/7')+metric('heart','Fericire medie',numberText(avg(scores(entries,'happy').map(x=>x.value))),'/10')+'</div>'+
 '<section class="card"><div class="section-title"><h2>Ultimele zile</h2></div>'+entriesList(recent)+'</section>'+(backupDue()?'<section class="card backup-reminder"><h3>Protejează-ți amintirile</h3><p class="muted small">Jurnalul este salvat local. Păstrează și o copie criptată în iCloud Drive.</p>'+button('Mergi la backup','data-nav="settings"','ghost small-btn')+'</section>':'')+'</div></div>';
}
function renderCalendar(){
 let year=month.getFullYear(),m=month.getMonth(),first=new Date(year,m,1),offset=(first.getDay()+6)%7,last=new Date(year,m+1,0).getDate(),days='';
 for(let i=0;i<offset;i++)days+='<span></span>';
 for(let d=1;d<=last;d++){const k=dateKey(new Date(year,m,d)),entry=data.entries[k],v=entry?.answers?.mood,calc=entry?weightedScore(entry.answers):null;days+='<button class="calendar-day '+(entry?'recorded ':'')+(k===today()?'today':'')+'" data-date="'+k+'" '+(k>today()?'disabled':'')+' aria-label="'+esc(niceDate(k)+(entry?', nota ta '+scoreDisplay(v)+', nota calculată '+scoreDisplay(calc):''))+'">'+d+(entry?'<span class="cal-score own-score">P '+scoreDisplay(v)+'</span><span class="cal-score calc-score">C '+scoreDisplay(calc)+'</span>':'<small>·</small>')+'</button>';}
 const current=new Date(),canNext=year<current.getFullYear()||(year===current.getFullYear()&&m<current.getMonth());
 return head('Calendar','Fiecare zi are povestea ei.')+'<div class="stack"><section class="card"><div class="calendar-head"><button class="arrow" data-month="-1" aria-label="Luna anterioară">'+icon('left')+'</button><h2>'+esc(cap(fmt(first,{month:'long',year:'numeric'})))+'</h2><button class="arrow" data-month="1" aria-label="Luna următoare" '+(canNext?'':'disabled')+'>'+icon('right')+'</button></div><div class="calendar">'+['Lu','Ma','Mi','Jo','Vi','Sâ','Du'].map(x=>'<div class="weekday">'+x+'</div>').join('')+days+'</div><div class="calendar-legend"><span><i class="legend-dot"></i>Zi completată</span><span><i class="legend-dot empty-dot"></i>Fără răspunsuri</span></div><p class="footnote">P = nota ta; C = nota calculată prin media ponderată.</p></section><section class="card"><div class="section-title"><h2>Înregistrări din această lună</h2></div>'+entriesList(rangeEntries(dateKey(first),dateKey(new Date(year,m,last))))+'</section></div>';
}
function openEntry(k){
 if(!validDate(k)||k>today())return;
 const prev=data.entries[k];draft={date:k,answers:{...(prev?.answers||{})},notes:prev?.notes||''};
 dirty=false;route='entry';render();window.scrollTo(0,0);
}
function questionHTML(q){
 const value=draft.answers[q.id];let body='';
 if(q.type==='scale'){body='<div class="range-controls"><button type="button" class="score-step" data-adjust="'+q.id+'" data-delta="-1" aria-label="Scade punctajul cu 0,1">−</button><input class="range" type="range" min="1" max="10" step="0.1" value="'+(Number.isFinite(value)?value:5)+'" data-answer="'+q.id+'" aria-label="'+esc(q.text)+'"><button type="button" class="score-step" data-adjust="'+q.id+'" data-delta="1" aria-label="Crește punctajul cu 0,1">+</button></div><div class="hint"><span>'+esc(q.low||'Minim')+'</span><span>'+esc(q.high||'Maxim')+'</span></div><button class="skip" data-clear="'+q.id+'">Șterge răspunsul</button>';}
 if(q.type==='bool'){body='<div class="choices">'+[[true,'Da'],[false,'Nu']].map(([v,label])=>'<button class="choice '+(value===v?'selected':'')+'" data-bool="'+q.id+'" data-value="'+v+'" aria-pressed="'+(value===v)+'">'+label+'</button>').join('')+'<button class="choice unanswered '+(value===undefined?'selected':'')+'" data-clear="'+q.id+'">Sar peste</button></div>';}
 if(q.type==='text'){body='<textarea class="field" rows="3" data-answer="'+q.id+'" maxlength="3000" placeholder="Scrie dacă ai chef…">'+esc(value||'')+'</textarea>';}
 return '<section class="question"><header><h3>'+esc(q.text)+'</h3>'+(q.type==='scale'?'<span class="score" id="score-'+q.id+'">'+(Number.isFinite(value)?numberText(value)+'/10':'—')+'</span>':'')+'</header>'+body+'</section>';
}
function renderEntry(){
 const qs=data.questions.filter(q=>q.active||Object.hasOwn(draft.answers,q.id)),existing=!!data.entries[draft.date];
 return head('Jurnalul tău',esc(cap(niceDate(draft.date))),button(icon('left')+' Înapoi','data-nav="today"','secondary small-btn'))+
 '<p class="muted small" style="margin-bottom:16px">Răspunde doar la ce îți dorești. Nu există răspunsuri greșite.</p><div class="stack"><section class="card"><h2>Notele zilei</h2><div id="draft-scores" aria-live="polite">'+pairScores(draft.answers)+'</div><p class="footnote">Nota ta vine din prima întrebare. Nota calculată este o medie ponderată a celorlalte punctaje completate.</p></section>'+qs.map(questionHTML).join('')+
 '<section class="question"><h3>Gânduri de azi</h3><textarea class="field" id="notes" rows="4" maxlength="10000" placeholder="Un gând, o amintire, orice…">'+esc(draft.notes)+'</textarea></section><div class="form-actions">'+button(icon('check')+' Salvează jurnalul','data-action="save"')+(existing?button('Șterge ziua','data-action="delete"','danger'):'')+'</div></div>';
}
function statsRange(){const end=today();if(period==='custom')return [customFrom||end,customTo||end];return [dateKey(addDays(new Date(),-(Number(period)-1))),end];}
function renderStats(){
 const [from,to]=statsRange(),correct=validDate(from)&&validDate(to)&&from<=to;
 const entries=correct?rangeEntries(from,to):[],scales=data.questions.filter(q=>q.type==='scale'&&(q.active||scores(entries,q.id).length)),selected=[BOTH_ID,WEIGHTED_ID,'mood',...scales.map(q=>q.id)].includes(chartQuestion)?chartQuestion:BOTH_ID;
 const stats=data.questions.filter(q=>q.type!=='text'&&(q.active||entries.some(([,e])=>Object.hasOwn(e.answers,q.id)))).map(q=>{
 const vals=entries.map(([,e])=>e.answers[q.id]).filter(v=>q.type==='scale'?Number.isFinite(v):typeof v==='boolean');
 if(!vals.length)return '<div class="stat-row"><div class="stat-row-top"><span>'+esc(q.text)+'</span><span class="muted">—</span></div><span class="muted small">Fără răspunsuri</span></div>';
 const n=q.type==='scale'?avg(vals):vals.filter(Boolean).length/vals.length*100;
 return '<div class="stat-row"><div class="stat-row-top"><span>'+esc(q.text)+'</span><strong class="pink">'+(q.type==='scale'?numberText(n)+'/10':Math.round(n)+'% Da')+'</strong></div><div class="bar"><span style="width:'+(q.type==='scale'?n*10:n)+'%"></span></div><span class="muted small">'+vals.length+' răspunsuri'+(q.type==='bool'?' · '+vals.filter(Boolean).length+' Da / '+vals.filter(v=>!v).length+' Nu':'')+'</span></div>';
 }).join('');
 const mood=scores(entries,'mood'),happy=scores(entries,'happy'),weighted=scores(entries,WEIGHTED_ID);
 return head('Statistici','Privește înapoi cu blândețe.')+'<div class="stack"><section class="card"><div class="section-title"><h2>Perioada analizată</h2></div><div class="segmented">'+[['7','7 zile'],['30','30 zile'],['90','90 zile'],['custom','Interval']].map(([v,l])=>'<button data-period="'+v+'" class="'+(period===v?'active':'')+'">'+l+'</button>').join('')+'</div>'+(period==='custom'?'<div class="form-grid" style="margin-top:13px"><label class="field-label">De la<input class="field" id="from" type="date" value="'+esc(from)+'" max="'+today()+'"></label><label class="field-label">Până la<input class="field" id="to" type="date" value="'+esc(to)+'" max="'+today()+'"></label></div>':'')+'<p class="footnote">'+(correct?esc(shortDate(from)+' – '+shortDate(to)):'Alege un interval valid.')+'</p></section>'+
 '<div class="metrics">'+metric('smile','Nota ta medie',numberText(avg(mood.map(x=>x.value))),'/10')+metric('stats','Nota calculată medie',numberText(avg(weighted.map(x=>x.value))),'/10')+metric('heart','Fericire medie',numberText(avg(happy.map(x=>x.value))),'/10')+metric('calendar','Zile completate',entries.length)+metric('stats','Nota ta ≥ 8',mood.length?Math.round(mood.filter(x=>x.value>=8).length/mood.length*100)+'%':'—')+metric('stats','Nota calculată ≥ 8',weighted.length?Math.round(weighted.filter(x=>x.value>=8).length/weighted.length*100)+'%':'—')+'</div>'+
 '<section class="card"><div class="section-title"><h2>Evoluție</h2></div><label class="field-label">Punctaj<select class="field" id="chart-question">'+[{id:BOTH_ID,text:'Compară ambele note'},{id:'mood',text:'Nota ta (starea generală)'},{id:WEIGHTED_ID,text:'Nota calculată'},...scales.filter(q=>q.id!=='mood')].map(s=>'<option value="'+s.id+'" '+(selected===s.id?'selected':'')+'>'+esc(s.text)+'</option>').join('')+'</select></label><div style="height:16px"></div>'+(selected===BOTH_ID?chart(mood,from,to,weighted):chart(scores(entries,selected),from,to,null,selected===WEIGHTED_ID?'#b9a2ff':'#f4a1c8'))+'<p class="footnote">Răspunsurile lipsă nu sunt considerate zero. Nota calculată folosește ponderile actuale.</p></section><section class="card"><div class="section-title"><h2>Toate întrebările</h2></div>'+(stats||'<div class="empty">Nu ai întrebări active.</div>')+'</section></div>';
}
function memoryRange(){
 const end=today();
 if(memoryPeriod==='custom')return [memoryFrom||end,memoryTo||end];
 if(memoryPeriod==='all')return ['0000-01-01',end];
 return [dateKey(addDays(new Date(),-(Number(memoryPeriod)-1))),end];
}
function collectMemories(entries,filter='all'){
 const textQuestions=data.questions.filter(q=>q.type==='text'),out=[];
 for(const [date,entry] of entries.slice().reverse()){
  const items=[];
  for(const q of textQuestions){const value=entry.answers[q.id];if((filter==='all'||filter===q.id)&&typeof value==='string'&&value.trim())items.push({id:q.id,label:q.text,text:value.trim()});}
  if((filter==='all'||filter===':notes')&&typeof entry.notes==='string'&&entry.notes.trim())items.push({id:':notes',label:'Gânduri de azi',text:entry.notes.trim()});
  if(items.length)out.push({date,items});
 }
 return out;
}
function renderMemories(){
 const [from,to]=memoryRange(),ok=(memoryPeriod==='all'||validDate(from))&&validDate(to)&&from<=to;
 const list=ok?collectMemories(rangeEntries(from,to),memoryQuestion):[],count=list.reduce((n,g)=>n+g.items.length,0);
 const periodOptions=[['all','Tot jurnalul'],['7','Ultimele 7 zile'],['30','Ultimele 30 zile'],['90','Ultimele 90 zile'],['custom','Interval personalizat']];
 const questionOptions=[{id:'all',text:'Toate amintirile'},{id:':notes',text:'Gânduri de azi'},...data.questions.filter(q=>q.type==='text')];
 return head('Amintiri ♡','Momentele, gândurile și micile lucruri pe care vrei să le păstrezi.')+
 '<div class="stack"><section class="card"><div class="form-grid"><label class="field-label">Perioadă<select class="field" id="memory-period">'+periodOptions.map(([v,label])=>'<option value="'+v+'" '+(memoryPeriod===v?'selected':'')+'>'+label+'</option>').join('')+'</select></label><label class="field-label">Întrebare<select class="field" id="memory-question">'+questionOptions.map(q=>'<option value="'+q.id+'" '+(memoryQuestion===q.id?'selected':'')+'>'+esc(q.text)+'</option>').join('')+'</select></label></div>'+
 (memoryPeriod==='custom'?'<div class="form-grid" style="margin-top:12px"><label class="field-label">De la<input class="field" id="memory-from" type="date" value="'+esc(from)+'" max="'+today()+'"></label><label class="field-label">Până la<input class="field" id="memory-to" type="date" value="'+esc(to)+'" max="'+today()+'"></label></div>':'')+
 '<p class="footnote">'+(ok?count+' '+(count===1?'amintire':'amintiri')+' · '+list.length+' '+(list.length===1?'zi':'zile'):'Alege un interval valid.')+'</p></section>'+
 (list.length?list.map(g=>'<section class="card memory-day"><div class="section-title"><h2>'+esc(cap(niceDate(g.date)))+'</h2><button class="memory-edit" data-date="'+g.date+'">'+icon('edit')+' Editează</button></div>'+g.items.map(item=>'<article class="memory-item"><h3>'+esc(item.label)+'</h3><p>'+esc(item.text)+'</p></article>').join('')+'</section>').join(''):'<div class="card"><div class="empty">Nicio amintire pentru selecția ta. Răspunsurile text și gândurile completate în jurnal vor apărea aici.</div></div>')+'</div>';
}
function snapshotOptions(){
 const days=localBackups.days.slice().reverse().map(s=>({id:s.date,s,label:cap(niceDate(s.date))+' · '+Object.keys(s.journal?.entries||{}).length+' zile în jurnal'}));
 if(localBackups.previous)days.unshift({id:':previous',s:localBackups.previous,label:'Înainte de ultima ștergere / restaurare'});
 return days;
}
function renderBackupSettings(){
 const latest=localBackups.days.at(-1),options=snapshotOptions();let hasShare=false;try{hasShare=!!(preparedFile&&navigator.canShare?.({files:[preparedFile]}));}catch{}
 return '<section class="card" id="backup-settings"><div class="section-title"><h2>Backup și recuperare</h2></div><div class="backup-status"><strong>Salvare locală automată</strong><span class="badge-status">'+(backupIssue?'Atenție':latest?'Activă':'În așteptare')+'</span><p class="muted small">Jurnalul se salvează la fiecare apăsare pe „Salvează jurnalul”. Se păstrează ultima copie din fiecare zi activă, maximum '+LOCAL_BACKUP_LIMIT+' zile, pe acest dispozitiv.</p><p class="small">'+(latest?'Ultima copie locală: '+esc(cap(niceDate(latest.date))):'Nicio copie locală încă.')+'</p>'+(backupIssue?'<p class="warning">'+esc(backupIssue)+'</p>':'')+'</div>'+
 '<div class="backup-block"><h3>Protecție la pierderea telefonului</h3><p class="muted small">Copiile locale pot dispărea dacă telefonul este pierdut, resetat sau se șterg datele aplicației. Creează un backup criptat și salvează-l în iCloud Drive. Aplicația nu poate scrie singură în iCloud.</p><p class="small">'+(externalConfirmed?'Ultimul export în iCloud confirmat de tine: '+esc(externalConfirmed.date)+(externalConfirmed.current?'':' · Există modificări mai noi.'):'Nicio copie externă confirmată.')+'</p>'+
 '<form class="stack" id="encrypted-export"><label class="field-label">Parolă pentru fișier<input class="field" type="password" id="export-password" required autocomplete="new-password" placeholder="O parolă știută doar de tine"></label><label class="field-label">Confirmă parola<input class="field" type="password" id="export-password-confirm" required autocomplete="new-password"></label><p class="muted small">Parola nu este salvată. Fără ea, fișierul nu poate fi deschis. Parolele scurte sunt mai ușor de ghicit.</p>'+button(icon('download')+' Pregătește backup criptat','type="submit"','full')+'</form>'+
 (preparedFile?'<div class="prepared-backup"><strong>'+esc(preparedFile.name)+'</strong><p class="muted small">Fișierul este criptat. Alege salvarea în iCloud Drive din Partajare / Fișiere.</p><div class="stack">'+(hasShare?button('Partajează / Salvează în Fișiere','data-action="share-encrypted"','secondary full'):'')+button('Descarcă fișierul criptat','data-action="download-encrypted"','secondary full')+button('Am salvat copia în iCloud Drive','data-action="confirm-external"','ghost full')+'</div></div>':'')+'</div>'+
 '<div class="backup-block"><h3>Restaurează de pe alt telefon</h3><p class="muted small">Instalează aplicația, alege fișierul din iCloud Drive, apoi introdu parola. Importul înlocuiește jurnalul actual; sunt acceptate și backup-urile JSON mai vechi, necriptate.</p>'+button('Alege fișierul de backup','data-action="import"','secondary full')+
 (pendingEncrypted?'<form class="stack" id="encrypted-import" style="margin-top:12px"><label class="field-label">Parola fișierului<input class="field" type="password" id="import-password" required autocomplete="off"></label>'+button('Decriptează și restaurează','type="submit"','full')+button('Renunță','type="button" data-action="cancel-import"','secondary full')+'</form>':'')+'</div>'+
 '<div class="backup-block"><h3>Recuperează o copie locală</h3>'+(options.length?'<label class="field-label">Copie disponibilă<select class="field" id="snapshot-choice">'+options.map(o=>'<option value="'+o.id+'">'+esc(o.label)+'</option>').join('')+'</select></label>'+button('Restaurează copia selectată','data-action="restore-local"','secondary full')+button('Șterge istoricul copiilor locale','data-action="clear-local"','danger small-btn'):'<p class="muted small">Copiile vor apărea după ce salvezi jurnalul.</p>')+'</div>'+
 '<div class="backup-block"><h3>Stocare persistentă</h3><p class="muted small"> '+(storagePersistent===true?'Browserul a acordat stocare persistentă.':storagePersistent===false?'Browserul nu a acordat încă stocare persistentă.':'Starea stocării persistente nu este disponibilă.')+' Aceasta reduce riscul de ștergere automată, dar nu este un backup extern.</p>'+(navigator.storage?.persist&&storagePersistent!==true?button('Solicită stocare persistentă','data-action="persist-storage"','ghost full'):'')+'</div></section>';
}
function renderWeightSettings(){
 const rows=data.questions.filter(q=>q.type==='scale'&&q.id!=='mood').map(q=>{
 const {weight,reverse}=scoring(q);
 return '<div class="weight-row"><strong>'+esc(q.text)+'</strong><div class="weight-controls"><label class="field-label">Pondere<select class="field" data-weight="'+q.id+'" aria-label="Pondere: '+esc(q.text)+'">'+[0,1,2,3,4,5].map(v=>'<option value="'+v+'" '+(weight===v?'selected':'')+'>'+v+(v===0?' — exclusă':v===5?' — esențială':'')+'</option>').join('')+'</select></label><label class="field-label">Sensul notei<select class="field" data-reverse="'+q.id+'" aria-label="Sensul notei: '+esc(q.text)+'"><option value="false" '+(!reverse?'selected':'')+'>Mai mare = mai bine</option><option value="true" '+(reverse?'selected':'')+'>Mai mare = mai rău</option></select></label></div></div>';
 }).join('');
 return '<section class="card"><div class="section-title"><h2>Calculul notei</h2></div><p class="muted small">Alege ponderea 0–5 pentru fiecare punctaj. 0 exclude întrebarea, iar 5 îi oferă cea mai mare importanță. Pentru emoțiile negative se folosește 11 minus răspunsul. Nota ta, întrebările Da/Nu și textele nu intră în calcul.</p><div class="weight-list">'+rows+'</div><p class="footnote">Schimbările recalculează și notele din trecut. Acesta este un indicator personal, nu o evaluare medicală.</p></section>';
}
function renderSettings(){
 const qs=data.questions.map(q=>'<div class="settings-row"><div><strong>'+esc(q.text)+'</strong><p class="muted small">'+({scale:'Scală 1–10',bool:'Da / Nu',text:'Text liber'}[q.type])+'</p></div><button class="switch '+(q.active?'on':'')+'" role="switch" aria-checked="'+q.active+'" aria-label="'+esc(q.text)+'" data-toggle="'+q.id+'"></button></div>').join('');
 return head('Setări','Jurnalul tău, regulile tale.')+'<div class="stack">'+renderBackupSettings()+'<section class="card"><div class="section-title"><h2>Întrebările zilnice</h2></div><p class="muted small">Dezactivează întrebările care nu ți se potrivesc. Răspunsurile vechi vor rămâne în istoric.</p>'+qs+'</section>'+renderWeightSettings()+'<section class="card"><div class="section-title"><h2>Adaugă o întrebare</h2></div><form id="add-question" class="stack"><label class="field-label">Întrebare<input class="field" id="new-text" maxlength="150" required placeholder="De exemplu: Ai ieșit la plimbare?"></label><label class="field-label">Tip de răspuns<select class="field" id="new-type"><option value="scale">Scală 1–10</option><option value="bool">Da / Nu</option><option value="text">Text liber</option></select></label>'+button('Adaugă','type="submit"','full')+'</form></section><section class="card"><h2>Instalare pe iPhone</h2><p class="muted small" style="margin-top:10px">Deschide aplicația în Safari, apasă Partajare, apoi „Add to Home Screen”. Activează „Open as Web App” dacă apare. Jurnalul poate fi folosit offline după prima încărcare completă.</p></section></div>';
}
function render(){
 nav();$('#top-date').textContent=cap(fmt(new Date(),{weekday:'long',day:'numeric',month:'long'}));$('#view').innerHTML=route==='entry'?renderEntry():route==='calendar'?renderCalendar():route==='stats'?renderStats():route==='memories'?renderMemories():route==='settings'?(recoveryOnly?head('Recuperare','Jurnalul principal nu a putut fi citit. Datele nu au fost modificate.')+renderBackupSettings():renderSettings()):dashboard();
}
function allowLeave(){if(route==='entry'&&dirty&&!confirm('Ai modificări nesalvate. Vrei să renunți la ele?'))return false;return true;}
function go(r){if(recoveryOnly&&r!=='settings')return;if(!allowLeave())return;draft=null;dirty=false;preparedFile=null;pendingEncrypted=null;route=r;render();window.scrollTo(0,0);}
function setAnswer(id,value){if(!draft)return;if(value===undefined||value==='')delete draft.answers[id];else draft.answers[id]=value;dirty=true;updateDraftScores();}
function validateBackup(raw){
 if(!raw||![1,2,3,4].includes(raw.version)||!Array.isArray(raw.questions)||typeof raw.entries!=='object'||!raw.entries||Array.isArray(raw.entries)||raw.questions.length>300)throw Error('Format de backup necunoscut.');
 const seen=new Set(),qs=raw.questions.map(q=>{
 if(!q||typeof q.id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(q.id)||seen.has(q.id)||Object.hasOwn(Object.prototype,q.id)||typeof q.text!=='string'||!q.text.trim()||q.text.length>150||!['scale','bool','text'].includes(q.type)||typeof q.active!=='boolean')throw Error('Întrebare invalidă.');
 if(q.type==='scale'&&q.id!=='mood'&&((q.weight!==undefined&&(!Number.isInteger(q.weight)||q.weight<0||q.weight>5))||(q.reverse!==undefined&&typeof q.reverse!=='boolean')))throw Error('Pondere invalidă.');
 seen.add(q.id);return withScoring({id:q.id,text:q.text.trim(),type:q.type,active:q.active,low:typeof q.low==='string'?q.low.slice(0,60):undefined,high:typeof q.high==='string'?q.high.slice(0,60):undefined,weight:q.weight,reverse:q.reverse});
 });
 const types=new Map(qs.map(q=>[q.id,q.type])),entries={};
 for(const [k,e] of Object.entries(raw.entries)){
 if(!validDate(k)||k>today()||!e||typeof e.answers!=='object'||!e.answers||Array.isArray(e.answers)||typeof e.notes!=='string'||e.notes.length>10000)throw Error('Înregistrare invalidă.');
 const answers=Object.create(null);
 for(const [id,v] of Object.entries(e.answers)){const t=types.get(id);if((t==='scale'&&validScore(v))||(t==='bool'&&typeof v==='boolean')||(t==='text'&&typeof v==='string'&&v.length<=3000))answers[id]=v;else throw Error('Răspuns invalid.');}
 entries[k]={answers:{...answers},notes:e.notes};
 }
 // The previous schema had fewer default questions. Preserve every existing
 // question, answer and active/inactive preference, adding only new IDs.
 if(raw.version===1){
  for(const q of defaults)if(!seen.has(q.id)){qs.push(withScoring(q));seen.add(q.id);}
 }
 return {version:4,questions:qs,entries};
}
document.addEventListener('click',async ev=>{
 const b=ev.target.closest('button,a.mobile-brand,a.brand');if(!b||!db||b.disabled)return;
 try{
 if(b.matches('a')){ev.preventDefault();go('today');return;}
 const d=b.dataset;
 if(d.nav){go(d.nav);return;}
 if(d.date){if(!recoveryOnly&&allowLeave())openEntry(d.date);return;}
 if(d.month){month=new Date(month.getFullYear(),month.getMonth()+Number(d.month),1);render();return;}
 if(d.period){period=d.period;if(period==='custom'&&!customFrom){customFrom=dateKey(addDays(new Date(),-29));customTo=today();}render();return;}
 if(d.bool){setAnswer(d.bool,d.value==='true');const y=window.scrollY;render();window.scrollTo(0,y);return;}
 if(d.adjust&&draft){
  const slider=document.querySelector('input[type="range"][data-answer="'+d.adjust+'"]');
  const current=Number.isFinite(draft.answers[d.adjust])?draft.answers[d.adjust]:Number(slider.value);
  const v=Math.max(1,Math.min(10,(Math.round(current*10)+Number(d.delta))/10));
  setAnswer(d.adjust,v);slider.value=v;$('#score-'+d.adjust).textContent=numberText(v)+'/10';return;
 }
 if(d.clear){setAnswer(d.clear,undefined);const y=window.scrollY;render();window.scrollTo(0,y);return;}
 if(d.toggle){const next={...data,questions:data.questions.map(q=>q.id===d.toggle?{...q,active:!q.active}:q)};await commit(next);render();notify('Preferințe salvate.');return;}
 if(d.action==='save'){
  if(!Object.keys(draft.answers).length&&!draft.notes.trim()){notify('Adaugă cel puțin un răspuns sau o notiță.');return;}
  b.disabled=true;const next={...data,entries:{...data.entries,[draft.date]:{answers:{...draft.answers},notes:draft.notes.trim()}}};try{await commit(next);}finally{b.disabled=false;}
  dirty=false;go('today');notify(backupIssue?'Jurnal salvat, dar copia locală a eșuat. Exportă un backup.':'Jurnalul a fost salvat ♡');return;
 }
 if(d.action==='delete'){if(confirm('Ștergi această zi din jurnal? O copie de recuperare va rămâne local, până când ștergi istoricul copiilor.')){await protectBeforeChange();const entries={...data.entries};delete entries[draft.date];await commit({...data,entries});dirty=false;go('calendar');notify('Ziua a fost ștearsă.');}return;}
 if(d.action==='download-encrypted'&&preparedFile){
  const url=URL.createObjectURL(preparedFile),a=document.createElement('a');a.href=url;a.download=preparedFile.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);notify('Alege iCloud Drive în Fișiere pentru a păstra copia.');return;
 }
 if(d.action==='share-encrypted'&&preparedFile){
  try{await navigator.share({files:[preparedFile],title:'Backup criptat Patri'});notify('Confirmă în aplicație după ce ai salvat în iCloud Drive.');}catch(e){if(e.name!=='AbortError')notify('Partajarea nu este disponibilă. Folosește descărcarea.');}return;
 }
 if(d.action==='confirm-external'&&preparedFile){
  if(confirm('Confirmi că ai salvat fișierul și cunoști parola?')){const meta={date:today(),savedAt:new Date().toISOString(),current:true};await writeKey('external-confirmed',meta);externalConfirmed=meta;preparedFile=null;render();notify('Copia externă a fost marcată ca salvată.');}return;
 }
 if(d.action==='import'){$('#import-file').click();return;}
 if(d.action==='cancel-import'){pendingEncrypted=null;render();return;}
 if(d.action==='restore-local'){const id=$('#snapshot-choice').value,chosen=snapshotOptions().find(o=>o.id===id);if(chosen)await restoreJournal(chosen.s.journal);return;}
 if(d.action==='clear-local'){if(confirm('Ștergi toate copiile locale? Jurnalul principal și fișierele exportate nu vor fi șterse.')){const empty={days:[],previous:null};await writeKey('local-backups',empty);localBackups=empty;backupIssue='';render();notify('Istoricul copiilor locale a fost șters.');}return;}
 if(d.action==='persist-storage'){try{storagePersistent=await navigator.storage.persist();render();notify(storagePersistent?'Stocare persistentă acordată.':'Browserul nu a acordat stocare persistentă.');}catch{notify('Stocarea persistentă nu este disponibilă.');}return;}

 }catch(e){console.error(e);notify('Nu am putut salva. Încearcă din nou.');}
});
document.addEventListener('input',ev=>{
 const el=ev.target;if(!draft||route!=='entry')return;
 if(el.id==='notes'){draft.notes=el.value;dirty=true;return;}
 if(el.dataset.answer){const id=el.dataset.answer,v=el.type==='range'?Number(el.value):el.value;setAnswer(id,v);if(el.type==='range')$('#score-'+id).textContent=numberText(v)+'/10';}
});
document.addEventListener('pointerup',ev=>{const el=ev.target;if(route==='entry'&&el.matches('input[type="range"][data-answer]')&&draft.answers[el.dataset.answer]===undefined){setAnswer(el.dataset.answer,Number(el.value));$('#score-'+el.dataset.answer).textContent=numberText(Number(el.value))+'/10';}});
document.addEventListener('change',async ev=>{
 const el=ev.target;
 if(el.dataset.weight||el.dataset.reverse){
  const id=el.dataset.weight||el.dataset.reverse,change=el.dataset.weight?{weight:Number(el.value)}:{reverse:el.value==='true'};
  try{await commit({...data,questions:data.questions.map(q=>q.id===id?{...withScoring(q),...change}:q)});notify('Ponderile au fost salvate.');}
  catch(e){render();notify('Nu am putut salva ponderile.');}return;
 }
 if(el.id==='memory-period'){memoryPeriod=el.value;if(memoryPeriod==='custom'&&!memoryFrom){memoryFrom=dateKey(addDays(new Date(),-29));memoryTo=today();}render();return;}
 if(el.id==='memory-question'){memoryQuestion=el.value;render();return;}
 if(el.id==='memory-from'){memoryFrom=el.value;render();return;}
 if(el.id==='memory-to'){memoryTo=el.value;render();return;}
 if(el.id==='chart-question'){chartQuestion=el.value;render();}if(el.id==='from'){customFrom=el.value;render();}if(el.id==='to'){customTo=el.value;render();}
});
document.addEventListener('submit',async ev=>{
 const id=ev.target.id;if(!['add-question','encrypted-export','encrypted-import'].includes(id))return;ev.preventDefault();
 if(id==='encrypted-export'){
  if(recoveryOnly){notify('Restaurează mai întâi o copie validă.');return;}
  const pass=$('#export-password').value,repeat=$('#export-password-confirm').value;
  if(pass!==repeat){notify('Parolele nu coincid.');return;}
  const submit=ev.target.querySelector('button[type="submit"]');submit.disabled=true;
  try{
   const source=data;
   const encrypted=await encryptJournalBackup(source,pass);
   if(source!==data)throw Error('Jurnalul a fost modificat. Pregătește o copie nouă.');
   const stamp=new Date();const time=[stamp.getHours(),stamp.getMinutes(),stamp.getSeconds()].map(v=>String(v).padStart(2,'0')).join('');preparedFile=new File([JSON.stringify(encrypted)],'patri-backup-'+today()+'-'+time+'.patri.json',{type:'application/json'});
   render();notify('Backup criptat pregătit. Salvează-l în iCloud Drive.');
  }catch(e){notify(e.message);}finally{submit.disabled=false;const a=$('#export-password'),b=$('#export-password-confirm');if(a)a.value='';if(b)b.value='';}return;
 }
 if(id==='encrypted-import'){
  if(!pendingEncrypted)return;
  const pass=$('#import-password').value,submit=ev.target.querySelector('button[type="submit"]');submit.disabled=true;
  try{const raw=await decryptJournalBackup(pendingEncrypted,pass);await restoreJournal(raw);}
  catch(e){notify('Import nereușit: '+e.message);}finally{submit.disabled=false;const a=$('#import-password');if(a)a.value='';}return;
 }
 if(recoveryOnly)return;
 const text=$('#new-text').value.trim(),type=$('#new-type').value;if(!text)return;
 try{const id='q_'+(crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2,8));await commit({...data,questions:[...data.questions,withScoring({id,text,type,active:true})]});render();notify('Întrebare adăugată.');}catch(e){notify('Nu am putut adăuga întrebarea.');}
});
$('#import-file').addEventListener('change',async ev=>{
 const file=ev.target.files[0];ev.target.value='';if(!file)return;
 try{if(file.size>BACKUP_MAX_BYTES*2)throw Error('Fișier prea mare.');const raw=JSON.parse(await file.text());
 if(isEncryptedBackup(raw)){pendingEncrypted=raw;route='settings';render();$('#import-password')?.focus();return;}
 await restoreJournal(raw);
 }catch(e){notify('Import nereușit: '+e.message);}
});

window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
(async()=>{
 try{db=await openDB();await loadBackupState();const saved=await readDB();if(saved){
  try{const restored=validateBackup(saved);if(saved.version!==restored.version)await commit(restored);else {data=restored;await recordDailyBackup(data);}}
  catch(e){console.warn('Journal recovery required',e);recoveryOnly=true;route='settings';}
 }else if(localBackups.days.length||localBackups.previous){recoveryOnly=true;route='settings';}render();}
 catch(e){console.error(e);$('#view').innerHTML='<div class="card"><h2>Jurnalul nu a putut fi deschis.</h2><p class="muted">Verifică dacă browserul permite stocarea locală și reîncarcă pagina. Nu s-au modificat datele existente.</p></div>';}
 if('serviceWorker' in navigator&&window.isSecureContext)navigator.serviceWorker.register('./sw.js').catch(e=>console.warn('Offline indisponibil',e));
})();

