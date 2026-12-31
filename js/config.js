// Where the page sends everything. A preview copy of the site can use another script by changing only this address.
const LIVE_URL = 'https://script.google.com/macros/s/AKfycbzCMtamMpfZWEF8CFTfhNpvLcbpz_m4lJTh4dmdQIlAjNyA3mHZT3XJv0g6PMu8du5u/exec';

// Testing only: a page served from localhost can use a backend on localhost, e.g. ?backend=http://localhost:8787/
// The live site ignores this. Otherwise a crafted link could send the upload password somewhere else.
function testUrl(){
  var local=['localhost','127.0.0.1'], wanted=new URLSearchParams(location.search).get('backend');
  if(!wanted || local.indexOf(location.hostname)<0) return null;
  try { return local.indexOf(new URL(wanted).hostname)>=0 ? wanted : null; } catch(e){ return null; }
}

export const BACKEND_URL = testUrl() || LIVE_URL;
