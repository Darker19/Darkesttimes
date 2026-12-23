// Scripts van de site (eerst stonden ze los in de HTML; als eigen bestand kan een strenge
// Content-Security-Policy losse scripts blokkeren). Elk stuk doet alleen iets als het element er is.
(() => {
const jaar = document.getElementById('year');
if (jaar) jaar.textContent = new Date().getFullYear();

// Mobiel menu: openen/sluiten, en sluiten na het kiezen van een link
const nav = document.querySelector(".nav");
const toggle = document.querySelector(".nav-toggle");
if (nav && toggle) {
const zetMenu = (open) => {
    nav.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", open);
    toggle.setAttribute("aria-label", open ? "Menu sluiten" : "Menu openen");
};
toggle.addEventListener("click", () => zetMenu(!nav.classList.contains("open")));
document.querySelectorAll(".nav-links a").forEach((a) => a.addEventListener("click", () => zetMenu(false)));
document.addEventListener("keydown", (e) => { if (e.key === "Escape") zetMenu(false); });
}

// Contactformulier: versturen zonder de pagina te verlaten (zonder JavaScript werkt het formulier ook)
const form = document.querySelector(".contact-form");
if (form) {
const status = form.querySelector(".form-status");
const knop = form.querySelector("button[type=submit]");
form.addEventListener("submit", async (e) => {
    e.preventDefault();
    knop.disabled = true;
    status.className = "form-status";
    status.textContent = "Bezig met versturen…";
    try {
        const res = await fetch(form.action, { method: "POST", body: new FormData(form), headers: { Accept: "application/json" } });
        const data = await res.json();
        status.textContent = data.bericht;
        status.classList.add(data.ok ? "ok" : "fout");
        if (data.ok) form.reset();
    } catch {
        status.textContent = "Versturen lukte even niet. Mail anders naar info@darkesttimes.nl.";
        status.classList.add("fout");
    }
    knop.disabled = false;
});
}
})();

// Magnetische gloed: één paarse gloed volgt de muis over de hele pagina.
// In de buurt van kaarten, knoppen en velden wordt hij naar het element toe getrokken,
// en eroverheen past hij zich aan het element aan en "plakt" hij er een beetje aan.
// Alleen met een muis; op telefoons en bij "minder beweging" staat hij uit.
(() => {
    const glow = document.querySelector(".cursor-glow");
    const metMuis = matchMedia("(hover: hover) and (pointer: fine)").matches;
    const rustig = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!glow || !metMuis || rustig) return;

    const magneten = [...document.querySelectorAll(".card, .gradient-btn, .btn, .nav-brand, .footer-links a, input, textarea")];
    const BEREIK = 110;     // vanaf deze afstand (px) begint een element te trekken
    const TREK = 0.35;      // hoe sterk de gloed vlak naast een element naar het midden gaat
    const VOLG_BINNEN = 0.25; // op een element volgt de gloed de muis nog maar een beetje
    const RUST = 280;       // grootte van de gloed als hij vrij zweeft
    const MAX = 560;        // grootste formaat op een groot element
    const SNELHEID = 0.16;  // 0–1: hoe snel de gloed bijtrekt (lager = meer naloop)

    const muis = { x: innerWidth / 2, y: innerHeight / 2 };
    const nu = { x: muis.x, y: muis.y, w: RUST, h: RUST };
    let bezig = false;

    function doel() {
        let beste = null, besteAfstand = Infinity;
        for (const el of magneten) {
            const r = el.getBoundingClientRect();
            // afstand van de muis tot de rand van het element (0 = erboven)
            const dx = Math.max(r.left - muis.x, 0, muis.x - r.right);
            const dy = Math.max(r.top - muis.y, 0, muis.y - r.bottom);
            const d = Math.hypot(dx, dy);
            if (d < besteAfstand) { besteAfstand = d; beste = r; }
        }
        if (!beste || besteAfstand > BEREIK) return { x: muis.x, y: muis.y, w: RUST, h: RUST, vast: false };

        const mx = beste.left + beste.width / 2, my = beste.top + beste.height / 2;
        if (besteAfstand === 0) {
            return {
                x: mx + (muis.x - mx) * VOLG_BINNEN,
                y: my + (muis.y - my) * VOLG_BINNEN,
                w: Math.min(beste.width + 70, MAX),
                h: Math.min(beste.height + 70, MAX),
                vast: true,
            };
        }
        const s = (1 - besteAfstand / BEREIK) ** 2 * TREK;
        return { x: muis.x + (mx - muis.x) * s, y: muis.y + (my - muis.y) * s, w: RUST, h: RUST, vast: false };
    }

    function stap() {
        const t = doel();
        for (const k of ["x", "y", "w", "h"]) nu[k] += (t[k] - nu[k]) * SNELHEID;
        glow.style.width = nu.w + "px";
        glow.style.height = nu.h + "px";
        glow.style.transform = `translate3d(${nu.x - nu.w / 2}px, ${nu.y - nu.h / 2}px, 0)`;
        glow.classList.toggle("vast", t.vast);

        const klaar = ["x", "y", "w", "h"].every((k) => Math.abs(t[k] - nu[k]) < 0.3);
        if (klaar) { bezig = false; return; }
        requestAnimationFrame(stap);
    }
    const start = () => { if (!bezig) { bezig = true; requestAnimationFrame(stap); } };

    addEventListener("mousemove", (e) => {
        muis.x = e.clientX; muis.y = e.clientY;
        glow.classList.add("zichtbaar");
        start();
    }, { passive: true });
    // bij scrollen verschuiven de elementen onder de muis
    addEventListener("scroll", start, { passive: true });
    document.documentElement.addEventListener("mouseleave", () => glow.classList.remove("zichtbaar"));
})();

// Venom-knop: zwart slijm grijpt de muisaanwijzer als die in de buurt van de knop komt.
// Trek je weg, dan rekken de draden uit en knappen ze één voor één.
// Zolang hij vastzit is de echte aanwijzer verborgen en tekenen we zelf een pijl, zodat er slijm overheen kan.
// Alleen met een muis; op telefoons en bij "minder beweging" is het een gewone knop.
(() => {
const knop=document.querySelector('.venom-knop');
if(!knop||!matchMedia('(hover: hover) and (pointer: fine)').matches||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
const inst={aantal:20,bereik:110,rek:120}; // aantal draden, vanaf welke afstand (px) hij grijpt, hoe ver hij rekt (px)
const RUIMTE=inst.bereik+inst.rek*1.55+40, N=15, wortel=document.documentElement;
const doek=document.createElement('canvas'), ctx=doek.getContext('2d');
doek.className='venom-doek';doek.setAttribute('aria-hidden','true');knop.parentElement.append(doek);
const klem=(x,a,b)=>Math.max(a,Math.min(b,x)), mix=(a,b,t)=>a+(b-a)*t, ras=(a,b)=>a+Math.random()*(b-a);
let W=0,H=0,K={x:0,y:0,w:0,h:0}, draden=[], stekels=[], druppels=[];
let muis=null, bezig=false, vorige=0, rest=0, volgende=0, pauze=0, wakker=0, hier=null;

// punt en richting op de rand van de pilvorm, s = afstand langs de rand
const omtrek=()=>2*(K.w-K.h)+Math.PI*K.h;
function plek(s){
  const r=K.h/2,hx=K.w/2-r,om=omtrek();s=((s%om)+om)%om;
  if(s<2*hx)return{x:K.x-hx+s,y:K.y-r,nx:0,ny:-1};
  if((s-=2*hx)<Math.PI*r){const a=s/r-Math.PI/2,nx=Math.cos(a),ny=Math.sin(a);return{x:K.x+hx+nx*r,y:K.y+ny*r,nx,ny}}
  if((s-=Math.PI*r)<2*hx)return{x:K.x+hx-s,y:K.y+r,nx:0,ny:1};
  s-=2*hx;const a=s/r+Math.PI/2,nx=Math.cos(a),ny=Math.sin(a);return{x:K.x-hx+nx*r,y:K.y+ny*r,nx,ny};
}
// dichtstbijzijnde plek op de rand; d = afstand (negatief = op de knop)
function rand(p){
  const r=K.h/2,hx=K.w/2-r,cx=klem(p.x,K.x-hx,K.x+hx),dx=p.x-cx,dy=p.y-K.y,l=Math.hypot(dx,dy)||1,nx=dx/l,ny=dy/l;
  let s;
  if(p.x>K.x+hx)s=2*hx+(Math.atan2(dy,dx)+Math.PI/2)*r;
  else if(p.x<K.x-hx){let a=Math.atan2(dy,dx);if(a<0)a+=2*Math.PI;s=4*hx+Math.PI*r+(a-Math.PI/2)*r}
  else s=dy<0?cx-K.x+hx:2*hx+Math.PI*r+K.x+hx-cx;
  return{d:l-r,s,nx,ny,x:cx+nx*r,y:K.y+ny*r};
}
const langs=(a,b)=>{const om=omtrek(),v=Math.abs(a-b)%om;return Math.min(v,om-v)};
// het doek ligt rond de knop, met genoeg ruimte voor de langste draad
function meet(){
  const k=knop.getBoundingClientRect(),o=knop.parentElement.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);
  W=k.width+2*RUIMTE;H=k.height+2*RUIMTE;doek.width=W*d;doek.height=H*d;ctx.setTransform(d,0,0,d,0,0);
  doek.style.width=W+'px';doek.style.height=H+'px';doek.style.left=k.left-o.left-RUIMTE+'px';doek.style.top=k.top-o.top-RUIMTE+'px';
  K={x:W/2,y:H/2,w:k.width,h:k.height};draden=[];druppels=[];
  const n=Math.round(omtrek()/13);stekels=Array.from({length:n},(_,i)=>({s:(i+ras(.1,.9))/n*omtrek(),l:Math.random()**2*18+6,b:ras(1.6,3.4),f:ras(0,6),er:0}));
  begin();
}

// ---- draden ----
function schiet(p){
  const s=hier.s+(Math.random()+Math.random()-1)*78, w=plek(s);
  if(w.nx*hier.nx+w.ny*hier.ny<.1)return;
  const x=w.x-w.nx*ras(1,5), y=w.y-w.ny*ras(1,5);
  draden.push({s,x,y,nx:w.nx,ny:w.ny,b:ras(1.5,3.3),stand:'schiet',t:0,duur:ras(.09,.24),slap:1.01+Math.random()**2*.3,L:4,
    max:inst.bereik+inst.rek*ras(.15,1),...greepplek(p,x),p:Array.from({length:N},()=>({x,y,ox:x,oy:y}))});
}
// lussen om de pijl: van links naar rechts, net buiten zijn omtrek
const LUS=[[-3.5,13,13,9.4],[-3,7.4,8,4.6],[1.8,18.6,11.6,15.2]], greep=LUS.map(()=>0), M=.8; // M = maat van de getekende pijl: samen met de rand ±17 px hoog, zoals de muis van Ricardo
// een draad pakt een lus beet; een paar lopen er voorlangs overheen naar de verre kant
function greepplek(p,x){
  const l=LUS[Math.random()*3|0],voor=draden.filter(D=>D.voor&&D.stand!=='terug').length<1&&Math.random()<.2,rechts=(x>p.x+5)!==voor;
  return{voor,dx:(rechts?l[2]:l[0])*M+ras(-.8,.8),dy:(rechts?l[3]:l[1])*M+ras(-.8,.8)};
}
function lus(p,i,voor,t){
  const u=klem(greep[i]*2-(voor?0:1),0,1);if(u<.04)return null;
  let[ax,ay,bx,by]=LUS[i].map(v=>v*M);if(K.x>p.x+5)[ax,ay,bx,by]=[bx,by,ax,ay];
  const w=Math.sin(t*4+i*2)*.5,cx=(ax+bx)/2,cy=(ay+by)/2+(voor?2.6:-3.4)+w;
  if(!voor)[ax,ay,bx,by]=[bx,by,ax,ay];
  const L=[],R=[],n=9;
  for(let k=0;k<=n;k++){const q=u*k/n,m=1-q,dx=2*m*(cx-ax)+2*q*(bx-cx),dy=2*m*(cy-ay)+2*q*(by-cy),l=Math.hypot(dx,dy)||1;
    const x=p.x+m*m*ax+2*m*q*cx+q*q*bx,y=p.y+m*m*ay+2*m*q*cy+q*q*by,d=.8-.3*Math.sin(Math.PI*q);
    L.push([x-dy/l*d,y+dx/l*d]);R.unshift([x+dy/l*d,y-dx/l*d])}
  const v=new Path2D();L.concat(R).forEach(([x,y],k)=>k?v.lineTo(x,y):v.moveTo(x,y));v.closePath();return{v};
}
function stap(D,p,dt){
  const P=D.p,punt=P[N-1];D.t+=dt;
  let doel=null;
  if(D.stand!=='terug'){
    const tx=p.x+D.dx,ty=p.y+D.dy,af=Math.hypot(tx-D.x,ty-D.y);
    if(D.stand==='schiet'){const u=klem(D.t/D.duur,0,1),e=1-(1-u)**2;doel={x:mix(D.x,tx,e),y:mix(D.y,ty,e)};D.L=af*e*mix(1,D.slap,u);if(u>=1)D.stand='vast'}
    else{doel={x:tx,y:ty};D.L=Math.max(af*.985,D.L+(af*D.slap-D.L)*dt*2.6)} // rekt meteen uit, krimpt langzaam: daardoor hangt hij slap als je terugkomt
  }else D.L*=Math.exp(-dt*(7+D.t*14));
  const rem=D.stand==='terug'?.9:.93;
  for(let i=1;i<N;i++){const q=P[i],vx=(q.x-q.ox)*rem,vy=(q.y-q.oy)*rem,duw=i<7?(7-i)*170:0;q.ox=q.x;q.oy=q.y;
    q.x+=vx+D.nx*duw*dt*dt;q.y+=vy+(D.ny*duw+(D.stand==='terug'?120:35))*dt*dt}
  const stuk=D.L/(N-1);
  for(let k=0;k<14;k++){
    P[0].x=D.x;P[0].y=D.y;if(doel){punt.x=doel.x;punt.y=doel.y}
    for(let i=0;i<N-1;i++){const a=P[i],b=P[i+1],dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy)||.001,f=(l-stuk)/l*.5;
      if(l<stuk&&D.stand==='vast'&&stuk-l<1)continue;
      a.x+=dx*f;a.y+=dy*f;b.x-=dx*f;b.y-=dy*f}
  }
  P[0].x=D.x;P[0].y=D.y;if(doel){punt.x=doel.x;punt.y=doel.y}
}
function knap(D,spat){
  D.stand='terug';D.t=0;
  if(spat){const q=D.p[N-1];druppels.push({x:q.x,y:q.y,vx:ras(-50,50)+(D.x-q.x)*.5,vy:ras(-60,20)+(D.y-q.y)*.5,r:ras(1,2.4),t:0})}
}
function pad(D){
  const P=D.p,L=[],R=[],af=Math.hypot(P[N-1].x-P[0].x,P[N-1].y-P[0].y),dun=klem(95/(af+25),.3,1);
  for(let i=0;i<N;i++){const a=P[Math.max(0,i-1)],b=P[Math.min(N-1,i+1)],l=Math.hypot(b.x-a.x,b.y-a.y)||1,s=i/(N-1);
    const d=klem(D.L/14,.25,1)*(D.b*dun*(1-s*.55)+D.b*1.5*Math.exp(-s*9))*(D.stand==='terug'?1-s*.7:1);
    const nx=-(b.y-a.y)/l*d,ny=(b.x-a.x)/l*d;L.push([P[i].x+nx,P[i].y+ny]);R.unshift([P[i].x-nx,P[i].y-ny])}
  const v=new Path2D(),A=L.concat(R);v.moveTo(...A[0]);
  for(let i=1;i<A.length;i++){const[x,y]=A[i],[z,w]=A[(i+1)%A.length];v.quadraticCurveTo(x,y,(x+z)/2,(y+w)/2)}
  v.closePath();
  const g=new Path2D();for(let i=1;i<N-3;i++)i>1?g.lineTo(mix(L[i][0],P[i].x,.6),mix(L[i][1],P[i].y,.6)):g.moveTo(L[i][0],L[i][1]);
  return{v,g};
}
function stekel(S,t,p){
  const w=plek(S.s),l=S.l*S.er,b=S.b*Math.min(1,S.er*1.5);
  let hx=w.nx,hy=w.ny;if(p){const dx=p.x-w.x,dy=p.y-w.y,m=Math.hypot(dx,dy)||1;hx+=dx/m*.7;hy+=dy/m*.7}
  const z=Math.sin(t*3+S.f)*l*.25,x=w.x-w.nx*2,y=w.y-w.ny*2,ex=x+hx*l-w.ny*z,ey=y+hy*l+w.nx*z,v=new Path2D();
  v.moveTo(x-w.ny*b*1.8,y+w.nx*b*1.8);v.quadraticCurveTo(x+w.nx*l*.35-w.ny*b*.3,y+w.ny*l*.35+w.nx*b*.3,ex,ey);
  v.quadraticCurveTo(x+w.nx*l*.35+w.ny*b*.3,y+w.ny*l*.35-w.nx*b*.3,x+w.ny*b*1.8,y-w.nx*b*1.8);v.closePath();return{v};
}
// eerst alle gloed, dan al het zwart: zo vloeien de draden in elkaar over
function verf(V,strak){
  ctx.lineJoin=ctx.lineCap='round';
  for(const[w,k]of strak?[[1,'#7a3cff']]:[[13,'#7a3cff12'],[6,'#7a3cff2e'],[1.7,'#8f5cffb0']]){ctx.lineWidth=w;ctx.strokeStyle=k;V.forEach(q=>ctx.stroke(q.v))}
  ctx.fillStyle='#050308';V.forEach(q=>ctx.fill(q.v));
  ctx.strokeStyle='#d8caff70';ctx.lineWidth=.8;V.forEach(q=>q.g&&ctx.stroke(q.g));
}
const PIJL=new Path2D('M0 0V17L4 13.2L6.7 19.4L9.4 18.3L6.8 12.2H12.4Z');
function wijzer(p){ctx.save();ctx.translate(p.x,p.y);ctx.scale(M,M);ctx.lineJoin='round';ctx.lineWidth=2;ctx.strokeStyle='#000';ctx.fillStyle='#fff';ctx.stroke(PIJL);ctx.fill(PIJL);ctx.restore()}

function beeld(nu){
  const dt=klem((nu-vorige)/1000,.001,.05),t=nu/1000;vorige=nu;
  let p=null,op=0;
  if(muis){const b=doek.getBoundingClientRect();p={x:muis.x-b.left,y:muis.y-b.top};hier=rand(p);if(!muis.elders)op=klem(1-(hier.d-inst.bereik)/80,0,1)}
  wakker+=(op-wakker)*(1-Math.exp(-dt*(op>wakker?9:4)));
  let beet=draden.filter(D=>D.stand!=='terug');
  if(!p||muis.elders)beet.forEach(D=>knap(D,true)); // muis weg, of boven een andere link of knop
  else{
    const opKnop=hier.d<0;
    // nieuwe draden schieten een voor een uit, alleen aan deze kant
    if(!opKnop&&hier.d<inst.bereik&&nu>pauze&&nu>volgende&&beet.length<inst.aantal){schiet(p);volgende=nu+ras(8,38)}
    let n=beet.length;
    for(const D of beet){
      const af=Math.hypot(p.x-D.x,p.y-D.y);
      if(opKnop){knap(D);n--}
      else if(hier.d<inst.bereik&&(langs(D.s,hier.s)>92||D.nx*hier.nx+D.ny*hier.ny<-.1)){knap(D);n--} // schuift mee langs de knop
      else if(af>(n===1?inst.bereik+inst.rek*1.55:D.max)){knap(D,true);n--} // de laatste houdt het langst vol
    }
  }
  beet=draden.filter(D=>D.stand!=='terug');
  // vaste stapgrootte, zodat het op elk scherm even snel beweegt
  rest=Math.min(rest+dt,.05);while(rest>=1/60){draden.forEach(D=>stap(D,p||{x:0,y:0},1/60));rest-=1/60}
  draden=draden.filter(D=>D.stand!=='terug'||D.L>3);
  druppels=druppels.filter(d=>{d.t+=dt;d.vy+=500*dt;d.x+=d.vx*dt;d.y+=d.vy*dt;return d.t<.7});
  const vast=beet.length>0;wortel.classList.toggle('venom-vast',vast);
  // hoe meer draden vastzitten, hoe meer lussen; de laatste draad houdt er één
  const om=Math.min(3,Math.ceil(beet.filter(D=>D.stand==='vast').length/3));
  greep.forEach((g,i)=>greep[i]=klem(g+(i<om?dt*5:-dt*9),0,1));
  // tekenen
  ctx.clearRect(0,0,W,H);const V=[],VOOR=[];
  if(hier)for(const S of stekels){const w=plek(S.s),kant=w.nx*hier.nx+w.ny*hier.ny;
    const doel=wakker*klem(1.4*Math.exp(-((langs(S.s,hier.s)/75)**2))-.12,0,1)*klem(.5+kant*1.4,0,1);
    S.er+=(doel-S.er)*(1-Math.exp(-dt*10));if(S.er>.04)V.push(stekel(S,t,p))}
  for(const D of draden)(D.voor&&D.stand==='vast'?VOOR:V).push(pad(D));
  if(vast)LUS.forEach((_,i)=>{const a=lus(p,i,false,t),b=i<1&&lus(p,i,true,t);a&&V.push(a);b&&VOOR.push(b)});
  for(const d of druppels){const v=new Path2D();v.arc(d.x,d.y,d.r*(1-d.t/.8),0,7);V.push({v})}
  if(V.length)verf(V);
  if(vast)wijzer(p);
  if(VOOR.length)verf(VOOR,true);
  // niets meer te zien en de muis is niet in de buurt: stoppen tot de volgende beweging
  bezig=op>0||V.length>0||wakker>.01;
  if(bezig)requestAnimationFrame(beeld);
}
function begin(){if(!bezig){bezig=true;vorige=performance.now();requestAnimationFrame(beeld)}}
const elders=el=>{const a=el?.closest?.('a, button, input, textarea, summary, .site-header');return!!a&&a!==knop};
addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;muis={x:e.clientX,y:e.clientY,elders:elders(e.target)};begin()},{passive:true});
// bij scrollen verschuift de pagina onder de muis
addEventListener('scroll',()=>{if(muis){muis.elders=elders(document.elementFromPoint(muis.x,muis.y));begin()}},{passive:true});
wortel.addEventListener('mouseleave',()=>{muis=null;begin()});
knop.addEventListener('click',()=>{pauze=performance.now()+1500});
new ResizeObserver(meet).observe(knop.parentElement);
new ResizeObserver(meet).observe(knop);
})();
