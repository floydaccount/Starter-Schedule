// One month as a calendar, or on a phone as a list of days. Schedule only shows it. Edit Schedule is a sheet to type in on a computer,
// and on a phone the same list with every shift as a button.
import { COURSES, SLOTS, dateOf, dayOf, daysIn, inOrder, known } from './data.js';
import { changeList, copy, isOpen } from './edit.js';
import { esc } from './escape.js';
import { DAYS, crew, dayNotes, hasRoom, hours, hoursMap, isNow, isPhone, lately, monthShifts, names, needing, noteLines, nothing, notesOf, offOn, short, ui } from './ui.js';
import { sheet } from './view-sheet.js';

export const key='<p class="key only-wide"><i class="links"></i>Links <i class="harbor"></i>Harbor</p>';
export const schedule=()=>page(false), editSchedule=()=>page(true);
function page(edit){
  const {year,month}=ui, works=[...new Set(monthShifts(year,month,edit).map(e=>e.name))].sort(), others=names().filter(n=>!works.includes(n));
  if(known('year|'+year) || isOpen(year,month)) ui.show=ui.show.filter(n=>works.includes(n)); // someone with no shifts this month can't be shown
  const map=hoursMap(year,edit), time=n=>hours((map[n]||{})[month]), needs=edit?needing(year,month):[];
  const tick=(n,off)=>`<label${off?' class="off"':''}><input type="checkbox" id="tick-${esc(n)}" data-who="${esc(n)}"${ui.show.includes(n)?' checked':''}${off?' disabled':''}><span>${esc(n)}</span><small>${time(n)}</small></label>`;
  // In Edit Schedule a name can also be pressed, to put it in the chosen box. People without hours are needed there too
  const pick=n=>`<div class="who" data-name="${esc(n)}" data-hours="${time(n)}"><input type="checkbox" id="tick-${esc(n)}" data-who="${esc(n)}" aria-label="Show ${esc(n)}"${ui.show.includes(n)?' checked':''}${works.includes(n)?'':' disabled'}><button data-act="pick" data-name="${esc(n)}"><span>${esc(n)}</span><small>${time(n)}</small></button></div>`;
  const wide=edit && !isPhone(), every=`<label class="every"><input type="checkbox" id="tick-everyone" data-who=""${ui.show.length?'':' checked'}><span>Everyone</span></label>`;
  const near=wide?lately(year,month):null, everyone=wide?[...new Set(works.concat(others))].sort():[], lists=[everyone.filter(n=>near.has(n) || works.includes(n)), everyone.filter(n=>!near.has(n) && !works.includes(n))].filter((l,i)=>!i || l.length);
  const ticks=`<div id="show-list">${every}${wide?lists.map(l=>l.map(pick).join('')).join('<p>Not working lately</p>'):works.map(n=>tick(n)).join('')+(others.length?`<p>No hours</p>${others.map(n=>tick(n,true)).join('')}`:'')}</div>`;
  const need=needs.length?`<button class="btn plain need" data-act="nextOpen"${isOpen(year,month) && !copy.saving?'':' disabled'}>${needs.length===1?'1 day needs':needs.length+' days need'} someone</button>`:'';
  const lines=(wide?'':key)+(edit?`<p class="how">${wide?'Press a box and choose a name, or type its first letters.':'Press a shift to change it, or + to add one.'}</p>`:'');
  const main=wide?sheet(ui.show):calendar(ui.show,edit);
  if(hasRoom()) return `<div class="page beside"><aside class="side" aria-label="Who to show"><div class="lists">${listButtons()}${need}</div>${ticks}${lines}</aside><div class="the-month">${main}</div></div>`;
  const chosen=!ui.show.length?'Everyone':ui.show.length<3?ui.show.join(', '):ui.show.length+' people';
  return `<div class="page"><div class="bar"><details id="show"${ui.picking?' open':''}><summary id="show-summary" aria-label="Show ${esc(chosen)}"><span>${esc(chosen)}</span></summary>${ticks}</details>${listButtons()}</div><div class="under">`
    +(ui.show.length && ui.show.length<4?`<b class="hrs">${ui.show.map(n=>(ui.show.length>1?esc(n)+' ':'')+time(n)).join(', ')}</b>`:'')+need+lines+'</div>'+main+'</div>';
}

// The month itself. With names, their shifts stand out, and a phone lists only the days they work
export function calendar(who, edit){
  const {year,month}=ui, all=monthShifts(year,month,edit), ready=isOpen(year,month) && !copy.saving, notes=notesOf(year,month,edit);
  if(!all.length && !(edit && ready)) return nothing(edit?'Nothing in '+month+' '+year+' yet.':month+' '+year+' isn’t posted yet.');
  const changed=edit && isOpen(year,month)?changeList().map(c=>[c.day,c.course,c.slot].join()):[], first=dateOf(year,month,1).getDay(), n=daysIn(year,month), blank='<span class="blank"></span>';
  let h=`<div class="heads only-phone" aria-hidden="true"><span></span><b class="links">Links</b><b class="harbor">Harbor</b></div><div class="cal${who.length?' one':''}${edit?' edit':''}">`+DAYS.map(d=>`<b class="dow" aria-hidden="true">${d}</b>`).join('')+blank.repeat(first);
  for(let d=1;d<=n;d++){
    const here=all.filter(e=>dayOf(e)===d), off=edit?offOn(year,month,d):[], said=notes.filter(x=>Number(x.day)===d), full=COURSES.every(c=>SLOTS.every(s=>here.some(e=>e.course===c && e.slot===s)));
    h+=`<article class="day${isNow(year,month,d)?' today':''}${here.some(e=>who.includes(e.name))?' mine':''}" id="day-${d}"><h3><span class="wd">${DAYS[dateOf(year,month,d).getDay()].slice(0,3)} </span>${d}${isNow(year,month,d)?'<span class="sr"> today</span>':''}</h3>`
      +`<div class="notes">${noteLines(said)}${off.length?`<p class="off">Off: ${esc(off.join(', '))}</p>`:''}</div>`+(edit && !full?`<button class="plus" data-act="fix" data-day="${d}" title="Add a shift" aria-label="${esc('Add a shift, '+short(year,month,d))}"${ready?'':' disabled'}>+</button>`:'')
      +crew(here,year,month,d,{who, changed, edit, ready})+'</article>';
  }
  return h+blank.repeat((7-(first+n)%7)%7)+'</div>';
}

// ---- the month as a list, for the page's <dialog>: every course note, or the shifts of whoever is shown ----
const whose=()=>ui.tab==='my'?[ui.who]:ui.show; // nobody ticked is everyone
export function listButtons(){ return `<button class="btn plain" data-act="notes">Course notes</button><button class="btn plain" data-act="shifts">Shift list</button>`; }
const weekday=d=>DAYS[dateOf(ui.year,ui.month,d).getDay()].slice(0,3)+' '+d;
function list(title, rows, none, total, more){ // rows: [day, course or '', the other columns]. total: [[name, hours]]
  return `<h2>${esc(title)}</h2>`+(rows.length?`<table class="list${total?' shifts':''}"><tbody>${rows.map(r=>`<tr class="${r[1]?esc(r[1].toLowerCase()):'both'}"><th scope="row">${weekday(r[0])}</th>${r.slice(2).map(x=>`<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody>${total?`<tfoot>${total.map(t=>`<tr><th scope="row" colspan="${rows[0].length-2}">${esc(t[0])}</th><td>${t[1]}</td></tr>`).join('')}</tfoot>`:''}</table>`:`<p>${esc(none)}</p>`)
    +'<div class="buttons">'+(more||'')+'<button class="btn" data-act="closeAsk">Close</button></div>';
}
export function notesList(){
  const {year,month}=ui, edit=ui.tab==='edit', all=notesOf(year,month,edit), rows=[];
  for(let d=1;d<=daysIn(year,month);d++) dayNotes(all.filter(n=>Number(n.day)===d)).forEach(n=>rows.push([d,n.course,n.course||'Both',n.text]));
  return list('Course notes, '+month+' '+year,rows,'No course notes in '+month+'.',null,edit && isPhone() && isOpen(year,month) && !copy.saving?'<button class="btn plain" data-act="noteForm">Add or change</button>':'');
}
export function shiftList(){
  const {year,month}=ui, who=whose(), several=who.length!==1, edit=ui.tab==='edit', map=hoursMap(year,edit), mine=monthShifts(year,month,edit).filter(e=>!who.length || who.includes(e.name)).sort((a,b)=>dayOf(a)-dayOf(b) || inOrder(a,b));
  const title=(several?'Shifts':who[0])+', '+month+' '+year, total=who.map(n=>[several?n:'Total',hours((map[n]||{})[month])]);
  if(several && mine.length && !isPhone()) return wideList(title,mine,total);
  return list(title,mine.map(e=>[dayOf(e),e.course].concat(several?[e.name,e.course]:[e.course+' '+e.slot],e.shift)),'No shifts in '+month+'.',total);
}
// Several people on a computer: a line for each day, in two halves side by side, so nothing wraps and little has to scroll
function wideList(title, all, total){
  const days=[...new Set(all.map(dayOf))], half=days.length>12?Math.ceil(days.length/2):days.length;
  const cell=(d,c,s)=>{ const e=all.filter(x=>dayOf(x)===d && x.course===c && x.slot===s); return `<td${e.length?` class="${c.toLowerCase()}"`:''}>${esc(e.map(x=>x.name+' '+x.shift).join(', '))}</td>`; };
  const table=part=>`<table class="days"><thead><tr><th>Day</th>${COURSES.map(c=>SLOTS.map(s=>`<th class="${c.toLowerCase()}">${c} ${s}</th>`).join('')).join('')}</tr></thead><tbody>${part.map(d=>`<tr><th scope="row">${weekday(d)}</th>${COURSES.map(c=>SLOTS.map(s=>cell(d,c,s)).join('')).join('')}</tr>`).join('')}</tbody></table>`;
  return `<div class="wide"><h2>${esc(title)}</h2><div class="halves">${table(days.slice(0,half))}${half<days.length?table(days.slice(half)):''}</div>${total.length?`<p class="totals">${total.map(t=>`<b>${esc(t[0])}</b> ${t[1]}`).join(', ')}</p>`:''}<div class="buttons"><button class="btn" data-act="closeAsk">Close</button></div></div>`;
}
