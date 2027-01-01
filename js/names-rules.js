// Clean Up Names: working out what the choices mean. Nothing here touches the page, so tests/ can run it.
var NM_MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];

// Where the choice for a suggestion is kept
export function nmKey(s){ return JSON.stringify(s.names); }

// "Yan" may be Yan A, Yan B or Yan C. Then the question is who Yan is, and this gives "Yan".
// It gives '' when the question is whether all the names are one person.
export function nmWho(s){
  if(s.keep || s.names.length<3) return '';
  return s.names.find(function(n){
    return s.names.every(function(o){ return o===n || o.toLowerCase().indexOf(n.toLowerCase()+' ')===0; });
  }) || '';
}

// What to send for the choices made. "picks" has {kind:'same', keep}, {kind:'different'} or {kind:'skip'} by nmKey,
// and "renames" has the new name by old name. "missing" is true while a choice still needs the name to keep.
export function nmChoices(likely,picks,renames){
  var merges=[], different=[], missing=false, next=new Map(), seen=new Set();
  likely.forEach(function(s){
    var pick=picks.get(nmKey(s)) || {}, who=nmWho(s);
    if(pick.kind==='same' && !pick.keep) missing=true;
    else if(pick.kind==='same') s.names.forEach(function(n){ if(n!==pick.keep && (!who || n===who)) merges.push({from:n, to:pick.keep}); });
    else if(pick.kind==='different') s.names.forEach(function(a,i){
      s.names.slice(i+1).forEach(function(b){ if(!who || a===who || b===who) different.push([a,b]); });
    });
  });
  renames.forEach(function(to,from){ merges.push({from:from, to:to}); });

  // When Zd becomes Zed and Zed becomes Zed Q, Zd becomes Zed Q. Names that go round in a circle are left for the script to refuse.
  merges.forEach(function(m){ next.set(m.from,m.to); });
  merges=merges.map(function(m){
    var to=m.to, been=[m.from];
    while(next.has(to) && been.indexOf(to)<0){ been.push(to); to=next.get(to); }
    return {from:m.from, to:to===m.from?m.to:to};
  }).filter(function(m){
    var key=JSON.stringify([m.from,m.to]);
    return !seen.has(key) && seen.add(key);
  });
  return {merges:merges, different:different, missing:missing};
}

// Whether the website already has these changes: used after a dropped connection
export function nmIsSaved(review,sent){
  return sent.merges.every(function(m){ return !review.names.some(function(n){ return n.name===m.from; }); })
    && sent.different.every(function(pair){
      return !review.likely.some(function(s){ return s.names.indexOf(pair[0])>=0 && s.names.indexOf(pair[1])>=0; });
    });
}

// "Jan to Jun, Oct 2026" for [{month, year}] in date order. A month can also be written "January 2026".
export function nmMonths(list){
  var runs=[];
  list.forEach(function(m){
    var part=typeof m==='string'?m.split(' '):[m.month,m.year], at=NM_MONTHS.indexOf(part[0]), n=part[1]*12+at, last=runs[runs.length-1];
    if(at<0) return;
    if(last && n===last.to+1) last.to=n; else runs.push({from:n, to:n});
  });
  function short(n){ return NM_MONTHS[n%12].substring(0,3); }
  function year(n){ return ' '+Math.floor(n/12); }
  return runs.map(function(r, i){
    var next=runs[i+1], ends=next && year(next.from)===year(r.to)?'':year(r.to);
    return (r.from===r.to?'':short(r.from)+(year(r.from)===year(r.to)?'':year(r.from))+' to ')+short(r.to)+ends;
  }).join(', ');
}

// "January 2, 2027 at 10:15 AM" for "2027-01-02 10:15"
export function nmWhen(text){
  var p=/^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)/.exec(String(text));
  if(!p || !NM_MONTHS[p[2]-1]) return String(text);
  return NM_MONTHS[p[2]-1]+' '+Number(p[3])+', '+p[1]+' at '+(p[4]%12||12)+':'+p[5]+(p[4]<12?' AM':' PM');
}
