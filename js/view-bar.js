// The bar at the bottom: what isn't saved yet, how a save went, and the buttons for it. For the schedule, days off, an upload and the names.
import { changes, canUndo, copy } from './edit.js';
import { esc } from './escape.js';
import { nameAnswers, nm } from './names.js';
import { offChanges, offCount } from './off.js';
import { tool } from './tools.js';
import { clock, isPhone, ui, yearShifts } from './ui.js';
import { title, unanswered, up } from './upload.js';

const link=(act,text)=>`<button class="link" data-act="${act}">${text}</button>`, btn=(act,text)=>`<button class="btn" data-act="${act}">${text}</button>`, throwAway='Discard<span class="only-wide"> changes</span>';

// {say, look: '', 'good' or 'bad', buttons}. What belongs to the screen someone is on comes first. The other one shows when that has nothing to say
export function bar(){
  const s=scheduleBar(), o=offBar(), t=ui.tab==='tools' && tool.open?tool.which==='upload'?uploadBar():namesBar():null; return t || (ui.tab==='off'?o||s:s||o) || {say:''};
}

function scheduleBar(){
  const n=changes(), m=copy.month, still=n===1?'Your change is still here.':`Your ${n} changes are still here.`, was=ui.savedMonth;
  const say={
    saving:`Saving ${m}… keep this page open.`, moving:`Getting the new ${m}…`, saved:`${was} saved at ${clock(ui.savedAt)}. Everyone sees it now.`,
    NOT_SENT:`Not saved. No connection. ${still}`, UNSURE:`The website didn’t answer, so it isn’t certain that ${m} was saved. ${still} Try again, or undo it.`,
    BUSY:`Not saved. Someone else is saving right now. ${still} Try again in a minute.`, CHANGED:`Not saved. ${m} was changed after you opened it. ${still}`,
    INVALID:`${/nothing (was|has been) saved/i.test(ui.why)?'':'Not saved. '}${ui.why} ${still}`, PARTIAL:`The save stopped partway, so ${m} may be mixed up on the website. ${still} Try again, or undo it.`,
    'undo saving':`Putting ${was} back… keep this page open.`, 'undo saved':`${was} is back to how it was before that save. Everyone sees it now.${n?' '+still:''}`,
    'undo NOT_SENT':'Not undone. No connection.', 'undo UNSURE':`The website didn’t answer, so it isn’t certain that ${was} was put back. Try again.`,
    'undo BUSY':'Not undone. Someone else is saving right now. Try again in a minute.', 'undo CHANGED':`Not undone. ${was} was changed by someone else after that save.`,
    'undo NO_BACKUP':`Not undone. ${was} was uploaded after that save.`, 'undo PARTIAL':`The undo stopped partway, so ${was} may be mixed up on the website. Try again.`
  }[ui.save] || (n?`${n===1?'1 change':n+' changes'} ${isPhone()?'':'in '+m+' '}not saved`:'');
  if(!say) return null;
  const undoing=ui.save.startsWith('undo '), failed=/^(undo )?[A-Z]/.test(ui.save), good=/saved$/.test(ui.save);
  return {say, look:good?'good':failed?'bad':'', buttons:/(sav|mov)ing$/.test(ui.save)?''
    :ui.save==='undo saved' && n?link('discard',throwAway)+btn('save','Save')
    :good || undoing?(canUndo()?good?link('undoSave','Undo'):btn('undoNow','Try again'):'')+link('closeBar','Close')
    :ui.save==='CHANGED'?link('discard',throwAway)+btn('moveToNew','Put my changes on the new '+esc(m))
    :link('seeChanges','See<span class="only-wide"> changes</span>')+(canUndo() && /PARTIAL|UNSURE/.test(ui.save)?link('undoNow','Undo'):link('discard',throwAway))+btn('save',failed?'Try again':'Save')};
}

// The scheduler may not look at Days Off again once a month is posted
export function posted(){
  const months=ui.role==='admin'?[]:[...new Set(offChanges().filter(c=>yearShifts(c.year).some(e=>e.month===c.month)).map(c=>c.month))];
  return months.length?`${months.join(' and ')} ${months.length===1?'is':'are'} already posted, so tell the scheduler too.`:'';
}
function offBar(){
  const n=offCount(), s=ui.off.save, still=n===1?'The day is still marked here.':'The days are still marked here.';
  const say={
    saving:'Saving… keep this page open.', saved:`Saved at ${clock(ui.off.at)}.${ui.role==='admin' || ui.off.posted?'':' The scheduler sees it now.'}`,
    NOT_SENT:`Not saved. No connection. ${still}`, BUSY:`Not saved. Someone else is saving right now. ${still} Try again in a minute.`,
    UNSURE:`The website didn’t answer, so it isn’t certain that this was saved. ${still} Try again.`, PARTIAL:`The save stopped partway. ${still} Try again.`,
    INVALID:`${/nothing (was|has been) saved/i.test(ui.off.why)?'':'Not saved. '}${ui.off.why} ${still}`
  }[s] || (n?(n===1?'1 day':n+' days')+' not saved.':'');
  if(!say) return null;
  return {say, also:s==='saved'?ui.off.posted:s?'':posted(), look:s==='saved'?'good':/^[A-Z]/.test(s)?'bad':'', buttons:s==='saving'?'':s==='saved'?link('offClose','Close'):link('offDiscard','Discard')+btn('offSave',s?'Try again':'Save')};
}

const AGAIN='Try again', busyNow='Someone else is saving right now. Try again in a minute.', plainly=(why,then)=>/nothing (was|has)/i.test(why)?why:why+' '+then; // the script's reason, and what it means unless that is in it already
function uploadBar(){
  const p=up.preview, T=p?title():'', s=up.state, left=p?unanswered().length:0, n=p?(p.changes||[]).length:0, no='Not published.', still='Your file is still here.';
  const [say,look,buttons]={
    reading:[p?'Updating the preview…':'Reading your workbook… this can take up to a minute.'], publishing:[`Publishing ${T}… keep this page open.`], undoing:[`Putting ${T} back… keep this page open.`],
    looking:[`Looking at ${T}…`], checking:['The website didn’t answer. Checking what happened… keep this page open.'],
    FILE:[up.why,'bad'], NOT_READ:[up.why+' Nothing has changed.','bad',btn('upRetry',AGAIN)],
    published:[up.same?`The website already had all of ${T}, so nothing had to be saved.`:`${T} published at ${clock(up.at)}. Everyone sees it now.`,'good',link('seeMonth','See '+T.split(' ')[0])+(up.same?'':link('upUndo','Undo'))+link('upClose','Close')],
    undone:[`${T} is back to how it was before. Everyone sees it now.`,'good',link('seeMonth','See '+T.split(' ')[0])+link('upClose','Close')],
    PARTIAL:[`The upload stopped partway, so ${T} may be mixed up on the website. Publish again to finish it, or undo it.`,'bad',link('upUndoNow','Undo')+btn('upPublish','Publish again')],
    NOT_SENT:[`${no} No connection. ${still}`,'bad',btn('upPublish',AGAIN)], BUSY:[`${no} ${busyNow}`,'bad',btn('upPublish',AGAIN)],
    NOT_THERE:[`${no} The website doesn’t have the ${T} from your file. ${still}`,'bad',btn('upPublish',AGAIN)],
    CANNOT_CHECK:['The website can’t be reached, so it isn’t known yet what happened. Check your internet connection.','bad',btn('upCheck','Check again')],
    'undo NOT_SENT':['Not undone. No connection.','bad',btn('upUndoNow',AGAIN)], 'undo BUSY':[`Not undone. ${busyNow}`,'bad',btn('upUndoNow',AGAIN)],
    'undo NOT_THERE':[`Not undone. The website still has the ${T} from your file.`,'bad',btn('upUndoNow',AGAIN)], 'undo PARTIAL':[`The undo stopped partway, so ${T} may be mixed up on the website. Try again.`,'bad',btn('upUndoNow',AGAIN)],
    'undo UNSURE':[`The website didn’t answer, so it isn’t certain that ${T} was put back. Try again.`,'bad',btn('upUndoNow',AGAIN)]
  }[s] || (s.startsWith('undo ')?['Not undone. '+up.why,'bad',link('upClose','Close')]:s && s!=='INVALID'?[plainly(up.why,'Nothing was saved.'),'bad',p?btn('upPublish',AGAIN):'']:[]);
  if(say) return {say, look:look||'', buttons:buttons||''};
  if(!p) return null;
  const why=s==='INVALID'?plainly(up.why,'Nothing was saved.')+' ':'', stop=text=>({say:why+text, look:why?'bad':'', buttons:link('upClose','Close the file')+`<button class="btn" disabled>Publish ${esc(T)}</button>`});
  if((p.problems||[]).length) return stop(`${T} can’t be published until the workbook is fixed.`);
  if(left) return stop(left===1?`Say who ${unanswered()[0].name} is first.`:`Say who ${left} people are first.`);
  if(!p.canPublish) return stop(`${T} can’t be published yet.`);
  if(p.currentCount && !n) return {say:`The website already has all of ${T}.`, look:'', buttons:link('upClose','Close the file')};
  return {say:why+`${T} isn’t published yet: ${p.currentCount?n+(n===1?' change':' changes'):p.newCount+(p.newCount===1?' shift':' shifts')}.`, look:why?'bad':'', buttons:link('upClose','Close the file')+btn('upPublish','Publish '+esc(T))};
}

function namesBar(){
  const s=nm.state, n=nameAnswers(), still=n?' Your answers are still here.':'', undo=nm.review && nm.review.lastChange?'<button class="link only-phone" data-act="nmUndo">Undo</button>':''; // on a computer it is beside the names
  const [say,look,buttons]={
    reading:nm.review?['Looking at the names…']:[], working:['Working out what will change…'], saving:['Saving the names… keep this page open.'], undoing:['Putting the names back… keep this page open.'],
    checking:['The website didn’t answer. Checking what happened… keep this page open.'],
    saved:[`Names saved at ${clock(nm.at)}. Everyone sees them now.`,'good',undo+link('nmClose','Close')],
    undone:['The names are back to how they were.'+(nm.skipped?` ${nm.skipped===1?'1 shift was':nm.skipped+' shifts were'} replaced since then, so ${nm.skipped===1?'it was':'they were'} left alone.`:''),'good',link('nmClose','Close')],
    NOT_READ:[nm.why+' Nothing has changed.'+still,'bad',btn(nm.review?'nmPreview':'nmShow',AGAIN)],
    CHANGED:['The schedule changed while this page was open, so nothing was saved.'+(n?' Your answers are still marked.':''),'bad',n?btn('nmPreview','See what will change'):link('nmClose','Close')],
    NOT_SENT:['Not saved. No connection.'+still,'bad',btn('nmSave',AGAIN)], BUSY:['Not saved. '+busyNow+still,'bad',btn('nmSave',AGAIN)], NOT_THERE:['The names were not saved.'+still,'bad',btn('nmSave',AGAIN)],
    PARTIAL:['The save stopped partway, so a name may be changed in some months and not in others. Undo it first, then you can save again.','bad',btn('nmUndoNow','Undo')],
    CANNOT_CHECK:['The website can’t be reached, so it isn’t known yet what happened. Check your internet connection.','bad',btn('nmCheck','Check again')],
    'undo NOT_SENT':['Not undone. No connection.','bad',btn('nmUndoNow',AGAIN)], 'undo BUSY':['Not undone. '+busyNow,'bad',btn('nmUndoNow',AGAIN)], 'undo NOT_THERE':['Nothing was undone.','bad',btn('nmUndoNow',AGAIN)],
    'undo PARTIAL':['The undo stopped partway, so some names may be back and others not. Try again.','bad',btn('nmUndoNow',AGAIN)]
  }[s] || (s.startsWith('undo ')?['Not undone. '+nm.why,'bad',link('nmClose','Close')]:s && s!=='asking'?[plainly(nm.why,'Nothing was saved.')+still,'bad',link('nmClose','Close')]:[]);
  if(say) return {say, look:look||'', buttons:buttons||''};
  return n?{say:(n===1?'1 answer':n+' answers')+' not saved', look:'', buttons:link('nmDiscard','Discard')+btn('nmPreview','See what will change')}:null;
}
