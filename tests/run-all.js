// Runs every check for the Motherboard Explorer. Usage: node tests/run-all.js
// 1. pulls the page's inline script out of index.html, 2. checks syntax, 3. runs the test files.
const fs=require('fs'),path=require('path'),cp=require('child_process');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
fs.writeFileSync(path.join(__dirname,'.page-script.js'),scripts[scripts.length-1][1]);
const run=(args)=>{const r=cp.spawnSync(process.execPath,args,{encoding:'utf8'});const out=(r.stdout||'')+(r.stderr||'');return {ok:r.status===0,out};};
let bad=0;
for(const a of [['--check',path.join(__dirname,'.page-script.js')],['--check',path.join(root,'pins.js')],['--check',path.join(root,'core.js')],['--check',path.join(root,'nets.js')],['--check',path.join(root,'crosscheck.js')],['--check',path.join(root,'sams.js')],['--check',path.join(root,'guides.js')],['--check',path.join(root,'passives.js')],['--check',path.join(root,'faults.js')],['--check',path.join(root,'breaks.js')],['--check',path.join(root,'print.js')],['--check',path.join(root,'repairlog.js')]]){const r=run(a);if(!r.ok){bad++;console.log('SYNTAX FAIL',a[1],r.out);}}
for(const [f,want] of [['run.js','ran ok'],['pins_test.js','data test: all good'],['dom_test.js','all pinout tests passed'],['nets_test.js','nets test: all good'],['wiring_test.js','wiring test: all good'],['legs_test.js','legs test: all good'],['pinstate_test.js','pinstate test: all good'],['xcheck_test.js','xcheck test: all good'],['scope_test.js','scope test: all good'],['gates_test.js','gates test: all good'],['underside_test.js','underside test: all good'],['layout_test.js','layout test: all good'],['sams_test.js','sams test: all good'],['place_test.js','place test: all good'],['faults_test.js','faults test: all good'],['bench_test.js','bench test: all good'],['breaks_test.js','breaks test: all good'],['draw_test.js','draw test: all good'],['session_test.js','session test: all good'],['snapshot_test.js','snapshot test: all good'],['print_test.js','print test: all good'],['repairlog_test.js','repairlog test: all good'],['passives_test.js','passives test: all good']]){
  const r=run([path.join(__dirname,f)]);const ok=r.ok&&r.out.includes(want)&&!/\bFAIL\b/.test(r.out);
  console.log((ok?'PASS ':'FAIL ')+f);if(!ok){bad++;console.log(r.out.split('\n').slice(-25).join('\n'));}
}
console.log(bad?bad+' check(s) failed':'ALL CHECKS PASSED');process.exit(bad?1:0);
