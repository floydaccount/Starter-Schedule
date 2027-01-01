// Days Off. A starter gets the coming months under each other and presses the days they can't work. The scheduler sees everyone in one month:
// a grid on a computer, a list of the days on a phone, and can mark days for someone who calls.
import { MONTHS, dateOf, dayOf, daysIn, isReading, known } from './data.js';
import { esc } from './escape.js';
import { isMarked, isOff, offCount } from './off.js';
import { outButtons } from './view-lists.js';
import { DAYS, OLD, hours, hoursMap, isNow, isPhone, lately, monthShifts, names, now, short, ui, yearShifts } from './ui.js';

const SHOWN=6, back=(y,m,d)=>{ const t=now(); return dateOf(y,m,d)<=dateOf(t.year,t.month,t.day); }; // a day off is asked for before the day itself
const unread=y=>!known('requests|'+y), waiting=()=>`<p class="empty">${ui.offline?'':'Getting the days off…'}</p>`;
export const daysOffCount=(y,m,n)=>Array.from({length:daysIn(y,m)},(_,i)=>i+1).filter(d=>isOff(y,m,n,d)).length;
const many=n=>n+(n===1?' day':' days');

// The months someone can still ask for: this one while there are days left in it, and the ones after it
function comingMonths(count){
  const t=now(), from=t.year*12+MONTHS.indexOf(t.month)+(t.day===daysIn(t.year,t.month)?1:0), last=(t.year+1)*12+11;
  return Array.from({length:count},(_,i)=>from+i).filter(i=>i<=last).map(i=>({year:Math.floor(i/12), month:MONTHS[i%12]}));
}
export const moreMonths=()=>comingMonths(ui.months+SHOWN).length>comingMonths(ui.months).length;

// One month to press days in. "all" also opens the days that have been, for the scheduler
function askMonth(year, month, name, all){
  const first=dateOf(year,month,1).getDay(), mine=yearShifts(year).filter(e=>e.name===name && e.month===month), posted=yearShifts(year).some(e=>e.month===month), n=daysOffCount(year,month,name), ready=!unread(year);
  let h=`<section class="ask-month"><h2>${month} ${year}${n?`<small>${many(n)} off</small>`:''}</h2><div class="mini">${DAYS.map(d=>`<b aria-hidden="true">${d.slice(0,3)}</b>`).join('')}${'<span></span>'.repeat(first)}`;
  for(let d=1;d<=daysIn(year,month);d++){
    const off=isOff(year,month,name,d), e=mine.find(x=>dayOf(x)===d), gone=!all && back(year,month,d);
    h+=`<button id="ask-${year}-${month}-${d}" data-act="day" data-year="${year}" data-month="${month}" data-day="${d}" data-name="${esc(name)}" aria-pressed="${off}" aria-label="${esc(short(year,month,d)+(e?', you work '+e.shift:''))}" class="${off?'is-off':''}${e?' '+e.course.toLowerCase():''}${isMarked(year,month,name,d)?' changed':''}"${gone || !ready?' disabled':''}><b>${d}</b><small>${off?'Off':e?esc(e.shift):''}</small></button>`;
  }
  return h+`</div>${posted && !all?'<p class="sub">Already posted, so tell the scheduler too.</p>':''}</section>`;
}
const marks=(own,extra)=>`<p class="marks"><i class="is-off">Off</i> asked off <i class="links">7-3</i> ${own} ${extra||''}</p>`;

export function askOff(){
  const list=comingMonths(ui.months);
  return `<div class="page ask-off"><div class="ask-head"><h1>Which days can’t you work?</h1><p>Press each day, then Save.</p>${marks('you work')}</div>${unread(list[0].year)?waiting():''}<div class="ask-months">${list.map(x=>askMonth(x.year,x.month,ui.who)).join('')}</div>`
    +`<p class="foot">${moreMonths()?'<button class="btn plain" data-act="moreMonths">Later months</button>':''}<button class="link" data-act="notMe">Not ${esc(ui.who)}?</button></p></div>`;
}

// ---- for the scheduler ----
// Everyone who works these weeks, is in this month or asked for a day, and then the old names
function people(year, month){
  const near=lately(), here=new Set(monthShifts(year,month).map(e=>e.name)), asked=((known('requests|'+year)||{value:{}}).value)[month]||{}, all=[...new Set(names().concat(Object.keys(asked)))].sort(), now=n=>near.has(n) || here.has(n) || daysOffCount(year,month,n)>0;
  return [all.filter(now), all.filter(n=>!now(n))];
}
export function whoIsOff(){
  const {year,month}=ui;
  if(unread(year) || !known('year|'+year)) return `<div class="page">${waiting()}</div>`;
  const [near,old]=people(year,month);
  if(!isPhone()) return grid(year,month,near,old);
  const option=n=>{ const c=daysOffCount(year,month,n); return `<option value="${esc(n)}"${n===ui.offWho?' selected':''}>${esc(n)}${c?', '+many(c):''}</option>`; };
  const choose=`<div class="bar"><select id="off-who" aria-label="Starter"><option value="">Everyone</option>${near.map(option).join('')}${old.length?`<optgroup class="old" label="${OLD}">${old.map(option).join('')}</optgroup>`:''}</select>${ui.offWho?'':'<span class="sub">Choose someone to mark days.</span>'}</div>`;
  if(ui.offWho) return `<div class="page">${choose}${askMonth(year,month,ui.offWho,true)}${marks('works')}</div>`;
  const all=near.concat(old), rows=[];
  for(let d=1;d<=daysIn(year,month);d++){ const off=all.filter(n=>isOff(year,month,n,d)), at=monthShifts(year,month).filter(e=>dayOf(e)===d).map(e=>e.name); if(off.length) rows.push(`<tr><th scope="row">${DAYS[dateOf(year,month,d).getDay()].slice(0,3)} ${d}</th><td>${off.map(n=>at.includes(n)?`<b class="clash">${esc(n)}, works that day</b>`:esc(n)).join(', ')}</td></tr>`); }
  return `<div class="page">${choose}${rows.length?`<table class="list off-days"><tbody>${rows.join('')}</tbody></table>`:`<p class="empty">Nobody has asked for a day off in ${month}.</p>`}</div>`;
}

// Starters down, days across. Pressing a day adds or removes a day off. Every heading sorts, and a day puts whoever is off then first
function grid(year, month, near, old){
  const n=daysIn(year,month), days=Array.from({length:n},(_,i)=>i+1), shifts=monthShifts(year,month), map=hoursMap(year), {by,down}=ui.offSort, c=x=>(map[x]||{})[month]||{h:0,n:0};
  const value=x=>by==='off'?daysOffCount(year,month,x):by==='hours'?c(x).h:Number(isOff(year,month,x,by)), sorted=list=>by==='name'?(down?list.slice().reverse():list):list.slice().sort((a,b)=>(down?-1:1)*(value(a)-value(b)) || a.localeCompare(b));
  const head=(key,text,cls,say)=>`<th scope="col" class="${cls}"${key===by?` aria-sort="${down?'descending':'ascending'}"`:''}><button id="off-by-${key}" data-act="offSort" data-by="${key}"${say?` aria-label="${esc(say)}"`:''}>${key===by && isNaN(key)?`<span class="arrow" aria-hidden="true">${down?'▼':'▲'}</span>`:''}${text}</button></th>`;
  const week=d=>dateOf(year,month,d).getDay()===0?' week':'', today=d=>isNow(year,month,d)?' today':'';
  const row=x=>`<tr><th scope="row">${esc(x)}</th>${days.map(d=>{
    const off=isOff(year,month,x,d), e=shifts.find(s=>s.name===x && dayOf(s)===d), what=short(year,month,d)+(e?', '+e.course+' '+e.slot+' '+e.shift:'');
    return `<td class="${week(d)}${today(d)}"><button id="off-${esc(x)}-${d}" data-act="day" data-year="${year}" data-month="${month}" data-day="${d}" data-name="${esc(x)}" aria-pressed="${off}" title="${esc(x+', '+what)}" aria-label="${esc(x+', '+what)}" class="${off?'is-off':''}${e?' '+e.course.toLowerCase():''}${off && e?' clash':''}${isMarked(year,month,x,d)?' changed':''}">${off?'Off':e?e.slot.charAt(0):''}</button></td>`;
  }).join('')}<td class="sum">${daysOffCount(year,month,x)||''}</td><td class="sum hrs-cell">${hours(c(x))}</td></tr>`;
  const all=near.concat(old), count=d=>all.filter(x=>isOff(year,month,x,d)).length, none=!all.some(x=>daysOffCount(year,month,x)) && !offCount();
  return `<div class="page off-page"><div class="ask-head"><h1>${none?'Nobody has asked for a day off in '+month:'Days off in '+month}</h1><p>Press a day to add or remove one.</p><p class="marks"><i class="is-off">Off</i> asked off <i class="clash">Off</i> but works that day <i class="links">E</i> early <i class="harbor">L</i> late</p>${outButtons(true)}</div>`
    +`<div id="off-wrap" tabindex="0" role="region" aria-label="Days off"><table class="off-grid"><thead><tr>${head('name','Starter','')}${days.map(d=>head(String(d),`<small>${DAYS[dateOf(year,month,d).getDay()].slice(0,2)}</small>${d}`,(week(d)+today(d)).trim(),short(year,month,d))).join('')}${head('off','Off','sum')}${head('hours','Hours','sum')}</tr></thead>`
    +`<tbody>${sorted(near).map(row).join('')}</tbody>${old.length?`<tbody class="old"><tr class="old-head"><th scope="rowgroup" colspan="${n+3}">${OLD}</th></tr>${sorted(old).map(row).join('')}</tbody>`:''}<tfoot><tr><th scope="row">Off that day</th>${days.map(d=>`<td class="${(week(d)+today(d)).trim()}">${count(d)||''}</td>`).join('')}<td class="sum">${all.reduce((t,x)=>t+daysOffCount(year,month,x),0)||''}</td><td></td></tr></tfoot></table></div></div>`;
}
