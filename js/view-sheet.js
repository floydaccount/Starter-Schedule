// Edit Schedule on a computer: a sheet laid out like the workbook, with a row for each day. Every box is a list to choose from.
// js/sheet-typing.js fills the list of the box someone is in. Only course notes are typed.
import { COURSES, SLOTS, dateOf, dayOf, daysIn } from './data.js';
import { changeList, copy, isOpen, noteChanges } from './edit.js';
import { esc } from './escape.js';
import { DAYS, closedOn, dayNotes, isNow, isPast, monthShifts, names, needing, notesOf, offOn, short, ui, yearShifts } from './ui.js';

export const COLUMNS=COURSES.flatMap(course=>SLOTS.map(slot=>({course, slot})));
export const boxId=p=>'box-'+p.day+'-'+COLUMNS.findIndex(c=>c.course===p.course && c.slot===p.slot);
export const inBox=p=>(copy.shifts||[]).find(e=>dayOf(e)===p.day && e.course===p.course && e.slot===p.slot);
export const boxText=e=>e?(e.name+' '+(e.shift||'')).trim():'';

// What looks wrong on one day, as short sentences. Nobody ever worked twice in a day so far, and a name nobody knows is usually a typo
export function doubts(d){
  const y=copy.year, m=copy.month, here=(copy.shifts||[]).filter(e=>dayOf(e)===d), off=offOn(y,m,d), all=[...new Set(here.map(e=>e.name))], known=new Set(names().concat(yearShifts(y).map(e=>e.name),ui.fine));
  return all.filter(n=>here.filter(e=>e.name===n).length>1).map(n=>n+' is on twice')
    .concat(all.filter(n=>off.includes(n)).map(n=>n+' asked off'), all.filter(n=>!known.has(n)).map(n=>n+' isn’t in the list'));
}

export function sheet(who){
  const {year,month}=ui, all=monthShifts(year,month,true), open=isOpen(year,month), ready=open && !copy.saving, notes=notesOf(year,month,true), needs=needing(year,month), changed=open?changeList().map(c=>[c.day,c.course,c.slot].join()):[], noted=open?noteChanges().map(c=>c.day):[];
  let h='<table class="sheet"><thead><tr><th class="d">Day</th>'+COLUMNS.map(c=>`<th class="${c.course.toLowerCase()}">${c.course} ${c.slot}</th>`).join('')+'<th class="a">Asked off</th><th>Course notes</th></tr></thead><tbody>';
  for(let d=1;d<=daysIn(year,month);d++){
    const here=all.filter(e=>dayOf(e)===d), off=offOn(year,month,d), past=isPast(year,month,d), wrong=open && (!past || changed.some(c=>c.startsWith(d+',')))?doubts(d):[], odd=wrong.filter(w=>!w.endsWith(' asked off')), wd=dateOf(year,month,d).getDay();
    h+=`<tr class="${isNow(year,month,d)?'today ':''}${wd===0?'week':''}"><th scope="row">${DAYS[wd].slice(0,3)} ${d}</th>`+COLUMNS.map(c=>{
      const p={day:d, ...c}, e=here.find(x=>x.course===c.course && x.slot===c.slot), empty=!here.some(x=>x.course===c.course) && c.slot===SLOTS[0], need=empty && needs.length<8 && needs.some(x=>x.day===d) && !closedOn(year,month,d,c.course,true);
      const cls=(e?'full':'')+(changed.includes([d,c.course,c.slot].join())?' changed':'')+(e && wrong.some(w=>w.startsWith(e.name+' '))?' wrong':'')+(e && who.length?who.includes(e.name)?' me':' dim':'');
      const none=need?'Open':empty && closedOn(year,month,d,c.course,true)?'Closed':'Nobody', bare={Open:'need', Closed:'closed', Nobody:'empty'}[none];
      return `<td class="${c.course.toLowerCase()}"><select class="box ${cls}${ready?'':' wait'}${e?'':' '+bare}" data-bare="${bare}" id="${boxId(p)}" data-day="${d}" data-course="${c.course}" data-slot="${c.slot}" data-name="${esc(e?e.name:'')}" aria-label="${esc(short(year,month,d)+', '+c.course+' '+c.slot)}"><option value="">${none}</option>${e?`<option value="${esc(e.name+'|'+(e.shift||''))}" selected>${esc(boxText(e))}</option>`:''}</select></td>`;
    }).join('')+`<td class="a">${off.map(n=>here.some(e=>e.name===n)?`<b>${esc(n)}</b>`:esc(n)).join(', ')}</td>`
      +`<td class="noted">${odd.length?`<div class="odd"><b>${esc(odd.join(', '))}</b>`:''}${noteBoxes(d,notes.filter(n=>Number(n.day)===d),ready,noted.includes(d))}${odd.length?'</div>':''}</td></tr>`;
  }
  return h+'</tbody></table>';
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
