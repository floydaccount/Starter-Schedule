// Schedule tab: the list of shifts for the chosen starter, month and course.
import { esc } from './escape.js';
import { readSchedule } from './schedule-data.js';
import { buildTable, buildTotals } from './schedule-table.js';
import { state } from './state.js';

var searchToken = 0; // counts searches, so a slow answer to an old one can be ignored

export function renderSearch(){
  var q=document.getElementById('search-input').value;
  var m=document.getElementById('month-filter').value;
  var c=document.getElementById('course-filter').value;
  var title=(m==='All'?'':m+' ')+state.year;
  var myToken = ++searchToken;
  function show(count,results,totals){
    document.getElementById('result-count').innerHTML=count;
    document.getElementById('search-results').innerHTML=results;
    document.getElementById('totals-bar').innerHTML=totals;
  }
  show('Loading...','','');
  readSchedule(m).then(function(all){
    if(myToken !== searchToken) return; // a newer search replaced this one
    if(!all.length){ show('0 assignments found','<div class="empty">No schedule loaded yet for '+title+'.</div>',''); return; }
    var rows=all.filter(function(e){return(q===''||e.name===q)&&(c==='All'||e.course===c);});
    show(rows.length+' assignment'+(rows.length!==1?'s':'')+' found'+(q?' <span class="search-badge">'+esc(q)+'</span>':''),
      rows.length?buildTable(rows,true):'<div class="empty">No assignments found</div>', buildTotals(rows));
  }).catch(function(){
    if(myToken === searchToken) show('','<div class="empty">Error loading the '+title+' schedule. Please try again.</div>','');
  });
}
