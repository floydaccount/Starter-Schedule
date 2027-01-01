// All requests: Calendar View, and the summary table under both views.
import { MDAYS, MSTART } from './dates.js';
import { esc } from './escape.js';
import { state } from './state.js';

export function buildSummaryTable(month, requests){
  var monthIdx = Object.keys(MDAYS).indexOf(month);
  var dh = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  var rows = '', rowNum = 0;
  state.allNames.forEach(function(name){
    var days = requests[name];
    if(days&&days.length>0){
      rowNum++;
      var sorted = days.slice().sort(function(a,b){return a-b;});
      var list = sorted.map(function(d){ var dt=new Date(state.year,monthIdx,d); return dh[dt.getDay()]+' '+d; }).join(', ');
      rows += '<tr class="'+(rowNum%2===0?'even':'odd')+'">';
      rows += '<td style="font-weight:bold">'+esc(name)+'</td><td>'+esc(list)+'</td>';
      rows += '<td style="text-align:center;font-weight:bold">'+days.length+'</td></tr>';
    }
  });
  if(!rows) return '';
  return '<table class="req-summary-table" style="margin-top:20px;"><thead><tr>'
    +'<th style="width:20%">Starter</th><th>Days Off</th>'
    +'<th style="width:10%;text-align:center">Total Days</th>'
    +'</tr></thead><tbody>'+rows+'</tbody></table>';
}

export function renderCalendarContent(month, requests){
  var container = document.getElementById('requests-view-content');
  var monthIdx = Object.keys(MDAYS).indexOf(month);
  var totalDays = MDAYS[month] || 30;
  var startDay = MSTART[month] || 0;
  var dh = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  var anyReqs = state.allNames.some(function(n){ return requests[n] && requests[n].length > 0; });

  if(!anyReqs){
    container.innerHTML = '<div class="empty">No requests for '+month+' yet.</div>';
    return;
  }

  var calHtml = '<div class="req-cal-grid">';
  for(var i=0;i<7;i++) calHtml += '<div class="req-cal-header">'+dh[i]+'</div>';
  for(var i=0;i<startDay;i++) calHtml += '<div class="req-cal-cell empty-cell"></div>';
  for(var d=1;d<=totalDays;d++){
    var dt = new Date(state.year, monthIdx, d);
    var offNames = [];
    for(var n in requests){ if(requests[n]&&requests[n].indexOf(d)>=0) offNames.push(n); }
    var hasReq = offNames.length > 0;
    calHtml += '<div class="req-cal-cell'+(hasReq?' has-requests':'')+'">';
    calHtml += '<div class="req-day-num">'+d+'</div><div class="req-day-name">'+dh[dt.getDay()]+'</div>';
    offNames.forEach(function(n){ calHtml += '<span class="req-name-tag">'+esc(n)+'</span>'; });
    calHtml += '</div>';
  }
  calHtml += '</div>';

  container.innerHTML = calHtml + buildSummaryTable(month, requests);
}
