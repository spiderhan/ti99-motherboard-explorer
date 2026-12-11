// Tests the Place parts helper: the guide data (guides.js), the fit numbers against tools/fit-sams-photo.js, the panel, placing by a click, Undo, Copy and Paste, the markers, the photo loader, and the page without guides.js. Same small fake DOM as xcheck_test.js.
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
global.requestAnimationFrame=()=>{};const store={};global.localStorage={getItem:k=>(k in store?store[k]:null),setItem(k,v){store[k]=String(v);},removeItem(k){delete store[k];}};
Object.defineProperty(global,"navigator",{value:{clipboard:{writeText:()=>Promise.resolve()}},configurable:true,writable:true});global.matchMedia=()=>({matches:false});
require(__dirname+'/../pins.js');
global.TI99=require(__dirname+'/../core.js');
require(__dirname+'/../nets.js');require(__dirname+'/../crosscheck.js');require(__dirname+'/../sams.js');require(__dirname+'/../guides.js');
global.fs_html=fs.readFileSync(__dirname+'/../index.html','utf8');
const SRC=fs.readFileSync(__dirname+'/.page-script.js','utf8');
let bad=0;global.__t=(c,m)=>{if(!c){bad++;console.log("FAIL",m);}else console.log("ok  ",m);};

const cp=require('child_process'),path=require('path');
const root=path.join(__dirname,'..');
const GDATA=require(path.join(root,'guides.js')), NETS=require(path.join(root,'nets.js'));
const edge=/const BOARD_EDGE="([^"]+)"/.exec(global.fs_html)[1].trim().split(/\s+/).map(s=>s.split(',').map(Number));
const inPoly=p=>{let c=false;for(let i=0,j=edge.length-1;i<edge.length;j=i++){const a=edge[i],b=edge[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])c=!c;}return c;};
const inBox=p=>p[0]>=0&&p[0]<=1000&&p[1]>=0&&p[1]<=410;

// ---- the data itself
{
  const g=GDATA.g, q=GDATA.q, refs=Object.keys(g).concat(Object.keys(q));
  __t(!!GDATA&&global.SAMSGUIDE===GDATA&&!!GDATA.fit&&Object.keys(g).length>100,"guides.js loads and sets window.SAMSGUIDE ("+Object.keys(g).length+" lines, "+Object.keys(q).length+" transistors)");
  __t(refs.every(r=>NETS.parts[r]),"every ref is a part in nets.js");
  __t(Object.keys(g).every(r=>inBox(g[r].a)&&inBox(g[r].b)&&inPoly([(g[r].a[0]+g[r].b[0])/2,(g[r].a[1]+g[r].b[1])/2])),"each guide line lies inside the board box, and its middle is on the board");
  __t(Object.keys(g).every(r=>g[r].len>5&&Math.abs(Math.hypot(g[r].b[0]-g[r].a[0],g[r].b[1]-g[r].a[1])-g[r].len)<0.3),"each guide has a real length and says the right one");
  __t(Object.keys(q).length===10&&Object.keys(q).every(r=>["B","C","E"].every(l=>q[r][l]&&q[r][l].u.length>=1&&q[r][l].u.every(inBox))),"ten transistors, each with legs B, C and E as points on the board");
  __t(!Object.keys(g).some(r=>/^U\d/.test(r)),"no chip has a guide");
  __t(JSON.stringify(JSON.parse(fs.readFileSync(path.join(root,'docs','sams','guides.json'),'utf8')))===JSON.stringify(GDATA),"docs/sams/guides.json and guides.js hold the same data");
  const tmp=path.join(__dirname,'.fit.json');
  const r=cp.spawnSync(process.execPath,[path.join(root,'tools','fit-sams-photo.js'),'--json',tmp],{encoding:'utf8'});
  const T=JSON.parse(fs.readFileSync(tmp,'utf8'));fs.unlinkSync(tmp);
  const r1=v=>Math.round(v*10)/10;
  __t(r.status===0&&GDATA.fit.median===r1(T.median)&&GDATA.fit.worst===r1(T.worst)&&GDATA.fit.n===T.n,"the fit numbers in guides.js match the tool: median "+GDATA.fit.median+", worst "+GDATA.fit.worst+", "+GDATA.fit.n+" chips");
  __t(T.pairs.every(p=>GDATA.fit.perChip[p.ref]===r1(p.err))&&Object.keys(GDATA.fit.perChip).length===T.pairs.length,"every per-chip residual matches the tool");
  __t(GDATA.fit.H.every((row,i)=>row.every((v,j)=>Math.abs(v-T.H[i][j])<=Math.abs(T.H[i][j])*1e-8+1e-12)),"the fitted matrix matches the tool");
  __t(GDATA.fit.median<=5&&GDATA.fit.worst<=6,"the fit is good enough to use (median at most 5 units, worst at most 6)");
  // no SAMS picture anywhere in the project, except the owner's private copies in docs/sams-photos, which .gitignore keeps out of GitHub
  const gi=fs.readFileSync(path.join(root,'.gitignore'),'utf8');
  __t(/^\/docs\/\*$/m.test(gi)&&!/sams-photos/.test(gi),"docs/sams-photos is not allowed into GitHub by .gitignore");
  const bad=[];(function walk(d){fs.readdirSync(d,{withFileTypes:true}).forEach(e=>{const f=path.join(d,e.name);if(e.isDirectory()){if(e.name!=='node_modules'&&e.name!=='.git'&&!(e.name==='sams-photos'&&path.basename(d)==='docs'))walk(f);}else if(/sams.*\.(png|jpe?g|webp|gif)$/i.test(e.name)||/^page-?\d+.*\.(png|jpe?g)$/i.test(e.name))bad.push(f);});})(root);
  __t(bad.length===0,"no SAMS picture file in the project folder"+(bad.length?" -> "+bad.join(", "):""));
  __t(!/data:image|\.png|\.jpg/i.test(fs.readFileSync(path.join(root,'guides.js'),'utf8')),"guides.js refers to no picture");
}
__t(/<script src="sams.js"><\/script>\s*<script src="guides.js"><\/script>/.test(global.fs_html),"guides.js is loaded right after sams.js");
__t(/id="panel-photo"[\s\S]*?id="placebtn"[^>]*>Place parts<\/button>[\s\S]*?id="placeshow"[^>]*>Show placed parts<\/button>/.test(global.fs_html),"the Photo menu has 'Place parts' and 'Show placed parts'");
__t(!/\.innerHTML|insertAdjacentHTML|outerHTML/.test(global.fs_html.slice(global.fs_html.indexOf('/* ---------- Place parts'),global.fs_html.indexOf('/* ---------- Controls'))),"the Place parts code builds no HTML from strings");

const main=String.raw`
const board=document.getElementById("board"), body=()=>document.getElementById("placebody"), btn=id=>document.getElementById(id);
const text=()=>body().textContent;
const marks=()=>document.getElementById("placemarks").find(e=>e.tag==="g"&&e.classList.contains("plm"));
const markOf=r=>marks().find(m=>m.getAttribute("data-place")===r);
const guideLines=()=>document.getElementById("placeguide").find(e=>e.tag==="line"&&e.classList.contains("pg-line"));
const canon=o=>JSON.stringify(Object.keys(o).sort().map(k=>[k,o[k]]));
const saved=()=>JSON.parse(localStorage.getItem("ti99-placed-parts")||"{}");
const click=(x,y)=>board.fire("click",{clientX:x,clientY:y});
t(!!GD&&PLREFS.length===256,"the list has all 256 small parts (R, C, L, CR, Q, W)");
t(PLREFS.every(r=>/^(R|C|L|CR|Q|W)\d+$/.test(r)&&WR.parts[r]),"only small parts of the wiring list");
t(!btn("placebtn").hidden&&btn("placepanel").hidden===true&&PL.open===false,"before opening: the entry is there and the panel is shut");
// ---- opening
const view0=[V.x,V.y,V.w];
btn("placebtn").fire("click");
t(PL.open&&btn("placepanel").hidden===false&&btn("placebtn").attrs["aria-pressed"]==="true","the entry opens the panel");
const first=PL.cur;
t(PL.filter==="guide"&&plHasGuide(first),"the list starts on 'With a SAMS guide line': first part "+first);
t(text().indexOf(first)>=0&&text().indexOf(plJoins(first))>=0&&/Joins: pin 1 to /.test(text()),"the panel names the part and says what it joins to, in one line");
t(text().indexOf("0 of 256 placed")>=0,"progress: 0 of 256 placed");
t(text().indexOf("SAMS's photo label line for "+first+" runs along here. The part sits somewhere on it, usually where it meets a part, past the solid end.")>=0,"the panel says the guide sentence word for word");
t(guideLines().length===1&&+guideLines()[0].attrs.x1===GD.g[first].a[0],"the guide line is drawn on the board, from its solid end");
t(document.getElementById("placeguide").find(e=>e.tag==="text"&&/SAMS line/.test(e.textContent)).length===1,"the guide has a small label");
t(["place-prev","place-skip","place-undo","place-done"].every(id=>!!btn(id)&&btn(id).tag==="button"),"buttons Previous, Skip, Undo, Done");
t(btn("place-undo").disabled===true,"Undo is off while nothing has been done");
{const o=btn("place-filter").find(e=>e.tag==="option").map(e=>e.textContent);t(/^With a SAMS guide line \(\d+\)$/.test(o[0])&&/^All \(256\)$/.test(o[1])&&/^Placed \(0\)$/.test(o[2]),"filter choices: "+o.join(" | "));}
t(btn("place-copy").textContent==="Copy my placements"&&btn("place-paste").textContent==="Paste placements","Copy my placements and Paste placements are there");
t(btn("place-photo").textContent==="Use my SAMS photo","Use my SAMS photo is there");
// ---- placing
global.__scrolled=[];
click(400,200);
t(JSON.stringify(saved()[first])==="[400,200]"&&Object.keys(saved()).length===1,"a click on the board saves "+first+" at 400, 200 in localStorage under ti99-placed-parts");
t(!!markOf(first)&&markOf(first).find(e=>e.tag==="text")[0].textContent===first+" ?","a marker labelled '"+first+" ?' is drawn");
t(PL.cur!==first&&plHasGuide(PL.cur)&&!PL.placed[PL.cur],"the panel moves on to the next part: "+PL.cur);
t(text().indexOf("1 of 256 placed")>=0&&text().indexOf("Next: "+PL.cur)>=0,"progress: 1 of 256 placed, and it says which part is next");
t(global.__scrolled.length===0&&V.x===view0[0]&&V.y===view0[1]&&V.w===view0[2],"nothing scrolled and the board view did not move");
t(btn("place-undo").disabled===false,"Undo is on now");
const second=PL.cur;click(600.04,100.26);
t(JSON.stringify(saved()[second])==="[600,100.3]","coordinates are kept to a tenth of a unit");
// ---- undo
btn("place-undo").fire("click");
t(!saved()[second]&&!markOf(second)&&PL.cur===second&&text().indexOf("1 of 256 placed")>=0,"Undo takes the marker off, from storage too, and goes back to "+second);
btn("place-undo").fire("click");
t(Object.keys(saved()).length===0&&marks().length===0&&PL.cur===first,"Undo again: nothing placed, back on "+first);
t(btn("place-undo").disabled===true,"Undo is off again");
// ---- skip and previous
btn("place-skip").fire("click");t(PL.cur!==first,"Skip goes to another part ("+PL.cur+")");
btn("place-prev").fire("click");t(PL.cur===first,"Previous comes back");
// ---- three placements, then moving and removing
click(100,100);const p2=PL.cur;click(300,300);const p3=PL.cur;click(500,350);
t(Object.keys(saved()).length===3&&marks().length===3,"three placed: three markers, three saved");
const placedList=Object.keys(saved());
markOf(first).fire("click");
t(PL.cur===first&&/is placed/.test(text())&&btn("place-remove")&&Object.keys(saved()).length===3,"clicking a placed marker selects it (Remove appears), nothing changes yet");
click(120,130);
t(JSON.stringify(saved()[first])==="[120,130]"&&Object.keys(saved()).length===3,"a click moves the selected marker");
t(/moved/.test(text()),"it says moved");
PL.cur=first;plRender("");btn("place-remove").fire("click");
t(!saved()[first]&&Object.keys(saved()).length===2&&marks().length===2,"Remove takes it away");
btn("place-undo").fire("click");t(JSON.stringify(saved()[first])==="[120,130]","Undo puts the removed marker back where it was");
// ---- copy and paste: the text round-trips
{
  let got=null;navigator.clipboard.writeText=s=>{got=s;return Promise.resolve();};
  plCopy();
  t(got!==null&&got===PL.lastCopy,"Copy puts a plain text list on the clipboard");
  const lines=got.trim().split("\n");
  t(lines[0]===PLACE_TEXT_HEAD&&lines.length===4&&lines.slice(1).every(l=>/^[A-Z]{1,2}\d+, -?\d+\.\d, -?\d+\.\d$/.test(l)),"format: a heading line, then 'ref, x, y' per part -> "+lines[1]);
  const before=canon(PL.placed);
  PL.placed={};plSave();plDrawMarks();
  const r=plLoadText(got);
  t(r.list.length===3&&r.skipped===0&&canon(PL.placed)===before,"Paste reads the same list back, exactly");
  t(marks().length===3&&canon(saved())===before,"the markers and storage are back");
  const r2=plParse("junk line\nR601 10 20\nR601; 11.5; 21\nQ200,5,5\nXX9, 1, 1\nR602, 5000, 5");
  t(r2.list.length===3&&r2.skipped===3,"Paste also takes spaces or semicolons, and skips what it cannot read ("+r2.skipped+" skipped)");
  btn("place-undo").fire("click");t(Object.keys(saved()).length===0&&marks().length===0,"Undo after a paste takes the pasted parts away again");
  plLoadText(got);t(canon(PL.placed)===before,"and they can be pasted again");
  btn("place-paste").fire("click");
  t(PL.pasteOpen&&!!btn("place-text")&&!!btn("place-load"),"Paste placements opens a text box and a Load button");
  btn("place-text").value="Q200, 10, 10\nR601, 12.5, 14";btn("place-load").fire("click");
  t(PL.placed.Q200[0]===10&&PL.placed.R601[1]===14&&/Loaded 2 placed parts/.test(text()),"typed or pasted text loads");
  t(Object.keys(saved()).length===5,"and is saved");
  btn("place-undo").fire("click");
}
// ---- filters
PL.filter="all";plUpdate("");t(plList().length===256,"filter All lists 256");
btn("place-filter").value="placed";btn("place-filter").fire("change");t(plList().length===Object.keys(PL.placed).length&&PL.cur&&PL.placed[PL.cur],"filter Placed lists the placed ones and stands on one");
btn("place-filter").value="guide";btn("place-filter").fire("change");t(PL.filter==="guide"&&plHasGuide(PL.cur),"changing the filter box works");
// a part without a guide
{const noG=PLREFS.find(r=>!plHasGuide(r)&&/^C/.test(r));PL.filter="all";PL.cur=noG;plUpdate("");
 t(guideLines().length===0&&/give no label line for /.test(text())&&/page 21/.test(text()),"a capacitor has no guide line: the panel says so, and points to page 21");}
// a transistor
{PL.filter="all";PL.cur="Q200";plUpdate("");
 const rings=document.getElementById("placeguide").find(e=>e.tag==="circle"&&/pg-ring/.test(e.className));
 t(rings.length>=3&&rings.length<=6&&/legs of Q200/.test(text()),"a transistor shows candidate points for its legs ("+rings.length+" rings)");
 t(document.getElementById("placeguide").find(e=>e.tag==="text"&&/Q200 B\?/.test(e.textContent)).length===1,"labelled with the leg");}
// ---- shut the panel
btn("place-done").fire("click");
t(!PL.open&&btn("placepanel").hidden===true&&guideLines().length===0,"Done shuts the panel and clears the guide line");
t(marks().length===Object.keys(PL.placed).length&&document.getElementById("placemarks").attrs.display==="inline","markers stay visible with the panel shut");
btn("placeshow").fire("click");
t(PL.show===false&&document.getElementById("placemarks").attrs.display==="none"&&localStorage.getItem("ti99-place-show")==="0"&&btn("placeshow").attrs["aria-pressed"]==="false","'Show placed parts' switched off hides them, and is remembered");
btn("placeshow").fire("click");t(PL.show&&document.getElementById("placemarks").attrs.display==="inline","and back on");
{const ref=Object.keys(PL.placed)[0];markOf(ref).fire("click");
 const tip=btn("placetip");
 t(tip.hidden===false&&/Placed by you, not confirmed\./.test(tip.textContent)&&tip.textContent.indexOf(ref+" ?")>=0&&tip.textContent.indexOf(plValue(ref))>=0,"clicking a marker with the panel shut opens a tiny pop-up: ref, value, 'Placed by you, not confirmed.'");
 btn("placetip-move").fire("click");
 t(PL.open&&PL.cur===ref&&btn("placetip").hidden===true,"its 'Move or remove' button opens the panel on that part");
 btn("place-done").fire("click");}
// ---- the underside
setUnder(true);btn("placebtn").fire("click");
t(S.under===false&&PL.open,"opening the panel switches to the Top view");
setUnder(true);t(/Switch to the Top view/.test(text()),"if the owner turns the board over, the panel says to switch back");
{const n=Object.keys(PL.placed).length;click(50,50);t(Object.keys(PL.placed).length===n,"and a click does not place anything");}
setUnder(false);
// ---- the photo loader
{
  let n=0;global.URL.createObjectURL=f=>"blob:fake/"+(++n)+"/"+f.name;global.URL.revokeObjectURL=()=>{};
  PL.filter="guide";PL.cur=PLREFS.find(r=>GD.g[r]&&GD.g[r].pg===20);plUpdate("");
  t(body().find(e=>e.id==="place-pic").length===0,"no picture until the owner gives one");
  const got=plTakePhotos([{name:"sams-photo-p20.png",type:"image/png"},{name:"notes.txt",type:"text/plain"},{name:"readme.png",type:"image/png"}]);
  t(got===1&&!!PL.photo[20]&&!PL.photo[18],"only a picture with a page number in its name is taken (p20)");
  const pic=body().find(e=>e.id==="place-pic")[0];
  t(!!pic&&pic.find(e=>e.tag==="image"&&/^blob:/.test(e.attrs.href)).length===1,"the picture is shown in the panel from a local blob address");
  t(pic.find(e=>e.tag==="line"&&/pp-line/.test(e.className)).length===1&&pic.find(e=>e.tag==="circle").length===1,"the leader line is drawn on it in page pixels");
  const g=GD.g[PL.cur], vb=pic.attrs.viewBox.split(" ").map(Number);
  t(g.ps[0]>vb[0]&&g.ps[0]<vb[0]+vb[2]&&g.ps[1]>vb[1]&&g.ps[1]<vb[1]+vb[2]*.62,"the first view has the line's visible end in it");
  t(!Object.keys(store).some(k=>/photo|blob|sams-photo/.test(k)||/blob:/.test(store[k])),"nothing about the picture is stored");
  t(!!btn("place-zin")&&!!btn("place-zout")&&!!btn("place-zfit"),"zoom buttons are there");
  btn("place-zin").fire("click");const vb2=body().find(e=>e.id==="place-pic")[0].attrs.viewBox.split(" ").map(Number);t(vb2[2]<vb[2],"Zoom in shows a smaller part of the page");
  // dropping a file on the panel works like the picker
  const dropped=[{name:"p22.png",type:"image/png"}];btn("placepanel").fire("drop",{dataTransfer:{files:dropped}});
  t(!!PL.photo[22],"dropping a picture on the panel loads it");
  // a capacitor: page 21 shows whole
  PL.filter="all";PL.cur=PLREFS.find(r=>/^C/.test(r));plUpdate("");plTakePhotos([{name:"sams-photo-p21.png",type:"image/png"}]);
  const v21=body().find(e=>e.id==="place-pic")[0].attrs.viewBox.split(" ").map(Number);t(v21[2]>3000,"a capacitor shows the whole of page 21");
}
btn("place-done").fire("click");
// ---- the chip pop-up is still the same
t(typeof clampPopup==="function"&&clampPopup({left:5000,top:5000}).left<5000,"the chip pop-up's own clamp still works");
`;
const noG=String.raw`
const board=document.getElementById("board"), body=()=>document.getElementById("placebody"), btn=id=>document.getElementById(id);
t(GD===null,"without guides.js the page builds and GD is null");
btn("placebtn").fire("click");
t(PL.open&&PL.filter==="all","the panel opens on the list of all parts");
t(btn("place-filter").find(e=>e.tag==="option").map(e=>e.textContent.replace(/ \(.*/,"")).join()==="All,Placed","there is no 'With a SAMS guide line' choice");
t(document.getElementById("placeguide").children.length===0,"no guide line");
t(/give no label line/.test(body().textContent),"the panel says there is no line for the part");
const ref=PL.cur;board.fire("click",{clientX:250,clientY:150});
t(JSON.stringify(PL.placed[ref])==="[250,150]"&&document.getElementById("placemarks").find(e=>e.classList.contains("plm")).length===1,"placing still works");
btn("place-undo").fire("click");t(!PL.placed[ref],"and so does Undo");
`;
const noW=String.raw`
t(GD!==null&&PLREFS.length===0,"without nets.js there is no part list");
t(document.getElementById("placebtn").hidden===true&&document.getElementById("placeshow").hidden===true,"the Place parts entries are hidden");
`;
function run(label,code,setup){
  try{ if(setup)setup(); if(byId.board)byId.board.children=[]; eval(SRC+"\n;"+code); }
  catch(e){console.log("FAIL EXCEPTION in "+label,e.stack.split("\n").slice(0,6).join("\n"));bad++;}
}
const T="const t=__t;";
for(const k in store)delete store[k];
run("main",T+main);
for(const k in store)delete store[k];
run("no guides",T+noG,()=>{delete global.SAMSGUIDE;});
console.log(bad?"place test: "+bad+" failure(s)":"place test: all good");process.exit(bad?1:0);
