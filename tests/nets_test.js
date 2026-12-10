// Checks nets.js (the wiring list built from the KiCad schematic).
// Usage: node tests/nets_test.js [dir-with-kicad_sch-files]
//   The schematic folder is optional (default ref/TI99-Motherboard inside this folder, or env TI99_SCH_DIR).
//   With it, the test also rebuilds the list and checks every placed pin and that nets.js is up to date.
// Prints "nets test: all good" on success; lines with FAIL (and exit code 1) otherwise.
// Lines starting with NOTE are information (e.g. differences from pins.js), they never fail the test.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
global.window = global.window || {};
const NETS = require(path.join(root, 'nets.js'));
require(path.join(root, 'pins.js'));
const PINS = global.window.PINS;

let bad = 0;
const fail = m => { bad++; console.log('FAIL ' + m); };
const note = m => console.log('NOTE ' + m);
const info = m => console.log(m);

const parts = NETS.parts, nets = NETS.nets;
const whereNet = {}; // ref.pin -> net name
for (const [n, l] of Object.entries(nets)) for (const [r, p] of l) {
  const k = r + '.' + p;
  if (whereNet[k] !== undefined) fail('pin ' + k + ' is on two nets: ' + whereNet[k] + ' and ' + n);
  whereNet[k] = n;
}

/* 1. consistency of nets.js itself */
{
  const seen = new Set(Object.keys(whereNet));
  for (const [kind, list] of [['single', NETS.single], ['nc', NETS.nc]]) {
    for (const [r, p] of list) {
      const k = r + '.' + p;
      if (seen.has(k)) fail('pin ' + k + ' appears twice (also in ' + kind + ')');
      seen.add(k);
    }
  }
  for (const k of seen) {
    const ref = k.slice(0, k.lastIndexOf('.'));
    if (!parts[ref]) fail('pin ' + k + ' belongs to a ref missing from parts');
  }
  for (const [n, l] of Object.entries(nets)) if (l.length < 2) fail('net ' + n + ' has fewer than 2 pins');
  if (!/commit/.test(NETS.source) || !/CC BY-SA 3.0/.test(NETS.source)) fail('source line incomplete');
  for (const [r, p] of Object.entries(parts)) if (!p.value && !/^(W|J)/.test(r)) note('part ' + r + ' has an empty value');
  info('consistency: ' + seen.size + ' pins placed in nets/single/nc, each exactly once');
}

/* 2. rebuild from the schematic and check every placed pin + power merges + freshness */
const schDir = process.argv[2] || process.env.TI99_SCH_DIR || require('path').join(__dirname,'..','ref','TI99-Motherboard');
if (fs.existsSync(schDir)) {
  const tool = require(path.join(root, 'tools', 'kicad-netlist.js'));
  const res = tool.build(schDir);
  const placed = new Map();
  for (const p of res.pinRecs) if (!p.power) placed.set(p.ref + '.' + p.num, p);
  let missing = 0;
  const inNc = new Set(NETS.nc.map(x => x[0] + '.' + x[1])), inSingle = new Set(NETS.single.map(x => x[0] + '.' + x[1]));
  for (const k of placed.keys()) {
    const n = (whereNet[k] !== undefined) + inNc.has(k) + inSingle.has(k);
    if (n !== 1) { missing++; if (missing < 10) fail('placed pin ' + k + ' resolves to ' + n + ' places (want exactly 1)'); }
  }
  if (missing) fail(missing + ' placed pin(s) do not resolve to exactly one net/single/nc');
  const total = Object.values(nets).reduce((a, l) => a + l.length, 0) + NETS.single.length + NETS.nc.length;
  if (total !== placed.size) fail('pins in nets.js (' + total + ') differ from placed pins in the schematic (' + placed.size + ')');
  info('placed pins in schematic: ' + placed.size + ' (every one resolves to exactly one net / single / nc)');
  const merges = res.warnings.filter(w => /different power names/.test(w));
  merges.forEach(w => fail(w));
  if (!merges.length) info('power merge check: no net contains two different power names');
  // freshness: rebuilt data equals the file
  const a = JSON.stringify({ p: res.parts, n: res.nets, s: res.single, c: res.nc });
  const b = JSON.stringify({ p: NETS.parts, n: NETS.nets, s: NETS.single, c: NETS.nc });
  if (a !== b) fail('nets.js is out of date: re-run  node tools/kicad-netlist.js ' + schDir);
  else info('nets.js matches a fresh build');
  // power names seen as power symbols, for the report
  info('warnings recorded in NETS.warnings: ' + NETS.warnings.length);
} else {
  note('schematic folder not found (' + schDir + '): skipped the rebuild checks');
}
// power-name merge check that works without the schematic: aliases that join two power-looking names
for (const [k, v] of Object.entries(NETS.aliases || {})) {
  const pw = [k, ...v].filter(n => /^[+-]?\d+V$|^GND$|^VSS$|^VCC$|^VDD$|^VBB$/.test(n.replace(/^.*\//, '')));
  if (pw.length > 1) fail('net ' + k + ' carries several power names: ' + pw.join(', '));
}

/* 3. CPU sanity facts (TMS9900 data manual, same as pins.js) */
const inductor = r => /^L\d/.test(r) || /L_Small|INDUCT/i.test((parts[r] || {}).lib || '');
// returns 'direct', 'via Lxxx', or null
function reaches(ref, pin, want) {
  const n = whereNet[ref + '.' + pin];
  if (n === undefined) return null;
  if (n === want) return 'direct';
  for (const [r, p] of nets[n]) {
    if (!inductor(r)) continue;
    const other = parts[r].pins === 2 ? (p === '1' ? '2' : '1') : null;
    if (other && whereNet[r + '.' + other] === want) return 'via ' + r;
  }
  return null;
}
const cpuRef = Object.keys(parts).filter(r => parts[r].value === 'TMS9900');
if (cpuRef.length !== 1) fail('expected exactly one TMS9900, found ' + cpuRef.length);
else {
  const c = cpuRef[0];
  const facts = [['26', 'GND', 'VSS'], ['40', 'GND', 'VSS'], ['2', '+5V', 'VCC'], ['27', '+12V', 'VDD'], ['1', '-5V', 'VBB']];
  for (const [pin, want, nm] of facts) {
    const how = reaches(c, pin, want);
    if (!how) fail(c + ' pin ' + pin + ' (' + nm + ') should be on ' + want + ' but is on ' + (whereNet[c + '.' + pin] || 'no net'));
    else info(c + ' pin ' + pin + ' (' + nm + ') -> ' + want + ' (' + how + ')' + (how !== 'direct' ? '  [NOTE: not wired straight to the rail in this schematic, only through the inductor]' : ''));
  }
  if (whereNet[c + '.26'] !== whereNet[c + '.40']) fail('CPU ground pins 26 and 40 are on different nets');
  const how59 = reaches(c, '59', '+5V');
  info(c + ' pin 59 (VCC, second pin) -> +5V (' + (how59 || 'NOT on +5V: on ' + whereNet[c + '.59']) + ')');
}

/* 4. compare chips that exist in pins.js */
{
  const want = { p5: '+5V', p12: '+12V', m5: '-5V', gnd: 'GND' };
  const keyFor = v => {
    if (PINS[v]) return [v, 'exact'];
    if (PINS['SN' + v]) return ['SN' + v, 'SN prefix'];
    if (/P$/.test(v) && PINS[v.slice(0, -1)]) return [v.slice(0, -1), 'trailing P dropped'];
    for (const k of Object.keys(PINS)) {
      const t = PINS[k].title || '';
      if (new RegExp('(^|[^A-Za-z0-9])' + v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^A-Za-z0-9])').test(t)) return [k, 'named in pins.js title'];
    }
    return null;
  };
  const byValue = {};
  for (const [r, p] of Object.entries(parts)) {
    if (!/^U/.test(r)) continue;
    (byValue[p.value] = byValue[p.value] || []).push(r);
  }
  const unmatched = [];
  let mism = 0, okPins = 0, viaL = 0;
  for (const [v, refs] of Object.entries(byValue).sort()) {
    const m = keyFor(v);
    if (!m) { unmatched.push(v + ' (' + refs.join(',') + ')'); continue; }
    const [key, how] = m, chip = PINS[key];
    const counts = [...new Set(refs.map(r => parts[r].pins))];
    const cntTxt = counts.length === 1 && counts[0] === chip.pins ? 'pin count ' + chip.pins + ' agrees' : 'pin count: schematic symbol ' + counts.join('/') + ' vs pins.js ' + chip.pins;
    if (!(counts.length === 1 && counts[0] === chip.pins)) { mism++; note('MISMATCH ' + v + ' -> ' + key + ' (' + how + '): ' + cntTxt); }
    for (const r of refs) {
      const problems = [];
      for (const e of chip.list) {
        const w = want[e[3]];
        if (!w) continue;
        const k = r + '.' + e[0];
        const got = whereNet[k];
        if (got === undefined) {
          const st = NETS.single.some(x => x[0] === r && x[1] === String(e[0])) ? 'unconnected (single)' : NETS.nc.some(x => x[0] === r && x[1] === String(e[0])) ? 'marked no-connect' : 'not in any net (symbol unit not placed or pin absent)';
          problems.push('pin ' + e[0] + ' ' + e[1] + ' expected ' + w + ': ' + st);
          continue;
        }
        const how2 = reaches(r, e[0], w);
        if (how2 === 'direct') okPins++;
        else if (how2) { okPins++; viaL++; }
        else problems.push('pin ' + e[0] + ' ' + e[1] + ' expected ' + w + ' but net is ' + got);
      }
      if (problems.length) { mism++; note('MISMATCH ' + r + ' ' + v + ' (' + key + '): ' + problems.join('; ')); }
    }
    info('compared ' + v + ' -> pins.js ' + key + ' [' + how + '] on ' + refs.length + ' part(s): ' + cntTxt);
  }
  info('power/ground pins agreeing with pins.js: ' + okPins + ' (of which ' + viaL + ' reach the rail only through a series inductor); mismatch notes: ' + mism);
  if (unmatched.length) note('U-part values with no entry in pins.js (not compared): ' + unmatched.join('; '));
}

/* 5. count report */
{
  const by = {};
  for (const r of Object.keys(parts)) { const k = r.replace(/\d.*$/, ''); by[k] = (by[k] || 0) + 1; }
  const group = (names) => names.reduce((a, n) => a + (by[n] || 0), 0);
  info('parts: ' + Object.keys(parts).length + '  by prefix: ' + Object.entries(by).sort().map(([k, v]) => k + '=' + v).join(' '));
  info('  U=' + (by.U || 0) + ' R=' + (by.R || 0) + ' C=' + (by.C || 0) + ' L=' + (by.L || 0) + ' FB=' + (by.FB || 0) + ' D/CR=' + group(['D', 'CR']) + ' Q=' + (by.Q || 0) + ' J/P/CN=' + group(['J', 'P', 'CN']) + ' Y/X=' + group(['Y', 'X']) + ' other=' + Object.entries(by).filter(([k]) => !['U', 'R', 'C', 'L', 'FB', 'D', 'CR', 'Q', 'J', 'P', 'CN', 'Y', 'X'].includes(k)).map(([k, v]) => k + '=' + v).join(','));
  info('nets: ' + Object.keys(nets).length + '  single-pin: ' + NETS.single.length + '  no-connect: ' + NETS.nc.length);
  info('largest 15 nets: ' + Object.entries(nets).map(([n, l]) => [n, l.length]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 15).map(x => x[0] + '=' + x[1]).join(', '));
  info('warnings: ' + NETS.warnings.length);
  NETS.warnings.forEach(w => info('  warning: ' + w.slice(0, 300)));
}

if (bad) { console.log(bad + ' check(s) failed'); process.exit(1); }
console.log('nets test: all good');
