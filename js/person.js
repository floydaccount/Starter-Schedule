// By Person tab: everything one starter works in the chosen year.
import { esc } from './escape.js';
import { readSchedule } from './schedule-data.js';
import { buildTable, buildTotals } from './schedule-table.js';

var personToken = 0; // counts choices, so a slow answer to an old one can be ignored

export function selectPerson(name){
  var d=document.getElementById('person-detail'),c=document.getElementById('person-shift-count'),myToken=++personToken;
  c.textContent='';
  if(!name){d.innerHTML='<div class="empty">Select a name above</div>';return;}
  d.innerHTML='<div class="empty">Loading...</div>';
  readSchedule('All').then(function(all){
    if(myToken!==personToken) return;
    var rows=all.filter(function(e){return e.name===name;});
    c.textContent=rows.length+' shift'+(rows.length!==1?'s':'')+' scheduled';
    d.innerHTML='<div id="person-name">'+esc(name)+'</div>'+buildTable(rows,false)+'<div class="totals-bar">'+buildTotals(rows)+'</div>';
  }).catch(function(){
    if(myToken===personToken) d.innerHTML='<div class="empty">Error loading the schedule. Please try again.</div>';
  });
}
