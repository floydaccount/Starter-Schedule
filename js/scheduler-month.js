// Scheduler tab: Month View and its day panel.
import { aShift, aSlot, checkConsecutiveWarning } from './assignments.js';
import { MDAYS, MSTART } from './dates.js';
import { esc } from './escape.js';
import { state } from './state.js';

export function renderCalendarView(month){
  var container = document.getElementById('sched-cal-view');
  container.innerHTML = '';

  var totalDays = MDAYS[month] || 30;
  var monthIdx = Object.keys(MDAYS).indexOf(month);
  var startDay = MSTART[month] || 0;
  var courses = ['Links','Harbor'];
  var slots = ['Early','Late'];
  var dayHeaders = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

  // Detail panel
  var panel = document.createElement('div');
  panel.id = 'day-detail-panel';
  panel.style.display = 'none';
  panel.innerHTML = '<div id="day-detail-content"></div>';
  container.appendChild(panel);

  // Progress bar
  var filled=0, total=totalDays*4;
  for(var d=1;d<=totalDays;d++){
    var ds=month.substring(0,3)+' '+d;
    for(var ci=0;ci<2;ci++)for(var si=0;si<2;si++){
      if(state.schedAssignments[month+'|'+ds+'|'+courses[ci]+'|'+slots[si]]&&state.schedAssignments[month+'|'+ds+'|'+courses[ci]+'|'+slots[si]].name)filled++;
    }
  }
  // Add persistent consecutive warning bar if not already there
  if(!document.getElementById('consec-banner')){
    var banner = document.createElement('div');
    banner.id = 'consec-banner';
    banner.style.cssText = 'display:none;background:#fff3cd;border:2px solid #c8a000;border-radius:8px;padding:10px 16px;margin-bottom:10px;font-size:13px;color:#856404;font-weight:bold;';
    container.parentNode.insertBefore(banner, container);
  }

  var prog = document.createElement('div');
  prog.id = 'cal-progress';
  prog.style.cssText = 'background:#e8f5ed;border-radius:10px;padding:10px 18px;margin-bottom:12px;font-size:14px;color:#1a6b3a;';
  prog.innerHTML = '<strong>'+month+' Progress:</strong> '+filled+' of '+total+' slots filled'
    +'<span style="font-size:12px;margin-left:16px;color:#444;">'
    +'<span style="color:#1a6b3a;font-weight:bold;">&#9632;</span> Full &nbsp;'
    +'<span style="color:#c8a000;font-weight:bold;">&#9632;</span> Partial &nbsp;'
    +'<span style="color:#8b1a1a;font-weight:bold;">&#9632;</span> Needs attention &nbsp;'
    +'<span style="color:#ccc;font-weight:bold;">&#9632;</span> Empty'
    +'</span>';
  container.appendChild(prog);

  // Grid
  var grid = document.createElement('div');
  grid.className = 'month-cal-grid';

  // Headers
  for(var i=0;i<7;i++){
    var hdr = document.createElement('div');
    hdr.className = 'month-cal-header';
    hdr.textContent = dayHeaders[i];
    grid.appendChild(hdr);
  }

  // Empty leading cells
  for(var i=0;i<startDay;i++){
    var empty = document.createElement('div');
    empty.className = 'month-cal-cell empty-cell';
    grid.appendChild(empty);
  }

  // Day cells
  for(var d=1;d<=totalDays;d++){
    var dt = new Date(state.year, monthIdx, d);
    var dateStr = month.substring(0,3)+' '+d;
    var dayName = dayHeaders[dt.getDay()];

    var dayFilled=0;
    for(var ci=0;ci<2;ci++)for(var si=0;si<2;si++){
      if(state.schedAssignments[month+'|'+dateStr+'|'+courses[ci]+'|'+slots[si]]&&state.schedAssignments[month+'|'+dateStr+'|'+courses[ci]+'|'+slots[si]].name)dayFilled++;
    }

    var offToday=[];
    for(var n in state.schedRequests){
      if(state.schedRequests[n]&&state.schedRequests[n].indexOf(d)>=0)offToday.push(n);
    }

    var statusClass='status-empty';
    if(dayFilled===4)statusClass='status-full';
    else if(dayFilled>0)statusClass='status-partial';
    else if(offToday.length>0)statusClass='status-urgent';

    // Build assignment summary
    var assignHtml='';
    for(var ci=0;ci<courses.length;ci++){
      var courseAssigns=[];
      for(var si=0;si<slots.length;si++){
        var k=month+'|'+dateStr+'|'+courses[ci]+'|'+slots[si];
        if(state.schedAssignments[k]&&state.schedAssignments[k].name){
          courseAssigns.push(state.schedAssignments[k].name+(state.schedAssignments[k].shift?' '+state.schedAssignments[k].shift:''));
        }
      }
      if(courseAssigns.length>0){
        assignHtml+='<div class="cal-course-label">'+(courses[ci]==='Links'?'L':'H')+': '+esc(courseAssigns.join(', '))+'</div>';
      }
    }

    var cell=document.createElement('div');
    cell.className='month-cal-cell '+statusClass;
    cell.innerHTML='<div class="cal-date">'+d+'</div>'
      +'<div class="cal-day-name">'+dayName+'</div>'
      +(assignHtml||'<div class="cal-empty-label">No assignments</div>')
      +(offToday.length>0?'<div class="unavail-badge">&#10005; '+esc(offToday.join(', '))+'</div>':'');

    (function(m,day,ds,dn){
      cell.addEventListener('click', function(){
        openDayPanel(m, day, ds, dn);
      });
    })(month, d, dateStr, dayName);

    grid.appendChild(cell);
  }

  container.appendChild(grid);
}

function openDayPanel(month, d, dateStr, dayName){
  var panel = document.getElementById('day-detail-panel');
  var detailContent = document.getElementById('day-detail-content');
  var courses = ['Links','Harbor'], slots = ['Early','Late'];

  var offToday=[];
  for(var n in state.schedRequests){if(state.schedRequests[n]&&state.schedRequests[n].indexOf(d)>=0)offToday.push(n);}
  var avail = state.allNames.filter(function(n){return offToday.indexOf(n)<0;});

  detailContent.innerHTML = '';

  var closeBtn = document.createElement('button');
  closeBtn.innerHTML = '&#10005; Close';
  closeBtn.style.cssText = 'float:right;background:none;border:1px solid #ccc;border-radius:4px;padding:3px 8px;cursor:pointer;font-size:12px;';
  closeBtn.onclick = function(){ panel.style.display='none'; };
  detailContent.appendChild(closeBtn);

  var title = document.createElement('h3');
  title.textContent = dayName+' '+dateStr;
  title.style.cssText = 'font-size:16px;color:#1a3a1a;margin-bottom:8px;margin-top:4px;';
  detailContent.appendChild(title);

  if(offToday.length>0){
    var unavDiv = document.createElement('div');
    unavDiv.style.cssText = 'font-size:12px;color:#8b1a1a;margin-bottom:12px;font-weight:bold;';
    unavDiv.textContent = 'Unavailable: '+offToday.join(', ');
    detailContent.appendChild(unavDiv);
  }

  var grid = document.createElement('div');
  grid.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:16px;clear:both;';

  for(var ci=0;ci<courses.length;ci++){
    var course = courses[ci];
    var courseDiv = document.createElement('div');
    var courseTitle = document.createElement('h4');
    courseTitle.textContent = course+' Course';
    courseTitle.style.cssText = 'font-size:13px;font-weight:bold;margin-bottom:8px;color:'+(course==='Links'?'#1a6b3a':'#1a4a8a')+';';
    courseDiv.appendChild(courseTitle);

    for(var si=0;si<slots.length;si++){
      var slot = slots[si];
      var key = month+'|'+dateStr+'|'+course+'|'+slot;
      var asgn = state.schedAssignments[key]||{name:'',shift:''};

      var assignedToday=[];
      for(var ci2=0;ci2<courses.length;ci2++)for(var si2=0;si2<slots.length;si2++){
        var k2=month+'|'+dateStr+'|'+courses[ci2]+'|'+slots[si2];
        if(!(courses[ci2]===course&&slots[si2]===slot)&&state.schedAssignments[k2]&&state.schedAssignments[k2].name)
          assignedToday.push(state.schedAssignments[k2].name);
      }
      var slotAvail=avail.filter(function(n){return assignedToday.indexOf(n)<0||n===asgn.name;});

      var row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:6px;align-items:center;margin-bottom:8px;';

      var label = document.createElement('span');
      label.textContent = slot+':';
      label.style.cssText = 'font-size:11px;color:#888;min-width:36px;';
      row.appendChild(label);

      var sel = document.createElement('select');
      sel.style.cssText = 'flex:1;padding:5px;border-radius:6px;border:1px solid #c8b87a;font-size:13px;font-family:Georgia,serif;';
      var defOpt = document.createElement('option');
      defOpt.value=''; defOpt.textContent='-- Assign --';
      sel.appendChild(defOpt);
      for(var ni=0;ni<slotAvail.length;ni++){
        var opt=document.createElement('option');
        opt.value=slotAvail[ni]; opt.textContent=slotAvail[ni];
        if(slotAvail[ni]===asgn.name) opt.selected=true;
        sel.appendChild(opt);
      }
      (function(m,ds,c,s,day){
        sel.addEventListener('change',function(){
          var selectedName = this.value;
          aSlot(m,ds,c,s,selectedName);
          // Check consecutive days warning
          if(selectedName) checkConsecutiveWarning(m,day,selectedName);
          renderCalendarView(m);
          var dn=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(state.year,Object.keys(MDAYS).indexOf(m),day).getDay()];
          openDayPanel(m,day,ds,dn);
        });
      })(month,dateStr,course,slot,d);
      row.appendChild(sel);

      var inp = document.createElement('input');
      inp.type='text'; inp.placeholder='e.g. 7-3'; inp.value=asgn.shift||'';
      inp.style.cssText='width:76px;padding:5px;border-radius:6px;border:1px solid #c8b87a;font-size:12px;font-family:Georgia,serif;';
      (function(m,ds,c,s){ inp.addEventListener('change',function(){ aShift(m,ds,c,s,this.value); }); })(month,dateStr,course,slot);
      row.appendChild(inp);
      courseDiv.appendChild(row);
    }
    grid.appendChild(courseDiv);
  }
  detailContent.appendChild(grid);
  panel.style.display = 'block';
  panel.scrollIntoView({behavior:'smooth', block:'nearest'});
}
