// Analiza historii (do 10 lat): czarne łabędzie, formacje świecowe, podobne układy (analogi).
// Uruchamiane w GitHub Actions. Użycie: node scripts/historia.js <plik wyjściowy>
const fs=require('fs');
const OUT=process.argv[2]||'historia.json',DAY=86400000,H4=4*3600000,YEARS=10;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let calls=0;
async function getJ(url){for(let a=0;a<3;a++){if(a)await sleep(1000*2**a);try{calls++;const r=await fetch(url,{headers:{'user-agent':'kierunek-rynku-historia'},signal:AbortSignal.timeout(15000)});if(r.status===429){continue}if(!r.ok){const e=new Error('HTTP '+r.status);e.fatal=r.status>=400&&r.status<500;throw e}return await r.json()}catch(e){if(a===2||e.fatal)throw e}}}
const clean=K=>{const m=new Map();for(const k of K)if([k.t,k.o,k.h,k.l,k.c].every(isFinite)&&k.c>0)m.set(k.t,k);return[...m.values()].sort((a,b)=>a.t-b.t)};

// ----- źródła danych (od najdłuższej historii) -----
async function bitstamp(pair,step,from){let s=Math.floor(from/1000),out=[];
  for(let i=0;i<300;i++){const j=await getJ(`https://www.bitstamp.net/api/v2/ohlc/${pair}/?step=${step}&limit=1000&start=${s}`);const d=(j&&j.data&&j.data.ohlc||[]).filter(x=>+x.timestamp>=s);
    if(!d.length){if(out.length||s+1000*step>=Date.now()/1000)break;s+=1000*step;continue} // przed notowaniem pary: przeskocz dalej
    for(const x of d)out.push({t:+x.timestamp*1000,o:+x.open,h:+x.high,l:+x.low,c:+x.close,v:+x.volume});const last=+d[d.length-1].timestamp;if(last+step>=Date.now()/1000||last<s)break;s=last+step;await sleep(120)}
  return clean(out)}
async function coinbase(prod,gran,from){let s=from,out=[];
  while(s<Date.now()){const e=Math.min(Date.now(),s+300*gran*1000);const d=await getJ(`https://api.exchange.coinbase.com/products/${prod}/candles?granularity=${gran}&start=${new Date(s).toISOString()}&end=${new Date(e).toISOString()}`);
    if(Array.isArray(d))for(const x of d)out.push({t:x[0]*1000,l:+x[1],h:+x[2],o:+x[3],c:+x[4],v:+x[5]});s=e;await sleep(150)}
  return clean(out)}
async function binance(sym,iv,from){let s=from,out=[];
  for(let i=0;i<400;i++){const d=await getJ(`https://data-api.binance.vision/api/v3/klines?symbol=${sym}&interval=${iv}&startTime=${s}&limit=1000`);if(!Array.isArray(d)||!d.length)break;
    for(const x of d)out.push({t:x[0],o:+x[1],h:+x[2],l:+x[3],c:+x[4],v:+x[5]});const last=d[d.length-1][0];if(d.length<1000)break;s=last+1;await sleep(100)}
  return clean(out)}
// Bitget futures: krótsza historia, ale jedyne źródło dla części listy (HYPE, srebro, ropa, Nvidia)
async function bitget(syms,gran,from){for(const sym of syms){let end=Date.now(),out=[];try{
    for(let p=0;p<80;p++){const j=await getJ(`https://api.bitget.com/api/v2/mix/market/history-candles?symbol=${sym}&productType=USDT-FUTURES&granularity=${gran}&endTime=${end}&limit=200`);const d=j&&j.data||[];if(!d.length)break;
      const k=d.map(x=>({t:+x[0],o:+x[1],h:+x[2],l:+x[3],c:+x[4],v:+x[5]}));const first=Math.min(...k.map(x=>x.t));if(first>=end)break;out=out.concat(k);end=first;if(first<=from)break;await sleep(80)}}catch(e){if(!out.length)continue}
    if(out.length)return clean(out)}
  return[]}
const SRC={BTC:{bs:'btcusd',cb:'BTC-USD',bn:'BTCUSDT'},ETH:{bs:'ethusd',cb:'ETH-USD',bn:'ETHUSDT'},SOL:{bs:'solusd',cb:'SOL-USD',bn:'SOLUSDT'},
  HYPE:{bn:'HYPEUSDT',bg:['HYPEUSDT']},LINK:{bs:'linkusd',cb:'LINK-USD',bn:'LINKUSDT'},SUI:{bn:'SUIUSDT',cb:'SUI-USD',bg:['SUIUSDT']},NEAR:{bn:'NEARUSDT',cb:'NEAR-USD',bg:['NEARUSDT']},AAVE:{bs:'aaveusd',bn:'AAVEUSDT',cb:'AAVE-USD',bg:['AAVEUSDT']},ZEC:{bn:'ZECUSDT',cb:'ZEC-USD',bg:['ZECUSDT']},  XAU:{bn:'PAXGUSDT',bg:['XAUUSDT']},XAG:{bg:['XAGUSDT']},OIL:{bg:['CLUSDT','USOILUSDT','WTIUSDT','OILUSDT']}};
async function load(sym,tf){const from=Date.now()-YEARS*365.25*DAY,src=SRC[sym],step=tf==='1d'?86400:14400;const tries=[];
  const cands=[src.bs&&['Bitstamp',()=>bitstamp(src.bs,step,from)],src.bn&&['Binance'+(src.bn==='PAXGUSDT'?' (PAXG = złoto)':''),()=>binance(src.bn,tf==='1d'?'1d':'4h',from)],src.cb&&['Coinbase',()=>tf==='1d'?coinbase(src.cb,86400,from):Promise.resolve([])],src.bg&&['Bitget futures',()=>bitget(src.bg,tf==='1d'?'1D':'4H',from)]].filter(Boolean);
  let best=null;for(const[n,f]of cands){if(best&&best.K.length>=(tf==='1d'?1000:6000))break;const ts=Date.now();
    try{const K=await Promise.race([f(),sleep(150000).then(()=>{throw new Error('limit czasu')})]);tries.push(`${n} ${K.length} (${Math.round((Date.now()-ts)/1000)} s)`);if(K.length&&(!best||K[0].t<best.K[0].t-30*DAY))best={n,K}}catch(e){tries.push(`${n} błąd ${e.message}`)}
    if(best&&best.K[0].t<=from+60*DAY)break}
  console.log(`${sym} ${tf}: ${tries.join(' · ')}`);return best}

// ----- statystyka -----
const med=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
const q=(a,p)=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.max(0,Math.round(p*(s.length-1))))]};
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const sd=a=>{if(a.length<2)return null;const m=mean(a);return Math.sqrt(a.reduce((s,x)=>s+(x-m)**2,0)/(a.length-1))};
const day=t=>new Date(t).toISOString().slice(0,10);
// prawdopodobieństwo z rozkładu dwumianowego (przybliżenie normalne): ile odchyleń od losowości
const binZ=(k,n,p)=>n?(k-n*p)/Math.sqrt(n*p*(1-p)||1):0;

// ----- 1. czarne łabędzie -----
const NAMES=[['2017-09-14','Chiny zamykają giełdy krypto'],['2018-01-16','Krach styczniowy 2018'],['2018-02-05','Kontynuacja bessy 2018'],['2018-11-19','Wojna o hash rate BCH'],
  ['2020-03-12','COVID-19, „czarny czwartek”'],['2021-05-19','Chiny i Tesla, krach majowy 2021'],['2021-12-04','Weekendowy krach z likwidacjami'],['2022-05-09','Upadek Terra/LUNA'],
  ['2022-06-13','Celsius i 3AC'],['2022-11-08','Upadek FTX'],['2024-08-05','Krach carry trade na jenie'],['2025-10-10','Cła USA, rekordowe likwidacje']];
const nameOf=t=>{for(const[d,n]of NAMES)if(Math.abs(Date.parse(d)-t)<=3*DAY)return n;return null};
// progi krachu: dzienny spadek, spadek w 3 dni, knot w dół (surowce i akcje są spokojniejsze niż altcoiny)
const TH={BTC:[-0.10,-0.20,-0.12],XAU:[-0.04,-0.07,-0.05],XAG:[-0.07,-0.12,-0.08],OIL:[-0.07,-0.12,-0.08],NVDA:[-0.08,-0.14,-0.10]};
const thOf=sym=>TH[sym]||[-0.15,-0.28,-0.18];
function swans(K,sym){
  const[th1,th3,thW]=thOf(sym),ev=[];
  for(let i=3;i<K.length;i++){const r1=K[i].c/K[i-1].c-1,r3=K[i].c/K[i-3].c-1,w=K[i].l/K[i-1].c-1;
    if(r1<=th1||r3<=th3||w<=thW)ev.push({i,r1,r3,w,score:Math.min(r1,r3*0.7,w*0.8)})}
  const out=[];for(const e of ev){const p=out[out.length-1];if(p&&e.i-p.i<=14){if(e.score<p.score)out[out.length-1]=e}else out.push(e)}
  return out.map(e=>{const i=e.i,c=K[i].c,pre=K[Math.max(0,i-3)].c,f={};
    for(const h of[1,3,7,14,30,90,180])f[h]=i+h<K.length?K[i+h].c/c-1:null;
    let lo=Infinity;for(let j=i+1;j<=Math.min(K.length-1,i+30);j++)lo=Math.min(lo,K[j].l);
    let rec=null;for(let j=i+1;j<K.length&&j<=i+1500;j++)if(K[j].c>=pre){rec=j-i;break}
    return{d:day(K[i].t),t:K[i].t,name:nameOf(K[i].t),r1:e.r1,r3:e.r3,wick:e.w,f,dd30:i+1<K.length?lo/c-1:null,rec,open:rec==null&&K.length-1-i<1500}});
}
function swanStats(E){const o={};for(const h of[1,3,7,14,30,90,180]){const a=E.map(e=>e.f[h]).filter(x=>x!=null);o[h]={n:a.length,med:med(a),pos:a.length?a.filter(x=>x>0).length/a.length:null,p10:q(a,.1),p90:q(a,.9)}}
  const dd=E.map(e=>e.dd30).filter(x=>x!=null);o.dd30={med:med(dd),p10:q(dd,.1)};const rc=E.filter(e=>e.rec!=null).map(e=>e.rec);o.rec={med:med(rc),n:rc.length,of:E.length};return o}
// zmienność przed i po krachu (do zasady zmniejszania pozycji)
function volAfter(K,E){const r=K.map((k,i)=>i?Math.abs(Math.log(k.c/K[i-1].c)):0),rat=[];
  for(const e of E){const i=K.findIndex(k=>k.t===e.t);if(i<35||i+10>=K.length)continue;const b=mean(r.slice(i-33,i-3)),a=mean(r.slice(i+1,i+8));if(b)rat.push(a/b)}
  return{n:rat.length,med:med(rat)}}

// ----- 2. formacje świecowe -----
const PAT=[
 ['bullEng','Objęcie hossy',1,(K,i)=>{const a=K[i-1],b=K[i];return a.c<a.o&&b.c>b.o&&b.c>=a.o&&b.o<=a.c&&(b.c-b.o)>(a.o-a.c)}],
 ['bearEng','Objęcie bessy',-1,(K,i)=>{const a=K[i-1],b=K[i];return a.c>a.o&&b.c<b.o&&b.o>=a.c&&b.c<=a.o&&(b.o-b.c)>(a.c-a.o)}],
 ['hammer','Młot',1,(K,i)=>{const k=K[i],bd=Math.abs(k.c-k.o),lw=Math.min(k.o,k.c)-k.l,uw=k.h-Math.max(k.o,k.c),rg=k.h-k.l;return rg>0&&bd>0.05*rg&&lw>=2*bd&&uw<=0.35*bd+0.05*rg}],
 ['star','Spadająca gwiazda',-1,(K,i)=>{const k=K[i],bd=Math.abs(k.c-k.o),lw=Math.min(k.o,k.c)-k.l,uw=k.h-Math.max(k.o,k.c),rg=k.h-k.l;return rg>0&&bd>0.05*rg&&uw>=2*bd&&lw<=0.35*bd+0.05*rg}],
 ['morning','Gwiazda poranna',1,(K,i)=>{const a=K[i-2],b=K[i-1],c=K[i];return a.c<a.o&&(a.o-a.c)>2*Math.abs(b.c-b.o)&&c.c>c.o&&c.c>(a.o+a.c)/2}],
 ['evening','Gwiazda wieczorna',-1,(K,i)=>{const a=K[i-2],b=K[i-1],c=K[i];return a.c>a.o&&(a.c-a.o)>2*Math.abs(b.c-b.o)&&c.c<c.o&&c.c<(a.o+a.c)/2}],
 ['soldiers','Trzech białych żołnierzy',1,(K,i)=>[0,1,2].every(j=>K[i-j].c>K[i-j].o&&K[i-j].c>K[i-j-1].c)&&K[i].c-K[i].o>0.5*(K[i].h-K[i].l)],
 ['crows','Trzy czarne wrony',-1,(K,i)=>[0,1,2].every(j=>K[i-j].c<K[i-j].o&&K[i-j].c<K[i-j-1].c)&&K[i].o-K[i].c>0.5*(K[i].h-K[i].l)],
 ['insideUp','Wybicie w górę z wewnętrznej świecy',1,(K,i)=>{const m=K[i-2],n=K[i-1],c=K[i];return n.h<=m.h&&n.l>=m.l&&c.c>m.h}],
 ['insideDn','Wybicie w dół z wewnętrznej świecy',-1,(K,i)=>{const m=K[i-2],n=K[i-1],c=K[i];return n.h<=m.h&&n.l>=m.l&&c.c<m.l}],
 ['pinLow','Odrzucenie 20-świecowego dołka',1,(K,i)=>{const k=K[i];let lo=Infinity;for(let j=i-20;j<i;j++)lo=Math.min(lo,K[j].l);const bd=Math.abs(k.c-k.o),lw=Math.min(k.o,k.c)-k.l;return k.l<lo&&k.c>lo&&lw>=1.5*bd}],
 ['pinHigh','Odrzucenie 20-świecowego szczytu',-1,(K,i)=>{const k=K[i];let hi=-Infinity;for(let j=i-20;j<i;j++)hi=Math.max(hi,K[j].h);const bd=Math.abs(k.c-k.o),uw=k.h-Math.max(k.o,k.c);return k.h>hi&&k.c<hi&&uw>=1.5*bd}]];
const COST=0.0022; // opłaty taker 2×0,06% + poślizg 2×0,05%
function patterns(K,tf){
  const HZ=tf==='1d'?[1,3,7]:[1,3,6],res=[],n=K.length,mid=K[Math.floor(n/2)].t;
  const base={};for(const h of HZ){const a=[];for(let i=21;i+h<n;i++)a.push(K[i+h].c/K[i].c-1);base[h]={mean:mean(a),sd:sd(a),up:a.filter(x=>x>0).length/a.length}}
  for(const[id,name,dir,f]of PAT){const hits=[];for(let i=21;i<n;i++)if(f(K,i))hits.push(i);
    const row={id,name,dir,n:hits.length,h:{}};
    for(const h of HZ){const r=hits.filter(i=>i+h<n).map(i=>dir*(K[i+h].c/K[i].c-1)),bm=dir*base[h].mean,bu=dir>0?base[h].up:1-base[h].up;
      const m=mean(r),hit=r.length?r.filter(x=>x>0).length/r.length:null,t=r.length>1&&base[h].sd?(m-bm)/(base[h].sd/Math.sqrt(r.length)):null;
      const h1=hits.filter(i=>i+h<n&&K[i].t<mid).map(i=>dir*(K[i+h].c/K[i].c-1)),h2=hits.filter(i=>i+h<n&&K[i].t>=mid).map(i=>dir*(K[i+h].c/K[i].c-1));
      row.h[h]={n:r.length,mean:m,net:m==null?null:m-COST,hit,base:bu,bmean:bm,t,m1:mean(h1),m2:mean(h2),
        edge:r.length>=30&&t!=null&&t>=3&&m-COST>0&&mean(h1)-COST>0&&mean(h2)-COST>0}}
    res.push(row)}
  return{hz:HZ,rows:res,base}}

// ----- 3. podobne układy (analogi) -----
function feats(K,i,L){const c0=K[i-L].c,p=[];for(let j=i-L+1;j<=i;j++)p.push(Math.log(K[j].c/c0));
  const r=p.map((v,j)=>v-(j?p[j-1]:0)),s=sd(r)||1e-9;return{p:p.map(v=>v/(s*Math.sqrt(L))),vol:s}}
function dist(a,b){let d=0;for(let j=0;j<a.p.length;j++){const x=a.p[j]-b.p[j];d+=x*x}const v=Math.log(a.vol/b.vol);return Math.sqrt(d/a.p.length)+0.5*Math.abs(v)}
function analogs(K,L,HZ,F,kN,upto){
  // F: cache cech; upto: indeks, do którego wolno patrzeć (bez zaglądania w przyszłość)
  const i=upto,cur=F[i];const cand=[];
  for(let j=L;j+HZ[HZ.length-1]<=i-L;j++)cand.push([dist(cur,F[j]),j]);
  cand.sort((a,b)=>a[0]-b[0]);const pick=[];for(const[d,j]of cand){if(pick.every(p=>Math.abs(p[1]-j)>=L/2))pick.push([d,j]);if(pick.length>=kN)break}
  return pick;
}
function analogStudy(K,tf){
  const L=tf==='1d'?30:42,HZ=tf==='1d'?[7,14,30]:[6,12,24],kN=20,n=K.length,F=new Array(n);
  for(let i=L;i<n;i++)F[i]=feats(K,i,L);
  const now=n-1,pick=analogs(K,L,HZ,F,kN,now);
  const fw=(j,h)=>K[j+h].c/K[j].c-1,agg={};
  for(const h of HZ){const a=pick.map(([,j])=>fw(j,h));agg[h]={med:med(a),pos:a.filter(x=>x>0).length/a.length,p10:q(a,.1),p90:q(a,.9)}}
  const maxH=HZ[HZ.length-1];
  const list=pick.slice(0,10).map(([d,j])=>({d:day(K[j].t),dist:+d.toFixed(3),f:Object.fromEntries(HZ.map(h=>[h,+fw(j,h).toFixed(4)])),
    path:Array.from({length:maxH+1},(_,k)=>+(Math.log(K[j+k].c/K[j].c)).toFixed(4)),past:Array.from({length:L+1},(_,k)=>+(Math.log(K[j-L+k].c/K[j].c)).toFixed(4))}));
  const curPath=Array.from({length:L+1},(_,k)=>+(Math.log(K[now-L+k].c/K[now].c)).toFixed(4));
  // test bez zaglądania w przyszłość: ostatnie 5 lat (dla 4h 2 lata), co kilka świec
  const wf={},acc=Object.fromEntries(HZ.map(h=>[h,{ok:0,tot:0,up:0,sumR:0,strong:0,strongOk:0}]));
  const startT=K[n-1].t-(tf==='1d'?5*365:2*365)*DAY,step=tf==='1d'?3:12;
  for(let i=n-1-maxH;i>L*3;i-=step){if(K[i].t<startT)break;const pk=analogs(K,L,HZ,F,kN,i);
    for(const h of HZ){const A=acc[h],a=pk.map(([,j])=>fw(j,h)),pu=a.filter(x=>x>0).length/a.length,real=fw(i,h),pred=pu>=0.5?1:-1;
      A.tot++;if(real>0)A.up++;if(pred*real>0)A.ok++;A.sumR+=pred*real;if(pu>=0.7||pu<=0.3){A.strong++;if(pred*real>0)A.strongOk++}}}
  for(const h of HZ){const A=acc[h],base=Math.max(A.up,A.tot-A.up)/A.tot;
    wf[h]={n:A.tot,acc:A.ok/A.tot,base,z:binZ(A.ok,A.tot,base),avg:A.sumR/A.tot,strong:A.strong,strongAcc:A.strong?A.strongOk/A.strong:null,strongZ:binZ(A.strongOk,A.strong,base)}}
  return{L,hz:HZ,now:day(K[now].t),agg,list,cur:curPath,wf};
}

setTimeout(()=>{console.error('Przekroczony czas 18 min, przerywam');process.exit(1)},18*60000).unref();
(async()=>{
  const t0=Date.now(),out={v:1,at:Date.now(),th:{},src:{},swans:{},swanStats:{},vol:{},pat:{},ana:{}};
  for(const sym of Object.keys(SRC)){
    const d=await load(sym,'1d'),h=await load(sym,'4h');
    if(d&&d.K.length>400){const K=d.K;out.src[sym]={d1:[d.n,day(K[0].t),day(K[K.length-1].t),K.length]};
      out.th[sym]=thOf(sym);const E=swans(K,sym);out.swans[sym]=E;out.swanStats[sym]=swanStats(E);out.vol[sym]=volAfter(K,E);
      out.pat[sym]={'1d':patterns(K,'1d')};out.ana[sym]={'1d':analogStudy(K,'1d')}}
    if(h&&h.K.length>2000){const K=h.K;out.src[sym]=Object.assign(out.src[sym]||{},{h4:[h.n,day(K[0].t),day(K[K.length-1].t),K.length]});
      (out.pat[sym]=out.pat[sym]||{})['4h']=patterns(K,'4h');(out.ana[sym]=out.ana[sym]||{})['4h']=analogStudy(K,'4h')}
    console.log(`${sym}: policzone po ${Math.round((Date.now()-t0)/1000)} s`);
  }
  fs.writeFileSync(OUT,JSON.stringify(out));
  // ----- podsumowanie w logu -----
  const P=x=>x==null?'–':(x>=0?'+':'')+(100*x).toFixed(1)+'%',L=[];
  L.push(`Analiza historii: ${calls} zapytań, ${Math.round((Date.now()-t0)/1000)} s`);
  for(const s in out.src)L.push(`${s}: ${JSON.stringify(out.src[s])}`);
  for(const s in out.swans){const st=out.swanStats[s];L.push('',`### Czarne łabędzie ${s}: ${out.swans[s].length} zdarzeń; zmienność 7 dni po / 30 dni przed: ×${(out.vol[s].med||0).toFixed(2)}`);
    L.push('| Data | Nazwa | 1 dzień | 3 dni | knot | +7 | +30 | +90 | +180 | dołek w 30 dni | powrót (dni) |','|---|---|---|---|---|---|---|---|---|---|---|');
    for(const e of out.swans[s])L.push(`| ${e.d} | ${e.name||''} | ${P(e.r1)} | ${P(e.r3)} | ${P(e.wick)} | ${P(e.f[7])} | ${P(e.f[30])} | ${P(e.f[90])} | ${P(e.f[180])} | ${P(e.dd30)} | ${e.rec==null?'brak':e.rec} |`);
    L.push(`Mediana: +7 ${P(st[7].med)} (${Math.round(100*st[7].pos)}% wzrostów), +30 ${P(st[30].med)} (${Math.round(100*st[30].pos)}%), +90 ${P(st[90].med)} (${Math.round(100*st[90].pos)}%), +180 ${P(st[180].med)} (${Math.round(100*(st[180].pos||0))}%); dalszy spadek w 30 dni: mediana ${P(st.dd30.med)}; powrót do ceny sprzed krachu: mediana ${st.rec.med} dni (${st.rec.n}/${st.rec.of})`)}
  for(const s in out.pat)for(const tf in out.pat[s]){const p=out.pat[s][tf];L.push('',`### Formacje ${s} ${tf} (koszt ${COST*100}% na transakcję)`,`| Formacja | n | ${p.hz.map(h=>`+${h}: śr. / po kosztach / traf. / t`).join(' | ')} | przewaga |`,'|---|---|'+p.hz.map(()=>'---|').join('')+'---|');
    for(const r of p.rows)L.push(`| ${r.name} | ${r.n} | ${p.hz.map(h=>{const x=r.h[h];return`${P(x.mean)} / ${P(x.net)} / ${x.hit==null?'–':Math.round(100*x.hit)+'% (los ' +Math.round(100*x.base)+'%)'} / ${x.t==null?'–':x.t.toFixed(1)}`}).join(' | ')} | ${p.hz.filter(h=>r.h[h].edge).map(h=>'+'+h).join(' ')||'–'} |`)}
  for(const s in out.ana)for(const tf in out.ana[s]){const a=out.ana[s][tf];L.push('',`### Podobne układy ${s} ${tf} (okno ${a.L} świec, 20 najbliższych, stan na ${a.now})`);
    for(const h of a.hz)L.push(`+${h}: mediana ${P(a.agg[h].med)}, wzrost w ${Math.round(100*a.agg[h].pos)}% analogów, zakres 10–90% ${P(a.agg[h].p10)} … ${P(a.agg[h].p90)} | test wstecz: trafność ${Math.round(100*a.wf[h].acc)}% vs ${Math.round(100*a.wf[h].base)}% stałej odpowiedzi (n=${a.wf[h].n}, z=${a.wf[h].z.toFixed(1)}), silne sygnały ${a.wf[h].strong}: ${a.wf[h].strongAcc==null?'–':Math.round(100*a.wf[h].strongAcc)+'%'} (z=${a.wf[h].strongZ.toFixed(1)})`);
    L.push('Najbliższe: '+a.list.map(x=>`${x.d} (${P(x.f[a.hz[2]])})`).join(', '))}
  const txt=L.join('\n');console.log(txt);if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,'\n'+txt+'\n');
  process.exit(0); // źródło, które przegrało wyścig z limitem czasu, mogłoby dalej trzymać proces
})().catch(e=>{console.error('Analiza przerwana:',e.stack||e.message);process.exit(1)});
