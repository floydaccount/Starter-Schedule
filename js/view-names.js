// Clean Up Names: one line for each suggestion and one for each name, with a single choice on it. All the script sends is escaped.
import { FIRST_YEAR, isPhone } from './ui.js';
import { esc } from './escape.js';
import { choices, nm } from './names.js';
import { nmKey, nmMonths, nmWhen, nmWho } from './names-rules.js';

const count=(n,word)=>n+' '+word+(n===1?'':'s'), daysOff=n=>n+(n===1?' day':' days')+' off', items=l=>`<ul>${l.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`;
const amount=n=>count(n.shifts,'shift')+(n.requestDays?', '+daysOff(n.requestDays):'');
export const nameTable={sort:{by:'name', down:false}};

export function namesSide(){
  const r=nm.review; if(!r) return '';
  return (r.lastChange?`<section><h2>Last change</h2><p class="sub">${esc(nmWhen(r.lastChange.savedAt))}</p>${items(r.lastChange.summary||[])}<button class="btn plain" data-act="nmUndo">Undo it</button></section>`:'')
    +(isPhone()?'':thingsToCheck(r));
}
// Possible mistakes in the schedule, with the way to the month. On a phone they come last
function thingsToCheck(r){
  return r.checks.length?`<section class="check"><h2>Things to check</h2><div class="checks scrolls">${r.checks.map((c,i)=>`<p>${esc(c.message)}${nmMonths([c]) && c.year>=FIRST_YEAR?` <button class="link" data-act="openCheck" data-i="${i}">Open ${esc(c.month)}</button>`:''}</p>`).join('')}</div></section>`:'';
}

export function namesMain(){
  const r=nm.review; if(!r) return `<p class="empty">${nm.state==='reading'?'':'For someone who is in the schedule under two names. Nothing changes until you press Save.'}</p>`;
  return `<section><h2>Likely the same person</h2>${r.likely.length?`<table class="names likely"><tbody>${r.likely.map(likely).join('')}</tbody></table>`:'<p>No names look like the same person.</p>'}</section><section><h2>All names</h2>${everyone(r)}</section>${isPhone()?thingsToCheck(r):''}`;
}

function likely(s, i){
  const who=nmWho(s), pick=nm.picks.get(nmKey(s))||{}, value=pick.kind==='same'?'same|'+pick.keep:pick.kind||'', known=n=>nm.review.names.find(x=>x.name===n);
  const options=(who?s.names.filter(n=>n!==who).map(n=>['same|'+n,who+' is '+n]).concat([['different','None of these']])
    :[...new Set([s.keep].concat(s.names))].filter(Boolean).map(n=>['same|'+n,'Same person: '+n]).concat([['different','Different people']]));
  return `<tr class="${value?'picked':''}"><th scope="row">${s.names.map(n=>`<p><b>${esc(n)}</b> ${known(n)?esc(amount(known(n))+(known(n).months.length?', '+nmMonths(known(n).months):'')):''}</p>`).join('')}<p class="sub">${esc((s.why||[]).join(' '))}</p></th>`
    +`<td><select id="likely-${i}" data-likely="${i}" aria-label="${esc(who?'Who is '+who+'?':s.names.join(', '))}"><option value="">${who?'Who is '+esc(who)+'?':'Same person?'}</option>${options.map(([v,t])=>`<option value="${esc(v)}"${v===value?' selected':''}>${esc(t)}</option>`).join('')}</select></td></tr>`;
}

function everyone(r){
  const {by,down}=nameTable.sort, value={name:n=>n.name, shifts:n=>n.shifts, off:n=>n.requestDays}[by], list=r.names.slice().sort((a,b)=>(down?-1:1)*(by==='name'?a.name.localeCompare(b.name):value(a)-value(b)) || a.name.localeCompare(b.name));
  const head=(key,text,cls)=>`<th scope="col" class="${cls||''}"${key===by?` aria-sort="${down?'descending':'ascending'}"`:''}><button id="names-by-${key}" data-act="nameSort" data-by="${key}">${text}${key===by?`<span class="arrow" aria-hidden="true"> ${down?'▼':'▲'}</span>`:''}</button></th>`;
  const merges=choices().merges, all=r.names.map(n=>n.name);
  return `<table class="names all"><thead><tr>${head('name','Name')}${head('shifts','Shifts','num')}${head('off','Days off','num only-wide')}<th class="only-wide">Months</th><th>Change to</th></tr></thead><tbody>`+list.map((n,i)=>{
    const to=nm.renames.get(n.name), becomes=merges.find(m=>m.from===n.name), option=x=>`<option value="${esc(x)}"${x===to?' selected':''}>${esc(x)}</option>`;
    const choose=becomes && !to?`<span class="becomes">${esc(becomes.to)}</span>`:`<select id="rename-${i}" data-rename="${esc(n.name)}" aria-label="${esc('Change '+n.name+' to')}"><option value=""></option>${to && !all.includes(to)?option(to):''}<option value="?">Another spelling…</option><optgroup label="Same person as">${all.filter(x=>x!==n.name).sort((a,b)=>a.localeCompare(b)).map(option).join('')}</optgroup></select>`;
    return `<tr class="${becomes?'picked':''}"><th scope="row"><b>${esc(n.name)}</b>${(n.alsoWrittenAs||[]).length?`<p class="sub">also ${esc(n.alsoWrittenAs.join(', '))}</p>`:''}</th><td class="num">${n.shifts||''}</td><td class="num only-wide">${n.requestDays||''}</td><td class="sub only-wide">${esc(nmMonths(n.months))}</td><td>${choose}</td></tr>`;
  }).join('')+'</tbody></table>';
}

// ---- boxes ----
export function spellForm(name){ return `<form id="spell-form" class="ask" data-from="${esc(name)}"><h2>How should ${esc(name)} be written?</h2><label>Name <input id="spell-name" maxlength="40" autocomplete="off" value="${esc(name)}"></label><p id="spell-say" role="alert"></p><div class="buttons"><button class="btn">Done</button><button type="button" class="btn plain" data-act="closeAsk">Cancel</button></div></form>`; }
export function namesPreview(){
  const p=nm.preview, problems=p.problems||[], warnings=p.warnings||[], go=p.canSave!==false && !problems.length;
  const lines=(p.changes||[]).map(c=>{ const what=[c.shifts?count(c.shifts,'shift'):'',c.requestDays?daysOff(c.requestDays):'',(c.months||[]).length?nmMonths(c.months):''].filter(Boolean).join(', '); return c.from+' becomes '+c.to+(what?': '+what:'')+'.'; }).concat(nm.sent.different.map(d=>d[0]+' and '+d[1]+' are different people.'));
  return `<h2>${go?'Save these names?':'This can’t be saved yet'}</h2>${nm.why?`<p class="bad-text">${esc(nm.why)}</p>`:''}${problems.length?`<div class="fix">${items(problems)}</div>`:''}${warnings.length?`<div class="check"><b>Please check</b>${items(warnings)}</div>`:''}${items(lines)}${go && (p.changes||[]).length?'<p class="sub">In every month, and in the next Excel upload too.</p>':''}`
    +`<div class="buttons">${go?'<button class="btn" data-act="nmSave">Save</button>':''}<button class="btn plain" data-act="closeAsk">Go back</button></div>`;
}
