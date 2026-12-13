// Tests the page layout: the slim toolbar and its menus, the walkthrough strip, the board sliding clear of the pop-up, the TV and Scope tabs and the one-line checklist. Uses the same small fake DOM as legs_test.js.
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
Object.defineProperty(global,"navigator",{value:{clipboard:{writeText:()=>Promise.resolve()}},configurable:true,writable:true});global.__wide=true;global.innerWidth=1400;global.innerHeight=900;global.matchMedia=q=>({matches:/prefers-reduced-motion/.test(q)?true:/min-width:901px/.test(q)?global.__wide:false});   // reduced motion on, so a slide of the board is applied at once   // a wide window unless a test says otherwise
require(__dirname+'/../pins.js');
global.TI99=require(__dirname+'/../core.js');
require(__dirname+'/../nets.js');
global.fs_html=fs.readFileSync(__dirname+'/../index.html','utf8');
const SRC=fs.readFileSync(__dirname+'/.page-script.js','utf8');
let bad=0;global.__t=(c,m)=>{if(!c){bad++;console.log("FAIL",m);}else console.log("ok  ",m);};

const main=String.raw`
const $e=id=>document.getElementById(id);
const block=(id)=>{const i=fs_html.indexOf('id="'+id+'"');const j=fs_html.indexOf('</div>\n        </span>',i);return fs_html.slice(i,j);};

// ---- 1. slim toolbar
t(fs_html.indexOf('id="toolbar"')>fs_html.indexOf('id="boardcard"')&&fs_html.indexOf('id="toolbar"')<fs_html.indexOf('id="boardarea"'),"the toolbar sits inside the board card, above the board");
t(["photobtn","sidetop","sideunder","legmode-type","legmode-live","legmode-check","zoomout","zoomin","zoomfit","zoomchip","zoomread"].every(id=>{const i=fs_html.indexOf('id="'+id+'"');return i>fs_html.indexOf('id="toolbar"')&&i<fs_html.indexOf('id="menu-wires"')||id==="zoomread";}),"the everyday controls are in the toolbar row, before the menus");
t(/#pinreadout\{[^}]*[^-]height:calc\([^}]*overflow-y:auto/.test(fs_html)&&!/#pinreadout\{[^}]*min-height/.test(fs_html),"the readout under the board has a fixed height, so changing text never moves the page");
t(/id="panel-wires"[\s\S]*?id="nets"/.test(block("panel-wires"))&&fs_html.indexOf('id="nets"')>fs_html.indexOf('id="panel-wires"')&&fs_html.indexOf('id="nets"')<fs_html.indexOf('id="panel-photo"'),"the wire buttons (#nets) sit inside the Wires panel");
t(fs_html.indexOf('id="seethru"')>fs_html.indexOf('id="panel-photo"')&&fs_html.indexOf('id="seethru"')<fs_html.indexOf('id="panel-key"'),"the See-through slider sits in the Photo panel");
{const k=fs_html.slice(fs_html.indexOf('id="panel-key"'),fs_html.indexOf('id="boardarea"'));
 t(["leglegend","raillegend","legnote","legsnote","xcnote","undernote"].every(id=>k.indexOf('id="'+id+'"')>0),"the legend, rail legend and the long notes sit inside the Key panel");}
t(/id="menu-wires"[^>]*aria-expanded="false"[^>]*aria-controls="panel-wires"/.test(fs_html)&&/id="menu-key"[^>]*aria-expanded="false"[^>]*aria-controls="panel-key"/.test(fs_html)&&/id="panel-wires"[^>]*hidden/.test(fs_html),"menu buttons carry aria-expanded and aria-controls, and panels start hidden");
t(!/<p>A working console on the bench\. Load your console ROMs/.test(fs_html.slice(0,fs_html.indexOf('id="boardcard"'))),"the header intro is short; the full text is under Key");

const W=$e("menu-wires"), K=$e("menu-key"), PH=$e("menu-photo"), PW=$e("panel-wires"), PK=$e("panel-key");
t(W.textContent==="Wires (0)"&&PW.hidden===true&&PK.hidden===true,"first load: Wires (0) and every menu is shut -> "+W.textContent);
const netKeys=Object.keys(NETS);
$e("net-"+netKeys[0]).onclick();t(W.textContent==="Wires (1)","one wire group on: Wires (1)");
$e("net-"+netKeys[1]).onclick();$e("railbtn").onclick();t(W.textContent==="Wires (3)","two wire groups and Power rails: Wires (3) -> "+W.textContent);
$e("railbtn").onclick();$e("net-"+netKeys[1]).onclick();$e("net-"+netKeys[0]).onclick();t(W.textContent==="Wires (0)"&&S.nets.size===0,"all off again: Wires (0)");
t(document.getElementById("net-"+netKeys[0]).id==="net-"+netKeys[0]&&NETS&&$e("railbtn").id==="railbtn","wire buttons keep their ids");

W.fire("click");t(PW.hidden===false&&W.attrs["aria-expanded"]==="true","clicking Wires opens its panel and sets aria-expanded");
K.fire("click");t(PW.hidden===true&&PK.hidden===false&&W.attrs["aria-expanded"]==="false"&&K.attrs["aria-expanded"]==="true","opening Key closes Wires: one menu at a time");
document.fire("keydown",{key:"Escape"});t(PK.hidden===true&&K.attrs["aria-expanded"]==="false"&&K.focused===true,"Escape closes the menu and returns focus to its button");
// Escape with a menu open must not close the pop-up
S.open=true;applyPanel();PH.fire("click");t(PH.attrs["aria-expanded"]==="true"&&$e("panel-photo").hidden===false,"Photo menu opens");
document.fire("keydown",{key:"Escape"});t($e("panel-photo").hidden===true&&S.open===true,"Escape closes the menu first and leaves the pop-up open");
document.fire("keydown",{key:"Escape"});t(S.open===false,"a second Escape then closes the pop-up");
W.fire("click");document.fire("pointerdown",{target:$e("board")});t(PW.hidden===true,"clicking outside closes the menu");
W.fire("click");W.fire("click");t(PW.hidden===true,"pressing the button again closes it");
W.fire("click");PW.fire("focusout",{relatedTarget:$e("board")});t(PW.hidden===true,"tabbing out of the panel closes it");

// ---- 2. walkthroughs next to the board
{const bc=fs_html.slice(fs_html.indexOf('id="boardcard"'),fs_html.indexOf('<div class="rightcol">'));
 t(bc.indexOf('id="walkstrip"')>bc.indexOf('id="toolbar"')&&bc.indexOf('id="walkstrip"')<bc.indexOf('id="boardarea"'),"the walkthrough strip sits inside the board card, between the toolbar and the board");
 t(["stepbox","prev","next","stop"].every(id=>{const i=bc.indexOf('id="'+id+'"');return i>bc.indexOf('id="walkstrip"')&&i<bc.indexOf('id="boardarea"');}),"step text, Back, Next step and Close walkthrough are in the strip");
 t(bc.indexOf('id="scens"')>bc.indexOf('id="panel-walk"')&&bc.indexOf('id="scens"')<bc.indexOf('id="panel-wires"'),"the walkthrough choices (#scens) sit in the Walkthroughs menu");
 t(!/<h2>Walkthroughs<\/h2>/.test(fs_html)&&/<h2>Memory map<\/h2>/.test(fs_html)&&fs_html.indexOf('<h2>Memory map</h2>')>fs_html.indexOf('id="boardarea"'),"the old Walkthroughs card is gone; the Memory map card stays below the board");
 t(/id="walkstrip"[^>]*hidden/.test(fs_html),"the strip is hidden in the markup");}
t($e("walkstrip").hidden===true&&SCENS.length>=6&&SCENS.every((x,i)=>$e("scen-"+i)),"no walkthrough running: strip hidden; every walkthrough still has its #scen-N button");
global.__scrolled=[];
$e("menu-walk").fire("click");t($e("panel-walk").hidden===false,"the Walkthroughs menu opens");
$e("scen-0").onclick();
t(S.scen===0&&$e("walkstrip").hidden===false&&$e("panel-walk").hidden===true,"choosing Power on shows the strip and shuts the menu");
t($e("stepbox").textContent.indexOf("Power on, step 1 of "+SCENS[0].steps.length)===0&&$e("stepbox").textContent.indexOf(SCENS[0].steps[0].t)>0,"the strip says 'Power on, step 1 of N' and gives the step text -> "+$e("stepbox").textContent.slice(0,40));
t($e("next").focused===true&&$e("prev").disabled===true&&$e("next").disabled===false,"focus lands on Next step; Back is off on step 1");
$e("next").onclick();$e("next").onclick();
t(S.step===2&&$e("stepbox").textContent.indexOf("Power on, step 3 of")===0&&$e("stepbox").textContent.indexOf(SCENS[0].steps[2].t)>0,"Next step twice: step 3 of N, with its text");
t(__scrolled.length===0,"stepping never scrolls the page");
$e("prev").onclick();t(S.step===1,"Back goes back one step");
S.step=SCENS[0].steps.length-2;render();$e("next").onclick();t($e("next").disabled===true&&$e("prev").focused===true,"on the last step Next is off and focus moves to Back");
$e("stop").onclick();t(S.scen==null&&$e("walkstrip").hidden===true&&$e("menu-walk").focused===true,"Close walkthrough hides the strip and returns focus to the Walkthroughs button");
S.nets.add(netKeys[0]);render();t($e("wirenote").textContent.indexOf(NETS[netKeys[0]].label)===0,"the note about a switched-on wire now shows in the Wires menu");S.nets.clear();render();

// ---- 3. the board slides so the opened part is never hidden by the pop-up
{global.innerWidth=1280;global.innerHeight=720;
 const bd=$e("board"), box_=$e("infobox"), pnl=$e("infopanel");
 bd.getBoundingClientRect=()=>({left:26,top:138,width:872,height:357.5,right:898,bottom:495.5});
 let popup={left:478,right:878,top:148,bottom:700};
 box_.getBoundingClientRect=()=>({left:popup.left,right:popup.right,top:popup.top,bottom:popup.bottom,width:popup.right-popup.left,height:popup.bottom-popup.top});
 pnl.getBoundingClientRect=()=>({left:popup.left,top:popup.top,width:400,height:552});
 const overlap=(a,b)=>a.l<b.r&&a.r>b.l&&a.t<b.b&&a.b>b.t;
 const pop=()=>({l:popup.left,r:popup.right,t:popup.top,b:popup.bottom});
 const reset=()=>{if(S.open)closePanel();fitBoard();};
 // pure sums
 {const A={l:0,r:1000,t:0,b:600}, Pp={l:600,r:1000,t:0,b:600};
  t(slideNeeded({l:100,r:200,t:100,b:200},A,Pp,8)===null,"slideNeeded: a part that is clear of the pop-up needs no slide");
  const d=slideNeeded({l:550,r:650,t:100,b:200},A,Pp,8);t(d&&d.dx===-66&&d.dy===0,"slideNeeded: a part under the pop-up's edge moves left until it is 8px clear of it, plus an 8px edge gap -> "+JSON.stringify(d));
  t(slideNeeded({l:300,r:1000,t:100,b:200},A,Pp,8)===false,"slideNeeded: a part wider than the free space is reported as impossible, so it is left alone");
  const d2=slideNeeded({l:700,r:800,t:250,b:330},A,{l:600,r:1000,t:0,b:300},8);t(d2&&d2.dx===0&&d2.dy===66,"slideNeeded: when moving down is the shortest way out, it moves down -> "+JSON.stringify(d2));}
 // a covered part slides clear, at the same zoom
 reset();
 t(V.x===0&&V.y===0&&V.w===1000&&S.slid===false,"start: the board fits (view 0 0, width 1000)");
 $e("c-cpu").fire("click");
 {const R=partScreenRect("cpu"), A={l:26,r:898,t:138,b:495.5};
  t(S.open&&S.sel==="cpu"&&S.slid===true&&V.w===1000&&V.x>0,"covered part: the board slid sideways at the same zoom (view "+V.x.toFixed(1)+" "+V.y.toFixed(1)+" width "+V.w+")");
  t(!overlap(R,pop())&&R.l>=A.l&&R.r<=A.r&&R.t>=A.t&&R.b<=A.b,"the whole outline of the processor is clear of the pop-up and inside the board area ("+Math.round(R.l)+" to "+Math.round(R.r)+" against the pop-up from "+popup.left+")");
  t(bd.attrs.viewBox===V.x+" "+V.y+" 1000 "+(1000*410/1000),"the slide went through setView: the viewBox matches V -> "+bd.attrs.viewBox);}
 // Fit board clears the slide
 fitBoard();t(S.slid===false&&V.x===0&&V.y===0&&V.w===1000,"Fit board clears the slide (view back to 0 0)");
 // closing the pop-up clears the slide
 reset();$e("c-cpu").fire("click");t(S.slid===true,"slid again");
 closePanel();t(S.slid===false&&V.x===0&&V.y===0&&V.w===1000&&S.open===false,"closing the pop-up puts the board back to fitting");
 // zooming and dragging clear it
 $e("c-cpu").fire("click");t(S.slid===true,"slid again");zoomCentre(1.5);t(S.slid===false&&Math.abs(V.w-1000/1.5)<1e-6,"zooming clears the slide");
 reset();$e("c-cpu").fire("click");
 bd.fire("pointerdown",{pointerId:1,pointerType:"mouse",button:0,clientX:100,clientY:300});bd.fire("pointermove",{pointerId:1,clientX:60,clientY:300});bd.fire("pointerup",{pointerId:1});S.dragAt=0;
 t(S.slid===false&&V.x===0&&V.w===1000,"dragging the board clears the slide (at 1x the board fits again)");
 // a part that is not covered: nothing moves
 reset();$e("c-vdp").fire("click");
 t(S.open&&S.sel==="vdp"&&S.slid===false&&V.x===0&&V.y===0&&V.w===1000,"uncovered part: no slide, no change of view");
 // an impossible case: the pop-up fills the window, so nothing can be made clear
 reset();const keep=popup;popup={left:0,right:1280,top:0,bottom:720};
 $e("c-cpu").fire("click");t(S.slid===false&&V.x===0&&V.y===0&&V.w===1000,"no room anywhere: the board is left alone");
 reset();popup={left:478,right:878,top:148,bottom:700};
 // several parts in a row: each one ends clear of the pop-up (or was never covered)
 {let allClear=true,slid=0;PARTS.forEach(p=>{reset();$e("c-"+p.id).fire("click");const R=partScreenRect(p.id);if(overlap(R,{l:popup.left-8+1,r:popup.right+8-1,t:popup.top-8+1,b:popup.bottom+8-1})){const fits=slideNeeded(Object.assign({},R,{l:R.l,r:R.r}),{l:26,r:898,t:138,b:495.5},pop(),8);if(fits)allClear=false;}if(S.slid)slid++;});
  t(allClear&&slid>0,"every part that can be cleared ends clear of the pop-up ("+slid+" of "+PARTS.length+" needed a slide)");}
 // opened from the checklist and from the memory map: they go through openPart
 reset();{const c=CHECKS.find(x=>x.part==="cpu")||CHECKS.find(x=>x.part==="clk");$e("chk-title-"+c.id).fire("click");
  t(S.open&&S.sel===c.part&&!overlap(partScreenRect(c.part),pop()),"a checklist title opens the part clear of the pop-up ("+c.part+")");}
 reset();{const m=MAP.find(x=>x.id==="romh");$e("map-"+MAP.indexOf(m)).onclick();t(S.open&&S.sel===m.id&&!overlap(partScreenRect(m.id),pop()),"a Memory map block opens the part clear of the pop-up");}
 // from inside the pop-up: a Joined to jump
 reset();$e("leg-cpu-0-6").fire("click");
 gotoJoin("U601","4");
 {const R=partScreenRect("clk");t(S.sel==="clk"&&!overlap(R,pop()),"a Joined to jump leaves the target part clear of the pop-up (view width "+V.w.toFixed(0)+")");}
 // the underside view is upside down: still clear
 reset();setUnder(true);$e("c-cpu").fire("click");
 t(!overlap(partScreenRect("cpu"),pop())&&V.w===1000,"underside: the processor is also clear of the pop-up");
 setUnder(false);reset();
 // phone layout: the pop-up is a bottom sheet across the window
 global.__wide=false;popup={left:0,right:390,top:506,bottom:844};global.innerWidth=390;global.innerHeight=844;
 bd.getBoundingClientRect=()=>({left:10,top:287,width:370,height:151.7,right:380,bottom:438.7});
 reset();$e("c-cpu").fire("click");t(!overlap(partScreenRect("cpu"),pop())&&V.w===1000,"phone: a part under the bottom sheet slides clear (or was never covered)");
 // phone, board right under the top of the sheet: nothing can slide clear, so the page is moved to put the board above the sheet
 {popup={left:0,right:390,top:430,bottom:844};bd.getBoundingClientRect=()=>({left:10,top:400,width:370,height:151.7,right:380,bottom:551.7});
  const calls=[];global.scrollBy=(x,y)=>{calls.push([x,y]);const dy=y;const o=bd.getBoundingClientRect;bd.getBoundingClientRect=()=>{const r=o();return {left:r.left,top:r.top-dy,width:r.width,height:r.height,right:r.right,bottom:r.bottom-dy};};};
  reset();$e("c-cpu").fire("click");
  t(calls.length===1&&calls[0][1]===392,"phone, no room above the sheet: the page is moved once so the board starts 8px from the top ("+JSON.stringify(calls)+")");
  const R2=partScreenRect("cpu");t(!overlap(R2,pop()),"and then the processor is clear of the sheet");
  delete global.scrollBy;}
 global.__wide=true;global.innerWidth=1280;global.innerHeight=720;reset();}

// ---- 4. Test TV and Scope as two tabs
{const rc=fs_html.slice(fs_html.indexOf('<div class="rightcol">'),fs_html.indexOf('<div class="lower">'));
 t(/role="tablist"/.test(rc)&&/id="tab-tv"[^>]*role|role="tab" id="tab-tv"/.test(rc)&&/role="tab" id="tab-scope"/.test(rc),"the right column has a tablist with a Test TV tab and a Scope tab");
 t(/id="tab-tv" aria-selected="true" aria-controls="tvcard" tabindex="0"/.test(rc)&&/id="tab-scope" aria-selected="false" aria-controls="scopecard" tabindex="-1"/.test(rc),"tabs carry aria-selected, aria-controls and a roving tabindex");
 t(/id="tvcard" role="tabpanel" aria-labelledby="tab-tv"/.test(rc)&&/id="scopecard" role="tabpanel" aria-labelledby="tab-scope" hidden/.test(rc),"both panels are tabpanels named by their tab; the Scope starts hidden");
 t((rc.match(/class="card/g)||[]).length===1&&rc.indexOf('id="rightcard"')>=0,"the TV and the Scope are now one card");
 t(rc.indexOf('id="tv"')>rc.indexOf('id="tvcard"')&&rc.indexOf('id="tv"')<rc.indexOf('id="scopecard"'),"the TV canvas is inside the TV panel");}
{const det=$e("scopecard").find(e=>e.tag==="details");
 t(det.length===1&&det[0].find(e=>e.tag==="summary")[0].textContent==="About these shapes"&&det[0].find(e=>e.id==="scope-honesty").length===1,"the long note about the shapes is folded into a closed <details> named 'About these shapes'");
 t(det[0].attrs.open===undefined&&det[0].find(e=>e.tag==="p"&&/Pick a leg on the board, or in a pinout/.test(e.textContent)).length===1,"the long help sentence is inside it too, and it starts closed");
 t($e("scopecard").find(e=>e.id==="scope-help")[0].textContent.length<70,"the line above the scope is one short sentence");}
const TV=$e("tvcard"), SCP=$e("scopecard"), TT=$e("tab-tv"), TS=$e("tab-scope");
t(S.tab==="tv"&&TV.hidden===false&&SCP.hidden===true&&TT.attrs["aria-selected"]==="true"&&TS.attrs["aria-selected"]==="false","first load: the TV tab shows");
// a leg picked while the TV shows: marker on the Scope tab
SC.A=null;SC.seen=null;
$e("leg-cpu-0-6").fire("click");
t(SC.A&&$e("scopemark").hidden===false&&TS.attrs["aria-label"]==="Scope, a signal is waiting","picking a leg while the TV tab shows sets channel A and marks the Scope tab ('Scope \u2022', with an aria-label)");
t(S.tab==="tv"&&SCP.hidden===true,"the marker does not switch tabs by itself");
TS.fire("click");
t(S.tab==="scope"&&SCP.hidden===false&&TV.hidden===true&&TS.attrs["aria-selected"]==="true"&&TT.attrs["aria-selected"]==="false"&&TS.attrs.tabindex==="0"&&TT.attrs.tabindex==="-1","clicking the Scope tab shows only the Scope");
t($e("scopemark").hidden===true&&TS.attrs["aria-label"]==="Scope","opening the Scope clears the marker");
t(JSON.parse(JSON.stringify(store))["ti99-right-tab"]==="scope","the choice is stored (ti99-right-tab)");
// with the Scope showing, a new channel A does not mark
SC.A=null;SC.seen=null;$e("leg-cpu-0-7").fire("click");t($e("scopemark").hidden===true,"no marker while the Scope tab is already showing");
// arrow keys
{const e=TS.fire("keydown",{key:"ArrowRight"});t(S.tab==="tv"&&e.prevented===true&&TT.focused===true,"Right arrow on the last tab wraps to the first, activates it and moves focus");
 TT.fire("keydown",{key:"ArrowLeft"});t(S.tab==="scope"&&TS.focused===true,"Left arrow goes back");
 TS.fire("keydown",{key:"Home"});t(S.tab==="tv","Home goes to the first tab");TT.fire("keydown",{key:"End"});t(S.tab==="scope","End goes to the last tab");
 TS.fire("keydown",{key:"a"});t(S.tab==="scope","other keys do nothing");}
// the emulator and the scope behave
{__draw.length=0;SC.stamp="";SC.dirty=true;SC.idle=true;setRightTab("tv");scopeFrame();t(__draw.length===0,"Scope tab hidden: scopeFrame draws nothing");
 setRightTab("scope");scopeFrame();t(__draw.length>0,"Scope tab shown: it draws again at once");}
{const tk=fs_html.slice(fs_html.indexOf("function tick(ts){"),fs_html.indexOf("function setPower"));
 t(!/hidden|\.S\.tab|S\.tab/.test(tk)&&/ti\.run\(/.test(tk)&&/ctx\.putImageData/.test(tk)&&/updateAudio\(\)/.test(tk),"the emulator loop never looks at which tab is shown: it still runs, draws the TV canvas and updates the sound");}
// remembered: a reload opens on the saved tab, and a bad value falls back to the TV
{const keep=store["ti99-right-tab"];store["ti99-right-tab"]="scope";wireTabs();t(S.tab==="scope"&&SCP.hidden===false,"a saved 'scope' is restored");
 store["ti99-right-tab"]="nonsense";wireTabs();t(S.tab==="tv"&&TV.hidden===false,"a saved bad value falls back to the TV tab");
 const sv=global.localStorage.setItem;global.localStorage.setItem=()=>{throw new Error("blocked");};let ok=true;try{setRightTab("scope");}catch(e){ok=false;}global.localStorage.setItem=sv;t(ok,"blocked storage does not break the tabs");
 setRightTab("tv");}

// ---- 5. the checklist, one line each
// Ian's built-in board results are put aside here so this section tests what a result made in this browser does from a blank start (they have their own tests in dom_test.js).
Object.keys(BOARD_RESULTS).forEach(k=>delete BOARD_RESULTS[k]);buildChecklist();
{const ids=CHECKS.map(c=>c.id);
 t(ids.length===23&&ids.every(id=>$e("chk-"+id)&&$e("chk-title-"+id)&&$e("chk-more-"+id)&&$e("chk-body-"+id)&&$e("chk-state-"+id)),"all 23 items have their line parts: title, Details toggle, folded body and result");
 t(ids.every(id=>$e("chk-body-"+id).hidden===true&&$e("chk-more-"+id).attrs["aria-expanded"]==="false"&&$e("chk-more-"+id).attrs["aria-controls"]==="chk-body-"+id),"first load: every item is folded, and each Details button says so with aria-expanded and aria-controls");
 t(ids.every(id=>$e("chk-state-"+id).textContent==="Not checked"),"every line shows its result: Not checked");
 t(ids.every(id=>{const row=$e("chk-"+id), body=$e("chk-body-"+id);return body.find(e=>e.tag==="dl").length===1&&body.find(e=>e.tag==="input"&&e.type==="radio").length===3&&body.find(e=>e.tag==="input"&&e.type==="text").length===1&&row.find(e=>e.className==="chk-head")[0].find(e=>e.tag==="input"||e.tag==="dl").length===0;}),"Why / How / Expect, the three choices and the note box are inside the folded part, not in the line");
 const head=id=>$e("chk-"+id).find(e=>e.className==="chk-head")[0];
 t(head("clk-12v").find(e=>e.className==="chk-tag").length===1&&head("clk-12v").find(e=>e.className==="chk-meta")[0].textContent.indexOf("Clock driver")===0,"the line carries the tag and the part");
 $e("chk-more-clk-12v").fire("click");
 t($e("chk-body-clk-12v").hidden===false&&$e("chk-more-clk-12v").attrs["aria-expanded"]==="true"&&$e("chk-clk-12v").classList.contains("open")&&$e("chk-body-clk-outputs").hidden===true,"Details opens that item only");
 $e("chk-more-clk-12v").fire("click");t($e("chk-body-clk-12v").hidden===true&&$e("chk-more-clk-12v").attrs["aria-expanded"]==="false","Details again folds it");
 head("clk-12v").fire("click");t($e("chk-body-clk-12v").hidden===false,"clicking the line opens it");
 head("clk-12v").fire("click");t($e("chk-body-clk-12v").hidden===true,"clicking the line again folds it");
 {S.open=false;S.pos=null;const before=$e("chk-body-clk-12v").hidden;$e("chk-title-clk-12v").fire("click");
  t(S.open===true&&S.sel===CHECKS.find(c=>c.id==="clk-12v").part&&$e("chk-body-clk-12v").hidden===before,"the title button still opens the part on the board, and leaves the item folded");closePanel();}
 {const r=$e("chk-clk-12v-ok");r.checked=true;r.fire("change");
  t($e("chk-state-clk-12v").textContent==="Confirmed"&&$e("chk-clk-12v").classList.contains("ok")&&$e("chk-body-clk-12v").hidden===true,"setting a result (here by its radio) shows 'Confirmed' on the line; a folded item stays folded");
  t(JSON.parse(store["ti99-board-checks"])["clk-12v"].s==="ok","the result is saved under the same key as before");
  const d=$e("chk-clk-12v-diff");d.checked=true;d.fire("change");t($e("chk-state-clk-12v").textContent==="Different"&&$e("chk-state-clk-12v").className.indexOf("diff")>0,"Different shows on the line");}
 $e("chk-more-clk-12v").fire("click");t($e("chk-clk-12v").classList.contains("diff")&&$e("chk-clk-12v").classList.contains("open"),"the row keeps its result colour while open");
 {const n=$e("chk-clk-12v-note");n.value="measured 11.6 V";n.fire("input");t(JSON.parse(store["ti99-board-checks"])["clk-12v"].n==="measured 11.6 V","a note typed in the opened item is saved");}
 $e("chk-copy").fire("click"); {const o=$e("chk-out");t(o.hidden===false&&o.value.indexOf("clk-12v | Different | measured 11.6 V")>=0&&o.value.indexOf("ram-selects | Not checked")>=0,"Copy my results lists every item, folded or not");}
 store["ti99-board-checks"]=JSON.stringify({"ram-selects":{s:"ok",n:"kept"},"pwr-order":{s:"diff",n:""},"wiring-list":{s:"none",n:"only a note"}});}
`;
function run(label,code){
  try{ eval(SRC+"\n;"+code); }
  catch(e){console.log("FAIL EXCEPTION in "+label,e.stack.split("\n").slice(0,6).join("\n"));bad++;}
}
const T="const t=__t;";
run("layout",T+main);
const reload=String.raw`
const $e=id=>document.getElementById(id);
t($e("chk-progress").textContent==="19 of 23 checked","reload: saved results load as before (two from this browser, plus the nineteen built-in board results, ram-selects being in both) -> "+$e("chk-progress").textContent);
t($e("chk-state-ram-selects").textContent==="Confirmed"&&$e("chk-state-pwr-order").textContent==="Different"&&$e("chk-state-wiring-list").textContent==="Not checked","reload: each line shows its saved result");
t($e("chk-ram-selects-ok").checked===true&&$e("chk-pwr-order-diff").checked===true&&$e("chk-ram-selects-note").value==="kept"&&$e("chk-wiring-list-note").value==="only a note","reload: choices and notes are in their boxes");
t(CHECKS.every(c=>$e("chk-body-"+c.id).hidden===true),"reload: items with results are still one line each until opened");
`;
run("layout reload",T+reload);
console.log(bad?"layout test: "+bad+" failure(s)":"layout test: all good");process.exit(bad?1:0);
