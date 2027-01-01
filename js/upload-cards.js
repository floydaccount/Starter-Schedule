// Upload Schedule: the parts of the screen. Everything the script sends is shown as text, never as HTML.
import { upEl } from './up-screen.js';
import { UP, upQuestions, upTitle } from './upload-state.js';

// How it went, used by Clean Up Names too. "done" has the wording, and "press" what each button does: {see, undo, more}.
export function upDoneCard(done,press){
  var card=upEl('div','up-card '+(done.stopped?'up-problems':'up-done')), row=upEl('div','up-row');
  card.appendChild(upEl('h2','',(done.stopped?'':done.undone?'↩ ':'✓ ')+done.heading));
  done.lines.forEach(function(t){ var line=upEl('p','',t); line.style.marginBottom='10px'; card.appendChild(line); });
  if(press.see){ var see=upEl('button','up-btn','See '+done.title); see.onclick=press.see; row.appendChild(see); }
  if(done.canUndo){
    var undo=upEl('button','up-btn up-btn-plain','Undo'); undo.onclick=press.undo; row.appendChild(undo);
  }
  var more=upEl('button','up-btn up-btn-gold',done.more);
  more.onclick=press.more; row.appendChild(more);
  card.appendChild(row);
  if(done.canUndo) card.appendChild(upEl('p','up-hint',done.undoHint)).style.marginTop='12px';
  return card;
}

// A save that stopped partway and could not be put back
export function upPartialCard(p,press){
  var card=upEl('div','up-card up-problems'), row=upEl('div','up-row'), title=upTitle(p);
  card.appendChild(upEl('h2','',title+' was only partly saved'));
  row.style.marginTop='14px';
  card.appendChild(upEl('p','','The website may have a mix of the old and new '+title+'. Press Publish Again to finish putting your file on it, or Undo to go back to the version from before.'));
  var again=upEl('button','up-btn','Publish Again'); again.onclick=press.publish; row.appendChild(again);
  var undo=upEl('button','up-btn up-btn-plain','Undo'); undo.onclick=press.undo; row.appendChild(undo);
  card.appendChild(row);
  return card;
}

export function upMonthCard(p,choose){
  var card=upEl('div','up-card'), tabs=p.tabs||[];
  card.appendChild(upEl('h2','',upTitle(p)));
  if(tabs.length<2) return card;
  var label=upEl('label','up-label','Your file has '+tabs.length+' months. Is this the one you want to publish?');
  label.htmlFor='up-tab';
  var sel=upEl('select','up-input'); sel.id='up-tab';
  tabs.forEach(function(t){
    var twin=tabs.some(function(o){ return o!==t && upTitle(o)===upTitle(t); });
    var opt=upEl('option','',upTitle(t)+(twin?' (tab "'+t.tab+'")':''));
    opt.value=t.tab; opt.selected=t.tab===p.tab;
    sel.appendChild(opt);
  });
  sel.onchange=function(){ choose(sel.value); };
  card.appendChild(label); card.appendChild(sel);
  return card;
}

export function upQuestionCard(p,answered){
  var questions=upQuestions(p);
  if(!questions.length) return null;
  var card=upEl('div','up-card up-question');
  questions.forEach(function(q,i){
    var name=q.name, box=upEl('div'), answer=UP.answers[name]||{};
    if(i) box.style.marginTop='18px';
    var label=upEl('label','up-label','Who is '+name+'?'); label.htmlFor='up-who-'+i; label.style.fontSize='18px';
    box.appendChild(label);
    var hint=upEl('p','',name+' is on '+p.month+' '+q.days.join(', ')+' and is not a name the website knows.'); hint.style.marginBottom='8px';
    box.appendChild(hint);
    var sel=upEl('select','up-input'); sel.id='up-who-'+i;
    [['','-- Choose --'],['new','This is a new starter']].forEach(function(o){ var opt=upEl('option','',o[1]); opt.value=o[0]; sel.appendChild(opt); });
    sel.options[1].selected=!!answer.newStarter;
    var group=upEl('optgroup'); group.label='Or another way of writing:';
    (p.starters||[]).forEach(function(s){
      var opt=upEl('option','',s); opt.value='is:'+s; opt.selected=answer.starter===s;
      group.appendChild(opt);
    });
    sel.appendChild(group);
    sel.onchange=function(){
      answered(name, sel.value==='new' ? {newStarter:true} : sel.value ? {starter:sel.value.substring(3)} : null);
    };
    box.appendChild(sel);
    card.appendChild(box);
  });
  return card;
}

export function upList(items){
  var ul=upEl('ul');
  items.forEach(function(t){ ul.appendChild(upEl('li','',t)); });
  return ul;
}

function upMessages(list){ return (list||[]).map(function(m){ return m.message; }); }

export function upProblemCard(p){
  var list=upMessages(p.problems);
  if(!list.length) return null;
  var card=upEl('div','up-card up-problems');
  card.appendChild(upEl('h3','',list.length===1?'One thing needs fixing first':list.length+' things need fixing first'));
  card.appendChild(upEl('p','','Fix '+(list.length===1?'this':'these')+' in Excel, save the workbook, then press Choose Excel File and pick it again.'));
  card.appendChild(upList(list));
  return card;
}

export function upChangesCard(p){
  var list=p.changes||[], card=upEl('div','up-card');
  if(!p.currentCount && !list.length) return null;
  card.appendChild(upEl('h3','','What will change'));
  if(!list.length) card.appendChild(upEl('p','','Nothing. Your file matches what the website has now.'));
  else if(list.length<=10) card.appendChild(upList(list));
  else {
    var more=upEl('details');
    more.appendChild(upEl('summary','',list.length+' changes. Press here to see them all.'));
    more.appendChild(upList(list));
    card.appendChild(more);
  }
  return card;
}

export function upCheckCard(p){
  var list=upMessages(p.checks);
  if(!list.length) return null;
  var card=upEl('div','up-card up-checks');
  card.appendChild(upEl('h3','','Please check'));
  var marked=p.checks.some(function(c){ return c.day; });
  card.appendChild(upEl('p','',(list.length===1?'This does':'These do')+' not stop you from publishing.'+(marked?' Look for yellow in the schedule below.':'')));
  card.appendChild(upList(list));
  return card;
}

// One row per day, laid out like the workbook
export function upTable(p){
  var marks={}, unknown=(p.unknownNames||[]).map(function(u){ return u.name; });
  (p.unknownNames||[]).forEach(function(u){ (u.days||[]).forEach(function(d){ marks[d]='up-check-row'; }); });
  (p.checks||[]).forEach(function(m){ marks[m.day]='up-check-row'; });
  (p.problems||[]).forEach(function(m){ marks[m.day]='up-problem-row'; });

  var wrap=upEl('div','table-wrap'), table=upEl('table','up-table'), head=upEl('tr'), body=upEl('tbody');
  wrap.style.marginBottom='8px';
  [['Day','18%'],['Links','27%'],['Harbor','27%'],['Course Notes','28%']].forEach(function(c){
    var th=upEl('th','',c[0]); th.style.width=c[1]; head.appendChild(th);
  });
  table.appendChild(upEl('thead')).appendChild(head);
  (p.days||[]).forEach(function(d){
    var tr=upEl('tr',marks[d.day]||'');
    var date=upEl('td','',String(d.weekday||'').substring(0,3)+' ');
    date.appendChild(upEl('span','up-date',p.month.substring(0,3)+' '+d.day));
    tr.appendChild(date);
    ['Links','Harbor'].forEach(function(c){
      var td=upEl('td');
      (d[c]||[]).forEach(function(e){
        var line=upEl('div');
        line.appendChild(upEl('span',unknown.indexOf(e.name)>=0?'up-unknown':'',e.name));
        line.appendChild(document.createTextNode(' '+(e.shift||'')));
        if(e.typed) line.appendChild(upEl('span','up-typed','your file says '+e.typed));
        td.appendChild(line);
      });
      tr.appendChild(td);
    });
    var notes=upEl('td');
    (d.notes||[]).forEach(function(n){
      var line=upEl('div');
      if(n.courses.length===1) line.appendChild(upEl('span','badge badge-'+n.courses[0].toLowerCase(),n.courses[0]));
      line.appendChild(document.createTextNode(n.note));
      notes.appendChild(line);
    });
    tr.appendChild(notes);
    body.appendChild(tr);
  });
  table.appendChild(body);
  wrap.appendChild(table);
  return wrap;
}
