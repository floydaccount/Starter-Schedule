// The year picker.
import { renderCourseNotes } from './course-notes.js';
import { setYearTables } from './dates.js';
import { renderHours } from './hours.js';
import { selectPerson } from './person.js';
import { renderRequestsView } from './requests-view.js';
import { renderSearch } from './search.js';
import { FIRST_YEAR, state } from './state.js';

export function initYearSelect(){
  var sel=document.getElementById('year-select'); if(!sel) return;
  var last=Math.max(new Date().getFullYear()+1, state.year);
  sel.innerHTML='';
  for(var y=FIRST_YEAR;y<=last;y++){ var o=document.createElement('option'); o.value=y; o.textContent=y; if(y===state.year) o.selected=true; sel.appendChild(o); }
  document.getElementById('year-title').textContent=state.year;
}

export function changeYear(y){
  state.year=parseInt(y,10)||FIRST_YEAR;
  setYearTables(state.year);
  document.getElementById('year-title').textContent=state.year;
  state.sheetsScheduleCache={}; state.requestsCache={}; state.schedAssignments={}; state.schedRequests={}; state.schedLoad=null;
  // Make the admin reload the Scheduler for the new year before saving anything
  var sc=document.getElementById('sched-content'); if(sc){ sc.style.display='none'; }
  var cv=document.getElementById('sched-cal-view'); if(cv) cv.innerHTML='<div class="empty">Year changed - click Load Month</div>';
  var lv=document.getElementById('sched-list-view'); if(lv) lv.innerHTML='';
  // The days off marked on this calendar were just forgotten, so sending it would save none
  document.getElementById('req-calendar').innerHTML=''; document.getElementById('req-status').textContent='';
  renderSearch();
  if(document.getElementById('notes-month') && document.getElementById('notes-month').value) renderCourseNotes();
  if(document.getElementById('hours-month') && document.getElementById('hours-month').value) renderHours();
  if(document.getElementById('req-view-month') && document.getElementById('req-view-month').value) renderRequestsView();
  var pd=document.getElementById('person-select'); if(pd && pd.value) selectPerson(pd.value);
}
