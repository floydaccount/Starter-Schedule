// Tools, for the scheduler, once the upload password was typed: what to do on the left, and the result beside it. This draws Upload.
// The month in the file is shown like Edit Schedule, a row for each day as in the workbook. Dashed is what isn't on the website yet.
import { COURSES, dayOf, inOrder, known } from './data.js';
import { esc } from './escape.js';
import { tool } from './tools.js';
import { OLD, crew, dayNotes, isPhone, lately, notesOn, yearShifts } from './ui.js';
import { questions, title, up } from './upload.js';
import { namesMain, namesSide } from './view-names.js';
import { COLUMNS } from './view-sheet.js';

const TOOLS={upload:'Upload a month', names:'Clean up names'};
const door=()=>'<form id="gate-form" class="small"><div><h1>Tools</h1><p class="sub">Upload a month from Excel, and clean up names.</p></div><label for="gate-pw">Upload password</label><input type="password" id="gate-pw" autocomplete="off" autocapitalize="none"><button class="btn" id="gate-go">Open Tools</button><p id="gate-error" class="bad-text" role="alert"></p></form>';
export function tools(){
  if(!tool.open) return door();
  const upload=tool.which==='upload';
  return `<div class="page tools"><div class="tool-side"><div class="lists">${Object.entries(TOOLS).map(([k,v])=>`<button class="btn${k===tool.which?'':' plain'}" data-act="tool" data-which="${k}" aria-pressed="${k===tool.which}">${v}</button>`).join('')}</div>${upload?'<div id="tool-form-here"></div>'+uploadSide():namesSide()}</div><div class="tool-main">${upload?uploadMain():namesMain()}</div></div>`;
}
const count=(n,word)=>n+' '+word+(n===1?'':'s'), toDay=(day,text)=>`<button class="link" data-act="showDay" data-day="${Number(day)}">${esc(text)}</button>`;
// What the script says starts with the day it is about, like "Jan 14, Links: ...". Pressing that shows the day
const items=l=>`<ul>${l.map(x=>{ const p=/^([A-Z][a-z]{2} (\d{1,2}))(,.*)$/s.exec(x); return `<li>${p?toDay(p[2],p[1])+esc(p[3]):esc(x)}</li>`; }).join('')}</ul>`;
const done=()=>up.state==='published';

function uploadSide(){
  const p=up.preview; if(!p) return '';
  const problems=(p.problems||[]).map(x=>x.message), checks=(p.checks||[]).map(x=>x.message), changes=p.changes||[], tabs=p.tabs||[], twin=t=>tabs.some(o=>o!==t && o.month===t.month && o.year===t.year);
  const months=tabs.length>1?`<label class="stack">Month in your file <select id="up-tab">${tabs.map(t=>`<option value="${esc(t.tab)}"${t.tab===p.tab?' selected':''}>${esc(t.month+' '+t.year+(twin(t)?' ('+t.tab+')':''))}</option>`).join('')}</select></label>`:'';
  if(done()) return months;
  const nick=[...new Set(p.days.flatMap(d=>d.Links.concat(d.Harbor)).filter(e=>e.typed).map(e=>e.typed+' is '+e.name))].sort(); // other ways of writing that the website knows
  return months+questions().map(who).join('')
    +(problems.length?`<section class="fix"><h2>Fix in Excel first</h2>${items(problems)}<p class="sub">Save the workbook, then choose it again.</p></section>`:'')
    +(checks.length?`<section class="check"><h2>Please check</h2>${items(checks)}</section>`:'')
    +(p.currentCount && changes.length?`<section><h2>${count(changes.length,'change')}</h2>${items(changes)}</section>`:'')
    +(nick.length?`<section><h2>Names in your file</h2>${items(nick)}</section>`:'');
}
// Someone the website doesn't know. The names of these weeks come first
function who(q, i){
  const a=up.answers[q.name]||{}, near=lately(), list=up.preview.starters||[], option=n=>`<option value="is:${esc(n)}"${a.starter===n?' selected':''}>${esc(n)}</option>`, old=list.filter(n=>!near.has(n));
  return `<section class="ask-who${up.answers[q.name]?'':' open'}"><label class="stack" for="who-is-${i}"><b>Who is ${esc(q.name)}?</b></label><p class="sub">${esc(up.preview.month)} ${q.days.map(d=>toDay(d,d)).join(', ')}</p>
  <select id="who-is-${i}" data-answer="${esc(q.name)}"><option value="">Choose…</option><option value="new"${a.newStarter?' selected':''}>Someone new</option><optgroup label="Another way to write">${list.filter(n=>near.has(n)).map(option).join('')}</optgroup>${old.length?`<optgroup class="old" label="${OLD}">${old.map(option).join('')}</optgroup>`:''}</select></section>`;
}

function uploadMain(){
  const p=up.preview; if(!p) return `<label class="drop" for="tool-file">${up.state==='reading'?'':`<p>${isPhone()?'Choose your Excel workbook above.':'Drop your Excel workbook here, or press to choose it.'}</p><p class="sub">You see the month first. Nothing changes until you press Publish.</p>`}</label>`;
  const shifts=p.newCount===undefined?'':count(p.newCount,'shift')+' in your file, '+(p.currentCount||'none')+' on the website'+(done()?' before':' now');
  return `<div class="ask-head"><h1>${esc(title())}</h1><p>${esc(shifts)}</p></div>${isPhone()?dayList(p):fileSheet(p)}`;
}

// What is different from the website: {shifts: {"4|Links|Early": what is there now}, notes: [days]}. Nothing while the month isn't there at all
function differences(p){
  const out={shifts:{}, notes:[]}; if(!p.currentCount || done() || !known('year|'+p.year)) return out;
  const there={}, here={}, say=e=>(e.name+' '+(e.shift||'')).trim(), put=(o,k,v)=>{ o[k]=o[k]?o[k]+', '+v:v; };
  yearShifts(p.year).filter(e=>e.month===p.month).forEach(e=>put(there,[dayOf(e),e.course,e.slot].join('|'),say(e)));
  p.days.forEach(d=>COURSES.forEach(c=>d[c].forEach(e=>put(here,[d.day,c,e.slot].join('|'),say(e)))));
  new Set(Object.keys(there).concat(Object.keys(here))).forEach(k=>{ if(there[k]!==here[k]) out.shifts[k]=there[k] || ''; });
  const line=l=>dayNotes(l).map(n=>n.course+n.text).sort().join('|');
  if(known('notes|'+p.year)) p.days.forEach(d=>{ if(line(notesOn(p.year,p.month,d.day))!==line(fileNotes(d))) out.notes.push(d.day); });
  return out;
}
const fileNotes=d=>d.notes.flatMap(n=>n.courses.map(course=>({course, note:n.note})));

function fileSheet(p){
  const diff=differences(p), unknown=(p.unknownNames||[]).map(u=>u.name), bad=new Set((p.problems||[]).map(x=>x.day)), look=new Set((p.checks||[]).map(x=>x.day).concat((p.unknownNames||[]).flatMap(u=>u.days)));
  let h='<table class="sheet read"><thead><tr><th class="d">Day</th>'+COLUMNS.map(c=>`<th class="${c.course.toLowerCase()}">${c.course} ${c.slot}</th>`).join('')+'<th>Course notes</th></tr></thead><tbody>';
  p.days.forEach(d=>{
    const notes=dayNotes(fileNotes(d));
    h+=`<tr id="up-${d.day}" class="${d.weekday==='Sunday'?'week':''}"><th scope="row" class="${bad.has(d.day)?'bad':look.has(d.day)?'look':''}">${esc(String(d.weekday).slice(0,3)+' '+d.day)}</th>`+COLUMNS.map(c=>{
      const list=d[c.course].filter(e=>e.slot===c.slot), k=[d.day,c.course,c.slot].join('|'), was=diff.shifts[k], changed=was!==undefined;
      const inside=list.map(e=>`<span${unknown.includes(e.name)?' class="wrong"':''}>${esc(e.name+' '+(e.shift||''))}</span>`).join(', ');
      return `<td class="${c.course.toLowerCase()}"><div class="box ${list.length?'full':''}${changed?' changed':''}"${changed?` title="${esc(was?'Now '+was:'Nobody now')}"`:''}>${inside || (was?`<s>${esc(was)}</s>`:'')}</div></td>`;
    }).join('')+`<td>${notes.map(n=>`<div class="line ${n.course?n.course.toLowerCase():'both'}${diff.notes.includes(d.day)?' changed':''}"><span>${esc(n.text)}</span></div>`).join('') || (diff.notes.includes(d.day)?'<div class="line changed"></div>':'')}</td></tr>`;
  });
  return h+'</tbody></table>';
}
function dayList(p){ // the same on a phone, as on Schedule
  const diff=differences(p), changed=Object.keys(diff.shifts).map(k=>k.split('|').join()), wrong=(p.unknownNames||[]).map(u=>u.name);
  return `<div class="heads" aria-hidden="true"><span></span><b class="links">Links</b><b class="harbor">Harbor</b></div><div class="cal">`+p.days.map(d=>{
    const list=COURSES.flatMap(c=>d[c].map(e=>({...e, course:c}))).sort(inOrder);
    return `<article class="day" id="up-${d.day}"><h3><span class="wd">${esc(String(d.weekday).slice(0,3))} </span>${d.day}</h3><div class="notes">${noteRow(d)}</div>${crew(list,p.year,p.month,d.day,{changed, wrong, noOpen:true})}</article>`;
  }).join('')+'</div>';
}
const noteRow=d=>dayNotes(fileNotes(d)).map(n=>`<p class="note ${n.course?n.course.toLowerCase():'both'}"><span>${esc(n.text)}</span></p>`).join('');
