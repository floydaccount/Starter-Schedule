// Where the page sends everything. A preview copy of the site can use another script by changing only this address.
const LIVE_URL = 'https://script.google.com/macros/s/AKfycbzCMtamMpfZWEF8CFTfhNpvLcbpz_m4lJTh4dmdQIlAjNyA3mHZT3XJv0g6PMu8du5u/exec';

// Testing only: a page served from localhost can use another backend, either on localhost or a Google test project:
//   ?backend=http://localhost:8787/   or   ?backend=https://script.google.com/macros/s/<id>/exec
// The live site ignores this. Otherwise a crafted link could send the upload password somewhere else.
function chooseBackend(){
  var local=['localhost','127.0.0.1','[::1]'], wanted=new URLSearchParams(location.search).get('backend');
  if(wanted===null || local.indexOf(location.hostname)<0) return LIVE_URL;
  if(/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(wanted)) return wanted;
  try { if(local.indexOf(new URL(wanted).hostname)>=0) return wanted; } catch(e){}
  // Never use the live script instead: a test would then save to the real schedule.
  // Nothing on the page runs after this error, because every module that sends requests needs this one.
  document.body.innerHTML='<div class="empty">This page has stopped, and nothing was sent.<br><br>'
    +'The test address after ?backend= can\'t be used. It has to be on localhost, or look like<br>https://script.google.com/macros/s/.../exec</div>';
  throw new Error('?backend= is not an address this page can use');
}

export const BACKEND_URL = chooseBackend();
