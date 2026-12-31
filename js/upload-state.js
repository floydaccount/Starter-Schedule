// Upload Schedule: what the screen is working on, and small helpers.
// The workbook is sent as it is. The Apps Script reads it, applies the rules and sends back a preview to show here.
// Everything the script sends is put on the page as text, never as HTML.
export var UP={file:null, preview:null, answers:{}, sentAnswers:'', done:null, partial:false, unsure:null, askPassword:false, busy:false, saving:false, reload:false, message:'', kind:''};

export function upEl(tag,cls,text){
  var el=document.createElement(tag);
  if(cls) el.className=cls;
  if(text!==undefined) el.textContent=text;
  return el;
}

export function upById(id){ return document.getElementById(id); }

export function upTitle(p){ return p.month+' '+p.year; }

export function upCount(n,word){ return n+' '+word+(n===1?'':'s'); }

// The script treats names as the same when only capitals, spaces or periods differ
function upPlain(name){ return String(name).replace(/[.\s]/g,'').toLowerCase(); }

// The names to ask about: the unknown ones, plus the ones already answered so an answer can still be changed
export function upQuestions(p){
  var list=(p.unknownNames||[]).map(function(u){ return {name:u.name, days:u.days||[]}; });
  Object.keys(UP.answers).forEach(function(name){
    if(list.some(function(q){ return q.name===name; })) return;
    var days=(p.days||[]).filter(function(d){
      return (d.Links||[]).concat(d.Harbor||[]).some(function(e){ return upPlain(e.typed||e.name)===upPlain(name); });
    }).map(function(d){ return d.day; });
    if(days.length) list.push({name:name, days:days});
  });
  return list.sort(function(a,b){ return a.days[0]-b.days[0] || (a.name<b.name?-1:1); });
}

export function upUnanswered(){
  return upQuestions(UP.preview).filter(function(q){ return !UP.answers[q.name]; });
}
