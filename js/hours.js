// Schedule tab: Hours by Starter.
import { esc } from './escape.js';
import { readSchedule } from './schedule-data.js';
import { shiftHours } from './schedule-table.js';
import { state } from './state.js';

var hoursToken = 0; // counts choices, so a slow answer to an old one can be ignored

export function renderHours(){
  if(state.role !== 'admin'){
    document.getElementById('hours-content').innerHTML = '<div class="empty">Hours by Starter is available with the schedule password only.</div>';
    return;
  }
  var month = document.getElementById('hours-month').value;
  var starter = document.getElementById('hours-starter').value;
  var container = document.getElementById('hours-content');
  var myToken = ++hoursToken;
  if(!month || !starter){
    container.innerHTML = '<div class="empty">Select a month and starter above to view hours.</div>';
    return;
  }
  container.innerHTML = '<div class="empty">Loading...</div>';

  var allMonths = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  var monthsToLoad = (month === 'All') ? allMonths : [month];
  readSchedule(month).then(function(rows){
    if(myToken === hoursToken) buildHoursTable(rows, month, starter, monthsToLoad);
  }).catch(function(){
    if(myToken === hoursToken) container.innerHTML = '<div class="empty">Error loading the schedule. Please try again.</div>';
  });
}

var _hoursSortCol = 'name', _hoursSortAsc = true;

var _hoursLastArgs = null;

function buildHoursTable(allRows, selectedMonth, selectedStarter, monthsToLoad, sortCol, sortAsc){
  var container = document.getElementById('hours-content');

  // Remember args for re-sort
  _hoursLastArgs = [allRows, selectedMonth, selectedStarter, monthsToLoad];
  if(sortCol !== undefined){ _hoursSortCol = sortCol; _hoursSortAsc = sortAsc; }

  // Filter by starter
  var rows = allRows;
  if(selectedStarter !== 'All') rows = rows.filter(function(r){ return r.name === selectedStarter; });

  if(rows.length === 0){
    container.innerHTML = '<div class="empty">No data found.</div>';
    return;
  }

  // Build hours matrix: starter -> month -> hours
  var starters = selectedStarter === 'All' ? Array.from(new Set(rows.map(function(r){ return r.name; }))).sort() : [selectedStarter];
  var hoursMap = {}; // name -> month -> hours
  starters.forEach(function(n){ hoursMap[n] = {}; });

  rows.forEach(function(r){
    if(!hoursMap[r.name]) return;
    if(!hoursMap[r.name][r.month]) hoursMap[r.name][r.month] = 0;
    hoursMap[r.name][r.month] += shiftHours(r.shift);
  });

  // Build sortable starter list
  var starterTotals = {};
  starters.forEach(function(n){
    var t = 0;
    monthsToLoad.forEach(function(m){ t += (hoursMap[n] && hoursMap[n][m]) || 0; });
    starterTotals[n] = t;
  });
  var sortedStarters = starters.slice().filter(function(n){
    return monthsToLoad.some(function(m){ return hoursMap[n] && hoursMap[n][m] > 0; });
  });
  sortedStarters.sort(function(a, b){
    var av, bv;
    if(_hoursSortCol === 'name'){
      av = a.toLowerCase(); bv = b.toLowerCase();
      return _hoursSortAsc ? (av < bv ? -1 : av > bv ? 1 : 0) : (av > bv ? -1 : av < bv ? 1 : 0);
    } else if(_hoursSortCol === 'total'){
      av = starterTotals[a]; bv = starterTotals[b];
    } else {
      av = (hoursMap[a] && hoursMap[a][_hoursSortCol]) || 0;
      bv = (hoursMap[b] && hoursMap[b][_hoursSortCol]) || 0;
    }
    return _hoursSortAsc ? av - bv : bv - av;
  });

  // Sort arrow helper
  function arrow(col){ return _hoursSortCol===col ? (_hoursSortAsc?' ▲':' ▼') : ' ⇅'; }

  // Build table
  var html = '<div style="overflow-x:auto;"><table style="border-collapse:collapse;width:100%;font-size:13px;">';

  // Header
  var thBase = 'background:#1a3a1a;color:#e8d8a0;padding:8px 12px;text-align:left;border:1px solid #145a30;user-select:none;';
  var thCtr  = 'background:#1a3a1a;color:#e8d8a0;padding:8px 8px;text-align:center;border:1px solid #145a30;user-select:none;';
  var thTot  = 'background:#1a6b3a;color:#e8d8a0;padding:8px 8px;text-align:center;border:1px solid #145a30;user-select:none;';
  html += '<thead><tr>';
  html += '<th style="'+thBase+'" data-sort="name">Starter'+arrow('name')+'</th>';
  monthsToLoad.forEach(function(m){
    html += '<th style="'+thCtr+'" data-sort="'+m+'">'+m.substring(0,3)+arrow(m)+'</th>';
  });
  html += '<th style="'+thTot+'" data-sort="total">Total'+arrow('total')+'</th>';
  html += '</tr></thead><tbody>';

  // Rows
  var rowNum = 0;
  sortedStarters.forEach(function(n){
    rowNum++;
    var bg = rowNum%2===0?'#faf8f3':'#fff';
    var total = 0;
    html += '<tr style="background:'+bg+';">';
    html += '<td style="padding:7px 12px;border:1px solid #e0d8c8;font-weight:bold;">'+esc(n)+'</td>';
    monthsToLoad.forEach(function(m){
      var hrs = (hoursMap[n] && hoursMap[n][m]) || 0;
      total += hrs;
      html += '<td style="padding:7px 8px;border:1px solid #e0d8c8;text-align:center;color:'+(hrs>0?'#1a3a1a':'#ccc')+';">'+(hrs>0?hrs+'h':'')+'</td>';
    });
    html += '<td style="padding:7px 8px;border:1px solid #e0d8c8;text-align:center;font-weight:bold;background:#e8f5ed;color:#1a3a1a;">'+total+'h</td>';
    html += '</tr>';
  });

  // Totals row
  html += '<tr style="background:#e8f5ed;">';
  html += '<td style="padding:7px 12px;border:1px solid #c8dfc8;font-weight:bold;color:#1a3a1a;">TOTAL</td>';
  var grandTotal = 0;
  monthsToLoad.forEach(function(m){
    var mTotal = 0;
    starters.forEach(function(n){ mTotal += (hoursMap[n] && hoursMap[n][m]) || 0; });
    grandTotal += mTotal;
    html += '<td style="padding:7px 8px;border:1px solid #c8dfc8;text-align:center;font-weight:bold;color:#1a3a1a;">'+(mTotal>0?mTotal+'h':'')+'</td>';
  });
  html += '<td style="padding:7px 8px;border:1px solid #c8dfc8;text-align:center;font-weight:bold;background:#1a3a1a;color:#e8d8a0;">'+grandTotal+'h</td>';
  html += '</tr>';

  html += '</tbody></table></div>';
  container.innerHTML = html;

  // Press a heading to sort by it; press it again to turn the order round
  container.querySelectorAll('th[data-sort]').forEach(function(th){
    th.addEventListener('click', function(){
      var col = th.getAttribute('data-sort'), asc = _hoursSortCol===col ? !_hoursSortAsc : false;
      buildHoursTable(_hoursLastArgs[0],_hoursLastArgs[1],_hoursLastArgs[2],_hoursLastArgs[3],col,asc);
    });
  });
}
