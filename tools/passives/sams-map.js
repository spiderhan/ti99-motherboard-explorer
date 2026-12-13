// Maps between SAMS photo-page pixels (200 dpi page images, pages 18, 20, 21, 22) and board units, using the same fit as guides.js.
// Usage: node tools/passives/sams-map.js toBoard <page> <x> <y>     -> board units
//        node tools/passives/sams-map.js toPage  <page> <ux> <uy>   -> page pixels
// board-top.jpg pixel = 2 x board unit.
const path=require('path'),fs=require('fs');
const F=require('../fit-sams-photo.js');
global.window=global;
const root=path.join(__dirname,'..','..');
const tips=JSON.parse(fs.readFileSync(path.join(root,'docs','sams','tips.json'),'utf8'));
const fit=F.fit(tips,F.chipPin1()), H=fit.H, Hi=F.inv3(H);
function T(page){return page==18?[[1,0,0],[0,1,0]]:tips.pageTransforms[String(page)].affine_page_to_p18;}
function toBoard(page,x,y){return F.apply(H,F.pageToP18(T(page),[x,y]));}
function toPage(page,ux,uy){const p=F.apply(Hi,[ux,uy]);const t=T(page);const a=t[0][0],b=t[0][1],c=t[0][2],d=t[1][0],e=t[1][1],f=t[1][2];
  const X=p[0]-c,Y=p[1]-f,det=a*e-b*d;return [(e*X-b*Y)/det,(a*Y-d*X)/det];}
module.exports={toBoard,toPage};
if(require.main===module){const [m,pg,x,y]=process.argv.slice(2);const r=(m==='toPage'?toPage:toBoard)(+pg,+x,+y);console.log(r.map(v=>v.toFixed(1)).join(' '));}
