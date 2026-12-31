// Matrix View: Upload Excel, which reads the CSV form of the downloaded file.
import { apiCall } from './backend.js';
import { renderMatrixContent } from './matrix.js';
import { state } from './state.js';

export function uploadExcel(input){
  var month = document.getElementById('req-view-month').value;
  if(!month){ alert('Please select a month first.'); input.value=''; return; }

  var statusEl = document.getElementById('upload-status');
  statusEl.style.display = 'block';
  statusEl.style.background = '#e8f5ed';
  statusEl.style.borderColor = '#1a6b3a';
  statusEl.style.color = '#1a3a1a';
  statusEl.textContent = 'Reading file...';

  var file = input.files[0];
  if(!file){ return; }

  var reader = new FileReader();
  reader.onload = function(e){
    var text = e.target.result;
    if(text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    var NL = String.fromCharCode(10);
    var lines = text.split(NL);

    var SLOTS = ['L:E','L:L','H:E','H:L'];
    var courseMap = {'L':'Links','H':'Harbor'};
    var slotMap = {'E':'Early','L':'Late'};

    // Find header row 1 (starter names - has 'Day' in col 0)
    var h1Idx = -1, h2Idx = -1;
    for(var i=0;i<lines.length;i++){
      var cells = lines[i].split(',');
      if(cells[0] && cells[0].trim() === 'Day'){ h1Idx = i; h2Idx = i+1; break; }
    }

    if(h1Idx < 0){
      statusEl.style.background='#fff3f3'; statusEl.style.borderColor='#8b1a1a'; statusEl.style.color='#8b1a1a';
      statusEl.textContent = 'Error: Cannot find data header row.';
      input.value=''; return;
    }

    // Build column map from headers
    // h1 = starter names (every 4 cols starting at 1)
    // h2 = slot codes (L:E, L:L, H:E, H:L repeating)
    var h1 = lines[h1Idx].split(',');
    var h2 = lines[h2Idx].split(',');
    var colMap = []; // [{name, code}]
    for(var c=1;c<h2.length;c++){
      var slot = h2[c] ? h2[c].trim() : '';
      if(SLOTS.indexOf(slot) >= 0){
        // Find starter name - look backwards in h1 for nearest non-empty
        var name = '';
        for(var nc=c;nc>=1;nc--){
          if(h1[nc] && h1[nc].trim()){ name = h1[nc].trim(); break; }
        }
        if(name) colMap.push({col:c, name:name, code:slot});
      }
    }

    // Parse data rows
    var entries = [], errors = [];
    for(var i=h2Idx+1;i<lines.length;i++){
      var line = lines[i].trim();
      if(!line || line.indexOf('TOTAL')===0 || line.indexOf('---')===0) continue;
      var cells = line.split(',');
      var dayCell = cells[0] ? cells[0].trim() : '';
      var dayNum = parseInt(dayCell.split(' ')[0]);
      if(isNaN(dayNum)||dayNum<1||dayNum>31) continue;
      var dateStr = month.substring(0,3)+' '+dayNum;

      colMap.forEach(function(cm){
        var val = cells[cm.col] ? cells[cm.col].trim() : '';
        if(!val || val==='R' || val==='?') return;
        var parts = cm.code.split(':');
        entries.push({
          date: dateStr,
          course: courseMap[parts[0]],
          slot: slotMap[parts[1]],
          name: cm.name,
          shift: val === 'assigned' ? '' : val
        });
      });
    }

    if(errors.length > 0){
      statusEl.style.background='#fff3f3'; statusEl.style.borderColor='#8b1a1a'; statusEl.style.color='#8b1a1a';
      statusEl.textContent = 'ERRORS - nothing saved: '+errors.join(' | ');
      input.value=''; return;
    }

    statusEl.textContent = 'Validated '+entries.length+' assignments. Step 1: Clearing old '+month+' data...';

    // Step 1: clear old month data (separate fast call)
    // Step 2+: append new entries in batches of 50
    var BATCH_SIZE = 50;
    var batches = [];
    for(var b=0; b<entries.length; b+=BATCH_SIZE){ batches.push(entries.slice(b, b+BATCH_SIZE)); }

    apiCall({action:'clearMonth', month:month}).then(function(data){
      if(data.status !== 'success'){
        statusEl.style.background='#fff3f3'; statusEl.style.borderColor='#8b1a1a'; statusEl.style.color='#8b1a1a';
        statusEl.textContent='Error clearing old data: '+(data.message||'Unknown error');
        input.value=''; return;
      }
      // Now append batches
      var batchIdx = 0;
      function sendNextBatch(){
        statusEl.textContent = 'Step 2: Saving batch '+(batchIdx+1)+' of '+batches.length+'...';
        apiCall({action:'appendEntries', month:month, entries:JSON.stringify(batches[batchIdx])}).then(function(data){
          if(data.status==='success'){
            batchIdx++;
            if(batchIdx < batches.length){
              sendNextBatch();
            } else {
              for(var k in state.schedAssignments){ if(k.indexOf(month+'|')===0) delete state.schedAssignments[k]; }
              entries.forEach(function(e){
                state.schedAssignments[month+'|'+e.date+'|'+e.course+'|'+e.slot]={name:e.name,shift:e.shift};
              });
              statusEl.style.background='#e8f5ed'; statusEl.style.borderColor='#1a6b3a'; statusEl.style.color='#1a3a1a';
              statusEl.textContent='SUCCESS: '+entries.length+' assignments saved for '+month+'. Previous data replaced.';
              renderMatrixContent(month, state.currentReqData);
              input.value='';
            }
          } else {
            statusEl.style.background='#fff3f3'; statusEl.style.borderColor='#8b1a1a'; statusEl.style.color='#8b1a1a';
            statusEl.textContent='Error on batch '+(batchIdx+1)+': '+(data.message||'Unknown error');
            input.value='';
          }
        }).catch(function(){
          statusEl.style.background='#fff3f3'; statusEl.style.borderColor='#8b1a1a'; statusEl.style.color='#8b1a1a';
          statusEl.textContent='Connection error on batch '+(batchIdx+1)+'. Please try again.';
          input.value='';
        });
      }
      sendNextBatch();
    }).catch(function(){
      statusEl.style.background='#fff3f3'; statusEl.style.borderColor='#8b1a1a'; statusEl.style.color='#8b1a1a';
      statusEl.textContent='Connection error clearing old data. Please try again.';
      input.value='';
    });
  };
  reader.onerror = function(){ statusEl.textContent='Error reading file.'; input.value=''; };
  reader.readAsText(file);
}
