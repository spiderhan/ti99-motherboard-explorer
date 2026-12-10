/* Tests for TI99.pinStates(). No console ROMs: a tiny synthetic program is put straight into the ROM array. */
let bad = 0; const fail = m => { bad++; console.log("FAIL", m); };
const eq = (a, b, m) => { if (a !== b) fail(m + ": expected " + b + " got " + a); };
const path = require("path"), root = path.join(__dirname, "..");

global.window = global;
delete global.PINS;
const TI99 = require(path.join(root, "core.js"));

function make(words, vec) {                 // words: [[byteAddress, word], ...] in ROM space
  const t = new TI99();
  const put = (a, w) => { t.rom[a] = w >> 8; t.rom[a + 1] = w & 255; };
  put(0, vec[0]); put(2, vec[1]);
  words.forEach(([a, w]) => put(a, w));
  t.have.romh = t.have.roml = true;
  t.powerOn(true);
  return t;
}
// Oracle: log every bus access independently of the pin accumulators.
function spy(t) {
  const log = { a: [], d: [] }, rw0 = t.rw0, ww = t.ww;
  t.rw0 = function (a) { const v = rw0.call(this, a); log.a.push(a & 0xFFFE); log.d.push(v); return v; };
  t.ww = function (a, v) { log.a.push(a & 0xFFFE); log.d.push(v & 0xFFFF); return ww.call(this, a, v); };
  return log;
}

// 1. Without PINS the answer is {}
{ const t = make([[0x20, 0x10FF]], [0x8300, 0x20]); t.run(1000); const r = t.pinStates(); eq(JSON.stringify(r), "{}", "no PINS gives {}"); }

require(path.join(root, "pins.js"));
const PINS = global.PINS;
const pinOf = (chip, name) => { const e = PINS[chip].list.find(x => x[1] === name); if (!e) throw new Error("no " + name); return e[0]; };
const ADDR = n => pinOf("TMS9900", "A" + n), DATA = n => pinOf("TMS9900", "D" + n);

// 2. Address mapping, using only fetches of one word (JMP $ at >0020)
{
  const t = make([[0x20, 0x10FF]], [0x8300, 0x20]);
  t.pinStates(); t.run(2000);
  const r = t.pinStates(), c = r.cpu;
  for (let n = 0; n < 15; n++) eq(c[ADDR(n)], n === 10 ? "H" : "L", "A" + n + " (pin " + ADDR(n) + ") for only address >0020");   // >0020 = bit 5 = A10
  eq(c[pinOf("TMS9900", "IAQ")], "P", "IAQ pulses"); eq(c[pinOf("TMS9900", "MEMEN*")], "P", "MEMEN* pulses");
  eq(c[pinOf("TMS9900", "DBIN")], "P", "DBIN pulses"); eq(c[pinOf("TMS9900", "WE*")], "H", "WE* rests high with no writes");
  eq(c[pinOf("TMS9900", "CRUCLK")], undefined, "CRUCLK not reported with no CRU cycles");
  // data: only the word >10FF is ever read
  for (let n = 0; n < 16; n++) eq(c[DATA(n)], ((0x10FF >> (15 - n)) & 1) ? "H" : "L", "D" + n + " steady for word >10FF");
  [8, 9, 11, 12].forEach(() => 0);
  ["PHI1", "PHI2", "PHI3", "PHI4"].forEach(nm => { eq(c[pinOf("TMS9900", nm)], "P", "cpu " + nm); eq(r.clk[pinOf("TIM9904", nm)], "P", "clk " + nm); });
  if (!r._unsure || !Array.isArray(r._unsure.clk)) fail("_unsure.clk missing");
  // 3. second call straight away: no stale pulses
  const r2 = t.pinStates(), c2 = r2.cpu;
  eq(c2[pinOf("TMS9900", "MEMEN*")], "H", "MEMEN* rests high on an empty window"); eq(c2[pinOf("TMS9900", "IAQ")], "L", "IAQ rests low");
  eq(c2[pinOf("TMS9900", "DBIN")], "L", "DBIN rests low"); eq(c2[pinOf("TMS9900", "WE*")], "H", "WE* rests high");
  for (let n = 0; n < 15; n++) eq(c2[ADDR(n)], undefined, "A" + n + " omitted on empty window");
  for (let n = 0; n < 16; n++) eq(c2[DATA(n)], undefined, "D" + n + " omitted on empty window");
  Object.keys(c2).forEach(k => { if (c2[k] === "P" && !/^(8|9|25|28)$/.test(k)) fail("stale P on cpu pin " + k); });
}

// 4. A program that writes: LWPI >8300 ; loop: INC @>8302 ; JMP loop. Compare with an independent bus log.
{
  const t = make([[0x20, 0x02E0], [0x22, 0x8300], [0x24, 0x05A0], [0x26, 0x8302], [0x28, 0x10FC]], [0x8300, 0x20]);
  t.pinStates(); const log = spy(t); t.run(3000);
  const r = t.pinStates(), c = r.cpu;
  let aH = 0, aL = 0, dH = 0, dL = 0;
  log.a.forEach(a => { aH |= a; aL |= ~a; }); log.d.forEach(d => { dH |= d; dL |= ~d; });
  if (log.a.length < 20) fail("program did not run (" + log.a.length + " accesses)");
  const want = (h, l, b) => ((h >> b) & 1) && ((l >> b) & 1) ? "P" : ((h >> b) & 1) ? "H" : ((l >> b) & 1) ? "L" : undefined;
  for (let n = 0; n < 15; n++) eq(c[ADDR(n)], want(aH, aL, 15 - n), "A" + n + " vs bus log");
  for (let n = 0; n < 16; n++) eq(c[DATA(n)], want(dH, dL, 15 - n), "D" + n + " vs bus log");
  eq(c[ADDR(0)], "P", "A0 pulses (ROM >0xxx and RAM >83xx)"); eq(c[ADDR(14)], "P", "A14 pulses (>8302 has bit 1 set, >0020 not)");
  eq(c[ADDR(1)], "L", "A1 (bit 14) stays low"); eq(c[pinOf("TMS9900", "WE*")], "P", "WE* pulses on writes");
  eq(t.ram[2] * 256 + t.ram[3] > 0, true, "the counter actually counted (sanity)");
}

// 5. CRU cycles: CRUCLK pulses, and steady address levels are no longer claimed
{
  // LWPI >8300 ; LI R12,>0000 ; loop: SBO 1 ; SBZ 1 ; JMP loop
  const t = make([[0x20, 0x02E0], [0x22, 0x8300], [0x24, 0x020C], [0x26, 0x0000], [0x28, 0x1D01], [0x2A, 0x1E01], [0x2C, 0x10FD]], [0x8300, 0x20]);
  t.pinStates(); t.run(3000);
  const c = t.pinStates().cpu;
  eq(c[pinOf("TMS9900", "CRUCLK")], "P", "CRUCLK pulses on CRU writes"); eq(c[pinOf("TMS9900", "CRUOUT")], "P", "CRUOUT changes 1/0");
  eq(c[ADDR(1)], undefined, "A1 steady level not claimed once CRU cycles happened"); eq(c[ADDR(0)], "P", "A0 still P");
}

// 6. Processor pulled: outputs Z, inputs and shared data bus omitted
{
  const t = make([[0x20, 0x10FF]], [0x8300, 0x20]); t.run(100); t.pinStates();
  t.setPresent("cpu", false); const r = t.pinStates(), c = r.cpu;
  for (let n = 0; n < 15; n++) eq(c[ADDR(n)], "Z", "pulled cpu A" + n);
  ["MEMEN*", "WE*", "DBIN", "IAQ", "CRUCLK", "CRUOUT"].forEach(nm => eq(c[pinOf("TMS9900", nm)], "Z", "pulled cpu " + nm));
  for (let n = 0; n < 16; n++) eq(c[DATA(n)], undefined, "pulled cpu D" + n + " omitted");
  eq(c[pinOf("TMS9900", "PHI1")], undefined, "pulled cpu inputs omitted"); eq(c[pinOf("TMS9900", "INTREQ*")], undefined, "pulled cpu INTREQ* omitted");
  eq(r.clk[pinOf("TIM9904", "PHI1")], "P", "clock chip still runs with the cpu pulled");
}

// 7. Clock chip or crystal pulled: no clk phases; cpu present but not running reports no outputs
{
  const t = make([[0x20, 0x10FF]], [0x8300, 0x20]); t.run(100); t.pinStates();
  t.setPresent("x12", false); t.run(100); let r = t.pinStates();
  eq(Object.keys(r.clk).length, 0, "crystal pulled: clk phases omitted"); eq(Object.keys(r.cpu).length, 0, "cpu not running and no clock: nothing reported");
  t.setPresent("x12", true); t.setPresent("clk", false); r = t.pinStates();
  eq(Object.keys(r.clk).length, 0, "clock chip pulled: clk omitted"); eq(Object.keys(r.cpu).length, 0, "clock chip pulled: cpu reports nothing");
  t.setPresent("clk", true); t.setRail("p12", false); r = t.pinStates();
  eq(Object.keys(r.clk).length, 0, "+12 V off: clk omitted");
  t.setRail("p12", true); t.setPresent("clk", true); t.run(500); r = t.pinStates();
  eq(r.clk[pinOf("TIM9904", "PHI3")], "P", "clock back: phases return"); eq(r.cpu[pinOf("TMS9900", "MEMEN*")], "P", "cpu running again");
}

// 8. Power off: nothing from the clock, nothing from a fitted processor
{
  const t = make([[0x20, 0x10FF]], [0x8300, 0x20]); t.powerOn(false); const r = t.pinStates();
  eq(Object.keys(r.clk).length + Object.keys(r.cpu).length, 0, "power off: nothing reported");
}

if (bad) { console.log(bad + " failure(s)"); process.exit(1); }
console.log("pinstate test: all good");
