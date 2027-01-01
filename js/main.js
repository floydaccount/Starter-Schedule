// The page starts here. Draws the screen for where the person is, reads what it needs, and handles every tap.
import { access } from './backend.js';
import { everythingChanged, fetchNow, isReading, known } from './data.js';
import { changeList, changes, closeMonth, copy, discardChanges, forgetSave, isOpen, moveToNew, noteChanges, openMonth, saveMonth, setNote, setShift, undoSave } from './edit.js';
import { esc } from './escape.js';
import { closeNames, discardNames, nameAnswers, namesBusy, nm, pickLikely, previewNames, rename, saveNames, showNames, undoNames } from './names.js';
import { discardOff, offCount, saveOff, switchDay } from './off.js';
import { download, hoursFile, monthFile, notesFile, shiftsFile } from './downloads.js';
import { changeNote, forgetUndo, startTyping } from './sheet-typing.js';
import { alike, needsWord, tidy } from './typing-rules.js';
import { forget, remember, remembered, signIn } from './sign-in.js';
import { tool } from './tools.js';
import { FIRST_YEAR, clock, isNow, isPhone, monthList, names, needing, now, short, ui } from './ui.js';
import { changesForm, chosenHours, hoursForm, moveEnd, nearForm, newForm, noteForm, othersThatDay } from './view-fix.js';
import { answer, changedSince, closeUpload, isBusy, isWaiting, preview, publish, takeFile, unanswered, undoUpload, up } from './upload.js';
import { bar, posted } from './view-bar.js';
import { hoursView } from './view-hours.js';
import { myShifts, whoAreYou } from './view-my.js';
import { listForm, listNotes, listShifts, listTitle, listed, startList } from './view-lists.js';
import { editSchedule, schedule } from './view-schedule.js';
import { nameTable, namesPreview, spellForm } from './view-names.js';
import { askOff, whoIsOff } from './view-off.js';
import { hasPaper, paper, paperPage } from './view-print.js';
import { aim, boxId, doubts, inBox } from './view-sheet.js';
import { tools } from './view-tools.js';

const $=id=>document.getElementById(id), ask=$('ask');
// What only one login has comes first, so Schedule, Days Off and Hours are in the same place for everyone
const BOTH={schedule:'Schedule', off:'Days Off', hours:'Hours'}, TABS={starter:{my:'My Shifts', ...BOTH}, admin:{tools:'Tools', edit:'Edit Schedule', ...BOTH}};

// ---- drawing ----
const SCREENS={
  my:()=>ui.who?myShifts():whoAreYou(), schedule, edit:editSchedule, hours:hoursView, off:()=>ui.role==='admin'?whoIsOff():ui.who?askOff():whoAreYou(),
  tools
};
const shown={}; // what each part of the page holds now. Drawing the same again would close a list that is open
function put(id, html){ if(shown[id]!==html){ shown[id]=html; $(id).innerHTML=html; return true; } }

function draw(){
  if(!ui.role) return;
  const had=document.activeElement, id=had && $('screen').contains(had) && had.id, wrap=$('hours-wrap') || $('off-wrap'), left=wrap && wrap.scrollLeft, top=wrap && wrap.scrollTop, menu=$('show-list'), down=menu && menu.scrollTop;
  ui.drawing=true;
  drawMonth(); drawStatus(); drawSave();
  put('tabs',Object.entries(TABS[ui.role]).map(([k,v])=>`<button data-act="tab" data-tab="${k}" data-name="${v}"${k===ui.tab?' class="on" aria-current="page"':''}>${v.replace(' Schedule','<span class="only-wide"> Schedule</span>')}</button>`).join(''));
  $('tabs').className=ui.role; document.body.dataset.screen=ui.tab;
  ui.stale=ui.typing; if(!ui.typing && putScreen() && id && $(id)) $(id).focus({preventScroll:true}); // a list that is open, or half typed, isn't drawn away
  $('out').hidden=!hasPaper(); ui.drawing=false; if(ui.box && !(document.activeElement && document.activeElement.id===boxId(ui.box))){ ui.box=null; ui.typing=false; } if(ui.tab==='edit') aim();
  if(menu && $('show-list')) $('show-list').scrollTop=down;
  const again=wrap && $(wrap.id); if(again && again!==wrap && shown.at===ui.year+ui.month){ again.scrollLeft=left; again.scrollTop=top; } // sorting or marking a day doesn't move a long table
  shown.at=ui.year+ui.month;
  if(ui.jump) toDay();
}
// The box for the workbook is always the same one, so drawing the page again doesn't empty it
const toolForm=$('tool-form'), toolFile=$('tool-file');
function putScreen(){
  const new_=put('screen',SCREENS[ui.tab]()), here=$('tool-form-here'), busy=isBusy() || namesBusy();
  if(here && toolForm.parentNode!==here) here.append(toolForm); toolForm.hidden=!here; toolFile.disabled=busy;
  document.querySelectorAll('.tools select, .tool-side .lists button').forEach(x=>{ x.disabled=busy; });
  const q=ui.tab==='tools' && tool.which==='upload' && up.preview && !isPhone()?unanswered()[0]:null, who=q?up.preview.month+q.name:''; // the day of the next question comes into view
  if(who!==shown.asked){ shown.asked=who; if(q) toFileDay(q.days[0],'nearest'); }
  return new_;
}
function toFileDay(day, block){
  const row=$('up-'+day); if(!row) return;
  document.querySelectorAll('.find').forEach(x=>x.classList.remove('find')); row.classList.add('find'); row.scrollIntoView({block:block || 'center'});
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
  document.body.classList.toggle('no-month',(ui.tab==='off' && ui.role!=='admin') || ui.tab==='tools' || (ui.tab==='my' && !ui.who)); // no month to choose there
}
// Says something only while it is reading, or when that failed
function drawStatus(){
  const k=known('year|'+ui.year), old=k && k.at?' This is the schedule from '+(new Date(k.at).toDateString()===new Date().toDateString()?'':new Date(k.at).toLocaleDateString([], {month:'short', day:'numeric'})+', ')+clock(k.at)+'.':'';
  const reading=isReading('year|'+ui.year) || (ui.tab==='edit' && isReading('month|'+ui.year+'|'+ui.month)) || (ui.tab==='off' && isReading('requests|'+ui.year));
  $('status').className=ui.offline?'bad':''; $('status').hidden=!ui.offline && !(reading && k);
  put('status',ui.offline?`<span>No connection.${esc(old)}</span> <button class="link" data-act="retry">Try again</button>`:'Checking for changes…');
}
function drawSave(){
  const b=bar(), box=$('save-bar'); box.hidden=!b.say; box.className=b.look || '';
  put('save-bar',b.say?`<span role="status">${esc(b.say)}</span>${b.also?`<small role="status">${esc(b.also)}</small>`:''}${b.buttons}`:'');
  document.body.classList.toggle('has-bar',!box.hidden);
}

// ---- reading ----
function read(){
  const t=now(), keys=['roster','year|'+ui.year,'notes|'+ui.year,'year|'+t.year,'notes|'+t.year,'year|'+(t.year+1)]; // next year too: the choice of months needs it
  for(let y=FIRST_YEAR;y<t.year;y++) if(!known('year|'+y)) keys.push('year|'+y);
  if(t.month==='December') keys.push('notes|'+(t.year+1));
  if(ui.tab==='edit' || ui.tab==='off') keys.push('requests|'+ui.year);
  if(ui.tab==='off') keys.push('requests|'+t.year,'requests|'+(t.year+1));
  const all=[...new Set(keys)]; let left=all.length, bad=false;
  all.forEach(k=>fetchNow(k).catch(()=>{ bad=true; }).then(()=>{ ui.offline=bad; left--; draw(); if(!left) ui.jump=false; }));
  if(ui.tab==='edit' && !copy.saving && !(isOpen(ui.year,ui.month) && changes())) openMonth(ui.year,ui.month).then(draw, ()=>{ ui.offline=true; draw(); });
  draw();
}
function go(tab, replace){
  ui.tab=tab; ui.picking=ui.typing=false; ui.jump=tab==='schedule' || tab==='edit'; history[replace?'replaceState':'pushState']({tab:tab},'');
  scrollTo(0,0); draw(); if(tab==='tools') openTool();
}
function openTool(){
  if(!tool.open){ if(!isPhone()) $('gate-pw').focus(); return; }
  if(tool.which==='upload'){ if(isWaiting()) preview(up.tab); } else if(!nm.review) showNames();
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
let after=null;
function open(html){ ask.innerHTML=html; ask.classList.toggle('roomy',html.startsWith('<div class="listing wide"')); if(!ask.open) ask.showModal(); }
function leaving(then, stays){
  const n=changes(); if(!n || stays){ then(); return; }
  after=then;
  open(`<h2>${esc(copy.month)} has ${n===1?'1 change that isn’t':n+' changes that aren’t'} saved.</h2><button class="btn" data-act="askSave">Save ${esc(copy.month)}</button><button class="btn plain" data-act="askThrow">Discard ${n===1?'it':'them'}</button><button class="btn plain" data-act="closeAsk">Stay here</button>`);
}
function leavingOff(then){ // the same for days off
  const n=offCount(); if(!n){ then(); return; }
  after=then;
  open(`<h2>${n===1?'1 day isn’t':n+' days aren’t'} saved.</h2><button class="btn" data-act="offSaveGo">Save</button><button class="btn plain" data-act="offThrow">Discard ${n===1?'it':'them'}</button><button class="btn plain" data-act="closeAsk">Stay here</button>`);
}
// Pressing outside a box closes it like Cancel. The press has to start there too, so selecting text doesn't close it
let began=false;
const outside=e=>{ const r=ask.getBoundingClientRect(); return e.target===ask && (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom); };
ask.addEventListener('pointerdown',e=>{ began=outside(e); });
ask.addEventListener('click',e=>{ if(began && outside(e) && !ui.clash.length) ask.close(); });
ask.addEventListener('cancel',e=>{ if(ui.clash.length) e.preventDefault(); }); // each clash needs an answer
ask.addEventListener('close',()=>draw());
window.addEventListener('beforeunload',e=>{ if(ui.typing) document.activeElement.blur(); if(changes() || offCount() || nameAnswers() || isBusy() || namesBusy() || copy.saving || ui.off.save==='saving') e.preventDefault(); });

function save(then, sure){
  after=then || null;
  const odd=sure?[]:[...new Set(changeList().map(c=>c.day))].flatMap(d=>doubts(d).map(x=>short(copy.year,copy.month,d)+': '+x+'.'));
  if(odd.length){ open(`<h2>Is this right?</h2><p>${odd.map(esc).join('<br>')}</p><div class="buttons"><button class="btn" data-act="closeAsk">Go back</button><button class="btn plain" data-act="saveAnyway">Save it</button></div>`); return; }
  if(!copy.shifts.length && changeList().length && !confirm(`${copy.month} would have no shifts at all. Save it empty?`)) return;
  const listed=new Set((known('roster')||{value:[]}).value), people=[...new Set(copy.shifts.map(e=>e.name))].filter(x=>ui.fine.includes(x) && !listed.has(x)); // the Starters tab gets these, so the next upload knows them
  const was=/saved$/.test(ui.save)?'':ui.save; ui.save='saving'; draw();
  saveMonth(people).then(()=>{ Object.assign(ui,{save:'saved', savedAt:Date.now(), savedMonth:copy.month}); draw(); if(then) then(); }, e=>{ Object.assign(ui,{save:codeOf(e.code,was), why:e.message, savedMonth:copy.month}); draw(); });
}
function saveDays(then){
  const was=ui.off.save; ui.off.save='saving'; ui.off.posted=posted(); draw();
  saveOff().then(()=>{ Object.assign(ui.off,{save:'saved', at:Date.now()}); draw(); if(then) then(); }, e=>{ Object.assign(ui.off,{save:codeOf(e.code,was), why:e.message}); draw(); });
}
const CODES=['NOT_SENT','BUSY','CHANGED','INVALID','PARTIAL','NO_BACKUP'], codeOf=(c,was)=>c==='SIGN_IN'?was:c==='NOT_ALLOWED'?'INVALID':CODES.includes(c)?c:'UNSURE'; // signed out: as it was before, so it can be done again after signing in
function askClashes(){
  const c=ui.clash[0]; if(!c){ ask.close(); return; }
  const say=x=>c.note?x?'“'+x+'”':'no note':x?x.name+' '+x.shift:'open';
  open(`<h2>${esc(short(copy.year,copy.month,c.day)+', '+c.course+' '+(c.note?'note':c.slot))}</h2><p>It is now <b>${esc(say(c.theirs))}</b>. You put <b>${esc(say(c.now))}</b>.</p><button class="btn" data-act="clash" data-use="theirs">Keep ${esc(say(c.theirs))}</button><button class="btn plain" data-act="clash" data-use="mine">Use ${esc(say(c.now))}</button>`);
}

// ---- every tap: data-act names one of these ----
const ACT={
  tab:d=>{ go(d.tab); read(); },
  earlier:()=>step(-1),
  later:()=>step(1),
  today:()=>toMonth(now().year,now().month),
  retry:()=>read(),
  notListed:()=>{ stay({who:'', asked:true}); go('schedule'); },
  notMe:()=>leavingOff(()=>{ ui.who=''; go(ui.tab,true); }),
  signOut:()=>leavingOff(()=>leaving(()=>{ closeMonth(); everythingChanged(); forget(); location.reload(); })),
  day:d=>{ switchDay(Number(d.year),d.month,d.name,Number(d.day)); if(ui.off.save!=='saving') ui.off.save=''; draw(); },
  moreMonths:()=>{ ui.months+=6; draw(); },
  offSort:d=>{ const s=ui.offSort; ui.offSort={by:d.by, down:s.by===d.by?!s.down:d.by!=='name'}; draw(); },
  offSave:()=>saveDays(),
  offSaveGo:()=>{ ask.close(); saveDays(after); },
  offThrow:()=>{ ask.close(); discardOff(); ui.off.save=''; after(); },
  offClose:()=>{ ui.off.save=''; draw(); },
  offDiscard:()=>{ const n=offCount(); open(`<h2>Discard ${n===1?'this day':'these '+n+' days'}?</h2><p>Days off go back to what was saved before.</p><button class="btn" data-act="offDiscardAll">Discard ${n===1?'it':'them'}</button><button class="btn plain" data-act="closeAsk">Keep ${n===1?'it':'them'}</button>`); },
  offDiscardAll:()=>{ discardOff(); ui.off.save=''; ask.close(); },
  sort:d=>{ ui.sort={by:d.by, down:ui.sort.by===d.by?!ui.sort.down:d.by!=='name'}; draw(); },
  notes:()=>{ startList('notes'); open(listForm()); },
  shifts:()=>{ startList('shifts'); open(listForm()); },
  print:()=>{ toPaper(); print(); },
  download:()=>toExcel(),
  noteForm:d=>{ open(noteForm(Number(d.day) || ui.lastBox && ui.lastBox.day || ui.day || 1)); $('note-text').focus(); },
  putNote:d=>{ const c=noteChanges().find(x=>x.day===Number(d.day) && x.course===d.course); (c.course?[c.course]:['Links','Harbor']).forEach(k=>setNote(c.day,k,c.was)); draw(); if(changes()) open(changesForm()); else ask.close(); },
  nextOpen:()=>{ // the next day after the last one that was filled
    const all=needing(copy.year,copy.month), at=ui.lastBox, to=all.find(x=>at && x.day>at.day) || all[0]; if(!to) return;
    const box={...to, slot:'Early'}, el=$(boxId(box)); if(!el) return; if(!isPhone()){ el.focus(); return; }
    ui.lastBox=box; el.scrollIntoView({block:'center'}); document.querySelectorAll('.find').forEach(x=>x.classList.remove('find')); el.classList.add('find');
  },
  pick:d=>typing.pick(d.name),
  useName:d=>{ // the name of someone new, or the one that was meant
    const busy=othersThatDay(asking,d.name)[0]; if(busy){ open(`<h2>${esc(d.name)} already works ${esc(busy.course+' '+busy.slot)} that day.</h2><button class="btn" data-act="closeAsk">Close</button>`); return; }
    if(!names().includes(d.name)) ui.fine.push(d.name);
    ask.close(); typing.place(asking,d.name);
  },
  // Tools
  tool:d=>{ tool.which=d.which; draw(); openTool(); },
  showDay:d=>toFileDay(d.day),
  upRetry:()=>preview(up.tab),
  upPublish:()=>publish(),
  upCheck:()=>up.unsure(),
  upClose:()=>{ toolFile.value=''; closeUpload(); },
  upUndoNow:()=>{ if(ask.open) ask.close(); undoUpload(); },
  upUndo:()=>changedSince().then(changed=>open(`<h2>Undo this upload?</h2><p>${esc(up.preview.month+' '+up.preview.year)} goes back to how it was before.</p>${changed===false?'':`<p><b>${changed?esc(up.preview.month)+' was changed after you published it. Those changes are removed too.':'Anything changed after you published it is removed too.'}</b></p>`}<button class="btn" data-act="upUndoNow">Undo it</button><button class="btn plain" data-act="closeAsk">Keep it</button>`)),
  seeMonth:()=>{ const p=up.preview; go('schedule'); toMonth(p.year,p.month); },
  nmShow:()=>showNames(),
  nmClose:()=>closeNames(),
  nmCheck:()=>nm.unsure(),
  nmDiscard:()=>discardNames(),
  nmPreview:()=>previewNames().then(showPreview),
  nmSave:()=>{ if(ask.open) ask.close(); saveNames().then(showPreview); },
  nmUndoNow:()=>{ if(ask.open) ask.close(); undoNames(); },
  nmUndo:()=>open(`<h2>Undo the last change?</h2><p>The old names come back in every month.</p><button class="btn" data-act="nmUndoNow">Undo it</button><button class="btn plain" data-act="closeAsk">Keep it</button>`),
  nameSort:d=>{ const s=nameTable.sort; nameTable.sort={by:d.by, down:s.by===d.by?!s.down:d.by!=='name'}; draw(); },
  openCheck:d=>{ const c=nm.review.checks[d.i]; leaving(()=>{ go('edit'); toMonth(Number(c.year),c.month); if(c.day) ui.day=Number(c.day); }, copy.month===c.month && copy.year===Number(c.year)); },
  saveAnyway:()=>{ ask.close(); save(after,true); },
  discard:()=>{ const n=changes(); open(`<h2>Discard ${n===1?'this change':'these '+n+' changes'}?</h2><p>${esc(copy.month)} goes back to what everyone sees now.</p><button class="btn" data-act="discardAll">Discard ${n===1?'it':'them'}</button><button class="btn plain" data-act="closeAsk">Keep ${n===1?'it':'them'}</button>`); },
  discardAll:()=>{ discardChanges(); forgetUndo(); ui.save=''; ask.close(); read(); },
  closeBar:()=>{ ui.save=''; forgetSave(); drawSave(); },
  undoSave:()=>open(`<h2>Undo this save?</h2><p>${esc(ui.savedMonth)} goes back to how it was before you saved it at ${clock(ui.savedAt)}.</p><button class="btn" data-act="undoNow">Undo it</button><button class="btn plain" data-act="closeAsk">Keep it</button>`),
  undoNow:()=>{ const was=ui.save; if(ask.open) ask.close(); ui.save='undo saving'; draw(); undoSave().then(()=>{ ui.save='undo saved'; forgetUndo(); draw(); },e=>{ ui.save=e.code==='SIGN_IN'?was:'undo '+codeOf(e.code); draw(); }); },
  seeChanges:()=>open(changesForm()),
  putBack:d=>{ const c=changeList().find(x=>x.day===Number(d.day) && x.course===d.course && x.slot===d.slot); setShift(c.day, c.course, c.slot, c.was?c.was.name:'', c.was?c.was.shift:''); draw(); if(changes()) open(changesForm()); else ask.close(); },
  save:()=>save(),
  moveToNew:()=>{ const wait=moveToNew(); ui.save='moving'; draw(); wait.then(clash=>{ ui.save=''; ui.clash=clash; forgetUndo(); everythingChanged(); draw(); if(clash.length) askClashes(); }, e=>{ ui.save=e.code==='SIGN_IN'?'CHANGED':'NOT_SENT'; draw(); }); },
  clash:d=>{ const c=ui.clash.shift(); if(d.use==='mine') if(c.note) setNote(c.day,c.course,c.now); else setShift(c.day, c.course, c.slot, c.now?c.now.name:'', c.now?c.now.shift:''); askClashes(); },
  askSave:()=>{ ask.close(); save(after); },
  askThrow:()=>{ ask.close(); closeMonth(); ui.save=''; after(); },
  closeAsk:()=>ask.close()
};
const again=id=>{ open(listForm()); $(id).focus(); }, listOpen=()=>ask.open && !!ask.querySelector('.listing');
function toPaper(){ const p=paper(listOpen()); document.body.classList.toggle('on-paper',!!p); $('paper').innerHTML=p?paperPage(p):''; }
window.addEventListener('beforeprint',toPaper); // also for Ctrl+P
function toExcel(){
  const {year,month,tab,role}=ui; if(listOpen()){ download(listed.what==='notes'?notesFile(listTitle(),year,listNotes()):shiftsFile(listTitle(),year,listShifts())); return; }
  if(tab==='hours'){ download(hoursFile(year)); return; }
  const edit=tab==='edit', make=()=>download(monthFile(year,month,edit,edit && isOpen(year,month) && changes()>0,role==='admin')); if(role==='admin') fetchNow('requests|'+year).then(make,make); else make(); // without the days off when they can't be read
}
function showPreview(ready){ if(ready) open(namesPreview()); }
const CHANGE={
  'tool-file':()=>takeFile(toolFile.files[0]),
  'up-tab':v=>preview(v),
  'list-who':v=>{ listed.who=v; again('list-who'); },
  'list-when':v=>{ listed.year=v==='year'; again('list-when'); },
  'list-course':v=>{ listed.course=v; again('list-course'); },
  month:v=>{ const p=v.split('|'); if(p[1]) toMonth(Number(p[0]),p[1]); else toYear(Number(v)); },
  from:()=>moveEnd(),
  'note-day':v=>{ open(noteForm(Number(v))); $('note-text').focus(); },
  'off-who':v=>{ ui.offWho=v; draw(); },
  'show-pw':()=>{ $('login-pw').type=$('show-pw').checked?'text':'password'; }
};
const SUBMIT={
  'gate-form':()=>trySignIn('gate','That password didn’t work. Check capital letters.').then(got=>{
    if(got && got.role!=='tools'){ $('gate-error').textContent='That isn’t the upload password.'; $('gate-pw').select(); } else if(got){ stay(got); tool.open=true; draw(); openTool(); }
  }),
  'spell-form':()=>{ const to=tidy($('spell-name').value); if(!to){ $('spell-say').textContent='Type the name first.'; return; } rename($('spell-form').dataset.from,to); ask.close(); },
  login:()=>trySignIn('login','That password didn’t work. Check capital letters, or ask the scheduler for it.').then(got=>{ if(got) enter(got); }),
  'who-form':()=>{ ui.who=$('my-name').value; stay({who:ui.who, asked:true}); go(ui.tab==='off'?'off':'my',true); read(); },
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
document.addEventListener('change',e=>{
  const d=e.target.dataset, v=e.target.value;
  if('who' in d) tickWho(d.who,e.target.checked); else if('answer' in d) answer(d.answer,v); else if('likely' in d) pickLikely(nm.review.likely[d.likely],v);
  else if('rename' in d){ if(v!=='?') rename(d.rename,v); else { shown.screen=''; draw(); open(spellForm(d.rename)); $('spell-name').select(); } } else if(CHANGE[e.target.id]) CHANGE[e.target.id](v);
});
toolFile.addEventListener('click',()=>{ toolFile.value=''; }); // otherwise nothing happens when the same workbook is chosen again after fixing it
// A workbook can also be dropped on the page
document.addEventListener('dragover',e=>{ if(ui.tab==='tools') e.preventDefault(); });
document.addEventListener('drop',e=>{ if(ui.tab!=='tools') return; e.preventDefault(); const f=e.dataTransfer.files; if(!tool.open || tool.which!=='upload' || !f.length) return; toolFile.files=f; takeFile(f[0]); });
document.addEventListener('submit',e=>{ e.preventDefault(); SUBMIT[e.target.id](); });
window.addEventListener('popstate',e=>{ if(e.state && ui.role){ if(ask.open && !ui.clash.length) ask.close(); go(e.state.tab,true); read(); } });
document.addEventListener('visibilitychange',()=>{ if(!document.hidden && ui.role) read(); });

tool.draw=draw;

// ---- signing in ----
let me=remembered(); // {role, key, who, asked}
const stay=more=>{ me={...me, ...more}; remember(me); };
// where: 'login' or 'gate', the password box on the screen of Tools. Resolves to {role, key}, or to nothing when it didn't work
async function trySignIn(where, wrong){
  const box=$(where+'-pw'), go=$(where+'-go'), say=text=>{ $(where+'-error').textContent=text; }, label=go.textContent; if(!box.value.trim()){ say('Type the password first.'); box.focus(); return null; }
  say(''); go.disabled=true; go.textContent='One moment…'; // Google takes a second or two
  try { const got=await signIn(box.value.trim()); if(where==='login') box.value=''; return got; }
  catch(e){ say({BAD_PASSWORD:wrong, NOT_SENT:'No connection. Try again.', UNSURE:'The website didn’t answer. Try again.'}[e.code] || e.message); box.select(); return null; }
  finally { go.disabled=false; go.textContent=label; }
}
const unsaved=()=>changes() || offCount() || nameAnswers() || (up.preview && up.state!=='published' && up.state!=='undone');
function enter(got){
  const role=got.role==='starter'?'starter':'admin', back=ui.role;
  if(back && back!==role && unsaved()){ $('login-error').textContent='What you haven’t saved is still here. It needs the same password as before.'; return; }
  stay(got); tool.open=got.role==='tools';
  if(back && back!==role){ location.reload(); return; }
  $('login').hidden=true; $('app').hidden=false; if(!back){ start(got.role); return; }
  draw(); read(); if(ui.clash.length) askClashes(); if(ui.tab==='tools') openTool();
}
// The key has run out, or a password was changed. Nothing on the page is lost: signing in again goes back to it
access.refused=()=>{
  stay({key:''}); if(ask.open) ask.close(); $('app').hidden=true; $('login').hidden=false; $('login-error').textContent='';
  $('login-why').textContent=(ui.tab==='tools' && tool.open?'Please type the upload password again.':'Please type the password again.')+(unsaved()?' What you haven’t saved is still here.':''); $('login-pw').focus();
};

// ---- opening ----
function start(as){
  const t=now(), role=me.role==='starter'?'starter':'admin'; Object.assign(ui,{role:role, who:role==='starter' && me.who || '', year:Math.max(t.year,FIRST_YEAR), month:t.month, day:t.day});
  tool.open=me.role==='tools'; $('login').hidden=true; $('app').hidden=false;
  go(as==='tools'?'tools':role==='admin' || (me.asked && !me.who)?'schedule':'my', true); read();
}
if(me.key) start(); else $('login-pw').focus();
