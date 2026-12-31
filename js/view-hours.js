// Hours by Starter: a table with the hours and the number of shifts, like 92h (5). Every heading sorts.
import { MONTHS } from './data.js';
import { esc } from './escape.js';
import { hours, hoursMap, nothing, ui } from './ui.js';

export function hoursView(){
  const map=hoursMap(ui.year), {by,down}=ui.sort, sum=list=>list.reduce((t,c)=>c?{h:t.h+c.h,n:t.n+c.n}:t,{h:0,n:0}), total=n=>sum(Object.values(map[n]));
  const value=n=>by==='total'?total(n).h:(map[n][by]||{h:0}).h;
  const list=Object.keys(map).sort((a,b)=>by==='name'?(down?-1:1)*a.localeCompare(b):(down?-1:1)*(value(a)-value(b)) || a.localeCompare(b));
  if(!list.length) return `<div class="page">${nothing('Nothing in '+ui.year+' yet.')}</div>`;
  const here=m=>m===ui.month?'here':'', head=(key,text,cls)=>`<th scope="col" class="${cls}"${key===by?` aria-sort="${down?'descending':'ascending'}"`:''}><button id="by-${key}" data-act="sort" data-by="${key}">${text}<span class="arrow" aria-hidden="true">${key===by?(down?'▼':'▲'):''}</span></button></th>`;
  const row=(name,cells,all,cls)=>`<tr class="${cls}"><th scope="row">${esc(name)}</th>${MONTHS.map(m=>`<td class="${here(m)}">${hours(cells[m])}</td>`).join('')}<td class="total">${hours(all)}</td></tr>`;
  return `<div class="page"><div id="hours-wrap" tabindex="0" role="region" aria-label="Hours by Starter"><table class="hours"><thead><tr>${head('name','Starter','')}${MONTHS.map(m=>head(m,m.slice(0,3),here(m))).join('')}${head('total',ui.year,'total')}</tr></thead><tbody>`
    +list.map(n=>row(n,map[n],total(n),n===ui.who?'mine':'')).join('')
    +`</tbody><tfoot>${row('Everyone',Object.fromEntries(MONTHS.map(m=>[m,sum(list.map(n=>map[n][m]))])),sum(list.map(total)),'')}</tfoot></table></div></div>`;
}
