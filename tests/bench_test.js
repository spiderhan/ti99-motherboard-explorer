// Tests bench mode: the Bench button and the B key, Escape and Exit, the body class and scroll lock, the floating toolbar, the readout, the text size and the pop-up place kept for bench mode. Uses the same small fake DOM as layout_test.js.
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

const main=String.raw`
const $e=id=>document.getElementById(id), body=document.body, html=document.documentElement;
const key=(k,extra)=>document.fire("keydown",Object.assign({key:k,target:body},extra||{}));
const html_=fs_html;

// ---- 1. markup and the start state
t(/<button id="benchbtn"[^>]*>Bench<\/button>/.test(html_),"there is a Bench button");
t(html_.indexOf('id="benchbtn"')>html_.indexOf('id="zoombar"')&&html_.indexOf('id="benchbtn"')<html_.indexOf('id="menubar"'),"the Bench button sits at the end of the everyday controls, before the menus");
t(!body.classList.contains("bench")&&BENCH.on===false,"the page starts in the normal layout (bench mode is never remembered)");
t(["benchbar","benchzoomout","benchzoomin","benchfit","benchlive","benchflip","benchsmaller","benchbigger","benchexit","benchzoom","benchtext"].every(id=>$e(id)&&$e(id).id===id),"the floating toolbar has all its buttons");
t($e("benchbar").parent===$e("boardarea"),"the floating toolbar is built inside the board area");
t(!/innerHTML/.test(SRC.slice(SRC.indexOf("Bench mode ----------"),SRC.indexOf("Render the parts that change on a click"))),"the bench code never uses innerHTML");

// ---- 2. the button enters, Exit leaves
$e("benchbtn").fire("click");
t(BENCH.on&&body.classList.contains("bench"),"the Bench button turns bench mode on and sets the class on <body>");
t(body.style.overflow==="hidden"&&html.style.overflow==="hidden","the page behind cannot scroll (overflow hidden on html and body)");
t($e("benchbtn").attrs["aria-pressed"]==="true","the Bench button says it is on");
t($e("pinreadout").id==="pinreadout"&&/#pinreadout\{position:fixed;[^}]*bottom:10px/.test(html_.replace(/body\.bench /g,""))&&/body\.bench #pinreadout\{position:fixed/.test(html_),"the readout keeps its id and the bench CSS puts it along the bottom");
t(/body\.bench #boardarea\{position:fixed;left:0;top:0;right:0;bottom:0;z-index:50/.test(html_),"the bench CSS makes the board area fill the window");
t(/body\.bench \.walkstrip\{position:fixed/.test(html_)&&$e("walkstrip").id==="walkstrip"&&$e("faultstrip").id==="faultstrip","the walkthrough and fault strips keep their ids and are placed on screen in bench mode");
t(/body\.bench\{--bt:1\}/.test(html_)&&body.style["--bt"]==="1","the text scale variable is set while bench mode is on");
$e("benchexit").fire("click");
t(!BENCH.on&&!body.classList.contains("bench"),"Exit leaves bench mode and clears the class");
t(body.style.overflow===""&&html.style.overflow==="","the scroll lock is put back exactly");
t($e("benchbtn").attrs["aria-pressed"]==="false"&&body.style["--bt"]===undefined,"the button and the text variable are back to normal");

// the old values are restored, not just cleared
body.style.overflow="scroll";html.style.overflow="auto";
$e("benchbtn").fire("click");$e("benchexit").fire("click");
t(body.style.overflow==="scroll"&&html.style.overflow==="auto","earlier overflow settings come back as they were");
body.style.overflow="";html.style.overflow="";

// ---- 3. the B key
{const e=key("b");t(BENCH.on&&body.classList.contains("bench")&&e.prevented===true,"B enters bench mode");}
key("B");t(!BENCH.on,"B again (capital) leaves it");
key("b",{ctrlKey:true});key("b",{metaKey:true});key("b",{altKey:true});t(!BENCH.on,"B with Ctrl, Command or Alt does nothing");
key("b",{repeat:true});t(!BENCH.on,"a held-down B does not flicker");
key("b",{target:Object.assign(new El("input"),{tagName:"INPUT"})});t(!BENCH.on,"B typed into an input box does nothing");
key("b",{target:Object.assign(new El("textarea"),{tagName:"TEXTAREA"})});t(!BENCH.on,"B typed into a text area does nothing");
key("b",{target:Object.assign(new El("select"),{tagName:"SELECT"})});t(!BENCH.on,"B on a drop-down does nothing");
key("b",{target:Object.assign(new El("div"),{isContentEditable:true})});t(!BENCH.on,"B in an editable box does nothing");
key("b",{target:$e("tvbox")});t(!BENCH.on,"B with the TV box focused does nothing (it types into the emulated computer)");
{const inner=new El("canvas");$e("tvbox").appendChild(inner);key("b",{target:inner});t(!BENCH.on,"B from inside the TV box does nothing either");}
{const ev=key("b",{target:$e("tvbox")});t(ev.prevented!==true,"the TV box keeps the B key for itself (not stopped)");}

// ---- 4. Escape
key("b");
key("Escape");t(!BENCH.on&&!body.classList.contains("bench"),"Escape leaves bench mode");
key("Escape");t(!BENCH.on,"Escape in the normal page does nothing new");
key("b");key("Escape",{target:$e("tvbox")});t(BENCH.on,"Escape with the TV box focused is left for the TV");
// a menu takes the first Escape
MENUS[0].btn.fire("click");t(menuIsOpen(MENUS[0]),"a menu opens (before bench mode is looked at)");
key("Escape");t(BENCH.on&&!menuIsOpen(MENUS[0]),"with a menu open, the first Escape closes the menu and stays in bench mode");
key("Escape");t(!BENCH.on,"the next Escape leaves bench mode");
// entering closes any open menu
MENUS[0].btn.fire("click");key("b");t(BENCH.on&&!MENUS.some(menuIsOpen),"entering bench mode closes open menus");
// the pop-up takes the first Escape
S.sel="cpu";S.chosen=true;S.open=true;applyPanel();
key("Escape");t(S.open===false&&BENCH.on,"with the pop-up open, the first Escape closes the pop-up only");
key("Escape");t(!BENCH.on,"the second Escape leaves bench mode");
// the Find a fault guide and the Place parts panel
if(typeof FG!=="undefined"){key("b");FG.on=true;key("Escape");t(BENCH.on,"an Escape the Find a fault guide wants does not leave bench mode");FG.on=false;key("Escape");t(!BENCH.on,"then Escape leaves");}
S.open=false;applyPanel();

// ---- 5. the floating toolbar calls the same things as the normal controls
{
  key("b");
  const z0=V.w;$e("benchzoomin").fire("click");const z1=V.w;
  t(z1<z0,"+ zooms in (the view gets narrower) -> "+z0+" to "+z1);
  $e("benchzoomout").fire("click");t(Math.abs(V.w-z0)<1e-6,"- zooms out again, about the centre");
  const cx=V.x+V.w/2;$e("benchzoomin").fire("click");t(Math.abs(V.x+V.w/2-cx)<1e-6,"zoom keeps the centre of the view");
  $e("benchfit").fire("click");t(V.w===VB.w&&V.x===0&&V.y===0,"Fit shows the whole board");
  zoomAt(3,300,150);const zr=$e("zoomread").textContent;t($e("benchzoom").textContent===zr&&zr!=="1x","the floating zoom readout follows the normal one -> "+zr);
  fitBoard();
}
// ---- 6. Live stays in sync both ways
{
  t($e("benchlive").attrs["aria-pressed"]==="false","Live starts off");
  $e("benchlive").fire("click");t(S.legmode==="live"&&$e("benchlive").attrs["aria-pressed"]==="true"&&$e("legmode-live").attrs["aria-pressed"]==="true","the bench Live button turns live colours on, and the normal Live button agrees");
  $e("benchlive").fire("click");t(S.legmode==="type"&&$e("benchlive").attrs["aria-pressed"]==="false"&&$e("legmode-type").attrs["aria-pressed"]==="true","pressed again it goes back to signal type");
  $e("legmode-live").fire("click");t($e("benchlive").attrs["aria-pressed"]==="true","turning Live on with the normal button updates the bench one");
  $e("legmode-type").fire("click");t($e("benchlive").attrs["aria-pressed"]==="false","turning it off with the normal button updates the bench one");
}
// ---- 7. detail levels
{
  fitBoard();zoomAt(1/1,0,0);setView(0,0,1000/1.6);
  t(svg.classList.contains("z2")&&!svg.classList.contains("z3"),"in bench mode pin numbers show from 1.5x");
  setView(0,0,1000/3.2);t(svg.classList.contains("z3"),"in bench mode pin names show from 3x");
  setView(0,0,1000/1.2);t(svg.classList.contains("z1"),"below 1.5x there are neither");
  fitBoard();
}
// ---- 8. the text size
{
  const K="ti99.benchText";
  t(BENCH.scale===1&&$e("benchtext").textContent==="100%","text size starts at 100%");
  t($e("benchsmaller").attrs["aria-disabled"]==="true","A- is marked unavailable at the smallest size");
  $e("benchbigger").fire("click");t(BENCH.scale===1.25&&$e("benchtext").textContent==="125%"&&store[K]==="1.25"&&body.style["--bt"]==="1.25","A+ goes to 125% and remembers it");
  $e("benchbigger").fire("click");$e("benchbigger").fire("click");t(BENCH.scale===1.75&&store[K]==="1.75","A+ again goes up to 175%");
  $e("benchbigger").fire("click");t(BENCH.scale===1.75&&$e("benchbigger").attrs["aria-disabled"]==="true","there is a limit: no more than 175%");
  $e("benchsmaller").fire("click");t(BENCH.scale===1.5&&store[K]==="1.5","A- steps back down and remembers");
  $e("benchsmaller").fire("click");$e("benchsmaller").fire("click");$e("benchsmaller").fire("click");t(BENCH.scale===1&&$e("benchsmaller").attrs["aria-disabled"]==="true","and stops at 100%");
  $e("benchbigger").fire("click");
  key("Escape");t(!BENCH.on&&body.style["--bt"]===undefined,"leaving clears the text variable from the page");
  // a saved size is read back; rubbish is ignored
  store[K]="1.5";t(benchLoadScale()===1.5,"a saved size is read back");
  store[K]="7";t(benchLoadScale()===1,"a saved size that is not one of the steps is ignored");
  store[K]="x";t(benchLoadScale()===1,"a saved size that is not a number is ignored");
  delete store[K];t(benchLoadScale()===1,"nothing saved means 100%");
  BENCH.scale=1;
  t(/ti99\.benchText/.test(html_),"the key name is ti99.benchText");
}
// ---- 9. a separate remembered place for the pop-up
{
  const N="ti99.popupPos", B="ti99.popupPosBench";
  delete store[N];delete store[B];S.pos=null;
  S.sel="cpu";S.chosen=true;S.open=true;applyPanel();
  S.pos={left:100,top:60};savePopupPos();
  t(JSON.parse(store[N]).left===100&&store[B]===undefined,"normal page: the place is saved under ti99.popupPos");
  key("b");
  t(S.pos===null||S.pos.left!==100,"entering bench mode drops the normal place from memory");
  S.pos={left:300,top:80};savePopupPos();
  t(JSON.parse(store[B]).left===300&&JSON.parse(store[N]).left===100,"bench mode: the place is saved under ti99.popupPosBench and the normal one is untouched");
  key("Escape");   // closes the pop-up
  t(S.open===false&&BENCH.on,"first Escape closes the pop-up");
  key("Escape");t(!BENCH.on,"second Escape leaves");
  S.pos=null;t(loadPopupPos().left===100,"back in the normal page the old place is read again");
  key("b");S.pos=null;t(loadPopupPos().left===300,"in bench mode the bench place is read");
  S.pos=null;savePopupPos();t(store[B]===undefined&&store[N]!==undefined,"putting the place back to default in bench mode forgets only the bench place");
  key("Escape");
}
// ---- 10. the board maths copes with a window of another shape
{
  key("b");
  const sv=$e("board");sv.getBoundingClientRect=()=>({left:0,top:0,width:1920,height:1080});
  fitBoard();const q=boardRect();
  t(Math.abs(q.width-1920)<1e-6&&Math.abs(q.height-1920*0.41)<1e-6&&Math.abs(q.top-(1080-q.height)/2)<1e-6,"letterbox: the board is 1920 wide, centred with space above and below -> "+JSON.stringify(q));
  sv.getBoundingClientRect=()=>({left:0,top:0,width:390,height:844});
  const q2=boardRect();t(Math.abs(q2.width-390)<1e-6&&Math.abs(q2.height-390*0.41)<1e-6,"a tall narrow window fits the board across the width");
  sv.getBoundingClientRect=()=>({left:0,top:0,width:1000,height:410});
  key("Escape");sv.getBoundingClientRect=()=>({left:0,top:0,width:1000,height:410});
  const q3=boardRect();t(q3.left===0&&q3.top===0&&q3.width===1000&&q3.height===410,"in the normal page boardRect is just the svg's own box");
}
// ---- 11. double-click on a chip zooms to it, only in bench mode
{
  const g=$e("c-cpu");
  fitBoard();g.fire("dblclick");t(V.w===VB.w,"a double-click does nothing in the normal page");
  key("b");g.fire("dblclick");t(V.w<VB.w,"in bench mode a double-click zooms to the chip -> view width "+Math.round(V.w));
  key("Escape");
}
// ---- 11b. Flip (underside) in bench mode: the button and the F key
{
  setUnder(false);
  t($e("benchflip")&&$e("benchflip").parent===$e("benchbar")&&$e("benchflip").textContent==="Flip"&&/F key/.test($e("benchflip").title||$e("benchflip").attrs.title||""),"the bench toolbar has a Flip button with a title that mentions the F key");
  t(html_.indexOf("benchlive")>0&&SRC.indexOf('btn("benchflip"')>SRC.indexOf('btn("benchlive"')&&SRC.indexOf('btn("benchflip"')<SRC.indexOf('btn("benchsmaller"'),"Flip sits next to Live");
  t($e("benchflip").attrs["aria-pressed"]==="false","Flip starts off");
  key("b");S.sel="cpu";S.chosen=true;zoomToPart("cpu");S.open=true;applyPanel();
  const v0=[V.x,V.y,V.w];const same=()=>V.x===v0[0]&&V.y===v0[1]&&V.w===v0[2];
  $e("benchflip").fire("click");
  t(S.under===true&&$e("benchflip").attrs["aria-pressed"]==="true"&&$e("sideunder").attrs["aria-pressed"]==="true"&&$e("sidetop").attrs["aria-pressed"]==="false","the Flip button shows the underside and the normal buttons agree");
  t(same(),"flipping in bench mode keeps the same zoom and spot (V unchanged)");
  t(BENCH.on&&body.classList.contains("bench")&&S.open===true,"bench layout and the pop-up are still there after flipping");
  $e("benchflip").fire("click");
  t(S.under===false&&$e("benchflip").attrs["aria-pressed"]==="false"&&$e("sidetop").attrs["aria-pressed"]==="true"&&same()&&S.open===true,"flipping back: top side, button off, same view, pop-up still open");
  const e=key("f");
  t(S.under===true&&e.prevented===true&&$e("benchflip").attrs["aria-pressed"]==="true"&&same()&&S.open===true,"F in bench mode flips to the underside, view unchanged");
  key("F");t(S.under===false&&$e("benchflip").attrs["aria-pressed"]==="false"&&same(),"F (capital) flips back");
  // the normal side buttons keep the bench button in step
  $e("sideunder").fire("click");t($e("benchflip").attrs["aria-pressed"]==="true","the normal Underside button updates the bench Flip button");
  $e("sidetop").fire("click");t($e("benchflip").attrs["aria-pressed"]==="false","the normal Top side button updates it back");
  // same guards as B
  key("f",{ctrlKey:true});key("f",{metaKey:true});key("f",{altKey:true});key("f",{repeat:true});t(S.under===false,"F with Ctrl, Command or Alt, or held down, does nothing");
  key("f",{target:Object.assign(new El("input"),{tagName:"INPUT"})});key("f",{target:Object.assign(new El("textarea"),{tagName:"TEXTAREA"})});key("f",{target:Object.assign(new El("select"),{tagName:"SELECT"})});t(S.under===false,"F typed into an input, text area or drop-down does nothing");
  key("f",{target:$e("tvbox")});t(S.under===false,"F with the TV box focused does nothing");
  S.open=false;applyPanel();
  key("Escape");
  // and in the normal page
  fitBoard();const v1=[V.x,V.y,V.w];key("f");
  t(!BENCH.on&&S.under===true&&V.x===v1[0]&&V.y===v1[1]&&V.w===v1[2]&&$e("sideunder").attrs["aria-pressed"]==="true","F also flips in the normal page, view unchanged");
  key("f");t(S.under===false,"and flips back");
}
// ---- 12. the page is not left broken
{
  t(!BENCH.on&&html.style.overflow===""&&body.style.overflow===""&&BENCH.inert.length===0,"everything is back to normal at the end");
  t(!/requestFullscreen/.test(SRC),"bench mode never asks the browser for full screen (it stopped the mouse wheel in testing; F11 does it instead)");
}
`;
function run(label,code){
  try{ eval(SRC+"\n;"+code); }
  catch(e){console.log("FAIL EXCEPTION in "+label,e.stack.split("\n").slice(0,6).join("\n"));bad++;}
}
run("bench","const t=__t;const store_=null;"+main.replace("const $e=","const store=globalThis.__store;const $e="));
console.log(bad?"bench test: "+bad+" failure(s)":"bench test: all good");process.exit(bad?1:0);
