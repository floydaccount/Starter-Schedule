// Fixing one shift: who has it, who could take it, and what is not saved yet.
import { MONTHS, SLOTS, dayOf } from './data.js';
import { changeList, copy } from './edit.js';
import { esc } from './escape.js';
import { hours, hoursMap, names, offOn, short, square, ui, yearShifts } from './ui.js';

export const inSlot=p=>copy.shifts.find(e=>dayOf(e)===p.day && e.course===p.course && e.slot===p.slot);
const say=x=>x?x.name+' '+x.shift:'open';

// The two times used most for this kind of shift, early one first
export function usualTimes(p){
  const n={}; yearShifts(copy.year).filter(e=>e.slot===p.slot && e.shift).forEach(e=>{ n[e.shift]=(n[e.shift]||0)+(e.course===p.course?1.1:1)*(e.month===copy.month?3:1); });
  const all={}; yearShifts(copy.year).filter(e=>e.shift).forEach(e=>{ all[e.shift]=(all[e.shift]||0)+1; });
  const most=o=>Object.keys(o).sort((a,b)=>o[b]-o[a]), top=most(n).slice(0,2);
  return [...new Set((top.length?top:p.slot===SLOTS[0]?['7-3']:['9-6']).concat(most(all).slice(0,2)))].slice(0,3);
}

export function fixPanel(){
  const p=ui.panel, y=copy.year, m=copy.month, back=`<button class="back" data-act="closePanel">‹ Back to ${esc(m)}</button>`;
  if(!copy.shifts) return back;
  if(p.changes) return back+'<h2>Not saved yet</h2>'+(changeList().map(c=>`<div class="change"><p><b>${esc(short(y,m,c.day)+', '+c.course+' '+c.slot)}</b><br>${esc(say(c.was))} → <b>${esc(say(c.now))}</b></p><button class="btn plain" data-act="putBack" data-day="${c.day}" data-course="${c.course}" data-slot="${c.slot}">Put back</button></div>`).join('')||'<p class="quiet">Nothing is waiting. Everything is saved.</p>');

  const e=inSlot(p), was=changeList().find(c=>c.day===p.day && c.course===p.course && c.slot===p.slot), times=usualTimes(p), time=e?e.shift:p.time||times[0];
  const map=hoursMap(y), busy=copy.shifts.filter(x=>dayOf(x)===p.day), off=offOn(y,m,p.day), i=MONTHS.indexOf(m);
  const c=n=>(map[n]||{})[m], h=n=>c(n)?c(n).h:0;
  const beside=n=>[p.day-1,p.day+1].filter(d=>copy.shifts.some(x=>x.name===n && dayOf(x)===d)).map(d=>short(y,MONTHS[i],d).slice(0,3)).join(' and ');
  const person=(n,extra,cls)=>`<button class="person${e&&e.name===n?' on':''} ${cls||''}" data-act="give" data-name="${esc(n)}"><span class="mark">${e&&e.name===n?'✓':cls==='asked'?square():''}</span><b>${esc(n)}</b><span>${hours(c(n))||'0h (0)'}</span><small>${esc(extra)}</small></button>`;
  const everyone=[...new Set(names().concat(copy.shifts.map(x=>x.name)))], working=n=>busy.filter(x=>x.name===n && x!==e);
  const idle=everyone.filter(n=>!working(n).length && !off.includes(n) && !(e && e.name===n)), free=idle.filter(c).sort((a,b)=>h(a)-h(b)||a.localeCompare(b)), none=idle.filter(n=>!c(n));
  const taken=everyone.filter(n=>working(n).length && !(e && e.name===n)), asked=off.filter(n=>!working(n).length && !(e && e.name===n));
  const ask=p.both?`<div class="ask-in"><p><b>${esc(p.both)} already has ${esc(working(p.both).map(x=>x.course+' '+x.slot).join(' and '))} that day.</b></p><button class="btn" data-act="moveHere">Move ${esc(p.both)} here</button><button class="btn plain" data-act="giveBoth">Give ${esc(p.both)} both</button></div>`:'';
  return back+`<h2>${esc(short(y,m,p.day))}, <span class="${p.course.toLowerCase()}">${esc(p.course+' '+p.slot)}</span></h2>
  <p class="now">Now: <b>${esc(say(e))}</b>${was?', was '+esc(say(was.was)):''}</p>
  <p class="label">Time</p><div class="times">${[...new Set(times.concat(time))].map(t=>`<button class="chip${t===time?' on':''}" data-act="time" data-time="${esc(t)}">${esc(t)}</button>`).join('')}<button class="chip" data-act="otherTime">Other</button></div>`
  +(p.other?`<div class="add"><input id="other-time" placeholder="such as 10-6" aria-label="Other time"><button class="btn" data-act="setOther">Use this time</button></div>`:'')
  +ask+`<p class="label">Who takes it?</p>${e?person(e.name,off.includes(e.name)?'asked for this day off':'','now'):''}<h3>Free that day, fewest hours first</h3>${free.map(n=>person(n, beside(n)&&'works '+beside(n))).join('')||'<p class="quiet">Nobody</p>'}`
  +(asked.length?`<h3>Asked for this day off</h3>${asked.map(n=>person(n,'','asked')).join('')}`:'')
  +(taken.length?`<h3>Already working that day</h3>${taken.map(n=>person(n,working(n).map(x=>x.course+' '+x.slot).join(', '))).join('')}`:'')
  +(none.length?`<h3>Free, no shifts in ${esc(m)}</h3>${none.map(n=>person(n,'')).join('')}`:'')
  +`<div class="more">${e?'<button class="btn plain" data-act="leaveOpen">Leave this shift open</button>':''}<button class="btn plain" data-act="addNew">Add someone not listed</button></div>`
  +(p.adding?`<div class="add"><input id="new-name" placeholder="Name" aria-label="Name"><button class="btn" data-act="addName">Add</button></div>${p.near?`<div class="ask-in"><p><b>Is this one of them?</b></p>${p.near.map(n=>`<button class="btn plain" data-act="give" data-name="${esc(n)}">${esc(n)}</button>`).join('')}<button class="btn plain" data-act="reallyNew">No, a new person</button></div>`:''}`:'');
}
