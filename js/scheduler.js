// Scheduler tab: loading a month, switching views and saving.
import { apiCall } from './backend.js';
import { renderSchedUI } from './scheduler-list.js';
import { renderCalendarView } from './scheduler-month.js';
import { state } from './state.js';

// Whether the Scheduler holds everything the website has for this month of the chosen year
function isLoaded(month){
  var load=state.schedLoad;
  return !!load && load.done && load.month===month && load.year===state.year;
}

export function loadScheduler(){
  var month=document.getElementById('sched-month').value;
  if(!month){alert('Select a month first.');return;}
  var load=state.schedLoad={month:month,year:state.year,done:false};
  document.getElementById('sched-content').innerHTML='<div class="empty">Loading...</div>';
  state.schedAssignments={};state.schedRequests={};
  Promise.all([apiCall({action:'getRequests',month:month}),apiCall({action:'getSchedule',month:month})]).then(function(r){
    if(state.schedLoad!==load) return; // another month was loaded, or the year changed, while this one was on its way
    if(r[1].status!=='success') throw new Error('the schedule could not be read');
    if(r[0].status==='success')state.schedRequests=r[0].requests||{};
    r[1].entries.forEach(function(e){ var s=String(e.shift||''); state.schedAssignments[month+'|'+e.date+'|'+e.course+'|'+e.slot]={name:String(e.name||''),shift:s}; });
    load.done=true;
    // Default to calendar view
    switchSchedView('calendar');
  }).catch(function(){
    if(state.schedLoad!==load) return;
    state.schedLoad=null;
    document.getElementById('sched-cal-view').innerHTML='<div class="empty">Error loading. Try again.</div>';
  });
}

export function switchSchedView(view){
  var calBtn = document.getElementById('subtab-cal');
  var listBtn = document.getElementById('subtab-list');
  var calView = document.getElementById('sched-cal-view');
  var listView = document.getElementById('sched-list-view');
  if(view === 'calendar'){
    calView.style.display = 'block';
    listView.style.display = 'none';
    calBtn.style.background = '#1a3a1a';
    calBtn.style.color = '#e8d8a0';
    listBtn.style.background = '#e0d8c8';
    listBtn.style.color = '#1a1a1a';
    var month = document.getElementById('sched-month').value;
    if(month && !isLoaded(month)) askToLoad(calView,month);
    else if(month){ document.getElementById('sched-cal-view').innerHTML=''; renderCalendarView(month); }
  } else {
    calView.style.display = 'none';
    listView.style.display = 'block';
    calBtn.style.background = '#e0d8c8';
    calBtn.style.color = '#1a1a1a';
    listBtn.style.background = '#1a3a1a';
    listBtn.style.color = '#e8d8a0';
    var month = document.getElementById('sched-month').value;
    if(month && !isLoaded(month)) askToLoad(listView,month);
    else if(month){ document.getElementById('sched-list-view').innerHTML=''; renderSchedUI(month); }
  }
}

// An empty calendar for a month that isn't loaded would look like a month with no shifts
function askToLoad(view,month){ view.innerHTML='<div class="empty">Click Load Month to see '+month+' '+state.year+'</div>'; }

// Saving replaces the whole month on the website, so it must be the month that is loaded here
function whyNotSave(month){
  var load=state.schedLoad, title=month+' '+state.year;
  if(isLoaded(month)) return '';
  if(load && !load.done) return 'Nothing was saved. '+load.month+' '+load.year+' is still loading. Wait until it appears, then save.';
  if(load) return 'Nothing was saved. The month you have loaded is '+load.month+' '+load.year+', but '+title+' is selected.\n\n'
    +'To save '+load.month+', select it again, then click Save Schedule.\nTo work on '+month+', click Load Month first.';
  return 'Nothing was saved. '+title+' is not loaded yet. Click Load Month first, then make your changes and save.';
}

export function saveSchedule(){
  var month=document.getElementById('sched-month').value;
  if(!month){alert('Select a month first.');return;}
  var el=document.getElementById('save-status'), load=state.schedLoad, problem=whyNotSave(month);
  if(problem){ alert(problem); return; }

  var entries=[];
  for(var key in state.schedAssignments){
    if(key.indexOf(month+'|')===0&&state.schedAssignments[key]&&state.schedAssignments[key].name){
      var p=key.split('|');
      if(p.length>=4){
        entries.push({date:p[1],course:p[2],slot:p[3],name:state.schedAssignments[key].name,shift:state.schedAssignments[key].shift||''});
      }
    }
  }

  if(entries.length===0 && !confirm('There are no shifts in '+month+' '+load.year+'. Saving it now removes every shift the website has for that month.\n\nSave it empty?')) return;
  if(el) el.textContent='Saving...';

  // Split into batches of 50 to keep URLs short
  var BATCH_SIZE=50;
  var batches=[];
  for(var b=0;b<entries.length;b+=BATCH_SIZE) batches.push(entries.slice(b,b+BATCH_SIZE));
  if(batches.length===0) batches=[[]]; // still need to clear if no entries

  // Step 1: clear old month data
  if(el) el.textContent='Saving (clearing old data)...';
  apiCall({action:'clearMonth',month:month,year:load.year}).then(function(data){
    if(data.status!=='success'){
      if(el) el.textContent='Error saving.';
      alert('Error clearing old data: '+(data.message||'Unknown error'));
      return;
    }
    if(entries.length===0){
      if(el) el.textContent='Schedule cleared!';
      alert('Schedule cleared successfully.');
      setTimeout(function(){if(el)el.textContent='';},3000);
      return;
    }
    // Step 2+: append batches
    var batchIdx=0;
    function sendNext(){
      if(el) el.textContent='Saving ('+(batchIdx+1)+' of '+batches.length+')...';
      apiCall({action:'appendEntries',month:month,entries:JSON.stringify(batches[batchIdx]),year:load.year}).then(function(data){
        if(data.status==='success'){
          batchIdx++;
          if(batchIdx<batches.length){ sendNext(); return; }
          // All done
          if(el) el.textContent='Schedule saved!';
          alert('Schedule saved! '+entries.length+' assignments saved.');
          setTimeout(function(){if(el)el.textContent='';},3000);
          if(state.schedLoad!==load) return; // another month was loaded meanwhile
          for(var key in state.schedAssignments){
            if(key.indexOf(month+'|')===0) delete state.schedAssignments[key];
          }
          entries.forEach(function(e){
            state.schedAssignments[month+'|'+e.date+'|'+e.course+'|'+e.slot]={name:e.name,shift:e.shift};
          });
          renderCalendarView(month);
        } else {
          if(el) el.textContent='Error saving.';
          alert('Error saving batch '+(batchIdx+1)+': '+(data.message||'Unknown error'));
        }
      }).catch(function(err){
        if(el) el.textContent='';
        alert('Connection error saving schedule. Please try again.');
      });
    }
    sendNext();
  }).catch(function(){
    if(el) el.textContent='';
    alert('Connection error saving schedule. Please try again.');
  });
}
