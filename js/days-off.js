// Request Days Off tab.
import { apiCall } from './backend.js';
import { DNAMES, MDAYS, MSTART } from './dates.js';
import { state } from './state.js';

function getKey(n,m){return n+'|'+m;}

export function loadAndRenderCalendar(){
  var name=document.getElementById('req-name').value,month=document.getElementById('req-month').value;
  if(!name||!month){alert('Please select your name and a month.');return;}
  document.getElementById('req-status').textContent='Loading...';
  
  // Set a 5 second timeout - if API doesn't respond, show calendar anyway
  var done = false;
  var timeout = setTimeout(function(){
    if(!done){ done=true; renderCalUI(name,month); }
  }, 5000);
  
  apiCall({action:'getRequests',month:month}).then(function(data){
    if(!done){
      done=true;
      clearTimeout(timeout);
      if(data.status==='success'){for(var n in data.requests)state.requestsCache[getKey(n,month)]=data.requests[n];}
      renderCalUI(name,month);
    }
  }).catch(function(){
    if(!done){ done=true; clearTimeout(timeout); renderCalUI(name,month); }
  });
}

function renderCalUI(name, month) {
  var key = getKey(name, month);
  if (!state.requestsCache[key]) state.requestsCache[key] = [];
  var offDays = state.requestsCache[key];
  var totalDays = MDAYS[month] || 30;
  var startDay = MSTART[month] || 0;
  var monthIdx = Object.keys(MDAYS).indexOf(month);
  var container = document.getElementById('req-calendar');
  container.innerHTML = '';

  // Build calendar grid using DOM
  var grid = document.createElement('div');
  grid.className = 'cal-grid';

  // Day headers
  for (var i = 0; i < 7; i++) {
    var hdr = document.createElement('div');
    hdr.className = 'cal-header';
    hdr.textContent = DNAMES[i];
    grid.appendChild(hdr);
  }

  // Empty cells
  for (var i = 0; i < startDay; i++) {
    var empty = document.createElement('div');
    empty.className = 'cal-day empty-day';
    grid.appendChild(empty);
  }

  // Day cells
  for (var d = 1; d <= totalDays; d++) {
    var isOff = offDays.indexOf(d) >= 0;
    var dt = new Date(state.year, monthIdx, d);
    var cell = document.createElement('div');
    cell.className = 'cal-day' + (isOff ? ' unavailable' : '');
    cell.innerHTML = '<div class="day-num">' + d + '</div><div class="day-name">' + DNAMES[dt.getDay()] + '</div>';
    (function(day, n, m) {
      cell.onclick = function() { toggleDay(n, m, day); };
    })(d, name, month);
    grid.appendChild(cell);
  }
  container.appendChild(grid);

  // Summary
  if (offDays.length > 0) {
    var sorted = offDays.slice().sort(function(a,b){return a-b;});
    var list = sorted.map(function(d){
      var dt = new Date(state.year, monthIdx, d);
      return DNAMES[dt.getDay()] + ' ' + month.substring(0,3) + ' ' + d;
    }).join(', ');
    var summary = document.createElement('div');
    summary.style.cssText = 'background:#fff3f3;border:1px solid #e0c0c0;border-radius:8px;padding:12px 16px;margin-top:8px;';
    summary.innerHTML = '<strong style="color:#8b1a1a;">Requested off in ' + month + ':</strong><div style="margin-top:4px;font-size:14px;color:#444;">' + list + '</div>';
    container.appendChild(summary);
  }

  // Submit button
  var btnDiv = document.createElement('div');
  btnDiv.style.marginTop = '16px';
  var btn = document.createElement('button');
  btn.textContent = 'Submit Request';
  btn.style.cssText = 'padding:10px 28px;background:#1a3a1a;color:#e8d8a0;border:none;border-radius:8px;cursor:pointer;font-family:Georgia,serif;font-size:15px;font-weight:bold;';
  btn.onclick = function() { submitReq(name, month); };
  var statusSpan = document.createElement('span');
  statusSpan.id = 'sub-status';
  statusSpan.style.cssText = 'font-size:13px;color:#1a6b3a;margin-left:12px;';
  btnDiv.appendChild(btn);
  btnDiv.appendChild(statusSpan);
  container.appendChild(btnDiv);

  document.getElementById('req-status').textContent = offDays.length > 0
    ? offDays.length + ' day' + (offDays.length !== 1 ? 's' : '') + ' marked. Click Submit to save.'
    : 'Click any day to mark unavailable, then Submit.';
}

function toggleDay(name,month,day){
  var key=getKey(name,month);if(!state.requestsCache[key])state.requestsCache[key]=[];
  var idx=state.requestsCache[key].indexOf(day);if(idx>=0)state.requestsCache[key].splice(idx,1);else state.requestsCache[key].push(day);
  renderCalUI(name,month);
}

function submitReq(name,month){
  var days=state.requestsCache[getKey(name,month)]||[];
  var el=document.getElementById('sub-status');
  el.textContent='Saving...';
  apiCall({action:'submitRequest',name:name,month:month,days:days.join(',')}).then(function(data){
    el.textContent=data.status==='success'
      ?'Saved! '+days.length+' day'+(days.length!==1?'s':'')+' submitted.'
      :'Error: '+(data.message||'Unknown error');
    setTimeout(function(){el.textContent='';},4000);
  }).catch(function(){
    el.textContent='Error. Please try again.';
  });
}
