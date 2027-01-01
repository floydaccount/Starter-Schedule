// The boxes of Edit Schedule. Each shift is the browser's own list. Typing letters jumps to an entry of it, and nothing else can go in.
// Course notes are the only thing that is typed. Otherwise the keys are a spreadsheet's: Enter and the arrows move, Tab goes across, Esc takes back, Delete empties, Ctrl+Z undoes, Ctrl+S saves.
import { COURSES, daysIn } from './data.js';
import { changes, copy, setNote, setShift } from './edit.js';
import { esc } from './escape.js';
import { needsWord, pickTyped, tidy } from './typing-rules.js';
import { LONG, OLD, hours, hoursMap, inARow, isPhone, lately, names, offOn, ui, usualTimes } from './ui.js';
import { COLUMNS, aim, boxId, boxText, inBox } from './view-sheet.js';

const $=id=>document.getElementById(id), isBox=el=>!!el && !!el.classList && el.classList.contains('box'), spot=el=>({day:Number(el.dataset.day), course:el.dataset.course, slot:el.dataset.slot});
const isNote=el=>!!el && !!el.classList && el.classList.contains('note-in'), isFor=el=>!!el && !!el.classList && el.classList.contains('note-for');
let past=[]; // for Ctrl+Z: {month, p, was} for a shift, {month, day, notes:{Links, Harbor}} for a note
export function forgetUndo(){ past=[]; }

// Everyone, by name, with the group they are in for this box
function people(p){
  const y=copy.year, off=offOn(y,copy.month,p.day), near=lately(), of={};
  names().forEach(n=>{ of[n]={lately:near.has(n)}; });
  near.forEach(n=>{ of[n]=of[n] || {lately:true}; }); copy.shifts.forEach(e=>{ of[e.name]={lately:true}; });
  COLUMNS.forEach(c=>{ const e=inBox({day:p.day, ...c}); if(e && !(c.course===p.course && c.slot===p.slot)) of[e.name].why=c.course+' '+c.slot; });
  return Object.keys(of).sort((a,b)=>a.localeCompare(b)).map(name=>({name, why:of[name].why, group:of[name].why?'busy':off.includes(name)?'off':of[name].lately?'free':'other'}));
}

// The whole list is only made for the box someone is in
function fill(el){
  const p=spot(el), e=inBox(p), list=people(p), times=usualTimes(p), map=hoursMap(copy.year,true), h=n=>{ const r=inARow(n,copy.year,copy.month,p.day); return [hours((map[n]||{})[copy.month]),r>=LONG?r+' days in a row':''].filter(Boolean).join(', '); };
  const option=(value,text,more)=>`<option value="${esc(value)}"${more||''}>${esc(text)}</option>`, group=(label,inside)=>inside?`<optgroup label="${esc(label)}"${label===OLD?' class="old"':''}>${inside}</optgroup>`:'';
  const those=(g,label)=>group(label,list.filter(x=>x.group===g && !(e && x.name===e.name)).map(x=>option(x.name+'|'+times[0], x.name+(x.why?', '+x.why:h(x.name)?', '+h(x.name):''), g==='busy'?' disabled':'')).join(''));
  el.innerHTML=option('',{need:'Open',closed:'Closed'}[el.dataset.bare] || 'Nobody')+(e?option(e.name+'|'+(e.shift||''),boxText(e))+group('Hours for '+e.name,times.filter(t=>t!==e.shift).map(t=>option(e.name+'|'+t,e.name+' '+t)).join('')+option('?hours','Other hours…')):'')
    +those('free','Free that day')+those('off','Asked for the day off')+those('busy','Already working')+those('other',OLD)+group('Not in the list',option('?new','Add someone new…'));
  el.value=e?e.name+'|'+(e.shift||''):''; look(el);
}
// A box with nobody in it hides the word Nobody. That goes as soon as there is a name
function look(el){ el.classList.remove('empty','closed','need'); if(!el.value) el.classList.add(el.dataset.bare); }
function show(el, e){ // what was typed, before it goes in the schedule
  const value=e.name+'|'+e.shift; let o=[...el.options].find(x=>x.value===value);
  if(!o){ o=new Option('',value); el.add(o,1); }
  o.textContent=boxText(e); el.value=value; look(el);
}
function say(el, text){ // over the note of that day, until the box is left
  const row=el.closest('tr') && el.closest('tr').querySelector('.noted'); if(!row) return; const old=row.querySelector('.tell'); if(old) old.remove();
  if(text){ const b=document.createElement('b'); b.className='tell'; b.setAttribute('role','alert'); b.textContent=text; row.prepend(b); }
}

function change(p, e){ // e: {name, shift}, or null for nobody
  const was=inBox(p) || null; if(boxText(was)===boxText(e)) return false;
  setShift(p.day, p.course, p.slot, e?e.name:'', e?e.shift:''); past.push({month:copy.year+copy.month, p, was}); ui.save=''; return true;
}
// The note of one line of the sheet: takes it from the courses it was for, and gives it to the chosen ones
export function changeNote(day, had, to, text){
  const was={}, courses=c=>c==='both' || c===''?COURSES:[c]; COURSES.forEach(c=>{ was[c]=copy.notes[day+'|'+c] || ''; });
  if(had) courses(had).forEach(c=>setNote(day,c,'')); if(text) courses(to).forEach(c=>setNote(day,c,text));
  if(COURSES.every(c=>(copy.notes[day+'|'+c] || '')===was[c])) return false;
  past.push({month:copy.year+copy.month, day, notes:was}); ui.save=''; return true;
}
function takeNote(el){
  const line=el.closest('.line'), input=line.querySelector('.note-in'), text=tidy(input.value); ui.typing=false;
  if(input.readOnly) return false;
  if(needsWord(text)){ input.value=input.defaultValue; return false; }
  return changeNote(Number(line.dataset.day), line.dataset.had, line.querySelector('.note-for').value, text);
}
// The place "down" rows and "across" columns further. Enter and Tab go on at the next column or row
function next(p, down, across, on){
  let day=p.day+down, col=COLUMNS.findIndex(c=>c.course===p.course && c.slot===p.slot)+across; const last=daysIn(copy.year,copy.month);
  if(on && col>3){ col=0; day++; } if(on && col<0){ col=3; day--; }
  if(on && down && day>last){ day=1; col++; } if(on && down && day<1){ day=last; col--; }
  return day<1 || day>last || col<0 || col>3?null:{day, ...COLUMNS[col]};
}
const focusOn=p=>{ const el=p && $(boxId(p)); if(el && !isPhone()) el.focus(); }; // on a phone that could open the list again
const isOpenList=el=>{ try { return el.matches(':open'); } catch(e){ return false; } }; // then the keys belong to the list

export function startTyping(draw, save, tick, ask){ // ask(what, place): 'hours' or 'new'
  let typed='', bad=false, pressed=false, waiting=false; // a click must find its button still there, so drawing waits until the mouse is up
  const ready=el=>!el.classList.contains('wait');
  const reset=el=>{ typed=''; bad=false; ui.typing=false; fill(el); };
  // Puts the chosen entry in the schedule. True when that changed something
  const take=el=>{
    const p=spot(el), v=el.value.split('|'), ok=ready(el) && !bad && v[0][0]!=='?'; typed=''; bad=false; ui.typing=false;
    return ok && change(p, v[0]?{name:v[0], shift:v[1]}:null);
  };
  const apply=el=>{
    const p=spot(el), was=inBox(p) || null; fill(el); ui.typing=true; if(!typed){ bad=false; say(el,''); return; }
    const e=pickTyped(typed, people(p), usualTimes(p), was); bad=!!e.no; say(el,e.no || ''); if(!bad) show(el,e);
  };
  document.addEventListener('pointerdown',e=>{ pressed=true; if(e.pointerType!=='mouse' && isBox(e.target) && e.target!==document.activeElement && ready(e.target)) fill(e.target); },true); // a phone may open the list before the box is entered
  ['pointerup','pointercancel'].forEach(k=>document.addEventListener(k,()=>{ pressed=false; if(waiting){ waiting=false; setTimeout(draw); } },true));
  document.addEventListener('mousedown',e=>{
    const el=e.target;
    if(isBox(el)){ if(!ready(el)) e.preventDefault(); else if(el===document.activeElement){ reset(el); ui.typing=true; } }
    else if(ui.box && el.closest('#show-list')) e.preventDefault(); // the box stays chosen while a name is pressed
  });
  document.addEventListener('focusin',e=>{ if(isBox(e.target)){ ui.box=ui.lastBox=spot(e.target); typed=''; bad=false; fill(e.target); ui.typing=pressed; aim(); } }); // pressed: its list opens, and must not be drawn away
  document.addEventListener('focusout',e=>{
    if(ui.drawing || !isBox(e.target)) return;
    const did=take(e.target); ui.box=null; say(e.target,''); if(!isBox(e.relatedTarget)) aim();
    later(did);
  });
  const later=did=>{ if(did || ui.stale){ if(pressed) waiting=true; else setTimeout(draw); } };

  // ---- course notes ----
  const color=line=>{ const text=line.querySelector('.note-in').value.trim(), c=line.querySelector('.note-for').value; line.classList.remove('none','both','links','harbor'); line.classList.add(text?c.toLowerCase() || 'both':'none'); };
  document.addEventListener('input',e=>{
    const el=e.target; if(el.id==='note-text') $('note-say').textContent=''; if(!isNote(el)) return; const line=el.closest('.line'), named=COURSES.filter(c=>el.value.toLowerCase().includes(c.toLowerCase())), to=line.querySelector('.note-for');
    ui.typing=true; say(el,''); if(named.length===1 && !line.dataset.chosen && to.options.length>1) to.value=named[0]; // "Harbor Closed" is for Harbor
    color(line);
  });
  document.addEventListener('focusin',e=>{ if(isNote(e.target)){ say(e.target,''); if(!pressed) e.target.select(); } });
  document.addEventListener('focusout',e=>{
    if(ui.drawing || !(isNote(e.target) || isFor(e.target))) return;
    if(e.relatedTarget && e.target.closest('.line').contains(e.relatedTarget)) return; // from the note to its course
    const text=tidy(e.target.closest('.line').querySelector('.note-in').value), lost=needsWord(text), did=takeNote(e.target); if(lost) asItWas(e.target.closest('.line')); say(e.target,lost?'“'+text+'” needs a word with it':''); later(did);
  });
  document.addEventListener('change',e=>{ if(isFor(e.target)){ const line=e.target.closest('.line'); line.dataset.chosen='1'; color(line); if(takeNote(e.target)) draw(); } });
  const asItWas=line=>{ const input=line.querySelector('.note-in'), to=line.querySelector('.note-for'); input.value=input.defaultValue; to.value=[...to.options].find(o=>o.defaultSelected).value; delete line.dataset.chosen; color(line); };
  const noteAt=(day,i)=>$('note-'+day+'-'+(i||0));
  function noteKey(e, el, key){
    const line=el.closest('.line'), day=Number(line.dataset.day), input=line.querySelector('.note-in'), to=line.querySelector('.note-for');
    const go=(el2)=>{ e.preventDefault(); if(needsWord(tidy(input.value))){ say(input,'Add a word, such as Opens 9:00'); input.focus(); return; } const id=el2 && el2.id; if(takeNote(input)) draw(); if(id && $(id)) $(id).focus(); };
    if(key==='escape'){ asItWas(line); ui.typing=false; say(input,''); input.focus(); input.select(); if(ui.stale) draw(); return; }
    if(key==='enter' && isNote(el) && !line.dataset.had && input.value.trim() && !needsWord(tidy(input.value)) && !COURSES.some(c=>input.value.toLowerCase().includes(c.toLowerCase()))){ e.preventDefault(); to.focus(); return; } // a new note: for which course?
    if(isFor(el) && key.startsWith('arrow') && key!=='arrowleft'){ if(key==='arrowright') e.preventDefault(); return; } // up and down choose the course
    if(key==='enter' || key==='arrowdown') go(noteAt(day+(e.shiftKey?-1:1)) || input);
    else if(key==='arrowup') go(noteAt(day-1) || input);
    else if(key==='arrowleft' && (isFor(el) || input.selectionStart===0)){ if(isFor(el)){ e.preventDefault(); input.focus(); } else go($(boxId({day, ...COLUMNS[3]}))); }
  }
  document.addEventListener('change',e=>{ // chosen in the open list
    const el=e.target; if(!isBox(el)) return; const p=spot(el), what=el.value; pressed=false; waiting=false; typed=''; bad=false;
    if(what[0]==='?'){ reset(el); ask(what.slice(1),p); return; }
    take(el); if(isPhone()) el.blur(); draw();
  });
  document.addEventListener('keydown',e=>{
    const el=e.target, ctrl=e.ctrlKey || e.metaKey, key=e.key.toLowerCase();
    pressed=false; // a list that was opened with the mouse and closed with Esc never says that the mouse is up
    if(ctrl && key==='s' && ui.tab==='edit'){
      e.preventDefault(); if(isNote(el) && needsWord(tidy(el.value))){ say(el,'Add a word, such as Opens 9:00'); return; }
      if(isBox(el)?take(el):(isNote(el) || isFor(el)) && takeNote(el)) draw(); if(changes() && !copy.saving) save(); return; }
    if((isNote(el) || isFor(el)) && !isOpenList(el) && !e.isComposing){
      if(ctrl && key==='z' && !ui.typing){ e.preventDefault(); undo(); } else if(!ctrl && !e.altKey) noteKey(e,el,key);
      return;
    }
    if(!isBox(el) || isOpenList(el)) return;
    if(ctrl && key==='z'){ e.preventDefault(); if(typed) { reset(el); say(el,''); } else undo(); return; }
    if(ctrl || (e.altKey && key!=='arrowdown')) return;
    if(key==='f4' || e.altKey || (key===' ' && !typed)){ if(!ready(el)) e.preventDefault(); else { reset(el); ui.typing=true; } return; } // opens the list
    const go={enter:[e.shiftKey?-1:1,0,true], tab:[0,e.shiftKey?-1:1,true], arrowdown:[1,0], arrowup:[-1,0], arrowleft:[0,-1], arrowright:[0,1]}[key];
    if(go){
      const to=next(spot(el),...go); if(!to && key==='tab') return; // out of the sheet
      e.preventDefault(); if(bad){ typed=''; bad=false; ui.typing=false; return; } // what was typed isn't in the list, so it stays here to try again
      const note=!to && key==='arrowright' && 'note-'+el.dataset.day+'-0'; if(take(el)) draw();
      if(note) $(note).focus(); else focusOn(to || spot(el)); return;
    }
    if(['home','end','pageup','pagedown'].includes(key)){ e.preventDefault(); return; } // these would change the entry
    if(key==='escape'){ reset(el); say(el,''); if(ui.stale) draw(); return; }
    if(!ready(el)) { if(key.length===1) e.preventDefault(); return; }
    if(key==='delete' || (key==='backspace' && !typed)){ e.preventDefault(); typed=''; bad=false; ui.typing=false; say(el,''); if(change(spot(el),null)) draw(); return; }
    if(key==='backspace'){ e.preventDefault(); typed=typed.slice(0,-1); apply(el); return; }
    if(key.length===1){ e.preventDefault(); typed+=key; apply(el); }
  });
  const undo=()=>{ const last=past.pop(); if(!last || last.month!==copy.year+copy.month) return;
    if(last.notes){ COURSES.forEach(c=>setNote(last.day,c,last.notes[c])); ui.save=''; draw(); const n=noteAt(last.day); if(n) n.focus(); return; }
    setShift(last.p.day, last.p.course, last.p.slot, last.was?last.was.name:'', last.was?last.was.shift:''); ui.save=''; draw(); focusOn(last.p); };
  const place=(p, name, shift)=>{ const was=inBox(p); typed=''; bad=false; ui.typing=false; change(p,{name, shift:shift || was && was.shift || usualTimes(p)[0]}); draw(); };

  return { place(p, name, shift){ place(p,name,shift); focusOn(p); },
    // A name pressed in the panel goes in the chosen box. With no box chosen it is like its tick
    pick(name){
      const p=ui.box; if(!p){ tick(name,!ui.show.includes(name)); return; }
      const who=people(p).find(x=>x.name===name); if(who.why){ say($(boxId(p)),name+' already works '+who.why); return; }
      place(p,name); focusOn(next(p,1,0,true) || p);
    } };
}
