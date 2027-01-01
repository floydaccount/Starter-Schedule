// Every request to the Apps Script goes through here. All of them are POSTs, also the ones that only read, because a password or a key must
// never be in a web address.
import { BACKEND_URL } from './config.js';

var READ_TIMEOUT=55000, SAVE_TIMEOUT=150000; // the script may have to wait for somebody else's save

// key: what signing in gave, sent with every request. refused: put here by main.js, runs when the script wants someone to sign in again
export var access={key:'', refused:function(){}};

// Now and then Google gives no answer. Reading again changes nothing, so that is done once before anyone hears about it, unless it took long
export function apiRead(params){
  var began=Date.now();
  return post(params, READ_TIMEOUT).catch(function(e){
    if(e.code!=='UNSURE' || Date.now()-began>20000) throw e;
    return new Promise(function(go){ setTimeout(go,500); }).then(function(){ return post(params, READ_TIMEOUT); });
  });
}
// The script does all of it or nothing
export function send(body){ return post(body, SAVE_TIMEOUT); }

// Resolves to the answer. Rejects with the script's .code and .message, or NOT_SENT (there was no connection, so nothing was sent) or
// UNSURE (no answer came back, so it may have arrived)
function post(body, timeout){
  function fail(code, data){ var e=new Error(data && data.message || code); e.code=code; throw e; }
  if(navigator.onLine===false) return Promise.reject(Object.assign(new Error('NOT_SENT'), {code:'NOT_SENT'}));
  var stop=new AbortController(), timer=setTimeout(function(){ stop.abort(); }, timeout), key=access.key;
  return fetch(BACKEND_URL,{method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body:JSON.stringify(key?Object.assign({}, body, {key:key}):body), signal:stop.signal}).then(function(r){ return r.json(); })
    .then(function(data){
      clearTimeout(timer); if(data && data.status==='success') return data;
      if(data && data.code==='SIGN_IN' && key===access.key) access.refused(); // not for an answer that was on its way when someone signed in again
      fail(data && data.code || 'UNSURE', data);
    }, function(){ clearTimeout(timer); fail('UNSURE'); });
}
