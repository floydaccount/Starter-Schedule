// Schedule tab: the list of shifts for the chosen starter, month and course.
import { apiRead } from './backend.js';
import { STATIC_YEAR, isStaticMonth } from './dates.js';
import { RAW_DATA } from './schedule-2026.js';
import { buildTable, buildTotals } from './schedule-table.js';
import { state } from './state.js';

var searchToken = 0; // counts searches, so a slow answer to an old one can be ignored

export function renderSearch(){
  var q=document.getElementById('search-input').value;
  var m=document.getElementById('month-filter').value;
  var c=document.getElementById('course-filter').value;

  // Future months - pull from Google Sheets via Cloudflare Worker
  var myToken = ++searchToken;
  if(m!=='All' && !isStaticMonth(m)){
    document.getElementById('result-count').innerHTML='Loading...';
    document.getElementById('search-results').innerHTML='';
    document.getElementById('totals-bar').innerHTML='';
    apiRead({action:'getSchedule',month:m}).then(function(data){
      if(myToken !== searchToken) return; // a newer search replaced this one
      if(data.status==='success'&&data.entries.length>0){
        var monthIdx=['January','February','March','April','May','June','July','August','September','October','November','December'].indexOf(m);
        var rows=data.entries.map(function(e){
          // Date may come back as ISO string from Google Sheets - convert to "Jul 1" format
          var dateStr = e.date;
          var shiftStr = e.shift || '';
          // If date looks like ISO format, convert it
          if(dateStr && dateStr.indexOf('T') > 0){
            var d = new Date(dateStr);
            var monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
            dateStr = monthNames[d.getUTCMonth()] + ' ' + d.getUTCDate();
          }
          // If shift looks like ISO format, it's wrong - use empty string
          if(shiftStr && shiftStr.indexOf('T') > 0) shiftStr = '';
          // Get day name from date
          var dayNum = parseInt(dateStr.split(' ')[1]);
          var dt = new Date(state.year, monthIdx, dayNum);
          var dayName = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][dt.getDay()];
          return {date:dateStr, day:dayName, month:m, course:e.course, name:e.name, shift:shiftStr};
        }).filter(function(e){return(q===''||e.name===q)&&(c==='All'||e.course===c);});
        // Remove duplicates by date+course+slot
        var seen = {};
        rows = rows.filter(function(e){
          var key = e.date+'|'+e.course+'|'+e.name;
          if(seen[key]) return false;
          seen[key] = true;
          return true;
        });
        rows.sort(function(a,b){return parseInt(a.date.split(' ')[1])-parseInt(b.date.split(' ')[1]);});
        document.getElementById('result-count').innerHTML=rows.length+' assignment'+(rows.length!==1?'s':'')+' found'+(q?' <span class="search-badge">'+q+'</span>':'');
        if(rows.length===0){document.getElementById('search-results').innerHTML='<div class="empty">No assignments found</div>';document.getElementById('totals-bar').innerHTML='';return;}
        document.getElementById('search-results').innerHTML=buildTable(rows,true);
        document.getElementById('totals-bar').innerHTML=buildTotals(rows);
      } else {
        document.getElementById('result-count').innerHTML='0 assignments found';
        document.getElementById('search-results').innerHTML='<div class="empty">No schedule loaded yet for '+m+' '+state.year+'.</div>';
        document.getElementById('totals-bar').innerHTML='';
      }
    }).catch(function(){
      document.getElementById('result-count').innerHTML='';
      document.getElementById('search-results').innerHTML='<div class="empty">Error loading '+m+' schedule. Please try again.</div>';
    });
    return;
  }

  // Jan-Jun static data
  var staticRows=(state.year===STATIC_YEAR)?RAW_DATA.filter(function(e){return(q===''||e.name===q)&&(m==='All'||e.month===m)&&(c==='All'||e.course===c);}):[];

  if(m !== 'All'){
    // Single static month
    document.getElementById('result-count').innerHTML=staticRows.length+' assignment'+(staticRows.length!==1?'s':'')+' found'+(q?' <span class="search-badge">'+q+'</span>':'');
    if(staticRows.length===0){document.getElementById('search-results').innerHTML='<div class="empty">No assignments found</div>';document.getElementById('totals-bar').innerHTML='';return;}
    document.getElementById('search-results').innerHTML=buildTable(staticRows,true);
    document.getElementById('totals-bar').innerHTML=buildTotals(staticRows);
    return;
  }

  // All Months - combine static data with Google Sheets months
  document.getElementById('result-count').innerHTML='Loading...';
  var sheetMonths = (state.year===STATIC_YEAR) ? ['July','August','September','October','November','December'] : ['January','February','March','April','May','June','July','August','September','October','November','December'];
  var allRows = staticRows.slice();
  var loaded = 0;
  var monthIdx = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  var dh = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

  function finishAllMonths(){
    if(myToken !== searchToken) return;
    var filtered = allRows.filter(function(e){return(q===''||e.name===q)&&(c==='All'||e.course===c);});
    filtered.sort(function(a,b){
      var mi = monthIdx.indexOf(a.month) - monthIdx.indexOf(b.month);
      if(mi!==0) return mi;
      return parseInt(a.date.split(' ')[1]) - parseInt(b.date.split(' ')[1]);
    });
    document.getElementById('result-count').innerHTML=filtered.length+' assignment'+(filtered.length!==1?'s':'')+' found'+(q?' <span class="search-badge">'+q+'</span>':'');
    if(filtered.length===0){document.getElementById('search-results').innerHTML='<div class="empty">No assignments found</div>';document.getElementById('totals-bar').innerHTML='';return;}
    document.getElementById('search-results').innerHTML=buildTable(filtered,true);
    document.getElementById('totals-bar').innerHTML=buildTotals(filtered);
  }

  function loadSheetMonth(idx){
    if(idx >= sheetMonths.length){ finishAllMonths(); return; }
    var mon = sheetMonths[idx];
    apiRead({action:'getSchedule', month:mon}).then(function(data){
      if(data.status==='success' && data.entries.length>0){
        var mIdx = monthIdx.indexOf(mon);
        data.entries.forEach(function(e){
          var dayNum = parseInt(e.date.split(' ')[1]);
          var dt = new Date(state.year, mIdx, dayNum);
          var shift = String(e.shift||'');
          if(shift.indexOf('S:')===0) shift = shift.substring(2);
          allRows.push({date:e.date, day:dh[dt.getDay()], month:mon, course:e.course, name:e.name, shift:shift});
        });
      }
      loadSheetMonth(idx+1);
    }).catch(function(){ loadSheetMonth(idx+1); });
  }
  loadSheetMonth(0);
}
