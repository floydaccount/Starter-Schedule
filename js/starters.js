// The starter names in the page's lists. They all come from the Google Sheet.
import { apiRead } from './backend.js';
import { state } from './state.js';

// "renamed" (a Map of old to new names) moves a list that has an old name chosen to the new one. Returns the lists whose choice changed.
function fillNames(names,renamed){
  state.allNames=Array.from(new Set(names)).sort();
  return ['search-input','person-select','req-name','hours-starter'].map(function(id){ return document.getElementById(id); }).filter(function(sel){
    var was=sel.value;
    sel.querySelectorAll('option[data-starter]').forEach(function(o){ o.remove(); });
    state.allNames.forEach(function(n){
      var opt=document.createElement('option');
      opt.value=n; opt.textContent=n; opt.setAttribute('data-starter','');
      sel.appendChild(opt);
    });
    sel.value=(renamed && renamed.get(was)) || was;
    if(sel.selectedIndex<0) sel.selectedIndex=0;
    return sel.value!==was;
  });
}

// The line above the tabs: '' takes it away
function tell(text,canRetry){
  document.getElementById('names-status').style.display=text?'flex':'none';
  document.getElementById('names-status-text').textContent=text;
  document.getElementById('names-retry').style.display=canRetry?'':'none';
}

// Resolves to whether the names could be read. If not, the lists stay as they are and the page offers to try again.
export function loadRoster(renamed){
  var slow=setTimeout(function(){ if(!state.allNames.length) tell('Loading the starter names…',false); },2500);
  return apiRead({action:'getRoster'}).then(function(data){
    if(!data || data.status!=='success' || !data.starters.length) throw new Error('no names');
    // Other parts of this page put names straight into HTML, so skip anything that could be markup
    var changed=fillNames(data.starters.filter(function(n){ return typeof n==='string' && n.trim() && !/[<>"|]/.test(n); }),renamed);
    clearTimeout(slow); tell('');
    if(!renamed) changed.forEach(function(sel){ sel.dispatchEvent(new Event('change')); });
    return true;
  }).catch(function(){
    clearTimeout(slow);
    tell('The list of starter names could not be loaded.',true);
    return false;
  });
}
