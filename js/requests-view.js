// The View All Requests screen: opening, switching views and printing.
import { apiRead } from './backend.js';
import { renderMatrixContent } from './matrix.js';
import { renderCalendarContent } from './requests-calendar.js';
import { state } from './state.js';

export function showRequestsView(){
  var month = document.getElementById('sched-month').value;
  document.getElementById('requests-overlay').style.display = 'block';
  if(month){
    document.getElementById('req-view-month').value = month;
    renderRequestsView();
  }
}

export function hideRequestsView(){
  document.getElementById('requests-overlay').style.display = 'none';
}

export function renderRequestsView(){
  var month = document.getElementById('req-view-month').value;
  var container = document.getElementById('requests-view-content');
  var subtitle = document.getElementById('req-view-subtitle');
  if(!month){ container.innerHTML = '<div class="empty">Select a month above</div>'; return; }
  subtitle.textContent = month + ' ' + state.year;
  apiRead({action:'getRequests', month:month}).then(function(data){
    var requests = (data.status === 'success') ? data.requests : state.schedRequests;
    renderRequestsContent(month, requests);
  }).catch(function(){ renderRequestsContent(month, state.schedRequests); });
}

export function switchReqView(view){
  state.currentReqView = view;
  var calBtn = document.getElementById('req-subtab-cal');
  var matBtn = document.getElementById('req-subtab-matrix');
  var titleEl = document.getElementById('req-view-title');
  var excelBtn = document.getElementById('excel-btn');
  if(calBtn && matBtn){
    if(view === 'calendar'){
      calBtn.style.background = '#1a3a1a'; calBtn.style.color = '#e8d8a0';
      matBtn.style.background = '#e0d8c8'; matBtn.style.color = '#1a1a1a';
      if(titleEl) titleEl.textContent = 'Day-Off Requests';
      if(excelBtn) excelBtn.style.display = 'none';
      var uploadBtn = document.getElementById('upload-btn');
      var uploadWarn = document.getElementById('upload-warning');
      if(uploadBtn) uploadBtn.style.display = 'none';
      if(uploadWarn) uploadWarn.style.display = 'none';
    } else {
      matBtn.style.background = '#1a3a1a'; matBtn.style.color = '#e8d8a0';
      calBtn.style.background = '#e0d8c8'; calBtn.style.color = '#1a1a1a';
      if(titleEl) titleEl.textContent = 'Master Schedule View';
      if(excelBtn) excelBtn.style.display = 'inline-block';
      var uploadBtn = document.getElementById('upload-btn');
      var uploadWarn = document.getElementById('upload-warning');
      if(uploadBtn) uploadBtn.style.display = 'inline-block';
      if(uploadWarn) uploadWarn.style.display = 'block';
    }
  }
  var month = document.getElementById('req-view-month').value;
  if(month) renderRequestsContent(month, state.currentReqData);
}

function renderRequestsContent(month, requests){
  state.currentReqData = requests;
  if(state.currentReqView === 'matrix'){
    renderMatrixContent(month, requests);
  } else {
    renderCalendarContent(month, requests);
  }
}

export function printRequestsView(){
  var month = document.getElementById('req-view-month').value;
  if(!month){ alert('Select a month first.'); return; }
  
  // Get the current view content
  var viewType = state.currentReqView;
  var content = document.getElementById('requests-view-content');
  if(!content){ return; }
  
  var win = window.open('', '_blank');
  win.document.write('<!DOCTYPE html><html><head><title>'+month+' '+state.year+' - Day Off Requests</title>'
    +'<style>'
    +'@page{size:landscape;margin:8mm;}'
    +'*{box-sizing:border-box;}'
    +'body{font-family:Arial,sans-serif;padding:6px;color:#1a1a1a;font-size:7px;}'
    +'h1{font-size:13px;color:#1a3a1a;margin-bottom:2px;}'
    +'h2{font-size:10px;color:#666;font-weight:normal;margin-bottom:8px;}'
    +'.legend{font-size:7px;margin-bottom:8px;display:flex;gap:10px;flex-wrap:wrap;}'
    +'.req-cal-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:3px;margin-bottom:16px;}'
    +'.req-cal-header{text-align:center;font-size:8px;font-weight:bold;color:#888;padding:3px;text-transform:uppercase;background:#f4f1ea;}'
    +'.req-cal-cell{padding:3px;min-height:40px;border:1px solid #e0d8c8;background:#fff;font-size:8px;}'
    +'.req-cal-cell.empty-cell{background:transparent;border-color:transparent;}'
    +'.req-cal-cell.has-requests{background:#fff8f0;border-color:#c8b87a;}'
    +'.req-day-num{font-size:10px;font-weight:bold;color:#1a1a1a;}'
    +'.req-day-name{font-size:7px;color:#888;}'
    +'.req-name-tag{display:inline-block;background:#8b1a1a;color:#fff;border-radius:4px;padding:1px 3px;margin:1px;font-size:7px;}'
    +'.req-grid-table{border-collapse:collapse;width:100%;table-layout:fixed;}'
    +'.req-grid-table th{background:#1a3a1a;color:#e8d8a0;padding:3px 1px;text-align:center;border:1px solid #145a30;font-size:7px;word-break:break-word;overflow-wrap:break-word;}'
    +'.req-grid-day-col{width:38px;text-align:left !important;padding-left:3px !important;}'
    +'.req-grid-day-cell{padding:2px 3px;border:1px solid #e0d8c8;white-space:nowrap;font-size:7px;width:38px;}'
    +'.req-grid-cell{padding:2px 1px;text-align:center;border:1px solid #e0d8c8;font-weight:bold;font-size:7px;}'
    +'.req-grid-off{background:#8b1a1a;color:#fff;}'
    +'.req-grid-unknown{background:#fff3cd;}'
    +'.req-grid-assigned{background:#d4edda;color:#1a3a1a;font-size:6px;}'
    +'tfoot td{background:#1a3a1a;color:#e8d8a0;font-weight:bold;padding:2px 1px;border:1px solid #145a30;font-size:7px;text-align:center;}'
    +'tfoot .req-grid-day-cell{text-align:left;padding-left:3px;}'
    +'.req-summary-table{width:100%;border-collapse:collapse;margin-top:10px;}'
    +'.req-summary-table th{background:#1a3a1a;color:#e8d8a0;padding:5px 8px;text-align:left;font-size:9px;}'
    +'.req-summary-table td{padding:4px 8px;font-size:9px;border-bottom:1px solid #eee;}'
    +'.footer{margin-top:12px;font-size:8px;color:#999;}'
    +'</style></head><body>'
    +'<h1>&#9971; Wild Dunes Starter Schedule</h1>'
    +'<h2>Day-Off Requests &mdash; '+month+' '+state.year+' ('+viewType.charAt(0).toUpperCase()+viewType.slice(1)+' View)</h2>'
    +content.innerHTML
    +'<div class="footer">Printed '+new Date().toLocaleDateString()+' &middot; Wild Dunes Resort</div>'
    +'</body></html>');
  win.document.close();
  setTimeout(function(){ win.print(); }, 600);
}
