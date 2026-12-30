/* BCA — reference-led schematic 3D reconstructions, not construction models.
 * Every object below has XYZ surfaces. No photograph, alpha silhouette or
 * luminance depth is used by the renderer. Reference notes: holograms-notes.md.
 */
(function () {
  'use strict';
  const T = window.THREE;
  document.documentElement.dataset.holoLibrary=T?'ready':'three-missing';
  if (!T) return;
  const TAU = Math.PI * 2, V = (x,y,z) => new T.Vector3(x,y,z);
  const surface = new T.MeshPhongMaterial({color:0x135969,emissive:0x042733,shininess:65,side:T.DoubleSide});
  const glass = new T.MeshPhongMaterial({color:0x125364,emissive:0x031c25,transparent:true,opacity:.28,depthWrite:false,side:T.DoubleSide});
  const bright = new T.MeshPhongMaterial({color:0x48d7e5,emissive:0x104655,shininess:80});
  const edge = new T.LineBasicMaterial({color:0x62e6ff,transparent:true,opacity:.72});
  const fine = new T.LineBasicMaterial({color:0x42c9e2,transparent:true,opacity:.36});
  function mesh(g,geo,mat=surface,edges=true) {
    const m = new T.Mesh(geo,mat);g.add(m);
    if(edges) m.add(new T.LineSegments(new T.EdgesGeometry(geo,25),edge));
    return m;
  }
  function box(g,x,y,z,w,h,d,mat=surface) {const m=mesh(g,new T.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);return m;}
  function line(g,pts,mat=edge,closed=false) {const l=new (closed?T.LineLoop:T.Line)(new T.BufferGeometry().setFromPoints(pts.map(p=>Array.isArray(p)?V(...p):p)),mat);g.add(l);return l;}
  function beam(g,a,b,r=.018,mat=bright) {a=V(...a);b=V(...b);const m=mesh(g,new T.CylinderGeometry(r,r,a.distanceTo(b),5),mat,false);m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(V(0,1,0),b.sub(a).normalize());return m;}
  function cylinder(g,x,y,z,r,h,mat=surface,segments=48) {const m=mesh(g,new T.CylinderGeometry(r,r,h,segments),mat);m.position.set(x,y,z);return m;}
  function panel(g,pts,thick=.05) {const s=new T.Shape();pts.forEach((p,i)=>i?s.lineTo(...p):s.moveTo(...p));s.closePath();return mesh(g,new T.ExtrudeGeometry(s,{depth:thick,bevelEnabled:false,curveSegments:24}));}
  function gridSurface(g,fn,nu=32,nv=16,mat=surface) {
    const pos=[],idx=[];
    for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++)pos.push(...fn(i/nu,j/nv));
    for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*(nu+1)+i,b=a+1,c=a+nu+1;idx.push(a,c,b,b,c,c+1);}
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals();mesh(g,geo,mat,false);
    for(let j=0;j<=nv;j+=2)line(g,Array.from({length:nu+1},(_,i)=>fn(i/nu,j/nv)),fine);
    for(let i=0;i<=nu;i+=2)line(g,Array.from({length:nv+1},(_,j)=>fn(i/nu,j/nv)),fine);
  }
  function ellipse(g,a,b,y,mat=edge) {line(g,Array.from({length:128},(_,i)=>[a*Math.cos(i*TAU/128),y,b*Math.sin(i*TAU/128)]),mat,true);}
  function rectRing(g,w,d,y) {line(g,[[-w/2,y,-d/2],[w/2,y,-d/2],[w/2,y,d/2],[-w/2,y,d/2]],edge,true);}
  const makers={};
  // Torii Gate, proportions from the elevation and the side-post option on sheets 3–4.
  makers.TOR=function(g){
    for(const x of [-11.2,11.2]){
      const post=mesh(g,new T.CylinderGeometry(1.01,1.2,24.3,48));
      post.position.set(x,12.15,0);
      for(const z of [-11.4,11.4]){
        cylinder(g,x,6.5,z,.75,13);
        box(g,x,13.25,z,2,.5,2);
        const cap=mesh(g,new T.CylinderGeometry(0,2.12,.4,4));
        cap.rotation.y=Math.PI/4;
        cap.position.set(x,13.7,z);
      }
      for(const y of [4,8]) box(g,x,y,0,.4,1,26);
      for(const side of [-1,1])box(g,x+side*1.35,21.55,0,1.5,.27,.7,bright);
    }
    box(g,0,20.75,0,37.2,1.5,.7);
    box(g,0,22.9,0,1.7,2.8,.5);
    const lintel=new T.Shape();
    lintel.moveTo(-22.125,28.2);
    lintel.quadraticCurveTo(-17,27.1,-12,27.1);
    lintel.lineTo(12,27.1);
    lintel.quadraticCurveTo(17,27.1,22.125,28.2);
    lintel.lineTo(21.1,25.5);
    lintel.lineTo(-21.1,25.5);
    lintel.closePath();
    mesh(g,new T.ExtrudeGeometry(lintel,{depth:2.6,bevelEnabled:false})).position.z=-1.3;
    panel(g,[[-20.9,25.5],[20.9,25.5],[20.3,24.3],[-20.3,24.3]],2.25).position.z=-1.125;
  };

  makers.AUL=function(g){
    // Ankara University laboratory rig: the supplied overall, reverse and detail
    // renders define the frame, two loading axes, wall specimen and measuring frame.
    // A schematic XYZ reconstruction, sampled by the existing point-cloud renderer.
    const steelColumn=(x,y,z,h,w=.35,d=.42)=>{
      box(g,x,y,z,.055,h,d);
      for(const side of [-1,1])box(g,x+side*w/2,y,z,.045,h,d);
      for(let yy=y-h/2+.18;yy<y+h/2;yy+=.46)box(g,x,yy,z,w,.035,d);
    };
    const steelBeam=(x,y,z,w,h=.38,d=.42)=>{
      box(g,x,y,z,w,h,.045);
      for(const side of [-1,1])box(g,x,y+side*h/2,z,w,.045,d);
      for(let xx=x-w/2+.18;xx<x+w/2;xx+=.52)box(g,xx,y,z,.035,h,d);
    };
    steelBeam(0,.18,0,4.8,.36,.5);
    steelBeam(0,3.32,0,4.55,.42,.5);
    for(const x of [-2.22,2.22]){
      steelColumn(x,1.89,0,3.4);
      box(g,x,-.02,0,.58,.06,1.52);
      for(const z of [-.69,.69])box(g,x,.05,z,.58,.14,.045);
      box(g,x,.39,0,.62,.055,.62);
      box(g,x,3.33,0,.09,.66,.58);
      for(const yy of [.42,3.07,3.58])for(const z of [-.23,.23]){
        cylinder(g,x+.18,yy,z,.025,.07,bright,6);
        cylinder(g,x-.18,yy,z,.025,.07,bright,6);
      }
      const inward=x<0?1:-1;
      const gusset=panel(g,[[x,2.98],[x+inward*.43,2.98],[x,2.65]],.035);
      gusset.position.z=.22;
    }
    // Concrete plinth, layered wall and load spreader, with a clear gap to the head.
    box(g,.12,.49,0,1.62,.23,.57);
    for(let layer=0;layer<25;layer++)box(g,.12,.64+layer*.057,0,1.48,.05,.26,glass);
    for(const x of [-.53,.77]){
      beam(g,[x,.59,.25],[x,.35,.25],.025);
      cylinder(g,x,.61,.25,.042,.045,bright,6);
    }
    steelBeam(.12,2.19,0,1.65,.19,.35);
    for(let i=0;i<14;i++){
      const roller=cylinder(g,-.62+i*.115,2.075,0,.022,.32,bright,10);
      roller.rotation.x=Math.PI/2;
    }
    // Vertical ram through the upper beam and horizontal actuator tied to the column.
    cylinder(g,.12,3.51,0,.105,.52,bright,20);
    cylinder(g,.12,2.92,0,.06,.5,bright,16);
    cylinder(g,.12,2.57,0,.095,.17,surface,20);
    beam(g,[.12,2.48,0],[.12,2.3,0],.04);
    box(g,-2.22,2.01,0,.10,.49,.68);
    beam(g,[-2.14,2.01,0],[-1.65,2.01,0],.12);
    beam(g,[-1.65,2.01,0],[-.66,2.01,0],.042);
    for(const x of [-1.99,-1.5])box(g,x,2.01,0,.04,.31,.31);
    for(const y of [1.88,2.14])for(const z of [-.13,.13])beam(g,[-2,y,z],[-1.48,y,z],.014);
    box(g,-.68,2.01,0,.08,.16,.26);
    // Independent displacement frame, side gauges and crossed specimen gauges.
    steelColumn(1.35,1.21,.10,1.55,.17,.24);
    box(g,1.35,.46,.1,.39,.05,.45);
    for(const y of [.72,1.82]){
      beam(g,[.9,y,.21],[1.35,y,.21],.009);
      box(g,1.09,y,.21,.19,.04,.04,bright);
    }
    for(const x of [-.53,.77]){
      beam(g,[x,.63,.19],[x,1.01,.19],.009);
      box(g,x,.86,.19,.04,.18,.045,bright);
    }
    line(g,[[-.49,.77,.15],[.72,1.92,.15]],fine);
    line(g,[[.72,.77,.15],[-.49,1.92,.15]],fine);
    // Camera and three lighting stands occupy the space in front of the specimen.
    const tripod=(x,z,h)=>{
      beam(g,[x,.06,z],[x,h,z],.014);
      for(let leg=0;leg<3;leg++){
        const a=leg*TAU/3;
        beam(g,[x,h*.42,z],[x+.22*Math.cos(a),.02,z+.22*Math.sin(a)],.009);
      }
    };
    tripod(0,.93,1.12);box(g,0,1.14,.93,.16,.105,.09,bright);
    for(const [x,z,h] of [[-.76,.81,1.4],[.71,.84,1.25],[-.38,1.02,1.12]]){
      tripod(x,z,h);
      const disk=cylinder(g,x,h+.11,z,.115,.014,glass,24);disk.rotation.x=Math.PI/2;
    }
    box(g,-2.89,.48,.12,.46,.96,.42);
    box(g,-2.89,.99,.17,.56,.045,.5);
    box(g,-2.89,1.11,.12,.29,.21,.025,glass);
    line(g,[[-1.8,1.85,.02],[-1.95,.3,.15],[-2.5,.03,.36],[-2.89,.2,.36]],fine);
  };

  makers.HUB=function(g){
    // Floor 3 traces a shallow S in plan. Four floors span about 1/12 of its length in elevation.
    const storey=.136, half=.525;
    const curve=x=>-.18*Math.sin(x*Math.PI/3);
    const p=(x,y,z)=>[x,y,curve(x)+z];
    const strip=(x0,x1,y,w)=>gridSurface(g,(u,v)=>p(x0+(x1-x0)*u,y,w*(2*v-1)),22,1);
    // Pilotis, recessed ground-floor glazing and the open passage towards the plaza.
    for(let i=0;i<=16;i++){
      const x=-2.88+i*.36;
      for(const sign of [-1,1])cylinder(g,x,storey*2,curve(x)+sign*.39,.011,4*storey,bright,8);
    }
    for(const [a,b] of [[-2.82,-.72],[.44,2.83]]){
      gridSurface(g,(u,v)=>p(a+(b-a)*u,v*storey,.31),8,1,glass);
      gridSurface(g,(u,v)=>p(a+(b-a)*u,v*storey,-.31),8,1,glass);
      for(const x of [a,b])box(g,x,storey/2,curve(x),.025,storey,.62);
    }
    for(let k=1;k<=4;k++){
      const y=k*storey;
      if(k===4)strip(-3,3,y,half+.025);
      for(const side of [-1,1]){
        const rim=Array.from({length:61},(_,j)=>p(-3+j*.1,y,side*half));
        line(g,rim,edge);
        if(k!==4)gridSurface(g,(u,v)=>p(-3+6*u,y,side*(half-.15*v)),22,1);
      }
      for(const x of [-3,3])line(g,[p(x,y,-half),p(x,y,half)],edge);
    }
    // Breaks in the exterior screens mark the open loggias shown on the plaza elevations.
    const loggia=[[[0,3],[7,10],[14,16],[24,27]],[[0,2],[5,7],[11,14],[18,20],[27,30]],[[3,5],[9,11],[19,21],[25,27]]];
    for(let level=1;level<=3;level++)for(let bay=0;bay<30;bay++){
      const x=-3+bay*.2,y=level*storey;
      for(const side of [-1,1]){
        const k=side>0?bay:29-bay;
        const recess=loggia[level-1].some(([a,b])=>k>=a&&k<b);
        const z=side*(recess ? .24 : half-.015);
        gridSurface(g,(u,v)=>p(x+.2*u,y+v*storey,z),1,1,recess?glass:surface);
        if(!recess)for(let j=1;j<4;j++)line(g,[p(x+j*.05,y,z),p(x+j*.05,y+storey,z)],fine);
      }
    }
    for(const x of [-2.82,2.85])box(g,x,2.48*storey,curve(x),.016,2.94*storey,.78,glass);
    // Suspended public walkway and its outward-folding paired stair flights.
    const route=[[-.95,.016,1.28],[-.57,.14,1.10],[.47,.14,1.04],[.86,.27,.85],[1.36,.27,curve(1.36)+.48]];
    for(let i=1;i<route.length;i++){
      const a=V(...route[i-1]),b=V(...route[i]),v=b.clone().sub(a),side=V(-v.z,0,v.x).normalize();
      gridSurface(g,(u,w)=>a.clone().lerp(b,u).addScaledVector(side,.22*(w-.5)).toArray(),6,1);
      for(const s of [-.11,.11])beam(g,a.clone().addScaledVector(side,s).toArray(),b.clone().addScaledVector(side,s).toArray(),.013);
    }
    // Independent circular conference hall on the plaza side, below the main roof.
    const hall=new T.Group();hall.position.set(-1.29,0,2.27);g.add(hall);
    cylinder(hall,0,.122,0,.78,.244,glass,60);
    for(const h of [.008,.132,.25])ellipse(hall,.79,.79,h);
    for(let i=0;i<28;i++){
      const x=.786*Math.cos(TAU*i/28),z=.786*Math.sin(TAU*i/28);
      line(hall,[[x,0,z],[x,.244,z]],fine);
    }
  };

  makers.PCE=function(g){
    // The interface is presented on a phone: sample its frame, screen and controls in XYZ.
    const w=1.65,h=3.4,r=.22,s=new T.Shape();
    s.moveTo(-w/2+r,-h/2);s.lineTo(w/2-r,-h/2);s.quadraticCurveTo(w/2,-h/2,w/2,-h/2+r);
    s.lineTo(w/2,h/2-r);s.quadraticCurveTo(w/2,h/2,w/2-r,h/2);s.lineTo(-w/2+r,h/2);
    s.quadraticCurveTo(-w/2,h/2,-w/2,h/2-r);s.lineTo(-w/2,-h/2+r);s.quadraticCurveTo(-w/2,-h/2,-w/2+r,-h/2);
    const frame=mesh(g,new T.ExtrudeGeometry(s,{depth:.13,bevelEnabled:true,bevelSize:.035,bevelThickness:.025,bevelSegments:3,curveSegments:16}));frame.position.z=-.065;
    box(g,0,0,.09,1.47,3.12,.012,glass);
    box(g,0,1.37,.12,.47,.11,.025,bright);
    box(g,0,-1.35,.12,.48,.026,.016,bright);
    box(g,-.84,.67,0,.045,.32,.07,bright);box(g,.84,.48,0,.045,.46,.07,bright);
    box(g,-.34,.65,.12,.58,.14,.014,bright);box(g,0,-.76,.12,1.2,.28,.018,bright);
    for(let j=0;j<3;j++)box(g,0,-.18-j*.17,.12,1.15,.025,.018,bright);
  };

  makers.BDP=function(g){
    // Six cylindrical speaker chambers, 3 across × 2 high, black end grilles, on a single pole with a round foot.
    for(let row=0;row<2;row++)for(let col=0;col<3;col++){
      const x=(col-1)*.84,y=(row-.5)*.84;
      const m=mesh(g,new T.CylinderGeometry(.42,.42,2.0,64),surface);m.rotation.x=Math.PI/2;m.position.set(x,y,0);
      for(const z of [-1.0,1.0]){
        const disk=mesh(g,new T.CircleGeometry(.4,48),glass,false);disk.position.set(x,y,z);
        const ring=mesh(g,new T.TorusGeometry(.4,.02,6,64),bright,false);ring.position.set(x,y,z);
        for(let k=-5;k<=5;k++){const xx=k*.066,yy=Math.sqrt(.36*.36-xx*xx);line(g,[[x+xx,y-yy,z],[x+xx,y+yy,z]],fine);}
      }
    }
    cylinder(g,0,-2.35,0,.07,3.1,bright,16);                          // pole
    cylinder(g,0,-3.9,0,.85,.06,surface,64);                          // round foot
    box(g,0,-.95,0,.5,.12,.5);                                        // mount
  };

  makers.ABR=function(g){
    // Open through-cells. Two opposed segmental arches intersected by the central cross, plus perimeter cells.
    const depth=1.25,t=.045;
    for(const y of [-.93,-.56,0,.56,.93])box(g,0,y,0,3.08,t,depth);
    for(const x of [-1.52,1.52])box(g,x,0,0,t,1.9,depth);
    for(const x of [-1.02,1.02])box(g,x,0,0,t,1.86,depth);
    box(g,0,0,0,t,1.86,depth);
    for(const x of [-.51,.51])for(const y of [-.745,.745])box(g,x,y,0,t,.37,depth);
    const profile=(span,rise)=>{
      const arch=new T.Shape();
      arch.moveTo(-span,0);
      arch.quadraticCurveTo(0,2*rise,span,0);
      arch.quadraticCurveTo(0,-2*rise,-span,0);
      return arch;
    };
    const shape=profile(1.24,.56);
    shape.holes.push(profile(1.13,.50));
    mesh(g,new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:36})).position.z=-depth/2;
    for(const x of [-1.55,1.55])for(let z=-.55;z<=.55;z+=.105)beam(g,[x,-.91,z],[x,.91,z],.007,bright);
  };

  makers.WA=function(g){
    // Render, assembled axon and plans 3–5. Opposing triangular cores flank
    // the diagonal elevated passage, with a free deck under the cut.
    const r=.61, storey=.28, lobby=.56, deck=lobby+2*storey, soffit=deck+3*storey, roof=lobby+18*storey;
    const square=(y,h,w,mat)=>box(g,0,y+h/2,0,w,h,w,mat);
    square(0,.03,1.27);square(.02,lobby-.02,.84,glass);
    square(lobby,.04,1.29);square(lobby+.04,deck-lobby-.04,1.15,glass);
    square(deck-.015,.03,1.24);
    const crossing=box(g,0,deck,0,.53,.036,2.39);crossing.rotation.y=Math.PI/4;
    for(const s of [-1,1]){
      const p=panel(g,[[s*r,s*r],[-s*.12,s*r],[s*r,-s*.12]],soffit-deck);
      p.rotation.x=-Math.PI/2;p.position.y=deck;
      for(let j=1;j<3;j++){
        const y=deck+j*storey;
        line(g,[[s*r,y,s*.12],[s*r,y,-s*r],[-s*.12,y,-s*r]],edge,true);
      }
    }
    square(soffit,roof-soffit,1.13,glass);square(soffit,.036,1.26);square(roof,.045,1.28);
    for(let side=0;side<4;side++){
      const wall=new T.Group();wall.rotation.y=side*Math.PI/2;g.add(wall);
      for(let i=0;i<=12;i++){
        const x=(i/6-1)*r;
        beam(wall,[x,lobby,r],[x,deck,r],.008);
        beam(wall,[x,soffit,r],[x,roof,r],i%4===0?.016:.008);
        if(side%2===0?x<=.12:x>=-.12)beam(wall,[x,deck,r],[x,soffit,r],.009);
      }
      for(let j=0;j<2;j++){
        const x=(j-1)*r;
        for(const s of [1,-1])beam(wall,[x,s===1?.02:lobby,r],[x+r,s===1?lobby:.02,r],.018);
      }
      for(let j=1;j<13;j++)line(wall,[[-r,soffit+j*storey,r],[r,soffit+j*storey,r]],fine);
      for(let k=0;k<=9;k++){
        const y=soffit+k*storey;
        beam(wall,[-r,y+4*storey,r+.006],[r,y,r+.006],.011);
      }
      // Broad planted strips turn at the facade corners and skirt the void.
      const strip=(x1,y1,x2,y2)=>{
        const band=panel(wall,[[x1,y1],[x2,y2],[x2,y2-.53],[x1,y1-.53]],.062);
        band.position.z=r+.012;
      };
      if(side%2===0){
        strip(-r,soffit+2.13,r,soffit+.90);
        const cap=panel(wall,[[.09,roof-.025],[r,roof-.025],[r,roof-.555]],.062);
        cap.position.z=r+.012;
      }else{
        strip(-r,roof-.025,r,roof-1.26);
        strip(-r,soffit+.9,.07,soffit+.185);
      }
    }
  };

  makers.ALT=function(g){
    // Altuni street and aerial views, checked against the chamfered plans.
    const plinth=.49, terrace=1.43, shaft=1.84, crown=4.71, roof=5.68;
    function plate(y,h,r){
      const a=r-.16;
      const p=panel(g,[[-a,-r],[a,-r],[r,-a],[r,a],[a,r],[-a,r],[-r,a],[-r,-a]],h);
      p.rotation.x=-Math.PI/2;p.position.y=y;
    }
    plate(0,plinth,.645);plate(plinth,.035,.742);plate(plinth+.035,terrace-plinth-.035,.695);
    plate(terrace,.025,.72);plate(terrace+.025,.175,.56);plate(terrace+.2,shaft-terrace-.2,.692);
    plate(shaft,crown-shaft,.676);
    for(let i=0;i<=13;i++)plate(shaft+i*(crown-shaft)/13,.023,.714);
    plate(crown,.78,.639);plate(crown+.78,roof-crown-.78,.696);plate(roof,.026,.716);
    // Masonry spandrel with actual curved reveals, one large opening per face.
    function arcade(wall,x,y,z,width,height,r,spring){
      const pts=[[-width/2,0],[-r,0]];
      for(let i=0;i<=18;i++){
        const a=i*Math.PI/18;pts.push([-r*Math.cos(a),spring+r*Math.sin(a)]);
      }
      pts.push([r,0],[width/2,0],[width/2,height],[-width/2,height]);
      const p=panel(wall,pts,.066);p.position.set(x,y,z);
    }
    for(let side=0;side<4;side++){
      const wall=new T.Group();wall.rotation.y=side*Math.PI/2;g.add(wall);
      for(let j=-2;j<=2;j++)arcade(wall,j*.218,0,.644,.218,plinth,.078,j===0?.208:.251);
      for(let j=0;j<=7;j++){
        const x=(j/7-.5)*1.08;
        box(wall,x,(plinth+terrace)/2,.7,.033,terrace-plinth,.042);
        box(wall,x,(shaft+terrace)/2,.697,.028,shaft-terrace,.032);
      }
      for(let j=1;j<5;j++)box(wall,0,plinth+j*(terrace-plinth)/5,.704,1.09,.033,.033);
      for(let j=-6;j<=6;j++){
        const x=j*.083;
        beam(wall,[x,shaft,.685],[x,crown,.685],.008);
        if(Math.abs(x)<.42)beam(wall,[x,crown,.648],[x,crown+.83,.648],.008);
      }
      arcade(wall,0,crown,.638,1.09,.872,.418,.41);
      const corner=box(wall,.621,(crown+roof)/2,.621,.225,roof-crown,.025);
      corner.rotation.y=Math.PI/4;
      box(wall,0,roof-.025,.704,1.09,.047,.028);
    }
  };

  // Stadium and canopy skins. Keep creases on the actual perimeter only.
  function canopySkin(g,sample,nu,nv,material=surface){
    const xyz=[],index=[];
    for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
      xyz.push(...sample(i/nu,j/nv));
      if(i<nu && j<nv){
        const a=j*(nu+1)+i,b=a+nu+1;
        index.push(a,b,a+1,b,b+1,a+1);
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    geo.setIndex(index);geo.computeVertexNormals();mesh(g,geo,material,false);
  }
  function stadiumCurve(g,fn,steps=96,mat=edge){
    line(g,Array.from({length:steps+1},(_,i)=>fn(i/steps)),mat);
  }
  function bowl(g,outer,top){
    // Sloping seating around the rectangular pitch with the concourse break.
    const stand=(u,v)=>{
      const t=TAU*u,x=Math.cos(t),z=Math.sin(t);
      const k=1/Math.max(Math.abs(x)/1.21,Math.abs(z)/.82),p=outer(u);
      return [x*k*(1-v)+p[0]*v,.018+top*v,z*k*(1-v)+p[1]*v];
    };
    canopySkin(g,stand,96,2);
    for(const v of [0,.44,.54,1])stadiumCurve(g,u=>stand(u,v),96,fine);
    canopySkin(g,(u,v)=>[(u-.5)*2.46,0,(v-.5)*1.68],1,1,glass);
    rectRing(g,2.12,1.37,.012);line(g,[[0,.012,-.68],[0,.012,.68]]);ellipse(g,.18,.18,.012);
  }
  // Plan 3 and the landscape aerial: a folded perimeter of repeating arched
  // bays. Straight field-side runs turn through rounded corners, while the
  // opening at the ridge remains a rectangle.
  makers.TAS=function(g){
    const bays=44,R=1.29,X=1.21,Z=.86,Q=X+Z+R*Math.PI/2;
    // Equal arc-length spacing prevents arch widths changing at the corners.
    function outline(u){
      const turn=4*(u-Math.floor(u)),q=Math.floor(turn),f=turn-q;
      const l=(q%2?1-f:f)*Q;
      let x,z;
      if(l<Z){x=X+R;z=l;}
      else if(l<Z+R*Math.PI/2){const a=(l-Z)/R;x=X+R*Math.cos(a);z=Z+R*Math.sin(a);}
      else{x=Q-l;z=Z+R;}
      return [q===1||q===2?-x:x,q>1?-z:z];
    }
    const slab=(u,v)=>{const [x,z]=outline(u);return [x*(.91+.19*v),.175,z*(.91+.19*v)];};
    canopySkin(g,slab,88,1);stadiumCurve(g,u=>slab(u,1));
    canopySkin(g,(u,v)=>{const [x,z]=outline(u);return [x*.95,.175*v,z*.95];},88,1);
    bowl(g,u=>outline(u).map(x=>.9*x),.65);
    for(let i=0;i<bays;i++){
      const facade=(s,y,offset=0)=>{
        const [x,z]=outline((i+s)/bays),r=.975+.032*Math.abs(2*s-1)-offset;
        return [x*r,y,z*r];
      };
      // Wide piers, pointed openings, reveal and a single folded roof bay.
      const soffit=s=>{
        const a=Math.abs(s-.5)/.296;
        return .646+.136*Math.pow(Math.max(0,1-a),.58);
      };
      for(const side of [-1,1]){
        const opening=u=>.5+side*.296*(1-u*u);
        canopySkin(g,(u,v)=>facade(.5+side*(.296+.204*u),.175+.77*v),2,1);
        canopySkin(g,(u,v)=>{const s=opening(u);return facade(s,soffit(s)*(1-v)+.945*v);},6,1);
        const edgePath=u=>facade(opening(u),soffit(opening(u)));
        const foot=facade(opening(0),.175);
        line(g,[foot,...Array.from({length:7},(_,j)=>edgePath(j/6))]);
        canopySkin(g,(u,v)=>facade(opening(0),.175+.471*v,.045*u),1,1);
        canopySkin(g,(u,v)=>facade(opening(u),soffit(opening(u)),.045*v),6,1);
      }
      const roof=(s,v)=>{
        // Parallel folds along each straight run fan out at the four corners.
        const [x,,z]=facade(s,0),ix=Math.min(1.12,Math.max(-1.12,x)),iz=Math.min(.745,Math.max(-.745,z));
        return [x+v*(ix-x),.945+.134*v+.05*Math.sin(Math.PI*s)*(1-.62*v),z+v*(iz-z)];
      };
      canopySkin(g,roof,8,2);stadiumCurve(g,u=>roof(u,0),8);
      line(g,[roof(0,0),roof(0,1)],fine);
    }
    rectRing(g,2.24,1.49,1.08);
    canopySkin(g,(u,v)=>{const p=slab(u,1);p[1]-=.038*v;return p;},88,1);
  };

  // The ALJ model and dusk views show one twisting ribbon, with a separate
  // sawtooth arcade below. The low upper shell surrounds an elliptical oculus.
  makers.ALJ=function(g){
    const polar=(u,r,y)=>[2.5*r*Math.cos(TAU*u),y,2.20*r*Math.sin(TAU*u)];
    bowl(g,u=>{const t=TAU*u;return [2.04*Math.cos(t),1.76*Math.sin(t)];},.64);
    const dome=(u,r,y)=>{const p=polar(u,r,y);p[2]*=1-.13*Math.max(0,1-(r-.41)/.457);return p;};
    const roof=(u,v)=>dome(u,.53+.337*v,.955-.155*v*v-.032*v);
    canopySkin(g,roof,120,9);
    canopySkin(g,(u,v)=>dome(u,.411+.119*v,.955),120,1);
    canopySkin(g,(u,v)=>dome(u,.411,.955-.115*v),120,1,glass);
    for(const r of [.411,.53])stadiumCurve(g,u=>dome(u,r,.955));
    stadiumCurve(g,u=>roof(u,1));
    const plinth=(u,v)=>polar(u,.76+.26*v,.119);
    canopySkin(g,plinth,100,1);stadiumCurve(g,u=>plinth(u,1));
    canopySkin(g,(u,v)=>polar(u,.795,.12*v),100,1);
    const zig=u=>Math.abs((u*18%1)-.5)*2;
    const sill=(u,v)=>polar(u,.875+.018*v,.12+.151*zig(u)+.045*v);
    canopySkin(g,sill,72,1);stadiumCurve(g,u=>sill(u,0),72);
    for(let i=0;i<144;i++){
      const u=i/144;
      const rib=(s,v)=>{
        const t=u+s*.0035;
        return v<.8 ? polar(t,.886+.12*v,.153+.151*zig(t)+v*(.684-.189*zig(t))) :
          polar(t,.982-(v-.8)*.575,.70+.34*(v-.8));
      };
      canopySkin(g,rib,1,5,bright);
    }
    canopySkin(g,(u,v)=>{const p=plinth(u,1);p[1]-=.05*v;return p;},100,1);
    // Ribbon rises at the long-side entrances and folds back towards the fins.
    const ribbon=(u,v)=>{
      const a=TAU*u,w=.5+.5*Math.cos(2*a+1.55);
      const k=Math.pow(w,1.35);
      const y=.14+.435*k+v*(.216-.093*k);
      return polar(u,.943+.038*k+.06*v+.018*Math.sin(v*Math.PI),y);
    };
    canopySkin(g,ribbon,144,4);
    for(const v of [0,1])stadiumCurve(g,u=>ribbon(u,v),144);
    canopySkin(g,(u,v)=>{const p=ribbon(u,1);return [p[0]*(1-.081*v),p[1]-.014*v,p[2]*(1-.081*v)];},144,1);
  };

  // Opera and concert hall have different spans and summit heights. Each
  // is a tensile fan between the slot mast and six low, scalloped edges.
  makers.OPR=function(g){
    for(const side of [-1,1]){
      const opera=side<0,w=opera?3.21:2.72,d=opera?1.26:1.03,h=opera?1.91:1.52;
      const x0=.12,gutter=opera?.33:.265;
      const ends=[[0,.85],[.43,1],[1,.82],[.92,0],[1,-.82],[.43,-1],[0,-.85]];
      for(let i=0;i<ends.length-1;i++){
        const a=ends[i],b=ends[i+1];
        const tent=(s,r)=>{
          const arch=4*s*(1-s);
          const x=a[0]+s*(b[0]-a[0]),z=a[1]+s*(b[1]-a[1]);
          const hem=gutter+.068*arch-.093*(1-Math.min(1,Math.abs(x-.43)*2.8));
          const y=hem+(h-hem)*Math.pow(1-r,1.95)+.034*arch*r*(1-r);
          const pinch=1-.068*arch*r;
          return [side*(x0+w*x*r*pinch),y,d*z*r*pinch];
        };
        canopySkin(g,tent,10,22);
        stadiumCurve(g,s=>tent(s,1),16);stadiumCurve(g,r=>tent(0,r),24);
        if(i===5)stadiumCurve(g,r=>tent(1,r),24);
      }
      // Recessed curved enclosure below each overhang and glazing to main axis.
      const wall=(u,v)=>{
        const a=TAU*u;
        return [side*(x0+w*(.46+.401*Math.cos(a))),.007+v*(gutter-.05),d*.77*Math.sin(a)];
      };
      stadiumCurve(g,u=>wall(u,0),56);
      canopySkin(g,wall,56,1,glass);
      const slot=(s,v)=>[side*x0,v*(gutter+(h-gutter)*Math.pow(1-s,1.95)),d*.85*s];
      for(const dir of [-1,1]){
        canopySkin(g,(s,v)=>{const p=slot(s,v);p[2]*=dir;return p;},22,1,glass);
      }
      beam(g,[side*x0,0,0],[side*x0,h,0],.015);
    }
    canopySkin(g,(s,t)=>[-3.31+6.12*s,0,2.45*(t-.5)],1,1);
  };

  makers.STC=function(g){
    // Site-plan traces, with raking roof profiles from the two sections and the street / model views.
    const site=new T.Group();g.add(site);site.rotation.y=2.12+Math.PI; // Face the courtyard toward the initial scan.
    const xyz=(x,z,h)=>[(x-285)/90,h/90,(z-392)/90];
    function mass(plan,base,top,offset=[0,0],mat=surface){
      const n=plan.length,lo=plan.map(([x,z])=>xyz(x,z,base));
      const hi=plan.map(([x,z],i)=>xyz(x+offset[0],z+offset[1],Array.isArray(top)?top[i]:top));
      const tris=T.ShapeUtils.triangulateShape(plan.map(([x,z])=>new T.Vector2(x,z)),[]);
      const idx=[];
      for(const [a,b,c] of tris)idx.push(a,b,c,a+n,c+n,b+n);
      for(let i=0;i<n;i++){const j=(i+1)%n;idx.push(i,j,i+n,j,j+n,i+n);}
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute([...lo,...hi].flat(),3));
      geo.setIndex(idx);geo.computeVertexNormals();mesh(site,geo,mat);
    }
    // Western arm, semicircular court and lower crossbar framing the entry.
    mass([[84,336],[119,322],[199,423],[154,453]],0,48);
    mass([[91,503],[205,425],[236,456],[115,546]],0,39);
    mass([[83,495],[206,412],[235,454],[106,544]],38,[61,55,55,61],[-9,0]);
    const arc=(r,h)=>Array.from({length:41},(_,j)=>{
      const a=2.49+j*Math.PI/40;return xyz(142+r*Math.cos(a),440+r*Math.sin(a),h);
    });
    for(const h of [1,6,11])line(site,arc(77-h*.75,h),edge);
    gridSurface(site,(u,v)=>{
      const a=2.49+u*Math.PI,r=77-v*8;
      return xyz(142+r*Math.cos(a),440+r*Math.sin(a),v*11);
    },24,1);
    // Angled connection runs above the plaza. The lower level remains open.
    mass([[142,352],[256,282],[293,317],[178,389]],21,44,[0,0],glass);
    mass([[136,349],[254,278],[296,319],[178,392]],43,47);
    // The two ends fold back around the circular pavilion, narrowing into long blades.
    mass([[196,477],[278,424],[357,548],[502,601],[494,625],[249,583]],0,[44,47,49,20,20,50]);
    mass([[253,571],[354,541],[518,598],[505,626]],19,[56,56,24,24]);
    mass([[279,267],[435,217],[474,295],[452,331],[406,283],[308,336]],0,42);
    mass([[312,263],[543,175],[552,198],[350,302]],18,[54,24,24,52]);
    mass([[186,220],[256,188],[348,273],[302,329]],0,36,[0,0],glass);
    mass([[181,220],[256,190],[346,272],[304,331]],31,[90,90,55,55],[-14,-10]);
    // The high glazed wedge rises back over the low entry wing with an inclined prow.
    mass([[140,409],[211,365],[330,538],[272,558]],34,60,[0,0],glass);
    mass([[133,404],[206,357],[338,533],[270,558]],57,[111,111,66,66],[-13,-9],glass);
    const frame=[[119,394,111],[193,347,111],[325,524,66],[257,549,66]].map(a=>xyz(...a));
    line(site,frame,edge,true);
    for(let i=0;i<4;i++)beam(site,frame[i],frame[(i+1)%4],.03);
    // Splayed white ribs at the high end and the opposing research wing.
    for(const [base,heads] of [
      [[172,381,35],[[119,394,111],[193,347,111],[222,385,101]]],
      [[225,449,33],[[193,347,111],[258,430,91],[325,524,66]]],
      [[211,204,2],[[167,210,90],[242,180,90],[272,208,78]]],
      [[259,290,5],[[167,210,90],[240,275,71],[290,321,55]]]
    ])for(const h of heads)beam(site,xyz(...base),xyz(...h),.026);
    // Detached sphere and crossed orbital ribs sit on the circular forecourt.
    const orb=new T.Group();site.add(orb);orb.position.set(...xyz(405,442,0));
    cylinder(orb,0,.02,0,.52,.04,surface,60);
    const ball=mesh(orb,new T.SphereGeometry(.31,28,16,0,TAU,0,Math.PI*.71),glass,false);ball.position.y=.23;
    for(const a of [-.8,.8]){
      const loop=line(orb,Array.from({length:33},(_,i)=>[.44*Math.cos(i*Math.PI/32),.04+.52*Math.sin(i*Math.PI/32),0]),edge);
      loop.rotation.y=a;loop.rotation.x=.25;
    }
  };

  makers.SOC=function(g){
    // Front and courtyard axons, street render, floor plates and sections.
    // Local X follows the eight-bay frontage. The lower wing turns into +Z.
    const fh=.327,bay=.372,W=8*bay,depth=.86;
    function block(x0,x1,z0,z1,y0,y1,mat=surface){
      return box(g,(x0+x1)/2,(y0+y1)/2,(z0+z1)/2,x1-x0,y1-y0,z1-z0,mat);
    }
    function footprint(points,y,h){
      const p=panel(g,points.map(([x,z])=>[x,-z]),h);p.rotation.x=-Math.PI/2;p.position.y=y;
    }
    const spine=[[0,0],[W,0],[W,depth],[1.42,depth],[.45,1.04],[0,depth]];
    const lower=[[-.92,1.14],[.18,1.14],[.18,3.18],[-.92,3.18]];
    footprint(spine,-.33,.33);footprint(lower,-.33,.33);
    footprint([[-.92,2.08],[-.92,1.14],[0,0],[.68,.44],[.18,2.08]],-.33,.33);
    // A recessed facade behind the balcony grid, interrupted by the communal floor.
    block(0,W,0,.668,0,5*fh);block(0,W,0,.682,6*fh,10*fh);
    for(const i of [0,1,2,3,4,5,6,8,10]){
      block(-.01,W+.01,-.01,depth,i*fh,i*fh+.026);
      if(i===5||i===10)continue;
      for(let j=0;j<=8;j++){
        const x=j*bay;
        block(x-.012,x+.012,.664,depth,i*fh,(i+(i>=6?2:1))*fh);
      }
      for(let j=0;j<8;j++){
        const x=j*bay;
        for(let n=1;n<=2;n++)line(g,[[x,i*fh+.05*n,depth],[x+bay,i*fh+.05*n,depth]],fine);
      }
    }
    // Projecting square boxes and double-height reveals, mapped from the axon.
    for(const [j,i,count=1] of [[1,0],[5,1],[7,1],[3,2],[1,3],[3,4],[7,4],[0,6],[5,6,2],[7,7],[1,9],[3,8,2],[6,9]]){
      const x=j*bay,y=i*fh,h=count*fh;
      for(const a of [x,x+bay-.029])block(a,a+.029,.78,.965,y,y+h,bright);
      for(const a of [y,y+h-.029])block(x,x+bay,.78,.965,a,a+.029,bright);
    }
    // A re-entrant gap below the shared glazed corner. Short balconies
    // project at two intermediate landings, leaving the void open.
    block(-.04,.72,.77,1.17,0,5*fh);
    block(-.82,.075,.91,1.68,0,5*fh);
    for(const i of [2,4])block(.05,.45,1.15,1.54,i*fh,i*fh+.045);
    const bridge=[[-.91,1.16],[0,.12],[.92,.67],[.92,.86],[.05,1.78],[-.91,1.78]];
    footprint(bridge,5*fh,2*fh);
    block(0,W,0,.82,5*fh,6*fh,glass);
    for(let j=0;j<=25;j++){
      const x=j*W/25;
      beam(g,[x,5*fh,.852],[x,6*fh,.852],.009);
    }
    for(const i of [5,6,7])footprint(bridge,i*fh,.027);
    for(let j=0;j<=12;j++){
      const t=j/12,x=.93-.87*t,z=.87+.92*t;
      beam(g,[x,5*fh,z],[x,7*fh,z],.011);
    }
    // The far end of the side wing stops first. Two terraces recede
    // toward the diagonal bridge rather than tapering every storey.
    for(let i=0;i<6;i++){
      const y=i*fh,end=i<4?3.18:i===4?2.71:2.31;
      block(-.92,.01,1.44,end,y,y+fh);
      block(-.93,.206,1.44,end,y+fh-.026,y+fh);
      for(let z=1.77;z<end+.025;z+=.46)block(.01,.2,z-.014,z+.014,y,y+fh);
      line(g,[[.19,y+.113,1.74],[.19,y+.113,end]],edge);
    }
    // Open-air floor streets, stair and lift at the courtyard junction.
    for(let i=0;i<10;i++){
      const y=i*fh;
      block(0,W,-.22,0,y,y+.026);
      line(g,[[0,y+.117,-.215],[W,y+.117,-.215]],fine);
      if(i<6)block(-1.12,-.92,1.15,3.18-.43*Math.max(0,i-3),y,y+.026);
    }
    block(2.66,W,-.305,.025,0,10*fh);
    footprint([[-.36,.81],[.16,.29],[.49,.61],[-.04,1.13]],0,9.21*fh);
    footprint([[-.92,1.14],[.06,.16],[.18,.65],[-.58,1.43],[-.92,1.43]],0,7.87*fh);
    footprint([[-.58,.8],[.06,.16],[.31,.51],[-.32,1.03]],0,9.37*fh);
    const lift=block(-.62,-.16,.53,.78,0,10.22*fh);
    lift.rotation.y=Math.PI/4;
  };

  makers.DYF=function(g){
    // Both seasonal renders show a raised pavilion, seen at the corner of two kinetic screens.
    const w=4,d=3.65,h=1.43,y=.29;
    box(g,0,y-.068,0,w+.04,.136,d+.04);
    for(const x of [-1.52,0,1.52])for(const z of [-1.35,1.35])box(g,x,.077,z,.14,.154,.14);
    box(g,0,y+h+.025,0,w,.05,d);
    box(g,.05,y+h+.168,-.06,w*.57,.255,d*.58);
    // Group the blade surfaces into one mesh. The projected width changes with each axle angle.
    const positions=[],indices=[];
    for(let side=0;side<4;side++){
      const length=side%2?d:w,offset=side%2?w*.5:d*.5;
      const normal=V(Math.sin(side*Math.PI/2),0,Math.cos(side*Math.PI/2));
      const along=V(normal.z,0,-normal.x);
      const point=(x,Y,z)=>V(0,Y,0).addScaledVector(along,x).addScaledVector(normal,offset+z);
      const cols=side%2?30:33,rows=12,dx=length/cols,dy=h/rows;
      for(let j=0;j<=rows;j++)line(g,[point(-length/2,y+j*dy,0),point(length/2,y+j*dy,0)],fine);
      for(let i=0;i<cols;i++){
        const x=-length/2+(i+.5)*dx;
        if(i%2===0)line(g,[point(x,y,0),point(x,y+h,0)],fine);
        for(let j=0;j<rows;j++){
          const phase=i*.51+j*.74+side;
          const angle=(side%2 ? .12 : .74)+.49*Math.sin(phase)+.35*Math.sin(i*2.37-j*1.5);
          const center=point(x,y+(j+.5)*dy,0);
          const blade=along.clone().multiplyScalar(Math.cos(angle)).addScaledVector(normal,Math.sin(angle));
          const n=positions.length/3;
          for(const sign of [-1,1])for(const up of [-1,1]){
            const q=center.clone().addScaledVector(blade,sign*dx*.473);q.y+=up*dy*.45;
            positions.push(q.x,q.y,q.z);
          }
          indices.push(n,n+2,n+1,n+2,n+3,n+1);
        }
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setIndex(indices);geo.computeVertexNormals();mesh(g,geo,surface,false);
  };

  makers.HMP=function(g){
    // HMP 0045, 0285 and 0287. Count panels in the open axonometric.
    // The front service opening spans six of eight bays. A separate rear
    // screen continues along the deck, lower than the main parapet.
    const tile=.972;
    box(g,2,-.07,0,12,.14,5);
    for(let i=0;i<=8;i++)line(g,[[4+i*.5,.01,-2.4],[4+i*.5,.01,2.5]],fine);
    for(let i=0;i<8;i++){
      const x=i-3.5;
      for(let j=0;j<5;j++){
        box(g,x,j+.5,-2.46,tile,tile,.08);
        if(i===0||i===7||j===4)box(g,x,j+.5,2.46,tile,tile,.08);
      }
    }
    for(const x of [-3.96,3.96])for(let i=0;i<5;i++)for(let j=0;j<5;j++)
      box(g,x,j+.5,i-2,.08,tile,tile);
    box(g,0,4.57,0,7.9,.13,4.9).rotation.x=.04;
    for(let i=0;i<4;i++)for(let j=0;j<4;j++)box(g,4.5+i,j+.5,-2.46,tile,tile,.08);
    for(let i=0;i<6;i++)for(let j=0;j<3;j++)box(g,i-2.5,3.96,3+j,tile,.08,tile,glass);
    for(const x of [-2.87,2.87])beam(g,[x,2.1,2.5],[x,3.92,5.32],.033);
    // Wraparound counter, inset display case and work surface.
    box(g,0,.75,1.9,5.95,1.5,.96);
    box(g,2.6,.75,-.28,.78,1.5,3.4);
    box(g,0,1.6,1.9,6,.12,1.12,bright);
    box(g,.12,1.93,1.8,2.5,.55,.91,glass);
  };

  makers.CBR=function(g){
    // CBR 0549–0551 show two different islands within curved mesh screens.
    // Keep an opening facing the aisle so that each counter reads on rotation.
    for(const side of [-1,1]){
      const island=new T.Group();island.position.x=2.47*side;g.add(island);
      cylinder(island,0,.04,0,2.29,.08);
      cylinder(island,0,.11,0,2.04,.08);
      const start=Math.PI*.5-side*.57+.89,arc=TAU-1.78;
      const screen=t=>[2.26*Math.cos(t),2.26*Math.sin(t)];
      for(let j=0;j<=48;j++){
        const [x,z]=screen(start+arc*j/48);
        line(island,[[x,.08,z],[x,2.55,z]],fine);
      }
      for(let j=0;j<=9;j++){
        const y=.08+2.47*j/9;
        line(island,Array.from({length:65},(_,i)=>{
          const [x,z]=screen(start+arc*i/64);return [x,y,z];
        }),j===9?edge:fine);
      }
      if(side<0){
        // The counter in the close view flares at both ends and pinches at its waist.
        const profile=[[-1.67,.12],[-1.26,-.44],[-.42,-.47],[.55,-1.09],[1.33,-.8],
          [1.55,-.28],[1.09,.01],[.34,.14],[-.17,.65],[-.95,.9],[-1.54,.66]];
        const loop=new T.CatmullRomCurve3(profile.map(([x,z])=>V(x,0,z)),true);
        const tier=(scale,top,depth)=>{
          const slab=panel(island,loop.getPoints(60).slice(0,-1).map(v=>[v.x*scale,v.z*scale]),depth);
          slab.rotation.x=Math.PI/2;slab.position.y=top;
        };
        tier(.78,.86,.71);tier(1,.94,.08);tier(.58,1.08,.14);
      }else{
        cylinder(island,0,.51,0,1.09,.72);
        cylinder(island,0,.91,0,1.21,.08);
        cylinder(island,0,1,0,.87,.10);
        const stone=mesh(island,new T.DodecahedronGeometry(.38),glass,false);
        stone.scale.set(.7,1.58,.72);stone.position.y=1.56;stone.rotation.z=.27;
      }
      for(const [x,z] of (side<0?[[-.88,1.38],[-.2,1.29],[.59,.92],[1.32,.73]]:[[1.54,.45],[.75,1.43],[-.46,1.55],[-1.45,.85]])){
        box(island,x,.38,z,.46,.46,.46).rotation.y=Math.atan2(x,z);
      }
    }
    box(g,0,.035,1.95,1.75,.07,3.25);
  };

  makers.OVS=function(g){
    // 0012, 0016 and the frontal view: a wide, low room and a raised square
    // podium. Cut the near wall and ceiling back to see the display.
    box(g,0,-.04,0,6,.08,5.3);
    for(let i=0;i<6;i++)box(g,i-2.5,1.11,-2.62,.99,2.22,.06,glass);
    for(let i=0;i<5;i++)box(g,-2.97,1.11,-2.08+i*1.05,.06,2.22,1.04,glass);
    // Right-hand doorway and partial return.
    box(g,2.97,1.11,-1.44,.06,2.22,2.36,glass);
    box(g,2.97,2.01,.19,.06,.42,.9,glass);
    box(g,2.97,1.11,.72,.06,2.22,.16,glass);
    box(g,2.97,.32,1.72,.06,.64,1.84,glass);
    for(const z of [-2.54,-.74,1.19])box(g,0,2.29,z,6,.14,.14);
    for(const x of [-2.91,0,2.91])box(g,x,2.29,-.66,.14,.14,3.87);
    box(g,0,.045,.24,3.64,.09,3.64);
    for(let i=-3;i<=3;i++){
      line(g,[[i*.455,.095,-1.58],[i*.455,.095,2.06]],fine);
      line(g,[[-1.82,.095,.24+i*.455],[1.82,.095,.24+i*.455]],fine);
    }
    // The loose outer cubes in the top view are much smaller than the centre one.
    for(const [x,z,w,a] of [[0,.24,.49,0],[-.69,-.32,.36,.08],[.67,-.23,.32,-.08],
      [.44,.84,.34,.47],[-.46,1,.31,.29],[-.17,.79,.17,.43],[.88,.55,.13,.34],
      [-.94,.25,.16,-.1],[-.68,.71,.12,.38],[.62,1.26,.13,.28]]){
      box(g,x,.09+w/2,z,w,w,w).rotation.y=a;
    }
    beam(g,[0,.58,.24],[0,.88,.24],.015);
    const band=mesh(g,new T.TorusGeometry(.174,.018,6,32,Math.PI),bright,false);band.position.set(0,.77,.24);
    for(const x of [-.16,.16])box(g,x,.75,.24,.06,.14,.10,bright);
  };

  makers.HKK=function(g){
    // The frontal, reverse and clay renders show four fluted curtains framing
    // a circular clearing. The three rings recede along the axis of the room.
    box(g,0,-.045,0,5.8,.09,6.4);
    box(g,0,1.62,-3.16,5.8,3.24,.08);
    box(g,0,1.52,-3.08,1.57,2.13,.05,bright);
    for(const x of [-1.94,1.94])for(const z of [-1.41,1.94]){
      const pts=Array.from({length:112},(_,i)=>{
        const a=TAU*i/112,r=.615+.029*Math.cos(28*a);
        return [x+r*Math.cos(a),z+r*Math.sin(a)];
      });
      const curtain=panel(g,pts,2.66);
      curtain.rotation.x=Math.PI/2;curtain.position.y=2.77;
      cylinder(g,x,.075,z,.69,.075);
      cylinder(g,x,2.79,z,.67,.05);
    }
    cylinder(g,0,.013,.24,1.22,.026);
    for(const [y,z,r] of [[2.91,-1.24,.6],[3.01,.2,.63],[2.94,1.54,.61]]){
      const lamp=mesh(g,new T.TorusGeometry(r,.019,6,52),bright,false);
      lamp.rotation.x=Math.PI/2;lamp.position.set(0,y,z);
      const rim=new T.Group();rim.position.z=z;g.add(rim);ellipse(rim,r,r,y);
      for(const x of [-r,r])line(g,[[x,y,z],[x,3.22,z]],fine);
    }
    for(const x of [-1.26,1.26]){
      box(g,x,.26,2.5,1.0,.06,.27);
      for(const dx of [-.4,.4])beam(g,[x+dx,0,2.5],[x+dx,.24,2.5],.025);
      box(g,x,.23,-2.53,.8,.46,.72);
      box(g,x,.55,-2.84,.8,.23,.10);
    }
    box(g,0,.21,-2.34,1.26,.06,.55);
  };

  const cache=new Map();
  function model(code){
    if(cache.has(code))return cache.get(code);
    if(!makers[code])return null;
    const g=new T.Group();makers[code](g);g.updateMatrixWorld(true);
    const bb=new T.Box3().setFromObject(g),center=bb.getCenter(new T.Vector3()),size=bb.getSize(new T.Vector3());
    const scale=3.2/Math.max(size.x,size.y,size.z);
    const pivot=new T.Group();g.position.copy(center).multiplyScalar(-scale);g.scale.setScalar(scale);pivot.add(g);
    pivot.userData={sourceModel:g,extent:[size.x,size.y,size.z],code};cache.set(code,pivot);return pivot;
  }
  let renderer;
  function getRenderer(){if(!renderer){renderer=new T.WebGLRenderer({alpha:false,antialias:true,powerPreference:'low-power'});renderer.setClearColor(0x020b12);renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.domElement.className='holo';renderer.domElement.setAttribute('aria-hidden','true');}return renderer;}
  const particleCache=new Map();
  function particles(code){
    if(particleCache.has(code))return particleCache.get(code);
    const root=model(code);if(!root)return null;root.rotation.set(0,0,0);root.updateMatrixWorld(true);
    // Area-weighted sampling of actual XYZ triangles, on front, back and inner walls.
    // This replaces raster sampling completely; rotations reveal distinct surfaces.
    const triangles=[],weights=[];let total=0;
    root.traverse(o=>{if(!o.isMesh)return;const geo=o.geometry,p=geo.attributes.position,idx=geo.index;
      const n=idx?idx.count:p.count;
      for(let i=0;i<n;i+=3){const a=new T.Vector3().fromBufferAttribute(p,idx?idx.getX(i):i).applyMatrix4(o.matrixWorld),b=new T.Vector3().fromBufferAttribute(p,idx?idx.getX(i+1):i+1).applyMatrix4(o.matrixWorld),c=new T.Vector3().fromBufferAttribute(p,idx?idx.getX(i+2):i+2).applyMatrix4(o.matrixWorld);
        const normal=b.clone().sub(a).cross(c.clone().sub(a)),area=normal.length()*.5;if(area<1e-9)continue;normal.normalize();total+=area;triangles.push({a,b,c,normal});weights.push(total);
      }
    });
    let seed=code.split('').reduce((s,c)=>s+c.charCodeAt(0),321);
    const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
    const positions=[],normals=[],seeds=[],ambient=[],features=[];
    const count=innerWidth<760?12500:23000;
    for(let i=0;i<count;i++){
      const r=random()*total;let lo=0,hi=weights.length-1;while(lo<hi){const mid=(lo+hi)>>1;if(weights[mid]<r)lo=mid+1;else hi=mid;}
      const tri=triangles[lo],u=Math.sqrt(random()),v=random();const p=tri.a.clone().multiplyScalar(1-u).addScaledVector(tri.b,u*(1-v)).addScaledVector(tri.c,u*v);
      // Loose rather than crisp: every sample drifts a little off its surface, and some drift well clear of it.
      const g1=(random()+random()+random()-1.5)*.04,g2=(random()+random()+random()-1.5)*.04,g3=(random()+random()+random()-1.5)*.04;
      p.x+=g1;p.y+=g2;p.z+=g3;p.addScaledVector(tri.normal,(random()-.5)*.06);
      if(random()<.14){const t=random()*TAU,c=random()*2-1,sn=Math.sqrt(1-c*c),k=.08+.38*random()*random();p.x+=k*sn*Math.cos(t);p.y+=k*c;p.z+=k*sn*Math.sin(t);}
      positions.push(p.x,p.y,p.z);normals.push(tri.normal.x,tri.normal.y,tri.normal.z);seeds.push(random());ambient.push(0);features.push(0);
    }
    const segments=[],lengths=[];let length=0;
    root.traverse(o=>{if(!o.isLine)return;const p=o.geometry.attributes.position;const add=(i,j)=>{const a=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld),b=new T.Vector3().fromBufferAttribute(p,j).applyMatrix4(o.matrixWorld),len=a.distanceTo(b);if(len<1e-8)return;length+=len;segments.push({a,b});lengths.push(length);};
      if(o.isLineSegments){for(let i=0;i<p.count-1;i+=2)add(i,i+1);}else{for(let i=0;i<p.count-1;i++)add(i,i+1);if(o.isLineLoop)add(p.count-1,0);}
    });
    if(segments.length)for(let i=0;i<3200;i++){
      const r=random()*length;let lo=0,hi=lengths.length-1;while(lo<hi){const m=(lo+hi)>>1;if(lengths[m]<r)lo=m+1;else hi=m;}
      const s=segments[lo],p=s.a.clone().lerp(s.b,random());p.x+=(random()-.5)*.05;p.y+=(random()-.5)*.05;p.z+=(random()-.5)*.05;positions.push(p.x,p.y,p.z);normals.push(0,0,1);seeds.push(random());ambient.push(0);features.push(1);
    }
    // Sparse, irregular satellite clouds, rather than an evenly filled box around the object.
    for(let i=0;i<4500;i++){
      const t=random()*TAU,cost=random()*2-1,sint=Math.sqrt(1-cost*cost),radius=1.25+Math.pow(random(),1.6)*1.5;
      positions.push(radius*sint*Math.cos(t),radius*cost*.8,radius*sint*Math.sin(t));normals.push(0,1,0);seeds.push(random());ambient.push(1);features.push(0);
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('aNormal',new T.Float32BufferAttribute(normals,3));geo.setAttribute('aSeed',new T.Float32BufferAttribute(seeds,1));geo.setAttribute('aAmbient',new T.Float32BufferAttribute(ambient,1));geo.setAttribute('aFeature',new T.Float32BufferAttribute(features,1));
    const material=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      uniforms:{uTime:{value:0},uReveal:{value:0},uPointScale:{value:1}},
      vertexShader:`attribute vec3 aNormal;attribute float aSeed,aAmbient,aFeature;uniform float uTime,uReveal,uPointScale;varying float vLight,vAmbient,vSeed,vScan,vFeature;
        void main(){vAmbient=aAmbient;vSeed=aSeed;vFeature=aFeature;
          vec3 p=position;float travel=mod(uTime*.75,5.2);float scanY=2.6-travel;
          vScan=exp(-pow((p.y-scanY)/.105,2.));
          float delay=(1.7-p.y)/3.4*.38;float form=smoothstep(delay,delay+.6,uReveal);
          vec3 cloud=p+vec3(sin(aSeed*91.),cos(aSeed*53.),sin(aSeed*37.))*1.25;
          p=mix(cloud,p,form);
          if(aAmbient>.5){p+=vec3(sin(uTime*.31+aSeed*37.),cos(uTime*.27+aSeed*29.),sin(uTime*.23+aSeed*61.))*.14;}
          vec3 n=normalize(normalMatrix*aNormal);vLight=.3+.7*abs(dot(n,normalize(vec3(.4,.6,1.))));
          vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
          gl_PointSize=clamp((aAmbient>.5?8.:13.+aSeed*5.+aFeature*3.+vScan*8.)*uPointScale/(-mv.z),.65,4.4);
        }`,
      fragmentShader:`varying float vLight,vAmbient,vSeed,vScan,vFeature;
        void main(){float r=length(gl_PointCoord-.5);if(r>.5)discard;float soft=1.-smoothstep(.18,.5,r);
          float alpha=(vAmbient>.5?.12+.13*vSeed:.30+.40*vLight+vFeature*.18)*soft;
          vec3 color=mix(vec3(.20,.70,.88),vec3(.62,.97,1.),vLight*.55+vScan*.45);
          gl_FragColor=vec4(color,alpha*(1.+vScan*1.5));
        }`
    });
    const points=new T.Points(geo,material);points.userData={code,extent:root.userData.extent,pointCount:count,geometryType:'sampled_xyz_surfaces'};particleCache.set(code,points);return points;
  }
  const depthCache=new Map();
  function depthModel(code){
    if(depthCache.has(code))return depthCache.get(code);
    const root=model(code);root.rotation.set(0,0,0);root.updateMatrixWorld(true);const xyz=[];
    root.traverse(o=>{if(!o.isMesh)return;const p=o.geometry.attributes.position,idx=o.geometry.index,n=idx?idx.count:p.count;
      for(let i=0;i<n;i++){const v=new T.Vector3().fromBufferAttribute(p,idx?idx.getX(i):i).applyMatrix4(o.matrixWorld);xyz.push(v.x,v.y,v.z);}
    });
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    // Invisible depth pre-pass suppresses points behind the nearest real surface.
    // It writes no color: there are no visible solid faces in the hologram.
    const m=new T.Mesh(geo,new T.MeshBasicMaterial({colorWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:2,polygonOffsetUnits:2}));
    depthCache.set(code,m);return m;
  }
  window.BCAHolograms={codes:Object.keys(makers),model,particles,depthModel,getRenderer};
})();
