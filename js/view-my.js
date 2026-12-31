// My Shifts: what a starter opens the site for. The next shift and today's crew, then the month.
import { dateOf, dayOf } from './data.js';
import { esc } from './escape.js';
import { DAYS, coming, hours, hoursMap, inCourses, isPast, monthCard, monthShifts, names, noteLine, notesOf, now, short, shiftText, syncLine, ui, yearShifts } from './ui.js';

export function whoAreYou(){
  return `<div class="narrow"><h1>Who are you?</h1><p>Tap your name. This device will remember it.</p><div class="people">`
    +names().map(n=>{ const e=coming(n)[0]; return `<button data-act="iAm" data-name="${esc(n)}"><b>${esc(n)}</b><span>${e?'next '+esc(e.month.slice(0,3)+' '+e.d+' '+e.course):''}</span></button>`; }).join('')
    +'</div><button class="btn plain" data-act="iAm" data-name="">I’m not on the list</button></div>';
}

function when(e){
  const t=now(), away=Math.round((dateOf(e.y,e.month,e.d)-dateOf(t.year,t.month,t.day))/86400000);
  return away===0?'Today':away===1?'Tomorrow':away<7?DAYS[dateOf(e.y,e.month,e.d).getDay()]:short(e.y,e.month,e.d);
}

export function myShifts(){
  const {who,year,month}=ui, t=now(), next=coming(who)[0], mine=monthShifts(year,month).filter(e=>e.name===who).sort((a,b)=>dayOf(a)-dayOf(b));
  const today=yearShifts(t.year).filter(e=>e.month===t.month && dayOf(e)===t.day), rings={};
  mine.forEach(e=>{ rings[dayOf(e)]=e.course; });
  const total=(hoursMap(year)[who]||{})[month];
  return `<div class="cols my">
  <section class="next">${syncLine()}
    <div class="who"><b>${esc(who)}</b><button class="link" data-act="notMe">Not ${esc(who)}?</button></div>`
    +(next?`<p class="big">${esc(when(next))}, ${esc(next.shift)}</p><p class="sub"><b class="${next.course.toLowerCase()}">${esc(next.course+' '+next.slot)}</b>, ${esc(short(next.y,next.month,next.d))}</p>`
      +notesOf(next.y,next.month,next.d).filter(n=>n.course===next.course).map(noteLine).join('')
      :`<p class="big">No shifts coming up</p><p class="sub">for ${esc(who)}.</p>`)
  +`</section>
  <section class="crew"><h2>Today, ${esc(short(t.year,t.month,t.day))}</h2>`+notesOf(t.year,t.month,t.day).map(noteLine).join('')
    +'<div class="two">'+inCourses(today).map(([c,list])=>`<div class="${c.toLowerCase()}"><h3>${c}</h3>${list.map(e=>`<p class="shift${e.name===who?' me':''}">${shiftText(e)}</p>`).join('')||'<p class="quiet">Nobody yet</p>'}</div>`).join('')
  +`</div></section>
  <section class="side"><div class="card">${monthCard(year,month,{rings, flags:notesOf(year,month).filter(n=>mine.some(e=>dayOf(e)===Number(n.day)&&e.course===n.course)).map(n=>Number(n.day))})}
    <p class="total">${esc(month)}: <b>${hours(total)||'no shifts'}</b></p></div></section>
  <section class="list">`+(mine.length?mine.map(e=>{ const d=dayOf(e); return `<div class="row${isPast(year,month,d)?' gone':''}" id="day-${d}"><b>${esc(short(year,month,d))}</b><span class="${e.course.toLowerCase()}">${esc(e.course+' '+e.slot)}</span><span class="time">${esc(e.shift)}</span></div>`; }).join('')
      :`<p class="quiet">${monthShifts(year,month).length?'No shifts for '+esc(who)+' in '+month+'.':month+' '+year+' isn’t posted yet.'}</p>`)
  +`</section></div><p class="foot"><button class="link" data-act="signOut">Sign out</button></p>`;
}
