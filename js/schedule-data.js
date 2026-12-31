// Reading shifts from the Google Sheet: one month, or a whole year in one request.
import { apiRead } from './backend.js';
import { state } from './state.js';

var MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
var DAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
var KEEP=60000; // use what was read again for a minute, so changing a filter is quick but old shifts don't stay on screen

// Resolves to rows for the tables, in date order: {date, day, month, course, name, shift}. "month" can be "All" for the whole chosen year.
export function readSchedule(month){
  var year=state.year, all=state.schedulesRead, key=month+'|'+year, read=all[key];
  if(read && Date.now()-read.at<KEEP) return read.rows;
  read=all[key]={at:Date.now(), rows:readRows(month,year)};
  read.rows.catch(function(){ if(all[key]===read) delete all[key]; });
  return read.rows;
}

function readRows(month,year){
  return apiRead(month==='All'?{action:'getYear', year:year}:{action:'getSchedule', month:month, year:year}).then(function(data){
    if(!data || data.status!=='success') throw new Error('the schedule could not be read');
    return data.entries.map(function(e){
      var at=MONTHS.indexOf(e.month), day=parseInt(e.date.split(' ')[1],10);
      return {date:e.date, day:DAYS[new Date(year,at,day).getDay()], month:e.month, course:e.course, name:e.name, shift:String(e.shift||''), at:at*100+day};
    }).sort(function(a,b){ return a.at-b.at; });
  });
}
