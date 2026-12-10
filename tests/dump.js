const fs=require('fs');global.window=global;
const src=fs.readFileSync(__dirname+'/run.js','utf8');
// reuse the harness setup but dump PARTS after eval
const pre=src.split("try{")[0];
eval(pre);
// .parts.json: every part's rectangles. .legs.json: every leg of every chip as [{id,rect,pin,x,y}] in drawing units (1000 x 410), so it can be laid over the photo.
const code=fs.readFileSync(__dirname+'/.page-script.js','utf8')+";fs.writeFileSync(__dirname+'/.parts.json',JSON.stringify(PARTS.map(p=>({id:p.id,x:p.x,y:p.y,w:p.w,h:p.h,rects:p.rects||null,kind:p.kind}))));"
 +"const r3=v=>Math.round(v*1000)/1000;fs.writeFileSync(__dirname+'/.legs.json',JSON.stringify(allLegSpecs().map(l=>({id:l.id,rect:l.rect,pin:l.pin,x:r3(l.x),y:r3(l.y)}))));";
eval(code);console.log('dumped');
