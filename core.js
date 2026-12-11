/* TI-99/4A chip-level console model.
   Each chip is a block that can be present or pulled. The processor is a real
   TMS9900 emulator, so what happens on a fault is computed, not scripted.
   This is chip-level, not pin-level: buses are modelled as whole groups of wires. */
(function (root) {
"use strict";

const HANG = { hang: true };              // thrown when a chip holds the processor waiting forever
const ST_LGT = 0x8000, ST_AGT = 0x4000, ST_EQ = 0x2000, ST_C = 0x1000, ST_OV = 0x0800, ST_OP = 0x0400, ST_X = 0x0200;
const CYCLES_PER_FRAME = 50000;           // 3 MHz / 60 frames a second
const CLOCK_HZ = 3000000;                 // one unit of this.cyc is one 3 MHz clock cycle (a third of a microsecond)
// Signal history (the "scope" feature). A ring of bus events in typed arrays. 262144 events: measured with the real ROMs, normal running
// produces about 0.25 events per clock cycle, so this holds roughly a million cycles (about a third of a second of console time), well over
// the 200,000 asked for. It costs about 3.5 MB, allocated only when recording is first switched on.
const TRACE_SIZE = 262144, TRACE_MASK = TRACE_SIZE - 1;
const K_MR = 1, K_MW = 2, K_FETCH = 3, K_CRUR = 4, K_CRUW = 5, K_INT = 6;   // event kinds: memory read, memory write, instruction fetch, CRU read, CRU write, interrupt line change
const CRU_LEN = 2;                        // the model counts no cycles for a CRU bit, so one is drawn as long as a memory access (2 cycles) and laid end to end
const CRU_LAG = 32;                       // a long CRU transfer is never drawn more than this many cycles after its instruction
const PARTS = ["cpu","clk","x12","romh","roml","ram","mux","dec","vdp","x10","v0","v1","v2","v3","v4","v5","v6","v7","s9901","g0","g1","g2","snd"];
// Which supplies each chip needs. +5 V is needed by everything.
const NEED = { cpu: ["p5","p12","m5"], clk: ["p5","p12"], g0: ["p5","m5"], g1: ["p5","m5"], g2: ["p5","m5"] };
for (let i = 0; i < 8; i++) NEED["v" + i] = ["p5","p12","m5"];
const PALETTE = [0x000000,0x000000,0x21C842,0x5EDC78,0x5455ED,0x7D76FC,0xD4524D,0x42EBF5,0xFC5554,0xFF7978,0xD4C154,0xE6CE80,0x21B03B,0xC95BBA,0xCCCCCC,0xFFFFFF]
  .map(c => 0xFF000000 | ((c & 0xFF) << 16) | (c & 0xFF00) | (c >> 16));   // to ABGR for canvas

// Keyboard grid: KEYS[column][row]. Row 0 is CRU bit 3.
const KEYS = [
  ["=", " ", "ENTER", null, "FCTN", "SHIFT", "CTRL", null],
  [".", "L", "O", "9", "2", "S", "W", "X"],
  [",", "K", "I", "8", "3", "D", "E", "C"],
  ["M", "J", "U", "7", "4", "F", "R", "V"],
  ["N", "H", "Y", "6", "5", "G", "T", "B"],
  ["/", ";", "P", "0", "1", "A", "Q", "Z"]
];

function TI99() {
  this.rom = new Uint8Array(0x2000);      // console ROM, bytes in address order
  this.grom = new Uint8Array(0x6000);     // three GROMs, 8K slot each
  this.have = { romh: false, roml: false, g0: false, g1: false, g2: false };
  this.ram = new Uint8Array(256);
  this.vram = new Uint8Array(0x4000);
  this.sock = {}; this.P = {}; PARTS.forEach(p => { this.sock[p] = true; this.P[p] = true; });   // sock: chip is in its socket. P: chip is fitted AND powered.
  this.rails = { p5: true, p12: true, m5: true };          // the supply switches the reader sets (broken pins never change these)
  this.railShort = { p5: false, p12: false, m5: false };   // a supply shorted by a broken pin, see setFaults
  this.eff = { p5: true, p12: true, m5: true };            // what each supply really is: switched on and not shorted
  this.faults = []; this.fm = null; this.dead = {};        // broken pins: the list, its precomputed masks (null when there are none), and chips killed by them
  this.act = {}; this.clearAct();
  this.pinClear();                         // pin-activity accumulators (see pinStates)
  this.tr = false; this.trS = null; this.trN = 0; this.trEnd = 0; this.trSt = [];   // signal history, see "Signal history" below
  this.keys = {};                          // names of keys held down
  this.alphaLock = true;
  this.colOrder = 0;
  this.powered = false;
  this.powerOn(false);
}
const T = TI99.prototype;

T.romsReady = function () { const h = this.have; return h.romh && h.roml && h.g0 && h.g1 && h.g2; };
T.clearAct = function () { PARTS.forEach(p => this.act[p] = 0); };

/* ---------- Power and reset ---------- */
T.powerOn = function (on) {
  let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 16 & 0xFF;
  for (let i = 0; i < 256; i++) this.ram[i] = rnd();          // memory wakes up holding rubbish
  for (let i = 0; i < 0x4000; i++) this.vram[i] = rnd();
  this.vreg = new Uint8Array(8); this.vstat = 0; this.vaddr = 0; this.vbuf = 0; this.vlatch = 0; this.vfirst = 0;
  this.gaddr = 0; this.gbuf = 0; this.glatch = 0;
  this.cruOut = new Uint8Array(32); this.intMask = new Uint8Array(16); this.ctl = 0;
  this.sfreq = [0, 0, 0]; this.satt = [15, 15, 15, 15]; this.snoise = 0; this.slast = 0;
  this.cyc = 0; this.frameAt = CYCLES_PER_FRAME; this.frames = 0; this.icount = 0;
  if (this.trS) this.traceReset();         // the clock count starts again from 0, so the old history no longer makes sense
  this.hung = null; this.idle = false;
  this.WP = 0; this.PC = 0; this.ST = 0;
  this.powered = !!on;
  if (this.tr) this.trState();
  if (on) this.reset();
};
T.reset = function () {                    // the processor fetches its start address from >0000
  this.hung = null; this.idle = false; this.ST = 0;
  const wp = this.rw(0), pc = this.rw(2);
  this.WP = wp; this.PC = pc;
};
T.setPresent = function (id, on) { this.sock[id] = on; this.refresh(); };
T.setRail = function (name, on) { this.rails[name] = on; this.refresh(); };
T.refresh = function (ran0) {               // ran0: whether the processor was running before the change that made this call (default: now). A chip works only if it is fitted, not killed by a broken pin, and every supply it needs is there and not shorted
  const ran = ran0 === undefined ? this.cpuRuns() : ran0, r = this.rails, s = this.railShort, e = this.eff, d = this.dead;
  e.p5 = r.p5 && !s.p5; e.p12 = r.p12 && !s.p12; e.m5 = r.m5 && !s.m5;
  PARTS.forEach(id => { const n = NEED[id] || []; this.P[id] = this.sock[id] && !d[id] && e.p5 && n.every(k => e[k]); });
  if (!ran && this.cpuRuns()) this.reset();
};
T.cpuRuns = function () { return this.powered && this.P.cpu && this.P.clk && this.P.x12 && !(this.fm && this.fm.stop); };
T.clockOk = function () { return this.powered && this.P.clk && this.P.x12 && !(this.fm && this.fm.stop === "clock"); };   // the clock chip itself is ticking
T.videoClock = function () { return this.P.vdp && this.P.x10 && !(this.fm && this.fm.vclock); };   // the video chip also clocks GROMs and sound

/* ---------- Broken pins ----------
   setFaults(list) replaces the whole list of broken pins ([] clears it). A break is physical, so powerOn() and reset() keep it; only setFaults changes it.
   ti.faults reads the list back. The page makes the list with breaks.js; each fault is a small record, bits counted from 0 at the least significant end:
     {t:"dead", part}               that chip (a name from PARTS) does not work, as if it had no power
     {t:"rail", rail}               supply p5, p12 or m5 is shorted: off for the whole console. ti.rails keeps the reader's switches, ti.railShort says shorted.
     {t:"data", bit, mode}          the data wire for that word bit is stuck, mode "H" or "L", for every chip and for the processor
     {t:"dataOpen", bit, part}      only part (cpu, romh, roml, ram or vdp) is cut off from that data wire. The processor reads 1 on that bit and what it
                                    writes floats (treated as 1). A chip reads 1 on that bit and stores or sees 1 there.
     {t:"addr", bit, mode}          the address wire for that byte-address bit (1 to 15) is stuck "H" or "L" for everyone
     {t:"addrOpen", bit, part}      only part (romh, roml, ram or vdp) sees that address bit as 1
     {t:"stop", why}                the processor does not run: why is "clock" (no clock at the source), "phi" (clock does not reach it) or "reset"
     {t:"int", mode}                the processor's interrupt input is "none" (never asked) or "always" asked
     {t:"vint", mode}               the video chip's interrupt output is "none" or "always"
     {t:"nomem"}                    no memory is ever switched on: reads float high, writes are lost
     {t:"nowrite"}                  no write ever happens
     {t:"vclock"}                   the video chip has no clock (as if its crystal were pulled)
     {t:"vram", bit, what}          video RAM bit 0 to 7: what is "inOpen" (writes store 1), "outOpen" (reads give 1), "stuck0", "stuck1" (reads), "dead" (reads 1, writes lost)
                                    or "nowrite"
   The masks are worked out here once, so while there are no faults the bus routines only test one field (this.fm) and run as they always did. */
T.setFaults = function (list) {
  const L = Array.isArray(list) ? list.filter(f => f && typeof f.t === "string").map(f => Object.assign({}, f)) : [];
  const ok = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi, ran = this.cpuRuns();
  this.faults = L; this.dead = {}; this.railShort = { p5: false, p12: false, m5: false };
  if (!L.length) this.fm = null;
  else {
    const f = this.fm = { aAnd: 0xFFFF, aOr: 0, dAnd: 0xFFFF, dOr: 0, dCpu: 0, dOpen: { romh: 0, roml: 0, ram: 0, vdp: 0 }, aOpen: { romh: 0, roml: 0, ram: 0, vdp: 0 },
      stop: null, int: null, vint: null, nomem: false, nowrite: false, vclock: false, vrAnd: 0xFF, vrOr: 0, vwMask: 0xFF, vwOne: 0 };
    L.forEach(x => {
      const b = 1 << x.bit;
      switch (x.t) {
        case "dead": if (PARTS.indexOf(x.part) >= 0) this.dead[x.part] = true; break;
        case "rail": if (x.rail in this.railShort) this.railShort[x.rail] = true; break;
        case "data": if (ok(x.bit, 0, 15)) { if (x.mode === "H") f.dOr |= b; else if (x.mode === "L") f.dAnd &= ~b; } break;
        case "dataOpen": if (ok(x.bit, 0, 15)) { if (x.part === "cpu") f.dCpu |= b; else if (x.part in f.dOpen) f.dOpen[x.part] |= b; } break;
        case "addr": if (ok(x.bit, 1, 15)) { if (x.mode === "H") f.aOr |= b; else if (x.mode === "L") f.aAnd &= ~b; } break;
        case "addrOpen": if (ok(x.bit, 1, 15) && x.part in f.aOpen) f.aOpen[x.part] |= b; break;
        case "stop": f.stop = f.stop === "clock" ? "clock" : (x.why || "clock"); break;
        case "int": if (x.mode === "none" || x.mode === "always") f.int = x.mode; break;
        case "vint": if (x.mode === "none" || x.mode === "always") f.vint = x.mode; break;
        case "nomem": f.nomem = true; break;
        case "nowrite": f.nowrite = true; break;
        case "vclock": f.vclock = true; break;
        case "vram": if (ok(x.bit, 0, 7)) {
          if (x.what === "inOpen") f.vwOne |= b; else if (x.what === "outOpen" || x.what === "stuck1") f.vrOr |= b; else if (x.what === "stuck0") f.vrAnd &= ~b;
          else if (x.what === "dead") { f.vrOr |= b; f.vwMask &= ~b; } else if (x.what === "nowrite") f.vwMask &= ~b;
        } break;
      }
    });
    f.aAnd &= 0xFFFE;
  }
  this.refresh(ran);                         // a processor that was held and is let go starts again with a reset, as it does when a chip is put back
};
// What the wires carry. fa: the address after any stuck address wire. fr: a word read, after any stuck data wire. fw: a word written, as the wire carries it.
T.fa = function (a, f) { return ((a & f.aAnd) | f.aOr) & 0xFFFE; };
T.fr = function (v, f) { return (v & f.dAnd) | f.dOr; };
T.fw = function (v, f) { return ((v | f.dCpu) & f.dAnd) | f.dOr; };

/* ---------- Memory bus ---------- */
T.rw = function (a) {                       // read a 16-bit word (records what the processor's pins saw, then does the read)
  a &= 0xFFFE; const f = this.fm; if (f) a = this.fa(a, f);       // with broken pins: the address as the wires carry it
  let v = this.rw0(a);
  if (f) { v = this.fr(v, f); this.pAH |= a; this.pAL |= ~a; this.pDH |= v; this.pDL |= ~v; this.pNR++; return v | f.dCpu; }   // the pins record the wire; a lifted processor leg reads 1
  this.pAH |= a; this.pAL |= ~a; this.pDH |= v; this.pDL |= ~v; this.pNR++;
  return v;
};
T.rw0 = function (a) {
  this.cyc += 2;
  const f = this.fm;
  if (f && f.nomem) return 0xFFFF;           // the memory strobe never comes: nothing is selected
  if (!this.P.dec) return 0xFFFF;           // no decoder: nothing is ever selected, lines float high
  this.act.dec++;
  const blk = a >> 13;
  if (blk === 0) {
    this.act.romh++; this.act.roml++;
    if (f) return (((this.P.romh ? this.rom[(a | f.aOpen.romh) & 0x1FFE] | (f.dOpen.romh >> 8) : 0xFF) & 0xFF) << 8) | ((this.P.roml ? this.rom[((a | f.aOpen.roml) & 0x1FFE) + 1] | f.dOpen.roml : 0xFF) & 0xFF);
    return ((this.P.romh ? this.rom[a] : 0xFF) << 8) | (this.P.roml ? this.rom[a + 1] : 0xFF);
  }
  if (blk === 4) {
    const slot = (a >> 10) & 7;
    if (slot === 0) {
      this.act.ram++; if (!this.P.ram) return 0xFFFF;
      if (f) { const i = (a | f.aOpen.ram) & 0xFE; return ((this.ram[i] << 8) | this.ram[i + 1] | f.dOpen.ram) & 0xFFFF; }
      const i = a & 0xFE; return (this.ram[i] << 8) | this.ram[i + 1];
    }
    this.cyc += 4;
    if (!this.P.mux) return 0xFFFF;
    this.act.mux++;
    if (slot === 2) {
      if (f) return ((((a | f.aOpen.vdp) & 2) ? this.vdpStatus() : this.vdpRead()) << 8 | 0xFF | f.dOpen.vdp) & 0xFFFF;   // the video chip may be cut off from a data wire or from address wire A14
      return (((a & 2) ? this.vdpStatus() : this.vdpRead()) << 8) | 0xFF;
    }
    if (slot === 6) return (((a & 2) ? this.gromReadAddr() : this.gromRead()) << 8) | 0xFF;
    return 0xFFFF;
  }
  this.cyc += 4;                            // cartridge and side port: nothing plugged in
  if (this.P.mux) this.act.mux++;
  return 0xFFFF;
};
T.ww = function (a, v) {                    // write a 16-bit word
  a &= 0xFFFE; v &= 0xFFFF; this.cyc += 2;
  const f = this.fm; if (f) { a = this.fa(a, f); v = this.fw(v, f); }   // with broken pins: address and data as the wires carry them
  this.pAH |= a; this.pAL |= ~a; this.pDH |= v; this.pDL |= ~v; this.pNW++;
  if (f && (f.nomem || f.nowrite)) return;
  if (!this.P.dec) return;
  this.act.dec++;
  if ((a >> 13) !== 4) return;
  const slot = (a >> 10) & 7;
  if (slot === 0) {
    this.act.ram++;
    if (this.P.ram) { const i = f ? (a | f.aOpen.ram) & 0xFE : a & 0xFE, w = f ? v | f.dOpen.ram : v; this.ram[i] = w >> 8; this.ram[i + 1] = w & 0xFF; }
    return;
  }
  this.cyc += 4;
  if (!this.P.mux) return;
  this.act.mux++;
  const b = v >> 8;                         // 8-bit chips sit on the top half of the word
  if (slot === 1) this.sndWrite(b);
  else if (slot === 3) { const m = f ? a | f.aOpen.vdp : a, vb = f ? b | (f.dOpen.vdp >> 8) : b; if (m & 2) this.vdpCtl(vb); else this.vdpWrite(vb); }
  else if (slot === 7) { if (a & 2) this.gromWriteAddr(b); }
};

/* ---------- Video chip ---------- */
T.vr = function (a) {                       // read video RAM. A missing chip leaves its bit floating high.
  let v = this.vram[a & 0x3FFF];
  for (let i = 0; i < 8; i++) if (!this.P["v" + i]) v |= 1 << i;
  const f = this.fm; if (f) v = (v & f.vrAnd) | f.vrOr;     // broken video RAM legs: bits that read as 1 or 0 whatever is stored
  return v;
};
T.vw = function (a, b) {                    // a missing chip cannot store its bit
  let m = 0; for (let i = 0; i < 8; i++) if (this.P["v" + i]) { m |= 1 << i; this.act["v" + i]++; }
  const f = this.fm; if (f) { m &= f.vwMask; b |= f.vwOne; }   // broken video RAM legs: bits never written, or always written as 1
  a &= 0x3FFF; this.vram[a] = (this.vram[a] & ~m) | (b & m);
};
T.vdpCtl = function (b) {
  this.act.vdp++; if (!this.videoClock()) return;
  if (!this.vlatch) { this.vfirst = b; this.vlatch = 1; return; }
  this.vlatch = 0;
  if (b & 0x80) this.vreg[b & 7] = this.vfirst;
  else { this.vaddr = ((b & 0x3F) << 8) | this.vfirst; if (!(b & 0x40)) { this.vbuf = this.vr(this.vaddr); this.vaddr = (this.vaddr + 1) & 0x3FFF; } }
};
T.vdpWrite = function (b) { this.act.vdp++; if (!this.videoClock()) return; this.vw(this.vaddr, b); this.vbuf = b; this.vaddr = (this.vaddr + 1) & 0x3FFF; this.vlatch = 0; };
T.vdpRead = function () { this.act.vdp++; if (!this.videoClock()) return 0xFF; const v = this.vbuf; this.vbuf = this.vr(this.vaddr); this.vaddr = (this.vaddr + 1) & 0x3FFF; this.vlatch = 0; return v; };
T.vdpStatus = function () { this.act.vdp++; if (!this.videoClock()) return 0xFF; const v = this.vstat; this.vstat &= 0x1F; this.vlatch = 0; return v; };
T.vdpInt = function () {
  const f = this.fm; if (f && f.vint) return f.vint === "always";    // a broken interrupt leg: never, or always, whatever the chip does
  return this.videoClock() && (this.vstat & 0x80) && (this.vreg[1] & 0x20);
};

/* Draw the picture into a 320x240 array of pixels. Returns false if there is no video signal. */
T.render = function (px) {
  if (!this.powered || !this.videoClock()) return false;
  const r = this.vreg, back = PALETTE[r[7] & 15];
  px.fill(back);
  if (!(r[1] & 0x40)) return true;          // display switched off: border colour only
  const OX = 32, OY = 24, name = (r[2] & 15) << 10;
  const text = r[1] & 0x10, bitmap = r[0] & 2;
  if (text) {
    const pat = (r[4] & 7) << 11, fg = (r[7] >> 4) ? PALETTE[r[7] >> 4] : back;
    for (let i = 0; i < 960; i++) {
      const ch = this.vr(name + i), x0 = OX + 8 + (i % 40) * 6, y0 = OY + ((i / 40) | 0) * 8;
      for (let y = 0; y < 8; y++) { const b = this.vr(pat + ch * 8 + y); for (let x = 0; x < 6; x++) if (b & (0x80 >> x)) px[(y0 + y) * 320 + x0 + x] = fg; }
    }
    return true;
  }
  const ct = bitmap ? (r[3] & 0x80) << 6 : r[3] << 6, pt = bitmap ? (r[4] & 4) << 11 : (r[4] & 7) << 11;
  const pm = ((r[4] & 3) << 11) | 0x7FF, cm = ((r[3] & 0x7F) << 6) | 0x3F;
  for (let i = 0; i < 768; i++) {
    const ch = this.vr(name + i), x0 = OX + (i & 31) * 8, y0 = OY + (i >> 5) * 8;
    for (let y = 0; y < 8; y++) {
      let b, c;
      if (bitmap) { const k = ((ch + ((i >> 8) << 8)) << 3) + y; b = this.vr(pt + (k & pm)); c = this.vr(ct + (k & cm)); }
      else { b = this.vr(pt + ch * 8 + y); c = this.vr(ct + (ch >> 3)); }
      const fg = (c >> 4) ? PALETTE[c >> 4] : back, bg = (c & 15) ? PALETTE[c & 15] : back, o = (y0 + y) * 320 + x0;
      for (let x = 0; x < 8; x++) px[o + x] = (b & (0x80 >> x)) ? fg : bg;
    }
  }
  // sprites
  const sa = (r[5] & 0x7F) << 7, sp = (r[6] & 7) << 11, big = r[1] & 2, mag = (r[1] & 1) ? 2 : 1, size = big ? 16 : 8;
  let n = 0; while (n < 32 && this.vr(sa + n * 4) !== 0xD0) n++;
  for (let s = n - 1; s >= 0; s--) {
    let y = this.vr(sa + s * 4); const xx = this.vr(sa + s * 4 + 1), pn = this.vr(sa + s * 4 + 2), at = this.vr(sa + s * 4 + 3);
    if (!(at & 15)) continue;
    y = (y > 0xD0 ? y - 256 : y) + 1; const x = xx - ((at & 0x80) ? 32 : 0), col = PALETTE[at & 15], base = sp + (big ? pn & 0xFC : pn) * 8;
    for (let py = 0; py < size * mag; py++) {
      const sy = y + py; if (sy < 0 || sy > 191) continue;
      const row = (py / mag) | 0;
      for (let pxl = 0; pxl < size * mag; pxl++) {
        const sx = x + pxl; if (sx < 0 || sx > 255) continue;
        const cx = (pxl / mag) | 0, byte = this.vr(base + row + (cx >> 3) * 16);
        if (byte & (0x80 >> (cx & 7))) px[(OY + sy) * 320 + OX + sx] = col;
      }
    }
  }
  return true;
};

/* ---------- GROMs ---------- */
T.gromWait = function () { if (!this.videoClock()) { this.hung = "Waiting for a GROM that has no clock"; throw HANG; } };
T.gromByte = function (a) {
  const id = "g" + (a >> 13);
  if (a >= 0x6000) return 0xFF;             // cartridge GROM slots: nothing plugged in
  this.act[id]++;
  if (!this.P[id]) return 0xFF;
  return (a & 0x1FFF) < 0x1800 ? this.grom[a] : 0;
};
T.anyGrom = function () { return this.P.g0 || this.P.g1 || this.P.g2; };
T.gromInc = function () { this.gaddr = (this.gaddr & 0xE000) | ((this.gaddr + 1) & 0x1FFF); };
T.gromWriteAddr = function (b) {
  if (!this.anyGrom()) return; this.gromWait();
  this.gaddr = ((this.gaddr << 8) | b) & 0xFFFF;
  if (this.glatch) { this.gbuf = this.gromByte(this.gaddr); this.gromInc(); }
  this.glatch ^= 1;
};
T.gromRead = function () {
  if (!this.anyGrom()) return 0xFF; this.gromWait();
  const v = this.gbuf; this.gbuf = this.gromByte(this.gaddr); this.gromInc(); this.glatch = 0; return v;
};
T.gromReadAddr = function () {
  if (!this.anyGrom()) return 0xFF; this.gromWait();
  const v = this.gaddr >> 8; this.gaddr = ((this.gaddr << 8) | (this.gaddr & 0xFF)) & 0xFFFF; this.glatch = 0; return v;
};

/* ---------- Sound chip ---------- */
T.sndWrite = function (b) {
  this.act.snd++;
  if (!this.P.snd) return;
  if (!this.videoClock()) { this.hung = "Waiting for the sound chip, which has no clock"; throw HANG; }
  if (b & 0x80) {
    const reg = (b >> 4) & 7; this.slast = reg;
    if (reg & 1) this.satt[reg >> 1] = b & 15;
    else if (reg === 6) this.snoise = b & 7;
    else this.sfreq[reg >> 1] = (this.sfreq[reg >> 1] & 0x3F0) | (b & 15);
  } else if (!(this.slast & 1) && this.slast !== 6) this.sfreq[this.slast >> 1] = (this.sfreq[this.slast >> 1] & 15) | ((b & 0x3F) << 4);
};
T.toneHz = function (i) { return this.sfreq[i] ? 111860.8 / this.sfreq[i] : 0; };

/* ---------- Input and output chip (TMS9901) ---------- */
T.keyDown = function (col, row) { const k = KEYS[col] && KEYS[col][row]; return !!(k && this.keys[k]); };
T.cruR = function (bit) {
  const v = this.cruR0(bit); this.pNCR++; this.pCI |= v ? 1 : 2; return v;
};
T.cruR0 = function (bit) {
  if (bit >= 512) return 1;                 // no expansion cards
  this.act.s9901++;
  if (!this.P.s9901) return 1;
  bit &= 31;
  if (bit === 0) return this.ctl;
  if (this.ctl && bit <= 15) return 0;
  if (bit === 2) return this.vdpInt() ? 0 : 1;
  if (bit >= 3 && bit <= 10) {
    const o = this.cruOut;
    const col = this.colOrder ? (o[20] | (o[19] << 1) | (o[18] << 2)) : (o[18] | (o[19] << 1) | (o[20] << 2));
    if (bit === 7 && !o[21] && this.alphaLock) return 0;
    return this.keyDown(col, bit - 3) ? 0 : 1;
  }
  return 1;
};
T.cruW = function (bit, v) {
  this.pNCW++; this.pCO |= v ? 1 : 2;
  if (bit >= 512) return;
  this.act.s9901++;
  if (!this.P.s9901) return;
  bit &= 31;
  if (bit === 0) this.ctl = v;
  else if (bit <= 15) { if (!this.ctl) this.intMask[bit] = v; }
  else this.cruOut[bit] = v;
};
T.intReq = function () {
  const f = this.fm; if (f && f.int) return f.int === "always";       // a broken interrupt leg on the processor: never, or always asked
  return this.P.s9901 && this.intMask[2] && this.vdpInt();
};

/* ---------- Processor (TMS9900) ---------- */
T.rr = function (n) { return this.rw(this.WP + 2 * n); };
T.wr = function (n, v) { this.ww(this.WP + 2 * n, v); };
T.fetch = function () { const v = this.rw(this.PC); this.PC = (this.PC + 2) & 0xFFFF; return v; };
T.fetchI = T.fetch;                         // the first word of an instruction: the same, until recording is on (see traceOn)
T.ea = function (t, r, byte) {              // work out the address an operand points at
  if (t === 0) return (this.WP + 2 * r) & 0xFFFF;
  if (t === 1) return this.rr(r);
  if (t === 2) { const imm = this.fetch(); return r ? (imm + this.rr(r)) & 0xFFFF : imm; }
  const a = this.rr(r); this.wr(r, a + (byte ? 1 : 2)); return a;
};
T.lae = function (v, sign) {
  this.ST &= 0x1FFF;
  if (v === 0) this.ST |= ST_EQ; else { this.ST |= ST_LGT; if (!(v & sign)) this.ST |= ST_AGT; }
};
T.add = function (a, b, byte) {
  const mask = byte ? 0xFF : 0xFFFF, sign = byte ? 0x80 : 0x8000;
  let r = a + b; this.ST &= ~(ST_C | ST_OV);
  if (r > mask) this.ST |= ST_C; r &= mask;
  if ((a ^ r) & (b ^ r) & sign) this.ST |= ST_OV;
  this.lae(r, sign); return r;
};
T.sub = function (d, s, byte) {
  const mask = byte ? 0xFF : 0xFFFF, sign = byte ? 0x80 : 0x8000;
  let r = d + ((~s) & mask) + 1; this.ST &= ~(ST_C | ST_OV);
  if (r > mask) this.ST |= ST_C; r &= mask;
  if ((d ^ s) & (d ^ r) & sign) this.ST |= ST_OV;
  this.lae(r, sign); return r;
};
T.cmp = function (s, d, sign) {
  this.ST &= 0x1FFF;
  if (s === d) this.ST |= ST_EQ;
  else { if (s > d) this.ST |= ST_LGT; if ((s ^ sign) > (d ^ sign)) this.ST |= ST_AGT; }
};
T.par = function (b) { let n = 0; for (let i = 0; i < 8; i++) n ^= (b >> i) & 1; if (n) this.ST |= ST_OP; else this.ST &= ~ST_OP; };
T.ctx = function (nwp, npc) {               // switch workspace, keeping the old one for the return
  const owp = this.WP, opc = this.PC, ost = this.ST;
  this.WP = nwp; this.wr(13, owp); this.wr(14, opc); this.wr(15, ost); this.PC = npc;
};
T.interrupt = function (level) {
  const nwp = this.rw(level * 4), npc = this.rw(level * 4 + 2);
  this.ctx(nwp, npc); this.ST = (this.ST & 0xFFF0) | (level - 1); this.idle = false;
};
T.jump = function (op) { const d = (op & 0xFF) << 24 >> 24; this.PC = (this.PC + 2 * d) & 0xFFFF; };

T.exec = function (op) {
  const st = this.ST;
  if (op >= 0x4000) {                       // two-operand instructions
    const byte = (op & 0x1000) !== 0, sign = byte ? 0x80 : 0x8000;
    const sa = this.ea((op >> 4) & 3, op & 15, byte), sw = this.rw(sa);
    const s = byte ? ((sa & 1) ? sw & 0xFF : sw >> 8) : sw;
    const da = this.ea((op >> 10) & 3, (op >> 6) & 15, byte), dw = this.rw(da);
    const d = byte ? ((da & 1) ? dw & 0xFF : dw >> 8) : dw;
    let r, write = true;
    switch (op >> 13) {
      case 2: r = d & ~s & (byte ? 0xFF : 0xFFFF); this.lae(r, sign); break;      // SZC
      case 3: r = this.sub(d, s, byte); break;                                     // S
      case 4: this.cmp(s, d, sign); write = false; if (byte) this.par(s); break;   // C
      case 5: r = this.add(d, s, byte); break;                                     // A
      case 6: r = s; this.lae(r, sign); break;                                     // MOV
      default: r = d | s; this.lae(r, sign);                                       // SOC
    }
    if (write) { if (byte) { this.par(r); this.ww(da, (da & 1) ? (dw & 0xFF00) | r : (r << 8) | (dw & 0xFF)); } else this.ww(da, r); }
    return;
  }
  if (op >= 0x2000) {
    const d = (op >> 6) & 15, grp = op & 0xFC00;
    if (grp === 0x3000 || grp === 0x3400) { // LDCR, STCR: send or collect bits on the CRU line
      const cnt = d || 16, byte = cnt <= 8, sign = byte ? 0x80 : 0x8000;
      const a = this.ea((op >> 4) & 3, op & 15, byte), w = this.rw(a), base = (this.rr(12) >> 1) & 0xFFF;
      if (grp === 0x3000) {
        const v = byte ? ((a & 1) ? w & 0xFF : w >> 8) : w;
        for (let i = 0; i < cnt; i++) this.cruW((base + i) & 0xFFF, (v >> i) & 1);
        this.lae(v, sign); if (byte) this.par(v);
      } else {
        let v = 0; for (let i = 0; i < cnt; i++) v |= this.cruR((base + i) & 0xFFF) << i;
        this.lae(v, sign); if (byte) { this.par(v); this.ww(a, (a & 1) ? (w & 0xFF00) | v : (v << 8) | (w & 0xFF)); } else this.ww(a, v);
      }
      return;
    }
    const sa = this.ea((op >> 4) & 3, op & 15, false);
    if (grp === 0x2C00) {                   // XOP
      const nwp = this.rw(0x40 + 4 * d), npc = this.rw(0x42 + 4 * d);
      this.ctx(nwp, npc); this.wr(11, sa); this.ST |= ST_X; return;
    }
    const s = this.rw(sa);
    if (grp === 0x2000) { const g = this.rr(d); if ((s & g) === s) this.ST |= ST_EQ; else this.ST &= ~ST_EQ; }        // COC
    else if (grp === 0x2400) { const g = this.rr(d); if ((s & g) === 0) this.ST |= ST_EQ; else this.ST &= ~ST_EQ; }   // CZC
    else if (grp === 0x2800) { const r = s ^ this.rr(d); this.wr(d, r); this.lae(r, 0x8000); }                         // XOR
    else if (grp === 0x3800) { const p = s * this.rr(d); this.wr(d, Math.floor(p / 65536)); this.wr(d + 1, p & 0xFFFF); } // MPY
    else {                                                                                                               // DIV
      const hi = this.rr(d);
      if (s <= hi) this.ST |= ST_OV;
      else { const n = hi * 65536 + this.rr(d + 1); this.ST &= ~ST_OV; this.wr(d, Math.floor(n / s)); this.wr(d + 1, n % s); }
    }
    return;
  }
  if (op >= 0x1000) {                       // jumps and single CRU bits
    const c = op >> 8, L = st & ST_LGT, A = st & ST_AGT, E = st & ST_EQ;
    let go = false;
    switch (c) {
      case 0x10: go = true; break;
      case 0x11: go = !A && !E; break;
      case 0x12: go = !L || E; break;
      case 0x13: go = !!E; break;
      case 0x14: go = !!(L || E); break;
      case 0x15: go = !!A; break;
      case 0x16: go = !E; break;
      case 0x17: go = !(st & ST_C); break;
      case 0x18: go = !!(st & ST_C); break;
      case 0x19: go = !(st & ST_OV); break;
      case 0x1A: go = !L && !E; break;
      case 0x1B: go = !!L && !E; break;
      case 0x1C: go = !!(st & ST_OP); break;
      default: {
        const bit = (((this.rr(12) >> 1) & 0xFFF) + ((op & 0xFF) << 24 >> 24)) & 0xFFF;
        if (c === 0x1D) this.cruW(bit, 1); else if (c === 0x1E) this.cruW(bit, 0);
        else if (this.cruR(bit)) this.ST |= ST_EQ; else this.ST &= ~ST_EQ;
      }
    }
    if (go) this.jump(op);
    return;
  }
  if (op >= 0x0800) {                       // shifts
    if (op >= 0x0C00) return;
    const r = op & 15; let c = (op >> 4) & 15;
    if (!c) { c = this.rr(0) & 15; if (!c) c = 16; }
    const v = this.rr(r); let res, carry;
    this.ST &= ~(ST_C | ST_OV);
    switch (op & 0xFF00) {
      case 0x0800: { const sv = v << 16 >> 16; carry = (sv >> (c - 1)) & 1; res = (sv >> c) & 0xFFFF; break; }
      case 0x0900: carry = (v >> (c - 1)) & 1; res = c === 16 ? 0 : v >> c; break;
      case 0x0A00: {
        carry = (v >> (16 - c)) & 1; res = c === 16 ? 0 : (v << c) & 0xFFFF;
        if (c === 16) { if (v) this.ST |= ST_OV; } else { const m = (0xFFFF << (15 - c)) & 0xFFFF, t = v & m; if (t && t !== m) this.ST |= ST_OV; }
        break;
      }
      default: res = ((v >> c) | (v << (16 - c))) & 0xFFFF; carry = (res >> 15) & 1;
    }
    if (carry) this.ST |= ST_C;
    this.lae(res, 0x8000); this.wr(r, res);
    return;
  }
  if (op >= 0x0400) {                       // single-operand instructions
    const a = this.ea((op >> 4) & 3, op & 15, false);
    switch (op & 0xFFC0) {
      case 0x0400: { const nwp = this.rw(a), npc = this.rw(a + 2); this.ctx(nwp, npc); break; }   // BLWP
      case 0x0440: this.PC = a; break;                                                             // B
      case 0x0480: this.exec(this.rw(a)); break;                                                   // X
      case 0x04C0: this.rw(a); this.ww(a, 0); break;                                               // CLR
      case 0x0500: this.ww(a, this.add((~this.rw(a)) & 0xFFFF, 1, false)); break;                  // NEG
      case 0x0540: { const r = (~this.rw(a)) & 0xFFFF; this.lae(r, 0x8000); this.ww(a, r); break; } // INV
      case 0x0580: this.ww(a, this.add(this.rw(a), 1, false)); break;                              // INC
      case 0x05C0: this.ww(a, this.add(this.rw(a), 2, false)); break;                              // INCT
      case 0x0600: this.ww(a, this.add(this.rw(a), 0xFFFF, false)); break;                         // DEC
      case 0x0640: this.ww(a, this.add(this.rw(a), 0xFFFE, false)); break;                         // DECT
      case 0x0680: this.wr(11, this.PC); this.PC = a; break;                                       // BL
      case 0x06C0: { const v = this.rw(a); this.ww(a, ((v << 8) | (v >> 8)) & 0xFFFF); break; }    // SWPB
      case 0x0700: this.rw(a); this.ww(a, 0xFFFF); break;                                          // SETO
      case 0x0740: {                                                                               // ABS
        const v = this.rw(a); this.ST &= ~(ST_C | ST_OV); this.lae(v, 0x8000);
        if (v === 0x8000) this.ST |= ST_OV;
        if (v & 0x8000) this.ww(a, (-v) & 0xFFFF); break;
      }
    }
    return;
  }
  if (op >= 0x0200) {                       // instructions with a number built in
    const r = op & 15;
    switch (op & 0xFFE0) {
      case 0x0200: { const v = this.fetch(); this.wr(r, v); this.lae(v, 0x8000); break; }          // LI
      case 0x0220: { const v = this.fetch(); this.wr(r, this.add(this.rr(r), v, false)); break; }  // AI
      case 0x0240: { const v = this.rr(r) & this.fetch(); this.wr(r, v); this.lae(v, 0x8000); break; } // ANDI
      case 0x0260: { const v = this.rr(r) | this.fetch(); this.wr(r, v); this.lae(v, 0x8000); break; } // ORI
      case 0x0280: { const v = this.rr(r); this.cmp(v, this.fetch(), 0x8000); break; }             // CI
      case 0x02A0: this.wr(r, this.WP); break;                                                     // STWP
      case 0x02C0: this.wr(r, this.ST); break;                                                     // STST
      case 0x02E0: this.WP = this.fetch(); break;                                                  // LWPI
      case 0x0300: this.ST = (this.ST & 0xFFF0) | (this.fetch() & 15); break;                      // LIMI
      case 0x0340: this.idle = true; break;                                                        // IDLE
      case 0x0380: { const s = this.rr(15), p = this.rr(14), w = this.rr(13); this.ST = s; this.PC = p; this.WP = w; break; } // RTWP
    }
  }
};

T.step = function () {
  if (this.hung) {
    if (!this.videoClock()) { this.cyc += 20; return; }
    this.hung = null;                        // the clock is back, carry on
  }
  const irq = this.intReq(); if (this.P.s9901 || (this.fm && this.fm.int)) this.pIrq |= irq ? 1 : 2;
  if (this.tr && (irq ? 1 : 0) !== this.trQ) { this.trQ = irq ? 1 : 0; this.trInt(); }   // history: the interrupt line as sampled changed
  if (irq && (this.ST & 15) >= 1) this.interrupt(1);
  if (this.idle) { this.cyc += 12; return; }
  const pc = this.PC, wp = this.WP, st = this.ST;
  this.act.cpu++; this.icount++; this.cyc += 8;
  this.pNI++;
  try { this.exec(this.fetchI()); }
  catch (e) { if (e !== HANG) throw e; this.trF = 0; this.PC = pc; this.WP = wp; this.ST = st; }   // retry this instruction when the chip is ready
};

/* Run the console for a number of processor clock cycles. Returns true if a new screen frame started. */
T.run = function (cycles) {
  if (!this.powered) return false;
  if (this.tr) this.trState();
  const end = this.cyc + cycles; let newFrame = false;
  const runs = this.cpuRuns();
  while (this.cyc < end) {
    if (runs) this.step(); else this.cyc = end;
    if (this.cyc >= this.frameAt) {
      this.frameAt += CYCLES_PER_FRAME; this.frames++; newFrame = true;
      if (this.videoClock()) this.vstat |= 0x80;        // the video chip raises its once-a-frame flag
    }
  }
  return newFrame;
};

/* ---------- Pin activity (for colouring chip legs) ---------- */
/* The emulator is chip-level, so only what it genuinely computes is reported, per physical pin number of the processor (cpu) and clock chip (clk).
   Pin numbers are found by signal name in window.PINS (pins.js), never hard-coded. Address pins: pins.js names them A0..A14 with A0 the MOST significant,
   so "An" carries bit (15 - n) of the 16-bit byte address (A0 = >8000 ... A14 = >0002; byte-address bit 0 is not on a pin). Data pins D0..D15: D0 is the
   most significant (TI numbering), so "Dn" carries bit (15 - n) of the 16-bit word on the bus. Each call returns activity since the previous call. */
T.pinClear = function () {
  this.pAH = 0; this.pAL = 0; this.pDH = 0; this.pDL = 0;      // bits seen as 1 / seen as 0 on address and data pins
  this.pNR = 0; this.pNW = 0; this.pNI = 0; this.pNCW = 0; this.pNCR = 0;   // memory reads, writes, instruction fetches, CRU writes, CRU reads
  this.pCO = 0; this.pCI = 0; this.pIrq = 0;                    // CRUOUT / CRUIN / interrupt request seen: 1 = high, 2 = low
};
const PIN_NAMES = ["MEMEN*", "WE*", "DBIN", "IAQ", "CRUCLK", "CRUOUT", "CRUIN", "INTREQ*", "PHI1", "PHI2", "PHI3", "PHI4"];
let pinCache = null;
function pinMap(P) {                         // signal name -> pin number, for both chips; cached per pins.js object
  if (pinCache && pinCache.src === P) return pinCache;
  const byName = (chip) => { const o = {}, u = {}; if (chip) chip.list.forEach(e => { if (!(e[1] in o)) { o[e[1]] = e[0]; if (e[5]) u[e[0]] = true; } }); return { o, u }; };
  const c = byName(P["TMS9900"]), k = byName(P["TIM9904"]), missing = [];
  const need = (m, name, chip) => { if (!(name in m.o)) { missing.push(chip + " " + name); return 0; } return m.o[name]; };
  const m = { src: P, missing, unc: { cpu: c.u, clk: k.u }, A: [], D: [], sig: {}, ph: [] };
  for (let n = 0; n < 15; n++) m.A.push(need(c, "A" + n, "TMS9900"));
  for (let n = 0; n < 16; n++) m.D.push(need(c, "D" + n, "TMS9900"));
  PIN_NAMES.slice(0, 8).forEach(nm => { m.sig[nm] = need(c, nm, "TMS9900"); });
  ["PHI1", "PHI2", "PHI3", "PHI4"].forEach(nm => { m.ph.push([need(c, nm, "TMS9900"), need(k, nm, "TIM9904")]); });
  return (pinCache = m);
}
function lvl(h, l) { return h && l ? "P" : h ? "H" : l ? "L" : null; }
T.pinStates = function () {
  const aH = this.pAH, aL = this.pAL, dH = this.pDH, dL = this.pDL, nR = this.pNR, nW = this.pNW, nI = this.pNI, nCW = this.pNCW, nCR = this.pNCR;
  const cO = this.pCO, cI = this.pCI, irq = this.pIrq;
  this.pinClear();
  const P = root.PINS; if (!P || !P["TMS9900"] || !P["TIM9904"]) return {};
  const m = pinMap(P); this.pinMissing = m.missing;
  const cpu = {}, clk = {}, out = { cpu, clk }, unsure = [];
  const put = (o, pin, v) => { if (pin && v) o[pin] = v; };
  const clockOn = this.clockOk();                                  // clock chip fitted, powered, crystal fitted (and no broken crystal leg)
  const reach = clockOn && !(this.fm && this.fm.stop === "phi");   // and the four clock wires reach the processor
  if (clockOn) m.ph.forEach(p => { put(clk, p[1], "P"); if (p[1] && m.unc.clk[p[1]]) unsure.push(p[1]); });
  const outPins = m.A.concat([m.sig["MEMEN*"], m.sig["WE*"], m.sig["DBIN"], m.sig["IAQ"], m.sig["CRUCLK"], m.sig["CRUOUT"]]);
  if (!this.sock.cpu) outPins.forEach(p => put(cpu, p, "Z"));      // processor pulled: nothing drives its outputs (inputs and the shared data bus are not reported)
  else {
    if (reach) m.ph.forEach(p => put(cpu, p[0], "P"));
    if (this.cpuRuns()) {
      // Processor cycles for CRU put a CRU bit number on the address lines, which this model does not follow: so only "P" is certain then.
      const steady = nCW + nCR === 0;
      if (nR + nW > 0) {
        for (let n = 0; n < 15; n++) { const v = lvl((aH >> (15 - n)) & 1, (aL >> (15 - n)) & 1); put(cpu, m.A[n], v === "P" || steady ? v : null); }
        for (let n = 0; n < 16; n++) { const v = lvl((dH >> (15 - n)) & 1, (dL >> (15 - n)) & 1); put(cpu, m.D[n], v === "P" || steady ? v : null); }
      }
      const idleOk = !this.hung && !this.idle;                       // with no cycles, a strobe is at rest only if the processor is not stuck or idling
      const s = m.sig;
      put(cpu, s["MEMEN*"], nR + nW > 0 ? "P" : idleOk ? "H" : null);   // active low, so rests high
      put(cpu, s["WE*"], nW > 0 ? "P" : idleOk ? "H" : null);
      put(cpu, s["DBIN"], nR > 0 ? "P" : idleOk ? "L" : null);          // active high, so rests low
      put(cpu, s["IAQ"], nI > 0 ? "P" : idleOk ? "L" : null);
      put(cpu, s["CRUCLK"], nCW > 0 ? "P" : null);                      // rest level not stated in pins.js: only report the pulses
      put(cpu, s["CRUOUT"], cO === 3 ? "P" : null);                     // between CRU cycles the level is not defined: only report changing data
      put(cpu, s["CRUIN"], cI === 3 ? "P" : null);
      put(cpu, s["INTREQ*"], lvl(irq & 1, irq & 2));                    // sampled once per instruction, only while the 9901 is fitted and powered
    }
  }
  out._unsure = { clk: unsure };
  return out;
};

/* ---------- Signal history (for the scope) ---------- */
/* While recording is on, every bus access and every CRU bit is kept in a ring of TRACE_SIZE events (typed arrays, newest overwrite oldest).
   Each event: start time in clock cycles (this.cyc when the access began), length in cycles (as the model counts: 2 per access, 6 for an 8-bit chip
   behind the multiplexer), kind (K_MR, K_MW, K_FETCH, K_CRUR, K_CRUW, K_INT), a 16-bit address and 16-bit data.
   Stored packed, to keep recording cheap: trS[i] = start (Float64), trK[i] = kind | length << 3 (Uint8), trA[i] = address << 16 | data (Uint32).
   - K_MR / K_MW / K_FETCH: address and data of the access. An instruction fetch is one memory read, flagged as a fetch (it is NOT also stored as a read).
   - K_CRUR / K_CRUW: address = the CRU bit number, data = the bit. The model counts no cycles for CRU bits, so each is laid out 2 cycles long, end to end,
     starting at the instruction's clock count (never more than CRU_LAG cycles after it). So these starts can run slightly ahead of the memory events that follow.
   - K_INT: only the moments the sampled interrupt line changes. Data 1 = request active (INTREQ* low), 0 = not asking, 2 = the 9901 is missing (not driven).
   The slow signals (CRU bits and the interrupt line) are also kept in three short side logs (trLogW, trLogR, trLogI), so a waveform can always say what the
   level was before the window even after the ring has wrapped.
   Recording is called from the very places that feed the pin accumulators (rw, ww, cruR, cruW, step), so the history and pinStates() cannot disagree.
   Recording is off until traceOn(true), and costs one test per access while off. Machine state changes (clock chip or processor pulled) are kept in another short side list. */
T.traceReset = function () {
  if (!this.trS) { this.trS = new Float64Array(TRACE_SIZE); this.trK = new Uint8Array(TRACE_SIZE); this.trA = new Uint32Array(TRACE_SIZE); }
  this.trN = 0; this.trIrq = -1; this.trQ = -1; this.trCruEnd = 0; this.trSt = []; this.trStNow = -1; this.trEnd = this.cyc;
  this.trLogW = []; this.trLogR = []; this.trLogI = [];   // flat lists of [start, value, start, value, ...]
};
T.traceOn = function (on) {
  on = !!on; if (on === this.tr) return on;
  if (on) {
    this.traceReset(); this.tr = true; this.trState();
    // While recording, the bus routines are swapped for versions that also write the history. Off, the ordinary routines run, untouched and unslowed.
    this.rw = T.rwT; this.ww = T.wwT; this.cruR = T.cruRT; this.cruW = T.cruWT; this.fetchI = T.fetchIT;
  } else {
    this.trEnd = this.cyc; this.tr = false;                // switching off keeps what was captured, so it can still be studied
    this.rw = T.rw; this.ww = T.ww; this.cruR = T.cruR; this.cruW = T.cruW; this.fetchI = T.fetchI;
  }
  return on;
};
/* The recording versions. Each does exactly what the ordinary routine does (the pin accumulators behind pinStates() are fed by the same lines), then notes the access. */
T.rwT = function (a) {
  a &= 0xFFFE; const f = this.fm; if (f) a = this.fa(a, f);                      // broken pins: the same address and data changes as in rw, so the history shows what is on the wires
  const t0 = this.cyc; let v = this.rw0(a); if (f) v = this.fr(v, f);
  this.pAH |= a; this.pAL |= ~a; this.pDH |= v; this.pDL |= ~v; this.pNR++;      // the same line as in rw
  this.trMem(this.trF ? K_FETCH : K_MR, t0, a, v); this.trF = 0;                // an instruction fetch is also a memory read: recorded once, flagged
  return f ? v | f.dCpu : v;
};
T.wwT = function (a, v) {
  a &= 0xFFFE; v &= 0xFFFF; const t0 = this.cyc;
  try { T.ww.call(this, a, v); }                                                 // the ordinary write, which feeds the pin accumulators
  finally { const f = this.fm; if (f) { a = this.fa(a, f); v = this.fw(v, f); } this.trMem(K_MW, t0, a, v); }   // (with broken pins, the wire's values: the same changes, which are safe to apply twice)                                        // (noted even if a chip then holds the processor)
};
T.cruRT = function (bit) { const v = T.cruR.call(this, bit); this.trCru(K_CRUR, bit, v); return v; };
T.cruWT = function (bit, v) { this.trCru(K_CRUW, bit, v); T.cruW.call(this, bit, v); };
T.fetchIT = function () { this.trF = 1; return T.fetch.call(this); };
T.trMem = function (k, t0, a, v) {                         // one memory access into the ring
  const i = this.trN++ & TRACE_MASK; this.trS[i] = t0; this.trK[i] = k | ((this.cyc - t0) << 3); this.trA[i] = (a << 16) | v;
};
T.trInt = function () {                                      // note the moments the interrupt line changes (1 = request active, so INTREQ* low; 0 = not asking; 2 = 9901 missing, line not driven)
  const lv = this.P.s9901 ? this.trQ : 2;
  if (lv !== this.trIrq) { this.trIrq = lv; this.trRec(K_INT, this.cyc, 0, lv === 1 ? 1 : 0, lv, this.trLogI); }
};
T.trRec = function (k, s, l, a, d, log) {                    // the slow path, for CRU and interrupt events (memory accesses are written inline in rw and ww)
  const i = this.trN++ & TRACE_MASK;
  this.trS[i] = s; this.trK[i] = k | (l << 3); this.trA[i] = (a << 16) | d;
  log.push(s, d); if (log.length > 32768) log.splice(0, 8192);
};
T.trCru = function (k, bit, v) {
  let s = this.cyc; if (this.trCruEnd > s) s = Math.min(this.trCruEnd, s + CRU_LAG);
  this.trCruEnd = s + CRU_LEN; this.trRec(k, s, CRU_LEN, bit & 0xFFFF, v ? 1 : 0, k === K_CRUW ? this.trLogW : this.trLogR);
};
T.trState = function () {                                  // clock chip working (bit 0) and processor in its socket (bit 1), noted when either changes
  if (this.trQ >= 0) this.trInt();                         // (and whether the 9901 is still there)
  const b = (this.clockOk() ? 1 : 0) | (this.sock.cpu ? 2 : 0);
  if (b !== this.trStNow) { this.trStNow = b; this.trSt.push(this.cyc, b); if (this.trSt.length > 8192) this.trSt.splice(0, 2); }
};
T.traceRange = function () {                                // oldest and newest times (in cycles) the history covers
  const n = this.trN, f = Math.max(0, n - TRACE_SIZE);
  return { oldest: n && this.trS ? this.trS[f & TRACE_MASK] : this.cyc, newest: this.tr ? this.cyc : this.trEnd, events: n - f, size: TRACE_SIZE, wrapped: n > TRACE_SIZE, on: this.tr };
};
T.traceEvent = function (k) {                               // the k-th oldest event still in the ring (0 = oldest), or null. For tests and debugging.
  const n = this.trN, f = Math.max(0, n - TRACE_SIZE);
  if (!this.trS || k < 0 || f + k >= n) return null;
  const j = (f + k) & TRACE_MASK, kl = this.trK[j], ad = this.trA[j];
  return { start: this.trS[j], len: kl >> 3, kind: kl & 7, addr: ad >>> 16, data: ad & 0xFFFF };
};
T.traceSignalOf = function (chip, pin) {                    // which traceable signal a physical pin carries (found by name through pins.js, like pinStates)
  const P = root.PINS; pin = +pin; if (!P || !P["TMS9900"] || !P["TIM9904"] || !(pin > 0)) return null;
  const m = pinMap(P);
  if (chip === "clk") { for (let k = 0; k < 4; k++) if (m.ph[k][1] === pin) return "PHI" + (k + 1); return null; }
  if (chip !== "cpu") return null;
  let i = m.A.indexOf(pin); if (i >= 0) return "A" + i;
  i = m.D.indexOf(pin); if (i >= 0) return "D" + i;
  for (const nm of PIN_NAMES.slice(0, 8)) if (m.sig[nm] === pin) return nm;
  for (let k = 0; k < 4; k++) if (m.ph[k][0] === pin) return "PHI" + (k + 1);
  return null;
};

const bit = (k) => 1 << k;
const SIGS = {                                              // signals that are an active stretch during some kinds of event: kinds, level while active, level at rest
  "MEMEN*": { mask: bit(K_MR) | bit(K_MW) | bit(K_FETCH), act: "L", rest: "H" },
  "WE*": { mask: bit(K_MW), act: "L", rest: "H" },
  "DBIN": { mask: bit(K_MR) | bit(K_FETCH), act: "H", rest: "L" },
  "IAQ": { mask: bit(K_FETCH), act: "H", rest: "L" },
  "CRUCLK": { mask: bit(K_CRUW), act: "H", rest: "L" }        // rest level is our choice: the pulse is the point
};
const MEM = bit(K_MR) | bit(K_MW) | bit(K_FETCH);
const SLACK = 16;                                          // memory events are in time order; this is only a safety margin for the search
function parseSig(sig) {
  let m;
  if (typeof sig !== "string") return null;
  if ((m = /^A(\d+)$/.exec(sig)) && +m[1] <= 14) return { cat: "A", n: +m[1] };
  if ((m = /^D(\d+)$/.exec(sig)) && +m[1] <= 15) return { cat: "D", n: +m[1] };
  if ((m = /^PHI([1-4])$/.exec(sig))) return { cat: "PHI", n: +m[1] - 1 };
  if (SIGS[sig]) return { cat: "S", s: SIGS[sig] };
  if (sig === "CRUOUT") return { cat: "CRUOUT" };
  if (sig === "CRUIN") return { cat: "CRUIN" };
  if (sig === "INTREQ*") return { cat: "INT" };
  return null;
}
function Wave(a, b, init) { this.a = a; this.b = b; this.lv0 = init; this.cur = init; this.edges = []; this.last = a; }
Wave.prototype.put = function (t, l) {                      // times must not go backwards; a change at or before the start sets the starting level
  if (l === this.cur) return;
  this.cur = l;
  if (t <= this.a) this.lv0 = l;
  else if (t <= this.b) { if (t < this.last) t = this.last; this.edges.push([t, l]); this.last = t; }
};
function overlayZ(w, segs) {                                // force "Z" during the given [start, end) stretches
  if (!segs.length) return;
  const E = w.edges, B = []; segs.forEach(g => { B.push([g[0], 1]); B.push([g[1], -1]); }); B.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  let ei = 0, bi = 0, base = w.lv0, z = 0;
  while (bi < B.length && B[bi][0] <= w.a) { z += B[bi][1]; bi++; }
  const out = [], first = z > 0 ? "Z" : base; let cur = first;
  while (ei < E.length || bi < B.length) {
    const t = bi >= B.length || (ei < E.length && E[ei][0] <= B[bi][0]) ? E[ei][0] : B[bi][0];
    if (t > w.b) break;
    while (ei < E.length && E[ei][0] === t) { base = E[ei][1]; ei++; }          // everything that happens at one instant is applied together
    while (bi < B.length && B[bi][0] === t) { z += B[bi][1]; bi++; }
    const shown = z > 0 ? "Z" : base; if (shown !== cur) { out.push([t, shown]); cur = shown; }
  }
  w.lv0 = first; w.edges = out;
}
T.traceWave = function (signal, t0, t1, opt) {
  const sp = parseSig(signal); if (!sp) return null;
  const phase = sp.cat === "PHI", chip = phase ? (opt && opt.chip === "cpu" ? "cpu" : "clk") : "cpu";
  if (chip === "cpu" && !this.sock.cpu && (phase || sp.cat === "D" || sp.cat === "CRUIN" || sp.cat === "INT")) return null;   // an input or the shared data bus of a missing chip: the model cannot say (as in pinStates)
  const maxEdges = opt && opt.maxEdges > 0 ? opt.maxEdges : 20000;
  const R = this.traceRange(), a = Math.max(t0, R.oldest), b = Math.min(t1, R.newest);
  const out = (w, from) => { w.from = from; w.to = w.b; w.signal = signal; w.chip = chip; w.t0 = t0; w.level0 = w.lv0; delete w.a; delete w.cur; delete w.last; delete w.lv0; return w; };
  const empty = () => { const w = new Wave(b, b, null); return out(w, b); };
  if (!(b > a) || !this.trS) return empty();
  // when the processor was in its socket, and (for clock phases) when the clock chip was working
  const st = this.trSt, bitsAt = (x) => { let r = -1; for (let i = 0; i < st.length; i += 2) { if (st[i] <= x) r = st[i + 1]; else break; } return r; };
  const segsWhere = (from, to, ok) => {                     // [start, end) stretches inside [from, to] where ok(bits) is true
    const segs = []; let open = -1, prev = false;
    const b0 = bitsAt(from); prev = b0 < 0 ? false : ok(b0); if (prev) open = from;
    for (let i = 0; i < st.length; i += 2) {
      if (st[i] <= from) continue; if (st[i] >= to) break;
      const on = ok(st[i + 1]); if (on && !prev) open = st[i]; else if (!on && prev) { segs.push([open, st[i]]); open = -1; } prev = on;
    }
    if (prev) segs.push([open, Infinity]);
    return segs;
  };
  if (phase) {
    if (!st.length) return empty();
    const from = Math.max(a, st[0]); if (!(b > from)) return empty();
    const need = chip === "cpu" ? 3 : 1, segs = segsWhere(from, b, x => (x & need) === need), k = sp.n;
    const lvAt = (x) => { const f = x - Math.floor(x); return f >= k / 4 && f < (k + 1) / 4 ? "H" : "L"; };
    const inOn = segs.length && segs[0][0] <= from;
    const w = new Wave(from, b, inOn ? lvAt(from) : "Z");
    if (segs.length === 1 && segs[0][0] <= from && segs[0][1] >= b && (b - from) * 2 > maxEdges) {   // too many edges to list: describe the clock instead
      w.dense = true; w.periodic = { period: 1, offset: k / 4, width: 0.25 }; return out(w, from);
    }
    segs.forEach(g => {
      const s = Math.max(g[0], from), e = Math.min(g[1], b);
      if (s > from) w.put(s, lvAt(s));
      const lim = e >= b ? e : e - 1e-9;                         // an edge exactly at the end of the window counts; one exactly where the clock stops does not
      for (let n = Math.floor(s); n <= lim; n++) { const r = n + k / 4, f = r + 0.25; if (r > s && r <= lim) w.put(r, "H"); if (f > s && f <= lim) w.put(f, "L"); }
      if (e < b) w.put(e, "Z");
    });
    return out(w, from);
  }
  const absent = () => segsWhere(a, b, x2 => !(x2 & 2));      // stretches with the processor out of its socket
  const lvBit = (d) => d ? "H" : "L", lvInt = (d) => d === 1 ? "L" : d === 0 ? "H" : "Z";
  const nothing = () => { const w = new Wave(b, b, null); return out(w, b); };
  if (sp.cat === "CRUOUT" || sp.cat === "CRUIN" || sp.cat === "INT" || sp.s === SIGS["CRUCLK"]) {   // slow signals come from the short side logs
    const L = sp.cat === "CRUIN" ? this.trLogR : sp.cat === "INT" ? this.trLogI : this.trLogW, cnt = L.length >> 1;
    if (sp.cat === "S") {                                    // CRUCLK: a short pulse per CRU write; touching pulses join up
      const g = sp.s, w = new Wave(a, b, g.rest); let pe = -1;
      for (let q = 0; q < cnt; q++) {
        const s0 = L[2 * q]; if (s0 > b) break;
        const e = s0 + CRU_LEN;
        if (pe >= 0 && s0 <= pe) { if (e > pe) pe = e; }
        else { if (pe >= 0) w.put(pe, g.rest); w.put(s0, g.act); pe = e; }
      }
      if (pe >= 0) w.put(pe, g.rest);
      overlayZ(w, absent());
      return out(w, a);
    }
    const lv = sp.cat === "INT" ? lvInt : lvBit;
    let lo = 0, hi = cnt; while (lo < hi) { const mid = (lo + hi) >> 1; if (L[2 * mid] <= a) lo = mid + 1; else hi = mid; }   // lo = how many entries start at or before a
    let init = null, from = a, q = lo;
    if (lo > 0) init = lv(L[2 * lo - 1]);
    else if (q < cnt && L[2 * q] <= b) { from = Math.max(a, L[2 * q]); init = lv(L[2 * q + 1]); q++; }   // unknown until the first event: nothing is drawn before it
    if (init === null) {                                      // no level has ever been seen; but a pulled processor is known not to drive its outputs
      const ab = sp.cat === "CRUOUT" ? absent() : [];
      if (!ab.length) return nothing();
      const w0 = new Wave(ab[0][0], b, "Z"); return out(w0, ab[0][0]);
    }
    const w = new Wave(from, b, init);
    for (; q < cnt && L[2 * q] <= b; q++) w.put(L[2 * q], lv(L[2 * q + 1]));
    overlayZ(w, segsWhere(from, b, x2 => !(x2 & 2)));
    return out(w, from);
  }
  // memory signals come from the ring
  const first = Math.max(0, this.trN - TRACE_SIZE), n = this.trN, K = this.trK, S = this.trS, A = this.trA, M = TRACE_MASK;
  let lo = first, hi = n; const x = a - SLACK;                // first event starting at or after (a - SLACK)
  while (lo < hi) { const mid = (lo + hi) >> 1; if (S[mid & M] < x) lo = mid + 1; else hi = mid; }
  if (sp.cat === "S") {                                       // MEMEN*, WE*, DBIN, IAQ: active for the length of each matching access; touching accesses join up
    const g = sp.s, w = new Wave(a, b, g.rest); let pe = -1;
    for (let i = lo; i < n; i++) {
      const j = i & M, s0 = S[j]; if (s0 > b) break;
      const kl = K[j]; if (!((g.mask >> (kl & 7)) & 1)) continue;
      const e = s0 + (kl >> 3);
      if (pe >= 0 && s0 <= pe) { if (e > pe) pe = e; }
      else { if (pe >= 0) w.put(pe, g.rest); w.put(s0, g.act); pe = e; }
    }
    if (pe >= 0) w.put(pe, g.rest);
    overlayZ(w, absent());
    return out(w, a);
  }
  // address and data pins: the value during each access, held until the next one
  const sh = 15 - sp.n, lvl = sp.cat === "A" ? (j) => ((A[j] >>> 16) >> sh) & 1 ? "H" : "L" : (j) => ((A[j] & 0xFFFF) >> sh) & 1 ? "H" : "L";
  let init = null, i = lo;
  for (; i < n; i++) { const j = i & M; if (S[j] > a) break; if ((MEM >> (K[j] & 7)) & 1) init = lvl(j); }
  if (init === null) for (let q = lo - 1; q >= first; q--) { const j = q & M; if ((MEM >> (K[j] & 7)) & 1) { init = lvl(j); break; } }
  if (init === null) return nothing();                        // no access seen yet
  const w = new Wave(a, b, init);
  for (; i < n; i++) {
    const j = i & M, s0 = S[j]; if (s0 > b) break;
    if ((MEM >> (K[j] & 7)) & 1) w.put(s0, lvl(j));
  }
  overlayZ(w, absent());
  return out(w, a);
};
/* Simple readings from a waveform: fraction of the known time it is high, rising edges, and the frequency when the rising edges are evenly spaced. */
TI99.waveStats = function (w) {
  const r = { span: 0, high: null, rising: 0, freq: null, period: null, perSec: null };
  if (!w || !(w.to > w.from)) return r;
  const span = w.to - w.from; r.span = span;
  if (w.periodic) {
    const p = w.periodic, per = p.period, c = Math.floor((w.to - p.offset) / per) - Math.floor((w.from - p.offset) / per);
    r.high = p.width / per; r.rising = c; r.period = per; r.freq = CLOCK_HZ / per; r.perSec = c / (span / CLOCK_HZ); return r;
  }
  let t = w.from, lv = w.level0, hi = 0, lo = 0; const rises = [];
  const acc = (until) => { if (lv === "H") hi += until - t; else if (lv === "L") lo += until - t; };
  for (const e of w.edges) { acc(e[0]); if (e[1] === "H" && lv === "L") rises.push(e[0]); t = e[0]; lv = e[1]; }
  acc(w.to);
  if (hi + lo > 0) r.high = hi / (hi + lo);
  r.rising = rises.length; r.perSec = rises.length / (span / CLOCK_HZ);
  if (rises.length >= 3) {
    const d = []; for (let i = 1; i < rises.length; i++) d.push(rises[i] - rises[i - 1]);
    const mean = (rises[rises.length - 1] - rises[0]) / d.length;
    if (mean > 0 && d.every(v => Math.abs(v - mean) <= 0.01 * mean)) { r.period = mean; r.freq = CLOCK_HZ / mean; }
  }
  return r;
};

/* ---------- Helpers for the page ---------- */
T.state = function () {
  if (!this.powered) return "Off";
  if (!this.eff.p5) return "No +5 V";
  if (!this.sock.cpu) return "No processor";
  if (!this.P.cpu) return "Processor unpowered";
  if (!this.P.clk || !this.P.x12 || (this.fm && (this.fm.stop === "clock" || this.fm.stop === "phi"))) return "No clock";
  if (this.fm && this.fm.stop === "reset") return "Held in reset";
  if (this.hung) return "Stuck waiting";
  return "Running";
};
T.screenText = function () {                 // the screen as plain text, for testing
  const name = (this.vreg[2] & 15) << 10, w = (this.vreg[1] & 0x10) ? 40 : 32, rows = [];
  for (let y = 0; y < 24; y++) {
    let s = "";
    for (let x = 0; x < w; x++) { let c = this.vr(name + y * w + x); if (c >= 0x80) c -= 0x60; s += (c >= 32 && c < 127) ? String.fromCharCode(c) : " "; }
    rows.push(s.replace(/\s+$/, ""));
  }
  return rows;
};
function hex(v, n) { return ">" + v.toString(16).toUpperCase().padStart(n || 4, "0"); }
T.live = function (id) {                     // a few live readings for one chip
  if (!this.powered) return [];
  switch (id) {
    case "cpu": return [["State", this.state()], ["Program counter", hex(this.PC)], ["Workspace", hex(this.WP)], ["Status", hex(this.ST)]];
    case "g0": case "g1": case "g2": return [["GROM place counter", hex(this.gaddr)]];
    case "vdp": return [["Registers", Array.from(this.vreg).map(v => v.toString(16).toUpperCase().padStart(2, "0")).join(" ")], ["Video RAM pointer", hex(this.vaddr)], ["Frame flag", (this.vstat & 0x80) ? "raised" : "clear"]];
    case "snd": return [0, 1, 2].map(i => ["Tone " + (i + 1), this.satt[i] === 15 ? "silent" : Math.round(this.toneHz(i)) + " Hz"]).concat([["Noise", this.satt[3] === 15 ? "silent" : "on"]]);
    case "s9901": return [["Key column picked", String(this.cruOut[18] | (this.cruOut[19] << 1) | (this.cruOut[20] << 2))], ["Frame interrupt", this.intMask[2] ? "let through" : "blocked"], ["Request to processor", this.intReq() ? "active" : "quiet"]];
    case "ram": return [["Bytes at >83E0", Array.from(this.ram.slice(0xE0, 0xE8)).map(v => v.toString(16).toUpperCase().padStart(2, "0")).join(" ")]];
  }
  return [];
};

/* ---------- Loading ROM files ---------- */
async function unzip(buf) {                  // returns [{name, data}] from a zip file
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), out = [];
  let e = buf.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("not a zip file");
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
  for (let i = 0; i < n; i++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nl));
    const ds = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true), raw = buf.subarray(ds, ds + csize);
    let data;
    if (method === 0) data = raw.slice();
    else if (method === 8) data = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    else throw new Error("zip compression type not supported");
    out.push({ name, data }); p += 46 + nl + xl + cl;
  }
  return out;
}
/* Accepts a MAME ti99_4a.zip, or loose files. Returns a list of what was recognised. */
T.loadFiles = async function (files) {
  let list = [];
  for (const f of files) { if (/\.zip$/i.test(f.name)) list = list.concat(await unzip(f.data)); else list.push(f); }
  const got = [];
  for (const f of list) {
    const n = f.name.toLowerCase(), d = f.data, L = d.length;
    const g = /grom\s*_?([012])|u50([012])/.exec(n);
    if (g && (L === 6144 || L === 8192)) { const k = +(g[1] || g[2]); this.grom.fill(0, k * 0x2000, (k + 1) * 0x2000); this.grom.set(d.subarray(0, 6144), k * 0x2000); this.have["g" + k] = true; got.push("GROM " + k); }
    else if (L === 4096 && /hb|u610|even/.test(n)) { for (let i = 0; i < 4096; i++) this.rom[i * 2] = d[i]; this.have.romh = true; got.push("ROM high bytes"); }
    else if (L === 4096 && /lb|u611|odd/.test(n)) { for (let i = 0; i < 4096; i++) this.rom[i * 2 + 1] = d[i]; this.have.roml = true; got.push("ROM low bytes"); }
    else if (L === 8192 && !/grom/.test(n)) { this.rom.set(d); this.have.romh = this.have.roml = true; got.push("ROM"); }
    else if (L === 24576) { this.grom.set(d); this.have.g0 = this.have.g1 = this.have.g2 = true; got.push("GROMs 0 to 2"); }
  }
  return got;
};

TI99.NEED = NEED; TI99.PARTS = PARTS; TI99.KEYS = KEYS; TI99.CYCLES_PER_FRAME = CYCLES_PER_FRAME; TI99.CLOCK_HZ = CLOCK_HZ; TI99.TRACE_SIZE = TRACE_SIZE;
TI99.KIND = { MR: K_MR, MW: K_MW, FETCH: K_FETCH, CRUR: K_CRUR, CRUW: K_CRUW, INT: K_INT };
root.TI99 = TI99;
if (typeof module !== "undefined") module.exports = TI99;
})(typeof window !== "undefined" ? window : globalThis);
