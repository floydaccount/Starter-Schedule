// Clean Up Names: the parts of the screen. Everything the script sends is shown as text, never as HTML.
import { nmKey, nmMonths, nmWhen, nmWho } from './names-rules.js';
import { FIRST_YEAR } from './state.js';
import { upCount, upEl } from './up-screen.js';
import { upList } from './upload-cards.js';

function nmButton(text,cls,press,id){
  var b=upEl('button','up-btn '+cls,text);
  b.type='button'; b.onclick=press;
  if(id) b.id=id;
  return b;
}

function nmCard(cls,title,intro){
  var card=upEl('div','up-card '+cls);
  card.appendChild(upEl('h3','',title));
  if(intro) card.appendChild(upEl('p','',intro));
  return card;
}

// "39 shifts and 2 days off, Jan to Jun 2026"
function nmAmount(n){
  return upCount(n.shifts,'shift')+(n.requestDays?' and '+n.requestDays+(n.requestDays===1?' day':' days')+' off':'')+(n.months.length?', '+nmMonths(n.months):'');
}

// A list that starts folded away. "open" is what the screen remembers about which ones are open.
function nmFold(card,id,summary,open){
  var fold=upEl('details');
  fold.open=!!open[id];
  fold.appendChild(upEl('summary','',summary)).id='nm-fold-'+id;
  fold.addEventListener('toggle',function(){ open[id]=fold.open; });
  card.appendChild(fold);
  return fold;
}

export function nmLastCard(last,undo){
  if(!last) return null;
  var card=nmCard('up-done','Last change: '+nmWhen(last.savedAt));
  card.appendChild(upList(last.summary||[]));
  var b=nmButton('Undo','up-btn-plain',undo,'nm-undo'); b.style.marginTop='12px';
  card.appendChild(b);
  return card;
}

// ---- Likely the same person ----
export function nmLikelyIntro(likely){
  return likely.length
    ? nmCard('','Likely the same person','Answer the ones you are sure of. The rest can wait for another time.')
    : nmCard('','Likely the same person','Nothing to answer: no names look like the same person. You can still change any name below.');
}

export function nmLikelyCard(s,i,names,pick,choose){
  var who=nmWho(s), card=nmCard('up-question',who?'Who is '+who+'?':s.names.length===2?s.names.join(' and '):s.names.join(', '));
  s.names.forEach(function(name){
    var n=names.find(function(x){ return x.name===name; }), line=upEl('p');
    line.appendChild(upEl('strong','',name));
    if(n) line.appendChild(document.createTextNode(': '+nmAmount(n)));
    card.appendChild(line);
  });
  if((s.why||[]).length) card.appendChild(upList(s.why));

  var options=who
    ? s.names.filter(function(n){ return n!==who; }).map(function(n){ return [who+' is '+n,{kind:'same', keep:n}]; }).concat([['None of these: '+who+' is someone else',{kind:'different'}]])
    : [['Same person',{kind:'same', keep:s.keep||''}],['Different people',{kind:'different'}]];
  options.push(['Skip for now',{kind:'skip'}]);

  var box=upEl('div','nm-options');
  box.setAttribute('role','radiogroup'); box.setAttribute('aria-label',card.firstChild.textContent);
  options.forEach(function(o,j){
    var label=upEl('label','nm-option'), radio=upEl('input');
    radio.type='radio'; radio.name='nm-pick-'+i; radio.id='nm-pick-'+i+'-'+j;
    radio.checked=!!pick && pick.kind===o[1].kind && (!who || pick.keep===o[1].keep);
    radio.onchange=function(){ choose(s,o[1]); };
    label.appendChild(radio); label.appendChild(upEl('span','',o[0]));
    box.appendChild(label);
    if(radio.checked && o[1].kind==='same' && !who) box.appendChild(nmKeep(s,i,pick,choose));
  });
  card.appendChild(box);
  return card;
}

function nmKeep(s,i,pick,choose){
  var box=upEl('div','nm-keep'), label=upEl('label','up-label','Which name should stay?'), sel=upEl('select','up-input');
  label.htmlFor=sel.id='nm-keep-'+i;
  (pick.keep?[]:['']).concat(s.names).forEach(function(n){
    var opt=upEl('option','',n||'-- Choose --'); opt.value=n; opt.selected=n===pick.keep;
    sel.appendChild(opt);
  });
  sel.onchange=function(){ choose(s,{kind:'same', keep:sel.value}); };
  box.appendChild(label); box.appendChild(sel);
  return box;
}

// ---- All names ----
// "edit" is the name being changed and what is typed so far; "press" has {edit, cancel, rename, keep}
export function nmAllCard(names,merges,renames,edit,open,press){
  var card=nmCard('','All names','Use this for a name that is not in the questions above, or to correct a spelling.');
  var fold=nmFold(card,'all','See all '+names.length+' names',open);
  names.forEach(function(n,i){
    var row=upEl('div','nm-name'), text=upEl('div','nm-name-text'), becomes=merges.find(function(m){ return m.from===n.name; });
    text.appendChild(upEl('strong','',n.name));
    text.appendChild(upEl('div','up-hint',nmAmount(n)));
    if((n.alsoWrittenAs||[]).length) text.appendChild(upEl('div','up-hint','Also written as '+n.alsoWrittenAs.join(', ')));
    if(becomes) text.appendChild(upEl('div','nm-becomes','Becomes '+becomes.to+(renames.has(n.name)?'':' (your answer above)')));
    row.appendChild(text);
    if(edit.name===n.name) row.appendChild(nmEditor(n.name,names,edit,press));
    else if(renames.has(n.name)) row.appendChild(nmButton('Don’t Change','up-btn-gold',function(){ press.keep(n.name); },'nm-change-'+i));
    else if(!becomes) row.appendChild(nmButton('Change','up-btn-gold',function(){ press.edit(n.name); },'nm-change-'+i));
    fold.appendChild(row);
  });
  return card;
}

function nmEditor(name,names,edit,press){
  var box=upEl('div','nm-editor');
  var label=upEl('label','up-label',name+' is the same person as'), sel=upEl('select','up-input');
  label.htmlFor=sel.id='nm-into';
  sel.appendChild(upEl('option','','-- Choose --')).value='';
  names.forEach(function(n){ if(n.name!==name) sel.appendChild(upEl('option','',n.name)).value=n.name; });
  sel.onchange=function(){ if(sel.value) press.rename(name,sel.value); };
  box.appendChild(label); box.appendChild(sel);

  var label2=upEl('label','up-label','Or type how the name should be written'), input=upEl('input','up-input');
  label2.style.marginTop='14px';
  label2.htmlFor=input.id='nm-typed';
  input.type='text'; input.maxLength=40; input.autocomplete='off'; input.value=edit.typed;
  input.oninput=function(){ edit.typed=input.value; };
  function use(){ press.rename(name,input.value); }
  input.onkeydown=function(e){ if(e.key==='Enter') use(); };
  box.appendChild(label2); box.appendChild(input);

  var row=upEl('div','up-row'); row.style.marginTop='12px';
  row.appendChild(nmButton('Use This Name','',use,'nm-use'));
  row.appendChild(nmButton('Cancel','up-btn-gold',press.cancel,'nm-cancel'));
  box.appendChild(row);
  return box;
}

// ---- Things to check ----
export function nmChecksCard(checks,open,openMonth){
  if(!checks.length) return null;
  var card=nmCard('up-checks','Things to check','These may be mistakes in the schedule. They are not changed here. Open the month in the Scheduler to fix one.');
  var into=checks.length>10?nmFold(card,'checks','See all '+checks.length,open):card;
  checks.forEach(function(c,i){
    var row=upEl('div','nm-name');
    row.appendChild(upEl('div','nm-name-text',c.message));
    if(nmMonths([c]) && c.year>=FIRST_YEAR) row.appendChild(nmButton('Open '+c.month+' '+c.year,'up-btn-gold',function(){ openMonth(c); },'nm-check-'+i));
    into.appendChild(row);
  });
  return card;
}

// ---- What will change ----
export function nmChangeLine(c,verb){
  var what=[];
  if(c.shifts) what.push(upCount(c.shifts,'shift'));
  if(c.requestDays) what.push(c.requestDays+(c.requestDays===1?' day':' days')+' off');
  return c.from+' '+verb+' '+c.to+(what.length?': '+what.join(' and '):'')+((c.months||[]).length?', '+nmMonths(c.months):'')+'.';
}

export function nmDifferentLine(pair){ return pair[0]+' and '+pair[1]+' are different people. The website will not ask about them again.'; }

export function nmPreviewCards(p,sent,back){
  var problems=p.problems||[], warnings=p.warnings||[], cards=[], row=upEl('div','up-row'), card;
  if(problems.length){
    card=nmCard('up-problems',problems.length===1?'One thing needs fixing first':problems.length+' things need fixing first');
    card.appendChild(upList(problems));
    cards.push(card);
  }
  if(warnings.length){
    card=nmCard('up-checks','Please check','You can still save if this is right.');
    card.appendChild(upList(warnings));
    cards.push(card);
  }
  card=nmCard('','What will change');
  card.appendChild(upList((p.changes||[]).map(function(c){ return nmChangeLine(c,'becomes'); }).concat(sent.different.map(nmDifferentLine))));
  if((p.changes||[]).length) card.appendChild(upEl('p','up-hint','Only names change. Days, courses, times and notes stay as they are.')).style.marginTop='10px';
  row.style.marginTop='14px';
  row.appendChild(nmButton('Change My Answers','up-btn-gold',back,'nm-back'));
  card.appendChild(row);
  cards.push(card);
  return cards;
}
