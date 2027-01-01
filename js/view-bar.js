// The bar at the bottom: what isn't saved yet, how a save went, and the buttons for it. One for the schedule and one for days off.
import { changes, canUndo, copy } from './edit.js';
import { esc } from './escape.js';
import { offCount } from './off.js';
import { clock, ui } from './ui.js';

const link=(act,text)=>`<button class="link" data-act="${act}">${text}</button>`, btn=(act,text)=>`<button class="btn" data-act="${act}">${text}</button>`, throwAway='Discard<span class="only-wide"> changes</span>';

// {say, look: '', 'good' or 'bad', buttons}. What belongs to the screen someone is on comes first. The other one shows when that has nothing to say
export function bar(){ const s=scheduleBar(), o=offBar(); return (ui.tab==='off'?o||s:s||o) || {say:''}; }

function scheduleBar(){
  const n=changes(), m=copy.month, still=n===1?'Your change is still here.':`Your ${n} changes are still here.`, was=ui.savedMonth;
  const say={
    saving:`Saving ${m}… keep this page open.`, saved:`${was} saved at ${clock(ui.savedAt)}. Everyone sees it now.`,
    NOT_SENT:`Not saved. No connection. ${still}`, UNSURE:`The website didn’t answer, so it isn’t certain that ${m} was saved. ${still} Try again, or undo it.`,
    BUSY:`Not saved. Someone else is saving right now. ${still} Try again in a minute.`, CHANGED:`Not saved. ${m} was changed after you opened it. ${still}`,
    INVALID:`${/nothing (was|has been) saved/i.test(ui.why)?'':'Not saved. '}${ui.why} ${still}`, PARTIAL:`The save stopped partway, so ${m} may be mixed up on the website. ${still} Try again, or undo it.`,
    'undo saving':`Putting ${was} back… keep this page open.`, 'undo saved':`${was} is back to how it was before that save. Everyone sees it now.${n?' '+still:''}`,
    'undo NOT_SENT':'Not undone. No connection.', 'undo UNSURE':`The website didn’t answer, so it isn’t certain that ${was} was put back. Try again.`,
    'undo BUSY':'Not undone. Someone else is saving right now. Try again in a minute.', 'undo CHANGED':`Not undone. ${was} was changed by someone else after that save.`,
    'undo NO_BACKUP':`Not undone. ${was} was uploaded after that save.`, 'undo PARTIAL':`The undo stopped partway, so ${was} may be mixed up on the website. Try again.`
  }[ui.save] || (n?`${n===1?'1 change':n+' changes'} in ${m} not saved`:'');
  if(!say) return null;
  const undoing=ui.save.startsWith('undo '), failed=/^(undo )?[A-Z]/.test(ui.save), good=/saved$/.test(ui.save);
  return {say, look:good?'good':failed?'bad':'', buttons:/saving$/.test(ui.save)?''
    :good || undoing?(canUndo()?good?link('undoSave','Undo'):btn('undoNow','Try again'):'')+link('closeBar','Close')
    :ui.save==='CHANGED'?link('discard',throwAway)+btn('moveToNew','Put my changes on the new '+esc(m))
    :link('seeChanges','See changes')+(canUndo() && /PARTIAL|UNSURE/.test(ui.save)?link('undoNow','Undo'):link('discard',throwAway))+btn('save',failed?'Try again':'Save')};
}

function offBar(){
  const n=offCount(), s=ui.off.save, still=n===1?'The day is still marked here.':'The days are still marked here.';
  const say={
    saving:'Saving… keep this page open.', saved:`Saved at ${clock(ui.off.at)}.${ui.role==='admin'?'':' The scheduler sees it now.'}`,
    NOT_SENT:`Not saved. No connection. ${still}`, BUSY:`Not saved. Someone else is saving right now. ${still} Try again in a minute.`,
    UNSURE:`The website didn’t answer, so it isn’t certain that this was saved. ${still} Try again.`, PARTIAL:`The save stopped partway. ${still} Try again.`,
    INVALID:`${/nothing (was|has been) saved/i.test(ui.off.why)?'':'Not saved. '}${ui.off.why} ${still}`
  }[s] || (n?(n===1?'1 day':n+' days')+' not saved':'');
  if(!say) return null;
  return {say, look:s==='saved'?'good':/^[A-Z]/.test(s)?'bad':'', buttons:s==='saving'?'':s==='saved'?link('offClose','Close'):link('offDiscard','Discard')+btn('offSave',s?'Try again':'Save')};
}
