// Reads and writes that go to the Apps Script as JSONP. (Uploads use POST: see upload-request.js.)
import { BACKEND_URL } from './config.js';
import { state } from './state.js';

// ALL API calls go directly to Apps Script via JSONP — no Cloudflare Worker needed
export function apiCall(params){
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

// Legacy aliases (kept for any other code that calls these directly)
export function apiRead(params){ return apiCall(params); }
