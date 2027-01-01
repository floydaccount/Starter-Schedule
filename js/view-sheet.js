// Edit Schedule: a sheet laid out like the workbook, with a row for each day. Every box is a list to choose from.
// js/sheet-typing.js fills the list of the box someone is in. Only course notes are typed.
import { COURSES, SLOTS, dateOf, dayOf, daysIn } from './data.js';
import { changeList, copy, isOpen, noteChanges } from './edit.js';
import { esc } from './escape.js';
import { DAYS, LONG, closedOn, dayNotes, inARow, isNow, isPast, monthShifts, names, needing, noteLines, notesOf, offOn, short, ui, yearShifts } from './ui.js';

export const COLUMNS=COURSES.flatMap(course=>SLOTS.map(slot=>({course, slot})));
export const boxId=p=>'box-'+p.day+'-'+COLUMNS.findIndex(c=>c.course===p.course && c.slot===p.slot);
export const inBox=p=>(copy.shifts||[]).find(e=>dayOf(e)===p.day && e.course===p.course && e.slot===p.slot);
export const boxText=e=>e?(e.name+' '+(e.shift||'')).trim():'';

// What looks wrong on one day, as short sentences. Nobody ever worked twice in a day so far, and a name nobody knows is usually a typo
export function doubts(d){
  const y=copy.year, m=copy.month, here=(copy.shifts||[]).filter(e=>dayOf(e)===d), off=offOn(y,m,d), all=[...new Set(here.map(e=>e.name))], known=new Set(names().concat(yearShifts(y).map(e=>e.name),ui.fine));
  return all.filter(n=>here.filter(e=>e.name===n).length>1).map(n=>n+' is on twice')
    .concat(all.map(n=>[n,inARow(n,y,m,d)]).filter(x=>x[1]>=LONG).map(x=>x[0]+' works '+x[1]+' days in a row'),all.filter(n=>off.includes(n)).map(n=>n+' asked off'), all.filter(n=>!known.has(n)).map(n=>n+' isn’t in the list'));
}

// What both layouts need: the boxes of a day, and what is wrong that day
function days(who){
  const {year,month}=ui, all=monthShifts(year,month,true), open=isOpen(year,month), ready=open && !copy.saving, notes=notesOf(year,month,true), needs=needing(year,month), changed=open?changeList().map(c=>[c.day,c.course,c.slot].join()):[], noted=open?noteChanges().map(c=>c.day):[];
  return Array.from({length:daysIn(year,month)},(_,i)=>i+1).map(d=>{
    const here=all.filter(e=>dayOf(e)===d), off=offOn(year,month,d), past=isPast(year,month,d), wrong=open && (!past || changed.some(c=>c.startsWith(d+',')))?doubts(d):[], wd=dateOf(year,month,d).getDay();
    const box=c=>{
      const p={day:d, ...c}, e=here.find(x=>x.course===c.course && x.slot===c.slot), empty=!here.some(x=>x.course===c.course) && c.slot===SLOTS[0], need=empty && needs.length<8 && needs.some(x=>x.day===d) && !closedOn(year,month,d,c.course,true);
      const cls=(e?'full':'')+(changed.includes([d,c.course,c.slot].join())?' changed':'')+(e && wrong.some(w=>w.startsWith(e.name+' '))?' wrong':'')+(e && who.length?who.includes(e.name)?' me':' dim':'');
      const none=need?'Open':empty && closedOn(year,month,d,c.course,true)?'Closed':'Nobody', bare={Open:'need', Closed:'closed', Nobody:'empty'}[none];
      return `<select class="box ${cls}${ready?'':' wait'}${e?'':' '+bare}" data-bare="${bare}" id="${boxId(p)}" data-day="${d}" data-course="${c.course}" data-slot="${c.slot}" data-name="${esc(e?e.name:'')}" aria-label="${esc(short(year,month,d)+', '+c.course+' '+c.slot)}"><option value="">${none}</option>${e?`<option value="${esc(e.name+'|'+(e.shift||''))}" selected>${esc(boxText(e))}</option>`:''}</select>`;
    };
    return {d, box, ready, here, weekday:DAYS[wd].slice(0,3), sunday:wd===0, today:isNow(year,month,d), off, notes:notes.filter(n=>Number(n.day)===d), noted:noted.includes(d),
      asked:off.map(n=>here.some(e=>e.name===n)?`<b>${esc(n)}</b>`:esc(n)).join(', '), odd:wrong.filter(w=>!w.endsWith(' asked off')).join(', ')};
  });
}
export function sheet(who){
  return '<table class="sheet"><thead><tr><th class="d">Day</th>'+COLUMNS.map(c=>`<th class="${c.course.toLowerCase()}">${c.course} ${c.slot}</th>`).join('')+'<th class="a">Asked off</th><th>Course notes</th></tr></thead><tbody>'
    +days(who).map(x=>`<tr class="${x.today?'today ':''}${x.sunday?'week':''}"><th scope="row">${x.weekday} ${x.d}</th>`+COLUMNS.map(c=>`<td class="${c.course.toLowerCase()}">${x.box(c)}</td>`).join('')+`<td class="a">${x.asked}</td>`
      +`<td class="noted">${x.odd?`<div class="odd"><b>${esc(x.odd)}</b>`:''}${noteBoxes(x.d,x.notes,x.ready,x.noted)}${x.odd?'</div>':''}</td></tr>`).join('')+'</tbody></table>';
}
// The same boxes on a phone: Links left and Harbor right, early above late. Pressing one opens the phone's own list of names
export function daySheet(who){
  return `<div class="cal sheet${who.length?' one':''}">`+days(who).map(x=>`<article class="day${x.today?' today':''}${x.here.some(e=>who.includes(e.name))?' mine':''}" id="day-${x.d}"><h3><span class="wd">${x.weekday} </span>${x.d}${x.today?'<span class="sr"> today</span>':''}</h3>`
    +`<div class="notes">${x.notes.length?`<button class="note-at${x.noted?' changed':''}" data-act="noteForm" data-day="${x.d}"${x.ready?'':' disabled'}>${noteLines(x.notes)}</button>`:''}${x.odd?`<p class="bad-text">${esc(x.odd)}</p>`:''}${x.asked?`<p class="off">Asked off: ${x.asked}</p>`:''}</div>`
    +(x.notes.length?'':`<button class="link add-note${x.noted?' changed':''}" data-act="noteForm" data-day="${x.d}" aria-label="${esc('Add a course note, '+short(ui.year,ui.month,x.d))}"${x.ready?'':' disabled'}>Note</button>`)
    +`<div class="crew">${COURSES.map(c=>`<div class="${c.toLowerCase()}">${COLUMNS.filter(k=>k.course===c).map(x.box).join('')}</div>`).join('')}</div></article>`).join('')+'</div>';
}

// The course note of a day, and the course it is for. In all the old schedules no day had two different ones, but when one does each has its own line
function noteBoxes(d, list, ready, changed){
  const lines=dayNotes(list), said=short(ui.year,ui.month,d); if(!lines.length) lines.push({text:'', course:''});
  return lines.map((l,i)=>`<div class="line ${!l.text?'none':l.course?l.course.toLowerCase():'both'}${changed?' changed':''}" data-day="${d}" data-had="${l.text?l.course||'both':''}"><input class="note-in" id="note-${d}-${i}" value="${esc(l.text)}" maxlength="80" autocomplete="off" aria-label="${esc('Course note, '+said)}"${ready?'':' readonly'}>`
    +`<select class="note-for" id="for-${d}-${i}" aria-label="${esc('Course of the note, '+said)}"${ready?'':' disabled'}>${(lines.length>1?[l.course]:['']).concat(lines.length>1?[]:COURSES).map(c=>`<option value="${esc(c)}"${c===l.course?' selected':''}>${esc(c||'Both')}</option>`).join('')}</select></div>`).join('');
}

// For the box that is being filled: who can't work that day, in the panel, and where else its person works, in the sheet
export function aim(){
  const p=ui.box, e=p && inBox(p), off=p?offOn(copy.year,copy.month,p.day):[], busy={};
  if(p) COLUMNS.forEach(c=>{ const x=inBox({day:p.day, ...c}); if(x && !(c.course===p.course && c.slot===p.slot)) busy[x.name]=c.course+' '+c.slot; });
  document.querySelectorAll('#show-list .who').forEach(row=>{
    const n=row.dataset.name, why=busy[n] || (off.includes(n)?'Asked off':''); row.classList.toggle('cant',!!why); row.querySelector('small').textContent=why || row.dataset.hours;
  });
  document.querySelectorAll('.sheet .box').forEach(b=>b.classList.toggle('same',!!e && b.dataset.name===e.name));
}
