// My Shifts: what a starter opens the site for. The next shifts and today's crew, then the month with their own shifts standing out.
import { dateOf, dayOf } from './data.js';
import { esc } from './escape.js';
import { OLD, coming, crew, hasRoom, hours, hoursMap, isPhone, lately, names, noteLines, notesOn, now, short, ui, unread, waiting, yearShifts } from './ui.js';
import { listButtons, outButtons } from './view-lists.js';
import { calendar, key } from './view-schedule.js';

export function whoAreYou(){
  const list=names(); if(!list.length || (unread(now().year) && !ui.offline)) return '<div class="small">'+waiting('the names')+'</div>';
  const near=lately(), some=(keep)=>list.filter(keep).map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join(''), old=near.size?some(n=>!near.has(n)):'';
  return `<form id="who-form" class="small"><div><h1>Who are you?</h1><p class="sub">You’re only asked once here.</p></div><select id="my-name" required aria-label="Your name"><option value="" hidden>Choose your name</option>${old?some(n=>near.has(n))+`<optgroup class="old" label="${OLD}">${old}</optgroup>`:some(()=>true)}</select><button class="btn">${ui.tab==='off'?'Go to my days off':'Open my shifts'}</button><button type="button" class="link" data-act="notListed">I’m not on the list</button></form>`;
}

const daysTo=e=>{ const t=now(); return Math.round((dateOf(e.y,e.month,e.d)-dateOf(t.year,t.month,t.day))/864e5); };
function nextShift(e, all){ // when, where, and who else is at that course then
  const away=daysTo(e), day=short(e.y,e.month,e.d), others=all.filter(x=>x.month===e.month && dayOf(x)===e.d && x.course===e.course && x.name!==ui.who);
  return `<p class="big">${esc(away===0?'Today':away===1?'Tomorrow':day)}, ${esc(e.shift)}</p><p class="sub"><b class="${esc(e.course.toLowerCase())}">${esc(e.course+' '+e.slot)}</b>, ${away<2?esc(day):'in '+away+' days'}</p>`
    +noteLines(notesOn(e.y,e.month,e.d).filter(n=>n.course===e.course))+(others.length?'<h3>Also working</h3>'+crew(others,e.y,e.month,e.d,{noOpen:true}):'');
}

// With room for it there is a panel beside the month, the same one as on Schedule, so the calendar and the buttons stay where they are
export function myShifts(){
  if(unread(now().year)) return `<div class="page">${waiting('your shifts')}</div>`; // never "none" before it was read
  const {who,year,month}=ui, t=now(), all=coming(who), next=all[0], then=all.slice(1,5), today=yearShifts(t.year).filter(e=>e.month===t.month && dayOf(e)===t.day), total=hours((hoursMap(year)[who]||{})[month]);
  const soon=`<section class="next ${next?next.course.toLowerCase():''}"><h2>Next shift</h2>${next?nextShift(next,yearShifts(next.y)):unread(t.year+1)?waiting('the next ones'):'<p class="sub">None coming up</p>'}</section>`
    +(then.length?`<section class="then"><h2>After that</h2><table class="list"><tbody>${then.map(e=>`<tr class="${esc(e.course.toLowerCase())}"><th scope="row">${esc(short(e.y,e.month,e.d))}</th><td>${esc(e.course)}</td><td>${esc(e.shift)}</td></tr>`).join('')}</tbody></table></section>`:'')
    +(next && daysTo(next)===0?'':`<section class="now"><h2>Today, ${esc(short(t.year,t.month,t.day))}</h2>${noteLines(notesOn(t.year,t.month,t.day))}${crew(today,t.year,t.month,t.day,{})}</section>`);
  const buttons=`<div class="lists">${listButtons()}${isPhone()?'':outButtons(yearShifts(year).some(e=>e.month===month))}</div><p class="sum">${esc(who)} in ${esc(month)}: <b>${total||(unread(year)?'…':'no shifts')}</b></p>`, notMe=`<p class="foot"><button class="link" data-act="notMe">Not ${esc(who)}?</button></p>`, days=`<div class="the-month">${calendar([who])}</div>`;
  return hasRoom()?`<div class="page beside my"><aside class="side" aria-label="Your shifts">${buttons}${soon}<div class="end">${key}${notMe}</div></aside>${days}</div>`
    :`<div class="page my"><div class="soon">${soon}</div>${buttons}${days}${notMe}</div>`;
}
