// Clean Up Names: one person under several spellings becomes one name. The script suggests. Nothing changes until Save.
import { everythingChanged } from './data.js';
import { nmChoices, nmIsSaved, nmKey } from './names-rules.js';
import { aboutPassword, ask, lookFor, noPassword, tool } from './tools.js';

// review: what the script found. picks: the answer to a suggestion, by nmKey. renames: the new name, by old name. sent: what the preview was made for
// state: '' , 'reading', 'working', 'asking' (the preview is on screen), 'saving', 'saved', 'undoing', 'undone', 'checking', or why it didn't work, as in upload.js
export const nm={review:null, picks:new Map(), renames:new Map(), sent:null, preview:null, state:'', why:'', at:0, skipped:0, unsure:null};
export const namesBusy=()=>['reading','working','saving','undoing','checking'].includes(nm.state);
function at(state, why){ nm.state=state; nm.why=why || ''; tool.draw(); }

async function look(){ nm.review=await ask({action:'reviewNames'}); forgetOld(); }
// "after" is what stays on screen once the names are there: 'saved', or why a save didn't work
export async function showNames(after, why){
  if(noPassword() || namesBusy()) return;
  at('reading');
  try { await look(); at(after||'',why); } catch(e){ if(aboutPassword(e)) at(''); else if(after) at(after,why); else at(...unread(e)); }
}
const unread=e=>e.code==='UNSURE'?['NOT_READ','The website didn’t answer.']:e.code==='NOT_SENT'?['NOT_READ','No connection.']:[e.code,e.message];
function forgetOld(){ // answers about names or suggestions that are no longer there
  const keys=nm.review.likely.map(nmKey), names=nm.review.names.map(n=>n.name);
  [...nm.picks.keys()].forEach(k=>{ if(!keys.includes(k)) nm.picks.delete(k); }); [...nm.renames.keys()].forEach(n=>{ if(!names.includes(n)) nm.renames.delete(n); });
}

// ---- answers. One about a suggestion takes the place of what was chosen for the same names in the table, and the other way round ----
export const choices=()=>nmChoices(nm.review?nm.review.likely:[],nm.picks,nm.renames);
export const nameAnswers=()=>[...nm.picks.values()].filter(p=>p.kind!=='skip').length+nm.renames.size;
export function pickLikely(s, value){ // '', 'different' or 'same|the name that stays'
  const pick=value.startsWith('same|')?{kind:'same', keep:value.slice(5)}:{kind:value};
  if(value) nm.picks.set(nmKey(s),pick); else nm.picks.delete(nmKey(s));
  [...nm.renames].forEach(([from,to])=>{ if(s.names.includes(from) && (pick.kind==='different'?s.names.includes(to):pick.kind==='same' && from!==pick.keep)) nm.renames.delete(from); });
  at('');
}
export function rename(from, to){ // '' keeps the name as it is
  if(to && to!==from) nm.renames.set(from,to); else nm.renames.delete(from);
  nm.review.likely.forEach(s=>{ const pick=nm.picks.get(nmKey(s)); if(to && pick && pick.kind==='different' && s.names.includes(from) && s.names.includes(to)) nm.picks.delete(nmKey(s)); });
  at('');
}
export function discardNames(){ nm.picks.clear(); nm.renames.clear(); at(''); }

// ---- Preview, Save and Undo ----
export async function previewNames(why){ // resolves to true when there is a preview to show
  if(noPassword()) return false;
  const c=choices(); nm.sent={version:nm.review.version, merges:c.merges, different:c.different}; at('working');
  try { nm.preview=await ask({action:'previewNames', ...nm.sent}); at('asking',why); return true; }
  catch(e){ if(aboutPassword(e)) at(''); else if(e.code==='CHANGED') await showNames('CHANGED'); else at(...unread(e)); return false; }
}
async function finished(state){ // the names are read again, and so is everything else on the page
  nm.at=Date.now(); nm.unsure=null; if(state==='saved'){ nm.picks.clear(); nm.renames.clear(); }
  everythingChanged(); nm.state=''; await showNames(state);
}
export async function saveNames(){ // resolves to true when the preview has to be looked at again
  at('saving');
  try { await ask({action:'saveNames', ...nm.sent}); await finished('saved'); }
  catch(e){
    if(aboutPassword(e)) at(''); else if(e.code==='CHANGED'){ nm.state=''; await showNames('CHANGED'); } else if(e.code==='INVALID') return previewNames(e.message);
    else if(e.code==='UNSURE') await checkSaved(); else at(e.code,e.message); // after PARTIAL only Undo is offered: saving again would mean that Undo can't bring everything back
  }
}
export async function undoNames(){
  if(noPassword()) return;
  at('undoing');
  try { nm.skipped=(await ask({action:'undoNames'})).skipped || 0; await finished('undone'); }
  catch(e){ if(aboutPassword(e)) at(''); else if(e.code==='UNSURE') await checkUndone(); else at('undo '+e.code,e.message); }
}
function check(isThere, yes, no, again){
  return async quick=>{
    at('checking');
    try { if(await lookFor(async()=>{ await look(); return isThere(); },quick)) await finished(yes); else { nm.unsure=null; at(no); } }
    catch(e){ nm.unsure=()=>again(true); at('CANNOT_CHECK'); }
  };
}
const checkSaved=check(()=>nmIsSaved(nm.review,nm.sent),'saved','NOT_THERE',q=>checkSaved(q)), checkUndone=check(()=>!nm.review.lastChange,'undone','undo NOT_THERE',q=>checkUndone(q)); // once it is undone there is no last change left
export function closeNames(){ at(''); }
