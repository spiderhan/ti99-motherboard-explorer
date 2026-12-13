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
const test=`
// Ian's built-in board results (BOARD_RESULTS) are put aside for this long block, which tests what a tick made in this browser does from a blank start.
// They are tested in their own block further down, with the object untouched.
Object.keys(BOARD_RESULTS).forEach(k=>delete BOARD_RESULTS[k]);buildChecklist();render();   // the card was built at start-up with them, so build it again
const info=document.getElementById("info");
const groups=()=>info.find(e=>e.classList.contains("pinp"));
const detail=()=>document.getElementById("pindetail").textContent;
const h4s=()=>info.find(e=>e.tag==="h4").map(e=>e.textContent);
const order=()=>info.children.filter(e=>e.tag==="h4"||e.tag==="dl").map(e=>e.tag==="h4"?e.textContent:"dl");
const TESTS=[["cpu","TMS9900"],["clk","TIM9904"],["romh","TMS4732"],["roml","TMS4732"],["ram","MCM6810"],["dec","SN74LS138"],["vdp","TMS9929A"],["v0","TMS4116"],["v7","TMS4116"],["s9901","TMS9901"],["g0","GROM"],["g1","GROM"],["g2","GROM"],["snd","SN94624"],["mux","SN74LS245"]];
for(const [id,chip] of TESTS){S.sel=id;render();
  t(groups().length===PINS[chip].pins,id+": "+groups().length+" pin groups for "+chip);
  t(h4s().indexOf("Pinout")>=0,id+": has Pinout heading");
  if(TP[id]&&TP[id].pw.length){const o=order();t(o.indexOf("Pinout")<o.indexOf("Power pins"),id+": Pinout sits before Power pins");}
}
for(const id of ["x12","x10","pwr","cass","vid","joy","kbd","cart","side"]){S.sel=id;render();t(h4s().indexOf("Pinout")<0&&groups().length===0,id+": no pinout shown");}

// pin pick, hover, focus and survival over a re-render
S.sel="cpu";render();
t(detail().startsWith("Hover over a pin"),"hint shown before a pin is picked");
let g27=groups().find(g=>g.attrs["aria-label"].startsWith("Pin 27,"));
g27.fire("mouseenter");t(detail().startsWith("Pin 27, VDD: +12 V supply."),"hover shows 'Pin 27, VDD: +12 V supply.' -> "+detail());
g27.fire("mouseleave");t(detail().startsWith("Hover over a pin"),"leaving without picking restores the hint");
g27.fire("click");t(S.pin===27&&g27.classList.contains("on"),"click picks pin 27");
ti.setPresent("cpu",false);render();   // pulling the chip re-renders the card
g27=groups().find(g=>g.attrs["aria-label"].startsWith("Pin 27,"));
t(S.pin===27&&g27.classList.contains("on")&&detail().startsWith("Pin 27, VDD"),"picked pin survives a re-render");
ti.setPresent("cpu",true);
let g6=groups().find(g=>g.attrs["aria-label"].startsWith("Pin 6,"));
g6.fire("focus");t(detail().indexOf("TIM9904 pin 4")>0,"focus shows the TI-99/4A note -> "+detail());
g6.fire("blur");t(detail().startsWith("Pin 27"),"blur returns to the picked pin");
let kd=false;groups()[3].fire("keydown",{key:" ",preventDefault(){kd=true;}});t(S.pin===4&&kd,"Space on a focused pin picks it");
t(groups().every(g=>g.attrs.tabindex==="0"||g.attrs.tabindex===0),"all pins are focusable");

// not-confirmed flag
S.sel="ram";render();groups().find(g=>g.attrs["aria-label"].startsWith("Pin 10,")).fire("mouseenter");
t(detail().indexOf("Not confirmed yet.")>0&&detail().indexOf("Scratchpad RAM chip-select pins")>0,"unconfirmed pin says so, with the check title -> "+detail());

// different chip resets the pin
S.sel="cpu";render();groups()[0].fire("click");t(S.pin===1,"pin 1 picked on cpu");
S.sel="clk";render();t(S.pin===null&&detail().startsWith("Hover"),"selecting another chip resets the pin");

// mux chooser
S.sel="mux";render();
const mb=()=>info.find(e=>e.tag==="button"&&/^pinchip-/.test(e.id));
t(mb().length===3,"three chooser buttons");
t(info.textContent.indexOf("74LS245 bus transceiver")>=0,"defaults to 74LS245");
groups()[1].fire("click");t(S.pin===2,"picked a pin on the 245");
document.getElementById("pinchip-SN74LS373").onclick();
t(S.mux==="SN74LS373"&&info.textContent.indexOf("74LS373 octal latch")>=0&&S.pin===null,"switching to 74LS373 changes the diagram and clears the pin");
t(document.getElementById("pinchip-SN74LS373").focused===true,"focus returns to the chosen button");
const pressed=mb().map(b=>b.attrs["aria-pressed"]);t(pressed.join()==="false,true,false","aria-pressed follows the choice -> "+pressed);
render();t(S.mux==="SN74LS373","choice is remembered across a re-render of the same part");
document.getElementById("pinchip-SN74LS244").onclick();t(groups().length===20&&info.textContent.indexOf("74LS244 octal buffer")>=0,"74LS244 shown");
S.sel="cpu";render();S.sel="mux";render();t(S.mux==="SN74LS245","choice resets after another chip was selected");

// list table, source and note
S.sel="vdp";render();
const rows=info.find(e=>e.tag==="details")[0].find(e=>e.tag==="tr");t(rows.length===41,"vdp list table has 40 rows plus header -> "+rows.length);
t(info.find(e=>e.tag==="details").length===1&&info.find(e=>e.tag==="summary")[0].textContent==="All pins as a list","details element with summary");
t(info.find(e=>e.className==="pinsrc").some(e=>e.textContent.startsWith("Source: "))&&info.find(e=>e.className==="pinsrc").some(e=>e.textContent.startsWith("Note: ")),"source and note shown");
// svg size scales with pin count and text stays at 11px
S.sel="cpu";render();const sv=info.find(e=>e.tag==="svg")[0];
t(+sv.attrs.width>+sv.attrs.height&&sv.style.maxWidth==="100%"&&sv.style.height==="auto","64-pin svg lies sideways ("+sv.attrs.width+"x"+sv.attrs.height+") and shrinks to the pop-up width");
S.sel="vdp";render();{const g=info.find(e=>e.tag==="svg")[0];t(+g.attrs.height>+g.attrs.width&&g.style.maxWidth==="none","upright chips stay fixed-size ("+g.attrs.width+"x"+g.attrs.height+")");}
S.sel="cpu";render();
t(info.find(e=>e.tag==="text").every(e=>+e.attrs["font-size"]>=11),"no pin text below 11px");
// existing status refresh must not touch the pinout
S.sel="cpu";render();groups()[9].fire("click");const before=groups().length;updateStatus();t(S.pin===10&&groups().length===before&&detail().startsWith("Pin 10,"),"updateStatus leaves the pinout alone");

// ================= New reference chips and bus bars =================
const NEWCHIPS={l156:"SN74LS156",l04a:"SN74LS04",l04b:"SN74LS04",l04c:"SN74LS04",l32a:"SN74LS32",l32b:"SN74LS32",l00a:"SN74LS00",l00b:"SN74LS00",l00c:"SN74LS00",l03:"SN74LS03",l74:"SN74LS74",l194:"SN74LS194",l367a:"SN74LS367",l367b:"SN74LS367",l244:"SN74LS244",op:"RC4558",til1:"TIL119",til2:"TIL119"};
t(Object.keys(NEWCHIPS).length===18&&Object.keys(NEWCHIPS).every(id=>P[id]&&P[id].kind==="chip"&&!P[id].pull),"18 new chips exist, are chips and are not pullable");
for(const id of Object.keys(NEWCHIPS)){S.sel=id;let ok=true;try{render();}catch(e){ok=false;}
  t(ok&&groups().length===PINS[NEWCHIPS[id]].pins,id+": renders and shows "+PINS[NEWCHIPS[id]].pins+" pins");
  t(document.getElementById("c-"+id)&&document.getElementById("c-"+id).attrs["aria-label"].length>5&&info.textContent.indexOf(P[id].title)>=0,id+": has an aria-label and a notes card");}
t(PARTS.filter(p=>p.kind==="chip").every(p=>PINS[PINCHIP[p.id]]||(p.id==="mux")),"every PARTS entry of kind chip has a pinout");
t(PARTS.filter(p=>p.kind!=="chip").every(p=>!PINCHIP[p.id]),"no non-chip part (bars, sockets, ports, crystals) has a pinout");
S.sel="bars";render();t(groups().length===0&&h4s().indexOf("Pinout")<0&&info.textContent.indexOf("not been confirmed")>0,"bars: no pinout, card says which supply is not confirmed");
t(document.getElementById("c-bars").attrs.class==="comp bar","bars: drawn as a bar part");
const gb=document.getElementById("c-bars");const ringsB=gb.find(e=>e.attrs.class==="ring");
t(ringsB.length===6&&ringsB.every(r=>+r.attrs.width<400&&+r.attrs.height<250),"bars: one outline per strip, none round the whole set -> "+ringsB.length);
t(document.getElementById("c-l156").find(e=>e.attrs.class==="ring").length===1,"a normal chip still has one ring");
t(TP.l00a.pw.join()===LS14.join()&&TP.l156.pw.join()===LS16.join()&&TP.l244.pw.join()===LS20.join()&&!TP.op&&!TP.til1,"74LS parts have power rows (14, 16, 20 pin); RC4558 and TIL119 have none");
S.sel="l00a";render();t(info.find(e=>e.tag==="h4").map(e=>e.textContent).indexOf("Where to probe")<0,"no empty 'Where to probe' heading");
t(P.romh.chip==="ROM"&&P.roml.chip==="ROM"&&/CD3226A-NL/.test(JSON.stringify(P.romh.facts))&&/1501392-27/.test(JSON.stringify(P.roml.facts)),"ROM labels are plain ROM; both markings are in the facts");
t(/AMI S9901P/.test(JSON.stringify(P.s9901.facts))&&/MK4116N-2/.test(JSON.stringify(P.v0.facts)),"AMI S9901P and Mostek MK4116N-2 are in the facts");
// the dim DECO boxes are gone: no rect with the old dim fill
t(document.getElementById("board").find(e=>e.attrs.fill==="#1b2a26").length===0,"no dim unlabelled DECO rectangles are drawn");
t(document.getElementById("board").find(e=>e.tag==="text"&&/1039026-5/.test(e.textContent)).length===1,"board number is printed on the board drawing");
t(document.getElementById("board").find(e=>e.tag==="text"&&/GROM 0, 1, 2 and sound/.test(e.textContent)||(e.textContent==="Scratchpad RAM"&&+e.attrs.y===325)).length===0,"colliding captions removed");
t(document.getElementById("board").find(e=>e.tag==="text").filter(e=>e.attrs.class===undefined&&+e.attrs["font-size"]>=11).length>=1,"board text label is at least 11px");
// rails overlay: new 74LS chips get a +5 V dot
S.rails=true;S.sel="cpu";render();
const railDots=document.getElementById("rails").find(e=>e.tag==="circle").length;
t(railDots>60,"rails overlay draws dots, including the new 74LS chips -> "+railDots);
S.rails=false;render();
// old saved results for removed ids are ignored
{const saved=JSON.stringify({"x10-where":{s:"ok",n:"x"},"vram-refs":{s:"diff",n:"y"},"ram-selects":{s:"ok",n:"keep"}});
 __store["ti99-board-checks"]=saved;let ok=true,got;try{got=loadChecks();}catch(e){ok=false;}
 t(ok&&got["x10-where"]===undefined&&got["vram-refs"]===undefined&&got["ram-selects"]&&got["ram-selects"].n==="keep","old results for removed ids are ignored without error");
 delete __store["ti99-board-checks"];}
// geometry: no two chip rectangles overlap
{const R=[];PARTS.filter(p=>p.kind==="chip").forEach(p=>rr(p).forEach((r,i)=>R.push({id:p.id+(rr(p).length>1?"#"+i:""),x:r[0],y:r[1],w:r[2],h:r[3]})));
 const hits=[];for(let i=0;i<R.length;i++)for(let j=i+1;j<R.length;j++){const a=R[i],b=R[j];
   if(a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h)hits.push(a.id+" x "+b.id);}
 console.log("     chip rectangles checked: "+R.length+"; overlaps: "+(hits.length?hits.join("; "):"none"));
 t(hits.length===0,"no two chip rectangles overlap");
 // bars must not overlap chips either. The bars lean (a turn in degrees about their centre), so test the turned strip, not its unturned box.
 const bh=[];rr(P.bars).forEach((b,k)=>{const an=(b[4]||0)*Math.PI/180,bx=b[0]+b[2]/2,by=b[1]+b[3]/2;
   for(let u=-b[2]/2;u<=b[2]/2;u+=.5)for(let v=-b[3]/2;v<=b[3]/2;v+=.5){const X=bx+u*Math.cos(an)-v*Math.sin(an),Y=by+u*Math.sin(an)+v*Math.cos(an);
     R.forEach(a=>{if(X>a.x&&X<a.x+a.w&&Y>a.y&&Y<a.y+a.h){const key="bar"+k+" x "+a.id;if(bh.indexOf(key)<0)bh.push(key);}});}});
 console.log("     bars vs chips overlaps: "+(bh.length?bh.join("; "):"none"));
 t(bh.length===0,"no bus bar overlaps a chip");}

// ================= Board photo underlay =================
{
const board=document.getElementById("board"), pbtn=document.getElementById("photobtn"), slider=document.getElementById("seethru"), pnote=document.getElementById("photonote");
const css=fs_html;
const flipG=document.getElementById("flip");   // the whole drawing sits in #flip (the Underside view turns it over)
const img=flipG.children[0];
t(img.tag==="image"&&img.attrs.href==="board-top.jpg"&&+img.attrs.x===0&&+img.attrs.y===0&&+img.attrs.width===1000&&+img.attrs.height===410&&img.attrs.preserveAspectRatio==="none","photo is the first (bottom) layer, 1000 x 410, relative path, not stretched to fit");
t(!/data:image/.test(fs_html)&&!/xlink:href/.test(img.attrs.toString()),"photo is not embedded as a data URI");
t(board.children[0]===flipG&&flipG.children.indexOf(img)===0&&flipG.children.slice(1).every(e=>e.tag!=="image"),"only one image, at the bottom of the flip group");
// first load: photo on, slider 60
t(S.photo===true&&S.see===60&&S.photoOk===true&&board.classList.contains("photo"),"first load: photo on, slider 60, svg has class photo");
t(pbtn.attrs["aria-pressed"]==="true"&&slider.value==="60"&&slider.disabled===false&&board.style["--see"]==="0.6"&&document.getElementById("seethruval").textContent==="60%","first load: toggle pressed, slider 60, --see 0.6, readout 60%");
t(/<input type="range" id="seethru" min="0" max="100"/.test(fs_html)&&/<label for="seethru">See-through chips<[/]label>/.test(fs_html)&&/<button id="photobtn" aria-pressed=/.test(fs_html),"slider runs 0 to 100, has a label tied to it, and the toggle is a button with aria-pressed");
// what the CSS hides when the photo is on exists in the drawing
const fillEls=board.find(e=>e.className==="pcbfill"), texEls=board.find(e=>e.className==="pcbtex"), holeEls=board.find(e=>e.className==="pcbhole");
t(fillEls.length===1&&texEls.length===1&&holeEls.length===1,"board fill, line texture and hole carry classes the photo mode hides");
t(/svg#board\\.photo \\.pcbfill,svg#board\\.photo \\.pcbtex,svg#board\\.photo \\.pcbhole\\{display:none\\}/.test(css)&&/svg#board:not\\(\\.photo\\) #boardphoto\\{display:none\\}/.test(css),"CSS: photo on hides fill, texture and hole; photo off hides the image");
t(/svg#board\\.photo \\.comp \\.body\\{fill-opacity:calc\\(1 - var\\(--see,0\\)\\)/.test(css)&&/paint-order:stroke/.test(css),"CSS: body fill fades with --see; labels get a dark halo");
t(!/svg#board\\s*\\{[^}]*--see/.test(css),"CSS: --see is only set from script");
t(board.find(e=>e.classList&&e.classList.contains("comp")).length===PARTS.length,"every part is still drawn over the photo");
// toggle off
pbtn.fire("click");
t(S.photo===false&&!board.classList.contains("photo")&&pbtn.attrs["aria-pressed"]==="false"&&slider.disabled===true,"toggle off: svg class removed, button not pressed, slider disabled");
t(__store["ti99-board-photo"]==="0","toggle off is remembered");
pbtn.fire("click");
t(S.photo===true&&board.classList.contains("photo")&&pbtn.attrs["aria-pressed"]==="true"&&slider.disabled===false&&__store["ti99-board-photo"]==="1","toggle on again: class back, slider enabled, remembered");
// slider
for(const [v,want] of [["0","0"],["30","0.3"],["100","1"],["60","0.6"]]){slider.value=v;slider.fire("input");
  t(S.see===+v&&board.style["--see"]===want&&__store["ti99-board-see"]===v&&document.getElementById("seethruval").textContent===v+"%"&&slider.attrs["aria-valuetext"]===v+" percent","slider "+v+": --see "+want+", saved, readout and spoken value follow");}
// bad stored values fall back to the default
{const keep=[__store["ti99-board-photo"],__store["ti99-board-see"]];
 __store["ti99-board-see"]="banana";S.see=60;loadPhotoPrefs();t(S.see===60,"a stored slider value that is not a number is ignored");
 __store["ti99-board-see"]="250";loadPhotoPrefs();t(S.see===60,"a stored slider value out of range is ignored");
 __store["ti99-board-photo"]=keep[0];__store["ti99-board-see"]=keep[1];}
// no storage at all
{const gs=localStorage.getItem,ss=localStorage.setItem;
 localStorage.getItem=()=>{throw new Error("blocked");};localStorage.setItem=()=>{throw new Error("blocked");};
 let ok=true;try{S.photo=true;S.see=60;loadPhotoPrefs();slider.value="45";slider.fire("input");pbtn.fire("click");pbtn.fire("click");}catch(e){ok=false;}
 t(ok&&S.see===45&&S.photo===true,"blocked storage: the controls still work");
 localStorage.getItem=gs;localStorage.setItem=ss;slider.value="60";slider.fire("input");}
// image failure
{const before=[__store["ti99-board-photo"],__store["ti99-board-see"]];
 img.fire("error");
 t(S.photoOk===false&&!board.classList.contains("photo")&&pbtn.disabled===true&&pbtn.attrs["aria-pressed"]==="false"&&slider.disabled===true,"image error: photo off, toggle disabled, slider disabled");
 t(pnote.textContent==="Board photo not available","image error: shows 'Board photo not available'");
 pbtn.fire("click");t(S.photo===true&&!board.classList.contains("photo"),"image error: clicking the disabled toggle does nothing");
 t(__store["ti99-board-photo"]===before[0]&&__store["ti99-board-see"]===before[1],"image error does not overwrite the saved choice");
 S.photoOk=true;applyPhoto();
 t(pnote.textContent===""&&board.classList.contains("photo")&&pbtn.disabled===false,"after the photo is back the note clears and the toggle works");}
// the notes under the board
t(/The photo underneath is the owner's own board, number 1039026-5/.test(fs_html)&&/photo has been straightened/.test(fs_html)&&/lined up with it/.test(fs_html)&&!/lean a little/.test(fs_html),"note under the board names the owner's board and says the photo was straightened and the outlines lined up with it");
// geometry sanity after the realignment
t(PARTS.every(p=>rr(p).every(r=>r[0]>=0&&r[1]>=0&&r[0]+r[2]<=1000&&r[1]+r[3]<=410)),"every drawn rectangle lies inside the 1000 x 410 drawing");
t(rr(P.bars).length===6&&rr(P.bars).every(r=>r[4]===0),"six bars, all straight (no turn)");
t(document.getElementById("c-bars").find(e=>e.tag==="rect"&&/^rotate\\(/.test(e.attrs.transform||"")).length===0,"no bar ring, hit area or body carries a turn");
t(document.getElementById("c-ram").find(e=>e.attrs.class==="body").map(e=>+e.attrs.width).join()==="37.3,37.3","scratchpad RAM: the two identical chips are drawn at the same width");
S.photo=false;savePhotoPrefs();applyPhoto();t(!board.classList.contains("photo"),"photo off again for the reload test");
slider.value="35";slider.fire("input");
}

// ================= To confirm on a real board =================
const card=document.getElementById("checkcard"), byid=id=>document.getElementById(id);
let scrolled=[];card.scrollIntoView=()=>scrolled.push("checkcard");info.scrollIntoView=()=>scrolled.push("info");document.getElementById("boardcard").scrollIntoView=()=>scrolled.push("boardcard");
const marked=id=>{S.sel=id;render();return groups().filter(g=>g.classList.contains("unsure")).map(g=>+g.attrs["aria-label"].split(",")[0].replace("Pin ",""));};
const setStat=(id,s)=>{const r=byid("chk-"+id+"-"+s);r.checked=true;r.fire("change");};
const stored=()=>JSON.parse(__store["ti99-board-checks"]||"{}");
const progress=()=>byid("chk-progress").textContent;
const wantIds=["grom-power","clk-12v","clk-outputs","ram-selects","snd-pin9","rom-which","vram-bits","pwr-order","bars-which","rom-pin13","logic-refs","rails-live","wiring-list","y600-frequency","pin1-ends","l74-pin1","write-line","snd-pin9-cassette","joy-resistors","fg-ukvideo","plug-volts","clk-pin17","small-parts"];
t(CHECKS.map(c=>c.id).join()===wantIds.join(),"CHECKS holds the 23 items in order (four added after pin1-ends, then the Find a fault UK video item, the transformer plug, then clock driver pin 17)");
t(CHECKS.every(c=>P[c.part]&&["meter-off","look","meter-on"].indexOf(c.kind)>=0&&c.title&&c.why&&c.how&&c.expect),"every item has a real part, a kind and why/how/expect");
t(CHECKS.filter(c=>c.pins).every(c=>c.pins.every(n=>n>=1&&n<=PINS[PINCHIP[c.part]].pins)),"every listed pin exists on that part's pinout");
t(TP.clk.pw.some(r=>r[0]==="+12 V"&&r[1]==="pin 13 (confirmed on Ian's board, 12 Dec 2026)"),"clk power table: +12 V pin 13, confirmed on Ian's board");
t(TP.g0.pw.length===2&&TP.g0.pw[0].join("|")==="+5 V|pin 9 (confirmed on Ian's board, 12 Dec 2026)"&&TP.g0.pw[1].join("|")==="-5 V|pin 14 (confirmed on Ian's board, 12 Dec 2026)"&&TP.g1===TP.g0&&TP.g2===TP.g0,"g0/g1/g2 power table: +5 V pin 9, -5 V pin 14, both confirmed on Ian's board");

// card contents
t(card.find(e=>e.tag==="h2")[0].textContent==="To confirm on a real board","checklist card has its heading");
t(card.find(e=>e.className==="intro")[0].textContent.indexOf("only with the console unplugged")>0&&card.find(e=>e.className==="intro")[0].textContent.indexOf("black lead on ground")>0,"intro carries the safety line");
t(progress()==="0 of 23 checked","progress starts at 0 of 20 -> "+progress());
t(card.find(e=>e.tag==="input"&&e.type==="radio").length===69&&card.find(e=>e.tag==="input"&&e.type==="text").length===23,"69 radios and 23 note fields");
t(card.find(e=>e.tag==="input"&&e.type==="radio").every(e=>e.id&&e.name),"every radio has an id and a group name");
t(card.find(e=>e.tag==="input"&&e.type==="text").every(e=>e.id)&&byid("chk-copy").id&&byid("chk-clear").id&&byid("chk-out").id,"every control has a stable id");
t(card.find(e=>e.className==="chk-tag").map(e=>e.textContent).filter((v,i,a)=>a.indexOf(v)===i).sort().join("|")==="Look at the board|Running, meter|Unplugged, meter","three kinds of tag");
t(byid("chk-out").hidden===true&&byid("chk-out").readOnly===true,"textarea starts hidden and read-only");

// unsure marks
const want=(id,arr)=>{const m=marked(id);t(m.join()===arr.join(),id+" unsure pins: "+m.join());};
want("ram",[10,11,12,13,14,15,16]);want("snd",[9]);want("g0",[9,14]);want("clk",[8,9,11,12,13,17]);want("romh",[13]);want("cpu",[]);want("g1",[]);
S.sel="ram";render();
t(info.find(e=>e.className==="legend pinlegend")[0].textContent.indexOf("? Not confirmed")>=0,"legend names 'Not confirmed'");
t(info.find(e=>e.tag==="text").every(e=>+e.attrs["font-size"]>=11),"no pin text below 11px, marks included");
t(info.find(e=>e.className==="unsure-ring").length===7&&info.find(e=>e.tag==="text"&&e.textContent==="?").length===7,"7 dashed rings and 7 '?' on the ram pinout (pin 16 added by the write line item)");
groups().find(g=>g.attrs["aria-label"].startsWith("Pin 12,")).fire("mouseenter");
t(detail().indexOf("Not confirmed yet.")>0&&detail().indexOf("To check: Scratchpad RAM chip-select pins")>0,"detail line names the check -> "+detail());
groups().find(g=>g.attrs["aria-label"].startsWith("Pin 24,")).fire("mouseenter");t(detail().indexOf("Not confirmed")<0,"a sure pin has no 'Not confirmed' text");
t(info.find(e=>e.className==="unsure-cell"&&e.textContent==="?").length===7,"list table shows 7 '?' marks");
t(info.find(e=>e.tag==="th").map(e=>e.textContent).join()==="Pin,?,Name,What it does","list table has a '?' column");
t(groups().find(g=>g.attrs["aria-label"].startsWith("Pin 10,")).attrs["aria-label"].indexOf("Not confirmed yet")>0,"aria-label of an unsure pin says so");

// "things to confirm" line
S.sel="ram";render();t(byid("tocheck-btn").textContent==="2 things to confirm on this chip","ram has two items (selects and write line) -> "+byid("tocheck-btn").textContent);
S.sel="clk";render();t(byid("tocheck-btn").textContent==="3 things to confirm on this chip","three items -> "+byid("tocheck-btn").textContent);
S.sel="cpu";render();t(info.find(e=>e.id==="tocheck-btn").length===0,"no line when nothing is open");
S.sel="pwr";render();t(byid("tocheck-btn").textContent==="3 things to confirm on this part","power connector says 'part' (wire order, live rails and the transformer plug)");
scrolled=[];S.sel="clk";render();byid("tocheck-btn").onclick();t(scrolled.join()==="checkcard","the line scrolls to the checklist");
scrolled=[];byid("chk-title-grom-power").fire("click");t(S.sel==="g0"&&S.open===true&&scrolled.join()==="boardcard"&&info.textContent.indexOf("GROM 0")>=0,"clicking a title selects the part, opens the pop-up and scrolls to the board (the pop-up floats over it)");

// marking Confirmed removes the marks, Different does not
const rowObj=byid("chk-ram-selects"), noteIn=byid("chk-ram-selects-note");
setStat("ram-selects","ok");
t(rowObj.classList.contains("ok")&&progress()==="1 of 23 checked","Confirmed colours the row and counts -> "+progress());
want("ram",[16]);setStat("write-line","ok");want("ram",[]);S.sel="ram";render();t(info.find(e=>e.id==="tocheck-btn").length===0,"no 'things to confirm' line once all are Confirmed");
t(info.find(e=>e.className==="legend pinlegend")[0].textContent.indexOf("Not confirmed")<0,"legend drops 'Not confirmed' when nothing is unsure");setStat("write-line","none");want("ram",[16]);
setStat("clk-12v","diff");want("clk",[8,9,11,12,13,17]);t(progress()==="2 of 23 checked","Different counts as checked");
setStat("clk-12v","ok");want("clk",[8,9,11,12,17]);
setStat("clk-outputs","ok");want("clk",[17]);
setStat("snd-pin9","ok");want("snd",[9]);setStat("snd-pin9-cassette","ok");want("snd",[]);setStat("snd-pin9-cassette","none");
setStat("grom-power","ok");want("g0",[]);
setStat("grom-power","none");want("g0",[9,14]);
t(progress()==="4 of 23 checked","progress after changes -> "+progress());

// results and notes survive re-render and status refresh
noteIn.value="pins 10 and 11 to +5 V";noteIn.fire("input");
const cardKids=card.children.length, rowBefore=card.find(e=>e.id==="chk-ram-selects")[0];
S.sel="ram";render();updateStatus();updateStatus();
t(byid("chk-ram-selects-note")===noteIn&&noteIn.value==="pins 10 and 11 to +5 V","typed note is kept after render() and updateStatus()");
t(card.children.length===cardKids&&card.find(e=>e.id==="chk-ram-selects")[0]===rowBefore&&byid("chk-ram-selects")===rowBefore,"checklist card is not rebuilt by render() or updateStatus()");
t(byid("chk-ram-selects-ok").checked===true&&byid("chk-ram-selects-none").checked===false&&rowObj.classList.contains("ok"),"Confirmed choice survives a re-render");
setStat("ram-selects","diff");t(noteIn.value==="pins 10 and 11 to +5 V","changing the choice does not touch the note field");
setStat("ram-selects","ok");
t(stored()["ram-selects"].s==="ok"&&stored()["ram-selects"].n==="pins 10 and 11 to +5 V","saved under ti99-board-checks as JSON -> "+__store["ti99-board-checks"].slice(0,80));
t(stored()["grom-power"]===undefined,"an item back at Not checked with no note is not stored");

// Copy
byid("chk-copy").fire("click");const copyMsgEl=byid("chk-msg");
t(wantIds.every(id=>String(__clip).indexOf(id+" | ")>=0),"Copy puts every item id on the clipboard");
t(__clip.indexOf("ram-selects | Confirmed | pins 10 and 11 to +5 V")>=0&&__clip.indexOf("grom-power | Not checked | (no note)")>=0&&__clip.indexOf("clk-12v | Confirmed")>=0,"clipboard text shows status and note");
t(byid("chk-out").hidden===false&&byid("chk-out").value===__clip,"textarea shows the same text");
__after.push(async()=>{
  await Promise.resolve();
  __t(copyMsgEl.textContent.startsWith("Copied"),"message after a successful copy -> "+copyMsgEl.textContent);
  navigator.clipboard.writeText=()=>Promise.reject(new Error("denied"));
  byid("chk-out").value="";byid("chk-copy").fire("click");await Promise.resolve();await Promise.resolve();
  __t(byid("chk-msg").textContent.indexOf("by hand")>0&&byid("chk-out").value.indexOf("ram-selects | Confirmed")>=0&&byid("chk-out").hidden===false,"refused copy: message and text still shown -> "+byid("chk-msg").textContent);
  navigator.clipboard.writeText=()=>{throw new Error("blocked");};
  byid("chk-msg").textContent="";byid("chk-copy").fire("click");
  __t(byid("chk-msg").textContent.indexOf("by hand")>0,"copy that throws is caught");
  navigator.clipboard=undefined;byid("chk-msg").textContent="";byid("chk-copy").fire("click");
  __t(byid("chk-msg").textContent.indexOf("by hand")>0,"no clipboard at all is handled");
});

// Clear needs two clicks
const clr=byid("chk-clear");
clr.fire("click");t(clr.textContent==="Click again to clear"&&progress()==="4 of 23 checked"&&byid("chk-ram-selects-ok").checked===true,"first click only changes the label");
clr.fire("blur");t(clr.textContent==="Clear my results","moving away cancels the confirm step");
clr.fire("click");t(clr.textContent==="Click again to clear","armed again");
clr.fire("click");
t(clr.textContent==="Clear my results"&&progress()==="0 of 23 checked","second click clears -> "+progress());
t(noteIn.value===""&&byid("chk-ram-selects-none").checked===true&&byid("chk-ram-selects-ok").checked===false&&!rowObj.classList.contains("ok"),"form controls are reset");
t(Object.keys(stored()).length===0,"storage is emptied -> "+__store["ti99-board-checks"]);
t(byid("chk-out").hidden===true,"textarea is hidden again");
want("ram",[10,11,12,13,14,15,16]);want("clk",[8,9,11,12,13,17]);

// set up what the reload test (run after this block) will look for
setStat("ram-selects","ok");noteIn.value="kept";noteIn.fire("input");setStat("pwr-order","diff");
`;
try{
  eval(fs.readFileSync(__dirname+'/.page-script.js','utf8')+"\n;"+test.replace(/\bt\(/g,"__t(").replace(/const t=/,"")); 
}catch(e){console.log("EXCEPTION",e.stack.split("\n").slice(0,5).join("\n"));bad++;}
// A reload picks results up from storage: run the page script again on the same storage and look.
try{
  const src=fs.readFileSync(__dirname+'/.page-script.js','utf8');
  const t2=["const byid=id=>document.getElementById(id);",
    "__t(byid('chk-progress').textContent==='19 of 23 checked','reload: progress restored (pwr-order from this browser, also among the thirteen built-in board results) -> '+byid('chk-progress').textContent);",
    "__t(byid('chk-ram-selects-ok').checked===true&&byid('chk-pwr-order-diff').checked===true&&byid('chk-ram-selects-note').value==='kept','reload: choices and note restored');",
    "__t(unsureMap('ram',PINS.MCM6810).size===0&&unsureMap('clk',PINS.TIM9904).size===1&&unsureMap('clk',PINS.TIM9904).has(17),'reload: with the board results, no ram pin is unsure and the clock driver has only pin 17 (its own check)');",
    "__t(S.see===35&&S.photo===false&&byid('seethru').value==='35'&&byid('seethruval').textContent==='35%'&&byid('board').style['--see']==='0.35'&&byid('photobtn').attrs['aria-pressed']==='false'&&!byid('board').classList.contains('photo'),'reload: slider 35 and photo off are restored from storage');"].join("\n");
  eval(src+"\n;"+t2.replace(/\bt\(/g,"__t("));
}catch(e){console.log("EXCEPTION in reload test",e.stack.split("\n").slice(0,5).join("\n"));bad++;}

// Ian's built-in board results (BOARD_RESULTS), tested with the object untouched and nothing in storage, as on a device that has never been used.
try{
  Object.keys(__store).forEach(k=>delete __store[k]);
  const src=fs.readFileSync(__dirname+'/.page-script.js','utf8');
  const t3=String.raw`
const byid=id=>document.getElementById(id), info=byid("info");
t(Object.keys(BOARD_RESULTS).length===19&&Object.keys(BOARD_RESULTS).every(id=>CHECKS.some(c=>c.id===id)),"every BOARD_RESULTS id is a real check id (19 results)");
t(Object.keys(BOARD_RESULTS).every(id=>["ok","diff","open"].indexOf(BOARD_RESULTS[id].s)>=0&&BOARD_RESULTS[id].date==="12 Dec 2026"&&BOARD_RESULTS[id].found.length>10),"every board result has a status, the date and a plain-English finding");
t(byid("chk-progress").textContent==="19 of 23 checked","empty storage: the thirteen confirmed or different board results count as checked -> "+byid("chk-progress").textContent);
t(["grom-power","clk-12v","ram-selects","snd-pin9","l74-pin1","write-line"].every(id=>chkStatus(id)==="ok"&&byid("chk-"+id+"-ok").checked===true&&byid("chk-state-"+id).textContent==="Confirmed (your board)"),"empty storage: the six confirmed board results show as Confirmed on their lines");
t(chkStatus("y600-frequency")==="diff"&&byid("chk-y600-frequency-diff").checked===true&&byid("chk-state-y600-frequency").textContent==="Different (your board)","empty storage: the crystal check shows Different");
t(chkStatus("rom-which")==="ok"&&byid("chk-board-rom-which").textContent.indexOf("On your board, 12 Dec 2026: The lying-down chip (marked CD3226A-NL) is U610")===0,"rom-which is confirmed and shows what was found");
t(byid("chk-board-grom-power").textContent.indexOf("On your board, 12 Dec 2026: ")===0&&byid("chk-body-grom-power").children.some(e=>e.id==="chk-board-grom-power"),"a board result is shown in the check's details as 'On your board, 12 Dec 2026: ...'");
t(CHECKS.filter(c=>!boardRes(c.id)).every(c=>chkStatus(c.id)==="none"&&!byid("chk-body-"+c.id).children.some(e=>e.id==="chk-board-"+c.id)),"checks without a board result are untouched");
{ // the RAM pins: not drawn as unsure, and the active-low stars
  S.sel="ram";render();
  const rings=info.find(e=>e.className==="unsure-ring").length;
  t(unsureMap("ram",PINS.MCM6810).size===0&&rings===0,"RAM pins 10 to 16 are no longer drawn unsure ("+rings+" dashed rings)");
  const L=PINS.MCM6810.list, nm=n=>L.find(e=>e[0]===n)[1];
  t([11,12,14,15].every(n=>/\*$/.test(nm(n)))&&[10,13].every(n=>!/\*$/.test(nm(n))),"pins 11, 12, 14 and 15 carry the active-low star; 10 and 13 do not ("+[10,11,12,13,14,15].map(nm).join(" ")+")");
  t([10,11,12,13,14,15].every(n=>!L.find(e=>e[0]===n)[5]),"pins.js has no unsure flag left on MCM6810 pins 10 to 15");
  S.sel="snd";render();t(!unsureMap("snd",PINS.SN94624).has(9),"sound chip pin 9 is no longer unsure: both its checks are settled on the board");
  S.sel="clk";render();t(unsureMap("clk",PINS.TIM9904).size===1&&unsureMap("clk",PINS.TIM9904).has(17),"clock driver pin 13 and the four output pins are no longer unsure (both checks settled on the board); pin 17 is, with its own check");
}
// a result made in this browser still wins over the board result
byid("chk-grom-power-diff").checked=true;byid("chk-grom-power-diff").fire("change");
t(chkStatus("grom-power")==="diff"&&byid("chk-state-grom-power").textContent==="Different"&&JSON.parse(__store["ti99-board-checks"])["grom-power"].s==="diff","a local record overrides the board result (Different, saved)");
t(unsureMap("g0",PINS.GROM).size===2,"and then the GROM 0 supply pins are unsure again");
byid("chk-copy").fire("click");t(byid("chk-out").value.indexOf("grom-power | Different")>=0&&byid("chk-out").value.indexOf("clk-12v | Confirmed | On your board, 12 Dec 2026:")>=0,"Copy my results uses the status in force and the board line when there is no note");
`;
  eval(src+"\n;"+t3.replace(/\bt\(/g,"__t("));
}catch(e){console.log("EXCEPTION in board results test",e.stack.split("\n").slice(0,5).join("\n"));bad++;}

(async()=>{for(const f of global.__after)await f();console.log(bad?bad+" FAILURE(S)":"all pinout tests passed");process.exit(bad?1:0);})();
