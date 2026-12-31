// The shift table and hour totals used by the Schedule and By Person tabs.
import { esc } from './escape.js';

export function shiftHours(shift){
  if(!shift) return 0;
  shift = shift.replace(/[^0-9:\-]/g,'').trim();
  var parts = shift.split('-');
  if(parts.length < 2) return 0;
  function toMins(t){
    t = t.replace(':','.');
    var h = parseFloat(t);
    if(isNaN(h)) return 0;
    var hr = Math.floor(h);
    var mn = Math.round((h - hr) * 100);
    return hr * 60 + mn;
  }
  var start = toMins(parts[0]);
  var end = toMins(parts[1]);
  if(end < start) end += 12 * 60;
  var hrs = (end - start) / 60;
  return hrs > 0 && hrs < 16 ? Math.round(hrs) : 0;
}

// shiftHours defined above
function badge(c){return '<span class="badge badge-'+esc(c.toLowerCase())+'">'+esc(c)+'</span>';}

export function buildTable(rows,showName){
  var cols=showName?['Date','Day','Name','Course','Shift','Hours']:['Date','Day','Course','Shift','Hours'];
  var h='<div class="table-wrap"><table><thead><tr>';
  for(var i=0;i<cols.length;i++)h+='<th>'+cols[i]+'</th>';
  h+='</tr></thead><tbody>';
  for(var i=0;i<rows.length;i++){
    var e=rows[i],hrs=shiftHours(e.shift);
    h+='<tr class="'+(i%2===0?'even':'odd')+'">';
    h+='<td style="font-weight:bold">'+esc(e.date)+'</td><td style="color:#444">'+e.day+'</td>';
    if(showName)h+='<td style="font-weight:bold">'+esc(e.name)+'</td>';
    h+='<td>'+badge(e.course)+'</td><td style="color:#444">'+esc(e.shift)+'</td><td style="color:#444">'+hrs+'h</td></tr>';
  }
  return h+'</tbody></table></div>';
}

export function buildTotals(rows){
  var mt={},grand=0,cnt=0,h='';
  for(var i=0;i<rows.length;i++){var m=rows[i].month;mt[m]=(mt[m]||0)+shiftHours(rows[i].shift);}
  for(var m in mt){var hrs=Math.round(mt[m]*10)/10;grand+=hrs;cnt++;h+='<div class="month-total"><span style="opacity:0.8">'+m+': </span><strong>'+hrs+'h</strong></div>';}
  if(cnt>1)h+='<div class="grand-total">Total: '+Math.round(grand*10)/10+'h</div>';
  return h;
}
