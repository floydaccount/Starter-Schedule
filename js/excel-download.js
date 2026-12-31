// Matrix View: Download Excel.
import { MDAYS } from './dates.js';
import { state } from './state.js';

export function downloadExcel(){
  var month = document.getElementById('req-view-month').value;
  if(!month){ alert('Select a month first.'); return; }
  if(typeof XLSX === 'undefined'){ alert('Excel library loading... please try again in a moment.'); return; }

  var requests = state.currentReqData;
  var monthIdx = Object.keys(MDAYS).indexOf(month);
  var totalDays = MDAYS[month] || 30;
  var dh = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  var SLOTS = ['L:E','L:L','H:E','H:L'];
  var SLOT_LABELS = ['Links Early','Links Late','Harbor Early','Harbor Late'];
  var codeMap = {'Links:Early':'L:E','Links:Late':'L:L','Harbor:Early':'H:E','Harbor:Late':'H:L'};

  // ── Helper: column number to letter ──
  function colLetter(n){
    var s='',t;
    while(n>0){t=(n-1)%26;s=String.fromCharCode(65+t)+s;n=(n-t-1)/26|0;}
    return s;
  }

  // ── Alternating colors ──
  var STARTER_HDR  = ['2D6A2D','1A4A8A'];
  var STARTER_SUB  = ['4A8A4A','2D6AA0'];
  var STARTER_FILL = ['EBF3EB','E0ECF8'];
  var WEEKEND_FILL = ['D4E8D4','D0E0F0'];
  var HDR_DARK = '1A3A1A';
  var HDR_GOLD = 'E8D8A0';

  function hdr(fg,bold,sz){ return {font:{color:{rgb:fg},bold:bold||false,sz:sz||9}}; }
  function fill(fg){ return {fill:{fgColor:{rgb:fg}}}; }
  function border(thick_right){
    var t={style:'thin',color:{rgb:'B0B0B0'}};
    var r=thick_right?{style:'medium',color:{rgb:'666666'}}:t;
    return {border:{left:t,right:r,top:t,bottom:t}};
  }
  function cell(v, styles){
    var c = {v:v, t:'s'};
    var s = {};
    styles.forEach(function(st){ for(var k in st) s[k]=st[k]; });
    c.s = s;
    return c;
  }

  var wb = XLSX.utils.book_new();

  // ── LEGEND SHEET ──
  var legendData = [
    ['WILD DUNES STARTER SCHEDULE - MASTER SCHEDULE VIEW'],
    ['Month: '+month+' '+state.year],
    [''],
    ['All data cells are TEXT format — shift times like 7-3 will NOT convert to dates'],
    ['R = Requested off   ? = No response   blank = Available not yet assigned'],
    [''],
    ['TO ASSIGN: Type shift time in the correct column for that starter'],
    ['L:E = Links Early   L:L = Links Late   H:E = Harbor Early   H:L = Harbor Late'],
    ['Example: type 7-3 in Floyd L:E column = Floyd assigned Links Early 7am-3pm'],
    [''],
    ['Starters alternate green/blue shading for easy visual separation'],
    ['Daily Summary tab updates automatically as you enter data'],
    [''],
    ['WARNING: UPLOADING THIS FILE REPLACES ALL EXISTING DATA FOR '+month.toUpperCase()+' '+state.year],
    ['THIS ACTION CANNOT BE UNDONE. VERIFY DATA BEFORE UPLOADING.'],
  ];
  var wsLegend = XLSX.utils.aoa_to_sheet(legendData);
  wsLegend['!cols'] = [{wch:85}];
  XLSX.utils.book_append_sheet(wb, wsLegend, 'LEGEND - READ FIRST');

  // ── SCHEDULE SHEET ──
  var wsData = [];

  // Row 1: starter names
  var r1 = [{v:'Day',t:'s',s:{fill:{fgColor:{rgb:HDR_DARK}},font:{color:{rgb:HDR_GOLD},bold:true,sz:9},alignment:{horizontal:'center'}}}];
  state.allNames.forEach(function(n,i){
    var color = STARTER_HDR[i%2];
    r1.push({v:n,t:'s',s:{fill:{fgColor:{rgb:color}},font:{color:{rgb:'FFFFFF'},bold:true,sz:9},alignment:{horizontal:'center'}}});
    r1.push({v:'',t:'s',s:{fill:{fgColor:{rgb:color}}}}); 
    r1.push({v:'',t:'s',s:{fill:{fgColor:{rgb:color}}}});
    r1.push({v:'',t:'s',s:{fill:{fgColor:{rgb:color}}}});
  });
  wsData.push(r1);

  // Row 2: slot sub-headers
  var r2 = [{v:'',t:'s',s:{fill:{fgColor:{rgb:HDR_DARK}}}}];
  state.allNames.forEach(function(n,i){
    var color = STARTER_SUB[i%2];
    SLOTS.forEach(function(s,j){
      var isLast = j===3;
      r2.push({v:s,t:'s',s:{
        fill:{fgColor:{rgb:color}},
        font:{color:{rgb:'FFFFFF'},bold:true,sz:8},
        alignment:{horizontal:'center'},
        border:{left:{style:'thin',color:{rgb:'B0B0B0'}},
                right:isLast?{style:'medium',color:{rgb:'333333'}}:{style:'thin',color:{rgb:'B0B0B0'}},
                top:{style:'thin',color:{rgb:'B0B0B0'}},
                bottom:{style:'thin',color:{rgb:'B0B0B0'}}}
      }});
    });
  });
  wsData.push(r2);

  // Data rows
  for(var d=1;d<=totalDays;d++){
    var dt = new Date(state.year, monthIdx, d);
    var dayName = dh[dt.getDay()];
    var isWknd = dt.getDay()===0||dt.getDay()===6;
    var dateStr = month.substring(0,3)+' '+d;
    var row = [{v:d+' '+dayName,t:'s',s:{
      fill:{fgColor:{rgb:isWknd?'E8E0D0':'F4F1EA'}},
      font:{bold:true,sz:9},alignment:{horizontal:'center'},
      border:{left:{style:'thin',color:{rgb:'B0B0B0'}},right:{style:'thin',color:{rgb:'B0B0B0'}},
              top:{style:'thin',color:{rgb:'B0B0B0'}},bottom:{style:'thin',color:{rgb:'B0B0B0'}}}
    }}];

    state.allNames.forEach(function(n,i){
      var fc = isWknd ? WEEKEND_FILL[i%2] : STARTER_FILL[i%2];
      // Find assignments for this starter today
      var slotShifts={'L:E':'','L:L':'','H:E':'','H:L':''};
      var courses=['Links','Harbor'],slots2=['Early','Late'];
      for(var ci=0;ci<2;ci++)for(var si=0;si<2;si++){
        var k=month+'|'+dateStr+'|'+courses[ci]+'|'+slots2[si];
        if(state.schedAssignments[k]&&state.schedAssignments[k].name===n){
          slotShifts[codeMap[courses[ci]+':'+slots2[si]]]=state.schedAssignments[k].shift||'assigned';
        }
      }
      // Check if requested off
      var isOff = requests[n]&&requests[n].indexOf(d)>=0;
      SLOTS.forEach(function(s,j){
        var isLast=j===3;
        var val = isOff?'R':(slotShifts[s]||'');
        row.push({v:val,t:'s',s:{
          fill:{fgColor:{rgb:fc}},
          alignment:{horizontal:'center'},
          numFmt:'@',
          border:{left:{style:'thin',color:{rgb:'B0B0B0'}},
                  right:isLast?{style:'medium',color:{rgb:'333333'}}:{style:'thin',color:{rgb:'B0B0B0'}},
                  top:{style:'thin',color:{rgb:'B0B0B0'}},
                  bottom:{style:'thin',color:{rgb:'B0B0B0'}}}
        }});
      });
    });
    wsData.push(row);
  }

  // Totals row
  var rTot = [{v:'TOTAL DAYS OFF',t:'s',s:{fill:{fgColor:{rgb:HDR_DARK}},font:{color:{rgb:HDR_GOLD},bold:true,sz:9}}}];
  state.allNames.forEach(function(n,i){
    var color=STARTER_HDR[i%2];
    var days=requests[n]?requests[n].length:'';
    rTot.push({v:days===''?'':days,t:days===''?'s':'n',s:{fill:{fgColor:{rgb:color}},font:{color:{rgb:'E8D8A0'},bold:true,sz:9},alignment:{horizontal:'center'}}});
    rTot.push({v:'',t:'s',s:{fill:{fgColor:{rgb:color}}}});
    rTot.push({v:'',t:'s',s:{fill:{fgColor:{rgb:color}}}});
    rTot.push({v:'',t:'s',s:{fill:{fgColor:{rgb:color}}}});
  });
  wsData.push(rTot);

  var wsSched = XLSX.utils.aoa_to_sheet(wsData);

  // Merge starter name cells in row 1
  if(!wsSched['!merges']) wsSched['!merges'] = [];
  state.allNames.forEach(function(n,i){
    var startCol = i*4+1; // 0-indexed
    wsSched['!merges'].push({s:{r:0,c:startCol},e:{r:0,c:startCol+3}});
  });

  // Column widths
  var cols = [{wch:9}];
  state.allNames.forEach(function(){ for(var j=0;j<4;j++) cols.push({wch:6}); });
  wsSched['!cols'] = cols;

  // Freeze row 1,2 and col A
  wsSched['!freeze'] = {xSplit:1,ySplit:2};

  XLSX.utils.book_append_sheet(wb, wsSched, month+' Schedule');

  // ── DAILY SUMMARY SHEET ──
  var wsSumData = [];
  var sumHdr = [{v:'Day',t:'s',s:{fill:{fgColor:{rgb:HDR_DARK}},font:{color:{rgb:HDR_GOLD},bold:true,sz:9},alignment:{horizontal:'center'}}}];
  SLOT_LABELS.forEach(function(lbl){
    sumHdr.push({v:lbl,t:'s',s:{fill:{fgColor:{rgb:HDR_DARK}},font:{color:{rgb:HDR_GOLD},bold:true,sz:9},alignment:{horizontal:'center'}}});
  });
  wsSumData.push(sumHdr);

  // For summary, pull actual assigned data
  for(var d=1;d<=totalDays;d++){
    var dt = new Date(state.year, monthIdx, d);
    var dayName = dh[dt.getDay()];
    var isWknd = dt.getDay()===0||dt.getDay()===6;
    var dateStr = month.substring(0,3)+' '+d;
    var fc = isWknd?'E8E0D0':'FFFFFF';
    var dayFc = isWknd?'E8E0D0':'F4F1EA';

    var sumRow = [{v:d+' '+dayName,t:'s',s:{fill:{fgColor:{rgb:dayFc}},font:{bold:true,sz:9},alignment:{horizontal:'center'},border:{left:{style:'thin',color:{rgb:'B0B0B0'}},right:{style:'thin',color:{rgb:'B0B0B0'}},top:{style:'thin',color:{rgb:'B0B0B0'}},bottom:{style:'thin',color:{rgb:'B0B0B0'}}}}}];

    SLOTS.forEach(function(code){
      var parts = code.split(':');
      var course = parts[0]==='L'?'Links':'Harbor';
      var slot = parts[1]==='E'?'Early':'Late';
      var key = month+'|'+dateStr+'|'+course+'|'+slot;
      var asgn = state.schedAssignments[key];
      var val = asgn&&asgn.name ? asgn.name+(asgn.shift?' '+asgn.shift:'') : '';
      sumRow.push({v:val,t:'s',s:{fill:{fgColor:{rgb:fc}},alignment:{horizontal:'left',vertical:'center'},border:{left:{style:'thin',color:{rgb:'B0B0B0'}},right:{style:'thin',color:{rgb:'B0B0B0'}},top:{style:'thin',color:{rgb:'B0B0B0'}},bottom:{style:'thin',color:{rgb:'B0B0B0'}}}}});
    });
    wsSumData.push(sumRow);
  }

  var wsSum = XLSX.utils.aoa_to_sheet(wsSumData);
  wsSum['!cols'] = [{wch:10},{wch:25},{wch:25},{wch:25},{wch:25}];
  wsSum['!freeze'] = {xSplit:1,ySplit:1};
  XLSX.utils.book_append_sheet(wb, wsSum, 'Daily Summary');

  XLSX.writeFile(wb, 'WildDunes_MasterSchedule_'+month+'_'+state.year+'.xlsx');
}
