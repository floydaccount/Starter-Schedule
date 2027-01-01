// Changes to who works which shift, shared by the Scheduler and the matrix.
import { MDAYS } from './dates.js';
import { esc } from './escape.js';
import { state } from './state.js';

export function aSlot(month,dateStr,course,slot,name){
  var key=month+'|'+dateStr+'|'+course+'|'+slot;
  if(!state.schedAssignments[key])state.schedAssignments[key]={name:'',shift:''};
  state.schedAssignments[key].name=name;
  updateProgress(month);
  if(name){
    var dayNum=parseInt(dateStr.split(' ')[1]);
    console.log('aSlot: assigning '+name+' to day '+dayNum+' ('+dateStr+')');
    if(!isNaN(dayNum)) checkConsecutiveWarning(month,dayNum,name);
  }
}

export function aShift(month,dateStr,course,slot,shift){
  var key=month+'|'+dateStr+'|'+course+'|'+slot;
  if(!state.schedAssignments[key])state.schedAssignments[key]={name:'',shift:''};
  state.schedAssignments[key].shift=shift;
}

function updateProgress(month){
  var filled=0,total=0;
  var totalDays=MDAYS[month]||30;
  var monthIdx=Object.keys(MDAYS).indexOf(month);
  var courses=['Links','Harbor'],slots=['Early','Late'];
  for(var d=1;d<=totalDays;d++){
    var dateStr=month.substring(0,3)+' '+d;
    for(var ci=0;ci<2;ci++)for(var si=0;si<2;si++){
      total++;
      var k=month+'|'+dateStr+'|'+courses[ci]+'|'+slots[si];
      if(state.schedAssignments[k]&&state.schedAssignments[k].name)filled++;
    }
  }
  var prog=document.querySelector('#sched-content div');
  if(prog)prog.innerHTML='<strong>'+month+' Progress:</strong> '+filled+' of '+total+' slots filled';
}

function isAssignedOnDay(month, dayNum, name){
  if(dayNum < 1) return false;
  var dateStr = month.substring(0,3)+' '+dayNum;
  var courses = ['Links','Harbor'], slots = ['Early','Late'];
  for(var ci=0;ci<courses.length;ci++){
    for(var si=0;si<slots.length;si++){
      var key = month+'|'+dateStr+'|'+courses[ci]+'|'+slots[si];
      if(state.schedAssignments[key] && state.schedAssignments[key].name === name) return true;
    }
  }
  return false;
}

export function checkConsecutiveWarning(month, day, name){
  console.log('checkConsecutive: checking '+name+' on day '+day);
  var prev1 = isAssignedOnDay(month, day-1, name);
  var prev2 = isAssignedOnDay(month, day-2, name);
  var next1 = isAssignedOnDay(month, day+1, name);
  var next2 = isAssignedOnDay(month, day+2, name);
  console.log('prev2:'+prev2+' prev1:'+prev1+' next1:'+next1+' next2:'+next2);

  var warningDays = [];
  if(prev2 && prev1) warningDays.push((day-2)+', '+(day-1)+', '+day);
  if(prev1 && next1) warningDays.push((day-1)+', '+day+', '+(day+1));
  if(next1 && next2) warningDays.push(day+', '+(day+1)+', '+(day+2));

  var warnMsg = warningDays.length > 0
    ? '&#9888; CONSECUTIVE DAYS WARNING: '+esc(name)+' would work 3+ days in a row (days '+warningDays[0]+'). Scheduler can override.'
    : '';

  // Show in persistent top banner (always visible)
  var banner = document.getElementById('consec-banner');
  if(banner){
    if(warnMsg){ banner.innerHTML = warnMsg; banner.style.display='block'; }
    else { banner.style.display='none'; }
  }

  // Also show in day panel if open
  var existing = document.getElementById('consec-warning');
  if(existing) existing.parentNode.removeChild(existing);
  if(warnMsg){
    var dayPanel = document.getElementById('day-detail-content');
    if(dayPanel){
      var w = document.createElement('div');
      w.id = 'consec-warning';
      w.style.cssText = 'background:#fff3cd;border:2px solid #c8a000;border-radius:8px;padding:10px 14px;margin-bottom:12px;font-size:13px;color:#856404;font-weight:bold;';
      w.innerHTML = warnMsg;
      dayPanel.insertBefore(w, dayPanel.firstChild);
    }
  }

  // Also show in matrix mini panel if open
  var existingM = document.getElementById('consec-warning-matrix');
  if(existingM) existingM.parentNode.removeChild(existingM);
  if(warnMsg){
    var matrixPanel = document.getElementById('matrix-mini-content');
    var matrixVisible = document.getElementById('matrix-mini-panel');
    if(matrixPanel && matrixVisible && matrixVisible.style.display !== 'none'){
      var wM = document.createElement('div');
      wM.id = 'consec-warning-matrix';
      wM.style.cssText = 'background:#fff3cd;border:2px solid #c8a000;border-radius:8px;padding:10px 14px;margin-bottom:12px;font-size:13px;color:#856404;font-weight:bold;';
      wM.innerHTML = warnMsg;
      matrixPanel.insertBefore(wM, matrixPanel.firstChild);
    }
  }
}
