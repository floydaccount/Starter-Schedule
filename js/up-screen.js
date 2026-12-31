// The screen that Upload Schedule and Clean Up Names share: the password box, messages, the strip at the bottom,
// requests that need the password, and looking again after a dropped connection.
// Everything the script sends is put on the page as text, never as HTML.
import { BACKEND_URL } from './config.js';
import { loadScheduler } from './scheduler.js';
import { state } from './state.js';

var UP_TIMEOUT=150000;
// After a dropped connection the script may still be saving, so look again for about a minute before saying it did not
export var UP_CHECK_WAITS=[2000,6000,12000,18000,22000], UP_CHECK_NOW=[0,3000];

// With these codes the script stopped before saving anything
export var UP_NOT_SAVED=['BAD_PASSWORD','TOO_MANY_TRIES','NOT_CONFIGURED','BAD_FILE','INVALID','BUSY','NO_BACKUP','CHANGED'];

var shown=null; // which of the two is on the screen

export function upEl(tag,cls,text){
  var el=document.createElement(tag);
  if(cls) el.className=cls;
  if(text!==undefined) el.textContent=text;
  return el;
}

export function upById(id){ return document.getElementById(id); }

export function upCount(n,word){ return n+' '+word+(n===1?'':'s'); }

// ---- What each of the two keeps track of ----
// "own" adds its title, the button under the password (show, hint), and two functions:
// submit() for that button or the Enter key, and draw(), which returns
// {choosing: still at the first step, show: whether its button is needed, parts: the cards, main: {text, button, press, ready} or null}.
// "reload" is a promise once the Scheduler's month has changed. The Scheduler loads it again when the screen closes.
export function upNewScreen(own){
  return Object.assign({busy:false, saving:false, message:'', kind:'', unsure:null, askPassword:false, reload:null, focusId:''},own);
}

export function upOpen(s){
  shown=s;
  upById('up-title').textContent=s.title;
  upById('up-show').textContent=s.show;
  upById('up-hint').textContent=s.hint;
  upById('upload-overlay').style.display='block';
  upRender(s);
}

export function upClose(){
  var ready=shown.reload;
  shown.reload=null;
  upById('upload-overlay').style.display='none';
  if(ready) ready.then(function(){ if(!state.schedLoad) loadScheduler(); });
}

export function upSubmit(){ if(!shown.busy) shown.submit(); }

export function upStart(s,text,saving){
  s.busy=true; s.saving=!!saving; s.kind='info'; s.message=text;
  upRender(s);
}

export function upStop(s,kind,text){
  s.busy=false; s.saving=false; s.kind=kind; s.message=text;
  upRender(s);
}

// The script's reason in plain words, then what it means for the website unless the reason already says so
export function upReason(data,outcome){
  var text=(data.code && data.message) ? data.message : 'Something went wrong on the website. Please try again, and ask for help if it keeps happening.';
  return /nothing (was|has been|on the website)/i.test(text) ? text : text+' '+outcome;
}

export function upRefused(s,data,outcome){
  var text=upReason(data,outcome), badPassword=data.code==='BAD_PASSWORD', pw=upById('up-password');
  if(badPassword){ pw.value=''; s.askPassword=true; }
  upStop(s,'error',text);
  if(badPassword) pw.focus();
}

export function upNoPassword(s,button){
  if(upById('up-password').value) return false;
  s.askPassword=true;
  upStop(s,'error','Type the upload password, then press '+button+'.');
  upById('up-password').focus();
  return true;
}

// ---- Talking to the script ----

// The password goes only in the body of the request, never in the address
export function upPost(body){
  var stop=new AbortController(), timer=setTimeout(function(){ stop.abort(); }, UP_TIMEOUT);
  body.password=upById('up-password').value;
  return fetch(BACKEND_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(body),signal:stop.signal})
    .then(function(r){ return r.json(); })
    .then(function(data){
      clearTimeout(timer);
      if(!data || !data.status) throw new Error('unexpected reply');
      return data;
    },function(err){ clearTimeout(timer); throw err; });
}

// ---- After a dropped connection: look at the website before saying what happened ----

// Calls look() until "settled" is happy with what it found or the waits run out. Rejects if the last look could not reach the website.
export function upLookUntil(look,settled,waits){
  function next(i){
    return new Promise(function(go){ setTimeout(go,waits[i]); }).then(look).then(function(r){
      return settled(r) || i===waits.length-1 ? r : next(i+1);
    },function(err){
      if(i===waits.length-1) throw err;
      return next(i+1);
    });
  }
  return next(0);
}

export function upStopSure(s,text){ s.unsure=null; upStop(s,'error',text); }

export function upUnsure(s,why,what,check){
  s.unsure=function(){ check(why,UP_CHECK_NOW); };
  upStop(s,'error',why+' The website cannot be reached right now, so it is not known yet whether '+what+'. Check your internet connection, then press Check Again.');
}

// ---- Drawing the screen ----
export function upRender(s){
  if(shown!==s) return; // it is drawn when it is opened again
  var results=upById('up-results'), focused=document.activeElement;
  if(focused && results.contains(focused)) s.focusId=focused.id;

  var view=s.draw(), main=s.unsure?{text:'', button:'Check Again', press:s.unsure, ready:true}:view.main;
  upById('up-form').style.display=view.choosing || s.askPassword?'block':'none';
  upById('up-show-row').style.display=view.choosing?'':'none';
  upById('up-show').style.display=view.show?'':'none';
  results.textContent='';
  view.parts.forEach(function(el){ if(el) results.appendChild(el); });

  // The strip at the bottom: what is going on, what the main button will do, and the button
  var msg=upById('up-message'), btn=upById('up-publish');
  msg.className='up-'+s.kind;
  msg.textContent=s.message;
  upById('up-sentence').textContent=s.busy || !main?'':main.text;
  btn.style.display=main?'':'none';
  if(main){ btn.textContent=main.button; btn.onclick=main.press; }
  upById('up-bar').style.display=s.message || main?'block':'none';

  upById('upload-overlay').querySelectorAll('button,select,input').forEach(function(c){ c.disabled=s.busy; });
  btn.disabled=s.busy || !main || !main.ready;
  upById('up-back').disabled=s.saving;
  if(!s.busy && s.focusId){
    var again=upById(s.focusId); s.focusId='';
    if(again) again.focus({preventScroll:true});
  }
}
