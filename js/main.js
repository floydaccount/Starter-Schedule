// The page starts here. Draws the screen for where the person is, reads what it needs, and handles every tap.
import { MONTHS, everythingChanged, fetchNow, known } from './data.js';
import { changes, closeMonth, copy, isOpen, monthAfter, moveToNew, openMonth, saveMonth, setShift } from './edit.js';
import { esc } from './escape.js';
import { FIRST_YEAR, clock, now, short, ui } from './ui.js';
import { inSlot, usualTimes } from './view-fix.js';
import { hoursView } from './view-hours.js';
import { myShifts, whoAreYou } from './view-my.js';
import { schedule } from './view-schedule.js';

const $=id=>document.getElementById(id), PASSWORDS={wilddunes:'starter', schedule:'admin'}, ME='starter-schedule|me';
const TABS={starter:{my:'My Shifts', schedule:'Schedule', off:'Days Off', hours:'Hours'}, admin:{schedule:'Schedule', off:'Days Off', hours:'Hours', tools:'Tools'}};

// ---- drawing ----
const SCREENS={
  my:()=>ui.who?myShifts():whoAreYou(), schedule, hours:hoursView,
  off:()=>soon('Days Off','You will ask for days off here, on the same month card: tap the dates, then Send. Below it is what everyone asked for.'),
  tools:()=>soon('Tools','Upload a Month and Clean Up Names will be here, with the same questions, preview and Undo as today.')+'<p class="foot"><button class="btn plain" data-act="signOut">Sign out</button></p>'
};
const soon=(title,text)=>`<div class="narrow"><h1>${title}</h1><p>${text}</p><p class="empty">Not in this trial version yet.</p></div>`;

function draw(){
  if(!ui.role) return;
  const typing=document.activeElement && document.activeElement.tagName==='INPUT' && document.activeElement.id, typed=typing && $(typing).value;
  $('month-name').textContent=ui.month+' '+ui.year;
  $('earlier').disabled=ui.year===FIRST_YEAR && ui.month===MONTHS[0];
  const t=now(); $('today').hidden=ui.year===t.year && ui.month===t.month;
  $('tabs').innerHTML=Object.entries(TABS[ui.role]).map(([k,v])=>`<button data-act="tab" data-tab="${k}"${k===ui.tab?' class="on" aria-current="page"':''}>${v}</button>`).join('');
  $('picker').hidden=!ui.picker;
  if(ui.picker) $('picker').innerHTML=`<div class="picker-year"><button data-act="pickYear" data-by="-1" aria-label="Year before"${ui.picker<=FIRST_YEAR?' disabled':''}>‹</button><b>${ui.picker}</b><button data-act="pickYear" data-by="1" aria-label="Year after">›</button></div><div class="picker-months">${MONTHS.map(m=>`<button data-act="pick" data-month="${m}"${m===ui.month && ui.picker===ui.year?' class="on"':''}>${m}</button>`).join('')}</div>`;
  $('screen').innerHTML=SCREENS[ui.tab]();
  document.body.classList.toggle('has-panel',!!ui.panel && ui.tab==='schedule');
  drawSave();
  if(typing && $(typing)){ $(typing).value=typed; $(typing).focus(); }
}

function drawSave(){
  const n=changes(), m=copy.month, many=n===1?'1 change':n+' changes', still=n===1?'Your change is still here.':`Your ${n} changes are still here.`;
  const say={
    saving:`Saving ${m}… keep this page open.`, saved:`${ui.savedMonth} saved at ${clock(ui.savedAt)}. Everyone sees it now.`,
    NOT_SENT:`Not saved. No connection. ${still}`, UNSURE:`It isn’t certain that all of ${m} was saved. ${still} Save again.`,
    OLD_COPY:`Not saved. ${m} was changed after you opened it. ${still}`
  }[ui.save] || (n?`${many} not saved`:'');
  const bar=$('save-bar'); bar.hidden=!say; bar.className=ui.save==='saved'?'good':/^[A-Z]/.test(ui.save)?'bad':'';
  bar.innerHTML=`<span role="status">${esc(say)}</span>`+(!n || ui.save==='saving'?'':ui.save==='OLD_COPY'?`<button class="btn" data-act="moveToNew">Put my changes on the new ${m}</button>`
    :`<button class="link" data-act="seeChanges">See changes</button><button class="btn" data-act="save">${/^[A-Z]/.test(ui.save)?'Try again':'Save '+m}</button>`);
  document.body.classList.toggle('has-bar',!bar.hidden);
}

// ---- reading ----
function read(){
  const t=now(), keys=['roster','year|'+ui.year,'notes|'+ui.year,'year|'+t.year,'notes|'+t.year];
  if(t.month==='December') keys.push('year|'+(t.year+1),'notes|'+(t.year+1));
  if(ui.role==='admin') keys.push('requests|'+ui.year+'|'+ui.month);
  let left=0, bad=false;
  new Set(keys).forEach(k=>{ left++; fetchNow(k).catch(()=>{ bad=true; }).then(()=>{ ui.offline=bad; left--; draw(); if(!left && ui.jump) jump(ui.day); }); });
  if(ui.role==='admin' && ui.tab==='schedule' && !copy.saving && !(isOpen(ui.year,ui.month) && changes())) openMonth(ui.year,ui.month).then(draw, ()=>{ ui.offline=true; draw(); });
}
function go(tab, panel, replace){
  ui.tab=tab; ui.panel=panel||null; ui.picker=0;
  history[replace?'replaceState':'pushState']({tab:tab, panel:ui.panel},'');
  draw();
}
function toMonth(year, month, day){
  if(year<FIRST_YEAR) return;
  leaving(()=>{
    if(copy.shifts && !isOpen(year,month)) closeMonth();
    const same=isNowMonth(year,month); ui.year=year; ui.month=month; ui.day=day||(same?now().day:1); ui.picker=0; ui.panel=null; if(ui.save!=='saved') ui.save=''; ui.jump=ui.tab==='schedule';
    draw(); read(); if(ui.jump) jump(ui.day); else scrollTo(0,0);
  }, isOpen(year,month));
}
const isNowMonth=(y,m)=>now().year===y && now().month===m;
function jump(day){
  ui.day=day; ui.jump=false; if(ui.tab==='schedule') draw();
  const row=$('day-'+day); if(row) row.scrollIntoView({block:'start'}); else scrollTo(0,0);
}

// ---- nobody loses changes without being asked ----
let after=null;
function leaving(then, stays){
  const n=changes(); if(!n || stays){ then(); return; }
  after=then;
  $('ask').innerHTML=`<h2>${esc(copy.month)} has ${n===1?'1 change that isn’t':n+' changes that aren’t'} saved.</h2><button class="btn" data-act="askSave">Save ${esc(copy.month)}</button><button class="btn plain" data-act="askThrow">Throw ${n===1?'it':'them'} away</button><button class="btn plain" data-act="askStay">Stay here</button>`;
  $('ask').showModal();
}
window.addEventListener('beforeunload',e=>{ if(changes() || copy.saving) e.preventDefault(); });

function save(then){
  if(!copy.shifts.length && !confirm(`${copy.month} would have no shifts at all. Save it empty?`)) return;
  ui.save='saving'; draw();
  saveMonth().then(()=>{ ui.save='saved'; ui.savedAt=Date.now(); ui.savedMonth=copy.month; draw(); if(then) then(); }, e=>{ ui.save=e.code||'UNSURE'; draw(); });
}
function set(name, shift){ // changes the scheduler's copy at once; the website only changes with Save
  const p=ui.panel, e=inSlot(p);
  setShift(p.day, p.course, p.slot, name, name?shift||(e && e.shift)||p.time||usualTimes(p)[0]:'');
  ui.save=''; ui.panel={day:p.day, course:p.course, slot:p.slot}; draw();
}
function askClashes(){
  const c=ui.clash[0]; if(!c){ $('ask').close(); draw(); return; }
  const say=x=>x?x.name+' '+x.shift:'open';
  $('ask').innerHTML=`<h2>${esc(short(copy.year,copy.month,c.day)+', '+c.course+' '+c.slot)}</h2><p>It is now <b>${esc(say(c.theirs))}</b>. You put <b>${esc(say(c.now))}</b>.</p><button class="btn" data-act="clash" data-use="theirs">Keep ${esc(say(c.theirs))}</button><button class="btn plain" data-act="clash" data-use="mine">Use ${esc(say(c.now))}</button>`;
  if(!$('ask').open) $('ask').showModal();
}

// ---- every tap: data-act names one of these ----
const ACT={
  tab:d=>{ const jumping=d.tab==='schedule' && ui.tab!=='schedule'; go(d.tab); read(); if(jumping) jump(ui.day); else scrollTo(0,0); },
  earlier:()=>{ const a=monthAfter(ui.year,ui.month,-1); toMonth(a.year,a.month); },
  later:()=>{ const a=monthAfter(ui.year,ui.month,1); toMonth(a.year,a.month); },
  today:()=>toMonth(now().year,now().month),
  picker:()=>{ ui.picker=ui.picker?0:ui.year; draw(); },
  pickYear:d=>{ ui.picker+=Number(d.by); draw(); },
  pick:d=>toMonth(ui.picker,d.month),
  retry:read,
  jump:d=>{ if(ui.panel){ ui.panel=null; } jump(Number(d.day)); },
  whole:()=>{ ui.whole=!ui.whole; draw(); },
  iAm:d=>{ ui.who=d.name; remember(); go(d.name?'my':'schedule'); if(!d.name) jump(ui.day); else scrollTo(0,0); },
  notMe:()=>{ ui.who=''; draw(); scrollTo(0,0); },
  signOut:()=>leaving(()=>{ closeMonth(); localStorage.removeItem(ME); sessionStorage.removeItem(ME); location.reload(); }),
  sort:d=>{ ui.sort=d.by; draw(); },
  unfold:d=>{ ui.opened=ui.opened===d.name?'':d.name; draw(); },
  fix:d=>{ ui.day=Number(d.day); go('schedule',{day:Number(d.day), course:d.course, slot:d.slot}, !!ui.panel); const p=document.querySelector('.panel'); p.scrollTop=0; },
  closePanel:()=>history.back(),
  seeChanges:()=>{ go('schedule',{changes:true}, !!ui.panel); },
  putBack:d=>{ const c=changesAt(d); setShift(Number(d.day), d.course, d.slot, c.was?c.was.name:'', c.was?c.was.shift:''); draw(); },
  time:d=>{ const e=inSlot(ui.panel); if(e) set(e.name,d.time); else { ui.panel.time=d.time; draw(); } },
  otherTime:()=>{ ui.panel.other=true; draw(); $('other-time').focus(); },
  setOther:()=>{ const v=$('other-time').value.trim(); if(v){ ui.panel.other=false; document.activeElement.blur(); ACT.time({time:v}); } },
  give:d=>{ const p=ui.panel; if(copy.shifts.some(e=>e.name===d.name && e!==inSlot(p) && parseInt(e.date.split(' ')[1],10)===p.day)){ p.both=d.name; draw(); document.querySelector('.ask-in').scrollIntoView({block:'center'}); } else set(d.name); },
  giveBoth:()=>set(ui.panel.both),
  moveHere:()=>{ const n=ui.panel.both, day=ui.panel.day; copy.shifts.filter(e=>e.name===n && parseInt(e.date.split(' ')[1],10)===day).forEach(e=>setShift(day,e.course,e.slot,'','')); set(n); },
  leaveOpen:()=>set(''),
  addNew:()=>{ ui.panel.adding=true; draw(); $('new-name').focus(); },
  addName:()=>{
    const v=$('new-name').value.trim().replace(/\|/g,''); if(!v) return;
    const first=v.split(' ')[0].toLowerCase(), near=((known('roster')||{value:[]}).value).filter(n=>n.split(' ')[0].toLowerCase()===first);
    if(near.includes(v) || !near.length){ document.activeElement.blur(); ACT.give({name:v}); } else { ui.panel.near=near; ui.panel.fresh=v; draw(); }
  },
  reallyNew:()=>ACT.give({name:ui.panel.fresh}),
  save:()=>save(),
  moveToNew:()=>moveToNew().then(clash=>{ ui.save=''; ui.clash=clash; everythingChanged(); draw(); askClashes(); }, ()=>{ ui.save='NOT_SENT'; draw(); }),
  clash:d=>{ const c=ui.clash.shift(); if(d.use==='mine') setShift(c.day, c.course, c.slot, c.now?c.now.name:'', c.now?c.now.shift:''); askClashes(); },
  askSave:()=>{ $('ask').close(); save(after); },
  askThrow:()=>{ $('ask').close(); closeMonth(); ui.save=''; after(); },
  askStay:()=>$('ask').close()
};
const changesAt=d=>changeListFor(Number(d.day),d.course,d.slot);
function changeListFor(day,course,slot){ const line=copy.base.split('\n').find(l=>l.startsWith([day,course,slot].join('|')+'|')), p=line?line.split('|'):null; return {was:p?{name:p[3], shift:p[4]}:null}; }

document.addEventListener('click',e=>{ const b=e.target.closest('[data-act]'); if(!b || b.disabled) return; if(ui.save==='saved'){ ui.save=''; drawSave(); } ACT[b.dataset.act](b.dataset); });
document.addEventListener('change',e=>{ if(e.target.id==='show'){ ui.show=e.target.value; draw(); } });
document.addEventListener('keydown',e=>{ if(e.key==='Enter' && e.target.id==='other-time') ACT.setOther(); if(e.key==='Enter' && e.target.id==='new-name') ACT.addName(); });
window.addEventListener('popstate',e=>{ if(e.state && ui.role){ ui.tab=e.state.tab; ui.panel=copy.shifts?e.state.panel:null; ui.picker=0; draw(); if(ui.tab==='schedule' && !ui.panel){ const row=$('day-'+ui.day); if(row) row.scrollIntoView({block:'start'}); } } });
history.scrollRestoration='manual'; // Back returns to the day, not to where the page happened to be
document.addEventListener('visibilitychange',()=>{ if(!document.hidden && ui.role) read(); });

// ---- opening ----
function remember(){
  if(ui.role==='starter') localStorage.setItem(ME,JSON.stringify({role:'starter', who:ui.who, asked:true}));
  else sessionStorage.setItem(ME,JSON.stringify({role:'admin'})); // asked for again when the browser is reopened
}
function open(role, who, asked){
  const t=now(); Object.assign(ui,{role:role, who:who||'', year:Math.max(t.year,FIRST_YEAR), month:t.month, day:t.day});
  $('login').hidden=true; $('app').hidden=false; document.body.dataset.role=role;
  go(role==='admin' || (asked && !who)?'schedule':'my', null, true);
  ui.jump=ui.tab==='schedule'; read(); if(ui.jump) jump(ui.day);
}
$('login').addEventListener('submit',e=>{
  e.preventDefault();
  const role=PASSWORDS[$('pw').value];
  if(!role){ $('login-error').textContent='That password didn’t work. Check capital letters.'; return; }
  $('pw').value=''; ui.role=role; ui.who=''; remember(); open(role);
});
$('show-pw').addEventListener('change',e=>{ $('pw').type=e.target.checked?'text':'password'; });
const me=JSON.parse(sessionStorage.getItem(ME) || localStorage.getItem(ME) || 'null');
if(me) open(me.role, me.who, me.asked && !me.who); else $('pw').focus();
