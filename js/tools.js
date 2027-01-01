// What Upload and Clean Up Names share.

// which: the tool on screen. open: whether someone signed in with the upload password. "draw" is put here by main.js
export const tool={which:'upload', open:false, draw:function(){}};

// After a dropped connection the script may still be busy, so look for about a minute before saying it did not work. Resolves to true when
// it is there, or to false. Rejects when the last look couldn't reach the website
const WAITS=[2000,6000,12000,18000,22000];
export async function lookFor(isThere, quick){
  const waits=quick?[0,3000]:WAITS;
  for(let i=0;i<waits.length;i++){
    await new Promise(go=>setTimeout(go,waits[i]));
    try { if(await isThere()) return true; } catch(e){ if(i===waits.length-1 || e.code==='SIGN_IN') throw e; }
  }
  return false;
}
