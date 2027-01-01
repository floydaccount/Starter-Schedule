// What Upload and Clean Up Names share: the password, asking the script, and looking again after a dropped connection.
import { send } from './backend.js';

// "draw" is put here by main.js. "say" stands under the password box
export const tool={which:'upload', say:'', draw:function(){}};
const box=()=>document.getElementById('tool-pw'), ABOUT_PASSWORD=['BAD_PASSWORD','TOO_MANY_TRIES','NOT_CONFIGURED'];

// The password goes only in the body of the request, never in the address. It is kept in its box and nowhere else
export function ask(body){ tool.say=''; return send(Object.assign({}, body, {password:box().value})); }
export function noPassword(){ if(box().value) return false; askPassword('Type the upload password first.'); return true; }
function askPassword(text){ tool.say=text; tool.draw(); box().focus(); }

// True when the script refused the password. That is said at the box and not in the bar
export function aboutPassword(e){
  if(!ABOUT_PASSWORD.includes(e.code)) return false;
  if(e.code==='BAD_PASSWORD') box().value='';
  askPassword(e.message); return true;
}

// After a dropped connection the script may still be busy, so look for about a minute before saying it did not work. Resolves to true when
// it is there, or to false. Rejects when the last look couldn't reach the website
const WAITS=[2000,6000,12000,18000,22000];
export async function lookFor(isThere, quick){
  const waits=quick?[0,3000]:WAITS;
  for(let i=0;i<waits.length;i++){
    await new Promise(go=>setTimeout(go,waits[i]));
    try { if(await isThere()) return true; } catch(e){ if(i===waits.length-1) throw e; }
  }
  return false;
}
