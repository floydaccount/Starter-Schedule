// Every request to the Apps Script, apart from uploads and names (see up-screen.js). Saving a whole month is too long for a web
// address, so that is a POST. Everything else is JSONP.
import { BACKEND_URL } from './config.js';
import { state } from './state.js';

var POSTED=['saveMonth','undoMonth'], POST_TIMEOUT=150000; // the script may have to wait for somebody else's save

export function apiCall(params){
  if(params && POSTED.indexOf(params.action)>=0) return post(params);
  return new Promise(function(resolve, reject){
    var cbName = 'cb_' + Date.now() + '_' + Math.floor(Math.random()*100000);
    var url = BACKEND_URL + '?callback=' + encodeURIComponent(cbName);
    if(params && ('month' in params) && !('year' in params)) params.year = state.year;
    for(var k in params) url += '&' + encodeURIComponent(k) + '=' + encodeURIComponent(String(params[k]));
    var script = document.createElement('script');
    var timer = setTimeout(function(){ cleanup(); reject(new Error('timeout')); }, 55000);
    window[cbName] = function(data){ cleanup(); resolve(data); };
    // Shifts read before this month was saved are out of date
    var saves = params.action==='clearMonth' || params.action==='appendEntries';
    function cleanup(){ if(saves) state.schedulesRead={}; clearTimeout(timer); delete window[cbName]; if(script.parentNode) script.parentNode.removeChild(script); }
    script.onerror = function(){ cleanup(); reject(new Error('script error')); };
    script.src = url;
    document.head.appendChild(script);
  });
}

function post(body){
  var stop=new AbortController(), timer=setTimeout(function(){ stop.abort(); }, POST_TIMEOUT);
  function done(){ clearTimeout(timer); state.schedulesRead={}; }
  return fetch(BACKEND_URL,{method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body:JSON.stringify(body), signal:stop.signal})
    .then(function(r){ return r.json(); }).then(function(data){ done(); return data; }, function(err){ done(); throw err; });
}

// Legacy aliases (kept for any other code that calls these directly)
export function apiRead(params){ return apiCall(params); }
