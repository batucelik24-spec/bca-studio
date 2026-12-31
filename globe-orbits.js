// Coordinates are in globe radii, in the same rotated frame as the project sites.
const tau=2*Math.PI;
const saturate=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{const t=saturate(x);return t*t*(3-2*t)};

export function makeSky(canvas,sites){
  const ctx=canvas.getContext('2d');
  let seed=746159;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  // Give every particle an inclined orbital plane. Most hug the limb, with
  // only a few glints further out. The Earth hides the far side of the shell.
  const grains=Array.from({length:2650},()=>{
    const node=random()*tau,tilt=(random()-.5)*2.8;
    const r=1.008+.77*random()**2.1,light=random();
    return {
      r,phase:random()*tau,rate:(.041+.106*random())/r**1.5,
      x:Math.cos(node),z:Math.sin(node),tilt:Math.sin(tilt),flat:Math.cos(tilt),
      size:.62+.72*light+1.16*light**11,power:.17+.71*light**3
    };
  });
  const routes=[];
  let w,h,radius,scale,count,next=.45,previous='';
  function resize(size){
    w=canvas.clientWidth;h=canvas.clientHeight;
    if(!w||!h)return;
    const ratio=Math.min(Math.max(1.4,devicePixelRatio||1),2,2200/w);
    const pw=Math.round(w*ratio),ph=Math.round(h*ratio);
    if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph}
    ctx.setTransform(pw/w,0,0,ph/h,pw/2,ph/2);
    radius=size/2.11;
    scale=Math.min(1.4,Math.max(.8,size/600));
    count=Math.min(grains.length,Math.round(size*4.6));
  }
  function dust(lat,lon,time,above){
    const sl=Math.sin(lon),cl=Math.cos(lon),st=Math.sin(lat),ct=Math.cos(lat);
    ctx.fillStyle='#f6f6ff';
    for(let i=0;i<count;i++){
      const p=grains[i],a=p.phase+time*p.rate;
      const c=Math.cos(a)*p.r,s=Math.sin(a)*p.r;
      const ax=p.x*c+p.z*s*p.flat,az=p.z*c-p.x*s*p.flat;
      const x=ax*cl-az*sl,z=ax*sl+az*cl,y=s*p.tilt*ct-st*z;
      const d=x*x+y*y;
      if(d<=1.004||d>2.98)continue;
      const depth=z*ct+s*p.tilt*st;
      const fade=saturate((d-1.004)*35)*saturate((2.98-d)*.86)*saturate((above-y)*5);
      const light=.8+.2*Math.sin(5*p.phase+time*(.53+p.power));
      const alpha=fade*light*p.power*(depth<0 ? .69 : 1);
      if(alpha<.026)continue;
      const size=scale*p.size*(1+.14*depth);
      ctx.globalAlpha=alpha;
      ctx.beginPath();ctx.arc(x*radius,-y*radius,size*.53,0,tau);ctx.fill();
      if(p.power>.61){
        ctx.globalAlpha=alpha*.12;
        ctx.beginPath();ctx.arc(x*radius,-y*radius,size*1.35,0,tau);ctx.fill();
      }
    }
  }
  const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
  const near=(a,b)=>dot(a,b)>.994;
  function launch(time){
    let best=0,choice=null;
    for(let i=0;i<sites.length;i++)for(let j=i+1;j<sites.length;j++){
      const a=sites[i],b=sites[j],depth=Math.min(a.z,b.z);
      if(depth<.085)continue;
      const cosine=dot(a,b);
      if(cosine>.981||cosine<-.99)continue;
      const id=i+'-'+j;
      if(routes.some(r=>r.id===id))continue;
      // Prefer separate regions. When several cities share a skyline, let
      // two routes travel at different heights in opposite directions.
      const parallel=routes.filter(r=>(near(a,r.start)&&near(b,r.end))||(near(b,r.start)&&near(a,r.end)));
      if(parallel.length>=2)continue;
      const angle=Math.acos(cosine);
      const score=(id===previous ? .06 : 1)*(parallel.length ? .09 : 1)*(.3+depth)*Math.sqrt(angle)*(.15+random());
      if(score<=best)continue;
      best=score;
      choice={a,b,id,angle,other:parallel[0]};
    }
    if(!choice){next=time+.24;return}
    const {a,b,id,angle,other}=choice;
    const reverse=other?near(a,other.start):random()<.5;
    const low=other?!other.low:random()<.33;
    routes.push({start:reverse?b:a,end:reverse?a:b,id,angle,low,born:time,duration:2.5+angle*.55});
    previous=id;
    next=time+.92+random()*.58;
  }
  function link(route,time,above){
    const {start:a,end:b,angle,born,duration,low}=route;
    const t=(time-born)/duration;
    const visibility=smooth((Math.min(a.z,b.z)-.015)*7);
    // Spherical interpolation follows the shorter great circle. Raise the
    // middle of the path while keeping both ends on their original sites.
    const sine=Math.sin(angle);
    const midY=(a.y+b.y)/(2*Math.cos(angle/2));
    const clearance=Math.max(0,(above-.03)/Math.max(.1,midY)-1);
    const height=Math.min(.21,.04+.13*angle,clearance)*(low ? .54 : 1);
    const head=1-(1-saturate(t/.60))**1.48,tail=smooth((t-.66)/.34);
    const opacity=visibility*smooth(t/.12)*smooth((1-t)/.37);
    const steps=Math.ceil(104*(head-tail))+1;
    let x,y;
    ctx.beginPath();
    for(let i=0;i<=steps;i++){
      const u=tail+(head-tail)*i/steps;
      const r=radius*(1.007+height*Math.sin(Math.PI*u))/sine;
      const f=Math.sin(angle*(1-u))*r,g=Math.sin(angle*u)*r;
      x=f*a.x+g*b.x;y=-f*a.y-g*b.y;
      if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);
    }
    ctx.lineCap='round';
    ctx.lineWidth=scale*2.6;ctx.strokeStyle='#ffac71';ctx.globalAlpha=opacity*.14;ctx.stroke();
    ctx.lineWidth=Math.max(.83,scale*1.04);ctx.strokeStyle='#ffdec4';ctx.globalAlpha=opacity*.89;ctx.stroke();
    ctx.globalAlpha=opacity;
    ctx.fillStyle='#fff5e8';
    ctx.beginPath();ctx.arc(x,y,1.35*scale,0,tau);ctx.fill();
  }
  function render(lat,lon,time,above,still){
    if(!radius)return;
    ctx.clearRect(-w/2,-h/2,w,h);
    dust(lat,lon,time,above);
    if(!still){
      for(let i=routes.length-1;i>=0;i--){
        const r=routes[i];
        if(time-r.born>=r.duration||Math.min(r.start.z,r.end.z)<=.015)routes.splice(i,1);
      }
      if(routes.length<3&&time>=next)launch(time);
      for(const route of routes)link(route,time,above);
    }
    ctx.globalAlpha=1;
  }
  return {resize,render};
}
