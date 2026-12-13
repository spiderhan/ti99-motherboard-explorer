// Tests the "click a pin, see what it joins to" feature (wiring list from nets.js) with a small fake DOM (copied from dom_test.js).
// A small fake DOM that remembers structure, classes and event handlers, so pin clicks and hovers can be exercised.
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
let bad=0;global.__t=(c,m)=>{if(!c){bad++;console.log("FAIL",m);}else console.log("ok  ",m);};
require(__dirname+'/../nets.js');                      // sets window.WIRING
const WIRING=global.WIRING;
if(!WIRING){console.log("FAIL nets.js did not set window.WIRING");process.exit(1);}
const test=String.raw`
const info=document.getElementById("info");
const groups=()=>info.find(e=>e.classList.contains("pinp"));
const pickPin=n=>{const g=groups().find(g=>g.attrs["aria-label"].startsWith("Pin "+n+","));if(!g)throw new Error("no pin "+n);g.fire("click");return g;};
const joins=()=>info.find(e=>e.id==="pinjoins");
const jtext=()=>joins().length?joins()[0].textContent:"";
const traceLines=()=>document.getElementById("trace").find(e=>e.tag==="line");
const traceTexts=()=>document.getElementById("trace").find(e=>e.tag==="text").map(e=>e.textContent);
const within=(e,tag)=>{for(let q=e.parent;q;q=q.parent)if(q.tag===tag)return true;return false;};
const near=(a,b)=>Math.abs(a-b)<0.01;
const ends=()=>traceLines().map(l=>[+l.attrs.x2,+l.attrs.y2]);
const hasEnd=(id,pin)=>{const m=legPos(id,0,pin);return ends().some(e=>near(e[0],m.x)&&near(e[1],m.y));};   // a line ends exactly on that leg's pad

// (a) every board part's reference exists in the wiring list, or is on this printed list
const EXCEPTIONS=["bars"];   // "6 strips": metal strips, not a schematic part
const missing=PARTS.filter(p=>wrefsOf(p)===null).map(p=>p.id);
console.log("     parts with no schematic reference (exception list): "+missing.join(", "));
t(missing.every(id=>EXCEPTIONS.indexOf(id)>=0)&&missing.length===EXCEPTIONS.length,"(a) every board part maps to existing wiring parts, apart from: "+EXCEPTIONS.join(", "));
t(PARTS.every(p=>p.kind==="bar"||(REFPARTS[wrefsOf(p)[0]]||[]).indexOf(p.id)>=0),"(a) every mapped reference leads back to its board part");

// name formatting
t(wnetLabel("~{RESET}")==="RESET*"&&wnetLabel("CPU/Ø1")==="Ø1"&&wnetLabel("N$R600.2")==="no name in the schematic"&&wnetLabel("GND")==="GND","net names: overbar becomes NAME*, sheet prefix is dropped, N$ names say no name");
t(wkind("R600")==="resistor"&&wkind("CR200")==="diode"&&wkind("C100")==="capacitor"&&wkind("L100")==="coil"&&wkind("Q200")==="transistor"&&wkind("W201")==="link"&&wkind("Y100")==="crystal"&&wkind("J1")==="connector"&&wkind("U600")==="chip","parts are classed by reference prefix only");

// (b) cpu pin 6
S.sel="cpu";render();
t(joins().length===1&&jtext()==="","a #pinjoins block exists on the processor and is empty until a pin is picked");
pickPin(6);
const pj=joins()[0];
t(/Joined to/.test(jtext())&&/\? not confirmed/.test(jtext())&&/From the schematic redraw, which has known errors\./.test(jtext()),"(b) block has the heading, the not-confirmed marker and the warning");
t(/Net name: RESET\*/.test(jtext()),"(b) net name is shown as RESET* -> "+jtext().slice(0,120));
const bClk=pj.find(e=>e.tag==="button"&&/U601 pin 4/.test(e.textContent));
t(bClk.length===1&&/Clock driver U601 pin 4 \(FFQ\)/.test(bClk[0].textContent),"(b) a button reads 'Clock driver U601 pin 4 (FFQ)' -> "+(bClk[0]&&bClk[0].textContent));
t(pj.find(e=>e.tag==="button").every(b=>b.tag==="button")&&pj.find(e=>e.tag==="button").length>=4,"(b) the board chips on the net are real buttons");
// (f) trace for (b)
const lines6=traceLines().length;
t(lines6>=4&&hasEnd("clk",4)&&hasEnd("vdp",34)&&hasEnd("s9901",1)&&traceLines().every(l=>near(+l.attrs.x1,legPos("cpu",0,6).x)&&near(+l.attrs.y1,legPos("cpu",0,6).y)),"(f) trace lines run from the processor's pin 6 pad to the exact pads of the legs on the wire -> "+lines6);
t(traceTexts().indexOf("4")>=0,"(f) a label says '4' (the pin number only) at the far end -> "+traceTexts().join("|"));
t(document.getElementById("trace").attrs["pointer-events"]==="none","(f) trace layer has pointer-events none");
t(document.getElementById("flip").children.indexOf(document.getElementById("trace"))>document.getElementById("flip").children.indexOf(document.getElementById("wires")),"(f) trace layer sits above the wires layer");
t(/Solid line: joined directly\. Dashed: through one resistor, coil, link or capacitor\./.test(jtext()),"legend line is shown");
bClk[0].onclick();
t(S.sel==="clk"&&S.pin===4&&groups().find(g=>g.classList.contains("on")).attrs["aria-label"].startsWith("Pin 4,"),"(b) clicking the button selects the clock driver with pin 4 picked");
t(joins().length===1&&/Net name: RESET\*/.test(jtext()),"(b) the clock driver pin 4 shows the same net");
t(document.getElementById("pinjoins").focused===true,"focus moves to the new block");

// (c) cpu pin 8 through R600
S.sel="cpu";render();pickPin(8);
const hop=joins()[0].find(e=>e.tag==="li"&&/^through R600/.test(e.textContent));
t(hop.length===1&&/through R600 \(22Ω\)/.test(hop[0].textContent)&&hop[0].find(e=>e.tag==="button"&&/U601 pin 12/.test(e.textContent)).length===1,"(c) pin 8 shows 'through R600 (22Ω)' reaching U601 pin 12 -> "+(hop[0]&&hop[0].textContent));
t(/R600 resistor, 22Ω \(not drawn on the board yet\)/.test(jtext()),"(c) the resistor itself is plain text with its value from the data -> "+jtext().slice(0,200));
t(!/pull|decoupl|filter|series/i.test(jtext()),"(c) no guess at what a part is for");
t(traceLines().some(l=>l.attrs["stroke-dasharray"])&&hasEnd("clk",12),"(c) the hop is drawn dashed to the clock driver's pin 12 pad");
t(joins()[0].find(e=>e.tag==="button").length>=1&&!joins()[0].find(e=>e.tag==="button").some(b=>/R600/.test(b.textContent)),"(c) resistors are not buttons");

// (d) ground
S.sel="cpu";render();pickPin(26);
const gnd=WIRING.nets.GND.length;
t(new RegExp("Ground rail: "+gnd+" pins").test(jtext()),"(d) a ground pin shows 'Ground rail: "+gnd+" pins' -> "+jtext().slice(0,140));
const lis=joins()[0].find(e=>e.tag==="li");
t(lis.every(li=>within(li,"details"))&&joins()[0].find(e=>e.tag==="details").length===1,"(d) the chips are in one collapsed details and there is no open list");
t(lis.length<gnd/2&&lis.every(li=>!/resistor|capacitor|coil|diode|transistor|connector/.test(li.textContent)),"(d) only chips (U parts) are listed -> "+lis.length+" of "+gnd+" pins: "+lis.filter(li=>/resistor|capacitor|coil|diode|transistor|connector/.test(li.textContent)).map(l=>l.textContent).slice(0,3));
t(traceLines().length===0,"(f) no trace lines for a power pin");
// a pin straight on a supply net, and one that reaches a supply net through a coil
S.sel="cpu";render();pickPin(1);t(new RegExp("-5V rail: "+WIRING.nets["-5V"].length+" pins").test(jtext())&&traceLines().length===0,"(d) processor pin 1 shows '-5V rail: "+WIRING.nets["-5V"].length+" pins' -> "+jtext().slice(0,100));
pickPin(2);t(/through L600 \(/.test(jtext())&&/\+5V rail\./.test(jtext()),"(d) processor pin 2 reaches the +5V net through L600, shown as a rail without a long list -> "+jtext().slice(0,260));
t(wnetPower("Video/+5V_VID")&&wnetPower("Video/-5V_VID")&&wnetPower("Video/+12V_VID")&&wnetPower("-5V")&&wnetPower("+12V")&&!wnetPower("Video/VA0"),"power nets: GND, +5V, -5V, +12V and the *_VID nets");

// (e) pin 57: not in the schematic
S.sel="cpu";render();pickPin(57);
t(/Not in the schematic\./.test(jtext())&&traceLines().length===0&&joins()[0].find(e=>e.tag==="button").length===0,"(e) cpu pin 57 says it is not in the schematic");
pickPin(58);t(/Not in the schematic\./.test(jtext()),"(e) cpu pin 58 too");
// not connected
{const nc=WIRING.nc.find(m=>m[0]==="U604");S.sel="l04b";render();pickPin(+nc[1]);
 t(/Shown as not connected in the schematic \(not confirmed\)\./.test(jtext())&&traceLines().length===0,"a pin listed as not connected says so (U604 pin "+nc[1]+")");}

// (f) the trace goes when the part changes or nothing is picked
S.sel="cpu";render();pickPin(6);t(traceLines().length>0,"trace drawn before changing part");
S.sel="clk";render();t(traceLines().length===0&&traceTexts().length===0&&jtext()==="","(f) changing part clears the trace and the joins");
S.sel="cpu";render();t(traceLines().length===0,"(f) no pin picked, no trace");

// vdp caution
S.sel="vdp";render();pickPin(1);
t(/Caution: the schematic was drawn for the US console's video chip \(TMS9928A\)\. This board has a TMS9929A\./.test(jtext()),"video chip: one-line caution -> "+jtext().slice(0,200));

// (g) the repeated logic chips now have their own U numbers (from SAMS page 18, 12 Dec 2026): no chooser, joins straight away
const wb=()=>info.find(e=>e.tag==="button"&&/^wref-/.test(e.id));
{const pn=[1,2,3,4,5,6,7,8,9,10,11,12,13].find(n=>{const a=WIDX.pin["U602."+n],b=WIDX.pin["U604."+n];return a&&b&&!wnetPower(a)&&!wnetPower(b)&&wnetLabel(a)!==wnetLabel(b);});
 t(pn!=null,"(g) test found a pin whose net differs between U602 and U604: "+pn);
 S.sel="l04a";render();t(wb().length===0&&info.find(e=>e.id==="wref-note").length===0,"(g) l04a (U602) has no chooser and no not-known sentence");
 pickPin(pn);const t602=jtext();t(t602.indexOf("Net name: "+wnetLabel(WIDX.pin["U602."+pn]))>0,"(g) l04a shows U602's joins -> "+t602.slice(0,90));
 S.sel="l04b";render();pickPin(pn);const t604=jtext();t(t604!==t602&&t604.indexOf("Net name: "+wnetLabel(WIDX.pin["U604."+pn]))>0,"(g) l04b shows U604's joins -> "+t604.slice(0,90));
 t(["l00a","l00b","l00c","l367a","l367b","til1","til2"].every(id=>!/ or |,/.test(P[id].ref)),"(g) the other repeated chips each have one U number");}
// an ambiguous chip reached from another part: button goes to a candidate, with a note that the U number is not known
{S.sel="cpu";render();pickPin(2);   // pin 2 is a rail; use data to find a processor pin that reaches an ambiguous chip
 let found=null;for(let n=1;n<=64&&!found;n++){const net=WIDX.pin["U600."+n];if(!net||wnetPower(net))continue;if(WR.nets[net].some(m=>(REFPARTS[m[0]]||[]).length>1))found=n;}
 if(found){pickPin(found);t(joins()[0].find(e=>e.className==="pj-amb").length>=1&&traceLines().some(l=>/amb/.test(l.attrs.class)),"ambiguous chip on the net: note in the list and a faint line -> pin "+found);}
 else console.log("     (no processor pin reaches an ambiguous chip; skipped)");}

// several chips drawn as one part
S.sel="ram";render();
t(wb().map(b=>b.id).join()==="wref-U608,wref-U609"&&wb()[0].attrs["aria-pressed"]==="true"&&info.find(e=>e.id==="wref-note").length===0,"ram: chooser for U608 and U609, first shown, no 'not known' sentence");
S.sel="dec";render();t(wb().map(b=>b.id).join()==="wref-U504,wref-U505","dec: chooser for U504 and U505");
// video RAM: each chip now has its own U number (measured on Ian's board, 12 Dec 2026), so there is no chooser and no not-known sentence
S.sel="v3";render();t(wb().length===0&&info.find(e=>e.id==="wref-note").length===0,"video RAM: one chip, no chooser and no not-known sentence");
{ // each drawn position: [x, RD line, U number, video chip pin], leftmost first, as measured
 const MEAS=[[60.7,7,"U102",25],[96.2,4,"U103",28],[131.5,6,"U104",26],[167.2,3,"U105",29],[202.8,2,"U106",30],[238.2,1,"U107",31],[273.6,5,"U108",27],[309.6,0,"U109",32]];
 const row=PARTS.filter(p=>/^v[0-7]$/.test(p.id)).sort((a,b)=>a.x-b.x);
 t(row.length===8&&MEAS.every((m,i)=>Math.abs(row[i].x-m[0])<0.05&&row[i].ref===m[2]&&row[i].title==="Video RAM, RD"+m[1]+" ("+m[2]+")"),"video RAM: every drawn position has the measured RD line, U number and title");
 t(MEAS.every((m,i)=>row[i].id==="v"+(7-m[1])),"video RAM: part id v<n> is the emulator's bit n, which is RD(7-n)");
 MEAS.forEach(m=>{
  const p=P["v"+(7-m[1])];S.sel=p.id;render();pickPin(14);
  const net=WIDX.pin[m[2]+".14"], other=WIDX.pin["U100."+m[3]];
  t(joins().length===1&&net&&net===other&&jtext().indexOf("U100")>=0&&new RegExp("pin "+m[3]+"\\b").test(jtext()),"Joined to: "+m[2]+" pin 14 reaches U100 pin "+m[3]+" (RD"+m[1]+")");
  const rd=PINS.TMS9929A.list.find(e=>e[0]===m[3]);
  t(rd&&rd[1]==="RD"+m[1],"pins.js names video chip pin "+m[3]+" RD"+m[1]);
 });
}
// mux ties to the existing chip-type chooser
S.sel="mux";render();
t(wb().length===0&&info.find(e=>e.tag==="button"&&/^pinchip-/.test(e.id)).length===3,"mux: only the existing chip-type chooser, no second chooser");
{const val=m=>WIRING.parts[wiringOf(P.mux).refs.find(r=>WIRING.parts[r].value===m)].value;
 for(const [key,label] of MUXCHIPS){document.getElementById("pinchip-"+key).onclick();const w=wiringOf(P.mux);t(WIRING.parts[w.ref].value===label,"mux: "+label+" shows the wiring of "+w.ref+" ("+WIRING.parts[w.ref].value+")");}}
document.getElementById("pinchip-SN74LS373").onclick();pickPin(1);t(joins()[0].find(e=>e.tag==="button").length+1>0&&/Joined to/.test(jtext()),"mux: joins shown for the 74LS373");
gotoJoin("U616","3");t(S.sel==="mux"&&S.mux==="SN74LS244"&&S.pin===3&&groups().length===20,"a button for a 74LS244 pin switches the mux chooser to 74LS244");
gotoJoin("U614","2");t(S.mux==="SN74LS245"&&S.pin===2,"a button for a 74LS245 pin switches the mux chooser to 74LS245");

// (h) connectors
for(const [id,ref,n] of [["side","J501",44],["cart","J500",36],["pwr","J1",4],["cass","J400",10],["vid","J201",6],["joy","J300",10],["kbd","J100",15]]){
  S.sel=id;render();const tb=info.find(e=>e.className==="pj-ports");
  t(tb.length===1&&tb[0].find(e=>e.tag==="tr").length===n+1&&WIRING.parts[ref].pins===n,"(h) "+id+" ("+ref+"): pin table with "+n+" rows");
}
S.sel="side";render();
t(info.find(e=>e.tag==="h4").some(e=>e.textContent==="Pins, from the schematic (not confirmed)")&&info.find(e=>e.tag==="th").map(e=>e.textContent).join()==="Pin,Net name,Chips it reaches","(h) port table heading and columns");
t(joins().length===0&&groups().length===0,"(h) a port has no pinout and no joins block");
{const rows=info.find(e=>e.className==="pj-ports")[0].find(e=>e.tag==="tr").slice(1);
 t(rows.every((r,i)=>r.children[0].textContent===String(i+1)),"(h) rows run pin 1 to 44 in order");
 t(rows.some(r=>/^U\d+ pin \d+/.test(r.children[2].textContent)),"(h) some pins list the chips they reach as text -> "+rows.find(r=>/^U\d+ pin/.test(r.children[2].textContent)).children[2].textContent);
 t(info.find(e=>e.tag==="button").every(b=>!/^pinjoins/.test(b.id||"")),"(h) the table has no pin function text");}

// buttons are real buttons, no innerHTML anywhere in the page
t(!/innerHTML/.test(fs_html),"page script uses no innerHTML");
t(/<script src="pins.js"><\/script>\s*<script src="nets.js"><\/script>/.test(fs_html),"nets.js is loaded right after pins.js");
// every pinned board chip: how many of its pins the schematic knows (information only)
{let lines=[];PARTS.filter(p=>p.kind==="chip").forEach(p=>{const key=p.id==="mux"?S.mux:PINCHIP[p.id];const d=PINS[key];const refs=wrefsOf(p);if(!d||!refs)return;
   const ref=refs[0],miss=d.list.map(e=>e[0]).filter(n=>{const k=ref+"."+n;return WIDX.pin[k]===undefined&&!WIDX.nc.has(k)&&!WIDX.single.has(k);});
   if(miss.length)lines.push(p.id+"("+ref+"): pins "+miss.join(",")+" not in the schematic");});
 console.log("     pins that the schematic does not have: "+(lines.join("; ")||"none"));}

// the two new checklist items
t(CHECKS.length===23&&CHECKS[12].id==="wiring-list"&&CHECKS[13].id==="y600-frequency"&&CHECKS[14].id==="pin1-ends","checklist has the wiring items and then the pin 1 ends item");
t(CHECKS[12].how==="Console unplugged, meter on continuity. Pick a pin in the tool, read its Joined to list, and check two or three of the joins on the board."&&!CHECKS[12].pins,"wiring item: wording from the brief, tied to no pin");
t(CHECKS[13].why.indexOf(WIRING.parts.Y600.value)>0&&CHECKS[13].how==="Read the marking on the crystal can."&&CHECKS[13].expect==="Write down the frequency printed.","crystal item uses the value from the data ("+WIRING.parts.Y600.value+")");
`;
try{
  eval(fs.readFileSync(__dirname+'/.page-script.js','utf8')+"\n;"+test.replace(/\bt\(/g,"__t(").replace(/const t=/,""));
}catch(e){console.log("FAIL EXCEPTION",e.stack.split("\n").slice(0,5).join("\n"));bad++;}

// (i) with window.WIRING missing the page still builds and the feature is simply absent
try{
  delete global.WIRING;
  const test2=String.raw`
  const info=document.getElementById("info");
  const groups=()=>info.find(e=>e.classList.contains("pinp"));
  let threw=false;
  try{PARTS.forEach(p=>{S.sel=p.id;render();});}catch(e){threw=true;}
  t(!threw&&WR===null,"(i) without window.WIRING every part still renders");
  S.sel="cpu";render();groups().find(g=>g.attrs["aria-label"].startsWith("Pin 6,")).fire("click");
  t(S.pin===6&&info.find(e=>e.id==="pinjoins").length===0,"(i) no #pinjoins appears, but the pin still gets picked");
  t(document.getElementById("trace").find(e=>e.tag==="line").length===0,"(i) no trace lines");
  S.sel="l04a";render();t(info.find(e=>/^wref-/.test(e.id||"")).length===0,"(i) no wiring chooser");
  S.sel="side";render();t(info.find(e=>e.className==="pj-ports").length===0,"(i) no port pin table");
  t(CHECKS.length===23&&/not loaded/.test(CHECKS[13].why),"(i) the checklist still has 23 items; the crystal item says the wiring list is not loaded");
  `;
  eval(fs.readFileSync(__dirname+'/.page-script.js','utf8')+"\n;"+test2.replace(/\bt\(/g,"__t("));
}catch(e){console.log("FAIL EXCEPTION without WIRING",e.stack.split("\n").slice(0,5).join("\n"));bad++;}
console.log(bad?"wiring test: "+bad+" failure(s)":"wiring test: all good");process.exit(bad?1:0);
