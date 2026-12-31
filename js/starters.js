// Starter names that come from the Google Sheet.
import { apiRead } from './backend.js';
import { state } from './state.js';

// Adds starters the Google Sheet knows about to the built-in names. If this fails, the built-in names still work.
export function loadRoster(){
  apiRead({action:'getRoster'}).then(function(data){
    if(!data || data.status!=='success' || !Array.isArray(data.starters)) return;
    data.starters.forEach(function(n){
      // Other parts of this page put names straight into HTML, so skip anything that could be markup
      if(typeof n!=='string' || !n.trim() || /[<>"|]/.test(n) || state.allNames.indexOf(n)>=0) return;
      state.allNames.push(n);
      ['search-input','person-select','req-name','hours-starter'].forEach(function(id){
        var sel=document.getElementById(id), before=null;
        for(var i=0;i<sel.options.length && !before;i++){
          var v=sel.options[i].value;
          if(v && v!=='All' && v>n) before=sel.options[i];
        }
        var opt=document.createElement('option');
        opt.value=n; opt.textContent=n;
        sel.insertBefore(opt,before);
      });
    });
    state.allNames.sort();
  }).catch(function(){});
}
