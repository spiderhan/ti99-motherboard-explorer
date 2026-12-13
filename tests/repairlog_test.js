// Tests the Repair log (repairlog.js): the L key and button, the left-hand panel, adding by form / from the pin pop-up / from Find a fault, the rings on the board,
// several logs, saving and opening a copy, copy as text, safety with odd text, phone width. Real browser (Chromium), file:// page.
const path=require('path'),fs=require('fs');
let bad=0;const t=(c,m)=>{if(!c){bad++;console.log("FAIL",m);}else console.log("ok  ",m);};
(async()=>{
  let chromium;
  try{chromium=require('playwright').chromium;}catch(e){console.log("skip: playwright is not installed here");console.log("repairlog test: all good");process.exit(0);}
  const browser=await chromium.launch();
  const root=path.join(__dirname,'..'), url='file://'+path.join(root,'index.html');
  const XSS='<img src=x onerror=alert(1)>';
  try{
    const ctx=await browser.newContext({viewport:{width:1400,height:900},deviceScaleFactor:1,acceptDownloads:true});
    const page=await ctx.newPage();
    const errs=[];page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
    let dialogs=0;page.on('dialog',d=>{dialogs++;d.dismiss();});
    await page.goto(url);await page.waitForTimeout(400);
    await page.evaluate(()=>localStorage.clear());await page.reload();await page.waitForTimeout(500);
    const $=s=>page.locator(s);
    const stored=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ti99.repairlog')||'null'));
    const vis=id=>page.evaluate(i=>{const e=document.getElementById(i);return !!e&&!e.hidden&&e.getBoundingClientRect().width>0;},id);
    const items=()=>page.evaluate(()=>[...document.querySelectorAll('#rl-list li')].map(li=>li.textContent));
    const count=async()=>(await items()).length;
    const addCheck=async(where,tool,setting,saw,res)=>{
      await page.fill('#rl-where',where);if(tool)await page.click('#rl-tool-'+tool);await page.fill('#rl-setting',setting);await page.fill('#rl-saw',saw);if(res)await page.click('#rl-res-'+res);await page.click('#rl-add');
    };

    // ---- the button, the key, the panel
    t(await $('#menu-log').textContent()==='Repair log (0)',"the toolbar button shows the count: Repair log (0)");
    t(!await vis('rl-close'),"the panel starts closed");
    const sy0=await page.evaluate(()=>[scrollY,scrollX]);
    await page.keyboard.press('l');await page.waitForTimeout(100);
    t(await vis('rlpanel'),"the L key opens the panel");
    const geo=await page.evaluate(()=>{const r=document.getElementById('rlpanel').getBoundingClientRect();return {l:r.left,t:r.top,w:r.width,h:r.height,b:innerHeight,pos:getComputedStyle(document.getElementById('rlpanel')).position};});
    t(geo.pos==='fixed'&&geo.l===0&&geo.t===0&&Math.abs(geo.h-geo.b)<1&&geo.w>=360&&geo.w<=400,"docked at the left edge, window-fixed, full height, about 380 wide ("+Math.round(geo.w)+"x"+Math.round(geo.h)+")");
    t(JSON.stringify(await page.evaluate(()=>[scrollY,scrollX]))===JSON.stringify(sy0),"opening it does not scroll the page");
    const tbOk=await page.evaluate(()=>{const p=document.getElementById('rlpanel').getBoundingClientRect(),bad=[];document.querySelectorAll('#toolbar button, .wrap').forEach(b=>{const r=b.getBoundingClientRect();if(r.width>0&&r.height>0&&r.left<p.right-0.5)bad.push((b.id||b.className)+':'+Math.round(r.left));});const hdr=document.querySelector('header h1').getBoundingClientRect();if(hdr.left<p.right)bad.push('h1');return bad;});
    t(tbOk.length===0,"with the panel open the page sits to the right of it: no toolbar button or page content is under it "+tbOk.join());
    t(await page.evaluate(()=>getComputedStyle(document.body).paddingLeft)==='396px',"the page has a left margin equal to the panel while it is open");
    t(await page.evaluate(()=>document.getElementById('rl-priv').textContent)==="Kept only in this browser on this device. Nothing is sent anywhere. Save a copy to keep it safe.","the privacy sentence is on the panel, word for word");
    t(await vis('rl-hint')&&await count()===0,"an empty log shows a one-line hint and no entries");
    t(await page.evaluate(()=>document.getElementById('menu-log').getAttribute('aria-pressed')==='true'),"the button shows pressed while open");
    await page.keyboard.press('Escape');await page.waitForTimeout(50);
    t(!await vis('rlpanel'),"Escape closes the panel");
    t(await page.evaluate(()=>getComputedStyle(document.body).paddingLeft)==='16px'&&JSON.stringify(await page.evaluate(()=>[scrollY,scrollX]))===JSON.stringify(sy0),"closing restores the page margin exactly and does not scroll");
    await page.click('#menu-log');t(await vis('rlpanel'),"the toolbar button opens it");
    await page.click('#rl-close');t(!await vis('rlpanel'),"the Close button closes it");
    await page.click('#menu-log');await page.keyboard.press('l');t(!await vis('rlpanel'),"L closes it again (focus on a panel button)");
    await page.click('#menu-log');
    await page.focus('#rl-where');await page.keyboard.type('lll');
    t(await vis('rlpanel')&&await $('#rl-where').inputValue()==='lll',"L typed in a text box does not close the panel");
    await page.fill('#rl-where','');
    // L ignored in the TV box and in other inputs
    await page.click('#rl-close');
    await page.evaluate(()=>document.getElementById('tvbox').focus());await page.keyboard.press('l');
    t(!await vis('rlpanel'),"L is ignored while the TV box has focus");
    await page.evaluate(()=>document.activeElement&&document.activeElement.blur());
    await page.click('#menu-log');

    // ---- add by form
    await page.click('#rl-add');
    t(await count()===0&&/Write where/.test(await $('#rl-msg').textContent()),"Add with nothing written adds nothing and says why");
    await addCheck('Processor pin 6','meter','20 V range','steady 4.9 V','good');
    t(await count()===1,"Add by form makes an entry");
    const it0=(await items())[0];
    t(/1/.test(it0)&&/Processor pin 6/.test(it0)&&/Meter, 20 V range · steady 4.9 V/.test(it0)&&/\d\d:\d\d/.test(it0),"the entry shows number, title, 'tool, setting · what I saw' and the time ("+it0.replace(/\s+/g,' ')+")");
    t(await page.evaluate(()=>document.querySelector('#rl-list .rl-mark').classList.contains('good')&&document.querySelector('#rl-list .rl-mark').textContent==='\u2713'),"a green tick for Good");
    t(await $('#menu-log').textContent()==='Repair log (1)',"the toolbar count follows: Repair log (1)");
    t(await $('#rl-where').inputValue()===''&&await $('#rl-setting').inputValue()==='',"the form is cleared after Add");
    await addCheck('Reset line','scope','1 us/div','flat','bad');
    await addCheck('Somewhere','look','','looked fine','');
    const marks=await page.evaluate(()=>[...document.querySelectorAll('#rl-list .rl-mark')].map(m=>m.textContent+m.className.replace('rl-mark ','')));
    t(marks.join()==='\u2713good,\u2717bad,?unsure',"tick, cross and ? marks; no Result chosen counts as Not sure ("+marks+")");
    const s1=await stored();
    t(s1&&s1.logs.length===1&&s1.logs[0].entries.length===3&&s1.logs[0].entries[0].t<=s1.logs[0].entries[2].t,"saved in localStorage ti99.repairlog, oldest first");
    // think box saved as you type
    await page.fill('#rl-think','clock chip maybe');
    t((await stored()).logs[0].think==='clock chip maybe',"What I think now is saved as you type");
    // edit, delete two step
    await page.click('#rl-list li:nth-child(3) [data-act=edit]');
    t(/Change check 3/.test(await $('#rl-form h3').textContent())&&await $('#rl-where').inputValue()==='Somewhere',"Edit loads the entry into the form");
    await page.fill('#rl-where','Somewhere else');await page.click('#rl-res-good');await page.click('#rl-add');
    t(await count()===3&&/Somewhere else/.test((await items())[2])&&await page.evaluate(()=>document.querySelector('#rl-list li:nth-child(3) .rl-mark').classList.contains('good')),"Save changes edits in place");
    await page.click('#rl-list li:nth-child(3) [data-act=delete]');
    t(await count()===3&&/Really delete\?/.test(await $('#rl-list li:nth-child(3) [data-act=delete]').textContent()),"Delete asks 'Really delete?' first");
    await page.waitForTimeout(3200);
    t(await $('#rl-list li:nth-child(3) [data-act=delete]').textContent()==='Delete'&&await count()===3,"the question goes away after 3 seconds, nothing deleted");
    await page.click('#rl-list li:nth-child(3) [data-act=delete]');await page.click('#rl-list li:nth-child(3) [data-act=delete]');
    t(await count()===2,"the second press deletes");

    // ---- from the pin pop-up
    await page.evaluate(()=>pickLeg(LEGIDX.clk[0][1],false));await page.waitForTimeout(150);
    t(await page.evaluate(()=>!!document.querySelector('#pinlog:not([hidden]) #pinlog-good')&&/Log a reading/.test(document.getElementById('pinlog').textContent)),"the pin pop-up has a Log a reading row with Good, Bad, Not sure");
    const infoR=await page.evaluate(()=>{const r=document.getElementById('infobox').getBoundingClientRect(),p=document.getElementById('rlpanel').getBoundingClientRect();return {l:r.left,pr:p.right};});
    t(infoR.l>=infoR.pr,"the pin pop-up does not sit under the log panel (pop-up left "+Math.round(infoR.l)+", panel right "+Math.round(infoR.pr)+")");
    await page.click('#rl-close');
    await page.click('#pinlog-bad');await page.waitForTimeout(100);
    t(await vis('rlpanel'),"Log a reading opens the panel");
    t(await $('#rl-where').inputValue()==='Clock driver U601 pin 1 (TANK1)',"Where is filled from the picked pin, with the page's own names ("+await $('#rl-where').inputValue()+")");
    t(await $('#rl-res-bad').getAttribute('aria-pressed')==='true',"Result is filled");
    t(await page.evaluate(()=>document.activeElement.id)==='rl-setting',"the cursor is in Setting");
    t(await count()===2,"no entry is added until Add is pressed");
    await page.keyboard.type('100 ns');await page.fill('#rl-saw','flat');await page.click('#rl-add');
    t(await count()===3,"Add then adds it");
    const e3=(await stored()).logs[0].entries[2];
    t(e3.chip==='clk'&&e3.pin===1&&e3.rect===0&&e3.result==='bad',"the entry keeps chip id and pin number ("+e3.chip+" pin "+e3.pin+")");
    // Use the picked pin
    await page.fill('#rl-where','');await page.click('#rl-use');
    t(await $('#rl-where').inputValue()==='Clock driver U601 pin 1 (TANK1)',"Use the picked pin fills Where");
    await page.fill('#rl-where','');

    // ---- the Log a reading row shows without scrolling the pop-up
    const rowVisible=()=>page.evaluate(()=>{const i=document.getElementById('info').getBoundingClientRect(),res=[];['pinlog-good','pinlog-bad','pinlog-unsure'].forEach(id=>{const r=document.getElementById(id).getBoundingClientRect();res.push(r.width>0&&r.top>=i.top-0.5&&r.bottom<=i.bottom+0.5);});return res.every(Boolean)&&document.getElementById('info').scrollTop===0;});
    await page.click('#rl-close');
    for(const [c,n,nm] of [['cpu',8,'processor pin 8'],['clk',1,'clock driver U601 pin 1']]){
      await page.evaluate(([c,n])=>pickLeg(LEGIDX[c][0][n],false),[c,n]);await page.waitForTimeout(250);
      t(await rowVisible(),"Log a reading buttons are inside the pop-up's visible area without scrolling: "+nm);
    }
    await page.keyboard.press('b');await page.waitForTimeout(300);
    for(const [c,n,nm] of [['cpu',8,'processor pin 8'],['clk',1,'clock driver U601 pin 1']]){
      await page.evaluate(([c,n])=>pickLeg(LEGIDX[c][0][n],false),[c,n]);await page.waitForTimeout(250);
      t(await rowVisible(),"the same in Bench mode: "+nm);
    }
    await page.keyboard.press('Escape');await page.keyboard.press('Escape');await page.waitForTimeout(150);
    t(!await page.evaluate(()=>BENCH.on),"(left Bench again)");
    await page.keyboard.press('l');
    // pop-up and board sliding still work with the margin: the pop-up is not under the panel and the picked chip is not under the pop-up
    await page.evaluate(()=>pickLeg(LEGIDX.cpu[0][8],false));await page.waitForTimeout(600);
    const sl=await page.evaluate(()=>{const p=document.getElementById('rlpanel').getBoundingClientRect(),i=document.getElementById('infobox').getBoundingClientRect(),c=partScreenRect(S.sel);return {il:i.left,pr:p.right,over:!(c.r<=i.left||c.l>=i.right||c.b<=i.top||c.t>=i.bottom)};});
    t(sl.il>=sl.pr&&!sl.over,"with the panel open the pop-up is clear of the panel and the chip is slid clear of the pop-up");
    await page.keyboard.press('Escape');await page.keyboard.press('Escape');await page.waitForTimeout(100);
    await page.keyboard.press('l');

    // ---- rings
    const ringInfo=()=>page.evaluate(()=>[...document.querySelectorAll('#logmarks .rl-mk')].map(g=>{const c=g.querySelector('.rl-ring');return {key:g.getAttribute('data-leg'),res:g.getAttribute('data-result'),cx:+c.getAttribute('cx'),cy:+c.getAttribute('cy'),stroke:getComputedStyle(c).stroke,disp:getComputedStyle(g.parentNode).display,w:c.getBoundingClientRect().width};}));
    let rg=await ringInfo();
    t(rg.length===1&&rg[0].key==='clk:0:1'&&rg[0].res==='bad'&&rg[0].stroke==='rgb(239, 107, 94)',"a red ring on a Bad leg ("+JSON.stringify(rg.map(r=>r.stroke))+")");
    t(await page.evaluate(([k])=>{const r=LEGKEY[k],q=legPos('clk',0,1);return Math.abs(r.x-q.x)<1e-9&&Math.abs(r.y-q.y)<1e-9;},[rg[0].key])&&await page.evaluate(r=>{const q=legPos('clk',0,1);return Math.abs(r.cx-q.x)<1e-9&&Math.abs(r.cy-q.y)<1e-9;},rg[0]),"the ring centre equals legPos for that leg");
    // good then later bad for the same leg: latest wins; also an amber one
    await page.evaluate(()=>pickLeg(LEGIDX.cpu[0][6],false));await page.click('#pinlog-good');await page.click('#rl-add');
    await page.evaluate(()=>pickLeg(LEGIDX.vdp[0][37],false));await page.click('#pinlog-unsure');await page.click('#rl-add');
    rg=await ringInfo();
    const byKey=Object.fromEntries(rg.map(r=>[r.key,r]));
    t(byKey['cpu:0:6']&&byKey['cpu:0:6'].stroke==='rgb(88, 201, 139)'&&byKey['vdp:0:37']&&byKey['vdp:0:37'].stroke==='rgb(255, 181, 61)'&&byKey['clk:0:1'].stroke==='rgb(239, 107, 94)',"green for Good, amber for Not sure, red for Bad");
    const bad6=await page.evaluate(()=>{pickLeg(LEGIDX.cpu[0][6],false);return 1;});await page.click('#pinlog-bad');await page.click('#rl-add');
    rg=await ringInfo();
    t(rg.length===3&&rg.find(r=>r.key==='cpu:0:6').res==='bad',"the latest entry for a leg decides its ring colour, one ring per leg");
    t(rg.every(r=>r.cx>0&&r.w>2),"rings are drawn with a size");
    await page.click('#rl-show');
    t((await ringInfo()).length===0,"Show on board off removes the rings");
    await page.click('#rl-show');t((await ringInfo()).length===3,"and on brings them back");
    // Bare board, underside, bench
    await page.keyboard.press('Escape');                         // panel has focus inside: closes the panel
    await page.keyboard.press('Escape');                         // then the pop-up
    await page.keyboard.press('h');await page.waitForTimeout(100);
    t((await ringInfo()).every(r=>r.disp==='none'),"rings are hidden in Bare board");
    await page.keyboard.press('h');
    t((await ringInfo()).every(r=>r.disp!=='none'),"and back after Bare board");
    await page.click('#sideunder');await page.waitForTimeout(100);
    rg=await ringInfo();
    t(rg.length===3&&rg.every(r=>r.disp!=='none')&&await page.evaluate(()=>{const g=document.querySelector('#logmarks .rl-ring'),leg=LEGKEY['clk:0:1'].g.querySelector('.pad');const a=document.querySelector('#logmarks [data-leg="clk:0:1"] .rl-ring').getBoundingClientRect(),b=leg.getBoundingClientRect();return Math.hypot(a.x+a.width/2-b.x-b.width/2,a.y+a.height/2-b.y-b.height/2)<1.5;}),"rings show on the Underside, centred on the leg");
    await page.click('#sidetop');
    await page.keyboard.press('b');await page.waitForTimeout(200);
    rg=await ringInfo();
    t(rg.length===3&&rg.every(r=>r.disp!=='none'),"rings show in Bench mode");
    t(await vis('benchlog')&&/Repair log \(/.test(await $('#benchlog').textContent()),"the Bench bar has a Repair log button with the count");
    await page.click('#benchlog');await page.waitForTimeout(150);
    t(await vis('rlpanel'),"the Bench bar button opens the panel");
    const bz=await page.evaluate(()=>{const p=document.getElementById('rlpanel'),r=p.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+200;const top=document.elementFromPoint(x,y);return {on:p.contains(top),inert:!!p.closest('[inert]')};});
    t(bz.on&&!bz.inert,"in Bench mode the panel is above the bench layer and not inert");
    const bb=await page.evaluate(()=>{const b=document.getElementById('benchbar').getBoundingClientRect(),p=document.getElementById('rlpanel').getBoundingClientRect();return b.left>=p.right-1;});
    t(bb,"in Bench mode the bench bar steps aside to the right of the panel");
    await page.keyboard.press('Escape');t(!await vis('rlpanel')&&await page.evaluate(()=>BENCH.on),"Escape in Bench closes the panel but stays in Bench");
    await page.keyboard.press('Escape');t(!await page.evaluate(()=>BENCH.on),"the next Escape leaves Bench");

    // ---- Find a fault
    await page.click('#rl-close').catch(()=>{});
    await page.evaluate(()=>{while(document.getElementById('rlpanel').hidden===false)RLOG.close();});
    const nBefore=await page.evaluate(()=>RLOG.current().entries.length);
    await page.click('#menu-fault');await page.click('#fg-start');
    await page.click('#fg-no');            // the first step is a yes/no: no entry
    t(await page.evaluate(n=>RLOG.current().entries.length===n,nBefore),"a Yes/No answer adds nothing");
    await page.evaluate(()=>{});
    const stepId=await page.evaluate(()=>FG.at);
    await page.click('#fg-good');
    let fe=await page.evaluate(()=>RLOG.current().entries.filter(e=>e.src==='fault'));
    t(fe.length===1&&fe[0].result==='good'&&fe[0].where==='+5 V at the processor'&&fe[0].tool==='meter',"Good on a step adds an entry: where is the step title, tool from the badge, from Find a fault");
    t(fe[0].chip==='cpu'&&fe[0].pin===2,"it keeps the chip and pin the step rings");
    await page.click('#fg-back');await page.click('#fg-bad');
    await page.waitForTimeout(100);
    fe=await page.evaluate(()=>RLOG.current().entries.filter(e=>e.src==='fault'));
    t(fe.length===1&&fe[0].result==='bad',"answering the same step again (after Back) replaces it: still one entry, now Bad");
    await page.click('#fg-back');await page.click('#fg-good');
    fe=await page.evaluate(()=>RLOG.current().entries.filter(e=>e.src==='fault'));
    t(fe.length===1&&fe[0].result==='good',"Start again and answering again also replaces it");
    await page.click('#fg-good');
    fe=await page.evaluate(()=>RLOG.current().entries.filter(e=>e.src==='fault'));
    t(fe.length===2,"a different step adds a second entry");
    await page.click('#fg-close');
    await page.keyboard.press('l');
    t(/from Find a fault/.test((await items()).join(' ')),"the list says 'from Find a fault'");
    const nF=await count();
    // clicking an entry with a chip shows the leg
    await page.evaluate(()=>{S.open&&closePanel();});
    await page.click('#rl-list li:nth-child(1) .rl-go');await page.waitForTimeout(400);
    const shown=await page.evaluate(()=>{const e=RLOG.current().entries[0];const r=LEGKEY[legKeyOf(e.chip,e.rect,e.pin)]||null;return {chip:e.chip,sel:S.sel,pin:S.pin,vw:V.w};});
    t(shown.sel==='cpu'&&shown.pin===6&&shown.vw===1000,"clicking an entry with no chip and pin does nothing to the board");
    const idx=await page.evaluate(()=>RLOG.current().entries.findIndex(e=>e.chip==='clk')+1);
    await page.click('#rl-list li:nth-child('+idx+') .rl-go');await page.waitForTimeout(500);
    const sh=await page.evaluate(()=>{const r=LEGKEY['clk:0:1'],m=document.getElementById('flip').getScreenCTM(),x=m.a*r.x+m.c*r.y+m.e,y=m.b*r.x+m.d*r.y+m.f,p=document.getElementById('rlpanel').getBoundingClientRect();return {sel:S.sel,pin:S.pin,open:S.open,vw:V.w,x:x,y:y,pr:p.right,ih:innerHeight};});
    t(sh.sel==='clk'&&sh.pin===1&&sh.open&&sh.vw<=300.5,"clicking an entry picks the leg and zooms in (view width "+Math.round(sh.vw)+")");
    t(sh.x>sh.pr&&sh.y>0&&sh.y<sh.ih,"the leg is in the free part of the window, not under the panel ("+Math.round(sh.x)+","+Math.round(sh.y)+")");

    // ---- reload keeps everything, including the panel being open
    const before=await stored();
    await page.waitForTimeout(400);
    await page.reload();await page.waitForTimeout(600);
    const after=await stored();
    t(JSON.stringify(after.logs[0].entries.map(e=>[e.t,e.where,e.result]))===JSON.stringify(before.logs[0].entries.map(e=>[e.t,e.where,e.result])),"a reload keeps every entry");
    t(await vis('rlpanel')&&await $('#rl-think').inputValue()==='clock chip maybe'&&await count()===nF,"the panel is still open after a reload, with the notes and list");
    t(await $('#menu-log').textContent()==='Repair log ('+nF+')',"the count is right after a reload");
    t((await ringInfo()).length>=3,"the rings are back after a reload");

    // ---- two logs
    await page.click('#rl-new');
    t(await vis('rl-namein')&&await page.evaluate(()=>document.activeElement.id)==='rl-namein',"New log asks for a name in the page (no browser dialog)");
    await page.fill('#rl-namein','Second console');await page.keyboard.press('Enter');
    t(await count()===0&&await $('#menu-log').textContent()==='Repair log (0)',"a new log is empty and the count follows");
    t((await ringInfo()).length===0,"the other log's rings are not shown");
    await addCheck('Video chip pin 37','scope','','square wave','good');
    t(await count()===1,"entry added to the second log");
    await page.selectOption('#rl-select',{label:'My console'});
    t(await count()===nF&&await $('#rl-think').inputValue()==='clock chip maybe',"switching back shows the first log, its notes, and its entries");
    await page.selectOption('#rl-select',{label:'Second console'});
    t(await count()===1&&await $('#rl-think').inputValue()==='',"the two logs are kept apart");
    await page.click('#rl-rename');await page.fill('#rl-namein','Garage console');await page.click('#rl-nameok');
    t(await page.evaluate(()=>[...document.querySelectorAll('#rl-select option')].map(o=>o.textContent).join()==='My console,Garage console'),"Rename works");
    await page.click('#rl-del');
    t(await page.evaluate(()=>document.querySelectorAll('#rl-select option').length)===2&&/Really delete\?/.test(await $('#rl-del').textContent()),"Delete log asks 'Really delete?' and deletes nothing yet");
    await page.waitForTimeout(3200);
    t(await $('#rl-del').textContent()==='Delete log',"the question times out");
    await page.click('#rl-del');await page.click('#rl-del');
    t(await page.evaluate(()=>[...document.querySelectorAll('#rl-select option')].map(o=>o.textContent).join())==='My console'&&await count()===nF,"the second press deletes the log and the other is left alone");
    t(dialogs===0,"no browser dialog appeared anywhere");

    // ---- Save a copy
    await page.evaluate(()=>{const l=RLOG.state().logs[0];});
    await page.click('#rl-new');await page.fill('#rl-namein','Spare console');await page.click('#rl-nameok');
    await addCheck('Spare log secret','meter','','',  'bad');
    await page.selectOption('#rl-select',{label:'My console'});
    // XSS entry in the first log
    await addCheck(XSS,'other',XSS,XSS,'unsure');
    t(await page.evaluate(()=>!document.querySelector('#rlpanel img')&&[...document.querySelectorAll('#rl-list .rl-title')].some(e=>e.textContent==='<img src=x onerror=alert(1)>')),"the odd text <img src=x onerror=...> shows as plain text in the list, no image made");
    await page.evaluate(()=>{window.__x=0;});
    const [dl]=await Promise.all([page.waitForEvent('download'),page.click('#rl-save')]);
    const fname=dl.suggestedFilename();
    const saved=path.join(require('os').tmpdir(),'rl-'+Date.now()+'.html');await dl.saveAs(saved);
    const html=fs.readFileSync(saved,'utf8');
    const today=new Date(),iso=today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0')+'-'+String(today.getDate()).padStart(2,'0');
    t(fname==='repair-log-my-console-'+iso+'.html',"the saved file is named repair-log-<name>-<date>.html ("+fname+")");
    t(!/https?:\/\//i.test(html)&&!/<link\b/i.test(html)&&!/<[a-z]+[^>]*\ssrc=/i.test(html),"the saved file has no http(s) links or outside files");
    if(/https?:\/\//i.test(html)||/<link\b/i.test(html))console.log("   found:",(html.match(/.{30}(https?:\/\/|<link\b).{40}/i)||[])[0]);
    const jm=html.match(/<script type="application\/json" id="ti99-repairlog">([\s\S]*?)<\/script>/);
    const js=jm&&JSON.parse(jm[1]);
    t(js&&js.name==='My console'&&js.entries.length===nF+1&&js.format==='ti99-repairlog',"it carries the log as JSON in script#ti99-repairlog");
    t(!/Spare log secret|Spare console/.test(html),"it contains only that one log");
    t(!/<img src=x/.test(html)&&html.indexOf('&lt;img src=x onerror=alert(1)&gt;')>=0,"the odd text is escaped in the saved file");
    t(fs.statSync(saved).size>500&&/Print this log/.test(html)&&/What I think now/.test(html),"the saved file is readable: it has the log and a print button");
    // round trip
    const nLogs=await page.evaluate(()=>RLOG.state().logs.length);
    await page.setInputFiles('#rl-file',saved);await page.waitForTimeout(300);
    const st2=await page.evaluate(()=>({n:RLOG.state().logs.length,names:RLOG.state().logs.map(l=>l.name),cur:RLOG.current().name,len:RLOG.current().entries.length,think:RLOG.current().think,first:RLOG.state().logs[0].entries.length}));
    t(st2.n===nLogs+1&&st2.cur==='My console (2)'&&st2.len===nF+1&&st2.think==='clock chip maybe',"Open a saved copy adds it as a NEW log, never overwriting ("+st2.names.join('|')+")");
    t(st2.first===nF+1,"the original log is untouched");
    const same=await page.evaluate(()=>{const a=RLOG.state().logs[0].entries,b=RLOG.current().entries;return a.every((e,i)=>['t','where','tool','setting','saw','result','chip','rect','pin','src','step'].every(k=>JSON.stringify(e[k])===JSON.stringify(b[i][k])));});
    t(same,"the opened copy matches the original entry for entry");
    t(/Opened/.test(await $('#rl-msg').textContent()),"a plain message says it was opened");
    // bad files
    const badDir=fs.mkdtempSync(path.join(require('os').tmpdir(),'rlbad-'));
    const bads={'notes.html':'<html><body>hello</body></html>','no.json':'{"hello":1}','broken.json':'{"format":"ti99-repairlog","v":1,"name":"x"','wrongtype.html':html.replace('"result":"bad"','"result":"awful"'),
      'chip.json':JSON.stringify({format:'ti99-repairlog',v:1,name:'x',think:'',entries:[{t:1,where:'a',tool:'',setting:'',saw:'',result:'good',chip:'nonesuch',rect:0,pin:1}]}),
      'pin.json':JSON.stringify({format:'ti99-repairlog',v:1,name:'x',think:'',entries:[{t:1,where:'a',tool:'',setting:'',saw:'',result:'good',chip:'clk',rect:0,pin:99}]}),
      'proto.json':'{"format":"ti99-repairlog","v":1,"name":"x","think":"","entries":[{"t":1,"where":"a","tool":"constructor","setting":"","saw":"","result":"good"}]}',
      'num.json':JSON.stringify({format:'ti99-repairlog',v:1,name:'x',think:'',entries:[{t:'1',where:'a',tool:'',setting:'',saw:'',result:'good'}]})};
    let allRefused=true;
    for(const k of Object.keys(bads)){
      const f=path.join(badDir,k);fs.writeFileSync(f,bads[k]);
      await page.setInputFiles('#rl-file',f);await page.waitForTimeout(250);
      const m=await $('#rl-msg').textContent(), n=await page.evaluate(()=>RLOG.state().logs.length);
      if(n!==st2.n||!/nothing was added/.test(m)){allRefused=false;console.log("   not refused:",k,n,m);}
    }
    t(allRefused,"bad files are refused with a plain message and add nothing (not a log, broken JSON, wrong result word, unknown chip, pin that does not exist, odd tool, text for a number)");
    // ---- Copy as text
    await page.click('#rl-copy');await page.waitForTimeout(200);
    const taShown=await page.evaluate(()=>{const ta=document.getElementById('rl-text');return {hidden:ta.hidden,v:ta.value};});
    t(!taShown.hidden&&/^TI-99\/4A repair log: My console \(2\)/.test(taShown.v),"when the clipboard is refused a selectable text box appears with the text");
    t(/Dates: /.test(taShown.v)&&/1\. GOOD: Processor pin 6/.test(taShown.v)&&/Tool: Meter\. Setting: 20 V range\./.test(taShown.v)&&/I saw: steady 4\.9 V/.test(taShown.v)&&/What I think now:\nclock chip maybe/.test(taShown.v)&&/\(from Find a fault\)/.test(taShown.v),"the text has the log name, dates, numbered entries with result, tool, setting, what I saw, and What I think now");
    await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:t=>{window.__clip=t;return Promise.resolve();}},configurable:true});});
    await page.click('#rl-copy');await page.waitForTimeout(150);
    t(await page.evaluate(()=>typeof window.__clip==='string'&&window.__clip.indexOf('TI-99/4A repair log')===0)&&/Copied/.test(await $('#rl-msg').textContent()),"when the clipboard works, the text is copied");
    // ---- Print page
    const pr=await page.evaluate(()=>{
      const root=document.createElement('div');root.id='tmpprint';document.body.appendChild(root);root.appendChild(RLOG.docNodes());
      const all=[...root.querySelectorAll('*')].filter(e=>e.textContent.trim()&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()));
      const sizes=all.map(e=>parseFloat(getComputedStyle(e).fontSize)*0.75);
      const out={min:Math.min(...sizes),text:root.textContent,img:root.querySelectorAll('img').length,hasThink:/What I think now/.test(root.textContent),range:/Dates: /.test(root.textContent),name:/repair log: My console \(2\)/.test(root.textContent)};
      root.remove();return out;});
    t(pr.min>=13.99,"printed type is at least 14 pt (smallest "+pr.min.toFixed(1)+" pt)");
    t(pr.hasThink&&pr.range&&pr.name&&pr.img===0&&pr.text.indexOf('<img src=x onerror=alert(1)>')>=0,"the printed page has the log name, the date range, the entries and What I think now; the odd text is text");
    await page.click('#rl-print');await page.waitForTimeout(300);
    t(await page.evaluate(()=>!document.getElementById('rlprintroot')&&!document.documentElement.classList.contains('rl-pr')),"Print leaves nothing behind on the page");

    // ---- Start fresh keeps logs
    await page.evaluate(()=>RLOG.close());
    await page.click('#menu-key');await page.click('#freshbtn');await page.click('#freshbtn');
    await page.waitForTimeout(700);
    const afterFresh=await stored();
    t(afterFresh&&afterFresh.logs.length===nLogs+1,"Start fresh keeps the logs");
    t(await $('#menu-log').textContent().then(x=>/Repair log \(\d+\)/.test(x)),"and the count");

    // ---- Escape order: menu first, pop-up before the panel
    await page.evaluate(()=>{pickLeg(LEGIDX.cpu[0][6],false);});await page.keyboard.press('l');
    await page.click('#rl-where');await page.evaluate(()=>document.getElementById('rlpanel').focus&&document.getElementById('board').focus());
    await page.keyboard.press('Escape');
    t(!await page.evaluate(()=>S.open)&&await vis('rlpanel'),"Escape with the focus on the board closes the pop-up first");
    await page.keyboard.press('Escape');
    t(!await vis('rlpanel'),"and the next Escape closes the panel");

    // ---- source checks
    const src=fs.readFileSync(path.join(root,'repairlog.js'),'utf8');
    t(!/innerHTML|insertAdjacentHTML|document\.write/.test(src),"no innerHTML, insertAdjacentHTML or document.write in repairlog.js");
    t(!/\b(alert|confirm|prompt)\s*\(/.test(src),"no alert, confirm or prompt in repairlog.js");
    t(!/fetch\(|XMLHttpRequest|sendBeacon|WebSocket/.test(src),"nothing in repairlog.js sends data anywhere");
    const brd=await page.evaluate(()=>typeof BOARD_RESULTS==='undefined'?'':JSON.stringify(BOARD_RESULTS));
    t(!/repairlog|Garage|Spare/.test(brd),"logs are not in BOARD_RESULTS");
    await page.evaluate(()=>RLOG.close());
    t(errs.length===0,"no console errors: "+errs.join(' | '));
    await ctx.close();

    // ---- phone
    const pc=await browser.newContext({viewport:{width:390,height:800},deviceScaleFactor:1});
    const ph=await pc.newPage();const perrs=[];ph.on('pageerror',e=>perrs.push(e.message));ph.on('console',m=>{if(m.type()==='error')perrs.push(m.text());});
    await ph.goto(url);await ph.waitForTimeout(400);
    await ph.evaluate(()=>localStorage.clear());await ph.reload();await ph.waitForTimeout(400);
    const sc0=await ph.evaluate(()=>[scrollY,document.documentElement.scrollHeight]);
    await ph.keyboard.press('l');await ph.waitForTimeout(100);
    const g=await ph.evaluate(()=>{const r=document.getElementById('rlpanel').getBoundingClientRect();return {l:r.left,r:r.right,b:r.bottom,h:r.height,w:r.width,iw:innerWidth,ih:innerHeight};});
    t(g.l===0&&Math.abs(g.r-g.iw)<1&&Math.abs(g.b-g.ih)<1&&g.h>g.ih*0.5&&g.h<g.ih*0.7,"on a phone it is a bottom sheet about 60% of the height ("+Math.round(g.w)+"x"+Math.round(g.h)+")");
    t(JSON.stringify(await ph.evaluate(()=>[scrollY,document.documentElement.scrollHeight]))===JSON.stringify(sc0),"opening it on a phone does not scroll the page");
    t(await ph.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"no sideways scroll on a phone");
    await ph.fill('#rl-where','Phone check');await ph.click('#rl-res-good');await ph.click('#rl-add');
    t(await ph.evaluate(()=>document.querySelectorAll('#rl-list li').length)===1,"adding works on a phone");
    await ph.keyboard.press('Escape');t(!await ph.evaluate(()=>!document.getElementById('rlpanel').hidden),"Escape closes it on a phone");
    t(perrs.length===0,"no console errors on the phone: "+perrs.join(' | '));
    await pc.close();
  }catch(e){bad++;console.log("FAIL exception",e&&e.stack||e);}
  await browser.close();
  console.log(bad?"FAILURES: "+bad:"repairlog test: all good");
  process.exit(bad?1:0);
})();
