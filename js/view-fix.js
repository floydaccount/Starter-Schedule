// Fixing one shift, and the list of what is not saved yet. Both are shown in the page's <dialog>.
import { COURSES, SLOTS, dayOf } from './data.js';
import { changeList, copy } from './edit.js';
import { esc } from './escape.js';
import { hours, hoursMap, names, offOn, short, yearShifts } from './ui.js';

const at=(day,course,slot)=>copy.shifts.find(e=>dayOf(e)===day && e.course===course && e.slot===slot);
export const othersThatDay=(p,name)=>copy.shifts.filter(e=>e.name===name && dayOf(e)===p.day && !(e.course===p.course && e.slot===p.slot));
const say=x=>x?x.name+' '+x.shift:'open';

// Every time used this year, the usual ones for this kind of shift first
function usualTimes(p){
  const n={}; yearShifts(copy.year,true).filter(e=>e.shift).forEach(e=>{ n[e.shift]=(n[e.shift]||0)+(e.slot===p.slot?1000:1)*(e.course===p.course?1.1:1)*(e.month===copy.month?3:1); });
  const all=Object.keys(n).sort((a,b)=>n[b]-n[a]); return all.length?all:p.slot===SLOTS[0]?['7-3']:['9-6'];
}

// p: {day, course, slot}. Without a course it is the first empty shift of the day
export function fixForm(p){
  const y=copy.year, m=copy.month;
  if(!p.course) COURSES.forEach(c=>SLOTS.forEach(s=>{ if(!p.course && !at(p.day,c,s)) Object.assign(p,{course:c, slot:s}); }));
  const e=at(p.day,p.course,p.slot), map=hoursMap(y,true), c=n=>(map[n]||{})[m], off=offOn(y,m,p.day), times=usualTimes(p), time=e?e.shift:times[0];
  const everyone=[...new Set(names().concat(copy.shifts.map(x=>x.name)))].sort(), left=new Set(everyone);
  const group=(label,keep,extra)=>{
    const list=everyone.filter(n=>left.has(n) && keep(n)); list.forEach(n=>left.delete(n)); if(extra===hours) list.sort((a,b)=>c(a).h-c(b).h || a.localeCompare(b));
    return list.length?`<optgroup label="${esc(label)}">${list.map(n=>`<option value="${esc(n)}"${e && e.name===n?' selected':''}>${esc(n+(extra?', '+(extra===hours?hours(c(n)):extra(n)):''))}</option>`).join('')}</optgroup>`:'';
  };
  const asked=group('Asked for the day off',n=>off.includes(n)), busy=group('Working that day',n=>othersThatDay(p,n).length,n=>othersThatDay(p,n).map(x=>x.course+' '+x.slot).join(' and ')), free=group('Free, fewest hours first',n=>c(n),hours), none=group('Free, no hours in '+m,()=>true);
  return `<form id="fix-form" data-day="${p.day}"><h2>${esc(short(y,m,p.day))}</h2>
  <label>Shift <select id="fix-slot">${COURSES.map(k=>SLOTS.map(s=>`<option value="${k}|${s}"${k===p.course && s===p.slot?' selected':''}>${k} ${s}</option>`).join('')).join('')}</select></label>
  <label>Starter <select id="fix-who"><option value="">Open, nobody yet</option>${free+none+asked+busy}<option id="fix-someone" value="">Someone not listed…</option></select></label>
  <label id="fix-new-row" hidden>Name <input id="fix-new" autocomplete="off"></label>
  <label id="fix-both-row" class="tick" hidden><input type="checkbox" id="fix-both"> <span id="fix-both-say"></span></label>
  <label id="fix-time-row">Time <select id="fix-time">${[...new Set([time].concat(times))].filter(Boolean).map(t=>`<option value="${esc(t)}"${t===time?' selected':''}>${esc(t)}</option>`).join('')}<option id="fix-another" value="">Another time…</option></select></label>
  <label id="fix-other-row" hidden>Such as 10-6 <input id="fix-other" autocomplete="off"></label>
  <p id="fix-say" role="alert"></p><div class="buttons"><button class="btn">Done</button><button type="button" class="btn plain" data-act="closeAsk">Cancel</button></div></form>`;
}

export function changesForm(){
  const y=copy.year, m=copy.month;
  return '<h2>Not saved yet</h2>'+(changeList().map(c=>`<div class="change"><p><b>${esc(short(y,m,c.day)+', '+c.course+' '+c.slot)}</b><br>${esc(say(c.was))} → <b>${esc(say(c.now))}</b></p><button class="btn plain" data-act="putBack" data-day="${c.day}" data-course="${c.course}" data-slot="${c.slot}">Put back</button></div>`).join('')||'<p>Nothing is waiting.</p>')+'<div class="buttons"><button class="btn" data-act="closeAsk">Close</button></div>';
}
