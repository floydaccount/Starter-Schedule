// Month lengths and weekdays for the chosen year.
import { state } from './state.js';

// Jan-Jun 2026 are built into this page (RAW_DATA). Every other month/year comes from the Google Sheet.
export const STATIC_YEAR = 2026;
export const DNAMES = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
export const MDAYS = {};   // days in each month
export const MSTART = {};  // weekday of the 1st, 0 = Sunday

export function isStaticMonth(m){ return state.year===STATIC_YEAR && ['January','February','March','April','May','June'].indexOf(m)>=0; }

export function setYearTables(y){
  var mn=['January','February','March','April','May','June','July','August','September','October','November','December'];
  mn.forEach(function(m,i){ MDAYS[m]=new Date(y,i+1,0).getDate(); MSTART[m]=new Date(y,i,1).getDay(); });
}
setYearTables(state.year);
