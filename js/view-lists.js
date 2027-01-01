// Course notes and shift list: a month or the whole year as a list, for the page's <dialog>, for paper and for Excel.
import { COURSES, MONTHS, SLOTS, dateOf, dayOf, daysIn, inOrder, known, shiftHours } from './data.js';
import { copy, isOpen } from './edit.js';
import { esc } from './escape.js';
import { DAYS, dayNotes, hours, hoursMap, isPhone, monthShifts, names, notesOf, ui, unread, waiting, yearShifts } from './ui.js';

// What the list shows. who: '' for everyone, '*' for the people ticked in Show, or a name. year: the whole year. course: '' for both
export const listed={what:'', who:'', year:false, course:''};
export function listButtons(){ const off=unread(ui.year)?' disabled':''; return `<button class="btn plain" data-act="notes"${off}>Course notes</button><button class="btn plain" data-act="shifts"${off}>Shift list</button>`; }
export const outButtons=ready=>`<button class="btn plain" data-act="print"${ready?'':' disabled'}>Print</button><button class="btn plain" data-act="download" title="Download an Excel file"${ready?'':' disabled'}>Download</button>`;
export function startList(what){ const n=ui.tab==='my'?[ui.who]:ui.show; Object.assign(listed,{what, who:!n.length?'':n.length>1?'*':n[0], year:false, course:''}); }

const mine=()=>ui.tab==='edit', people=()=>listed.who==='*'?ui.show:listed.who?[listed.who]:[];
const weekday=(m,d)=>DAYS[dateOf(ui.year,m,d).getDay()].slice(0,3)+' '+d;
export function listShifts(){
  const who=people(), all=listed.year?yearShifts(ui.year,mine()):monthShifts(ui.year,ui.month,mine()).map(e=>({...e, month:ui.month}));
  return all.filter(e=>(!who.length || who.includes(e.name)) && (!listed.course || e.course===listed.course)).sort((a,b)=>MONTHS.indexOf(a.month)-MONTHS.indexOf(b.month) || dayOf(a)-dayOf(b) || inOrder(a,b));
}
export function listNotes(){ // [{month, day, course or '' for both, text}]
  return (listed.year?MONTHS:[ui.month]).flatMap(month=>{ const all=notesOf(ui.year,month,mine()); return Array.from({length:daysIn(ui.year,month)},(_,i)=>i+1).flatMap(day=>dayNotes(all.filter(n=>Number(n.day)===day)).map(n=>({month, day, ...n}))); });
}
const when=()=>listed.year?'all of '+ui.year:ui.month+' '+ui.year;
export const listTitle=()=>listed.what==='notes'?'Course notes, '+when():(listed.who==='*'?ui.show.join(', '):listed.who || (listed.course?listed.course+' shifts':'Shifts'))+', '+(listed.who && listed.course?listed.course+', ':'')+when();

// ---- the choices above the list ----
function choices(){
  const option=(v,text,on)=>`<option value="${esc(v)}"${on?' selected':''}>${esc(text)}</option>`, select=(id,say,inside)=>`<select id="${id}" aria-label="${say}">${inside}</select>`;
  const time=select('list-when','Month or year',option('month',ui.month+' '+ui.year,!listed.year)+option('year','All of '+ui.year,listed.year)); if(listed.what==='notes') return `<div class="choices">${time}</div>`;
  const works=new Set((listed.year?yearShifts(ui.year,mine()):monthShifts(ui.year,ui.month,mine())).map(e=>e.name)), all=names(), person=n=>option(n,n,n===listed.who), none=all.filter(n=>!works.has(n));
  return `<div class="choices">${select('list-who','Starter',option('','Everyone',!listed.who)+(ui.tab!=='my' && ui.show.length>1?option('*',ui.show.join(', '),listed.who==='*'):'')+all.filter(n=>works.has(n)).map(person).join('')+(none.length?`<optgroup class="old" label="No shifts in ${listed.year?ui.year:ui.month}">${none.map(person).join('')}</optgroup>`:''))}${time}${select('list-course','Course',option('','Both courses',!listed.course)+COURSES.map(c=>option(c,c,c===listed.course)).join(''))}</div>`;
}

// ---- the list itself ----
const split=list=>MONTHS.filter(m=>list.some(x=>x.month===m)).map(m=>({m, rows:list.filter(x=>x.month===m)}));
const perMonth=(list,columns,line,extra)=>split(list).map(({m,rows})=>(listed.year?`<tr class="mon"><th colspan="${columns}">${m}${extra?extra(m):''}</th></tr>`:'')+line(m,rows)).join('');
function notesTable(){
  return `<table class="list"><tbody>${perMonth(listNotes(),3,(m,rows)=>rows.map(n=>`<tr class="${n.course?esc(n.course.toLowerCase()):'both'}"><th scope="row">${weekday(m,n.day)}</th><td>${esc(n.course||'Both')}</td><td>${esc(n.text)}</td></tr>`).join(''))}</tbody></table>`;
}
function shiftTable(all){ // a line for each shift: one person, or a phone
  const several=people().length!==1, map=hoursMap(ui.year,mine()), sum=m=>!several && !listed.course?`<span>${hours((map[listed.who]||{})[m])}</span>`:'';
  return `<table class="list shifts"><tbody>${perMonth(all,several?4:3,(m,rows)=>rows.map(e=>`<tr class="${esc(e.course.toLowerCase())}"><th scope="row">${weekday(m,dayOf(e))}</th>${several?`<td>${esc(e.name)}</td><td>${esc(e.course)}</td>`:`<td>${esc(e.course+' '+e.slot)}</td>`}<td>${esc(e.shift||'?')}</td></tr>`).join(''),sum)}</tbody></table>`;
}
// Several people on a computer: a line for each day. A month is in two halves side by side, so nothing wraps and little has to scroll
function dayTable(all){
  const columns=COURSES.filter(c=>!listed.course || c===listed.course).flatMap(c=>SLOTS.map(s=>[c,s]));
  const head=`<thead><tr><th>Day</th>${columns.map(([c,s])=>`<th class="${c.toLowerCase()}">${c} ${s}</th>`).join('')}</tr></thead>`;
  const line=(m,rows)=>[...new Set(rows.map(dayOf))].map(d=>`<tr><th scope="row">${weekday(m,d)}</th>${columns.map(([c,s])=>{ const e=rows.filter(x=>dayOf(x)===d && x.course===c && x.slot===s); return `<td${e.length?` class="${c.toLowerCase()}"`:''}>${esc(e.map(x=>x.name+' '+(x.shift||'?')).join(', '))}</td>`; }).join('')}</tr>`);
  if(listed.year) return `<table class="days">${head}<tbody>${perMonth(all,columns.length+1,(m,rows)=>line(m,rows).join(''))}</tbody></table>`;
  const rows=line(ui.month,all), half=rows.length>12?Math.ceil(rows.length/2):rows.length, table=part=>`<table class="days">${head}<tbody>${part.join('')}</tbody></table>`;
  return `<div class="halves">${table(rows.slice(0,half))}${half<rows.length?table(rows.slice(half)):''}</div>`;
}
function totals(all){ // hours of the people asked for, or of everyone together
  const n=all.length, who=people(), by=who.map(x=>[x,all.filter(e=>e.name===x)]).filter(x=>x[1].length), time=list=>hours(list.reduce((t,e)=>({h:t.h+shiftHours(e.shift||''), n:t.n+1}),{h:0,n:0}));
  return n?`<p class="totals">${by.length>1?by.map(x=>`<b>${esc(x[0])}</b> ${time(x[1])}`).join(', '):`<b>Total</b> ${time(all)}`}</p>`:'';
}
export function listBody(paper){
  if(listed.what==='notes' && !known('notes|'+ui.year)) return waiting('the course notes');
  if(listed.what==='notes') return listNotes().length?notesTable():`<p class="empty">No course notes in ${listed.year?ui.year:esc(ui.month)}.</p>`;
  const all=listShifts(); if(!all.length) return `<p class="empty">No shifts in ${listed.year?ui.year:esc(ui.month)}.</p>`;
  return (people().length!==1 && (paper || !isPhone())?dayTable(all):shiftTable(all))+totals(all);
}
export function listForm(){
  const edit=listed.what==='notes' && mine() && isPhone() && isOpen(ui.year,ui.month) && !copy.saving, wide=listed.what==='shifts' && people().length!==1 && !isPhone() && listShifts().length;
  return `<div class="listing${wide?' wide':''}"><h2>${listed.what==='notes'?'Course notes':'Shift list'}</h2>${choices()}${listBody()}<div class="buttons">${edit?'<button class="btn plain" data-act="noteForm">Add or change</button>':outButtons(listed.what==='notes'?listNotes().length>0:listShifts().length>0)}<button class="btn" data-act="closeAsk">Close</button></div></div>`;
}
