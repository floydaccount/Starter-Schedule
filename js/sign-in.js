// Signing in. The password goes to the script once, which answers with a role and a key that stands for it. This phone or computer keeps
// the key, never the password. A key runs out: a starter's after 60 days, the scheduler's and the one for Tools after 12 hours.
import { access, send } from './backend.js';

const OURS='starter-schedule|', ME=OURS+'me';

// {role: 'starter', 'scheduler' or 'tools', key}. Fails with BAD_PASSWORD, NOT_SENT, UNSURE or another reason of the script
export async function signIn(typed){ const a=await send({action:'signIn', password:typed}); return {role:a.role, key:a.key}; }

// me: {role, key, who, asked}. A starter stays signed in. The scheduler is asked for the password again when the browser is reopened
export function remember(me){ access.key=me.key; (me.role==='starter'?localStorage:sessionStorage).setItem(ME,JSON.stringify(me)); }
export function remembered(){
  const me=JSON.parse(sessionStorage.getItem(ME) || localStorage.getItem(ME) || 'null') || {}; access.key=me.key || ''; return me;
}
// Signing out also takes away the schedule that was kept here
export function forget(){ sessionStorage.removeItem(ME); Object.keys(localStorage).filter(k=>k.startsWith(OURS)).forEach(k=>localStorage.removeItem(k)); }
