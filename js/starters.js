// The starter names in the page's lists.
import { apiRead } from './backend.js';
import { RAW_DATA } from './schedule-2026.js';
import { state } from './state.js';

// Fills every list with the starters in the Sheet, plus the names in the months that are built into the page.
// "renamed" (a Map of old to new names) moves a list that has an old name chosen to the new one. Returns the lists whose choice changed.
export function fillNames(names,renamed){
  state.allNames=Array.from(new Set(RAW_DATA.map(function(e){ return e.name; }).concat(names))).sort();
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

// Resolves to whether the Sheet's names could be read. If not, the lists stay as they are.
export function loadRoster(renamed){
  return apiRead({action:'getRoster'}).then(function(data){
    if(!data || data.status!=='success' || !Array.isArray(data.starters)) return false;
    // Other parts of this page put names straight into HTML, so skip anything that could be markup
    var changed=fillNames(data.starters.filter(function(n){ return typeof n==='string' && n.trim() && !/[<>"|]/.test(n); }),renamed);
    if(!renamed) changed.forEach(function(sel){ sel.dispatchEvent(new Event('change')); });
    return true;
  }).catch(function(){ return false; });
}
