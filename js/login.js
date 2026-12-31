// Logging in, and filling the page once someone has.
import { selectPerson } from './person.js';
import { RAW_DATA } from './schedule-2026.js';
import { renderSearch } from './search.js';
import { loadRoster } from './starters.js';
import { state } from './state.js';
import { initYearSelect } from './year.js';

var SPW='wilddunes',APW='schedule';

export function doLogin(){
  var pw=document.getElementById('pw').value;
  if(pw===APW){
    state.role='admin';
    document.getElementById('login-screen').style.display='none';
    // Hours loads when user selects from dropdown
    document.getElementById('tab-requests').style.display='inline-block';
    document.getElementById('tab-scheduler').style.display='inline-block';
    initApp();
  } else if(pw===SPW){
    state.role='starter';
    document.getElementById('login-screen').style.display='none';
    document.getElementById('tab-requests').style.display='inline-block';
    initApp();
  } else {
    document.getElementById('login-error').textContent='Incorrect password. Try again.';
    document.getElementById('pw').value='';
  }
}

function initApp(){
  var seen={},names=[];
  for(var i=0;i<RAW_DATA.length;i++){if(!seen[RAW_DATA[i].name]){seen[RAW_DATA[i].name]=true;names.push(RAW_DATA[i].name);}}
  // Add starters not in RAW_DATA (new starters or July+ only starters)
  var extraNames=['Andrew L','Geno','Greg','John F','Nick'];
  extraNames.forEach(function(n){ if(!seen[n]){seen[n]=true;names.push(n);} });
  state.allNames=names.sort();
  initYearSelect();
  var ss=document.getElementById('search-input'),ps=document.getElementById('person-select'),rs=document.getElementById('req-name');
  for(var i=0;i<state.allNames.length;i++){
    var n=state.allNames[i];
    ss.innerHTML+='<option value="'+n+'">'+n+'</option>';
    ps.innerHTML+='<option value="'+n+'">'+n+'</option>';
    rs.innerHTML+='<option value="'+n+'">'+n+'</option>';
  }
  document.getElementById('search-input').onchange=renderSearch;
  document.getElementById('course-filter').onchange=renderSearch;

  // Populate hours-starter dropdown
  var hoursStarter = document.getElementById('hours-starter');
  if(hoursStarter){
    for(var i=0;i<state.allNames.length;i++){
      var opt = document.createElement('option');
      opt.value = state.allNames[i]; opt.textContent = state.allNames[i];
      hoursStarter.appendChild(opt);
    }
  }

  document.getElementById('person-select').onchange=function(){selectPerson(this.value);};

  document.getElementById('month-filter').onchange=renderSearch;

  // Auto-select current month after a short delay so DOM is fully settled
  var monthNames=['January','February','March','April','May','June','July','August','September','October','November','December'];
  var currentMonthName=monthNames[new Date().getMonth()];
  setTimeout(function(){
    var mf=document.getElementById('month-filter');
    for(var i=0;i<mf.options.length;i++){
      if(mf.options[i].value===currentMonthName){mf.selectedIndex=i;break;}
    }
    renderSearch();
  }, 100);
  loadRoster();
}
