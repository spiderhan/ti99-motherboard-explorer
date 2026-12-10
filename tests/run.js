const fs=require('fs');global.window=global;
const mk=()=>new Proxy(function(){}, {get:(t,k)=>k==='length'?0:k===Symbol.toPrimitive?()=>'' :mk(),apply:()=>mk(),set:()=>true,construct:()=>mk()});
global.document={getElementById:()=>mk(),createElementNS:()=>mk(),createElement:()=>mk(),querySelectorAll:()=>[],createTextNode:()=>mk(),addEventListener(){}};
global.requestAnimationFrame=()=>{};global.localStorage={getItem:()=>null,setItem(){}};
global.matchMedia=()=>({matches:false});
require(__dirname+'/../pins.js');            // sets window.PINS, loaded before the page script as in index.html
global.TI99=require(__dirname+'/../core.js');
// After the page script has run, pick several parts in turn and call render() to catch runtime errors in the new code.
const extra=`;for(const id of PARTS.map(p=>p.id)){S.sel=id;render();}for(const id of ["cpu","mux","vdp","v3","x12","pwr"]){S.sel=id;render();}
S.sel="mux";S.mux="SN74LS373";render();S.mux="SN74LS244";render();S.pin=5;render();`;
try{eval(fs.readFileSync(__dirname+'/.page-script.js','utf8')+extra);console.log('ran ok')}catch(e){console.log(e.stack.split('\n').slice(0,4).join('\n'))}
