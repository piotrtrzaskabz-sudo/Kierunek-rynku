// deterministyczne świece syntetyczne (błądzenie z reżimami trendu)
function rng(seed){let s=seed>>>0;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296}}
function gen(seed,n,p0,endT,step){step=step||3600000;const r=rng(seed),K=[];let p=p0,drift=0;const t0=Math.floor(endT/step)*step-(n-1)*step;
  for(let i=0;i<n;i++){if(i%300===0)drift=(r()-.5)*0.002;const o=p,vol=0.006*(0.5+r());let h=o,l=o,c=o;
    for(let k=0;k<4;k++){c=c*(1+drift/4+(r()-.5)*vol);h=Math.max(h,c);l=Math.min(l,c)}h*=1+r()*0.002;l*=1-r()*0.002;
    K.push([String(t0+i*step),String(o),String(h),String(l),String(c),String(1000*(0.5+r()*(r()<.05?4:1)))]);p=c}return K}
module.exports={gen};
