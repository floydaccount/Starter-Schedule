// Scheduler tab: Day List.
import { DNAMES, MDAYS } from './dates.js';
import { esc } from './escape.js';
import { state } from './state.js';

// The dropdowns and shift boxes here only show the month: changing one has never had any effect.
// Their old onchange code was cut short by its own quote marks, so the browser could not run it.
export function renderSchedUI(month){
  var container=document.getElementById('sched-list-view'),totalDays=MDAYS[month]||30,monthIdx=Object.keys(MDAYS).indexOf(month),html='',filled=0,total=0;
  var courses=['Links','Harbor'],slots=['Early','Late'];
  for(var d=1;d<=totalDays;d++){
    var dt=new Date(state.year,monthIdx,d),dayName=DNAMES[dt.getDay()],dateStr=month.substring(0,3)+' '+d;
    var offToday=[];
    for(var n in state.schedRequests){if(state.schedRequests[n]&&state.schedRequests[n].indexOf(d)>=0)offToday.push(n);}
    var avail=state.allNames.filter(function(n){return offToday.indexOf(n)<0;});
    var dayFilled=0;
    for(var ci=0;ci<2;ci++)for(var si=0;si<2;si++){total++;var k=month+'|'+dateStr+'|'+courses[ci]+'|'+slots[si];if(state.schedAssignments[k]&&state.schedAssignments[k].name)dayFilled++;}
    filled+=dayFilled;var allF=dayFilled===4;
    html+='<div class="sched-day"><div class="sched-day-header '+(allF?'all-filled':offToday.length>0?'has-requests':'')+'">'
      +'<span style="font-weight:bold">'+dayName+' '+dateStr+'</span>'
      +'<span style="font-size:12px;opacity:0.85">'+(allF?'All filled':dayFilled+'/4 filled')+(offToday.length>0?' - '+offToday.length+' unavailable':'')+' </span></div>'
      +'<div class="sched-day-body">';
    for(var ci=0;ci<2;ci++){
      var course=courses[ci];
      html+='<div class="sched-course"><h4 class="'+course.toLowerCase()+'">'+course+' Course</h4>';
      if(offToday.length>0)html+='<div class="unavail-list">Unavailable: '+esc(offToday.join(', '))+'</div>';
      for(var si=0;si<2;si++){
        var slot=slots[si],key=month+'|'+dateStr+'|'+course+'|'+slot,asgn=state.schedAssignments[key]||{name:'',shift:''};
        var aToday=[];
        for(var ci2=0;ci2<2;ci2++)for(var si2=0;si2<2;si2++){var k2=month+'|'+dateStr+'|'+courses[ci2]+'|'+slots[si2];if(!(courses[ci2]===course&&slots[si2]===slot)&&state.schedAssignments[k2]&&state.schedAssignments[k2].name)aToday.push(state.schedAssignments[k2].name);}
        var sAvail=avail.filter(function(n){return aToday.indexOf(n)<0||n===asgn.name;});
        html+='<div style="display:flex;gap:6px;align-items:center;margin-bottom:6px;">'
          +'<span style="font-size:11px;color:#888;min-width:32px">'+slot+':</span>'
          +'<select style="flex:1;padding:4px 6px;border-radius:6px;border:1px solid #c8b87a;font-size:12px;font-family:Georgia,serif;">'
          +'<option value="">-- Assign --</option>';
        for(var ni=0;ni<sAvail.length;ni++)html+='<option value="'+esc(sAvail[ni])+'"'+(sAvail[ni]===asgn.name?' selected':'')+'>'+esc(sAvail[ni])+'</option>';
        html+='</select>'
          +'<input type="text" placeholder="e.g. 7-3" value="'+esc(asgn.shift)+'" '
          +'style="width:76px;padding:4px 6px;border-radius:6px;border:1px solid #c8b87a;font-size:12px;font-family:Georgia,serif;"></div>';
      }
      html+='</div>';
    }
    html+='</div></div>';
  }
  container.innerHTML='<div style="background:#e8f5ed;border-radius:10px;padding:12px 18px;margin-bottom:16px;font-size:14px;color:#1a6b3a;"><strong>'+month+' Progress:</strong> '+filled+' of '+total+' slots filled</div>'+html;
}
