// Builds sams.js from the two files in docs/sams/ (what the SAMS Computerfacts manual prints for a working console).
// Usage: node tools/build-sams.js
//   docs/sams/logic.json  the SAMS Logic Chart (PDF pages 34 to 36): H, L, P or * for each chip pin, with footnotes
//   docs/sams/volts.json  the DC voltages and scope pictures (PDF pages 11 to 15)
// Only chips that exist in nets.js are kept (the power board U1 to U4 and the transistors are left out).
// Nothing is guessed: every value is copied as printed. The few hand-written tables below say where a scope picture belongs
// (read from the picture's own target text in volts.json) and put the footnotes into plain words.
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'),dir=path.join(root,'docs','sams');
const W=require(path.join(root,'nets.js'));
const logic=JSON.parse(fs.readFileSync(path.join(dir,'logic.json'),'utf8'));
const volts=JSON.parse(fs.readFileSync(path.join(dir,'volts.json'),'utf8'));

// Every real pin in the wiring list, as "REF.PIN" (joined pins and pins shown as not connected)
const known=new Set();for(const n in W.nets)for(const p of W.nets[n])known.add(p[0]+'.'+p[1]);for(const p of W.nc)known.add(p[0]+'.'+p[1]);
const isChip=ref=>/^U\d+$/.test(ref)&&!!W.parts[ref];
const skipped=[];

// The logic chart's footnotes (1) to (11) in plain words, for the page to show
const FNPLAIN={
 '1':'pulses while sound is playing','2':'pulses while the 6 key is pressed','3':'pulses while the Y key is pressed','4':'pulses while the H key is pressed',
 '5':'pulses while the N key is pressed','6':'pulses while the Z key is pressed','7':'pulses while the Q key is pressed','8':'pulses while the A key is pressed',
 '9':'pulses while the 2 key is pressed','10':'pulses while a program is being saved to tape','11':'pulses while a program is being loaded from tape'
};
// Which chip pins the voltages were taken at in BASIC rather than on the title screen (the note on SAMS page 14)
const inBasic=(ref,pin)=>(ref==='U100'&&((pin>=3&&pin<=11)||(pin>=25&&pin<=32)))||/^U10[2-9]$/.test(ref);

// Where each scope picture belongs: the chip pins named in its target text in volts.json (a wire between two chips shows the same signal at both ends).
// Pictures left out here have no chip pin in their target (tape node 48, video node 73, the power board) or are not sure (11_34 to 11_36, 13_3, 13_4).
// 13_5 is the page 13 copy of the box that page 14 shows as 14_3, so only 14_3 is tied to the pin.
const WFPINS={
 '11_1':['U300.34'],'11_2':['U300.32'],'11_3':['U300.6'],'11_4':['U300.7'],'11_5':['U300.9'],'11_6':['U300.33'],'11_7':['U300.8'],'11_8':['U300.31'],
 '11_9':['U300.20'],'11_10':['U300.30'],'11_11':['U300.26','U302.13'],'11_12':['U300.21','U302.1'],'11_13':['U300.22','U302.3'],'11_14':['U300.3'],
 '11_15':['U300.28'],'11_16':['U300.5'],'11_17':['U601.18'],'11_18':['U601.1'],'11_19':['U601.16'],'11_20':['U600.9'],'11_21':['U600.28'],
 '11_22':['U600.25'],'12_1':['U600.8'],'11_23':['U601.14'],'11_24':['U601.15'],'11_25':['U601.6'],'11_26':['U600.32'],'11_27':['U601.7'],
 '11_28':['U600.31'],'11_29':['U600.62'],'11_30':['U600.30'],'11_31':['U302.6'],'11_32':['U302.10'],'11_33':['U302.11'],'11_38':['U400.7'],
 '13_1':['U511.7'],'13_2':['U100.16'],'14_1':['U100.1'],'14_2':['U100.2'],'14_3':['U100.40'],'14_4':['U100.36'],'14_6':['U100.37']
};
// Where the printed time per division looks odd (the dot of ".2" lost in the scan, or the two copies of one box disagreeing). Shown as printed, with this note.
const TIMENOTE={
 '11_21':'printed 2 µs here; the other phase drawings print 0.2 µs',
 '11_23':'printed 2 µs here; the other clock drawings print 0.2 µs',
 '14_1':'page 13 prints 2 µs for the same picture',
 '14_3':'page 13 prints 2 µs for the same picture'
};
// A shorter wording of the picture's shape: the first clause, without brackets, cut at a word
// ("same as 11_20: thin dashes..." keeps only the part after the colon, and a cut never ends on a little word)
const shorten=s=>{
  let t=s.split(';')[0].replace(/\s*\([^)]*\)/g,'').trim();
  t=t.replace(/^(same as|[a-z ]*like) \d+_\d+:?\s*/,'');
  if(t.length>100){t=t.slice(0,100);t=t.slice(0,t.lastIndexOf(' '));}
  return t.replace(/(\s+(at|the|a|of|with|and|on|to|in))+$/,'');
};

const pins={};
const rec=(ref,pin)=>pins[ref+'.'+pin]||(pins[ref+'.'+pin]={});
// 1. the logic chart
for(const ref in logic.chips){
  if(!isChip(ref))continue;
  for(const pin in logic.chips[ref]){
    const k=ref+'.'+pin;if(!known.has(k)){skipped.push('logic '+k);continue;}
    const m=/^([HLP*])(?:\((\d+)\))?$/.exec(logic.chips[ref][pin]);
    if(!m)throw new Error('cannot read logic value '+k+' = '+logic.chips[ref][pin]);
    const r=rec(ref,pin);r.s=m[1];if(m[2])r.fn=+m[2];
  }
}
// 2. the voltages
for(const x of volts.volts){
  if(!isChip(x.chip))continue;
  const k=x.chip+'.'+x.pin;if(!known.has(k)){skipped.push('volts '+k);continue;}
  const r=rec(x.chip,x.pin);r.v=x.v;r.vq=!!x.dotFaint;r.pg=x.page;if(inBasic(x.chip,+x.pin))r.b=true;
}
for(const x of volts.varies){   // U100 pins printed "VARIES" instead of a number
  if(!isChip(x.chip))continue;
  const k=x.chip+'.'+x.pin;if(!known.has(k)){skipped.push('varies '+k);continue;}
  const r=rec(x.chip,x.pin);r.v='varies';r.vq=false;r.pg=x.page;if(inBasic(x.chip,+x.pin))r.b=true;
}
// 3. the scope pictures
const waveforms={};
for(const w of volts.waveforms){
  waveforms[w.id]={target:w.target,sure:!!w.targetSure,vpp:w.vpp,time:w.time,base:w.baseline,caption:w.caption||'',shape:shorten(w.shape),shapeFull:w.shape,pg:w.page};
  if(TIMENOTE[w.id])waveforms[w.id].tnote=TIMENOTE[w.id];
}
for(const id in WFPINS){
  if(!waveforms[id])throw new Error('no scope picture '+id);
  for(const k of WFPINS[id]){
    const [ref,pin]=k.split('.');
    if(!isChip(ref)||!known.has(k)){skipped.push('scope '+k);continue;}
    (rec(ref,pin).wf=rec(ref,pin).wf||[]).push(id);
  }
}
// 4. where the chart and the picture disagree: the chart says plain high or low, but a sure picture shows the signal moving.
// A chart footnote that names the same condition as the picture's caption (a key pressed, tape, sound) is not a disagreement.
// Pins with no footnote whose picture was only taken under a condition (U300 pin 20) are marked too, with the caption shown beside the picture.
for(const k in pins){
  const r=pins[k];if(!r.wf||(r.s!=='H'&&r.s!=='L'))continue;
  if(r.fn)continue;
  r.dis=true;
}
// 5. drop anything that has no reading at all
for(const k in pins)if(!pins[k].s&&!pins[k].v&&!(pins[k].wf&&pins[k].wf.length))delete pins[k];
// 6. keep only the pictures that some pin points at, or that are not tied to a pin (kept so nothing is hidden), in the order printed
const out={
  source:'SAMS Computerfacts CC2 manual for the TI-99/4A: Logic Chart (PDF pages 34 to 36) and the voltage and scope pages (PDF pages 11 to 15)',
  conditions:{logic:logic.conditions,volts:volts.conditions,basicMode:'U100 pins 3 to 11 and 25 to 32, and U102 to U109, were measured with the computer in BASIC mode (SAMS page 14 note).'},
  key:logic.key,
  fnPlain:FNPLAIN,
  pins:pins,
  waveforms:waveforms
};
const body='/* Readings from the SAMS manual for a working console. GENERATED by tools/build-sams.js from docs/sams/: do not edit by hand. Text only: no pictures from the manual. */\n'+
 '(function(){\nvar S='+JSON.stringify(out)+';\nif(typeof window!==\'undefined\')window.SAMSREAD=S;\nif(typeof module!==\'undefined\'&&module.exports)module.exports=S;\n})();\n';
fs.writeFileSync(path.join(root,'sams.js'),body);
const n=Object.keys(pins).length,wn=Object.values(pins).filter(r=>r.wf).length,dn=Object.keys(pins).filter(k=>pins[k].dis);
console.log('sams.js: '+n+' pins, '+wn+' with a scope picture, '+Object.keys(waveforms).length+' pictures');
console.log('chart and picture differ at: '+dn.join(', '));
if(skipped.length)console.log('left out (not in nets.js): '+skipped.join(', '));
