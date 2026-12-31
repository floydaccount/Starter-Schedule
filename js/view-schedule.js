// One month as a calendar, or on a phone as a list of days. Schedule only shows it. In the scheduler's Edit Schedule every shift is a button.
import { COURSES, SLOTS, dateOf, dayOf, daysIn, known } from './data.js';
import { changeList, copy, isOpen } from './edit.js';
import { esc } from './escape.js';
import { DAYS, crew, hours, hoursMap, isNow, monthShifts, names, needing, noteLines, nothing, notesOf, offOn, short, ui } from './ui.js';

export const schedule=()=>page(false), editSchedule=()=>page(true);
function page(edit){
  const {year,month}=ui, works=[...new Set(monthShifts(year,month,edit).map(e=>e.name))].sort(), others=names().filter(n=>!works.includes(n));
  if(edit && ui.show==='*') ui.show='';
  if(ui.show && ui.show!=='*' && !works.includes(ui.show) && (known('year|'+year) || isOpen(year,month))) ui.show=''; // nobody to show this month
  const option=n=>`<option value="${esc(n)}"${n===ui.show?' selected':''}>${esc(n)}</option>`;
  const needs=edit?needing(year,month):[], days=needs.length===1?'1 day needs someone':needs.length+' days need someone';
  return `<div class="page"><div class="bar">${edit?'<b class="how">Press a shift to change it, or + to add one.</b>':''}<label>Show <select id="show"><option value="">Everyone</option>${edit?'':`<option value="*"${ui.show==='*'?' selected':''}>Course notes only</option>`}${works.map(option).join('')}${others.length?`<optgroup label="No hours" disabled>${others.map(option).join('')}</optgroup>`:''}</select></label>`
    +(ui.show && ui.show!=='*'?`<b class="hrs">${hours((hoursMap(year,edit)[ui.show]||{})[month])}</b>`:'')+(needs.length?`<span class="needs"><b>${days}${needs.length<8?':':''}</b> ${needs.length<8?needs.map(x=>`<button class="link" data-act="fix" data-day="${x.day}" data-course="${x.course}" data-slot="Early"${isOpen(year,month) && !copy.saving?'':' disabled'}>${esc(short(year,month,x.day).replace(' '+month.slice(0,3),''))}</button>`).join(' '):''}</span>`:'')+'<span class="key only-wide"><i class="links"></i>Links <i class="harbor"></i>Harbor</span></div>'+calendar(ui.show,edit)+'</div>';
}

// The month itself. With a name, that person's shifts stand out, and a phone lists only the days they work. '*' shows only the notes
export function calendar(who, edit){
  const {year,month}=ui, only=who==='*', all=monthShifts(year,month,edit), ready=isOpen(year,month) && !copy.saving, notes=notesOf(year,month);
  if(!all.length && !(edit && ready)) return nothing(edit?'Nothing in '+month+' '+year+' yet.':month+' '+year+' isn’t posted yet.');
  const changed=edit && isOpen(year,month)?changeList().map(c=>[c.day,c.course,c.slot].join()):[], first=dateOf(year,month,1).getDay(), n=daysIn(year,month), blank='<span class="blank"></span>';
  let h=`<div class="heads only-phone" aria-hidden="true"><span></span><b class="links">Links</b><b class="harbor">Harbor</b></div><div class="cal${who?' one':''}${edit?' edit':''}">`+DAYS.map(d=>`<b class="dow" aria-hidden="true">${d}</b>`).join('')+blank.repeat(first);
  for(let d=1;d<=n;d++){
    const here=all.filter(e=>dayOf(e)===d), off=edit?offOn(year,month,d):[], said=notes.filter(x=>Number(x.day)===d), full=COURSES.every(c=>SLOTS.every(s=>here.some(e=>e.course===c && e.slot===s)));
    h+=`<article class="day${isNow(year,month,d)?' today':''}${(only?said.length:who && here.some(e=>e.name===who))?' mine':''}" id="day-${d}"><h3><span class="wd">${DAYS[dateOf(year,month,d).getDay()].slice(0,3)} </span>${d}${isNow(year,month,d)?'<span class="sr"> today</span>':''}</h3>`
      +`<div class="notes">${noteLines(said)}${off.length?`<p class="off">Off: ${esc(off.join(', '))}</p>`:''}</div>`+(edit && !full?`<button class="plus" data-act="fix" data-day="${d}" title="Add a shift" aria-label="${esc('Add a shift, '+short(year,month,d))}"${ready?'':' disabled'}>+</button>`:'')
      +(only?'':crew(here,year,month,d,{who, changed, edit, ready}))+'</article>';
  }
  return h+blank.repeat((7-(first+n)%7)%7)+'</div>';
}
