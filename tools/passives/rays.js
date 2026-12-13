// Every SAMS leader line as a ray in board units: {ref:{page,A:[x,y],D:[dx,dy]}} (A = label end of the line, D = unit direction toward the part)
const fs=require('fs'),path=require('path');const M=require('./sams-map.js');
const root=path.join(__dirname,'..','..');
const tips=JSON.parse(fs.readFileSync(path.join(root,'docs','sams','tips.json'),'utf8'));
const out={};
function add(ref,page,s,d){const A=M.toBoard(page,s[0],s[1]),B=M.toBoard(page,s[0]+d[0]*1500,s[1]+d[1]*1500);const L=Math.hypot(B[0]-A[0],B[1]-A[1]);out[ref]={page,A,D:[(B[0]-A[0])/L,(B[1]-A[1])/L],startPage:s,dirPage:d};}
for(const p of tips.parts){if((p.page===20||p.page===22)&&p.leader_start_page&&p.leader_dir_page&&p.kind==='part')add(p.label,p.page,p.leader_start_page,p.leader_dir_page);}
const t5=JSON.parse(fs.readFileSync(path.join(root,'docs','passives','p21-rays.json'),'utf8'));
for(const r in t5){const v=t5[r];add(r,21,v.start,[Math.cos(v.ang),Math.sin(v.ang)]);}
module.exports=out;
if(require.main===module)fs.writeFileSync(path.join(root,'docs','passives','rays.json'),JSON.stringify(out));
