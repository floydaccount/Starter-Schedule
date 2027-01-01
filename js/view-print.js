// What goes on paper. Print gives the screen someone is on, laid out to fit: a calendar, the sheet of Edit Schedule, the hours, the days off or an open list.
import { COURSES, MONTHS, SLOTS, dateOf, dayOf, daysIn } from './data.js';
import { changes, isOpen } from './edit.js';
import { esc } from './escape.js';
import { isOff } from './off.js';
import { DAYS, closedOn, dayNotes, hours, hoursMap, monthShifts, names, notesOn, now, ui, unread } from './ui.js';
import { listBody, listTitle } from './view-lists.js';
import { COLUMNS } from './view-sheet.js';

const count=(y,m)=>Array.from({length:daysIn(y,m)},(_,i)=>i+1), cls=n=>n.course?n.course.toLowerCase():'both', note=n=>`<p class="n ${cls(n)}">${esc((n.course?'':'Both: ')+n.text)}</p>`;

// The month, with everyone's hours under it. With names, only their shifts are dark
function calendar(who){
  const {year,month}=ui, all=monthShifts(year,month), blank='<td class="no"></td>', first=dateOf(year,month,1).getDay(), days=count(year,month);
  const day=d=>{
    const here=all.filter(e=>dayOf(e)===d);
    return `<td><b class="d">${d}</b>${dayNotes(notesOn(year,month,d)).map(note).join('')}${COURSES.map(c=>{ const l=SLOTS.flatMap(s=>here.filter(e=>e.course===c && e.slot===s)); return l.length?`<div class="c ${c.toLowerCase()}"><i>${c}</i><div>${l.map(e=>`<p${who.length && !who.includes(e.name)?' class="dim"':''}><span>${esc(e.name)}</span><span>${esc(e.shift||'?')}</span></p>`).join('')}</div></div>`:''; }).join('')}</td>`;
  }, cells=Array(first).fill(blank).concat(days.map(day)); while(cells.length%7) cells.push(blank);
  return `<table class="wall"><thead><tr>${DAYS.map(d=>`<th>${d}</th>`).join('')}</tr></thead><tbody>${Array.from({length:cells.length/7},(_,i)=>`<tr>${cells.slice(i*7,i*7+7).join('')}</tr>`).join('')}</tbody></table>${hoursLine(who,false)}`;
}
function hoursLine(who, mine){
  const map=hoursMap(ui.year,mine), list=(who.length?who:Object.keys(map).sort()).filter(n=>map[n] && map[n][ui.month]), all=list.reduce((t,n)=>({h:t.h+map[n][ui.month].h, n:t.n+map[n][ui.month].n}),{h:0,n:0});
  return list.length?`<h2>Hours (shifts) in ${ui.month}</h2><div class="sums">${list.map(n=>`<p><span>${esc(n)}</span><span>${hours(map[n][ui.month])}</span></p>`).join('')}${list.length>1?`<p><b>${who.length?'Together':'Everyone'}</b><b>${hours(all)}</b></p>`:''}</div>`:'';
}
function sheet(){ // a row for each day, like the workbook
  const {year,month}=ui, all=monthShifts(year,month,true);
  return `<table class="rows"><thead><tr><th>Day</th>${COLUMNS.map(c=>`<th class="${c.course.toLowerCase()}">${c.course} ${c.slot}</th>`).join('')}<th>Course notes</th></tr></thead><tbody>${count(year,month).map(d=>{
    const wd=dateOf(year,month,d).getDay();
    return `<tr${wd?'':' class="week"'}><th>${DAYS[wd].slice(0,3)} ${d}</th>${COLUMNS.map(c=>{ const e=all.find(x=>dayOf(x)===d && x.course===c.course && x.slot===c.slot); return `<td class="${e?c.course.toLowerCase():''}">${e?esc(e.name+' '+(e.shift||'')):c.slot===SLOTS[0] && closedOn(year,month,d,c.course,true)?'Closed':''}</td>`; }).join('')}<td>${dayNotes(notesOn(year,month,d,true)).map(note).join('')}</td></tr>`;
  }).join('')}</tbody></table>${hoursLine([],true)}`;
}
function hoursTable(){
  const map=hoursMap(ui.year), list=Object.keys(map).sort(), cell=c=>c&&c.n?`<td>${Math.round(c.h)} <small>(${c.n})</small></td>`:'<td></td>', sum=l=>l.reduce((t,c)=>c?{h:t.h+c.h,n:t.n+c.n}:t,{h:0,n:0});
  return `<table class="rows num"><thead><tr><th>Starter</th>${MONTHS.map(m=>`<th>${m.slice(0,3)}</th>`).join('')}<th>${ui.year}</th></tr></thead><tbody>${list.map(n=>`<tr><th>${esc(n)}</th>${MONTHS.map(m=>cell(map[n][m])).join('')}${cell(sum(Object.values(map[n])))}</tr>`).join('')}<tr class="sum"><th>Everyone</th>${MONTHS.map(m=>cell(sum(list.map(n=>map[n][m])))).join('')}${cell(sum(list.flatMap(n=>Object.values(map[n]))))}</tr></tbody></table>`;
}
function offTable(){ // who asked off, and who works
  const {year,month}=ui, days=count(year,month), all=monthShifts(year,month), map=hoursMap(year), list=names().filter(n=>all.some(e=>e.name===n) || days.some(d=>isOff(year,month,n,d)));
  return `<table class="rows grid"><thead><tr><th>Starter</th>${days.map(d=>`<th>${DAYS[dateOf(year,month,d).getDay()].slice(0,2)}<br>${d}</th>`).join('')}<th>Hours</th></tr></thead><tbody>${list.map(n=>`<tr><th>${esc(n)}</th>${days.map(d=>{ const e=all.find(x=>x.name===n && dayOf(x)===d); return isOff(year,month,n,d)?`<td class="is-off">Off${e?'<br>'+esc(e.shift||'?'):''}</td>`:`<td class="${e?e.course.toLowerCase():''}">${e?esc(e.shift||'?'):''}</td>`; }).join('')}<td>${hours((map[n]||{})[month]).replace('h','')}</td></tr>`).join('')}</tbody></table>`;
}

export const hasPaper=()=>!unread(ui.year) && (ui.tab==='hours' || (ui.tab==='off' && ui.role==='admin') || (['my','schedule','edit'].includes(ui.tab) && (ui.tab!=='my' || !!ui.who) && monthShifts(ui.year,ui.month,ui.tab==='edit').length>0));
// {title, wide, html} for the screen someone is on, or null where the page prints as it is
export function paper(list){
  const {tab,year,month}=ui, who=tab==='my'?[ui.who]:ui.show; if(!(list || hasPaper())) return null;
  if(list) return {title:listTitle(), html:listBody(true)};
  if(tab==='schedule' || (tab==='my' && ui.who)) return {title:(who.length?who.join(', ')+', ':'')+month+' '+year, wide:true, html:calendar(who)};
  if(tab==='edit') return {title:month+' '+year+(isOpen(year,month) && changes()?', with changes that aren’t saved':''), html:sheet()};
  if(tab==='hours') return {title:'Hours (shifts) in '+year, wide:true, html:hoursTable()};
  if(tab==='off' && ui.role==='admin') return {title:'Days off in '+month+' '+year, wide:true, html:offTable()};
  return null;
}
export function paperPage(p){ const t=now(); return `<style>@page{size:letter ${p.wide?'landscape':'portrait'};margin:.4in;}</style><div class="top"><h1>${esc(p.title)}</h1><p>Starter Schedule, printed ${t.month.slice(0,3)} ${t.day}, ${t.year}</p></div>${p.html}`; }
