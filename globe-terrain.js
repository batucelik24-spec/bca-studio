/*
 * Orthographic terrain. globe-relief.png encodes coastline coverage in the
 * first quarter of the range and land elevation in the remaining three.
 * NASA Earth Observatory, Blue Marble Next Generation, GEBCO 08 topography
 * https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/topography-bathymetry-maps/
 * Coastlines and lakes: Natural Earth 1:10m, https://www.naturalearthdata.com/
 */

// A dark, displaced surface catches the raking light between the grains.
const vertex=`
  uniform sampler2D terrain;
  varying vec3 local;
  varying vec2 tex;
  void main(){
    tex=uv;
    local=normalize(position);
    float h=texture2D(terrain,uv).r;
    float altitude=.004*smoothstep(.025,.25,h)+.039*max(0.,h-.25);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(local*(1.+altitude),1.);
  }
`;
const fragment=`
  uniform sampler2D terrain;
  uniform mat3 normalMatrix;
  varying vec3 local;
  varying vec2 tex;
  const vec2 stepUV=vec2(1./4096.,1./2048.);
  float dem(vec2 p){return texture2D(terrain,p).r;}
  void main(){
    vec3 unit=normalize(local);
    vec3 n=normalMatrix*unit;
    vec3 e=normalize(vec3(unit.z,0.,-unit.x));
    vec3 east=normalMatrix*e, north=normalMatrix*cross(unit,e);
    float lat=max(.26,length(unit.xz));
    float h=dem(tex);
    float land=smoothstep(.1,.21,h);
    vec2 slope=vec2(dem(tex+vec2(stepUV.x,0.))-dem(tex-vec2(stepUV.x,0.)),
                    dem(tex+vec2(0.,stepUV.y))-dem(tex-vec2(0.,stepUV.y)));
    vec3 normal=normalize(n-9.*(slope.x*east/lat+slope.y*north));
    vec3 sun=normalize(vec3(.78,.68,.20));
    float bright=smoothstep(-.76,1.,dot(n,sun));
    float relief=dot(normal,sun)-dot(n,sun);
    float coast=min(1.,length(slope)*3.4);
    float rim=pow(1.-max(0.,n.z),3.);
    float rock=.005+.082*bright+.31*relief+.13*max(0.,h-.25);
    float luma=max(.004,rock)*land+coast*(.085+.29*bright);
    luma+=rim*(.05+.24*bright*bright)+pow(1.-max(n.z,0.),1.5)*.055;
    gl_FragColor=vec4(vec3(luma),1.);
  }
`;

// A fixed seed and equal-area sampling attach every grain to the terrain.
// Encode coast strength, a random sparkle and the local slope once at load.
function pointField(T,source){
  const map=document.createElement('canvas');
  const w=map.width=source.width,h=map.height=source.height;
  const ctx=map.getContext('2d');
  ctx.drawImage(source,0,0);
  const data=ctx.getImageData(0,0,w,h).data;
  map.width=map.height=0;
  const count=matchMedia('(pointer:coarse)').matches?590000:960000;
  // Land covers 29% of the texture by spherical area. Allow 50% for coasts and ocean dust.
  const capacity=count/2;
  const xyz=new Float32Array(capacity*3),grain=new Float32Array(capacity*4);
  let seed=87271,k=0;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  for(let i=0;i<count;i++){
    const y=2*rand()-1,u=rand(),v=.5-Math.asin(y)/Math.PI;
    const x=Math.floor(w*u),row=Math.floor(h*v);
    const j=4*(row*w+x),a=data[j]/255;
    const shine=rand();
    if(a<.06&&shine<.938)continue;
    const dx=(data[4*(row*w+((x+2)&(w-1)))]-data[4*(row*w+((x-2)&(w-1)))])/255;
    const dy=(data[Math.max(0,j-8*w)]-data[Math.min(data.length-4,j+8*w)])/255;
    const lon=(u-.5)*Math.PI*2,c=Math.sqrt(1-y*y);
    const r=1.002+.004*Math.min(1,a*4)+.039*Math.max(0,a-.25)+.0018*rand();
    xyz[3*k]=r*c*Math.sin(lon);xyz[3*k+1]=r*y;xyz[3*k+2]=r*c*Math.cos(lon);
    grain[4*k]=a;grain[4*k+1]=a<.06?(shine-.938)/.062:shine;
    grain[4*k+2]=dx;grain[4*k+3]=dy;
    k++;
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(xyz.subarray(0,k*3),3));
  geo.setAttribute('grain',new T.BufferAttribute(grain.subarray(0,k*4),4));
  return geo;
}

const dustVertex=`
  uniform float scale;
  uniform float seconds;
  uniform vec4 sites[SITE_COUNT];
  attribute vec4 grain;
  varying vec3 ink;
  void main(){
    vec3 unit=normalize(position);
    vec3 n=normalMatrix*unit;
    if(n.z<0.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;ink=vec3(0.);return;}
    float land=step(.06,grain.x);
    float s=grain.y;
    float coast=smoothstep(.12,.29,length(grain.zw))*land;
    vec3 east=normalize(vec3(unit.z,0.,-unit.x));
    // Gentle tangential motion keeps mountain heights and the coast intact.
    float wave=dot(unit,vec3(11.,-15.,7.))+s*8.;
    vec2 drift=vec2(sin(wave+seconds*(.76+.34*s)),cos(1.7*wave-seconds*.82));
    float amplitude=mix(.0062,.0036,land)*(1.-.58*coast);
    vec3 displaced=position+amplitude*(east*drift.x+cross(unit,east)*drift.y);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(displaced,1.);
    vec3 facet=normalMatrix*normalize(unit-6.*(grain.z*east+grain.w*cross(unit,east)));
    vec3 sun=normalize(vec3(.78,.68,.20));
    float light=smoothstep(-.78,.96,dot(n,sun));
    float ridge=dot(facet,sun)-dot(n,sun);
    float edge=pow(1.-n.z,2.);
    float rock=(.082+.158*light+.88*coast+.24*max(0.,grain.x-.25))*max(.065,1.+2.6*ridge);
    float sea=.048+.64*pow(s,10.)+.065*edge;
    float shine=mix(sea,rock*(.14+1.85*s*s*s*s),land);
    shine*=mix(1.,.34+.47*light,edge);
    float spark=smoothstep(.976,1.,s);
    float diameter=mix(3.+.7*s+4.9*spark,1.3+1.1*s+1.03*coast+1.2*spark,land);
    float tint=0.;
    for(int i=0;i<SITE_COUNT;i++){
      vec3 delta=n-sites[i].xyz;
      float radius=.028+.021*sites[i].w;
      tint=max(tint,1.-smoothstep(.1,1.,dot(delta,delta)/(radius*radius)));
    }
    vec3 warm=vec3(1.,.137+.185*s,.023)*(.62+1.19*s);
    ink=mix(vec3(shine),warm,tint)*(1.+.1*drift.y);
    gl_PointSize=max(1.,(diameter+.45*tint)*scale);
  }
`;
const dustFragment=`
  varying vec3 ink;
  void main(){
    vec2 p=gl_PointCoord*2.-1.;
    float r2=dot(p,p);
    if(r2>1.)discard;
    float glow=.82*exp(-6.*r2)+.18*exp(-2.8*r2);
    gl_FragColor=vec4(ink,glow);
  }
`;

export function makeTerrain(canvas,source,sites){
  const T=window.THREE;
  const opts={alpha:false,antialias:true,powerPreference:'low-power'};
  const context=T&&(canvas.getContext('webgl2',opts)||canvas.getContext('webgl',opts));
  if(!context)return softwareTerrain(canvas,source);
  const renderer=new T.WebGLRenderer({canvas,context,...opts});
  const tex=new T.Texture(source);
  tex.wrapS=T.RepeatWrapping;
  tex.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  tex.needsUpdate=true;
  const material=new T.ShaderMaterial({
    uniforms:{terrain:{value:tex}},vertexShader:vertex,fragmentShader:fragment
  });
  const scene=new T.Scene(),globe=new T.Group();
  scene.add(globe);
  // A narrow falloff beyond the limb, strongest on the sunlit side.
  scene.add(new T.Mesh(new T.RingGeometry(.992,1.055,256),new T.ShaderMaterial({
    vertexShader:`
      varying vec2 xy;
      void main(){
        xy=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec2 xy;
      void main(){
        float light=max(0.,dot(vec2(.78,.68),xy));
        float d=max(0.,length(xy)-1.);
        float halo=(.045+.27*light*light)*exp(-94.*d);
        gl_FragColor=vec4(vec3(halo),1.);
      }
    `,depthWrite:false
  })));
  const cam=new T.OrthographicCamera(-1.055,1.055,1.055,-1.055,.01,8);
  cam.position.z=3;
  const slices=matchMedia('(pointer:coarse)').matches?360:560;
  const geo=new T.SphereGeometry(1,slices,slices/2);
  geo.rotateY(-Math.PI/2);
  globe.add(new T.Mesh(geo,material));
  const colors=sites.map(()=>new T.Vector4());
  const scale={value:1},seconds={value:0};
  const dust=new T.ShaderMaterial({
    defines:{SITE_COUNT:sites.length},uniforms:{scale,seconds,sites:{value:colors}},
    vertexShader:dustVertex,fragmentShader:dustFragment,
    depthWrite:false,transparent:true,blending:T.AdditiveBlending
  });
  globe.add(new T.Points(pointField(T,source),dust));
  return {
    resize(size){
      const pixels=Math.min(1776,Math.round(size*Math.min(Math.max(1.5,devicePixelRatio||1),2)));
      if(canvas.width!==pixels)renderer.setSize(pixels,pixels,false);
      scale.value=pixels/(matchMedia('(pointer:coarse)').matches?574:732);
    },
    render(lat,lon,sites,time){
      seconds.value=time;
      sites.forEach(({x,y,z,heat},i)=>colors[i].set(x,y,z,heat));
      globe.rotation.set(lat,-lon,0,'XYZ');
      renderer.render(scene,cam);
    }
  };
}

// CPU fallback. Anchor each grain to its elevation on the globe and distribute
// its light across adjacent pixels so slow rotation stays smooth.
function softwareTerrain(canvas,source){
  const ctx=canvas.getContext('2d');
  const map=document.createElement('canvas'),w=map.width=source.width,h=map.height=source.height;
  const reader=map.getContext('2d');
  reader.drawImage(source,0,0);
  const dem=reader.getImageData(0,0,w,h).data;
  map.width=map.height=0;
  let seed=131,count=0,size,frame,lights,rim;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  let points=new Float32Array(1100000*4);
  for(let i=0;i<1100000;i++){
    const u=rand(),y=2*rand()-1;
    const row=Math.floor((.5-Math.asin(y)/Math.PI)*h),col=Math.floor(w*u);
    const k=(row*w+col)*4,a=dem[k];
    if(a<20&&rand()>.062)continue;
    const theta=(u-.5)*2*Math.PI,r=1+(a<20?0:.005+Math.max(0,a-64)*.00017);
    const c=r*Math.sqrt(1-y*y);
    points[count++]=c*Math.sin(theta);
    points[count++]=y*r;
    points[count++]=c*Math.cos(theta);
    if(a<20){
      points[count++]=.05+17*rand()**22;
    }else{
      const e=dem[(row*w+((col+3)%w))*4],west=dem[(row*w+((col+w-3)%w))*4];
      const n=dem[Math.max(0,k-12*w)],s=dem[Math.min(dem.length-4,k+12*w)];
      const shore=Math.min(n,s,west,e)<32;
      const light=shore?6.4:Math.min(5,Math.max(.1,1+.10*(s-n+west-e)+.009*(a-64)));
      points[count++]=light*(.43+2.9*rand()**5);
    }
  }
  points=points.slice(0,count);
  // Reuse 256 phases to avoid trigonometry per grain on the CPU.
  const drift=new Float32Array(256*2);
  return {
    software:true,
    resize(d){
      const n=Math.min(840,Math.round(d*Math.min(1.8,devicePixelRatio||1)));
      if(n===size)return;
      canvas.width=canvas.height=size=n;
      frame=ctx.createImageData(n,n);
      lights=new Float32Array(n*n);
      rim=new Float32Array(n*n);
      for(let j=0;j<n*n;j++){
        const x=(j%n+.5-n/2)*2.11/n,y=(n/2-Math.floor(j/n)-.5)*2.11/n;
        const edge=Math.abs(1-Math.sqrt(x*x+y*y)),sun=Math.max(0,.7*x+.7*y);
        rim[j]=(17+85*sun*sun)*Math.exp(-edge*85);
      }
    },
    render(lat,lon,sites,time){
      for(let i=0;i<drift.length;i+=2){
        drift[i]=.0036*Math.sin(i*1.31+time*.92);
        drift[i+1]=.0036*Math.cos(i*.47+time*.82);
      }
      const sl=Math.sin(lon),cl=Math.cos(lon),st=Math.sin(lat),ct=Math.cos(lat);
      const r=size/2.11,mid=(size-1)/2,scale=size/840,px=frame.data;
      const stop=count*scale*scale;
      lights.set(rim);
      for(let i=0;i<stop;i+=4){
        const z=points[i]*sl+points[i+2]*cl;
        const depth=ct*z+st*points[i+1];
        if(depth<=0)continue;
        const x=points[i]*cl-points[i+2]*sl,y=ct*points[i+1]-st*z;
        const k=(i>>1)&510;
        const u=mid+(x+drift[k]*depth)*r,v=mid-(y+drift[k+1]*depth)*r;
        const j=(v|0)*size+(u|0),a=u-(u|0),b=v-(v|0);
        const sun=Math.max(0,.7*x+.7*y);
        const power=points[i+3]*(29+22*sun+28*sun*sun)*Math.min(1,depth*6);
        lights[j]+=(1-b)*(1-a)*power;
        lights[j+1]+=(1-b)*a*power;
        lights[j+size]+=b*(1-a)*power;
        lights[j+size+1]+=b*a*power;
      }
      for(let i=0;i<lights.length;i++){
        const j=i*4;
        px[j]=px[j+1]=px[j+2]=lights[i]/(1+lights[i]*.002);px[j+3]=255;
      }
      // Tint only the grains beneath each project, keeping their spacing.
      for(const {x,y,z,heat=0} of sites){
        if(z<=0)continue;
        const cx=mid+x*r,cy=mid-y*r,radius=r*(.023+.019*heat);
        const fade=Math.min(1,z*7);
        for(let t=Math.max(0,Math.ceil(cy-radius));t<=cy+radius&&t<size;t++){
          for(let l=Math.max(0,Math.ceil(cx-radius));l<=cx+radius&&l<size;l++){
            const w=1-((l-cx)**2+(t-cy)**2)/(radius*radius);
            if(w<=0)continue;
            const k=t*size+l,j=k*4,f=fade*Math.min(1,w*1.8);
            const red=f*Math.min(255,lights[k]*(5+4*heat)),gray=(1-f)*px[j];
            px[j]=gray+red;px[j+1]=gray+red*.365;px[j+2]=gray+red*.149;
          }
        }
      }
      ctx.putImageData(frame,0,0);
    }
  };
}
