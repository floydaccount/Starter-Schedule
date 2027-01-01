// Days off that are marked but not saved yet, and saving them. Only the marked days are sent, so nobody's other days can get lost.
import { send } from './backend.js';
import { MONTHS, fetchNow, known, sameRequestsCopy } from './data.js';

var marks={}; // what someone wants, by "2027|January|Pat S|5": true for off, false for not

function there(year, month, name){ var all=known('requests|'+year); return all && all.value[month] && all.value[month][name] || []; }
export function isAsked(year, month, name, day){ return there(year,month,name).indexOf(day)>=0; } // on the website
export function isOff(year, month, name, day){ var k=[year,month,name,day].join('|'); return k in marks?marks[k]:isAsked(year,month,name,day); }
export function isMarked(year, month, name, day){ return isOff(year,month,name,day)!==isAsked(year,month,name,day); } // not saved yet
export function switchDay(year, month, name, day){ marks[[year,month,name,day].join('|')]=!isOff(year,month,name,day); }
export function discardOff(){ marks={}; }

// One line for each person and month: {year, month, name, add, remove}. A day that is on the website by now isn't a change any more
export function offChanges(){
  var by={};
  Object.keys(marks).forEach(function(k){
    var p=k.split('|'), year=Number(p[0]), day=Number(p[3]); if(!isMarked(year,p[1],p[2],day)) return;
    var id=p.slice(0,3).join('|'), c=by[id]=by[id]||{year:year, month:p[1], name:p[2], add:[], remove:[]}; c[marks[k]?'add':'remove'].push(day);
  });
  return Object.keys(by).map(function(id){ var c=by[id]; c.add.sort(number); c.remove.sort(number); return c; }).sort(function(a,b){ return a.year-b.year || MONTHS.indexOf(a.month)-MONTHS.indexOf(b.month); });
}
function number(a,b){ return a-b; }
export function offCount(){ return offChanges().reduce(function(n,c){ return n+c.add.length+c.remove.length; },0); }

// All of it or nothing. Sending the same days twice does no harm, so after UNSURE it can simply be sent again
export function saveOff(){
  var list=offChanges();
  return send({action:'saveDaysOff', changes:list}).then(function(){
    list.forEach(function(c){ sameRequestsCopy(c.year, c.month, c.name, there(c.year,c.month,c.name).filter(function(d){ return c.remove.indexOf(d)<0; }).concat(c.add)); });
    offChanges().length || discardOff();
    new Set(list.map(function(c){ return c.year; })).forEach(function(y){ fetchNow('requests|'+y,true).catch(function(){}); });
  });
}
