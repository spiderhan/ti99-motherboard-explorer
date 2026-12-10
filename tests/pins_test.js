const PINS=require(__dirname+'/../pins.js');
const TYPES=["p5","p12","m5","gnd","clock","addr","data","ctrl","io","nc","sup"];
const EXPECT={TMS9900:64,TIM9904:20,TMS4732:24,MCM6810:24,SN74LS245:20,SN74LS373:20,SN74LS244:20,SN74LS138:16,TMS9929A:40,TMS4116:16,TMS9901:40,GROM:16,SN94624:16,SN74LS00:14,SN74LS04:14,SN74LS32:14,SN74LS03:14,SN74LS74:14,SN74LS194:16,SN74LS156:16,SN74LS367:16,RC4558:8,TIL119:6};
let bad=0;const fail=m=>{bad++;console.log("FAIL",m);};
for(const k of Object.keys(EXPECT)){
  const c=PINS[k];if(!c){fail("missing chip "+k);continue;}
  if(c.pins!==EXPECT[k])fail(k+" pins field "+c.pins);
  if(c.list.length!==c.pins)fail(k+" has "+c.list.length+" entries");
  let unc=[],long=[];
  c.list.forEach((e,i)=>{
    if(e[0]!==i+1)fail(k+" entry "+i+" numbered "+e[0]);
    if(TYPES.indexOf(e[3])<0)fail(k+" pin "+e[0]+" bad type "+e[3]);
    if(typeof e[1]!=="string"||!e[1])fail(k+" pin "+e[0]+" no name");
    if(typeof e[2]!=="string"||!e[2])fail(k+" pin "+e[0]+" no text");
    if(e[2].length>90)long.push(e[0]);
    if(e[4]!==undefined&&typeof e[4]!=="string")fail(k+" pin "+e[0]+" note not string");
    if(e.length>6)fail(k+" pin "+e[0]+" too many fields");
    if(e[5]!==undefined&&e[5]!==true)fail(k+" pin "+e[0]+" 6th element must be true");
    if(e[5])unc.push(e[0]);
  });
  if(!c.title||!c.source)fail(k+" missing title/source");
  console.log(k.padEnd(10),"pins="+String(c.pins).padStart(2),"unconfirmed="+(unc.length?unc.join(","):"none"),long.length?"(desc>90 chars at "+long.join(",")+")":"");
}
// new small chips: power pins where the datasheets put them
{const at=(k,n,nm,ty)=>{const e=PINS[k].list[n-1];if(e[1]!==nm||e[3]!==ty)fail(k+" pin "+n+" should be "+nm+"/"+ty+" got "+e[1]+"/"+e[3]);};
 ["SN74LS00","SN74LS04","SN74LS32","SN74LS03","SN74LS74"].forEach(k=>{at(k,7,"GND","gnd");at(k,14,"VCC","p5");});
 ["SN74LS194","SN74LS156","SN74LS367"].forEach(k=>{at(k,8,"GND","gnd");at(k,16,"VCC","p5");});
 at("RC4558",8,"VCC+","sup");at("RC4558",4,"VCC-","sup");
 const unc=k=>PINS[k].list.filter(e=>e[5]).map(e=>e[0]).join();
 if(unc("TIL119")!=="3,4,5,6")fail("TIL119 unconfirmed pins "+unc("TIL119"));
 ["SN74LS00","SN74LS04","SN74LS32","SN74LS03","SN74LS74","SN74LS194","SN74LS156","SN74LS367","RC4558"].forEach(k=>{if(unc(k))fail(k+" has unconfirmed pins "+unc(k));});}
// the brief's known facts
const T=PINS.TMS9900.list,get=(k,n)=>PINS[k].list[n-1];
const eq=(a,b,m)=>{if(a!==b)fail(m+": got "+a+" want "+b);};
eq(T[0][3],"m5","cpu pin1");eq(T[1][3],"p5","cpu pin2");eq(T[58][3],"p5","cpu pin59");eq(T[26][3],"p12","cpu pin27");
[8,9,25,28].forEach(n=>eq(T[n-1][3],"clock","cpu clock pin "+n));
for(let n=10;n<=24;n++)eq(T[n-1][3],"addr","cpu addr pin "+n);
for(let n=41;n<=56;n++)eq(T[n-1][3],"data","cpu data pin "+n);
eq(get("SN94624",7)[1],"AUDIO OUT","snd pin7");eq(get("SN94624",14)[1],"CLOCK","snd pin14");
eq(get("TMS9929A",39)[3],"clock","vdp 39");eq(get("TMS9929A",40)[3],"clock","vdp 40");eq(get("TMS9929A",36)[1],"Y","vdp 36 (9929A)");
["PHI1","PHI2","PHI3","PHI4"].forEach((nm,i)=>{eq(get("TIM9904",[12,11,8,9][i])[1],nm,"tim phase "+nm);eq(get("TIM9904",[14,15,7,6][i])[1],nm+"*","tim copy "+nm);});

// SAMS settles the TMS9901 cassette input at pin 30
{const l=PINS.TMS9901.list;
 if(!/SAMS/.test(l[29][4])||!/pin 30/.test(l[29][4]))fail("TMS9901 pin 30 note should say SAMS supports pin 30");
 if(!/SAMS/.test(l[28][4])||!/pin 30/.test(l[28][4]))fail("TMS9901 pin 29 note should say SAMS supports pin 30");
 if(!/SAMS/.test(PINS.TMS9901.note))fail("TMS9901 chip note should mention SAMS");}
console.log(bad?bad+" PROBLEM(S)":"data test: all good");
process.exit(bad?1:0);
