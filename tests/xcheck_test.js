// Tests the cross-check with TI's own drawing (crosscheck.js): the line in Joined to, the readout, the Drawings compared leg colours, and the page without the data. Same small fake DOM as legs_test.js.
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
require(__dirname+'/../nets.js');require(__dirname+'/../crosscheck.js');
global.fs_html=fs.readFileSync(__dirname+'/../index.html','utf8');
const SRC=fs.readFileSync(__dirname+'/.page-script.js','utf8');
let bad=0;global.__t=(c,m)=>{if(!c){bad++;console.log("FAIL",m);}else console.log("ok  ",m);};

const main=String.raw`
const board=document.getElementById("board"), info=document.getElementById("info");
const leg=(id,r,n)=>document.getElementById("leg-"+id+"-"+r+"-"+n);
const clsOf=(id,r,n)=>leg(id,r,n).className;
const xl=()=>info.find(e=>e.id==="pinxcheck");
const readout=()=>document.getElementById("pinreadout").textContent;
t(XC&&XC.count.a>0&&XC.pins["U600.6"]==="a"&&XC.pins["U601.8"]==="d","the data is loaded: cpu pin 6 agrees, clk pin 8 differs");

// ---- the line under "From the schematic redraw"
leg("cpu",0,6).fire("click");
t(xl().length===1&&/^TI's own drawing \(sheet 2\) shows the same joins\./.test(xl()[0].textContent)&&!xl()[0].classList.contains("diff"),"cpu pin 6: the agree line, with sheet 2 -> "+(xl()[0]&&xl()[0].textContent));
{const pj=info.find(e=>e.id==="pinjoins")[0], kids=pj.children.map(c=>c.className);t(kids.indexOf("pinsrc")>=0&&kids[kids.indexOf("pinsrc")+1]==="pj-x","the line sits directly under the 'From the schematic redraw' sentence");}
t(/TI drawing: agrees/.test(readout()),"cpu pin 6: the readout ends with 'TI drawing: agrees' -> "+readout());
leg("clk",0,8).fire("click");
t(xl().length===1&&/differs here/.test(xl()[0].textContent)&&/broken 8/.test(xl()[0].textContent)&&xl()[0].classList.contains("diff"),"clk pin 8: the differ line, as a warning, with the note");
t(/TI drawing: DIFFERS/.test(readout()),"clk pin 8: the readout says 'TI drawing: DIFFERS'");
{const none=LEGS.find(r=>r.ref&&!XC.pins[r.ref+"."+r.pin]);
 t(!!none,"found a pin that was not compared: "+(none&&none.ref+" pin "+none.pin));
 none.g.fire("click");
 t(xl().length===1&&/^Not compared with TI's own drawing\./.test(xl()[0].textContent)&&!/TI drawing:/.test(readout()),"a pin not in the map: 'Not compared', and no segment in the readout");}
{const wl=[["u","could not be read at this pin"],["n","does not show this pin"]];
 wl.forEach(w=>{const k=Object.keys(XC.pins).find(x=>XC.pins[x]===w[0]&&/^U600\./.test(x))||Object.keys(XC.pins).find(x=>XC.pins[x]===w[0]);
  const ref=k.split(".")[0], pin=k.split(".")[1], id=PARTS.find(p=>p.kind==="chip"&&(wrefsOf(p)||[]).indexOf(ref)>=0);
  if(!id){t(true,"(no chip drawn for "+k+", code "+w[0]+" not tried)");return;}
  S.wref=ref;gotoJoin(ref,pin);
  t(xl().length===1&&xl()[0].textContent.indexOf(w[1])>0,"code "+w[0]+" ("+k+"): '"+w[1]+"' -> "+(xl()[0]&&xl()[0].textContent));});}
t(/Wiring compared with TI's own drawing: \d+ pins agree, \d+ differ, \d+ could not be read\./.test(document.getElementById("xcnote").textContent)&&document.getElementById("xcnote").hidden===false&&document.getElementById("xcnote").textContent.indexOf(XC.count.a+" pins agree, "+XC.count.d+" differ, "+XC.count.u+" could not")>0,"the cross-check counts sentence is on the page, from XCHECK.count");

// ---- the SAMS layer
{const S9=XC.sams, diff=["U601.3","U601.8","U607.1","U600.61","U608.16","U602.5","U511.9","U504.16","U505.16","U506.14","J400.8","J400.9"];
 const extra=["U609.5","U609.6","U615.5","U615.6","U616.6","U616.8","U616.10","U400.5","U400.6","U510.5","U503.5","U509.5","U600.1","J100.5","J100.6","J100.15"];
 t(!!S9&&/SAMS ComputerFacts CC2/.test(S9.source)&&/not a check on the board/.test(S9.source),"the sams block is there, with its source");
 t(Object.keys(S9.pins).sort().join()===diff.concat(extra).sort().join(),"the sams block has exactly the 12 differences and the 16 extra pins");
 t(Object.keys(S9.pins).every(k=>(S9.pins[k]==="a"||S9.pins[k]==="t")&&/page/.test(S9.notes[k]||"")),"every SAMS pin has code a or t and a note naming a page");
 t(diff.every(k=>XC.pins[k]==="d")&&extra.every(k=>XC.pins[k]==="u"),"the 12 are TI differences and the 16 are pins TI could not read (TI's own verdicts unchanged)");
 t(S9.count.a===8&&S9.count.t===4&&S9.count.a+S9.count.t===XC.count.d,"SAMS settles the 12 differences 8 with the wiring list and 4 with TI");
 t(["U511.9","U504.16","U505.16","U506.14"].every(k=>S9.pins[k]==="t")&&diff.filter(k=>S9.pins[k]==="a").length===8,"the four 't' pins are the sound chip pin 9 and the three bead pins");
 t(S9.extra===16&&S9.extraOf===XC.count.u&&extra.every(k=>S9.pins[k]==="a"),"16 of the 24 unreadable pins are read by SAMS, all as the wiring list has them");
 t(XC.count.a===839&&XC.count.d===12&&XC.count.u===24&&XC.count.n===32,"TI's own counts are unchanged");
 leg("clk",0,8).fire("click");
 t(info.find(e=>e.id==="pinsams").length===1&&/^SAMS ComputerFacts agrees with the wiring list\./.test(info.find(e=>e.id==="pinsams")[0].textContent)&&/page 11/.test(info.find(e=>e.id==="pinsams")[0].textContent),"clk pin 8: the SAMS line is shown");
 {const pj=info.find(e=>e.id==="pinjoins")[0],ids=pj.children.map(c=>c.id);t(ids.indexOf("pinsams")===ids.indexOf("pinxcheck")+1,"the SAMS line sits directly under the TI line");}
 t(/sides with the wiring list on 8 of the 12 differences and with TI on 4/.test(document.getElementById("xcnote").textContent)&&/16 of the 24 pins/.test(document.getElementById("xcnote").textContent),"the counts sentence mentions SAMS");
 {const r=LEGS.find(x=>x.ref==="U504"&&String(x.pin)==="16");if(r){r.g.fire("click");t(/agrees with TI's drawing/.test(info.find(e=>e.id==="pinsams")[0].textContent),"U504 pin 16: SAMS agrees with TI");}else t(true,"(U504 pin 16 not drawn)");}
 {const r=LEGS.find(x=>x.ref==="U600"&&String(x.pin)==="1");if(r){r.g.fire("click");t(info.find(e=>e.id==="pinsams").length===1,"U600 pin 1 (TI unreadable): SAMS line shown");}else t(true,"(U600 pin 1 not drawn)");}
 leg("cpu",0,6).fire("click");
 t(info.find(e=>e.id==="pinsams").length===0,"cpu pin 6: no SAMS line");
 t(/SAMS/.test(CHECKS.find(c=>c.id==="y600-frequency").why)&&/48 MHz/.test(CHECKS.find(c=>c.id==="y600-frequency").why)&&/12\.00 MHz/.test(CHECKS.find(c=>c.id==="y600-frequency").why)&&/read the can/.test(CHECKS.find(c=>c.id==="y600-frequency").why),"the Y600 checklist item gives 48 MHz, 12.00 MHz and still says read the can");
 t(["clk-outputs","l74-pin1","write-line","snd-pin9-cassette","joy-resistors"].every(x=>/SAMS/.test(CHECKS.find(c=>c.id===x).why)),"the five other checklist items mention SAMS");}

// ---- the third colour mode
const cb=document.getElementById("legmode-check");
t(cb.hidden===false&&/<button id="legmode-check"[^>]*>Drawings compared<\/button>/.test(fs_html),"the third button is there, visible, and labelled Drawings compared");
cb.fire("click");
t(S.legmode==="check"&&cb.attrs["aria-pressed"]==="true"&&document.getElementById("legmode-type").attrs["aria-pressed"]==="false"&&document.getElementById("legmode-live").attrs["aria-pressed"]==="false","the button switches the mode and shows it pressed");
t(clsOf("cpu",0,6).indexOf("x-a")>=0&&clsOf("clk",0,8).indexOf("x-d")>=0,"cpu pin 6 is coloured 'agree', clk pin 8 'differ'");
{const un=Object.keys(XC.pins).find(k=>XC.pins[k]==="u"), nn=Object.keys(XC.pins).find(k=>XC.pins[k]==="n");
 const find=k=>LEGS.find(r=>r.ref===k.split(".")[0]&&String(r.pin)===k.split(".")[1]);
 const a=find(un), b=find(nn);
 t(!a||a.g.className.indexOf("x-u")>=0,"an unreadable pin is yellowish grey ("+un+")");
 t(!b||b.g.className.indexOf("x-n")>=0,"a pin TI does not draw is dim grey ("+nn+")");}
t(LEGS.every(r=>/\bx-[adun]\b/.test(r.g.className)),"every pad has exactly one drawings-compared colour");
t(LEGS.filter(r=>/\bx-d\b/.test(r.g.className)).length>=1&&LEGS.filter(r=>/\bx-d\b/.test(r.g.className)).length<=XC.count.d,"only the few differing pins carry the strong colour -> "+LEGS.filter(r=>/\bx-d\b/.test(r.g.className)).length);
{const lg=document.getElementById("leglegend"), shown=LEGLEG.filter(x=>x[0]==="check"&&!x[1].hidden).map(x=>x[1].textContent).join(" | ");
 t(shown.indexOf("("+XC.count.a+")")>=0&&shown.indexOf("("+XC.count.d+")")>=0&&shown.indexOf("("+XC.count.u+")")>=0&&shown.indexOf("("+XC.count.n+")")>=0,"the legend shows the counts -> "+shown);
 t(shown.indexOf("Green means two drawings agree, not that your board has been checked.")>=0,"the legend carries the plain sentence");
 t(LEGLEG.filter(x=>x[0]!=="check"&&!x[1].hidden).length===0,"the other keys are hidden in this mode");}
// the pop-up pinout follows the mode
leg("cpu",0,6).fire("click");
{const pr=info.find(e=>e.classList.contains("pinp")&&e.attrs["aria-label"].startsWith("Pin 6,"))[0].find(e=>e.tag==="rect"&&e.classList.contains("leg"))[0];
 t(pr.classList.contains("x-a")&&pr.classList.contains("xc"),"the pinout pad for cpu pin 6 is coloured 'agree'");
 t(info.find(e=>e.classList.contains("pinlegend"))[0].textContent.indexOf("not that your board has been checked")>0,"the pinout's key is the drawings-compared key");}
// a part with several candidate U numbers: dim grey until one is chosen
{const un=PARTS.find(p=>p.kind==="chip"&&wiringOf(p)&&wiringOf(p).kind==="unknown");
 if(un){S.pinPart=null;S.wref=null;S.sel="cpu";render();paintLegs();const r=LEGS.find(x=>x.part===un.id&&!x.ref);
  t(!r||/\bx-n\b/.test(r.g.className),"unknown U number, none chosen: dim grey ("+un.id+")");}
 else t(true,"(no part with an unknown U number)");}
// power on and off must not leave the mode
setPower(true);t(S.legmode==="check"&&cb.attrs["aria-pressed"]==="true","switching the machine on stays in Drawings compared");
setPower(false);t(S.legmode==="check","switching the machine off stays in Drawings compared");
document.getElementById("legmode-type").fire("click");
t(S.legmode==="type"&&clsOf("cpu",0,6).indexOf("t-")>=0&&clsOf("cpu",0,6).indexOf("x-")<0,"Signal type still works and drops the check colours");
setPower(true);t(S.legmode==="live","once the reader has left Drawings compared, power on goes to Live again");
setPower(false);t(S.legmode==="type","and power off back to Signal type");

// ---- the checklist items
{const id=x=>CHECKS.find(c=>c.id===x);
 t(CHECKS.length===23&&["l74-pin1","write-line","snd-pin9-cassette","joy-resistors"].every(x=>id(x)),"four checklist items added, 23 in all with the Find a fault, plug and clock pin 17 items");
 t(id("l74-pin1").part==="l74"&&id("write-line").part==="ram"&&id("snd-pin9-cassette").part==="snd"&&id("joy-resistors").part==="joy","each is tied to its part");
 t(/pin 3/.test(id("clk-outputs").why)&&/R602/.test(id("clk-outputs").why),"the clock driver outputs item was extended, not duplicated");
 t(["rom-which","grom-power"].every(x=>/agree with each other on this; the board itself is still to be checked\.$/.test(id(x).why))&&!/still to be checked/.test(id("vram-bits").why),"the agreement sentence is on the ROM and GROM items; the video RAM item is now checked on the board and says so");}
t(!/confirmed/i.test(xl().map(e=>e.textContent).join("")),"the new lines never say 'confirmed'");
`;
const noX=String.raw`
const info=document.getElementById("info");
t(XC===null,"without crosscheck.js the page builds and XC is null");
leg=(id,r,n)=>document.getElementById("leg-"+id+"-"+r+"-"+n);
leg("cpu",0,6).fire("click");
t(S.pin===6&&info.find(e=>e.id==="pinjoins").length===1&&info.find(e=>e.id==="pinxcheck").length===0,"no #pinxcheck line, the Joined to block is still there");
t(!/TI drawing/.test(document.getElementById("pinreadout").textContent),"no segment in the readout");
t(info.find(e=>e.id==="pinsams").length===0,"no #pinsams line either");
t(document.getElementById("legmode-check").hidden===true&&document.getElementById("xcnote").hidden===true,"the third button and the counts sentence are hidden");
setLegMode("check");t(S.legmode!=="check","the mode cannot be chosen");
setPower(true);setPower(false);t(S.legmode==="type","power on and off still switch Live and Signal type");
t(LEGLEG.every(x=>x[0]!=="check"),"no drawings-compared legend entries");
`;
function run(label,code,setup){
  try{ if(setup)setup(); if(byId.board)byId.board.children=[]; eval(SRC+"\n;"+code); }
  catch(e){console.log("FAIL EXCEPTION in "+label,e.stack.split("\n").slice(0,6).join("\n"));bad++;}
}
const T="const t=__t;";
run("main",T+main);
run("no crosscheck",T+"let leg;"+noX,()=>{delete global.XCHECK;});
console.log(bad?"xcheck test: "+bad+" failure(s)":"xcheck test: all good");process.exit(bad?1:0);
