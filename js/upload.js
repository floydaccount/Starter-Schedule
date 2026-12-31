// Upload Schedule: choosing the file, preview, Publish and Undo.
import { loadRoster } from './starters.js';
import { UP_CHECK_NOW, UP_CHECK_WAITS, UP_NOT_SAVED, upById, upClose, upCount, upNoPassword, upOpen, upPost, upReason, upRefused, upRender, upStart, upStop, upStopSure, upUnsure } from './up-screen.js';
import { upChangesCard, upCheckCard, upDoneCard, upMonthCard, upPartialCard, upProblemCard, upQuestionCard, upTable } from './upload-cards.js';
import { upCompareUntil, upFileRequest } from './upload-request.js';
import { UP, upTitle, upUnanswered } from './upload-state.js';
import { changeYear, initYearSelect } from './year.js';

var UP_MAX_BYTES=2*1024*1024;

UP.submit=upSubmitUpload; UP.draw=upDraw;

export function showUploadView(){
  upOpen(UP);
  if(!upById('up-password').value && !UP.done) upById('up-password').focus();
}

// ---- Choosing the file and seeing the preview ----
export function upFileChosen(input){
  var file=input.files[0];
  if(!file) return;
  UP.file=null; UP.preview=null; UP.unsure=null;
  if(file.size>UP_MAX_BYTES){
    input.value='';
    upStop(UP,'error','That file is too big to be the schedule workbook ('+(file.size/1048576).toFixed(1)+' MB). Is it the right one?');
    return;
  }
  var reader=new FileReader();
  reader.onload=function(){
    input.value=''; // so choosing the same file again after fixing it still counts as a change
    UP.file={name:file.name, base64:String(reader.result).split(',')[1]||''};
    upPreview();
  };
  reader.onerror=function(){
    input.value='';
    upStop(UP,'error','That file could not be opened. If it is open in Excel, save and close it, then choose it again.');
  };
  reader.readAsDataURL(file);
}

function upSubmitUpload(){
  if(UP.partial) return; // a month that was partly saved has two buttons to choose from
  if(UP.done) upUndo(); else upPreview(UP.preview && UP.preview.tab);
}

// "notice" is a message to keep on screen once the preview is refreshed
function upPreview(tab,notice){
  if(!UP.file){ upStop(UP,'error','Choose your schedule workbook first.'); return; }
  if(upNoPassword(UP,'Show Preview')) return;
  var sent=JSON.stringify(UP.answers), first=!UP.preview;
  upStart(UP,first?'Reading your workbook… This can take up to a minute.':'Updating the preview…');
  upPost(upFileRequest('previewUpload',tab)).then(function(data){
    if(data.status!=='success'){ upRefused(UP,data,'Nothing on the website has changed.'); return; }
    var newMonth=first || UP.preview.tab!==data.tab;
    UP.preview=data; UP.sentAnswers=sent; UP.askPassword=false; UP.unsure=null;
    upStop(UP,notice?'error':'',notice||'');
    if(newMonth) upById('up-results').scrollIntoView({block:'start'});
  },function(){
    upStop(UP,'error','The website could not be reached. Nothing on it has changed. Check your internet connection, then try again.');
  });
}

function upAnswer(name,answer){
  if(answer) UP.answers[name]=answer; else delete UP.answers[name];
  // With several names, wait for the last answer before asking for a new preview
  if(!answer || !upUnanswered().length) upPreview(UP.preview.tab); else upRender(UP);
}

// ---- Publish and Undo ----
function upPublish(){
  var p=UP.preview;
  if(upNoPassword(UP,UP.partial?'Publish Again':'Publish')) return;
  upStart(UP,'Publishing '+upTitle(p)+'… Please keep this page open.',true);
  upPost(upFileRequest('publishUpload',p.tab)).then(function(data){
    if(data.status==='success') upPublished(data,'');
    else if(data.code==='PARTIAL') upPartlySaved();
    else if(data.code==='INVALID' && !UP.partial) upPreview(p.tab,upReason(data,'Nothing was saved.'));
    else if(UP_NOT_SAVED.indexOf(data.code)>=0) upRefused(UP,data,'Nothing was saved.');
    else upCheckPublished('Something went wrong on the website.',UP_CHECK_NOW);
  },function(){ upCheckPublished('The connection dropped.',UP_CHECK_WAITS); });
}

function upUndo(){
  var p=UP.preview, title=upTitle(p);
  if(upNoPassword(UP,'Undo')) return;
  var stillThere=UP.partial?'The website may still have a mix of the old and new '+title+'.':'The website still has the '+title+' from your file.';
  upStart(UP,'Putting '+title+' back the way it was…',true);
  upPost({action:'undoUpload', month:p.month, year:p.year}).then(function(data){
    if(data.status==='success') upUndone(data.restored,data.notesRestored);
    else if(data.code==='PARTIAL') upPartlySaved();
    else if(UP_NOT_SAVED.indexOf(data.code)>=0) upRefused(UP,data,'Nothing was changed. '+stillThere);
    else upCheckUndone('Something went wrong on the website.',UP_CHECK_NOW);
  },function(){ upCheckUndone('The connection dropped.',UP_CHECK_WAITS); });
}

// "data" is the script's answer, or what the website had when it was checked afterwards. Then "checked" says why it was checked.
function upPublished(data,checked){
  var p=UP.preview, title=upTitle(p), has=upCount(data.saved,'shift')+' and '+upCount(data.notesSaved,'course note'), replaced=data.replaced;
  var sameBefore=!(p.changes||[]).length && p.currentCount===p.newCount;
  if(sameBefore && (data.unchanged || checked)){
    UP.done={title:title, heading:title+' was already up to date', canUndo:false, more:'Upload Another Month',
      lines:['The website already has everything in your file ('+has+'), so nothing needed to be saved.']};
  } else {
    // "unchanged" for a month that was different before: the browser sent the request twice, and the first one saved it
    if(data.unchanged || UP.partial) replaced=p.currentCount;
    UP.done={title:title, heading:title+' is published', canUndo:!UP.partial || !!data.unchanged, more:'Upload Another Month',
      undoHint:'Undo puts back what the website had for '+title+' before this upload.',
      lines:[has+' from your file are now on the website.'
        +(replaced?' They took the place of the '+upCount(replaced,'shift')+' that '+(replaced===1?'was':'were')+' there before.':'')]};
    if(checked) UP.done.lines.push(checked+' The website was checked afterwards, and it has everything in your file.');
    // Publishing again keeps a copy of the mixed-up month, and that is what Undo would bring back
    if(!UP.done.canUndo) UP.done.lines.push('Undo is not offered this time, because it would bring back the partly saved version.');
  }
  UP.answers={}; // the script remembers them from now on
  UP.partial=false;
  upFinished();
}

function upUndone(shifts,notes){
  UP.done={undone:true, more:'Upload Again', title:upTitle(UP.preview), heading:'Undone. '+upTitle(UP.preview)+' is back to how it was',
    lines:[shifts || notes?'The website has the earlier version again: '+upCount(shifts,'shift')+' and '+upCount(notes,'course note')+'.'
      :'There is nothing on the website for that month, the same as before.']};
  UP.partial=false;
  upFinished();
}

// The save stopped partway and the script could not put the month back
function upPartlySaved(){ UP.done=null; UP.partial=true; upFinished(); }

// Back to the first step, keeping the file
function upMore(){ UP.done=null; UP.preview=null; UP.unsure=null; UP.askPassword=false; upStop(UP,'',''); }

// Show the changed month everywhere else on the page. The Scheduler itself reloads when this screen closes.
function upFinished(){
  var p=UP.preview;
  UP.unsure=null; UP.askPassword=false;
  upStop(UP,'','');
  upById('upload-overlay').scrollTop=0;
  upById('month-filter').value=p.month;
  upById('sched-month').value=p.month;
  changeYear(p.year);
  initYearSelect();
  upById('sched-cal-view').innerHTML='<div class="empty">Loading...</div>';
  UP.reload=loadRoster();
}

function upCheckPublished(why,waits){
  var p=UP.preview, title=upTitle(p);
  upStart(UP,why+' Checking whether '+title+' was saved… Please keep this page open.',true);
  upCompareUntil(function(r){ return r.state==='same'; },waits).then(function(r){
    if(r.state==='same') upPublished({saved:r.shifts, notesSaved:r.notes, replaced:p.currentCount},why);
    else if(r.state==='notes') upStopSure(UP,why+' The shifts on the website match your file, but the course notes do not. Press Publish again to finish.');
    else upStopSure(UP,why+' '+title+' was not saved: the website does not have the version in your file. Your file is still here, so press Publish to try again.');
  },function(){ upUnsure(UP,why,title+' was saved',upCheckPublished); });
}

function upCheckUndone(why,waits){
  var title=upTitle(UP.preview);
  // A mixed-up month never matches the file, so comparing could not tell whether it was put back
  if(UP.partial){ upStopSure(UP,why+' It is not known whether '+title+' was put back. Press Undo again. It does no harm if it already was.'); return; }
  upStart(UP,why+' Checking whether '+title+' was put back… Please keep this page open.',true);
  upCompareUntil(function(r){ return r.state!=='same'; },waits).then(function(r){
    if(r.state!=='same') upUndone(r.shifts,r.notes);
    else upStopSure(UP,why+' Nothing was changed: the website still has the '+title+' from your file. Press Undo to try again.');
  },function(){ upUnsure(UP,why,title+' was put back',upCheckUndone); });
}

// ---- Drawing the screen ----
function upDraw(){
  var p=UP.preview, choosing=!UP.done && !UP.partial, parts=[];
  upById('up-file-row').style.display=choosing?'':'none';
  upById('up-file-name').textContent=UP.file?UP.file.name:'No file chosen yet';
  if(UP.done) parts=[upDoneCard(UP.done,{see:upClose, undo:upUndo, more:upMore})];
  else if(UP.partial) parts=[upPartialCard(p,{publish:upPublish, undo:upUndo})];
  else if(p) parts=[upMonthCard(p,upPreview), upQuestionCard(p,upAnswer), upProblemCard(p), upChangesCard(p), upCheckCard(p), upTable(p)];
  // Once the preview is up to date there is nothing left to ask it for
  return {choosing:choosing, show:!!UP.file && !(p && UP.sentAnswers===JSON.stringify(UP.answers)), parts:parts, main:choosing && p?upMain(p):null};
}

// What Publish will do, or why it can't be pressed yet
function upMain(p){
  var title=upTitle(p), left=upUnanswered().length, text, ready=false;
  if((p.problems||[]).length) text=title+' cannot be published until the workbook is fixed.';
  else if(left) text='Answer the '+(left===1?'question':'questions')+' above, then you can publish.';
  else if(UP.sentAnswers!==JSON.stringify(UP.answers)) text='Press Show Preview to use your answers.';
  else if(!p.canPublish) text=title+' cannot be published yet.';
  else {
    ready=true;
    text=p.currentCount
      ? 'This replaces '+title+' ('+upCount(p.currentCount,'shift')+' now, '+p.newCount+' in your file).'
      : 'This puts '+title+' on the website ('+upCount(p.newCount,'shift')+'). No shifts are there for that month yet.';
  }
  return {text:text, button:'Publish '+title, press:upPublish, ready:ready};
}
