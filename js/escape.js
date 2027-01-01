// Names, notes and times come from people. Anything put into HTML goes through here first, so it can only ever be text.
var CODES={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
export function esc(text){ return String(text==null?'':text).replace(/[&<>"']/g,function(c){ return CODES[c]; }); }
