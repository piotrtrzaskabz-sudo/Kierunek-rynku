const fs=require('fs'),assert=require('assert');
const html=fs.readFileSync(require('path').join(__dirname,'..','index.html'),'utf8');
const src=html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const m={exports:{}};new Function('module',src)(m);const E=m.exports;const {gen}=require('./gen.js');
const now=Date.UTC(2026,11,14,12,30),H=E.HOUR;
assert.equal(E.wday(Date.UTC(2026,2,28,23,30)),'2026-03-29');assert.equal(E.wday(Date.UTC(2026,9,24,22,30)),'2026-10-25');
// backtest + validation
for(const [seed,p0] of [[1,90000],[2,3200],[3,140]]){const K1=E.toK(gen(seed,8800,p0,now));const t=Date.now(),R=E.backtestSym(K1,now);
  const v=[];for(const tf of['1h','2h','4h'])for(const[k]of E.STRATS){const x=R[tf][k];assert(x.oos&&x.val&&'dd95'in x);assert(x.eq.length<=201);v.push(`${tf}/${k}:${x.n}:${x.val.ok?'OK':'-'}`)}
  console.log('seed',seed,Date.now()-t,'ms',v.join(' '))}
// live executor == backtest for one combo, sequential, no account limits beyond those shared
const K=E.toK(gen(7,3000,1000,now)),I=E.indicators(K),last=E.lastClosed(K,now,H);
for(const [k] of E.STRATS){
  const bt=E.runTrades(K,E.signals(I,E.WARM,last)[k],E.WARM,last);
  const sigs=E.liveSignals(K,I,last,0).filter(x=>x.k===k),pos=[];
  for(const x of sigs){const ek=K[x.i+1];if(!ek)continue;
    for(const p of pos)if(p.status==='open')E.resolvePos(p,K,last,ek.t);
    // same limits as runTrades: one position at a time, daily count/loss
    const d=E.wday(ek.t);if(pos.some(p=>p.status==='open'))continue;
    if(pos.filter(p=>E.wday(p.t)===d).length>=E.CFG.maxTr)continue;
    if(pos.filter(p=>p.status==='closed'&&E.wday(p.te-H)===d).reduce((s,p)=>s+p.pnl,0)<=-E.CFG.maxStrata)continue;
    const s=x.sg.dir==='LONG'?1:-1,e=ek.o*(1+s*E.CFG.slip);if(s*(e-x.sg.stop)<=0||s*(x.sg.target-e)<=0)continue;
    // a signal on the candle where previous trade closed is skipped by runTrades (i=j+1): emulate
    const cl=pos.filter(p=>p.status==='closed'&&p.te<=ek.t).map(p=>({te:p.te,ms:1e-9,dir:p.dir,why:p.why,pnl:p.pnl}));if(cl.length&&E.protBlock(cl,ek.t,x.sg.dir,H))continue;
    pos.push({sym:'X',t:ek.t,ms:H,op:ek.o,e,stop:x.sg.stop,target:x.sg.target,qty:E.sizeQty(s,e,x.sg.stop),hold:E.CFG.maxHold,dir:x.sg.dir,status:'open'})}
  for(const p of pos)if(p.status==='open')E.resolvePos(p,K,last,null);
  const lc=pos.filter(p=>p.status==='closed');
  const bt2=bt.filter(t=>!(t.why==='czas'&&t.te===K[last].t)),a=bt2.map(t=>t.pnl.toFixed(6)).join(),b=lc.filter(p=>p.te-H<=K[last].t).map(p=>p.pnl.toFixed(6)).join();
  console.log(k,'backtest',bt.length,'live',lc.length,a===b?'IDENTICAL':'DIFF');
  if(a!==b){const A=bt.map(t=>t.pnl.toFixed(4)),B=lc.map(p=>p.pnl.toFixed(4));const i=A.findIndex((x,j)=>x!==B[j]);console.log(' first diff at',i,A.slice(i,i+3),B.slice(i,i+3),bt[i]&&new Date(bt[i].t).toISOString(),lc[i]&&new Date(lc[i].t).toISOString())}
}
// risk check
const t0=Date.UTC(2026,11,10,9);const P=[{sym:'A',dir:'LONG',t:t0,status:'open'},{sym:'B',dir:'LONG',t:t0+H,status:'open'}];
assert.equal(E.riskCheck({sym:'A',dir:'SHORT',et:t0+2*H},P),'para ma już otwartą pozycję');
assert.match(E.riskCheck({sym:'C',dir:'LONG',et:t0+2*H},P),/pozycji LONG/);
assert.equal(E.riskCheck({sym:'C',dir:'SHORT',et:t0+2*H},P),null);
P.push({sym:'C',dir:'SHORT',t:t0+2*H,status:'open'});assert.match(E.riskCheck({sym:'D',dir:'SHORT',et:t0+3*H},P),/limit 3 transakcji/);
// reviewer
const r=E.reviewCombo(Array.from({length:10},()=>({pnl:-20})),{avgR:0.3,sdR:1.1});assert(r.suspend);
assert(!E.reviewCombo(Array.from({length:10},(_,i)=>({pnl:i%2?30:-20})),{avgR:0.3,sdR:1.1}).suspend);
// scanner
const tk=[...['BTCUSDT','ETHUSDT','SOLUSDT'].map((s,i)=>({symbol:s,lastPr:'1',change24h:'0.01',usdtVolume:String(1e10-i)})),...Array.from({length:40},(_,i)=>({symbol:'C'+i+'USDT',lastPr:'1',change24h:String((i%7)/100),usdtVolume:String((40-i)*5e6)})),{symbol:'bad sym',lastPr:'1',usdtVolume:'9e9'}];
const sc=E.scanRank(tk,10,20,['BTCUSDT','ETHUSDT','SOLUSDT'],{onlyCore:0});const so=E.scanRank(tk,10,20,['BTCUSDT','ETHUSDT','SOLUSDT','NOPEUSDT']);assert.deepEqual(so.pick.map(r=>r.s),['BTCUSDT','ETHUSDT','SOLUSDT']);assert.deepEqual(E.resolveWatch([{symbol:'BTCUSDT'},{symbol:'WTIUSDT'},{symbol:'NVDAUSDT'}]),['BTCUSDT','WTIUSDT']);assert.equal(sc.pick.length,10);assert.deepEqual(sc.pick.slice(0,3).map(r=>r.s),['BTCUSDT','ETHUSDT','SOLUSDT']);assert(sc.pick.every(r=>r.vol>=20e6));
console.log('all assertions passed');
// --- 15m, Sharpe, obsunięcie ---
{const now=Date.now(),K1=E.toK(gen(1,8800,90000,now)),K15=E.toK(gen(51,8700,90000,now,900000));
 const R=E.backtestSym(K1,now,K15);assert(R['15m']&&R['15m'].trend,'15m backtest');
 for(const tf of['15m','1h','4h'])for(const k of['trend','lvl','lvlT']){const m=R[tf][k];assert('sharpe'in m&&'ret'in m&&'ddp'in m&&'rr'in m,tf+k);if(m.n>5)assert(isFinite(m.sharpe)&&m.ddp>=0,tf+k+' vals')}
 console.log('15m',['trend','lvl','lvlT'].map(k=>`${k} n=${R['15m'][k].n} pf=${(R['15m'][k].pf||0).toFixed(2)} sh=${R['15m'][k].sharpe&&R['15m'][k].sharpe.toFixed(2)} ok=${R['15m'][k].val.ok}`).join(' | '));
 const H=3600000,t=now-100*H,P=[{sym:'X',dir:'LONG',status:'closed',t,te:t+H,pnl:50},{sym:'X',dir:'LONG',status:'closed',t:t+2*H,te:t+3*H,pnl:-100},{sym:'X',dir:'LONG',status:'closed',t:t+4*H,te:t+5*H,pnl:-60}];
 assert.equal(E.ddNow(P,now),160);E.CFG.maxDD=15;E.CFG.kapital=1000;
 assert.match(E.riskCheck({sym:'Y',dir:'LONG',et:now},P),/obsunięcie 160/);
 assert.equal(E.ddNow(P,now,t+4*H),60);assert.doesNotMatch(String(E.riskCheck({sym:'Y',dir:'LONG',et:now},P,t+4*H)),/obsunięcie/);
 console.log('15m/sharpe/dd assertions passed')}
