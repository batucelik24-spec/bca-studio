/* Studio draws the Welcome stage's actual point cloud on its own canvas.
   The two views are mutually exclusive, so both can use the same pair of morph buffers. */
'use strict';
window.BCAStudioStage = function ({geometry, material, updateForm, height, distance}) {
  const view = document.getElementById('v-studio');
  const canvas = document.getElementById('s-form');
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
        float wing = smoothstep(.075,.74,abs(x));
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
    {scale:1.04, width:8.6, x:0, y:-.04},    // butterfly
    {scale:1.35, width:6.6, x:0, y:-.1},     // peony
    {scale:.96, width:8.6, x:0, y:.02},      // cosmos
    {scale:1.18, width:10.5, x:0, y:-.3},    // black hole
    {scale:.84, width:6.7, x:-.43, y:.62},   // jellyfish
    {scale:.57, width:5.6, x:0, y:.99}       // bouquet
  ];
  let renderer, raf = 0, visible = false, lost = false;
  let paused = forms.isPaused(), still, width;
  let drag = null, turn = 0, velocity = 0, pointerX = 0;
  const controls = document.createElement('div');
  controls.className = 'studio-form-controls';
  controls.dataset.veUi = '';
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', 'Stüdyo nokta animasyonu');
  controls.innerHTML = '<button type="button" class="form-pause"></button>';
  const button = controls.firstElementChild;
  function syncPause() {
    canvas.dataset.paused = String(paused);
    button.textContent = paused ? 'Devam et' : 'Duraklat';
    button.setAttribute('aria-label', paused ? 'Animasyonu sürdür' : 'Animasyonu duraklat');
  }
  syncPause();
  button.addEventListener('click', () => {
    paused = !paused;
    forms.setPaused(paused);
    syncPause();
    if (paused) cancel(); else start();
  });

  function move(e) {
    if (paused || motion.matches) return;
    const rect = canvas.getBoundingClientRect();
    pointerX = (e.clientX - rect.left) / rect.width * 2 - 1;
    u.uMouse.value.set(pointerX * width / 2, (.5 - (e.clientY - rect.top) / rect.height) * height, 0);
    if (drag !== null) {
      velocity = (e.clientX - drag) * .006;
      drag = e.clientX;
      turn += velocity;
    }
  }
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerdown', e => {
    if (paused || motion.matches || !e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    drag = e.clientX;
    velocity = 0;
  });
  canvas.addEventListener('lostpointercapture', () => { drag = null; });
  canvas.addEventListener('pointerleave', () => {
    pointerX = 0;
    u.uMouse.value.set(99, 99, 0);
  });

  function draw() {
    raf = 0;
    if (!visible || view.hidden || document.hidden || lost) return;
    const state = still || forms.state();
    const blend = updateForm(u, state);
    const a = frames[state.a], b = frames[state.b];
    const mix = (x,y) => x + (y-x)*blend;
    const fit = Math.min(1, width / mix(a.width, b.width));
    u.uScale.value = fit * mix(a.scale, b.scale);
    u.uPos.value.set(fit * mix(a.x, b.x), fit * mix(a.y, b.y), 0);
    if (!still && !paused) {
      if (drag === null) { turn += velocity; velocity *= .94; }
      u.uRot.value += (turn + pointerX * .25 - u.uRot.value) * .05;
      u.uTime.value = forms.clock();
    }
    canvas.dataset.form = forms.names[blend < .5 ? state.a : state.b];
    canvas.dataset.transition = blend > 0 && blend < 1 ? 'morphing' : 'settled';
    renderer.render(scene, camera);
    if (!paused && !still) start();
  }
  function cancel() {
    cancelAnimationFrame(raf);
    raf = 0;
  }
  function start() {
    if (!raf && renderer && visible && !view.hidden && !document.hidden && !lost) raf = requestAnimationFrame(draw);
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
      canvas.dataset.pointCount = String(geometry.attributes.position.count);
      canvas.after(controls);
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, w <= 760 ? 1.6 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    width = height * camera.aspect;
    u.uHalfW.value = width / 2;
    const sparse = geometry.attributes.position.count < 20000;
    u.uPix.value = renderer.getPixelRatio() * (sparse ? 1.25 : Math.min(1.3, Math.max(.87, h / 545)));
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
  new ResizeObserver(size).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) size(); else cancel();
  }).observe(canvas);
  document.addEventListener('visibilitychange', () => document.hidden ? cancel() : start());
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    lost = true;
    cancel();
    controls.hidden = true;
    canvas.dataset.renderer = 'context-lost';
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    controls.hidden = false;
    canvas.dataset.renderer = 'webgl';
    size();
  });
};
