// Zeichnet das Spielfeld. Grafikstil aus der Offline-Arena übernommen, Quelle sind hier Replay-Bilder.
import { rng, rules } from "@/engine/engine.mjs";

const palettes=[
  {mid:"#478cdb",light:"#a1d1ff",shade:"#285684",dark:"#233b4e",ink:"#d6eaff"},
  {mid:"#dc6947",light:"#ffb390",shade:"#924831",dark:"#4b3730",ink:"#fff0dc"}
];
function box(c,x,y,w,h,r,fill){
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();
}
function polygon(c,points,color){
  c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);
  c.closePath();c.fillStyle=color;c.fill();
}
function line(c,x,y,u,v,color,size=1){
  c.strokeStyle=color;c.lineWidth=size;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
}
function tank(c,x,y,body,turret,index,scale=1,flash=0,hit=false){
  const p=palettes[index];c.save();c.translate(x,y);c.scale(scale,scale);
  c.save();c.rotate(body);
  box(c,-16,-10,36,26,5,"#1020173b");
  for(const side of [-1,1]){
    const ty=side<0?-13:7;box(c,-16.5,ty,32,6.5,2.5,p.dark);
    for(let k=-13;k<=12;k+=4.5)box(c,k,ty+.8,2.2,4.7,.6,"#84958a");
  }
  polygon(c,[[-14,-8],[-9,-11],[10,-11],[15,-7],[15,7],[10,11],[-10,11],[-14,7]],p.shade);
  polygon(c,[[-13,-7],[-9,-9],[9,-9],[13,-6],[13,6],[9,9],[-9,9],[-13,6]],hit?"#fff5d3":p.mid);
  line(c,-9,-8,8,-8,p.light,1.6);line(c,-10,7,8,7,p.shade,1.6);
  for(let k=0;k<3;k++)line(c,-10+k*2,-4,-10+k*2,4,p.dark,.9);
  c.restore();c.save();c.rotate(turret);
  box(c,5,-2.4,19,5.5,1.4,p.dark);box(c,8,-1.5,15,2,1,p.light);
  box(c,21.5,-3.1,4,6.2,1,p.dark);line(c,23,-2,23,1,p.mid,1);
  polygon(c,[[-7,-5],[-3,-8],[6,-7],[10,-3],[10,3],[5,7],[-4,7],[-7,4]],p.dark);
  polygon(c,[[-6,-4],[-3,-6],[5,-5],[8,-2],[8,2],[4,5],[-3,5],[-6,3]],hit?"#fff":p.mid);
  box(c,-3,-3,5,5,1.1,p.shade);line(c,-3,-4,3,-4,p.light,1.25);
  if(flash>0){
    polygon(c,[[24,-2],[29,-5],[28,-2],[36,0],[28,2],[29,5],[24,2]],"#fff6c2");
  }
  c.restore();c.restore();
}
export function portrait(canvas,index){
  const c=canvas.getContext("2d");c.clearRect(0,0,canvas.width,canvas.height);
  tank(c,40,33,-.32,-.50,index,1.7);
}
function staticField(c,match){
  const W=800,H=480;c.fillStyle="#c6c7ac";c.fillRect(0,0,W,H);
  c.save();c.translate(15,9);c.scale(.9625,.9625);
  const grad=c.createLinearGradient(0,0,W,H);grad.addColorStop(0,"#dee0c9");grad.addColorStop(.58,"#d0d3b7");grad.addColorStop(1,"#dedbc2");
  c.fillStyle=grad;c.fillRect(0,0,W,H);
  for(let x=0;x<=W;x+=20)line(c,x,0,x,H,x%100===0?"#84908054":"#8a977b2c",x%100===0?.9:.55);
  for(let y=0;y<=H;y+=20)line(c,0,y,W,y,y%100===0?"#84908054":"#8a977b2c",y%100===0?.9:.55);
  const random=rng(match.seed^0x8e597a);
  c.fillStyle="#62796118";for(let k=0;k<1200;k++){const x=random()*W,y=random()*H;c.fillRect(x,y,random()*1.3+.3,.7);}
  for(let x=50;x<W;x+=100)for(let y=50;y<H;y+=100){
    line(c,x-3,y,x+3,y,"#6d7d6563",.85);line(c,x,y-3,x,y+3,"#6d7d6563",.85);}
  // Vermaßung und dezente Startmarken bleiben hinter den Spielobjekten.
  c.font="bold 8px monospace";c.fillStyle="#5c6a577b";c.textAlign="left";
  for(let x=100;x<W;x+=100){line(c,x,1,x,5,"#74856a",1);c.fillText(String(x).padStart(3,"0"),x+4,10);}
  for(let y=100;y<H;y+=100){line(c,1,y,5,y,"#74856a",1);c.fillText(String(y),7,y-3);}
  match.starts.forEach((p,i)=>{
    c.save();c.translate(p.x,p.y);c.strokeStyle="#5e74645a";c.lineWidth=1;c.setLineDash([5,4]);
    c.beginPath();c.arc(0,0,30,0,2*Math.PI);c.stroke();c.setLineDash([]);
    for(const sign of [-1,1]){line(c,sign*31,0,sign*36,0,"#697b6399");line(c,0,sign*31,0,sign*36,"#697b6399");}
    c.font="bold 8px monospace";c.textAlign="center";c.fillStyle="#69745f";c.fillText(i?"OST":"WEST",0,42);c.restore();
  });
  for(const w of match.arena.walls){
    const x=w.x,y=w.y;c.fillStyle="#444e3e48";c.fillRect(x+3.8,y+5,w.w,w.h);
  }
  for(const w of match.arena.walls){
    const {x,y,w:ww,h}=w;c.fillStyle="#35443d";c.fillRect(x,y,ww,h);
    c.fillStyle="#596656";c.fillRect(x+1,y+1,ww-3,h-4);
    c.fillStyle="#717b67";c.fillRect(x+2,y+2,ww-4,2);
    line(c,x+2,y+2,x+2,y+h-2,"#808774",1);
    if(ww>h){for(let u=x+36;u<x+ww-5;u+=40){line(c,u,y+2,u,y+h-3,"#414e42",1.15);line(c,u+1.5,y+2,u+1.5,y+h-4,"#77806f",.8);}}
    else{for(let v=y+37;v<y+h-5;v+=40){line(c,x+2,v,x+ww-3,v,"#414e42",1.15);line(c,x+3,v+1.5,x+ww-3,v+1.5,"#77806f",.8);}}
    for(const [u,v] of [[x+4,y+5],[x+ww-5,y+h-6]]){c.fillStyle="#3e4c3e";c.fillRect(u,v,1.7,1.7);}
  }
  c.strokeStyle="#475943";c.lineWidth=2.8;c.strokeRect(0,0,W,H);
  for(const [cx,cy,sx,sy] of [[0,0,1,1],[W,0,-1,1],[0,H,1,-1],[W,H,-1,-1]]){
    line(c,cx,cy,cx+sx*16,cy,"#26382c",3);line(c,cx,cy,cx,cy+sy*16,"#26382c",3);}
  c.restore();
}

const lerp = (a, b, k) => a + (b - a) * k;
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

function readTank(f, i) {
  const o = i * 5;
  return { x: f[o] / 10, y: f[o + 1] / 10, body: f[o + 2] / 100, turret: f[o + 3] / 100, hp: f[o + 4] };
}

// Ein Zeichner je Canvas, der den statischen Hintergrund zwischenspeichert.
export function createPainter(canvas) {
  let background = null, forReplay = null;
  return function draw(replay, pos) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 2) return;
    const w = Math.round(rect.width * Math.min(window.devicePixelRatio || 1, 2)), h = Math.round(w * 0.6);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; background = null; }
    if (!background || forReplay !== replay) {
      background = document.createElement("canvas"); background.width = w; background.height = h;
      const bc = background.getContext("2d"); bc.scale(w / 800, h / 480);
      staticField(bc, { seed: replay.seed, starts: replay.starts, arena: { walls: replay.walls } });
      forReplay = replay;
    }
    const c = canvas.getContext("2d");
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(background, 0, 0);
    c.setTransform(w / 800, 0, 0, h / 480, 0, 0); c.translate(15, 9); c.scale(0.9625, 0.9625);

    const { frames, events, bots } = replay;
    const i = Math.min(frames.length - 1, Math.floor(pos)), k = Math.min(1, pos - i);
    const f = frames[i], n = frames[Math.min(frames.length - 1, i + 1)];

    const next = new Map();
    for (let j = 10; j < n.length; j += 5) next.set(n[j], j);
    for (let j = 10; j < f.length; j += 5) {
      const ang = f[j + 3] / 100, ux = Math.cos(ang), uy = Math.sin(ang), m = next.get(f[j]);
      let x = f[j + 1] / 10, y = f[j + 2] / 10;
      if (m !== undefined && n[m + 3] === f[j + 3]) { x = lerp(x, n[m + 1] / 10, k); y = lerp(y, n[m + 2] / 10, k); }
      else if (m !== undefined) { x += ux * k * 2; y += uy * k * 2; }
      line(c, x - ux * 15, y - uy * 15, x, y, f[j + 4] ? "#b95a358c" : "#306ba49c", 3.4);
      c.beginPath(); c.arc(x, y, 3.2, 0, Math.PI * 2); c.fillStyle = "#28372a"; c.fill();
      c.beginPath(); c.arc(x - 0.3, y - 0.3, 1.45, 0, Math.PI * 2); c.fillStyle = "#ffeb96"; c.fill();
    }
    const recent = events.filter(e => e[0] <= pos && pos - e[0] < 15);
    for (const t of [0, 1]) {
      const a = readTank(f, t), b = readTank(n, t), x = lerp(a.x, b.x, k), y = lerp(a.y, b.y, k);
      const body = turn(a.body, b.body, k), tur = turn(a.turret, b.turret, k);
      if (a.hp > 0) {
        const flash = recent.some(e => e[1] === 2 && e[4] === t && pos - e[0] < 3) ? 1 : 0;
        const hit = i > 3 && frames[i - 4][t * 5 + 4] > a.hp;
        tank(c, x, y, body, tur, t, 1, flash, hit);
      } else {
        c.save(); c.translate(x, y); c.rotate(body); box(c, -15, -11, 30, 22, 4, "#495044");
        line(c, -8, -6, 7, 6, "#c4b68f", 2); line(c, 7, -6, -8, 6, "#c4b68f", 2); c.restore();
      }
      const full = bots[t].name, label = full.length > 17 ? full.slice(0, 16) + "…" : full;
      c.font = "bold 10.8px monospace";
      const tag = Math.ceil(c.measureText(label).width) + 14, tx = Math.max(4, Math.min(796 - tag, x - tag / 2)), ty = y < 40 ? y + 21 : y - 36;
      box(c, tx, ty, tag, 15, 3, "#23352e"); c.fillStyle = palettes[t].light; c.fillRect(tx + 3, ty + 4, 2, 7);
      c.textAlign = "left"; c.fillStyle = "#f4f4e9"; c.fillText(label, tx + 8, ty + 10.9);
    }
    for (const [tick, kind, ex, ey] of recent) {
      if (kind === 2) continue;
      const age = (pos - tick) / 15, x = ex / 10, y = ey / 10, r = 2 + age * (kind ? 24 : 9);
      c.save(); c.globalAlpha = 1 - age; c.strokeStyle = kind ? "#fff1aa" : "#fff5ca"; c.lineWidth = 2.5 * (1 - age) + 0.5;
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
      for (let q = 0; q < 6; q++) {
        const a = q * Math.PI / 3 + tick * 0.4, ca = Math.cos(a), sa = Math.sin(a);
        line(c, x + ca * r, y + sa * r, x + ca * (r + 5), y + sa * (r + 5), "#715434", 1.7);
      }
      c.restore();
    }
  };
}

export const HZ = rules.hz;
