/* The fixed layer shares the same layout and fade for WebGL and the still image. */
'use strict';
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

  // Reuse the home buffers, animation and shader. Only Studio samples extra
  // points on the same surfaces for the larger close-up.
  return function ({geometry, material, updateForm, height, distance}) {
    canvas.dataset.renderer = 'pending';
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const forms = window.BCAStudioForms;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, .1, 100);
    camera.position.z = distance;
    const ink = material.clone();
    ink.defines = {STUDIO_STAGE: 1};
    const u = ink.uniforms;
    u.uProg.value = 1;
    const points = new THREE.Points(geometry, ink);
    points.frustumCulled = false;
    scene.add(points);

    const baseCount = geometry.attributes.position.count;
    const extraCount = baseCount < 20000 ? 36000 : 136000;
    let detail;
    function createDetail() {
      const g = new THREE.BufferGeometry();
      const seed = new Float32Array(extraCount), spread = new Float32Array(extraCount*3);
      for (let i=0; i<extraCount; i++) {
        seed[i] = Math.random();
        for (let j=0; j<3; j++) spread[i*3+j] = Math.random()*1.8-.9;
      }
      g.setAttribute('aSeed', new THREE.BufferAttribute(seed,1));
      g.setAttribute('aRand', new THREE.BufferAttribute(spread,3));
      const layer = new THREE.Points(g,ink);
      layer.frustumCulled = false;
      scene.add(layer);
      const samples = [];
      function sample(index) {
        if (!samples[index]) {
          const data = forms.make(index, extraCount, 'home', 59173);
          samples[index] = {
            position:new THREE.BufferAttribute(data.positions,3),
            detail:new THREE.BufferAttribute(data.details,4)
          };
        }
        return samples[index];
      }
      let from, to;
      return (a,b) => {
        if (a === from && b === to) return;
        const first = sample(a), second = sample(b);
        g.setAttribute('position', first.position);
        g.setAttribute('aSA', first.position);
        g.setAttribute('aDA', first.detail);
        g.setAttribute('aSB', second.position);
        g.setAttribute('aDB', second.detail);
        from = a;
        to = b;
      };
    }

    // Use the cloud's existing random seeds for a shallow, folded veil of fine
    // grains at either side. Let the paper show through under the moving figure.
    const veil = new THREE.Points(geometry, new THREE.ShaderMaterial({
      transparent:true, depthTest:false, depthWrite:false,
      uniforms:{time:u.uTime, pixel:u.uPix, halfWidth:u.uHalfW},
      vertexShader:`
        attribute float aSeed;
        attribute vec3 aRand;
        uniform float time, pixel, halfWidth;
        varying float opacity;
        void main() {
          float t = time*.13;
          float x = aSeed*2.-1.;
          float v = atan(aRand.z,aRand.y);
          float depth = clamp(length(aRand)-.4,0.,1.);
          float air = aRand.x*(.009 + .52*pow(depth,5.));
          float phase = 4.3*x + .45*sin(t) + .38*v;
          float y = -.14 - .31*cos(phase) + .17*sin(6.*x+v+t*.4)
                  + .125*sin(v*1.5-t*.5+x*3.1) + .12*x + air;
          float wing = smoothstep(-.42,.16,x) * (.55-.45*smoothstep(.04,.52,abs(x-.38)));
          float space = smoothstep(4.,9.,halfWidth);
          opacity = (.52 - .22*depth) * wing * mix(.08,1.,space);
          gl_Position = vec4(x,y,0.,1.);
          gl_PointSize = max(1.,pixel*(1.02+depth*.5));
        }`,
      fragmentShader:`
        varying float opacity;
        void main() {
          float r = length(gl_PointCoord - .5);
          gl_FragColor = vec4(.08,.08,.09,opacity*(1.-smoothstep(.2,.5,r)));
        }`
    }));
    veil.frustumCulled = false;
    veil.renderOrder = -1;
    scene.add(veil);

    // Frame each form around its visual centre. The dimensions are in the same
    // world units as the home camera, with room for the wingtips and stems.
    const frames = [
      {scale:.92, width:7.1, x:0, y:-.49},     // butterfly
      {scale:1.35, width:6.6, x:0, y:-.1},     // peony
      {scale:.96, width:8.6, x:0, y:.02},      // cosmos
      {scale:1.18, width:10.5, x:0, y:-.3},    // black hole
      {scale:.84, width:6.7, x:-.43, y:.62},   // jellyfish
      {scale:.57, width:5.6, x:0, y:.99}       // bouquet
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

    function draw() {
      raf = 0;
      if (view.hidden || document.hidden || lost) return;
      const state = still || forms.state();
      const blend = updateForm(u, state);
      detail(state.a, state.b);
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
      canvas.dataset.form = forms.names[blend < .5 ? state.a : state.b];
      canvas.dataset.transition = blend > 0 && blend < 1 ? 'morphing' : 'settled';
      renderer.render(scene, camera);
      if (!still && visible) start();
    }
    function cancel() {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    function start() {
      if (!raf && renderer && !view.hidden && !document.hidden && !lost) raf = requestAnimationFrame(draw);
    }
    function size() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h || view.hidden || lost || canvas.dataset.renderer === 'unavailable') return;
      if (!renderer) {
        try {
          renderer = new THREE.WebGLRenderer({canvas, alpha:true, antialias:false, powerPreference:'low-power'});
        } catch {
          canvas.dataset.renderer = 'unavailable';
          return;
        }
        renderer.setClearColor(0, 0);
        canvas.dataset.renderer = 'webgl';
        detail = createDetail();
        canvas.dataset.pointCount = String(baseCount + extraCount);
      }
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, w <= 760 ? 1.6 : 2));
      renderer.setSize(w, h, false);
      // Shift the optical centre without stretching the model towards the edge.
      camera.setViewOffset(w, h, -offset, 0, w, h);
      width = height * camera.aspect;
      u.uHalfW.value = width / 2;
      available = width * (narrow.matches ? .97 : Math.min(.58, hero.clientWidth * .65 / w));
      u.uPix.value = renderer.getPixelRatio() * (baseCount < 20000 ? 1.07 : Math.min(1.35, Math.max(.83, h / 665)));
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
      canvas.dataset.renderer = 'webgl';
      size();
    });
  };
})();
