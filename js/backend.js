// Every request to the Apps Script goes through here. Reading is JSONP. Whatever changes something is a POST, because a whole month or a
// workbook is too long for a web address, and a password must never be in one.
import { BACKEND_URL } from './config.js';

var READ_TIMEOUT=55000, POST_TIMEOUT=150000; // the script may have to wait for somebody else's save

export function apiRead(params){
  return new Promise(function(resolve, reject){
    var cbName='cb_'+Date.now()+'_'+Math.floor(Math.random()*100000), url=BACKEND_URL+'?callback='+cbName;
    for(var k in params) url+='&'+encodeURIComponent(k)+'='+encodeURIComponent(String(params[k]));
    var script=document.createElement('script'), timer=setTimeout(function(){ cleanup(); reject(new Error('timeout')); }, READ_TIMEOUT);
    function cleanup(){ clearTimeout(timer); delete window[cbName]; script.remove(); }
    window[cbName]=function(data){ cleanup(); resolve(data); };
    script.onerror=function(){ cleanup(); reject(new Error('script error')); };
    script.src=url;
    document.head.appendChild(script);
  });
}

// The script does all of it or nothing. Rejects with the script's .code and .message, or NOT_SENT (there was no connection, so nothing was
// sent) or UNSURE (no answer came back, so it may have arrived). .data is the whole answer
export function send(body){
  function fail(code, data){ var e=new Error(data && data.message || code); e.code=code; e.data=data; throw e; }
  if(navigator.onLine===false) return Promise.reject(Object.assign(new Error('NOT_SENT'), {code:'NOT_SENT'}));
  var stop=new AbortController(), timer=setTimeout(function(){ stop.abort(); }, POST_TIMEOUT);
  return fetch(BACKEND_URL,{method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body:JSON.stringify(body), signal:stop.signal}).then(function(r){ return r.json(); })
    .then(function(data){ clearTimeout(timer); if(!data || data.status!=='success') fail(data && data.code || 'UNSURE', data); return data; }, function(){ clearTimeout(timer); fail('UNSURE'); });
}
