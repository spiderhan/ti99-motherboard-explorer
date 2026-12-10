/* Tests for the signal history in core.js (ti.traceOn, traceWave, traceRange, TI99.waveStats). No console ROMs are needed:
   a tiny program is written straight into the ROM array, so every access can be worked out by hand. */
let bad = 0, count = 0;
const fail = m => { bad++; console.log("FAIL", m); };
const ok = (c, m) => { count++; if (!c) fail(m); };
const eq = (a, b, m) => { count++; if (a !== b) fail(m + ": expected " + b + " got " + a); };
const near = (a, b, m, e) => { count++; if (!(Math.abs(a - b) <= (e || 1e-9))) fail(m + ": expected " + b + " got " + a); };
const path = require("path"), root = path.join(__dirname, "..");
global.window = global;
require(path.join(root, "pins.js"));
const PINS = global.PINS;
const TI99 = require(path.join(root, "core.js"));
const KIND = TI99.KIND;
const pinOf = (chip, name) => { const e = PINS[chip].list.find(x => x[1] === name); if (!e) throw new Error("no " + name); return e[0]; };

function make(words, vec) {                 // words: [[byteAddress, word], ...] in ROM space; vec = [workspace, program counter]
  const t = new TI99();
  const put = (a, w) => { t.rom[a] = w >> 8; t.rom[a + 1] = w & 255; };
  put(0, vec[0]); put(2, vec[1]);
  words.forEach(([a, w]) => put(a, w));
  t.have.romh = t.have.roml = true;
  return t;
}
const prog = (base, ws) => ws.map((w, i) => [base + 2 * i, w]);
// LWPI >8300 ; LI R1,>1234 ; loop: MOV R1,@>8320 ; INC R1 ; JMP loop        (at >0020)
const LOOP = prog(0x20, [0x02E0, 0x8300, 0x0201, 0x1234, 0xC801, 0x8320, 0x0581, 0x10FC]);
function levelAt(w, x) { let l = w.level0; for (const e of w.edges) { if (e[0] <= x) l = e[1]; else break; } return l; }
function events(t) { const out = []; for (let k = 0; ; k++) { const e = t.traceEvent(k); if (!e) break; out.push(e); } return out; }
const memOnly = ev => ev.filter(e => e.kind <= KIND.FETCH);
function started(words, vec, cycles) { const t = make(words, vec); t.traceOn(true); t.powerOn(true); t.run(cycles); return t; }

// ---- Recording is off until asked for, and costs nothing then
{
  const t = make(LOOP, [0x8300, 0x20]); t.powerOn(true); t.run(2000);
  eq(t.tr, false, "recording is off by default"); eq(t.trN, 0, "nothing recorded while off");
  const w = t.traceWave("MEMEN*", 0, 100); ok(w && w.level0 === null && w.edges.length === 0, "a wave asked for with no history is empty, not an error");
  eq(t.traceWave("FOO", 0, 10), null, "an unknown signal gives null"); eq(t.traceWave("A15", 0, 10), null, "A15 is not a signal"); eq(t.traceWave("D16", 0, 10), null, "D16 is not a signal");
}

// ---- The raw events for known instructions
{
  const t = started(LOOP, [0x8300, 0x20], 300);
  const all = events(t), ev = memOnly(all);
  ok(all[2].kind === KIND.INT && all[2].start === 4 && all[2].len === 0 && all[2].data === 0, "the first step notes the interrupt line (not asking) between the reset reads and the first fetch -> " + JSON.stringify(all[2]));
  const E = (i, kind, start, len, addr, data, m) => { const e = ev[i]; ok(e && e.kind === kind && e.start === start && e.len === len && e.addr === addr && e.data === data, m + " -> " + JSON.stringify(e)); };
  E(0, KIND.MR, 0, 2, 0x0000, 0x8300, "reset reads the workspace vector");
  E(1, KIND.MR, 2, 2, 0x0002, 0x0020, "reset reads the start address");
  E(2, KIND.FETCH, 12, 2, 0x0020, 0x02E0, "LWPI is fetched at >0020 (8 cycles after the reset)");
  E(3, KIND.MR, 14, 2, 0x0022, 0x8300, "its operand is an ordinary read, not a fetch");
  E(4, KIND.FETCH, 24, 2, 0x0024, 0x0201, "LI R1 is fetched");
  E(5, KIND.MR, 26, 2, 0x0026, 0x1234, "LI operand");
  E(6, KIND.MW, 28, 2, 0x8302, 0x1234, "LI writes R1 (workspace >8300 + 2)");
  // the loop: MOV R1,@>8320 = fetch, read R1, read operand, read destination, write destination
  E(7, KIND.FETCH, 38, 2, 0x0028, 0xC801, "MOV fetch");
  E(8, KIND.MR, 40, 2, 0x8302, 0x1234, "MOV reads R1");
  E(9, KIND.MR, 42, 2, 0x002A, 0x8320, "MOV reads its address word");
  E(10, KIND.MR, 44, 2, 0x8320, ev[10] && ev[10].data, "MOV reads the destination");
  E(11, KIND.MW, 46, 2, 0x8320, 0x1234, "MOV writes the destination");
  E(12, KIND.FETCH, 56, 2, 0x002C, 0x0581, "INC fetch");
  E(13, KIND.MR, 58, 2, 0x8302, 0x1234, "INC reads R1");
  E(14, KIND.MW, 60, 2, 0x8302, 0x1235, "INC writes R1 back");
  E(15, KIND.FETCH, 70, 2, 0x002E, 0x10FC, "JMP fetch");
  E(16, KIND.FETCH, 80, 2, 0x0028, 0xC801, "the loop comes round to >0028");
  ok(ev.every((e, i) => i === 0 || e.start >= ev[i - 1].start + ev[i - 1].len), "events never overlap and run in time order");
  eq(all.length - ev.length, 1, "the interrupt note is the only event that is not a memory access in this program");
  // each fetch recorded once: the count of fetches is the count of instructions
  eq(ev.filter(e => e.kind === KIND.FETCH).length, t.icount, "one FETCH event for every instruction executed");
  // pinStates and the history agree on the number of accesses
  const t2 = make(LOOP, [0x8300, 0x20]); t2.traceOn(true); t2.powerOn(true); t2.run(2000);
  // the counters behind pinStates() are fed from the same places: compare them with the history
  const reads = events(t2).filter(e => e.kind === KIND.MR || e.kind === KIND.FETCH).length, writes = events(t2).filter(e => e.kind === KIND.MW).length;
  eq(reads, t2.pNR, "history reads (plain and fetches) = the read counter behind pinStates"); eq(writes, t2.pNW, "history writes = the write counter behind pinStates");
}

// ---- Strobes: MEMEN*, WE*, DBIN, IAQ
{
  const t = started(LOOP, [0x8300, 0x20], 300), ev = memOnly(events(t));
  const T0 = 0, T1 = 200;
  const mem = t.traceWave("MEMEN*", T0, T1), we = t.traceWave("WE*", T0, T1), dbin = t.traceWave("DBIN", T0, T1), iaq = t.traceWave("IAQ", T0, T1);
  const inside = (kinds, x) => ev.some(e => kinds.includes(e.kind) && x >= e.start && x < e.start + e.len);
  let bad1 = 0;
  for (let x = 0.5; x < T1; x += 0.5) {
    if ((levelAt(mem, x) === "L") !== inside([1, 2, 3], x)) bad1++;
    if ((levelAt(we, x) === "L") !== inside([2], x)) bad1++;
    if ((levelAt(dbin, x) === "H") !== inside([1, 3], x)) bad1++;
    if ((levelAt(iaq, x) === "H") !== inside([3], x)) bad1++;
  }
  eq(bad1, 0, "MEMEN* low for every access, WE* low only for writes, DBIN high for reads and fetches, IAQ high for fetches (sampled every half cycle)");
  // MEMEN* total low time = 2 cycles per access in the window
  const s = TI99.waveStats(mem), n = ev.filter(e => e.start + e.len <= T1).length;
  near((1 - s.high) * (T1 - mem.from), 2 * n, "MEMEN* is low for 2 cycles per access, in all", 1e-6);
  // MEMEN* is H between instructions (8 cycle gap) and low across a whole instruction's back to back accesses
  eq(levelAt(mem, 20), "H", "MEMEN* is high in the 8 cycle gap before an instruction"); eq(levelAt(mem, 39), "L", "MEMEN* is low in the middle of an instruction's accesses");
  // one low pulse per run of back-to-back accesses: LWPI, LI, MOV, INC, JMP and a second MOV
  eq(mem.edges.filter(e => e[1] === "L" && e[0] < 80).length, 5, "after the reset, one low pulse for each of LWPI, LI, MOV, INC and JMP (their back to back accesses join into one)");
  eq(mem.edges.filter(e => e[1] === "L" && e[0] < 80).map(e => e[0]).join(), "12,24,38,56,70", "starting at their fetches");
  // WE* pulses: LI's write, MOV's, INC's, then the second round's
  eq(we.edges.filter(e => e[1] === "L").map(e => e[0]).slice(0, 3).join(), "28,46,60", "WE* goes low at the starts of the three writes");
  eq(we.edges.filter(e => e[1] === "H").map(e => e[0]).slice(0, 3).join(), "30,48,62", "and returns high 2 cycles later");
  eq(iaq.edges.filter(e => e[1] === "H").map(e => e[0]).slice(0, 5).join(), "12,24,38,56,70", "IAQ goes high once at each instruction fetch");
  // rests: DBIN low when not reading, WE high
  eq(levelAt(dbin, 31), "L", "DBIN rests low"); eq(levelAt(we, 31), "H", "WE* rests high");
}

// ---- Address and data pins
{
  const t = started(LOOP, [0x8300, 0x20], 300), ev = memOnly(events(t));
  const A = [], D = []; for (let n = 0; n < 15; n++) A.push(t.traceWave("A" + n, 0, 250)); for (let n = 0; n < 16; n++) D.push(t.traceWave("D" + n, 0, 250));
  let wrong = 0;
  ev.forEach(e => {
    if (e.start + e.len > 250) return;
    for (let n = 0; n < 15; n++) { const want = ((e.addr >> (15 - n)) & 1) ? "H" : "L"; if (levelAt(A[n], e.start + 1) !== want) wrong++; }
    for (let n = 0; n < 16; n++) { const want = ((e.data >> (15 - n)) & 1) ? "H" : "L"; if (levelAt(D[n], e.start + 1) !== want) wrong++; }
  });
  eq(wrong, 0, "during every access each A pin shows its address bit (A0 = most significant) and each D pin its data bit (D0 = most significant)");
  // known values: address >8302 has A0 and A6 and A7 high ... work it out from the number: 1000 0011 0000 0010
  const at = (w, x) => levelAt(w, x);
  const hi8302 = [0, 6, 7, 14];
  eq(A.map((w, n) => at(w, 40.5) === "H" ? n : -1).filter(n => n >= 0).join(), hi8302.join(), "address >8302 (during MOV reading R1) has A0, A6, A7 and A14 high");
  eq(D.map((w, n) => at(w, 40.5) === "H" ? n : -1).filter(n => n >= 0).join(), [3, 6, 10, 11, 13].join(), "data >1234 (0001 0010 0011 0100) has D3, D6, D10, D11 and D13 high");
  // between accesses the pins hold the last value (the real pins float; see the comment in core.js)
  ok(A.every(w => levelAt(w, 47) === levelAt(w, 53)), "address pins hold their last value in the gap between instructions");
  ok(D.every(w => levelAt(w, 47) === levelAt(w, 53)), "data pins hold their last value in the gap between instructions");
}

// ---- Clock phases
{
  const t = started(LOOP, [0x8300, 0x20], 500);
  const W = ["PHI1", "PHI2", "PHI3", "PHI4"].map(n => t.traceWave(n, 100, 140));
  eq(W[0].level0, "H", "at a whole cycle PHI1 is high");
  // at n+0.125 only PHI1 high, n+0.375 only PHI2, ...
  let wrong = 0;
  for (let n = 100; n < 139; n++) for (let k = 0; k < 4; k++) {
    for (let q = 0; q < 4; q++) { const want = q === k ? "H" : "L"; if (levelAt(W[q], n + k / 4 + 0.125) !== want) wrong++; }
  }
  eq(wrong, 0, "the four phases follow each other 1, 2, 3, 4, one at a time, a quarter of a cycle each");
  W.forEach((w, k) => {
    const rises = w.edges.filter(e => e[1] === "H").map(e => e[0]), falls = w.edges.filter(e => e[1] === "L").map(e => e[0]);
    ok(rises.every((r, i) => i === 0 || near(r - rises[i - 1], 1, "x") || r - rises[i - 1] === 1), "PHI" + (k + 1) + " period is 1 cycle");
    ok(rises.every(r => r - Math.floor(r) === k / 4), "PHI" + (k + 1) + " rises a quarter of a cycle after the one before it");
    ok(falls.every(f => f - Math.floor(f) === ((k + 1) / 4) % 1), "PHI" + (k + 1) + " is high for a quarter of a cycle");
  });
  const s = TI99.waveStats(t.traceWave("PHI2", 100, 300));
  near(s.freq, 3e6, "PHI2 measures 3 MHz", 1e-6); near(s.high, 0.25, "PHI2 is high a quarter of the time"); eq(s.rising, 200, "200 rising edges in 200 cycles"); near(s.perSec, 3e6, "3 million pulses a second", 1e-3 * 3e6);
  // the clock driver's own outputs are the same clock; the processor's input needs the processor fitted too
  const c = t.traceWave("PHI3", 100, 140, { chip: "cpu" }), k = t.traceWave("PHI3", 100, 140, { chip: "clk" });
  eq(JSON.stringify(c.edges), JSON.stringify(W[2].edges), "the processor's PHI3 input and the clock driver's PHI3 output show the same clock"); eq(JSON.stringify(k.edges), JSON.stringify(W[2].edges), "(clk too)");
  // a long window is described, not listed
  const big = t.traceWave("PHI1", 0, 400, { maxEdges: 100 });
  ok(big.dense && big.periodic && big.edges.length === 0, "a window with too many edges comes back as a described clock, not a huge list");
  const bs = TI99.waveStats(big); near(bs.freq, 3e6, "a described clock still measures 3 MHz"); near(bs.high, 0.25, "and 25% high");
  const bs2 = TI99.waveStats(t.traceWave("PHI1", 0, 400)); eq(bs.rising, bs2.rising, "described and listed clocks count the same rising edges");
}

// ---- Pulling the processor, the clock chip, the crystal
{
  const t = started(LOOP, [0x8300, 0x20], 500);
  const pullAt = t.cyc;
  t.setPresent("cpu", false); t.run(300);
  const outs = ["MEMEN*", "WE*", "DBIN", "IAQ", "CRUCLK", "CRUOUT", "A0", "A14"];
  outs.forEach(nm => { const w = t.traceWave(nm, pullAt - 50, pullAt + 250); ok(w && levelAt(w, pullAt + 100) === "Z" && levelAt(w, pullAt + 250) === "Z", nm + " is Z (not driven) once the processor is pulled"); });
  { const w = t.traceWave("MEMEN*", pullAt - 50, pullAt + 250); ok(levelAt(w, pullAt - 40) !== "Z", "MEMEN* was driven before the processor was pulled"); ok(w.edges.some(e => e[1] === "Z" && e[0] === pullAt), "and goes to Z at the moment it was pulled (" + pullAt + ")"); }
  ["D0", "CRUIN", "INTREQ*"].forEach(nm => eq(t.traceWave(nm, 0, 100), null, nm + " of a missing processor is not worked out (as in pinStates)"));
  eq(t.traceWave("PHI1", 0, 100, { chip: "cpu" }), null, "the clock input of a missing processor is not worked out");
  ok(levelAt(t.traceWave("PHI1", pullAt + 10, pullAt + 100), pullAt + 50) !== "Z", "the clock driver still runs with the processor pulled");
  t.setPresent("cpu", true); t.run(100);
  ok(levelAt(t.traceWave("MEMEN*", pullAt, t.cyc), t.cyc - 1) !== "Z", "put back, MEMEN* is driven again");
}
{
  const t = started(LOOP, [0x8300, 0x20], 500), off = t.cyc;
  t.setPresent("clk", false); t.run(100);
  const w = t.traceWave("PHI1", off - 20, off + 80);
  ok(w.edges.filter(e => e[0] < off).length > 20, "clock pulses before the clock chip is pulled");
  ok(w.edges.filter(e => e[0] > off).length === 1 && w.edges.find(e => e[0] === off && e[1] === "Z") || levelAt(w, off + 1) === "Z", "after it is pulled the phases stop (Z)");
  eq(levelAt(w, off + 50), "Z", "PHI1 stays Z with the clock chip out");
  t.setPresent("clk", true); t.run(100); const w2 = t.traceWave("PHI1", off, t.cyc); ok(w2.edges.some(e => e[1] === "H" && e[0] > off + 50), "the clock returns when the chip is back");
  const u = started(LOOP, [0x8300, 0x20], 500), off2 = u.cyc; u.setPresent("x12", false); u.run(100);
  eq(levelAt(u.traceWave("PHI4", off2 - 10, off2 + 80), off2 + 50), "Z", "pull the crystal and the phases stop too");
  const v = started(LOOP, [0x8300, 0x20], 500), off3 = v.cyc; v.setRail("p12", false); v.run(100);
  eq(levelAt(v.traceWave("PHI2", off3 - 10, off3 + 80), off3 + 50), "Z", "switch +12 V off and the phases stop");
  // with no clock the processor does not run, so the lines hold: no new events
  const n0 = t.trN; t.setPresent("clk", false); t.run(1000); eq(t.trN, n0, "no accesses are recorded while there is no clock");
}

// ---- traceOn(false)
{
  const t = started(LOOP, [0x8300, 0x20], 300);
  const n0 = t.trN, r0 = t.traceRange();
  eq(t.traceOn(false), false, "traceOn(false) returns false"); t.run(5000);
  eq(t.trN, n0, "nothing is recorded after traceOn(false)"); eq(t.traceRange().newest, r0.newest, "the range stops where recording stopped");
  ok(t.traceWave("MEMEN*", 0, 100).edges.length > 0, "what was captured can still be studied after recording stops");
  t.traceOn(true); t.run(100); ok(t.trN > 0 && t.trN < n0, "switching back on starts a fresh capture"); ok(t.traceRange().oldest >= r0.newest, "(from the time it was switched on)");
  const u = make(LOOP, [0x8300, 0x20]); u.powerOn(true); u.run(1000); eq(u.trS, null, "a machine that never traced allocates no history");
}

// ---- The ring wraps without error
{
  const t = started(LOOP, [0x8300, 0x20], 3000000);
  ok(t.trN > TI99.TRACE_SIZE * 2, "far more events than the ring holds were recorded: " + t.trN);
  const r = t.traceRange();
  ok(r.wrapped && r.events === TI99.TRACE_SIZE && r.oldest > 0 && r.newest === t.cyc, "range after wrapping: " + JSON.stringify(r));
  ok(r.newest - r.oldest > 200000, "the ring holds more than 200,000 cycles of normal running: " + (r.newest - r.oldest) + " cycles, " + r.events + " events");
  const w = t.traceWave("WE*", r.newest - 100, r.newest), ev = events(t).filter(e => e.kind === KIND.MW && e.start >= r.newest - 100 && e.start + 2 <= r.newest);
  eq(w.edges.filter(e => e[1] === "L").length + (w.level0 === "L" ? 1 : 0), ev.length + (w.level0 === "L" ? 1 : 0), "a wave from the end of a wrapped ring has a pulse for every write event");
  eq(t.traceWave("MEMEN*", 0, r.oldest + 50).from, r.oldest, "a window that starts before the oldest event is known only from the oldest");
  const e0 = t.traceEvent(0), eN = t.traceEvent(r.events - 1); ok(e0.start <= eN.start && t.traceEvent(r.events) === null, "traceEvent walks the ring from the oldest to the newest");
}

// ---- CRU
{
  // LWPI >8300 ; LI R12,>0000 ; loop: SBO 1 ; TB 2 ; SBZ 1 ; JMP loop
  const t = started(prog(0x20, [0x02E0, 0x8300, 0x020C, 0x0000, 0x1D01, 0x1F02, 0x1E01, 0x10FB]), [0x8300, 0x20], 400);
  const ev = events(t), cw = ev.filter(e => e.kind === KIND.CRUW), cr = ev.filter(e => e.kind === KIND.CRUR);
  ok(cw.length >= 4 && cw[0].addr === 1 && cw[0].data === 1 && cw[1].addr === 1 && cw[1].data === 0 && cw[0].len === 2, "CRU writes are recorded with bit number, value and a length of 2: " + JSON.stringify(cw.slice(0, 2)));
  ok(cr.length >= 2 && cr[0].addr === 2, "a CRU read is recorded with its bit number");
  const clk = t.traceWave("CRUCLK", 0, 400), out = t.traceWave("CRUOUT", 0, 400), inn = t.traceWave("CRUIN", 0, 400);
  const starts = cw.map(e => e.start).filter(s => s < 400);
  eq(clk.edges.filter(e => e[1] === "H").length, starts.length, "CRUCLK pulses once for each CRU write");
  ok(starts.every(s => levelAt(clk, s + 1) === "H" && levelAt(clk, s + 2.5) === "L"), "each CRUCLK pulse is high for 2 cycles and low between");
  ok(cw.every(e => e.start >= 400 || levelAt(out, e.start + 1) === (e.data ? "H" : "L")), "CRUOUT shows the bit written, and holds it");
  ok(out.from >= cw[0].start, "CRUOUT is unknown before the first write seen");
  ok(inn.edges.length === 0 || inn.level0 !== null, "CRUIN waveform is well formed");
  // laid end to end: LDCR of 8 bits
  const q = started(prog(0x20, [0x02E0, 0x8300, 0x020C, 0x0000, 0x0201, 0xA500, 0x3201, 0x10FF]), [0x8300, 0x20], 300);   // LDCR R1,8 (count field 8)
  const bits = events(q).filter(e => e.kind === KIND.CRUW);
  ok(bits.length >= 8, "LDCR with 8 bits records 8 CRU writes (" + bits.length + ")");
  ok(bits.slice(1, 8).every((e, i) => e.start === bits[i].start + 2), "the 8 bits are laid end to end, 2 cycles each");
  eq(bits.slice(0, 8).map(e => e.data).join(""), "10100101", "the byte >A5 goes out least significant bit first");
}

// ---- The interrupt line
{
  const t = make(LOOP.concat(prog(0x20, [])), [0x8300, 0x20]);
  t.vreg[1] = 0x20; t.traceOn(true); t.powerOn(true); t.vreg[1] = 0x20; t.intMask[2] = 1;       // video chip may interrupt; 9901 lets it through (ST mask stays 0, so the processor never takes it)
  t.run(30000);
  let w = t.traceWave("INTREQ*", 0, t.cyc);
  eq(w.level0, "H", "INTREQ* is high (not asking) at the start"); eq(w.edges.length, 0, "and stays high before the first frame ends");
  t.run(40000);                                                                                   // the first frame ends at 50000 cycles
  w = t.traceWave("INTREQ*", 0, t.cyc);
  eq(w.edges.length, 1, "one change after the frame flag is raised"); eq(w.edges[0][1], "L", "INTREQ* goes low (request active)");
  ok(w.edges[0][0] >= 50000 && w.edges[0][0] < 50100, "at the end of the first frame (" + w.edges[0][0] + ")");
  t.vstat &= 0x1F; t.run(100);                                                                    // reading the status clears the flag
  w = t.traceWave("INTREQ*", 0, t.cyc); eq(w.edges.length, 2, "and goes high again when the flag is cleared"); eq(w.edges[1][1], "H", "(high)");
  const s = TI99.waveStats(t.traceWave("INTREQ*", 40000, 60000)); eq(s.rising, 0, "stats: no rising edge in a window that only falls (null frequency)"); eq(s.freq, null, "frequency of a single pulse is null");
  t.setPresent("s9901", false); t.run(100); w = t.traceWave("INTREQ*", 0, t.cyc); eq(w.edges[w.edges.length - 1][1], "Z", "with the 9901 pulled the line is not driven");
  ok(w.edges[w.edges.length - 1][0] >= t.cyc - 130, "the change is at the moment it was pulled");
}

// ---- Measurements
{
  // JMP $ : one fetch and nothing else, every 10 cycles (8 for the instruction plus 2 for the fetch)
  const t = started([[0x20, 0x10FF]], [0x8300, 0x20], 3000);
  const w = t.traceWave("MEMEN*", 100, 2100), s = TI99.waveStats(w);
  near(s.freq, 300000, "MEMEN* of a one-instruction loop is regular: 300 kHz", 1); near(s.period, 10, "period 10 cycles"); near(s.high, 0.8, "MEMEN* is high 80% of the time (low 2 cycles in 10)", 1e-9);
  eq(s.rising, 200, "200 rising edges in 2000 cycles"); near(s.perSec, 300000, "pulses per second", 1);
  const a = TI99.waveStats(t.traceWave("IAQ", 100, 2100)); near(a.high, 0.2, "IAQ is high for 2 cycles in 10"); near(a.freq, 300000, "IAQ also repeats at 300 kHz", 1);
  const x = started(LOOP, [0x8300, 0x20], 3000), irregular = TI99.waveStats(x.traceWave("MEMEN*", 100, 2100));
  eq(irregular.freq, null, "MEMEN* of a loop of unequal instructions is not evenly spaced, so no frequency");
  ok(irregular.rising > 20, "(but its edges are still counted)");
  const z = TI99.waveStats(null); eq(z.high, null, "stats of nothing do not fail");
  eq(TI99.waveStats(t.traceWave("PHI1", 0, 0)).span, 0, "stats of an empty window");
}

// ---- Looking a pin up by name
{
  const t = new TI99();
  eq(t.traceSignalOf("cpu", pinOf("TMS9900", "MEMEN*")), "MEMEN*", "cpu MEMEN* pin -> MEMEN*"); eq(t.traceSignalOf("cpu", pinOf("TMS9900", "A0")), "A0", "cpu A0 pin -> A0"); eq(t.traceSignalOf("cpu", pinOf("TMS9900", "D15")), "D15", "cpu D15 pin -> D15");
  eq(t.traceSignalOf("cpu", pinOf("TMS9900", "PHI3")), "PHI3", "cpu PHI3 pin -> PHI3"); eq(t.traceSignalOf("clk", pinOf("TIM9904", "PHI3")), "PHI3", "clock driver PHI3 output -> PHI3");
  eq(t.traceSignalOf("cpu", pinOf("TMS9900", "READY")), null, "READY is not traceable"); eq(t.traceSignalOf("clk", pinOf("TIM9904", "PHI3*")), null, "the 5 V inverted copy is not traced"); eq(t.traceSignalOf("cpu", 0), null, "pin 0 is nothing");
  eq(t.traceSignalOf("vdp", 3), null, "other chips are not traced");
  // pins are found by name, never by number: swap the numbers of A0 and A1 in a copy of pins.js and the lookup follows
  const copy = JSON.parse(JSON.stringify(PINS)), L = copy["TMS9900"].list, a0 = L.find(x => x[1] === "A0"), a1 = L.find(x => x[1] === "A1"), n0 = a0[0], n1 = a1[0];
  a0[0] = n1; a1[0] = n0; global.PINS = copy; const t2 = new TI99();
  eq(t2.traceSignalOf("cpu", n0), "A1", "with the pin numbers of A0 and A1 swapped in pins.js, the old A0 pin is A1"); eq(t2.traceSignalOf("cpu", n1), "A0", "and the other way round");
  global.PINS = PINS;
}

if (bad) { console.log("scope test: " + bad + " failure(s)"); process.exit(1); }
console.log("scope test: all good (" + count + " checks)");
