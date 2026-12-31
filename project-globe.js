import {makeTerrain} from './globe-terrain.js?v=7';
import {makeSky} from './globe-orbits.js?v=5';

// The markers represent cities (or the state for Torii), not building sites.
const places = [
  ['Abu Dabi','Abu Dhabi','BAE','UAE',24.45,54.38,['ALJ']],
  ['Ankara','Ankara','Türkiye','Türkiye',39.93,32.86,['AUL']],
  ['Kahramanmaraş','Kahramanmaraş','Türkiye','Türkiye',37.58,36.94,['ALT']],
  ['Kobe','Kobe','Japonya','Japan',34.69,135.20,['WA']],
  ['New Jersey','New Jersey','ABD','USA',40.1,-74.7,['TOR']],
  ['Samsun','Samsun','Türkiye','Türkiye',41.29,36.33,['STC','SOC','HUB']],
  ['Taşkent','Tashkent','Özbekistan','Uzbekistan',41.31,69.28,['OPR','TAS']]
];
const rad=Math.PI/180, clamp=(x,min,max)=>Math.max(min,Math.min(x,max));
export function createGlobe(stage,{projects,portfolioMedia,fp,texture,entry}){
  const en=document.documentElement.lang==='en';
  const cities=places.map(([tr,eng,ct,ce,lat,lon,ids])=>({
    label:en?eng+', '+ce:tr+', '+ct, lat:lat*rad, lon:lon*rad, site:{x:0,y:0,z:0,heat:0},
    works:ids.map(code=>projects.find(p=>p.code===code&&!p.hidden)).filter(Boolean)
  })).filter(city=>city.works.length);
  const sites=cities.map(city=>city.site);
  const motion=matchMedia('(prefers-reduced-motion:reduce)');
  const compact=matchMedia('(max-width:700px),(max-height:480px)');
  const $=selector=>stage.querySelector(selector);
  stage.parentNode.setAttribute('aria-label',en?'Project globe':'Proje küresi');
  stage.insertAdjacentHTML('afterbegin',`
    <div class="atlas-orb" aria-hidden="true">
      <canvas></canvas><canvas class="atlas-echo"></canvas><canvas class="atlas-sky"></canvas>
    </div>
    <svg class="atlas-leader" aria-hidden="true"><path pathLength="1"/></svg>
    <div class="atlas-pins"></div>
    <section class="atlas-pop" aria-live="polite" hidden></section>`);
  const orb=$('.atlas-orb'),canvas=$('.atlas-orb canvas'),echo=$('.atlas-echo'),pop=$('.atlas-pop');
  const leader=$('.atlas-leader path');
  let activeLink=null;
  const reflection=echo.getContext('2d');
  const sky=makeSky($('.atlas-sky'),sites);
  let seconds=0,scatter=0,arrival=0,cohesion=1;
  function setCohesion(value,surface=1){
    const t=clamp((value-.05)/.36,0,1);
    const next=surface*(1-t*t*(3-2*t));
    if(next!==cohesion){
      cohesion=next;
      orb.style.setProperty('--cohesion',cohesion);
    }
  }
  const code=new URLSearchParams(location.search).get('place');
  const origin=cities.find(city=>city.works.some(p=>p.code===code));
  const home=origin?{lat:origin.lat,lon:origin.lon}:{lat:11*rad,lon:-45*rad};
  let lat=home.lat,lon=home.lon,zoom=1,targetZoom=1,target=null;
  let width,height,cx,cy,size,terrain,running=false,frame=0,last=0,hold=0;
  let faded=false,lastEcho=0;
  let selected=null,region=[],press=null,speed=0,leaveTimer,pointer=null,dirty=true;
  texture.fetchPriority='high';
  texture.decode().then(()=>makeTerrain(canvas,texture,sites)).then(model=>{
    terrain=model;
    if(running)measure();
  }).catch(error=>{
    entry.stop();
    console.error('Globe unavailable',error);
    if(embedded())stage.parentNode.hidden=true;
    stage.parentNode.setAttribute('aria-label',en?'Globe unavailable':'Küre yüklenemedi');
  });
  for(const city of cities){
    const dot=document.createElement('button');
    dot.className='atlas-dot';dot.type='button';
    dot.setAttribute('aria-label',city.label);
    dot.setAttribute('aria-expanded','false');
    $('.atlas-pins').append(dot);
    city.dot=dot;
    dot.onfocus=()=>focusCity(city);
    dot.onclick=()=>{
      if(selected!==city)focusCity(city);
      if(city.links.length===1)city.links[0].click();
      else city.links[0].focus({preventScroll:true});
    };
    city.links=city.works.map(p=>{
      const link=document.createElement('a'),img=new Image();
      link.className='atlas-choice';
      link.href='#p-'+p.code;
      link.onpointerenter=link.onfocus=()=>{activeLink=link;connectPreview()};
      const src=p.thumb||p.img,variants=portfolioMedia[src]?.variants;
      link.setAttribute('aria-label',window.BCA_I18N?.t(p.name)??p.name);
      img.alt='';img.decoding='async';img.style.objectPosition=fp(src);
      img.src=variants?.find(([,w])=>w>=480)?.[0]||src;
      link.append(img);
      return link;
    });
  }
  // The region itself warms up. Keep the keyboard targets transparent.
  function reveal(at=null){
    pointer=at;wake();
  }
  function heatSpots(dt){
    let changing=false;
    for(const city of cities){
      const d=pointer?Math.hypot(pointer.x-city.x,pointer.y-city.y):Infinity;
      const goal=city===selected?1:city.visible?clamp(1-d/76,0,.72):0;
      const site=city.site;
      if(site.heat===goal)continue;
      site.heat=motion.matches||Math.abs(goal-site.heat)<.006?goal:
        site.heat+(goal-site.heat)*(1-Math.exp(-dt/100));
      dirty=true;changing=true;
    }
    return changing;
  }
  function close(){
    keep();
    if(selected){
      selected.dot.setAttribute('aria-expanded','false');
      selected=null;region=[];pop.hidden=true;activeLink=null;
      leader.removeAttribute('d');
      hold=performance.now()+720;
      stage.dataset.over='';
    }
    reveal();
  }
  function preview(city,nearby=false){
    keep();
    if(selected===city&&(!target||region.length===1))return;
    if(selected)selected.dot.setAttribute('aria-expanded','false');
    selected=city;speed=0;
    city.dot.setAttribute('aria-expanded','true');
    // Keep the images in place while the pointer crosses nearby cities.
    activeLink=null;
    if(nearby&&region.includes(city)){connectPreview();reveal();return}
    region=[city];
    if(nearby)for(const other of cities){
      if(other===city||!other.visible)continue;
      const d=Math.hypot(other.x-city.x,other.y-city.y);
      const a=city.site,b=other.site;
      if(d<26&&Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.09)region.push(other);
    }
    const links=region.flatMap(item=>item.links);
    pop.setAttribute('aria-label',region.map(item=>item.label).join(' · '));
    links.forEach((link,index)=>link.style.setProperty('--order',index));
    pop.replaceChildren(...links);
    pop.hidden=false;pop.scrollTop=0;placePreview();reveal();
  }
  // Draw one leader to the nearest visible image, following the active card.
  function connectPreview(){
    const source=region.find(city=>city.links.includes(activeLink))||selected;
    if(!source?.visible||pop.hidden){leader.removeAttribute('d');return}
    const {x,y}=source;
    const first=pop.firstElementChild;
    const l=pop.offsetLeft+first.offsetLeft,t=pop.offsetTop+first.offsetTop;
    const r=l+first.offsetWidth,b=t+pop.clientHeight-2*first.offsetTop;
    let endX,endY,elbowX,elbowY;
    if(x<l||x>r){
      const dir=x<l?1:-1;
      const center=a=>pop.offsetTop+a.offsetTop+a.offsetHeight/2-pop.scrollTop;
      const cards=Array.from(pop.children);
      const closest=cards.reduce((a,c)=>Math.abs(center(c)-y)<Math.abs(center(a)-y)?c:a);
      endY=clamp(center(activeLink||closest),t+12,b-12);
      endX=dir>0?l-5:r+5;
      elbowX=endX-dir*Math.min(16,Math.abs(endX-x)*.3);elbowY=endY;
      pop.style.setProperty('--anchor',dir>0?'left center':'right center');
    }else{
      const dir=y<t?1:-1;
      endX=(l+r)/2;endY=dir>0?t-5:b+5;
      elbowX=endX;elbowY=endY-dir*Math.min(16,Math.abs(endY-y)*.3);
      pop.style.setProperty('--anchor',dir>0?'center top':'center bottom');
    }
    leader.setAttribute('d',`M${x} ${y} L${elbowX} ${elbowY} L${endX} ${endY}`);
  }
  pop.addEventListener('scroll',connectPreview,{passive:true});
  function placePreview(){
    if(!selected)return;
    const {x,y}=target?{x:cx,y:cy}:selected;
    const mobile=compact.matches,n=pop.childElementCount;
    const gap=mobile?15:18;
    const box=stage.getBoundingClientRect();
    const arch=embedded()?stage.closest('main'):null;
    const reserved=arch?Math.max(arch.querySelector('header').getBoundingClientRect().bottom,
      arch.querySelector('.page-head h1').getBoundingClientRect().bottom):0;
    const top=14+Math.max(0,reserved-box.top),bottom=Math.min(height,innerHeight-box.top)-14;
    // Place one column inside the visible part of the globe, preserving the
    // clearance between the outline of one image and the next.
    const room=(bottom-top-(n-1)*gap)/n;
    const preferred=n===1?(mobile?225:270):n<=3?208:182;
    const w=Math.floor(Math.min(preferred,Math.max(96,room*1.7),mobile&&n===1?width*.62:width*.5-36));
    pop.style.width=w+'px';
    pop.style.setProperty('--gap',gap+'px');
    pop.style.setProperty('--thumb-max',Math.max(40,Math.floor(room))+'px');
    // On a short or partially scrolled viewport, leave every link reachable.
    const scroll=room<40;
    pop.classList.toggle('scrollable',scroll);
    const rows=Math.max(1,Math.floor((bottom-top+gap)/(40+gap)));
    pop.style.maxHeight=scroll?(rows*(40+gap)-gap)+'px':'';
    const h=pop.clientHeight-2*pop.firstElementChild.offsetTop;
    if(mobile&&n===1&&Math.max(y-top,bottom-y)>h+32){
      pop.style.left=(width-w)/2+'px';
      pop.style.top=(y-top>bottom-y?top:bottom-h)+'px';
      connectPreview();
      return;
    }
    // Pick the side that leaves neighbouring locations reachable.
    const radius=size*zoom/2.11;
    const gapRight=mobile?32:clamp(cx+radius+22-x,38,105);
    const gapLeft=mobile?32:clamp(x-(cx-radius-22),38,105);
    const spots=[[x+gapRight,y-h/2],[x-w-gapLeft,y-h/2],[x-w/2,y+38],[x-w/2,y-h-38]];
    if(x<cx)[spots[0],spots[1]]=[spots[1],spots[0]];
    let best=Infinity;
    for(const [px,py] of spots){
      const l=clamp(px,14,width-w-14),t=clamp(py,top,bottom-h);
      let cost=Math.abs(l-px)+Math.abs(t-py);
      // Prefer the clear space beside the sphere when there is room.
      if(!mobile)cost+=Math.max(0,radius+w/2-Math.abs(l+w/2-cx))*.75;
      for(const other of cities){
        if(!other.visible)continue;
        if(other.x>l-30&&other.x<l+w+30&&other.y>t-30&&other.y<t+h+30)
          cost+=other===selected?5000:350;
      }
      if(cost<best){
        best=cost;
        pop.style.left=l+'px';pop.style.top=t+'px';
      }
    }
    connectPreview();
  }
  function focusCity(city){
    speed=0;
    const delta=Math.atan2(Math.sin(city.lon-lon),Math.cos(city.lon-lon));
    target={lat:city.lat,lon:lon+delta};
    preview(city);wake();
  }
  function fadeScene(){
    const progress=embedded()?clamp(scrollY/Math.max(1,height),0,1):0;
    // The fixed stage fades out before its parent leaves the viewport.
    // Sleep in this interval and refresh immediately on the way back.
    if(faded!==(progress===1)){
      faded=progress===1;
      if(!faded){dirty=true;last=0;wake()}
    }
    // Use scroll position rather than time so the field reforms on the way back.
    scatter=motion.matches?0:Math.min(1,progress/.78);
    if(scatter>0||motion.matches)arrival=0;
    setCohesion(scatter);
    stage.style.opacity=String((1-progress)**(motion.matches?2:1.65));
    const inert=progress>.22||cohesion<.6;
    if(stage.inert!==inert)stage.inert=inert;
    if(progress>0&&!press){
      if(selected)close();
      hold=0;
    }
  }
  window.addEventListener('scroll',()=>{if(running&&embedded())fadeScene()},{passive:true});
  function measure(){
    if(!running)return;
    if(embedded()){
      const rect=stage.parentNode.getBoundingClientRect();
      stage.style.setProperty('--scene-top',(rect.top+scrollY)+'px');
      stage.style.setProperty('--scene-height',rect.height+'px');
      stage.classList.add('measured');
    }
    width=stage.clientWidth;height=stage.clientHeight;
    fadeScene();
    cx=width/2;cy=orb.offsetTop;
    size=orb.offsetWidth;
    if(size>0&&terrain){
      // Give the grains room to travel without resizing the globe or its hit targets.
      const span=embedded()?clamp(width/size,1,4):1;
      canvas.style.width=span*100+'%';
      terrain.resize(size,span);
      sky.resize(size);
      // Only copy the visible upper section, from the same rendered frame.
      // The reflection is cropped, blurred and much dimmer than the globe.
      const w=Math.min(768,canvas.height);
      const h=Math.min(w,Math.max(1,Math.ceil(w*((height-cy)/.75-size*.58)/(size*1.96))));
      if(echo.width!==w||echo.height!==h){echo.width=w;echo.height=h}
    }
    lastEcho=0;dirty=true;wake();
  }
  const resize=new ResizeObserver(measure);
  resize.observe(stage.parentNode);resize.observe(orb);
  resize.observe(stage.closest('main').querySelector('.page-head'));
  function project(){
    const radius=size*zoom/2.11;
    const sin=Math.sin(lat),cos=Math.cos(lat);
    for(const city of cities){
      const dx=city.lon-lon,c=Math.cos(city.lat),s=Math.sin(city.lat);
      const z=c*Math.cos(dx),depth=sin*s+cos*z;
      const site=city.site;
      site.x=c*Math.sin(dx);site.y=cos*s-sin*z;site.z=depth;
      city.x=cx+radius*site.x;city.y=cy-radius*site.y;
      city.visible=depth>.07&&city.x>9&&city.x<width-9&&city.y>10&&city.y<height-10;
      // Hit testing and the preview leader use exact coordinates. Only move
      // the transparent keyboard button when it crosses a screen pixel.
      const left=Math.round(city.x)-18,top=Math.round(city.y)-18;
      if(left!==city.left||top!==city.top){
        city.left=left;city.top=top;
        city.dot.style.transform=`translate3d(${left}px,${top}px,0)`;
      }
    }
  }
  function wake(){
    if(running&&!faded&&!frame&&!document.hidden)frame=requestAnimationFrame(draw);
  }
  function draw(time){
    frame=0;
    if(!running||faded||document.hidden)return;
    if(time-last<(terrain?.software?31:15)){wake();return}
    // Keep the initial shader warm-up, then let the opaque title animate
    // alone until the first grains actually leave the letters.
    if(entry.word?.ready&&entry.word.phase===0){last=time;wake();return}
    const dt=Math.min(80,time-last||16);last=time;
    const smooth=motion.matches?1:1-Math.exp(-dt/100);
    const turning=!motion.matches&&!selected&&!press;
    if(target){
      lat+=(target.lat-lat)*smooth;lon+=(target.lon-lon)*smooth;
      if(Math.abs(target.lon-lon)+Math.abs(target.lat-lat)<.0007){
        lat=target.lat;lon=target.lon;target=null;
      }
      dirty=true;
    }else if(turning){
      if(Math.abs(speed)>.000005){lon+=speed*dt;speed*=Math.exp(-dt/210);dirty=true}
      else if(time>hold){lon+=dt*.000070;dirty=true}
    }
    if(zoom!==targetZoom){
      zoom+=(targetZoom-zoom)*smooth;
      if(Math.abs(zoom-targetZoom)<.001)zoom=targetZoom;
      orb.style.setProperty('--zoom',zoom);
      dirty=true;
    }
    if(dirty&&size){project();placePreview()}
    const heating=heatSpots(dt);
    const moving=terrain&&!motion.matches;
    if((dirty||moving)&&size){
      if(terrain){
        if(moving)seconds+=dt*.001;
        // Meet the first light particles at their current spread, then settle
        // the actual coastline. Scrolling and dragging always take precedence.
        if(stage.classList.contains('entering')){
          const amount=entry.handoff();
          arrival=moving&&!scatter&&!press?Math.sqrt(amount):0;
        }
        const spread=Math.max(scatter,arrival*arrival);
        const word=entry.word;
        const firstWordFrame=word&&!word.ready;
        if(firstWordFrame)terrain.bindWord(word,lat,lon,orb.getBoundingClientRect());
        const phase=word&&!scatter?word.phase:1;
        // Let the grains form the silhouette before easing in the relief, routes
        // and reflection. The same field keeps rotating after the title leaves.
        const u=clamp((phase-.63)/.37,0,1);
        setCohesion(spread,u*u*(3-2*u));
        terrain.render(lat,lon,sites,seconds,spread,cohesion,phase);
        if(word)word.ready=true;
        arrival=Math.max(0,arrival-dt/1370);
        if(cohesion>0||firstWordFrame)sky.render(lat,lon,seconds,cy*2.11/(size*zoom),motion.matches);
        // A canvas-to-canvas copy can synchronize the GPU with the main
        // thread. Refresh the soft reflection at half rate during slow spin.
        const refreshEcho=!lastEcho||time-lastEcho>=31||!moving||press||target||Math.abs(speed)>.000005||zoom!==targetZoom;
        if(refreshEcho&&(cohesion>0||firstWordFrame)&&cy+size*zoom*.63<height){
          const d=canvas.height;
          reflection.drawImage(canvas,(canvas.width-d)/2,0,d,d*echo.height/echo.width,0,0,echo.width,echo.height);
          lastEcho=time;
        }
        if(!orb.classList.contains('ready'))orb.classList.add('ready');
      }
      dirty=false;
    }
    if(moving||target||heating||zoom!==targetZoom)wake();
  }
  function reset(){
    close();speed=0;
    target={lat:home.lat,lon:lon+Math.atan2(Math.sin(home.lon-lon),Math.cos(home.lon-lon))};
    targetZoom=1;hold=performance.now()+2400;wake();
  }
  const embedded=()=>document.documentElement.dataset.view==='architecture';
  const point=e=>{
    const box=stage.getBoundingClientRect();
    return {x:e.clientX-box.left,y:e.clientY-box.top};
  };
  const inside=({x,y})=>Math.hypot(x-cx,y-cy)<size*zoom/2.08;
  function nearest({x,y},touch){
    let found=null,dist=touch?23:Math.min(26,14+size*zoom*.014);
    for(const city of cities){
      if(!city.visible)continue;
      const d=Math.hypot(city.x-x,city.y-y);
      if(d<dist){found=city;dist=d}
    }
    return found;
  }
  function away(p){
    if(!selected)return;
    // Allow a slow diagonal crossing to the first or last thumbnail.
    if(p&&pointer&&leaveTimer){
      const l=pop.offsetLeft,t=pop.offsetTop,r=l+pop.offsetWidth,b=t+pop.offsetHeight;
      const distance=({x,y})=>Math.hypot(x-clamp(x,l,r),y-clamp(y,t,b));
      if(distance(p)<distance(pointer))keep();
    }
    if(!leaveTimer)leaveTimer=setTimeout(close,460);
  }
  function keep(){clearTimeout(leaveTimer);leaveTimer=null}
  pop.onpointerenter=keep;
  stage.onpointerleave=e=>{if(!press&&e.pointerType==='mouse'){away();reveal()}};
  stage.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||pop.contains(e.target))return;
    arrival=0;
    const p=point(e),touch=e.pointerType!=='mouse',city=nearest(p,touch);
    if(!inside(p)&&!city){close();return}
    keep();target=null;speed=0;
    press={id:e.pointerId,...p,lat,lon,city,touch,drag:false,prev:lon,time:e.timeStamp};
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove',e=>{
    if(press&&press.id!==e.pointerId)return;
    const p=point(e);
    if(press){
      const dx=p.x-press.x,dy=p.y-press.y;
      if(!press.drag&&press.touch&&embedded()&&Math.abs(dy)>Math.abs(dx))return;
      if(!press.drag&&Math.hypot(dx,dy)<5)return;
      if(!press.drag){press.drag=true;close();stage.dataset.over='drag'}
      const reach=2.65/(size*zoom);
      lon=press.lon-dx*reach;lat=clamp(press.lat+dy*reach,-1.50,1.50);
      speed=clamp((lon-press.prev)/Math.max(10,e.timeStamp-press.time),-.003,.003);
      press.prev=lon;press.time=e.timeStamp;dirty=true;wake();
      return;
    }
    if(e.pointerType==='touch'||pop.contains(e.target)||target||!terrain)return;
    const city=nearest(p,false);
    stage.dataset.over=city?'pin':inside(p)?'earth':'';
    if(city)preview(city,true);else away(p);
    reveal(p);
  });
  function finish(e){
    if(press?.id!==e.pointerId)return;
    const {city,drag,time,touch}=press;
    press=null;stage.dataset.over='';
    if(motion.matches||e.timeStamp-time>100)speed=0;
    if(!drag&&e.type==='pointerup'){
      if(!city)close();
      else if(touch&&selected!==city)preview(city,true);
      else {preview(city);city.links[0].click()}
    }
    hold=performance.now()+1800;wake();
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(event,finish);
  stage.ondblclick=e=>{if(!pop.contains(e.target))reset()};
  stage.addEventListener('wheel',e=>{
    if(pop.contains(e.target)&&pop.classList.contains('scrollable'))return;
    if(embedded()){if(selected)close();return}
    if(pop.contains(e.target)||e.ctrlKey||!inside(point(e)))return;
    e.preventDefault();close();
    targetZoom=clamp(targetZoom+clamp(-e.deltaY*.0018,-.22,.22),.75,2.5);wake();
  },{passive:false});
  window.addEventListener('keydown',e=>{
    if(!running||e.ctrlKey||e.metaKey||e.altKey||e.defaultPrevented)return;
    if(embedded()&&!stage.contains(e.target)&&!(selected&&e.key==='Escape'))return;
    if(e.key==='Escape'){close();return}
    if(e.key==='0'){reset();return}
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();close();speed=0;
    const d=12*rad;
    target={
      lon:(target?.lon??lon)+(e.key==='ArrowRight'?d:e.key==='ArrowLeft'?-d:0),
      lat:clamp((target?.lat??lat)+(e.key==='ArrowUp'?d:e.key==='ArrowDown'?-d:0),-1.50,1.50)
    };
    hold=performance.now()+1800;wake();
  });
  document.addEventListener('visibilitychange',wake);
  motion.addEventListener('change',()=>{fadeScene();dirty=true;wake()});
  return {
    dismiss:close,
    pose:()=>({lat,lon}),
    start(){running=true;last=0;hold=performance.now()+800;measure();stage.style.visibility=''},
    stop(){running=false;arrival=0;stage.style.visibility='hidden';press=null;speed=0;cancelAnimationFrame(frame);frame=0;close()}
  };
}
