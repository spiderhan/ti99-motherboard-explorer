/* Broken pins: turns what the reader did to a chip leg into faults the console model (core.js) understands, and into a plain-English line saying what
   the simulation will do about it. No page code, no DOM: it loads in Node the same way as nets.js and pins.js, and it is tested there.
   (Not to be confused with FAULTS in faults.js, which is the Find a fault guide.)

   A break the reader makes:  {kind:"pin", ref, pin, mode}
     kind  "pin" now. A later kind for two-legged parts (a resistor open or short) can be added: plan() already answers for those refs.
     ref   the schematic reference, such as "U600". The eight video RAM chips have no known U number, so the page passes "v0" to "v7" (the bit number).
     pin   the leg number on that chip
     mode  "open" (leg lifted), "low" (shorted to ground) or "high" (shorted to +5 V)

   Every pin-to-signal link comes from pins.js (names and types) or from the wiring list (which pin is on which wire). Nothing is typed in here as a pin
   number. Anything that rests on the wiring list is "unsure": the page prints a "?" because that list is not confirmed on the board.

   The faults it produces are the ones core.js documents at ti.setFaults():
     {t:"dead",part}  {t:"rail",rail}  {t:"data",bit,mode}  {t:"dataOpen",bit,part}  {t:"addr",bit,mode}  {t:"addrOpen",bit,part}
     {t:"stop",why}   {t:"int",mode}  {t:"vint",mode}  {t:"nomem"}  {t:"nowrite"}  {t:"vclock"}  {t:"vram",bit,what}
   Bit numbers there are plain bit numbers (bit 0 is the least significant). TI's names count the other way: D0 is the most significant bit of the word,
   and An carries bit 15-n of the byte address, so Dn becomes bit 15-n here. */
(function (root) {
"use strict";

const MODES = ["open", "low", "high"];
const MODE_WORDS = { open: "Leg lifted", low: "Shorted to ground", high: "Shorted to +5 V" };
// Two-legged parts: not drawn on the board yet, so they cannot be broken yet
const PLACED = { R: "Resistors", C: "Capacitors", L: "Coils", CR: "Diodes", Q: "Transistors", W: "Links" };
// Schematic reference -> the core part it is, the pins.js chip whose names to use, and how to say it. Only these chips are worked out.
const CHIPS = {
  U600: { part: "cpu", chip: "TMS9900", say: "the processor" },
  U601: { part: "clk", chip: "TIM9904", say: "the clock chip" },
  U610: { part: "romh", chip: "TMS4732", say: "the ROM chip" },
  U611: { part: "roml", chip: "TMS4732", say: "the ROM chip" },
  U608: { part: "ram", chip: "MCM6810", say: "the scratchpad RAM chip", block: "The simulation treats the two scratchpad RAM chips as one block, so both stop." },
  U609: { part: "ram", chip: "MCM6810", say: "the scratchpad RAM chip", block: "The simulation treats the two scratchpad RAM chips as one block, so both stop." },
  U100: { part: "vdp", chip: "TMS9929A", say: "the video chip" },
  U300: { part: "s9901", chip: "TMS9901", say: "the TMS9901" },
  U500: { part: "g0", chip: "GROM", say: "GROM 0" },
  U501: { part: "g1", chip: "GROM", say: "GROM 1" },
  U502: { part: "g2", chip: "GROM", say: "GROM 2" },
  U511: { part: "snd", chip: "SN94624", say: "the sound chip" },
  U614: { part: "mux", chip: "SN74LS245", say: "the converter chip", block: "The simulation treats the three converter chips as one block, so all three stop." },
  U615: { part: "mux", chip: "SN74LS373", say: "the converter chip", block: "The simulation treats the three converter chips as one block, so all three stop." },
  U616: { part: "mux", chip: "SN74LS244", say: "the converter chip", block: "The simulation treats the three converter chips as one block, so all three stop." },
  U504: { part: "dec", chip: "SN74LS138", say: "the address decoder", block: "The simulation treats the two address decoders as one block, so both stop." },
  U505: { part: "dec", chip: "SN74LS138", say: "the address decoder", block: "The simulation treats the two address decoders as one block, so both stop." }
};
const NOT_YET = "Not worked out by the simulation yet.";
// What each supply feeds in the model (the same list as NEED in core.js, in words)
const RAIL_WHO = {
  p5: "every chip stops",
  p12: "the processor, the clock chip and the video RAM stop",
  m5: "the processor, the GROMs and the video RAM stop"
};
const RAIL_NAME = { p5: "+5 V", p12: "+12 V", m5: "-5 V" };

const cache = { W: null, idx: null };
function index(W) {                                   // "U600.8" -> net name, built once per wiring list
  if (cache.W === W) return cache.idx;
  const idx = Object.create(null);
  if (W && W.nets) Object.keys(W.nets).forEach(n => W.nets[n].forEach(m => { idx[m[0] + "." + m[1]] = n; }));
  cache.W = W; cache.idx = idx; return idx;
}
const isPowerNet = n => /(^|\/)(GND|\+5V|-5V|\+12V)$|_VID$/.test(n);
function entry(P, chip, pin) {                        // the pins.js row for one leg, or null
  const c = P && P[chip]; if (!c || !c.list) return null;
  for (let i = 0; i < c.list.length; i++) if (String(c.list[i][0]) === String(pin)) return c.list[i];
  return null;
}
// The name a pin of the processor has on the wire the given leg is on. Own pin: by name. Any other chip: found through the wiring list (net).
// A clock pin may be one resistor away from the processor's pin: the same one-hop rule the page uses for "Joined to".
function cpuNameOf(ref, pin, W, P) {
  if (ref === "U600") { const e = entry(P, "TMS9900", pin); return e ? { name: e[1], wiring: false, e: e } : null; }
  if (!W || !W.nets) return null;
  const idx = index(W), net = idx[ref + "." + pin]; if (net === undefined) return null;
  const onNet = n => { const out = []; (W.nets[n] || []).forEach(m => { if (m[0] === "U600") { const e = entry(P, "TMS9900", m[1]); if (e) out.push(e); } }); return out; };
  let es = onNet(net);
  if (es.length) return { name: es[0][1], wiring: true, hop: false, e: es[0] };
  if (isPowerNet(net)) return null;
  const mem = W.nets[net];
  for (let i = 0; i < mem.length; i++) {              // one step through a two-legged resistor, coil, link or capacitor
    const m = mem[i], q = W.parts[m[0]];
    if (m[0] === ref || !q || q.pins !== 2 || !/^(R|L|W|C)\d/.test(m[0])) continue;
    const other = m[1] === "1" ? "2" : m[1] === "2" ? "1" : null;
    if (!other || mem.some(x => x[0] === m[0] && x[1] === other)) continue;
    const net2 = idx[m[0] + "." + other]; if (net2 === undefined || isPowerNet(net2)) continue;
    es = onNet(net2);
    if (es.length && /^PHI\d$/.test(es[0][1])) return { name: es[0][1], wiring: true, hop: true, via: m[0], e: es[0] };
  }
  return null;
}

function no(why, extra) { return Object.assign({ ok: false, modelled: false, text: why, why: why, unsure: false, faults: [] }, extra || {}); }
function yes(text, faults, unsure, note) { return { ok: true, modelled: true, text: text, unsure: !!unsure, faults: faults || [], note: note || null }; }

// The heart of it: one break in, {ok, modelled, text, unsure, faults, note} out.
function analyse(b, W, P) {
  b = b || {};
  const kind = b.kind || "pin", mode = b.mode, ref = String(b.ref == null ? "" : b.ref), pin = String(b.pin);
  if (kind !== "pin") return no("Only a single leg can be broken so far.");
  if (MODES.indexOf(mode) < 0) return no("Unknown kind of break.");
  const pre = /^([A-Z]+)\d/.exec(ref);
  if (pre && PLACED[pre[1]]) return no(PLACED[pre[1]] + " are not placed on the board yet, so they cannot be broken yet.");

  // Crystals: any break and the clock they feed is gone. (The page draws no legs on them, but the wiring list has their two pins.)
  if (ref === "Y600") return yes("A broken crystal gives the clock chip nothing to count, so the processor gets no clock and stops.", [{ t: "stop", why: "clock" }], true);
  if (ref === "Y100") return yes("A broken crystal stops the video chip's clock. The picture goes, and the GROMs and the sound chip lose their clock too.", [{ t: "vclock" }], true);

  const vm = /^v([0-7])$/.exec(ref);
  const info = vm ? { part: ref, chip: "TMS4116", say: "this video RAM chip", vbit: +vm[1] } : CHIPS[ref] || null;
  const e = info ? entry(P, info.chip, pin) : null;
  const unc = !!(e && e[5]);                          // pins.js itself says this pin is not confirmed
  const name = e ? e[1] : "";

  // ---- supply and ground pins on a chip the model knows
  if (info && e && /^(p5|p12|m5|gnd)$/.test(e[3])) {
    const ty = e[3], note = info.block || null;
    if (mode === "open") return yes("The supply leg is lifted, so the chip has no power and stops working." + (note ? " " + note : ""), [{ t: "dead", part: info.part }], unc, note);
    if (ty === "gnd") {
      if (mode === "low") return yes("Nothing changes: this leg is already on ground.", [], unc);
      return yes("Ground is shorted to +5 V. That shorts the +5 V supply, so it is off for the whole console and every chip stops.", [{ t: "rail", rail: "p5" }], unc);
    }
    if (mode === "low") return yes("The " + RAIL_NAME[ty] + " supply is shorted to ground. The whole supply is shorted, so it is off for the whole console: " + RAIL_WHO[ty] + ".", [{ t: "rail", rail: ty }], unc);
    if (ty === "p5") return yes("Nothing changes: this leg is already on +5 V.", [], unc);
    return no("A " + RAIL_NAME[ty] + " leg shorted to +5 V is not worked out by the simulation yet.", { unsure: unc });
  }

  // ---- video RAM: its own legs by name (TMS4116)
  if (vm) {
    const i = info.vbit, bitSay = "RD" + (7 - i);   // i is the emulator's bit (lowest = 0); TI names the chip's data line RD0 for the top bit
    if (!e) return no(NOT_YET);
    if (name === "D") {
      if (mode === "open") return yes("Nothing reaches this chip's data input, so every write stores a 1 in " + bitSay + " of video memory.", [{ t: "vram", bit: i, what: "inOpen" }], unc);
      return yes("The data input is held " + (mode === "low" ? "low" : "high") + ", so " + bitSay + " of video memory reads as " + (mode === "low" ? "0" : "1") + " every time.", [{ t: "vram", bit: i, what: mode === "low" ? "stuck0" : "stuck1" }], unc);
    }
    if (name === "Q") {
      if (mode === "open") return yes("Nothing comes out of this chip, so " + bitSay + " of video memory reads as 1 every time.", [{ t: "vram", bit: i, what: "outOpen" }], unc);
      return yes("The data output is held " + (mode === "low" ? "low" : "high") + ", so " + bitSay + " of video memory reads as " + (mode === "low" ? "0" : "1") + " every time.", [{ t: "vram", bit: i, what: mode === "low" ? "stuck0" : "stuck1" }], unc);
    }
    if (name === "RAS*" || name === "CAS*") {
      if (mode === "low") return no("This strobe held low is not worked out by the simulation yet.", { unsure: unc });
      return yes("The chip never gets its " + (name === "RAS*" ? "row" : "column") + " strobe, so it does not work: " + bitSay + " reads as 1 and writes to it are lost.", [{ t: "vram", bit: i, what: "dead" }], unc);
    }
    if (name === "W*") {
      if (mode === "low") return no("The write line held low is not worked out by the simulation yet.", { unsure: unc });
      return yes("The chip never gets a write signal, so " + bitSay + " of video memory is never written.", [{ t: "vram", bit: i, what: "nowrite" }], unc);
    }
    if (e[3] === "addr") return no("The video chip's address order on these pins is not worked out.", { unsure: unc });
    return no(NOT_YET, { unsure: unc });
  }

  // ---- the clock chip's crystal legs
  if (ref === "U601" && (name === "XTAL1" || name === "XTAL2"))
    return yes("The crystal leg is broken, so the clock chip has nothing to count and the processor gets no clock. It stops.", [{ t: "stop", why: "clock" }], unc);

  // ---- the video chip: its crystal legs and its interrupt output (the data legs are handled below, by wire)
  if (ref === "U100" && e) {
    if (name === "XTAL1" || name === "XTAL2")
      return yes("The crystal leg is broken, so the video chip has no clock. The picture goes, and the GROMs and the sound chip lose their clock too.", [{ t: "vclock" }], unc);
    if (name === "INT*") {
      const idx = W && W.nets ? index(W) : null, net = idx ? idx["U100." + pin] : undefined;
      const to9901 = !!(net !== undefined && (W.nets[net] || []).some(m => m[0] === "U300"));
      const where = to9901 ? "the TMS9901" : "the processor's interrupt chain";
      if (mode === "low") return yes("The interrupt line is held low, so " + where + " is always asking for an interrupt.", [{ t: "vint", mode: "always" }], unc || to9901);
      return yes("The interrupt never gets to " + where + ", so the once-a-frame interrupt is lost.", [{ t: "vint", mode: "none" }], unc || to9901);
    }
  }

  // ---- the processor's own control legs, by name (the processor is the only chip these are worked out at)
  if (ref === "U600" && e) {
    if (name === "RESET*") {
      if (mode === "low") return yes("The reset leg is held low, so the processor stays in reset and does nothing.", [{ t: "stop", why: "reset" }], unc);
      return no("Only a short to ground on the reset leg is worked out so far.", { unsure: unc });
    }
    if (name === "INTREQ*") {
      if (mode === "low") return yes("The interrupt leg is held low, so the processor is always being asked for an interrupt.", [{ t: "int", mode: "always" }], unc);
      return yes("No interrupt can reach the processor, so it never hears the once-a-frame interrupt from the video chip. Watch the TV to see how far the console still gets.", [{ t: "int", mode: "none" }], unc);
    }
    if (name === "MEMEN*") {
      if (mode === "low") return no("The memory strobe held low is not worked out by the simulation yet.", { unsure: unc });
      return yes("No memory is ever switched on. Reads float high (all ones) and writes are lost.", [{ t: "nomem" }], unc);
    }
    if (name === "WE*") {
      if (mode === "low") return no("The write strobe held low is not worked out by the simulation yet.", { unsure: unc });
      return yes("The processor can never write: every write is lost.", [{ t: "nowrite" }], unc);
    }
  }

  // ---- wires worked out by their name on the processor: data, address, and the four clock inputs
  const ln = cpuNameOf(ref, pin, W, P), wir = !!(ln && ln.wiring);
  if (ln) {
    const unsure = wir || !!(ln.e && ln.e[5]);
    let m;
    if ((m = /^PHI(\d)$/.exec(ln.name))) {
      const where = ln.hop ? " (one step away through " + ln.via + ")" : "";
      return yes("This is the processor's clock wire " + ln.name + "" + where + ". With it broken the processor gets no proper clock and stops.", [{ t: "stop", why: "phi" }], unsure);
    }
    if ((m = /^D(\d+)$/.exec(ln.name))) return dataBreak(info, ref, mode, +m[1], ln.name, unsure);
    if ((m = /^A(\d+)$/.exec(ln.name))) return addrBreak(info, ref, mode, +m[1], ln.name, unsure);
  }

  if (!info || !e) return no(NOT_YET);
  return no(NOT_YET, { unsure: unc });
}

function dataBreak(info, ref, mode, n, nm, unsure) {
  const bit = 15 - n;
  if (mode === "low" || mode === "high") {
    const h = mode === "high";
    return yes("Wire " + nm + " is held " + (h ? "high" : "low") + " for every chip on it. The processor and every chip read that bit as " + (h ? "1" : "0") + " whatever is sent.", [{ t: "data", bit: bit, mode: h ? "H" : "L" }], unsure);
  }
  if (ref === "U600") return yes("The processor cannot see or drive wire " + nm + ". It reads a 1 on that bit. What it writes leaves the wire floating, which the simulation treats as a 1 (a simplification: a floating input reads high).", [{ t: "dataOpen", bit: bit, part: "cpu" }], unsure);
  if (info && /^(romh|roml|ram|vdp)$/.test(info.part)) {
    const who = info.part === "ram" ? "The RAM chip reads a 1 on that bit and anything written stores a 1 there." : info.part === "vdp" ? "The video chip sees a 1 on that bit when it is written to, and gives a 1 on that bit when it is read." : "The ROM chip gives a 1 on that bit whatever it holds.";
    return yes("This chip is cut off from wire " + nm + ", and only this chip. " + who, [{ t: "dataOpen", bit: bit, part: info.part }], unsure);
  }
  return no("The simulation does not work out this chip's side of the wire yet.", { unsure: true });
}
function addrBreak(info, ref, mode, n, nm, unsure) {
  const bit = 15 - n;
  if (mode === "low" || mode === "high") {
    const h = mode === "high";
    return yes("Address wire " + nm + " is held " + (h ? "high" : "low") + " for every chip on it, so the processor reads and writes the wrong places whenever that address bit should be " + (h ? "0" : "1") + ".", [{ t: "addr", bit: bit, mode: h ? "H" : "L" }], unsure);
  }
  if (ref === "U600") return yes("The processor cannot drive address wire " + nm + ", so it floats. The simulation treats a floating wire as a 1 (a simplification), so that address bit is always 1.", [{ t: "addr", bit: bit, mode: "H" }], unsure);
  if (info && /^(romh|roml|ram|vdp)$/.test(info.part))
    return yes("This chip is cut off from address wire " + nm + ", and only this chip. It sees that address bit as 1 whatever the processor sends.", [{ t: "addrOpen", bit: bit, part: info.part }], unsure);
  return no("The simulation does not work out this chip's side of the wire yet.", { unsure: true });
}

const BREAKS = {
  MODES: MODES,
  MODE_WORDS: MODE_WORDS,
  // What the simulation will do about one break. {modelled, text, unsure}. A break that is not worked out has modelled:false and says why in text.
  explain: function (ref, pin, mode, W, P) {
    const r = analyse({ kind: "pin", ref: ref, pin: pin, mode: mode }, W, P);
    return { modelled: r.ok, text: r.text, unsure: r.unsure };
  },
  // A list of breaks in, core faults and notes out. items has one answer per break: {ok, why, text, unsure, faults, kind, ref, pin, mode}.
  // Breaks that are not worked out (ok false) add no faults, so the page should not offer them; ok on the whole answer is false if any item is not ok.
  plan: function (list, W, P) {
    const arr = Array.isArray(list) ? list : [list];
    const items = [], faults = [], notes = [], seen = {};
    arr.forEach(b => {
      const r = analyse(b, W, P);
      items.push({ kind: (b && b.kind) || "pin", ref: b && b.ref, pin: b && b.pin, mode: b && b.mode, ok: r.ok, why: r.ok ? "" : r.why, text: r.text, unsure: r.unsure, faults: r.faults });
      if (!r.ok) return;
      r.faults.forEach(f => { const k = JSON.stringify(f); if (!seen[k]) { seen[k] = 1; faults.push(f); } });
      if (r.note && notes.indexOf(r.note) < 0) notes.push(r.note);
    });
    const bad = items.find(i => !i.ok);
    return { ok: !bad, why: bad ? bad.why : "", faults: faults, notes: notes, items: items };
  },
  // The word for a mode in a menu or a line: "Leg lifted", "Shorted to ground", "Shorted to +5 V"
  modeWord: function (mode) { return MODE_WORDS[mode] || mode; }
};

root.BREAKS = BREAKS;
if (typeof module !== "undefined") module.exports = BREAKS;
})(typeof window !== "undefined" ? window : globalThis);
