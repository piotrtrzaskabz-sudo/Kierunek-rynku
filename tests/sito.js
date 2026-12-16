const fs=require('fs'),html=fs.readFileSync(require('path').join(__dirname,'..','index.html'),'utf8');const m={exports:{}};new Function('module',html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1])(m);const E=m.exports,assert=require('assert');const {gen}=require('./gen.js');
const now=Date.now(),K1=E.toK(gen(3,8800,1000,now));
// permutacja: te same znaczniki czasu, ta sama rozgrzewka, ten sam rozkład zmian
const P=E.permK(K1,5);assert.equal(P.length,K1.length);assert.equal(P[E.WARM].c,K1[E.WARM].c);assert(P.every((k,i)=>k.t===K1[i].t&&k.h>=Math.max(k.o,k.c)-1e-9&&k.l<=Math.min(k.o,k.c)+1e-9));
const r=a=>a.slice(E.WARM+1).map((k,i)=>Math.log(k.c/a[E.WARM+i].c));const sd=a=>{const m=a.reduce((s,x)=>s+x,0)/a.length;return Math.sqrt(a.reduce((s,x)=>s+(x-m)**2,0)/a.length)};
console.log('sd zwrotów prawdziwe/permutacja',sd(r(K1)).toFixed(5),sd(r(P)).toFixed(5));
const K4=E.agg(K1,4*3600000,4);let t=Date.now();const res=E.backtestTF(K4,4*3600000,now);
for(const k of['trend','lvl','lvlT']){const mm=res[k];t=Date.now();const pt=E.permTest(K4,4*3600000,now,k,mm.net,100,1);const ro=E.robust(K4,4*3600000,now,k);
  console.log(k,'net',Math.round(mm.net),'perm p',pt.p.toFixed(3),'med',Math.round(pt.med),'| rob',ro.pos+'/'+ro.n,JSON.stringify(ro.nets),'|',Date.now()-t,'ms/100 perm 4h')}
assert.equal(E.CFG.maxHold,48);
t=Date.now();E.permTest(K1,3600000,now,'lvlT',0,20,1);console.log('1h: ',((Date.now()-t)/20).toFixed(0),'ms na wersję');
