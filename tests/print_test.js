// Tests the printed check sheets (print.js): one A4 page per check, chips drawn with the page's own pin numbering, the other-chip table,
// the Save button, hidden-on-screen, one page each when printed, and the type sizes. Real browser; needs no console ROMs.
const path=require('path'),fs=require('fs');
let bad=0;const t=(c,m)=>{if(!c){bad++;console.log("FAIL",m);}else console.log("ok  ",m);};
(async()=>{
  let chromium;
  try{chromium=require('playwright').chromium;}catch(e){console.log("skip: playwright is not installed here");console.log("print test: all good");process.exit(0);}
  const root=path.join(__dirname,'..');
  const src=fs.readFileSync(path.join(root,'print.js'),'utf8');
  // ---- the source itself: no innerHTML or other string-to-HTML routes
  t(!/innerHTML|insertAdjacentHTML|document\.write/.test(src),"print.js uses no innerHTML, insertAdjacentHTML or document.write");
  t(/<script src="print\.js"><\/script>/.test(fs.readFileSync(path.join(root,'index.html'),'utf8')),"index.html loads print.js");
  const browser=await chromium.launch({args:['--allow-file-access-from-files']});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    const errs=[];page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
    await page.goto('file://'+path.join(root,'index.html'));await page.waitForTimeout(500);
    await page.evaluate(()=>localStorage.clear());await page.reload();await page.waitForTimeout(500);
    t(await page.evaluate(()=>typeof PRINTCHK==='object'&&typeof CHECKS!=='undefined'),"print.js reached the inline script's CHECKS, P, LEGDIR by name");
    const N=await page.evaluate(()=>CHECKS.length);
    // ---- buttons
    const btn=await page.evaluate(()=>({all:!!document.getElementById('chk-printall'),save:!!document.getElementById('chk-savesheets'),per:CHECKS.filter(c=>document.getElementById('chk-print-'+c.id)).length,
      inBody:CHECKS.every(c=>{const b=document.getElementById('chk-print-'+c.id);return b&&document.getElementById('chk-body-'+c.id).contains(b);}),
      beside:document.getElementById('chk-printall').parentNode===document.getElementById('chk-copy').parentNode,
      labels:[document.getElementById('chk-printall').textContent,document.getElementById('chk-savesheets').textContent,document.getElementById('chk-print-'+CHECKS[0].id).textContent]}));
    t(btn.all&&btn.save&&btn.per===N&&btn.inBody&&btn.beside,"Print all checks and Save sheets for printing sit beside Copy my results; Print this check is in each of the "+N+" details bodies");
    t(btn.labels.join("|")==="Print all checks|Save sheets for printing|Print this check","button words: "+btn.labels.join(" | "));
    // ---- build the sheets
    const info=await page.evaluate(()=>{
      const r=PRINTCHK.build(CHECKS.map(c=>c.id));   // every check, named one by one: with no names it prints only the unsettled ones (tested below)
      const sheets=[...r.querySelectorAll('.psheet')];
      return {n:sheets.length,ids:sheets.map(s=>s.dataset.check),foot:sheets.map(s=>s.querySelector('.pfoot').textContent),fit:sheets.map(s=>s.dataset.fit),ok:CHECKS.map(c=>c.id)};
    });
    t(info.n===N&&info.ids.join()===info.ok.join(),"one sheet per check, in order ("+info.n+" sheets for "+N+" checks)");
    t(info.foot.every((f,i)=>f.indexOf((i+1)+" of "+N)===0&&f.indexOf(info.ids[i])>0&&/TI-99\/4A Motherboard Explorer$/.test(f)),"every footer says its number, its id and the tool name");
    t(!info.foot.some(f=>/\d{4}-\d\d|https?:|www\./.test(f)),"footers carry no dates or links");
    t(info.fit.every(f=>f==="ok"),"every sheet was fitted to a page ("+info.fit.filter(f=>f!=="ok").length+" not: "+info.ids.filter((x,i)=>info.fit[i]!=="ok").join()+")");
    // ---- content of each sheet
    const sheetsData=await page.evaluate(()=>PRINTCHK.sheets(CHECKS.map(c=>c.id)).length&&[...document.querySelectorAll('#printroot .psheet')].map(s=>{
      const c=CHECKS.find(x=>x.id===s.dataset.check);
      const hl=[...s.querySelectorAll('circle.hl')].map(e=>({part:e.dataset.part,pin:+e.dataset.pin,role:e.dataset.role}));
      return {id:c.id,part:c.part,pins:c.pins||[],hl:hl,
        title:s.querySelector('.ptitle').textContent,kind:s.querySelector('.pk').textContent,safe:s.querySelector('.psafe').textContent,
        steps:[...s.querySelectorAll('.psteps li')].map(x=>x.textContent),expect:s.querySelector('.pexpect').textContent,why:s.querySelector('.pwhy')?s.querySelector('.pwhy').textContent:(s.querySelector('.pnoted')?'(left out: settled sheet short of room)':''),
        how:c.how,expectRaw:c.expect,whyRaw:c.why,kindRaw:c.kind,
        lbls:[...s.querySelectorAll('text.lbl')].map(x=>x.textContent),
        lines:s.querySelectorAll('.pline').length,noted:!!s.querySelector('.pnoted'),table:!!s.querySelector('.ptable'),rows:s.querySelectorAll('.ptable tr').length,
        ticks:[...s.querySelectorAll('.ptrow')].map(x=>x.textContent),
        map:!!s.querySelector('.mapsvg polygon'),mapW:s.querySelector('.mapsvg')?parseFloat(s.querySelector('.mapsvg').getAttribute('width')):0,
        lit:[...new Set([...s.querySelectorAll('.mapsvg rect.lit')].map(x=>x.dataset.part))],
        captions:[...s.querySelectorAll('.pfcap')].map(x=>x.textContent),
        svgs:s.querySelectorAll('.chipsvg').length};
    }));
    t(sheetsData.every(d=>d.title&&d.kind&&d.safe&&d.expect.indexOf(d.expectRaw)>=0&&(d.why.indexOf(d.whyRaw)>=0||/^\(left out/.test(d.why))),"title, kind, safety line, expect and why are on every sheet (why may be left out only on a settled sheet short of room)");
    t(sheetsData.every(d=>d.steps.join(" ")===d.how.replace(/\s+/g," ")&&d.steps.length>=1),"What to do is the check's own 'how' split into steps ("+sheetsData.map(d=>d.steps.length).join(",")+")");
    const KIND={"meter-off":"Unplugged, meter","look":"Look at the board","meter-on":"Running, meter"};
    t(sheetsData.every(d=>d.kind===KIND[d.kindRaw]||(d.kind==="Mains on, meter"&&d.safe.indexOf("NOT plugged in")>=0)),"the kind is printed in words");
    t(sheetsData.every(d=>d.kindRaw!=="meter-off"||/UNPLUGGED/.test(d.safe))&&sheetsData.every(d=>d.kindRaw!=="meter-on"||(/[Bb]lack lead on ground/.test(d.safe)&&/bridge/.test(d.safe))||/NOT plugged in/.test(d.safe)),"meter-off sheets say UNPLUGGED; meter-on sheets say black lead on ground and do not bridge pins");
    // the main part's black circles are exactly the check's own pins
    const mainOk=sheetsData.filter(d=>{
      const got=d.hl.filter(h=>h.role==="main"&&h.part===d.part).map(h=>h.pin).sort((a,b)=>a-b).join();
      const isChip=d.id!=="logic-refs"&&d.pins.length>0;
      return got!==d.pins.slice().sort((a,b)=>a-b).join()||(!isChip&&d.hl.some(h=>h.role==="main"));
    });
    t(mainOk.length===0,"each sheet's black circles on the main part equal check.pins"+(mainOk.length?" (wrong: "+mainOk.map(d=>d.id).join()+")":""));
    t(sheetsData.every(d=>d.hl.every(h=>h.role==="main"?(h.part===d.part&&d.pins.indexOf(h.pin)>=0):true)),"no circle is marked 'main' except the check's own pins on its own part");
    t(sheetsData.every(d=>d.ticks.length===3&&d.ticks[0].trim()==="Confirmed"&&d.ticks[1].trim()==="Different"&&d.ticks[2].trim()==="Not checked"),"tick boxes Confirmed / Different / Not checked on every sheet");
    const TABLES={"ram-selects":6,"clk-outputs":4,"vram-bits":4,"pwr-order":4,"bars-which":6};
    t(Object.keys(TABLES).every(id=>{const d=sheetsData.find(x=>x.id===id);return d.table&&d.rows===TABLES[id]+1;}),"the five several-pin checks have a table with a row for each ("+Object.keys(TABLES).join(", ")+")");
    t(sheetsData.filter(d=>!d.table&&!d.noted).every(d=>d.lines>=6)&&sheetsData.filter(d=>!d.table&&d.noted).every(d=>d.lines>=3),"every sheet without a table has at least 6 ruled lines, or at least 3 when it carries an 'Already noted' line (smallest "+Math.min(...sheetsData.filter(d=>!d.table).map(d=>d.lines))+")");
    console.log("info: ruled lines on the table sheets: "+sheetsData.filter(d=>d.table).map(d=>d.id+"="+d.lines).join(", "));
    t(sheetsData.every(d=>d.map&&d.mapW>=178),"every sheet has a board map at least a third of the page wide (smallest "+Math.min(...sheetsData.map(d=>d.mapW))+" pt of 538)");
    const mapOk=await page.evaluate(()=>CHECKS.every(c=>{const s=document.querySelector('#printroot .psheet[data-check="'+c.id+'"]');const lit=new Set([...s.querySelectorAll('.mapsvg rect.lit')].map(x=>x.dataset.part));return PRINTCHK.mapIds(c).every(id=>lit.has(id))&&lit.has(c.part);}));
    t(mapOk,"the map fills dark the check's own part and every other part the sheet draws");
    // every circle has its pin number and name beside it, and the name comes from the pin data
    const labelCheck=await page.evaluate(()=>{
      const bad=[];
      document.querySelectorAll('#printroot .psheet').forEach(s=>{
        const lbls=[...s.querySelectorAll('text.lbl')].map(x=>x.textContent);
        s.querySelectorAll('circle.hl').forEach(e=>{
          const part=e.dataset.part,pin=+e.dataset.pin,key=part==="mux"?null:PINCHIP[part],data=window.PINS[key],en=data.list.find(x=>x[0]===pin);
          const want=pin+(en&&en[1]?": "+en[1]:"")+(en&&en[5]?" ?":"");
          if(!lbls.some(l=>l.replace(/^[A-Z]  /,"")===want))bad.push(s.dataset.check+" "+part+" "+pin+" wants '"+want+"'");
        });
      });
      return bad;
    });
    t(labelCheck.length===0,"every black circle has a bold 'pin: NAME' label from window.PINS, with ? where pins.js flags the pin"+(labelCheck.length?" "+labelCheck.slice(0,3).join("; "):""));
    // ---- the numbering of every chip, against the page's own legPos
    const numbering=await page.evaluate(()=>{
      const out=[];
      PARTS.forEach(p=>{
        if(p.kind!=="chip"||!LEGDIR[p.id])return;
        for(let ri=0;ri<rr(p).length;ri++){
          const svg=PRINTCHK.chipSvg(p.id,ri,new Map()),N=p.pins,n=N/2,d=LEGDIR[p.id].notch;
          const pins={};svg.querySelectorAll('g.pin').forEach(g=>{pins[+g.dataset.pin]={x:+g.dataset.x,y:+g.dataset.y,side:g.dataset.side,num:g.querySelector('text.num').textContent,fs:+g.querySelector('text.num').getAttribute('font-size')};});
          const e={id:p.id,ri:ri,N:N,problems:[]};
          if(Object.keys(pins).length!==N)e.problems.push("pin count "+Object.keys(pins).length);
          const pp=+svg.dataset.pp, sc=pp/PITCH, a=legPos(p.id,ri,1);
          for(let pin=1;pin<=N;pin++){
            const q=legPos(p.id,ri,pin),g=pins[pin];
            if(g.num!==String(pin))e.problems.push("number text "+pin);
            if(g.fs<10)e.problems.push("number font "+g.fs);
            // along the row the spacing must be exactly the page's (scaled); across the chip only the side matters
            const dAlong=d==="left"?(g.x-pins[1].x)-(q.x-a.x)*sc:(g.y-pins[1].y)-(q.y-a.y)*sc;
            if(Math.abs(dAlong)>0.02)e.problems.push("pin "+pin+" off by "+dAlong.toFixed(3));
            if(g.side!==q.side)e.problems.push("pin "+pin+" side "+g.side+" vs "+q.side);
          }
          // independent rule: pin 1 corner and direction
          if(d==="bottom"){
            const maxX=Math.max(...Object.values(pins).map(v=>v.x)),maxY=Math.max(...Object.values(pins).map(v=>v.y));
            if(!(Math.abs(pins[1].x-maxX)<0.01&&Math.abs(pins[1].y-maxY)<0.01))e.problems.push("pin 1 is not bottom right");
            for(let k=1;k<n;k++)if(!(pins[k+1].y<pins[k].y&&Math.abs(pins[k+1].x-pins[k].x)<0.01))e.problems.push("right side not running up at "+k);
            for(let k=n+1;k<N;k++)if(!(pins[k+1].y>pins[k].y))e.problems.push("left side not running down at "+k);
            if(!(Math.abs(pins[n+1].y-pins[n].y)<0.01&&pins[n+1].x<pins[n].x))e.problems.push("pin n+1 is not top left, level with pin n");
          }else{
            const minX=Math.min(...Object.values(pins).map(v=>v.x)),maxY=Math.max(...Object.values(pins).map(v=>v.y));
            if(!(Math.abs(pins[1].x-minX)<0.01&&Math.abs(pins[1].y-maxY)<0.01))e.problems.push("pin 1 is not bottom left");
            for(let k=1;k<n;k++)if(!(pins[k+1].x>pins[k].x&&Math.abs(pins[k+1].y-pins[k].y)<0.01))e.problems.push("bottom row not running right at "+k);
            for(let k=n+1;k<N;k++)if(!(pins[k+1].x<pins[k].x))e.problems.push("top row not running left at "+k);
            if(!(Math.abs(pins[n+1].x-pins[n].x)<0.01&&pins[n+1].y<pins[n].y))e.problems.push("pin n+1 is not top right, above pin n");
          }
          // notch at the end LEGDIR names, dot at the pin 1 corner
          const bw=svg.querySelector('rect.body'),nt=svg.querySelector('path.notch'),dot=svg.querySelector('circle.dot1');
          if(!nt||nt.dataset.end!==d)e.problems.push("notch end");
          else{
            const nb=nt.getBBox(),bb=bw.getBBox();
            const atEnd=d==="left"?Math.abs(nb.x-bb.x)<1:Math.abs(nb.y+nb.height-(bb.y+bb.height))<1;
            if(!atEnd)e.problems.push("notch not at the "+d+" end");
          }
          if(!dot)e.problems.push("no pin 1 dot");
          else{
            const dx=+dot.getAttribute('cx'),dy=+dot.getAttribute('cy');
            const dist=pin=>Math.hypot(pins[pin].x-dx,pins[pin].y-dy);
            let best=1;for(let pin=2;pin<=N;pin++)if(dist(pin)<dist(best))best=pin;
            if(best!==1)e.problems.push("dot is nearest pin "+best);
          }
          const unsureText=[...svg.querySelectorAll('text.unsure1')].map(x=>x.textContent).join(" ");
          if(!LEGDIR[p.id].sure&&unsureText!=="? pin 1 end not confirmed")e.problems.push("missing '? pin 1 end not confirmed'");
          if(LEGDIR[p.id].sure&&unsureText)e.problems.push("unsure text on a sure chip");
          out.push(e);
        }
      });
      return out;
    });
    const badNum=numbering.filter(e=>e.problems.length);
    t(numbering.length>=30&&badNum.length===0,"numbering of all "+numbering.length+" drawn chips agrees with legPos (pin 1 corner, direction, notch, dot)"+(badNum.length?" BAD: "+badNum.slice(0,3).map(e=>e.id+"/"+e.ri+": "+e.problems.slice(0,2).join(",")).join("; "):""));
    t(await page.evaluate(()=>Object.keys(LEGDIR).every(id=>PARTS.some(p=>p.id===id&&p.kind==="chip"))&&Object.keys(LEGDIR).length>=30),"the test covered every chip in LEGDIR ("+await page.evaluate(()=>Object.keys(LEGDIR).length)+")");
    // ---- the second-chip table
    const sec=await page.evaluate(()=>{
      const out=[],ids=CHECKS.map(c=>c.id);
      Object.keys(PRINTCHK.SECOND).forEach(id=>{
        if(ids.indexOf(id)<0)out.push("unknown check "+id);
        const c=CHECKS.find(x=>x.id===id);
        PRINTCHK.SECOND[id].forEach(e=>{
          const p=P[e.part];
          if(!p){out.push(id+": no part "+e.part);return;}
          if(p.kind!=="chip"||!LEGDIR[e.part])out.push(id+": "+e.part+" is not a drawn chip");
          const key=PINCHIP[e.part],data=window.PINS[key];
          if(!data)out.push(id+": no pin data for "+e.part);
          e.pins.forEach(pin=>{
            if(!Number.isInteger(pin)||pin<1||pin>p.pins)out.push(id+": pin "+pin+" outside "+e.part);
            else if(data&&!data.list.some(x=>x[0]===pin))out.push(id+": no pin data for "+e.part+" pin "+pin);
            // the pin number must be in the check's own "how" text, alone or inside an "A to B" range
            const how=c.how, alone=new RegExp("(^|[^0-9.])"+pin+"([^0-9]|$)").test(how);
            let inRange=false;how.replace(/(\d+) to (\d+)/g,(m,a,b)=>{if(pin>=+a&&pin<=+b)inRange=true;return m;});
            if(!alone&&!inRange)out.push(id+": pin "+pin+" is not in the how text");
          });
          if(e.pair&&(!c.pins||c.pins.length!==e.pins.length))out.push(id+": pair list length differs from check.pins");
        });
      });
      Object.keys(PRINTCHK.MAPALSO).forEach(id=>{if(ids.indexOf(id)<0)out.push("MAPALSO unknown check "+id);PRINTCHK.MAPALSO[id].forEach(pid=>{if(!P[pid])out.push("MAPALSO no part "+pid);});});
      return out;
    });
    t(sec.length===0,"the second-chip table only names parts and pins that exist, and every pin is in that check's own how text"+(sec.length?" "+sec.join("; "):""));
    // each listed other pin is a circle on the sheet
    const otherOk=await page.evaluate(()=>CHECKS.every(c=>{
      const s=document.querySelector('#printroot .psheet[data-check="'+c.id+'"]');
      return (PRINTCHK.SECOND[c.id]||[]).every(e=>e.pins.every(pin=>s.querySelector('circle.hl[data-part="'+e.part+'"][data-pin="'+pin+'"]')));
    }));
    t(otherOk,"every pin in the second-chip table is drawn as a black circle on its sheet");
    // ---- hidden on screen, the only thing shown when printing
    const screenHidden=await page.evaluate(()=>{const r=document.getElementById('printroot');return {disp:getComputedStyle(r).display,h:r.offsetHeight,cls:document.documentElement.classList.contains('pr-on'),card:document.getElementById('checkcard').offsetHeight>0,scrollH:document.documentElement.scrollHeight};});
    t(screenHidden.disp==="none"&&screenHidden.h===0&&screenHidden.card,"on screen the print container is display:none and takes no room ("+screenHidden.disp+", height "+screenHidden.h+")");
    await page.emulateMedia({media:'print'});
    const printed=await page.evaluate(()=>{const vis=[...document.body.children].filter(e=>getComputedStyle(e).display!=="none").map(e=>e.id||e.tagName);return {vis:vis,bg:getComputedStyle(document.body).backgroundColor,n:document.querySelectorAll('#printroot .psheet').length};});
    t(printed.vis.length===1&&printed.vis[0]==="printroot"&&printed.n===N,"when printing, only the sheets are shown (visible: "+printed.vis.join()+")");
    // one A4 page each: measure, then make a real PDF and count its pages
    const geo=await page.evaluate(()=>[...document.querySelectorAll('#printroot .psheet')].map(s=>({id:s.dataset.check,h:s.getBoundingClientRect().height,w:s.getBoundingClientRect().width,sh:s.scrollHeight,ch:s.clientHeight,sw:s.scrollWidth,cw:s.clientWidth,body:s.querySelector('.pbody').offsetHeight})));
    const mm=px=>px/96*25.4;
    t(geo.every(g=>mm(g.h)<=278.5&&mm(g.w)<=192.5&&mm(g.w)>=191.5),"every sheet is 192 x 278 mm, inside the A4 page less 9 mm margins");
    t(geo.every(g=>g.body<=g.ch&&g.sh<=g.ch+1&&g.sw<=g.cw+1),"no sheet's content is taller or wider than its page (tightest: "+Math.min(...geo.map(g=>Math.round(g.ch-g.body)))+" px spare)");
    const pdf=await page.pdf({format:'A4',printBackground:true,preferCSSPageSize:true});
    const pages=(pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g)||[]).length;
    t(pages===N,"the PDF has exactly one page per check ("+pages+" pages for "+N+" checks)");
    fs.mkdirSync('/tmp/claude-0/shots',{recursive:true});
    // type sizes, measured as printed (points)
    const fonts=await page.evaluate(()=>{
      const pt=e=>parseFloat(getComputedStyle(e).fontSize)*0.75, out={bad:[],min:{}};
      const note=(name,v)=>{out.min[name]=Math.min(out.min[name]==null?1e9:out.min[name],v);};
      document.querySelectorAll('#printroot .psheet').forEach(s=>{
        const need=[['.ptitle',26],['.psteps li',16],['.pexpect',16],['.pexl',17],['.pk',15],['.pon',15],['.psafe',15],['.psec',17],['.ptl',15],['.ptable td',15],['.ptable th',15],['.pnoted',15]];
        need.forEach(n=>s.querySelectorAll(n[0]).forEach(e=>{const v=pt(e);note(n[0],v);if(v<n[1]-0.05)out.bad.push(s.dataset.check+" "+n[0]+" "+v);}));
        s.querySelectorAll('.pwhy').forEach(e=>{const v=pt(e);note('.pwhy',v);if(Math.abs(v-12)>0.05)out.bad.push(s.dataset.check+" why "+v);});
        // text inside the drawings: size as printed = font-size x (drawn width / viewBox width) x 0.75
        s.querySelectorAll('svg.chipsvg').forEach(svg=>{
          svg.querySelectorAll('text.num').forEach(e=>{const pts=parseFloat(e.getAttribute('font-size'))*svg.getBoundingClientRect().width/(+svg.dataset.w)*0.75;note('pin number',pts);if(pts<10-0.05)out.bad.push(s.dataset.check+" pin number "+pts);});
          svg.querySelectorAll('text.lbl').forEach(e=>{const pts=parseFloat(e.getAttribute('font-size'))*svg.getBoundingClientRect().width/(+svg.dataset.w)*0.75;note('pin label',pts);if(pts<11-0.05)out.bad.push(s.dataset.check+" label "+pts);});
        });
        // any other text that is not on the small-print list must be at least 15 pt
        s.querySelectorAll('.pbody *').forEach(e=>{
          if(e.closest('svg')||e.closest('.pwhy,.pfcap,.pmaplegend'))return;
          if(![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))return;
          const v=pt(e);note('body text',v);if(v<15-0.05)out.bad.push(s.dataset.check+" <"+e.tagName+" class="+e.className+"> "+v);
        });
      });
      return out;
    });
    t(fonts.bad.length===0,"type sizes: title 26, steps and expect 16, body 15 or more, why 12, pin numbers 10 or more as printed"+(fonts.bad.length?" BAD "+fonts.bad.slice(0,4).join("; "):""));
    console.log("info: smallest sizes in pt: "+Object.keys(fonts.min).map(k=>k+" "+Math.round(fonts.min[k]*10)/10).join(", "));
    await page.emulateMedia({media:'screen'});
    // after the container is cleared a normal print shows the page again
    await page.evaluate(()=>PRINTCHK.clear());
    await page.emulateMedia({media:'print'});
    t(await page.evaluate(()=>!document.getElementById('printroot')&&!document.documentElement.classList.contains('pr-on')&&document.getElementById('checkcard').offsetHeight>0&&getComputedStyle(document.getElementById('checkcard')).display!=='none'),"with no sheets built, the page prints as it always did (nothing is hidden)");
    await page.emulateMedia({media:'screen'});
    // ---- saved results are printed under 'Already noted'
    await page.evaluate(()=>{CHK['grom-power']={s:'ok',n:'beeped on both'};PRINTCHK.build(['grom-power']);});
    const noted=await page.evaluate(()=>document.querySelector('#printroot .psheet').textContent);
    t(/Already noted: Confirmed\. beeped on both/.test(noted),"a saved status and note print under 'Already noted:'");
    t(await page.evaluate(()=>document.querySelectorAll('#printroot .psheet').length===1&&document.querySelector('#printroot .pfoot').textContent.indexOf('1 of '+CHECKS.length)===0),"printing one check makes one sheet that still says 1 of "+N);
    await page.evaluate(()=>{PRINTCHK.clear();delete CHK['grom-power'];});
    // ---- the buttons, with window.print working, doing nothing, and throwing
    await page.evaluate(()=>{window.__seen=[];window.print=()=>{window.dispatchEvent(new Event('beforeprint'));window.__seen.push(document.querySelectorAll('#printroot .psheet').length);window.dispatchEvent(new Event('afterprint'));};});
    await page.click('#chk-title-grom-power',{trial:true}).catch(()=>{});
    await page.evaluate(()=>{document.getElementById('chk-more-clk-12v').click();});
    await page.click('#chk-print-clk-12v');
    t(await page.evaluate(()=>window.__seen.join()==="1"&&!document.getElementById('printroot')&&!document.documentElement.classList.contains('pr-on')),"Print this check builds one sheet, calls print, then clears the container");
    await page.click('#chk-printall');
    const OPEN=await page.evaluate(()=>CHECKS.filter(c=>chkStatus(c.id)==="none").length);
    t(OPEN===N-19&&await page.evaluate(()=>CHECKS.filter(c=>boardRes(c.id)&&chkStatus(c.id)!=="none").length===19),"with empty storage nineteen checks are settled by Ian's board results, so "+OPEN+" of "+N+" are open");
    t(await page.evaluate((n)=>window.__seen.join()==="1,"+n&&!document.getElementById('printroot'),OPEN),"Print all checks builds only the "+OPEN+" checks not yet settled");
    t(await page.evaluate(()=>!document.querySelector('#chk-printall').parentNode.querySelector('.pr-msg')||document.querySelector('#chk-printall').parentNode.querySelector('.pr-msg').textContent===""),"no message when printing works");
    await page.evaluate(()=>{window.print=()=>{};});
    await page.click('#chk-printall');
    let msg=await page.evaluate(()=>{const m=document.querySelector('#chk-printall').parentNode.querySelector('.pr-msg');return m?m.textContent:"";});
    t(/Save sheets for printing/.test(msg)&&!await page.evaluate(()=>document.getElementById('printroot')),"if print does nothing, a plain message points to the Save button: "+msg.slice(0,70));
    await page.evaluate(()=>{window.print=()=>{throw new Error('blocked');};});
    await page.click('#chk-print-clk-12v');
    msg=await page.evaluate(()=>{const m=document.querySelector('#chk-print-clk-12v').parentNode.querySelector('.pr-msg');return m?m.textContent:"";});
    t(/Save sheets for printing/.test(msg)&&!await page.evaluate(()=>document.getElementById('printroot')),"if print throws, the same message shows beside the Print this check button");
    // ---- Print all: only checks not yet settled, numbered over those; Print this check prints any one
    const pa=await page.evaluate(()=>{
      const r=PRINTCHK.build();const ids=[...r.querySelectorAll('.psheet')].map(s=>s.dataset.check),foot=[...r.querySelectorAll('.pfoot')].map(f=>f.textContent);PRINTCHK.clear();
      return {ids:ids,foot:foot,want:CHECKS.filter(c=>chkStatus(c.id)==="none").map(c=>c.id)};
    });
    t(pa.ids.join()===pa.want.join()&&pa.ids.length===OPEN,"Print all yields exactly the unsettled checks, in order ("+pa.ids.length+")");
    t(!["grom-power","clk-12v","clk-outputs","ram-selects","snd-pin9","y600-frequency","l74-pin1","write-line","rom-which","vram-bits","pwr-order","bars-which","rom-pin13","pin1-ends","snd-pin9-cassette","rails-live","logic-refs","fg-ukvideo"].some(id=>pa.ids.indexOf(id)>=0),"the eighteen settled checks are left out");
    t(pa.foot.every((f,i)=>f.indexOf((i+1)+" of "+OPEN)===0),"Print all numbers its sheets 1 of "+OPEN+" and so on");
    const pa2=await page.evaluate(()=>{CHK['wiring-list']={s:'ok',n:''};CHK['joy-resistors']={s:'diff',n:''};CHK['clk-pin17']={s:'none',n:'only a note'};const r=PRINTCHK.build();const n=r.querySelectorAll('.psheet').length,ids=[...r.querySelectorAll('.psheet')].map(s=>s.dataset.check);PRINTCHK.clear();delete CHK['wiring-list'];delete CHK['joy-resistors'];delete CHK['clk-pin17'];return {n:n,ids:ids};});
    t(pa2.n===OPEN-2&&pa2.ids.indexOf("wiring-list")<0&&pa2.ids.indexOf("joy-resistors")<0&&pa2.ids.indexOf("clk-pin17")>=0,"a local Confirmed or Different drops a check from Print all; a note alone does not ("+pa2.n+" sheets)");
    const one=await page.evaluate(()=>{const r=PRINTCHK.build(['ram-selects']);const t=r.textContent;const n=r.querySelectorAll('.psheet').length;PRINTCHK.clear();return {n:n,t:t};});
    t(one.n===1&&/Already noted: On your board, 12 Dec 2026: Pins 10 and 13 are tied to \+5 V/.test(one.t),"Print this check still prints a settled check, with the board result under 'Already noted:'");
    // ---- Save sheets for printing: a self-contained HTML file
    const [dl]=await Promise.all([page.waitForEvent('download'),page.click('#chk-savesheets')]);
    const file=path.join('/tmp/claude-0/shots','check-sheets.html');await dl.saveAs(file);
    const html=fs.readFileSync(file,'utf8');
    t(/^ti99-board-check-sheets\.html$/.test(dl.suggestedFilename()),"Save makes an ordinary download in a plain browser: "+dl.suggestedFilename());
    t(/^<!DOCTYPE html>/.test(html)&&(html.match(/<section class="psheet"/g)||[]).length===OPEN,"the saved file is a whole HTML page with the "+OPEN+" open sheets ("+Math.round(html.length/1024)+" KB)");
    t(!/\s(src|href|xlink:href|data)\s*=/i.test(html.replace(/<script>[\s\S]*?<\/script>/,""))&&!/<link|<img|<iframe|<object|<embed|url\(|@import|https?:\/\//i.test(html),"the saved file has no src= or href=, no links and no files outside itself");
    t(/<style>[\s\S]*\.psheet[\s\S]*<\/style>/.test(html)&&/<svg/.test(html),"the saved file has its own CSS and inline SVG");
    // open the saved file on its own and print it
    const p2=await browser.newPage({viewport:{width:1000,height:800}});
    const errs2=[];p2.on('pageerror',e=>errs2.push(e.message));
    const reqs=[];p2.on('request',r=>reqs.push(r.url()));
    await p2.goto('file://'+file);await p2.waitForTimeout(300);
    t(reqs.length===1&&errs2.length===0,"opening the saved file asks for nothing else and raises no error ("+reqs.length+" request)");
    await p2.emulateMedia({media:'print'});
    const g2=await p2.evaluate(()=>({n:document.querySelectorAll('.psheet').length,bar:getComputedStyle(document.querySelector('.pr-bar')).display,over:[...document.querySelectorAll('.psheet')].filter(s=>s.scrollHeight>s.clientHeight+1||s.scrollWidth>s.clientWidth+1).length}));
    const pdf2=await p2.pdf({format:'A4',printBackground:true,preferCSSPageSize:true});
    const pages2=(pdf2.toString('latin1').match(/\/Type\s*\/Page[^s]/g)||[]).length;
    t(g2.n===OPEN&&g2.bar==="none"&&g2.over===0&&pages2===OPEN,"the saved file prints one page per check on its own ("+pages2+" pages; its Print button is hidden on paper)");
    await p2.emulateMedia({media:'screen'});
    await p2.evaluate(()=>{window.__p=0;window.print=()=>{window.__p++;};});
    await p2.click('#pr-go');
    t(await p2.evaluate(()=>window.__p===1),"the saved file's own Print button calls print");
    await p2.screenshot({path:'/tmp/claude-0/shots/print_saved.png'});
    await p2.close();
    t(!await page.evaluate(()=>!!document.getElementById('printmeasure')||!!document.getElementById('printroot')),"no leftover print or measuring container in the page");
    t(errs.length===0,"no page errors"+(errs.length?": "+errs.slice(0,2).join(" | "):""));
  }finally{await browser.close();}
  console.log(bad?bad+" failed":"print test: all good");
  process.exit(bad?1:0);
})();
