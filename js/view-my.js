// My Shifts: what a starter opens the site for. The next shift and today's crew, then the month with their own shifts standing out.
import { dateOf, dayOf } from './data.js';
import { esc } from './escape.js';
import { DAYS, coming, crew, hours, hoursMap, names, noteLines, nothing, notesOf, now, short, ui, yearShifts } from './ui.js';
import { calendar } from './view-schedule.js';

export function whoAreYou(){
  const list=names(); if(!list.length) return '<div class="small">'+nothing('Getting the names…')+'</div>';
  return `<form id="who-form" class="small"><h1>Who are you?</h1><select id="my-name" required aria-label="Your name"><option value="">Choose your name</option>${list.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('')}</select><button class="btn">Open my shifts</button><button type="button" class="link" data-act="notListed">I’m not on the list</button></form>`;
}

function when(e){
  const t=now(), away=Math.round((dateOf(e.y,e.month,e.d)-dateOf(t.year,t.month,t.day))/86400000);
  return away===0?'Today':away===1?'Tomorrow':away<7?DAYS[dateOf(e.y,e.month,e.d).getDay()]:short(e.y,e.month,e.d);
}

export function myShifts(){
  const {who,year,month}=ui, t=now(), next=coming(who)[0], today=yearShifts(t.year).filter(e=>e.month===t.month && dayOf(e)===t.day), total=hours((hoursMap(year)[who]||{})[month]);
  return `<div class="page my"><section class="next"><h2>Next shift</h2>`
    +(next?`<p class="big">${esc(when(next))}, ${esc(next.shift)}</p><p class="sub"><b class="${next.course.toLowerCase()}">${esc(next.course+' '+next.slot)}</b>, ${esc(short(next.y,next.month,next.d))}</p>${noteLines(notesOf(next.y,next.month,next.d).filter(n=>n.course===next.course))}`:'<p class="sub">None coming up</p>')
  +`</section><section class="now"><h2>Today, ${esc(short(t.year,t.month,t.day))}</h2>${noteLines(notesOf(t.year,t.month,t.day))}${crew(today,t.year,t.month,t.day,{})}</section>
  <section class="sum"><h2>${esc(who)} in ${esc(month)}: ${total||'no shifts'}</h2><p class="key only-wide"><i class="links"></i>Links <i class="harbor"></i>Harbor</p></section><div class="the-month">${calendar(who)}</div>
  <p class="foot"><button class="link" data-act="notMe">Not ${esc(who)}?</button><button class="link" data-act="signOut">Sign out</button></p></div>`;
}
