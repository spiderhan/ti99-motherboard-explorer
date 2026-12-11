// Builds docs/sams/guides.json and guides.js (window.SAMSGUIDE) from docs/sams/tips.json and the fit in tools/fit-sams-photo.js.
// Usage: node tools/build-sams-guides.js
// What goes in: for each small part SAMS's photo pages 20 and 22 label with a leader line, the part of that line that is still unseen
// (from where the line stops being visible, onward to where it leaves the board outline), in board units; the two candidate leg points for
// each transistor leg from page 18; and the fit numbers. Only numbers: no picture of SAMS is stored anywhere.
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const F=require('./fit-sams-photo.js');
global.window=global;
const NETS=require(path.join(root,'nets.js'));
const tips=JSON.parse(fs.readFileSync(path.join(root,'docs','sams','tips.json'),'utf8'));

// The board outline, read from index.html so there is one copy of it
const edgeText=/const BOARD_EDGE="([^"]+)"/.exec(fs.readFileSync(path.join(root,'index.html'),'utf8'))[1];
const EDGE=edgeText.trim().split(/\s+/).map(s=>s.split(',').map(Number));

// Where the ray A + t*(B-A), t >= 0, is inside the outline: a list of [t_in, t_out] stretches (B-A has length 1 here)
function insideStretches(A,D){
  const ts=[];
  for(let i=0;i<EDGE.length;i++){
    const P=EDGE[i],Q=EDGE[(i+1)%EDGE.length],ex=Q[0]-P[0],ey=Q[1]-P[1], den=D[0]*ey-D[1]*ex;
    if(Math.abs(den)<1e-12)continue;
    const t=((P[0]-A[0])*ey-(P[1]-A[1])*ex)/den, u=((P[0]-A[0])*D[1]-(P[1]-A[1])*D[0])/den;
    if(u>=0&&u<1)ts.push(t);
  }
  ts.sort((a,b)=>a-b);
  const inside=t=>inPoly([A[0]+D[0]*t,A[1]+D[1]*t]);
  const cuts=[-1e9].concat(ts.filter(t=>t>0),[1e9]), out=[];
  for(let i=0;i<cuts.length-1;i++){
    const a=Math.max(0,cuts[i]),b=cuts[i+1];if(b<=a)continue;
    const mid=Math.min((a+b)/2,a+1e6);if(inside(mid))out.push([a,b>1e8?a:b]);
  }
  return out;
}
function inPoly(p){let c=false;for(let i=0,j=EDGE.length-1;i<EDGE.length;j=i++){const a=EDGE[i],b=EDGE[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])c=!c;}return c;}
const r1=v=>Math.round(v*10)/10;

const pin1=F.chipPin1(), fit=F.fit(tips,pin1);
const H=fit.H;
const inv=F.inv3(H);
const toU=p18=>F.apply(H,p18);

const out={source:"Numbers measured by eye and by program from SAMS ComputerFacts pages 18, 20 and 22 (photos of the same board model, maybe another revision). Page 18 pixels at 200 dpi are fitted to our board units from the chips whose U number and pin 1 end are known. The leader lines of pages 20 and 22 stop being visible before they reach the part, so each guide is the line from that visible end onward to where it leaves the board. No SAMS picture is stored.",
  fit:{}, g:{}, q:{}, skipped:[]};
out.fit={H:H.map(r=>r.map(v=>+v.toPrecision(9))),n:fit.n,median:r1(fit.median),worst:r1(fit.worst),
  perChip:Object.fromEntries(fit.pairs.map(p=>[p.ref,r1(p.err)])),
  dropped:fit.dropped.map(d=>({ref:d.ref,err:r1(d.err)})),
  note:"SAMS's board may be a different revision from this one. Where SAMS and our drawing disagree on which of two chips is U608/U609 or U504/U505, the guides do not depend on it."};

// Guides from pages 20 and 22
const known=ref=>!!NETS.parts[ref];
for(const p of tips.parts){
  if(p.page!==20&&p.page!==22)continue;
  if(!known(p.label)){out.skipped.push(p.label+' (page '+p.page+'): not in the wiring list');continue;}
  const T=tips.pageTransforms[String(p.page)].affine_page_to_p18;
  const vis=p.page_xy, dir=p.leader_dir_page;
  if(!vis||!dir){out.skipped.push(p.label+': no leader direction');continue;}
  const far=[vis[0]+dir[0]*1500,vis[1]+dir[1]*1500];
  const A=toU(F.pageToP18(T,vis)), B=toU(F.pageToP18(T,far));
  const len=Math.hypot(B[0]-A[0],B[1]-A[1]), D=[(B[0]-A[0])/len,(B[1]-A[1])/len];
  const st=insideStretches(A,D);
  if(!st.length){out.skipped.push(p.label+' (page '+p.page+'): the line is off the board');continue;}
  const a=st[0][0], b=st[0][1];
  const a0=[A[0]+D[0]*a,A[1]+D[1]*a], b0=[A[0]+D[0]*b,A[1]+D[1]*b];
  out.g[p.label]={pg:p.page,c:p.conf,a:[r1(a0[0]),r1(a0[1])],b:[r1(b0[0]),r1(b0[1])],len:r1(b-a),
    ps:[r1(vis[0]),r1(vis[1])],pd:[+dir[0].toFixed(5),+dir[1].toFixed(5)],p0:p.leader_start_page.map(r1)};
}
// Transistor legs from page 18 (the tip, and the other end of the taper when it is different)
for(const p of tips.parts){
  if(p.page!==18||p.kind!=='leg')continue;
  if(!known(p.label)){out.skipped.push(p.label+': not in the wiring list');continue;}
  const pts=[[p.x,p.y]];if(p.tip_alt&&(Math.abs(p.tip_alt[0]-p.x)>0.5||Math.abs(p.tip_alt[1]-p.y)>0.5))pts.push(p.tip_alt);
  const u=pts.map(q=>toU(q)).map(q=>[r1(q[0]),r1(q[1])]);
  (out.q[p.label]=out.q[p.label]||{})[p.leg]={c:p.conf,u:u,p18:pts.map(q=>[r1(q[0]),r1(q[1])])};
}
out.counts={guides:Object.keys(out.g).length,transistors:Object.keys(out.q).length,skipped:out.skipped.length};

fs.writeFileSync(path.join(root,'docs','sams','guides.json'),JSON.stringify(out,null,1));
const js="/* SAMS photo guide lines for placing the small parts. GENERATED by tools/build-sams-guides.js from docs/sams/tips.json: do not edit by hand. Numbers only, no picture. */\n(function(){\nvar G="+JSON.stringify(out)+";\nif(typeof window!=='undefined')window.SAMSGUIDE=G;\nif(typeof module!=='undefined'&&module.exports)module.exports=G;\n})();\n";
fs.writeFileSync(path.join(root,'guides.js'),js);
console.log('fit: '+fit.n+' chips, median '+out.fit.median+', worst '+out.fit.worst);
console.log('guides: '+out.counts.guides+', transistors with legs: '+out.counts.transistors+', skipped: '+out.skipped.length);
console.log(out.skipped.join('\n'));
const lens=Object.values(out.g).map(g=>g.len).sort((a,b)=>a-b);console.log('guide length units: min '+lens[0]+' median '+lens[lens.length>>1]+' max '+lens[lens.length-1]);
