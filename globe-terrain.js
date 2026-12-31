/*
 * Orthographic terrain. globe-relief.png encodes coastline coverage in the
 * first quarter of the range and land elevation in the remaining three.
 * NASA Earth Observatory, Blue Marble Next Generation, GEBCO 08 topography
 * https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/topography-bathymetry-maps/
 * Coastlines and lakes: Natural Earth 1:10m, https://www.naturalearthdata.com/
 */
const vertex=`
  uniform sampler2D terrain;
  varying vec3 local;
  varying vec2 tex;
  void main(){
    tex = uv;
    local = normalize(position);
    float h = texture2D(terrain, uv).r;
    float altitude = .0065*smoothstep(.025,.25,h) + .030*max(0.,h-.25);
    gl_Position = projectionMatrix*modelViewMatrix*vec4(local*(1.+altitude),1.);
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
    float land=smoothstep(.105,.19,h);
    vec2 slope=vec2(dem(tex+vec2(stepUV.x,0.))-dem(tex-vec2(stepUV.x,0.)),
                    dem(tex+vec2(0.,stepUV.y))-dem(tex-vec2(0.,stepUV.y)));
    vec3 normal=normalize(n-8.3*(slope.x*east/lat+slope.y*north));
    vec3 sun=normalize(vec3(-.86,.72,.32));
    float facing=max(n.z,0.);
    float angle=dot(sun,n);
    float diff=dot(sun,normal);
    float bright=smoothstep(-.65,.88,angle);
    float relief=diff-angle;
    float edge=pow(1.-facing,2.25);
    float warm=smoothstep(-.25,1.,-.88*n.x-.7*n.y);
    vec3 ambient=mix(vec3(.46,.49,.61),vec3(.72,.66,.63),warm);
    vec3 sea=mix(ambient,vec3(.94,.935,.975),bright*.76);
    sea+=vec3(.115,.116,.13)*pow(max(0.,dot(n,normalize(vec3(-.46,.67,.59)))),9.);
    sea+=vec3(.10,.087,.087)*smoothstep(.15,.95,-n.y);
    sea+=vec3(.14,.16,.23)*smoothstep(.5,.98,n.x);
    vec2 toward=vec2(dot(sun,east)/lat,dot(sun,north))*stepUV;
    float shade=.35*smoothstep(.06,.29,dem(tex+toward*2.))
               +.26*smoothstep(.06,.32,dem(tex+toward*4.))
               +.19*smoothstep(.06,.34,dem(tex+toward*7.))
               +.12*smoothstep(.07,.36,dem(tex+toward*10.));
    sea-=vec3(.16,.155,.14)*shade;
    sea+=.075*max(0.,relief);
    vec3 rock=mix(vec3(.53,.55,.67),vec3(.952,.95,.976),bright);
    rock+=vec3(.045,.025,.007)*warm;
    rock+=.36*relief+.058*(h-.3);
    rock+=vec3(.032,.048,.068)*max(0.,n.x);
    vec3 color=mix(sea,rock,land);
    color=mix(color,vec3(.89,.945,1.),.64*edge);
    color+=vec3(.14,.18,.205)*pow(1.-facing,5.);
    gl_FragColor=vec4(color,1.);
  }
`;

export function makeTerrain(canvas, source){
  const T=window.THREE;
  const opts={alpha:true,antialias:true,powerPreference:'low-power'};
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
  const scene=new T.Scene();
  const cam=new T.OrthographicCamera(-1.055,1.055,1.055,-1.055,.01,8);
  cam.position.z=3;
  const slices=matchMedia('(pointer:coarse)').matches?360:560;
  const geo=new T.SphereGeometry(1,slices,slices/2);
  geo.rotateY(-Math.PI/2);
  const mesh=new T.Mesh(geo,material);
  scene.add(mesh);
  return {
    resize(size){
      const pixels=Math.min(1920,Math.round(size*Math.min(devicePixelRatio||1,2)));
      if(canvas.width!==pixels) renderer.setSize(pixels,pixels,false);
    },
    render(lat,lon){
      mesh.rotation.set(lat,-lon,0,'XYZ');
      renderer.render(scene,cam);
    }
  };
}

// Software projection for browsers with GPU acceleration disabled. At constant
// tilt each pixel keeps its latitude and only the texture column advances.
function softwareTerrain(canvas,source){
  const ctx=canvas.getContext('2d',{alpha:true});
  const map=document.createElement('canvas');
  const w=map.width=source.width,h=map.height=source.height;
  const reader=map.getContext('2d');
  reader.drawImage(source,0,0);
  const rgba=reader.getImageData(0,0,w,h).data,dem=new Uint8Array(w*h);
  for(let i=0;i<dem.length;i++)dem[i]=rgba[i*4];
  map.width=map.height=0;
  let size,frame,base,offsets,columns,tilt;
  const clamp=n=>Math.max(0,Math.min(n,1));
  function project(lat){
    const cos=Math.cos(lat),sin=Math.sin(lat);
    const r=size/2.11;
    for(let i=0;i<size*size;i++){
      const x=(i%size+.5-size/2)/r,y=(size/2-Math.floor(i/size)-.5)/r;
      if(x*x+y*y>1){offsets[i]=-1;continue}
      const z=Math.sqrt(1-x*x-y*y);
      const longitude=Math.atan2(x,z*cos-y*sin);
      const latitude=Math.asin(clamp((y*cos+z*sin+1)*.5)*2-1);
      offsets[i]=Math.min(h-1,Math.floor((.5-latitude/Math.PI)*h))*w;
      columns[i]=(.5+longitude/(Math.PI*2))*w;
      if(tilt!==undefined)continue;
      const bright=clamp((-.86*x+.72*y+.32*z+.73)*.59);
      const warm=clamp(.16-.76*x-.52*y),edge=Math.pow(1-z,2);
      base[i*4]=116+94*bright+48*warm+63*edge;
      base[i*4+1]=125+89*bright+30*warm+74*edge;
      base[i*4+2]=153+71*bright+9*warm+76*edge;
      base[i*4+3]=Math.min(51,28+bright*23);
    }
    tilt=lat;
  }
  return {
    software:true,
    resize(d){
      const n=Math.min(760,Math.round(d*Math.min(1.6,devicePixelRatio||1)));
      if(n===size)return;
      canvas.width=canvas.height=size=n;tilt=undefined;
      frame=ctx.createImageData(n,n);base=new Uint8ClampedArray(n*n*4);
      offsets=new Int32Array(n*n);columns=new Float32Array(n*n);
    },
    render(lat,lon){
      if(tilt!==lat)project(lat);
      const dx=lon/(Math.PI*2)*w, mask=w-1,px=frame.data;
      for(let i=0;i<offsets.length;i++){
        if(offsets[i]<0)continue;
        const u=columns[i]+dx,col=Math.floor(u),f=u-col,idx=offsets[i];
        const value=dem[idx+(col&mask)]*(1-f)+dem[idx+((col+1)&mask)]*f;
        const a=dem[idx+((col-2)&mask)],b=dem[idx+((col+2)&mask)];
        const j=i*4;
        const light=clamp(value/56)*base[j+3]+Math.max(-46,Math.min(38,(b-a)*.95))-.13*Math.max(0,a-value);
        px[j]=base[j]+light;px[j+1]=base[j+1]+light;px[j+2]=base[j+2]+light;px[j+3]=255;
      }
      ctx.putImageData(frame,0,0);
    }
  };
}
