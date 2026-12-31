// By Person tab.
import { STATIC_YEAR } from './dates.js';
import { RAW_DATA } from './schedule-2026.js';
import { buildTable, buildTotals } from './schedule-table.js';
import { state } from './state.js';

var MONTHS=['January','February','March','April','May','June'];

export function selectPerson(name){
  var d=document.getElementById('person-detail'),c=document.getElementById('person-shift-count');
  if(!name){d.innerHTML='<div class="empty">Select a name above</div>';c.textContent='';return;}
  var rows=(state.year===STATIC_YEAR)?RAW_DATA.filter(function(e){return e.name===name;}):[];
  rows.sort(function(a,b){var mi=MONTHS.indexOf(a.month)-MONTHS.indexOf(b.month);if(mi!==0)return mi;return parseInt(a.date.split(' ')[1])-parseInt(b.date.split(' ')[1]);});
  c.textContent=rows.length+' shift'+(rows.length!==1?'s':'')+' scheduled';
  d.innerHTML='<div id="person-name">'+name+'</div>'+buildTable(rows,false)+'<div class="totals-bar">'+buildTotals(rows)+'</div>';
}
