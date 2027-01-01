// One month as a calendar, or on a phone as a list of days. Edit Schedule has the sheet of js/view-sheet.js there, with the same panel beside it.
import { dateOf, dayOf, daysIn, known } from './data.js';
import { copy, isOpen } from './edit.js';
import { esc } from './escape.js';
import { DAYS, OLD, crew, hasRoom, hours, hoursMap, isNow, isPhone, lately, monthShifts, names, needing, noteLines, nothing, notesOf, ui } from './ui.js';
import { listButtons, outButtons } from './view-lists.js';
import { daySheet, sheet } from './view-sheet.js';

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
  const near=wide?lately():null, everyone=wide?[...new Set(works.concat(others))].sort():[], lists=[everyone.filter(n=>near.has(n) || works.includes(n)), everyone.filter(n=>!near.has(n) && !works.includes(n))].filter((l,i)=>!i || l.length);
  const ticks=`<div id="show-list">${every}${wide?lists.map(l=>l.map(pick).join('')).join(`<p>${OLD}</p>`):works.map(n=>tick(n)).join('')+(others.length?`<p>No hours</p>${others.map(n=>tick(n,true)).join('')}`:'')}</div>`;
  const need=needs.length?`<button class="btn plain need" data-act="nextOpen"${isOpen(year,month) && !copy.saving?'':' disabled'}>${needs.length===1?'1 day needs':needs.length+' days need'} someone</button>`:'';
  const lines=(wide?'':key)+(edit?`<p class="how">Press a box and choose a name${wide?', or type its first letters':''}.</p>`:'');
  const out=outButtons(works.length>0), main=!edit?calendar(ui.show):wide?sheet(ui.show):isOpen(year,month) || works.length?heads+daySheet(ui.show):nothing('Nothing in '+month+' '+year+' yet.');
  if(hasRoom()) return `<div class="page beside"><aside class="side" aria-label="Who to show"><div class="lists">${listButtons()}${out}${need}</div>${ticks}${lines}</aside><div class="the-month">${main}</div></div>`;
  const chosen=!ui.show.length?'Everyone':ui.show.length<3?ui.show.join(', '):ui.show.length+' people';
  return `<div class="page"><div class="bar"><details id="show"${ui.picking?' open':''}><summary id="show-summary" aria-label="Show ${esc(chosen)}"><span>${esc(chosen)}</span></summary>${ticks}</details>${listButtons()}${isPhone()?'':out}</div><div class="under">`
    +(ui.show.length && ui.show.length<4?`<b class="hrs">${ui.show.map(n=>(ui.show.length>1?esc(n)+' ':'')+time(n)).join(', ')}</b>`:'')+need+lines+'</div>'+main+'</div>';
}

// The month itself. With names, their shifts stand out, and a phone lists only the days they work
export const heads='<div class="heads only-phone" aria-hidden="true"><span></span><b class="links">Links</b><b class="harbor">Harbor</b></div>';
export function calendar(who){
  const {year,month}=ui, all=monthShifts(year,month), notes=notesOf(year,month);
  if(!all.length) return nothing(month+' '+year+' isn’t posted yet.');
  const first=dateOf(year,month,1).getDay(), n=daysIn(year,month), blank='<span class="blank"></span>';
  let h=`${heads}<div class="cal${who.length?' one':''}">`+DAYS.map(d=>`<b class="dow" aria-hidden="true">${d}</b>`).join('')+blank.repeat(first);
  for(let d=1;d<=n;d++){
    const here=all.filter(e=>dayOf(e)===d), today=isNow(year,month,d);
    h+=`<article class="day${today?' today':''}${here.some(e=>who.includes(e.name))?' mine':''}" id="day-${d}"><h3><span class="wd">${DAYS[dateOf(year,month,d).getDay()].slice(0,3)} </span>${d}${today?'<span class="sr"> today</span>':''}</h3>`
      +`<div class="notes">${noteLines(notes.filter(x=>Number(x.day)===d))}</div>${crew(here,year,month,d,{who})}</article>`;
  }
  return h+blank.repeat((7-(first+n)%7)%7)+'</div>';
}
