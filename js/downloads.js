// What a downloaded Excel file holds. A month is laid out like the scheduler's own workbook, so it can be changed in Excel and uploaded again.
import { COURSES, MONTHS, dateOf, dayOf, daysIn, inOrder, shiftHours } from './data.js';
import { dayNumber, workbook } from './excel.js';
import { DAYS, dayNotes, hoursMap, monthShifts, names, notesOn, offOn } from './ui.js';

const whole=x=>Math.round(x), sum=list=>list.reduce((t,x)=>t+x,0), heads=list=>list.map(v=>({v, look:'head'})), weekday=(y,m,d)=>DAYS[dateOf(y,m,d).getDay()], date=(y,m,d)=>({v:dayNumber(y,MONTHS.indexOf(m),d), look:'date'});

// The color of a note says which course it is for, as in the workbook. A code such as "L/H - Shotgun" is added where an upload would read it as another course:
// the text names one, or it is for both while only one course has people that day
function noteCell(n, working){
  const named=COURSES.filter(c=>n.text.toLowerCase().includes(c.toLowerCase())), its=n.course?[n.course]:COURSES, code=named.length?named.join()!==its.join():!n.course && (working===1 || /float/i.test(n.text));
  return {v:(code?its.map(c=>c[0]).join('/')+' - ':'')+n.text, look:n.course.toLowerCase() || 'box'};
}
function monthSheet(y, m, mine){
  const all=monthShifts(y,m,mine), rows=[[{v:`${m} ${y} SCHEDULE`, look:'title'}],[],[{v:'Day', look:'head'},{v:'Date', look:'head'},{v:'Links', look:'headLinks'},{v:'Harbor', look:'headHarbor'},{v:'Course Notes', look:'head'}]];
  for(let d=1;d<=daysIn(y,m);d++){
    const here=c=>all.filter(e=>dayOf(e)===d && e.course===c).sort(inOrder).map(e=>(e.name+' '+(e.shift||'')).trim()).join(', '), notes=dayNotes(notesOn(y,m,d,mine));
    const note=notes.length===1?noteCell(notes[0],COURSES.filter(c=>here(c)).length):{v:notes.map(n=>(n.course?n.course+': ':'')+n.text).join('; '), look:'box'};
    rows.push([{v:weekday(y,m,d), look:'day'},date(y,m,d),{v:here('Links'), look:'box'},{v:here('Harbor'), look:'box'},note]);
  }
  return {tab:`${m} ${y}`, widths:[12,9,34,34,40], rows, merge:['A1:E1'], freeze:'A4'};
}
function hoursSheet(y, m, mine){
  const map=hoursMap(y,mine), list=Object.keys(map).filter(n=>map[n][m]).sort(), h=list.map(n=>whole(map[n][m].h)), c=list.map(n=>map[n][m].n);
  return {tab:'Hours', widths:[24,10,10], freeze:'A2', rows:[heads(['Starter','Hours','Shifts'])].concat(list.map((n,i)=>[n,h[i],c[i]]),[[{v:'Everyone', look:'total'},{v:sum(h), look:'total'},{v:sum(c), look:'total'}]])};
}
function offSheet(y, m, mine){ // starters down, days across, like Days Off
  const days=Array.from({length:daysIn(y,m)},(_,i)=>i+1), off=days.map(d=>offOn(y,m,d)), all=monthShifts(y,m,mine), list=names().filter(n=>all.some(e=>e.name===n) || off.some(o=>o.includes(n)));
  if(!off.some(o=>o.length)) return null;
  return {tab:'Days off', wide:true, widths:[20].concat(days.map(()=>6.5),[9]), freeze:'B2', rows:[heads(['Starter']).concat(days.map(d=>({v:weekday(y,m,d).slice(0,2)+' '+d, look:'center'})),{v:'Days off', look:'center'})]
    .concat(list.map(n=>[n,...days.map(d=>{ const e=all.find(x=>x.name===n && dayOf(x)===d); return off[d-1].includes(n)?{v:'Off', look:'off'}:e?{v:e.shift||'?', look:'shift'+e.course}:null; }),off.filter(o=>o.includes(n)).length || null]))};
}
// mine: with the changes that aren't saved. off: with the days off, which only the scheduler gets
export const monthFile=(y,m,mine,unsaved,off)=>({name:`Starter Schedule ${m} ${y}${unsaved?' (not saved)':''}.xlsx`, bytes:workbook([monthSheet(y,m,mine),hoursSheet(y,m,mine),off?offSheet(y,m,mine):null].filter(Boolean))});

export function hoursFile(y){ // the table on Hours
  const map=hoursMap(y), list=Object.keys(map).sort(), months=MONTHS.filter(m=>list.some(n=>map[n][m])), c=(n,m,k)=>map[n][m]?whole(map[n][m][k]):null, total=v=>({v, look:'total'});
  const sheet=(tab,k)=>({tab, wide:true, widths:[24].concat(months.map(()=>9),[10]), freeze:'B2', rows:[heads(['Starter',...months.map(m=>m.slice(0,3)),String(y)])]
    .concat(list.map(n=>[n,...months.map(m=>c(n,m,k)),total(sum(months.map(m=>c(n,m,k)||0)))]),[[total('Everyone'),...months.map(m=>total(sum(list.map(n=>c(n,m,k)||0)))),total(sum(list.flatMap(n=>months.map(m=>c(n,m,k)||0))))]])});
  return {name:`Starter Hours ${y}.xlsx`, bytes:workbook([sheet('Hours','h'),sheet('Shifts','n')])};
}

// The lists: a row for each shift or note, to sort and filter in Excel
const fileName=title=>title.replace(/[^\w ,-]/g,'').slice(0,80)+'.xlsx';
export function shiftsFile(title, y, shifts){
  const hours=shifts.map(e=>shiftHours(e.shift||'')), total=v=>({v, look:'total'});
  return {name:fileName(title), bytes:workbook([{tab:'Shifts', long:true, widths:[10,12,24,10,10,12,8], freeze:'A2', rows:[heads(['Date','Day','Starter','Course','Shift','Time','Hours'])]
    .concat(shifts.map((e,i)=>[date(y,e.month,dayOf(e)),weekday(y,e.month,dayOf(e)),e.name,e.course,e.slot,e.shift||'?',hours[i]]),[[total('Total'),...Array(4).fill(total(null)),total(shifts.length+(shifts.length===1?' shift':' shifts')),total(sum(hours))]])}])};
}
export const notesFile=(title,y,notes)=>({name:fileName(title), bytes:workbook([{tab:'Course notes', long:true, widths:[10,12,10,50], freeze:'A2', rows:[heads(['Date','Day','Course','Note'])].concat(notes.map(n=>[date(y,n.month,n.day),weekday(y,n.month,n.day),n.course||'Both',n.text]))}])});

export function download(file){
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([file.bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})); a.download=file.name;
  document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
