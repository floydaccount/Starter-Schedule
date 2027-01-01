// Schedule tab: Course Notes.
import { apiRead } from './backend.js';
import { esc } from './escape.js';
import { state } from './state.js';

export function renderCourseNotes(){
  var month = document.getElementById('notes-month').value;
  var container = document.getElementById('notes-content');
  if(!month){
    container.innerHTML = '<div class="empty">Select a month above to view course notes.</div>';
    return;
  }
  container.innerHTML = '<div class="empty">Loading...</div>';

  if(month === 'All'){
    // Load all months - getCourseNotes with no month returns all
    apiRead({action:'getCourseNotes', month:''}).then(function(data){
      if(data.status === 'success'){
        buildNotesTable('All', data.notes);
      } else {
        container.innerHTML = '<div class="empty">Error loading notes.</div>';
      }
    }).catch(function(){
      container.innerHTML = '<div class="empty">Error loading notes. Please try again.</div>';
    });
  } else {
    apiRead({action:'getCourseNotes', month:month}).then(function(data){
      if(data.status === 'success'){
        buildNotesTable(month, data.notes);
      } else {
        container.innerHTML = '<div class="empty">Error loading notes.</div>';
      }
    }).catch(function(){
      container.innerHTML = '<div class="empty">Error loading notes. Please try again.</div>';
    });
  }
}

function buildNotesTable(month, notes){
  var container = document.getElementById('notes-content');
  var MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  var dh = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

  if(notes.length === 0){
    container.innerHTML = '<div class="empty">No course notes'+(month!=='All'?' for '+month:'')+'. Notes can be added directly in the Google Sheet &rarr; Course Notes tab.</div>';
    return;
  }

  // Sort by month then day
  notes.sort(function(a,b){
    var mi = MONTHS.indexOf(String(a.month)) - MONTHS.indexOf(String(b.month));
    if(mi !== 0) return mi;
    return Number(a.day) - Number(b.day);
  });

  var html = '<table style="border-collapse:collapse;width:100%;font-size:14px;">';
  html += '<thead><tr>';
  if(month === 'All'){
    html += '<th style="background:#1a3a1a;color:#e8d8a0;padding:9px 14px;text-align:left;border:1px solid #145a30;">Month</th>';
  }
  html += '<th style="background:#1a3a1a;color:#e8d8a0;padding:9px 14px;text-align:left;border:1px solid #145a30;">Date</th>';
  html += '<th style="background:#1a3a1a;color:#e8d8a0;padding:9px 14px;text-align:left;border:1px solid #145a30;">Course</th>';
  html += '<th style="background:#1a3a1a;color:#e8d8a0;padding:9px 14px;text-align:left;border:1px solid #145a30;">Note</th>';
  html += '</tr></thead><tbody>';

  var lastMonth = '';
  notes.forEach(function(n, i){
    var m = String(n.month);
    var monthIdx = MONTHS.indexOf(m);
    var dt = new Date(state.year, monthIdx >= 0 ? monthIdx : 0, Number(n.day));
    var dayName = dh[dt.getDay()];
    var bg = i%2===0?'#fff':'#faf8f3';

    // Month group header row for All Months view
    if(month === 'All' && m !== lastMonth){
      html += '<tr><td colspan="4" style="background:#e8f5ed;color:#1a3a1a;font-weight:bold;padding:8px 14px;border:1px solid #c8dfc8;font-size:14px;">'+esc(m)+' '+state.year+'</td></tr>';
      lastMonth = m;
    }

    html += '<tr style="background:'+bg+';">';
    if(month === 'All'){
      html += '<td style="padding:8px 14px;border:1px solid #e0d8c8;color:#888;font-size:12px;">'+esc(m.substring(0,3))+'</td>';
    }
    html += '<td style="padding:8px 14px;border:1px solid #e0d8c8;font-weight:bold;">'+dayName+' '+esc(m.substring(0,3)+' '+n.day)+'</td>';
    html += '<td style="padding:8px 14px;border:1px solid #e0d8c8;">';
    if(n.course === 'Links') html += '<span style="background:#e8f5e8;color:#1a6b3a;border-radius:10px;padding:2px 10px;font-size:12px;font-weight:bold;">Links</span>';
    else if(n.course === 'Harbor') html += '<span style="background:#e8f0ff;color:#1a4a8a;border-radius:10px;padding:2px 10px;font-size:12px;font-weight:bold;">Harbor</span>';
    else html += '<span style="background:#f0f0f0;border-radius:10px;padding:2px 10px;font-size:12px;">'+esc(n.course)+'</span>';
    html += '</td>';
    html += '<td style="padding:8px 14px;border:1px solid #e0d8c8;color:#444;">'+esc(n.note)+'</td>';
    html += '</tr>';
  });

  html += '</tbody></table>';
  html += '<div style="font-size:12px;color:#999;margin-top:8px;">'+notes.length+' note'+(notes.length!==1?'s':'')+' found</div>';
  container.innerHTML = html;
}
