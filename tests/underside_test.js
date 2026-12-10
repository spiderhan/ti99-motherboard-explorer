// Tests the Underside view: the mirror maths, every leg's mirrored place, clicks, text not mirrored, switching back. Based on the legs test's fake DOM.
// PLANT_MISTAKE=1 node tests/underside_test.js flips the wrong way on purpose to show the test notices (see the guide).
// (header of the legs test, kept for the fake DOM) Tests the pin-level board: legs in their true places, colours, picking, the trace, zoom and the pop-up. Uses a small fake DOM (events bubble, like the real one).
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
global.requestAnimationFrame=()=>{};const store={};global.localStorage={getItem:k=>(k in store?store[k]:null),setItem(k,v){store[k]=String(v);}};
Object.defineProperty(global,"navigator",{value:{clipboard:{writeText:()=>Promise.resolve()}},configurable:true,writable:true});global.matchMedia=()=>({matches:false});
require(__dirname+'/../pins.js');
global.TI99=require(__dirname+'/../core.js');
require(__dirname+'/../nets.js');
global.fs_html=fs.readFileSync(__dirname+'/../index.html','utf8');
let SRC=fs.readFileSync(__dirname+'/.page-script.js','utf8');
if(process.env.PLANT_MISTAKE){const a='"translate(0 410) scale(1 -1)"';if(!SRC.includes(a))throw new Error('plant: anchor not found');SRC=SRC.replace(a,'"translate(1000 0) scale(-1 1)"');console.log('PLANTED MISTAKE: the underside flips left-right instead of top-bottom');}
let bad=0;global.__t=(c,m)=>{if(!c){bad++;console.log("FAIL",m);}else console.log("ok  ",m);};

const main=String.raw`
// ---- a small 2D transform reader: translate, scale, rotate, matrix, as [a,b,c,d,e,f] (SVG order: x' = a x + c y + e, y' = b x + d y + f)
const mul=(m,n)=>[m[0]*n[0]+m[2]*n[1],m[1]*n[0]+m[3]*n[1],m[0]*n[2]+m[2]*n[3],m[1]*n[2]+m[3]*n[3],m[0]*n[4]+m[2]*n[5]+m[4],m[1]*n[4]+m[3]*n[5]+m[5]];
function parseT(s){
  let m=[1,0,0,1,0,0];
  (String(s||"").match(/(translate|scale|rotate|matrix)\s*\(([^)]*)\)/g)||[]).forEach(f=>{
    const nm=f.slice(0,f.indexOf("(")), a=f.slice(f.indexOf("(")+1,-1).trim().split(/[\s,]+/).map(Number);
    let n;
    if(nm==="translate")n=[1,0,0,1,a[0],a[1]||0];
    else if(nm==="scale")n=[a[0],0,0,a[1]==null?a[0]:a[1],0,0];
    else if(nm==="matrix")n=a;
    else{const r=a[0]*Math.PI/180,c=Math.cos(r),s2=Math.sin(r);n=[c,s2,-s2,c,0,0];if(a.length>=3)n=mul(mul([1,0,0,1,a[1],a[2]],n),[1,0,0,1,-a[1],-a[2]]);}
    m=mul(m,n);          // later items are applied first, so they sit on the right
  });
  return m;
}
const ap=(m,x,y)=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
const flipEl=()=>document.getElementById("flip"), flipM=()=>parseT(flipEl().attrs.transform);
const board=document.getElementById("board");
const near=(a,b)=>Math.abs(a-b)<1e-9;
const snap=()=>({flip:flipEl().attrs.transform,href:document.getElementById("boardphoto").attrs.href,cls:board.className.split(" ").sort().join(" "),ok:S.photoOk,note:document.getElementById("undernote").hidden,noteText:document.getElementById("undernote").textContent,
  turned:TURNED.map(r=>r.el.attrs.transform+"|"+r.el.attrs["text-anchor"]).join(";"),legs:LEGS.map(r=>r.x+","+r.y).join(";"),pressed:document.getElementById("sidetop").attrs["aria-pressed"]+document.getElementById("sideunder").attrs["aria-pressed"]});

// ---- the page starts in the top view
t(S.under===false&&flipEl().attrs.transform==="translate(0 0)"&&!board.classList.contains("under")&&document.getElementById("boardphoto").attrs.href==="board-top.jpg","start: Top side, flip group not turned, top photo");
t(/id="sidetop" aria-pressed="true"/.test(fs_html)&&/id="sideunder" aria-pressed="false"/.test(fs_html)&&/<p class="note" id="undernote" hidden>/.test(fs_html),"start (markup): the Top side button is pressed, the Underside one is not, the note is hidden");
setUnder(false);   // the fake page does not read the markup, so settle the buttons and note the way the page does when it is asked for the top side
t(document.getElementById("sidetop").attrs["aria-pressed"]==="true"&&document.getElementById("sideunder").attrs["aria-pressed"]==="false"&&document.getElementById("undernote").hidden===true,"Top side: its button is pressed, the note is hidden");
t(/id="sidetop"[^>]*>Top side<\/button>/.test(fs_html)&&/id="sideunder"[^>]*>Underside<\/button>/.test(fs_html)&&fs_html.indexOf('id="photobtn"')<fs_html.indexOf('id="sidetop"'),"the Top side and Underside buttons sit next to Board photo");
const top0=snap();

// ---- mirror maths
const ys=[0,1,17.25,205,300.5,409,410,-3.3];
t(ys.every(y=>near(mirrorY(mirrorY(y)),y)),"mirror: y -> 410 - y and back gives the same y (top -> under -> top)");
setUnder(true);
const FM=flipM();
t(FM[0]===1&&FM[3]===-1&&FM[1]===0&&FM[2]===0&&near(FM[5],410)&&near(FM[4],0),"the flip is up-and-down only: x stays, y -> 410 - y -> "+FM.join(" "));
t(ys.every(y=>near(ap(FM,123.4,y)[1],mirrorY(y))&&near(ap(FM,123.4,y)[0],123.4)),"the group's transform and mirrorY agree");
const inv=m=>{const d=m[0]*m[3]-m[1]*m[2];return [m[3]/d,-m[1]/d,-m[2]/d,m[0]/d,(m[2]*m[5]-m[3]*m[4])/d,(m[1]*m[4]-m[0]*m[5])/d];};
t(LEGS.every(r=>{const u=ap(FM,r.x,r.y),b=ap(inv(FM),u[0],u[1]);return near(b[0],r.x)&&near(b[1],r.y);}),"every leg: top -> under -> top comes back to the same place ("+LEGS.length+" legs)");
// every leg's underside place is the mirror of its top place, and the legs themselves have not moved
t(LEGS.every(r=>{const u=ap(FM,r.x,r.y);return near(u[0],r.x)&&near(u[1],410-r.y);}),"every leg's underside position is its top position mirrored top-to-bottom");
const spec=allLegSpecs();
t(spec.length===LEGS.length&&LEGS.every((r,i)=>near(r.x,spec[i].x)&&near(r.y,spec[i].y)),"the legs' own positions (legPos) are untouched by the underside view");
t(LEGS.every(r=>{const g=document.getElementById("leg-"+r.part+"-"+r.rect+"-"+r.pin),h=g.find(e=>e.className==="hit")[0];return near(+h.attrs.x+3.2,r.x)&&near(+h.attrs.y+3.2,r.y);}),"each leg's hit square is still drawn at the leg's own place (the group turns, not the leg)");
t(S.under===true&&board.classList.contains("under")&&document.getElementById("boardphoto").attrs.href==="board-bottom.jpg"&&document.getElementById("sideunder").attrs["aria-pressed"]==="true","Underside: class on, underside photo, button pressed");
t(document.getElementById("undernote").hidden===false&&/^Seen from below:/.test(document.getElementById("undernote").textContent)&&/Probe the solder pads here\./.test(document.getElementById("undernote").textContent)&&/foil shield/.test(document.getElementById("undernote").textContent)&&/lines up/.test(document.getElementById("undernote").textContent),"the Underside note is shown with the how-it-lines-up and foil words");

// ---- clicking: the same leg is picked in both views
// A leg is hit when the click point, taken back through the flip, is inside its hit square. Pick a spread of legs and click each in both views.
const sample=LEGS.filter((r,i)=>i%17===0);
let sameOk=true,msg="";
function hitAt(M,vx,vy){const b=ap(inv(M),vx,vy);return LEGS.filter(r=>Math.abs(b[0]-r.x)<=3.2&&Math.abs(b[1]-r.y)<=3.2);}
function pickViaClick(r){S.chosen=false;S.pin=null;S.sel="cpu";S.rect=0;S.pinPart=null;document.getElementById("leg-"+r.part+"-"+r.rect+"-"+r.pin).fire("click");return [S.sel,S.rect,S.pin];}
const underRes=sample.map(r=>{const v=ap(FM,r.x,r.y),h=hitAt(FM,v[0],v[1]);return {key:r.key,hit:h.map(x=>x.key),pick:pickViaClick(r)};});
setUnder(false);
const topRes=sample.map(r=>{const v=ap(flipM(),r.x,r.y),h=hitAt(flipM(),v[0],v[1]);return {key:r.key,hit:h.map(x=>x.key),pick:pickViaClick(r)};});
sample.forEach((r,i)=>{const u=underRes[i],tp=topRes[i];
  if(!(u.hit.length===1&&u.hit[0]===r.key))sameOk=false,msg+=" underside hit "+u.hit+" for "+r.key+";";
  if(!(tp.hit.length===1&&tp.hit[0]===r.key))sameOk=false,msg+=" top hit "+tp.hit+" for "+r.key+";";
  if(u.pick.join()!==tp.pick.join()||u.pick[0]!==r.part||u.pick[1]!==r.rect||u.pick[2]!==r.pin)sameOk=false,msg+=" picked "+u.pick+" vs "+tp.pick+" for "+r.key+";";});
t(sameOk,"clicking a leg's own place in the Underside view picks the same chip and pin as in the Top view ("+sample.length+" legs across every chip)"+msg);
// a click on the spot where the TOP view would have the leg lands on a different pin (or none) in the underside: the views really differ
setUnder(true);
{const r=LEGS.find(l=>l.part==="cpu"&&l.pin===1), h=hitAt(flipM(),r.x,r.y);
 t(!(h.length===1&&h[0].key===r.key),"in the Underside view the top-view spot of CPU pin 1 is no longer CPU pin 1");}
// everything keeps working in the underside: pick, readout, Live colours, scope channel B, wires, trace
S.chosen=false;document.getElementById("leg-cpu-0-29").fire("click");
t(S.pin===29&&S.sel==="cpu"&&/pin 29 DBIN/.test(document.getElementById("pinreadout").textContent),"Underside: picking CPU pin 29 shows its readout -> "+document.getElementById("pinreadout").textContent.slice(0,50));
t(document.getElementById("trace").children.length>0&&document.getElementById("flip").children.indexOf(document.getElementById("trace"))>=0,"Underside: the trace lines are drawn, inside the flipped group");
document.getElementById("leg-cpu-0-6").fire("click");document.getElementById("scope-send-b").fire("click");
t(SC.B&&/pin 6/.test(document.getElementById("scope-chan-b").textContent+""),"Underside: Send to channel B works -> "+document.getElementById("scope-chan-b").textContent);
document.getElementById("legmode-live").fire("click");
t(S.legmode==="live"&&document.getElementById("leg-cpu-0-26").className.indexOf("s-gnd")>=0,"Underside: Live colours still work");
document.getElementById("legmode-type").fire("click");
S.nets.add(Object.keys(NETS)[0]);render();
t(document.getElementById("wires").children.length>0&&document.getElementById("flip").children.indexOf(document.getElementById("wires"))>=0,"Underside: wires still draw, inside the flipped group");
S.nets.clear();render();

// ---- zoom, pan and Zoom to chip in view units
setUnder(false);fitBoard();setView(100,40,200);   // a part of the board in the top view
const h0=viewH(), y0=V.y;
setUnder(true);
t(near(V.x,100)&&near(V.w,200)&&near(V.y,410-y0-h0),"switching sides keeps the same part of the board on screen (the view box is mirrored) -> y "+y0+" -> "+V.y);
setUnder(false);
t(near(V.y,y0)&&near(V.x,100)&&near(V.w,200),"and switching back returns the view box exactly");
setUnder(true);fitBoard();S.sel="cpu";S.chosen=true;zoomToPart("cpu");
{const c=mid("cpu"),vb=svg.attrs.viewBox.split(" ").map(Number);
 t(c[0]>vb[0]&&c[0]<vb[0]+vb[2]&&mirrorY(c[1])>vb[1]&&mirrorY(c[1])<vb[1]+vb[3],"Zoom to chip in the Underside: the processor's mirrored middle is inside the view box -> "+vb.map(v=>Math.round(v)).join(" "));
 const w=vb[2];
 let legsIn=0;(PARTLEGS.cpu||[]).forEach(r=>{const y=mirrorY(r.y);if(r.x>=vb[0]&&r.x<=vb[0]+w&&y>=vb[1]&&y<=vb[1]+vb[3])legsIn++;});
 t(legsIn===64,"Zoom to chip in the Underside: all 64 processor legs are inside the view box ("+legsIn+")");
}
showOnBoard(900,380);{const vb=svg.attrs.viewBox.split(" ").map(Number);t(mirrorY(380)>=vb[1]&&mirrorY(380)<=vb[1]+vb[3],"showOnBoard (used by the Joined-to buttons) brings the mirrored spot into view");}
fitBoard();
// zoom about a point and arrow keys: the view stays inside the board's rectangle
zoomAt(2,500,205);zoomCentre(1.5);t(V.y>=-VB.margin&&V.y<=VB.h,"zoom and pan stay inside the board in the Underside");
fitBoard();

// ---- text is not mirrored
// Every text in the flipped group must read the right way round. Plain texts are turned back by a CSS rule (about their own middle); texts that carry
// their own turn are swapped for a matrix in script. Both are checked: the CSS exists, and for each turned text, flip-then-text equals the top-view text.
t(/svg#board\.under text:not\(\[transform\]\)\{transform-box:fill-box;transform-origin:center;transform:scaleY\(-1\)\}/.test(fs_html),"CSS turns plain texts back by scaleY(-1) about their middle in the Underside view");
{const css=parseT("scaleY(-1)".replace("scaleY(-1)","scale(1 -1)")), comp=mul(flipM(),css);
 t(near(comp[0],1)&&near(comp[3],1)&&near(comp[1],0)&&near(comp[2],0),"a plain text: flip then the CSS turn-back is a plain shift, so it is neither mirrored nor upside down (det "+(comp[0]*comp[3]-comp[1]*comp[2])+")");}
const texts=flipEl().find(e=>e.tag==="text");
const withT=texts.filter(e=>e.attrs.transform);
t(TURNED.length>0&&withT.length===TURNED.length&&withT.every(e=>TURNED.some(r=>r.el===e)),"every text that carries its own turn ("+TURNED.length+": chip labels on end, connector labels, side-on pin names) is registered for the Underside swap");
t(TURNED.every(r=>{const u=mul(FM,parseT(r.el.attrs.transform)),tp=parseT(r.top);return [0,1,2,3].every(i=>near(u[i],tp[i]));}),"each turned text: flip then its Underside turn has the same turn and size as in the Top view (not mirrored)");
t(TURNED.every(r=>{const u=mul(FM,parseT(r.el.attrs.transform));return near(u[0]*u[3]-u[1]*u[2],1);}),"each turned text keeps a determinant of +1 (a mirror would be -1)");
{const pn=TURNED.filter(r=>r.aTop==="start"||r.aTop==="end");
 t(pn.length>0&&pn.every(r=>r.aUnder===(r.aTop==="start"?"end":"start")&&r.el.attrs["text-anchor"]===r.aUnder),"side-on pin names swap start and end so they still run from the leg into the chip ("+pn.length+" of them)");
 // the mirrored text should occupy the mirrored box: the far end of the name, in view units, is on the mirror image of where it was
 const r=pn[0],len=20;
 const topEnd=ap(parseT(r.top),(r.aTop==="start"?len:-len),0), uEnd=ap(mul(FM,parseT(r.under)),(r.aUnder==="start"?len:-len),0);
 t(near(uEnd[0],topEnd[0])&&near(uEnd[1],410-topEnd[1]),"a side-on pin name's far end lands on the mirror image of its top-view spot");}

// ---- back to the top view: everything restored exactly
setUnder(false);
const top1=snap();
{const d=Object.keys(top0).filter(k=>top0[k]!==top1[k]);if(d.length)console.log("  differs:",d.map(k=>k+": "+String(top0[k]).slice(0,80)+" vs "+String(top1[k]).slice(0,80)).join(" | "));}
t(JSON.stringify(top0)===JSON.stringify(top1),"toggling back restores the Top view exactly (flip, photo, class, texts, buttons, note, leg places)");
t(S.under===false&&!board.classList.contains("under")&&flipEl().attrs.transform==="translate(0 0)"&&document.getElementById("undernote").hidden===true,"the Top view has no underside class, no turn and no note");
setUnder(true);setUnder(true);setUnder(false);setUnder(false);
t(JSON.stringify(snap())===JSON.stringify(top0),"asking for the same side twice does nothing odd");
// the underside photo missing falls back without touching the top photo
setUnder(true);document.getElementById("boardphoto").fire("error");
t(S.badPhoto.bottom===true&&S.badPhoto.top===false&&S.photoOk===false&&document.getElementById("photonote").textContent==="Board photo not available","a missing underside photo is reported for the underside only");
setUnder(false);
t(S.photoOk===true&&document.getElementById("photonote").textContent==="","and the top photo is still fine");
S.badPhoto.bottom=false;
// the numbers quoted on the page match the saved fit
{const J=JSON.parse(fs.readFileSync(__dirname+"/../tools/board-bottom-homography.json","utf8")).fit_error_units;
 t(Math.abs(J.held_out.median-UNDERFIT.median)<=0.15&&Math.abs(J.held_out.p90-UNDERFIT.p90)<=0.15&&J.held_out.n===UNDERFIT.heldOut&&J.legs_total===UNDERFIT.total,"the fit numbers in the page ("+UNDERFIT.median+" / "+UNDERFIT.p90+") match tools/board-bottom-homography.json ("+J.held_out.median+" / "+J.held_out.p90+")");
 t(fs.existsSync(__dirname+"/../board-bottom.jpg")&&fs.existsSync(__dirname+"/../photos/underside-1.png"),"board-bottom.jpg and photos/underside-1.png exist");}
// no ROM files ever copied in
t(!fs.readdirSync(__dirname+"/..").some(f=>/\.(rom|bin|zip)$/i.test(f)),"no ROM or zip files in the project folder");
`;
function run(label,code,setup){
  try{ if(setup)setup(); if(byId.board)byId.board.children=[]; if(byId.scopecard)byId.scopecard.children=[]; eval(SRC+"\n;"+code); }
  catch(e){console.log("FAIL EXCEPTION in "+label,e.stack.split("\n").slice(0,6).join("\n"));bad++;}
}
const T="const t=__t;";
run("underside",T+main);
console.log(bad?"underside test: "+bad+" failure(s)":"underside test: all good");process.exit(bad?1:0);
