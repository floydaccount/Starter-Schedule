// Makes an Excel file in the browser, without a library. An .xlsx is a zip of small XML files. js/downloads.js decides what goes in it.
import { esc } from './escape.js';

// How a cell can look: [bold, text color, fill, alignment, number format]. A name from this list goes with a cell as {v, look}
const LOOKS={plain:[], title:[1,'1A3A1A','','center'], head:[1,'E8D8A0','1A3A1A'], links:[0,'','E2EFDA'], harbor:[0,'','DDEBF7'], headLinks:[1,'FFFFFF','1A6B3A'], headHarbor:[1,'FFFFFF','1A4A8A'],
  box:[], day:[1], date:[0,'','','left',16], total:[1,'','E8D8A0'], off:[1,'FFFFFF','6A5212','center'], shiftLinks:[0,'','E2EFDA','center'], shiftHarbor:[0,'','DDEBF7','center'], center:[1,'E8D8A0','1A3A1A','center']};
const names=Object.keys(LOOKS), color=c=>`<color rgb="FF${c}"/>`, head='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', MAIN='xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships', TYPE='application/vnd.openxmlformats-officedocument.spreadsheetml.';
const text=v=>esc(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');
export function column(i){ return (i>25?column(Math.floor(i/26)-1):'')+String.fromCharCode(65+i%26); } // 0 is A
export const dayNumber=(y,m,d)=>Math.round((Date.UTC(y,m,d)-Date.UTC(1899,11,30))/864e5); // how Excel counts days. m: 0 is January

function styles(){
  const L=Object.values(LOOKS);
  return `<styleSheet ${MAIN}><fonts count="${L.length}">${L.map(l=>`<font>${l[0]?'<b/>':''}<sz val="${l===LOOKS.title?16:11}"/>${l[1]?color(l[1]):''}<name val="Calibri"/></font>`).join('')}</fonts>`
    +`<fills count="${L.length+2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${L.map(l=>l[2]?`<fill><patternFill patternType="solid"><fgColor rgb="FF${l[2]}"/></patternFill></fill>`:'<fill><patternFill patternType="none"/></fill>').join('')}</fills>`
    +`<borders count="2"><border/><border>${['left','right','top','bottom'].map(s=>`<${s} style="thin">${color('BFBFBF')}</${s}>`).join('')}</border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="${L.length}">`
    +L.map((l,i)=>`<xf numFmtId="${l[4]||0}" fontId="${i}" fillId="${i+2}" borderId="${l===LOOKS.title || !i?0:1}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"${l[3]?` horizontal="${l[3]}"`:''}/></xf>`).join('')+'</cellXfs></styleSheet>';
}
// sheet: {tab, widths, rows: [[cell]], merge: ['A1:E1'], freeze: 'B3' or '', wide: landscape}. A cell is a text, a number, null or {v, look}
function sheetXml(s, first){
  const cell=(c,r,i)=>{ const o=c && typeof c==='object'?c:{v:c}, at=`r="${column(i)}${r+1}" s="${Math.max(0,names.indexOf(o.look))}"`; return o.v===null || o.v===undefined || o.v===''?o.look?`<c ${at}/>`:'':typeof o.v==='number'?`<c ${at}><v>${o.v}</v></c>`:`<c ${at} t="inlineStr"><is><t xml:space="preserve">${text(o.v)}</t></is></c>`; };
  const f=/^([A-Z]+)(\d+)$/.exec(s.freeze||''), x=f?f[1].charCodeAt(0)-65:0, y=f?f[2]-1:0, pane=f?`<pane${x?` xSplit="${x}"`:''}${y?` ySplit="${y}"`:''} topLeftCell="${s.freeze}" activePane="${x&&y?'bottomRight':y?'bottomLeft':'topRight'}" state="frozen"/>`:'';
  return `<worksheet ${MAIN}><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView${first?' tabSelected="1"':''} workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${s.widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
    +`<sheetData>${s.rows.map((r,i)=>`<row r="${i+1}">${r.map((c,j)=>cell(c,i,j)).join('')}</row>`).join('')}</sheetData>${s.merge?`<mergeCells count="${s.merge.length}">${s.merge.map(m=>`<mergeCell ref="${m}"/>`).join('')}</mergeCells>`:''}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup orientation="${s.wide?'landscape':'portrait'}" fitToWidth="1" fitToHeight="${s.long?0:1}"/></worksheet>`;
}
export function workbook(sheets){ // gives the file as bytes
  const n=sheets.map((_,i)=>i+1);
  return zip({
    '[Content_Types].xml':`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPE}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${TYPE}styles+xml"/>${n.map(i=>`<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="${TYPE}worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels':`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml':`<workbook ${MAIN} xmlns:r="${REL}"><sheets>${sheets.map((s,i)=>`<sheet name="${text(s.tab.replace(/[\\/?*[\]:]/g,' ').slice(0,31))}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels':`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${n.map(i=>`<Relationship Id="rId${i}" Type="${REL}/worksheet" Target="worksheets/sheet${i}.xml"/>`).join('')}<Relationship Id="rId${n.length+1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml':styles(), ...Object.fromEntries(sheets.map((s,i)=>[`xl/worksheets/sheet${i+1}.xml`,sheetXml(s,!i)]))
  });
}

// A zip without compression: every file as it is, then a list of them
const TABLE=Array.from({length:256},(_,n)=>{ for(let k=0;k<8;k++) n=n&1?0xedb88320^(n>>>1):n>>>1; return n>>>0; });
function crc(bytes){ let c=0xffffffff; for(const b of bytes) c=TABLE[(c^b)&255]^(c>>>8); return (c^0xffffffff)>>>0; }
function zip(files){
  const out=[], list=[], say=new TextEncoder(), num=(v,size)=>Array.from({length:size},(_,i)=>(v>>>(8*i))&255); let at=0;
  const add=(to,parts)=>parts.forEach(p=>to.push(p instanceof Uint8Array?p:Uint8Array.from(p)));
  Object.keys(files).forEach(k=>{
    const name=say.encode(k), body=say.encode(head+files[k]), about=[...num(20,2),...num(0x800,2),...num(0,2),...num(0,2),...num(33,2),...num(crc(body),4),...num(body.length,4),...num(body.length,4),...num(name.length,2),...num(0,2)];
    add(out,[[80,75,3,4],about,name,body]); add(list,[[80,75,1,2],num(20,2),about,num(0,2),num(0,2),num(0,2),num(0,4),num(at,4),name]); at+=30+name.length+body.length;
  });
  const size=list.reduce((t,p)=>t+p.length,0), all=out.concat(list,[Uint8Array.from([80,75,5,6,...num(0,4),...num(Object.keys(files).length,2),...num(Object.keys(files).length,2),...num(size,4),...num(at,4),...num(0,2)])]);
  const bytes=new Uint8Array(all.reduce((t,p)=>t+p.length,0)); let p=0; all.forEach(x=>{ bytes.set(x,p); p+=x.length; }); return bytes;
}
