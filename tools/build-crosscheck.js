// Builds crosscheck.js from the per-sheet findings in docs/crosscheck/*.json.
// Usage: node tools/build-crosscheck.js
// The findings record, pin by pin, whether TI's own schematic (docs/TI-99-4A-schematics-TI-original.pdf, sheets 1 to 5)
// shows the same connection as our wiring list (nets.js). REVIEW holds the lead's rulings on every "differ" after looking at the scan.
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'),dir=path.join(root,'docs','crosscheck');
const W=require(path.join(root,'nets.js'));
const known=new Set();for(const n in W.nets)for(const p of W.nets[n])known.add(p[0]+'.'+p[1]);for(const p of W.nc)known.add(p[0]+'.'+p[1]);
// verdict codes: a agree, d differ, u could not be read, n not drawn on TI's sheet
const REVIEW={
 'U600.32':['a',"TI's label for the far end reads U500 pin 11, but TI's own sheet 3 shows this wire arriving at U300 pin 11. Taken as a misprint."],
 'U605.6':['a',"TI draws the 100 ohm resistor (R526) on its sheet 5 rather than here. Same wire."],
 'U606.13':['a',"Same wire. Only the numbering of the two ends of resistor R527 differs, which does not matter."],
 'U511.14':['a',"TI's note: an SN94624 (the chip on this board) takes its 447 kHz clock from the GROM clock through link W502; an SN76489 would take 3.58 MHz through W104. The wiring list matches the SN94624 arrangement."],
 'U601.3':['d',"TI's sheet prints this clock output (phase 3, through R602 to processor pin 28) as pin 3. The wiring list and the chip's pin table both say pin 8, with pin 3 as ground. The printed 3 may be a broken 8. Check with a meter."],
 'U601.8':['d',"The wiring list and the chip's pin table put clock phase 3 here (through R602 to processor pin 28). TI's sheet prints the pin number as 3. The printed 3 may be a broken 8. Check with a meter."],
 'U607.1':['d',"TI's sheet prints -5 V on this pin. The wiring list has +5 V. A lost stroke in the print is likely. Check with a meter."],
 'U600.61':['d',"TI's drawing has no joining dot where this write line crosses the wire from U608 pin 16 to U602 pin 5. The wiring list joins them. Probably a dot missing from the drawing. Check with a meter."],
 'U608.16':['d',"TI's drawing has no joining dot where this wire crosses the processor's write line (pin 61). The wiring list joins them. Probably a dot missing from the drawing. Check with a meter."],
 'U602.5':['d',"TI's drawing has no joining dot where this wire crosses the processor's write line (pin 61). The wiring list joins them. Probably a dot missing from the drawing. Check with a meter."],
 'U511.9':['d',"TI also joins this pin to the cassette circuit (the R403/R417 point, cassette socket pin 4). The wiring list only has R510 to side port pin 44."],
 'U504.16':['d',"TI feeds this supply pin through a ferrite bead (L501) from +5 V. The wiring list leaves the bead out and goes straight to +5 V."],
 'U505.16':['d',"TI feeds this supply pin through a ferrite bead (L501) from +5 V. The wiring list leaves the bead out and goes straight to +5 V."],
 'U506.14':['d',"TI feeds this supply pin through a ferrite bead (L501) from +5 V. The wiring list leaves the bead out and goes straight to +5 V."],
 'J400.8':['d',"Hand-written numbers on TI's sheet put the tape input (through L402) on pin 9 and L403 on pin 8. The wiring list has them the other way round. Weak evidence."],
 'J400.9':['d',"Hand-written numbers on TI's sheet put the tape input (through L402) on pin 9 and L403 on pin 8. The wiring list has them the other way round. Weak evidence."]
};
const rank={d:4,a:3,u:2,n:1}, code={agree:'a',differ:'d',unreadable:'u',not_drawn:'n'};
const pins={},notes={},sheetOf={},dropped=[];
for(const f of fs.readdirSync(dir).filter(f=>/^findings_.*\.json$/.test(f)).sort()){
  const d=JSON.parse(fs.readFileSync(path.join(dir,f),'utf8'));
  for(const p of d.pins){
    const k=p.ref+'.'+String(p.pin);const c=code[p.verdict];
    if(!c||!known.has(k)){dropped.push(k+' ('+f+')');continue;}
    if(!pins[k]||rank[c]>rank[pins[k]]){pins[k]=c;sheetOf[k]=String(d.sheet).replace(/[ab]$/,'');}
  }
}
const unreviewed=Object.keys(pins).filter(k=>pins[k]==='d'&&!REVIEW[k]);
for(const k in REVIEW){if(!known.has(k))throw new Error('REVIEW names unknown pin '+k);pins[k]=REVIEW[k][0];notes[k]=REVIEW[k][1];}
if(unreviewed.length)throw new Error('differ without a review ruling: '+unreviewed.join(', '));
const count={a:0,d:0,u:0,n:0};for(const k in pins)count[pins[k]]++;
// compact: per ref, a string of codes indexed by pin is awkward for connectors with odd pin names, so keep a flat map
const out={
 source:"TI's own console schematic, sheets 1 to 5 (pages 59 to 63 of a TI manual), 600 dpi scan from archive.org/details/ti-99-4-a-schematics. The PDF is not included here: download it from archive.org. Read pin by pin on 16 November 2026 and compared with the wiring list. It is the US console drawing. Agreement between two drawings is not a check on the board.",
 count, pins, notes, sheet:sheetOf
};
const body="/* Cross-check of the wiring list against TI's own schematic. GENERATED by tools/build-crosscheck.js: do not edit by hand. */\n(function(){\nvar X="+JSON.stringify(out)+";\nif(typeof window!=='undefined')window.XCHECK=X;\nif(typeof module!=='undefined'&&module.exports)module.exports=X;\n})();\n";
fs.writeFileSync(path.join(root,'crosscheck.js'),body);
console.log('pins',Object.keys(pins).length,JSON.stringify(count),'| dropped (pin not in wiring list):',dropped.length);
if(dropped.length)console.log(dropped.join(', '));
