// Tries broken pins against your own ROM zip, outside the browser. Usage: node tools/rom-break-check.js <explorer folder> <path to ti99_4a.zip>. No ROMs are stored here.
global.window = globalThis;
const fs = require('fs'), d = process.argv[2], zip = process.argv[3];
require(d + '/pins.js'); require(d + '/nets.js'); require(d + '/breaks.js'); const TI99 = require(d + '/core.js');
const W = window.WIRING, P = window.PINS, B = window.BREAKS;
async function trial(label, brks, keys) {
  const ti = new TI99(); await ti.loadFiles([{ name: 'ti99_4a.zip', data: new Uint8Array(fs.readFileSync(zip)) }]);
  const plan = B.plan(brks, W, P); if (!plan.ok) { console.log('### ' + label + ': NOT MODELLED: ' + plan.why); return; }
  ti.setFaults(plan.faults); ti.powerOn(true);
  for (let f = 0; f < 240; f++) ti.run(TI99.CYCLES_PER_FRAME);
  if (keys) { ti.keys[keys] = true; for (let f = 0; f < 10; f++) ti.run(TI99.CYCLES_PER_FRAME); ti.keys[keys] = false; for (let f = 0; f < 120; f++) ti.run(TI99.CYCLES_PER_FRAME); }
  const px = new Uint32Array(320 * 240); const vid = ti.render(px);
  const cols = {}; px.forEach(c => cols[c] = (cols[c] || 0) + 1);
  console.log('### ' + label + ' | state: ' + ti.state() + ' | picture: ' + (vid ? 'yes' : 'none') + ' | colours: ' + Object.keys(cols).length + ' | tone: ' + [0,1,2].map(i=>ti.satt[i]).join(','));
  console.log(plan.items.map(i => '   says: ' + i.text).join('\n'));
  if (vid) ti.screenText().forEach((r, i) => { if (r.trim()) console.log('   ' + String(i).padStart(2) + '|' + r); });
}
(async () => {
  const T = [
    ['No breaks', []],
    ['No breaks, press 1', [], '1'],
    ['CPU D7 (pin 48) shorted to ground', [{ ref: 'U600', pin: 48, mode: 'low' }]],
    ['CPU D15 (pin 56) shorted to +5V', [{ ref: 'U600', pin: 56, mode: 'high' }]],
    ['ROM high U610 pin 9 lifted', [{ ref: 'U610', pin: 9, mode: 'open' }]],
    ['RAM U608 pin 9 lifted', [{ ref: 'U608', pin: 9, mode: 'open' }]],
    ['CPU A14 (pin 10) shorted to ground', [{ ref: 'U600', pin: 10, mode: 'low' }]],
    ['CPU A5 (pin 19) lifted', [{ ref: 'U600', pin: 19, mode: 'open' }]],
    ['CPU pin 2 +5V lifted', [{ ref: 'U600', pin: 2, mode: 'open' }]],
    ['CPU PHI1 pin 8 lifted', [{ ref: 'U600', pin: 8, mode: 'open' }]],
    ['CPU INTREQ* pin 32 lifted', [{ ref: 'U600', pin: 32, mode: 'open' }]],
    ['CPU INTREQ* pin 32 to ground', [{ ref: 'U600', pin: 32, mode: 'low' }]],
    ['Video RAM bit 3 data out lifted', [{ ref: 'v3', pin: 14, mode: 'open' }]],
    ['Video RAM bit 0 data in to +5V', [{ ref: 'v0', pin: 2, mode: 'high' }]],
    ['GROM 0 pin 1', [{ ref: 'U500', pin: 1, mode: 'open' }]],
  ];
  for (const t of T) await trial(t[0], t[1], t[2]);
})();
