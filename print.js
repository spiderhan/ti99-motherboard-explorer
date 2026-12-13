/* print.js: printed sheets for "To confirm on a real board".
   One A4 portrait page per check, black on white, big type, a drawing of the chip as it sits on Ian's board, the other chip the meter lead goes to,
   a small board map and room to write. Loaded AFTER the big inline script in index.html and uses its top-level names directly:
   CHECKS, CHECK_KINDS, CHECK_STATUS, CHK, STATUS_NAME, boardRes, chkSettled, P, PARTS, PINCHIP, MUXCHIPS, LEGDIR, legPos, rr, box, rowGap, PITCH, BOARD_EDGE, BARS, SNAP_DL, el, $.
   Nothing here is typed in by hand about the hardware except the table SECOND below, which is copied from each check's own "how" text.
   Pin names come from window.PINS, the same data the pop-up uses. Everything is built with createElement and the page's el helper (no HTML strings put into elements). */
(function(){
"use strict";

/* ---------- The one hand-written table: the other chip(s) a check's meter lead goes to ----------
   check id -> list of {part, pins, pair}. Every line is taken from that check's own "how" text.
   pair:true means the pins are listed in the same order as the check's own pins, so they share a letter (A with A, B with B).
   A part that is the same as the check's own part means "another pin on the same chip". pins:[] draws the chip with nothing marked. */
const SECOND={
 "grom-power":[{part:"cpu",pins:[2,1],pair:true}],              // GROM 0 pin 9 against processor pin 2, pin 14 against processor pin 1
 "clk-12v":[{part:"cpu",pins:[27],pair:true}],                    // clock driver pin 13 against processor pin 27
 "clk-outputs":[{part:"cpu",pins:[8,9,28,25]}],                   // pins 12, 11, 8, 9 lead to processor pins 8, 9, 28, 25 (which goes to which is the question)
 "ram-selects":[{part:"ram",pins:[24,1]}],                        // each pin to pin 24 (+5 V) and pin 1 (ground) of the same chip
 "snd-pin9":[{part:"snd",pins:[8,16]}],                           // pin 9 to ground (pin 8) and +5 V (pin 16) of the same chip
 "rom-which":[{part:"romh",pins:[9]},{part:"roml",pins:[9]},{part:"cpu",pins:[41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56]}],   // pin 9 of each ROM chip against processor pins 41 to 56
 "vram-bits":[{part:"v0",pins:[14]},{part:"vdp",pins:[25,26,27,28,29,30,31,32]}],   // pin 14 of each video RAM chip (all alike) against video chip pins 25 to 32
 "pwr-order":[{part:"cpu",pins:[2,27,1,26]}],                     // each wire against processor pins 2, 27, 1 and 26
 "bars-which":[{part:"cpu",pins:[2,27,1,26]}],                    // each strip against processor pins 2, 27, 1 and 26
 "rails-live":[{part:"cpu",pins:[26,2,27,1]}],                    // black lead on processor pin 26; measure pins 2, 27 and 1
 "pin1-ends":[{part:"op",pins:[]},{part:"til1",pins:[]},{part:"til2",pins:[]}],   // the TMS9901, the RC4558 and both TIL119 chips
 "l74-pin1":[{part:"l74",pins:[14]}],                             // pin 1 against the chip's own pin 14
 "write-line":[{part:"cpu",pins:[61]}]                            // processor pin 61 against pin 16 of each scratchpad RAM chip
};
// Parts that are lit on the board map as well, taken from the check's own words. snd-pin9-cassette names the cassette socket; logic-refs names the repeated logic chips and the TIL119 pair; vram-bits names every video RAM chip.
const MAPALSO={
 "snd-pin9-cassette":["cass"],
 "logic-refs":["l00a","l00b","l00c","l04a","l04b","l367a","l367b","til1","til2"],
 "vram-bits":["v1","v2","v3","v4","v5","v6","v7"]
};
const NOCHIP={"logic-refs":true};   // no pin is named, so no chip is drawn
// Checks that list several things get a table with a row for each and empty boxes to write in.
const TABLE_IDS={"ram-selects":1,"clk-outputs":1,"vram-bits":1,"pwr-order":1,"bars-which":1,"pin1-ends":1,"plug-volts":1};

/* ---------- Small helpers ---------- */
const FONT='Arial,"Liberation Sans",Helvetica,sans-serif';
const PAGE_W=538;                                   // usable width in points: 192 mm less a little spare
const LETTERS="ABCDEFGHJKLMNPQRSTUVWXYZ";
function h(tag,cls,text,parent){                    // an ordinary HTML element
  const e=document.createElement(tag);
  if(cls)e.className=cls;
  if(text!=null)e.textContent=text;
  if(parent)parent.appendChild(e);
  return e;
}
let cvx=null;
function tw(str,fs,bold){                           // how wide a piece of text is, in points
  if(cvx===null){try{cvx=document.createElement("canvas").getContext("2d")||false;}catch(e){cvx=false;}}
  if(cvx){cvx.font=(bold?"bold ":"")+"100px "+FONT;return cvx.measureText(str).width*fs/100;}
  return str.length*fs*(bold?0.62:0.56);
}
const DIRS={right:[1,0],left:[-1,0],top:[0,-1],bottom:[0,1]};
function pinData(partId,rect){                       // pin number -> the pins.js entry, the same data the pop-up draws from
  const key=partId==="mux"?MUXCHIPS[rect][0]:PINCHIP[partId];
  const data=window.PINS&&window.PINS[key], out={};
  if(data)data.list.forEach(e=>{out[e[0]]=e;});
  return out;
}

/* ---------- The chip drawing ----------
   planChip works out every shape at one pin spacing (pp points) and how big the whole drawing is; renderPlan turns it into SVG.
   The pin places come straight from the page's own legPos(), so the numbering is the same as the board drawing. */
// half ("top" or "bottom", chips lying on their side only): draw just that row of legs and a strip of body, with the far edge dashed, to save room on the page.
function planChip(partId,rect,marks,pp,half){
  const p=P[partId], N=p.pins, n=N/2, dir=LEGDIR[partId], horiz=dir.notch==="left";
  const r=rr(p)[rect], cx=r[0]+r[2]/2, cy=r[1]+r[3]/2, sc=pp/PITCH, info=pinData(partId,rect);
  const E=3, L=5, NUMFS=Math.max(10.5,Math.min(13,pp*0.75)), lfs=Math.max(11,Math.min(14,pp-1)), lets=Math.min(17,pp+1), rad=Math.max(4.8,pp*0.42);
  // The two rows of legs are drawn a little closer together than the real 0.6 or 0.9 inch on the big chips, to save room on the page. The order of the pins and the spacing along each row are exactly the page's own.
  const span=(n-1)/2*pp, Rr=(N>20?4.6:3)*pp, end=1.15*pp;
  const bw=horiz?span+end:Rr/2-E, bh=horiz?Rr/2-E:span+end;       // half width and half height of the body
  const S=[], B={x0:1e9,y0:1e9,x1:-1e9,y1:-1e9};
  const grow=(x,y)=>{if(x<B.x0)B.x0=x;if(x>B.x1)B.x1=x;if(y<B.y0)B.y0=y;if(y>B.y1)B.y1=y;};
  const STRIP=32, edge=Rr/2-E;                       // the strip of body kept when only one row of legs is drawn
  const top=half==="bottom"?edge-STRIP:-bh, bot=half==="top"?-edge+STRIP:bh;
  grow(-bw,top);grow(bw,bot);
  const rn=Math.min(7,Math.min(bw,bh)*0.16+1.2);
  if(half){
    S.push({tag:"path",a:{class:"body half","data-half":half,d:"M "+(-bw)+" "+(half==="bottom"?top:bot)+" L "+(-bw)+" "+(half==="bottom"?bot:top)+" L "+bw+" "+(half==="bottom"?bot:top)+" L "+bw+" "+(half==="bottom"?top:bot),fill:"#fff",stroke:"#000","stroke-width":2.5,"stroke-linejoin":"round"}});
    S.push({tag:"line",a:{class:"cut",x1:-bw,y1:half==="bottom"?top:bot,x2:bw,y2:half==="bottom"?top:bot,stroke:"#000","stroke-width":1.5,"stroke-dasharray":"6 4"}});
  }else{
    S.push({tag:"rect",a:{class:"body",x:-bw,y:-bh,width:2*bw,height:2*bh,rx:3,fill:"#fff",stroke:"#000","stroke-width":2.5}});
    // the notch: a half-moon dipping into the end of the body named by LEGDIR
    const nd=horiz?"M "+(-bw)+" "+(-rn)+" A "+rn+" "+rn+" 0 0 1 "+(-bw)+" "+rn+" Z":"M "+(-rn)+" "+bh+" A "+rn+" "+rn+" 0 0 1 "+rn+" "+bh+" Z";
    S.push({tag:"path",a:{class:"notch","data-end":dir.notch,d:nd,fill:"#fff",stroke:"#000","stroke-width":2}});
  }
  const pos={};
  for(let pin=1;pin<=N;pin++){
    const q=legPos(partId,rect,pin), x=(q.x-cx)*sc, y=(q.y-cy)*sc;
    pos[pin]=horiz?{x:x,y:Math.sign(y)*Rr/2,side:q.side}:{x:Math.sign(x)*Rr/2,y:y,side:q.side};
  }
  // the filled dot at the pin 1 corner
  const q1=pos[1], dx=horiz?-bw+5:q1.x-E-6.5, dy=horiz?q1.y-E-6.5:bh-5;
  if(!half||half===q1.side)S.push({tag:"circle",a:{class:"dot1",cx:dx,cy:dy,r:3.6,fill:"#000"}});
  const labels=[];
  for(let pin=1;pin<=N;pin++){
    if(half&&pos[pin].side!==half)continue;
    const q=pos[pin], d=DIRS[q.side], kids=[], m=marks&&marks.get(pin), e=info[pin];
    kids.push({tag:"line",a:{x1:q.x-d[0]*E,y1:q.y-d[1]*E,x2:q.x+d[0]*L,y2:q.y+d[1]*L,stroke:"#000","stroke-width":3}});
    // the pin number sits just inside the body next to its leg
    const na={fill:"#000","font-family":FONT,"font-size":NUMFS,"font-weight":"bold",class:"num"};
    if(horiz){na["text-anchor"]="middle";na.x=q.x;na.y=q.side==="bottom"?q.y-E-3:q.y+E+3+7.7;}
    else{na["text-anchor"]=d[0]>0?"end":"start";na.x=q.x-d[0]*(E+3);na.y=q.y+3.7;}
    kids.push({tag:"text",a:na,text:String(pin)});
    if(m){
      kids.push({tag:"circle",a:{class:"hl","data-part":partId,"data-pin":pin,"data-role":m.role,cx:q.x+d[0]*(L+1),cy:q.y+d[1]*(L+1),r:rad,fill:"#000",stroke:"#000","stroke-width":1}});
      const name=e?e[1]:"", unsure=!!(e&&e[5]);
      const rest=pin+(name?": "+name:"")+(unsure?" ?":"");
      const w=(m.letter?tw(m.letter+"  ",lets,true):0)+tw(rest,lfs,true);
      labels.push({pin:pin,q:q,d:d,m:m,rest:rest,w:w,w11:(m.letter?tw(m.letter+"  ",11,true):0)+tw(rest,11,true)});
    }
    grow(q.x-d[0]*E,q.y-d[1]*E);grow(q.x+d[0]*(L+1+rad),q.y+d[1]*(L+1+rad));
    S.push({tag:"g",a:{class:"pin","data-part":partId,"data-pin":pin,"data-x":q.x.toFixed(3),"data-y":q.y.toFixed(3),"data-side":q.side},kids:kids});
  }
  // a label is a big letter (if the check uses letters) followed by "pin: NAME", all bold
  const labelText=(l,x,y,extra)=>{
    const a=Object.assign({"font-family":FONT,"font-size":lfs,"font-weight":"bold",fill:"#000",class:"lbl",x:x,y:y},extra||{});
    const kids=[];
    if(l.m.letter)kids.push({tag:"tspan",a:{"font-size":lets},text:l.m.letter+"  "});
    kids.push({tag:"tspan",a:{},text:l.rest});
    S.push({tag:"text",a:a,kids:kids});
  };
  if(!horiz){
    // upright chip: the label sits level with its pin, outside the leg
    labels.forEach(l=>{
      const x=l.q.x+l.d[0]*(L+1+rad+4), y=l.q.y+lfs*0.35;
      labelText(l,x,y,{"text-anchor":l.d[0]>0?"start":"end"});
      grow(l.d[0]>0?x+l.w:x-l.w,y-8);grow(x,y+4);
    });
  }else{
    // chip lying on its side: labels go above the top row and below the bottom row
    ["top","bottom"].forEach(side=>{
      const list=labels.filter(l=>l.q.side===side).sort((a,b)=>a.q.x-b.q.x);
      if(!list.length)return;
      const out=side==="bottom"?1:-1;
      if(list.length>5){                          // many pins side by side: the text is turned to read along the pin
        list.forEach(l=>{
          const tipEdge=l.q.y+out*(L+1+rad), x=l.q.x-out*lfs*0.35, y=tipEdge+out*3;
          labelText(l,0,0,{"text-anchor":"start","font-size":11,transform:"translate("+x+" "+y+") rotate("+(out>0?90:-90)+")"});
          grow(x-8,y+out*l.w11);grow(x+8,y);
        });
        return;
      }
      // a few pins: each label gets its own height (lane) where it would run into a neighbour, joined to its pin by a thin line
      const clusters=[];let cur=[];
      list.forEach(l=>{const last=cur[cur.length-1];if(last&&l.q.x<last.q.x+5+last.w+8)cur.push(l);else{if(cur.length)clusters.push(cur);cur=[l];}});
      if(cur.length)clusters.push(cur);
      clusters.forEach(cl=>cl.forEach((l,j)=>{
        const lane=cl.length-1-j, tipEdge=l.q.y+out*(L+1+rad), step=18;
        const base=out>0?tipEdge+5+11.5+lane*step:tipEdge-5-lane*step;
        S.push({tag:"line",a:{x1:l.q.x,y1:tipEdge,x2:l.q.x,y2:out>0?base-12.5:base+3,stroke:"#000","stroke-width":1.4}});
        labelText(l,l.q.x+5,base,{"text-anchor":"start"});
        grow(l.q.x+5+l.w,base);grow(l.q.x,out>0?base+4:base-14);
      }));
    });
  }
  if(!dir.sure){                                    // pin 1 end not confirmed: say so beside the pin 1 end
    ["? pin 1 end","not confirmed"].forEach((t,i)=>{
      const x=horiz?-bw-6:0, y=horiz?q1.y+4+i*14:bh+rn+14+i*14, w=tw(t,12,true);
      S.push({tag:"text",a:{x:x,y:y,"text-anchor":horiz?"end":"middle","font-family":FONT,"font-size":12,"font-weight":"bold",fill:"#000",class:"unsure1"},text:t});
      grow(horiz?x-w:x-w/2,y-10);grow(horiz?x:x+w/2,y+3);
    });
  }
  return {S:S,B:B,pp:pp,N:N,horiz:horiz,half:half||""};
}
function renderPlan(plan,parent){                  // shapes -> SVG; the whole drawing is moved so it starts 3 points from the corner
  const pad=3, W=Math.ceil(plan.B.x1-plan.B.x0+2*pad), H=Math.ceil(plan.B.y1-plan.B.y0+2*pad);
  const svg=el("svg",{width:W+"pt",height:H+"pt",viewBox:"0 0 "+W+" "+H,role:"img",class:"chipsvg","data-w":W,"data-h":H,"data-pp":plan.pp},parent||null);
  const g=el("g",{transform:"translate("+(pad-plan.B.x0)+" "+(pad-plan.B.y0)+")"},svg);
  const put=(s,par)=>{
    const e=el(s.tag,s.a,par,s.text);
    if(s.kids)s.kids.forEach(k=>put(k,e));
  };
  plan.S.forEach(s=>put(s,g));
  return svg;
}
// A chip as a finished drawing: tries the largest pin spacing first and shrinks until it fits maxW (never below 12 points between pins, 14 for a chip lying on its side).
// The transformer plug face: long slot on the left (pin 3 top, no contact; pin 4 bottom), right-hand slot pins 1 (upper) and 2 (lower)
function plugSvg(k){
  k=k||1;const W=200*k,H=150*k,NS="http://www.w3.org/2000/svg";
  const svg=document.createElementNS(NS,"svg");
  [["width",W+"pt"],["height",H+"pt"],["viewBox","0 0 200 150"],["role","img"],["class","chipsvg plugsvg"],["data-w",W],["data-h",H],
   ["aria-label","Transformer plug face: left long slot has pin 3 at the top (no contact) and pin 4 at the bottom; right slot has pin 1 upper and pin 2 lower"]]
   .forEach(a=>svg.setAttribute(a[0],a[1]));
  const add=(tag,at,txt)=>{const e=document.createElementNS(NS,tag);Object.keys(at).forEach(n=>e.setAttribute(n,at[n]));if(txt!=null)e.textContent=txt;svg.appendChild(e);return e;};
  add("rect",{x:4,y:4,width:192,height:142,rx:18,fill:"#fff",stroke:"#000","stroke-width":2.5});
  add("rect",{x:40,y:18,width:34,height:114,rx:6,fill:"#fff",stroke:"#000","stroke-width":2});
  add("rect",{x:126,y:18,width:34,height:114,rx:6,fill:"#fff",stroke:"#000","stroke-width":2});
  [[57,48,"3",1],[57,104,"4",0],[143,48,"1",0],[143,104,"2",0]].forEach(p=>{
    add("circle",{cx:p[0],cy:p[1],r:13,fill:p[3]?"#fff":"#000",stroke:"#000","stroke-width":2,"stroke-dasharray":p[3]?"4 3":"none"});
    add("text",{x:p[0],y:p[1]+7,"text-anchor":"middle","font-size":20,"font-weight":"bold",fill:p[3]?"#000":"#fff"},p[2]);
  });
  add("text",{x:57,y:146,"text-anchor":"middle","font-size":10},"3: no contact");
  return svg;
}
function chipSvg(partId,rect,marks,opt){
  opt=opt||{};
  const horiz=LEGDIR[partId].notch==="left", k=opt.k||1, maxW=opt.maxW||PAGE_W;
  const lo=horiz?14:12;                              // a chip lying on its side needs 14 points between pins so two-digit numbers do not touch
  const half=opt.half||"";
  let pp=Math.max(lo,(horiz?16:14)*k), plan=planChip(partId,rect,marks,pp,half);
  while(plan.B.x1-plan.B.x0+6>maxW&&pp>lo){pp=Math.max(lo,pp-0.5);plan=planChip(partId,rect,marks,pp,half);}
  const svg=renderPlan(plan);
  if(half)svg.setAttribute("data-half",half);
  svg.setAttribute("data-part",partId);svg.setAttribute("data-rect",rect);svg.setAttribute("data-notch",LEGDIR[partId].notch);
  svg.setAttribute("aria-label",P[partId].title+" drawn as it sits on the board, notch at the "+LEGDIR[partId].notch);
  return svg;
}

/* ---------- The board map ---------- */
function mapLabel(p){                               // a short name to print beside a part on the map
  const s=(p.ref||"").replace(/ or /g,"/").replace(/, /g,"/").replace(/ /g,"/");
  if(/^[UYJ]\d+(\/[UYJ]\d+)*$/.test(s)&&s.length<=12)return s;
  return p.title;
}
// ids: parts drawn dark. opt.label: ids to label (default all). opt.numbers: ids to number 1, 2, 3... in that order. opt.strips: number the bus bar strips.
function mapSvg(ids,W,opt){
  opt=opt||{};
  const sc=W/1000, fs=10.5/sc, svg=el("svg",{width:W+"pt",height:(W*0.41)+"pt",viewBox:"0 0 1000 410",role:"img",class:"mapsvg","aria-label":"Map of the board, top view, with the parts for this check dark"},null);
  const lit=new Set(ids), halo={fill:"#000",stroke:"#fff","stroke-width":3.2/sc,"paint-order":"stroke","stroke-linejoin":"round","font-family":FONT,"font-size":fs,"font-weight":"bold"};
  el("polygon",{points:BOARD_EDGE,fill:"#fff",stroke:"#000","stroke-width":1.4/sc,"stroke-linejoin":"round"},svg);
  PARTS.forEach(p=>{
    if(lit.has(p.id))return;
    rr(p).forEach(r=>el("rect",{x:r[0],y:r[1],width:r[2],height:r[3],fill:"#fff",stroke:"#888","stroke-width":0.8/sc},svg));
  });
  PARTS.forEach(p=>{
    if(!lit.has(p.id))return;
    rr(p).forEach(r=>el("rect",{class:"lit","data-part":p.id,x:r[0],y:r[1],width:r[2],height:r[3],fill:"#000",stroke:"#000","stroke-width":1/sc},svg));
  });
  // labels: one per label text, above the part if there is room and no clash, otherwise below
  const groups=new Map(), placed=[];
  (opt.label||ids).forEach(id=>{
    const p=P[id];if(!p||!lit.has(id))return;
    const t=mapLabel(p), b=box(p), g=groups.get(t);
    if(!g)groups.set(t,{x0:b.x,y0:b.y,x1:b.x+b.w,y1:b.y+b.h});
    else{g.x0=Math.min(g.x0,b.x);g.y0=Math.min(g.y0,b.y);g.x1=Math.max(g.x1,b.x+b.w);g.y1=Math.max(g.y1,b.y+b.h);}
  });
  groups.forEach((g,t)=>{
    const w=tw(t,fs,true), cxm=Math.max(w/2+2,Math.min(998-w/2,(g.x0+g.x1)/2));
    const tries=[[cxm,g.y0-fs*0.35],[cxm,g.y1+fs*0.95],[cxm,g.y0-fs*1.5],[cxm,g.y1+fs*2.1]];
    let pick=tries[0];
    for(const c of tries){
      const r={x0:c[0]-w/2,x1:c[0]+w/2,y0:c[1]-fs*0.85,y1:c[1]+fs*0.25};
      if(r.y0<0||r.y1>410)continue;
      if(placed.every(o=>r.x1<o.x0||r.x0>o.x1||r.y1<o.y0||r.y0>o.y1)){pick=c;break;}
    }
    placed.push({x0:pick[0]-w/2,x1:pick[0]+w/2,y0:pick[1]-fs*0.85,y1:pick[1]+fs*0.25});
    el("text",Object.assign({x:pick[0],y:pick[1],"text-anchor":"middle",class:"maplbl"},halo),svg,t);
  });
  (opt.numbers||[]).forEach((id,i)=>{                // chips counted 1, 2, 3 ... as the check counts them; every other number goes below its chip so they do not run together
    const b=box(P[id]);
    el("text",Object.assign({x:b.x+b.w/2,y:i%2?b.y+b.h+fs*0.95:b.y-fs*0.3,"text-anchor":"middle",class:"maplbl num"},halo),svg,String(i+1));
  });
  if(opt.strips){                                    // the bus bar strips are numbered, so the table can say which is which
    rr(BARS).forEach((r,i)=>{
      const wide=r[2]>r[3], right=wide&&i===4, x=right?r[0]+r[2]:wide?r[0]:r[0]+r[2]+3;
      el("text",Object.assign({x:x,y:r[1]-fs*0.2,"text-anchor":right?"end":"start",class:"maplbl strip"},halo),svg,String(i+1));
    });
  }
  return svg;
}

/* ---------- What goes on a sheet ---------- */
function chipPlan(c){                               // the chips to draw for a check: [{part, rect, marks:Map(pin -> {role, letter}), main}]
  const out=[], main=c.part, mp=P[main];
  const letterOf=i=>(c.pins&&c.pins.length<=8)?LETTERS[i]:"";
  if(mp.kind==="chip"&&LEGDIR[main]&&!NOCHIP[c.id]){
    const marks=new Map();
    (c.pins||[]).forEach((pin,i)=>marks.set(pin,{role:"main",letter:letterOf(i)}));
    out.push({part:main,rect:0,marks:marks,main:true});
  }
  (SECOND[c.id]||[]).forEach(s=>{
    let e=out.find(o=>o.part===s.part);
    if(!e){e={part:s.part,rect:0,marks:new Map(),main:false};out.push(e);}
    s.pins.forEach((pin,i)=>{if(!e.marks.has(pin))e.marks.set(pin,{role:"other",letter:s.pair?letterOf(i):""});});
  });
  return out;
}
function mapIds(c){
  const ids=[c.part];
  (SECOND[c.id]||[]).forEach(s=>{if(ids.indexOf(s.part)<0)ids.push(s.part);});
  (MAPALSO[c.id]||[]).forEach(id=>{if(ids.indexOf(id)<0)ids.push(id);});
  return ids;
}
function splitSteps(text){                          // "One. Two. Three." -> ["One.", "Two.", "Three."]
  return text.split(/(?<=[.!?])\s+(?=[A-Z0-9"(])/).map(s=>s.trim()).filter(Boolean);
}
function safetyLine(kind,id){
  if(id==="plug-volts")return "Safety: console end NOT plugged in. Touch only the probe handles. Keep the probe tips apart.";
  if(kind==="meter-off")return "Safety: console UNPLUGGED from the wall.";
  if(kind==="meter-on")return "Safety: console running. Black lead on ground. Never bridge two pins.";
  return "Nothing to measure here: just look at the board.";
}
function onBoardLine(c){
  const p=P[c.part];
  let s=p.title+" ("+p.ref+")";
  if(c.pins)s+=", pin"+(c.pins.length>1?"s ":" ")+c.pins.join(", ");
  return s;
}
function chipCaption(partId,half){
  const p=P[partId], d=LEGDIR[partId];
  let s="Drawn as it sits on your board: notch at the "+d.notch+".";
  if(half){                                          // only one row of a big chip: say which part is shown
    const n=p.pins/2;
    s=half==="bottom"?"Bottom row only (pins 1 to "+n+"), as it sits on your board. Notch at the left end; pin 1 at the bottom left."
      :"Top row only (pins "+(n+1)+" to "+p.pins+", right to left), as it sits on your board. Notch at the left end.";
  }
  if(/^v\d$/.test(partId))s+=" All eight video RAM chips are alike; one is drawn.";
  else if(p.rects&&p.rects.length>1)s+=" There are "+p.rects.length+" of these chips, all alike; one is drawn.";
  return s;
}
// A big chip lying on its side (the processor) is drawn as one row only when every pin marked on it is in that row
function halfOf(ch){
  if(LEGDIR[ch.part].notch!=="left"||P[ch.part].pins<40||!ch.marks.size)return "";
  const sides=new Set();
  ch.marks.forEach((m,pin)=>sides.add(legPos(ch.part,ch.rect,pin).side));
  return sides.size===1?[...sides][0]:"";
}
function chipName(partId){
  const p=P[partId];
  if(/^v\d$/.test(partId))return "Video RAM chip (TMS4116)";
  return p.title+(p.ref&&p.kind==="chip"?", "+p.ref.replace(/^One of /,"one of "):"");
}
// The video RAM chips counted the way the check counts them: chip 1 is the right-hand one on the drawing, then leftwards
function vramOrder(){return ["v0","v1","v2","v3","v4","v5","v6","v7"].sort((a,b)=>P[b].x-P[a].x);}

// The tables: a header row and rows of cells. A cell is text, "" (a blank to write in) or {box:true} (an empty tick box).
function tableFor(c){
  const by=pinData(c.part,0), nm=pin=>{const e=by[pin];return e?e[1]:"";};
  if(c.id==="ram-selects")return {head:["Pin","Signal","Tied to +5 V (pin 24)","Tied to ground (pin 1)","Neither"],
    rows:c.pins.map(pin=>["Pin "+pin,nm(pin),{box:true},{box:true},{box:true}])};
  if(c.id==="clk-outputs")return {head:["Clock driver pin","Signal","Reaches processor pin","Reading (ohms)"],
    rows:c.pins.map(pin=>["Pin "+pin,nm(pin),"",""])};
  if(c.id==="vram-bits"){const rows=[];for(let i=1;i<=4;i++)rows.push(["Chip "+i+(i===1?" (right-hand end)":""),"","Chip "+(i+4),""]);
    return {head:["Chip (counted from the 74LS156 end)","Reaches video chip pin","Chip","Reaches video chip pin"],rows:rows};}
  if(c.id==="plug-volts")return {head:["Pins","Expect","Reading","Steady when wiggled?"],rows:[["1 to 2","about 19 V","",{box:true}],["2 to 4","8 V or a bit more","",{box:true}]]};
  if(c.id==="pwr-order"){const rows=[];for(let i=1;i<=4;i++)rows.push(["Wire "+i+(i===1?" (leftmost)":i===4?" (rightmost)":""),{box:true},{box:true},{box:true},{box:true}]);
    return {head:["Wire, left to right","+5 V","+12 V","-5 V","Ground"],rows:rows};}
  if(c.id==="bars-which"){const rows=[];for(let i=1;i<=rr(BARS).length;i++)rows.push(["Strip "+i,{box:true},{box:true},{box:true},{box:true},{box:true}]);
    return {head:["Strip (numbers on the map)","+5 V","+12 V","-5 V","Ground","None"],rows:rows};}
  if(c.id==="pin1-ends")return {head:["Chip","Left","Right","Top","Bottom"],   // one answer per chip: which end the notch or dot is at
    rows:[c.part].concat(c.also||[]).map(id=>[chipName(id),{box:true},{box:true},{box:true},{box:true}])};
  return null;
}
function buildTable(spec,parent){
  const t=h("table","ptable",null,parent), tb=h("tbody","",null,t);
  const hr=h("tr","",null,tb);
  spec.head.forEach(x=>h("th","",x,hr));
  spec.rows.forEach(r=>{
    const tr=h("tr","",null,tb);
    r.forEach((cell,i)=>{
      const td=h("td",i===0||(spec.head[i]==="Chip"&&cell!=="")?"first":"",typeof cell==="string"?cell:null,tr);
      if(cell&&cell.box)h("span","tick",null,td);
    });
  });
  return t;
}
function mapLegend(c,ids){
  if(c.id==="logic-refs")return "Board, top view. Dark: the repeated small logic chips and the two TIL119 chips.";
  const names=[];
  ids.forEach(id=>{
    const p=P[id];if(!p)return;
    const t=/^v\d$/.test(id)?"the video RAM chips (numbered as in the table)":mapLabel(p);
    if(names.indexOf(t)<0)names.push(t);
  });
  return "Board, top view. Dark: "+names.join(", ")+"."+(c.id==="bars-which"?" Strips are numbered by this sheet only.":"");
}

function sheetFor(c,idx,total,opt){
  opt=opt||{};
  const k=opt.k||1, lines=opt.lines==null?6:opt.lines;
  const s=h("section","psheet");s.setAttribute("data-check",c.id);
  const body=h("div","pbody",null,s);
  h("div","ptitle",c.title,body);
  const kl=h("div","pkind",null,body);
  h("span","pk",c.id==="plug-volts"?"Mains on, meter":CHECK_KINDS[c.kind],kl);
  h("span","pon",onBoardLine(c),kl);
  h("div","psafe",safetyLine(c.kind,c.id),body);
  h("div","psec","What to do",body);
  const ol=h("ol","psteps",null,body);
  splitSteps(c.how).forEach(t=>h("li","",t,ol));
  const ex=h("div","pexpect",null,body);
  h("span","pexl","What you should find: ",ex);
  ex.appendChild(document.createTextNode(c.expect));
  // the drawings: chips first, then the board map and the tick boxes
  const chips=chipPlan(c), figs=h("div","pfigs",null,body), items=[];
  // three or more whole chips: one caption under all of them instead of one each
  const shared=chips.length>=3&&chips.every(ch=>!halfOf(ch));
  chips.forEach(ch=>{
    const fig=h("div","pfig");fig.setAttribute("data-part",ch.part);
    const half=halfOf(ch);
    const svg=chipSvg(ch.part,ch.rect,ch.marks,{k:k,maxW:PAGE_W,half:half});
    fig.appendChild(svg);
    const cap=h("div","pfcap",null,fig);
    h("b","",chipName(ch.part)+(shared?"":". "),cap);
    if(!shared)cap.appendChild(document.createTextNode(chipCaption(ch.part,half)));
    const w=half?PAGE_W:Math.max(opt.compact?140:200,+svg.getAttribute("data-w"));
    fig.style.width=w+"pt";
    items.push({fig:fig,w:w,h:+svg.getAttribute("data-h")});
  });
  if(c.id==="plug-volts"){                          // the transformer's plug face, not a chip
    const fig=h("div","pfig");fig.setAttribute("data-part","plug");
    const svg=plugSvg(k);fig.appendChild(svg);
    const cap=h("div","pfcap",null,fig);
    h("b","","The blue transformer plug, looking at its face. ",cap);
    cap.appendChild(document.createTextNode("Pin numbers as moulded on the plug (read from your photo)."));
    const w=Math.max(200,+svg.getAttribute("data-w"));fig.style.width=w+"pt";
    items.push({fig:fig,w:w,h:+svg.getAttribute("data-h")});
  }
  const GAP=10, SIDEMIN=opt.compact?182:296;
  // Pack drawings into rows no wider than W. The side block (board map and tick boxes) goes into the first row with room.
  const pack=(list,W,withSide)=>{
    const rows=[];
    list.forEach(it=>{
      const row=rows[rows.length-1];
      if(row&&row.used+GAP+it.w<=W){row.items.push(it);row.used+=GAP+it.w;}
      else rows.push({items:[it],used:it.w});
    });
    if(withSide){
      let host=rows.find(r=>r.used+GAP+SIDEMIN<=W)||null;
      if(!host){host={items:[],used:0};rows.push(host);}
      host.side=host.items.length?W-host.used-GAP:W;
    }
    return rows;
  };
  const makeSide=(r,sideW)=>{
    const side=h("div","pside",null,r);side.style.width=sideW+"pt";
    const ids=mapIds(c), mapbox=h("div","pmapbox",null,side), mw=Math.min(chips.length?280:340,sideW);
    mapbox.style.width=sideW+"pt";
    const mo={strips:c.id==="bars-which"};
    if(c.id==="bars-which")mo.label=ids.filter(id=>id!=="bars");
    if(c.id==="logic-refs")mo.label=[];
    else if(c.id==="vram-bits"){mo.label=[];mo.numbers=vramOrder();}
    mapbox.appendChild(mapSvg(ids,mw,mo));
    const lg=h("div","pmaplegend",mapLegend(c,ids),mapbox);lg.style.maxWidth=Math.min(290,sideW)+"pt";
    const tickbox=h("div","pticks",null,mapbox);
    ["ok","diff","none"].forEach(key=>{
      const row2=h("div","ptrow",null,tickbox);row2.setAttribute("data-status",key);
      h("span","tick",null,row2);h("span","ptl",STATUS_NAME[key],row2);
    });
  };
  const fill=(rows,parent)=>rows.forEach(row=>{
    const r=h("div","pfrow",null,parent);
    row.items.forEach(it=>r.appendChild(it.fig));
    if(row.side!=null)makeSide(r,row.side);
  });
  // A very tall chip (a 40-pin one) goes in a column of its own, with everything else packed in the space beside it
  const tall=items.length>=2?items.find(it=>it.h>250&&items.every(o=>o===it||o.w<=PAGE_W-it.w-GAP)):null;
  if(tall){
    const r=h("div","pfrow",null,figs);
    r.appendChild(tall.fig);
    const col=h("div","pcol",null,r);
    fill(pack(items.filter(it=>it!==tall),PAGE_W-tall.w-GAP,true),col);
  }else fill(pack(items,PAGE_W,true),figs);
  if(shared){
    const notches=[...new Set(chips.map(ch=>LEGDIR[ch.part].notch))];
    h("div","pfcap",notches.length===1?"Every chip is drawn the way it sits on your board: notch at the "+notches[0]+".":"Every chip is drawn the way it sits on your board; the notch end is named on each.",figs);
  }
  const tb=TABLE_IDS[c.id]?tableFor(c):null;
  if(tb)buildTable(tb,body);
  // What is already known about this check goes in a full-width line above the writing lines: a note made in this browser, and what was found on the board (BOARD_RESULTS in index.html).
  {
    const rec=CHK[c.id], br=boardRes(c.id);
    if(rec&&(rec.s!=="none"||rec.n)){
      const nt=h("div","pnoted",null,body);
      h("b","","Already noted: ",nt);
      nt.appendChild(document.createTextNode(STATUS_NAME[rec.s]+(rec.n?". "+rec.n:"")));
    }
    if(br){
      const nb=h("div","pnoted",null,body);
      h("b","","Already noted: ",nb);
      nb.appendChild(document.createTextNode("On your board, "+br.date+": "+br.found));
    }
  }
  const ls=h("div","plines",null,body);
  for(let i=0;i<lines;i++){const ln=h("div","pline",i===0?"Notes: what you found:":null,ls);if(i===0)ln.classList.add("first");}
  const why=h("div","pwhy",null,body);h("b","","Why: ",why);why.appendChild(document.createTextNode(c.why));
  const ft=h("div","pfoot",null,s);
  h("span","",(idx+1)+" of "+total,ft);
  h("span","",c.id,ft);
  h("span","","TI-99/4A Motherboard Explorer",ft);
  return s;
}

/* ---------- Style: shared by the in-page print and the saved file ---------- */
const STYLE=[
 "@page{size:A4 portrait;margin:9mm}",
 ".pr-root{font-family:"+FONT+";color:#000;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact;line-height:1.25}",
 ".pr-root *{box-sizing:border-box}",
 ".pr-root .psheet{position:relative;width:192mm;height:278mm;overflow:hidden;background:#fff;color:#000;break-after:page;page-break-after:always}",
 ".pr-root .psheet:last-child{break-after:auto;page-break-after:auto}",
 ".pr-root .pbody{padding-bottom:20pt}",
 ".pr-root .ptitle{font-size:26pt;font-weight:700;line-height:1.1;margin:0 0 2pt}",
 ".pr-root .pkind{font-size:15pt;margin:0 0 3pt}",
 ".pr-root .pk{font-weight:700;border:1.5pt solid #000;padding:0 5pt;margin-right:8pt;white-space:nowrap}",
 ".pr-root .psafe{font-size:15pt;font-weight:700;margin:0 0 3pt}",
 ".pr-root .psec{font-size:17pt;font-weight:700;margin:4pt 0 1pt;border-bottom:1.5pt solid #000}",
 ".pr-root .psteps{font-size:16pt;line-height:1.15;margin:0;padding-left:22pt}",
 ".pr-root .psteps li{margin:0 0 1pt;padding-left:3pt}",
 ".pr-root .pexpect{font-size:16pt;line-height:1.15;font-weight:700;margin:4pt 0 0}",
 ".pr-root .pfigs{margin:4pt 0 0}",
 ".pr-root .pfrow{display:flex;gap:12pt;align-items:flex-start;margin:0 0 2pt}",
 ".pr-root .pfig{flex:none}",
  ".pr-root .pfcap{font-size:13pt;margin:1pt 0 0;line-height:1.2}",
 ".pr-root svg{display:block;max-width:100%}",
 ".pr-root .pcol{flex:none;display:flex;flex-direction:column;gap:4pt}",
 ".pr-root .pside{flex:none;display:flex;flex-wrap:wrap;gap:6pt 12pt;align-items:flex-start}",
 ".pr-root .pmapbox{flex:none}",
 ".pr-root .pmaplegend{font-size:13pt;margin:2pt 0 0;max-width:290pt}",
 ".pr-root .pticks{display:flex;flex-wrap:wrap;align-items:center;gap:3pt 8pt;margin:4pt 0 0}",
 ".pr-root .pexl{font-size:17pt;font-weight:700}",
 ".pr-root .pline.first{font-size:15pt;font-weight:700;line-height:20pt}",
 ".pr-root .ptrow{display:flex;align-items:center;gap:5pt}",
 ".pr-root .ptl{font-size:15pt}",
 ".pr-root .tick{display:inline-block;width:17pt;height:17pt;border:2pt solid #000;background:#fff;flex:none;vertical-align:middle}",
 ".pr-root .pnoted{font-size:15pt;width:100%}",
 ".pr-root .ptable{border-collapse:collapse;width:100%;font-size:15pt;margin:2pt 0 0}",
 ".pr-root .ptable th{font-weight:700;text-align:left;border:1.5pt solid #000;padding:2pt 5pt;font-size:15pt}",
 ".pr-root .ptable td{border:1.5pt solid #000;padding:1pt 5pt;height:22pt}",
 ".pr-root .ptable td.first{font-weight:700;white-space:nowrap}",
 ".pr-root .plines{margin:0}",
 ".pr-root .pline{height:21.5pt;border-bottom:1pt solid #000}",
 ".pr-root .pwhy{font-size:12pt;line-height:1.2;margin:5pt 0 0}",
 ".pr-root .pfoot{position:absolute;left:0;right:0;bottom:0;font-size:12pt;line-height:1.15;display:flex;justify-content:space-between;border-top:1pt solid #000;padding-top:2pt}",
 // in the saved file the sheets are shown as pages on a grey desk; printing removes all of that
 ".pr-file-body{margin:0;background:#8a8a8a;font-family:"+FONT+"}",
 ".pr-bar{background:#fff;color:#000;padding:10px 16px;font-size:16px;border-bottom:2px solid #000}",
 ".pr-bar button{font:600 18px "+FONT+";padding:8px 16px;margin-right:12px;background:#fff;color:#000;border:2px solid #000;border-radius:4px;cursor:pointer}",
 "@media screen{.pr-file .psheet{padding:10mm;box-sizing:content-box;margin:14px auto;box-shadow:0 0 6px #000}}",
 "@media print{.pr-bar{display:none}.pr-file-body{background:#fff}}"
].join("\n");
// Only for the page itself: the print container is hidden on screen, and while it is in use everything else is hidden from the printer
const PAGE_STYLE=[
 "#printroot{display:none}",
 "#printmeasure{position:absolute;left:-20000px;top:0;visibility:hidden;width:192mm}",
 "@media print{",
 " html.pr-on body>*:not(#printroot){display:none!important}",
 " html.pr-on{color-scheme:light!important}",
 " html.pr-on,html.pr-on body{background:#fff!important;margin:0!important;padding:0!important;height:auto!important;min-height:0!important;overflow:visible!important}",
 " html.pr-on #printroot{display:block!important}",
 "}"
].join("\n");
function addStyle(){
  if($("printstyle"))return;
  const st=h("style","",STYLE+"\n"+PAGE_STYLE,document.head);st.id="printstyle";
}

/* ---------- Building, fitting, printing, saving ---------- */
// Every sheet has to fit one page. Each sheet is built, measured, and if it spills the drawings are made a little smaller (never below 12 points between pins, 14 for a chip lying on its side).
// Whatever space is left over goes to more writing lines.
function measureHost(){
  let m=$("printmeasure");
  if(!m){m=h("div","pr-root",null,document.body);m.id="printmeasure";m.setAttribute("aria-hidden","true");}
  return m;
}
const spills=s=>s.querySelector(".pbody").offsetHeight>s.clientHeight-6||s.scrollWidth>s.clientWidth+1;   // content taller than the page, with a little to spare for printer differences
function fitSheet(c,idx,total,host){
  let s=null;
  const ks=[1.4,1.25,1.12,1,0.94,0.88,0.82,0.76,0.7], tries=[];   // drawings as big as the page allows, then smaller step by step
  [false,true].forEach(cp=>ks.forEach(k=>tries.push({k:k,compact:cp,lines:6})));   // the compact layout (narrow captions, small map beside the drawings) is the second choice
  for(let i=0;i<tries.length;i++){
    s=sheetFor(c,idx,total,tries[i]);host.appendChild(s);
    if(!spills(s))break;
    if(i<tries.length-1)host.removeChild(s);
  }
  if(spills(s)&&(TABLE_IDS[c.id]||s.querySelector(".pnoted"))){   // a sheet with a table (room to write already) or with an "Already noted" line (so less to write): use fewer ruled lines
    for(let n=5;n>=0&&spills(s);n--){const ls=s.querySelector(".plines"),last=ls.lastChild;if(!last)break;ls.removeChild(last);}
  }
  if(spills(s)&&s.querySelector(".pnoted")&&s.querySelector(".pwhy")){   // last resort on a check already settled on the board: the background "Why" goes, the result stays
    const w=s.querySelector(".pwhy");w.parentNode.removeChild(w);
  }
  s.setAttribute("data-fit",spills(s)?"spills":"ok");
  if(!spills(s)){                                    // use up spare room with more writing lines (up to 12)
    const ls=s.querySelector(".plines");
    for(let n=6;n<12;n++){const l=h("div","pline",null,ls);if(spills(s)){ls.removeChild(l);break;}}
  }
  host.removeChild(s);
  return s;
}
function buildSheets(ids){                          // -> array of finished sheet elements
  addStyle();
  const host=measureHost(), out=[];
  const want=ids==null?null:(Array.isArray(ids)?ids:[ids]);
  if(want){CHECKS.forEach((c,i)=>{if(want.indexOf(c.id)>=0)out.push(fitSheet(c,i,CHECKS.length,host));});}   // chosen checks: each keeps its place in the whole list
  else{                                              // "all": only the checks not yet settled, numbered 1 of N over those
    const todo=CHECKS.filter(c=>!chkSettled(c.id));
    todo.forEach((c,i)=>out.push(fitSheet(c,i,todo.length,host)));
  }
  host.remove();
  return out;
}
function clearRoot(){
  const r=$("printroot");if(r)r.remove();
  document.documentElement.classList.remove("pr-on");
}
function build(ids){                                // the print-only container: hidden on screen, the only thing shown when printing
  clearRoot();
  const sheets=buildSheets(ids);
  const root=h("div","pr-root",null,document.body);root.id="printroot";
  sheets.forEach(s=>root.appendChild(s));
  document.documentElement.classList.add("pr-on");
  return root;
}
function say(btn,text){                             // a short plain message next to the button that was pressed
  if(!btn||!btn.parentNode)return;
  let m=btn.parentNode.querySelector(".pr-msg");
  if(!m){m=h("span","note pr-msg");m.setAttribute("role","status");m.style.margin="0 0 0 8px";btn.parentNode.insertBefore(m,btn.nextSibling);}
  m.textContent=text||"";
}
const BLOCKED="Printing did not start here. Press \"Save sheets for printing\", then open the saved file in your browser and print it from there.";
function printNow(ids,btn){
  say(btn,"");
  try{
    build(ids);
    let started=false;
    const on=()=>{started=true;};
    window.addEventListener("beforeprint",on,{once:true});
    const done=()=>{window.removeEventListener("afterprint",done);clearRoot();};
    window.addEventListener("afterprint",done);
    window.print();
    window.removeEventListener("beforeprint",on);
    if(!started){window.removeEventListener("afterprint",done);clearRoot();say(btn,BLOCKED);}
  }catch(e){clearRoot();say(btn,BLOCKED);}
}
function fileHtml(ids){                             // a whole HTML page, with its style and drawings inside, that opens and prints in any browser
  const sheets=buildSheets(ids), root=h("div","pr-root pr-file");
  sheets.forEach(s=>root.appendChild(s));
  const bar=h("div","pr-bar");
  const b=h("button","",ids==null?"Print these sheets":"Print this sheet",bar);b.id="pr-go";b.type="button";
  h("span","","Sheets for A4 paper, portrait. In the print window choose A4 and portrait.",bar);
  const wrap=h("div","");wrap.appendChild(bar);wrap.appendChild(root);
  const script="document.getElementById('pr-go').addEventListener('click',function(){window.print();});";
  return "<!DOCTYPE html>\n<html lang=\"en-GB\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>TI-99/4A board checks, sheets for printing</title><style>"+
    STYLE+"</style></head><body class=\"pr-file-body\">"+wrap.outerHTML+"<script>"+script+"<\/script></body></html>\n";
}
async function saveSheets(btn){
  say(btn,"");
  let html;
  try{html=fileHtml(null);}catch(e){say(btn,"The sheets could not be made.");return;}
  const name="ti99-board-check-sheets.html", blob=new Blob([html],{type:"text/html;charset=utf-8"});
  let dl=null;
  try{dl=await SNAP_DL;}catch(e){}
  if(dl){
    try{await dl.save({filename:name,data:blob});say(btn,"Saved. Open the file in your browser and print it.");}
    catch(e){if(!(e&&e.code==="declined"))say(btn,"Saving is not available here.");}
    return;
  }
  const url=URL.createObjectURL(blob), a=document.createElement("a");   // plain browsers: an ordinary download
  a.href=url;a.download=name;a.hidden=true;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),4000);
  say(btn,"Saved. Open the file in your browser and print it.");
}

window.PRINTCHK={
  print:(id,btn)=>printNow(id==null?null:[id],btn),    // id null = all checks
  save:btn=>saveSheets(btn),
  build:build, clear:clearRoot, html:fileHtml, sheets:buildSheets,
  chipSvg:chipSvg, mapSvg:mapSvg, chipPlan:chipPlan, mapIds:mapIds, splitSteps:splitSteps, tableFor:tableFor,
  SECOND:SECOND, MAPALSO:MAPALSO, STYLE:STYLE
};
})();
