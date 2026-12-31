// All requests: Matrix View and its assignment panel.
import { aShift, aSlot, checkConsecutiveWarning } from './assignments.js';
import { MDAYS } from './dates.js';
import { esc } from './escape.js';
import { buildSummaryTable } from './requests-calendar.js';
import { state } from './state.js';

export function renderMatrixContent(month, requests){
  var container = document.getElementById('requests-view-content');
  var monthIdx = Object.keys(MDAYS).indexOf(month);
  var totalDays = MDAYS[month] || 30;
  var dh = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

  // Starters who responded (submitted ANY request this month)
  var responded = {};
  state.allNames.forEach(function(n){ responded[n] = requests[n] && requests[n].length > 0; });

  // Legend
  var legendHtml = '<div style="display:flex;gap:16px;margin-bottom:12px;font-size:12px;flex-wrap:wrap;align-items:center;">'
    +'<span><span style="display:inline-block;width:14px;height:14px;background:#8b1a1a;border-radius:3px;margin-right:4px;vertical-align:middle;"></span>R = Requested off</span>'
    +'<span><span style="display:inline-block;width:14px;height:14px;background:#fff;border:1px solid #ccc;border-radius:3px;margin-right:4px;vertical-align:middle;"></span>Available (responded)</span>'
    +'<span><span style="display:inline-block;width:14px;height:14px;background:#fff3cd;border:1px solid #c8a000;border-radius:3px;margin-right:4px;vertical-align:middle;"></span>No response yet</span>'
    +'<span><span style="display:inline-block;width:14px;height:14px;background:#d4edda;border:1px solid #1a6b3a;border-radius:3px;margin-right:4px;vertical-align:middle;"></span>Assigned</span>'
    +'<span style="color:#666;font-style:italic;">Click any available/no-response cell to assign</span>'
    +'</div>';

  // Mini assignment panel placeholder
  var miniPanel = '<div id="matrix-mini-panel" style="display:none;background:#fff;border:2px solid #1a3a1a;border-radius:10px;padding:16px;margin-bottom:16px;box-shadow:0 4px 12px rgba(0,0,0,0.15);">'
    +'<div id="matrix-mini-content"></div>'
    +'</div>';

  // Build grid using DOM to avoid onclick string escaping issues
  var wrapper = document.createElement('div');
  wrapper.innerHTML = legendHtml + miniPanel;

  var scrollDiv = document.createElement('div');
  scrollDiv.style.cssText = 'overflow-x:auto;margin-bottom:24px;';

  var table = document.createElement('table');
  table.className = 'req-grid-table';

  // Header row
  var thead = document.createElement('thead');
  var headerRow = document.createElement('tr');
  var dayTh = document.createElement('th');
  dayTh.className = 'req-grid-day-col';
  dayTh.textContent = 'Day';
  headerRow.appendChild(dayTh);
  state.allNames.forEach(function(n){
    var abbr = n.length > 8 ? n.substring(0,7)+'.' : n;
    var hasResp = responded[n];
    var th = document.createElement('th');
    th.title = n;
    th.style.fontSize = '10px';
    if(!hasResp) th.style.color = '#c8a000';
    th.innerHTML = esc(abbr) + (hasResp ? '' : '<br>⚠');
    headerRow.appendChild(th);
  });
  thead.appendChild(headerRow);
  table.appendChild(thead);

  // Body rows
  var tbody = document.createElement('tbody');
  for(var d=1;d<=totalDays;d++){
    var dt = new Date(state.year, monthIdx, d);
    var dayName = dh[dt.getDay()];
    var isWeekend = dt.getDay()===0||dt.getDay()===6;
    var dateStr = month.substring(0,3)+' '+d;

    var tr = document.createElement('tr');
    if(isWeekend) tr.style.background = '#dff0d8';

    // Day label cell
    var dayTd = document.createElement('td');
    dayTd.className = 'req-grid-day-cell';
    dayTd.innerHTML = '<span class="req-grid-daynum">'+d+'</span><span class="req-grid-dayname"> '+dayName+'</span>';
    tr.appendChild(dayTd);

    // One cell per starter
    state.allNames.forEach(function(n){
      var isOff = requests[n] && requests[n].indexOf(d) >= 0;
      var assignedToday = false;
      var assignedInfo = '';
      var courses = ['Links','Harbor'], slots = ['Early','Late'];
      for(var ci=0;ci<courses.length;ci++){
        for(var si=0;si<slots.length;si++){
          var k = month+'|'+dateStr+'|'+courses[ci]+'|'+slots[si];
          if(state.schedAssignments[k] && state.schedAssignments[k].name === n){
            assignedToday = true;
            assignedInfo = courses[ci][0]+':'+slots[si][0]+(state.schedAssignments[k].shift?' '+state.schedAssignments[k].shift:'');
          }
        }
      }

      var td = document.createElement('td');
      td.className = 'req-grid-cell';

      if(isOff){
        td.classList.add('req-grid-off');
        td.textContent = 'R';
      } else if(assignedToday){
        td.classList.add('req-grid-assigned');
        td.textContent = assignedInfo;
        td.style.cursor = 'pointer';
        (function(m,day,ds,dn,name){ td.addEventListener('click', function(){ openMatrixPanel(m,day,ds,dn,name); }); })(month,d,dateStr,dayName,n);
      } else if(responded[n]){
        td.classList.add('req-grid-open');
        td.style.cursor = 'pointer';
        (function(m,day,ds,dn,name){ td.addEventListener('click', function(){ openMatrixPanel(m,day,ds,dn,name); }); })(month,d,dateStr,dayName,n);
      } else {
        td.classList.add('req-grid-unknown');
        td.style.cursor = 'pointer';
        (function(m,day,ds,dn,name){ td.addEventListener('click', function(){ openMatrixPanel(m,day,ds,dn,name); }); })(month,d,dateStr,dayName,n);
      }
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  }
  // Totals footer row
  var tfoot = document.createElement('tfoot');
  var totalsRow = document.createElement('tr');
  totalsRow.style.cssText = 'background:#1a3a1a;color:#e8d8a0;font-weight:bold;';
  var totalLabel = document.createElement('td');
  totalLabel.className = 'req-grid-day-cell';
  totalLabel.style.cssText = 'font-weight:bold;color:#e8d8a0;background:#1a3a1a;font-size:12px;';
  totalLabel.textContent = 'Total Off';
  totalsRow.appendChild(totalLabel);
  state.allNames.forEach(function(n){
    var days = requests[n] ? requests[n].length : 0;
    var td = document.createElement('td');
    td.className = 'req-grid-cell';
    td.style.cssText = 'background:#1a3a1a;color:'+(days>0?'#e8d8a0':'rgba(232,216,160,0.3)')+';font-weight:bold;font-size:12px;border-color:#145a30;';
    td.textContent = days > 0 ? days : '';
    totalsRow.appendChild(td);
  });
  tfoot.appendChild(totalsRow);
  table.appendChild(tfoot);
  table.appendChild(tbody);
  scrollDiv.appendChild(table);
  wrapper.appendChild(scrollDiv);

  // Summary table
  var summaryDiv = document.createElement('div');
  summaryDiv.innerHTML = buildSummaryTable(month, requests);
  wrapper.appendChild(summaryDiv);

  container.innerHTML = '';
  container.appendChild(wrapper);
}

function openMatrixPanel(month, day, dateStr, dayName, starterName){
  var panel = document.getElementById('matrix-mini-panel');
  var panelContent = document.getElementById('matrix-mini-content');
  var courses = ['Links','Harbor'], slots = ['Early','Late'];

  panelContent.innerHTML = '';

  // Header
  var header = document.createElement('div');
  header.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;';
  var title = document.createElement('h3');
  title.style.cssText = 'font-size:15px;color:#1a3a1a;margin:0;';
  title.textContent = dayName+' '+dateStr+' — '+starterName;
  var closeBtn = document.createElement('button');
  closeBtn.style.cssText = 'background:none;border:1px solid #ccc;border-radius:4px;padding:3px 10px;cursor:pointer;font-size:12px;';
  closeBtn.textContent = '✕ Close';
  closeBtn.addEventListener('click', closeMatrixPanel);
  header.appendChild(title);
  header.appendChild(closeBtn);
  panelContent.appendChild(header);

  // Unavailable today
  var offToday = [];
  for(var n in state.currentReqData){ if(state.currentReqData[n]&&state.currentReqData[n].indexOf(day)>=0) offToday.push(n); }
  if(offToday.length > 0){
    var unavDiv = document.createElement('div');
    unavDiv.style.cssText = 'font-size:12px;color:#8b1a1a;margin-bottom:10px;font-weight:bold;';
    unavDiv.textContent = 'Unavailable today: '+offToday.join(', ');
    panelContent.appendChild(unavDiv);
  }

  // Course grid
  var grid = document.createElement('div');
  grid.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:12px;';

  courses.forEach(function(course){
    var courseDiv = document.createElement('div');
    var courseTitle = document.createElement('h4');
    courseTitle.style.cssText = 'font-size:12px;font-weight:bold;margin-bottom:8px;color:'+(course==='Links'?'#1a6b3a':'#1a4a8a')+';';
    courseTitle.textContent = course+' Course';
    courseDiv.appendChild(courseTitle);

    slots.forEach(function(slot){
      var key = month+'|'+dateStr+'|'+course+'|'+slot;
      var asgn = state.schedAssignments[key] || {name:'',shift:''};
      var isThisStarter = asgn.name === starterName;

      var row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:6px;align-items:center;margin-bottom:6px;';

      var label = document.createElement('span');
      label.style.cssText = 'font-size:11px;color:#888;min-width:34px;';
      label.textContent = slot+':';
      row.appendChild(label);

      if(isThisStarter){
        var nameSpan = document.createElement('span');
        nameSpan.style.cssText = 'flex:1;padding:4px 8px;background:#d4edda;border-radius:6px;border:1px solid #1a6b3a;font-size:12px;color:#1a3a1a;font-weight:bold;';
        nameSpan.textContent = starterName;
        row.appendChild(nameSpan);

        var shiftInput = document.createElement('input');
        shiftInput.type = 'text';
        shiftInput.placeholder = 'shift';
        shiftInput.value = asgn.shift || '';
        shiftInput.style.cssText = 'width:70px;padding:4px;border-radius:6px;border:1px solid #c8b87a;font-size:11px;font-family:Georgia,serif;';
        (function(m,ds,c,s){ shiftInput.addEventListener('change', function(){ aShift(m,ds,c,s,this.value); }); })(month,dateStr,course,slot);
        row.appendChild(shiftInput);

        var removeBtn = document.createElement('button');
        removeBtn.style.cssText = 'padding:4px 8px;background:#8b1a1a;color:#fff;border:none;border-radius:6px;font-size:11px;cursor:pointer;';
        removeBtn.textContent = '✕';
        (function(m,ds,c,s,nm,dy){ removeBtn.addEventListener('click', function(){ removeFromMatrix(m,ds,c,s,nm,dy); }); })(month,dateStr,course,slot,starterName,day);
        row.appendChild(removeBtn);

      } else if(asgn.name){
        var takenSpan = document.createElement('span');
        takenSpan.style.cssText = 'flex:1;padding:4px 8px;background:#f0ece0;border-radius:6px;border:1px solid #c8b87a;font-size:12px;color:#666;';
        takenSpan.textContent = asgn.name;
        row.appendChild(takenSpan);
        var spacer = document.createElement('span');
        spacer.style.width = '70px';
        row.appendChild(spacer);

      } else {
        var assignBtn = document.createElement('button');
        assignBtn.style.cssText = 'flex:1;padding:4px 8px;background:#1a3a1a;color:#e8d8a0;border:none;border-radius:6px;font-size:12px;font-family:Georgia,serif;cursor:pointer;';
        assignBtn.textContent = '+ Assign here';
        (function(m,ds,c,s,nm,dy){ assignBtn.addEventListener('click', function(){ assignFromMatrix(m,ds,c,s,nm,dy); }); })(month,dateStr,course,slot,starterName,day);
        row.appendChild(assignBtn);
        var spacer = document.createElement('span');
        spacer.style.width = '70px';
        row.appendChild(spacer);
      }
      courseDiv.appendChild(row);
    });
    grid.appendChild(courseDiv);
  });
  panelContent.appendChild(grid);

  panel.style.display = 'block';
  panel.scrollIntoView({behavior:'smooth',block:'nearest'});
}

function assignFromMatrix(month, dateStr, course, slot, name, day){
  aSlot(month, dateStr, course, slot, name);
  if(name) checkConsecutiveWarning(month, day, name);
  // Refresh matrix and reopen panel
  renderMatrixContent(month, state.currentReqData);
  setTimeout(function(){
    openMatrixPanel(month, day, dateStr,
      ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(state.year,Object.keys(MDAYS).indexOf(month),day).getDay()],
      name);
  }, 50);
}

function removeFromMatrix(month, dateStr, course, slot, name, day){
  aSlot(month, dateStr, course, slot, '');
  renderMatrixContent(month, state.currentReqData);
  setTimeout(function(){
    openMatrixPanel(month, day, dateStr,
      ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(state.year,Object.keys(MDAYS).indexOf(month),day).getDay()],
      name);
  }, 50);
}

function closeMatrixPanel(){
  document.getElementById('matrix-mini-panel').style.display = 'none';
}
