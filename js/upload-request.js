// Upload Schedule: requests to the script, and comparing the website with a preview.
import { apiCall } from './backend.js';
import { BACKEND_URL } from './config.js';
import { UP, upById } from './upload-state.js';

var UP_TIMEOUT=150000;

// ---- Talking to the script ----

// The password goes only in the body of the request, never in the address
export function upPost(body){
  var stop=new AbortController(), timer=setTimeout(function(){ stop.abort(); }, UP_TIMEOUT);
  body.password=upById('up-password').value;
  return fetch(BACKEND_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(body),signal:stop.signal})
    .then(function(r){ return r.json(); })
    .then(function(data){
      clearTimeout(timer);
      if(!data || !data.status) throw new Error('unexpected reply');
      return data;
    },function(err){ clearTimeout(timer); throw err; });
}

export function upFileRequest(action,tab){
  var body={action:action, fileName:UP.file.name, fileBase64:UP.file.base64};
  if(tab) body.tab=tab;
  if(Object.keys(UP.answers).length) body.answers={names:UP.answers};
  return body;
}

// ---- After a dropped connection: look at the website before saying what happened ----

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

// Keeps comparing until "settled" is happy or the waits run out. Rejects if the last look could not reach the website.
export function upCompareUntil(settled,waits){
  var p=UP.preview;
  function look(i){
    return new Promise(function(go){ setTimeout(go,waits[i]); }).then(function(){ return upCompare(p); }).then(function(r){
      return settled(r) || i===waits.length-1 ? r : look(i+1);
    },function(err){
      if(i===waits.length-1) throw err;
      return look(i+1);
    });
  }
  return look(0);
}
