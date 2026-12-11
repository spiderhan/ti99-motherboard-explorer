// Fits SAMS ComputerFacts page 18 (a photo of the same board model) onto our board drawing.
// Usage: node tools/fit-sams-photo.js [--json out.json]
// Input: docs/sams/tips.json (numbers we measured by eye and by program from SAMS page 18; no picture is stored).
// Method: pair each page-18 "pin 1" tip (confidence clear or probable) with the drawing position of that chip's pin 1, fit a 3x3 homography
// (page-18 pixels -> board units, direct linear transform with normalised points), drop the worst pair while it is more than 6 units out, repeat.
// The pin-1 places come from the page's own leg code (legPos / legRefOf in index.html), run here with a dummy page.
// Exports (when required): fit(), toBoard(), toPage18(), and the page's chip list. Nothing here uses a library.
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');

// ---- small linear algebra: 3x3 matrices, a Jacobi eigen solver for the symmetric 9x9 DLT matrix
const mul3=(A,B)=>A.map((r,i)=>[0,1,2].map(j=>r[0]*B[0][j]+r[1]*B[1][j]+r[2]*B[2][j]));
function inv3(m){
  const [a,b,c,d,e,f,g,h,i]=[].concat(...m), det=a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g);
  return [[(e*i-f*h)/det,(c*h-b*i)/det,(b*f-c*e)/det],[(f*g-d*i)/det,(a*i-c*g)/det,(c*d-a*f)/det],[(d*h-e*g)/det,(b*g-a*h)/det,(a*e-b*d)/det]];
}
function jacobi(S){                                   // eigenvalues and vectors of a symmetric matrix (columns of V)
  const n=S.length,A=S.map(r=>r.slice()),V=A.map((r,i)=>r.map((_,j)=>i===j?1:0));
  for(let sweep=0;sweep<60;sweep++){
    let off=0;for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)off+=A[i][j]*A[i][j];
    if(off<1e-22)break;
    for(let p=0;p<n;p++)for(let q=p+1;q<n;q++){
      if(Math.abs(A[p][q])<1e-300)continue;
      const th=(A[q][q]-A[p][p])/(2*A[p][q]), t=Math.sign(th||1)/(Math.abs(th)+Math.sqrt(th*th+1)), c=1/Math.sqrt(t*t+1), s=t*c;
      for(let k=0;k<n;k++){const akp=A[k][p],akq=A[k][q];A[k][p]=c*akp-s*akq;A[k][q]=s*akp+c*akq;}
      for(let k=0;k<n;k++){const apk=A[p][k],aqk=A[q][k];A[p][k]=c*apk-s*aqk;A[q][k]=s*apk+c*aqk;}
      for(let k=0;k<n;k++){const vkp=V[k][p],vkq=V[k][q];V[k][p]=c*vkp-s*vkq;V[k][q]=s*vkp+c*vkq;}
    }
  }
  return {vals:A.map((r,i)=>r[i]),V};
}
// Normalisation: move the centroid to 0 and scale so the mean distance from it is sqrt(2)
function normaliser(pts){
  const n=pts.length,cx=pts.reduce((s,p)=>s+p[0],0)/n,cy=pts.reduce((s,p)=>s+p[1],0)/n;
  const md=pts.reduce((s,p)=>s+Math.hypot(p[0]-cx,p[1]-cy),0)/n, k=Math.SQRT2/(md||1);
  return [[k,0,-k*cx],[0,k,-k*cy],[0,0,1]];
}
const apply=(H,p)=>{const w=H[2][0]*p[0]+H[2][1]*p[1]+H[2][2];return [(H[0][0]*p[0]+H[0][1]*p[1]+H[0][2])/w,(H[1][0]*p[0]+H[1][1]*p[1]+H[1][2])/w];};
function dlt(src,dst){                                // homography taking src[i] to dst[i], least squares
  const Ts=normaliser(src),Td=normaliser(dst),rows=[];
  src.forEach((s,i)=>{const a=apply(Ts,s),b=apply(Td,dst[i]);
    rows.push([-a[0],-a[1],-1,0,0,0,b[0]*a[0],b[0]*a[1],b[0]]);
    rows.push([0,0,0,-a[0],-a[1],-1,b[1]*a[0],b[1]*a[1],b[1]]);});
  const M=Array.from({length:9},()=>new Array(9).fill(0));
  rows.forEach(r=>{for(let i=0;i<9;i++)for(let j=0;j<9;j++)M[i][j]+=r[i]*r[j];});
  const {vals,V}=jacobi(M);let k=0;for(let i=1;i<9;i++)if(vals[i]<vals[k])k=i;
  const h=V.map(r=>r[k]), Hn=[h.slice(0,3),h.slice(3,6),h.slice(6,9)];
  const H=mul3(mul3(inv3(Td),Hn),Ts), s=H[2][2];
  return H.map(r=>r.map(v=>v/s));
}

// ---- the page's own pin-1 places, in board units, for every chip whose U number is known
function chipPin1(){
  global.window=global;
  const mk=()=>new Proxy(function(){}, {get:(t,k)=>k==='length'?0:k===Symbol.toPrimitive?()=>'' :mk(),apply:()=>mk(),set:()=>true,construct:()=>mk()});
  global.document={getElementById:()=>mk(),createElementNS:()=>mk(),createElement:()=>mk(),querySelectorAll:()=>[],createTextNode:()=>mk(),addEventListener(){}};
  global.requestAnimationFrame=()=>{};global.localStorage={getItem:()=>null,setItem(){}};global.matchMedia=()=>({matches:false});
  require(path.join(root,'pins.js'));global.TI99=require(path.join(root,'core.js'));require(path.join(root,'nets.js'));
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),sc=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  const code=sc[sc.length-1][1]+";globalThis.__chips=PARTS.filter(p=>p.kind==='chip'&&LEGDIR[p.id]).map(p=>rr(p).map((r,i)=>({id:p.id,rect:i,ref:legRefOf(p,i),sure:!!LEGDIR[p.id].sure,pin1:legPos(p.id,i,1)}))).reduce((a,b)=>a.concat(b),[]);";
  (0,eval)(code);
  const out={};
  globalThis.__chips.forEach(c=>{if(c.ref)out[c.ref]={id:c.id,rect:c.rect,sure:c.sure,x:c.pin1.x,y:c.pin1.y};});
  return out;
}

function fit(tips,pin1,opts){
  opts=opts||{};const limit=opts.limit||6;
  // pairs: page-18 pin 1 tips, clear or probable, chip known, pin-1 end confirmed on our drawing
  let pairs=tips.parts.filter(p=>p.page===18&&p.kind==='pin1'&&(p.conf==='clear'||p.conf==='probable')&&pin1[p.label]&&pin1[p.label].sure)
    .map(p=>({ref:p.label,conf:p.conf,src:[p.x,p.y],dst:[pin1[p.label].x,pin1[p.label].y]}));
  // Start from the biggest group of pairs that agree with each other: try every set of 4 pairs, fit it, and count the pairs within the limit.
  // (Dropping the worst pair of a fit that already holds bad pairs can throw out good ones, so we do not start that way.)
  const allPairs=pairs.slice();let best=[];
  const idx=[];for(let a=0;a<allPairs.length;a++)for(let b=a+1;b<allPairs.length;b++)for(let c=b+1;c<allPairs.length;c++)for(let d=c+1;d<allPairs.length;d++){
    const sub=[a,b,c,d].map(i=>allPairs[i]), Hs=dlt(sub.map(p=>p.src),sub.map(p=>p.dst));
    if(!Hs.every(r=>r.every(isFinite)))continue;
    const inl=allPairs.filter(p=>{const q=apply(Hs,p.src);return Math.hypot(q[0]-p.dst[0],q[1]-p.dst[1])<=limit;});
    if(inl.length>best.length)best=inl;
  }
  pairs=best.length>=6?best:allPairs;
  // Then the usual loop: refit on the kept pairs and drop the worst while it is over the limit.
  const dropped=allPairs.filter(p=>pairs.indexOf(p)<0).map(p=>({ref:p.ref,err:null}));let H=null;
  for(;;){
    H=dlt(pairs.map(p=>p.src),pairs.map(p=>p.dst));
    pairs.forEach(p=>{const q=apply(H,p.src);p.err=Math.hypot(q[0]-p.dst[0],q[1]-p.dst[1]);});
    const worst=pairs.reduce((a,b)=>b.err>a.err?b:a);
    if(worst.err<=limit||pairs.length<=6)break;
    dropped.push({ref:worst.ref,err:worst.err});pairs=pairs.filter(p=>p!==worst);
  }
  dropped.forEach(d=>{const t=allPairs.find(p=>p.ref===d.ref),q=apply(H,t.src);d.err=Math.hypot(q[0]-t.dst[0],q[1]-t.dst[1]);});
  const errs=pairs.map(p=>p.err).sort((a,b)=>a-b), med=errs.length%2?errs[(errs.length-1)/2]:(errs[errs.length/2-1]+errs[errs.length/2])/2;
  // the dropped chips and the other known chips, measured against the final fit, for the report
  const others=tips.parts.filter(p=>p.page===18&&p.kind==='pin1'&&pin1[p.label]&&!pairs.some(q=>q.ref===p.label)).map(p=>{
    const q=apply(H,[p.x,p.y]),d=pin1[p.label];return {ref:p.label,conf:p.conf,sure:d.sure,err:Math.hypot(q[0]-d.x,q[1]-d.y)};});
  // how close to affine: the perspective terms times the board size
  return {H,pairs,dropped,others,median:med,worst:errs[errs.length-1],n:pairs.length};
}
const toBoard=(H,p)=>apply(H,p);
const toPage18=(H,p)=>apply(inv3(H),p);
// pages 20, 21, 22 pixels -> page 18 pixels, then to board units
const pageToP18=(T,p)=>[T[0][0]*p[0]+T[0][1]*p[1]+T[0][2],T[1][0]*p[0]+T[1][1]*p[1]+T[1][2]];
module.exports={dlt,apply,inv3,fit,chipPin1,toBoard,toPage18,pageToP18};

if(require.main===module){
  const tips=JSON.parse(fs.readFileSync(path.join(root,'docs','sams','tips.json'),'utf8'));
  const pin1=chipPin1(), r=fit(tips,pin1);
  const r1=v=>Math.round(v*10)/10;
  console.log('pairs used: '+r.n+'   median '+r1(r.median)+' units   worst '+r1(r.worst)+' units   (1 unit = 1/64 inch)');
  console.log('per chip (units):');r.pairs.slice().sort((a,b)=>a.err-b.err).forEach(p=>console.log('  '+p.ref+'  '+p.conf+'  '+r1(p.err)));
  console.log('dropped as outliers: '+(r.dropped.map(d=>d.ref+' '+r1(d.err)).join(', ')||'none'));
  console.log('other chips against the final fit (not used in it):');r.others.forEach(o=>console.log('  '+o.ref+'  '+o.conf+(o.sure?'':'  (pin 1 end not confirmed on our drawing)')+'  '+r1(o.err)));
  console.log('H (page 18 px -> board units): '+JSON.stringify(r.H.map(a=>a.map(v=>+v.toPrecision(9)))));
  const ix=process.argv.indexOf('--json');if(ix>0)fs.writeFileSync(process.argv[ix+1],JSON.stringify({H:r.H,median:r.median,worst:r.worst,n:r.n,pairs:r.pairs.map(p=>({ref:p.ref,err:p.err})),dropped:r.dropped}));
}
