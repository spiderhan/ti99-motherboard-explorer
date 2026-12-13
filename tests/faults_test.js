// Tests the Find a fault guide: faults.js (every result named, every pin a drawn leg), the strip, the buttons, the rings on the legs, Back, Carry on anyway, Start again, Close, the saved progress, Copy my results, Escape, the Underside view, and (in a real browser at 1280x720) that the strip and the whole board fit with no page scroll. Same small fake DOM as layout_test.js.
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


// Clipboard spy: what the page asked to copy, and whether the copy should be refused
global.__copied=[];global.__refuse=false;
global.navigator.clipboard.writeText=txt=>{global.__copied.push(txt);return global.__refuse?Promise.reject(new Error("no")):Promise.resolve();};
const FD=require(__dirname+'/../faults.js');   // also sets window.FAULTS; it is removed again for the "no faults.js" run
delete global.FAULTS;

// ---- A. the page without faults.js: the button is hidden and nothing breaks
const noFaults=String.raw`
const $e=id=>document.getElementById(id);
t(FGD===null&&$e("menu-fault").hidden===true&&$e("faultstrip").hidden===true,"no faults.js: the Find a fault button and the strip stay hidden");
t(FG.g===null&&FG.on===false,"no faults.js: no marks layer, guide off");
faultRestore();t(FG.on===false,"no faults.js: restoring does nothing");
`;

// ---- B. the page with faults.js
const main=String.raw`
const $e=id=>document.getElementById(id);
const steps=FAULTS.steps, results=FAULTS.results;
const txt=id=>$e(id).textContent;
const btnIds=()=>$e("fg-btns").find(e=>e.tag==="button").map(b=>b.id);
const btnTxt=()=>$e("fg-btns").find(e=>e.tag==="button").map(b=>b.textContent);
const inView=p=>{const y=vy(p.y);return p.x>=V.x-0.01&&p.x<=V.x+V.w+0.01&&y>=V.y-0.01&&y<=V.y+viewH()+0.01;};

// ---- 1. the data
t(FGD===FAULTS&&steps.length===15&&Object.keys(results).length>=15,"faults.js loads: "+steps.length+" steps, "+Object.keys(results).length+" results");
t(new Set(steps.map(s=>s.id)).size===steps.length,"step ids are all different");
t(steps.every(s=>s.title&&s.do&&s.good&&["meter","scope","look"].indexOf(s.tool)>=0),"every step has a title, an instruction, a good reading and a tool (meter, scope or look)");
t(steps.every(s=>!s.ifBad||results[s.ifBad])&&steps.every(s=>!s.ifYes||results[s.ifYes])&&steps.every(s=>!s.ifGood||results[s.ifGood]),"every ifBad, ifYes and ifGood names a result");
t(steps.every(s=>s.ask==="yesno"?!!s.ifYes:!!s.ifBad),"every reading step has an ifBad and every yes/no step an ifYes");
t(steps[steps.length-1].ifGood&&results[steps[steps.length-1].ifGood],"the last step has an ifGood result");
t(Object.keys(results).every(k=>results[k].t&&results[k].why&&Array.isArray(results[k].sus)),"every result has a title, a reason and a list of suspects");

// ---- 2. every pin to probe is a drawn leg; every suspect is a drawn part
{let all=true,n=0,bads=[];
 steps.forEach(s=>(s.where||[]).forEach(w=>{n++;const ts=targetsOf([w.ref]);const ok=ts.length>0&&ts.every(x=>padPos(x.id,x.ri,w.pin)&&LEGIDX[x.id]&&LEGIDX[x.id][x.ri]&&LEGIDX[x.id][x.ri][w.pin]);if(!ok){all=false;bads.push(s.id+" "+w.ref+" pin "+w.pin);}}));
 t(all&&n>=20,"every where ref and pin ("+n+") is a leg drawn on the board "+bads.join(", "));}
{const miss=[];Object.keys(results).forEach(k=>results[k].sus.forEach(r=>{if(!(REFPARTS[r]||[]).length)miss.push(k+":"+r);}));
 t(miss.length===0,"every suspect ref is a drawn part"+(miss.length?" (not drawn: "+miss.join(", ")+")":""));}
t(fgTargets([{ref:"U999",pin:3},{ref:"U600",pin:99}]).length===0&&fgParts(["U999","Z1"]).length===0,"a ref that is not drawn, or a pin the chip does not have, is skipped without an error");
{const u=fgTargets([{ref:"U102",pin:14}]);t(u.length===1&&u[0].id==="v0"&&!u[0].amb,"U102 is now one measured chip (RD7, part v0), not all eight ("+u.length+")");
 const w=fgTargets([{ref:"U109",pin:14}]);t(w.length===1&&w[0].id==="v7"&&!w[0].amb,"U109 is the RD0 chip, part v7");
 const c=fgTargets([{ref:"U600",pin:2}]);t(c.length===1&&c[0].id==="cpu"&&!c[0].amb,"U600 pin 2 is one leg on the processor");}

// ---- 3. the markup
{const h=fs_html, bm=h.slice(h.indexOf('id="menubar"'),h.indexOf('id="menu-wires"'));
 t(/<script src="faults\.js"><\/script>/.test(h)&&h.indexOf('faults.js"')>h.indexOf('guides.js"')&&h.indexOf('faults.js"')<h.indexOf('<script>'),"faults.js is loaded beside the other script tags");
 t(bm.indexOf('id="menu-walk"')>0&&bm.indexOf('id="menu-fault"')>bm.indexOf('id="panel-walk"'),"the Find a fault button is in the menu row, next to Walkthroughs");
 t(h.indexOf('id="faultstrip"')>h.indexOf('id="walkstrip"')&&h.indexOf('id="faultstrip"')<h.indexOf('id="boardarea"')&&/id="faultstrip"[^>]*hidden/.test(h),"the strip is above the board, hidden to start with");
 t(!/innerHTML/.test(h),"no innerHTML anywhere in the page");}
t($e("menu-fault").hidden===false&&$e("faultstrip").hidden===true&&FG.on===false,"first load: the button shows, the strip is hidden");

// ---- 4. the intro
global.__scrolled=[];
$e("menu-walk").fire("click");t($e("panel-walk").hidden===false,"a menu is open");
$e("scen-0").onclick();t(S.scen===0,"a walkthrough is running");
$e("menu-wires").fire("click");
$e("menu-fault").fire("click");
t(S.scen==null&&$e("walkstrip").hidden===true&&$e("panel-wires").hidden===true,"Find a fault closes the walkthrough and any open menu");
t(FG.on&&$e("faultstrip").hidden===false&&FG.at==="intro","the strip shows the intro");
t(txt("fg-box").indexOf(FAULTS.intro.t)>=0&&FAULTS.intro.setup.every(l=>txt("fg-box").indexOf(l)>=0)&&txt("fg-box").indexOf(FAULTS.intro.src)>=0,"the intro shows the text, every setup line and the source");
t(btnTxt().join("|")==="Start|Close"&&$e("fg-start").focused===true,"the intro has Start and Close, and focus is on Start");
t(S.open===false&&FG.g.children.length===0,"nothing is ringed on the intro");

// ---- 5. each step
$e("fg-start").onclick();
t(FG.at==="s:"+steps[0].id&&txt("fg-box").indexOf("Step 1 of "+steps.length)===0&&txt("fg-box").indexOf("Look")>0&&txt("fg-box").indexOf(steps[0].title)>0,"Start shows step 1 of "+steps.length+" with the Look badge");
t(btnTxt().join("|")==="Yes|No|Back|Close"&&$e("fg-yes").focused===true,"a yes/no step has Yes, No, Back and Close; focus is on Yes");
// walk every step with Good, checking what each shows
{let okAll=true,why=[];
 // step 1 answer No goes to step 2
 $e("fg-no").onclick();
 for(let i=1;i<steps.length;i++){
   const s=steps[i], b=txt("fg-box");
   const head="Step "+(i+1)+" of "+steps.length;
   const good=b.indexOf(head)===0&&b.indexOf({meter:"Meter",scope:"Scope",look:"Look"}[s.tool])>0&&b.indexOf(s.title)>0&&b.indexOf(s.do)>0&&b.indexOf("Good reading: "+s.good)>0&&(!s.ukNote||(b.indexOf(s.ukNote)>0&&$e("fg-box").find(e=>e.tag==="i"&&e.textContent==="?").length===1))&&(s.ukNote||$e("fg-box").find(e=>e.tag==="i").length===0);
   const btns=btnTxt().join("|")==="Good|Bad|Back|Close"&&$e("fg-good").focused===true;
   const tg=fgTargets(s.where), rings=FG.g.find(e=>e.attrs["data-leg"]);
   const marked=tg.length>0&&rings.length===tg.length&&tg.every(x=>rings.some(r=>r.attrs["data-leg"]===x.key)&&(x.pin>0));
   const legs=tg.every(x=>LEGIDX[x.id][x.ri][x.pin]&&LEGIDX[x.id][x.ri][x.pin].g.id==="leg-"+x.id+"-"+x.ri+"-"+x.pin);
   const seen=tg.every(inView);
   const circles=rings.every(r=>r.find(e=>e.tag==="circle").length===2);
   if(!(good&&btns&&marked&&legs&&seen&&circles&&S.open===false)){okAll=false;why.push(s.id+" "+[good,btns,marked,legs,seen,circles].join(","));}
   if(i<steps.length-1)$e("fg-good").onclick();
 }
 t(okAll,"steps 2 to "+steps.length+": counter, badge, title, instruction, good reading, ? note, Good/Bad buttons, focus, rings on the legs, legs in view, pop-up shut "+why.join(" ; "));}
t(__scrolled.length===0,"moving through the steps never scrolls the page");
// the last step: Good goes to ifGood, no step after it
$e("fg-good").onclick();
t(FG.at==="r:"+steps[steps.length-1].ifGood&&txt("fg-box").indexOf(results[steps[steps.length-1].ifGood].t)>0,"Good on the last step goes to its ifGood result");
t(btnTxt().join("|")==="Back|Start again|Close|Copy my results"&&$e("fg-back").focused===true&&FG.g.children.length===0,"with no step after it there is no Carry on anyway; focus is on Back; nothing is ringed");
{const lit=PARTS.filter(p=>$e("c-"+p.id).classList.contains("live")).map(p=>p.id);
 t(lit.join()===fgParts(results[FG.at.slice(2)].sus).join()&&lit.length===1,"the result lights its suspect part ("+lit+")");}
$e("fg-back").onclick();
t(FG.at==="s:"+steps[steps.length-1].id&&FG.ans[steps[steps.length-1].id]===undefined&&FG.ans[steps[steps.length-2].id]==="Good","Back from a result returns to the step, which is asked again");
$e("fg-bad").onclick();
t(FG.at==="r:"+steps[steps.length-1].ifBad,"Bad on the last step goes to its ifBad result");

// ---- 6. results, Carry on anyway, Back, Start again, Close
$e("fg-again").onclick();
t(FG.at==="intro"&&Object.keys(FG.ans).length===0&&FG.path.length===0,"Start again goes back to the intro and forgets the answers");
$e("fg-start").onclick();$e("fg-yes").onclick();
t(FG.at==="r:"+steps[0].ifYes&&txt("fg-box").indexOf(results.starts.t)>0&&$e("fg-carry")&&$e("fg-carry").focused===true,"Yes goes to ifYes (the console starts), with Carry on anyway first");
$e("fg-carry").onclick();t(FG.at==="s:"+steps[1].id,"Carry on anyway goes to the step after the one that failed");
$e("fg-back").onclick();t(FG.at==="r:"+steps[0].ifYes,"Back returns to the result");
$e("fg-back").onclick();t(FG.at==="s:"+steps[0].id&&$e("fg-yes").focused===true,"Back again returns to step 1");
$e("fg-no").onclick();$e("fg-good").onclick();$e("fg-good").onclick();
t(FG.at==="s:m5"&&txt("fg-box").indexOf("Step 4 of")===0,"Good three times from step 1 reaches step 4 (-5 V at the processor)");
$e("fg-bad").onclick();
{const r=results[steps[3].ifBad];
 t(FG.at==="r:"+steps[3].ifBad&&txt("fg-box").indexOf(r.t)>0&&txt("fg-box").indexOf(r.why)>0&&txt("fg-box").indexOf(r.src)>0,"Bad goes to the result named by ifBad: its title, why and source show");
 t(btnTxt().join("|")==="Carry on anyway|Back|Start again|Close|Copy my results"&&$e("fg-carry").focused===true,"a result has Carry on anyway, Back, Start again, Close and Copy my results; focus is on the first");
 t(PARTS.filter(p=>$e("c-"+p.id).classList.contains("live")).map(p=>p.id).join()==="pwr"&&S.open===false,"the suspect (J1, the power socket) lights up and the pop-up stays shut");
 t(FG.g.children.length===0,"no leg rings on a result");}
t(FG.on&&JSON.parse(store["ti99-faultguide"]).at==="r:r_m5"&&JSON.parse(store["ti99-faultguide"]).ans.m5==="Bad","progress is saved (screen and answers) under ti99-faultguide");

// ---- 7. Copy my results
$e("fg-copy").onclick();
{const c=global.__copied[global.__copied.length-1]||"";
 t(c.indexOf("Step 4 -5 V at the processor: Bad")>=0&&c.indexOf("Step 2 +5 V at the processor: Good")>=0&&c.indexOf("Step 1 Is the title screen on the TV?: No")>=0&&c.indexOf("Result: "+results.r_m5.t)>=0,"Copy my results puts plain lines such as 'Step 4 -5 V at the processor: Bad' on the clipboard");}
global.__refuse=true;$e("fg-copy").onclick();
setTimeout(()=>{},0);

// ---- 8. it survives a reload (the second run, below, checks the restored page)
global.__stateBefore=JSON.stringify({at:FG.at,ans:FG.ans,path:FG.path,from:FG.from});
`;

const afterReload=String.raw`
const $e=id=>document.getElementById(id);
const txt=id=>$e(id).textContent;
t(FG.on&&$e("faultstrip").hidden===false&&JSON.stringify({at:FG.at,ans:FG.ans,path:FG.path,from:FG.from})===global.__stateBefore,"reload: the guide is back on the same result with the same answers");
t(txt("fg-box").indexOf(FAULTS.results.r_m5.t)>0&&$e("fg-carry").focused===true,"reload: the result shows again");
$e("fg-back").onclick();t(FG.at==="s:m5"&&FG.ans.m5===undefined&&FG.ans.p12==="Good","reload: Back works and goes to step 4");
$e("fg-good").onclick();$e("fg-good").onclick();
t(txt("fg-box").indexOf("Step 6 of")===0&&FG.g.children.length===1,"reload: moving on works; the leg is ringed on step 6");
// the saved step comes back too
global.__stateBefore=JSON.stringify({at:FG.at,ans:FG.ans,path:FG.path,from:FG.from});
`;
const afterReload2=String.raw`
const $e=id=>document.getElementById(id);
t(FG.on&&FG.at==="s:xtal"&&JSON.stringify({at:FG.at,ans:FG.ans,path:FG.path,from:FG.from})===global.__stateBefore,"reload on a step: the same step and answers");
{const tg=fgTargets(FAULTS.steps[5].where);t(FG.g.children.length===tg.length&&tg.every(x=>{const y=vy(x.y);return x.x>=V.x&&x.x<=V.x+V.w&&y>=V.y&&y<=V.y+viewH();}),"reload on a step: the leg is ringed and in view");}
// Escape closes the guide; a menu or the pop-up takes it first
$e("menu-key").fire("click");document.fire("keydown",{key:"Escape"});
t(FG.on===true&&$e("panel-key").hidden===true,"Escape with a menu open closes the menu only");
S.open=true;applyPanel();document.fire("keydown",{key:"Escape"});
t(FG.on===true&&S.open===false,"Escape with the chip pop-up open closes the pop-up only");
document.fire("keydown",{key:"Escape"});
t(FG.on===false&&$e("faultstrip").hidden===true&&FG.g.children.length===0&&$e("menu-fault").focused===true,"Escape closes the guide: strip gone, rings gone, focus back on the button");
t(store["ti99-faultguide"]===undefined,"closing forgets the saved progress");
document.fire("keydown",{key:"Escape"});t(FG.on===false,"Escape with no guide does nothing");
// Close button
$e("menu-fault").fire("click");$e("fg-close").onclick();t(FG.on===false&&$e("faultstrip").hidden===true,"the Close button closes the intro");
$e("menu-fault").fire("click");t(FG.at==="intro"&&FG.on,"starting again begins at the intro");
// a walkthrough closes the guide
$e("scen-1").onclick();t(FG.on===false&&S.scen===1&&$e("faultstrip").hidden===true,"starting a walkthrough closes the guide");$e("stop").onclick();
// the view is put back on Close
fitBoard();$e("menu-fault").fire("click");$e("fg-start").onclick();$e("fg-no").onclick();$e("fg-good").onclick();
t(V.w<1000,"zoomed in on a step ("+V.w.toFixed(0)+" wide)");
$e("fg-close").onclick();t(V.w===1000&&V.x===0,"Close puts the view back as it was");
// the underside: rings live in the flipped group and stay in view
setUnder(true);$e("menu-fault").fire("click");$e("fg-start").onclick();$e("fg-no").onclick();
{let all=true,n=0;
 FAULTS.steps.forEach((s,i)=>{if(i<1)return;
   const tg=fgTargets(s.where), rings=FG.g.find(e=>e.attrs["data-leg"]);
   const ok=FG.g.parent===flip&&rings.length===tg.length&&tg.every(x=>{const y=mirrorY(x.y);n++;return x.x>=V.x&&x.x<=V.x+V.w&&y>=V.y&&y<=V.y+viewH();});
   if(!ok){all=false;console.log("underside problem at",s.id);}
   if(i<FAULTS.steps.length-1)$e("fg-good").onclick();});
 t(all&&n>20,"Underside view: on every step all "+n+" rings are in the flipped group and inside the view");}
setUnder(false);fgClose(false);
// bad saved data is ignored
store["ti99-faultguide"]="{not json";faultRestore();t(FG.on===false,"saved text that is not JSON is ignored");
store["ti99-faultguide"]=JSON.stringify({at:"s:nothere",path:[],ans:{}});faultRestore();t(FG.on===false,"a saved step that does not exist is ignored");
store["ti99-faultguide"]=JSON.stringify({at:"s:reset",path:["intro","x:y",42],ans:{reset:"Good",bogus:"Bad",xtal:"Maybe"},from:"nothere"});faultRestore();
t(FG.on&&FG.at==="s:reset"&&JSON.stringify(FG.path)==='["intro"]'&&JSON.stringify(FG.ans)==='{"reset":"Good"}'&&FG.from===null,"a half-bad saved record is cleaned: only known screens and answers are kept");
fgClose(false);
`;

function run(label,code){
  Object.keys(byId).forEach(k=>{byId[k].handlers={};});Object.keys(docH).forEach(k=>delete docH[k]);   // each run loads the page afresh: forget the listeners of the run before
  try{ eval(SRC+"\n;"+code); }
  catch(e){console.log("FAIL EXCEPTION in "+label,e.stack.split("\n").slice(0,6).join("\n"));bad++;}
}
const T="const t=__t;";
run("no faults.js",T+noFaults);
global.FAULTS=FD;
run("faults",T+main);
run("faults after reload",T+afterReload);
run("faults after second reload",T+afterReload2);

// ---- C. a real browser at 1280x720: the strip and the whole board fit with no page scrolling, and the rings sit on the legs
(async()=>{
  let chromium;
  try{chromium=require('playwright').chromium;}catch(e){console.log("skip the real-browser part: playwright is not installed here (the checks above still count)");console.log(bad?"faults test: "+bad+" failure(s)":"faults test: all good");process.exit(bad?1:0);}
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
    const errs=[];page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
    await page.goto('file://'+require('path').join(__dirname,'..','index.html'));
    await page.waitForTimeout(500);
    const probe=()=>page.evaluate(()=>{
      const r=id=>{const q=document.getElementById(id).getBoundingClientRect();return {t:q.top,b:q.bottom,l:q.left,r:q.right,h:q.height};};
      const bd=r('board'), st=r('faultstrip');
      const rings=[...document.querySelectorAll('#faultmarks .fg-ring')].map(c=>{const q=c.getBoundingClientRect();return {cx:(q.left+q.right)/2,cy:(q.top+q.bottom)/2,w:q.width};});
      const inside=rings.every(q=>q.cx>=bd.l&&q.cx<=bd.r&&q.cy>=bd.t&&q.cy<=bd.b);
      const bst=document.getElementById('faultstrip').hidden;
      return {bd,st,rings:rings.length,inside,hidden:bst,sy:window.scrollY,sx:window.scrollX,open:!document.getElementById('infopanel').hidden,ae:document.activeElement&&document.activeElement.id};
    });
    const NS=15;let worst=0,okAll=true,bad2=[];
    for(const under of [false,true]){
      if(under){await page.click('#sideunder');}
      await page.click('#menu-fault');
      let p=await probe();
      const rec=(label,p,needRings)=>{worst=Math.max(worst,p.st.h);if(!(p.sy===0&&p.sx===0&&p.bd.b<=720&&p.bd.t>=p.st.b-0.5&&!p.hidden&&!p.open&&(!needRings||(p.rings>0&&p.inside)))){okAll=false;bad2.push((under?"under ":"")+label+" "+JSON.stringify(p));}};
      rec('intro',p,false);
      await page.click('#fg-start');
      for(let i=0;i<NS;i++){
        p=await probe();rec('step '+(i+1),p,i>0);
        if(i===0)await page.click('#fg-no');
        else if(i<NS-1)await page.click('#fg-good');
        else await page.click('#fg-bad');
      }
      p=await probe();rec('result',p,false);
      await page.click('#fg-copy');
      await page.click('#fg-close');
      p=await probe();if(!p.hidden){okAll=false;bad2.push('close');}
    }
    __t(okAll,"1280x720, top and underside: on the intro, all 15 steps and a result the strip sits above the board, the whole board is on screen (bottom at most 720), the page never scrolls, the pop-up stays shut, every ring is inside the board "+bad2.slice(0,2).join(" | "));
    __t(worst<=135,"the strip is never taller than 135 px at 1280x720 (tallest: "+Math.round(worst)+" px)");
    // a reload returns to the same step
    await page.click('#menu-fault');await page.click('#fg-start');await page.click('#fg-no');await page.click('#fg-good');await page.click('#fg-good');
    const before=await page.evaluate(()=>document.getElementById('fg-box').textContent);
    await page.reload();await page.waitForTimeout(500);
    const after=await page.evaluate(()=>document.getElementById('fg-box').textContent);
    __t(before.indexOf('Step 4 of 15')===0&&after===before,"a real reload returns to the same step (Step 4 of 15)");
    // keyboard: Escape closes it
    await page.keyboard.press('Escape');
    __t(await page.evaluate(()=>document.getElementById('faultstrip').hidden&&document.activeElement.id==='menu-fault'),"Escape closes the guide in the browser, focus back on the button");
    __t(errs.length===0,"no console errors in the browser"+(errs.length?": "+errs[0]:""));
  }catch(e){console.log("FAIL browser test threw",e.stack.split("\n").slice(0,5).join("\n"));bad++;}
  await browser.close();
  console.log(bad?"faults test: "+bad+" failure(s)":"faults test: all good");process.exit(bad?1:0);
})();
