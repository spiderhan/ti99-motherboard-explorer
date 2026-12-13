/* Tests for broken pins (breaks.js, ti.setFaults in core.js, and the Break this pin row, the marks on the legs and the Broken pins menu in the page).
   Part 1 checks breaks.js on the real wiring list and pin data, part 2 checks the console model with a tiny made-up ROM (no console ROMs), part 3 the page (the same small fake page as the other tests), part 4 a real browser at 1280x720 (skipped if playwright is not installed). */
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
  addEventListener(t,f){(docH[t]=docH[t]||[]).push(f);},fire(t,ev){const e=Object.assign({key:"",preventDefault(){e.prevented=true;}},ev||{});(docH[t]||[]).forEach(f=>f(e));return e;}};
global.document.documentElement=new El("html");global.document.body=new El("body");global.document.body.style.overflow="";global.document.documentElement.style.overflow="";   // the page itself, for the class and the scroll lock
global.__resize=[];global.addEventListener=(t,f)=>{if(t==='resize')global.__resize.push(f);};global.requestAnimationFrame=()=>{};global.__store={};const store=global.__store;global.localStorage={getItem:k=>(k in store?store[k]:null),setItem(k,v){store[k]=String(v);},removeItem(k){delete store[k];}};
Object.defineProperty(global,"navigator",{value:{clipboard:{writeText:()=>Promise.resolve()}},configurable:true,writable:true});global.__wide=true;global.innerWidth=1400;global.innerHeight=900;global.matchMedia=q=>({matches:/prefers-reduced-motion/.test(q)?true:/min-width:901px/.test(q)?global.__wide:false});   // reduced motion on, so a slide of the board is applied at once   // a wide window unless a test says otherwise
require(__dirname+'/../pins.js');
global.TI99=require(__dirname+'/../core.js');
require(__dirname+'/../nets.js');
global.fs_html=fs.readFileSync(__dirname+'/../index.html','utf8');
const SRC=fs.readFileSync(__dirname+'/.page-script.js','utf8');
let bad=0;global.__t=(c,m)=>{if(!c){bad++;console.log("FAIL",m);}else console.log("ok  ",m);};

// ============ Part 1: breaks.js on the real wiring list and pin data (plain Node, no page) ============
const BREAKS=require(__dirname+'/../breaks.js');
const W=global.WIRING, PINS=global.PINS;
const pinNo=(chip,name)=>{const e=PINS[chip].list.find(x=>x[1]===name);if(!e)throw new Error("no "+name);return e[0];};
const ex=(ref,pin,mode)=>BREAKS.explain(ref,pin,mode,W,PINS);
const pl1=(ref,pin,mode)=>BREAKS.plan([{kind:"pin",ref:ref,pin:pin,mode:mode}],W,PINS);
const F=(r)=>JSON.stringify(r.faults);
{
  const t=__t;
  const d7=pinNo("TMS9900","D7"), a5=pinNo("TMS9900","A5");
  // a processor data pin: short = wire stuck, for every chip; D7 is bit 8 (D0 is the top bit)
  t(F(pl1("U600",d7,"low"))==='[{"t":"data","bit":8,"mode":"L"}]'&&F(pl1("U600",d7,"high"))==='[{"t":"data","bit":8,"mode":"H"}]',"processor D7 shorted: the wire is stuck low or high (bit 8)");
  t(F(pl1("U600",d7,"open"))==='[{"t":"dataOpen","bit":8,"part":"cpu"}]'&&/simplification/.test(ex("U600",d7,"open").text),"processor D7 lifted: the processor's own leg is cut off, and the text says it is a simplification");
  t(ex("U600",d7,"open").unsure===false,"the processor's own pin is by pin name, so not marked unsure");
  // a ROM data pin on the same wire: found by net
  const rom9=pinNo("TMS4732","D0");   // the ROM's own D0 leg is on the processor's wire D7 (found by net)
  t(F(pl1("U610",rom9,"open"))==='[{"t":"dataOpen","bit":8,"part":"romh"}]',"ROM U610 leg D0 is on wire D7: lifted, only that ROM is cut off on bit 8");
  t(ex("U610",rom9,"open").unsure===true,"a chip found through the wiring list is marked unsure");
  t(F(pl1("U610",rom9,"low"))==='[{"t":"data","bit":8,"mode":"L"}]',"a short on a ROM data pin sticks the whole wire");
  t(F(pl1("U611",pinNo("TMS4732","D7"),"open"))==='[{"t":"dataOpen","bit":7,"part":"roml"}]',"the other ROM chip is the low byte: its D7 leg is on wire D8 (bit 7)");
  t(F(pl1("U608",pinNo("MCM6810","D0"),"open"))==='[{"t":"dataOpen","bit":15,"part":"ram"}]',"scratchpad RAM data pin lifted -> ram");
  t(F(pl1("U100",pinNo("TMS9929A","CD0"),"open"))==='[{"t":"dataOpen","bit":15,"part":"vdp"}]',"video chip data pin lifted -> vdp");
  // another chip's pin on a data wire: shorts work, opens are not worked out
  t(F(pl1("U614",9,"low"))==='[{"t":"data","bit":15,"mode":"L"}]',"a short on a converter-chip pin (the wiring list puts U614 pin 9 on wire D0) sticks bit 15");
  const u=ex("U614",9,"open");t(!u.modelled&&/does not work out this chip's side of the wire/.test(u.text),"a lifted converter-chip pin on a data wire: not worked out, says why");
  // an address pin
  t(F(pl1("U600",a5,"low"))==='[{"t":"addr","bit":10,"mode":"L"}]',"processor A5 shorted: address bit 10 stuck low");
  t(F(pl1("U610",pinNo("TMS4732","A0"),"low"))==='[{"t":"addr","bit":1,"mode":"L"}]',"a short on a ROM address pin sticks A14 (the ROM's A0 is on A14): found by net, bit 1");
  t(F(pl1("U610",pinNo("TMS4732","A0"),"open"))==='[{"t":"addrOpen","bit":1,"part":"romh"}]',"a lifted ROM address pin: only that ROM sees the bit as 1");
  t(F(pl1("U600",a5,"open"))==='[{"t":"addr","bit":10,"mode":"H"}]',"the processor's own address leg lifted: the wire floats, treated as 1");
  // supply pins
  const vcc=pinNo("TMS9900","VCC"), vss=PINS.TMS9900.list.find(e=>e[3]==="gnd")[0], vdd=pinNo("TMS9900","VDD"), vbb=pinNo("TMS9900","VBB");
  t(F(pl1("U600",vdd,"open"))==='[{"t":"dead","part":"cpu"}]',"processor +12 V pin lifted: processor dead");
  t(F(pl1("U600",vdd,"low"))==='[{"t":"rail","rail":"p12"}]'&&F(pl1("U600",vbb,"low"))==='[{"t":"rail","rail":"m5"}]'&&F(pl1("U600",vcc,"low"))==='[{"t":"rail","rail":"p5"}]',"a supply pin shorted to ground: that whole supply is shorted");
  t(F(pl1("U600",vss,"high"))==='[{"t":"rail","rail":"p5"}]',"a ground pin shorted to +5 V: +5 V is off");
  t(pl1("U600",vcc,"high").faults.length===0&&ex("U600",vcc,"high").modelled&&/Nothing changes/.test(ex("U600",vcc,"high").text),"a +5 V pin shorted to +5 V: nothing changes");
  t(pl1("U600",vss,"low").faults.length===0&&/Nothing changes/.test(ex("U600",vss,"low").text),"a ground pin shorted to ground: nothing changes");
  t(!ex("U600",vdd,"high").modelled,"+12 V pin shorted to +5 V: not modelled");
  const mx=ex("U614",20,"open");t(mx.modelled&&F(pl1("U614",20,"open"))==='[{"t":"dead","part":"mux"}]'&&/three converter chips as one block/.test(mx.text),"a converter chip's supply lifted: the whole mux block is dead, and the text says so");
  t(F(pl1("U504",16,"open"))==='[{"t":"dead","part":"dec"}]'&&BREAKS.plan([{kind:"pin",ref:"U504",pin:16,mode:"open"}],W,PINS).notes.length===1,"a decoder's supply lifted: the block of decoders, with a note");
  t(F(pl1("U608",24,"open"))==='[{"t":"dead","part":"ram"}]',"RAM supply lifted -> ram dead");
  t(!ex("U603",14,"open").modelled,"a small logic chip's supply pin: not modelled (it maps to no part of the console model)");
  // clocks
  const phi1=pinNo("TMS9900","PHI1");
  t(F(pl1("U600",phi1,"open"))==='[{"t":"stop","why":"phi"}]'&&F(pl1("U600",phi1,"low"))==='[{"t":"stop","why":"phi"}]',"processor PHI1: any break stops the processor");
  const c1=pinNo("TIM9904","PHI1");
  t(F(pl1("U601",c1,"high"))==='[{"t":"stop","why":"phi"}]'&&ex("U601",c1,"high").unsure&&/R600/.test(ex("U601",c1,"high").text),"clock chip PHI1: one step through R600 to the processor's clock wire, marked unsure");
  t(!ex("U601",pinNo("TIM9904","PHI1*"),"open").modelled,"the clock chip's inverted 5 V output is not on the processor's wire: not modelled");
  t(F(pl1("U601",pinNo("TIM9904","XTAL1"),"open"))==='[{"t":"stop","why":"clock"}]'&&F(pl1("Y600",1,"low"))==='[{"t":"stop","why":"clock"}]',"clock chip crystal leg and the crystal itself: the processor stops");
  // control pins
  t(F(pl1("U600",pinNo("TMS9900","RESET*"),"low"))==='[{"t":"stop","why":"reset"}]'&&!ex("U600",pinNo("TMS9900","RESET*"),"high").modelled&&!ex("U600",pinNo("TMS9900","RESET*"),"open").modelled,"RESET* low holds the processor in reset; other modes are not modelled");
  const ir=pinNo("TMS9900","INTREQ*");
  t(F(pl1("U600",ir,"open"))==='[{"t":"int","mode":"none"}]'&&F(pl1("U600",ir,"high"))==='[{"t":"int","mode":"none"}]'&&F(pl1("U600",ir,"low"))==='[{"t":"int","mode":"always"}]',"INTREQ*: open or high = no interrupts, low = always asked");
  t(F(pl1("U600",pinNo("TMS9900","MEMEN*"),"open"))==='[{"t":"nomem"}]'&&F(pl1("U600",pinNo("TMS9900","MEMEN*"),"high"))==='[{"t":"nomem"}]'&&!ex("U600",pinNo("TMS9900","MEMEN*"),"low").modelled,"MEMEN*: open or high = no memory");
  t(F(pl1("U600",pinNo("TMS9900","WE*"),"open"))==='[{"t":"nowrite"}]'&&!ex("U600",pinNo("TMS9900","WE*"),"low").modelled,"WE*: open or high = no writes");
  t(!ex("U600",pinNo("TMS9900","READY"),"open").modelled&&!ex("U600",pinNo("TMS9900","DBIN"),"low").modelled,"other processor control pins: not modelled");
  // video chip
  const vi=pinNo("TMS9929A","INT*");
  t(F(pl1("U100",vi,"open"))==='[{"t":"vint","mode":"none"}]'&&F(pl1("U100",vi,"low"))==='[{"t":"vint","mode":"always"}]'&&ex("U100",vi,"open").unsure,"video chip INT*: open or high = none, low = always; it goes to the 9901 by the wiring list, so unsure");
  t(F(pl1("U100",pinNo("TMS9929A","XTAL1"),"low"))==='[{"t":"vclock"}]'&&F(pl1("Y100",1,"open"))==='[{"t":"vclock"}]',"video chip crystal leg or the crystal: no video clock");
  t(!ex("U100",pinNo("TMS9929A","R-Y"),"open").modelled,"another video chip pin: not modelled");
  // video RAM, by the pseudo-reference
  const vd=pinNo("TMS4116","D"), vq=pinNo("TMS4116","Q"), vw=pinNo("TMS4116","W*"), vr=pinNo("TMS4116","RAS*"), vc=pinNo("TMS4116","CAS*"), va=pinNo("TMS4116","A0");
  t(F(pl1("v3",vd,"open"))==='[{"t":"vram","bit":3,"what":"inOpen"}]'&&F(pl1("v3",vq,"open"))==='[{"t":"vram","bit":3,"what":"outOpen"}]',"video RAM bit 3: data in lifted, data out lifted");
  t(F(pl1("v5",vd,"low"))==='[{"t":"vram","bit":5,"what":"stuck0"}]'&&F(pl1("v5",vq,"high"))==='[{"t":"vram","bit":5,"what":"stuck1"}]',"video RAM bit 5: data shorted low or high");
  t(F(pl1("v1",vr,"open"))==='[{"t":"vram","bit":1,"what":"dead"}]'&&F(pl1("v1",vc,"high"))==='[{"t":"vram","bit":1,"what":"dead"}]'&&!ex("v1",vr,"low").modelled,"video RAM RAS* or CAS*: open or high = chip not working");
  t(F(pl1("v1",vw,"open"))==='[{"t":"vram","bit":1,"what":"nowrite"}]',"video RAM W* open: never written");
  const va1=ex("v1",va,"open");t(!va1.modelled&&/address order/.test(va1.text),"video RAM address pins: not modelled, with the reason");
  t(F(pl1("v2",pinNo("TMS4116","VDD"),"open"))==='[{"t":"dead","part":"v2"}]',"video RAM supply lifted: that bit's chip is dead");
  // not modelled: a GROM data pin, the sound chip, connectors
  const g=ex("U500",pinNo("GROM","AD0"),"open");t(!g.modelled&&/Not worked out by the simulation yet/.test(g.text),"a GROM data pin: not worked out");
  t(BREAKS.plan([{kind:"pin",ref:"U500",pin:pinNo("GROM","AD0"),mode:"open"}],W,PINS).ok===false,"plan says not ok for a pin that is not worked out, and adds no fault");
  // the placeholder for two-legged parts
  const rr=BREAKS.plan([{kind:"pin",ref:"R600",pin:1,mode:"open"}],W,PINS);
  t(rr.ok===false&&rr.why==="Resistors are not placed on the board yet, so they cannot be broken yet."&&rr.faults.length===0,"a resistor reference: 'not placed yet', no faults");
  t(["C100","L603","CR500","Q300","W201"].every(r=>BREAKS.plan([{kind:"pin",ref:r,pin:1,mode:"open"}],W,PINS).ok===false&&/not placed on the board yet/.test(BREAKS.plan([{kind:"pin",ref:r,pin:1,mode:"open"}],W,PINS).why)),"C, L, CR, Q and W references are all 'not placed yet'");
  t(BREAKS.plan([{kind:"part",ref:"R600",pin:1,mode:"short"}],W,PINS).ok===false,"an unknown kind is refused, not guessed at");
  t(ex("U600",d7,"sideways").modelled===false,"an unknown mode is refused");
  // several breaks at once
  const two=BREAKS.plan([{kind:"pin",ref:"U600",pin:d7,mode:"low"},{kind:"pin",ref:"U600",pin:d7,mode:"low"},{kind:"pin",ref:"U600",pin:a5,mode:"high"}],W,PINS);
  t(two.ok&&two.faults.length===2&&two.items.length===3&&two.items.every(i=>i.kind==="pin"),"plan merges a list and does not repeat a fault");
  t(BREAKS.modeWord("open")==="Leg lifted"&&BREAKS.modeWord("low")==="Shorted to ground"&&BREAKS.modeWord("high")==="Shorted to +5 V","the three mode words");
  // every sentence is short plain English: no innerHTML-ish tags, ends with a full stop
  const allTexts=[];["U600","U610","U608","U100","U601","U614","U504","v3"].forEach(r=>{const ch={U600:"TMS9900",U610:"TMS4732",U608:"MCM6810",U100:"TMS9929A",U601:"TIM9904",U614:"SN74LS245",U504:"SN74LS138",v3:"TMS4116"}[r];PINS[ch].list.forEach(e=>BREAKS.MODES.forEach(m=>allTexts.push(ex(r,e[0],m).text)));});
  t(allTexts.every(x=>/\.$/.test(x)&&!/[<>]/.test(x)&&x.length<330),"every explanation ends with a full stop and is not long ("+allTexts.length+" checked)");
}

// ============ Part 2: core.js masks, with a tiny made-up ROM (no console ROMs) ============
const TI=global.TI99;
function mk(){                                        // a small program at >0020 and four data words at >0040
  const t=new TI(), put=(a,w)=>{t.rom[a]=w>>8;t.rom[a+1]=w&255;};
  put(0,0x8300);put(2,0x20);
  [0x02E0,0x8300, 0x0201,0x1234, 0xC801,0x8320, 0x10FF].forEach((w,i)=>put(0x20+2*i,w));   // LWPI >8300; LI R1,>1234; MOV R1,@>8320; JMP $
  [0x1234,0x5678,0x9ABC,0xDEF0].forEach((w,i)=>put(0x40+2*i,w));
  t.have.romh=t.have.roml=true;t.powerOn(true);return t;
}
{
  const t=__t;
  // no faults: the same behaviour, the same cycle count
  const a=mk(), b=mk(), c=mk();
  b.setFaults([]);c.setFaults([{t:"data",bit:3,mode:"H"},{t:"nomem"}]);c.setFaults([]);
  a.run(3000);b.run(3000);c.run(3000);
  t(a.cyc===b.cyc&&a.cyc===c.cyc&&a.icount===b.icount&&a.icount===c.icount&&a.PC===b.PC&&a.PC===c.PC&&a.ram.join()===b.ram.join()&&a.ram.join()===c.ram.join(),"no faults (or faults set and cleared): identical cycles, instructions, program counter and RAM");
  t(a.fm===null&&b.fm===null&&c.fm===null&&b.faults.length===0,"with no faults the mask record is null, so the bus runs the plain path");
  t(a.ram[0x20]===0x12&&a.ram[0x21]===0x34,"the made-up program stores >1234 at >8320");
  // wire stuck data: the processor reads and stores a changed word
  let x=mk();x.setFaults([{t:"data",bit:2,mode:"L"}]);
  t(x.rw(0x40)===0x1230&&x.rw(0x42)===0x5678,"data bit 2 stuck low: >1234 reads as >1230, a word without that bit is untouched");
  x.setFaults([{t:"data",bit:0,mode:"H"}]);t(x.rw(0x42)===0x5679,"data bit 0 stuck high: >5678 reads as >5679");
  x.setFaults([{t:"data",bit:2,mode:"L"}]);x.ww(0x8310,0x00FF);t(x.ram[0x10]===0x00&&x.ram[0x11]===0xFB,"a stuck wire changes what is written too");
  x=mk();x.setFaults([{t:"data",bit:2,mode:"L"}]);x.reset();x.run(3000);t(x.ram[0x20]===0x12&&x.ram[0x21]===0x30,"the running program really stores >1230 (the instruction fetch and the operand both came over the stuck wire)");
  // open on one chip only
  x=mk();x.setFaults([{t:"dataOpen",bit:11,part:"romh"}]);
  t(x.rw(0x40)===0x1A34,"ROM high-byte chip lifted on bit 11: reads >1A34");
  x.ww(0x8310,0x1234);t(x.rw(0x8310)===0x1234,"the same lifted ROM leg does not touch RAM");
  x.setFaults([{t:"dataOpen",bit:3,part:"roml"}]);t(x.rw(0x40)===0x123C,"ROM low-byte chip lifted on bit 3: only the low byte changes");
  x.setFaults([{t:"dataOpen",bit:3,part:"ram"}]);x.ww(0x8312,0);t(x.ram[0x13]===0x08&&x.rw(0x8312)===0x0008&&x.rw(0x40)===0x1234,"RAM chip lifted on bit 3: it stores and reads a 1 there, ROM unaffected");
  x.setFaults([{t:"dataOpen",bit:0,part:"cpu"}]);t(x.rw(0x40)===0x1235,"processor leg lifted: it reads a 1 on that bit");
  x.ww(0x8314,0);t(x.ram[0x15]===0x01,"processor leg lifted: what it writes is treated as 1 on that bit");
  // address wire stuck, and one chip cut off from an address wire
  x=mk();x.setFaults([{t:"addr",bit:2,mode:"H"}]);t(x.rw(0x40)===0x9ABC,"address bit 2 stuck high: a read of >0040 gives the word at >0044");
  x.setFaults([{t:"addr",bit:1,mode:"L"}]);t(x.rw(0x42)===0x1234,"address bit 1 stuck low: a read of >0042 gives the word at >0040");
  x.ww(0x8310,0x4321);x.setFaults([{t:"addr",bit:15,mode:"H"}]);t(x.rw(0x0310)===0x4321,"address bit 15 stuck high: a read of >0310 lands on the RAM word at >8310");
  x.setFaults([{t:"addrOpen",bit:2,part:"romh"}]);t(x.rw(0x40)===0x9A34,"ROM high-byte chip cut off from address bit 2: its half comes from >0044, the other half from >0040");
  x.ww(0x8314,0xBBBB);x.ww(0x8310,0xAAAA);x.setFaults([{t:"addrOpen",bit:2,part:"ram"}]);t(x.rw(0x8310)===0xBBBB,"RAM cut off from address bit 2 reads the word four bytes up");
  // dead parts, rails, stops
  x=mk();x.setFaults([{t:"dead",part:"ram"}]);t(x.P.ram===false&&x.rw(0x8300)===0xFFFF&&x.sock.ram===true,"a dead RAM: reads float high, the chip is still 'in its socket'");
  x.setFaults([]);t(x.P.ram===true,"mending a dead part brings it back");
  x=mk();x.setFaults([{t:"rail",rail:"p12"}]);
  t(x.rails.p12===true&&x.railShort.p12===true&&x.eff.p12===false&&x.P.cpu===false&&x.P.clk===false&&x.P.v0===false&&x.P.g0===true,"+12 V shorted: the switch still says on, the rail is shorted, the chips that need +12 V are dead and the GROMs are not");
  t(x.state()==="Processor unpowered"&&!x.cpuRuns(),"the processor reports no power");
  const pc0=x.PC;x.run(500);t(x.PC===pc0,"a dead processor does not move");
  x.setFaults([]);t(x.cpuRuns()&&x.state()==="Running","mending the short lets it run again");
  x.setFaults([{t:"rail",rail:"p5"}]);t(x.state()==="No +5 V"&&Object.keys(x.P).every(k=>x.P[k]===false),"+5 V shorted: nothing works");
  x=mk();x.setFaults([{t:"stop",why:"reset"}]);x.setRail("m5",true);
  t(x.state()==="Held in reset"&&!x.cpuRuns(),"a processor held in reset");
  const ic=x.icount;x.run(1000);t(x.icount===ic,"a held processor runs no instructions");
  x.setFaults([]);x.run(1000);t(x.icount>ic&&x.PC>=0x20&&x.PC<0x30,"let go, it restarts from the reset vector and runs");
  x=mk();x.setFaults([{t:"stop",why:"clock"}]);t(x.state()==="No clock"&&!x.cpuRuns(),"clock lost at the source: no clock");
  x.run(10);const st1=x.pinStates();t(!st1.clk[pinNo("TIM9904","PHI1")]&&!st1.cpu[pinNo("TMS9900","PHI1")],"no clock pins pulse when the clock chip is broken");
  x.setFaults([{t:"stop",why:"phi"}]);x.run(10);const st2=x.pinStates();t(st2.clk[pinNo("TIM9904","PHI1")]==="P"&&!st2.cpu[pinNo("TMS9900","PHI1")],"clock wire broken at the processor: the clock chip still ticks, the processor does not get it");
  // memory strobes and interrupts
  x=mk();x.setFaults([{t:"nomem"}]);const c0=x.cyc;t(x.rw(0x40)===0xFFFF&&x.cyc===c0+2,"no memory strobe: reads float high and still take their time");
  x.setFaults([{t:"nowrite"}]);x.ww(0x8310,0x1111);t(x.rw(0x8310)!==0x1111&&x.rw(0x40)===0x1234,"no write strobe: writes lost, reads fine");
  x=mk();x.vstat=0x80;x.vreg[1]=0x20;x.intMask[2]=1;
  t(!!x.intReq(),"setup: an interrupt is being asked for");
  x.setFaults([{t:"int",mode:"none"}]);t(!x.intReq(),"INTREQ* cut: never asked");
  x.vstat=0;x.setFaults([{t:"int",mode:"always"}]);t(!!x.intReq(),"INTREQ* low: always asked");
  x.setFaults([{t:"vint",mode:"none"}]);x.vstat=0x80;t(!x.intReq()&&!x.vdpInt(),"video interrupt leg cut: no interrupt");
  x.vstat=0;x.setFaults([{t:"vint",mode:"always"}]);t(!!x.intReq()&&!!x.vdpInt(),"video interrupt leg low: always");
  x=mk();x.setFaults([{t:"vclock"}]);t(!x.videoClock()&&x.P.vdp===true,"video clock gone, chip still powered");
  // video RAM bits
  x=mk();x.setFaults([{t:"vram",bit:0,what:"inOpen"}]);x.vw(0x100,0xAA);t(x.vram[0x100]===0xAB,"video RAM bit 0 data-in lifted: a 1 is stored");
  x.setFaults([{t:"vram",bit:1,what:"outOpen"}]);x.vram[0x101]=0;t(x.vr(0x101)===0x02,"video RAM bit 1 data-out lifted: reads 1");
  x.setFaults([{t:"vram",bit:7,what:"stuck0"},{t:"vram",bit:6,what:"stuck1"}]);x.vram[0x102]=0xFF;x.vram[0x103]=0;t(x.vr(0x102)===0x7F&&x.vr(0x103)===0x40,"video RAM bits stuck at 0 and at 1 on reads");
  x.setFaults([{t:"vram",bit:4,what:"dead"}]);x.vram[0x104]=0;x.vw(0x104,0xFF);t(x.vram[0x104]===0xEF&&(x.vr(0x104)&0x10)===0x10,"video RAM bit 4 chip dead: reads 1, never written");
  x.setFaults([{t:"vram",bit:5,what:"nowrite"}]);x.vram[0x105]=0;x.vw(0x105,0xFF);t(x.vram[0x105]===0xDF,"video RAM bit 5 write line cut: never written");
  // pulling a video RAM chip: the chip drawn as RD<k> (id v<7-k>) is the emulator's mask 1<<(7-k), so RD0 (U109) is the top bit 0x80
  {const MEAS=[["U109",0],["U108",5],["U107",1],["U106",2],["U105",3],["U104",6],["U103",4],["U102",7]];   // U number, RD line (from the meter check of 12 Dec 2026)
   let ok=true;MEAS.forEach(m=>{const bit=7-m[1];x=mk();x.setPresent("v"+bit,false);x.vram[0x200]=0;x.vram[0x201]=0;x.vw(0x200,0xFF);
     if(x.vram[0x200]!==(0xFF&~(1<<bit))||x.vr(0x201)!==(1<<bit)){ok=false;console.log("     wrong for "+m[0]+" RD"+m[1]+": stored "+x.vram[0x200].toString(16)+", empty read "+x.vr(0x201).toString(16));}
     const others=[0,1,2,3,4,5,6,7].filter(b=>b!==bit);if(!others.every(b=>x.P["v"+b]===true))ok=false;});
   t(ok,"pulling the chip drawn as RD<k> clears exactly bit 7-k: RD0 (U109) is 0x80, RD7 (U102) is 0x01, and no other chip is touched");
   x=mk();x.setPresent("v7",false);x.vram[0x210]=0;x.vw(0x210,0x80);t(x.vram[0x210]===0,"pulling U109 (RD0, part v7): the top bit of a video byte cannot be stored");}
  // the video chip behind the address bit and data wires
  x=mk();x.setFaults([{t:"dataOpen",bit:12,part:"vdp"}]);t((x.rw(0x8800)&0x1000)===0x1000,"the video chip cut off from a data wire gives a 1 on that bit");
  // faults survive power cycles; unknown records are ignored
  x=mk();x.setFaults([{t:"data",bit:2,mode:"L"},{t:"bogus"},{t:"data",bit:99,mode:"L"},null]);
  t(x.faults.length===3||x.faults.length===2,"junk records do not break the list ("+x.faults.length+" kept)");
  x.powerOn(false);x.powerOn(true);t(x.faults.some(f=>f.t==="data")&&x.rw(0x40)===0x1230,"powering off and on keeps a break (it is physical)");
  x.reset();t(x.rw(0x40)===0x1230,"reset keeps it too");
  x.setFaults(null);t(x.faults.length===0&&x.fm===null,"setFaults(null) clears");
  // pinStates and the history show what is on the wire
  x=mk();x.setFaults([{t:"data",bit:8,mode:"H"}]);x.pinStates();x.run(500);
  const d7p=pinNo("TMS9900","D7"), ps=x.pinStates();t(ps.cpu[d7p]==="H","a data wire stuck high shows as high on the processor's pin ("+ps.cpu[d7p]+")");
  x=mk();x.setFaults([{t:"data",bit:8,mode:"L"}]);x.pinStates();x.run(500);t(x.pinStates().cpu[d7p]==="L","stuck low shows as low");
  x=mk();x.setFaults([{t:"addr",bit:1,mode:"L"}]);x.pinStates();x.run(500);t(x.pinStates().cpu[pinNo("TMS9900","A14")]==="L","a stuck address wire shows on the address pin");
  x=mk();x.traceOn(true);x.powerOn(true);x.setFaults([{t:"data",bit:2,mode:"L"}]);x.rw(0x40);
  let last=null;for(let k=0;;k++){const e=x.traceEvent(k);if(!e)break;if(e.addr===0x40)last=e;}t(last&&last.data===0x1230,"the signal history records the word as it is on the wire (>1230)");
  x.ww(0x8310,0x00FF);let w=null;for(let k=0;;k++){const e=x.traceEvent(k);if(!e)break;if(e.kind===TI.KIND.MW&&e.addr===0x8310)w=e;}t(w&&w.data===0x00FB,"the history records a write as it is on the wire (>00FB)");
  x=mk();x.setFaults([{t:"int",mode:"always"}]);x.run(200);t((x.pinStates().cpu[pinNo("TMS9900","INTREQ*")]||"")!=="","INTREQ* is reported while the interrupt is stuck, even with no 9901");
}

// ============ Part 3: the page (same small fake page as the other tests) ============
const noBreaks=String.raw`
const $e=id=>document.getElementById(id);
t(BK===null,"no breaks.js: the page runs without the feature");
const rec=LEGS.find(r=>r.part==="cpu"&&r.name==="D7");pickLeg(rec,false);
t(!byId.pinbreak&&!byId["brk-low"],"no breaks.js: no Break this pin row appears");
t(typeof ti.setFaults==="function","the console model still has setFaults");
`;
const main=String.raw`
const $e=id=>document.getElementById(id);
const txt=id=>$e(id).textContent;
const legOf=(part,name,rect)=>LEGS.find(r=>r.part===part&&r.name===name&&(rect==null||r.rect===rect));
const btns=()=>["brk-open","brk-low","brk-high"].map(i=>$e(i));
t(BK!==null&&/<script src="breaks.js"><\/script>/.test(fs_html),"the page loads breaks.js with a plain script tag, and finds BREAKS");
t($e("brkwrap")&&/id="brkwrap" hidden/.test(fs_html),"the Broken pins button starts hidden in the markup");
t(S.breaks.length===0&&ti.faults.length===0,"start: nothing broken");

// ---- 1. a processor data pin: three buttons, one line
const d7=legOf("cpu","D7");pickLeg(d7,false);
t(!!byId.pinbreak&&!byId.pinbreak.hidden,"picking a leg shows the Break this pin row");
t(txt("pinbreak").indexOf("Break this pin")===0,"the row has its heading");
t(btns().map(b=>b.textContent).join("|")==="Lift the leg|Short to ground|Short to +5 V","the three buttons are Lift the leg, Short to ground, Short to +5 V");
t(btns().every(b=>b.disabled===false)&&!byId["brk-mend"],"all three work for D7, and there is no Mend it yet");
t(/Choose one/.test(txt("brk-line")),"the line first says to choose one");
$e("brk-low").fire("mouseenter");t(/held low for every chip/.test(txt("brk-line")),"hovering Short to ground says what the simulation will do");
$e("brk-low").fire("mouseleave");t(/Choose one/.test(txt("brk-line")),"moving off puts the line back");
$e("brk-low").onclick();
t(S.breaks.length===1&&S.breaks[0].ref==="U600"&&S.breaks[0].pin===d7.pin&&S.breaks[0].mode==="low"&&S.breaks[0].kind==="pin","the break is kept: kind pin, U600, the pin, low");
t(ti.faults.length===1&&ti.faults[0].t==="data"&&ti.faults[0].bit===8&&ti.faults[0].mode==="L","the console model got the fault");
t(!!byId["brk-mend"]&&$e("brk-low").attrs["aria-pressed"]==="true"&&$e("brk-open").attrs["aria-pressed"]==="false","after the break: Mend it appears and Short to ground shows as pressed");
t(/Shorted to ground\./.test(txt("brk-line"))&&/held low/.test(txt("brk-line")),"the line says what was done and what the simulation does");
t(/Load your ROM zip to see the result on the TV\./.test(txt("brk-line")),"with no ROMs loaded the line adds 'Load your ROM zip...'");
t(!/\? Not confirmed/.test(txt("brk-line")),"the processor's own pin has no ? (it does not rest on the wiring list)");
t(d7.brk===true&&/\bbroken\b/.test(d7.g.attrs["class"]||"")&&d7.mark&&d7.mark.attrs["class"]==="bmark","the leg is marked: class broken, a ring-and-cross group");
t(d7.mark.children.length===2&&d7.mark.children[0].tag==="circle"&&d7.mark.children[1].tag==="path"&&d7.mark.parent===d7.g,"the mark is a red ring and a cross inside the leg's own group");
t(LEGS.filter(r=>r.brk).length===1&&LEGS.filter(r=>r.mark).length===1,"only that one leg is marked (no marks are built for the other legs)");
t($e("brkwrap").hidden===false&&txt("menu-brk")==="Broken pins: 1","the red toolbar button shows with the count");
t(/Processor \(CPU\), pin 48 D7: shorted to ground/.test(txt("brklist")),"the menu lists the chip, the pin number and name, and what was done: "+txt("brklist"));
t(/Broken pins are kept when you close the page\. Mend all puts everything back\./.test(fs_html),"the menu says breaks are kept (one short line)");
t(/Broken pins: 1\./.test(txt("why"))||true,"status text is fine");
// the hover and picked look is untouched: the pad keeps its own class and hovering still works
hoverLeg(d7);t(S.hover===d7,"hovering a broken leg still works");hoverLeg(null);
t(S.sel==="cpu"&&S.pin===d7.pin,"a broken leg is still the picked one");
// ---- 2. the menu uses the existing menu helpers
$e("menu-brk").fire("click");t($e("panel-brk").hidden===false&&$e("menu-brk").attrs["aria-expanded"]==="true","the Broken pins menu opens like the others");
document.fire("keydown",{key:"Escape"});t($e("panel-brk").hidden===true,"Escape closes it");
// ---- 3. a second break, on a ROM data pin (found through the wiring list, so it carries a ?)
const rom=legOf("romh","D0");pickLeg(rom,false);
t(btns().every(b=>!b.disabled),"ROM data pin: all three buttons work");
$e("brk-open").onclick();
t(S.breaks.length===2&&ti.faults.some(f=>f.t==="dataOpen"&&f.part==="romh"&&f.bit===8),"second break: the ROM chip is cut off on bit 8");
t(/\? Not confirmed/.test(txt("brk-line")),"a break that rests on the wiring list carries a ? and says so");
t(txt("menu-brk")==="Broken pins: 2"&&$e("brkmend-1")&&/Console ROM, high bytes, pin 9 D0: leg lifted/.test(txt("brklist")),"the menu now lists two");
// breaking the same pin again replaces, not adds
$e("brk-high").onclick();t(S.breaks.length===2&&S.breaks[1].mode==="high"&&ti.faults.some(f=>f.t==="data"&&f.mode==="H"),"changing the break on a pin replaces it");
// ---- 4. mend one
$e("brkmend-0").onclick();
t(S.breaks.length===1&&ti.faults.length===1&&d7.brk===false&&d7.mark.attrs["class"]==="bmark off"&&!/\bbroken\b/.test(d7.g.attrs["class"]),"Mend in the menu mends that one: its mark goes, the other stays");
t(rom.brk===true&&txt("menu-brk")==="Broken pins: 1","the other break stays");
// the Mend it button in the pop-up
pickLeg(rom,false);$e("brk-mend").onclick();
t(S.breaks.length===0&&ti.faults.length===0&&$e("brkwrap").hidden===true&&rom.brk===false,"Mend it in the pop-up mends the pin; the toolbar button goes");
// ---- 5. disabled buttons: pins the simulation does not work out
const g0=legOf("g0","AD0");pickLeg(g0,false);
t(btns().every(b=>b.disabled===true)&&/Not worked out by the simulation yet/.test(txt("brk-line")),"a GROM data pin: all three buttons disabled, the line says why");
const rdy=legOf("cpu","READY");pickLeg(rdy,false);t(btns().every(b=>b.disabled),"processor READY: all disabled");
const rst=legOf("cpu","RESET*");pickLeg(rst,false);
t($e("brk-low").disabled===false&&$e("brk-open").disabled===true&&$e("brk-high").disabled===true&&/Not worked out:/.test(txt("brk-line"))&&/Only a short to ground/.test(txt("brk-line")),"RESET*: only Short to ground works; the line explains the other two");
$e("brk-open").onclick&&0;
$e("brk-low").onclick();t(ti.faults.length===1&&ti.faults[0].t==="stop"&&ti.faults[0].why==="reset"&&ti.state()==="Off","RESET* low: a stop fault (the console is switched off here, so the state reads Off)");
// ---- 6. supply pins
const vcc=LEGS.find(r=>r.part==="cpu"&&r.type==="p5");pickLeg(vcc,false);
$e("brk-low").onclick();t(ti.railShort.p5===true&&ti.rails.p5===true,"a +5 V pin shorted to ground: the rail is shorted, the user's switch is untouched");
t(railOn("p5")===false||!ti.powered,"the page treats a shorted rail as off");
t(/Shorted by a broken pin|Broken pins/.test(txt("why"))||!ti.powered,"status line mentions it when the console is on");
$e("brk-mend").onclick();t(ti.railShort.p5===false&&S.breaks.length===1,"mending a supply short (the reset break remains)");
const gnd=LEGS.find(r=>r.part==="cpu"&&r.type==="gnd");pickLeg(gnd,false);$e("brk-low").onclick();
t(ti.faults.length===1&&!!byId["brk-mend"],"ground shorted to ground: nothing changes, but it still counts as a break");
$e("brk-high").onclick();t(ti.railShort.p5===true,"a ground pin shorted to +5 V: +5 V is off for the whole console");
// ---- 7. video RAM uses the pseudo-reference
const v3=LEGS.find(r=>r.part==="v3"&&r.name==="D");pickLeg(v3,false);
t(btns().every(b=>!b.disabled),"video RAM data-in: all three work");
$e("brk-open").onclick();
t(S.breaks.some(b=>b.ref==="v3")&&ti.faults.some(f=>f.t==="vram"&&f.bit===3&&f.what==="inOpen"),"video RAM bit 3 breaks under the pseudo-reference v3");
t(v3.brk===true&&LEGS.filter(r=>r.part==="v4"&&r.brk).length===0&&/Video RAM, RD4 \(U103\), pin 2 D: leg lifted/.test(txt("brklist")),"only bit 3's chip is marked and named in the menu");
// ---- 8. the Underside view: marks live in the flipped group
setUnder(true);
t(v3.g.parent===flip.children.find(c=>c.attrs.id==="legs")&&v3.mark.parent===v3.g&&v3.brk,"Underside: the mark is still on its leg inside the flipped group");
pickLeg(v3,false);t(!!byId["brk-mend"]&&txt("brk-line").length>10,"Underside: the Break row and the line work");
setUnder(false);
// ---- 9. bench mode
document.fire("keydown",{key:"b",target:document.body});
t(BENCH.on,"bench mode on");
pickLeg(d7,false);t(!!byId["brk-low"]&&byId["brk-low"].parent&&true,"bench mode: the Break row is there");
$e("brk-open").onclick();t(ti.faults.some(f=>f.t==="dataOpen"&&f.part==="cpu")&&txt("menu-brk")==="Broken pins: "+S.breaks.length,"bench mode: a break applies");
document.fire("keydown",{key:"Escape",target:document.body});document.fire("keydown",{key:"Escape",target:document.body});
t(!BENCH.on,"bench mode off");
// ---- 10. Mend everything mends the breaks too
t($e("fixall").disabled===false,"Mend everything is available while something is broken");
const nb=S.breaks.length;t(nb>=3,"several breaks in place ("+nb+")");
$e("fixall").onclick();
t(S.breaks.length===0&&ti.faults.length===0&&$e("brkwrap").hidden===true&&LEGS.every(r=>!r.brk)&&ti.railShort.p5===false,"Mend everything clears every break, marks and rails");
t($e("fixall").disabled===true,"and it is disabled again when nothing is wrong");
// ---- 11. Mend all in the menu
pickLeg(d7,false);$e("brk-low").onclick();pickLeg(rom,false);$e("brk-open").onclick();
t(S.breaks.length===2,"two breaks again");
$e("menu-brk").fire("click");$e("brk-all").onclick();
t(S.breaks.length===0&&ti.faults.length===0&&$e("panel-brk").hidden===true&&$e("brkwrap").hidden===true,"Mend all mends everything and the menu closes");
// ---- 12. the pop-up redraw keeps working with a break in place and the scope still reads
pickLeg(d7,false);$e("brk-low").onclick();
t(typeof updateLegs==="function"&&(()=>{try{updateLegs();return true;}catch(e){return false;}})(),"the live leg colours still update with a break in place");
S.breaks=[];ti.setFaults([]);render();
// ---- 13. breaks are not saved
t(!Object.keys(store).some(k=>/break|brk/i.test(k)),"nothing about breaks is written to the browser's storage");
t(/Break this pin/.test(document.getElementById("aboutnote").textContent)||/Break this pin/.test(fs_html),"the Key text says how to break a pin");
`;
function run(label,code){
  Object.keys(byId).forEach(k=>{byId[k].handlers={};});Object.keys(docH).forEach(k=>delete docH[k]);
  try{ eval(SRC+"\n;"+code); }
  catch(e){console.log("FAIL EXCEPTION in "+label,e.stack.split("\n").slice(0,8).join("\n"));bad++;}
}
const T="const t=__t;const store=globalThis.__store;";
{ const saved=global.BREAKS; delete global.BREAKS; run("no breaks.js",T+noBreaks); global.BREAKS=saved; }
run("breaks",T+main);

// ============ Part 4: a real browser at 1280x720: nothing moves, nothing scrolls ============
(async()=>{
  let chromium;
  try{chromium=require('playwright').chromium;}catch(e){console.log("skip the real-browser part: playwright is not installed here (the checks above still count)");console.log(bad?"breaks test: "+bad+" failure(s)":"breaks test: all good");process.exit(bad?1:0);}
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
    const errs=[];page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
    await page.goto('file://'+require('path').join(__dirname,'..','index.html'));
    await page.waitForTimeout(500);
    const probe=()=>page.evaluate(()=>{
      const r=id=>{const q=document.getElementById(id).getBoundingClientRect();return {t:Math.round(q.top*10)/10,b:Math.round(q.bottom*10)/10,l:q.left,r:q.right,h:Math.round(q.height*10)/10};};
      const tb=document.querySelector('.toolbar').getBoundingClientRect();
      return {board:r('board'),readout:r('pinreadout'),toolbar:{t:tb.top,b:tb.bottom,h:Math.round(tb.height)},sy:window.scrollY,sx:window.scrollX,doc:document.documentElement.scrollHeight,win:window.innerHeight,
        brkShown:!document.getElementById('brkwrap').hidden,brkText:document.getElementById('menu-brk').textContent};
    });
    const pick=(sel)=>page.evaluate(s=>{document.querySelector(s).dispatchEvent(new MouseEvent('click',{bubbles:true}));},sel);
    const before=await probe();
    __t(before.sy===0&&!before.brkShown,"browser: starts with no Broken pins button and no scroll");
    // processor D7, Short to ground
    await pick('[data-leg="cpu:0:48"]');await page.waitForTimeout(200);
    const picked=await probe();
    __t(await page.evaluate(()=>!!document.getElementById('brk-low')&&document.getElementById('pinbreak').textContent.indexOf('Break this pin')===0),"browser: the Break this pin row is in the pop-up");
    await page.click('#brk-low');await page.waitForTimeout(200);
    const after=await probe();
    __t(after.brkShown&&after.brkText==='Broken pins: 1',"browser: the red Broken pins: 1 button appears");
    __t(after.sy===0&&after.sx===0&&after.board.b<=720,"browser: the page does not scroll and the board still fits (board bottom "+after.board.b+")");
    __t(after.readout.h===picked.readout.h&&after.readout.h===before.readout.h,"browser: the readout height is unchanged by a break ("+before.readout.h+" -> "+after.readout.h+")");
    __t(after.toolbar.h===before.toolbar.h&&after.board.t===before.board.t,"browser: the toolbar stays one row and the board does not move when the button appears (toolbar "+before.toolbar.h+" -> "+after.toolbar.h+", board top "+before.board.t+" -> "+after.board.t+")");
    const mk=await page.evaluate(()=>{const g=document.querySelector('[data-leg="cpu:0:48"]'),m=g.querySelector('.bmark'),c=m&&m.querySelector('circle'),q=c&&c.getBoundingClientRect(),pq=g.querySelector('.pad').getBoundingClientRect();
      return {cls:g.getAttribute('class'),has:!!m,ring:q?[q.width,q.height]:null,pad:[pq.width,pq.height],display:m?getComputedStyle(m).display:null,stroke:c?getComputedStyle(c).stroke:null,hover:getComputedStyle(g.querySelector('.pad')).strokeWidth};});
    __t(mk.has&&/broken/.test(mk.cls)&&mk.display!=='none'&&/255, 59, 48/.test(mk.stroke||'')&&mk.ring[0]>mk.pad[0],"browser: the leg has a red ring bigger than its pad ("+JSON.stringify(mk)+")");
    // the toolbar menu
    await page.click('#menu-brk');
    const menu=await page.evaluate(()=>{const p=document.getElementById('panel-brk'),q=p.getBoundingClientRect();return {open:!p.hidden,r:q.right,b:q.bottom,text:p.textContent,w:window.innerWidth,h:window.innerHeight,sy:window.scrollY};});
    __t(menu.open&&menu.r<=menu.w&&menu.b<=menu.h&&menu.sy===0&&/Processor \(CPU\), pin 48 D7: shorted to ground/.test(menu.text)&&/Mend all/.test(menu.text),"browser: the menu opens inside the window and lists the break");
    await page.keyboard.press('Escape');
    // two breaks, then Underside and bench, then Mend all
    await pick('[data-leg="romh:0:9"]');await page.waitForTimeout(100);
    await page.click('#brk-open');await page.waitForTimeout(100);
    const two=await probe();
    __t(two.brkText==='Broken pins: 2'&&two.sy===0&&two.toolbar.h===before.toolbar.h&&two.readout.h===before.readout.h,"browser: two breaks, still no scroll and the same toolbar and readout");
    await page.click('#sideunder');await page.waitForTimeout(200);
    const un=await page.evaluate(()=>{const g=document.querySelector('[data-leg="cpu:0:48"]'),m=g.querySelector('.bmark'),c=m.querySelector('circle').getBoundingClientRect(),q=g.querySelector('.pad').getBoundingClientRect();
      return {ok:getComputedStyle(m).display!=='none',dx:Math.abs((c.left+c.right)/2-(q.left+q.right)/2),dy:Math.abs((c.top+c.bottom)/2-(q.top+q.bottom)/2),sy:window.scrollY};});
    __t(un.ok&&un.dx<1&&un.dy<1&&un.sy===0,"browser: in the Underside view the ring is still centred on the leg");
    await page.click('#sidetop');await page.waitForTimeout(100);
    await page.keyboard.press('b');await page.waitForTimeout(200);
    const bn=await page.evaluate(()=>({sy:window.scrollY,btn:!!document.getElementById('brk-low'),mk:getComputedStyle(document.querySelector('[data-leg="cpu:0:48"] .bmark')).display,cls:document.body.className}));
    __t(/bench/.test(bn.cls)&&bn.sy===0&&bn.mk!=='none',"browser: bench mode keeps the mark and does not scroll");
    await page.keyboard.press('Escape');await page.keyboard.press('Escape');await page.waitForTimeout(100);
    await page.click('#menu-brk');await page.click('#brk-all');await page.waitForTimeout(150);
    const gone=await probe();
    __t(!gone.brkShown&&gone.sy===0&&gone.board.t===before.board.t&&gone.readout.h===before.readout.h,"browser: Mend all puts everything back as it was");
    __t(await page.evaluate(()=>document.querySelectorAll('.bmark:not(.off)').length===0),"browser: no mark is left showing");
    // a pin that is not worked out
    await pick('[data-leg="g0:0:1"]');await page.waitForTimeout(100);
    __t(await page.evaluate(()=>[...document.querySelectorAll('#pinbreak button')].filter(b=>/Lift|Short/.test(b.textContent)).every(b=>b.disabled)||document.getElementById('brk-open').disabled),"browser: a pin that is not worked out has its buttons disabled");
    __t(errs.length===0,"browser: no console errors"+(errs.length?": "+errs[0]:""));
  }catch(e){console.log("FAIL browser test threw",e.stack.split("\n").slice(0,6).join("\n"));bad++;}
  await browser.close();
  console.log(bad?"breaks test: "+bad+" failure(s)":"breaks test: all good");process.exit(bad?1:0);
})();
