// Tests the pin-level board: legs in their true places, colours, picking, the trace, zoom and the pop-up. Uses a small fake DOM (events bubble, like the real one).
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
  getContext(){if(this.tag==="canvas"&&this._id==="scopecanvas")return global.__scopeCtx;return {createImageData:()=>({data:{buffer:new ArrayBuffer(320*240*4)}}),putImageData(){}};}
  find(pred,out=[]){if(pred(this))out.push(this);this.children.forEach(c=>c.find&&c.find(pred,out));return out;}
}
class TextNode{constructor(t){this.text=t;} get textContent(){return this.text;}}
const docH={};
// A drawing context for the scope canvas that writes every call and every property set into a log, so the tests can see what was drawn.
global.__draw=[];
global.__scopeCtx=new Proxy({},{get(t,k){if(k==="measureText")return s=>({width:String(s).length*7});if(k in t)return t[k];return (...a)=>{global.__draw.push([k,...a]);};},set(t,k,v){t[k]=v;global.__draw.push(["set:"+String(k),v]);return true;}});
global.document={getElementById:id=>byId[id]||(byId[id]=Object.assign(new El("div"),{_id:id})),createElement:t=>new El(t),createElementNS:(n,t)=>new El(t),createTextNode:t=>new TextNode(t),querySelectorAll:()=>[],
  addEventListener(t,f){(docH[t]=docH[t]||[]).push(f);},fire(t,ev){const e=Object.assign({key:"",preventDefault(){}},ev||{});(docH[t]||[]).forEach(f=>f(e));}};
global.__resize=[];global.addEventListener=(t,f)=>{if(t==='resize')global.__resize.push(f);};global.requestAnimationFrame=()=>{};const store={};global.localStorage={getItem:k=>(k in store?store[k]:null),setItem(k,v){store[k]=String(v);},removeItem(k){delete store[k];}};
Object.defineProperty(global,"navigator",{value:{clipboard:{writeText:()=>Promise.resolve()}},configurable:true,writable:true});global.__wide=true;global.innerWidth=1400;global.innerHeight=900;global.matchMedia=q=>({matches:/min-width:901px/.test(q)?global.__wide:false});   // a wide window unless a test says otherwise
require(__dirname+'/../pins.js');
global.TI99=require(__dirname+'/../core.js');
require(__dirname+'/../nets.js');
global.fs_html=fs.readFileSync(__dirname+'/../index.html','utf8');
const SRC=fs.readFileSync(__dirname+'/.page-script.js','utf8');
let bad=0;global.__t=(c,m)=>{if(!c){bad++;console.log("FAIL",m);}else console.log("ok  ",m);};

const main=String.raw`
const near=(a,b,e)=>Math.abs(a-b)<(e||0.001);
const board=document.getElementById("board"), info=document.getElementById("info"), pn=document.getElementById("infopanel");
const legsG=()=>board.find(e=>e.tag==="g"&&e.classList.contains("leg"));
const leg=(id,r,n)=>document.getElementById("leg-"+id+"-"+r+"-"+n);
const traceLines=()=>document.getElementById("trace").find(e=>e.tag==="line");
const cx=(id,r)=>{const q=rr(P[id])[r||0];return [q[0]+q[2]/2,q[1]+q[3]/2];};
const chips=PARTS.filter(p=>p.kind==="chip");

// ---- nothing selected, panel shut, at first load
t(S.open===false&&S.chosen===false&&pn.hidden===true,"first load: the pop-up is closed and nothing is chosen");
t(PARTS.every(p=>!document.getElementById("c-"+p.id).classList.contains("sel")),"first load: no part carries the selected ring");
t(document.getElementById("pinreadout").classList.contains("hint"),"first load: the readout shows its hint");
t(/id="pinreadout"[^>]*aria-live="polite"/.test(fs_html),"#pinreadout is aria-live polite in the markup");
t(/id="scopecard"/.test(fs_html)&&!/Coming next: pick a leg to see its signal here\./.test(fs_html)&&/id="tab-scope"[^>]*>Scope/.test(fs_html)&&document.getElementById("scopecanvas").tag==="canvas","a Scope tab and panel exist, the 'coming next' placeholder is gone and the card now holds a canvas");
t(/id="infopanel"[^>]*aria-modal="false"/.test(fs_html)&&/<div id="info"/.test(fs_html)&&fs_html.indexOf('id="infopanel"')<fs_html.indexOf('id="info"'),"#info sits inside #infopanel and the panel is not a modal");

// ---- leg geometry
const cpuc=cx("cpu"), clkc=cx("clk");
const c1=legPos("cpu",0,1), c64=legPos("cpu",0,64), c32=legPos("cpu",0,32), c33=legPos("cpu",0,33);
t(c1.x<cpuc[0]&&c1.y>cpuc[1]&&c1.side==="bottom","cpu pin 1 is at the bottom left of the outline");
t(c64.x<cpuc[0]&&c64.y<cpuc[1]&&near(c64.x,c1.x)&&c64.side==="top","cpu pin 64 is at the top left, straight above pin 1");
t(c32.x>cpuc[0]&&c32.y>cpuc[1]&&near(c32.y,c1.y),"cpu pin 32 is at the bottom right");
t(c33.x>cpuc[0]&&c33.y<cpuc[1]&&near(c33.x,c32.x),"cpu pin 33 is at the top right, straight above pin 32");
t(near(c32.x-c1.x,31*PITCH)&&near(c1.y-c64.y,0.9*INCH),"cpu: legs 0.1 inch apart along the chip, rows 0.9 inch apart");
t(near(PITCH,6.443)&&near(INCH,64.43),"64.43 units to the inch, 6.443 between legs");
const k1=legPos("clk",0,1), k20=legPos("clk",0,20), k10=legPos("clk",0,10), k11=legPos("clk",0,11);
t(k1.x>clkc[0]&&k1.y>clkc[1]&&k1.side==="right","clk (notch at the bottom): pin 1 is at the bottom right");
t(k20.x<clkc[0]&&near(k20.y,k1.y)&&k20.side==="left","clk: the last pin is at the bottom left");
t(k10.x>clkc[0]&&k10.y<clkc[1]&&k11.x<clkc[0]&&near(k11.y,k10.y),"clk: numbers run up the right side then down the left");
t(near(k1.x-k20.x,0.3*INCH)&&near(k1.y-k10.y,9*PITCH),"clk: rows 0.3 inch apart, 9 gaps from pin 1 to pin 10");
t(near(legPos("vdp",0,1).x-legPos("vdp",0,40).x,0.6*INCH)&&near(legPos("ram",1,1).x-legPos("ram",1,24).x,0.6*INCH)&&near(legPos("romh",0,1).y-legPos("romh",0,24).y,0.6*INCH),"40 and 24 pin chips: rows 0.6 inch apart (vdp, both scratchpad RAMs, ROM)");
t(near(legPos("op",0,1).x-legPos("op",0,8).x,0.3*INCH)&&near(legPos("til1",0,1).x-legPos("til1",0,6).x,0.3*INCH),"8 and 6 pin chips: rows 0.3 inch apart");
{const l=legPos("l32b",0,1),m=legPos("l32b",0,14),c=cx("l32b");t(l.x<c[0]&&l.y>c[1]&&m.x<c[0]&&m.y<c[1],"l32b (notch at the left, lying down): pin 1 bottom left, pin 14 top left");}
t(chips.every(p=>LEGDIR[p.id]&&LEGDIR[p.id].why.length>20&&(LEGDIR[p.id].notch==="left"||LEGDIR[p.id].notch==="bottom")),"every chip has an orientation row with evidence text");
t(["cpu","romh","l32b"].every(id=>LEGDIR[id].notch==="left")&&chips.filter(p=>!["cpu","romh","l32b"].includes(p.id)).every(p=>LEGDIR[p.id].notch==="bottom"),"notch at the left for cpu, romh and l32b; at the bottom for every other chip");
t(chips.filter(p=>!LEGDIR[p.id].sure).length===0,"every chip's pin 1 end is now confirmed (s9901, op, til1 and til2 checked on the board 12 Dec)");
{const specs=allLegSpecs();t(specs.length===chips.reduce((a,p)=>a+p.pins*rr(p).length,0)&&specs.every(s=>near(s.x,legPos(s.id,s.rect,s.pin).x)),"allLegSpecs lists every leg of every chip, from legPos -> "+specs.length);
 const seen=new Set(specs.map(s=>s.id+":"+s.rect+":"+s.pin));t(seen.size===specs.length,"no leg is listed twice");}
// pads are 4.4 units; look for any two that overlap (information only if some do)
{const sp=allLegSpecs(), cell={};let hits=[];sp.forEach(s=>{const k=Math.floor(s.x/8)+","+Math.floor(s.y/8);(cell[k]=cell[k]||[]).push(s);});
 sp.forEach(a=>{const gx=Math.floor(a.x/8),gy=Math.floor(a.y/8);for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)(cell[(gx+i)+","+(gy+j)]||[]).forEach(b=>{if(b===a||(a.id+a.rect+a.pin)>=(b.id+b.rect+b.pin))return;if(Math.abs(a.x-b.x)<4.4&&Math.abs(a.y-b.y)<4.4)hits.push(a.id+"#"+a.rect+" pin "+a.pin+" x "+b.id+"#"+b.rect+" pin "+b.pin);});});
 console.log("     pads that overlap another pad: "+(hits.length?hits.slice(0,12).join("; ")+(hits.length>12?" ... ("+hits.length+")":""):"none"));
 t(hits.length===0,"no two pads overlap");}

// ---- pads on the board
const all=legsG();
t(all.length===chips.reduce((a,p)=>a+p.pins*rr(p).length,0),"a pad for every pin of every chip: "+all.length);
t(chips.every(p=>{const d=PINS[p.id==="mux"?"SN74LS245":PINCHIP[p.id]];return d&&d.list.length===p.pins;}),"each chip's pin count agrees with its pins.js list");
{const g=leg("cpu",0,6);
 t(g&&g.attrs.role==="button"&&g.attrs.tabindex!==undefined&&/^Processor \(CPU\) pin 6 RESET\*$/.test(g.attrs["aria-label"]),"pad has role button, a tabindex and the label 'Processor (CPU) pin 6 RESET*' -> "+(g&&g.attrs["aria-label"]));
 t(g.find(e=>e.className==="hit").length===1&&g.find(e=>e.className==="pad").length===1&&+g.find(e=>e.className==="pad")[0].attrs.width===4.4,"pad: a hit area and a 4.4 unit pad");
 const pnT=g.find(e=>e.tag==="text"&&e.className==="pn"), nmT=g.find(e=>e.tag==="text"&&e.className==="pname");
 t(pnT.length===1&&pnT[0].textContent==="6"&&nmT.length===1&&nmT[0].textContent==="RESET*"&&pnT[0]!==nmT[0],"pin number and pin name are separate text elements (classes pn and pname)");
 t(/rotate\(-90\)/.test(nmT[0].attrs.transform),"a chip lying on its side (cpu) has turned pin names");
 const v=leg("clk",0,4).find(e=>e.className==="pname")[0];t(v.attrs.transform===undefined,"an upright chip (clk) has plain horizontal pin names");
 const pad=g.find(e=>e.className==="pad")[0], at=legPos("cpu",0,6);t(near(+pad.attrs.x+2.2,at.x)&&near(+pad.attrs.y+2.2,at.y),"the pad is centred on legPos");}
t(/pn,svg#board \.pname|svg#board \.pn,svg#board \.pname/.test(fs_html)&&/svg#board\.z2 \.pn/.test(fs_html)&&/svg#board\.z3 \.pname/.test(fs_html),"CSS: numbers show from z2, names from z3");
t(["gnd","clock","addr","data","ctrl","io","nc","sup","p5","p12","m5"].every(k=>PINTYPES[k]&&new RegExp("\\.t-"+k+"\\{--lc:"+PINTYPES[k][1]+"\\}","i").test(fs_html)),"CSS signal colours match PINTYPES for every type");
t(leg("cpu",0,6).className.indexOf("t-ctrl")>=0&&leg("cpu",0,26).className.indexOf("t-gnd")>=0,"signal type mode (the default): a leg takes its type colour class");
t(document.getElementById("flip").children.indexOf(document.getElementById("legs"))>document.getElementById("flip").children.indexOf(document.getElementById("c-cpu"))&&document.getElementById("flip").children.indexOf(document.getElementById("trace"))>document.getElementById("flip").children.indexOf(document.getElementById("legs")),"layers: chips, then legs, then the trace");
// unsure orientation
for(const id of ["s9901","op","til1","til2"]){const g=leg(id,0,1);t(!g.classList.contains("unsure")&&!/which end/.test(g.attrs["aria-label"]),id+": legs no longer carry the unsure marking (checked on the board)");}
t(!leg("cpu",0,1).classList.contains("unsure")&&leg("clk",0,1).attrs["aria-label"].indexOf("?")<0,"a chip with a read notch is not marked unsure");
t(/g\.leg\.unsure \.pad\{[^}]*stroke-dasharray/.test(fs_html),"CSS: unsure legs have the dashed outline");

// ---- click a pad
let ev=leg("clk",0,4).fire("click");
t(S.sel==="clk"&&S.pin===4&&S.rect===0&&S.open===true&&S.chosen===true&&pn.hidden===false,"clicking a pad selects the part and the pin and opens the pop-up");
t(document.getElementById("c-clk").classList.contains("sel"),"the chosen part now carries the selected ring");
t(info.find(e=>e.classList.contains("pinp")&&e.classList.contains("on")).length===1&&info.find(e=>e.classList.contains("pinp")&&e.classList.contains("on"))[0].attrs["aria-label"].startsWith("Pin 4,"),"the pinout in the pop-up shows pin 4 as picked");
t(["pindetail","pinjoins","pullbtn","livedl"].every(id=>document.getElementById(id)&&info.find(e=>e.id===id).length===1)&&info.find(e=>e.id==="tocheck-btn").length===1,"the pop-up keeps pindetail, pinjoins, pullbtn and livedl; the clock driver has one thing to confirm again (pin 17, 12 Dec), so a tocheck-btn");
{const rb=document.getElementById("pinreadout").textContent;
 t(/^U601 pin 4 FFQ/.test(rb)&&/wire: RESET\*/.test(rb)&&/joined to: .*U600 pin 6/.test(rb)&&/\(\? from the schematic\)/.test(rb)&&/type: /.test(rb),"readout for the picked leg -> "+rb);}
leg("cpu",0,6).fire("mouseover");
{const rb=document.getElementById("pinreadout").textContent;t(/^U600 pin 6 RESET\*  \|  wire: RESET\*  \|  type: Control  \|  joined to: /.test(rb)&&["U601 pin 4","U300 pin 1","U100 pin 34","U508 pin 3"].every(x=>rb.indexOf(x)>0)&&/\(\? from the schematic\)$/.test(rb),"hovering another leg shows that leg -> "+rb);}
leg("cpu",0,6).fire("mouseout");t(/^U601 pin 4/.test(document.getElementById("pinreadout").textContent),"leaving the leg goes back to the picked one");
leg("s9901",0,5).fire("focusin");t(/^U\S* pin 5/.test(document.getElementById("pinreadout").textContent)&&!/which end is pin 1/.test(document.getElementById("pinreadout").textContent),"keyboard focus feeds the readout too; the TMS9901 is no longer unsure -> "+document.getElementById("pinreadout").textContent);
leg("s9901",0,5).fire("focusout");

// ---- the trace
leg("cpu",0,6).fire("click");
{const L=traceLines(), org=legPos("cpu",0,6), far=legPos("clk",0,4);
 t(L.length>=4&&L.every(l=>near(+l.attrs.x1,org.x)&&near(+l.attrs.y1,org.y)),"trace: every line starts on the picked pad (cpu pin 6) -> "+L.length);
 t(L.some(l=>+l.attrs.x2===far.x&&+l.attrs.y2===far.y),"trace: one line ends exactly on clk's pin 4 pad");
 const v=legPos("vdp",0,34), s=legPos("s9901",0,1);t(L.some(l=>near(+l.attrs.x2,v.x)&&near(+l.attrs.y2,v.y))&&L.some(l=>near(+l.attrs.x2,s.x)&&near(+l.attrs.y2,s.y)),"trace: lines also reach vdp pin 34 and s9901 pin 1");
 const R=document.getElementById("trace").find(e=>e.tag==="rect");t(R.length===L.length+1&&R.some(r=>r.classList.contains("origin")&&near(+r.attrs.x+3.8,org.x)),"trace: a ring on the picked pad and one on each far pad");
 t(document.getElementById("trace").find(e=>e.tag==="text"&&e.classList.contains("tr-label")).every(e=>/^\d+$/.test(e.textContent)),"trace: far-end labels are pin numbers only");
 t(/#trace \.tr-label|svg#board \.pn,svg#board \.pname,svg#board \.tr-label\{display:none\}/.test(fs_html)&&/svg#board\.z2 \.tr-label/.test(fs_html),"CSS: far-end labels only show when zoomed in");}
// power net: no lines, a light ring on every leg
leg("cpu",0,26).fire("click");
{const R=document.getElementById("trace").find(e=>e.tag==="rect");t(traceLines().length===0&&R.length>50&&R.filter(r=>r.classList.contains("light")).length===R.length-1,"power pin: no lines, a light ring on every other leg of the net -> "+R.length);}
// a two-chip part: line from the right chip of the pair
{const ramPin=[...Array(24)].map((_,i)=>i+1).find(n=>{const net=WIDX.pin["U608."+n];return net&&!wnetPower(net)&&WR.nets[net].some(m=>m[0]==="U609");});
 if(ramPin){leg("ram",0,ramPin).fire("click");const o=legPos("ram",0,ramPin), n2=WIDX.pin["U608."+ramPin], other=WR.nets[n2].find(m=>m[0]==="U609"), p2=legPos("ram",1,+other[1]);
  t(S.wref==="U608"&&traceLines().some(l=>near(+l.attrs.x1,o.x)&&near(+l.attrs.x2,p2.x)&&near(+l.attrs.y2,p2.y)),"scratchpad RAM pad on the first chip: a line to the matching pad on the second chip (pin "+ramPin+" to "+other[1]+")");
  leg("ram",1,ramPin).fire("click");t(S.wref==="U609"&&S.rect===1,"clicking a pad on the second RAM chip selects that chip (U609)");}}
// mux: each pad belongs to one converter chip
leg("mux",2,3).fire("click");t(S.mux==="SN74LS244"&&S.rect===2&&S.pin===3,"a pad on the third converter chip selects the 74LS244");
leg("mux",0,3).fire("click");t(S.mux==="SN74LS245"&&S.rect===0,"a pad on the first converter chip selects the 74LS245");
// the repeated logic chips now have their own U numbers (SAMS page 18, 12 Dec 2026): a pad picks the pin and draws its joins straight away
leg("l04a",0,3).fire("click");t(S.sel==="l04a"&&S.pin===3&&info.find(e=>e.tag==="button"&&/^wref-/.test(e.id||"")).length===0&&!/U number not known/.test(document.getElementById("pinreadout").textContent)&&/^U602 pin 3/.test(document.getElementById("pinreadout").textContent),"l04a is U602: no chooser, the readout names U602 -> "+document.getElementById("pinreadout").textContent);

// ---- Live mode
const clsOf=(id,r,n)=>leg(id,r,n).className;
document.getElementById("legmode-live").fire("click");
t(S.legmode==="live"&&document.getElementById("legmode-live").attrs["aria-pressed"]==="true"&&document.getElementById("legmode-type").attrs["aria-pressed"]==="false","the Live button switches the mode and shows it pressed");
{ti.pinStates=()=>({cpu:{6:"H"},clk:{},_unsure:{}});
 updateLegs();
 t(clsOf("cpu",0,6).indexOf("s-H")>=0&&clsOf("clk",0,4).indexOf("s-H")>=0,"live: the reported cpu pin 6 and the clk pin 4 on the same wire both turn high");
 t(clsOf("s9901",0,1).indexOf("s-H")>=0&&clsOf("vdp",0,34).indexOf("s-H")>=0,"live: so does every other chip leg on that wire (s9901 pin 1, vdp pin 34)");
 t(clsOf("romh",0,3).indexOf("s-N")>=0&&clsOf("v3",0,4).indexOf("s-N")>=0,"live: an unrelated pad is 'not modelled'");
 t(/live: high/.test(document.getElementById("pinreadout").textContent)||(leg("cpu",0,6).fire("mouseover"),/live: high/.test(document.getElementById("pinreadout").textContent)),"the readout says 'live: high'");
 ti.pinStates=()=>({cpu:{6:"H",8:"P"}});updateLegs();
 t(clsOf("clk",0,12).indexOf("s-N")>=0&&clsOf("cpu",0,8).indexOf("s-P")>=0,"live: nothing is passed through a resistor (cpu pin 8 pulsing leaves clk pin 12 alone)");
 ti.pinStates=()=>({cpu:{6:"H"},clk:{4:"P"}});updateLegs();
 t(clsOf("cpu",0,6).indexOf("s-P")>=0&&clsOf("clk",0,4).indexOf("s-P")>=0,"live: two reports on one wire that disagree: pulsing wins");
 ti.pinStates=()=>({cpu:{6:"Z"}});updateLegs();t(clsOf("clk",0,4).indexOf("s-Z")>=0,"live: a floating report shows as floating");
 ti.pinStates=()=>({clk:{4:"L"},_unsure:{clk:[4]}});updateLegs();leg("clk",0,4).fire("mouseover");
 t(clsOf("cpu",0,6).indexOf("s-L")>=0&&/\(\? not certain\)/.test(document.getElementById("pinreadout").textContent),"live: a reported 'unsure' pin is marked with a '?' in the readout");
 leg("clk",0,4).fire("mouseout");
 // supplies come from the wiring, dim when the supply is off
 t(clsOf("cpu",0,26).indexOf("s-gnd")>=0&&clsOf("cpu",0,1).indexOf("s-m5")>=0&&clsOf("cpu",0,27).indexOf("s-p12")>=0&&clsOf("cpu",0,2).indexOf("s-p5")>=0,"live: supply legs are coloured by rail (ground, -5 V, +12 V, +5 V)");
 t(clsOf("cpu",0,2).indexOf("s-off")>=0,"live: with the machine off the supply legs are dim");
 ti.powered=true;updateLegs();t(clsOf("cpu",0,2).indexOf("s-off")<0&&clsOf("cpu",0,1).indexOf("s-off")<0,"live: with the machine on the supply legs are bright");
 ti.rails.p5=false;updateLegs();t(clsOf("cpu",0,2).indexOf("s-off")>=0&&clsOf("cpu",0,26).indexOf("s-off")<0&&clsOf("cpu",0,1).indexOf("s-off")<0,"live: switching +5 V off dims only the +5 V legs");
 ti.rails.p5=true;ti.powered=false;
 // only changed pads are touched
 ti.pinStates=()=>({cpu:{6:"H"}});updateLegs();
 let touched=0;LEGS.forEach(r=>{const f=r.g.setAttribute;r.g.setAttribute=function(k,v){if(k==="class")touched++;return f.call(this,k,v);};});
 updateLegs();updateLegs();t(touched===0,"live: polling again with the same states touches no pad's class");
 ti.pinStates=()=>({cpu:{6:"L"}});updateLegs();t(touched>0&&touched<=40,"live: when one wire changes, only the legs on it are touched -> "+touched);
 // pinout in the pop-up follows the mode
 leg("cpu",0,6).fire("click");
 const pr=info.find(e=>e.classList.contains("pinp")&&e.attrs["aria-label"].startsWith("Pin 6,"))[0].find(e=>e.tag==="rect"&&e.classList.contains("leg"))[0];
 t(pr.classList.contains("live")&&pr.classList.contains("s-L"),"live: the pinout leg in the pop-up has the same state class as the board leg");
 ti.pinStates=()=>({cpu:{6:"H"}});updateLegs();t(pr.classList.contains("s-H")&&!pr.classList.contains("s-L"),"live: the pinout leg follows the poll without a redraw");
 t(info.find(e=>e.classList.contains("pinlegend"))[0].textContent.indexOf("Pulsing")>=0,"live: the pinout's colour key is the live key");
 // absent or empty pinStates
 delete ti.pinStates;let ok=true;try{updateLegs();}catch(e){ok=false;}
 t(ok&&clsOf("cpu",0,6).indexOf("s-N")>=0&&clsOf("cpu",0,26).indexOf("s-gnd")>=0,"no ti.pinStates: nothing is modelled, supplies still show, no error");
 ti.pinStates=()=>({});updateLegs();t(clsOf("clk",0,4).indexOf("s-N")>=0,"pinStates returning {}: nothing is modelled");
 ti.pinStates=()=>null;ok=true;try{updateLegs();}catch(e){ok=false;}t(ok,"pinStates returning nothing does not break the page");
 delete ti.pinStates;}
t(/legend/.test(fs_html)&&LEGLEG.filter(x=>x[0]==="live").length>=9&&LEGLEG.filter(x=>x[0]==="live"&&!x[1].hidden).length===LEGLEG.filter(x=>x[0]==="live").length&&LEGLEG.filter(x=>x[0]==="type"&&x[1].hidden).length>0,"the legend shows the live key in Live mode and hides the signal-type key");
t(/Grey legs are not worked out by the simulation yet\. Live colours follow the processor's own pins and everything wired straight to them\./.test(fs_html),"the plain sentence about grey legs is on the page");
document.getElementById("legmode-type").fire("click");
t(S.legmode==="type"&&clsOf("cpu",0,6).indexOf("t-ctrl")>=0&&clsOf("cpu",0,6).indexOf("s-")<0,"Signal type button switches back");
{const s0=S.legmode;setPower(true);const a=S.legmode;document.getElementById("legmode-type").fire("click");const b=S.legmode;setPower(false);t(a==="live"&&b==="type"&&S.legmode==="type","switching the machine on goes to Live; the user can override; switching off goes back to Signal type");}

// ---- zoom and pan
fitBoard();
t(board.attrs.viewBox==="0 0 1000 410"&&board.classList.contains("z1")&&!board.classList.contains("z2"),"fit: viewBox is the whole board, class z1");
zoomAt(3,500,200);t(V.w<400&&board.attrs.viewBox!=="0 0 1000 410"&&board.classList.contains("z2")&&!board.classList.contains("z1"),"zoom 3x: viewBox changes, class z2 -> "+board.attrs.viewBox);
t(near(V.x+(500-V.x),500)&&near((500-V.x)/V.w,0.5,0.01),"zoom is about the point given");
zoomAt(2,500,200);t(board.classList.contains("z3")&&!board.classList.contains("z2"),"zoom 6x: class z3");
zoomAt(100,500,200);t(near(V.w,1000/12,0.01),"zoom stops at about 12x");
setView(-500,-500,100);t(V.x>=-20&&V.y>=-20,"panning is clamped to the board plus a small margin");
fitBoard();setView(-50,-50,1000);t(V.x===0&&V.y===0,"at full view the board cannot be pushed aside");
fitBoard();board.fire("keydown",{key:"+"});t(V.w<1000&&board.classList.contains("z1"),"key + zooms in");
{const w=V.w;board.fire("keydown",{key:"-"});t(V.w>w,"key - zooms out");}
zoomAt(4,500,200);{const x=V.x;const e=board.fire("keydown",{key:"ArrowRight"});t(V.x>x&&e.prevented,"arrow keys move the view");}
board.fire("keydown",{key:"0"});t(board.attrs.viewBox==="0 0 1000 410","key 0 fits the board");
document.getElementById("zoomin").fire("click");t(V.w<1000,"the + button zooms in");
document.getElementById("zoomout").fire("click");t(near(V.w,1000),"the - button zooms back out");
S.sel="clk";S.chosen=true;render();document.getElementById("zoomchip").fire("click");
{const l=legPos("clk",0,1),m=legPos("clk",0,11);t(V.w<300&&l.x>V.x&&l.x<V.x+V.w&&m.x>V.x&&m.x<V.x+V.w&&l.y>V.y&&l.y<V.y+V.w*0.41,"Zoom to chip frames the chip and its legs -> "+board.attrs.viewBox);}
document.getElementById("zoomfit").fire("click");t(board.attrs.viewBox==="0 0 1000 410","Fit board button");
t(!/min-width:820px/.test(fs_html)&&/touch-action:none/.test(fs_html),"the board no longer forces a wide minimum and takes touch gestures itself");
// wheel
{const e=board.fire("wheel",{deltaY:-200,deltaMode:0,clientX:500,clientY:200});t(e.prevented&&V.w<1000,"wheel zooms about the pointer");fitBoard();}
// drag does not count as a click
{zoomAt(3,500,200);const x0=V.x;
 board.fire("pointerdown",{pointerId:1,pointerType:"mouse",button:0,clientX:300,clientY:200});
 board.fire("pointermove",{pointerId:1,pointerType:"mouse",clientX:303,clientY:200});t(V.x===x0,"a 3 pixel wobble is not a drag");
 board.fire("pointermove",{pointerId:1,pointerType:"mouse",clientX:380,clientY:210});t(V.x<x0&&board.classList.contains("panning"),"a longer drag pans the board");
 board.fire("pointerup",{pointerId:1,pointerType:"mouse"});
 S.open=false;S.chosen=false;render();
 document.getElementById("c-cpu").fire("click");t(S.open===false,"the click that ends a drag does not open a chip");
 leg("clk",0,4).fire("click");t(S.open===false,"nor a leg");
 S.dragAt=0;document.getElementById("c-cpu").fire("click");t(S.open===true&&S.sel==="cpu","a normal click still opens it");
 fitBoard();}
// pinch
{zoomAt(1,500,200);const w0=V.w;
 board.fire("pointerdown",{pointerId:1,pointerType:"touch",clientX:400,clientY:200});board.fire("pointerdown",{pointerId:2,pointerType:"touch",clientX:600,clientY:200});
 board.fire("pointermove",{pointerId:2,pointerType:"touch",clientX:700,clientY:200});
 t(V.w<w0,"two fingers moving apart zoom in");
 board.fire("pointerup",{pointerId:1,pointerType:"touch"});board.fire("pointerup",{pointerId:2,pointerType:"touch"});S.dragAt=0;fitBoard();}

// ---- the pop-up
t(["infoclose","infotitle","infobox","infobar"].every(id=>document.getElementById(id)),"the pop-up has a title, a title bar and Close");
S.open=true;applyPanel();
document.getElementById("infoclose").fire("click");t(S.open===false&&pn.hidden===true,"Close shuts the pop-up");
{document.getElementById("c-clk").fire("keydown",{key:"Enter"});
 t(S.open===true&&S.sel==="clk"&&document.getElementById("infobox").focused===true,"opened from the keyboard: focus moves into the pop-up");
 document.getElementById("c-clk").focused=false;
 document.fire("keydown",{key:"Escape"});t(S.open===false&&pn.hidden===true,"Esc closes the pop-up");
 t(document.getElementById("c-clk").focused===true,"closing returns focus to the board part");
 document.fire("keydown",{key:"Escape"});t(S.open===false,"Esc with it shut does nothing");
 document.getElementById("c-cpu").fire("click");t(S.open===true,"opened with the mouse: it opens");
 document.fire("keydown",{key:"Escape",target:{id:"tvbox"}});t(S.open===true,"Esc inside the TV box is left for the TV");
 document.fire("keydown",{key:"Escape"});}
{leg("clk",0,4).fire("keydown",{key:"Enter"});t(S.open===true&&S.pin===4&&document.getElementById("infobox").focused===true,"Enter on a focused pad picks it and moves focus into the pop-up");
 document.getElementById("infoclose").fire("click");t(document.getElementById("leg-clk-0-4").focused===true,"closing returns focus to the pad it was opened from");}
// the pop-up is moved by dragging its title bar
{const bar=document.getElementById("infobar"), box=document.getElementById("infobox");
 pn.getBoundingClientRect=()=>({left:0,top:0,width:400,height:500});bar.getBoundingClientRect=()=>({left:0,top:0,width:400,height:40});
 document.getElementById("boardarea").getBoundingClientRect=()=>({left:20,top:100,right:1000,width:980,height:410});
 const at=()=>[parseFloat(pn.style.left),parseFloat(pn.style.top)];
 const KEY="ti99.popupPos";
 t(!/infomove/.test(fs_html)&&!/id="infomove"/.test(fs_html)&&!/S\.dock|dockr|dockl/.test(fs_html),"there is no Move button and no left/right docking left");
 t(/id="infobar" tabindex="0" aria-label="Move the details panel[^"]*" title="[^"]*Double-click/.test(fs_html),"the title bar is focusable, labelled, and has a hint");
 S.open=false;applyPanel();delete store[KEY];S.pos=null;
 S.open=true;applyPanel();
 t(at()[0]===590&&at()[1]===110,"first open: top-right of the board area ("+at()+")");
 // a drag
 bar.fire("pointerdown",{pointerId:7,pointerType:"mouse",clientX:300,clientY:120,button:0});
 bar.fire("pointermove",{pointerId:7,clientX:100,clientY:420});
 bar.fire("pointerup",{pointerId:7});
 t(at()[0]===390&&at()[1]===410,"dragging the bar moves the pop-up ("+at()+")");
 t(JSON.parse(store[KEY]).left===390&&JSON.parse(store[KEY]).top===410,"the new spot is stored");
 t(S.dragAt>0,"a drag is not taken as a click on the board");S.dragAt=0;
 // a press on a button does not start a drag
 {const x=at();document.getElementById("infoclose").fire("pointerdown",{pointerId:8,clientX:5,clientY:5});bar.fire("pointermove",{pointerId:8,clientX:200,clientY:200});t(at()[0]===x[0]&&at()[1]===x[1],"pointer events from a button do not drag (no capture started)");}
 // a different chip, still open: stays put
 document.getElementById("c-clk").fire("click");t(S.sel==="clk"&&S.open&&at()[0]===390&&at()[1]===410,"opening a different part while it is open does not move it");
 // shut and open again: remembered
 S.open=false;applyPanel();S.pos=null;S.open=true;applyPanel();t(at()[0]===390&&at()[1]===410,"after closing, and even after a reload (memory cleared), it opens at the remembered spot");
 // keyboard
 bar.fire("keydown",{key:"ArrowRight"});t(at()[0]===410&&at()[1]===410,"Arrow right moves it 20px");
 bar.fire("keydown",{key:"ArrowUp",shiftKey:true});t(at()[1]===350,"Shift+arrow moves it 60px");
 t(JSON.parse(store[KEY]).left===410&&JSON.parse(store[KEY]).top===350,"the keyboard move is remembered");
 {const e=bar.fire("keydown",{key:"ArrowDown",target:document.getElementById("infoclose")});t(at()[1]===350,"arrow keys on a button do not move it");}
 // keeping it on screen
 bar.fire("pointerdown",{pointerId:9,clientX:0,clientY:0,button:0});bar.fire("pointermove",{pointerId:9,clientX:5000,clientY:5000});bar.fire("pointerup",{pointerId:9});
 t(at()[0]===1000&&at()[1]===700,"dragged far away: it stays inside the window with at least 200px of it in view ("+at()+")");
 bar.fire("pointerdown",{pointerId:9,clientX:0,clientY:0,button:0});bar.fire("pointermove",{pointerId:9,clientX:-5000,clientY:-5000});bar.fire("pointerup",{pointerId:9});
 t(at()[0]===0&&at()[1]===0,"dragged off the top left: it stops at the corner");
 // a window that gets smaller: shown spot is clamped, stored one is not overwritten
 bar.fire("pointerdown",{pointerId:9,clientX:0,clientY:0,button:0});bar.fire("pointermove",{pointerId:9,clientX:900,clientY:700});bar.fire("pointerup",{pointerId:9});
 {global.innerWidth=800;global.innerHeight=500;(global.__resize||[]).forEach(f=>f());
  t(at()[0]===400&&at()[1]===300,"smaller window: what is shown is clamped ("+at()+")");
  t(JSON.parse(store[KEY]).left===900&&JSON.parse(store[KEY]).top===700,"the stored spot is not overwritten by a resize");
  global.innerWidth=1400;global.innerHeight=900;(global.__resize||[]).forEach(f=>f());t(at()[0]===900&&at()[1]===700,"window large again: back where the user left it");}
 // double-click puts it back
 bar.fire("dblclick");t(!(KEY in store),"double-click forgets the stored spot");t(at()[0]===590&&at()[1]===110,"double-click returns it to the default spot");
 // phone layout: no inline position
 global.__wide=false;S.open=false;applyPanel();S.open=true;applyPanel();t(pn.style.left===""&&pn.style.top==="","narrow window: no inline left/top (the bottom sheet CSS rules)");
 bar.fire("keydown",{key:"ArrowRight"});t(pn.style.left==="","narrow window: arrow keys do nothing");
 global.__wide=true;S.open=false;applyPanel();delete store[KEY];S.pos=null;}
t(/#infopanel\{[^}]*pointer-events:none/.test(fs_html)&&/\.infobox\{[^}]*pointer-events:auto/.test(fs_html)&&!/backdrop|modal-bg/.test(fs_html),"CSS: the pop-up lets clicks through to the board (no backdrop)");
t(/@media \(max-width:900px\)\{[^@]*#infopanel[^@]*height:60vh/.test(fs_html)&&/\.stage,\.lower\{grid-template-columns:1fr\}/.test(fs_html),"CSS: under 900px the pop-up is a bottom sheet 60% high and the columns stack");
t(/\.stage\{display:grid;grid-template-columns:minmax\(0,1fr\) 340px/.test(fs_html),"CSS: wide screens have the board column and a 340px column");
{const order=["tvcard","scopecard","checkcard"].map(i=>fs_html.indexOf('id="'+i+'"'));t(order[0]<order[1]&&fs_html.indexOf('class="lower"')>order[1]&&fs_html.indexOf('class="lower"')<order[2],"page order: board and TV column, Scope, then Walkthroughs and Memory map, then the checklist");}
t(fs_html.indexOf('id="boardcard"')<fs_html.indexOf('id="tvcard"'),"the board comes before the TV in the page (so on narrow screens: board, TV, the rest)");

// ---- joined-to buttons pan and zoom the board, and do not scroll the page
global.__scrolled=[];fitBoard();S.sel="cpu";S.chosen=true;S.open=true;render();
{const c6=document.getElementById("leg-cpu-0-6");leg("cpu",0,6).fire("click");
 gotoJoin("U601","4");
 const at=legPos("clk",0,4);
 t(S.sel==="clk"&&S.pin===4&&V.w<400&&at.x>V.x&&at.x<V.x+V.w&&at.y>V.y&&at.y<V.y+V.w*0.41,"a Joined to button zooms the board so the target leg is in view -> "+board.attrs.viewBox);
 t(__scrolled.length===0,"and the page does not scroll");
 // already zoomed in further: do not zoom out
 zoomAt(2,at.x,at.y);const w=V.w;gotoJoin("U600","6");
 const at2=legPos("cpu",0,6);t(V.w<=w+1e-9&&at2.x>V.x&&at2.x<V.x+V.w,"already zoomed in further: it pans but never zooms out");
 fitBoard();gotoJoin("U601","4");t(document.getElementById("pinjoins").focused===true,"focus lands on the Joined to block");}

// ---- the checklist item for the four unsure chips
{const c=CHECKS.find(x=>x.id==="pin1-ends");t(c&&c.part==="s9901"&&c.also.join()==="op,til1,til2"&&c.kind==="look"&&/notch/.test(c.how)&&/which end/.test(c.expect),"checklist item 'pin1-ends' covers the four chips");
 S.sel="op";render();t(info.find(e=>e.id==="tocheck-btn").length===0&&openChecks("op").length===0,"the four chips no longer show a 'thing to confirm' line (pin 1 ends checked on the board, 12 Dec)");
 S.sel="clk";render();t(info.find(e=>e.id==="tocheck-btn").length===1,"(the clock driver still has its own item: pin 17)");}
S.sel="s9901";render();t(info.find(e=>e.className==="pinsrc").some(e=>/^Pin 1 is drawn at the bottom right/.test(e.textContent)&&!/Not confirmed/.test(e.textContent)),"the pinout in the pop-up says where pin 1 is drawn, now confirmed for the 9901");
S.sel="cpu";render();t(info.find(e=>e.className==="pinsrc").some(e=>/^Pin 1 is drawn at the bottom left .* notch at the left end\. Read from the owner's photo/.test(e.textContent)),"the cpu pinout says pin 1 is bottom left, notch at the left");
// ---- the pop-up pinout is drawn the way the chip sits on the board: pin 1 corner and direction of travel match legPos()
{const sgn=v=>Math.abs(v)<0.5?0:Math.sign(v);
 const popBox=()=>{const sv=info.find(e=>e.tag==="svg")[0],body=sv.find(e=>e.tag==="rect"&&e.attrs.rx==="6")[0];return [+body.attrs.x+ +body.attrs.width/2,+body.attrs.y+ +body.attrs.height/2];};
 const popPos=n=>{const r=POUT.rects[n];return [+r.attrs.x+ +r.attrs.width/2,+r.attrs.y+ +r.attrs.height/2];};
 for(const id of ["g0","snd","cpu","romh","l32b","s9901"]){
  S.sel=id;S.rect=0;render();const N=P[id].pins,nn=N/2,c=popBox(),bc=cx(id,0),pins=[1,2,nn,nn+1,N];
  const pop=pins.map(k=>{const q=popPos(k);return [sgn(q[0]-c[0]),sgn(q[1]-c[1])];}), brd=pins.map(k=>{const q=legPos(id,0,k);return [sgn(q.x-bc[0]),sgn(q.y-bc[1])];});
  t(JSON.stringify(pop)===JSON.stringify(brd),id+": pop-up pins 1, 2, n, n+1 and N sit on the same sides as on the board -> "+JSON.stringify(pop));
  const a=popPos(1),b=popPos(2),z=popPos(N),bb=[legPos(id,0,1),legPos(id,0,2),legPos(id,0,N)];
  t(sgn(b[0]-a[0])===sgn(bb[1].x-bb[0].x)&&sgn(b[1]-a[1])===sgn(bb[1].y-bb[0].y),id+": pop-up numbering runs the same way as on the board (pin 1 to pin 2)");
  t(sgn(z[0]-a[0])===sgn(bb[2].x-bb[0].x)&&sgn(z[1]-a[1])===sgn(bb[2].y-bb[0].y),id+": pin N is on the same side of pin 1 as on the board");
  t(info.find(e=>e.className==="pinway").some(e=>e.textContent.indexOf(LEGDIR[id].notch==="left"?"notch at the left, pin 1 bottom left":"notch at the bottom, pin 1 bottom right")>=0&&(LEGDIR[id].sure||/\(not confirmed\)/.test(e.textContent))),id+": the line above the drawing says where the notch and pin 1 are");
  t(/pin 1 at bottom (left|right)/.test(info.find(e=>e.tag==="svg")[0].attrs["aria-label"])||info.find(e=>e.tag==="svg")[0].attrs["aria-label"].indexOf(LEGDIR[id].notch==="left"?"pin 1 bottom left":"pin 1 bottom right")>=0,id+": the drawing's aria-label says where pin 1 is");
 }
 S.sel="cpu";S.rect=0;render();const sv=info.find(e=>e.tag==="svg")[0];
 t(sv.style.maxWidth==="100%"&&+sv.attrs.width<760,"cpu drawn sideways fits the pop-up width by scaling (natural "+sv.attrs.width+" wide)");
 S.sel="til1";S.rect=0;render();t(info.find(e=>e.tag==="text"&&e.textContent==="?").length>0,"unsure pins keep their ? marks in the new layout (TIL119 pins 3 to 6; the video chip, sound pin 9 and every ram pin are now confirmed on Ian's board)");
 S.sel="cpu";S.pin=33;render();const g33=document.getElementById("info").find(e=>e.classList.contains("pinp")&&e.attrs["aria-label"].indexOf("Pin 33")===0);
 g33[0].fire("click");t(S.pin===33,"clicking a leg in the sideways pop-up still picks the pin");
 S.pin=null;}
// the no-pin rect on every render: rebuilt legs? no
t(legsG().length===all.length&&legsG()[0]===all[0],"the pads are built once and are not rebuilt by render()");
`;
const scopeMain=String.raw`
const $e=id=>document.getElementById(id);const near=(a,b,e)=>Math.abs(a-b)<(e||0.001);
setRightTab("scope");   // the Scope is on its own tab now; it only draws while that tab is showing
{const ids=["scopecanvas","scope-tdiv","scope-hold","scope-trig","scope-send-a","scope-send-b","scope-clear-a","scope-clear-b","scope-status","scope-honesty","scope-read-a","scope-read-b","scope-chan-a","scope-chan-b"];
 console.log("     missing: "+ids.filter(id=>document.getElementById("scopecard").find(e=>e.id===id).length!==1).join()+" labels: "+document.getElementById("scopecard").find(e=>e.tag==="label").map(e=>e.attrs["for"]).join());}
const leg=(id,r,n)=>document.getElementById("leg-"+id+"-"+r+"-"+n);
const pin=(chip,name)=>PINS[chip].list.find(e=>e[1]===name)[0];
const lvAt=(w,x)=>{let l=w.level0;for(const e of w.edges){if(e[0]<=x)l=e[1];else break;}return l;};
const drawn=()=>__draw.length, texts=()=>__draw.filter(d=>d[0]==="fillText").map(d=>d[1]);
const info=document.getElementById("info");
const rom=(words)=>{ti.rom.fill(0);const put=(a,w)=>{ti.rom[a]=w>>8;ti.rom[a+1]=w&255;};put(0,0x8300);put(2,0x20);words.forEach((w,i)=>put(0x20+2*i,w));Object.keys(ti.have).forEach(k=>ti.have[k]=true);};
const LOOP=[0x02E0,0x8300,0x0201,0x1234,0xC801,0x8320,0x0581,0x10FC], SPIN=[0x10FF];
const MEMEN=pin("TMS9900","MEMEN*"), DBIN=pin("TMS9900","DBIN"), IAQ=pin("TMS9900","IAQ"), PHI1C=pin("TMS9900","PHI1"), PHI1K=pin("TIM9904","PHI1"), CRUCLK=pin("TMS9900","CRUCLK");

// ---- the card
t(["scopecanvas","scope-tdiv","scope-hold","scope-trig","scope-send-a","scope-send-b","scope-clear-a","scope-clear-b","scope-status","scope-honesty","scope-read-a","scope-read-b","scope-chan-a","scope-chan-b"].every(id=>document.getElementById("scopecard").find(e=>e.id===id).length===1),"the Scope card holds the canvas, both channel lines, Clear and Send buttons, the three controls, the readouts and the note");
{const o=$e("scope-tdiv").find(e=>e.tag==="option").map(e=>e.value+"|"+e.textContent).join(", ");
 t(o==="0.2|0.2 microseconds, 0.5|0.5 microseconds, 1|1 microsecond, 2|2 microseconds, 5|5 microseconds, 10|10 microseconds, 20|20 microseconds, 50|50 microseconds, 100|100 microseconds, 200|200 microseconds, 500|500 microseconds, 1000|1 millisecond, 2000|2 milliseconds, 5000|5 milliseconds","time per division offers 0.2 microseconds to 5 milliseconds in the asked steps");}
t($e("scope-trig").find(e=>e.tag==="option").map(e=>e.textContent).join("|")==="Off|Rising edge on A|Falling edge on A","trigger: Off, Rising edge on A, Falling edge on A");
t(document.getElementById("scopecard").find(e=>e.tag==="label").map(e=>e.attrs["for"]).sort().join()==="scope-tdiv,scope-trig","both selects have a label");
t($e("scope-status").attrs.role==="status"&&$e("scopecanvas").attrs.role==="img"&&/Scope screen/.test($e("scopecanvas").attrs["aria-label"]),"the screen has a text alternative and the status line is a live region");
{const n=$e("scope-honesty").textContent;
 t(/perfect squares/.test(n)&&/rounded edges, some ringing and the real voltages/.test(n)&&/simplified clock counting/.test(n)&&/exact widths are not/.test(n)&&/60 frames a second/.test(n)&&/50/.test(n)&&/interrupt line/.test(n)&&/holding their last value between accesses/.test(n)&&/not driven then/.test(n)&&/about 5 V/.test(n)&&/about 12 V/.test(n)&&/SAMS/.test(n),"the honesty note covers edges, timing, 60 against 50 frames, data pins and the voltages");
 t(!/innerHTML/.test(fs_html),"no innerHTML anywhere in the page");}
{const small=[];let m;const css=fs_html.split("\n").filter(l=>/#scopecard/.test(l)).join("\n");const re=/font(?:-size)?\s*:\s*(?:[a-z0-9 ]*?\s)?(\d+(?:\.\d+)?)px/gi;while((m=re.exec(css)))if(+m[1]<11)small.push(m[0]);
 const re2=/\.font\s*=\s*"[^"]*?(\d+)px/g;while((m=re2.exec(fs_html)))if(+m[1]<11)small.push(m[0]);
 t(small.length===0,"no text smaller than 11px in the Scope card's styles or on the scope screen"+(small.length?" -> "+small.join(" ; "):""));}
t($e("scope-send-a").disabled===true&&$e("scope-send-b").disabled===true&&$e("scope-clear-a").disabled===true,"with nothing picked the Send buttons and Clear are disabled");
t(ti.tr===false,"recording is off while the scope is empty");

// ---- the screen with nothing on it: drawn once, then not every frame
scopeFrame();
{const n=drawn();t(/Switch the console on to see signals/.test($e("scope-status").textContent),"console off: the screen says 'Switch the console on to see signals' -> "+$e("scope-status").textContent);
 scopeFrame();scopeFrame();t(drawn()===n&&n>0,"an empty scope is drawn once and then costs nothing per frame (no redraw)");}

// ---- picking a leg in the pinout sets channel A
S.sel="cpu";S.chosen=true;S.open=true;render();
info.find(e=>e.classList.contains("pinp")&&e.attrs["aria-label"].startsWith("Pin "+MEMEN+","))[0].fire("click");
t(SC.A&&SC.A.sig==="MEMEN*"&&SC.A.chip==="cpu"&&SC.B===null,"picking a pin in the pinout puts it on channel A (MEMEN*)");
t(/U600 pin 63 MEMEN\*/.test($e("scope-chan-a").textContent)&&/Empty/.test($e("scope-chan-b").textContent),"channel A names the chip, pin and signal; channel B says it is empty -> "+$e("scope-chan-a").textContent);
t(ti.tr===true,"a signal is on the scope, so recording is on");
t($e("scope-send-b").disabled===false&&$e("scope-clear-a").disabled===false,"Send and Clear are enabled now");
// the pop-up and the readout still work exactly as before
t(S.pin===MEMEN&&S.open===true&&/^U600 pin 63 MEMEN\*  \|  /.test($e("pinreadout").textContent),"the pop-up and the readout under the board work as before -> "+$e("pinreadout").textContent);

// ---- a second pick does not take channel A; Send to channel B does
leg("cpu",0,DBIN).fire("click");
t(SC.A.sig==="MEMEN*"&&SC.B===null,"picking another leg leaves channel A alone");
$e("scope-send-b").fire("click");
t(SC.B&&SC.B.sig==="DBIN"&&/pin 29 DBIN/.test($e("scope-chan-b").textContent),"Send to channel B puts the picked leg (DBIN) on channel B -> "+$e("scope-chan-b").textContent);
$e("scope-send-a").fire("click");t(SC.A.sig==="DBIN","Send to channel A replaces channel A");
$e("scope-send-a").fire("click");leg("cpu",0,MEMEN).fire("click");$e("scope-send-a").fire("click");t(SC.A.sig==="MEMEN*","(and back)");

// ---- console off: the message, and the traces labelled
scopeDirty();scopeFrame();
t(/Switch the console on to see signals/.test($e("scope-status").textContent)&&texts().indexOf("A")>=0&&texts().indexOf("B")>=0,"console off, channels set: the same message, and the A and B labels are still at the left edge");

// ---- run the synthetic program and look at the screen
rom(LOOP);setPower(true);ti.run(60000);
$e("scope-tdiv").value="1";$e("scope-tdiv").fire("change");
{__draw.length=0;scopeFrame();
 t(__draw.some(d=>d[0]==="stroke")&&__draw.some(d=>d[0]==="lineTo")&&drawn()>20,"powered on: a trace is drawn");
 const W=30, w=ti.traceWave("MEMEN*",ti.cyc-W,ti.cyc), st=TI99.waveStats(w);
 t($e("scope-read-a").textContent.indexOf("High for "+Math.round(st.high*100)+"% of the time")>=0&&/pulses a second/.test($e("scope-read-a").textContent),"the readout for A says how long it is high and the pulse rate -> "+$e("scope-read-a").textContent);
 t(texts().filter(x=>x==="A").length>=1&&texts().filter(x=>x==="B").length>=1,"both traces carry their letter at the left edge");
 t(__draw.filter(d=>d[0]==="set:strokeStyle").some(d=>d[1]==="#ffb53d")&&__draw.filter(d=>d[0]==="set:strokeStyle").some(d=>d[1]==="#5ec8ff"),"the two traces are drawn in two colours (and labelled, so colour is not the only clue)");
 // graticule 10 across, 8 down
 const strokes=__draw.filter(d=>d[0]==="moveTo");t(strokes.length>=11+9,"the graticule has its 11 vertical and 9 horizontal lines (10 by 8 divisions)");
 t(/Running/.test($e("scope-status").textContent),"status says Running -> "+$e("scope-status").textContent);}

// ---- the clock on channel B at 0.5 microseconds a division
leg("clk",0,PHI1K).fire("click");
$e("scope-clear-b").fire("click");t(SC.B===null&&$e("scope-clear-b").disabled===true&&/Empty/.test($e("scope-chan-b").textContent),"Clear empties channel B");
$e("scope-send-b").fire("click");t(SC.B.sig==="PHI1"&&SC.B.chip==="clk","the clock driver's PHI1 output goes on B");
$e("scope-tdiv").value="0.5";$e("scope-tdiv").fire("change");
ti.run(200);scopeFrame();
t(/regular: 3\.00 MHz/.test($e("scope-read-b").textContent)&&/High for 25% of the time/.test($e("scope-read-b").textContent),"B reads a regular 3.00 MHz clock, high a quarter of the time -> "+$e("scope-read-b").textContent);
t(/12 V clock phases/.test(SC.B.health),"B: the notes line for clock driver pin 12 comes from its Where to probe row -> "+SC.B.health);
t($e("scope-health-b").textContent.indexOf("What the notes say to expect (B): ")===0,"and is shown under the readouts");
// the same wire, never through a resistor
{const rd=LEGIDX.romh[0], cand=Object.keys(rd).map(n=>rd[n]).filter(r=>{const x=scopeSignalOf(r);return x&&/^[AD]\d+$/.test(x.sig);});
 t(cand.length>=8,"legs on the same wire as a processor address or data pin show that pin's signal (ROM): "+cand.length+" of them");
 const r=cand[0],x=scopeSignalOf(r);scopeSet("B",r);t(SC.B.sig===x.sig&&/on the same wire as/.test(SC.B.label),"the label says the signal comes along the wire -> "+SC.B.label);}
{const r=LEGIDX.s9901[0][11];const x=scopeSignalOf(r);t(x&&x.sig==="INTREQ*","the TMS9901's interrupt request output (pin 11) shares a wire with the processor's INTREQ* -> "+JSON.stringify(x));}
{const c8=LEGIDX.cpu[0][8], k12=LEGIDX.clk[0][12];t(scopeSignalOf(c8).chip==="cpu"&&scopeSignalOf(k12).chip==="clk"&&c8.net!==k12.net,"processor pin 8 and clock driver pin 12 are on different wires (a resistor between), and each shows its own signal");}
{let viaR=0,bad=0;LEGS.forEach(r=>{if(scopeSignalOf(r))return;if(!WR||!r.ref)return;const j=wjoin(r.ref,String(r.pin));if(j.st!=="net"||j.power)return;
  j.hops.forEach(h=>h.chips.forEach(m=>{const ids=REFPARTS[m[0]]||[];const rec=ids.length===1&&(LEGIDX[ids[0]]||[])[0]?LEGIDX[ids[0]][0][m[1]]:null;if(rec&&scopeOwn(rec)){viaR++;if(scopeSignalOf(r))bad++;}}));});
 console.log("     legs that reach a processor or clock pin only through a resistor or coil: "+viaR);
 t(bad===0,"a leg that reaches a modelled pin only through another part (resistor, coil) shows nothing");}

// ---- a leg the simulation does not work out
{const r=LEGIDX.v3[0][4];t(scopeSignalOf(r)===null,"(the video RAM's row strobe is not a signal the history can produce)");
 leg("v3",0,4).fire("click");$e("scope-clear-a").fire("click");$e("scope-send-a").fire("click");
 t(SC.A&&SC.A.sig===null&&/Not worked out by the simulation yet/.test($e("scope-chan-a").textContent),"an unmodelled leg on A: the channel says 'Not worked out by the simulation yet' -> "+$e("scope-chan-a").textContent);
 __draw.length=0;scopeFrame();
 t(texts().indexOf("Not worked out by the simulation yet")>=0&&/Not worked out by the simulation yet/.test($e("scope-read-a").textContent),"the screen and the readout say it too, and nothing is drawn for A");
 t(ti.tr===true,"B still holds a signal, so recording stays on");
 $e("scope-clear-b").fire("click");
 t(SC.B===null&&ti.tr===false,"with nothing but an unmodelled leg left, recording switches off");
 $e("scope-clear-a").fire("click");t(SC.A===null,"Clear empties A too");}

// ---- trigger: a repeating signal stands still
rom(SPIN);setPower(false);setPower(true);ti.run(30000);
leg("cpu",0,IAQ).fire("click");$e("scope-clear-a").fire("click");$e("scope-send-a").fire("click");
leg("cpu",0,MEMEN).fire("click");$e("scope-send-b").fire("click");
t(ti.tr===true&&SC.A.sig==="IAQ"&&SC.B.sig==="MEMEN*","(IAQ on A, MEMEN* on B, with a one-instruction loop)");
$e("scope-tdiv").value="0.5";$e("scope-tdiv").fire("change");
ti.run(5000);
{const shapes=new Set();let ok1=true;
 $e("scope-trig").value="rise";$e("scope-trig").fire("change");
 for(let i=0;i<7;i++){
   ti.run(137+i*29);
   const win=scopeWindow(), wa=ti.traceWave("IAQ",win.t0-3,win.t0+3), wb=ti.traceWave("MEMEN*",win.t0,win.t0+win.W);
   ok1=ok1&&lvAt(wa,win.t0-0.5)==="L"&&lvAt(wa,win.t0+0.5)==="H"&&win.t0+win.W<=win.newest;
   shapes.add(JSON.stringify(wb.edges.map(e=>[e[0]-win.t0,e[1]])));
 }
 t(ok1,"rising edge trigger: the screen starts on a rising edge of A that still has a full screen after it");
 t(shapes.size===1,"and a repeating signal stands still: seven different moments give the same picture");
 const win=scopeWindow(), later=ti.traceWave("IAQ",win.t0+0.01,win.newest-win.W);
 t(later.edges.filter(e=>e[1]==="H").length===0,"it is the most recent such edge");
 $e("scope-trig").value="fall";$e("scope-trig").fire("change");
 const wf=scopeWindow(), fa=ti.traceWave("IAQ",wf.t0-3,wf.t0+3);
 t(lvAt(fa,wf.t0-0.5)==="H"&&lvAt(fa,wf.t0+0.5)==="L","falling edge trigger: the screen starts on a falling edge");
 $e("scope-trig").value="off";$e("scope-trig").fire("change");
 const wo=scopeWindow();t(near(wo.t0,wo.newest-wo.W,1e-9),"trigger off: the screen shows the latest stretch, ending now");}
{$e("scope-trig").value="rise";$e("scope-trig").fire("change");
 leg("cpu",0,CRUCLK).fire("click");$e("scope-send-a").fire("click");ti.run(2000);
 const w=scopeWindow();t(/No matching edge/.test(w.note)&&near(w.t0,w.newest-w.W,1e-9),"a trigger with nothing to trigger on falls back to the latest screen and says so");
 scopeFrame();t(/No matching edge/.test($e("scope-status").textContent),"(and the status line says so)");
 $e("scope-trig").value="off";$e("scope-trig").fire("change");}

// ---- Hold
leg("cpu",0,IAQ).fire("click");$e("scope-send-a").fire("click");
ti.run(3000);scopeFrame();
{const n0=ti.trN;
 $e("scope-hold").fire("click");
 t(SC.hold===true&&ti.tr===false&&$e("scope-hold").textContent==="Run","Hold freezes the capture: recording stops and the button now says Run");
 scopeFrame();const n=drawn();
 ti.run(8000);scopeFrame();scopeFrame();
 t(drawn()===n&&ti.trN===n0,"while held, nothing more is recorded and the screen is not redrawn");
 t(/Held/.test($e("scope-status").textContent),"the status line says it is held -> "+$e("scope-status").textContent);
 $e("scope-tdiv").value="1";$e("scope-tdiv").fire("change");scopeFrame();
 t(drawn()>n,"a held capture can still be looked at differently (another time per division redraws it)");
 $e("scope-hold").fire("click");
 t(SC.hold===false&&ti.tr===true&&$e("scope-hold").textContent==="Hold","Run starts recording again");
 ti.run(4000);const m=drawn();scopeFrame();t(drawn()>m,"and the screen moves on again");}

// ---- every speed: the screen is never blank
for(const sp of [1,0.1,0.01,0.0005]){
  speed=sp;setPower(false);setPower(true);scopeDirty();
  let drew=0,blank=0;
  for(let i=1;i<=8;i++){const n=drawn();tick(i*16);if(drawn()>n)drew++;if(/Switch the console on/.test($e("scope-status").textContent))blank++;}
  t(drew===8&&blank===0,"speed "+sp+": the scope redraws on each of 8 frames and never shows the 'switch on' message ("+drew+" redraws)");
}
speed=1;
{ // at the slowest speed the history grows a little each frame; the screen keeps showing the most recent stretch
  speed=0.0005;setPower(false);setPower(true);
  const r0=ti.traceRange();tick(16);tick(32);const r1=ti.traceRange();
  t(r1.newest>r0.newest&&r1.newest-r1.oldest<200,"Crawl: only a few cycles pass per frame ("+(r1.newest-r0.newest)+") but the window just follows the newest history");
  speed=1;}

// ---- unused scope costs nothing: no recording once both channels are empty
$e("scope-clear-a").fire("click");$e("scope-clear-b").fire("click");
t(ti.tr===false&&SC.A===null&&SC.B===null,"empty scope: recording is off");
{const n=ti.trN;setPower(false);setPower(true);ti.run(5000);t(ti.trN===n||ti.tr===false,"and the machine runs without recording");}
// ---- settings are remembered, legs are not
t(localStorage.getItem("ti99-scope-tdiv")==="1"&&localStorage.getItem("ti99-scope-trig")==="off","time per division and trigger are saved");
$e("scope-tdiv").value="5000";$e("scope-tdiv").fire("change");$e("scope-trig").value="fall";$e("scope-trig").fire("change");
t(localStorage.getItem("ti99-scope-tdiv")==="5000"&&localStorage.getItem("ti99-scope-trig")==="fall","changed settings are saved ("+localStorage.getItem("ti99-scope-tdiv")+", "+localStorage.getItem("ti99-scope-trig")+")");
t(!Object.keys(store).some(k=>/scope/.test(k)&&!/tdiv|trig/.test(k)),"nothing else about the scope is stored (the picked legs are not remembered)");
`;
const scopeReload=String.raw`
const $e=id=>document.getElementById(id);
t(SC.tdiv===SC_TDIV.indexOf(5000)&&$e("scope-tdiv").value==="5000"&&SC.trig==="fall"&&$e("scope-trig").value==="fall","after a reload the time per division (5 milliseconds) and the trigger (falling edge) are back");
t(SC.A===null&&SC.B===null&&ti.tr===false,"after a reload the channels are empty and recording is off");
`;
const noWiring=String.raw`
let threw=false;
try{PARTS.forEach(p=>{S.sel=p.id;render();});}catch(e){threw=true;console.log(e.stack.split("\n").slice(0,3).join("\n"));}
t(!threw&&WR===null,"(no wiring list) every part still renders");
const total=PARTS.filter(p=>p.kind==="chip").reduce((a,p)=>a+p.pins*rr(p).length,0);
t(document.getElementById("board").find(e=>e.tag==="g"&&e.classList.contains("leg")).length===total,"(no wiring list) every pad is still drawn");
document.getElementById("leg-cpu-0-6").fire("click");
t(S.pin===6&&S.open===true&&document.getElementById("trace").find(e=>e.tag==="line").length===0&&document.getElementById("trace").find(e=>e.tag==="rect").length===1,"(no wiring list) picking a pad works: no lines, just the ring on the picked pad");
t(/^U600 pin 6 RESET\*  \|  type: Control$/.test(document.getElementById("pinreadout").textContent),"(no wiring list) the readout still shows the pin, with no invented wire -> "+document.getElementById("pinreadout").textContent);
setLegMode("live");let ok=true;try{updateLegs();}catch(e){ok=false;}
t(ok&&document.getElementById("leg-cpu-0-26").className.indexOf("s-gnd")>=0,"(no wiring list) Live mode works, supplies from pins.js types");
gotoJoin("U601","4");t(true,"(no wiring list) gotoJoin does nothing harmful");
`;
const noChip=String.raw`
let threw=false;try{PARTS.forEach(p=>{S.sel=p.id;render();});}catch(e){threw=true;console.log(e.stack.split("\n").slice(0,3).join("\n"));}
const g=document.getElementById("leg-cpu-0-6");
t(!threw&&g&&g.attrs["aria-label"]==="Processor (CPU) pin 6"&&g.className.indexOf("t-none")>=0&&g.find(e=>e.className==="pname").length===0,"(no pin data for the processor) its pads are still drawn, grey, with no names");
g.fire("click");t(S.pin===6&&S.open===true,"(no pin data) picking a pad still selects the pin");
t(document.getElementById("pinreadout").textContent.indexOf("U600 pin 6")===0,"(no pin data) the readout still works");
`;
function run(label,code,setup){
  try{ if(setup)setup(); if(byId.board)byId.board.children=[]; if(byId.scopecard)byId.scopecard.children=[]; eval(SRC+"\n;"+code); }
  catch(e){console.log("FAIL EXCEPTION in "+label,e.stack.split("\n").slice(0,6).join("\n"));bad++;}
}
const T="const t=__t;";
run("main",T+main);
for(const k of Object.keys(store))delete store[k];
run("scope",T+scopeMain);
run("scope reload",T+scopeReload);
run("no wiring",T+noWiring,()=>{delete global.WIRING;});
require(__dirname+'/../nets.js');
{const saved=global.PINS["TMS9900"];delete global.PINS["TMS9900"];run("no pin data",T+noChip);global.PINS["TMS9900"]=saved;}
console.log(bad?"legs test: "+bad+" failure(s)":"legs test: all good");process.exit(bad?1:0);
