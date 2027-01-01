// The page starts here. Draws the screen for where the person is, reads what it needs, and handles every tap.
import { everythingChanged, fetchNow, isReading, known } from './data.js';
import { canUndo, changeList, changes, closeMonth, copy, discardChanges, forgetSave, isOpen, moveToNew, noteChanges, openMonth, saveMonth, setNote, setShift, undoSave } from './edit.js';
import { esc } from './escape.js';
import { changeNote, forgetUndo, startTyping } from './sheet-typing.js';
import { alike, needsWord, tidy } from './typing-rules.js';
import { FIRST_YEAR, clock, isNow, isPhone, monthList, names, needing, now, short, ui } from './ui.js';
import { changesForm, chosenHours, fixForm, hoursForm, moveEnd, nearForm, newForm, noteForm, othersThatDay } from './view-fix.js';
import { hoursView } from './view-hours.js';
import { myShifts, whoAreYou } from './view-my.js';
import { editSchedule, notesList, schedule, shiftList } from './view-schedule.js';
import { aim, boxId, doubts, inBox } from './view-sheet.js';

const $=id=>document.getElementById(id), PASSWORDS={wilddunes:'starter', schedule:'admin'}, ME='starter-schedule|me', ask=$('ask');
// What only one login has comes first, so Schedule, Days Off and Hours are in the same place for everyone
const BOTH={schedule:'Schedule', off:'Days Off', hours:'Hours'}, TABS={starter:{my:'My Shifts', ...BOTH}, admin:{tools:'Tools', edit:'Edit Schedule', ...BOTH}};

// ---- drawing ----
const soon=title=>`<div class="small"><h1>${title}</h1><p class="empty">Not in this trial version yet.</p></div>`;
const SCREENS={
  my:()=>ui.who?myShifts():whoAreYou(), schedule, edit:editSchedule, hours:hoursView, off:()=>soon('Days Off'),
  tools:()=>soon('Tools')
};
const shown={}; // what each part of the page holds now. Drawing the same again would close a list that is open
function put(id, html){ if(shown[id]!==html){ shown[id]=html; $(id).innerHTML=html; return true; } }

function draw(){
  if(!ui.role) return;
  const had=document.activeElement, id=had && $('screen').contains(had) && had.id, wrap=$('hours-wrap'), left=wrap && wrap.scrollLeft, menu=$('show-list'), down=menu && menu.scrollTop;
  ui.drawing=true;
  drawMonth(); drawStatus(); drawSave();
  put('tabs',Object.entries(TABS[ui.role]).map(([k,v])=>`<button data-act="tab" data-tab="${k}" data-name="${v}"${k===ui.tab?' class="on" aria-current="page"':''}>${v.replace(' Schedule','<span class="only-wide"> Schedule</span>')}</button>`).join(''));
  $('tabs').className=ui.role; document.body.dataset.screen=ui.tab;
  ui.stale=ui.typing; if(!ui.typing && put('screen',SCREENS[ui.tab]()) && id && $(id)) $(id).focus({preventScroll:true}); // a list that is open, or half typed, isn't drawn away
  ui.drawing=false; if(ui.box && !(document.activeElement && document.activeElement.id===boxId(ui.box))){ ui.box=null; ui.typing=false; } if(ui.tab==='edit') aim();
  if(menu && $('show-list')) $('show-list').scrollTop=down;
  if($('hours-wrap') && wrap && shown.at===ui.year+ui.month) $('hours-wrap').scrollLeft=left; // sorting doesn't slide a phone back
  shown.at=ui.year+ui.month;
  if(ui.jump) toDay();
}
// Hours shows a whole year on a computer, so there the choice is a year. A phone shows the chosen month first
const byYear=()=>ui.tab==='hours' && !isPhone();
const yearList=()=>[...new Set(monthList().map(x=>x.year))];
function drawMonth(){
  const list=monthList(), years=yearList(), i=byYear()?years.indexOf(ui.year):list.findIndex(x=>x.year===ui.year && x.month===ui.month), what=byYear()?'Year':'Month';
  put('month',byYear()?years.map(y=>`<option value="${y}">${y}</option>`).join('')
    :years.map(y=>`<optgroup label="${y}">${list.filter(x=>x.year===y).map(x=>`<option value="${y}|${x.month}">${x.month} ${y}</option>`).join('')}</optgroup>`).join(''));
  $('month').value=byYear()?ui.year:ui.year+'|'+ui.month; $('month').setAttribute('aria-label',what);
  $('earlier').disabled=i<1; $('earlier').setAttribute('aria-label',what+' before'); $('later').disabled=i===(byYear()?years:list).length-1; $('later').setAttribute('aria-label','Next '+what.toLowerCase());
  $('today').style.visibility=byYear() || isNow(ui.year,ui.month)?'hidden':'';
  document.body.classList.toggle('no-month',ui.tab==='off' || ui.tab==='tools' || (ui.tab==='my' && !ui.who)); // nothing to choose there yet
}
// Says something only while it is reading, or when that failed
function drawStatus(){
  const k=known('year|'+ui.year), old=k && k.at?' This is the schedule from '+(new Date(k.at).toDateString()===new Date().toDateString()?'':new Date(k.at).toLocaleDateString([], {month:'short', day:'numeric'})+', ')+clock(k.at)+'.':'';
  const reading=isReading('year|'+ui.year) || (ui.tab==='edit' && isReading('month|'+ui.year+'|'+ui.month));
  $('status').className=ui.offline?'bad':''; $('status').hidden=!ui.offline && !(reading && k);
  put('status',ui.offline?`<span>No connection.${esc(old)}</span> <button class="link" data-act="retry">Try again</button>`:'Checking for changes…');
}
function drawSave(){
  const n=changes(), m=copy.month, still=n===1?'Your change is still here.':`Your ${n} changes are still here.`, failed=/^(undo )?[A-Z]/.test(ui.save);
  const was=ui.savedMonth, say={
    saving:`Saving ${m}… keep this page open.`, saved:`${was} saved at ${clock(ui.savedAt)}. Everyone sees it now.`,
    NOT_SENT:`Not saved. No connection. ${still}`, UNSURE:`The website didn’t answer, so it isn’t certain that ${m} was saved. ${still} Try again.`,
    BUSY:`Not saved. Someone else is saving right now. ${still} Try again in a minute.`, CHANGED:`Not saved. ${m} was changed after you opened it. ${still}`,
    INVALID:`${/nothing (was|has been) saved/i.test(ui.why)?'':'Not saved. '}${ui.why} ${still}`, PARTIAL:`The save stopped partway, so ${m} may be mixed up on the website. ${still} Try again.`,
    'undo saving':`Putting ${was} back… keep this page open.`, 'undo saved':`${was} is back to how it was before that save. Everyone sees it now.`,
    'undo NOT_SENT':'Not undone. No connection.', 'undo UNSURE':`The website didn’t answer, so it isn’t certain that ${was} was put back. Try again.`,
    'undo BUSY':'Not undone. Someone else is saving right now. Try again in a minute.', 'undo CHANGED':`Not undone. ${was} was changed by someone else after that save.`,
    'undo NO_BACKUP':`Not undone. ${was} was uploaded after that save.`, 'undo PARTIAL':`The undo stopped partway, so ${was} may be mixed up on the website. Try again.`
  }[ui.save] || (n?(n===1?'1 change':n+' changes')+' not saved':'');
  const undoing=ui.save.startsWith('undo '), busy=/saving$/.test(ui.save), good=/saved$/.test(ui.save), link=(act,text)=>`<button class="link" data-act="${act}">${text}</button>`;
  const bar=$('save-bar'); bar.hidden=!say; bar.className=good?'good':failed?'bad':'';
  put('save-bar',`<span role="status">${esc(say)}</span>`+(busy || !say?'':good || undoing?(canUndo()?good?link('undoSave','Undo'):'<button class="btn" data-act="undoNow">Try again</button>':'')+link('closeBar','Close')
    :ui.save==='CHANGED'?`${link('discard','Discard changes')}<button class="btn" data-act="moveToNew">Put my changes on the new ${m}</button>`
    :`${link('seeChanges','See changes')}${link('discard','Discard changes')}<button class="btn" data-act="save">${failed?'Try again':'Save '+m}</button>`));
  document.body.classList.toggle('has-bar',!bar.hidden);
}

// ---- reading ----
function read(){
  const t=now(), keys=['roster','year|'+ui.year,'notes|'+ui.year,'year|'+t.year,'notes|'+t.year,'year|'+(t.year+1)]; // next year too: the choice of months needs it
  for(let y=FIRST_YEAR;y<t.year;y++) if(!known('year|'+y)) keys.push('year|'+y);
  if(t.month==='December') keys.push('notes|'+(t.year+1));
  if(ui.tab==='edit') keys.push('requests|'+ui.year+'|'+ui.month);
  const all=[...new Set(keys)]; let left=all.length, bad=false;
  all.forEach(k=>fetchNow(k).catch(()=>{ bad=true; }).then(()=>{ ui.offline=bad; left--; draw(); if(!left) ui.jump=false; }));
  if(ui.tab==='edit' && !copy.saving && !(isOpen(ui.year,ui.month) && changes())) openMonth(ui.year,ui.month).then(draw, ()=>{ ui.offline=true; draw(); });
  draw();
}
function go(tab, replace){
  ui.tab=tab; ui.picking=ui.typing=false; ui.jump=tab==='schedule' || tab==='edit'; history[replace?'replaceState':'pushState']({tab:tab},'');
  scrollTo(0,0); draw();
}
function toMonth(year, month){
  leaving(()=>{
    if(copy.shifts && !isOpen(year,month)) closeMonth();
    Object.assign(ui,{year:year, month:month, day:isNow(year,month)?now().day:1, jump:ui.tab==='schedule' || ui.tab==='edit'});
    if(!/saved$/.test(ui.save)) ui.save='';
    if(ui.tab!=='my') scrollTo(0,0);
    read();
  }, isOpen(year,month));
}
const lastIn={}; // the month looked at last in each year, so going to another year and back returns to it
function toYear(year){ const list=monthList().filter(x=>x.year===year); lastIn[ui.year]=ui.month; toMonth(year,lastIn[year] || (list.find(x=>x.month===ui.month) || list[0]).month); }
function step(by){
  if(byYear()){ toYear(ui.year+by); return; }
  const list=monthList(), to=list[list.findIndex(x=>x.year===ui.year && x.month===ui.month)+by]; if(to) toMonth(to.year,to.month);
}
function toDay(){ // the whole month is in view on a computer, so only a phone moves to today
  const row=$('day-'+ui.day); if(row && ui.day>1 && isPhone()) row.scrollIntoView({block:'start'});
}
['(max-width:999px)','(min-width:1280px)'].forEach(w=>matchMedia(w).addEventListener('change',()=>{ ui.picking=false; draw(); }));
['wheel','touchmove','keydown'].forEach(e=>window.addEventListener(e,()=>{ ui.jump=false; },{passive:true}));

// ---- questions. Nobody loses changes without being asked ----
let after=null, fixing=null;
function open(html){ ask.innerHTML=html; ask.classList.toggle('roomy',html.startsWith('<div class="wide"')); if(!ask.open) ask.showModal(); }
function leaving(then, stays){
  const n=changes(); if(!n || stays){ then(); return; }
  after=then;
  open(`<h2>${esc(copy.month)} has ${n===1?'1 change that isn’t':n+' changes that aren’t'} saved.</h2><button class="btn" data-act="askSave">Save ${esc(copy.month)}</button><button class="btn plain" data-act="askThrow">Discard ${n===1?'it':'them'}</button><button class="btn plain" data-act="closeAsk">Stay here</button>`);
}
// Pressing outside a box closes it like Cancel. The press has to start there too, so selecting text doesn't close it
let began=false;
const outside=e=>{ const r=ask.getBoundingClientRect(); return e.target===ask && (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom); };
ask.addEventListener('pointerdown',e=>{ began=outside(e); });
ask.addEventListener('click',e=>{ if(began && outside(e) && !ui.clash.length) ask.close(); });
ask.addEventListener('cancel',e=>{ if(ui.clash.length) e.preventDefault(); }); // each clash needs an answer
ask.addEventListener('close',()=>draw());
window.addEventListener('beforeunload',e=>{ if(ui.typing) document.activeElement.blur(); if(changes() || copy.saving) e.preventDefault(); });

function save(then, sure){
  after=then || null;
  const odd=sure?[]:[...new Set(changeList().map(c=>c.day))].flatMap(d=>doubts(d).map(x=>short(copy.year,copy.month,d)+': '+x+'.'));
  if(odd.length){ open(`<h2>Is this right?</h2><p>${odd.map(esc).join('<br>')}</p><div class="buttons"><button class="btn" data-act="closeAsk">Go back</button><button class="btn plain" data-act="saveAnyway">Save it</button></div>`); return; }
  if(!copy.shifts.length && changeList().length && !confirm(`${copy.month} would have no shifts at all. Save it empty?`)) return;
  const listed=new Set((known('roster')||{value:[]}).value), people=[...new Set(copy.shifts.map(e=>e.name))].filter(x=>ui.fine.includes(x) && !listed.has(x)); // the Starters tab gets these, so the next upload knows them
  ui.save='saving'; draw();
  saveMonth(people).then(()=>{ Object.assign(ui,{save:'saved', savedAt:Date.now(), savedMonth:copy.month}); draw(); if(then) then(); }, e=>{ ui.save=codeOf(e.code); ui.why=e.message; draw(); });
}
const CODES=['NOT_SENT','BUSY','CHANGED','INVALID','PARTIAL','NO_BACKUP'], codeOf=c=>CODES.includes(c)?c:'UNSURE';
function askClashes(){
  const c=ui.clash[0]; if(!c){ ask.close(); return; }
  const say=x=>c.note?x?'“'+x+'”':'no note':x?x.name+' '+x.shift:'open';
  open(`<h2>${esc(short(copy.year,copy.month,c.day)+', '+c.course+' '+(c.note?'note':c.slot))}</h2><p>It is now <b>${esc(say(c.theirs))}</b>. You put <b>${esc(say(c.now))}</b>.</p><button class="btn" data-act="clash" data-use="theirs">Keep ${esc(say(c.theirs))}</button><button class="btn plain" data-act="clash" data-use="mine">Use ${esc(say(c.now))}</button>`);
}

// ---- fixing a shift. The website only changes with Save ----
const picked=(id,option)=>$(id).selectedOptions[0].id===option;
function fixRows(){ // shows only the questions that matter for what is chosen
  const other=picked('fix-who','fix-someone'), busy=$('fix-who').value?othersThatDay(fixing,$('fix-who').value):[];
  $('fix-new-row').hidden=!other; $('fix-time-row').hidden=!other && !$('fix-who').value; $('fix-other-row').hidden=$('fix-time-row').hidden || !picked('fix-time','fix-another');
  $('fix-both-row').hidden=!busy.length; $('fix-both-say').textContent=busy.length?`Keep ${busy.map(e=>e.course+' '+e.slot).join(' and ')} too. Without this it becomes open.`:'';
}
function fixDone(){
  const p=fixing, other=picked('fix-who','fix-someone'), name=(other?$('fix-new').value:$('fix-who').value).trim().replace(/\|/g,''), time=$('fix-time').value || chosenHours();
  const say=(text,id)=>{ $('fix-say').textContent=text; $(id).focus(); };
  if(other && !name) return say('Type the name first.','fix-new');
  if(other) ui.fine.push(name); // asked about here, so not again when saving
  const near=other?alike(name,names().filter(n=>n!==name)):[];
  if(near.length && fixing.asked!==name){ fixing.asked=name; return say(`${near.join(' and ')} ${near.length===1?'is':'are'} already in the list. Press Done again if ${name} is someone else.`,'fix-new'); }
  if(name && !$('fix-both').checked) othersThatDay(p,name).forEach(e=>setShift(p.day,e.course,e.slot,'',''));
  setShift(p.day, p.course, p.slot, name, time);
  ui.save=''; ask.close();
}

// ---- every tap: data-act names one of these ----
const ACT={
  tab:d=>{ go(d.tab); read(); },
  earlier:()=>step(-1),
  later:()=>step(1),
  today:()=>toMonth(now().year,now().month),
  retry:()=>read(),
  notListed:()=>{ remember(); go('schedule'); },
  notMe:()=>{ ui.who=''; go('my',true); },
  signOut:()=>leaving(()=>{ closeMonth(); localStorage.removeItem(ME); sessionStorage.removeItem(ME); location.reload(); }),
  sort:d=>{ ui.sort={by:d.by, down:ui.sort.by===d.by?!ui.sort.down:d.by!=='name'}; draw(); },
  fix:d=>{ fixing={day:Number(d.day), course:d.course, slot:d.slot}; open(fixForm(fixing)); fixRows(); $('fix-who').focus(); },
  notes:()=>open(notesList()),
  shifts:()=>open(shiftList()),
  noteForm:()=>{ open(noteForm(ui.lastBox && ui.lastBox.day || ui.day || 1)); $('note-text').focus(); },
  putNote:d=>{ const c=noteChanges().find(x=>x.day===Number(d.day) && x.course===d.course); (c.course?[c.course]:['Links','Harbor']).forEach(k=>setNote(c.day,k,c.was)); draw(); if(changes()) open(changesForm()); else ask.close(); },
  nextOpen:()=>{ // the next day after the last one that was filled
    const all=needing(copy.year,copy.month), at=ui.lastBox, to=all.find(x=>at && x.day>at.day) || all[0]; if(!to) return;
    const el=$(boxId({...to, slot:'Early'})); if(el) el.focus(); else ACT.fix({...to, slot:'Early'});
  },
  pick:d=>typing.pick(d.name),
  useName:d=>{ // the name of someone new, or the one that was meant
    const busy=othersThatDay(asking,d.name)[0]; if(busy){ open(`<h2>${esc(d.name)} already works ${esc(busy.course+' '+busy.slot)} that day.</h2><button class="btn" data-act="closeAsk">Close</button>`); return; }
    if(!names().includes(d.name)) ui.fine.push(d.name);
    ask.close(); typing.place(asking,d.name);
  },
  saveAnyway:()=>{ ask.close(); save(after,true); },
  discard:()=>{ const n=changes(); open(`<h2>Discard ${n===1?'this change':'these '+n+' changes'}?</h2><p>${esc(copy.month)} goes back to what everyone sees now.</p><button class="btn" data-act="discardAll">Discard ${n===1?'it':'them'}</button><button class="btn plain" data-act="closeAsk">Keep ${n===1?'it':'them'}</button>`); },
  discardAll:()=>{ discardChanges(); forgetUndo(); ui.save=''; ask.close(); read(); },
  closeBar:()=>{ ui.save=''; forgetSave(); drawSave(); },
  undoSave:()=>open(`<h2>Undo this save?</h2><p>${esc(ui.savedMonth)} goes back to how it was before you saved it at ${clock(ui.savedAt)}.</p><button class="btn" data-act="undoNow">Undo it</button><button class="btn plain" data-act="closeAsk">Keep it</button>`),
  undoNow:()=>{ if(ask.open) ask.close(); ui.save='undo saving'; draw(); undoSave().then(()=>{ ui.save='undo saved'; forgetUndo(); draw(); },e=>{ ui.save='undo '+codeOf(e.code); draw(); }); },
  seeChanges:()=>open(changesForm()),
  putBack:d=>{ const c=changeList().find(x=>x.day===Number(d.day) && x.course===d.course && x.slot===d.slot); setShift(c.day, c.course, c.slot, c.was?c.was.name:'', c.was?c.was.shift:''); draw(); if(changes()) open(changesForm()); else ask.close(); },
  save:()=>save(),
  moveToNew:()=>moveToNew().then(clash=>{ ui.save=''; ui.clash=clash; forgetUndo(); everythingChanged(); draw(); if(clash.length) askClashes(); }, ()=>{ ui.save='NOT_SENT'; draw(); }),
  clash:d=>{ const c=ui.clash.shift(); if(d.use==='mine') if(c.note) setNote(c.day,c.course,c.now); else setShift(c.day, c.course, c.slot, c.now?c.now.name:'', c.now?c.now.shift:''); askClashes(); },
  askSave:()=>{ ask.close(); save(after); },
  askThrow:()=>{ ask.close(); closeMonth(); ui.save=''; after(); },
  closeAsk:()=>ask.close()
};
const CHANGE={
  month:v=>{ const p=v.split('|'); if(p[1]) toMonth(Number(p[0]),p[1]); else toYear(Number(v)); },
  'fix-slot':v=>{ const p=v.split('|'); Object.assign(fixing,{course:p[0], slot:p[1]}); open(fixForm(fixing)); fixRows(); $('fix-slot').focus(); },
  'fix-who':()=>{ $('fix-both').checked=false; fixRows(); if(picked('fix-who','fix-someone')) $('fix-new').focus(); },
  'fix-time':()=>{ fixRows(); if(picked('fix-time','fix-another')) $('from').focus(); },
  from:()=>moveEnd(),
  'note-day':v=>{ open(noteForm(Number(v))); $('note-text').focus(); },
  'show-pw':()=>{ $('pw').type=$('show-pw').checked?'text':'password'; }
};
const SUBMIT={
  login:()=>{
    const role=PASSWORDS[$('pw').value];
    if(!role){ $('login-error').textContent='That password didn’t work. Check capital letters.'; return; }
    $('pw').value=''; ui.role=role; ui.who=''; if(role==='admin') remember(); start(role);
  },
  'who-form':()=>{ ui.who=$('my-name').value; remember(); go('my',true); },
  'fix-form':fixDone,
  'note-form':()=>{
    const text=tidy($('note-text').value); if(needsWord(text)){ $('note-say').textContent='Add a word, such as Opens 9:00.'; $('note-text').focus(); return; }
    changeNote(Number($('note-day').value),$('note-form').dataset.had,$('note-course').value,text); ask.close();
  },
  'hours-form':()=>{ const shift=chosenHours(); ask.close(); typing.place(asking,nameIn(asking),shift); },
  'new-form':()=>{
    const typed=tidy($('new-name').value), name=typed===typed.toLowerCase()?typed.replace(/(^|[\s'-])[a-z]/g,c=>c.toUpperCase()):typed;
    if(!/[a-z]/i.test(name) || /[\d,]/.test(name)){ $('new-say').textContent='Type only the name, like Alex or Alex B.'; $('new-name').focus(); return; }
    const same=names().find(n=>n.toLowerCase()===name.toLowerCase()), near=same?[]:alike(name,names()); if(same) ACT.useName({name:same}); else if(near.length) open(nearForm(name,near)); else ACT.useName({name});
  }
};
document.addEventListener('click',e=>{ const b=e.target.closest('[data-act]'); if(!b || b.disabled) return; ACT[b.dataset.act](b.dataset); });
// On a phone the names are a menu. It stays open while names are ticked, and closes with a press anywhere else or Esc
function tickWho(name, on){ ui.show=!name?[]:on?ui.show.concat(name).sort():ui.show.filter(n=>n!==name); draw(); $('tick-everyone').checked=!ui.show.length; }
let asking=null; // the box that other hours or someone new is for
const nameIn=p=>inBox(p).name, typing=startTyping(draw,()=>save(),tickWho,(what,p)=>{ asking=p; open(what==='new'?newForm(p):hoursForm(p)); $(what==='new'?'new-name':'from').focus(); });
document.addEventListener('toggle',e=>{ if(e.target.id==='show' && e.target.isConnected) ui.picking=e.target.open; },true);
document.addEventListener('pointerdown',e=>{ if(ui.picking && $('show') && !e.target.closest('#show')) $('show').open=ui.picking=false; });
document.addEventListener('keydown',e=>{ if(e.key==='Escape' && ui.picking && $('show')){ $('show').open=ui.picking=false; $('show-summary').focus(); } });
document.addEventListener('change',e=>{ if('who' in e.target.dataset) tickWho(e.target.dataset.who,e.target.checked); else if(CHANGE[e.target.id]) CHANGE[e.target.id](e.target.value); });
document.addEventListener('submit',e=>{ e.preventDefault(); SUBMIT[e.target.id](); });
window.addEventListener('popstate',e=>{ if(e.state && ui.role){ if(ask.open && !ui.clash.length) ask.close(); go(e.state.tab,true); read(); } });
document.addEventListener('visibilitychange',()=>{ if(!document.hidden && ui.role) read(); });

// ---- opening ----
function remember(){ // the scheduler is asked for the password again when the browser is reopened
  if(ui.role==='starter') localStorage.setItem(ME,JSON.stringify({role:'starter', who:ui.who, asked:true}));
  else sessionStorage.setItem(ME,JSON.stringify({role:'admin'}));
}
function start(role, who, asked){
  const t=now(); Object.assign(ui,{role:role, who:who||'', year:Math.max(t.year,FIRST_YEAR), month:t.month, day:t.day});
  $('login').hidden=true; $('app').hidden=false;
  go(role==='admin' || (asked && !who)?'schedule':'my', true); read();
}
const me=JSON.parse(sessionStorage.getItem(ME) || localStorage.getItem(ME) || 'null');
if(me) start(me.role, me.who, me.asked); else $('pw').focus();
