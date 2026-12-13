// Makes a PDF of the printed check sheets (one A4 page per check) without a printer: node tools/print-checks-pdf.js <out.pdf>
// Uses Playwright's Chromium. The page is loaded from a temporary copy (index.html and its scripts), so nothing in this folder is touched.
// It needs no console ROMs: the sheets come from the checklist data, not from the emulator.
const fs=require('fs'),path=require('path'),os=require('os');
const out=process.argv[2];
if(!out){console.log('usage: node tools/print-checks-pdf.js <out.pdf>');process.exit(2);}
(async()=>{
  const {chromium}=require('playwright');
  const root=path.join(__dirname,'..');
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ti99-print-'));
  fs.readdirSync(root).forEach(f=>{if(/\.(html|js)$/.test(f))fs.copyFileSync(path.join(root,f),path.join(tmp,f));});
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage();
    const errs=[];page.on('pageerror',e=>errs.push(e.message));
    await page.goto('file://'+path.join(tmp,'index.html'));
    await page.waitForFunction(()=>window.PRINTCHK&&document.getElementById('checkcard')&&document.getElementById('checkcard').children.length>2,null,{timeout:15000});
    const n=await page.evaluate(()=>{PRINTCHK.build();return document.querySelectorAll('#printroot .psheet').length;});
    await page.emulateMedia({media:'print'});
    fs.mkdirSync(path.dirname(path.resolve(out)),{recursive:true});
    await page.pdf({path:out,format:'A4',printBackground:true,preferCSSPageSize:true});
    console.log('wrote '+out+' ('+n+' sheets)');
    if(errs.length){console.log('page errors: '+errs.join('; '));process.exitCode=1;}
  }finally{
    await browser.close();
    fs.rmSync(tmp,{recursive:true,force:true});
  }
})().catch(e=>{console.log('FAIL '+e.message);process.exit(1);});
