// What every screen shares: where the person is, the shifts to show, and the scorecard drawings.
import { COURSES, MONTHS, dateOf, dayOf, daysIn, inOrder, isReading, known, shiftHours } from './data.js';
import { copy, isOpen } from './edit.js';
import { esc } from './escape.js';

export const FIRST_YEAR=2026;
export const DAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
export const ui={
  role:'', who:'', tab:'', year:0, month:'',
  day:0,          // the day the month card points at
  whole:false,    // phone: the whole month instead of one week
  show:'',        // Schedule: '' everyone, '*' course notes only, or a name
  picker:0,       // the year of the month chooser, 0 when closed
  panel:null,     // the shift being fixed, or the list of changes
  sort:'hours', opened:'',
  offline:false, save:'', savedAt:0, clash:[]
};

export function now(){ const d=new Date(); return {year:d.getFullYear(), month:MONTHS[d.getMonth()], day:d.getDate()}; }
export const isNow=(y,m,d)=>{ const t=now(); return t.year===y && t.month===m && (d===undefined || t.day===d); };
export const isPast=(y,m,d)=>dateOf(y,m,d)<new Date(new Date().setHours(0,0,0,0));
export const short=(y,m,d)=>DAYS[dateOf(y,m,d).getDay()].slice(0,3)+' '+m.slice(0,3)+' '+d;
export const clock=at=>new Date(at).toLocaleTimeString([], {hour:'numeric', minute:'2-digit'}).replace(/ ?[AP]M/i,'');

// The shifts of a year, with the scheduler's own changes in the month that is open
export function yearShifts(y){
  const all=(known('year|'+y)||{value:[]}).value.filter(e=>e.name);
  if(!copy.shifts || copy.year!==y) return all;
  return all.filter(e=>e.month!==copy.month).concat(copy.shifts.map(e=>({...e, month:copy.month})));
}
export function monthShifts(y,m){ return isOpen(y,m)?copy.shifts:yearShifts(y).filter(e=>e.month===m); }
export function notesOf(y,m,d){ return ((known('notes|'+y)||{value:[]}).value).filter(n=>n.month===m && (!d || Number(n.day)===d)); }
export function askedOff(y,m){ return (known('requests|'+y+'|'+m)||{value:{}}).value; }
export const offOn=(y,m,d)=>Object.keys(askedOff(y,m)).filter(n=>(askedOff(y,m)[n]||[]).includes(d)).sort();
export const names=()=>[...((known('roster')||{value:[]}).value)].sort();

// {name: {month: {h, n}}}
export function hoursMap(y){
  const map={};
  yearShifts(y).forEach(e=>{ const p=map[e.name]=map[e.name]||{}, c=p[e.month]=p[e.month]||{h:0,n:0}; c.h+=shiftHours(String(e.shift||'')); c.n++; });
  return map;
}
export const hours=c=>c&&c.n?`${Math.round(c.h*10)/10}h (${c.n})`:'';

// Days from today on when a course has nobody. One person on each course can be the whole plan, so fewer than four isn't a gap
export function needing(y,m){
  const list=monthShifts(y,m), out=[]; if(!list.length) return out;
  for(let d=1;d<=daysIn(y,m);d++) if(!isPast(y,m,d) && COURSES.some(c=>!list.some(e=>e.course===c && dayOf(e)===d))) out.push(d);
  return out;
}

// Shifts still to come for one person, across the turn of the year
export function coming(who){
  const t=now(), h=new Date().getHours(), out=[];
  [t.year,t.year+1].forEach(y=>yearShifts(y).filter(e=>e.name===who).forEach(e=>{
    const d=dayOf(e); if(isPast(y,e.month,d)) return;
    if(isNow(y,e.month,d)){ const p=String(e.shift).split('-').map(parseFloat); if(h>=(p[1]<=p[0]?p[1]+12:p[1])) return; }
    out.push({...e, y, d});
  }));
  return out.sort((a,b)=>dateOf(a.y,a.month,a.d)-dateOf(b.y,b.month,b.d) || inOrder(a,b));
}

// ---- drawings: a pencil ring around a day you work, a pencil square around a day you asked off ----
export const ring=course=>`<svg class="ring ${course.toLowerCase()}" viewBox="0 0 48 48" aria-hidden="true"><path pathLength="100" d="M31 6C19 2 7 9 5 22c-2 12 7 21 20 21 11 0 19-8 18-20C42 12 34 5 21 7"/></svg>`;
export const square=()=>'<svg class="ring square" viewBox="0 0 48 48" aria-hidden="true"><path pathLength="100" d="M7 8c11-2 23 0 34-1 1 11-1 23 0 34-12 1-23-1-34 0C6 30 8 19 7 6"/></svg>';
export const flag='<svg class="flag" viewBox="0 0 16 20" aria-hidden="true"><path d="M3 19V2l11 4-11 5"/></svg>';

// Marks: {rings: {day: course}, flags: [days], needs: [days], off: [days]}
export function monthCard(y,m,marks,week){
  const first=dateOf(y,m,1).getDay(), n=daysIn(y,m), at=Math.min(ui.day||1,n);
  let from=1, to=n, blank=first;
  if(week){ const s=at-dateOf(y,m,at).getDay(); from=Math.max(1,s); to=Math.min(n,s+6); blank=from-s; }
  let h='<div class="card-grid">'+DAYS.map(d=>`<span class="dow" title="${d}">${d[0]}</span>`).join('')+'<span></span>'.repeat(blank);
  for(let d=from;d<=to;d++){
    const course=marks.rings&&marks.rings[d], needs=marks.needs&&marks.needs.includes(d), note=marks.flags&&marks.flags.includes(d);
    h+=`<button class="date${isNow(y,m,d)?' today':''}${needs?' needs':''}${week&&d===at?' at':''}" data-act="jump" data-day="${d}" aria-label="${esc(short(y,m,d))}${course?', you work':''}${needs?', needs someone':''}${note?', course note':''}">`
      +(course?ring(course):'')+(marks.off&&marks.off.includes(d)?square():'')+`<span>${d}</span>`+(note?flag:'')+'</button>';
  }
  return h+'</div>';
}

export function syncLine(){
  const key='year|'+ui.year, k=known(key), when=k&&k.at?(new Date(k.at).toDateString()===new Date().toDateString()?clock(k.at):new Date(k.at).toLocaleDateString([], {month:'short', day:'numeric'})+' at '+clock(k.at)):'';
  if(ui.offline) return `<p class="sync bad">No connection. ${k?'This is the schedule from '+esc(when||'earlier')+'.':"Can't reach the schedule."} <button class="link" data-act="retry">Try again</button></p>`;
  if(isReading(key)) return `<p class="sync">${k?'This may be a little old. Checking for changes…':'Getting the schedule…'}</p>`;
  return k?`<p class="sync">Up to date at ${esc(when)}</p>`:'';
}

export const noteLine=n=>`<p class="note">${flag}<span><b class="${esc(n.course.toLowerCase())}">${esc(n.course)}:</b> ${esc(n.note)}</span></p>`;
export const shiftText=e=>`<span class="sh"><span class="time">${esc(e.shift||'?')}</span> <b>${esc(e.name)}</b></span>`;
export const inCourses=list=>COURSES.map(c=>[c, list.filter(e=>e.course===c).sort(inOrder)]);
