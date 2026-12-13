/* repairlog.js: the Repair log.
   A person diagnosing their own board writes down each check they tried: where (chip and pin), the tool, the meter or scope setting, what they saw, and Good / Bad / Not sure.
   It is kept ONLY in this browser (localStorage, key "ti99.repairlog"); nothing is sent anywhere. Several logs can be kept (two consoles). A log can be printed, saved as a
   self-contained file, copied as plain text, and a saved file can be opened again as a NEW log.
   Loaded AFTER the big inline script in index.html and uses its top-level names directly:
   P, LEGDIR, LEGIDX, LEGKEY, legPos, padPos, legKeyOf, legChipName, legRefOf, pickLeg, S, V, VB, BENCH, svg, flip, setView, vy, el, $, SNAP_DL, benchTyping, insideNode, MENUS, menuIsOpen, FG, SNAP, DR, PL, fgTargets.
   Everything is built with createElement and textContent: user text is never put into the page as HTML. The saved file and the printed page are built the same way. */
(function(){
"use strict";
if(typeof P==="undefined"||typeof LEGKEY==="undefined"||!document.getElementById("board"))return;

const KEY="ti99.repairlog", VER=1, FORMAT="ti99-repairlog";
const TOOLS={meter:"Meter",scope:"Scope",look:"Look",other:"Other"};
const RES={good:"Good",bad:"Bad",unsure:"Not sure"};
const MARK={good:"✓",bad:"✗",unsure:"?"};
const MAX={logs:50,entries:2000,name:60,where:300,text:500,think:20000,file:3000000};
const PRIVACY="Kept only in this browser on this device. Nothing is sent anywhere. Save a copy to keep it safe.";
const MONTHS=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const MONTHS_LONG=["January","February","March","April","May","June","July","August","September","October","November","December"];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const z2=n=>String(n).padStart(2,"0");

/* ---------- Small helpers ---------- */
function h(tag,cls,text,parent){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;if(parent)parent.appendChild(e);return e;}
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const sameDay=(a,b)=>a.getFullYear()===b.getFullYear()&&a.getMonth()===b.getMonth()&&a.getDate()===b.getDate();
const hhmm=d=>z2(d.getHours())+":"+z2(d.getMinutes());
function stamp(t){                                   // HH:MM, and the date first when it is not today
  const d=new Date(t);
  return sameDay(d,new Date())?hhmm(d):d.getDate()+" "+MONTHS[d.getMonth()]+" "+hhmm(d);
}
const dayLong=t=>{const d=new Date(t);return d.getDate()+" "+MONTHS_LONG[d.getMonth()]+" "+d.getFullYear();};
const isoDay=d=>d.getFullYear()+"-"+z2(d.getMonth()+1)+"-"+z2(d.getDate());
const wide=()=>!!(window.matchMedia&&window.matchMedia("(min-width:901px)").matches);

/* ---------- The data: validation (strict, used for stored data and for opened files) ---------- */
function legOk(c,r,p){
  return typeof c==="string"&&own(P,c)&&own(LEGDIR,c)&&Number.isInteger(r)&&Number.isInteger(p)&&!!padPos(c,r,p);
}
function cleanEntry(e){                              // -> a clean entry, or null when anything is wrong
  if(!e||typeof e!=="object"||Array.isArray(e))return null;
  const t=e.t;
  if(typeof t!=="number"||!isFinite(t)||t<0||t>4102444800000)return null;
  const ok=(v,max)=>typeof v==="string"&&v.length<=max;
  if(!ok(e.where,MAX.where)||!ok(e.setting,MAX.text)||!ok(e.saw,MAX.text))return null;
  if(typeof e.tool!=="string"||(e.tool!==""&&!own(TOOLS,e.tool)))return null;
  if(typeof e.result!=="string"||!own(RES,e.result))return null;
  const o={id:uid(),t:t,where:e.where,tool:e.tool,setting:e.setting,saw:e.saw,result:e.result};
  if(e.chip!==undefined){
    if(!legOk(e.chip,e.rect,e.pin))return null;
    o.chip=e.chip;o.rect=e.rect;o.pin=e.pin;
  }
  if(e.legs!==undefined){
    if(!Array.isArray(e.legs)||e.legs.length>40||!e.legs.every(l=>l&&typeof l==="object"&&legOk(l.chip,l.rect,l.pin)))return null;
    o.legs=e.legs.map(l=>({chip:l.chip,rect:l.rect,pin:l.pin}));
  }
  if(e.src!==undefined){if(e.src!==""&&e.src!=="fault")return null;if(e.src)o.src="fault";}
  if(e.step!==undefined){if(!ok(e.step,40))return null;if(e.step)o.step=e.step;}
  return o;
}
function cleanLog(o,skipBad){                         // -> {log} or {err}
  if(!o||typeof o!=="object"||Array.isArray(o))return {err:"That file does not hold a repair log."};
  if(typeof o.name!=="string"||!o.name.trim()||o.name.length>MAX.name)return {err:"The log in that file has no usable name."};
  if(typeof o.think!=="string"||o.think.length>MAX.think)return {err:"The notes in that file are not in the right form."};
  if(!Array.isArray(o.entries)||o.entries.length>MAX.entries)return {err:"The list of checks in that file is not in the right form."};
  const entries=[];
  for(let i=0;i<o.entries.length;i++){
    const c=cleanEntry(o.entries[i]);
    if(!c){if(skipBad)continue;return {err:"Check "+(i+1)+" in that file is not in the right form, so nothing was added."};}
    entries.push(c);
  }
  return {log:{id:uid(),name:o.name.trim(),think:o.think,entries:entries}};
}

/* ---------- State, kept in localStorage ---------- */
const ST={cur:null,show:true,open:false,logs:[]};
function newLog(name){return {id:uid(),name:name,think:"",entries:[]};}
function load(){
  let o=null;
  try{o=JSON.parse(localStorage.getItem(KEY)||"null");}catch(e){o=null;}
  if(o&&typeof o==="object"&&o.v===VER&&Array.isArray(o.logs)){
    o.logs.slice(0,MAX.logs).forEach(l=>{
      if(!l||typeof l!=="object"||typeof l.name!=="string"||!l.name.trim()||typeof l.think!=="string"||!Array.isArray(l.entries))return;
      const r=cleanLog({name:l.name.slice(0,MAX.name),think:l.think.slice(0,MAX.think),entries:l.entries.slice(0,MAX.entries)},true);
      if(r.log){if(typeof l.id==="string"&&l.id.length<40)r.log.id=l.id;ST.logs.push(r.log);}
    });
    ST.show=o.show!==false;ST.open=o.open===true;
    if(typeof o.cur==="string")ST.cur=o.cur;
  }
  if(!ST.logs.length)ST.logs.push(newLog("My console"));
  if(!ST.logs.some(l=>l.id===ST.cur))ST.cur=ST.logs[0].id;
}
function save(){
  try{
    localStorage.setItem(KEY,JSON.stringify({v:VER,cur:ST.cur,show:ST.show,open:ST.open,logs:ST.logs.map(l=>({id:l.id,name:l.name,think:l.think,
      entries:l.entries.map(e=>{const o={id:e.id,t:e.t,where:e.where,tool:e.tool,setting:e.setting,saw:e.saw,result:e.result};
        ["chip","rect","pin","legs","src","step"].forEach(k=>{if(e[k]!==undefined)o[k]=e[k];});return o;})}))}));
  }catch(e){}
}
const cur=()=>ST.logs.find(l=>l.id===ST.cur)||ST.logs[0];

/* ---------- The words for a picked pin, from the page's own chip and pin names ---------- */
function whereOf(part,rect,pin){
  const p=P[part], chip=legChipName(p,rect), ref=legRefOf(p,rect);
  const rec=LEGIDX[part]&&LEGIDX[part][rect]&&LEGIDX[part][rect][pin];
  const name=rec&&rec.name?rec.name:"";
  return chip+(ref&&chip.indexOf(ref)<0?" "+ref:"")+" pin "+pin+(name?" ("+name+")":"");
}
function pickedPin(){                                 // {chip,rect,pin,text} for the leg picked in the pop-up, or null
  if(!S.chosen||S.pin==null||!P[S.sel]||!LEGIDX[S.sel]||!LEGIDX[S.sel][S.rect|0]||!LEGIDX[S.sel][S.rect|0][S.pin])return null;
  return {chip:S.sel,rect:S.rect|0,pin:S.pin,text:whereOf(S.sel,S.rect|0,S.pin)};
}

/* ---------- Words for the outside: text, printed page, saved file ---------- */
function legsOf(e){return e.legs&&e.legs.length?e.legs:(e.chip!==undefined?[{chip:e.chip,rect:e.rect,pin:e.pin}]:[]);}
function secondLine(e){
  const bits=[];
  if(e.tool)bits.push(TOOLS[e.tool]);
  if(e.setting)bits.push(e.setting);
  let s=bits.join(", ");
  if(e.saw)s+=(s?" · ":"")+e.saw;
  return s;
}
function rangeOf(log){
  if(!log.entries.length)return "No checks yet";
  const ts=log.entries.map(e=>e.t), a=Math.min.apply(null,ts), b=Math.max.apply(null,ts);
  return sameDay(new Date(a),new Date(b))?dayLong(a):dayLong(a)+" to "+dayLong(b);
}
function logText(log){
  const L=["TI-99/4A repair log: "+log.name,"Dates: "+rangeOf(log),"My own notes, made with the TI-99/4A Motherboard Explorer.",""];
  log.entries.forEach((e,i)=>{
    const d=new Date(e.t);
    L.push((i+1)+". "+RES[e.result].toUpperCase()+": "+(e.where||"(place not written)")+(e.src==="fault"?" (from Find a fault)":""));
    const bits=[];
    if(e.tool)bits.push("Tool: "+TOOLS[e.tool]);
    if(e.setting)bits.push("Setting: "+e.setting);
    if(bits.length)L.push("   "+bits.join(". ")+".");
    if(e.saw)L.push("   I saw: "+e.saw);
    L.push("   "+d.getDate()+" "+MONTHS[d.getMonth()]+" "+d.getFullYear()+", "+hhmm(d));
  });
  if(!log.entries.length)L.push("(No checks written down yet.)");
  L.push("","What I think now:",log.think.trim()?log.think.trim():"(nothing written yet)");
  return L.join("\n");
}
// The document: one set of nodes used for the printed page and for the saved file
const DOC_CSS=[
 ".rlp,.rlp *{box-sizing:border-box}",
 ".rlp{font:14pt/1.35 Arial,\"Liberation Sans\",Helvetica,sans-serif;color:#000;background:#fff;width:100%}",
 ".rlp h1{font-size:22pt;line-height:1.15;margin:0 0 3pt}",
 ".rlp .rlp-meta{font-size:14pt;margin:0 0 8pt}",
 ".rlp h2{font-size:17pt;margin:12pt 0 4pt}",
 ".rlp ol{list-style:none;margin:0;padding:0}",
 ".rlp li.rlp-e{border-top:1.5pt solid #000;padding:5pt 0 6pt;break-inside:avoid;page-break-inside:avoid}",
 ".rlp li.rlp-e .rlp-head{font-size:15pt;font-weight:700}",
 ".rlp li.rlp-e .rlp-res{display:inline-block;min-width:60pt;margin-right:6pt;border:1.5pt solid #000;border-radius:3pt;padding:0 5pt;text-align:center}",
 ".rlp li.rlp-e p{margin:2pt 0 0}",
 ".rlp .rlp-time{font-size:14pt}",
 ".rlp .rlp-think{border:1.5pt solid #000;padding:6pt 8pt;white-space:pre-wrap;overflow-wrap:anywhere;break-inside:avoid}",
 ".rlp p.rlp-priv{font-size:14pt;margin:10pt 0 0}",
 ".rlp,.rlp li,.rlp p{overflow-wrap:anywhere}"
].join("\n");
function docNodes(log){
  const root=h("div","rlp");
  h("h1","","TI-99/4A repair log: "+log.name,root);
  h("p","rlp-meta","Dates: "+rangeOf(log)+". "+log.entries.length+(log.entries.length===1?" check.":" checks."),root);
  const ol=h("ol","",null,root);
  log.entries.forEach((e,i)=>{
    const li=h("li","rlp-e",null,ol), hd=h("div","rlp-head",null,li);
    h("span","rlp-res",MARK[e.result]+" "+RES[e.result],hd);
    hd.appendChild(document.createTextNode((i+1)+". "+(e.where||"(place not written)")));
    const bits=[];
    if(e.tool)bits.push("Tool: "+TOOLS[e.tool]);
    if(e.setting)bits.push("Setting: "+e.setting);
    if(bits.length)h("p","",bits.join(". "),li);
    if(e.saw)h("p","","I saw: "+e.saw,li);
    const d=new Date(e.t);
    h("p","rlp-time",d.getDate()+" "+MONTHS[d.getMonth()]+" "+d.getFullYear()+", "+hhmm(d)+(e.src==="fault"?". From Find a fault.":""),li);
  });
  if(!log.entries.length)h("p","","No checks have been written down yet.",root);
  h("h2","","What I think now",root);
  h("div","rlp-think",log.think.trim()?log.think.trim():"(nothing written yet)",root);
  h("p","rlp-priv","Written by hand on the TI-99/4A Motherboard Explorer. These notes are the owner's own and have not been checked by anyone.",root);
  return root;
}
function exportObject(log){
  return {format:FORMAT,v:VER,name:log.name,think:log.think,saved:new Date().toISOString(),
    entries:log.entries.map(e=>{const o={t:e.t,where:e.where,tool:e.tool,setting:e.setting,saw:e.saw,result:e.result};
      ["chip","rect","pin","legs","src","step"].forEach(k=>{if(e[k]!==undefined)o[k]=e[k];});return o;})};
}
function fileHtml(log){                               // a whole page: readable, printable, with the log as JSON inside; no outside links
  const body=h("div","");
  const bar=h("div","rlf-bar",null,body);
  const b=h("button","","Print this log",bar);b.id="rl-go";b.type="button";
  h("span","","These notes were saved from the TI-99/4A Motherboard Explorer. Open this file there (Repair log, Open a saved copy) to carry on.",bar);
  body.appendChild(docNodes(log));
  const js=h("script","",null,body);js.type="application/json";js.id="ti99-repairlog";
  js.textContent=JSON.stringify(exportObject(log)).replace(/</g,"\\u003c").replace(/\u2028/g,"\\u2028").replace(/\u2029/g,"\\u2029");
  const css=DOC_CSS+"\nbody{margin:0;background:#fff}.rlf-bar{padding:10px 16px;border-bottom:2px solid #000;font:12pt Arial,sans-serif}.rlf-bar button{font:600 12pt Arial,sans-serif;padding:6px 14px;margin-right:12px;background:#fff;color:#000;border:2px solid #000;border-radius:4px;cursor:pointer}.rlp{max-width:190mm;margin:0 auto;padding:10mm 8mm}@page{size:A4 portrait;margin:14mm}@media print{.rlf-bar{display:none}.rlp{padding:0;max-width:none}}";
  return "<!DOCTYPE html>\n<html lang=\"en-GB\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>"+
    escText("TI-99/4A repair log: "+log.name)+"</title><style>"+css+"</style></head><body>"+body.outerHTML+
    "<script>document.getElementById('rl-go').addEventListener('click',function(){window.print();});<\/script></body></html>\n";
}
function escText(s){return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}
function fileName(log){
  const n=log.name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,30)||"log";
  return "repair-log-"+n+"-"+isoDay(new Date())+".html";
}

/* ---------- The panel ---------- */
const UI={open:false,form:{tool:"",result:"",link:null,linkText:"",edit:null},msg:"",from:null,editName:null};
let panel=null,btnOpen=null,btnBench=null,marksG=null,els={};
function css(){
  if(document.getElementById("rlstyle"))return;
  const st=h("style","",[
"#rlpanel{position:fixed;left:0;top:0;bottom:0;width:380px;max-width:100vw;z-index:80;display:flex;flex-direction:column;background:var(--panel);border-right:1px solid var(--alu);box-shadow:6px 0 28px rgba(0,0,0,.5);font:400 14px/1.4 var(--f-body);color:var(--ink)}",
"#rlpanel[hidden]{display:none}",
"#rlpanel .rl-bar{display:flex;gap:8px;align-items:center;padding:8px 10px;border-bottom:1px solid var(--line)}",
"#rlpanel .rl-bar strong{flex:1;font:600 15px var(--f-display);letter-spacing:.06em;text-transform:uppercase;color:var(--alu)}",
"#rlpanel .rl-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:8px 12px 16px}",
"#rlpanel .rl-priv{margin:0 0 8px;padding:6px 8px;background:#2a2f24;border:1px solid #4a5a33;border-radius:4px;font-size:13px}",
"#rlpanel .rl-logrow{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 6px}",
"#rlpanel .rl-logrow label{font-size:13px;color:var(--dim)}",
"#rlpanel .rl-logrow select{flex:1 1 60%;min-width:0;max-width:100%}",
"#rlpanel .rl-logrow .rl-brk{flex:0 0 100%;height:0}",
"#rlpanel button{padding:4px 9px;font-size:13px}",
"#rlpanel .rl-in{width:100%;background:#14161a;color:var(--ink);border:1px solid var(--line);border-radius:4px;padding:5px 7px;font:400 14px var(--f-body)}",
"#rlpanel .rl-in:focus-visible{outline:2px solid var(--amber);outline-offset:1px}",
"#rlpanel textarea.rl-in{resize:vertical;min-height:4.2em}",
"#rlpanel .rl-name{display:flex;gap:6px;align-items:center;margin:0 0 6px}",
"#rlpanel .rl-name[hidden]{display:none}",
"#rlpanel .rl-show{display:flex;gap:8px;align-items:center;margin:0 0 8px;font-size:13px}",
"#rlpanel .rl-hint{margin:8px 0;color:var(--dim);font-size:13.5px}",
"#rlpanel ol.rl-list{list-style:none;margin:0;padding:0}",
"#rlpanel li.rl-item{border-top:1px solid var(--line);padding:5px 0}",
"#rlpanel .rl-go{display:flex;gap:8px;align-items:flex-start;width:100%;text-align:left;background:none;border:0;padding:2px 0;font:inherit;color:inherit;cursor:pointer}",
"#rlpanel .rl-go:hover{background:#2c3138}",
"#rlpanel div.rl-go{cursor:default}",
"#rlpanel div.rl-go:hover{background:none}",
"#rlpanel .rl-n{flex:none;width:2.2ch;text-align:right;color:var(--dim);font:500 12px var(--f-mono);padding-top:3px}",
"#rlpanel .rl-mark{flex:none;width:22px;height:22px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-weight:700;color:#14161a}",
"#rlpanel .rl-mark.good{background:var(--good)}#rlpanel .rl-mark.bad{background:var(--bad)}#rlpanel .rl-mark.unsure{background:var(--amber)}",
"#rlpanel .rl-txt{flex:1;min-width:0;overflow-wrap:anywhere}",
"#rlpanel .rl-title{display:block;font-weight:600}",
"#rlpanel .rl-sub{display:block;color:var(--dim);font-size:13px}",
"#rlpanel .rl-tag{display:inline-block;margin-left:6px;font:500 11px var(--f-mono);color:#00d4e6}",
"#rlpanel .rl-time{flex:none;color:var(--dim);font:400 12px var(--f-mono);white-space:nowrap;padding-top:3px}",
"#rlpanel .rl-acts{display:flex;gap:6px;margin:2px 0 0 32px}",
"#rlpanel .rl-acts button{padding:1px 8px;font-size:12px}",
"#rlpanel .rl-think{margin:10px 0 0;background:#1b1e22;border-left:4px solid var(--amber);padding:6px 8px;border-radius:0 4px 4px 0}",
"#rlpanel .rl-think label{display:block;font-weight:600;margin:0 0 4px}",
"#rlpanel .rl-form{margin-top:12px;border-top:2px solid var(--alu);padding-top:8px}",
"#rlpanel .rl-form h3{font:600 15px var(--f-display);letter-spacing:.06em;text-transform:uppercase;color:var(--alu);margin:0 0 6px}",
"#rlpanel .rl-f{display:grid;grid-template-columns:70px 1fr;gap:6px 8px;align-items:center}",
"#rlpanel .rl-f>label,#rlpanel .rl-f>span.rl-lab{font-size:13px;color:var(--dim)}",
"#rlpanel .rl-btns{display:flex;flex-wrap:wrap;gap:5px}",
"#rlpanel .rl-use{margin-top:4px}",
"#rlpanel .rl-res[data-r=\"good\"][aria-pressed=\"true\"]{background:#1f3a2b;border-color:var(--good);color:#d6f5e3}",
"#rlpanel .rl-res[data-r=\"bad\"][aria-pressed=\"true\"]{background:#3d2220;border-color:var(--bad);color:#ffd9d4}",
"#rlpanel .rl-res[data-r=\"unsure\"][aria-pressed=\"true\"]{background:#3a3220;border-color:var(--amber);color:#ffe2ab}",
"#rlpanel .rl-add{margin-top:8px;display:flex;gap:8px;flex-wrap:wrap}",
"#rlpanel .rl-out{margin:12px 0 0;border-top:1px solid var(--line);padding-top:8px;display:flex;flex-wrap:wrap;gap:6px}",
"#rlpanel .rl-msg{margin:6px 0 0;color:var(--amber);font-size:13px}",
"#rlpanel textarea.rl-text{margin-top:6px;min-height:9em;font:400 12px var(--f-mono)}",
"#rlpanel textarea.rl-text[hidden]{display:none}",
"#rlpanel .rl-file{position:absolute;width:1px;height:1px;opacity:0;overflow:hidden}",
"@media (max-width:900px){#rlpanel{left:0;right:0;top:auto;bottom:0;width:auto;max-width:none;height:60vh;border-right:0;border-top:1px solid var(--alu);border-radius:10px 10px 0 0}}",
"#menu-log[aria-pressed=\"true\"]{background:#3a3220;border-color:var(--amber);color:#ffe2ab}",
"@media (min-width:901px){",
"body.rl-open:not(.bench){padding-left:396px}",   /* the page makes room for the panel (380 px plus its own 16 px margin), so nothing is hidden */
"body.bench.rl-open #benchbar{left:390px;max-width:max(340px,calc(100vw - 420px - 400px * var(--bt)))}",
"body.bench.rl-open #pinreadout{left:390px;width:min(calc(820px * var(--bt)),max(360px,calc(100vw - 430px - 400px * var(--bt))))}",
"body.bench.rl-open .walkstrip{left:390px;width:min(760px,calc(100vw - 840px * var(--bt)))}",
"body.bench.rl-open #drawbar.on{left:calc(50% + 190px)}",
"}",
".pinlog{margin:0 0 8px;padding:5px 10px;border:1px solid var(--line);border-left:3px solid var(--good);border-radius:0 4px 4px 0;background:#1c1f23;font-size:13px}",
".pinlog .pl-line1{display:flex;flex-wrap:wrap;gap:6px;align-items:center}",
".pinlog .pl-head{font:500 13px var(--f-mono);color:#8fe0b3;margin-right:4px}",
".pinlog .row{gap:6px;margin:0 0 4px}",
".pinlog button{padding:3px 8px;font-size:12.5px}",
".pinlog button[data-r=\"good\"]:hover{border-color:var(--good)}.pinlog button[data-r=\"bad\"]:hover{border-color:var(--bad)}.pinlog button[data-r=\"unsure\"]:hover{border-color:var(--amber)}",
".pinlog .pl-line{color:var(--dim)}",
"#logmarks .rl-halo{fill:none;stroke:#0b0c0d;stroke-width:5px;vector-effect:non-scaling-stroke;pointer-events:none}",
"#logmarks .rl-ring{fill:none;stroke-width:2.6px;vector-effect:non-scaling-stroke;pointer-events:none}",
"#logmarks .rl-mk.good .rl-ring{stroke:#58c98b}",
"#logmarks .rl-mk.bad .rl-ring{stroke:#ef6b5e}",
"#logmarks .rl-mk.unsure .rl-ring{stroke:#ffb53d;stroke-dasharray:3 2}",
"#rlprintroot{display:none}",
"@media print{",
" html.rl-pr body>*:not(#rlprintroot){display:none!important}",
" html.rl-pr{color-scheme:light!important}",
" html.rl-pr,html.rl-pr body{background:#fff!important;margin:0!important;padding:0!important;height:auto!important;min-height:0!important;overflow:visible!important}",
" html.rl-pr #rlprintroot{display:block!important}",
"}",
DOC_CSS
  ].join("\n"),document.head);
  st.id="rlstyle";
}

function say(txt){UI.msg=txt||"";if(els.msg)els.msg.textContent=UI.msg;}
function entryCount(){return cur().entries.length;}
function updateButtons(){
  const txt="Repair log ("+entryCount()+")";
  if(btnOpen){btnOpen.textContent=txt;btnOpen.setAttribute("aria-pressed",UI.open?"true":"false");}
  if(btnBench){btnBench.textContent=txt;btnBench.setAttribute("aria-pressed",UI.open?"true":"false");}
}

/* Rings on the board: one per logged leg, the latest entry for that leg deciding the colour */
function drawRings(){
  if(!marksG)return;
  marksG.textContent="";
  if(!ST.show)return;
  const by=new Map();
  cur().entries.forEach(e=>legsOf(e).forEach(l=>{by.set(legKeyOf(l.chip,l.rect,l.pin),e.result);}));   // later entries overwrite earlier ones
  by.forEach((res,key)=>{
    const rec=LEGKEY[key];if(!rec)return;
    const g=el("g",{class:"rl-mk "+res,"data-leg":key,"data-result":res},marksG);
    el("circle",{class:"rl-halo",cx:rec.x,cy:rec.y,r:3.7},g);
    el("circle",{class:"rl-ring",cx:rec.x,cy:rec.y,r:3.7},g);
  });
}

/* Show a leg on the board: pick it (ring, readout, pop-up) and bring it into the free part of the window */
function showLeg(c,r,p){
  const rec=LEGKEY[legKeyOf(c,r,p)];if(!rec)return;
  pickLeg(rec,false);
  if(UI.open&&!wide())closePanel(false);              // on a phone the sheet would hide the board
  S.glide=null;
  const sr=svg.getBoundingClientRect(), win={w:document.documentElement.clientWidth||innerWidth,h:document.documentElement.clientHeight||innerHeight};
  let L=Math.max(0,sr.left), R=Math.min(win.w,sr.right), T=Math.max(0,sr.top), B=Math.min(win.h,sr.bottom);
  if(wide()&&UI.open)L=Math.max(L,panel.getBoundingClientRect().right+8);
  const ib=$("infobox");
  if(wide()&&S.open&&$("infopanel")&&!$("infopanel").hidden&&ib){const q=ib.getBoundingClientRect();if(q.width>0&&q.left>L+120)R=Math.min(R,q.left-8);}
  if(!wide()&&S.open){B=Math.min(B,win.h*0.4);}
  const tx=(L+R)/2, ty=(T+B)/2, w=Math.min(V.w,300), hh=w*VB.h/VB.w;
  let dl=sr.left,dt=sr.top,dw=sr.width,dh=sr.height;
  if(BENCH.on){const sc=Math.min(sr.width/w,sr.height/hh);dw=w*sc;dh=hh*sc;dl=sr.left+(sr.width-dw)/2;dt=sr.top+(sr.height-dh)/2;}
  if(!(dw>0&&dh>0))return;
  setView(rec.x-(tx-dl)/dw*w,vy(rec.y)-(ty-dt)/dh*hh,w);
}

/* ---------- Building the panel ---------- */
function build(){
  css();
  panel=h("div","",null,document.body);
  panel.id="rlpanel";panel.hidden=true;panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","false");panel.setAttribute("aria-label","Repair log");
  const bar=h("div","rl-bar",null,panel);
  h("strong","","Repair log",bar);
  els.close=h("button","","Close",bar);els.close.id="rl-close";els.close.addEventListener("click",()=>closePanel(true));
  const body=els.body=h("div","rl-body",null,panel);body.id="rl-body";
  h("p","rl-priv",PRIVACY,body).id="rl-priv";

  const lr=h("div","rl-logrow",null,body);
  const lab=h("label","","Log:",lr);lab.setAttribute("for","rl-select");
  els.sel=h("select","",null,lr);els.sel.id="rl-select";
  els.sel.addEventListener("change",()=>{ST.cur=els.sel.value;cancelEdit();UI.editName=null;save();refresh(true);});
  h("span","rl-brk",null,lr);
  const nb=h("button","","New log",lr);nb.id="rl-new";nb.addEventListener("click",()=>askName("new"));
  const rb=h("button","","Rename",lr);rb.id="rl-rename";rb.addEventListener("click",()=>askName("rename"));
  const db=els.del=h("button","","Delete log",lr);db.id="rl-del";
  twoStep(db,"Delete log",()=>deleteLog());
  const nm=els.nameRow=h("div","rl-name",null,body);nm.hidden=true;
  els.nameIn=h("input","rl-in",null,nm);els.nameIn.id="rl-namein";els.nameIn.type="text";els.nameIn.maxLength=MAX.name;els.nameIn.setAttribute("aria-label","Name of the log");
  els.nameOk=h("button","primary","OK",nm);els.nameOk.id="rl-nameok";els.nameOk.addEventListener("click",nameDone);
  const nc=h("button","","Cancel",nm);nc.id="rl-namecancel";nc.addEventListener("click",()=>{UI.editName=null;nm.hidden=true;});
  els.nameIn.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();nameDone();}});

  const sh=h("label","rl-show",null,body);
  els.show=h("input","",null,sh);els.show.type="checkbox";els.show.id="rl-show";
  sh.appendChild(document.createTextNode("Show on board (a ring on each pin you have logged)"));
  els.show.addEventListener("change",()=>{ST.show=els.show.checked;save();drawRings();});

  els.hint=h("p","rl-hint","Nothing written down yet. Add a check below, or pick a pin on the board and press Good, Bad or Not sure in its pop-up.",body);els.hint.id="rl-hint";
  els.list=h("ol","rl-list",null,body);els.list.id="rl-list";

  const th=h("div","rl-think",null,body);
  const tl=h("label","","What I think now",th);tl.setAttribute("for","rl-think");
  els.think=h("textarea","rl-in",null,th);els.think.id="rl-think";els.think.rows=3;els.think.maxLength=MAX.think;
  els.think.addEventListener("input",()=>{cur().think=els.think.value;save();});

  const fm=els.form=h("div","rl-form",null,body);fm.id="rl-form";
  els.formHead=h("h3","","Add a check",fm);
  const g=h("div","rl-f",null,fm);
  const wl=h("label","","Where",g);wl.setAttribute("for","rl-where");
  const wc=h("div","",null,g);
  els.where=h("input","rl-in",null,wc);els.where.id="rl-where";els.where.type="text";els.where.maxLength=MAX.where;els.where.placeholder="For example: Processor pin 6";
  els.use=h("button","rl-use","Use the picked pin",wc);els.use.id="rl-use";
  els.use.addEventListener("click",()=>{if(!fillPicked())say("Pick a pin on the board first (click a leg), then press this again.");else say("");});
  h("span","rl-lab","Tool",g);
  const tb=h("div","rl-btns",null,g);tb.setAttribute("role","group");tb.setAttribute("aria-label","Tool");
  els.tools={};
  Object.keys(TOOLS).forEach(k=>{const b=h("button","rl-tool",TOOLS[k],tb);b.id="rl-tool-"+k;b.setAttribute("data-t",k);b.setAttribute("aria-pressed","false");
    b.addEventListener("click",()=>{UI.form.tool=UI.form.tool===k?"":k;paintForm();});els.tools[k]=b;});
  const sl=h("label","","Setting",g);sl.setAttribute("for","rl-setting");
  els.setting=h("input","rl-in",null,g);els.setting.id="rl-setting";els.setting.type="text";els.setting.maxLength=MAX.text;els.setting.placeholder="For example: 20 V range, or 1 µs per division";
  const sw=h("label","","I saw",g);sw.setAttribute("for","rl-saw");
  els.saw=h("input","rl-in",null,g);els.saw.id="rl-saw";els.saw.type="text";els.saw.maxLength=MAX.text;els.saw.placeholder="For example: steady 4.9 V";
  h("span","rl-lab","Result",g);
  const rbx=h("div","rl-btns",null,g);rbx.setAttribute("role","group");rbx.setAttribute("aria-label","Result");
  els.res={};
  Object.keys(RES).forEach(k=>{const b=h("button","rl-res",RES[k],rbx);b.id="rl-res-"+k;b.setAttribute("data-r",k);b.setAttribute("aria-pressed","false");
    b.addEventListener("click",()=>{UI.form.result=UI.form.result===k?"":k;paintForm();});els.res[k]=b;});
  const ad=h("div","rl-add",null,fm);
  els.add=h("button","primary","Add",ad);els.add.id="rl-add";els.add.addEventListener("click",submitForm);
  els.cancel=h("button","","Cancel",ad);els.cancel.id="rl-cancel";els.cancel.hidden=true;els.cancel.addEventListener("click",()=>{cancelEdit();say("");});
  [els.where,els.setting,els.saw].forEach(i=>i.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();submitForm();}}));

  const out=h("div","rl-out",null,body);
  const mk=(id,txt,fn)=>{const b=h("button","",txt,out);b.id=id;b.addEventListener("click",fn);return b;};
  mk("rl-print","Print",doPrint);
  mk("rl-save","Save a copy",doSave);
  mk("rl-copy","Copy as text",doCopy);
  mk("rl-open","Open a saved copy",()=>{els.file.value="";els.file.click();});
  els.file=h("input","rl-file",null,body);els.file.type="file";els.file.id="rl-file";els.file.accept=".html,.htm,.json,application/json,text/html";els.file.setAttribute("aria-label","Open a saved repair log");els.file.tabIndex=-1;
  els.file.addEventListener("change",()=>{const f=els.file.files&&els.file.files[0];if(f)openFile(f);});
  els.msg=h("p","rl-msg",null,body);els.msg.id="rl-msg";els.msg.setAttribute("role","status");
  els.text=h("textarea","rl-in rl-text",null,body);els.text.id="rl-text";els.text.readOnly=true;els.text.hidden=true;els.text.setAttribute("aria-label","The log as plain text, to copy by hand");
  panel.addEventListener("keydown",e=>{e.stopPropagation();},false);   // keys typed in the panel are not the page's shortcuts (the L key and Escape are handled in the capture handler before this)
}

/* A button that needs a second press within 3 seconds, with no browser dialog */
function twoStep(btn,label,fn){
  let t=0;
  const reset=()=>{if(t){clearTimeout(t);t=0;}btn.textContent=label;};
  btn.addEventListener("click",()=>{
    if(t){reset();fn();return;}
    btn.textContent="Really delete?";
    t=setTimeout(()=>{t=0;btn.textContent=label;},3000);
  });
  btn._reset=reset;
}

function refresh(logChanged){
  const log=cur();
  els.sel.textContent="";
  ST.logs.forEach(l=>{const o=h("option","",l.name,els.sel);o.value=l.id;if(l.id===ST.cur)o.selected=true;});
  els.show.checked=ST.show;
  els.del.disabled=false;
  if(els.del._reset)els.del._reset();
  els.hint.hidden=log.entries.length>0;
  els.list.textContent="";
  log.entries.forEach((e,i)=>els.list.appendChild(itemFor(e,i)));
  if(logChanged||document.activeElement!==els.think)els.think.value=log.think;
  paintForm();
  updateButtons();
  drawRings();
}
function itemFor(e,i){
  const li=h("li","rl-item"),hasLeg=legsOf(e).length>0;
  li.setAttribute("data-id",e.id);
  const go=h(hasLeg?"button":"div","rl-go",null,li);
  if(hasLeg){go.type="button";go.title="Show this pin on the board";}
  h("span","rl-n",String(i+1),go);
  const m=h("span","rl-mark "+e.result,MARK[e.result],go);m.setAttribute("role","img");m.setAttribute("aria-label",RES[e.result]);m.title=RES[e.result];
  const tx=h("span","rl-txt",null,go);
  const ti=h("span","rl-title",e.where||"(place not written)",tx);
  if(e.src==="fault")h("span","rl-tag","from Find a fault",ti);
  const sec=secondLine(e);
  if(sec)h("span","rl-sub",sec,tx);
  h("span","rl-time",stamp(e.t),go);
  if(hasLeg)go.addEventListener("click",()=>{const l=legsOf(e)[0];showLeg(l.chip,l.rect,l.pin);});
  const ac=h("div","rl-acts",null,li);
  const eb=h("button","","Edit",ac);eb.setAttribute("data-act","edit");eb.addEventListener("click",()=>startEdit(e.id));
  const db=h("button","","Delete",ac);db.setAttribute("data-act","delete");
  twoStep(db,"Delete",()=>{const log=cur(),k=log.entries.findIndex(x=>x.id===e.id);if(k>=0){log.entries.splice(k,1);if(UI.form.edit===e.id)cancelEdit();save();refresh(false);}});
  return li;
}

/* ---------- The form ---------- */
function paintForm(){
  const f=UI.form;
  Object.keys(els.tools).forEach(k=>els.tools[k].setAttribute("aria-pressed",f.tool===k?"true":"false"));
  Object.keys(els.res).forEach(k=>els.res[k].setAttribute("aria-pressed",f.result===k?"true":"false"));
  const editing=f.edit!=null;
  const log=cur(), idx=editing?log.entries.findIndex(x=>x.id===f.edit):-1;
  els.formHead.textContent=editing&&idx>=0?"Change check "+(idx+1):"Add a check";
  els.add.textContent=editing?"Save changes":"Add";
  els.cancel.hidden=!editing;
}
function resetForm(){
  UI.form={tool:UI.form.tool,result:"",link:null,linkText:"",edit:null};
  els.where.value="";els.setting.value="";els.saw.value="";
  paintForm();
}
function cancelEdit(){if(UI.form.edit!=null){UI.form={tool:"",result:"",link:null,linkText:"",edit:null};els.where.value="";els.setting.value="";els.saw.value="";}paintForm();}
function fillPicked(){
  const pp=pickedPin();if(!pp)return false;
  els.where.value=pp.text;UI.form.link={chip:pp.chip,rect:pp.rect,pin:pp.pin};UI.form.linkText=pp.text;
  return true;
}
function startEdit(id){
  const e=cur().entries.find(x=>x.id===id);if(!e)return;
  UI.form={tool:e.tool,result:e.result,link:e.chip!==undefined?{chip:e.chip,rect:e.rect,pin:e.pin}:null,linkText:e.where,edit:id};
  els.where.value=e.where;els.setting.value=e.setting;els.saw.value=e.saw;
  paintForm();say("");
  scrollToField(els.form);
  els.where.focus({preventScroll:true});
}
function submitForm(){
  const f=UI.form, where=els.where.value.trim(), setting=els.setting.value.trim(), saw=els.saw.value.trim();
  if(!where&&!saw&&!setting){say("Write where you checked, or what you saw, first.");return;}
  const log=cur();
  const o={where:where.slice(0,MAX.where),tool:f.tool,setting:setting.slice(0,MAX.text),saw:saw.slice(0,MAX.text),result:f.result||"unsure"};
  if(f.link&&f.linkText===where&&legOk(f.link.chip,f.link.rect,f.link.pin)){o.chip=f.link.chip;o.rect=f.link.rect;o.pin=f.link.pin;}
  if(f.edit!=null){
    const e=log.entries.find(x=>x.id===f.edit);
    if(e){
      ["chip","rect","pin"].forEach(k=>{delete e[k];});
      Object.assign(e,o);
      if(o.chip===undefined&&where!==f.linkText&&e.legs)delete e.legs;
    }
    UI.form={tool:"",result:"",link:null,linkText:"",edit:null};
  }else{
    if(log.entries.length>=MAX.entries){say("This log is full ("+MAX.entries+" checks). Start a new log.");return;}
    o.id=uid();o.t=Date.now();log.entries.push(o);
    UI.form={tool:f.tool,result:"",link:null,linkText:"",edit:null};
  }
  els.where.value="";els.setting.value="";els.saw.value="";
  save();say("");refresh(false);
  if(f.edit==null)scrollToEnd();
}
function scrollToField(node){                         // scroll the panel only, never the page
  const b=els.body;if(!b||!node)return;
  const br=b.getBoundingClientRect(), nr=node.getBoundingClientRect();
  b.scrollTop+=nr.top-br.top-8;
}
function scrollToEnd(){const li=els.list.lastChild;if(li){const b=els.body,br=b.getBoundingClientRect(),nr=li.getBoundingClientRect();if(nr.bottom>br.bottom||nr.top<br.top)b.scrollTop+=nr.bottom-br.bottom+8;}}

/* ---------- Logs: new, rename, delete ---------- */
function askName(mode){
  UI.editName=mode;
  els.nameRow.hidden=false;
  els.nameIn.value=mode==="rename"?cur().name:"Log "+(ST.logs.length+1);
  els.nameIn.focus({preventScroll:true});els.nameIn.select();
}
function nameDone(){
  const v=els.nameIn.value.trim().slice(0,MAX.name);
  if(!v){say("Give the log a name first.");return;}
  if(UI.editName==="rename"){cur().name=v;}
  else if(UI.editName==="new"){
    if(ST.logs.length>=MAX.logs){say("That is the most logs this page keeps ("+MAX.logs+").");return;}
    const l=newLog(v);ST.logs.push(l);ST.cur=l.id;cancelEdit();
  }
  UI.editName=null;els.nameRow.hidden=true;say("");save();refresh(true);
}
function deleteLog(){
  const i=ST.logs.findIndex(l=>l.id===ST.cur);if(i<0)return;
  ST.logs.splice(i,1);
  if(!ST.logs.length)ST.logs.push(newLog("My console"));
  ST.cur=ST.logs[Math.min(i,ST.logs.length-1)].id;
  cancelEdit();save();say("");refresh(true);
}

/* ---------- Print, save, copy, open ---------- */
const BLOCKED="Printing did not start here. Press Save a copy, then open the saved file in your browser and print it from there.";
function clearPrint(){["rlprintroot","rlpagestyle"].forEach(i=>{const r=document.getElementById(i);if(r)r.remove();});document.documentElement.classList.remove("rl-pr");}
function doPrint(){
  say("");
  try{
    clearPrint();
    h("style","","@page{size:A4 portrait;margin:14mm}",document.head).id="rlpagestyle";   // A4 for this print only (the check sheets set their own)
    const root=h("div","",null,document.body);root.id="rlprintroot";root.appendChild(docNodes(cur()));
    document.documentElement.classList.add("rl-pr");
    let started=false;
    const on=()=>{started=true;};
    window.addEventListener("beforeprint",on,{once:true});
    const done=()=>{window.removeEventListener("afterprint",done);clearPrint();};
    window.addEventListener("afterprint",done);
    window.print();
    window.removeEventListener("beforeprint",on);
    if(!started){window.removeEventListener("afterprint",done);clearPrint();say(BLOCKED);}
  }catch(e){clearPrint();say(BLOCKED);}
}
async function doSave(){
  say("");
  const log=cur();
  let html;
  try{html=fileHtml(log);}catch(e){say("The copy could not be made.");return;}
  const name=fileName(log), blob=new Blob([html],{type:"text/html;charset=utf-8"});
  let dl=null;
  try{dl=await SNAP_DL;}catch(e){}
  if(dl){
    try{await dl.save({filename:name,data:blob});say("Saved as "+name+". Keep the file somewhere safe.");}
    catch(e){if(!(e&&e.code==="declined"))say("Saving is not available here. Use Copy as text instead.");}
    return;
  }
  const url=URL.createObjectURL(blob), a=document.createElement("a");   // plain browsers: an ordinary download
  a.href=url;a.download=name;a.hidden=true;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),4000);
  say("Saved as "+name+". Keep the file somewhere safe.");
}
function doCopy(){
  const txt=logText(cur()), ta=els.text;
  ta.value=txt;ta.hidden=true;
  const done=()=>say("Copied. Paste it into a forum post or an AI chat.");
  const refused=()=>{say("The browser would not copy it. Select the text below and copy it by hand.");ta.hidden=false;try{ta.focus({preventScroll:true});ta.select();}catch(e){}};
  try{
    const cb=typeof navigator!=="undefined"?navigator.clipboard:null;
    if(!cb||!cb.writeText){refused();return;}
    const pr=cb.writeText(txt);
    if(pr&&pr.then)pr.then(done,refused);else done();
  }catch(e){refused();}
}
const BADFILE="That file is not a repair log saved from this page, so nothing was added.";
function parseFile(text,name){                        // -> {log} or {err}
  let o=null;
  try{
    const t=text.replace(/^﻿/,"");
    if(/\.json$/i.test(name)||/^\s*\{/.test(t))o=JSON.parse(t);
    else{
      const doc=new DOMParser().parseFromString(t,"text/html");   // scripts in it do not run
      const s=doc.getElementById("ti99-repairlog");
      if(!s||(s.getAttribute("type")||"").toLowerCase()!=="application/json")return {err:BADFILE};
      o=JSON.parse(s.textContent);
    }
  }catch(e){return {err:BADFILE};}
  if(!o||typeof o!=="object"||o.format!==FORMAT||o.v!==VER)return {err:BADFILE};
  return cleanLog(o,false);
}
async function openFile(f){
  say("");
  if(f.size>MAX.file){say("That file is too big to be a repair log, so nothing was added.");return;}
  let text="";
  try{text=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result));r.onerror=()=>no(r.error);r.readAsText(f);});}
  catch(e){say("That file could not be read, so nothing was added.");return;}
  const r=parseFile(text,f.name||"");
  if(r.err){say(r.err);return;}
  if(ST.logs.length>=MAX.logs){say("That is the most logs this page keeps ("+MAX.logs+"), so nothing was added.");return;}
  let name=r.log.name;
  if(ST.logs.some(l=>l.name===name)){let n=2;while(ST.logs.some(l=>l.name===r.log.name+" ("+n+")"))n++;name=r.log.name+" ("+n+")";}
  r.log.name=name.slice(0,MAX.name);
  ST.logs.push(r.log);ST.cur=r.log.id;cancelEdit();save();refresh(true);
  say("Opened \""+r.log.name+"\" as a new log with "+r.log.entries.length+(r.log.entries.length===1?" check.":" checks."));
}

/* ---------- Open, close, keys ---------- */
function openPanel(focus){
  UI.from=document.activeElement;
  const was=UI.open;
  UI.open=true;panel.hidden=false;ST.open=true;save();
  document.body.classList.add("rl-open");
  updateButtons();
  if(!was)relayout();
  if(!was&&focus!==false&&els.close&&els.close.focus)els.close.focus({preventScroll:true});
}
function closePanel(giveFocus){
  if(!UI.open)return;
  const inside=insideNode(panel,document.activeElement);
  UI.open=false;panel.hidden=true;ST.open=false;save();
  document.body.classList.remove("rl-open");
  updateButtons();
  relayout();
  if(giveFocus||inside){const b=BENCH.on?btnBench:btnOpen;if(b&&b.focus&&b.offsetParent!==null)try{b.focus({preventScroll:true});}catch(e){}else if(svg.focus)try{svg.focus({preventScroll:true});}catch(e){}}
}
function relayout(){                                   // the page's width changed: put the pop-up and the view right again
  if(wide()&&!BENCH.on&&S.open){placePanel();keepPartClear();}
  if(typeof drawLayoutSoon==="function"&&BENCH.on)drawLayoutSoon();
}
function toggle(){if(UI.open)closePanel(true);else openPanel(true);}
function onKey(e){
  if(e.target&&insideNode($("tvbox"),e.target))return;   // the TV box takes every key for the emulated computer
  if(e.key==="Escape"){
    if(!UI.open)return;
    const inPanel=insideNode(panel,e.target);
    if(inPanel&&UI.editName){UI.editName=null;els.nameRow.hidden=true;e.preventDefault();e.stopImmediatePropagation();return;}
    if(!inPanel){                                       // not typing in the panel: the page's own Escape jobs come first (menus, pop-up, Find a fault, Place parts)
      if(MENUS.some(menuIsOpen)||S.open||(FG&&FG.on)||(PL&&PL.tipRef)||(PL&&PL.open&&insideNode($("placepanel"),e.target)))return;
    }
    e.preventDefault();e.stopImmediatePropagation();
    closePanel(true);
    return;
  }
  if((e.key==="l"||e.key==="L")&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.repeat){
    if(benchTyping(e.target))return;
    e.preventDefault();toggle();
  }
}

/* ---------- Hooks used by index.html ---------- */
function logReading(result){                           // the pop-up's Good / Bad / Not sure
  const pp=pickedPin();if(!pp)return;
  if(UI.form.edit!=null)cancelEdit();
  resetForm();
  fillPicked();UI.form.result=result;
  paintForm();say("");
  openPanel(false);
  scrollToField(els.form);
  els.setting.focus({preventScroll:true});
}
function pinRow(box,p,rect,pin){                       // fills the "Log a reading" row of the pin pop-up (always the same height, so the pinout below never jumps)
  box.textContent="";
  const line=h("div","pl-line1",null,box);
  h("span","pl-head","Log a reading",line);
  ["good","bad","unsure"].forEach(k=>{const b=h("button","",RES[k],line);b.id="pinlog-"+k;b.setAttribute("data-r",k);b.disabled=pin==null;b.addEventListener("click",()=>logReading(k));});
  h("div","pl-line",pin==null?"Pick a pin on the chip first.":"Opens your repair log with this pin filled in. Nothing is saved until you press Add.",box);
}
function fromFault(s,kind){                             // Find a fault: Good or Bad on a step
  const result=kind==="good"?"good":kind==="bad"?"bad":null;
  if(!result||!s)return;
  const log=cur();
  let legs=[];
  try{legs=fgTargets(s.where).filter(t=>!t.amb).map(t=>({chip:t.id,rect:t.ri,pin:t.pin}));}catch(e){legs=[];}
  const tool=own(TOOLS,s.tool)?s.tool:"";
  const old=log.entries.find(x=>x.src==="fault"&&x.step===s.id);
  if(old){old.result=result;old.t=Date.now();old.tool=tool;if(legs.length)old.legs=legs;}
  else{
    const o={id:uid(),t:Date.now(),where:String(s.title||"").slice(0,MAX.where),tool:tool,setting:"",saw:"",result:result,src:"fault",step:String(s.id).slice(0,40)};
    if(legs.length){o.chip=legs[0].chip;o.rect=legs[0].rect;o.pin=legs[0].pin;o.legs=legs;}
    log.entries.push(o);
  }
  save();refresh(false);
}

/* ---------- Start ---------- */
function init(){
  load();
  build();
  marksG=el("g",{id:"logmarks","pointer-events":"none"},flip);
  const top=$("userlines");if(top&&top.parentNode===flip)flip.insertBefore(marksG,top);   // under the user's own lines, above everything else
  btnOpen=$("menu-log");
  if(btnOpen){btnOpen.addEventListener("click",toggle);const w=$("logwrap");if(w)w.hidden=false;}
  const bar=$("benchbar");
  if(bar){
    btnBench=h("button","","Repair log (0)");btnBench.id="benchlog";btnBench.type="button";btnBench.title="Repair log (L key)";btnBench.setAttribute("aria-pressed","false");
    btnBench.addEventListener("click",toggle);
    const ex=$("benchexit");bar.insertBefore(btnBench,ex||null);
  }
  document.addEventListener("keydown",onKey,true);      // capture, wired after Snapshot's and Draw's, so they keep their own Escape first
  refresh(true);
  if(ST.open)openPanel(false);
  if(S.open)render();                                  // a pop-up restored before this script loaded gets its Log a reading row
}
window.RLOG={
  fault:fromFault,pinRow:pinRow,open:()=>openPanel(true),close:()=>closePanel(true),isOpen:()=>UI.open,
  text:()=>logText(cur()),fileHtml:()=>fileHtml(cur()),docNodes:()=>docNodes(cur()),current:()=>cur(),state:()=>ST,KEY:KEY,legOk:legOk
};
init();
})();
