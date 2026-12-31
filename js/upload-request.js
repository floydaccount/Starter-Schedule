// Upload Schedule: requests to the script, and comparing the website with a preview.
import { apiCall } from './backend.js';
import { upLookUntil } from './up-screen.js';
import { UP } from './upload-state.js';

export function upFileRequest(action,tab){
  var body={action:action, fileName:UP.file.name, fileBase64:UP.file.base64};
  if(tab) body.tab=tab;
  if(Object.keys(UP.answers).length) body.answers={names:UP.answers};
  return body;
}

// Resolves to {state, shifts, notes}: 'same' when the site has exactly this preview, 'notes' when only the notes differ
function upCompare(p){
  var shifts=[], notes=[];
  p.days.forEach(function(d){
    ['Links','Harbor'].forEach(function(c){
      (d[c]||[]).forEach(function(e){ shifts.push([d.day,c,e.slot,e.name,e.shift].join('|')); });
    });
    (d.notes||[]).forEach(function(n){ n.courses.forEach(function(c){ notes.push([d.day,c,n.note].join('|')); }); });
  });
  return Promise.all([
    apiCall({action:'getSchedule', month:p.month, year:p.year}),
    apiCall({action:'getCourseNotes', month:p.month, year:p.year})
  ]).then(function(r){
    if(r[0].status!=='success' || r[1].status!=='success') throw new Error('could not read the month');
    var siteShifts=r[0].entries.map(function(e){ return [parseInt(e.date.split(' ')[1]),e.course,e.slot,e.name,e.shift].join('|'); });
    var siteNotes=r[1].notes.map(function(n){ return [n.day,n.course,n.note].join('|'); });
    function same(a,b){ return a.sort().join('\n')===b.sort().join('\n'); }
    return {state:!same(shifts,siteShifts)?'different':same(notes,siteNotes)?'same':'notes', shifts:siteShifts.length, notes:siteNotes.length};
  });
}

// For after a dropped connection: keeps comparing until "settled" is happy or the waits run out
export function upCompareUntil(settled,waits){
  var p=UP.preview;
  return upLookUntil(function(){ return upCompare(p); },settled,waits);
}
