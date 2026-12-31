/* The fixed layer shares the same layout and fade for WebGL and the still image. */
'use strict';
// A single shared point geometry drives both home and Studio. On browsers
// with parallel linking, wait for completion before reading any shader state.
// The legacy Three.js renderer queries link status synchronously on first use.
window.BCAPointRenderer = function(canvas) {
  const options={alpha:true,antialias:false,powerPreference:'low-power'};
  const gl=canvas.getContext('webgl2',options);
  let parallel=gl?.getExtension('KHR_parallel_shader_compile');
  if(!parallel){
    const context=gl||canvas.getContext('webgl',options);
    if(!context)throw new Error('WebGL unavailable');
    const renderer=new THREE.WebGLRenderer({canvas,context,...options});
    const scene=new THREE.Scene();
    return {
      resize(w,h,dpr){renderer.setDrawingBufferSize(w,h,dpr)},
      render(points,camera){
        if(points.parent!==scene)scene.add(points);
        renderer.render(scene,camera);
        return true;
      }
    };
  }

  const passes=new Map(),buffers=new Map();
  canvas.addEventListener('webglcontextlost',e=>e.preventDefault());
  canvas.addEventListener('webglcontextrestored',()=>{
    passes.clear();buffers.clear();
    parallel=gl.getExtension('KHR_parallel_shader_compile');
  });
  function prepare(material){
    if(passes.has(material))return passes.get(material);
    const program=gl.createProgram();
    const prefix='precision highp float;\n'+(material.defines?.STUDIO_STAGE?'#define STUDIO_STAGE 1\n':'');
    function attach(type,source){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,prefix+source);
      gl.compileShader(shader);gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,'attribute vec3 position; uniform mat4 projectionMatrix,viewMatrix,modelMatrix;\n'+material.vertexShader);
    attach(gl.FRAGMENT_SHADER,material.fragmentShader);
    gl.linkProgram(program);
    const pass={program};
    passes.set(material,pass);
    return pass;
  }
  function bind(pass,points){
    const p=pass.program;
    if(parallel&&!gl.getProgramParameter(p,parallel.COMPLETION_STATUS_KHR))return false;
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));
    const uniform=name=>gl.getUniformLocation(p,name);
    pass.model=uniform('modelMatrix');pass.view=uniform('viewMatrix');pass.projection=uniform('projectionMatrix');
    pass.uniforms=Object.entries(points.material.uniforms)
      .map(([name,u])=>[uniform(name),u]).filter(([loc])=>loc!==null);
    pass.attributes=[];
    for(const [name,attr] of Object.entries(points.geometry.attributes)){
      const loc=gl.getAttribLocation(p,name);
      if(loc<0)continue;
      if(!buffers.has(attr))buffers.set(attr,{buffer:gl.createBuffer(),version:-1});
      pass.attributes.push({loc,attr,slot:buffers.get(attr)});
    }
    return true;
  }
  return {
    prepare,
    resize(w,h,dpr){
      canvas.width=Math.floor(w*dpr);canvas.height=Math.floor(h*dpr);
    },
    render(points,camera){
      if(gl.isContextLost())return true;
      const pass=prepare(points.material);
      if(!pass.attributes&&!bind(pass,points))return false;
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(pass.program);
      gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      camera.updateMatrixWorld();points.updateMatrixWorld();
      gl.uniformMatrix4fv(pass.projection,false,camera.projectionMatrix.elements);
      gl.uniformMatrix4fv(pass.view,false,camera.matrixWorldInverse.elements);
      gl.uniformMatrix4fv(pass.model,false,points.matrixWorld.elements);
      for(const [loc,u] of pass.uniforms){
        const v=u.value;
        if(typeof v==='number')gl.uniform1f(loc,v);
        else gl.uniform3f(loc,v.x,v.y,v.z);
      }
      for(const {loc,attr,slot} of pass.attributes){
        gl.bindBuffer(gl.ARRAY_BUFFER,slot.buffer);
        if(slot.version!==attr.version){
          gl.bufferData(gl.ARRAY_BUFFER,attr.array,gl.STATIC_DRAW);
          slot.version=attr.version;
        }
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc,attr.itemSize,gl.FLOAT,false,0,0);
      }
      gl.drawArrays(gl.POINTS,0,points.geometry.attributes.position.count);
      return true;
    }
  };
};

window.BCAStudioStage = (() => {
  const view = document.getElementById('v-studio');
  const hero = view.querySelector('.s-hero');
  const bar = view.querySelector('.topbar');
  const head = hero.querySelector('.page-head');
  const canvas = document.getElementById('s-form');
  const narrow = matchMedia('(max-width:760px)');
  let offset = 0, travel = 1, visible = false, resizeStage, visibilityChanged;

  function fade() {
    if (view.hidden) return;
    const remaining = Math.max(0, 1 - Math.max(0, scrollY) / travel);
    // Retain a faint impression below the work, without running the GPU there.
    canvas.style.opacity = (.045 + .955 * remaining * remaining).toFixed(3);
    const show = remaining > .02;
    if (visible !== show) {
      visible = show;
      visibilityChanged?.();
    }
  }
  function measure() {
    if (view.hidden) return;
    const top = bar.offsetHeight + (narrow.matches ? head.offsetHeight : 0);
    offset = narrow.matches ? canvas.clientWidth * .048 : hero.clientWidth * .238;
    canvas.style.setProperty('--stage-top', top + 'px');
    canvas.style.setProperty('--stage-offset', offset + 'px');
    travel = Math.max(1, canvas.clientHeight * .92);
    resizeStage?.();
    fade();
  }
  const layout = new ResizeObserver(measure);
  for (const el of [hero, head, bar, canvas]) layout.observe(el);
  window.addEventListener('scroll', fade, {passive:true});

  return function ({geometry, material, updateForm, height, distance}) {
    canvas.dataset.renderer = 'pending';
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const forms = window.BCAStudioForms;
    const camera = new THREE.PerspectiveCamera(30, 1, .1, 100);
    camera.position.z = distance;
    const ink = material.clone();
    ink.defines = {STUDIO_STAGE: 1};
    const u = ink.uniforms;
    u.uProg.value = 1;
    const points = new THREE.Points(geometry, ink);
    // Enlarge the projection only, keeping depth and individual dot sizes independent.
    points.scale.set(4, 4, 1);
    points.frustumCulled = false;


    const baseCount = geometry.attributes.position.count;

    // Choose the focal point of each crop in the original home coordinates.
    const frames = [
      {scale:.92, width:7.1, x:-.12, y:-.28},     // butterfly
      {scale:1.35, width:6.6, x:.75, y:-.56},     // peony
      {scale:.96, width:8.6, x:0, y:.02},         // cosmos
      {scale:1.18, width:10.5, x:.38, y:-.06},    // black hole
      {scale:.84, width:6.7, x:.70, y:-1.18},     // jellyfish
      {scale:.57, width:5.6, x:0, y:1.24}         // bouquet
    ];
    let renderer, raf = 0, lost = false, still, width, available;
    let drag = null, turn = 0, velocity = 0, pointerX = 0;
    hero.addEventListener('pointermove', e => {
      if (still || !visible || e.pointerType === 'touch' || head.contains(e.target)) return;
      const rect = canvas.getBoundingClientRect();
      pointerX = (e.clientX - rect.left - offset) / rect.width * 2 - 1;
      u.uMouse.value.set(pointerX * width / 2, (.5 - (e.clientY - rect.top) / rect.height) * height, 0);
      if (drag !== null) {
        velocity = (e.clientX - drag) * .006;
        drag = e.clientX;
        turn += velocity;
      }
    });
    hero.addEventListener('pointerdown', e => {
      if (still || !e.isPrimary || e.pointerType === 'touch' || head.contains(e.target)) return;
      hero.setPointerCapture(e.pointerId);
      drag = e.clientX;
      velocity = 0;
    });
    hero.addEventListener('lostpointercapture', () => { drag = null; });
    function resetPointer() {
      pointerX = 0;
      u.uMouse.value.set(99, 99, 0);
    }
    hero.addEventListener('pointerleave', resetPointer);
    head.addEventListener('pointerenter', resetPointer);

    let lastDraw=0;
    function draw(now) {
      raf = 0;
      if (view.hidden || document.hidden || lost) return;
      if(!still&&now-lastDraw<14){start();return}
      lastDraw=now;
      const state = still || forms.state();
      const blend = updateForm(u, state);
      const a = frames[state.a], b = frames[state.b];
      const mix = (x,y) => x + (y-x)*blend;
      const fit = Math.min(1, available / mix(a.width, b.width));
      u.uScale.value = fit * mix(a.scale, b.scale);
      u.uPos.value.set(fit * mix(a.x, b.x), fit * mix(a.y, b.y), 0);
      if (!still) {
        if (drag === null) { turn += velocity; velocity *= .94; }
        u.uRot.value += (turn + pointerX * .25 - u.uRot.value) * .05;
        u.uTime.value = forms.clock();
      }
      const name=forms.names[blend < .5 ? state.a : state.b];
      const phase=blend>0&&blend<1?'morphing':'settled';
      if(canvas.dataset.form!==name)canvas.dataset.form=name;
      if(canvas.dataset.transition!==phase)canvas.dataset.transition=phase;
      const painted=renderer.render(points,camera);
      if ((!still||!painted)&&visible)start();
    }
    function cancel() {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    function start() {
      if (!raf && renderer && !view.hidden && !document.hidden && !lost) raf = requestAnimationFrame(draw);
    }
    let lastW,lastH,lastOffset,lastRatio;
    function size() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h || view.hidden || lost || canvas.dataset.renderer === 'unavailable') return;
      if (!renderer) {
        try {
          renderer=window.BCAPointRenderer(canvas);
          renderer.prepare?.(ink);
        } catch {
          canvas.dataset.renderer = 'unavailable';
          return;
        }

        canvas.dataset.renderer = 'webgl';
        canvas.dataset.pointCount = String(baseCount);
      }
      const ratio=Math.min(devicePixelRatio||1,w<=760?1.6:2);
      if(w===lastW&&h===lastH&&offset===lastOffset&&ratio===lastRatio)return;
      lastW=w;lastH=h;lastOffset=offset;lastRatio=ratio;
      renderer.resize(w,h,ratio);
      // Shift the optical centre without stretching the model towards the edge.
      camera.setViewOffset(w, h, -offset, 0, w, h);
      width = height * camera.aspect;
      u.uHalfW.value = width / 2;
      available = width * (narrow.matches ? .97 : Math.min(.58, hero.clientWidth * .65 / w));
      u.uPix.value = ratio * (baseCount < 20000 ? 1 : Math.min(1.1, Math.max(.85, h / 800)));
      start();
    }
    function preference() {
      still = motion.matches ? forms.state() : null;
      if (still) {
        u.uTime.value = u.uRot.value = pointerX = turn = velocity = 0;
        u.uMouse.value.set(99, 99, 0);
      }
      start();
    }
    preference();
    motion.addEventListener('change', preference);
    resizeStage = size;
    visibilityChanged = () => visible ? start() : cancel();
    measure();
    document.addEventListener('visibilitychange', () => document.hidden ? cancel() : start());
    canvas.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      lost = true;
      cancel();
      canvas.dataset.renderer = 'context-lost';
    });
    canvas.addEventListener('webglcontextrestored', () => {
      lost = false;
      lastW=0;
      canvas.dataset.renderer = 'webgl';
      size();
    });
  };
})();
