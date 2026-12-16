// Bot de non-régression d'Asymptote : joue de vraies parties et vérifie l'équilibrage.
// Usage : servir le dépôt sur le port 8765, puis `node tests/asymptote-bot.js`.
const {chromium}=require('playwright');
const URL=process.env.ASYM_URL||'http://localhost:8765/asymptote/index.html?debug';
const ALL=['affine','parab','sinus','log','abs','dirac','exp','integ','serie','deriv'];
const P={
 fresh:{b:{lib:1,geo:1,ana:0,comp:0,amphi:0,obs:0,wall:0,carr:0,pan:0,conc:0},up:{},sk:{},types:['affine','parab']},
 mid:{b:{lib:3,geo:4,ana:4,comp:0,amphi:3,obs:3,wall:2,carr:1,pan:0,conc:4},up:{gold:5,life:2,loot:5,int:2,crit:4,calc:2,mast:2},sk:{affine:3,parab:3,sinus:3,log:2},types:['affine','parab','sinus','log']},
 max:{b:{lib:5,geo:5,ana:5,comp:5,amphi:5,obs:5,wall:5,carr:5,pan:5,conc:5},up:{gold:10,life:5,loot:10,int:5,crit:10,calc:5,mast:5,zorn:3},sk:Object.fromEntries(ALL.map(k=>[k,5])),types:['affine','parab','sinus','log','abs','dirac']}};
// [profil, mode, rigueur, vérification, description]
const CASES=[
 ['fresh','exp',0,r=>r.wave===15,'un débutant gagne sa première expédition'],
 ['fresh','inf',0,r=>r.wave>=12&&r.wave<=24,'un débutant tient 12 à 24 vagues en infini'],
 ['mid','exp',4,r=>r.wave===15,'milieu de jeu : Rigueur 4 réussie'],
 ['mid','inf',0,r=>r.wave>=30&&r.wave<=50,'milieu de jeu : 30 à 50 vagues en infini'],
 ['max','exp',10,r=>r.wave>=10,'tout au maximum : la Rigueur 10 se joue (au moins 10 vagues)'],
 ['fresh','exp',3,r=>r.wave<15,'un débutant ne gagne pas en Rigueur 3'],
];
(async()=>{
 const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1280,height:720}})).newPage();
 const errs=[];p.on('pageerror',e=>errs.push(String(e)));
 await p.goto(URL);await p.waitForTimeout(1500);
 for(const id of ['city','play','tree','camp','opts']){await p.evaluate(id=>__show(id),id);await p.waitForTimeout(300)}
 let fail=0;
 if(errs.length){console.log('ERREURS JS :',errs);fail++}
 for(const [pr,mode,rig,ok,txt] of CASES){
  const cfg=Object.assign({},P[pr],{mode,rig});
  const r=await p.evaluate(cfg=>{
   const A=__asym,S=A.S;S.opts.calc=false;S.opts.mode=cfg.mode;S.opts.rig=cfg.rig;S.rig=cfg.rig?{'sinus:lycee':9}:{};cfg.b.conc=cfg.rig?Math.max(cfg.b.conc,4):cfg.b.conc;
   S.b=Object.assign({},cfg.b);S.up=Object.assign({},cfg.up);S.sk=Object.assign({},cfg.sk);
   S.towers=['affine','parab','abs','serie','dirac','sinus','exp','log','integ','deriv'];S.maps=['sinus','liss','spir','cub'];
   A.newGame('sinus',null,'lycee');const G=A.G;G.rs=12345;G.next=A.genWave(1);
   const TWc={affine:55,parab:80,sinus:80,log:70,exp:140,abs:100,serie:100,integ:150,deriv:120,dirac:170};
   const Rr={affine:2.7,parab:3,sinus:2.8,log:2,exp:2.4,abs:2.6,serie:1,integ:2.3,deriv:1.8,dirac:5.5};
   const spots=[];for(let x=.5;x<G.cols;x+=.5)for(let y=.5;y<G.rows;y+=.5)if(!__valid(x,y))spots.push([x,y]);
   const cov=(x,y,r)=>{let n=0;for(let i=0;i<G.P.length;i+=4){const q=G.P[i];if((q[0]-x)**2+(q[1]-y)**2<r*r)n++}return n};
   let ti=0,ticks=0;const maxT=A.capT();
   function spend(){for(let g=0;g<60;g++){const k=cfg.types[ti%cfg.types.length],cost=TWc[k];
     if(G.towers.length<maxT&&G.gold>=cost){let best=null,bv=-1;for(const[x,y]of spots){if(__valid(x,y))continue;const v=cov(x,y,Rr[k]);if(v>bv){bv=v;best=[x,y]}}if(!best)return;A.build(k,best[0],best[1]);ti++;continue}
     let t=null,tc=1e18;for(const o of G.towers){const c=Math.round(TWc[o.k]*.7*Math.pow(1.55,o.l-1));const can=[0,1,2].some(i=>!A.tierWhy(o,i))||A.buyLvl&&o.l<A.maxLvl(o.k);if(can&&c<tc){tc=c;t=o}}
     if(t&&G.gold>=tc){const a=t.id%3,b=(t.id+1)%3;if(A.buyTier(t,a)||A.buyTier(t,b)||A.buyLvl(t))continue}return}}
   while(G.state!=='over'&&G.wave<90){spend();A.launch();
    while(G.state==='run'){A.update(.05);ticks++;
     for(const e of G.en)if(e.df.boss&&!e.eq.tried){e.eq.tried=1;if(e.eqs){e.eqI++;if(e.eqI<e.eqs.length)e.eqWait=6}e.ar=0;e.hp-=e.max*(e.eqs?.25:.35);if(e.hp<=0)e.hp=1}
     if(ticks>3e6)break}}
   const res={wave:G.done,lives:G.lives,max:G.maxLives};if(G.state!=='over')A.endRun(true);return res},cfg);
  const good=ok(r);if(!good)fail++;
  console.log(`${good?'OK   ':'ÉCHEC'} ${txt} → ${r.wave} vagues, ${r.lives}/${r.max} vies`);
 }
 await b.close();
 if(fail){console.log(fail+' vérification(s) en échec');process.exit(1)}
 console.log('Tout est bon.')})();
