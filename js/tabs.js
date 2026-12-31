// The tabs across the top.

export function switchView(v){
  var vs=['search','person','requests','scheduler'];
  for(var i=0;i<vs.length;i++){var el=document.getElementById('view-'+vs[i]);if(el)el.className='view'+(vs[i]===v?' active':'');}
  var bs=document.querySelectorAll('.tab-btn');
  for(var i=0;i<bs.length;i++){bs[i].className='tab-btn '+(bs[i].id==='tab-'+v?'active':'inactive');}
}
