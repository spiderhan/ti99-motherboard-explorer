// Tests the "What's inside" gate drawings under the pinout: pins come from PINS, each logic pin is drawn once, Try it logic against full truth tables, and clicks.
const fs=require('fs');global.window=global;
const byId={};
class El{
  constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.style={};this.handlers={};this._cls=new Set();this.parent=null;this._id="";this.hidden=false;this.disabled=false;this.dataset={};
    const self=this;this.classList={toggle(c,on){if(on===undefined)on=!self._cls.has(c);on?self._cls.add(c):self._cls.delete(c);},add(c){self._cls.add(c);},remove(c){self._cls.delete(c);},contains(c){return self._cls.has(c);}};}
  set className(v){this._cls=new Set(String(v).split(/\s+/).filter(Boolean));} get className(){return [...this._cls].join(" ");}
  set id(v){this._id=v;byId[v]=this;} get id(){return this._id;}
  setAttribute(k,v){this.attrs[k]=String(v);if(k==="class")this.className=v;if(k==="id")this.id=v;} getAttribute(k){return this.attrs[k];}
  appendChild(c){c.parent=this;this.children.push(c);return c;} append(...cs){cs.forEach(c=>this.appendChild(typeof c==="string"?new TextNode(c):c));}
  set textContent(v){this.children=[];if(v!==""&&v!=null)this.children.push(new TextNode(String(v)));} get textContent(){return this.children.map(c=>c.textContent).join("");}
  addEventListener(t,f){(this.handlers[t]=this.handlers[t]||[]).push(f);} fire(t,ev){(this.handlers[t]||[]).forEach(f=>f(ev||{key:"",preventDefault(){}}));}
  focus(){this.focused=true;} querySelector(){return new El("x");} querySelectorAll(){return [];}
  getContext(){return {createImageData:()=>({data:{buffer:new ArrayBuffer(320*240*4)}}),putImageData(){}};}
  find(pred,out=[]){if(pred(this))out.push(this);this.children.forEach(c=>c.find&&c.find(pred,out));return out;}
}
class TextNode{constructor(t){this.text=t;} get textContent(){return this.text;}}
global.document={getElementById:id=>byId[id]||(byId[id]=Object.assign(new El("div"),{_id:id})),createElement:t=>new El(t),createElementNS:(n,t)=>new El(t),createTextNode:t=>new TextNode(t),querySelectorAll:()=>[],addEventListener(){}};
global.requestAnimationFrame=()=>{};const store={};global.__store=store;global.localStorage={getItem:k=>(k in store?store[k]:null),setItem(k,v){store[k]=String(v);}};
global.__clip=null;global.__after=[];
Object.defineProperty(global,"navigator",{value:{clipboard:{writeText:txt=>{global.__clip=txt;return Promise.resolve();}}},configurable:true,writable:true});global.matchMedia=()=>({matches:false});
const PINS=require(__dirname+'/../pins.js');
global.fs_html=fs.readFileSync(__dirname+'/../index.html','utf8');
global.TI99=require(__dirname+'/../core.js');
let bad=0,passed=0;global.__t=(c,m)=>{if(!c){bad++;console.log("FAIL",m);}else passed++;};
const test=`
const info=document.getElementById("info");
const byid=id=>document.getElementById(id);
const gpins=()=>info.find(e=>e.classList.contains("gpin"));
const pgroups=()=>info.find(e=>e.classList.contains("pinp"));
const NONLOGIC=n=>n==="VCC"||n==="GND"||n==="NC";
// how to open each chip's card: board part id, and for the converter part which of its three chips
const GOPEN={SN74LS00:["l00a"],SN74LS03:["l03"],SN74LS04:["l04a"],SN74LS32:["l32a"],SN74LS74:["l74"],SN74LS194:["l194"],SN74LS156:["l156"],SN74LS367:["l367a"],SN74LS138:["dec"],SN74LS244:["l244"],SN74LS245:["mux","SN74LS245"],SN74LS373:["mux","SN74LS373"]};
const gOpen=key=>{const o=GOPEN[key];S.sel=o[0];S.pin=null;render();if(o[1]){S.mux=o[1];render();}};
const chips=Object.keys(GOPEN);
t(chips.length===12,"twelve chips are covered");

// (a) and (b): the drawing's pins come from PINS, and each logic pin is drawn once
for(const key of chips){
  gOpen(key);
  const data=PINS[key], gp=gpins(), seen={};
  t(info.find(e=>e.tag==="h4").some(h=>h.textContent==="What's inside"),key+": has a What's inside heading");
  let allMatch=true;
  gp.forEach(g=>{const n=+g.attrs["data-pin"], nm=g.attrs["data-name"], e=data.list.find(x=>x[0]===n);
    if(!e||e[1]!==nm){allMatch=false;console.log("FAIL "+key+": drawing says pin "+n+" is "+nm+", PINS says "+(e?e[1]:"nothing"));}
    seen[n]=(seen[n]||0)+1;});
  t(allMatch,key+": every pin number and name in the drawing is the same in PINS ("+gp.length+" labels)");
  const logic=data.list.filter(e=>!NONLOGIC(e[1]));
  const missing=logic.filter(e=>seen[e[0]]!==1).map(e=>e[0]+" "+e[1]+" x"+(seen[e[0]]||0));
  t(missing.length===0,key+": every logic pin appears exactly once"+(missing.length?" (wrong: "+missing.join(", ")+")":""));
  t(gp.length===logic.length,key+": no extra labels ("+gp.length+" labels, "+logic.length+" logic pins)");
  t(gp.every(g=>g.attrs.tabindex===0||g.attrs.tabindex==="0")&&gp.every(g=>g.attrs.role==="button"),key+": labels can be focused and are buttons");
  t(info.find(e=>e.classList.contains("gsay")).length===1,key+": one how-to-read sentence");
  const block={SN74LS74:1,SN74LS194:1,SN74LS156:1,SN74LS138:1,SN74LS373:1}[key];
  const txt=info.textContent;
  t(!!block===txt.indexOf("Drawn as a block: the gates inside are not shown.")>=0,key+": block note is shown exactly for block chips");
  }
// the converter part follows the chip choice
S.sel="mux";S.pin=null;render();S.mux="SN74LS245";render();const n245=gpins().length;S.mux="SN74LS373";render();const n373=gpins().length;S.mux="SN74LS244";render();const n244=gpins().length;
t(n245===18&&n373===18&&n244===18,"mux: drawing follows 245/373/244 ("+n245+","+n373+","+n244+" labels)");
S.mux="SN74LS244";render();t(gpins().some(g=>g.attrs["data-name"]==="1G*"),"mux with 244: drawing has the 244 enables");
S.mux="SN74LS245";render();t(gpins().some(g=>g.attrs["data-name"]==="DIR")&&!gpins().some(g=>g.attrs["data-name"]==="1G*"),"mux with 245: drawing has DIR, not the 244 enables");
S.sel="dec";render();t(gpins().some(g=>g.attrs["data-name"]==="G2A*"),"dec uses the 74LS138 drawing");

// (c) logic against full truth tables
const GL=GATELOGIC;
{ // 74LS00 NAND, each gate alone with the others held at the opposite
  let ok=true;
  for(const g of [1,2,3,4])for(const a of [0,1])for(const b of [0,1]){
    const i={};for(const h of [1,2,3,4]){i[h+"A"]=h===g?a:1-a;i[h+"B"]=h===g?b:1-b;}
    const o=GL.SN74LS00(i);if(o[g+"Y"]!==((a&&b)?0:1)){ok=false;console.log("FAIL 00 gate "+g+" "+a+b+" gave "+o[g+"Y"]);}
    for(const h of [1,2,3,4])if(h!==g&&o[h+"Y"]!==(((1-a)&&(1-b))?0:1))ok=false;}
  t(ok,"74LS00: NAND truth table, all 4 input pairs on all 4 gates");
  t(Object.keys(GL.SN74LS00({})).sort().join()==="1Y,2Y,3Y,4Y","74LS00: outputs are 1Y to 4Y");
}
{ let ok=true;for(const g of [1,2,3,4])for(const a of [0,1])for(const b of [0,1]){const i={};for(const h of [1,2,3,4]){i[h+"A"]=h===g?a:1-a;i[h+"B"]=h===g?b:1-b;}
    const o=GL.SN74LS32(i);if(o[g+"Y"]!==((a||b)?1:0))ok=false;if(GL.SN74LS32(i)[g+"Y"]!==(a||b?1:0))ok=false;}
  t(ok,"74LS32: OR truth table, all 4 input pairs on all 4 gates"); }
{ let ok=true;for(const g of [1,2,3,4])for(const a of [0,1])for(const b of [0,1]){const i={};for(const h of [1,2,3,4]){i[h+"A"]=h===g?a:1-a;i[h+"B"]=h===g?b:1-b;}
    const o=GL.SN74LS03(i);if(o[g+"Y"]!==((a&&b)?0:"open"))ok=false;if(o[g+"Y"]===1)ok=false;}
  t(ok,"74LS03: open-collector NAND, low when both high, otherwise lets go (never high)"); }
{ let ok=true;for(const g of [1,2,3,4,5,6])for(const a of [0,1]){const i={};for(const h of [1,2,3,4,5,6])i[h+"A"]=h===g?a:1-a;const o=GL.SN74LS04(i);if(o[g+"Y"]!==(a?0:1))ok=false;for(const h of [1,2,3,4,5,6])if(h!==g&&o[h+"Y"]!==((1-a)?0:1))ok=false;}
  t(ok,"74LS04: inverter truth table on all 6 inverters"); }
for(const [key,groups] of [["SN74LS367",{1:4,2:2}],["SN74LS244",{1:4,2:4}]]){
  let ok=true;
  for(const en1 of [0,1])for(const en2 of [0,1])for(const pat of [0,1]){
    const i={"1G*":en1,"2G*":en2};for(const g in groups)for(let n=1;n<=groups[g];n++)i[g+"A"+n]=(n%2===0)?pat:1-pat;
    const o=GL[key](i);
    for(const g in groups)for(let n=1;n<=groups[g];n++){const want=(g==="1"?en1:en2)?"off":i[g+"A"+n];if(o[g+"Y"+n]!==want){ok=false;console.log("FAIL "+key+" "+g+"Y"+n+" gave "+o[g+"Y"+n]+" want "+want);}}}
  t(ok,key+": enable low copies the input, enable high switches the output off, each group on its own enable");
  t(Object.keys(GL[key]({})).length===Object.keys(groups).reduce((s,g)=>s+groups[g],0),key+": right number of outputs");
}
{ let ok=true;
  for(const code of [0,1,2,3,4,5,6,7]){
    const i={A:code&1,B:(code>>1)&1,C:(code>>2)&1,G1:1,"G2A*":0,"G2B*":0};const o=GL.SN74LS138(i);
    for(let n=0;n<8;n++)if(o["Y"+n+"*"]!==(n===code?0:1)){ok=false;console.log("FAIL 138 code "+code+" Y"+n);}
    for(const off of [{G1:0},{"G2A*":1},{"G2B*":1}]){const o2=GL.SN74LS138(Object.assign({},i,off));for(let n=0;n<8;n++)if(o2["Y"+n+"*"]!==1){ok=false;console.log("FAIL 138 code "+code+" with "+JSON.stringify(off)+" Y"+n);}}
  }
  t(ok,"74LS138: all 8 address codes pick one output low; each enable on its own switches all outputs off");
  t(Object.keys(GL.SN74LS138({A:0,B:0,C:0,G1:1,"G2A*":0,"G2B*":0})).join()==="Y0*,Y1*,Y2*,Y3*,Y4*,Y5*,Y6*,Y7*","74LS138: outputs are named like the pins"); }
// every input and output name the logic uses exists as a pin of that chip
for(const key of Object.keys(GL)){const names=PINS[key].list.map(e=>e[1]);
  const start={};names.forEach(n=>{start[n]=0;});const outs=Object.keys(GL[key](start));
  t(outs.every(n=>names.indexOf(n)>=0),key+": every logic output name is a real pin name");}

// Try it, through the page
gOpen("SN74LS00");
t(byid("gtry")&&byid("gtry").attrs["aria-pressed"]==="false","74LS00: Try it switch starts off");
t(info.find(e=>e.classList.contains("greadout")).length===0&&!info.textContent.includes("not linked to the running console"),"74LS00: no Try it text while off");
byid("gtry").fire("click");
const gP=nm=>gpins().find(g=>g.attrs["data-name"]===nm);
t(info.textContent.includes("This shows what the chip does by itself. It is not linked to the running console."),"Try it on: the not-linked note is on screen");
t(info.textContent.includes("every enable switched off"),"Try it on: the starting levels are explained");
const gRead=()=>info.find(e=>e.classList.contains("greadout"))[0].textContent;
t(gRead().includes("high: 1Y, 2Y, 3Y, 4Y"),"74LS00 Try it: all inputs low, all outputs high -> "+gRead());
gP("1A").fire("click");t(S.pin===1&&gRead().includes("high: 1Y, 2Y, 3Y, 4Y"),"flip 1A high: pin picked too, output still high");
gP("1B").fire("click");t(S.pin===2&&gRead().includes("low: 1Y")&&gRead().includes("high: 2Y, 3Y, 4Y"),"flip 1B high: 1Y goes low -> "+gRead());
gP("1B").fire("keydown",{key:"Enter",preventDefault(){}});t(gRead().includes("high: 1Y, 2Y, 3Y, 4Y"),"Enter on 1B flips it back");
t(gP("1Y").attrs["aria-label"].includes("Now high"),"output label says its state for screen readers");
render();t(gRead().includes("high: 1Y"),"Try it survives a re-draw of the card");
byid("gtry").fire("click");t(info.find(e=>e.classList.contains("greadout")).length===0&&byid("gtry").attrs["aria-pressed"]==="false","Try it off again hides the readout");
byid("gtry").fire("click");gP("1A").fire("click");byid("gtry").fire("click");byid("gtry").fire("click");t(gRead().includes("high: 1Y, 2Y, 3Y, 4Y"),"Try it off then on starts again from the start levels");
// 03: lets go, never shown as high
gOpen("SN74LS03");byid("gtry").fire("click");
t(gRead().includes("let go, which needs a pull-up resistor: 1Y, 2Y, 3Y, 4Y")&&!gRead().includes("high:"),"74LS03: output lets go and says it needs a pull-up -> "+gRead());
gP("1A").fire("click");gP("1B").fire("click");t(gRead().includes("low: 1Y")&&gRead().includes("let go, which needs a pull-up resistor: 2Y, 3Y, 4Y"),"74LS03: both inputs high pulls 1Y low -> "+gRead());
// 367: enables start off
gOpen("SN74LS367");byid("gtry").fire("click");
t(gRead().includes("off (switched off): 1Y1, 1Y2, 1Y3, 1Y4, 2Y1, 2Y2"),"74LS367: starts with the enables off, outputs off -> "+gRead());
gP("1G*").fire("click");gP("1A2").fire("click");t(gRead().includes("high: 1Y2")&&gRead().includes("low: 1Y1, 1Y3, 1Y4")&&gRead().includes("off (switched off): 2Y1, 2Y2"),"74LS367: switch group 1 on, 1A2 high -> "+gRead());
// 138
gOpen("SN74LS138");byid("gtry").fire("click");
t(gRead()==="Outputs now. high: Y0*, Y1*, Y2*, Y3*, Y4*, Y5*, Y6*, Y7*.","74LS138: starts with every output high -> "+gRead());
gP("G1").fire("click");gP("G2A*").fire("click");gP("G2B*").fire("click");gP("B").fire("click");gP("C").fire("click");
t(gRead().includes("low: Y6*"),"74LS138: enabled, C and B high -> Y6* low -> "+gRead());
byid("gtry").fire("click");byid("gtry").fire("click");
// no Try it on the others
for(const key of ["SN74LS74","SN74LS194","SN74LS156","SN74LS373","SN74LS245"]){gOpen(key);t(info.find(e=>e.id==="gtry").length===0,key+": no Try it switch");}
gOpen("SN74LS74");t(info.find(e=>e.tag==="button"&&e.textContent==="Try it").length===0,"74LS74 has no Try it button");
gOpen("SN74LS04");t(info.find(e=>e.tag==="button"&&e.textContent==="Try it").length===1,"74LS04 has a Try it button");

// (d) clicking a pin in the gate drawing selects it, lights both drawings, and keys work
for(const key of chips){
  gOpen(key);
  const gp=gpins();const g=gp[Math.floor(gp.length/2)];const n=+g.attrs["data-pin"];
  g.fire("click");
  t(S.pin===n,key+": clicking pin "+n+" in the gate drawing sets S.pin");
  t(gpins().filter(x=>x.classList.contains("on")).length===1&&g.classList.contains("on")&&g.attrs["aria-pressed"]==="true","gate drawing "+key+": picked pin is highlighted");
  const pg=pgroups().filter(x=>x.classList.contains("on"));
  t(pg.length===1&&pg[0].attrs["aria-label"].startsWith("Pin "+n+","),key+": the same pin is highlighted in the pinout");
  t(document.getElementById("pindetail").textContent.startsWith("Pin "+n+","),key+": the pin detail box shows pin "+n);
  // and the other way round: a pinout click lights the gate drawing
  const other=gp[0], m=+other.attrs["data-pin"];
  pgroups().find(x=>x.attrs["aria-label"].startsWith("Pin "+m+",")).fire("click");
  t(S.pin===m&&gpins().find(x=>+x.attrs["data-pin"]===m).classList.contains("on")&&!g.classList.contains("on")||gp.length===1,key+": picking in the pinout lights the gate drawing");
  let kd=false;g.fire("keydown",{key:" ",preventDefault(){kd=true;}});t(S.pin===n&&kd,key+": Space on a focused label picks it");
  g.fire("mouseenter");t(document.getElementById("pindetail").textContent.startsWith("Pin "+n+","),key+": hovering a label shows its detail");
}
// a different chip forgets the picked pin
S.sel="cpu";render();t(gpins().length===0,"a chip with no gate drawing (processor) shows none");
`;
try{
  const src=fs.readFileSync(__dirname+'/.page-script.js','utf8');
  eval(src+"\n;"+test.replace(/\bt\(/g,"__t(").replace(/const t=/,""));
}catch(e){console.log("FAIL exception",e.stack.split("\n").slice(0,6).join("\n"));bad++;}
console.log(bad?bad+" FAILURE(S)":"gates test: all good ("+passed+" checks)");process.exit(bad?1:0);
