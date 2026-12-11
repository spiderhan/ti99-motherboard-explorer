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
 'U601.3':['d',"TI's sheet prints this clock output (phase 3, through R602 to processor pin 28) as pin 3. The wiring list and the chip's pin table both say pin 8, with pin 3 as ground. The printed 3 may be a broken 8. Neither drawing is a check of the board itself."],
 'U601.8':['d',"The wiring list and the chip's pin table put clock phase 3 here (through R602 to processor pin 28). TI's sheet prints the pin number as 3. The printed 3 may be a broken 8. Neither drawing is a check of the board itself."],
 'U607.1':['d',"TI's sheet prints -5 V on this pin. The wiring list has +5 V. A lost stroke in the print is likely. Neither drawing is a check of the board itself."],
 'U600.61':['d',"TI's drawing has no joining dot where this write line crosses the wire from U608 pin 16 to U602 pin 5. The wiring list joins them. Probably a dot missing from the drawing. Neither drawing is a check of the board itself."],
 'U608.16':['d',"TI's drawing has no joining dot where this wire crosses the processor's write line (pin 61). The wiring list joins them. Probably a dot missing from the drawing. Neither drawing is a check of the board itself."],
 'U602.5':['d',"TI's drawing has no joining dot where this wire crosses the processor's write line (pin 61). The wiring list joins them. Probably a dot missing from the drawing. Neither drawing is a check of the board itself."],
 'U511.9':['d',"TI also joins this pin to the cassette circuit (the R403/R417 point, cassette socket pin 4). The wiring list only has R510 to side port pin 44."],
 'U504.16':['d',"TI feeds this supply pin through a ferrite bead (L501) from +5 V. The wiring list leaves the bead out and goes straight to +5 V."],
 'U505.16':['d',"TI feeds this supply pin through a ferrite bead (L501) from +5 V. The wiring list leaves the bead out and goes straight to +5 V."],
 'U506.14':['d',"TI feeds this supply pin through a ferrite bead (L501) from +5 V. The wiring list leaves the bead out and goes straight to +5 V."],
 'J400.8':['d',"Hand-written numbers on TI's sheet put the tape input (through L402) on pin 9 and L403 on pin 8. The wiring list has them the other way round. Weak evidence."],
 'J400.9':['d',"Hand-written numbers on TI's sheet put the tape input (through L402) on pin 9 and L403 on pin 8. The wiring list has them the other way round. Weak evidence."]
};
// SAMS layer: what the SAMS ComputerFacts CC2 manual (PDF page numbers) shows at the pins where TI and the wiring list differ, plus pins TI's drawing could not be read at.
// Code a: SAMS agrees with the wiring list. Code t: SAMS agrees with TI's drawing, so the wiring list is probably wrong there.
const SAMS={
 'U601.3':['a',"SAMS (page 11) also draws phase 3 on pin 8, with pin 3 tied to ground with pin 10. Its text (page 26) lists the phases at pins 12, 11, 8 and 9."],
 'U601.8':['a',"SAMS (page 11) draws phase 3 from this pin through R602 to processor pin 28. Its text (page 26) lists the phases at pins 12, 11, 8 and 9."],
 'U607.1':['a',"SAMS (page 12) ties this pin to its +5 V supply (5.14 V), and its logic chart shows it high."],
 'U600.61':['a',"SAMS (page 12) draws joining dots from this write line to U602 pin 5 and to pin 16 of both RAM chips."],
 'U608.16':['a',"SAMS (page 12) draws a joining dot from the processor's write line (pin 61) to this pin."],
 'U602.5':['a',"SAMS (page 12) draws the processor's write line (pin 61) running straight to this pin, with a joining dot."],
 'U511.9':['t',"SAMS (pages 11 and 13) joins this pin both to R510 and, probably, to the cassette point at R403 and R417 (cassette socket pin 4) through a wire labelled SND IN. The link rests on matching that label across two pages."],
 'U504.16':['t',"SAMS (pages 13 and 15) feeds this pin from a supply that passes through coil L501, with C500 and C610 on the filtered side."],
 'U505.16':['t',"SAMS (pages 13 and 15) feeds this pin from a supply that passes through coil L501, with C500 and C610 on the filtered side."],
 'U506.14':['t',"SAMS (pages 13 and 15) feeds this pin from a supply that passes through coil L501, with C500 and C610 on the filtered side."],
 'J400.8':['a',"SAMS (page 11) puts L402 on cassette socket pin 8 and L403 on pin 9."],
 'J400.9':['a',"SAMS (page 11) puts L403 on cassette socket pin 9 and L402 on pin 8."],
 // pins TI's drawing could not be read at; SAMS reads them the same way as the wiring list
 'U609.5':['a',"SAMS (page 12) reads this pin as data line CD8, as the wiring list has it."],
 'U609.6':['a',"SAMS (page 12) reads this pin as data line CD15, as the wiring list has it."],
 'U615.5':['a',"SAMS (page 13) reads this pin as data line CD12, as the wiring list has it."],
 'U615.6':['a',"SAMS (page 13) reads this pin as data line CD10, as the wiring list has it."],
 'U616.6':['a',"SAMS (page 13) reads this pin as data line CD11, as the wiring list has it."],
 'U616.8':['a',"SAMS (page 13) reads this pin as data line CD9, as the wiring list has it."],
 'U616.10':['a',"SAMS (page 13) draws this pin to ground, as the wiring list has it."],
 'U400.5':['a',"SAMS (page 11) draws this pin to ground, as the wiring list has it."],
 'U400.6':['a',"SAMS (page 11) joins this pin to the point where R408, R410 and C411 meet, as the wiring list has it."],
 'U510.5':['a',"SAMS (page 15) takes this output through R507 to side port pin 22, as the wiring list has it."],
 'U503.5':['a',"SAMS (page 15) takes this output (A4) to side port pin 7, as the wiring list has it."],
 'U509.5':['a',"SAMS (page 15) takes this output (A7) to side port pin 17, as the wiring list has it."],
 'U600.1':['a',"SAMS (page 11) puts this pin on its -5 V supply (5.15 V), as the wiring list has it."],
 'J100.5':['a',"SAMS (page 11) takes this pin through R335 to U300 pin 9, as the wiring list has it."],
 'J100.6':['a',"SAMS (page 11) takes this pin through R339 to U300 pin 20, as the wiring list has it."],
 'J100.15':['a',"SAMS (page 11) probably takes this pin through L313 to U302 pin 12, as the wiring list has it. The line was followed through several crossings and not every one was checked."]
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
// SAMS: build the pin and note tables. Every entry must name a PDF page, and a pin not in the wiring list is an error.
const spins={},snotes={},scount={a:0,t:0};let sextra=0,sextraUnread=0;
for(const k in SAMS){
  if(!known.has(k))throw new Error('SAMS names unknown pin '+k);
  if(SAMS[k][0]!=='a'&&SAMS[k][0]!=='t')throw new Error('SAMS code for '+k);
  if(!/page/.test(SAMS[k][1]))throw new Error('SAMS note without a page: '+k);
  spins[k]=SAMS[k][0];snotes[k]=SAMS[k][1];
  if(pins[k]==='d')scount[SAMS[k][0]]++;else{if(pins[k]!=='u')throw new Error('SAMS extra pin TI did read: '+k);sextra++;}
}
if(scount.a+scount.t!==count.d)throw new Error('SAMS must settle every TI difference: '+(scount.a+scount.t)+' of '+count.d);
sextraUnread=count.u;
// compact: per ref, a string of codes indexed by pin is awkward for connectors with odd pin names, so keep a flat map
const out={
 source:"TI's own console schematic, sheets 1 to 5 (pages 59 to 63 of a TI manual), 600 dpi scan from archive.org/details/ti-99-4-a-schematics. The PDF is not included here: download it from archive.org. Read pin by pin on 16 November 2026 and compared with the wiring list. It is the US console drawing. Agreement between two drawings is not a check on the board.",
 count, pins, notes, sheet:sheetOf,
 // count: how SAMS settles the pins where TI and the wiring list differ. extra: other pins TI could not read that SAMS reads the same as the wiring list, out of extraOf.
 sams:{source:"SAMS ComputerFacts CC2, TI-99/4A Model PHC004A (Howard W. Sams, 1984). Scanned service manual. Read for the pins where TI's drawing and the wiring list differ, on 10 December 2026. Page numbers are PDF pages. Agreement between drawings is not a check on the board.",count:scount,extra:sextra,extraOf:sextraUnread,pins:spins,notes:snotes}
};
const body="/* Cross-check of the wiring list against TI's own schematic. GENERATED by tools/build-crosscheck.js: do not edit by hand. */\n(function(){\nvar X="+JSON.stringify(out)+";\nif(typeof window!=='undefined')window.XCHECK=X;\nif(typeof module!=='undefined'&&module.exports)module.exports=X;\n})();\n";
fs.writeFileSync(path.join(root,'crosscheck.js'),body);
console.log('pins',Object.keys(pins).length,JSON.stringify(count),'| dropped (pin not in wiring list):',dropped.length);
if(dropped.length)console.log(dropped.join(', '));
