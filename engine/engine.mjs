// Spiel-Engine "Ricochet 1.0.0", unverändert aus der Offline-Arena übernommen.
// Einzige Ergänzungen: Zählung der Abpraller-Treffer (bankHits) und encodeFrame für Replays.
// Diese Datei hat keine Abhängigkeiten und läuft im Browser wie im Server-Sandkasten.
const rules = Object.freeze({
  hz:30, decisionHz:10, duration:45, maxHP:3, tankRadius:13, tankSpeed:108,
  turretSpeed:5.4, bulletSpeed:290, bulletRadius:2, bulletLife:2.8,
  maxBounces:2, reload:0.7
});
const width=800, height=480, EPS=1e-7;
const collection=[
  {name:"Schaltwerk", spawn:[[78,102],[722,378]], walls:[
    [175,0,18,132],[175,114,114,18],[64,230,159,18],[64,230,18,110],
    [308,205,18,150],[308,205,136,18],[477,125,18,150],[372,257,123,18],
    [578,232,158,18],[718,140,18,110],[607,348,18,132],[510,348,115,18]
  ]},
  {name:"Kreuzgang", spawn:[[72,240],[728,240]], walls:[
    [135,88,151,18],[135,88,18,92],[135,374,151,18],[135,300,18,92],
    [514,88,151,18],[647,88,18,92],[514,374,151,18],[647,300,18,92],
    [310,231,180,18],[391,146,18,188]
  ]},
  {name:"Schleuse", spawn:[[75,77],[725,403]], walls:[
    [176,0,18,190],[176,172,118,18],[82,304,188,18],
    [365,99,18,111],[417,270,18,111],[530,158,188,18],
    [606,290,18,190],[506,290,118,18]
  ]},
  {name:"Innenhof", spawn:[[86,250],[714,230]], walls:[
    [175,52,18,113],[175,147,99,18],[175,315,18,113],[175,315,99,18],
    [526,147,99,18],[607,52,18,113],[526,315,99,18],[607,315,18,113],
    [354,195,92,18],[354,267,92,18]
  ]},
  {name:"Wechselspur", spawn:[[78,379],[722,101]], walls:[
    [100,112,185,18],[267,112,18,80],[130,290,145,18],[354,0,18,115],
    [390,190,18,100],[428,365,18,115],[525,172,145,18],
    [515,350,185,18],[515,288,18,80]
  ]}
];
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const angleDiff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
function rng(seed){
  let x=seed>>>0;
  return ()=>{x=(x+0x6D2B79F5)>>>0;let z=Math.imul(x^(x>>>15),1|x);
    z^=z+Math.imul(z^(z>>>7),61|z);return ((z^(z>>>14))>>>0)/4294967296;};
}
function schedule(seed,total){
  const random=rng(seed), matches=[];
  while(matches.length<total){
    const order=collection.map((_,i)=>i);
    for(let i=order.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
    for(const id of order){
      const original=collection[id], h=random()<.5, v=random()<.5, pairSeed=Math.floor(random()*4294967296);
      const walls=original.walls.map(([x,y,w,k])=>({x:h?width-x-w:x,y:v?height-y-k:y,w,h:k}));
      const starts=original.spawn.map(([x,y])=>({x:h?width-x:x,y:v?height-y:y})).sort((a,b)=>a.x-b.x);
      const arena={name:original.name,width,height,walls};
      for(let leg=0;leg<2 && matches.length<total;leg++) matches.push({pair:Math.floor(matches.length/2)+1,leg,seed:pairSeed,arena,starts});
      if(matches.length>=total)break;
    }
  }
  return matches;
}
function fresh(match){
  const tanks=[0,1].map(i=>{
    const p=match.starts[i^match.leg], q=match.starts[(1-i)^match.leg];
    const a=Math.atan2(q.y-p.y,q.x-p.x);
    return {x:p.x,y:p.y,vx:0,vy:0,bodyAngle:a,turretAngle:a,hp:rules.maxHP,
      coolTicks:0,shots:0,hits:0,selfHits:0,bankHits:0,lastShot:-99,lastHit:-99};
  });
  return {match,tick:0,tanks,bullets:[],effects:[],nextBullet:1,outcome:null};
}
function context(g,i){
  return {apiVersion:1,seed:g.match.seed,side:(i^g.match.leg)?"east":"west",arena:g.match.arena,rules};
}
function viewTank(t){
  return {x:t.x,y:t.y,vx:t.vx,vy:t.vy,bodyAngle:t.bodyAngle,turretAngle:t.turretAngle,hp:t.hp,cooldown:t.coolTicks/rules.hz};
}
function observe(g,i){
  return {tick:g.tick,time:g.tick/rules.hz,remaining:rules.duration-g.tick/rules.hz,
    self:viewTank(g.tanks[i]),enemy:viewTank(g.tanks[1-i]),
    bullets:g.bullets.map(b=>({id:b.id,x:b.x,y:b.y,vx:b.vx,vy:b.vy,
      owner:b.owner===i?"self":"enemy",bouncesLeft:b.left,life:b.ticksLeft/rules.hz}))};
}
// Each axis is swept independently so a tank can slide along a wall.
function slide(t,dx,dy,arena){
  const r=rules.tankRadius; let x=clamp(t.x+dx,r,width-r),y=t.y;
  for(const w of arena.walls){
    if(y<=w.y-r || y>=w.y+w.h+r) continue;
    if(dx>0 && t.x<=w.x-r+EPS && x>w.x-r) x=w.x-r;
    if(dx<0 && t.x>=w.x+w.w+r-EPS && x<w.x+w.w+r) x=w.x+w.w+r;
  }
  y=clamp(t.y+dy,r,height-r);
  for(const w of arena.walls){
    if(x<=w.x-r || x>=w.x+w.w+r) continue;
    if(dy>0 && t.y<=w.y-r+EPS && y>w.y-r) y=w.y-r;
    if(dy<0 && t.y>=w.y+w.h+r-EPS && y<w.y+w.h+r) y=w.y+w.h+r;
  }
  return {x,y};
}
function rectHit(x,y,dx,dy,l,t,r,b){
  let xl=-Infinity,xh=Infinity,yl=-Infinity,yh=Infinity;
  if(Math.abs(dx)<EPS){if(x<l || x>r)return null;}
  else{const a=(l-x)/dx,c=(r-x)/dx;xl=Math.min(a,c);xh=Math.max(a,c);}
  if(Math.abs(dy)<EPS){if(y<t || y>b)return null;}
  else{const a=(t-y)/dy,c=(b-y)/dy;yl=Math.min(a,c);yh=Math.max(a,c);}
  const n=Math.max(xl,yl), f=Math.min(xh,yh);
  if(n < -EPS || n>1+EPS || n>f+EPS || f<0)return null;
  return {u:clamp(n,0,1),flipX:xl>=yl-EPS,flipY:yl>=xl-EPS};
}
function firstWall(x,y,dx,dy,walls){
  let best=null;const r=rules.bulletRadius;
  function test(h){
    if(!h||h.u < -EPS||h.u>1+EPS)return;
    if(!best||h.u<best.u-EPS){best=h;return;}
    if(Math.abs(h.u-best.u)<EPS){best.flipX||=h.flipX;best.flipY||=h.flipY;}
  }
  if(dx>0)test({u:(width-r-x)/dx,flipX:true,flipY:false});
  if(dx<0)test({u:(r-x)/dx,flipX:true,flipY:false});
  if(dy>0)test({u:(height-r-y)/dy,flipX:false,flipY:true});
  if(dy<0)test({u:(r-y)/dy,flipX:false,flipY:true});
  for(const w of walls)test(rectHit(x,y,dx,dy,w.x-r,w.y-r,w.x+w.w+r,w.y+w.h+r));
  return best;
}
function circleHit(x,y,dx,dy,t){
  const ax=x-t.x,ay=y-t.y,r=rules.tankRadius+rules.bulletRadius;
  const c=ax*ax+ay*ay-r*r;if(c<=0)return 0;
  const a=dx*dx+dy*dy,b=ax*dx+ay*dy,disc=b*b-a*c;
  if(b>=0 || disc<0 || !a)return Infinity;
  const u=(-b-Math.sqrt(disc))/a;return u>=0 && u<=1?u:Infinity;
}
function effect(g,kind,x,y,owner){
  g.effects.push({kind,x,y,owner,tick:g.tick});
}
function moveBullet(g,b,damage){
  let rem=1/rules.hz;
  for(let pass=0;pass<=rules.maxBounces+1 && rem>EPS;pass++){
    const dx=b.vx*rem,dy=b.vy*rem,hit=firstWall(b.x,b.y,dx,dy,g.match.arena.walls);
    const times=g.tanks.map((t,i)=>i===b.owner && b.left===rules.maxBounces?Infinity:circleHit(b.x,b.y,dx,dy,t));
    const first=Math.min(...times);
    if(first<=1 && (!hit || first<hit.u-EPS)){
      b.x+=dx*first;b.y+=dy*first;
      times.forEach((time,i)=>{if(Math.abs(time-first)<EPS){damage[i]++;if(i===b.owner)g.tanks[i].selfHits++;else{g.tanks[b.owner].hits++;if(b.left<rules.maxBounces)g.tanks[b.owner].bankHits++;}}});
      effect(g,"hit",b.x,b.y,b.owner);return false;
    }
    if(!hit){b.x+=dx;b.y+=dy;break;}
    const u=clamp(hit.u,0,1);b.x+=dx*u;b.y+=dy*u;
    effect(g,"bounce",b.x,b.y,b.owner);
    if(b.left===0)return false;
    b.left--;if(hit.flipX)b.vx=-b.vx;if(hit.flipY)b.vy=-b.vy;
    b.x+=b.vx/rules.bulletSpeed*0.001;b.y+=b.vy/rules.bulletSpeed*0.001;rem*=1-u;
  }
  return --b.ticksLeft>0;
}
function step(g,actions){
  if(g.outcome)return;
  const proposed=g.tanks.map((t,i)=>{
    const a=actions[i], len=Math.max(1,Math.hypot(a.move.x,a.move.y));
    return slide(t,a.move.x/len*rules.tankSpeed/rules.hz,a.move.y/len*rules.tankSpeed/rules.hz,g.match.arena);
  });
  const overlap=Math.hypot(proposed[0].x-proposed[1].x,proposed[0].y-proposed[1].y)<2*rules.tankRadius;
  g.tanks.forEach((t,i)=>{
    const p=overlap?t:proposed[i], a=actions[i];
    t.vx=(p.x-t.x)*rules.hz;t.vy=(p.y-t.y)*rules.hz;t.x=p.x;t.y=p.y;
    if(Math.hypot(t.vx,t.vy)>1) t.bodyAngle+=clamp(angleDiff(Math.atan2(t.vy,t.vx),t.bodyAngle),-.28,.28);
    const slew=rules.turretSpeed/rules.hz;t.turretAngle+=clamp(angleDiff(a.aim,t.turretAngle),-slew,slew);
    t.turretAngle=Math.atan2(Math.sin(t.turretAngle),Math.cos(t.turretAngle));
    if(t.coolTicks>0)t.coolTicks--;
    if(a.fire && t.coolTicks===0){
      t.coolTicks=Math.round(rules.reload*rules.hz);t.shots++;t.lastShot=g.tick;
      g.bullets.push({id:g.nextBullet++,x:t.x,y:t.y,vx:Math.cos(t.turretAngle)*rules.bulletSpeed,
        vy:Math.sin(t.turretAngle)*rules.bulletSpeed,owner:i,left:rules.maxBounces,ticksLeft:Math.round(rules.bulletLife*rules.hz)});
    }
  });
  const damage=[0,0];g.bullets=g.bullets.filter(b=>moveBullet(g,b,damage));
  g.tanks.forEach((t,i)=>{if(damage[i]){t.hp=Math.max(0,t.hp-damage[i]);t.lastHit=g.tick;}});
  g.effects=g.effects.filter(e=>g.tick-e.tick<15);g.tick++;
  const [a,b]=g.tanks;
  if(!a.hp || !b.hp || g.tick>=rules.duration*rules.hz){
    g.outcome={winner:a.hp===b.hp?null:a.hp>b.hp?0:1,
      reason:!a.hp&&!b.hp?"Doppeltreffer":!a.hp||!b.hp?"K. o.":"Zeitlimit"};
  }
}

// Ein Bild des Spiels als flaches Zahlen-Array:
// [x*10, y*10, Rumpf*100, Turm*100, TP] je Panzer, danach [id, x*10, y*10, Winkel*100, Besitzer] je Geschoss.
function encodeFrame(g){
  const out=[];
  for(const t of g.tanks)out.push(Math.round(t.x*10),Math.round(t.y*10),Math.round(t.bodyAngle*100),Math.round(t.turretAngle*100),t.hp);
  for(const b of g.bullets)out.push(b.id,Math.round(b.x*10),Math.round(b.y*10),Math.round(Math.atan2(b.vy,b.vx)*100),b.owner);
  return out;
}

export {rules,schedule,fresh,context,observe,step,rng,encodeFrame,width,height};
