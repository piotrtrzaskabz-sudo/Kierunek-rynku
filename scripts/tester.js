// Tester na serwerze: prawdziwe, najświeższe świece z Bitget -> tester.json dla aplikacji.
// Uruchamiany przez GitHub Actions. Użycie: node scripts/tester.js <plik wyjściowy>
const fs=require('fs'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const src=html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const mod={exports:{}};new Function('module',src)(mod);const E=mod.exports;
// strategie od badacza AI, które przeszły sito (zapisuje je scripts/badacz.js)
const AIF=path.join(__dirname,'..','strategies.json');
let AIRAW=[];if(fs.existsSync(AIF))try{AIRAW=JSON.parse(fs.readFileSync(AIF,'utf8')).list||[];const n=E.setAI(AIRAW).length;if(n)console.log(`Strategie od badacza AI: ${n}`)}catch(e){console.log('strategies.json nieczytelny:',e.message)}
const API='https://api.bitget.com/api/v2/mix/market/',PT='productType=USDT-FUTURES';
const N=+process.env.PAIRS||15,OUT=process.argv[2]||'tester.json';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let calls=0;
async function get(p){
  for(let a=0;a<5;a++){
    if(a)await sleep(800*2**(a-1));
    try{calls++;const r=await fetch(API+p,{headers:{'user-agent':'kierunek-rynku-tester'},signal:AbortSignal.timeout(20000)});const t=await r.text();
      let j;try{j=JSON.parse(t)}catch(e){if(a===4)throw new Error(`HTTP ${r.status}: ${t.slice(0,120)}`);continue}
      if(j.code==='00000')return j.data;
      if(!/429|limit|frequen|busy|timeout/i.test(String(j.msg)+j.code))throw new Error('Bitget: '+j.msg);
    }catch(e){if(a===4)throw e}
  }
}
async function hist(sym,g,stepMs,maxN){
  let end=Date.now(),all=[];
  for(let p=0;p<50;p++){const d=await get(`history-candles?symbol=${sym}&${PT}&granularity=${g}&endTime=${end}&limit=200`);if(!d||!d.length)break;
    const k=E.toK(d);if(!k.length||k[0].t>=end)break;all=k.concat(all);end=k[0].t;if(all.length>=maxN)break;await sleep(60)}
  return E.mergeK([],all);
}
async function pool(items,n,fn){const out=new Array(items.length);let i=0;
  await Promise.all(Array.from({length:n},async()=>{while(i<items.length){const k=i++;try{out[k]={ok:true,v:await fn(items[k])}}catch(e){out[k]={ok:false,e}}}}));return out}
async function loadData(){
  const tk=await get(`tickers?${PT}`);
  let nonC=new Set();try{const ct=await get(`contracts?${PT}`),v=x=>String(x||'').toLowerCase();
    for(const c of ct||[])if(v(c.isRwa)==='yes'||v(c.isReality)==='yes'||v(c.symbolType)==='stock'||v(c.symbolType)==='rwa')nonC.add(String(c.symbol));
    const x=(ct||[]).find(c=>/^(XAU|NVDA|TSLA)USDT$/.test(c.symbol));if(x)console.log('Pola kontraktu',x.symbol,JSON.stringify({symbolType:x.symbolType,isRwa:x.isRwa,isReality:x.isReality}));
    console.log(`Bitget oznacza ${nonC.size} kontraktów jako akcje/surowce`)}catch(e){console.log('Lista kontraktów niedostępna:',e.message)}
  const CORE=E.resolveWatch(tk);console.log('Twoja lista na Bitget:',CORE.join(', '),'| brak:',E.WATCH.filter(a=>!a.some(x=>CORE.includes(x))).map(a=>a[0]).join(', ')||'–');
  const oil=(tk||[]).map(t=>t.symbol).filter(x=>/OIL|WTI|BRENT|^CL/.test(x));console.log('Kontrakty z ropą:',oil.join(', ')||'brak');
  const scan=E.scanRank(tk,N,E.CFG.minVol,CORE,{exclude:nonC}),syms=scan.pick.map(r=>r.s);
  console.log(`Pominięte: ${scan.drop.non} akcje/surowce, ${scan.drop.spread} duży spread`);
  console.log(`Bitget: ${scan.all} kontraktów, ${scan.liquid} płynnych. Testuję ${syms.length}: ${syms.join(', ')}`);
  const got=await pool(syms,3,async s=>({s,K1:await hist(s,'1H',3600000,8800),K15:await hist(s,'15m',900000,8700)}));
  return got}
module.exports={E,loadData,calls:()=>calls};
if(require.main===module)(async()=>{
  const t0=Date.now(),got=await loadData();
  const now=Date.now(),res={},data={};
  for(const g of got){if(!g.ok){console.log('  błąd',g.e.message);continue}const{s,K1,K15}=g.v;
    if(K1.length<2000){console.log(`  ${s}: za krótka historia (${K1.length} świec 1h)`);continue}
    res[s]=E.backtestSym(K1,now,K15);data[s]={h1:[K1[0].t,K1[K1.length-1].t,K1.length],m15:K15.length?[K15[0].t,K15[K15.length-1].t,K15.length]:null}}
  // sito z poradnika: 1000 losowych wersji wykresu i odporność na ustawienia, dla strategii, które przeszły walidację
  const RUNS=+process.env.PERM||1000,tP=Date.now();let nPerm=0;
  for(const g of got){if(!g.ok||!res[g.v.s])continue;const{s,K1,K15}=g.v;
    const Ks={'15m':[K15,900000],'1h':[K1,3600000],'2h':[E.agg(K1,7200000,2),7200000],'4h':[E.agg(K1,14400000,4),14400000]};
    for(const tf in res[s]){if(!Ks[tf]||!res[s][tf])continue;for(const[k]of E.STRATS){const m=res[s][tf][k];if(!m||!m.val||!m.val.ok)continue;
      const[K,ms]=Ks[tf],left=17*60000-(Date.now()-t0),runs=left<120000?100:RUNS;
      m.perm=E.permTest(K,ms,now,k,m.net,runs,1234);m.rob=E.robust(K,ms,now,k);nPerm++;
      console.log(`  ${s} ${tf} ${k}: losowe wykresy p=${m.perm.p.toFixed(3)} (${runs}), ustawienia ${m.rob.pos}/${m.rob.n} ${JSON.stringify(m.rob.nets)}`)}}}
  console.log(`Sito losowych wykresów: ${nPerm} strategii w ${Math.round((Date.now()-tP)/1000)} s`);
  // kontrola uczciwości (wzorem lookahead-analysis z freqtrade): sygnał z danych uciętych do świecy i musi być taki sam jak z pełnych danych
  let chk=0,bad=0;for(const g of got){if(!g.ok||g.v.K1.length<2000)continue;const K1=g.v.K1,last=K1.length-2,Ifull=E.indicators(K1),full=E.signals(Ifull,E.WARM,last);
    for(let r=0;r<40;r++){const i=E.WARM+50+Math.floor((last-E.WARM-60)*r/40),cut=K1.slice(0,i+1),Ic=E.indicators(cut),part=E.signals(Ic,E.WARM,i);
      for(const[k]of E.STRATS){const a=full[k](i),b=part[k](i);chk++;if(JSON.stringify(a&&[a.dir,a.stop,a.target])!==JSON.stringify(b&&[b.dir,b.stop,b.target]))bad++}}}
  const checks=bad?`UWAGA: ${bad} z ${chk} sygnałów zmienia się po dodaniu przyszłych świec`:`${chk} sygnałów sprawdzonych, żaden nie korzysta z przyszłych świec`;
  console.log('Kontrola uczciwości:',checks);
  const C=E.CFG,cfg=JSON.stringify(['ryzyko','maxTr','maxStrata','dzwignia','margin','minRR','maxHold','taker','slip'].map(k=>C[k]));
  fs.writeFileSync(OUT,JSON.stringify({v:1,at:now,cfg,src:'Bitget USDT-M, GitHub Actions',checks,data,res,ai:AIRAW.filter(x=>{const c=E.dslCheck(x);return c&&E.getAI().some(a=>a.id===c.id)})}));
  // podsumowanie w logu
  const d=t=>new Date(t).toISOString().slice(0,16).replace('T',' ');
  const rows=[];for(const s in res)for(const tf of['15m','1h','2h','4h'])if(res[s][tf])for(const[k,n]of E.STRATS){const m=res[s][tf][k];rows.push({s,tf,k,n,m})}
  rows.sort((a,b)=>(b.m.val.ok-a.m.val.ok)||((b.m.pf||0)-(a.m.pf||0)));
  const f=(x,p=2)=>x==null||!isFinite(x)?'–':x.toFixed(p);
  const lines=[`Test na prawdziwych danych Bitget, ${d(now)} UTC, ${calls} zapytań, ${Math.round((Date.now()-t0)/1000)} s`,
    `Świece 1h od ${d(Math.min(...Object.values(data).map(x=>x.h1[0])))} do ${d(Math.max(...Object.values(data).map(x=>x.h1[1])))} UTC`,
    `Dopuszczone: ${rows.filter(r=>r.m.val.ok).length} z ${rows.length} kombinacji`,'',
    '| Kombinacja | Tr. | Traf. | PF | Wynik USDT | Kontrola | 30 dni | Zwrot | Maks. spadek | Sharpe | Losowe p | Ustaw. | Status |','|---|---|---|---|---|---|---|---|---|---|---|---|---|'];
  for(const r of rows){const m=r.m;lines.push(`| ${r.s.replace('USDT','')} ${r.tf} ${r.n} | ${m.n} | ${f(100*m.wr,0)}% | ${f(m.pf)} | ${f(m.net,0)} | ${f(m.oos.net,0)} (${m.oos.n}) | ${m.r30?f(m.r30.net,0)+' ('+m.r30.n+')':'–'} | ${f(100*m.ret,1)}% | ${f(100*m.ddp,1)}% | ${f(m.sharpe)} | ${m.perm?m.perm.p.toFixed(3):'–'} | ${m.rob?m.rob.pos+'/'+m.rob.n:'–'} | ${!m.val.ok?m.val.why:m.r30&&m.r30.n&&m.r30.net<0?'traci w ostatnich 30 dniach':m.perm&&m.perm.p>(r.k&&r.k.startsWith('ai_')?0.02:0.05)?'odpada na losowych wykresach':m.rob&&m.rob.pos<5?'nieodporna na ustawienia':'przechodzi sito, potem 14 dni papieru'} |`)}
  const txt=lines.join('\n');console.log(txt);
  if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,txt+'\n');
})().catch(e=>{console.error('Test przerwany:',e.message);process.exit(1)});
