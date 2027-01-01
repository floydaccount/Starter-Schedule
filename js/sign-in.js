// Signing in: which password opens what, and remembering someone on this phone or computer.
// The passwords are still in this file, so anyone who looks for them can find them. When the script checks them, only checkPassword changes.
const PASSWORDS={wilddunes:'starter', schedule:'admin'}, ME='starter-schedule|me';

// 'starter', 'admin' or '' when the password is wrong. It fails when there is no answer
export async function checkPassword(text){ const typed=text.trim(); return Object.hasOwn(PASSWORDS,typed)?PASSWORDS[typed]:''; }

// A starter stays signed in. The scheduler is asked for the password again when the browser is reopened
export function remember(role, who){
  if(role==='starter') localStorage.setItem(ME,JSON.stringify({role, who, asked:true}));
  else sessionStorage.setItem(ME,JSON.stringify({role}));
}
export const remembered=()=>JSON.parse(sessionStorage.getItem(ME) || localStorage.getItem(ME) || 'null');
export function forget(){ localStorage.removeItem(ME); sessionStorage.removeItem(ME); }
