// Clean Up Names: merging the different spellings of one person. The script suggests, and nothing changes until Save.
import { nmAllCard, nmChangeLine, nmChecksCard, nmDifferentLine, nmLastCard, nmLikelyCard, nmLikelyIntro, nmPreviewCards } from './names-cards.js';
import { nmChoices, nmIsSaved, nmKey } from './names-rules.js';
import { loadScheduler } from './scheduler.js';
import { loadRoster } from './starters.js';
import { state } from './state.js';
import { UP_CHECK_NOW, UP_CHECK_WAITS, UP_NOT_SAVED, upById, upClose, upCount, upLookUntil, upNewScreen, upNoPassword, upOpen, upPost, upReason, upRefused, upStart, upStop, upStopSure, upUnsure } from './up-screen.js';
import { upDoneCard } from './upload-cards.js';
import { UP } from './upload-state.js';
import { changeYear, initYearSelect } from './year.js';

// "review" is what the script found, "sent" is what the preview was made for
var NM=upNewScreen({title:'Clean Up Names', show:'Show Names', hint:'Nothing on the website changes until you press Save.', submit:nmSubmit, draw:nmDraw,
  review:null, picks:new Map(), renames:new Map(), edit:{name:'',typed:''}, open:{}, sent:null, preview:null, done:null});

export function showNamesView(){
  // The schedule may have changed since last time, so look again. Answers that are not saved yet are kept.
  var fresh=!NM.busy && !NM.unsure;
  if(fresh){ NM.review=null; NM.preview=null; NM.done=null; NM.kind=''; NM.message=''; }
  upOpen(NM);
  if(!fresh) return;
  if(upById('up-password').value) nmLook(); else upById('up-password').focus();
}

function nmSubmit(){
  if(NM.done) nmUndo(); else if(NM.preview) nmSave(); else nmLook();
}

// ---- Looking at the names ----
function nmReview(){
  return upPost({action:'reviewNames'}).then(function(data){
    if(data.status==='success') data.names.sort(function(a,b){ return a.name.localeCompare(b.name); });
    return data;
  });
}

// "notice" is a message to keep on screen once the names are there
function nmLook(notice){
  if(upNoPassword(NM,'Show Names')) return;
  NM.review=null; NM.preview=null; NM.done=null; NM.unsure=null;
  upStart(NM,(notice?notice+' ':'')+'Looking at the names in the schedule…');
  nmReview().then(function(data){
    if(data.status!=='success'){ upRefused(NM,data,'Nothing on the website has changed.'); return; }
    NM.review=data; NM.askPassword=false;
    nmForgetOld();
    upStop(NM,notice?'error':'',notice||'');
    upById('upload-overlay').scrollTop=0;
  },function(){
    upStop(NM,'error',(notice?notice+' But the':'The')+' website could not be reached to read the names. Check your internet connection, then press Show Names.');
  });
}

// Answers about names or suggestions that are no longer there
function nmForgetOld(){
  var keys=NM.review.likely.map(nmKey), names=NM.review.names.map(function(n){ return n.name; });
  Array.from(NM.picks.keys()).forEach(function(k){ if(keys.indexOf(k)<0) NM.picks.delete(k); });
  Array.from(NM.renames.keys()).forEach(function(n){ if(names.indexOf(n)<0) NM.renames.delete(n); });
  NM.edit={name:'',typed:''};
}

// ---- Answers ----
// An answer to a suggestion takes the place of what was chosen for the same names under All names, and the other way round
function nmPick(s,pick){
  NM.picks.set(nmKey(s),pick);
  Array.from(NM.renames.entries()).forEach(function(r){
    if(s.names.indexOf(r[0])>=0 && (pick.kind==='different'?s.names.indexOf(r[1])>=0:pick.kind==='same' && r[0]!==pick.keep)) NM.renames.delete(r[0]);
  });
  nmChanged();
}

function nmRename(from,to){
  to=to.trim().replace(/\s+/g,' ');
  if(!to || to===from){ upStop(NM,'error','Type the new spelling of '+from+' first, or press Cancel.'); return; }
  NM.renames.set(from,to);
  NM.review.likely.forEach(function(s){
    var pick=NM.picks.get(nmKey(s));
    if(pick && pick.kind==='different' && s.names.indexOf(from)>=0 && s.names.indexOf(to)>=0) NM.picks.delete(nmKey(s));
  });
  NM.edit={name:'',typed:''};
  nmChanged();
}

function nmChanged(){ upStop(NM,'',''); }

function nmEdit(name){
  NM.edit={name:name,typed:''};
  nmChanged();
  if(name) upById('nm-into').focus();
}

// ---- Preview, Save and Undo ----
function nmPreview(notice){
  var choices=nmChoices(NM.review.likely,NM.picks,NM.renames);
  if(upNoPassword(NM,'See What Will Change')) return;
  NM.sent={version:NM.review.version, merges:choices.merges, different:choices.different};
  upStart(NM,'Working out what will change…');
  upPost(Object.assign({action:'previewNames'},NM.sent)).then(function(data){
    if(data.status==='success'){
      NM.preview=data; NM.askPassword=false;
      upStop(NM,notice?'error':'',notice||'');
      upById('upload-overlay').scrollTop=0;
    } else if(data.code==='CHANGED') nmLookAgain(data);
    else upRefused(NM,data,'Nothing on the website has changed.');
  },function(){
    upStop(NM,'error','The website could not be reached. Nothing on it has changed. Check your internet connection, then try again.');
  });
}

function nmLookAgain(data){ nmLook(upReason(data,'Nothing was saved. Your answers are still marked below.')); }

function nmBack(){ NM.preview=null; NM.unsure=null; NM.askPassword=false; upStop(NM,'',''); }

function nmSave(){
  if(upNoPassword(NM,'Save')) return;
  upStart(NM,'Saving the names… Please keep this page open.',true);
  upPost(Object.assign({action:'saveNames'},NM.sent)).then(function(data){
    if(data.status==='success') nmSaved('');
    else if(data.code==='PARTIAL') nmPartly('The save stopped partway','A name may be changed in some months and not in others. Press Undo to put the old names back. Then you can save again.');
    else if(data.code==='CHANGED') nmLookAgain(data);
    else if(data.code==='INVALID') nmPreview(upReason(data,'Nothing was saved.'));
    else if(UP_NOT_SAVED.indexOf(data.code)>=0) upRefused(NM,data,'Nothing was saved.');
    else nmCheckSaved('Something went wrong on the website.',UP_CHECK_NOW);
  },function(){ nmCheckSaved('The connection dropped.',UP_CHECK_WAITS); });
}

function nmUndo(){
  if(upNoPassword(NM,'Undo')) return;
  upStart(NM,'Putting the names back the way they were…',true);
  upPost({action:'undoNames'}).then(function(data){
    if(data.status==='success') nmUndone(data,'');
    else if(data.code==='PARTIAL') nmPartly('The undo stopped partway','Some names may be back and others not. Press Undo again to finish.');
    else if(data.code==='NO_BACKUP') nmLook(upReason(data,'Nothing was changed.'));
    else if(UP_NOT_SAVED.indexOf(data.code)>=0) upRefused(NM,data,'Nothing was changed.');
    else nmCheckUndone('Something went wrong on the website.',UP_CHECK_NOW);
  },function(){ nmCheckUndone('The connection dropped.',UP_CHECK_WAITS); });
}

// "checked" says why the website was looked at afterwards, or is ''. The counts are the preview's: if the browser
// sent the request twice, the script only says that everything is already in place.
function nmSaved(checked){
  var changes=NM.preview.changes||[], renamed=new Map(NM.sent.merges.map(function(m){ return [m.from,m.to]; }));
  var lines=changes.map(function(c){ return nmChangeLine(c,'became'); }).concat(NM.sent.different.map(nmDifferentLine));
  if(changes.length) lines.push('The next Excel upload will use the new names too.');
  if(checked) lines.push(checked+' The website was checked afterwards, and your changes are there.');
  NM.picks.clear(); NM.renames.clear();
  nmFinished('Saved.',{heading:'The names are saved', lines:lines, canUndo:true, more:'Look at the Names Again',
    undoHint:'Undo puts the old names back.'},renamed);
}

function nmUndone(data,checked){
  var lines=[checked?checked+' The website was checked afterwards, and the names are back to how they were.'
    :data.restored?upCount(data.restored,'shift')+(data.restored===1?' has its':' have their')+' old name again.':'The names are back to how they were.'];
  if(data.skipped) lines.push(upCount(data.skipped,'shift')+(data.skipped===1?' was':' were')+' replaced since then, by an upload or in the Scheduler, so '+(data.skipped===1?'it was':'they were')+' left alone.');
  nmFinished('Undone.',{undone:true, heading:'Undone', lines:lines, more:'Look at the Names Again'},new Map());
}

// Saving again over a half-saved change would mean that Undo can't bring everything back, so Undo comes first. The answers stay
function nmPartly(heading,line){ nmFinished('',{stopped:true, heading:heading, lines:[line], canUndo:true, more:'Look at the Names Again', undoHint:'Undo puts the old names back.'},new Map()); }

// Makes the rest of the page use the new names, then shows how it went
function nmFinished(message,done,renamed){
  var loaded=!!state.schedLoad || !!NM.reload;
  state.schedLoad=null; state.schedAssignments={}; // so the Scheduler can't save the old names back
  if(!UP.done && !UP.partial){ UP.preview=null; UP.answers={}; } // an upload preview from before may show an old name
  upStart(NM,(message+' Updating the rest of this page…').trim(),true);
  loadRoster(renamed).then(function(read){
    changeYear(state.year); // reads everything on the page again
    upById('sched-cal-view').innerHTML=loaded?'<div class="empty">Loading...</div>':'';
    if(loaded) NM.reload=Promise.resolve();
    NM.unsure=null; NM.askPassword=false;
    if(!read) done.lines.push('The lists of names on this page could not be updated. Reload the page to see the new names in them.');
    NM.done=done; NM.preview=null; NM.review=null;
    upStop(NM,'','');
    upById('upload-overlay').scrollTop=0;
  });
}

function nmLookFor(settled,waits){
  return upLookUntil(function(){
    return nmReview().then(function(data){ if(data.status!=='success') throw new Error('could not read the names'); return data; });
  },settled,waits);
}

function nmCheckSaved(why,waits){
  function saved(r){ return nmIsSaved(r,NM.sent); }
  upStart(NM,why+' Checking whether the names were saved… Please keep this page open.',true);
  nmLookFor(saved,waits).then(function(r){
    if(saved(r)) nmSaved(why);
    else upStopSure(NM,why+' The names were not saved. Your answers are still here, so press Save to try again.');
  },function(){ upUnsure(NM,why,'the names were saved',nmCheckSaved); });
}

// Once it is undone there is no last change left
function nmCheckUndone(why,waits){
  function undone(r){ return !r.lastChange; }
  upStart(NM,why+' Checking whether the names were put back… Please keep this page open.',true);
  nmLookFor(undone,waits).then(function(r){
    if(undone(r)) nmUndone({},why);
    else upStopSure(NM,why+' Nothing was changed. Press Undo to try again.');
  },function(){ upUnsure(NM,why,'the names were put back',nmCheckUndone); });
}

// ---- Things to check ----
function nmOpenMonth(c){
  var load=state.schedLoad;
  upById('sched-month').value=c.month;
  if(state.year!==Number(c.year)){ changeYear(c.year); initYearSelect(); }
  upClose();
  if(!load || !load.done || load.month!==c.month || load.year!==Number(c.year)) loadScheduler();
}

// ---- Drawing the screen ----
function nmDraw(){
  var r=NM.review, parts=[], main=null;
  upById('up-file-row').style.display='none';
  if(NM.done) parts=[upDoneCard(NM.done,{undo:nmUndo, more:function(){ nmLook(); }})];
  else if(NM.preview){
    parts=nmPreviewCards(NM.preview,NM.sent,nmBack);
    main={text:NM.preview.canSave?'Nothing is saved until you press Save.':'This cannot be saved yet. Press Change My Answers to fix it.', button:'Save', press:nmSave, ready:!!NM.preview.canSave};
  } else if(r){
    var choices=nmChoices(r.likely,NM.picks,NM.renames), count=choices.merges.length+choices.different.length;
    parts=[nmLastCard(r.lastChange,nmUndo),nmLikelyIntro(r.likely)]
      .concat(r.likely.map(function(s,i){ return nmLikelyCard(s,i,r.names,NM.picks.get(nmKey(s)),nmPick); }))
      .concat([nmAllCard(r.names,choices.merges,NM.renames,NM.edit,NM.open,{edit:nmEdit, cancel:function(){ nmEdit(''); }, rename:nmRename, keep:function(n){ NM.renames.delete(n); nmChanged(); }}),
        nmChecksCard(r.checks||[],NM.open,nmOpenMonth)]);
    main={text:choices.missing?'Choose which name should stay.':count?'Next, see what your answers will change. Nothing is saved yet.':'Answer a question or change a name above first.',
      button:'See What Will Change', press:function(){ nmPreview(); }, ready:!choices.missing && count>0};
  }
  return {choosing:!r && !NM.done && !NM.preview, show:true, parts:parts, main:main};
}
