// Edit Schedule: which entry of a box's list is meant by the letters typed, and which names look alike. Nothing here touches the page,
// so tests/ can run it.
export const tidy=text=>String(text||'').replace(/\|/g,'').replace(/\s+/g,' ').trim();

// "people" is the list, by name: [{name, group, why}]. Groups: free, off (asked for the day off), busy (works that day) and other (not lately).
// Gives {name, shift}, or {no: why it can't be chosen}. "was" is what the box had: {name, shift} or null
export function pickTyped(typed, people, times, was){
  const [,letters,digits]=/^(\D*)(.*)$/.exec(typed.toLowerCase()), who=tidy(letters), time=digits.replace(/\s/g,'');
  let name=was?was.name:'';
  if(who){
    const fits=people.filter(p=>p.name.toLowerCase().startsWith(who)), p=['free','off','busy','other'].map(g=>fits.find(x=>x.group===g)).find(Boolean);
    if(!p) return {no:`“${tidy(typed)}” isn’t in the list`};
    if(p.group==='busy') return {no:`${p.name} already works ${p.why}`};
    name=p.name;
  }
  if(!name) return {no:'Choose a name first'};
  if(!time) return {name, shift:was && was.name===name && was.shift || times[0]};
  const shift=times.find(t=>t.startsWith(time+'-')) || times.find(t=>t.startsWith(time)); return shift?{name, shift}:{no:`For ${time}, press the box and choose Other hours`};
}

// Google Sheets turns a note that is only a number, a time or a date into something else, so it needs a word with it
export const needsWord=text=>!!text && (/^[=+@-]/.test(text) || /^[\d\s:/.,-]+([ap]\.?m\.?)?$/i.test(text) || /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d+(,? \d+)?$/i.test(text));

// Names in the list that a new one could be meant as: the same first name, or one or two letters different
export function alike(name, names){
  const first=n=>n.toLowerCase().split(' ')[0], a=first(name);
  return names.filter(n=>first(n)===a || (a.length>3 && apart(a,first(n))<3) || apart(name.toLowerCase(),n.toLowerCase())<2);
}
function apart(a, b){ // how many letters to change, add or drop
  let row=[...Array(b.length+1).keys()];
  for(let i=1;i<=a.length;i++){ const next=[i]; for(let j=1;j<=b.length;j++) next[j]=Math.min(row[j]+1, next[j-1]+1, row[j-1]+(a[i-1]===b[j-1]?0:1)); row=next; }
  return row[b.length];
}

// Hours on the half hour, in minutes from midnight. 7:00 AM to 3:30 PM is "7-3:30", as the schedule has it
const clock12=m=>(Math.floor(m/60)+11)%12+1;
const short=m=>clock12(m)+(m%60?':'+m%60:'');
export const shiftFrom=(from, to)=>short(from)+'-'+short(to);
export const clockText=m=>clock12(m)+':'+String(m%60).padStart(2,'0')+(m<720?' AM':' PM');
export function minutesOf(shift){ // [from, to], or null. Nobody starts before 5 in the morning, so 1 to 4 is the afternoon
  const p=/^(\d{1,2})(?::(\d\d))?-(\d{1,2})(?::(\d\d))?$/.exec(shift||''); if(!p) return null;
  const from=(p[1]%12+(p[1]%12<5?12:0))*60+Number(p[2]||0); let to=(p[3]%12)*60+Number(p[4]||0); if(to<=from) to+=720; return [from,to];
}
