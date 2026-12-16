import fs from 'node:fs';
const M='/tmp/claude-0/s/159947114261/scratchpad/r10/m/';
const L=(f)=>JSON.parse(fs.readFileSync(M+f));
function wilson(k,n,z=1.959964){const p=k/n,d=1+z*z/n,c=p+z*z/(2*n),h=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n));return [(c-h)/d,(c+h)/d];}
function lnC(n,k){let s=0;for(let i=1;i<=k;i++)s+=Math.log(n-k+i)-Math.log(i);return s;}
function sign(a,b){const n=a+b,k=Math.min(a,b);let s=0;for(let i=0;i<=k;i++)s+=Math.exp(lnC(n,i)-n*Math.LN2);return Math.min(1,2*s);}
const pc=x=>(100*x).toFixed(1);
const files=['base.json','runA.json','runB.json','runC.json','runD.json','runD-band-empty.json','runD-band-veteran.json','base-band-veteran.json'];
const D={};
for(const f of files){const j=L(f);D[f]=j;const R=j.runs,n=R.length,w=R.filter(r=>r.won).length,[lo,hi]=wilson(w,n);
 const seeds=R.map(r=>r.seed);const okSeeds=seeds.every((s,i)=>s==='sim-'+i)||new Set(seeds).size;
 const dc=j.headline.deathsByCause||{};
 const hz=[];for(let k=1;k<=8;k++){const reach=R.filter(r=>(r.deepest??r.depth)>=k).length;const died=R.filter(r=>!r.won&&!r.stuck&&!r.error&&r.depth===k).length;hz.push(`${died}/${reach}=${pc(died/reach)}`);}
 const g=[3,4,5].map(k=>R.filter(r=>r.deathBy==='Grisk Lampjaw'&&r.depth===k).length);
 const lamps=R.reduce((s,r)=>s+(r.lampsLit||0),0)/n;
 console.log(`${f}: args=[${j.args.join(' ')}] n=${n} seeds sim-0..999 ordered? ${seeds.every((s,i)=>s==='sim-'+i)} (set ${new Set(seeds).size}, all sim-<1000: ${seeds.every(s=>/^sim-\d+$/.test(s)&&+s.slice(4)<1000)}) wins ${w} ${pc(w/n)}% (${pc(lo)}-${pc(hi)}) stuck ${R.filter(r=>r.stuck).length} err ${R.filter(r=>r.error).length} sec ${j.seconds}`);
 console.log(`  hz ${hz.join(' ')} | grisk d3-5 ${g} | sham ${dc['drowned shambler']} hound ${dc['hollow hound']} ogre ${dc['deep ogre']} | lamps ${lamps.toFixed(3)} H.lamps ${j.headline.lampsPerRun} | oilOut runs ${R.filter(r=>r.oilOut).length} H.oilOut ${j.headline.oilOut} oilStarved ${j.headline.oilStarved}`);
}
function pair(a,b){const A=D[a],B=D[b];const by=new Map(A.runs.map(r=>[r.seed,r]));let n=0,oa=0,ob=0;for(const r of B.runs){const q=by.get(r.seed);if(!q)continue;n++;if(r.won&&!q.won)ob++;else if(q.won&&!r.won)oa++;}
 const d=(ob-oa)/n,se=Math.sqrt((oa+ob)/n-d*d)/Math.sqrt(n);console.log(`${b} vs ${a}: n ${n} d ${pc(d)} (${pc(d-1.96*se)} to ${pc(d+1.96*se)}) only ${a} ${oa}, only ${b} ${ob}, p=${sign(oa,ob).toFixed(4)}`);}
pair('base.json','runA.json');pair('base.json','runB.json');pair('runA.json','runB.json');pair('base.json','runC.json');pair('runA.json','runC.json');pair('runD.json','runC.json');pair('runC.json','runB.json');pair('base.json','runD.json');pair('runA.json','runD.json');pair('runD.json','runB.json');pair('runD-band-empty.json','runD-band-veteran.json');pair('base.json','base-band-veteran.json');pair('base-band-veteran.json','runD-band-veteran.json');
// empty identical to D?
const e=D['runD-band-empty.json'].runs,dd=D['runD.json'].runs;let diff=0;const by=new Map(dd.map(r=>[r.seed,r]));for(const r of e){if(JSON.stringify(r)!==JSON.stringify(by.get(r.seed)))diff++;}console.log('empty vs D differing runs',diff);
