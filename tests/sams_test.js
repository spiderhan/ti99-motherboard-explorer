// Tests the SAMS working-console readings (sams.js): the data, the lines under a picked pin, the pin list column, and the page without the data. Same small fake DOM as xcheck_test.js.
const fs=require('fs');global.window=global;
const byId={};
class El{
  constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.style={};this.handlers={};this._cls=new Set();this.parent=null;this._id="";this.hidden=false;this.disabled=false;this.dataset={};this.focused=false;
    const self=this;this.classList={toggle(c,on){if(on===undefined)on=!self._cls.has(c);on?self._cls.add(c):self._cls.delete(c);return on;},add(c){self._cls.add(c);},remove(c){self._cls.delete(c);},contains(c){return self._cls.has(c);}};}
  set className(v){this._cls=new Set(String(v).split(/\s+/).filter(Boolean));} get className(){return [...this._cls].join(" ");}
  set id(v){this._id=v;byId[v]=this;} get id(){return this._id;}
  get parentNode(){return this.parent;}
  setAttribute(k,v){this.attrs[k]=String(v);if(k==="class")this.className=v;if(k==="id")this.id=v;} getAttribute(k){return k in this.attrs?this.attrs[k]:null;}
  appendChild(c){c.parent=this;this.children.push(c);return c;} append(...cs){cs.forEach(c=>this.appendChild(typeof c==="string"?new TextNode(c):c));}
  set textContent(v){this.children=[];if(v!==""&&v!=null)this.children.push(new TextNode(String(v)));} get textContent(){return this.children.map(c=>c.textContent).join("");}
  addEventListener(t,f){(this.handlers[t]=this.handlers[t]||[]).push(f);}
  fire(t,ev){const e=Object.assign({key:"",preventDefault(){e.prevented=true;},stopPropagation(){},target:this},ev||{});for(let n=this;n;n=n.parent)(n.handlers[t]||[]).forEach(f=>f(e));return e;}   // bubbles
  focus(){this.focused=true;global.__focus=this;} blur(){this.focused=false;}
  scrollIntoView(){(global.__scrolled=global.__scrolled||[]).push(this.id||this.tag);}
  getBoundingClientRect(){return {left:0,top:0,width:1000,height:410};}
  querySelector(){return new El("x");} querySelectorAll(){return [];}
  getContext(){return {createImageData:()=>({data:{buffer:new ArrayBuffer(320*240*4)}}),putImageData(){}};}
  find(pred,out=[]){if(pred(this))out.push(this);this.children.forEach(c=>c.find&&c.find(pred,out));return out;}
}
class TextNode{constructor(t){this.text=t;} get textContent(){return this.text;}}
const docH={};
global.document={getElementById:id=>byId[id]||(byId[id]=Object.assign(new El("div"),{_id:id})),createElement:t=>new El(t),createElementNS:(n,t)=>new El(t),createTextNode:t=>new TextNode(t),querySelectorAll:()=>[],
  addEventListener(t,f){(docH[t]=docH[t]||[]).push(f);},fire(t,ev){const e=Object.assign({key:"",preventDefault(){}},ev||{});(docH[t]||[]).forEach(f=>f(e));}};
global.requestAnimationFrame=()=>{};const store={};global.localStorage={getItem:k=>(k in store?store[k]:null),setItem(k,v){store[k]=String(v);}};
Object.defineProperty(global,"navigator",{value:{clipboard:{writeText:()=>Promise.resolve()}},configurable:true,writable:true});global.matchMedia=()=>({matches:false});
require(__dirname+'/../pins.js');
global.TI99=require(__dirname+'/../core.js');
require(__dirname+'/../nets.js');require(__dirname+'/../sams.js');
global.fs_html=fs.readFileSync(__dirname+'/../index.html','utf8');
const SRC=fs.readFileSync(__dirname+'/.page-script.js','utf8');
let bad=0;global.__t=(c,m)=>{if(!c){bad++;console.log("FAIL",m);}else console.log("ok  ",m);};

// ---- the data itself, read straight from the file
const SAMS=require(__dirname+'/../sams.js'), NETS=require(__dirname+'/../nets.js');
{
  const known=new Set();for(const n in NETS.nets)for(const p of NETS.nets[n])known.add(p[0]+'.'+p[1]);for(const p of NETS.nc)known.add(p[0]+'.'+p[1]);
  __t(!!SAMS&&!!SAMS.pins&&!!SAMS.key&&!!SAMS.waveforms&&!!SAMS.conditions&&global.SAMSREAD===SAMS,"sams.js loads and sets window.SAMSREAD");
  const keys=Object.keys(SAMS.pins);
  __t(keys.length>500&&keys.every(k=>known.has(k)),"every key is a real REF.PIN in nets.js ("+keys.length+" pins)");
  __t(keys.every(k=>NETS.parts[k.split('.')[0]]&&/^U\d+$/.test(k.split('.')[0])),"only chips (U numbers) that exist in nets.js are kept; the power board is left out");
  __t(!keys.some(k=>/^U[1-4]\./.test(k)),"no U1 to U4 pins");
  __t(SAMS.pins['U600.27'].s==='H'&&SAMS.pins['U600.27'].v==='11.84V',"U600.27 is H with 11.84V");
  __t(SAMS.pins['U601.3'].s==='L',"U601.3 is L");
  __t(SAMS.pins['U607.1'].s==='H',"U607.1 is H");
  __t(SAMS.pins['U600.28'].s==='H'&&SAMS.pins['U600.28'].v==='2.18V'&&SAMS.pins['U600.28'].dis===true,"U600.28: chart H, 2.18V, marked as differing from its drawing");
  __t(SAMS.pins['U300.34'].s==='H'&&SAMS.pins['U300.34'].fn===9,"U300.34 keeps its footnote 9");
  __t(SAMS.pins['U100.5'].v==='varies'&&SAMS.pins['U100.5'].b===true,"U100.5 'VARIES' is kept and marked as taken in BASIC");
  __t(SAMS.pins['U109.3'].b===true&&!SAMS.pins['U600.8'].b,"U102 voltages are marked BASIC, U600 ones are not");
  __t(Object.keys(SAMS.fnPlain).length===11&&Object.keys(SAMS.key).filter(k=>/^\(\d+\)$/.test(k)).length===11,"all 11 footnotes have a plain wording");
  __t(keys.every(k=>(SAMS.pins[k].wf||[]).every(id=>SAMS.waveforms[id]&&SAMS.waveforms[id].sure)),"pins are tied only to scope pictures whose target is sure");
  __t(SAMS.pins['U600.43'].vq===true&&SAMS.pins['U600.8'].vq===false,"faint decimal points are flagged");
  __t(!/<img|\.png|\.jpg/.test(fs.readFileSync(__dirname+'/../sams.js','utf8')),"no picture is referred to in sams.js");
}
__t(/<script src="crosscheck.js"><\/script>\s*<script src="sams.js"><\/script>/.test(global.fs_html),"sams.js is loaded right after crosscheck.js");

const main=String.raw`
const info=document.getElementById("info");
const groups=()=>info.find(e=>e.classList.contains("pinp"));
const pin=n=>groups().find(g=>g.attrs["aria-label"].startsWith("Pin "+n+","));
const lines=()=>info.find(e=>e.classList.contains("samsread")).map(e=>e.textContent);
const detail=()=>document.getElementById("pindetail").textContent;
t(SR&&SR.pins["U600.27"].v==="11.84V","the page has the data");
S.sel="cpu";render();
t(lines().length===0,"nothing shown before a pin is picked");
pin(27).fire("click");
t(lines().length===1&&lines()[0]==="Working console (SAMS, title screen): high, 11.84 V on a meter.","processor pin 27 shows the SAMS line -> "+lines().join(" | "));
t(detail().startsWith("Pin 27, VDD"),"the usual pin text is still first");
pin(8).fire("click");
t(lines().length===2&&lines()[0]==="Working console (SAMS, title screen): pulsing, 2.27 V on a meter."&&/^Scope \(SAMS\): about 17 V from bottom to top, 0\.2 µs per division, /.test(lines()[1])&&!/differ/.test(lines()[1]),"processor pin 8: reading and scope line -> "+lines().join(" | "));
pin(28).fire("click");
t(lines().length===2&&lines()[0]==="Working console (SAMS, title screen): high, 2.18 V on a meter."&&/2 µs per division \(printed 2 µs here/.test(lines()[1])&&/\(SAMS's chart and drawing differ here\)$/.test(lines()[1]),"processor pin 28: both shown, flagged as differing -> "+lines().join(" | "));
pin(6).fire("mouseenter");
t(lines().length>=1&&/^Working console/.test(lines()[0]),"hovering a pin also shows its line");
pin(6).fire("mouseleave");
// pin list column
{const th=info.find(e=>e.tag==="th"&&e.textContent==="Working console");t(th.length===1,"the pin list has a Working console column");
 const rows=info.find(e=>e.classList.contains("pinlist"))[0].find(e=>e.tag==="tr").slice(1), r27=rows.find(r=>r.children[0].textContent==="27");
 t(r27.children[4].textContent==="H 11.84 V","pin 27 in the list: "+r27.children[4].textContent);
 const r8=rows.find(r=>r.children[0].textContent==="8");t(r8.children[4].textContent==="P 2.27 V","pin 8 in the list: "+r8.children[4].textContent);
 t(rows.every(r=>r.children.length===5),"every row has the extra cell");}
t(info.find(e=>e.classList.contains("pinsrc")&&/SAMS Computerfacts manual/.test(e.textContent)).length===1,"one source line names the SAMS manual and the conditions");
// footnote wording, BASIC wording, faint decimal point
S.sel="s9901";render();
t(PINCHIP.s9901&&groups().length>0,"the 9901 pinout is drawn");
pin(34).fire("click");
t(lines().length===2&&/^Working console \(SAMS, title screen\): high, but pulses while the 2 key is pressed, 5\.15 V on a meter\.$/.test(lines()[0])&&/taken while pressing the 2 key/.test(lines()[1]),"U300 pin 34: footnote in words, caption -> "+lines().join(" | "));
t(samsLines("U100",5)[0]==="Working console (SAMS, title screen): pulsing, reading varies on a meter (in BASIC).","U100 pin 5: varies, in BASIC");
t(samsLines("U600",43)[0].indexOf("0.98 V? on a meter")>0,"a faint decimal point gets a ?");
t(samsLines("U600",1).length>=0&&samsLines("U999",1).length===0,"an unknown chip gives no lines");
t(samsLines("U300",20)[1].indexOf("differ here")>0,"U300 pin 20 (plain H on the chart, pulses in the drawing) is flagged");
// a part whose U number is not known shows no SAMS line
{const un=P.find&&PARTS.find(p=>/^One of /.test(p.ref||""));
 if(un&&PINCHIP[un.id]){S.sel=un.id;render();pin(1)&&pin(1).fire("click");t(lines().length===0,"a part with no known U number shows no SAMS line");}else t(true,"(no such part to try)");}
// Live colours must not use SAMS
t(!/samsRec|samsLines|SR\./.test(String(paintPinoutLive)),"the Live colouring code does not read the SAMS data");
`;
const noS=String.raw`
const info=document.getElementById("info");
const groups=()=>info.find(e=>e.classList.contains("pinp"));
t(SR===null,"without sams.js the page builds and SR is null");
S.sel="cpu";render();
groups().find(g=>g.attrs["aria-label"].startsWith("Pin 27,")).fire("click");
t(S.pin===27&&info.find(e=>e.classList.contains("samsread")).length===0,"no SAMS line, the pin text is still there");
t(info.find(e=>e.tag==="th"&&e.textContent==="Working console").length===0,"no Working console column");
t(info.find(e=>e.classList.contains("pinsrc")&&/SAMS Computerfacts manual/.test(e.textContent)).length===0,"no SAMS source line");
t(info.find(e=>e.classList.contains("pinlist"))[0].find(e=>e.tag==="tr").every(r=>r.children.length===4),"the pin list has its four usual columns");
`;
function run(label,code,setup){
  try{ if(setup)setup(); if(byId.board)byId.board.children=[]; eval(SRC+"\n;"+code); }
  catch(e){console.log("FAIL EXCEPTION in "+label,e.stack.split("\n").slice(0,6).join("\n"));bad++;}
}
const T="const t=__t;";
run("main",T+main);
run("no sams",T+noS,()=>{delete global.SAMSREAD;});
console.log(bad?"sams test: "+bad+" failure(s)":"sams test: all good");process.exit(bad?1:0);
