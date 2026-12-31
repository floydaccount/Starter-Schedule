// Upload Schedule: what the screen is working on, and small helpers.
// The workbook is sent as it is. The Apps Script reads it, applies the rules and sends back a preview to show here.
import { upNewScreen } from './up-screen.js';

export var UP=upNewScreen({title:'Upload Schedule', show:'Show Preview', hint:'You will see a preview first. Nothing on the website changes until you press Publish.',
  file:null, preview:null, answers:{}, sentAnswers:'', done:null, partial:false});

export function upTitle(p){ return p.month+' '+p.year; }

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
