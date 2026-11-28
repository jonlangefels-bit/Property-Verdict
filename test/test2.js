const {analyze}=require('./engine.js');
const RT=require('./rt.json'), inp=require('./inputs.json'), xl=require('./excel_'+process.argv[2]+'.json');
const condMap={Light:1,Medium:2,Heavy:3,Gut:4};
let bad=0, n=0; const keys=[['bestcf','cf'],['cash','cash'],['maxoffer','maxOffer'],['dscr','dscr']];
inp.forEach((r,j)=>{
  const t=String(r.type||''); const multi=/Multi/i.test(t);
  const x={price:+r.price,beds:+r.beds,baths:+r.baths||0,sqft:+r.sqft||0,year:+r.year||0,hoa:+r.hoa||0,zip:r.zip,
    units: +r.unitsOv>0?+r.unitsOv:(multi?2:1), type:/Town/i.test(t)?'town':/Condo/i.test(t)?'condo':'house',
    rent:+r.rentOv||0, compRent:+r.compRent||0, rehab:+r.rehabOv||0, cond:condMap[r.cond]||0, arv:+r.arv||0,
    distressed: !!r.dealType && r.dealType!=='Regular', millage:30.13, ...(process.argv[2]==='inv'?{mode:'investor',phase:'rented'}:{mode:'owner',phase:'living',room:true})};
  const o=analyze(x,RT,{loans:[0,3,4,7,9],checkIncome:true,includeCash:true});
  const e=xl[j]; n++;
  const diffs=[];
  if(o.verdict!==e.verdict) diffs.push(`verdict ${o.verdict} vs ${e.verdict}`);
  if((o.best?o.best.name:'')!==(e.bestloan||'')) diffs.push(`loan ${o.best&&o.best.name} vs ${e.bestloan}`);
  for(const [ek,ok] of keys){ const a=o.best?o.best[ok]:0, b=+e[ek]; if(Math.abs(a-b)>Math.max(0.5,Math.abs(b)*1e-6)) diffs.push(`${ek} ${a.toFixed(2)} vs ${b.toFixed(2)}`);}
  for(const [ek,ok] of [['gross','gross'],['run','running'],['ti','taxIns'],['rehab','rehab'],['arv','arv'],['cond','cond']]){const a=o[ok],b=+e[ek]; if(Math.abs(a-b)>0.5) diffs.push(`${ek} ${a.toFixed(2)} vs ${b}`);}
  if(diffs.length){bad++; if(bad<8) console.log(e.addr, r.zip, diffs.join('; '));}
});
console.log(`${n-bad}/${n} listings match exactly`);
