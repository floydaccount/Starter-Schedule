// Logging in, and filling the page once someone has.
import { selectPerson } from './person.js';
import { renderSearch } from './search.js';
import { fillNames, loadRoster } from './starters.js';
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
  // Until the Sheet answers: starters who are not in the built-in months
  fillNames(['Andrew L','Geno','Greg','John F','Nick']);
  initYearSelect();
  document.getElementById('search-input').onchange=renderSearch;
  document.getElementById('course-filter').onchange=renderSearch;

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
