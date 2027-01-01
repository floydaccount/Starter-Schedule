// What every screen shares: where the person is, the shifts to show, and the short pieces of text.
import { COURSES, MONTHS, SLOTS, dateOf, dayOf, daysIn, inOrder, known, shiftHours } from './data.js';
import { copy, isOpen } from './edit.js';
import { esc } from './escape.js';

export const FIRST_YEAR=2026;
export const DAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
export const ui={
  role:'', who:'', tab:'', year:0, month:'',
  day:0, jump:false,              // the day a phone opens the list at, until everything is read or the person scrolls
  show:[], picking:false,         // Schedule: the names ticked in Show, none for everyone, and whether that menu is open
  sort:{by:'total', down:true},   // Hours: 'name', a month or 'total'
  months:6, offWho:'',            // Days Off: how many months a starter sees, and on a phone whose days the scheduler is marking
  offSort:{by:'name', down:false}, off:{save:'', why:'', at:0, posted:''}, // 'name', 'off', 'hours' or a day, and how saving days off went
  box:null, lastBox:null, typing:false, // Edit Schedule: the box someone is in, the last one, and whether something is being chosen in it
  drawing:false, stale:false,     // stale: the screen wasn't drawn because of that
  fine:[],                        // new names the scheduler said are right
  offline:false, save:'', why:'', savedAt:0, savedMonth:'', clash:[]
};

// The same widths as in css/site.css: a phone, and a screen with room for a panel beside the month
export const isPhone=()=>matchMedia('(max-width:999px)').matches, hasRoom=()=>matchMedia('(min-width:1280px)').matches;

export function now(){ const d=new Date(); return {year:d.getFullYear(), month:MONTHS[d.getMonth()], day:d.getDate()}; }
export const isNow=(y,m,d)=>{ const t=now(); return t.year===y && t.month===m && (d===undefined || t.day===d); };
export const isPast=(y,m,d)=>dateOf(y,m,d)<new Date(new Date().setHours(0,0,0,0));
export const short=(y,m,d)=>DAYS[dateOf(y,m,d).getDay()].slice(0,3)+' '+m.slice(0,3)+' '+d;
export const clock=at=>new Date(at).toLocaleTimeString([], {hour:'numeric', minute:'2-digit'}).replace(/ ?[AP]M/i,'');

// The shifts of a year as everyone sees them. With "mine" the scheduler's changes that aren't saved are in it, which only Edit Schedule shows
export function yearShifts(y,mine){
  const all=(known('year|'+y)||{value:[]}).value.filter(e=>e.name);
  if(!mine || !copy.shifts || copy.year!==y) return all;
  return all.filter(e=>e.month!==copy.month).concat(copy.shifts.map(e=>({...e, month:copy.month})));
}
export function monthShifts(y,m,mine){ return mine && isOpen(y,m)?copy.shifts:yearShifts(y).filter(e=>e.month===m); }
export function notesOf(y,m,mine){
  if(mine && isOpen(y,m)) return Object.keys(copy.notes).map(k=>({month:m, day:Number(k.split('|')[0]), course:k.split('|')[1], note:copy.notes[k]})).sort((a,b)=>a.day-b.day || COURSES.indexOf(a.course)-COURSES.indexOf(b.course));
  return ((known('notes|'+y)||{value:[]}).value).filter(n=>n.month===m);
}
export const offOn=(y,m,d)=>{ const all=((known('requests|'+y)||{value:{}}).value)[m]||{}; return Object.keys(all).filter(n=>(all[n]||[]).includes(d)).sort(); };
// Everyone in the list of starters, and anyone who has shifts
export const names=()=>{ const t=new Date().getFullYear(); return [...new Set(((known('roster')||{value:[]}).value).concat([ui.year,t,t+1].flatMap(y=>yearShifts(y).map(e=>e.name))))].sort(); };

// A day off can only be added for someone in the list of starters
export const isListed=n=>!known('roster') || known('roster').value.includes(n);

// The months to choose from: every one with a schedule and the next one, plus the one we are in and the one on screen
export function monthList(){
  const at=new Set(), t=now(), number=(y,m)=>y*12+MONTHS.indexOf(m);
  for(let y=FIRST_YEAR;y<=t.year+1;y++){
    yearShifts(y).forEach(e=>{ if(MONTHS.includes(e.month)) at.add(number(y,e.month)); });
    const off=(known('requests|'+y)||{value:{}}).value; if(ui.tab==='off') MONTHS.forEach(m=>{ if(y>=t.year && Object.values(off[m]||{}).some(d=>d.length)) at.add(number(y,m)); }); // months someone asked for already
  }
  at.add(number(t.year,t.month)); at.add(Math.max(...at)+1); at.add(number(ui.year,ui.month));
  return [...at].sort((a,b)=>a-b).map(i=>({year:Math.floor(i/12), month:MONTHS[i%12]}));
}

// {name: {month: {h, n}}}
export function hoursMap(y,mine){
  const map={};
  yearShifts(y,mine).forEach(e=>{ const p=map[e.name]=map[e.name]||{}, c=p[e.month]=p[e.month]||{h:0,n:0}; c.h+=shiftHours(String(e.shift||'')); c.n++; });
  return map;
}
export const hours=c=>c&&c.n?`${Math.round(c.h*10)/10}h (${c.n})`:'';

// Everyone with a shift in the last 30 days or still to come. The others are old names, or people who stopped, and go at the end of every list of names
export const OLD='No shifts in the last 30 days';
export function lately(){
  const t=now(), from=dateOf(t.year,t.month,t.day)-30*864e5, out=new Set(); [-1,0,1].forEach(i=>yearShifts(t.year+i,true).forEach(e=>{ if(dateOf(t.year+i,e.month,dayOf(e))>=from) out.add(e.name); })); return out;
}
// How many days in a row someone works when they work this day too, across the turn of a month. Three has never happened so far
export const LONG=3;
export function inARow(name, y, m, d){
  const works=at=>yearShifts(at.getFullYear(),true).some(e=>e.name===name && e.month===MONTHS[at.getMonth()] && dayOf(e)===at.getDate()); let n=1;
  [-1,1].forEach(step=>{ for(let i=step;works(new Date(y,MONTHS.indexOf(m),d+i));i+=step) n++; }); return n;
}
// The notes of one day
export const notesOn=(y,m,d,mine)=>notesOf(y,m,mine).filter(n=>Number(n.day)===d);
// A note such as "Harbor Closed" means nobody is needed there. "Harbor Closed 10:00" is only part of the day
export function closedOn(y,m,d,course,mine){
  return notesOn(y,m,d,mine).some(n=>{ const t=String(n.note||''), named=COURSES.filter(c=>t.toLowerCase().includes(c.toLowerCase())); return /\bclosed\b/i.test(t) && !/\d/.test(t) && (named.length?named.includes(course):n.course===course); });
}

// The regular times for this kind of shift, the usual one of these months first. Times that were only used once or twice aren't in it.
// p: {course, slot} in the open month
export function usualTimes(p){
  const n={}, often={}, at=copy.year*12+MONTHS.indexOf(copy.month);
  [copy.year-1,copy.year].forEach(y=>yearShifts(y,true).forEach(e=>{
    if(!/^\d+(:30)?-\d+(:30)?$/.test(e.shift||'')) return; const far=Math.abs(y*12+MONTHS.indexOf(e.month)-at);
    often[e.shift]=(often[e.shift]||0)+1;
    n[e.shift]=(n[e.shift]||0)+(e.slot===p.slot?1000:1)*(e.course===p.course?1.1:1)*(far?1/far/far:50);
  }));
  const all=Object.keys(n).filter(t=>often[t]>2).sort((a,b)=>n[b]-n[a]); return all.length?all:p.slot===SLOTS[0]?['7-3']:['9-6'];
}

// Days from today on when a course that is open has nobody: [{day, course}]. Fewer than four people can be the whole plan, so that isn't a gap
export function needing(y,m){
  const list=monthShifts(y,m,true), out=[]; if(!list.length) return out;
  for(let d=1;d<=daysIn(y,m);d++){ const c=isPast(y,m,d)?'':COURSES.find(k=>!list.some(e=>e.course===k && dayOf(e)===d) && !closedOn(y,m,d,k,true)); if(c) out.push({day:d, course:c}); }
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

// Course notes for one day: [{text, course}]. The same note for both courses is there once, with course ''
export function dayNotes(list){
  const by={}; list.forEach(n=>{ const text=String(n.note||'').trim(); if(text) (by[text]=by[text]||[]).push(n.course); });
  return Object.keys(by).map(text=>({text, course:new Set(by[text]).size===1?by[text][0]:''}));
}
// The same as lines filled with the course's color, or half green and half blue for both
const flag='<svg class="flag" viewBox="0 0 16 20" aria-hidden="true"><path d="M3 19V2l11 4-11 5"/></svg>';
export function noteLines(list){
  return dayNotes(list).map(({text,course})=>`<p class="note ${course?esc(course.toLowerCase()):'both'}">${flag}<span><span class="sr">${esc(course||'Links and Harbor')}: </span>${esc(text)}</span></p>`).join('');
}

// Who works on one day: Links first, then Harbor, a line for each shift. "o" can hold who (names that stand out, the others fade),
// changed (["4,Links,Early"]), wrong (names nobody knows yet) and noOpen (the list isn't everyone that day)
export function crew(list, y, m, d, o){
  const anyone=monthShifts(y,m).length>0;
  return '<div class="crew">'+COURSES.map(c=>`<div>`+SLOTS.map(s=>{
    const here=list.filter(e=>e.course===c && e.slot===s), changed=(o.changed||[]).includes([d,c,s].join());
    const line=(cls,inside)=>`<p class="s ${c.toLowerCase()} ${cls}${changed?' changed':''}"><span class="sr">${c} ${s}</span>${inside}</p>`;
    if(here.length) return here.map(e=>line((o.wrong||[]).includes(e.name)?'wrong':o.who && o.who.length?(o.who.includes(e.name)?'me':'dim'):'',`<b>${esc(e.name)}</b><span>${esc(e.shift||'?')}</span>`)).join('');
    // A course with nobody needs someone. An empty early or late one next to a filled one is normal, so nothing is said about it
    return anyone && !o.noOpen && !isPast(y,m,d) && (changed || (s===SLOTS[0] && !list.some(e=>e.course===c) && !closedOn(y,m,d,c)))?line('open','<b>Open</b>'):'';
  }).join('')+'</div>').join('')+'</div>';
}

// Instead of a screen while nothing of it is known, or "text" when there really is nothing. An empty month is never shown before it was read
export const unread=y=>!known('year|'+y);
export const waiting=what=>`<p class="empty">${ui.offline?what[0].toUpperCase()+what.slice(1)+' can’t be shown without a connection.':'Getting '+what+'…'}</p>`;
export const nothing=text=>unread(ui.year)?waiting('the schedule'):`<p class="empty">${esc(text)}</p>`;
