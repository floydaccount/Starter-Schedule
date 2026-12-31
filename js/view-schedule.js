// One month as a calendar, or on a phone as a list of days. Schedule only shows it. In the scheduler's Edit Schedule every shift is a button.
import { COURSES, SLOTS, dateOf, dayOf, daysIn, inOrder, known } from './data.js';
import { changeList, copy, isOpen } from './edit.js';
import { esc } from './escape.js';
import { DAYS, crew, dayNotes, hasRoom, hours, hoursMap, isNow, monthShifts, names, needing, noteLines, nothing, notesOf, offOn, short, ui } from './ui.js';

export const schedule=()=>page(false), editSchedule=()=>page(true);
function page(edit){
  const {year,month}=ui, works=[...new Set(monthShifts(year,month,edit).map(e=>e.name))].sort(), others=names().filter(n=>!works.includes(n));
  if(known('year|'+year) || isOpen(year,month)) ui.show=ui.show.filter(n=>works.includes(n)); // someone with no shifts this month can't be shown
  const map=hoursMap(year,edit), time=n=>hours((map[n]||{})[month]), needs=edit?needing(year,month):[], few=needs.length<8;
  const tick=(n,off)=>`<label${off?' class="off"':''}><input type="checkbox" id="tick-${esc(n)}" data-who="${esc(n)}"${ui.show.includes(n)?' checked':''}${off?' disabled':''}><span>${esc(n)}</span><small>${time(n)}</small></label>`;
  const ticks=`<div id="show-list"><label class="every"><input type="checkbox" id="tick-everyone" data-who=""${ui.show.length?'':' checked'}><span>Everyone</span></label>${works.map(n=>tick(n)).join('')}${others.length?`<p>No hours</p>${others.map(n=>tick(n,true)).join('')}`:''}</div>`;
  const lines='<p class="key only-wide"><i class="links"></i>Links <i class="harbor"></i>Harbor</p>'+(edit?'<p class="how">Press a shift to change it, or + to add one.</p>':'')
    +(needs.length?`<p class="needs"><b>${needs.length===1?'1 day needs':needs.length+' days need'} someone${few?':':''}</b> ${few?needs.map(x=>`<button class="link" data-act="fix" data-day="${x.day}" data-course="${x.course}" data-slot="Early"${isOpen(year,month) && !copy.saving?'':' disabled'}>${esc(short(year,month,x.day).replace(' '+month.slice(0,3),''))}</button>`).join(' '):''}</p>`:'');
  if(hasRoom()) return `<div class="page beside"><aside class="side" aria-label="Who to show"><div class="lists">${listButtons()}</div>${ticks}${lines}</aside><div class="the-month">${calendar(ui.show,edit)}</div></div>`;
  const chosen=!ui.show.length?'Everyone':ui.show.length<3?ui.show.join(', '):ui.show.length+' people';
  return `<div class="page"><div class="bar"><details id="show"${ui.picking?' open':''}><summary id="show-summary" aria-label="Show ${esc(chosen)}"><span>${esc(chosen)}</span></summary>${ticks}</details>${listButtons()}</div><div class="under">`
    +(ui.show.length && ui.show.length<4?`<b class="hrs">${ui.show.map(n=>(ui.show.length>1?esc(n)+' ':'')+time(n)).join(', ')}</b>`:'')+lines+'</div>'+calendar(ui.show,edit)+'</div>';
}

// The month itself. With names, their shifts stand out, and a phone lists only the days they work
export function calendar(who, edit){
  const {year,month}=ui, all=monthShifts(year,month,edit), ready=isOpen(year,month) && !copy.saving, notes=notesOf(year,month);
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
function list(title, rows, none, total){ // rows: [day, course or '', the other columns]. total: [[name, hours]]
  return `<h2>${esc(title)}</h2>`+(rows.length?`<table class="list"><tbody>${rows.map(r=>`<tr class="${r[1]?esc(r[1].toLowerCase()):'both'}"><th scope="row">${weekday(r[0])}</th>${r.slice(2).map(x=>`<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody>${total?`<tfoot>${total.map(t=>`<tr><th scope="row" colspan="${rows[0].length-2}">${esc(t[0])}</th><td>${t[1]}</td></tr>`).join('')}</tfoot>`:''}</table>`:`<p>${esc(none)}</p>`)
    +'<div class="buttons"><button class="btn" data-act="closeAsk">Close</button></div>';
}
export function notesList(){
  const {year,month}=ui, all=notesOf(year,month), rows=[];
  for(let d=1;d<=daysIn(year,month);d++) dayNotes(all.filter(n=>Number(n.day)===d)).forEach(n=>rows.push([d,n.course,n.course||'Both',n.text]));
  return list('Course notes, '+month+' '+year,rows,'No course notes in '+month+'.');
}
export function shiftList(){
  const {year,month}=ui, who=whose(), several=who.length!==1, edit=ui.tab==='edit', map=hoursMap(year,edit), mine=monthShifts(year,month,edit).filter(e=>!who.length || who.includes(e.name)).sort((a,b)=>dayOf(a)-dayOf(b) || inOrder(a,b));
  return list((several?'Shifts':who[0])+', '+month+' '+year,mine.map(e=>[dayOf(e),e.course].concat(several?[e.name]:[],e.course+' '+e.slot,e.shift)),'No shifts in '+month+'.',who.map(n=>[several?n:'Total',hours((map[n]||{})[month])]));
}
