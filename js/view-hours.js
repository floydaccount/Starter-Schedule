// Hours by Starter: hours, with the number of shifts next to them.
import { MONTHS } from './data.js';
import { changes, copy } from './edit.js';
import { esc } from './escape.js';
import { hours, hoursMap, syncLine, ui } from './ui.js';

export function hoursView(){
  const map=hoursMap(ui.year), sum=list=>list.reduce((t,c)=>c?{h:t.h+c.h,n:t.n+c.n}:t,{h:0,n:0}), year=n=>sum(Object.values(map[n]));
  const list=Object.keys(map).sort((a,b)=>ui.sort==='hours'?year(b).h-year(a).h||a.localeCompare(b):a.localeCompare(b));
  if(map[ui.who]) list.unshift(...list.splice(list.indexOf(ui.who),1));
  const all=m=>sum(list.map(n=>map[n][m])), row=(n,cells,total,cls)=>`<tr class="${cls}"><th scope="row">${n}</th>${MONTHS.map(m=>`<td class="m${m===ui.month?' here':''}">${hours(cells[m])}</td>`).join('')}<td class="total">${hours(total)}</td></tr>`;
  const waiting=copy.shifts && copy.year===ui.year?changes():0;
  return `<div class="hours-page">${syncLine()}<div class="hours-top"><h1>Hours by Starter</h1><div class="times"><button class="chip${ui.sort==='hours'?' on':''}" data-act="sort" data-by="hours">Most hours first</button><button class="chip${ui.sort==='name'?' on':''}" data-act="sort" data-by="name">A to Z</button></div></div>
  <p class="quiet">Hours, then the number of shifts: 92h (5) is 92 hours in 5 shifts.${waiting?` <b>Includes ${waiting} ${waiting===1?'change':'changes'} not saved yet.</b>`:''}</p>`
  +(list.length?`<table class="hours"><thead><tr><th>Starter</th>${MONTHS.map(m=>`<th class="m${m===ui.month?' here':''}"><span class="only-wide">${m.slice(0,3)}</span><span class="only-phone">${m}</span></th>`).join('')}<th class="total">${ui.year}</th></tr></thead><tbody>`
    +list.map(n=>row(`<button class="name" data-act="unfold" data-name="${esc(n)}">${esc(n)}</button>`, map[n], year(n), (n===ui.who?'mine ':'')+(ui.opened===n?'opened':''))
      +(ui.opened===n?`<tr class="twelve"><td colspan="14">${MONTHS.map(m=>`<span>${m.slice(0,3)} <b>${hours(map[n][m])||'–'}</b></span>`).join('')}</td></tr>`:'')).join('')
    +row('Everyone', Object.fromEntries(MONTHS.map(m=>[m,all(m)])), sum(list.map(year)), 'everyone')+'</tbody></table>':`<p class="empty">Nothing in ${ui.year} yet.</p>`)+'</div>';
}
