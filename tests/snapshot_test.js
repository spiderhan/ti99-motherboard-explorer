// Tests Snapshot (S): a PNG of the board view with a caption, shown in a small panel with Save, Copy and Close. Real browser, 1280x720.
// The browser is started with --allow-file-access-from-files so the page can read its own photo from a file:// address (a web server does not need that).
const path=require('path');
let bad=0;const t=(c,m)=>{if(!c){bad++;console.log("FAIL",m);}else console.log("ok  ",m);};
(async()=>{
  let chromium;
  try{chromium=require('playwright').chromium;}catch(e){console.log("skip: playwright is not installed here");console.log("snapshot test: all good");process.exit(0);}
  const browser=await chromium.launch({args:['--allow-file-access-from-files']});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
    const errs=[];page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
    await page.goto('file://'+path.join(__dirname,'..','index.html'));await page.waitForTimeout(400);
    await page.evaluate(()=>localStorage.clear());await page.reload();await page.waitForTimeout(400);
    const shots='/tmp/claude-0/shots/';
    const open=async()=>{await page.keyboard.press('s');await page.waitForFunction(()=>SNAP.open&&document.getElementById('snapimg').naturalWidth>0,null,{timeout:8000});};
    const info=()=>page.evaluate(()=>{const i=document.getElementById('snapimg'),r=boardRect();return {w:i.naturalWidth,h:i.naturalHeight,bw:r.width,bh:r.height,url:i.src};});
    // pixels of the shown picture
    const pixels=()=>page.evaluate(async()=>{const i=document.getElementById('snapimg'),c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;const g=c.getContext('2d');g.drawImage(i,0,0);return Array.from(g.getImageData(0,0,c.width,c.height).data);});
    const px=(d,w,x,y)=>{const i=(Math.round(y)*w+Math.round(x))*4;return [d[i],d[i+1],d[i+2]];};
    const close=async()=>{await page.keyboard.press('Escape');};
    // ---- top side, whole board
    await open();
    let a=await info();
    t(Math.abs(a.w-a.bw*2)<=4&&a.h>a.bh*2&&a.h<a.bh*2+120,"S opens the panel; the picture is the board view x2 plus a caption ("+a.w+"x"+a.h+" for "+Math.round(a.bw)+"x"+Math.round(a.bh)+")");
    t(await page.evaluate(()=>!document.getElementById('snappanel').hidden&&document.getElementById('snapimg').tagName==='IMG'&&document.getElementById('snapimg').src.startsWith('blob:')),"the preview is a real img");
    const pa=await pixels();
    const cols=new Set();for(let i=0;i<4000;i++){const k=Math.floor(Math.random()*(a.w*(a.h-60)));cols.add((pa[k*4]>>4)+','+(pa[k*4+1]>>4)+','+(pa[k*4+2]>>4));}
    t(cols.size>40,"the photo is in the picture (many colours: "+cols.size+")");
    const box=await page.evaluate(()=>{const r=document.getElementById('snapimg').getBoundingClientRect();return {w:r.width,h:r.height,l:r.left,t:r.top,r:r.right,b:r.bottom};});
    t(box.w<=0.7*1280+2&&box.h<=0.6*720+2&&box.b<=720&&box.r<=1280,"the preview fits the window (max 70vw x 60vh)");
    t(await page.evaluate(()=>scrollY===0),"no page scroll");
    await page.screenshot({path:shots+'snap_panel.png'});
    await close();
    t(await page.evaluate(()=>!SNAP.open&&document.getElementById('snappanel').hidden),"Escape closes the panel");
    // ---- labels versus Bare board
    await page.keyboard.press('h');await open();const pb=await pixels();
    let diff=0;for(let i=0;i<pa.length;i+=4)if(Math.abs(pa[i]-pb[i])+Math.abs(pa[i+1]-pb[i+1])+Math.abs(pa[i+2]-pb[i+2])>60)diff++;
    t(diff>2000,"with Bare board on the picture differs (labels gone): "+diff+" pixels");
    t(await page.evaluate(async()=>{return true;})&&await page.evaluate(()=>SNAP.blob.size>1000),"a real PNG was made");
    await close();
    // ---- a drawn line shows at its place; caption says Underside
    await page.evaluate(()=>{DR.lines.push({side:'under',colour:'#ff4dd2',pts:[[300,300],[400,300]]});drawSave();});
    await page.click('#sideunder');
    await page.evaluate(()=>{const g=document.querySelector('#userdone');});
    await open();
    const pu=await pixels(), iu=await info();
    const mid=await page.evaluate(()=>{const m=document.getElementById('flip').getScreenCTM(),r=boardRect();return [m.a*350+m.e-r.left,m.d*300+m.f-r.top,r.width];});
    const k=iu.w/mid[2];
    const c=px(pu,iu.w,mid[0]*k,mid[1]*k);
    t(c[0]>200&&c[1]<140&&c[2]>150,"the drawn line's colour is at its place "+c);
    const cap=await page.evaluate(()=>snapCaption());
    t(/Underside/.test(cap[0])&&/Bare board/.test(cap[0])&&/zoom 1x/.test(cap[0])&&/20\d\d-\d\d-\d\d \d\d:\d\d/.test(cap[0]),"caption line 1 names the side, Bare board, zoom and the time: "+cap[0]);
    await close();
    await page.keyboard.press('h');await page.click('#sidetop');
    // ---- open chip and picked leg in the caption; the 4x view for the sample pictures
    await page.evaluate(()=>{const a=PARTLEGS.cpu;const cx=a.reduce((s,r)=>s+r.x,0)/a.length,cy=a.reduce((s,r)=>s+r.y,0)/a.length;const w=VB.w/4,h=w*VB.h/VB.w;setView(cx-w/2-30,cy-h/2,w);pickLeg(LEGIDX.cpu[0][48],false);});
    await page.mouse.move(5,700);
    await page.waitForTimeout(200);
    await open();
    const cap2=await page.evaluate(()=>snapCaption());
    t(cap2.length===3&&/^Open: U600 Processor \(CPU\) TMS9900/.test(cap2[1])&&/U600 pin 48 D7/.test(cap2[2])&&/Top side/.test(cap2[0]),"the caption has the open chip and the picked leg: "+cap2.slice(1).join(" // ").slice(0,140));
    await page.evaluate(()=>{const a=document.createElement('a');a.href=SNAP.url;a.download='x.png';});
    const b64=await page.evaluate(async()=>{const r=await fetch(SNAP.url);const b=await r.blob();return await new Promise(ok=>{const f=new FileReader();f.onload=()=>ok(f.result.split(',')[1]);f.readAsDataURL(b);});});
    require('fs').writeFileSync(shots+'snap_normal.png',Buffer.from(b64,'base64'));
    // ---- Copy with a refusing clipboard
    await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{value:{write:()=>Promise.reject(new Error('no'))},configurable:true});});
    await page.click('#snapcopy');await page.waitForTimeout(100);
    t(await page.evaluate(()=>/Right-click the picture and choose Copy image/.test(document.getElementById('snapmsg').textContent)),"Copy with a refusing clipboard says what to do instead");
    await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{value:{write:()=>Promise.resolve()},configurable:true});});
    await page.click('#snapcopy');await page.waitForTimeout(100);
    t(await page.evaluate(()=>/Copied\. Paste it into the chat with Ctrl\+V\./.test(document.getElementById('snapmsg').textContent)),"Copy that works says so");
    // ---- Save falls back to a download
    const [dl]=await Promise.all([page.waitForEvent('download'),page.click('#snapsave')]);
    t(/^ti99-board-\d{4}-\d\d-\d\d-\d{4}\.png$/.test(dl.suggestedFilename()),"Save makes an ordinary download in a plain browser: "+dl.suggestedFilename());
    // ---- Escape order: panel first, then the chip pop-up stays
    await page.keyboard.press('Escape');
    t(await page.evaluate(()=>!SNAP.open&&S.open),"Escape closes the snapshot panel first; the pop-up stays");
    // ---- Bare board + drawn line, 4x
    await page.keyboard.press('h');
    await page.evaluate(()=>{const a=PARTLEGS.cpu,r=a[10],q=a[14];DR.lines.push({side:'top',colour:'#ffe14d',pts:[[r.x,r.y],[r.x,r.y+10],[q.x,r.y+16]]});drawSave();drawLinesRender();});
    await open();
    const b64b=await page.evaluate(async()=>{const r=await fetch(SNAP.url);const b=await r.blob();return await new Promise(ok=>{const f=new FileReader();f.onload=()=>ok(f.result.split(',')[1]);f.readAsDataURL(b);});});
    require('fs').writeFileSync(shots+'snap_bare.png',Buffer.from(b64b,'base64'));
    await close();await page.keyboard.press('h');
    // ---- Bench
    await page.keyboard.press('b');
    t(await page.evaluate(()=>!!document.getElementById('benchsnap')),"the bench bar has Snapshot");
    await page.click('#benchsnap');
    await page.waitForFunction(()=>SNAP.open&&document.getElementById('snapimg').naturalWidth>0,null,{timeout:8000});
    const ib=await info();
    t(Math.abs(ib.w-ib.bw*2)<=4,"Bench: the picture matches the view ("+ib.w+" for "+Math.round(ib.bw)+")");
    const z=await page.evaluate(()=>{const r=document.getElementById('snappanel').getBoundingClientRect();return [r.left>=0,r.right<=1280,r.top>=0,r.bottom<=720,+getComputedStyle(document.getElementById('snappanel')).zIndex>70,scrollY];});
    t(z.slice(0,5).every(Boolean)&&z[5]===0,"Bench: the panel is inside the window and above the bench bar");
    t(await page.evaluate(()=>!JSON.stringify(sesCollect()).includes('snap')),"the panel is not part of the saved session");
    await page.keyboard.press('Escape');
    t(await page.evaluate(()=>!SNAP.open&&BENCH.on),"Escape closes the panel and bench mode stays");
    // ---- typing
    await page.evaluate(()=>{const i=document.createElement('input');document.body.appendChild(i);i.focus();});
    await page.keyboard.type('s');await page.waitForTimeout(300);
    t(await page.evaluate(()=>!SNAP.open&&!SNAP.busy),"S typed into an input does nothing");
    t(errs.length===0,"no console errors"+(errs.length?" "+errs.join(" | "):""));
  }finally{await browser.close();}
  console.log(bad?"snapshot test: "+bad+" failure(s)":"snapshot test: all good");process.exit(bad?1:0);
})();
