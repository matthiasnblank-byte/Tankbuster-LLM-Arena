TankArena.register({
  apiVersion: 1,
  name: "Vektor",
  version: "1.0",
  create: function (ctx) {
    function demoBrain(ctx,style){
      const arena=ctx.arena,R=ctx.rules, orbit=style==="orbit",step=20;
      const cols=Math.floor(arena.width/step),rows=Math.floor(arena.height/step);
      const walls=arena.walls,pad=R.tankRadius+2;
      const pts=Array.from({length:cols*rows},(_,i)=>({x:(i%cols+.5)*step,y:(Math.floor(i/cols)+.5)*step}));
      function clearPoint(x,y){return x>=pad && y>=pad && x<=arena.width-pad && y<=arena.height-pad &&
        !walls.some(w=>x>w.x-pad && x<w.x+w.w+pad && y>w.y-pad && y<w.y+w.h+pad);}
      const free=pts.map(p=>clearPoint(p.x,p.y));
      const neighbors=pts.map((p,i)=>free[i]?[i-1,i+1,i-cols,i+cols].filter(j=>free[j]&&Math.abs(pts[j].x-p.x)<=step):[]);
      const near=(p)=>{let k=-1,b=Infinity;for(let i=0;i<pts.length;i++){if(!free[i])continue;
        const q=pts[i],d=(q.x-p.x)**2+(q.y-p.y)**2;if(d<b){k=i;b=d;}}return k;};
      function visible(a,b){
        const n=Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)/8);
        for(let k=1;k<n;k++){const x=a.x+(b.x-a.x)*k/n,y=a.y+(b.y-a.y)*k/n;
          if(walls.some(w=>x>w.x-2&&x<w.x+w.w+2&&y>w.y-2&&y<w.y+w.h+2))return false;}
        return true;
      }
      let route=[],lastPlan=-999;const phase=ctx.random()*Math.PI*2;
      function plan(a,b){
        const start=near(a),end=near(b);if(start<0||end<0)return [];
        const prev=new Int16Array(pts.length).fill(-1),q=[start];prev[start]=start;
        for(let k=0;k<q.length && prev[end]<0;k++){const i=q[k];for(const j of neighbors[i]){
          if(prev[j]>=0)continue;prev[j]=i;q.push(j);}}
        if(prev[end]<0)return [];
        const path=[];for(let i=end;i!==start;i=prev[i])path.push(pts[i]);return path.reverse();
      }
      return function act(s){
        const a=s.self,b=s.enemy,dx=b.x-a.x,dy=b.y-a.y,d=Math.max(1,Math.hypot(dx,dy));
        const seen=visible(a,b);let x=0,y=0;
        if(!seen){
          if(s.tick-lastPlan>=18||!route.length){route=plan(a,b);lastPlan=s.tick;}
          while(route.length && Math.hypot(route[0].x-a.x,route[0].y-a.y)<10)route.shift();
          const next=route[0]||b;x=next.x-a.x;y=next.y-a.y;
        }else{
          route=[];const dir=Math.sin(s.time*(orbit?.68:.46)+phase)>=0?1:-1;
          const radial=Math.max(-1,Math.min(1,(d-(orbit?198:122))/74));
          x=radial*dx/d-dir*dy/d*(orbit?1:.48);y=radial*dy/d+dir*dx/d*(orbit?1:.48);
          if(!clearPoint(a.x+x*22,a.y+y*22)){x=radial*dx/d+dir*dy/d;y=radial*dy/d-dir*dx/d;}
        }
        const len=Math.hypot(x,y)||1,aim=Math.atan2(dy+b.vy*(orbit?.18:.06),dx+b.vx*(orbit?.18:.06));
        return {move:{x:x/len,y:y/len},aim,fire:seen && Math.cos(aim-a.turretAngle)>.96};
      };
    }
    return demoBrain(ctx, "vector");
  }
});
