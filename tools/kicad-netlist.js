#!/usr/bin/env node
/* kicad-netlist.js - build nets.js (a pin-to-pin wiring list) from KiCad 6-9 .kicad_sch files.
   Usage:  node tools/kicad-netlist.js <dir-with-kicad_sch-files> [out-file] [commit-hash]
   Node 22, no dependencies. Root sheet is Console.kicad_sch (or the only sheet that is not a child).

   What it does (the real KiCad rules, as far as this schematic needs them):
   - parses the S-expressions; follows (sheet) blocks to the sub-sheets
   - pin position = symbol (at x y angle), (mirror x|y), unit, plus the pin (at) in lib_symbols
   - wire ends that coincide join; a pin or label landing ANYWHERE on a wire joins it;
     a wire end landing mid-wire only joins if there is a junction (otherwise it is listed in warnings)
   - global labels and power symbols are global names; local labels are per sheet;
     hierarchical labels / sheet pins join parent and child (none in this schematic, but handled)
   - buses and bus entries are NOT connectivity here (no named/vector buses exist); counted in warnings
   Nothing is patched by hand: oddities go to NETS.warnings. */
'use strict';
const fs = require('fs');
const path = require('path');
const cp = require('child_process');

/* ---------- S-expression parser ---------- */
function parseSexpr(text) {
  const re = /\(|\)|"((?:[^"\\]|\\.)*)"|[^\s()"]+/g;
  const root = [];
  const stack = [root];
  let m;
  while ((m = re.exec(text)) !== null) {
    const t = m[0];
    if (t === '(') {
      const n = [];
      stack[stack.length - 1].push(n);
      stack.push(n);
    } else if (t === ')') {
      if (stack.length < 2) throw new Error('unbalanced )');
      stack.pop();
    } else if (t[0] === '"') {
      stack[stack.length - 1].push(m[1].replace(/\\(.)/g, (_, c) => (c === 'n' ? '\n' : c)));
    } else {
      stack[stack.length - 1].push(t);
    }
  }
  if (stack.length !== 1) throw new Error('unbalanced (');
  return root[0];
}
const kids = (n, name) => n.filter(c => Array.isArray(c) && c[0] === name);
const kid = (n, name) => n.find(c => Array.isArray(c) && c[0] === name);
const kv = (n, name) => { const k = kid(n, name); return k ? k[1] : undefined; };
const num = s => Number(s);
const isHidden = n => n.includes('hide') || kids(n, 'hide').some(h => h[1] === 'yes');
function props(n) {
  const o = {};
  for (const p of kids(n, 'property')) o[p[1]] = p[2];
  return o;
}
const K = v => Math.round(v * 100); // 0.01 mm integer keys

/* ---------- library symbols ---------- */
function buildLib(libNode) {
  const lib = new Map();
  for (const s of kids(libNode, 'symbol')) lib.set(s[1], s);
  const cache = new Map();
  function resolve(id) {
    if (cache.has(id)) return cache.get(id);
    const s = lib.get(id);
    if (!s) return null;
    const short = id.includes(':') ? id.slice(id.indexOf(':') + 1) : id;
    const pins = []; // {num,name,type,hidden,x,y,unit,style}
    const ext = kv(s, 'extends');
    let parent = null;
    if (ext) {
      const pid = id.includes(':') ? id.slice(0, id.indexOf(':') + 1) + ext : ext;
      parent = resolve(pid) || resolve(ext);
      if (parent) for (const p of parent.pins) pins.push(p);
    }
    for (const sub of kids(s, 'symbol')) {
      const m = /_(\d+)_(\d+)$/.exec(sub[1]);
      const unit = m ? +m[1] : 0, style = m ? +m[2] : 0;
      for (const p of kids(sub, 'pin')) {
        const at = kid(p, 'at');
        pins.push({
          num: String(kv(p, 'number')), name: String(kv(p, 'name')), type: p[1],
          hidden: isHidden(p), x: num(at[1]), y: num(at[2]), unit, style
        });
      }
    }
    // top-level pins (very old format, not expected)
    for (const p of kids(s, 'pin')) {
      const at = kid(p, 'at');
      pins.push({ num: String(kv(p, 'number')), name: String(kv(p, 'name')), type: p[1], hidden: isHidden(p), x: num(at[1]), y: num(at[2]), unit: 0, style: 0 });
    }
    const out = { id, short, pins, props: props(s), isPower: !!kid(s, 'power'), parent: parent && parent.id };
    cache.set(id, out);
    return out;
  }
  return { resolve, has: id => lib.has(id) };
}

/* ---------- symbol pin position ---------- */
/* Library Y is up, schematic Y is down. Rotate counter-clockwise by the (at) angle in the library's
   y-up frame, THEN apply (mirror x) = flip y / (mirror y) = flip x, then flip Y into the sheet.
   Checked against the real data: 4 variants (mirror-then-rotate / rotate-then-mirror x ccw/cw) leave
   23 / 0 / 35 / 58 unconnected component pins; only rotate-then-mirror with ccw leaves 0. */
function pinPos(sym, p, variant) {
  let x = p.x, y = p.y;
  const v = variant || {};
  const mirrorFirst = v.mirrorFirst === true; // verified on real data: rotate FIRST, then mirror
  const sgn = v.rot === 'cw' ? -1 : 1;
  const doMirror = () => { if (sym.mirror === 'x') y = -y; if (sym.mirror === 'y') x = -x; };
  const doRot = () => {
    const a = (sym.angle * sgn) * Math.PI / 180;
    const c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a)); // angles are multiples of 90
    const nx = x * c - y * s, ny = x * s + y * c;
    x = nx; y = ny;
  };
  if (mirrorFirst) { doMirror(); doRot(); } else { doRot(); doMirror(); }
  return [K(sym.x + x), K(sym.y - y)];
}

/* ---------- union-find ---------- */
class UF {
  constructor() { this.p = []; this.map = new Map(); }
  id(key) {
    let i = this.map.get(key);
    if (i === undefined) { i = this.p.length; this.p.push(i); this.map.set(key, i); }
    return i;
  }
  find(i) { while (this.p[i] !== i) { this.p[i] = this.p[this.p[i]]; i = this.p[i]; } return i; }
  union(a, b) { a = this.find(this.id(a)); b = this.find(this.id(b)); if (a !== b) this.p[b] = a; }
}

/* ---------- geometry ---------- */
function onSegment(w, px, py) { // exact on integer 0.01mm grid, including ends
  const cross = (w.x2 - w.x1) * (py - w.y1) - (w.y2 - w.y1) * (px - w.x1);
  if (cross !== 0) return false;
  return px >= Math.min(w.x1, w.x2) && px <= Math.max(w.x1, w.x2) && py >= Math.min(w.y1, w.y2) && py <= Math.max(w.y1, w.y2);
}

/* ---------- natural sort helpers ---------- */
const nat = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true });
const pinCmp = (a, b) => nat(a[0], b[0]) || nat(a[1], b[1]);

/* ---------- main build ---------- */
function build(dir, opts) {
  opts = opts || {};
  const variant = opts.variant;
  const warnings = [];
  const warn = s => { if (!warnings.includes(s)) warnings.push(s); };
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.kicad_sch')).sort();
  const docs = {};
  for (const f of files) docs[f] = parseSexpr(fs.readFileSync(path.join(dir, f), 'utf8'));
  let rootFile = files.includes('Console.kicad_sch') ? 'Console.kicad_sch' : null;
  if (!rootFile) {
    const children = new Set();
    for (const f of files) for (const s of kids(docs[f], 'sheet')) children.add(props(s).Sheetfile);
    rootFile = files.find(f => !children.has(f));
  }

  const uf = new UF();
  const ptKey = (sp, x, y) => sp + '|' + x + ',' + y;
  const parts = {};      // ref -> {value, sheet, pins, ...}
  const partUnits = {};  // ref -> Set of "unit"
  const partLibPins = {};
  const pinRecs = [];    // {ref,num,name,sp,key,type,hidden,unit}
  const seenRefUnit = new Map();
  const names = new Map(); // uf node key -> not used; names collected per group later
  const nameNodes = [];  // {node, name, kind, sheetName}
  const ncNodes = [];    // {key, sheetName, x,y}
  const stats = { sheets: 0, wires: 0, junctions: 0, labels: 0, glabels: 0, hlabels: 0, buses: 0, busEntries: 0, powerSyms: 0, symbols: 0, flags: 0 };
  const sheetInfo = [];
  const instRefDiffs = [];
  const hiddenPower = [];
  const tIssues = [];

  function processSheet(file, sp, sheetName, parentSp, sheetPinsFromParent) {
    stats.sheets++;
    const doc = docs[file];
    if (!doc) { warn('Sheet file not found: ' + file); return; }
    sheetInfo.push({ file, sp, sheetName });
    const lib = buildLib(kid(doc, 'lib_symbols') || []);

    // wires
    const wires = [];
    for (const w of kids(doc, 'wire')) {
      const pts = kid(w, 'pts');
      const a = kids(pts, 'xy');
      const x1 = K(num(a[0][1])), y1 = K(num(a[0][2])), x2 = K(num(a[1][1])), y2 = K(num(a[1][2]));
      wires.push({ x1, y1, x2, y2 });
      uf.union(ptKey(sp, x1, y1), ptKey(sp, x2, y2));
    }
    stats.wires += wires.length;
    const wireEndKeys = new Set();
    for (const w of wires) { wireEndKeys.add(w.x1 + ',' + w.y1); wireEndKeys.add(w.x2 + ',' + w.y2); }
    // buses (not connectivity)
    stats.buses += kids(doc, 'bus').length;
    const entries = kids(doc, 'bus_entry');
    stats.busEntries += entries.length;
    // junctions
    const juncSet = new Set();
    for (const j of kids(doc, 'junction')) {
      const at = kid(j, 'at');
      const x = K(num(at[1])), y = K(num(at[2]));
      juncSet.add(x + ',' + y);
      stats.junctions++;
      uf.union(ptKey(sp, x, y), ptKey(sp, x, y)); // ensure node
      for (const w of wires) if (onSegment(w, x, y)) uf.union(ptKey(sp, x, y), ptKey(sp, w.x1, w.y1));
    }
    // wire end landing mid-wire without a junction: ambiguous, do NOT join, but report
    {
      let n = 0; const ex = [];
      for (const w of wires) {
        for (const [x, y] of [[w.x1, w.y1], [w.x2, w.y2]]) {
          if (juncSet.has(x + ',' + y)) continue;
          for (const o of wires) {
            if (o === w) continue;
            if ((x === o.x1 && y === o.y1) || (x === o.x2 && y === o.y2)) continue;
            if (onSegment(o, x, y)) {
              // connected anyway if it is an endpoint of a third wire at that point that also touches -- keep simple: report
              n++; if (ex.length < 3) ex.push((x / 100) + ',' + (y / 100));
              break;
            }
          }
        }
      }
      if (n) warn(`Sheet ${sheetName}: ${n} wire end(s) land mid-wire with no junction (NOT joined by this parser; KiCad may differ). e.g. at ${ex.join(' ; ')}`);
    }
    // helper: attach a point to any wire it lies on
    const attach = (x, y) => {
      const k = ptKey(sp, x, y);
      uf.id(k);
      for (const w of wires) if (onSegment(w, x, y)) uf.union(k, ptKey(sp, w.x1, w.y1));
      return k;
    };
    // bus entry sanity: wire ends at both ends of an entry would be a pass-through
    {
      let both = 0;
      for (const e of entries) {
        const at = kid(e, 'at'), sz = kid(e, 'size');
        const x = K(num(at[1])), y = K(num(at[2])), x2 = K(num(at[1]) + num(sz[1])), y2 = K(num(at[2]) + num(sz[2]));
        if (wires.some(w => onSegment(w, x, y)) && wires.some(w => onSegment(w, x2, y2))) both++;
      }
      if (both) warn(`Sheet ${sheetName}: ${both} bus entr(ies) have wires touching both ends (possible pass-through not joined)`);
    }
    // labels
    for (const [tag, kind] of [['label', 'local'], ['global_label', 'global'], ['hierarchical_label', 'hier']]) {
      for (const l of kids(doc, tag)) {
        const at = kid(l, 'at');
        const x = K(num(at[1])), y = K(num(at[2]));
        const k = attach(x, y);
        const name = l[1];
        let nodeKey;
        if (kind === 'global') nodeKey = 'g:' + name;
        else if (kind === 'local') nodeKey = 'l:' + sp + ':' + name;
        else nodeKey = 'h:' + sp + ':' + name;
        uf.union(k, nodeKey);
        nameNodes.push({ node: nodeKey, name, kind, sheetName });
        if (kind === 'global') stats.glabels++; else if (kind === 'local') stats.labels++; else stats.hlabels++;
        if (/[\[\{]\d*\.\.\d*[\]\}]/.test(name)) warn(`Sheet ${sheetName}: bus-style label "${name}" not expanded`);
      }
    }
    // sheet pins (children) of sub-sheets
    const childSheets = [];
    for (const s of kids(doc, 'sheet')) {
      const pr = props(s);
      const uuid = kv(s, 'uuid');
      const childSp = sp + '/' + uuid;
      for (const p of kids(s, 'pin')) {
        const at = kid(p, 'at');
        const x = K(num(at[1])), y = K(num(at[2]));
        const k = attach(x, y);
        uf.union(k, 'h:' + sp + ':' + 'PIN:' + p[1]); // parent side
        uf.union('h:' + sp + ':PIN:' + p[1], 'h:' + childSp + ':' + p[1]); // join to child's hierarchical label
        stats.hlabels += 0;
      }
      childSheets.push({ file: pr.Sheetfile, sp: childSp, name: pr.Sheetname });
    }
    // no-connect markers
    for (const n of kids(doc, 'no_connect')) {
      const at = kid(n, 'at');
      const x = K(num(at[1])), y = K(num(at[2]));
      ncNodes.push({ key: ptKey(sp, x, y), sheetName, x, y });
      uf.id(ptKey(sp, x, y));
    }
    // symbols
    for (const s of kids(doc, 'symbol')) {
      if (s.some(c => Array.isArray(c) && c[0] === 'lib_id') === false) continue;
      const libId = kv(s, 'lib_id');
      const at = kid(s, 'at');
      const pr = props(s);
      let unit = kv(s, 'unit'); unit = unit === undefined ? 1 : +unit;
      let style = kv(s, 'convert') !== undefined ? +kv(s, 'convert') : (kv(s, 'body_style') !== undefined ? +kv(s, 'body_style') : 1);
      const mir = kid(s, 'mirror');
      const sym = { x: num(at[1]), y: num(at[2]), angle: ((num(at[3] || 0) % 360) + 360) % 360, mirror: mir ? mir[1] : null };
      // reference from the (instances) block for this sheet path
      let ref = pr.Reference;
      const inst = kid(s, 'instances');
      let instRef = null, instUnit = null;
      if (inst) {
        const cands = [];
        for (const pj of kids(inst, 'project')) for (const pa of kids(pj, 'path')) cands.push(pa);
        const hit = cands.find(pa => pa[1] === sp) || (cands.length === 1 ? cands[0] : null);
        if (hit) { instRef = kv(hit, 'reference'); instUnit = kv(hit, 'unit'); }
        else if (cands.length) warn(`Symbol ${pr.Reference} on ${sheetName}: no instance path matches ${sp}`);
      }
      if (instRef && instRef !== ref) instRefDiffs.push(`${sheetName}: property ${ref} vs instance ${instRef}`);
      if (instRef) ref = instRef;
      if (instUnit !== null && instUnit !== undefined && +instUnit !== unit) { unit = +instUnit; }
      stats.symbols++;
      const lsym = lib.resolve(libId);
      if (!lsym) { warn(`Symbol ${ref} on ${sheetName}: lib symbol ${libId} not found`); continue; }

      const isPowerSym = ref.startsWith('#');
      if (isPowerSym) {
        if (/^#FLG/.test(ref) || pr.Value === 'PWR_FLAG') { stats.flags++; continue; }
        stats.powerSyms++;
        const name = pr.Value;
        for (const p of lsym.pins) {
          if (!(p.unit === 0 || p.unit === unit)) continue;
          if (!(p.style === 0 || p.style === style)) continue;
          const [x, y] = pinPos(sym, p, variant);
          const k = attach(x, y);
          uf.union(k, 'g:' + name);
          nameNodes.push({ node: 'g:' + name, name, kind: 'power', sheetName });
          pinRecs.push({ power: true, ref, num: p.num, sp, key: k, x, y, sheetName });
        }
        continue;
      }

      // real component
      const part = parts[ref] || (parts[ref] = { value: pr.Value || '', sheet: sheetName, pins: 0 });
      if (parts[ref].value !== (pr.Value || '')) warn(`Ref ${ref}: values differ between units/instances ("${parts[ref].value}" vs "${pr.Value}")`);
      if (parts[ref].sheet !== sheetName) { (part.sheets = part.sheets || [parts[ref].sheet]); if (!part.sheets.includes(sheetName)) part.sheets.push(sheetName); }
      if (kv(s, 'dnp') === 'yes') part.dnp = true;
      const allNums = new Set(lsym.pins.map(p => p.num));
      part.pins = Math.max(part.pins, allNums.size);
      part.lib = libId;
      const ruKey = ref + '#' + unit;
      if (seenRefUnit.has(ruKey)) warn(`Reference ${ref} unit ${unit} placed twice (${seenRefUnit.get(ruKey)} and ${sheetName})`);
      else seenRefUnit.set(ruKey, sheetName);
      (partUnits[ref] = partUnits[ref] || new Set()).add(unit);
      for (const p of lsym.pins) {
        if (!(p.unit === 0 || p.unit === unit)) continue;
        if (!(p.style === 0 || p.style === style)) continue;
        const [x, y] = pinPos(sym, p, variant);
        const k = attach(x, y);
        pinRecs.push({ ref, num: p.num, name: p.name, sp, key: k, x, y, type: p.type, hidden: p.hidden, unit, sheetName });
        if (p.hidden && p.type === 'power_in') hiddenPower.push(`${ref} pin ${p.num} (${p.name})`);
      }
    }
    for (const c of childSheets) processSheet(c.file, c.sp, c.name, sp);
  }

  // root
  const rootDoc = docs[rootFile];
  const rootUuid = kv(rootDoc, 'uuid');
  processSheet(rootFile, '/' + rootUuid, path.basename(rootFile, '.kicad_sch'), null);

  // files never reached
  const reached = new Set(sheetInfo.map(s => s.file));
  for (const f of files) if (!reached.has(f)) warn(`Sheet file ${f} is not instantiated from the root`);
  if (instRefDiffs.length) warn(`Instance reference differs from property on ${instRefDiffs.length} symbol(s): ${instRefDiffs.slice(0, 5).join('; ')}`);
  if (hiddenPower.length) warn(`Hidden power_in pins exist (KiCad would join them by pin name; NOT applied here): ${hiddenPower.slice(0, 10).join(', ')}`);

  // ---- group pins by net ----
  const groups = new Map(); // root -> {pins:[], names:[], ncs:[]}
  const gget = r => { let g = groups.get(r); if (!g) { g = { pins: [], names: [], ncs: [], powerPins: 0 }; groups.set(r, g); } return g; };
  const pinRoot = new Map(); // ref.pin -> root (same pin number in several units: listed once)
  const dupSame = new Set();
  for (const p of pinRecs) {
    const r = uf.find(uf.id(p.key));
    const g = gget(r);
    if (p.power) { g.powerPins++; continue; }
    const k = p.ref + '.' + p.num;
    if (pinRoot.has(k)) {
      if (pinRoot.get(k) !== r) warn(`Pin ${k} appears in two units and the two copies sit on DIFFERENT nets (second copy ignored)`);
      else dupSame.add(p.ref);
      continue;
    }
    pinRoot.set(k, r);
    g.pins.push(p);
  }
  if (dupSame.size) warn(`Parts whose shared pins (e.g. op-amp power pins) appear in several units, all on the same net, listed once: ${[...dupSame].sort(nat).join(', ')}`);
  for (const n of nameNodes) gget(uf.find(uf.id(n.node))).names.push(n);
  for (const n of ncNodes) gget(uf.find(uf.id(n.key))).ncs.push(n);

  const nets = {}, single = [], nc = [], aliases = {}, singleLabelled = [], orphanLabels = [];
  const netOfPin = {}; // ref.pin -> {where:'net'|'single'|'nc', name}
  const usedNames = new Set();
  const powerNames = new Set();
  for (const g of groups.values()) for (const n of g.names) if (n.kind === 'power') powerNames.add(n.name);

  const groupsArr = [...groups.values()];
  // deterministic order
  groupsArr.sort((a, b) => {
    const ka = a.pins.map(p => p.ref + '.' + p.num).sort(nat)[0] || '~' + (a.names[0] && a.names[0].name);
    const kb = b.pins.map(p => p.ref + '.' + p.num).sort(nat)[0] || '~' + (b.names[0] && b.names[0].name);
    return nat(ka, kb);
  });

  for (const g of groupsArr) {
    // duplicate pin check (same ref+pin twice on one net is a parser/schematic issue)
    const pinList = g.pins.map(p => [p.ref, p.num, p.name]).sort(pinCmp);
    // naming
    const pw = [...new Set(g.names.filter(n => n.kind === 'power').map(n => n.name))].sort(nat);
    const gl = [...new Set(g.names.filter(n => n.kind === 'global').map(n => n.name))].sort(nat);
    const hl = [...new Set(g.names.filter(n => n.kind === 'hier').map(n => n.name))].sort(nat);
    const ll = [...new Set(g.names.filter(n => n.kind === 'local').map(n => n.sheetName + '/' + n.name))].sort(nat);
    if (pw.length > 1) warn(`Net merges different power names: ${pw.join(' + ')} (parser bug or schematic short); pins: ${pinList.slice(0, 4).map(p => p[0] + '.' + p[1]).join(',')}...`);
    let name = (pw[0]) || gl[0] || hl[0] || ll[0] || null;
    const all = [...pw, ...gl, ...hl, ...ll];
    if (name && all.length > 1) {
      aliases[name] = all.filter(x => x !== name);
    }
    if (g.ncs.length) {
      if (pinList.length === 1) {
        nc.push(pinList[0]);
        netOfPin[pinList[0][0] + '.' + pinList[0][1]] = { where: 'nc' };
        continue;
      }
      if (pinList.length > 1) warn(`No-connect flag on a net with ${pinList.length} pins (kept as a net): ${pinList.slice(0, 4).map(p => p[0] + '.' + p[1]).join(',')}`);
      else if (g.ncs.length && !pinList.length) warn(`No-connect flag at ${g.ncs[0].sheetName} (${g.ncs[0].x / 100},${g.ncs[0].y / 100}) touches no component pin`);
    }
    if (pinList.length === 0) {
      if (name && !powerNames.has(name)) orphanLabels.push(name);
      continue;
    }
    if (pinList.length === 1) {
      single.push(pinList[0]);
      if (name) singleLabelled.push([pinList[0][0], pinList[0][1], pinList[0][2], name]);
      netOfPin[pinList[0][0] + '.' + pinList[0][1]] = { where: 'single', name };
      continue;
    }
    if (!name) name = 'N$' + pinList[0][0] + '.' + pinList[0][1];
    let uniq = name, i = 2;
    while (usedNames.has(uniq)) uniq = name + '#' + i++;
    if (uniq !== name) warn(`Net name "${name}" used by more than one separate net; renamed ${uniq}`);
    usedNames.add(uniq);
    nets[uniq] = pinList;
    for (const p of pinList) netOfPin[p[0] + '.' + p[1]] = { where: 'net', name: uniq };
  }

  // units never placed (e.g. 74xx power unit): list
  const unplaced = [];
  for (const ref of Object.keys(parts)) {
    // count pins not seen
    const placedPins = new Set(pinRecs.filter(p => p.ref === ref).map(p => p.num));
    if (placedPins.size < parts[ref].pins) unplaced.push(`${ref} ${parts[ref].value} (${placedPins.size}/${parts[ref].pins} pins placed)`);
  }
  if (unplaced.length) warn(`${unplaced.length} part(s) have pins in unplaced symbol units (these pins are in no net at all, e.g. 74xx VCC/GND units): ${unplaced.join('; ')}`);
  if (stats.buses) warn(`Video sheet(s) draw ${stats.buses} bus segment(s) and ${stats.busEntries} bus entr(ies) but no named or vector bus labels exist; buses were not treated as connectivity.`);
  if (orphanLabels.length) warn(`${orphanLabels.length} label name(s) touch no component pin: ${[...new Set(orphanLabels)].slice(0, 12).join(', ')}${orphanLabels.length > 12 ? ' ...' : ''}`);
  if (singleLabelled.length) warn(`${singleLabelled.length} labelled net(s) reach only one component pin (label used once?): ${singleLabelled.slice(0, 12).map(x => x[0] + '.' + x[1] + '=' + x[3]).join(', ')}${singleLabelled.length > 12 ? ' ...' : ''}`);

  single.sort(pinCmp);
  nc.sort(pinCmp);
  // order parts by ref
  const sortedParts = {};
  for (const r of Object.keys(parts).sort(nat)) sortedParts[r] = parts[r];

  return { parts: sortedParts, nets, single, nc, singleLabelled, aliases, warnings, stats, pinRecs, netOfPin, sheetInfo, rootFile, files };
}

/* ---------- output ---------- */
function gitCommit(dir) {
  try { return cp.execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (e) { return 'unknown'; }
}
function render(res, commit) {
  const L = [];
  L.push('/* Wiring list (netlist) for the TI-99/4A Motherboard Explorer.');
  L.push('   GENERATED by tools/kicad-netlist.js - do not edit by hand. Only connectivity, values and references are kept.');
  L.push('   Every net is UNCONFIRMED: the author of the source schematic warns it contains errors. */');
  L.push('(function () {');
  L.push('var NETS = {');
  const src = `Rob Krenicki KiCad redraw, github.com/rkrenicki/TI99-Motherboard, commit ${commit}, CC BY-SA 3.0 (based on HackMac). Author warns of errors: treat every net as unconfirmed.`;
  L.push('source: ' + JSON.stringify(src) + ',');
  L.push('parts: {');
  const pk = Object.keys(res.parts);
  pk.forEach((r, i) => L.push(JSON.stringify(r) + ': ' + JSON.stringify(res.parts[r]) + (i < pk.length - 1 ? ',' : '')));
  L.push('},');
  L.push('nets: {');
  const nk = Object.keys(res.nets);
  nk.forEach((n, i) => L.push(JSON.stringify(n) + ': ' + JSON.stringify(res.nets[n]) + (i < nk.length - 1 ? ',' : '')));
  L.push('},');
  L.push('single: ' + JSON.stringify(res.single) + ',');
  L.push('singleLabelled: ' + JSON.stringify(res.singleLabelled) + ',');
  L.push('nc: ' + JSON.stringify(res.nc) + ',');
  L.push('aliases: ' + JSON.stringify(res.aliases) + ',');
  L.push('warnings: ' + JSON.stringify(res.warnings, null, 1));
  L.push('};');
  L.push("if (typeof window !== 'undefined') window.WIRING = NETS;");
  L.push("if (typeof module !== 'undefined' && module.exports) module.exports = NETS;");
  L.push('})();');
  return L.join('\n') + '\n';
}

module.exports = { parseSexpr, build, render, pinPos };

if (require.main === module) {
  const dir = process.argv[2];
  if (!dir) { console.error('usage: node tools/kicad-netlist.js <dir> [out-file] [commit]'); process.exit(2); }
  const out = process.argv[3] || path.join(__dirname, '..', 'nets.js');
  const commit = process.argv[4] || gitCommit(dir);
  const res = build(dir);
  fs.writeFileSync(out, render(res, commit));
  console.log(`wrote ${out}: ${Object.keys(res.parts).length} parts, ${Object.keys(res.nets).length} nets, ${res.single.length} single, ${res.nc.length} nc, ${res.warnings.length} warnings`);
}
