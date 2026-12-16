// Język reguł badacza AI: walidacja, sygnały, zgodność testu z symulacją i brak zaglądania w przyszłość
const fs=require('fs'),path=require('path'),assert=require('assert');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');const m={exports:{}};
new Function('module',html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1])(m);const E=m.exports;const {gen}=require('./gen.js');
const good={id:'RsiBounce!',name:'Odbicie RSI',idea:'test',tfs:['1h','2h'],long:[{a:'rsi',op:'crossAbove',b:35},{a:'c',op:'>',b:'e200'}],short:[{a:'rsi@1',op:'>',b:70},{a:'rsi',op:'<',b:'rsi@1'}],stopATR:1.5,rr:2};
assert.equal(E.dslCheck(good).id,'rsibounce');
for(const bad of[{...good,tfs:['5m']},{...good,long:[{a:'eval',op:'>',b:1}]},{...good,long:[{a:'c',op:'==',b:1}]},{...good,stopATR:9},{...good,long:[],short:[]},{...good,long:[{a:1,op:'>',b:'c'}]}])
  assert.equal(E.dslCheck(bad),null,JSON.stringify(bad));
E.setAI([good,{...good,id:'only4h',tfs:['4h']}]);
assert.ok(E.STRATS.some(s=>s[0]==='ai_rsibounce'));
const K=gen(1,9000,100,Date.now()).map(r=>({t:+r[0],o:+r[1],h:+r[2],l:+r[3],c:+r[4],v:+r[5]}));
const I=E.indicators(K),last=K.length-2,fn=E.signals(I,E.WARM,last);
let n=0;for(let i=E.WARM;i<=last;i++)if(fn.ai_rsibounce(i))n++;assert.ok(n>10,'mało sygnałów '+n);
for(let i=E.WARM;i<=last;i++)assert.equal(fn.ai_only4h(i),null);
let bad=0;for(let r=0;r<30;r++){const i=E.WARM+50+Math.floor((last-E.WARM-60)*r/30),Ic=E.indicators(K.slice(0,i+1)),p=E.signals(Ic,E.WARM,i);
  const a=fn.ai_rsibounce(i),b=p.ai_rsibounce(i);if(JSON.stringify(a&&[a.dir,a.stop,a.target])!==JSON.stringify(b&&[b.dir,b.stop,b.target]))bad++}
assert.equal(bad,0,'sygnał zależy od przyszłych świec');
const res=E.backtestSym(K,Date.now(),[]);assert.ok(res['1h'].ai_rsibounce,'brak wyniku w Testerze');
const ls=E.liveSignals(K,I,last,K[last-500].t);assert.ok(ls.some(x=>x.k==='ai_rsibounce'));
E.setAI([]);assert.ok(!E.STRATS.some(s=>s[0].startsWith('ai_')));
console.log('ai ok: sygnałów',n,'| 1h PF',res['1h'].ai_rsibounce.pf&&res['1h'].ai_rsibounce.pf.toFixed(2));
