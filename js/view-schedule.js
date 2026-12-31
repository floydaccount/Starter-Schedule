// Schedule: one month, a row for each day. For the scheduler every shift is a button.
import { COURSES, SLOTS, dateOf, dayOf, daysIn } from './data.js';
import { changeList, copy, isOpen } from './edit.js';
import { esc } from './escape.js';
import { fixPanel } from './view-fix.js';
import { DAYS, isNow, isPast, monthCard, monthShifts, names, needing, noteLine, notesOf, offOn, short, shiftText, syncLine, ui } from './ui.js';

export function schedule(){
  const {year,month}=ui, admin=ui.role==='admin', all=monthShifts(year,month), notes=notesOf(year,month), needs=admin?needing(year,month):[], ready=isOpen(year,month) && !copy.saving;
  const changed=isOpen(year,month)?changeList().map(c=>[c.day,c.course,c.slot].join()):[], one=ui.show && ui.show!=='*', rings={};
  if(one) all.filter(e=>e.name===ui.show).forEach(e=>{ rings[dayOf(e)]=e.course; });
  let rows='', shown=0;
  for(let d=1;d<=daysIn(year,month);d++){
    const here=all.filter(e=>dayOf(e)===d), n=notes.filter(x=>Number(x.day)===d), off=admin?offOn(year,month,d):[];
    if(ui.show==='*'?!n.length:one && !here.some(e=>e.name===ui.show)) continue;
    shown++;
    rows+=`<article class="day${isNow(year,month,d)?' today':''}${isPast(year,month,d)?' gone':''}" id="day-${d}"><h3><span class="long">${DAYS[dateOf(year,month,d).getDay()]} ${d}</span><span class="brief">${esc(short(year,month,d).replace(' '+month.slice(0,3),''))}</span>${isNow(year,month,d)?'<em>today</em>':''}</h3>`;
    COURSES.forEach(c=>SLOTS.forEach(s=>{
      const list=here.filter(e=>e.course===c && e.slot===s), isChanged=changed.includes([d,c,s].join()), wanted=!isPast(year,month,d) && all.length>0 && (isChanged || (s===SLOTS[0] && !here.some(e=>e.course===c))), at=ui.panel && ui.panel.day===d && ui.panel.course===c && ui.panel.slot===s;
      const inside=list.length?list.map(shiftText).join(''):wanted?'<span class="open">Open</span>':admin?'<span class="quiet">Not planned</span>':'';
      const cls=`cell ${c.toLowerCase()} ${c[0].toLowerCase()}${s[0].toLowerCase()}${isChanged?' changed':''}${at?' at':''}${one && list.some(e=>e.name===ui.show)?' me':''}${list.length?'':wanted?' is-open':' none'}`;
      rows+=admin?`<button class="${cls}" data-act="fix" data-day="${d}" data-course="${c}" data-slot="${s}" aria-label="${esc(short(year,month,d)+', '+c+' '+s+': '+(list.map(e=>e.name+' '+e.shift).join(' and ')||'open'))}"${ready?'':' disabled'}>${inside}</button>`:`<div class="${cls}">${inside}</div>`;
    }));
    rows+=`<div class="notes">${n.map(noteLine).join('')}</div>`+(admin?`<div class="off">${off.length?'<span>Asked off: </span>'+esc(off.join(', ')):''}</div>`:'')+'</article>';
  }
  const top=needs.length?`<p class="needs-line"><b>${needs.length} ${needs.length===1?'day needs':'days need'} someone:</b> ${needs.map(d=>`<button class="link" data-act="jump" data-day="${d}">${esc(short(year,month,d).replace(' '+month.slice(0,3),''))}</button>`).join(' ')}</p>`:'';
  const card=week=>monthCard(year,month,{rings, flags:notes.map(n=>Number(n.day)), needs}, week);
  return `<div class="cols sched${admin?' admin':''}"><aside class="side"><div class="card"><div class="only-phone">${card(!ui.whole)}<button class="link" data-act="whole">${ui.whole?'One week':'Whole month'}</button></div><div class="only-wide">${card(false)}</div></div>${ui.panel?`<div class="panel">${fixPanel()}</div>`:''}</aside>
  <section class="main-col">${syncLine()}${top}<label class="show">Show: <select id="show"><option value="">Everyone</option><option value="*"${ui.show==='*'?' selected':''}>Course notes only</option>${names().map(n=>`<option value="${esc(n)}"${n===ui.show?' selected':''}>${esc(n)}</option>`).join('')}</select></label>`
    +(all.length || (admin && ready)?`<div class="heads" aria-hidden="true"><span></span><span class="links">Links<small>Early</small></span><span class="links"><small>Late</small></span><span class="harbor">Harbor<small>Early</small></span><span class="harbor"><small>Late</small></span><span>Notes</span>${admin?'<span>Asked off</span>':''}</div><div class="days">${rows||''}</div>${shown?'':'<p class="quiet">Nothing to show here.</p>'}`
      :`<p class="empty">${admin?'Nothing in '+month+' '+year+' yet.':month+' '+year+' isn’t posted yet.'}</p>`)
  +'</section></div>';
}
