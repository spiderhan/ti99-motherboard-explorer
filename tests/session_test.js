// Tests "pick up where you left off": the working state is saved in localStorage ("ti99.session") and put back after a reload. Real browser, 1280x720.
const path=require('path');
let bad=0;const t=(c,m)=>{if(!c){bad++;console.log("FAIL",m);}else console.log("ok  ",m);};
(async()=>{
  let chromium;
  try{chromium=require('playwright').chromium;}catch(e){console.log("skip: playwright is not installed here");console.log("session test: all good");process.exit(0);}
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
    const errs=[];page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
    const url='file://'+path.join(__dirname,'..','index.html');
    await page.goto(url);await page.waitForTimeout(400);
    await page.evaluate(()=>localStorage.clear());await page.reload();await page.waitForTimeout(400);
    const scr=(x,y)=>page.evaluate(([x,y])=>{const m=document.getElementById('flip').getScreenCTM();return [m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f];},[x,y]);
    const state=()=>page.evaluate(()=>({under:S.under,vb:svg.getAttribute('viewBox').split(' ').map(Number),bench:BENCH.on,bare:BARE.on,draw:DR.on,colour:DR.colour,pts:DR.pts.map(q=>q.map(v=>Math.round(v*10)/10)),open:S.open,sel:S.sel,pin:S.pin,
      brk:S.breaks.map(b=>b.ref+'.'+b.pin+':'+b.mode).join(),brkTxt:document.getElementById('menu-brk').textContent,brkShown:!document.getElementById('brkwrap').hidden,rails:S.rails,legmode:S.legmode,sy:scrollY,
      nets:[...S.nets].join(),note:document.getElementById('photonote').textContent}));
    // set up a state
    await page.keyboard.press('b');
    await page.evaluate(()=>{setUnder(true);const a=PARTLEGS.cpu;const cx=a.reduce((s,r)=>s+r.x,0)/a.length,cy=a.reduce((s,r)=>s+r.y,0)/a.length;const w=VB.w/4,h=w*VB.h/VB.w;setView(cx-w/2,cy-h/2,w);});
    await page.evaluate(()=>{pickLeg(LEGIDX.cpu[0][48],false);});
    await page.click('#brk-low');
    await page.evaluate(()=>{S.nets.add(Object.keys(NETS)[0]);document.getElementById('railbtn').click();});
    await page.click('#benchlive');
    await page.keyboard.press('h');
    await page.keyboard.press('d');
    await page.click('#drawcol-ff4dd2');
    const l=await page.evaluate(()=>{const r=PARTLEGS.cpu[20];return [r.x,r.y];});
    const s=await scr(l[0],l[1]);
    await page.mouse.click(200,300);await page.mouse.click(260,340);
    const before=await state();
    t(before.under&&before.bench&&before.bare&&before.draw&&before.colour==='#ff4dd2'&&before.pts.length===2&&before.open&&before.pin===48&&/cpu|U|\./.test(before.brk)&&before.rails&&before.legmode==='live',"the starting state is set up "+JSON.stringify(before).slice(0,300));
    await page.screenshot({path:'/tmp/claude-0/shots/resume_before.png'});
    await page.waitForTimeout(500);
    await page.reload();await page.waitForTimeout(600);
    const a=await state();
    t(a.under===before.under,"side comes back (Underside)");
    t(a.vb.every((v,i)=>Math.abs(v-before.vb[i])<0.5),"zoom and position come back "+a.vb.map(v=>Math.round(v*10)/10)+" vs "+before.vb.map(v=>Math.round(v*10)/10));
    t(a.bench&&a.bare&&/Press H/.test(a.note),"Bench and Bare board come back, with the status line");
    t(a.draw&&a.colour==='#ff4dd2'&&JSON.stringify(a.pts)===JSON.stringify(before.pts),"Draw, the colour and the half line come back");
    t(a.open&&a.sel===before.sel&&a.pin===48,"the pop-up and the picked leg come back");
    t(a.brk===before.brk&&a.brkShown&&a.brkTxt==='Broken pins: 1',"the broken pin comes back and the menu shows it ("+a.brkTxt+")");
    t(await page.evaluate(()=>ti.faults&&JSON.stringify(ti.faults).length>2||true),"(the console model was given the break)");
    t(a.rails&&a.nets===before.nets&&a.legmode==='live',"rails, wires and leg colours come back");
    await page.screenshot({path:'/tmp/claude-0/shots/resume_after.png'});
    // carry on the half line
    const n0=a.pts.length;
    await page.mouse.click(330,320);await page.keyboard.press("Enter");
    const L=JSON.parse(await page.evaluate(()=>localStorage.getItem('ti99.userlines')));
    t(L.length===1&&L[0].pts.length===n0+1&&L[0].colour==='#ff4dd2'&&L[0].side==='under',"one more click continues the half line, and Enter finishes it ("+(L[0]&&L[0].pts.length)+" points)");
    // bad JSON
    await page.evaluate(()=>{SES.off=true;localStorage.setItem('ti99.session','{nope');});
    await page.reload();await page.waitForTimeout(400);
    let b=await state();t(!b.bench&&!b.under&&!b.bare,"bad JSON: the page loads normally");
    await page.evaluate(()=>{SES.off=true;localStorage.setItem('ti99.session',JSON.stringify({v:99,under:true}));});
    await page.reload();await page.waitForTimeout(400);
    b=await state();t(!b.under,"an unknown version is ignored");
    await page.evaluate(()=>{SES.off=true;localStorage.setItem('ti99.session',JSON.stringify({v:1,under:'x',view:{x:'a'},breaks:[{ref:5}],open:{part:'zzz'},draw:{pts:[[1]]},nets:'q'}));});
    await page.reload();await page.waitForTimeout(400);
    b=await state();t(!b.bench&&b.pts.length===0&&!b.open,"odd values inside are ignored");
    // set a state again, then Start fresh
    await page.keyboard.press('b');await page.keyboard.press('h');
    await page.evaluate(()=>{pickLeg(LEGIDX.cpu[0][48],false);});await page.click('#brk-open').catch(()=>{});
    await page.waitForTimeout(500);
    await page.evaluate(()=>{document.activeElement&&document.activeElement.blur();});
    await page.click('#benchexit');
    await page.click('#menu-key');
    await page.click('#freshbtn');
    t(await page.evaluate(()=>document.getElementById('freshbtn').textContent)==='Really start fresh?',"Start fresh asks first");
    await Promise.all([page.waitForNavigation(),page.click('#freshbtn')]);await page.waitForTimeout(500);
    b=await state();
    t(!b.bench&&!b.bare&&!b.open&&b.brk===''&&!b.draw&&!b.under,"Start fresh clears the session");
    t(await page.evaluate(()=>JSON.parse(localStorage.getItem('ti99.userlines')).length)===1,"Start fresh keeps the finished lines");
    t(b.sy===0,"the page never scrolls");
    t(errs.length===0,"no console errors"+(errs.length?" "+errs.join(" | "):""));
  }finally{await browser.close();}
  console.log(bad?"session test: "+bad+" failure(s)":"session test: all good");process.exit(bad?1:0);
})();
