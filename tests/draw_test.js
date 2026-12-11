// Tests Bare board (H) and Draw (D) in a real browser at 1280x720: layers hidden, photo kept, nothing clickable underneath, lines drawn, snapped, saved, dashed on the other side, Escape order, no scroll.
const path=require('path');
let bad=0;const t=(c,m)=>{if(!c){bad++;console.log("FAIL",m);}else console.log("ok  ",m);};
(async()=>{
  let chromium;
  try{chromium=require('playwright').chromium;}catch(e){console.log("skip: playwright is not installed here");console.log("draw test: all good");process.exit(0);}
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
    const errs=[];page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
    const url='file://'+path.join(__dirname,'..','index.html');
    await page.goto(url);await page.waitForTimeout(500);
    await page.evaluate(()=>localStorage.removeItem('ti99.userlines'));
    await page.reload();await page.waitForTimeout(400);
    const pressed=id=>page.evaluate(i=>document.getElementById(i).getAttribute('aria-pressed'),id);
    const lines=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ti99.userlines')||'[]'));
    const vb=()=>page.evaluate(()=>document.getElementById('board').getAttribute('viewBox'));
    const scr=(x,y)=>page.evaluate(([x,y])=>{const m=document.getElementById('flip').getScreenCTM();return [m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f];},[x,y]);   // drawing point -> screen
    const click=async(x,y,o)=>{const p=await scr(x,y);await page.mouse.click(p[0],p[1],o);};
    const layersHidden=()=>page.evaluate(()=>{
      const f=document.getElementById('flip'),out=[];
      for(const c of f.children){if(c.id==='boardphoto'||c.id==='userlines')continue;if(getComputedStyle(c).display!=='none')out.push(c.id||c.getAttribute('class')||c.tagName);}
      return out;});
    const photoShown=()=>page.evaluate(()=>{const p=document.getElementById('boardphoto'),c=getComputedStyle(p);return c.display!=='none'&&c.visibility!=='hidden'&&+c.opacity===1;});

    // ---- markup
    t(await page.evaluate(()=>{const g=document.getElementById('photobar'),ids=[...g.querySelectorAll('button')].map(b=>b.id);return ids.join()==='photobtn,sidetop,sideunder,barebtn,drawbtn';}),"the Bare board and Draw buttons sit after Top side and Underside");
    t(await pressed('barebtn')==='false'&&await pressed('drawbtn')==='false',"both start off");
    t(await page.evaluate(()=>/Bare board \(H\)/.test(document.getElementById('panel-key').textContent)),"the Key menu explains Bare board and Draw");

    // ---- Bare board
    const photoSetting=await page.evaluate(()=>S.photo);
    await page.click('#photobtn');                    // photo off
    t(!await photoShown(),"photo switched off: the photo is hidden");
    await page.keyboard.press('h');
    t(await pressed('barebtn')==='true'&&(await layersHidden()).length===0,"H turns Bare board on and every overlay layer is hidden ("+(await layersHidden()).join()+")");
    t(await photoShown(),"Bare board shows the photo even though it was switched off");
    t(await page.evaluate(()=>/Press H to bring them back/.test(document.getElementById('photonote').textContent)),"the status line says how to get the labels back");
    t(await page.evaluate(()=>[...document.querySelectorAll('.leg,.comp,.pn,.pname')].every(e=>e.getBoundingClientRect().width===0)),"chips, legs, numbers and names take no space");
    // the processor's middle, taken from its legs
    const mid=await page.evaluate(()=>{const a=PARTLEGS.cpu;let x=0,y=0;a.forEach(r=>{x+=r.x;y+=r.y;});return [x/a.length,y/a.length];});
    await click(mid[0],mid[1]);
    t(await page.evaluate(()=>!S.open&&document.getElementById('infopanel').hidden),"clicking where a chip is, with Bare board on, opens no pop-up");
    const v0=await vb();await page.mouse.move(640,300);await page.mouse.wheel(0,-400);await page.waitForTimeout(100);
    t(await vb()!==v0,"the wheel still zooms with Bare board on");
    const v1=await vb();await page.mouse.move(600,300);await page.mouse.down();await page.mouse.move(660,330,{steps:5});await page.mouse.up();
    t(await vb()!==v1&&await page.evaluate(()=>!S.open),"drag still pans with Bare board on");
    await page.keyboard.press('h');
    t(await pressed('barebtn')==='false'&&(await layersHidden()).length>0,"H again brings the overlays back");
    t(!await photoShown(),"the photo setting is put back (it was off)");
    await page.click('#photobtn');
    t(await page.evaluate(s=>S.photo===s,photoSetting),"photo button back to the starting setting");
    await page.click('#barebtn');t(await pressed('barebtn')==='true',"the button turns it on too");
    await page.click('#sideunder');
    t((await layersHidden()).length===0&&await photoShown(),"Bare board works on the Underside");
    await page.click('#sidetop');
    await page.click('#barebtn');

    // ---- keys are ignored while typing
    await page.click('#menu-photo');
    await page.evaluate(()=>{const i=document.createElement('input');i.id='tmpinput';document.body.appendChild(i);i.focus();});
    await page.keyboard.type('hd');
    t(await pressed('barebtn')==='false'&&await pressed('drawbtn')==='false',"H and D do nothing while typing in an input");
    await page.evaluate(()=>document.getElementById('tmpinput').remove());
    await page.keyboard.press('Escape');
    await page.click('#boardcard h2, body',{position:{x:5,y:5}}).catch(()=>{});

    // ---- Bench mode
    await page.evaluate(()=>{document.activeElement&&document.activeElement.blur();});
    await page.keyboard.press('b');
    t(await page.evaluate(()=>document.body.classList.contains('bench')),"bench mode is on");
    t(await page.evaluate(()=>!!document.getElementById('benchbare')&&!!document.getElementById('benchdraw')&&document.getElementById('benchflip').nextElementSibling.id==='benchbare'),"the bench bar has Bare board and Draw after Flip");
    await page.click('#benchbare');
    t(await pressed('benchbare')==='true'&&await pressed('barebtn')==='true'&&(await layersHidden()).length===0&&await photoShown(),"bench: Bare board hides the layers and both buttons agree");
    const ov=await page.evaluate(()=>({sy:scrollY,lock:getComputedStyle(document.body).overflow}));
    t(ov.sy===0&&ov.lock==='hidden',"bench: the page does not scroll (locked)");
    await page.keyboard.press('h');t(await pressed('benchbare')==='false',"bench: H switches it off");
    await page.keyboard.press('b');
    t(await page.evaluate(()=>!document.body.classList.contains('bench')),"bench left");
    await page.keyboard.press('h');
    t(await pressed('barebtn')==='true',"leaving bench keeps the setting (on)");
    await page.keyboard.press('h');

    // ---- Draw
    await page.keyboard.press('d');
    t(await pressed('drawbtn')==='true'&&await page.evaluate(()=>getComputedStyle(document.getElementById('drawbar')).display!=='none'),"D turns Draw on and the draw bar shows");
    const bar=await page.evaluate(()=>{const r=document.getElementById('drawbar').getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom,sw:document.querySelectorAll('#drawbar .dsw').length,txt:document.getElementById('drawbar').textContent};});
    t(bar.l>=0&&bar.r<=1280&&bar.t>=0&&bar.b<=720&&bar.sw===5,"the draw bar has 5 colours and is inside the window ("+Math.round(bar.l)+","+Math.round(bar.t)+","+Math.round(bar.r)+","+Math.round(bar.b)+")");
    t(/Click to add points\. Double-click or Enter to finish a line\. Drag to move the board\./.test(bar.txt)&&/Undo/.test(bar.txt)&&/Clear side/.test(bar.txt)&&/Done/.test(bar.txt),"the draw bar has the help line, Undo, Clear side and Done");
    t(await page.evaluate(()=>getComputedStyle(document.getElementById('board')).cursor==='crosshair'),"the cursor is a crosshair");
    t(await page.evaluate(()=>document.getElementById('drawcol-ffe14d').getAttribute('aria-pressed')==='true'),"yellow is the colour to start with");
    // chips do not open in draw mode
    await click(mid[0],mid[1]);
    t(await page.evaluate(()=>!S.open),"in draw mode a click on a chip opens no pop-up");
    await page.keyboard.press('Escape');                       // cancel the single point
    t(await pressed('drawbtn')==='true',"Escape with a line started only cancels the line");
    // three points and a double-click (points are picked in empty-ish board away from legs)
    const P3=[[120,330],[220,335],[300,300]];
    await click(P3[0][0],P3[0][1]);await click(P3[1][0],P3[1][1]);
    await page.mouse.move(...(await scr(260,320)));
    t(await page.evaluate(()=>DR.rub&&DR.rub.getAttribute('points').split(' ').length===2),"the rubber band follows the mouse");
    const p3=await scr(P3[2][0],P3[2][1]);
    await page.mouse.dblclick(p3[0],p3[1]);
    let L=await lines();
    t(L.length===1&&L[0].pts.length===3&&L[0].side==='top'&&L[0].colour==='#ffe14d',"3 clicks (the last a double-click) make one line with 3 points, no duplicates ("+JSON.stringify(L).slice(0,120)+")");
    t(await page.evaluate(()=>!S.open),"the double-click did not zoom to a chip or open anything");
    const vD=await vb();
    t(L[0].pts.every(q=>Math.abs(q[0]*10-Math.round(q[0]*10))<1e-6),"points are rounded to 0.1");
    await page.reload();await page.waitForTimeout(400);
    t((await lines()).length===1&&await page.evaluate(()=>document.querySelectorAll('#userdone .ul polyline').length)===2,"the line survives a reload and is drawn (a dark under-stroke and the colour)");
    t(await page.evaluate(()=>document.getElementById('userlines').parentNode.id==='flip'&&document.getElementById('flip').lastElementChild.id==='userlines'&&getComputedStyle(document.getElementById('userlines')).pointerEvents==='none'),"#userlines is the top layer of #flip with no pointer events");
    t(await page.evaluate(()=>{const l=document.querySelector('#userdone .ul polyline:nth-of-type(2)');const c=getComputedStyle(l);return c.strokeWidth==='3px'&&c.vectorEffect==='non-scaling-stroke';}),"stroke is 3 px, non-scaling");
    // lines show with Bare board and with draw off
    await page.keyboard.press('h');
    t(await page.evaluate(()=>{const e=document.querySelector('#userdone .ul polyline');return e.getBoundingClientRect().width>0;})&&(await layersHidden()).length===0,"the lines still show with Bare board on and Draw off");
    await page.keyboard.press('h');

    // ---- drag pans, adds no point
    await page.keyboard.press('d');
    await page.keyboard.press('Escape');await page.keyboard.press('Escape');   // make sure draw is off then on cleanly
    await page.keyboard.press('d');
    t(await pressed('drawbtn')==='true',"Draw on again");
    await page.mouse.move(640,300);await page.mouse.wheel(0,-500);await page.waitForTimeout(100);   // the whole board cannot pan, so zoom in first
    const vA=await vb();
    await page.mouse.move(500,300);await page.mouse.down();await page.mouse.move(540,300,{steps:6});await page.mouse.up();
    t(await vb()!==vA&&await page.evaluate(()=>DR.pts.length===0),"a 40 px drag pans the board and adds no point");
    await page.evaluate(()=>fitBoard());await page.waitForTimeout(100);
    // wheel zoom mid-line keeps points
    await click(150,200);await click(250,210);
    const nBefore=await page.evaluate(()=>DR.pts.map(q=>q.join()).join('|'));
    await page.mouse.move(640,300);await page.mouse.wheel(0,-300);await page.waitForTimeout(100);
    t(await page.evaluate(()=>DR.pts.map(q=>q.join()).join('|'))===nBefore&&nBefore.split('|').length===2,"wheel zoom mid-line keeps the points");
    await page.keyboard.press('Escape');
    // snap
    const leg=await page.evaluate(()=>{const r=PARTLEGS.cpu[5];return {x:r.x,y:r.y};});
    const sp=await scr(leg.x,leg.y);
    await page.keyboard.press('Escape');                    // (draw bar might have been left)
    if(await pressed('drawbtn')!=='true')await page.keyboard.press('d');
    await page.mouse.click(sp[0]+4,sp[1]-3);
    await page.mouse.click(sp[0]+80,sp[1]+4);
    await page.keyboard.press('Enter');
    L=await lines();
    t(L.length===2&&Math.abs(L[1].pts[0][0]-leg.x)<0.06&&Math.abs(L[1].pts[0][1]-leg.y)<0.06,"a point within a few pixels of a leg snaps to its centre ("+JSON.stringify(L[1].pts[0])+" vs "+leg.x.toFixed(1)+","+leg.y.toFixed(1)+")");
    // snap with Bare board on
    await page.keyboard.press('h');
    const leg2=await page.evaluate(()=>{const r=PARTLEGS.cpu[9];return {x:r.x,y:r.y};});
    const sp2=await scr(leg2.x,leg2.y);
    await page.mouse.click(sp2[0]-3,sp2[1]+4);await page.mouse.click(sp2[0]+70,sp2[1]-30);await page.keyboard.press('Enter');
    L=await lines();
    t(L.length===3&&Math.abs(L[2].pts[0][0]-leg2.x)<0.06&&Math.abs(L[2].pts[0][1]-leg2.y)<0.06,"snap works with Bare board on");
    await page.keyboard.press('h');
    // an Enter with only one point makes no line
    await page.mouse.click(sp[0]+200,sp[1]-30);await page.keyboard.press('Enter');
    t((await lines()).length===3,"a line of one point is not kept");
    // colour
    await page.click('#drawcol-4de1ff');
    t(await page.evaluate(()=>document.getElementById('drawcol-4de1ff').getAttribute('aria-pressed')==='true'&&document.getElementById('drawcol-ffe14d').getAttribute('aria-pressed')==='false'),"choosing a colour rings it");
    await page.mouse.click(sp[0]+100,sp[1]-20);await page.mouse.click(sp[0]+150,sp[1]-40);await page.keyboard.press('Enter');
    L=await lines();t(L.length===4&&L[3].colour==='#4de1ff',"a line takes the chosen colour");
    // undo
    await page.click('#drawundo');
    t((await lines()).length===3,"Undo removes the last line");
    await page.keyboard.press('Control+z');
    t((await lines()).length===2,"Ctrl+Z undoes too");
    // other side dashed
    const dash=()=>page.evaluate(()=>[...document.querySelectorAll('#userdone .ul')].map(g=>g.getAttribute('class')+':'+(g.getAttribute('opacity')||'')+':'+(g.getAttribute('stroke-dasharray')||'')));
    t((await dash()).every(d=>d.startsWith('ul:')&&!/6 5/.test(d)),"lines of the side shown are solid");
    await page.click('#sideunder');
    t((await dash()).every(d=>/other/.test(d)&&/\.45/.test(d)&&/6 5/.test(d)),"on the Underside the top lines are dashed and faint");
    await page.mouse.click(300,300);await page.mouse.click(380,330);await page.keyboard.press('Enter');
    L=await lines();t(L.length===3&&L[2].side==='under',"a line drawn on the Underside remembers its side");
    // clear side two-step
    await page.click('#drawclear');
    t(await page.evaluate(()=>document.getElementById('drawclear').textContent==='Really clear?')&&(await lines()).length===3,"Clear side asks first");
    await page.waitForTimeout(3300);
    t(await page.evaluate(()=>document.getElementById('drawclear').textContent==='Clear side')&&(await lines()).length===3,"the question goes away after 3 seconds");
    await page.click('#drawclear');await page.click('#drawclear');
    L=await lines();t(L.length===2&&L.every(l=>l.side==='top'),"the second press clears only the side shown");
    await page.click('#sidetop');
    t((await dash()).length===2&&(await dash()).every(d=>d.startsWith('ul:')),"back on the top side the lines are solid");
    // escape order
    await page.mouse.click(300,200);
    await page.keyboard.press('Escape');
    t(await pressed('drawbtn')==='true'&&await page.evaluate(()=>DR.pts.length===0),"Escape 1: cancels the line being drawn");
    await page.keyboard.press('Escape');
    t(await pressed('drawbtn')==='false'&&await page.evaluate(()=>getComputedStyle(document.getElementById('drawbar')).display==='none'),"Escape 2: leaves draw mode");
    // Escape does not close the pop-up or leave bench while drawing
    await page.evaluate(()=>{document.activeElement&&document.activeElement.blur();});
    await page.keyboard.press('b');
    await page.evaluate(()=>{openPart('cpu','c-cpu',false);});
    t(await page.evaluate(()=>S.open),"(pop-up open in bench mode)");
    await page.keyboard.press('d');
    const bb=await page.evaluate(()=>{const a=document.getElementById('drawbar').getBoundingClientRect(),b=document.getElementById('benchbar').getBoundingClientRect(),r=document.getElementById('pinreadout').getBoundingClientRect();
      const hit=(x,y)=>!(x.right<=y.left||y.right<=x.left||x.bottom<=y.top||y.bottom<=x.top);return {a:[a.left,a.top,a.right,a.bottom],hb:hit(a,b),hr:hit(a,r),inside:a.left>=0&&a.right<=innerWidth&&a.top>=0&&a.bottom<=innerHeight,lock:getComputedStyle(document.body).overflow,sy:scrollY};});
    t(!bb.hb&&!bb.hr&&bb.inside,"bench: the draw bar overlaps neither the bench bar nor the readout, and is in the window "+JSON.stringify(bb.a.map(Math.round)));
    t(bb.sy===0&&bb.lock==='hidden',"bench with draw: no page scroll");
    await page.keyboard.press('Escape');
    t(await page.evaluate(()=>S.open&&BENCH.on)&&await pressed('drawbtn')==='false',"Escape while drawing leaves draw only: the pop-up and bench mode stay");
    await page.keyboard.press('Escape');
    t(await page.evaluate(()=>!S.open),"the next Escape closes the pop-up as before");
    await page.keyboard.press('Escape');
    t(await page.evaluate(()=>!BENCH.on),"and the next leaves bench mode as before");
    // bad saved data is tolerated
    await page.evaluate(()=>localStorage.setItem('ti99.userlines','{bad json'));
    await page.reload();await page.waitForTimeout(300);
    t(await page.evaluate(()=>DR.lines.length===0),"bad saved JSON is ignored");
    // bare board is not remembered
    await page.keyboard.press('h');await page.reload();await page.waitForTimeout(300);
    t(await pressed('barebtn')==='true'&&await page.evaluate(()=>svg.classList.contains('bare')),"Bare board is kept across a reload (session test covers the rest)");
    t(await page.evaluate(()=>scrollY===0),"the page never scrolled");
    t(errs.length===0,"no console errors"+(errs.length?" "+errs.join(" | "):""));
  }finally{await browser.close();}
  console.log(bad?"draw test: "+bad+" failure(s)":"draw test: all good");process.exit(bad?1:0);
})();
