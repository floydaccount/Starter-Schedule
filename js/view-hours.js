// Hours by Starter: hours, then the number of shifts, like 92 (12). The more hours, the stronger the green. Every heading sorts.
import { MONTHS } from './data.js';
import { esc } from './escape.js';
import { hoursMap, isPhone, nothing, ui } from './ui.js';
import { outButtons } from './view-lists.js';

const figures=c=>c&&c.n?`<span class="h">${Math.round(c.h)}</span><span class="n">(${c.n})</span>`:'';

export function hoursView(){
  const map=hoursMap(ui.year), {by,down}=ui.sort, sum=list=>list.reduce((t,c)=>c?{h:t.h+c.h,n:t.n+c.n}:t,{h:0,n:0}), total=n=>sum(Object.values(map[n]));
  const value=n=>by==='total'?total(n).h:(map[n][by]||{h:0}).h;
  const list=Object.keys(map).sort((a,b)=>by==='name'?(down?-1:1)*a.localeCompare(b):(down?-1:1)*(value(a)-value(b)) || a.localeCompare(b));
  if(!list.length) return `<div class="page">${nothing('Nothing in '+ui.year+' yet.')}</div>`;
  const columns=isPhone()?[ui.month,'total'].concat(MONTHS.filter(m=>m!==ui.month)):MONTHS.concat('total'); // a phone shows the month on screen and the year first
  const most=Math.max(...list.map(n=>Math.max(...Object.values(map[n]).map(c=>c.h)))), tint=c=>c&&c.h?'t'+Math.ceil(c.h/most*6):'';
  const head=(key,text,cls)=>`<th scope="col" class="${cls}"${key===by?` aria-sort="${down?'descending':'ascending'}"`:''}><button id="by-${key}" data-act="sort" data-by="${key}"><span class="arrow" aria-hidden="true">${key===by?(down?'▼':'▲'):''}</span>${text}</button></th>`;
  const row=(name,cells,all,cls)=>`<tr class="${cls}"><th scope="row">${esc(name)}</th>${columns.map(m=>m==='total'?`<td class="total">${figures(all)}</td>`:`<td class="${cls==='all'?'':tint(cells[m])}">${figures(cells[m])}</td>`).join('')}</tr>`;
  const everyone=Object.fromEntries(MONTHS.map(m=>[m,sum(list.map(n=>map[n][m]))])), year=sum(list.map(total)), digits=x=>String(Math.round(x)).length, wide=k=>digits(Math.max(...MONTHS.map(m=>everyone[m][k])));
  return `<div class="page hours-page"><div class="ask-head"><h1>Hours (shifts)</h1>${isPhone()?'':outButtons(true)}</div><div id="hours-wrap" tabindex="0" role="region" aria-label="Hours by Starter"><table class="hours" style="--h:${wide('h')};--n:${wide('n')};--th:${digits(year.h)};--tn:${digits(year.n)}"><thead><tr>${head('name','Starter','')}${columns.map(m=>m==='total'?head('total',ui.year,'total'):head(m,m.slice(0,3),'')).join('')}</tr></thead><tbody>`
    +list.map(n=>row(n,map[n],total(n),n===ui.who?'mine':'')).join('')+`</tbody><tfoot>${row('Everyone',everyone,year,'all')}</tfoot></table></div></div>`;
}
