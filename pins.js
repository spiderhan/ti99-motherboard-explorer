/* Pinout data for the TI-99/4A Motherboard Explorer.
   Schema per chip: {title, pins, source, note?, list:[[pin, name, what it does, type, TI-99/4A note?, unconfirmed?], ...]}
   type is one of: p5 p12 m5 gnd clock addr data ctrl io nc sup
   (sup = a supply pin whose voltage is not known for this board)
   A trailing * on a name means the signal is active low.
   A 6th element of true means the pin could not be confirmed from a source (the page shows "not confirmed").
   Only add a TI-99/4A note (5th element) if a source says so. Use "" when there is no note but a 6th element is needed. */
(function(){
"use strict";

// Build a run of pins: first pin number, how many, and a function that returns [name, text, type, note?].
function run(first,count,mk){
  const out=[];
  for(let i=0;i<count;i++){const r=mk(first+i,i);out.push([first+i].concat(r));}
  return out;
}
const NC=["NC","Not connected inside the chip","nc"];

const PINS={};

/* ---------- TMS9900 processor, 64 pins ---------- */
PINS["TMS9900"]={
  title:"TMS9900 processor",
  pins:64,
  source:"TI TMS 9900 Microprocessor Data Manual, 1976 (ftp.mirrorservice.org/sites/www.bitsavers.org/components/ti/TMS9900/TMS_9900_Microprocessor_Data_Manual_May76.pdf); same 64 pins in citylan.it/index.php/9900; signal wording from TI MP001 data manual, 1978 (electrickery.hosting.philpem.me.uk/comp/tms7k/doc/MP001_TMS9900MicroDataMan_August1978.pdf); RESET note from unige.ch/medecine/nouspikel/ti99/tim9904.htm",
  note:"Pins 37 to 39, 57 and 58 are not connected inside the chip.",
  list:[].concat(
    [[1,"VBB","-5 V supply","m5"],
     [2,"VCC","+5 V supply","p5"],
     [3,"WAIT","High while the processor is waiting for slow memory","ctrl"],
     [4,"LOAD*","Pull low to force a non-maskable interrupt","ctrl"],
     [5,"HOLDA","High when the processor has let go of the buses","ctrl"],
     [6,"RESET*","Low resets the processor","ctrl","In the TI-99/4A the clock chip drives this line (TIM9904 pin 4, FFQ)."],
     [7,"IAQ","High while the processor is fetching an instruction","ctrl"],
     [8,"PHI1","Clock phase 1 input","clock"],
     [9,"PHI2","Clock phase 2 input","clock"]],
    run(10,15,(p)=>["A"+(24-p),"Address line "+(24-p),"addr"]),
    [[25,"PHI4","Clock phase 4 input","clock"],
     [26,"VSS","Ground","gnd"],
     [27,"VDD","+12 V supply","p12"],
     [28,"PHI3","Clock phase 3 input","clock"],
     [29,"DBIN","High while the processor is reading data in","ctrl"],
     [30,"CRUOUT","CRU data out: bits sent out one at a time","io"],
     [31,"CRUIN","CRU data in: bits read in one at a time","io"],
     [32,"INTREQ*","Low asks the processor for an interrupt","io"],
     [33,"IC3","Interrupt level code, bit 3 (lowest). Read while INTREQ* is low","io"],
     [34,"IC2","Interrupt level code, bit 2","io"],
     [35,"IC1","Interrupt level code, bit 1","io"],
     [36,"IC0","Interrupt level code, bit 0 (highest)","io"],
     [37].concat(NC),[38].concat(NC),[39].concat(NC),
     [40,"VSS","Ground","gnd"]],
    run(41,16,(p)=>["D"+(p-41),"Data bus bit "+(p-41),"data"]),
    [[57].concat(NC),[58].concat(NC),
     [59,"VCC","+5 V supply","p5"],
     [60,"CRUCLK","Says the data on CRUOUT is valid","io"],
     [61,"WE*","Low while the processor writes to memory","ctrl"],
     [62,"READY","High means memory is ready. Low makes the processor wait","ctrl"],
     [63,"MEMEN*","Low when the address lines hold a memory address","ctrl"],
     [64,"HOLD*","Low asks the processor to let go of the buses","ctrl"]]
  )
};

/* ---------- TIM9904 clock generator, 20 pins ---------- */
PINS["TIM9904"]={
  title:"TIM9904 clock generator",
  pins:20,
  source:"unige.ch/medecine/nouspikel/ti99/tim9904.htm (Thierry Nouspikel's TI-99/4A Tech Pages). No second source found for this chip.",
  note:"Pins marked * on the clock phases are inverted copies at 5 V for ordinary logic chips. The unstarred phases swing to 12 V for the processor.",
  list:[
    [1,"TANK1","One side of the tuning circuit that sets the oscillator speed","clock"],
    [2,"TANK2","Other side of the tuning circuit","clock"],
    [3,"GND","Ground","gnd"],
    [4,"FFQ","Output of the reset flip-flop","ctrl","In the TI-99/4A this drives the processor's RESET* line."],
    [5,"FFD","Input of the reset flip-flop","ctrl"],
    [6,"PHI4*","Clock phase 4, inverted, 5 V level","clock"],
    [7,"PHI3*","Clock phase 3, inverted, 5 V level","clock"],
    [8,"PHI3","Clock phase 3, 12 V level, to the processor","clock","It also clocks the reset flip-flop inside this chip."],
    [9,"PHI4","Clock phase 4, 12 V level, to the processor","clock"],
    [10,"GND","Ground","gnd"],
    [11,"PHI2","Clock phase 2, 12 V level, to the processor","clock"],
    [12,"PHI1","Clock phase 1, 12 V level, to the processor","clock"],
    [13,"VDD","+12 V supply","p12"],
    [14,"PHI1*","Clock phase 1, inverted, 5 V level","clock"],
    [15,"PHI2*","Clock phase 2, inverted, 5 V level","clock"],
    [16,"OSCOUT","5 V logic copy of the oscillator","clock"],
    [17,"OSCIN","Not settled (?). Our pin source calls it a 5 V logic input for an outside oscillator. TI's Servicing Manual (October 1983) says this pin, tied to +5 V through R604, switches the clock outputs on. See the To confirm list.","clock"],
    [18,"XTAL1","Crystal connection","clock"],
    [19,"XTAL2","Crystal connection","clock"],
    [20,"VCC","+5 V supply","p5"]
  ]
};

/* ---------- TMS4732 4K x 8 ROM, 24 pins ---------- */
PINS["TMS4732"]={
  title:"TMS4732 ROM (4K x 8)",
  pins:24,
  source:"unige.ch/medecine/nouspikel/ti99/roms.htm (Nouspikel); layout checked against the TI MOS Memory Data Book, 1984 (kuiper.mirrorservice.org/sites/www.bitsavers.org/components/ti/_dataBooks/1984_TI_MOS_Memory_Data_Book.pdf). TI calls the data pins O1 to O8 and the data book's text had no entry for pin 13. Pin 13 as the fourth data output is backed by TI's own console schematic and Krenicki's redraw, which both join U610 pin 13 to processor pin 45 (D4) and U611 pin 13 to pin 53 (D12) (checked 12 December 2026).",
  note:"Two chips share one address. One supplies the top byte of each word and the other the bottom byte.",
  list:[].concat(
    run(1,8,(p)=>["A"+(8-p),"Address line "+(8-p),"addr"]),
    run(9,3,(p)=>["D"+(p-9),"Data out, bit "+(p-9)+" (TI's data book calls it O"+(p-8)+")","data"]),
    [[12,"VSS","Ground","gnd"]],
    run(13,5,(p)=>["D"+(p-10),"Data out, bit "+(p-10)+" (TI's data book calls it O"+(p-9)+")","data"]),
    [[18,"A11","Address line 11","addr"],
     [19,"A10","Address line 10","addr"],
     [20,"CS1*","Chip select 1: low turns the chip on","ctrl","In the console a 74LS138 output (Y0*) drives this through a 1K resistor."],
     [21,"CS2*","Chip select 2: low turns the chip on","ctrl","In the console this is wired to ground."],
     [22,"A9","Address line 9","addr"],
     [23,"A8","Address line 8","addr"],
     [24,"VCC","+5 V supply","p5"]]
  )
};

/* ---------- MCM6810 128 x 8 RAM, 24 pins ---------- */
PINS["MCM6810"]={
  title:"MCM6810 RAM (128 x 8)",
  pins:24,
  source:"dtsheet.com/doc/513996/nte-nte6810 (NTE6810, the replacement for this part). A second datasheet text agreed on pins 3 to 8, 16 to 24 but was too scrambled to settle the rest. Pins 10 to 15 on this console: Ian's meter check on his own board, 12 December 2026 (pins 10 and 13 beeped to +5 V on pin 24; pins 12, 14 and 15 beeped to ground on pin 1; pin 11 beeped to neither).",
  note:"Four of the six chip selects are active low and two are active high (from the datasheet count). On Ian's board, 12 December 2026: pins 10 and 13 are tied to +5 V (active high), pins 12, 14 and 15 are tied to ground (active low), and pin 11 is the one driven by the logic. Pin 11 is active low worked out from Ian's meter check and the datasheet count, not read from a datasheet.",
  list:[].concat(
    [[1,"VSS","Ground","gnd"]],
    run(2,8,(p)=>["D"+(p-2),"Data bit "+(p-2)+" (two-way)","data"]),
    // Pins 10 to 15 are settled by Ian's meter check (12 December 2026). A star means active low, as everywhere in this file.
    [[10,"CS0","Chip select 0, active high. Tied to +5 V on Ian's board, so it is always on","ctrl"],
     [11,"CS1*","Chip select 1, active low. Tied to neither ground nor +5 V on Ian's board, so the logic drives it. Active low worked out from Ian's meter check and the datasheet count","ctrl"],
     [12,"CS2*","Chip select 2, active low. Tied to ground on Ian's board, so it is always on","ctrl"],
     [13,"CS3","Chip select 3, active high. Tied to +5 V on Ian's board, so it is always on","ctrl"],
     [14,"CS4*","Chip select 4, active low. Tied to ground on Ian's board, so it is always on","ctrl"],
     [15,"CS5*","Chip select 5, active low. Tied to ground on Ian's board, so it is always on","ctrl"]],
    [[16,"R/W","Read or write control","ctrl"]],
    run(17,7,(p)=>["A"+(23-p),"Address line "+(23-p),"addr"]),
    [[24,"VCC","+5 V supply","p5"]]
  )
};

/* ---------- 74LS245 bus transceiver, 20 pins ---------- */
PINS["SN74LS245"]={
  title:"74LS245 bus transceiver",
  pins:20,
  source:"unige.ch/medecine/nouspikel/ti99/ttl.htm (Nouspikel); same pins in the Fairchild/TI datasheet text at komponenten.es.aau.dk (74LS245.pdf.pdf)",
  note:"One 8-bit two-way switch between side A and side B.",
  list:[].concat(
    [[1,"DIR","Direction: sets whether data flows A to B or B to A","ctrl"]],
    run(2,8,(p)=>["A"+(p-1),"Side A, line "+(p-1),"data"]),
    [[10,"GND","Ground","gnd"]],
    run(11,8,(p)=>["B"+(19-p),"Side B, line "+(19-p),"data"]),
    [[19,"OE*","Output enable: low switches the chip on","ctrl"],
     [20,"VCC","+5 V supply","p5"]]
  )
};

/* ---------- 74LS373 octal latch, 20 pins ---------- */
const LATCH=[[2,"1Q","Latch 1 output"],[3,"1D","Latch 1 input"],[4,"2D","Latch 2 input"],[5,"2Q","Latch 2 output"],
  [6,"3Q","Latch 3 output"],[7,"3D","Latch 3 input"],[8,"4D","Latch 4 input"],[9,"4Q","Latch 4 output"],
  [12,"5Q","Latch 5 output"],[13,"5D","Latch 5 input"],[14,"6D","Latch 6 input"],[15,"6Q","Latch 6 output"],
  [16,"7Q","Latch 7 output"],[17,"7D","Latch 7 input"],[18,"8D","Latch 8 input"],[19,"8Q","Latch 8 output"]];
PINS["SN74LS373"]={
  title:"74LS373 octal latch",
  pins:20,
  source:"unige.ch/medecine/nouspikel/ti99/ttl.htm (Nouspikel); same pins in TI's SN54LS373 / SN74LS373 datasheet (ti.com/lit/gpn/sn54ls373)",
  note:"Eight memory cells in one chip. Pin 11 is called C on TI's datasheet and LE on some others.",
  list:[[1,"OC*","Output control: low switches the outputs on","ctrl"]].concat(
    LATCH.slice(0,8).map(r=>[r[0],r[1],r[2],"data"]),
    [[10,"GND","Ground","gnd"],
     [11,"C","Latch enable: the latch holds its value when this drops","ctrl"]],
    LATCH.slice(8).map(r=>[r[0],r[1],r[2],"data"]),
    [[20,"VCC","+5 V supply","p5"]]
  )
};

/* ---------- 74LS244 octal buffer, 20 pins ---------- */
PINS["SN74LS244"]={
  title:"74LS244 octal buffer",
  pins:20,
  source:"unige.ch/medecine/nouspikel/ti99/ttl.htm (Nouspikel); same pins at build-electronic-circuits.com/7400-series-integrated-circuits/74hc244-74ls244/ and in the NTE 74LS240/241/244 datasheet (datasheet.ciiva.com)",
  note:"Two separate 4-bit one-way buffers in one package. Each has its own enable pin.",
  list:[
    [1,"1G*","Enable for buffer 1: low switches it on","ctrl"],
    [2,"1A1","Buffer 1, input 1","data"],
    [3,"2Y4","Buffer 2, output 4","data"],
    [4,"1A2","Buffer 1, input 2","data"],
    [5,"2Y3","Buffer 2, output 3","data"],
    [6,"1A3","Buffer 1, input 3","data"],
    [7,"2Y2","Buffer 2, output 2","data"],
    [8,"1A4","Buffer 1, input 4","data"],
    [9,"2Y1","Buffer 2, output 1","data"],
    [10,"GND","Ground","gnd"],
    [11,"2A1","Buffer 2, input 1","data"],
    [12,"1Y4","Buffer 1, output 4","data"],
    [13,"2A2","Buffer 2, input 2","data"],
    [14,"1Y3","Buffer 1, output 3","data"],
    [15,"2A3","Buffer 2, input 3","data"],
    [16,"1Y2","Buffer 1, output 2","data"],
    [17,"2A4","Buffer 2, input 4","data"],
    [18,"1Y1","Buffer 1, output 1","data"],
    [19,"2G*","Enable for buffer 2: low switches it on","ctrl"],
    [20,"VCC","+5 V supply","p5"]
  ]
};

/* ---------- 74LS138 decoder, 16 pins ---------- */
PINS["SN74LS138"]={
  title:"74LS138 decoder (1 of 8)",
  pins:16,
  source:"unige.ch/medecine/nouspikel/ti99/ttl.htm (Nouspikel); same pins at components101.com/ics/74ls138-3-8-line-decoder-ic",
  note:"Exactly one output goes low when A, B and C pick it and all three enables are right. The sources I read did not say which processor address lines feed each decoder on the board.",
  list:[
    [1,"A","Select input A (the lowest of the three)","addr"],
    [2,"B","Select input B","addr"],
    [3,"C","Select input C (the highest of the three)","addr"],
    [4,"G2A*","Enable: must be low","ctrl"],
    [5,"G2B*","Enable: must be low","ctrl"],
    [6,"G1","Enable: must be high","ctrl"],
    [7,"Y7*","Output 7: goes low when 7 is picked","ctrl"],
    [8,"GND","Ground","gnd"],
    [9,"Y6*","Output 6: goes low when 6 is picked","ctrl"],
    [10,"Y5*","Output 5: goes low when 5 is picked","ctrl"],
    [11,"Y4*","Output 4: goes low when 4 is picked","ctrl"],
    [12,"Y3*","Output 3: goes low when 3 is picked","ctrl"],
    [13,"Y2*","Output 2: goes low when 2 is picked","ctrl"],
    [14,"Y1*","Output 1: goes low when 1 is picked","ctrl"],
    [15,"Y0*","Output 0: goes low when 0 is picked","ctrl","In the TI-99/4A a Y0* output feeds the console ROM chip select (through 1K)."],
    [16,"VCC","+5 V supply","p5"]
  ]
};

/* ---------- TMS9929A video chip, 40 pins ---------- */
const VCD=run(17,8,(p)=>["CD"+(24-p),"Processor data bus, bit "+(24-p),"data"]);
VCD[7][4]="Bit 0 is the top bit, as TI numbers them.";
PINS["TMS9929A"]={
  title:"TMS9929A video chip",
  pins:40,
  source:"unige.ch/medecine/nouspikel/ti99/tms9918a.htm (Nouspikel); TI TMS9918A/9928A/9929A Video Display Processors Data Manual, 1982 (git.applefritter.com/Apple-1-Tools/apple1-videocard-lib/raw/branch/main/docs/TMS9918A_TMS9928A_TMS9929A_Video_Display_Processors_Data_Manual_Nov82.pdf)",
  note:"The US TMS9918A differs only on pins 35 (EXTVID, external video in), 36 (COMVID, composite video out) and 38 (CPUCLK, colour-burst clock out). The sources disagree on which of pins 39 and 40 is labelled XTAL1; both go to the crystal, so it makes no difference when probing.",
  list:[].concat(
    [[1,"RAS*","Row address strobe for the video RAM chips","ctrl"],
     [2,"CAS*","Column address strobe for the video RAM chips","ctrl"]],
    run(3,8,(p)=>["AD"+(10-p),"Video RAM address out (and data out when writing), bit "+(10-p),"addr"]),
    [[11,"R/W*","Video RAM write strobe: low writes, high reads","ctrl"],
     [12,"VSS","Ground","gnd"],
     [13,"MODE","Tells the chip if the processor is sending data or a command","ctrl","In the TI-99/4A this follows address line A14."],
     [14,"CSW*","Processor write strobe: low means a write to the chip","ctrl"],
     [15,"CSR*","Processor read strobe: low means a read from the chip","ctrl"],
     [16,"INT*","Interrupt out to the processor, once per frame","io","In the TI-99/4A this goes to the TMS9901 (its INT2* input)."]],
    VCD,
    run(25,8,(p)=>["RD"+(32-p),"Read data coming in from the video RAM, bit "+(32-p),"data"]),
    [[33,"VCC","+5 V supply","p5"],
     [34,"RESET*/SYNC","Low resets the chip. High takes an outside video sync","ctrl"],
     [35,"B-Y","Picture out: blue colour-difference signal","io","On the US TMS9918A this pin is EXTVID, an external video input."],
     [36,"Y","Picture out: brightness and sync","io","On the US TMS9918A this pin is COMVID, the composite video output."],
     [37,"GROMCLK","Clock out for the GROMs (crystal divided by 24)","clock","Pulled up to +5 V through 1K."],
     [38,"R-Y","Picture out: red colour-difference signal","io","On the US TMS9918A this pin is CPUCLK, a colour-burst clock output."],
     [39,"XTAL1","Crystal connection (10.738635 MHz)","clock"],
     [40,"XTAL2","Crystal connection","clock"]]
  )
};

/* ---------- TMS9901 programmable systems interface, 40 pins ---------- */
PINS["TMS9901"]={
  title:"TMS9901 input and output chip",
  pins:40,
  source:"TI TMS 9901 Programmable Systems Interface data sheet, 1978 (bitsavers.mirrorservice.org/components/ti/TMS9900/TMS_9901_Programmable_Systems_Interface_Jul78.pdf); TI-99/4A use from ninerpedia.org/wiki/Programmable_Systems_Interface_TMS_9901 and ninerpedia.org/wiki/TI-99/4A_CRU_definitions; cassette input at pin 30 from the 1984 SAMS Computerfacts for the TI-99/4A",
  note:"Pins 23 and 27 to 34 do two jobs: an interrupt input (INT15 down to INT7) or a port bit (P7 up to P15). Ninerpedia's two pages disagree about the cassette input (pin 29 or pin 30). The 1984 SAMS Computerfacts supports pin 30.",
  list:[
    [1,"RST1*","Power-up reset: low clears all the interrupt masks","ctrl"],
    [2,"CRUOUT","CRU data from the processor","io"],
    [3,"CRUCLK","CRU clock: says the data on CRUOUT is valid","io"],
    [4,"CRUIN","CRU data sent back to the processor","io"],
    [5,"CE*","Chip enable: low lets the processor talk to this chip","ctrl"],
    [6,"INT6*","Interrupt input 6 (active low)","io","TI-99/4A: keyboard row input. Also the joystick down switch."],
    [7,"INT5*","Interrupt input 5 (active low)","io","TI-99/4A: keyboard row input. Also the joystick right switch."],
    [8,"INT4*","Interrupt input 4 (active low)","io","TI-99/4A: keyboard row input. Also the joystick left switch."],
    [9,"INT3*","Interrupt input 3 (active low)","io","TI-99/4A: keyboard row input. Also the joystick fire button."],
    [10,"PHI","System clock input","clock"],
    [11,"INTREQ*","Low tells the processor an enabled interrupt is waiting","io"],
    [12,"IC3","Interrupt level code to the processor, bit 3 (lowest)","io"],
    [13,"IC2","Interrupt level code to the processor, bit 2","io"],
    [14,"IC1","Interrupt level code to the processor, bit 1","io"],
    [15,"IC0","Interrupt level code to the processor, bit 0 (highest)","io"],
    [16,"VSS","Ground","gnd"],
    [17,"INT1*","Interrupt input 1 (active low, highest priority)","io"],
    [18,"INT2*","Interrupt input 2 (active low)","io","TI-99/4A: the video chip's once-per-frame interrupt comes in here."],
    [19,"P6","I/O port bit 6 (each port pin is set as input or output)","io","TI-99/4A: cassette motor 1 control."],
    [20,"P5","I/O port bit 5","io","TI-99/4A: Alpha Lock selector. The answer comes back on INT7 (pin 34)."],
    [21,"P4","I/O port bit 4","io","TI-99/4A: one of three bits (P2 to P4) that pick a keyboard column."],
    [22,"P3","I/O port bit 3","io","TI-99/4A: one of three bits (P2 to P4) that pick a keyboard column."],
    [23,"INT15*/P7","Interrupt input 15, or I/O port bit 7","io","TI-99/4A: cassette motor 2 control."],
    [24,"S4","CRU address select bit 4 (picks which bit)","addr"],
    [25,"S3","CRU address select bit 3","addr"],
    [26,"P2","I/O port bit 2","io","TI-99/4A: one of three bits (P2 to P4) that pick a keyboard column."],
    [27,"INT14*/P8","Interrupt input 14, or I/O port bit 8","io","TI-99/4A: audio gate."],
    [28,"INT13*/P9","Interrupt input 13, or I/O port bit 9","io","TI-99/4A: cassette output."],
    [29,"INT12*/P10","Interrupt input 12, or I/O port bit 10","io","TI-99/4A: pulled up to +5 V through 10K. One source calls this the cassette input, but the 1984 SAMS Computerfacts supports pin 30."],
    [30,"INT11*/P11","Interrupt input 11, or I/O port bit 11","io","TI-99/4A: cassette input. The 1984 SAMS Computerfacts says to check U300 pin 30 when a tape will not load. One source says pin 29 instead."],
    [31,"INT10*/P12","Interrupt input 10, or I/O port bit 12","io","TI-99/4A: keyboard row input."],
    [32,"INT9*/P13","Interrupt input 9, or I/O port bit 13","io","TI-99/4A: keyboard row input."],
    [33,"INT8*/P14","Interrupt input 8, or I/O port bit 14","io","TI-99/4A: keyboard row input."],
    [34,"INT7*/P15","Interrupt input 7, or I/O port bit 15","io","TI-99/4A: keyboard row input. Also the joystick up switch and the Alpha Lock reading."],
    [35,"S2","CRU address select bit 2","addr"],
    [36,"S1","CRU address select bit 1","addr"],
    [37,"P1","I/O port bit 1","io","TI-99/4A: not connected."],
    [38,"P0","I/O port bit 0","io","TI-99/4A: not connected."],
    [39,"S0","CRU address select bit 0","addr"],
    [40,"VCC","+5 V supply","p5"]
  ]
};

/* ---------- TI GROM (TMC0430 type), 16 pins ---------- */
PINS["GROM"]={
  title:"GROM (TMC0430 type)",
  pins:16,
  source:"MAME source header, git.redump.net/mame/plain/src/devices/machine/tmc0430.cpp; blunham.com/Misc/Texas/Mine/Groms.html. The two agree. Nouspikel's GROM page could not be fetched.",
  note:"GROMs have no ordinary datasheet. These names are MAME's. Pin 16 sits at about -0.7 V, so it is a reference, not a true ground.",
  list:[].concat(
    run(1,8,(p)=>["AD"+(8-p),"Shared address and data line "+(8-p),"data"]),
    [[9,"VCC","+5 V supply","p5"],
     [10,"GS*","GROM select: low wakes this GROM up","ctrl"],
     [11,"MO","Mode: picks the address counter or the data bytes","ctrl","High picks the address counter, low the data. In the TI-99/4A it follows address line A14."],
     [12,"M","Direction: read from the GROM or write to it","ctrl","High reads, low writes. In the TI-99/4A it follows DBIN from the processor."],
     [13,"GRC","Clock input, about 447 kHz","clock","In the TI-99/4A it comes from the video chip (GROMCLK, pin 37)."],
     [14,"VDD","-5 V supply","m5"],
     [15,"GR","Ready: held low until the GROM has its data","ctrl","Shared by all GROMs and tied to the processor's READY line."],
     [16,"VSS","Ground reference, about -0.7 V","gnd"]]
  )
};

/* ---------- SN94624 / TMS9919 / SN76489 sound chip, 16 pins ---------- */
PINS["SN94624"]={
  title:"SN94624 sound chip (TMS9919 / SN76489 type)",
  pins:16,
  source:"github.com/maxint-rd/mxUnifiedSN76489; TI SN76496 data in the Tandy 1000 HX manual (manualslib.com/manual/1366743/Tandy-1000-Hx.html?page=324); same pin positions at tinytapeout.com/chips/ttgf0p2/513 and majicdesigns.github.io/MD_SN76489/page_hardware.html",
  note:"Read from SN76489 and SN76496 sources, since the SN94624 is the same family. TI numbers the data bits from the top, so D0 is the top bit. Hobby sites often label the same pins the other way round (pin 10 as D0).",
  list:[
    [1,"D2","Data bit 2","data"],
    [2,"D1","Data bit 1","data"],
    [3,"D0","Data bit 0, the top bit","data"],
    [4,"READY","Open-collector output: says the chip has taken the data","ctrl"],
    [5,"WE*","Write enable: low latches the data byte","ctrl"],
    [6,"CE*","Chip enable: low switches the chip on","ctrl"],
    [7,"AUDIO OUT","Sound output, all channels mixed","io"],
    [8,"GND","Ground","gnd"],
    [9,"NC","Not connected on the SN76489 family (a test reset on the SN76496). On Ian's board (12 December 2026) it reaches neither ground nor +5 V, and the pad it connects to looked to go nowhere when the board was backlit","nc","",true],
    [10,"D7","Data bit 7, the bottom bit","data"],
    [11,"D6","Data bit 6","data"],
    [12,"D5","Data bit 5","data"],
    [13,"D4","Data bit 4","data"],
    [14,"CLOCK","Clock input","clock"],
    [15,"D3","Data bit 3","data"],
    [16,"VCC","+5 V supply","p5"]
  ]
};
// Pin 9 is flagged: the sources described the SN76489 and SN76496, not the console's own chip.

/* ---------- TMS4116 16K x 1 dynamic RAM, 16 pins ---------- */
PINS["TMS4116"]={
  title:"TMS4116 dynamic RAM (16K x 1)",
  pins:16,
  source:"circuits-diy.com/4116-16k-video-ram-datasheet/; same pins in the TI MOS Memory Data Book, 1984 (kuiper.mirrorservice.org/sites/www.bitsavers.org/components/ti/_dataBooks/1984_TI_MOS_Memory_Data_Book.pdf)",
  note:"The seven address pins are used twice: the row half arrives with RAS*, the column half with CAS*. It needs three supplies.",
  list:[
    [1,"VBB","-5 V supply","m5"],
    [2,"D","Data in","data"],
    [3,"W*","Write enable: low writes, high reads","ctrl"],
    [4,"RAS*","Row address strobe","ctrl"],
    [5,"A0","Address bit 0 (row and column share these pins)","addr"],
    [6,"A2","Address bit 2","addr"],
    [7,"A1","Address bit 1","addr"],
    [8,"VDD","+12 V supply","p12"],
    [9,"VCC","+5 V supply","p5"],
    [10,"A5","Address bit 5","addr"],
    [11,"A4","Address bit 4","addr"],
    [12,"A3","Address bit 3","addr"],
    [13,"A6","Address bit 6","addr"],
    [14,"Q","Data out","data"],
    [15,"CAS*","Column address strobe","ctrl"],
    [16,"VSS","Ground","gnd"]
  ]
};

/* ---------- Small logic chips, 14 pins. 74LS00, 74LS03 and 74LS32 share one layout: four gates, A and B in, Y out. ---------- */
function gate4(kind){      // kind: what each gate does, in plain words
  const g=[];
  [[1,2,3],[4,5,6]].forEach((t,i)=>{g.push([t[0],(i+1)+"A","Gate "+(i+1)+", input A","io"],[t[1],(i+1)+"B","Gate "+(i+1)+", input B","io"],[t[2],(i+1)+"Y","Gate "+(i+1)+", output ("+kind+")","io"]);});
  g.push([7,"GND","Ground","gnd"]);
  [[8,3,"Y"],[9,3,"A"],[10,3,"B"],[11,4,"Y"],[12,4,"A"],[13,4,"B"]].forEach(t=>{
    g.push([t[0],t[1]+t[2],"Gate "+t[1]+", "+(t[2]==="Y"?"output ("+kind+")":"input "+t[2]),"io"]);});
  g.push([14,"VCC","+5 V supply","p5"]);
  return g;
}
PINS["SN74LS00"]={
  title:"74LS00 quad NAND gate",
  pins:14,
  source:"TI SN7400 / SN74LS00 data sheet SDLS025 (ti.com/document-viewer/SN7400/datasheet/pin-configuration-and-functions)",
  note:"Four separate NAND gates. A gate's output goes low only when both of its inputs are high.",
  list:gate4("NAND")
};
PINS["SN74LS03"]={
  title:"74LS03 quad NAND gate (open collector)",
  pins:14,
  source:"build-electronic-circuits.com/7400-series-integrated-circuits/74hc03-74ls03/ (the page gives descriptive labels, not TI's names). Same layout as the 74LS00.",
  note:"Same pins as the 74LS00, but each output is open collector: it can only pull low, so a resistor to +5 V is needed to make it go high.",
  list:gate4("NAND, open collector")
};
PINS["SN74LS32"]={
  title:"74LS32 quad OR gate",
  pins:14,
  source:"build-electronic-circuits.com/7400-series-integrated-circuits/74hc32-74ls32/; same pins in TI's SN74ALS32 data sheet (static.chipdip.ru/lib/005/DOC004005454.pdf). TI's own LS32 sheet could not be fetched.",
  note:"Four separate OR gates. A gate's output goes high when either input is high.",
  list:gate4("OR")
};
PINS["SN74LS04"]={
  title:"74LS04 hex inverter",
  pins:14,
  source:"TI SN7404 / SN74LS04 data sheet (ti.com/lit/gpn/sn7404)",
  note:"Six separate inverters. Each output is the opposite of its input.",
  list:[
    [1,"1A","Inverter 1, input","io"],[2,"1Y","Inverter 1, output","io"],
    [3,"2A","Inverter 2, input","io"],[4,"2Y","Inverter 2, output","io"],
    [5,"3A","Inverter 3, input","io"],[6,"3Y","Inverter 3, output","io"],
    [7,"GND","Ground","gnd"],
    [8,"4Y","Inverter 4, output","io"],[9,"4A","Inverter 4, input","io"],
    [10,"5Y","Inverter 5, output","io"],[11,"5A","Inverter 5, input","io"],
    [12,"6Y","Inverter 6, output","io"],[13,"6A","Inverter 6, input","io"],
    [14,"VCC","+5 V supply","p5"]
  ]
};

/* ---------- 74LS74 dual D flip-flop, 14 pins ---------- */
PINS["SN74LS74"]={
  title:"74LS74 dual D flip-flop",
  pins:14,
  source:"onsemi SN74LS74A data sheet (electro-tech-online.com/datasheets/sn74ls74ad_onsemi.pdf). Pin numbers read from its logic symbol, because the connection diagram was an image.",
  note:"Two separate flip-flops. Each one copies its D input to Q when the clock rises, then holds it. Clear and set force Q low or high.",
  list:[
    [1,"1CLR*","Flip-flop 1 clear: low forces Q low","ctrl"],
    [2,"1D","Flip-flop 1 data input","data"],
    [3,"1CLK","Flip-flop 1 clock: D is copied when this rises","clock"],
    [4,"1PRE*","Flip-flop 1 set: low forces Q high","ctrl"],
    [5,"1Q","Flip-flop 1 output","data"],
    [6,"1Q*","Flip-flop 1 inverted output","data"],
    [7,"GND","Ground","gnd"],
    [8,"2Q*","Flip-flop 2 inverted output","data"],
    [9,"2Q","Flip-flop 2 output","data"],
    [10,"2PRE*","Flip-flop 2 set: low forces Q high","ctrl"],
    [11,"2CLK","Flip-flop 2 clock: D is copied when this rises","clock"],
    [12,"2D","Flip-flop 2 data input","data"],
    [13,"2CLR*","Flip-flop 2 clear: low forces Q low","ctrl"],
    [14,"VCC","+5 V supply","p5"]
  ]
};

/* ---------- 74LS194A 4-bit shift register, 16 pins ---------- */
PINS["SN74LS194"]={
  title:"74LS194A 4-bit shift register",
  pins:16,
  source:"Motorola SN54/74LS194A data sheet (manualmachine.com/motorola/sn54ls194aj/4329084-datasheet/), pin numbers read from its logic diagram; same pin positions in TI's SN74AS194 data sheet (ti.com/lit/gpn/sn74as194). A third scan (forums.intel.com 74194.pdf) came out scrambled and disagreed, so it was not used.",
  note:"Four memory bits that can shift left, shift right, load all four at once, or hold. TI calls the outputs QA to QD, Motorola Q0 to Q3.",
  list:[
    [1,"CLR*","Clear: low sets all four outputs low","ctrl"],
    [2,"SR","Serial input for shifting right","data"],
    [3,"A","Parallel data input A","data"],
    [4,"B","Parallel data input B","data"],
    [5,"C","Parallel data input C","data"],
    [6,"D","Parallel data input D","data"],
    [7,"SL","Serial input for shifting left","data"],
    [8,"GND","Ground","gnd"],
    [9,"S0","Mode control 0 (S0 and S1 together choose what happens on each clock)","ctrl"],
    [10,"S1","Mode control 1","ctrl"],
    [11,"CLK","Clock: the chip acts on the rising edge","clock"],
    [12,"QD","Output D","data"],
    [13,"QC","Output C","data"],
    [14,"QB","Output B","data"],
    [15,"QA","Output A","data"],
    [16,"VCC","+5 V supply","p5"]
  ]
};

/* ---------- 74LS156 dual 2-to-4 decoder, 16 pins ---------- */
PINS["SN74LS156"]={
  title:"74LS156 dual 2-line to 4-line decoder",
  pins:16,
  source:"TI SN74ALS156 data sheet (manualmachine.com/texasinstruments/sn74als156d/4331404-datasheet), the sister part with the same pins; the same layout is in TI's SN74ALS155 sheet (atta.szlcsc.com/upload/public/pdf/source/20230921/BB83F26F50A05DC50B0CA7BEEFAE0520.pdf) and for the 74LS155 at build-electronic-circuits.com/7400-series-integrated-circuits/74hc155-74ls155. Motorola's SN74LS156 sheet (manualmachine.com/datasheet/sn74ls156n/4333969-datasheet-motorola) confirms VCC on pin 16 and ground on pin 8 but its connection diagram was scrambled.",
  note:"Two decoders in one chip, sharing the select inputs A and B. In each, one output goes low when A and B pick it and the enables are right. The '156 has open-collector outputs, so each needs a pull-up resistor.",
  list:[
    [1,"1C","Decoder 1 enable: must be high","ctrl"],
    [2,"1G*","Decoder 1 enable: must be low","ctrl"],
    [3,"B","Select input B (the higher bit), shared by both decoders","addr"],
    [4,"1Y3*","Decoder 1, output 3: goes low when 3 is picked","ctrl"],
    [5,"1Y2*","Decoder 1, output 2: goes low when 2 is picked","ctrl"],
    [6,"1Y1*","Decoder 1, output 1: goes low when 1 is picked","ctrl"],
    [7,"1Y0*","Decoder 1, output 0: goes low when 0 is picked","ctrl"],
    [8,"GND","Ground","gnd"],
    [9,"2Y0*","Decoder 2, output 0: goes low when 0 is picked","ctrl"],
    [10,"2Y1*","Decoder 2, output 1: goes low when 1 is picked","ctrl"],
    [11,"2Y2*","Decoder 2, output 2: goes low when 2 is picked","ctrl"],
    [12,"2Y3*","Decoder 2, output 3: goes low when 3 is picked","ctrl"],
    [13,"A","Select input A (the lower bit), shared by both decoders","addr"],
    [14,"2G*","Decoder 2 enable: must be low","ctrl"],
    [15,"2C*","Decoder 2 enable: must be low","ctrl"],
    [16,"VCC","+5 V supply","p5"]
  ]
};

/* ---------- 74LS367A hex bus driver, 16 pins ---------- */
PINS["SN74LS367"]={
  title:"74LS367A hex buffer (3-state)",
  pins:16,
  source:"NTE74367 pin diagram (dtsheet.com/doc/1302683/data-sheet) and Hitachi HD74LS367A pin list (datasheetspdf.com/pdf/1203285/Renesas/HD74LS367A/2). They agree. TI's and Fairchild's own LS367A connection diagrams were images and could not be read.",
  note:"Six one-way buffers in two groups: four share enable 1G* and two share enable 2G*. With the enable low, each output copies its input. With it high, the output lets go (3-state).",
  list:[
    [1,"1G*","Enable for buffers 1 to 4: low switches them on","ctrl"],
    [2,"1A1","Buffer 1, input","data"],
    [3,"1Y1","Buffer 1, output","data"],
    [4,"1A2","Buffer 2, input","data"],
    [5,"1Y2","Buffer 2, output","data"],
    [6,"1A3","Buffer 3, input","data"],
    [7,"1Y3","Buffer 3, output","data"],
    [8,"GND","Ground","gnd"],
    [9,"1Y4","Buffer 4, output","data"],
    [10,"1A4","Buffer 4, input","data"],
    [11,"2Y1","Buffer 5, output","data"],
    [12,"2A1","Buffer 5, input","data"],
    [13,"2Y2","Buffer 6, output","data"],
    [14,"2A2","Buffer 6, input","data"],
    [15,"2G*","Enable for buffers 5 and 6: low switches them on","ctrl"],
    [16,"VCC","+5 V supply","p5"]
  ]
};

/* ---------- RC4558 dual op-amp, 8 pins ---------- */
PINS["RC4558"]={
  title:"RC4558 dual op-amp",
  pins:8,
  source:"TI RC4558 data sheet SLOS073 (copy at components101.com/sites/default/files/component_datasheet/ , \"Datasheet of RC4558 Dual General Purpose Op-Amp.pdf\"), 8-pin PDIP",
  note:"Two amplifiers in one chip. The data sheet gives the supply pins as VCC+ and VCC-. Which voltages this console feeds them has not been checked, so those two pins are shown as supply pins of unknown voltage.",
  list:[
    [1,"1OUT","Amplifier 1 output","io"],
    [2,"1IN-","Amplifier 1 inverting input","io"],
    [3,"1IN+","Amplifier 1 non-inverting input","io"],
    [4,"VCC-","Negative supply","sup"],
    [5,"2IN+","Amplifier 2 non-inverting input","io"],
    [6,"2IN-","Amplifier 2 inverting input","io"],
    [7,"2OUT","Amplifier 2 output","io"],
    [8,"VCC+","Positive supply","sup"]
  ]
};

/* ---------- TIL119 optocoupler, 6 pins ---------- */
PINS["TIL119"]={
  title:"TIL119 opto-isolator",
  pins:6,
  source:"ISOCOM TIL119 data sheet (manualmachine.com/isocom/til119/4454514-datasheet): infrared LED in, NPN photodarlington out, 6-pin plastic DIP, base pin unconnected. Its pin numbers could not be read from any copy. The pin order shown is the one in Fairchild's data sheet for the same 6-pin family (TIL117-M, farnell.com/datasheets/87351.pdf).",
  note:"The LED side and the output side are electrically separate: light carries the signal across. Pins 3 to 6 rest on the sister-part pin order and are marked not confirmed.",
  list:[
    [1,"ANODE","LED input, positive side","io"],
    [2,"CATHODE","LED input, negative side","io"],
    [3,"NC","Not connected inside the chip","nc","",true],
    [4,"EMITTER","Output side: emitter of the photodarlington","io","",true],
    [5,"COLLECTOR","Output side: collector of the photodarlington","io","",true],
    [6,"BASE","Base of the output transistor. The data sheet says it is left unconnected","nc","",true]
  ]
};

if(typeof window!=="undefined")window.PINS=PINS;
if(typeof module!=="undefined"&&module.exports)module.exports=PINS;
})();
