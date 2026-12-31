import {makeTerrain} from './globe-terrain.js?v=1';

// The markers represent cities (or the state for Torii), not building sites.
// Turkey's three callouts fan out from the geographic points at globe scale.
const places = [
  ['Abu Dabi','Abu Dhabi','BAE','UAE',24.45,54.38,['ALJ']],
  ['Ankara','Ankara','Türkiye','Türkiye',39.93,32.86,['AUL'],-22,6],
  ['Kahramanmaraş','Kahramanmaraş','Türkiye','Türkiye',37.58,36.94,['ALT'],16,14],
  ['Kobe','Kobe','Japonya','Japan',34.69,135.20,['WA']],
  ['New Jersey','New Jersey','ABD','USA',40.1,-74.7,['TOR']],
  ['Samsun','Samsun','Türkiye','Türkiye',41.29,36.33,['STC','SOC','HUB'],4,-24],
  ['Taşkent','Tashkent','Özbekistan','Uzbekistan',41.31,69.28,['OPR','TAS']]
];
const rad=Math.PI/180, clamp=(x,min,max)=>Math.max(min,Math.min(x,max));
const shape=(tag,svg)=>{
  const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
  svg.append(el);
  return el;
};

export function createGlobe(stage,{projects,portfolioMedia,fp}){
  const en=document.documentElement.lang==='en';
  const cities=places.map(([tr,eng,ct,ce,lat,lon,ids,dx=0,dy=0])=>({
    label:en?eng+', '+ce:tr+', '+ct, lat:lat*rad, lon:lon*rad, dx, dy,
    works:ids.map(code=>projects.find(p=>p.code===code&&!p.hidden)).filter(Boolean)
  })).filter(city=>city.works.length);
  const motion=matchMedia('(prefers-reduced-motion:reduce)');
  const compact=matchMedia('(max-width:700px),(max-height:480px)');
  const $=selector=>stage.querySelector(selector);
  stage.parentNode.setAttribute('aria-label',en?'Project globe':'Proje küresi');
  stage.innerHTML=`
    <div class="atlas-orb"><canvas aria-hidden="true"></canvas></div>
    <svg class="atlas-lines" aria-hidden="true"></svg>
    <div class="atlas-pins"></div>
    <section class="atlas-pop" aria-live="polite" hidden></section>`;
  const orb=$('.atlas-orb'),canvas=$('canvas'),lines=$('.atlas-lines'),pop=$('.atlas-pop');
  const code=new URLSearchParams(location.search).get('place');
  const origin=cities.find(city=>city.works.some(p=>p.code===code));
  const home=origin?{lat:origin.lat,lon:origin.lon}:{lat:22*rad,lon:74*rad};
  let lat=home.lat,lon=home.lon,zoom=1,targetZoom=1,target=null;
  let width,height,cx,cy,size,terrain,running=false,frame=0,last=0,hold=0;
  let selected=null,press=null,speed=0,leaveTimer,idleTimer,dirty=true;
  const texture=new Image();
  texture.src=new URL('globe-relief.png',import.meta.url).href;
  texture.decode().then(()=>{
    terrain=makeTerrain(canvas,texture);
    if(running)measure();
  }).catch(error=>{
    console.error('Globe unavailable',error);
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
    if(city.dx||city.dy){
      city.line=shape('line',lines);
      city.anchor=shape('circle',lines);
      city.anchor.setAttribute('r','1.65');
    }
    city.links=city.works.map(p=>{
      const link=document.createElement('a'),img=new Image();
      link.className='atlas-choice';
      link.href='#'+(p.studio?'s':'p')+'-'+p.code;
      const src=p.thumb||p.img,variants=portfolioMedia[src]?.variants;
      link.setAttribute('aria-label',window.BCA_I18N?.t(p.name)??p.name);
      img.alt='';img.decoding='async';img.style.objectPosition=fp(src);
      img.src=variants?.find(([,w])=>w>=480)?.[0]||src;
      link.append(img);
      return link;
    });
  }
  function opacity(city,value){
    const level=String(Math.round(value*100)/100);
    if(city.dot.style.opacity===level)return;
    city.dot.style.opacity=level;
    if(city.line)city.line.style.opacity=city.anchor.style.opacity=level;
  }
  // Nothing is drawn over the idle globe. A tap briefly reveals nearby work
  // on touchscreens, where there is no hovering pointer.
  function reveal(at=null){
    for(const city of cities){
      const d=at?Math.hypot(at.x-city.x,at.y-city.y):Infinity;
      const near=at?.touch?1:clamp((Math.min(172,size*.30)-d)/75,0,1);
      opacity(city,city.visible?(city===selected?1:near*city.fade):0);
    }
    clearTimeout(idleTimer);
    if(at)idleTimer=setTimeout(()=>reveal(),at.touch?3800:1800);
  }
  function close(){
    keep();
    if(selected){
      selected.dot.classList.remove('active');
      selected.dot.setAttribute('aria-expanded','false');
      selected=null;pop.hidden=true;
      hold=performance.now()+720;
      stage.dataset.over='';
    }
    reveal();wake();
  }
  function preview(city){
    keep();
    if(selected===city)return;
    if(selected)close();
    selected=city;speed=0;
    city.dot.classList.add('active');
    city.dot.setAttribute('aria-expanded','true');
    pop.classList.toggle('multiple',city.links.length>1);
    pop.setAttribute('aria-label',city.label);
    pop.replaceChildren(...city.links);
    pop.hidden=false;placePreview();reveal();
  }
  function placePreview(){
    if(!selected)return;
    const w=pop.offsetWidth,h=pop.offsetHeight;
    const {x,y}=target?{x:cx,y:cy}:selected;
    if(compact.matches){
      pop.style.left=(width-w)/2+'px';
      pop.style.top=(y>height*.57?16:height-h-16)+'px';
      return;
    }
    // Pick the side that leaves neighbouring locations reachable.
    const spots=[[x+38,y-h/2],[x-w-38,y-h/2],[x-w/2,y+38],[x-w/2,y-h-38]];
    let best=Infinity;
    for(const [px,py] of spots){
      const l=clamp(px,14,width-w-14),t=clamp(py,14,height-h-14);
      let cost=Math.abs(l-px)+Math.abs(t-py);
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
  }
  function focusCity(city){
    speed=0;
    const delta=Math.atan2(Math.sin(city.lon-lon),Math.cos(city.lon-lon));
    target={lat:city.lat,lon:lon+delta};
    preview(city);wake();
  }
  function measure(){
    if(!running)return;
    width=stage.clientWidth;height=stage.clientHeight;
    cx=width/2;cy=height/2;
    size=orb.offsetWidth;
    if(size>0)terrain?.resize(size);
    dirty=true;wake();
  }
  const resize=new ResizeObserver(measure);
  resize.observe(stage);resize.observe(orb);
  function project(){
    const radius=size*zoom/2.11;
    const sin=Math.sin(lat),cos=Math.cos(lat);
    for(const city of cities){
      const dx=city.lon-lon,c=Math.cos(city.lat),s=Math.sin(city.lat);
      const z=c*Math.cos(dx),depth=sin*s+cos*z;
      const ax=cx+radius*c*Math.sin(dx),ay=cy-radius*(cos*s-sin*z);
      const fan=clamp(1.22-.22*zoom,.50,1);
      city.x=ax+city.dx*fan;city.y=ay+city.dy*fan;
      city.visible=depth>.07&&city.x>9&&city.x<width-9&&city.y>10&&city.y<height-10;
      city.fade=clamp((depth-.05)/.17,0,1);
      if(!city.visible)opacity(city,0);
      else if(city===selected)opacity(city,city.fade);

      city.dot.style.transform=`translate3d(${city.x-18}px,${city.y-18}px,0)`;
      if(city.line){
        city.line.setAttribute('x1',ax);city.line.setAttribute('y1',ay);
        city.line.setAttribute('x2',city.x);city.line.setAttribute('y2',city.y);
        city.anchor.setAttribute('cx',ax);city.anchor.setAttribute('cy',ay);
      }
    }
  }
  function wake(){
    if(running&&!frame&&!document.hidden)frame=requestAnimationFrame(draw);
  }
  function draw(time){
    frame=0;
    if(!running||document.hidden)return;
    if(terrain?.software&&time-last<40){wake();return}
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
      else if(time>hold){lon-=dt*.000050;dirty=true}
    }
    if(zoom!==targetZoom){
      zoom+=(targetZoom-zoom)*smooth;
      if(Math.abs(zoom-targetZoom)<.001)zoom=targetZoom;
      orb.style.setProperty('--zoom',zoom);
      dirty=true;
    }
    if(dirty&&size){
      if(terrain){terrain.render(lat,lon);orb.classList.add('ready')}
      project();placePreview();dirty=false;
    }
    if(turning||target||zoom!==targetZoom)wake();
  }
  function reset(){
    close();speed=0;
    target={lat:home.lat,lon:lon+Math.atan2(Math.sin(home.lon-lon),Math.cos(home.lon-lon))};
    targetZoom=1;hold=performance.now()+2400;wake();
  }
  const point=e=>({x:e.clientX,y:e.clientY});
  const inside=({x,y})=>Math.hypot(x-cx,y-cy)<size*zoom/2.08;
  function nearest({x,y},touch){
    let found=null,dist=touch?24:29;
    for(const city of cities){
      if(!city.visible)continue;
      const d=Math.hypot(city.x-x,city.y-y);
      if(d<dist){found=city;dist=d}
    }
    return found;
  }
  function away(){
    if(selected&&!leaveTimer)leaveTimer=setTimeout(close,400);
  }
  function keep(){clearTimeout(leaveTimer);leaveTimer=null}
  pop.onpointerenter=keep;
  stage.onpointerleave=e=>{if(!press&&e.pointerType==='mouse'){away();reveal()}};
  stage.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||pop.contains(e.target))return;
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
    if(city)preview(city);else away();
    reveal(p);
  });
  function finish(e){
    if(press?.id!==e.pointerId)return;
    const {city,drag,time,touch}=press;
    press=null;stage.dataset.over='';
    if(motion.matches||e.timeStamp-time>100)speed=0;
    if(!drag&&e.type==='pointerup'){
      if(!city){
        close();
        if(touch)reveal({...point(e),touch:true});
      }else if(touch&&selected!==city)preview(city);
      else {preview(city);city.links[0].click()}
    }
    hold=performance.now()+1800;wake();
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(event,finish);
  stage.ondblclick=e=>{if(!pop.contains(e.target))reset()};
  stage.addEventListener('wheel',e=>{
    if(pop.contains(e.target)||e.ctrlKey||!inside(point(e)))return;
    e.preventDefault();close();
    targetZoom=clamp(targetZoom+clamp(-e.deltaY*.0018,-.22,.22),.75,2.5);wake();
  },{passive:false});
  window.addEventListener('keydown',e=>{
    if(!running||e.ctrlKey||e.metaKey||e.altKey)return;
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
  motion.addEventListener('change',wake);
  return {
    start(){running=true;hold=performance.now()+1500;measure()},
    stop(){running=false;press=null;speed=0;cancelAnimationFrame(frame);frame=0;close()}
  };
}
