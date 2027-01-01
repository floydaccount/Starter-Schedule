// Uploading a month from the Excel workbook: the preview, the questions about names, Publish and Undo. The script reads the workbook and
// has all the rules. This only shows what it sends back.
import { dayOf, everythingChanged, fetchNow } from './data.js';
import { send } from './backend.js';
import { lookFor, tool } from './tools.js';

// state: '' (choosing or looking at the preview), 'reading', 'looking', 'publishing', 'published', 'undoing', 'undone', 'checking', or why it didn't work: a code
// of the script, NOT_SENT or UNSURE. After "undo " it is about Undo
export const up={file:null, preview:null, answers:{}, sent:'{}', state:'', why:'', at:0, unsure:null, same:false, tab:''}; // tab: the one asked for last
const MAX=2*1024*1024, file64=f=>new Promise((ok,no)=>{ const r=new FileReader(); r.onload=()=>ok(String(r.result).split(',')[1] || ''); r.onerror=no; r.readAsDataURL(f); });
export const title=()=>up.preview.month+' '+up.preview.year;
export const isBusy=()=>['reading','looking','publishing','undoing','checking'].includes(up.state);
function at(state, why){ up.state=state; up.why=why || ''; tool.draw(); }

export async function takeFile(file){
  if(!file || isBusy()) return;
  Object.assign(up,{file:null, preview:null, answers:{}, sent:'{}', unsure:null});
  if(file.size>MAX) return at('FILE',`That file is too big to be the schedule workbook (${(file.size/1048576).toFixed(1)} MB). Is it the right one?`);
  try { up.file={name:file.name, base64:await file64(file)}; } catch(e){ return at('FILE','That file could not be opened. If it is open in Excel, save and close it, then choose it again.'); }
  preview();
}

function request(action, tab){
  const body={action, fileName:up.file.name, fileBase64:up.file.base64}; if(tab) body.tab=tab;
  if(Object.keys(up.answers).length) body.answers={names:up.answers}; return body;
}
// "why" stays on screen once the preview is there
export async function preview(tab, why){
  if(!up.file) return at('FILE','Choose the Excel workbook first.');
  const sent=JSON.stringify(up.answers); up.tab=tab || ''; at('reading');
  try {
    const p=await send(request('previewUpload',tab)); Object.assign(up,{preview:p, sent});
    fetchNow('year|'+p.year,true).then(tool.draw,()=>{}); fetchNow('notes|'+p.year,true).then(tool.draw,()=>{}); // to show what differs
    at(why?'INVALID':'',why);
  } catch(e){ if(e.code==='SIGN_IN') at(''); else if(e.code==='UNSURE' || e.code==='NOT_SENT') at('NOT_READ',e.code==='UNSURE'?'The website didn’t answer.':'No connection.'); else at(e.code,e.message); }
}

// Whether a preview was asked for and never came, because the key had run out
export const isWaiting=()=>up.state==='' && !!up.file && (!up.preview || (up.tab && up.tab!==up.preview.tab) || (JSON.stringify(up.answers)!==up.sent && !unanswered().length));

// ---- who is this? The names the script doesn't know, and the ones answered already, so an answer can still be changed ----
const plain=n=>String(n).replace(/[.\s]/g,'').toLowerCase(); // the script doesn't mind capitals, spaces and periods either
export function questions(){
  const p=up.preview, list=(p.unknownNames||[]).map(u=>({name:u.name, days:u.days||[]}));
  Object.keys(up.answers).filter(n=>!list.some(q=>q.name===n)).forEach(name=>{
    const days=p.days.filter(d=>d.Links.concat(d.Harbor).some(e=>plain(e.typed||e.name)===plain(name))).map(d=>d.day); if(days.length) list.push({name, days});
  });
  return list.sort((a,b)=>a.days[0]-b.days[0] || a.name.localeCompare(b.name));
}
export const unanswered=()=>questions().filter(q=>!up.answers[q.name]);
export function answer(name, value){ // '' takes an answer back
  if(value) up.answers[name]=value==='new'?{newStarter:true}:{starter:value.slice(3)}; else delete up.answers[name];
  if(JSON.stringify(up.answers)!==up.sent && !unanswered().length) preview(up.preview.tab); else tool.draw(); // the last answer asks for a new preview
}

// ---- Publish and Undo ----
// Whether the website has exactly what the preview shows. After Undo it shouldn't any more
async function isThere(){
  const p=up.preview, [shifts,notes]=await Promise.all([fetchNow(`month|${p.year}|${p.month}`,true), fetchNow('notes|'+p.year,true)]), text=l=>l.sort().join('\n');
  return text(p.days.flatMap(d=>['Links','Harbor'].flatMap(c=>d[c].map(e=>[d.day,c,e.slot,e.name,e.shift].join('|')))))===text(shifts.map(e=>[dayOf(e),e.course,e.slot,e.name,e.shift].join('|')))
    && text(p.days.flatMap(d=>d.notes.flatMap(n=>n.courses.map(c=>[d.day,c,n.note].join('|')))))===text(notes.filter(n=>n.month===p.month).map(n=>[n.day,n.course,n.note].join('|')));
}
function finished(state){ everythingChanged(); up.at=Date.now(); up.unsure=null; if(state==='published') up.answers={}; at(state); } // the script remembers the answers from now on

export async function publish(){
  const p=up.preview, was=up.state; up.same=!(p.changes||[]).length && p.currentCount===p.newCount; at('publishing');
  try { await send(request('publishUpload',p.tab)); finished('published'); }
  catch(e){
    if(e.code==='SIGN_IN') at(was); else if(e.code==='INVALID') preview(p.tab,e.message); else if(e.code==='UNSURE') checkPublished(); else at(e.code,e.message);
  }
}
// Undo brings back the month from before the upload, so it also takes away what was changed since. null: that couldn't be looked up
export async function changedSince(){
  const was=up.state; let changed=null; at('looking'); try { changed=!(await isThere()); } catch(e){} at(was); return changed;
}
export async function undoUpload(){
  const p=up.preview, was=up.state, part=/PARTIAL/.test(was); at('undoing');
  try { await send({action:'undoUpload', month:p.month, year:p.year}); finished('undone'); }
  catch(e){ if(e.code==='SIGN_IN') at(was); else if(e.code==='UNSURE' && !part) checkUndone(); else at('undo '+e.code,e.message); } // half-saved matches neither version, so looking wouldn't help
}
function check(wanted, yes, no, again){
  return async quick=>{
    at('checking');
    try { if(await lookFor(async()=>await isThere()===wanted,quick)) finished(yes); else { up.unsure=null; at(no); } }
    catch(e){ up.unsure=()=>again(true); at('CANNOT_CHECK'); }
  };
}
const checkPublished=check(true,'published','NOT_THERE',q=>checkPublished(q)), checkUndone=check(false,'undone','undo NOT_THERE',q=>checkUndone(q));
export function closeUpload(){ Object.assign(up,{file:null, preview:null, answers:{}, sent:'{}', unsure:null}); at(''); }
