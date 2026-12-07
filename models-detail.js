/* Detailed, editable Three.js miniatures. All silhouettes and ornaments are geometry.
 * Static meshes are merged by material per miniature to keep draw calls bounded.
 * Compatible with the bundled Three.js r128; no model download is required.
 */
(() => {
  'use strict';
  const T = THREE, PI = Math.PI;
  const materials = new Map(), geometryCache = new Map(), prefabCache = new Map();
  const ownerPaints=new Map(),ownerPalettes=new Map();
  let activeViewer=null;
  const C = {ivory:0xfff4d8,white:0xf5f6ef,stone:0xc5c4b4,dark:0x253b46,
    wood:0x7c422b,timber:0xbb7643,roof:0xc45037,gold:0xf8bf40,water:0x279fba,
    glass:0x2477a6,light:0xffdf88,leaf:0x34834e,leaf2:0x65a94e,sand:0xf3d69a};
  function material(color, metal=0, rough=.55) {
    const key=`${color}/${metal}/${rough}`;
    if(!materials.has(key))materials.set(key,new T.MeshStandardMaterial({color:new T.Color(color).convertSRGBToLinear(),metalness:metal,roughness:rough}));
    return materials.get(key);
  }
  // Ownership is a full paint scheme, including landmarks, greenery and terrain.
  // Assign paints to cloned meshes; never mutate the shared natural-color prefab.
  function ownerHex(owner){
    if(owner===null||owner===undefined)return null;
    if(typeof owner==='number')return owner;
    if(owner.hex!==undefined)return owner.hex;
    if(typeof owner==='string'||owner.color)return new T.Color(owner.color||owner).getHex();
    return null;
  }
  function ownerPalette(hex){
    if(!ownerPalettes.has(hex)){
      const primary=new T.Color(hex),white=new T.Color(0xffffff);
      ownerPalettes.set(hex,{
        primary,body:primary.clone().lerp(white,.1),light:primary.clone().lerp(white,.27),
        trim:primary.clone().lerp(white,.62),dark:primary.clone().multiplyScalar(.49),
        glass:primary.clone().multiplyScalar(.7),base:primary.clone().multiplyScalar(.8)
      });
    }
    return ownerPalettes.get(hex);
  }
  function ownedPaint(source,hex){
    const palette=ownerPalette(hex),color=source.color.clone().convertLinearToSRGB(),hsl={};color.getHSL(hsl);
    let shade;
    if(source.userData.ownerShade)shade=source.userData.ownerShade;
    else if(Math.hypot(color.r-palette.primary.r,color.g-palette.primary.g,color.b-palette.primary.b)<.055)shade='primary';
    else if(hsl.l<.26)shade='dark';
    else if(hsl.l>.86)shade='light';
    else if(hsl.s<.25&&hsl.l>.68)shade='trim';
    else if(hsl.h>.45&&hsl.h<.7&&hsl.s>.25)shade='glass';
    else if(hsl.h>.19&&hsl.h<.46&&hsl.s>.23)shade='base';
    else if(hsl.l<.43)shade=hsl.s>.25?'primary':'dark';
    else if(hsl.s<.3)shade='body';
    else shade='primary';
    const key=`${hex}/${shade}/${source.type}/${source.side}/${source.transparent}/${source.opacity}`;
    if(!ownerPaints.has(key)){
      const paint=source.clone();paint.color.copy(palette[shade]).convertSRGBToLinear();
      paint.metalness=shade==='trim'?.12:.035;paint.roughness=.53;
      if(paint.emissive)paint.emissive.set(0x000000);
      paint.toneMapped=false;paint.userData={...source.userData,ownerHex:hex,ownerShade:shade};
      ownerPaints.set(key,paint);
    }
    return ownerPaints.get(key);
  }
  function paintOwned(model,owner){
    const hex=ownerHex(owner);
    if(hex===null){
      const empty=new T.Group();empty.userData.emptyPlot=true;return empty;
    }
    model.userData.ownerHex=hex;
    model.traverse(part=>{if(!part.isMesh)return;part.material=Array.isArray(part.material)?part.material.map(m=>ownedPaint(m,hex)):ownedPaint(part.material,hex);});
    return model;
  }
  function geo(key, create){if(!geometryCache.has(key))geometryCache.set(key,create());return geometryCache.get(key);}
  function mesh(g,geometry,color,x=0,y=0,z=0,rx=0,ry=0,rz=0,metal=0) {
    const m=new T.Mesh(geometry,typeof color==='object'?color:material(color,metal));
    m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.castShadow=true;m.receiveShadow=true;g.add(m);return m;
  }
  function box(g,w,h,d,color,x=0,y=0,z=0,rx=0,ry=0,rz=0){return mesh(g,geo(`b${w},${h},${d}`,()=>new T.BoxGeometry(w,h,d)),color,x,y,z,rx,ry,rz);}
  function cylinder(g,top,bottom,h,color,x=0,y=0,z=0,segments=12,rx=0,ry=0,rz=0){return mesh(g,geo(`c${top},${bottom},${h},${segments}`,()=>new T.CylinderGeometry(top,bottom,h,segments)),color,x,y,z,rx,ry,rz);}
  function sphere(g,r,color,x,y,z,sx=1,sy=1,sz=1){const m=mesh(g,geo(`s${r}`,()=>new T.SphereGeometry(r,10,7)),color,x,y,z);m.scale.set(sx,sy,sz);return m;}
  function torus(g,r,tube,color,x,y,z,rx=PI/2,ry=0,rz=0){return mesh(g,geo(`t${r},${tube}`,()=>new T.TorusGeometry(r,tube,6,24)),color,x,y,z,rx,ry,rz);}
  function line(g,a,b,r,color){const start=new T.Vector3(...a),end=new T.Vector3(...b),delta=end.clone().sub(start);const m=cylinder(g,r,r,delta.length(),color,...start.clone().add(end).multiplyScalar(.5).toArray(),6);m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());return m;}
  function curve(g,points,r,color,segments=20){return mesh(g,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),segments,r,6,false),color);}
  function roundedShape(w,d,r){
    const p=new T.Shape(),x=-w/2,z=-d/2;
    p.moveTo(x+r,z);p.lineTo(x+w-r,z);p.quadraticCurveTo(x+w,z,x+w,z+r);
    p.lineTo(x+w,z+d-r);p.quadraticCurveTo(x+w,z+d,x+w-r,z+d);
    p.lineTo(x+r,z+d);p.quadraticCurveTo(x,z+d,x,z+d-r);
    p.lineTo(x,z+r);p.quadraticCurveTo(x,z,x+r,z);return p;
  }
  function roundedGeometry(w,h,d,r=.035,tile=false){
    return geo(`round${w},${h},${d},${r},${tile}`,()=>{
      const bevel=Math.min(r*.35,h*.22),depth=h-2*bevel;
      const s=roundedShape(w-2*bevel,d-2*bevel,Math.max(.01,r-bevel));
      const geometry=new T.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:bevel,bevelThickness:bevel,curveSegments:4,material:tile?2:0,extrudeMaterial:0,
        UVGenerator:{generateTopUV:(geometry,v,a,b,c)=>[a,b,c].map(i=>new T.Vector2(v[i*3]/w+.5,v[i*3+1]/d+.5)),generateSideWallUV:()=>[new T.Vector2(),new T.Vector2(1,0),new T.Vector2(1,1),new T.Vector2(0,1)]}});
      if(tile)geometry.groups.forEach(group=>{group.materialIndex=group.materialIndex===0?2:0;});
      geometry.translate(0,0,-depth/2);geometry.rotateX(-PI/2);return geometry;
    });
  }
  function round(g,w,h,d,c,x=0,y=0,z=0,r=.035){return mesh(g,roundedGeometry(w,h,d,r),c,x,y,z);}
  function plinth(g,w=1.16,d=.94,c=C.ivory){round(g,w,.075,d,c,0,.0375,0,.09);round(g,w-.07,.025,d-.07,0x6f9480,0,.088,0,.07);}
  function windowPane(g,x,y,z,w=.08,h=.11,ry=0,color=C.glass){
    const p=new T.Group();p.position.set(x,y,z);p.rotation.y=ry;g.add(p);
    box(p,w+.022,h+.024,.019,C.ivory);box(p,w,h,.024,color,0,0,.011);
    box(p,.009,h,.029,C.ivory,0,0,.018);box(p,w,.009,.029,C.ivory,0,-h*.12,.018);
  }
  function facade(g,w,h,d,c,x,y,z,floors=2){
    round(g,w,h,d,c,x,y+h/2,z,.018);
    box(g,w+.035,.035,d+.035,C.ivory,x,y+h,z);
    const cols=Math.max(2,Math.round(w/.16));
    for(let f=0;f<floors;f++)for(let i=0;i<cols;i++){
      const xx=x+(i-(cols-1)/2)*(w*.75/cols);
      windowPane(g,xx,y+(f+.5)*h/floors,z+d/2+.008,.06,Math.min(.12,h/floors*.58));
      windowPane(g,xx,y+(f+.5)*h/floors,z-d/2-.008,.06,Math.min(.12,h/floors*.58),PI);
    }
    for(let f=0;f<floors;f++)for(const side of [-1,1])windowPane(g,x+side*(w/2+.008),y+(f+.5)*h/floors,z,.07,Math.min(.12,h/floors*.58),side*PI/2);
  }
  // A roof surface with curved eaves, a raised ridge and actual tile ribs.
  function roof(g,w,d,h,y,color=C.roof,x=0,z=0,tiles=true){
    const shape=new T.Shape();shape.moveTo(-w/2,0);shape.quadraticCurveTo(-w*.25,h*.24,0,h);shape.quadraticCurveTo(w*.25,h*.24,w/2,0);shape.lineTo(w/2,-.035);shape.lineTo(-w/2,-.035);shape.closePath();
    const geometry=geo(`roof${w},${d},${h}`,()=>new T.ExtrudeGeometry(shape,{depth:d,steps:1,bevelEnabled:true,bevelSize:.009,bevelThickness:.009,bevelSegments:1,curveSegments:4}));
    mesh(g,geometry,color,x,y,z-d/2);
    line(g,[x,y+h+.012,z-d/2-.015],[x,y+h+.012,z+d/2+.015],.018,color);
    for(const side of [-1,1])curve(g,[[x+side*w/2,y+.025,z-d/2],[x+side*w*.28,y+h*.24,z-d/2],[x,y+h+.02,z-d/2]],.011,C.ivory,8);
    if(tiles){const count=Math.max(4,Math.floor(d/.065));for(let i=0;i<=count;i++){const zz=z-d/2+i*d/count;for(const side of [-1,1])curve(g,[[x+side*w*.48,y+.008,zz],[x+side*w*.25,y+h*.27,zz],[x,y+h+.014,zz]],.0055,0xe58b61,6);}}
  }
  function hipRoof(g,w,d,h,y,color=C.roof,x=0,z=0){
    const ridge=Math.max(.045,d-w*.65),positions=[],segments=7,rows=5;
    function point(face,u,v){
      const corner=Math.pow(Math.abs(u*2-1),4)*.035*Math.pow(1-v,3);
      let xx,zz;
      if(face<2){xx=(face===0?1:-1)*w/2*(1-v);zz=(u-.5)*(d*(1-v)+ridge*v);}
      else{xx=(u-.5)*w*(1-v);zz=(face===2?1:-1)*(d/2*(1-v)+ridge/2*v);}
      return [x+xx,y+h*Math.pow(v,1.45)+corner,z+zz];
    }
    for(let f=0;f<4;f++){
      for(let i=0;i<segments;i++)for(let j=0;j<rows;j++){
        const a=point(f,i/segments,j/rows),b=point(f,(i+1)/segments,j/rows),c=point(f,(i+1)/segments,(j+1)/rows),q=point(f,i/segments,(j+1)/rows);
        const vertices=f===0||f===3?[a,c,b,a,q,c]:[a,b,c,a,c,q];for(const p of vertices)positions.push(...p);
      }
      for(let i=0;i<=segments;i++){const points=[];for(let j=0;j<=rows;j++){const p=point(f,i/segments,j/rows);p[1]+=.007;points.push(p);}curve(g,points,.005,0xe88c60,10);}
      const edge=[];for(let i=0;i<=segments;i++)edge.push(point(f,i/segments,0));curve(g,edge,.012,color,14);
    }
    const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.computeVertexNormals();
    const roofMaterial=material(color).clone();roofMaterial.side=T.DoubleSide;mesh(g,geometry,roofMaterial);line(g,[x,y+h+.012,z-ridge/2],[x,y+h+.012,z+ridge/2],.017,color);
  }
  function steps(g,x,z,y,w=.3,n=4,depth=.045,color=C.stone,rise=.025){for(let i=0;i<n;i++)box(g,w,(n-i)*rise,depth,color,x,y+(n-i)*rise/2,z+i*depth);}
  function rail(g,x1,x2,z,y,color=C.ivory,n=7){line(g,[x1,y,z],[x2,y,z],.013,color);for(let i=0;i<=n;i++)cylinder(g,.009,.009,.11,color,x1+(x2-x1)*i/n,y-.055,z,5);}
  function pine(g,x,z,h=.6){cylinder(g,.018,.026,h*.45,C.wood,x,.12+h*.2,z,6);for(let i=0;i<3;i++)cylinder(g,0,h*(.21-i*.045),h*.48,C.leaf,x,.2+h*(.28+i*.17),z,7);}
  function shrub(g,x,z,r=.09){sphere(g,r,C.leaf,x,.11+r*.65,z,1,.85,1);sphere(g,r*.65,C.leaf2,x+r*.35,.11+r*.9,z-.02);}
  function palm(g,x,z,h=.8,lean=.08){
    curve(g,[[x,.1,z],[x+lean*.2,h*.5,z],[x+lean,h,z]],.028,0xa57848,12);
    for(let i=0;i<6;i++){
      const a=i*PI/3,px=x+lean,pz=z;
      const pts=[[px,h,pz],[px+Math.cos(a)*.17,h+.08,pz+Math.sin(a)*.17],[px+Math.cos(a)*.34,h-.07,pz+Math.sin(a)*.34]];
      curve(g,pts,.018,C.leaf,8);
      for(let j=1;j<=4;j++){
        const t=j/5,bx=px+Math.cos(a)*.31*t,bz=pz+Math.sin(a)*.31*t,yy=h+.06*Math.sin(t*PI)-.07*t;
        for(const side of [-1,1])line(g,[bx,yy,bz],[bx+Math.cos(a+side*.8)*.14*(1-t*.5),yy-.035,bz+Math.sin(a+side*.8)*.14*(1-t*.5)],.014,j%2?C.leaf:C.leaf2);
      }
    }
    for(let i=0;i<3;i++)sphere(g,.035,0x957044,x+lean+Math.cos(i*2.1)*.045,h-.04,z+Math.sin(i*2.1)*.045);
  }
  function water(g,w=1,d=.8){round(g,w,.022,d,C.water,0,.115,0,.12);for(let i=0;i<4;i++)box(g,.18,.006,.012,0x8bdad9,-.32+i*.2,.13,.22-(i%2)*.33);}
  function rock(g,x,y,z,sx,sy,sz,color=0x7e927b,seed=0){
    const geometry=geo(`rock${seed}`,()=>{const b=new T.IcosahedronGeometry(1,1);const p=b.attributes.position;for(let i=0;i<p.count;i++){const xx=p.getX(i),yy=p.getY(i),zz=p.getZ(i),f=1+Math.sin(xx*8+yy*7+zz*9+seed)*.1;p.setXYZ(i,xx*f,yy*f,zz*f);}b.computeVertexNormals();return b;});
    const m=mesh(g,geometry,color,x,y,z);m.scale.set(sx,sy,sz);m.rotation.z=(seed%3-1)*.12;return m;
  }
  function boat(g,x,z,scale=.55,sail=false,ry=0){
    const b=new T.Group();b.position.set(x,.15,z);b.rotation.y=ry;b.scale.setScalar(scale);g.add(b);
    const sh=new T.Shape();sh.moveTo(-.5,-.14);sh.quadraticCurveTo(-.7,0,-.5,.14);sh.lineTo(.44,.14);sh.quadraticCurveTo(.7,0,.44,-.14);sh.closePath();
    const hull=geo('boat-hull',()=>{const q=new T.ExtrudeGeometry(sh,{depth:.12,bevelEnabled:true,bevelThickness:.025,bevelSize:.025,bevelSegments:1});q.rotateX(-PI/2);return q;});
    mesh(b,hull,0x8c4c2f);box(b,.75,.035,.21,0xc88c50,0,.13,0);
    if(sail){
      cylinder(b,.014,.018,.85,C.timber,0,.55,0,6);
      for(const side of [-1,1]){
        const shape=new T.Shape();shape.moveTo(.018,.05);shape.lineTo(side*.37,.06);shape.quadraticCurveTo(side*.42,.35,.018,.74);shape.closePath();
        mesh(b,new T.ExtrudeGeometry(shape,{depth:.015,bevelEnabled:false}),0xeaa252,0,.2,0);
        for(let i=0;i<5;i++)line(b,[.02,.29+i*.11,.025],[side*(.35-i*.04),.29+i*.11,.025],.009,C.wood);
      }
    }else{
      roof(b,.43,.28,.2,.32,0xc59a5b,0,0,false);
      for(let i=0;i<5;i++)sphere(b,.07,[0xe7b34e,0x87ab45,0xce653a][i%3],-.31+i*.15,.23,.03);
    }
    return b;
  }
  function archWall(g,w,h,d,color,x=0,y=0,z=0,openings=1){
    const sh=new T.Shape();sh.moveTo(-w/2,0);sh.lineTo(w/2,0);sh.lineTo(w/2,h);sh.lineTo(-w/2,h);sh.closePath();
    for(let n=0;n<openings;n++){
      const cx=(n-(openings-1)/2)*w*.29,aw=w/(openings*2.8),ah=h*.55;
      const hole=new T.Path();hole.moveTo(cx-aw/2,0);hole.lineTo(cx-aw/2,ah*.65);hole.absarc(cx,ah*.65,aw/2,PI,0,true);hole.lineTo(cx+aw/2,0);hole.closePath();sh.holes.push(hole);
    }
    const geometry=new T.ExtrudeGeometry(sh,{depth:d,bevelEnabled:true,bevelThickness:.008,bevelSize:.008,bevelSegments:1,curveSegments:8});
    return mesh(g,geometry,color,x,y,z-d/2);
  }
  function mergeStatic(group){
    group.updateMatrixWorld(true);const byMaterial=new Map();let parts=0;
    group.traverse(obj=>{if(!obj.isMesh||Array.isArray(obj.material))return;
      const geometry=obj.geometry.index?obj.geometry.toNonIndexed():obj.geometry.clone();geometry.applyMatrix4(obj.matrixWorld);
      const key=obj.material.uuid;if(!byMaterial.has(key))byMaterial.set(key,{mat:obj.material,geometries:[]});byMaterial.get(key).geometries.push(geometry);parts++;
    });
    const result=new T.Group();result.name=group.name;result.userData={...group.userData,detailParts:parts};
    for(const {mat,geometries} of byMaterial.values()){
      const count=geometries.reduce((n,g)=>n+g.attributes.position.count,0),positions=new Float32Array(count*3),normals=new Float32Array(count*3),uvs=new Float32Array(count*2);let offset=0;
      for(const g of geometries){const n=g.attributes.position.count;positions.set(g.attributes.position.array,offset*3);normals.set(g.attributes.normal.array,offset*3);if(g.attributes.uv)uvs.set(g.attributes.uv.array,offset*2);offset+=n;g.dispose();}
      const merged=new T.BufferGeometry();merged.setAttribute('position',new T.BufferAttribute(positions,3));merged.setAttribute('normal',new T.BufferAttribute(normals,3));merged.setAttribute('uv',new T.BufferAttribute(uvs,2));merged.computeBoundingSphere();
      const m=new T.Mesh(merged,mat);m.castShadow=true;m.receiveShadow=true;result.add(m);
    }
    return result;
  }
  function cached(key,build){if(!prefabCache.has(key)){const g=new T.Group();build(g);g.name=key;prefabCache.set(key,mergeStatic(g));}return prefabCache.get(key).clone(true);}

  function pagoda(g,variant='hanoi'){
    plinth(g);water(g,1.02,.75);
    if(variant==='hanoi'){
      cylinder(g,.1,.12,.37,C.stone,0,.32,0,12);box(g,.47,.065,.43,C.timber,0,.53,0);
      for(const x of [-.18,.18])for(const z of [-.15,.15])cylinder(g,.017,.02,.28,C.wood,x,.7,z,6);
      box(g,.32,.23,.26,0xb76b3f,0,.68,0);windowPane(g,0,.7,.144,.11,.14,0,0x493e31);
      hipRoof(g,.62,.53,.22,.84);rail(g,-.27,.27,.23,.62);rail(g,-.27,.27,-.23,.62);
      steps(g,0,.27,.12,.23,9,.034,C.stone,.045);line(g,[-.13,.25,.55],[-.13,.63,.21],.011,C.ivory);line(g,[.13,.25,.55],[.13,.63,.21],.011,C.ivory);
      for(const side of [-1,1])for(const end of [-1,1])curve(g,[[side*.31,.875,end*.265],[side*.35,.92,end*.29],[side*.34,.95,end*.29]],.012,C.gold,8);
    }else{
      for(let i=0;i<3;i++){
        const w=.62-i*.13,base=.21+i*.28;
        box(g,w*.65,.24,w*.52,C.wood,0,base+.12,0);
        for(const x of [-1,1])for(const z of [-1,1])cylinder(g,.018,.022,.23,C.timber,x*w*.37,base+.12,z*w*.3,6);
        hipRoof(g,w+.12,w*.85,.18,base+.24,C.roof);rail(g,-w*.45,w*.45,w*.38,base+.13,C.timber,5);
      }
      cylinder(g,0,.04,.18,C.gold,0,1.15,0,8);pine(g,-.4,-.2,.6);
    }
    shrub(g,.44,.25,.08);shrub(g,-.44,.25,.08);
  }
  function skyscraper(g,variant='saigon'){
    plinth(g,1.15,.92,0xe3e9de);round(g,.95,.14,.72,0xcfdde2,0,.17,0,.05);
    const towers=variant==='saigon'?[[0,0,1.63,.21],[-.22,0,1.15,.19],[.22,0,1.31,.19],[0,-.22,1.02,.18],[0,.22,.87,.18],[-.22,.21,.62,.16]]:[[-.25,0,1.18,.27],[.19,0,1.48,.3],[.02,-.24,.72,.22]];
    for(const [x,z,h,w] of towers){
      round(g,w,h,w,0x3c8dba,x,.24+h/2,z,.014);
      for(let y=.32;y<h+.24;y+=.105){box(g,w+.012,.013,w+.012,0xaccbd4,x,y,z);for(const sign of [-1,1])box(g,w*.62,.026,.008,0xd6efef,x,y+.035,z+sign*(w/2+.005));}
      for(const dx of [-1,1])for(const dz of [-1,1])box(g,.012,h+.04,.012,C.ivory,x+dx*w/2,.26+h/2,z+dz*w/2);
      box(g,w*.78,.035,w*.78,0x28668c,x,h+.26,z);
    }
    cylinder(g,.008,.018,.33,material(C.ivory,.5),0,2.03,0,6);
    box(g,.25,.13,.16,C.glass,0,.27,.41);box(g,.34,.028,.27,C.white,0,.35,.41);
    for(const x of [-.46,.46]){shrub(g,x,.3,.08);cylinder(g,.025,.025,.12,C.stone,x,.17,.3,8);}
  }
  function imperial(g,variant='hue'){
    plinth(g,1.25,1,C.stone);
    if(variant==='citadel'){
      archWall(g,1.04,.43,.4,0x989c8d,0,.12,0,3);
      for(let y=0;y<4;y++)for(let x=0;x<8;x++)box(g,.12,.008,.012,0x758273,-.46+x*.13+(y%2)*.02,.16+y*.1,.21);
      for(let x=0;x<9;x++)box(g,.09,.075,.42,0xb7baaa,-.5+x*.125,.6,0);
      for(const x of [-.4,.4]){cylinder(g,.008,.01,.35,C.ivory,x,.78,0,6);box(g,.13,.08,.008,0xce4134,x+.065,.89,0);}
    }else{
      archWall(g,1.12,.34,.4,0xba5541,0,.12,0,3);box(g,1.19,.045,.54,C.stone,0,.47,0);
      rail(g,-.56,.56,.26,.56,C.ivory,11);
      for(const x of [-.37,0,.37]){
        const center=x===0;box(g,center?.33:.25,.23,.3,0xd99552,x,.63,0);
        for(const dx of [-.11,.11])cylinder(g,.014,.016,.22,0xae352c,x+dx,.64,.17,6);
        roof(g,center?.47:.39,.46,center?.2:.15,.76,center?0xbaa64c:0xb85036,x);
        if(center)roof(g,.29,.3,.13,1.0,0xaca44e,x);
      }
      steps(g,0,.28,.12,.24,4,.045);
    }
  }
  function dragonBridge(g){
    plinth(g,1.3,.94);water(g,1.2,.84);box(g,1.2,.07,.31,0xa8bfc0,0,.34,0);
    for(const x of [-.4,.4])for(const z of [-.12,.12])cylinder(g,.028,.04,.24,0xf6c544,x,.23,z,8);
    for(const z of [-.17,.17]){rail(g,-.57,.57,z,.43,0xe2d6ad,12);curve(g,[[-.53,.43,z],[-.28,.85,z],[0,.51,z],[.28,.85,z],[.48,.55,z]],.038,material(0xf5bc39,.55),32);}
    const head=new T.Group();head.position.set(.49,.61,.04);g.add(head);
    sphere(head,.085,0xffc84a,0,0,0,1.7,.75,1);sphere(head,.05,0xf8bf40,.1,-.025,0,1.2,.7,.9);
    for(const side of [-1,1]){sphere(head,.013,C.dark,.06,.03,side*.054);curve(head,[[-.04,.04,side*.04],[-.1,.13,side*.08],[-.17,.14,side*.08]],.009,C.ivory,8);}
    for(let i=0;i<6;i++)cylinder(g,0,.028,.07,0xffdf71,-.46+i*.17,.64+Math.abs(Math.sin(i*1.7))*.15,0,4);
  }
  function hoian(g){
    plinth(g,1.22,.94);water(g,1.12,.79);archWall(g,1.02,.23,.31,0xb99b76,0,.16,0);
    box(g,1.05,.06,.4,C.timber,0,.41,0);
    for(let i=0;i<6;i++)for(const z of [-.18,.18])cylinder(g,.016,.02,.28,C.wood,-.43+i*.172,.59,z,6);
    rail(g,-.48,.48,.18,.52,C.wood,10);roof(g,1.18,.52,.24,.75,0x8d4d35);
    for(const side of [-1,1])for(let i=0;i<3;i++){
      const x=-.36+i*.36;line(g,[x,.77,side*.24],[x,.66,side*.24],.006,C.gold);
      sphere(g,.046,i%2?0xf4b744:0xda4539,x,.62,side*.24,.8,1.25,.8);cylinder(g,.008,.008,.055,C.gold,x,.55,side*.24,5);
    }
    shrub(g,-.51,.33,.08);steps(g,.49,.3,.12,.18,3);
  }
  function rong(g){
    plinth(g,1.12,.95);round(g,.68,.045,.42,C.wood,0,.4,0);
    for(const x of [-.26,.26])for(const z of [-.15,.15])cylinder(g,.025,.03,.32,C.timber,x,.25,z,7);
    box(g,.63,.25,.36,0xcc8b42,0,.55,0);roof(g,.78,.53,.68,.67,0xb47b3f,0,0,false);
    for(let i=0;i<12;i++)line(g,[-.37+i*.067,.7,.275],[0,1.34,.275],.0045,0xe1bb6b);
    for(const x of [-.22,-.11,0,.11,.22]){box(g,.035,.1,.014,0x6c3d24,x,.58,.191);box(g,.045,.018,.017,C.ivory,x,.65,.195,0,0,PI/4);}
    line(g,[-.1,.1,.49],[-.1,.43,.2],.014,C.timber);line(g,[.1,.1,.49],[.1,.43,.2],.014,C.timber);
    for(let i=0;i<7;i++)box(g,.23,.018,.035,C.timber,0,.13+i*.044,.46-i*.035);
    cylinder(g,.065,.065,.08,0xb56234,.43,.17,.2,10);pine(g,-.43,-.24,.63);
  }
  function champa(g,beach=false){
    plinth(g);if(beach)water(g,1,.79);
    const towers=[[-.15,0,1,.42],[.36,-.14,.62,.26]];
    for(const [x,z,h,w]of towers){
      for(let j=0;j<5;j++){const ww=w*(1-j*.12),hh=h*(j===0?.38:.14),yy=.12+(j===0?0:h*(.38+(j-1)*.14));round(g,ww,hh,ww,0xb86b43,x,yy+hh/2,z,.013);box(g,ww+.03,.023,ww+.03,0xd89460,x,yy+hh,z);}
      box(g,w*.27,h*.3,.018,0x493f36,x,.12+h*.15,z+w/2+.005);box(g,w*.42,.035,.05,C.sand,x,.12+h*.33,z+w/2+.014);
      for(let j=0;j<4;j++)for(const side of [-1,1])box(g,.017,h*.33,.02,0xdb9662,x+side*w*.39,.12+h*.18,z+w/2+.01);
      cylinder(g,0,w*.13,h*.2,0xd99752,x,.12+h*1.02,z,4);
    }
    steps(g,-.15,.28,.12,.24,4);if(beach)palm(g,-.43,-.25,.82);else shrub(g,-.43,.25,.1);
  }
  function caodai(g){
    plinth(g,1.18,.95);facade(g,.67,.35,.41,0xf4d69d,0,.13,0,1);
    for(const x of [-.36,.36]){
      box(g,.2,.72,.28,0xecc997,x,.49,0);for(let f=0;f<3;f++){
        windowPane(g,x,.29+f*.22,.149,.07,.12);box(g,.24,.022,.32,0xf0ead2,x,.22+f*.22,0);
      }
      roof(g,.29,.36,.17,.87,0xb96043,x);sphere(g,.033,material(C.gold,.5),x,1.1,0);cylinder(g,.007,.007,.12,C.gold,x,1.17,0,5);
    }
    roof(g,.57,.52,.2,.53,0xb96043);sphere(g,.069,0x56a6a0,0,.52,.27,1,.8,.25);
    sphere(g,.028,C.ivory,0,.52,.292,1,.8,.15);sphere(g,.013,C.dark,0,.52,.3,1,1,.1);
    rail(g,-.27,.27,.26,.26,0xf8e9c9,7);steps(g,0,.32,.1,.31,4);
    for(const x of [-.5,.5])shrub(g,x,.29,.08);
  }
  function dalat(g){
    plinth(g,1.24,.96);facade(g,1.0,.32,.37,0xeecb78,0,.13,0,1);
    for(const x of [-.32,0,.32]){
      box(g,.24,.14,.4,0xf2d89b,x,.49,0);roof(g,.35,.48,.23,.55,0xaa563e,x);
      windowPane(g,x,.49,.218,.07,.1);
    }
    cylinder(g,.053,.053,.013,C.ivory,0,.64,.235,16,PI/2);line(g,[0,.64,.25],[.026,.66,.25],.005,C.dark);line(g,[0,.64,.25],[0,.67,.25],.005,C.dark);
    for(const x of [-.48,.48])pine(g,x,-.31,.79);
    for(let i=0;i<7;i++)box(g,.075,.013,.21,0x8c7760,-.36+i*.12,.12,.36);for(const z of [.29,.4])box(g,.92,.018,.012,0x5a6871,0,.138,z);
  }
  function port(g){
    plinth(g,1.25,.96);water(g,1.15,.84);box(g,1.12,.065,.44,0xaeb5a9,0,.17,-.14);
    for(let i=0;i<5;i++){
      const x=-.44+i*.22,c=[0x387c96,0xc06c3e,0x55935b,0xd5ac48,0x915f71][i];box(g,.2,.15,.3,c,x,.29,-.12);
      for(let j=0;j<5;j++)box(g,.012,.135,.006,0xd8c3a0,x-.075+j*.037,.29,.035);
      if(i%2===0)box(g,.2,.15,.3,c,x,.44,-.12);
    }
    for(const x of [-.36,.3]){
      line(g,[x-.065,.2,-.26],[x,.91,-.26],.024,0xe8bc48);line(g,[x+.065,.2,-.26],[x,.91,-.26],.024,0xe8bc48);
      line(g,[x-.2,.92,-.26],[x+.33,.92,-.26],.024,0xe8bc48);line(g,[x+.3,.92,-.26],[x+.3,.44,-.26],.008,C.dark);
      line(g,[x-.13,.92,-.26],[x,.72,-.26],.011,C.dark);
    }
    boat(g,0,.32,.65,false);
  }
  function karst(g,halong=true){
    plinth(g);water(g,1.05,.8);
    rock(g,-.24,.52,-.06,.22,.43,.2,0x7e9381,1);rock(g,.19,.45,-.09,.19,.36,.17,0x899c89,3);
    rock(g,-.22,.77,-.05,.2,.16,.18,0x4d8b55,8);rock(g,.2,.69,-.09,.16,.12,.14,0x58965b,7);
    for(let i=0;i<4;i++)line(g,[-.35+i*.07,.35,-.2],[-.32+i*.07,.63,-.19],.007,0xb2b7a0);
    boat(g,.1,.25,.4,halong,-.2);
    if(!halong){pine(g,-.45,-.25,.53);archWall(g,.2,.15,.15,C.stone,.39,.14,.2);roof(g,.27,.23,.12,.34,C.roof,.39,.2,false);}
  }
  function lighthouse(g){
    plinth(g);rock(g,0,.21,0,.43,.16,.32,0xabac94,2);
    for(let i=0;i<4;i++)cylinder(g,.15-i*.016,.17-i*.016,.2,i%2?0xf4eee1:0xc85a43,0,.31+i*.2,0,16);
    cylinder(g,.2,.2,.032,C.ivory,0,1.02,0,16);cylinder(g,.105,.105,.15,C.glass,0,1.12,0,12);
    for(let i=0;i<10;i++){const a=i*PI/5;cylinder(g,.008,.008,.13,C.ivory,Math.cos(a)*.18,1.09,Math.sin(a)*.18,5);}
    torus(g,.18,.012,C.ivory,0,1.16,0);cylinder(g,0,.17,.18,0x486570,0,1.28,0,16);sphere(g,.022,C.gold,0,1.39,0);
    windowPane(g,0,.67,.139,.055,.08);palm(g,-.4,-.18,.74);steps(g,0,.26,.12,.26,3);
  }
  function beach(g,phuquoc=false){
    plinth(g);round(g,1.05,.035,.8,C.water,0,.11,0,.14);round(g,.9,.035,.6,C.sand,-.03,.14,-.03,.2);
    facade(g,.43,.28,.32,phuquoc?0xf2e4c4:0xeacb94,.19,.17,-.13,1);roof(g,.58,.43,.22,.45,phuquoc?0xb96241:0xad6044,.19,-.13);
    palm(g,-.37,-.18,.88,.06);if(phuquoc)palm(g,.41,.25,.7,-.05);
    cylinder(g,0,.18,.14,phuquoc?0xecb940:0x719bbb,-.25,.48,.25,10);cylinder(g,.009,.009,.26,C.ivory,-.25,.29,.25,5);
    box(g,.12,.025,.22,C.ivory,-.1,.2,.3,PI/7);boat(g,.34,.33,.25,false,.2);
  }
  function market(g,camau=false){
    plinth(g);water(g,1.05,.8);
    if(camau){
      round(g,.58,.035,.5,0xc9be75,-.2,.14,-.13,.2);palm(g,-.4,-.24,.77);shrub(g,-.12,-.19,.16);
      boat(g,.25,.22,.5,true,-.25);box(g,.16,.3,.14,C.stone,.13,.28,-.2);cylinder(g,0,.13,.21,C.ivory,.13,.54,-.2,3);
    }else{
      boat(g,-.19,.16,.57,false,.15);boat(g,.23,-.16,.46,false,-.3);
      for(let i=0;i<5;i++)cylinder(g,.035,.03,.04,[0xd99d3a,0x77a542,0xd96835][i%3],-.42+i*.17,.31,.2,8);
      box(g,.02,.42,.02,C.timber,-.44,.35,-.2);box(g,.02,.42,.02,C.timber,.44,.35,-.2);roof(g,.96,.27,.18,.56,0xcb9455,0,-.2,false);
    }
  }
  function langson(g){
    plinth(g);rock(g,-.35,.39,-.22,.19,.29,.2,0x70956b,7);rock(g,.36,.46,-.22,.17,.36,.18,0x76966e,8);
    archWall(g,.75,.35,.31,0xb9b6a0,0,.12,.05,1);box(g,.79,.035,.36,C.ivory,0,.49,.05);
    box(g,.47,.2,.27,0xe2bf82,0,.61,.05);windowPane(g,0,.6,.197,.13,.12);
    roof(g,.71,.43,.23,.74,0xaa5739,0,.05);steps(g,0,.25,.1,.32,4);
  }
  function vinh(g){
    plinth(g);round(g,.53,.12,.45,0xd4bd8d,0,.17,0,.04);round(g,.35,.22,.3,0x9d7f59,0,.33,0,.02);
    const bronze=material(0x756247,.5);cylinder(g,.085,.095,.3,bronze,0,.59,0,8);
    sphere(g,.066,bronze,0,.81,0,.84,1.1,.9);line(g,[-.05,.7,0],[-.19,.83,.02],.026,bronze);line(g,[.05,.7,0],[.16,.65,.03],.026,bronze);
    line(g,[-.04,.47,0],[-.055,.37,.02],.025,bronze);line(g,[.04,.47,0],[.055,.37,.02],.025,bronze);
    for(const x of [-.4,.4]){pine(g,x,-.21,.7);shrub(g,x,.27,.1);}steps(g,0,.3,.1,.42,5);
  }
  function city(tile,owner,grand=false){
    if(ownerHex(owner)===null){const empty=new T.Group();empty.userData.emptyPlot=true;return empty;}
    const name=tile.name;
    const model=cached(`city:${name}:${tile.lm}:${grand}`,g=>{
      if(name==='HÀ NỘI')pagoda(g);
      else if(name==='THÁI BÌNH')pagoda(g,'keo');
      else if(name==='SÀI GÒN')skyscraper(g);
      else if(name==='BÌNH DƯƠNG')skyscraper(g,'modern');
      else if(name==='HUẾ')imperial(g);
      else if(name==='THANH HÓA')imperial(g,'citadel');
      else if(name==='VINH')vinh(g);
      else if(name==='ĐÀ NẴNG')dragonBridge(g);
      else if(name==='HỘI AN')hoian(g);
      else if(name==='PLEIKU')rong(g);
      else if(name==='NINH THUẬN')champa(g);
      else if(name==='NHA TRANG')champa(g,true);
      else if(name==='TÂY NINH')caodai(g);
      else if(name==='ĐÀ LẠT')dalat(g);
      else if(name==='HẢI PHÒNG')port(g);
      else if(name==='NINH BÌNH')karst(g,false);
      else if(name==='HẠ LONG')karst(g,true);
      else if(name==='VŨNG TÀU')lighthouse(g);
      else if(name==='PHÚ QUỐC')beach(g,true);
      else if(name==='ĐỒ SƠN')beach(g,false);
      else if(name==='CẦN THƠ')market(g,false);
      else if(name==='CÀ MAU')market(g,true);
      else if(name==='LẠNG SƠN')langson(g);
      else { // Preserve a recognizable model on the optional world map.
        const old=legacyLandmark(tile.lm,null,grand);g.add(old);
      }
    });
    return paintOwned(model,owner);
  }
  function buildingCluster(level,ownerColor=0x2785c8){
    const model=cached(`building:${level}:${ownerColor}`,g=>{
      round(g,1.19,.065,.8,C.ivory,0,.033,0,.06);round(g,1.12,.02,.73,ownerColor,0,.075,0,.05);
      if(level===0){cylinder(g,.015,.022,.65,C.ivory,-.19,.39,0,7);box(g,.34,.2,.025,ownerColor,-.01,.59,0);sphere(g,.031,C.gold,-.19,.74,0);round(g,.4,.045,.3,0xc1c7b0,.27,.11,.08,.03);return;}
      if(level===1){
        facade(g,.58,.33,.41,0xf3e5c9,0,.1,0,1);roof(g,.78,.6,.24,.47,ownerColor);box(g,.12,.2,.024,C.wood,0,.21,.224);steps(g,0,.27,.08,.22,3);shrub(g,-.44,.2,.1);shrub(g,.44,-.16,.11);
      }else if(level===2){
        facade(g,.51,.49,.43,ownerColor,-.25,.1,0,2);facade(g,.48,.74,.43,ownerColor,.28,.1,-.03,3);
        roof(g,.6,.53,.17,.62,ownerColor,-.25);roof(g,.57,.53,.19,.87,ownerColor,.28,-.03);
        rail(g,-.46,-.04,.25,.39,C.ivory,5);box(g,.17,.02,.13,C.ivory,-.25,.28,.27);shrub(g,-.48,.3,.07);
      }else{
        const specs=[[-.37,.46,.31],[0,.79,.33],[.35,1.13,.35]];
        for(const [x,h,w]of specs){
          facade(g,w,h,.43,ownerColor,x,.11,0,Math.round(h/.22));
          box(g,w+.09,.06,.52,C.ivory,x,h+.13,0);box(g,w+.05,.095,.48,ownerColor,x,h+.2,0);
          roof(g,w+.14,.59,.17,h+.26,ownerColor,x,0,false);
          for(let y=.35;y<h+.1;y+=.23)box(g,w+.035,.025,.45,C.ivory,x,y,0);
        }
        cylinder(g,.008,.012,.3,C.ivory,.35,1.68,0,6);sphere(g,.03,C.gold,.35,1.84,0);
      }
    });
    return paintOwned(model,ownerColor);
  }
  const legacyLandmark=CityLandmarkFactory.buildLandmark;
  // Detailed corner props, matching the visual roles in the reference.
  function bus(g,x=0,y=.12,z=0,scale=1){
    const b=new T.Group();b.position.set(x,y,z);b.scale.setScalar(scale);g.add(b);
    round(b,.87,.35,.39,0xefeee0,0,.26,0,.065);round(b,.89,.15,.4,0x397f9c,0,.17,0,.03);round(b,.84,.045,.41,0xc24c3c,0,.46,0,.04);
    for(const side of [-1,1])for(let i=0;i<4;i++){
      round(b,.145,.13,.009,C.glass,-.28+i*.18,.33,side*.201,.017);
      box(b,.012,.14,.018,C.ivory,-.2+i*.18,.33,side*.207);
    }
    box(b,.018,.17,.3,C.glass,.438,.33,0);box(b,.026,.03,.28,C.ivory,.445,.23,0);
    for(const x of [-.27,.27])for(const side of [-1,1]){
      cylinder(b,.079,.079,.037,C.dark,x,.1,side*.204,12,PI/2);cylinder(b,.038,.038,.041,0xb3bfbd,x,.1,side*.222,10,PI/2);
    }
    for(const side of [-1,1]){sphere(b,.029,C.light,.45,.18,side*.12,.4,1,1);line(b,[.33,.38,side*.2],[.39,.4,side*.28],.009,C.dark);box(b,.035,.065,.025,C.dark,.4,.4,side*.28);}
    box(b,.02,.05,.15,C.dark,.455,.12,0);box(b,.025,.024,.08,C.ivory,.47,.135,0);
  }
  function special(type){
    return cached(`special:${type}`,g=>{
      if(type==='tour'){
        plinth(g,1.94,1.59,0xebecdf);round(g,1.68,.045,1.35,0x90b4ad,0,.1,0,.13);
        facade(g,1.27,.35,.49,0xe1d9b4,0,.13,-.36,1);
        for(const x of [-.62,-.3,.02,.34,.64])cylinder(g,.021,.026,.66,C.ivory,x,.46,-.06,7);
        // Barrel-vault roof: repeated curved ribs and blue glass panels.
        for(let i=0;i<7;i++){
          const x=-.69+i*.23;
          curve(g,[[x,.77,-.72],[x,1.02,-.43],[x,.77,-.04]],.024,C.ivory,16);
          if(i<6){const sh=new T.Shape();sh.moveTo(-.34,0);sh.quadraticCurveTo(0,.43,.34,0);sh.lineTo(.34,-.027);sh.quadraticCurveTo(0,.39,-.34,-.027);sh.closePath();const q=new T.ExtrudeGeometry(sh,{depth:.215,bevelEnabled:false,curveSegments:12});const m=mesh(g,q,0x72a8b2,x,.77,-.38,0,PI/2);}
        }
        bus(g,-.06,.13,.36,1.15);box(g,.25,.06,.08,0xf7d97b,-.73,.19,.36);cylinder(g,.013,.016,.52,C.dark,.78,.39,.31,6);box(g,.24,.18,.035,0x256c8f,.78,.67,.31);shrub(g,-.75,-.6,.12);
      }else if(type==='jail'){
        plinth(g,1.9,1.6,C.water);round(g,1.65,.12,1.35,C.sand,0,.16,0,.34);
        rock(g,.3,.45,-.15,.48,.4,.38,0x969e82,1);rock(g,.58,.35,.2,.25,.24,.3,0x91987b,4);
        palm(g,-.49,-.22,1.28,.14);shrub(g,-.1,-.5,.14);
        for(let i=0;i<6;i++){cylinder(g,.017,.022,.36,0x8d6541,-.49+i*.16,.4,.48,6);}
        box(g,.9,.035,.04,C.timber,-.09,.54,.48);box(g,.9,.035,.04,C.timber,-.09,.35,.48);
        rock(g,-.48,.25,.2,.18,.14,.17,0xa9a58a,3);
      }else if(type==='festival'){
        plinth(g,1.9,1.6,C.ivory);cylinder(g,.69,.77,.12,0x95563a,0,.15,0,28);cylinder(g,.62,.7,.075,C.gold,0,.25,0,28);
        cylinder(g,.23,.3,.09,material(C.gold,.65,.25),0,.34,0,16);cylinder(g,.075,.15,.28,material(C.gold,.65,.22),0,.51,0,14);
        const profile=[new T.Vector2(.07,0),new T.Vector2(.15,.04),new T.Vector2(.2,.12),new T.Vector2(.27,.36),new T.Vector2(.3,.39),new T.Vector2(.28,.42)];
        mesh(g,new T.LatheGeometry(profile,24),material(C.gold,.68,.2),0,.63,0);
        for(const side of [-1,1])curve(g,[[side*.23,.94,0],[side*.42,1.04,0],[side*.47,.8,0],[side*.27,.72,0]],.032,material(C.gold,.7),16);
        torus(g,.3,.026,0xffdc77,0,1.05,0);sphere(g,.065,0xffe89c,0,1.13,0);
        for(const side of [-1,1])for(let i=0;i<7;i++){
          const a=.2+i*.17,xx=side*(.34+Math.sin(a)*.34),yy=.45+i*.105;
          sphere(g,.07,0xf3d36b,xx,yy,-.2,.45,1.1,.25).rotation.z=side*(.3+i*.1);
        }
        for(let i=0;i<4;i++){
          const x=[-.63,.64,-.42,.52][i],z=[.2,-.2,-.43,.4][i],h=[1.14,1.35,1.47,1.13][i];
          curve(g,[[x,.3,z],[x-.05,h*.6,z],[x,h-.12,z]],.0045,C.ivory,8);sphere(g,.12,[0xda5b56,0x55a0bf,0x78a85e,0xe8bc4c][i],x,h,z,.85,1.12,.85);
        }
      }else if(type==='start'){
        plinth(g,1.9,1.6,C.ivory);cylinder(g,.58,.62,.08,0x4b9b73,0,.15,0,32);torus(g,.52,.027,C.gold,0,.2,0);
        for(const x of [-.49,.49]){round(g,.11,.65,.12,0x43a57c,x,.51,-.17,.025);cylinder(g,.08,.08,.04,C.gold,x,.86,-.17,10);}
        round(g,1.18,.22,.18,0x2c9a73,0,.92,-.17,.04);box(g,.91,.045,.19,C.gold,0,.93,-.17);
        const points=[];for(let i=0;i<10;i++){const a=i*PI/5+PI/2,r=i%2?.105:.22;points.push(new T.Vector2(Math.cos(a)*r,Math.sin(a)*r));}
        const star=new T.Shape(points);mesh(g,new T.ExtrudeGeometry(star,{depth:.075,bevelEnabled:true,bevelSize:.012,bevelThickness:.012,bevelSegments:1}),material(C.gold,.6),0,1.21,-.19);
        for(const x of [-.72,.72])shrub(g,x,.12,.13);
      }else if(type==='chance'){
        for(let i=0;i<4;i++)round(g,.63,.045,.43,i===3?0xa689c5:C.ivory,0,.035+i*.05,0,.025).rotation.y=i*.13;
        const card=round(g,.42,.6,.035,C.ivory,0,.49,-.06,.035);card.rotation.z=-.16;
        torus(g,.12,.024,C.gold,0,.53,-.026,0);sphere(g,.045,0x926bbd,0,.53,-.02);
        for(let i=0;i<3;i++)cylinder(g,.1,.1,.035,material(C.gold,.55),.28,.06+i*.04,.2,16);
      }else if(type==='tax'){
        const profile=[new T.Vector2(0,0),new T.Vector2(.23,.02),new T.Vector2(.28,.16),new T.Vector2(.25,.36),new T.Vector2(.12,.5),new T.Vector2(.16,.58),new T.Vector2(.14,.63)];
        mesh(g,new T.LatheGeometry(profile,16),0xc69b58,-.13,.06,0);torus(g,.115,.018,0x7f542d,-.13,.55,0);
        for(let i=0;i<3;i++)for(let j=0;j<3+i;j++)cylinder(g,.095,.095,.026,material(C.gold,.65),.1+i*.12,.026+j*.03,.15-i*.1,16);
        for(let i=0;i<3;i++)line(g,[-.19+i*.05,.14,.25],[-.18+i*.04,.39,.18],.005,0xe3bd7c);
      }else if(type==='minigame'){
        cylinder(g,.13,.2,.32,0x6f4934,0,.2,0,12);cylinder(g,.41,.36,.09,material(C.gold,.6),0,.39,0,24);
        for(let i=0;i<16;i++){const wedge=new T.CylinderGeometry(.36,.36,.025,2,1,false,i*PI/8,PI/8);mesh(g,wedge,i%2?0x9a3a34:0x263b43,0,.45,0);}
        torus(g,.36,.022,C.ivory,0,.47,0);cylinder(g,.16,.16,.028,0x3e805b,0,.48,0,16);cylinder(g,.035,.05,.12,C.gold,0,.55,0,10);sphere(g,.028,C.ivory,.26,.49,.1);
      }
    });
  }

  // Replace the old factories for every subsequent board update and game purchase.
  CityLandmarkFactory.buildHouseCluster=buildingCluster;
  CityLandmarkFactory.buildSpecialTile=special;
  // Human pawns use the slim, big-headed toy proportions in the reference image.
  const humanNames=['Nhà Đầu Tư','Nhà Thiết Kế','Nhà Thám Hiểm','Kiến Trúc Sư'];
  const humanAvatars=['🧑‍💼','👩','🧑‍✈️','👩‍🎨'];
  CHARACTER_ROSTER.forEach((c,i)=>{c.name=humanNames[i];c.avatar=humanAvatars[i];c.desc=['Vest, cà vạt & cặp da','Áo khoác & kiểu tóc bob','Mũ lưỡi trai & ba lô','Áo khoác, tóc dài & bản vẽ'][i];});
  function human(charId,teamColor){
    const index=CHARACTER_ROSTER.findIndex(c=>c.id===charId),female=index===1||index===3;
    const body=cached(`human:${charId}:${teamColor}`,g=>{
      const skin=0xe5b695,hair=index===1?0x4c3027:0x302c2e,pants=0x344552;
      for(const x of [-.074,.074]){
        round(g,.115,.075,.21,0x31404a,x,.052,.035,.025);box(g,.105,.27,.115,pants,x,.23,0);
        box(g,.088,.023,.12,0x586876,x,.105,0);
      }
      round(g,.3,.36,.19,teamColor,0,.55,0,.035);box(g,.095,.28,.016,C.ivory,0,.58,.102);
      if(female){round(g,.33,.13,.23,teamColor,0,.365,0,.025);box(g,.12,.04,.02,0x7c6b50,0,.4,.125);}
      for(const side of [-1,1]){
        line(g,[side*.16,.68,0],[side*.205,.43,.025],.045,teamColor);sphere(g,.047,skin,side*.21,.395,.028,.8,1.1,.75);
        box(g,.08,.085,.014,C.ivory,side*.043,.69,.114,0,0,side*.4);
      }
      cylinder(g,.044,.047,.09,skin,0,.78,0,9);
      sphere(g,.195,skin,0,.985,0,.88,1.08,.87);
      for(const side of [-1,1]){
        sphere(g,.03,skin,side*.176,.99,0,.65,1,.75);sphere(g,.024,C.dark,side*.064,1.005,.158,.72,1.13,.45);sphere(g,.007,C.white,side*.061,1.014,.169);
        line(g,[side*.04,1.068,.159],[side*.085,1.071,.151],.007,hair);sphere(g,.021,0xdd9c83,side*.113,.957,.137,1,.65,.2);
      }
      sphere(g,.023,skin,0,.971,.178,.7,.9,1);curve(g,[[-.035,.937,.16],[0,.925,.172],[.035,.937,.16]],.0045,0x9b5648,10);
      const hairGeo=geo('human-hair',()=>new T.SphereGeometry(.201,16,10,0,PI*2,0,PI*.47));const cap=mesh(g,hairGeo,hair,0,1.01,-.005);cap.scale.set(.88,1.08,.87);
      if(female){
        for(const side of [-1,1])sphere(g,.08,hair,side*.147,.965,-.025,.55,index===3?1.65:1.1,.95);
        if(index===3)sphere(g,.095,hair,.09,.89,-.13,.7,1.25,.7);
        sphere(g,.021,C.gold,-.15,.98,.045,.5,1,.7);
      }else if(index===2){
        cylinder(g,.18,.18,.075,teamColor,0,1.19,0,16);const brim=round(g,.28,.026,.2,teamColor,0,1.163,.132,.055);brim.rotation.x=-.08;
        round(g,.2,.24,.12,0x4d6671,0,.58,-.154,.035);for(const side of [-1,1])line(g,[side*.08,.7,-.14],[side*.14,.48,-.025],.015,C.ivory);
      }else{
        box(g,.03,.18,.022,0x94452e,0,.57,.123);box(g,.045,.04,.021,0x94452e,0,.68,.125,0,0,PI/4);
        round(g,.16,.2,.085,0x7e5236,.26,.28,.035,.02);torus(g,.04,.009,0x544837,.26,.398,.035,0);
      }
      for(let i=0;i<3;i++)sphere(g,.008,C.gold,.035,.49+i*.052,.113);
    });
    const root=new T.Group();cylinder(root,.255,.29,.075,teamColor,0,.045,0,20);torus(root,.267,.014,C.ivory,0,.085,0);body.position.y=.1;body.userData.idleBob=true;root.add(body);
    const ring=new T.Mesh(new T.RingGeometry(.32,.4,28),new T.MeshBasicMaterial({color:0xffd666,side:T.DoubleSide,transparent:true,opacity:.85}));ring.rotation.x=-PI/2;ring.position.y=.02;ring.visible=false;ring.userData.isActiveRing=true;root.add(ring);
    const arrow=new T.Mesh(new T.ConeGeometry(.09,.19,6),material(0xf3cc6b));arrow.rotation.x=PI;arrow.position.y=1.52;arrow.visible=false;arrow.userData.isActiveRing=true;root.add(arrow);return root;
  }
  Character3DFactory.createCharacter=human;
  const R=Monopoly3DRenderer.prototype;
  R.updateTileVisual=function(tile,rent=0,owner=null){
    const index=tile.id,tileMesh=this.tileMeshes[index],group=this.buildingGroups[index];if(!tileMesh||!group)return;
    const old=tileMesh.material[2].map;tileMesh.material[2].map=this.createTileTexture(tile,rent,owner);tileMesh.material[2].needsUpdate=true;if(old)old.dispose();
    while(group.children.length)group.remove(group.children[0]);
    if(['start','jail','festival','tour'].includes(tile.type)){
      const model=special(tile.type);model.position.set(0,0,-.5);group.add(model);
    }else if(['chance','tax','minigame'].includes(tile.type)){
      const model=special(tile.type);model.position.set(0,.02,-.77);group.add(model);
    }else if((tile.type==='tourism'||tile.type==='city')&&tile.owner!==null&&tile.owner!==undefined){
      if(tile.owner!==null&&tile.type==='city'&&tile.level<4){
        const model=buildingCluster(tile.level,owner?.hex);model.position.set(0,.015,-.76);group.add(model);
        // The city's identifying monument remains behind the owner-colored buildings.
        const identity=city(tile,owner);identity.scale.setScalar(.34);identity.position.set(-.42,.025,-1.02);group.add(identity);
      }else{
        const model=city(tile,owner,tile.level===4);const scale=tile.type==='tourism'?.98:(tile.level===4?1.02:.91);model.scale.setScalar(scale);model.position.set(0,.005,-.76);group.add(model);
      }
      if(owner){
        const boundary=new T.Mesh(roundedGeometry(1.34,.028,.94,.065),material(owner.hex));boundary.position.set(0,.008,-.76);group.add(boundary);
        if(tile.level===4){const crown=new T.Mesh(geo('grand-ring',()=>new T.TorusGeometry(.52,.025,6,32)),ownedPaint(material(C.gold,.7),owner.hex));crown.rotation.x=PI/2;crown.position.set(0,.12,-.76);group.add(crown);}
      }
    }
    if(this.festivalHalos[index]){this.scene.remove(this.festivalHalos[index]);this.festivalHalos[index].geometry.dispose();this.festivalHalos[index].material.dispose();this.festivalHalos[index]=null;}
    if(tile.owner!==null&&tile.owner!==undefined&&tile.festivalMult>1){const halo=new T.Mesh(new T.TorusGeometry(.75,.035,6,32),new T.MeshBasicMaterial({color:0xffd878}));halo.rotation.x=PI/2;const pos=this.getTileTransform(index);halo.position.set(pos.x,.32,pos.z);this.scene.add(halo);this.festivalHalos[index]=halo;}
  };
  // A shallow, orthographic isometric board matches the reference's wide diamond.
  const previousScene=R.initScene;
  R.initScene=function(){
    previousScene.call(this);
    this.camera=new T.OrthographicCamera(-14,14,8.4,-8.4,.1,180);this.camTarget.set(0,.14,0);
    const renderScene=this.renderer.render.bind(this.renderer);this.renderer.render=(scene,camera)=>{if(!activeViewer)renderScene(scene,camera);};
    this.renderer.outputEncoding=T.sRGBEncoding;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=.98;
    this.hemiLight.intensity=.62;this.sunLight.intensity=.95;this.sunLight.position.set(-8,22,9);this.sunLight.shadow.bias=-.00025;this.sunLight.shadow.normalBias=.025;
    for(const child of this.scene.children){
      const p=child.geometry?.parameters;
      if(p?.width===16.75&&p?.height===.58){child.geometry=roundedGeometry(16.75,.58,16.75,.19);child.material=material(0x664730);}
      if(p?.width===16.89){child.geometry=roundedGeometry(16.89,.12,16.89,.19);child.material=material(0xb18a51,.3);}
    }
    this.fitCamera();
  };
  R.fitCamera=function(){
    const aspect=this.container.clientWidth/Math.max(1,this.container.clientHeight),halfHeight=Math.max(8.1,12.5/aspect);
    if(this.camera.isOrthographicCamera){this.camera.left=-halfHeight*aspect;this.camera.right=halfHeight*aspect;this.camera.top=halfHeight;this.camera.bottom=-halfHeight;this.camera.zoom=1;this.camera.updateProjectionMatrix();}
    this.desiredSpherical={radius:37,theta:PI/4,phi:1.025};this.updateCameraPos(true);
  };
  R.zoom=function(delta){this.camera.zoom=Math.max(.62,Math.min(2.2,this.camera.zoom*(delta>0?.92:1.08)));this.camera.updateProjectionMatrix();};
  R.topDownCamera=function(){this.desiredSpherical={radius:37,theta:0,phi:.18};this.camera.zoom=.83;this.camera.updateProjectionMatrix();};
  const previousBoard=R.buildBoard;
  R.buildBoard=function(tiles){
    previousBoard.call(this,tiles);
    for(let i=0;i<this.tileMeshes.length;i++){
      const m=this.tileMeshes[i],tf=this.getTileTransform(i);m.geometry.dispose();m.geometry=roundedGeometry(tf.isCorner?tf.w:1.48,.28,tf.isCorner?tf.d:2.68,tf.isCorner?.19:.07,true);
      m.material[0].color.copy(new T.Color(0xe6e7da).convertSRGBToLinear());m.material[2].roughness=.74;m.material[2].toneMapped=false;m.material[2].color.setRGB(.72,.72,.72);
    }
  };
  const previousSelection=R.setSelectableTiles;
  R.setSelectableTiles=function(ids){previousSelection.call(this,ids);this.tileMeshes.forEach((tile,i)=>{tile.material[2].color.multiplyScalar(.72);if(this.buildingGroups[i])this.buildingGroups[i].position.y=tile.position.y+.14;});};
  R.createCenterTexture=function(){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;const ctx=canvas.getContext('2d');
    const grad=ctx.createRadialGradient(512,512,50,512,512,710);grad.addColorStop(0,'#3b5b70');grad.addColorStop(1,'#243e50');ctx.fillStyle=grad;ctx.fillRect(0,0,1024,1024);
    ctx.strokeStyle='#84a9b31c';ctx.lineWidth=7;for(const r of [260,277,376]){ctx.beginPath();ctx.arc(512,512,r,0,PI*2);ctx.stroke();}
    ctx.save();ctx.translate(512,512);ctx.rotate(-PI/4);ctx.textAlign='center';ctx.fillStyle='#b4d0d124';ctx.font='900 91px Inter, sans-serif';ctx.fillText('CỜ TỶ PHÚ',0,164);ctx.font='800 29px Inter, sans-serif';ctx.fillText('THÀNH PHỐ VIỆT NAM',0,213);
    for(let i=0;i<16;i++){ctx.rotate(PI/8);ctx.beginPath();ctx.moveTo(0,-240);ctx.lineTo(9,-345);ctx.lineTo(-9,-345);ctx.fillStyle='#b4d0d108';ctx.fill();}
    ctx.restore();const texture=new T.CanvasTexture(canvas);texture.encoding=T.sRGBEncoding;texture.anisotropy=4;return texture;
  };
  R.addMoneyStacks=function(){
    const pile=cached('money-piles',g=>{
      for(const [x,z,angle]of [[-9.5,1.2,.15],[1.1,9.5,-.18],[9.3,-1,.3],[-1,-9.5,-.1]]){
        const b=new T.Group();b.position.set(x,-.5,z);b.rotation.y=angle;g.add(b);
        for(let i=0;i<4;i++){
          round(b,1.18,.16,.58,0xb9d3b4,0,.09+i*.17,0,.025);
          for(let j=0;j<3;j++)box(b,1.17,.009,.585,0xe0e7cf,0,.04+i*.17+j*.047,0);
          box(b,.23,.166,.59,i%2?0xe2c475:0x92b5b2,0,.09+i*.17,0);
        }
        round(b,.85,.08,.55,0xd6e3c5,.09,.75,.04,.02);
        cylinder(b,.12,.12,.008,0x88b49c,-.14,.798,.04,12);
      }
    });this.scene.add(pile);
  };
  window.CityDetailFactory={city,buildingCluster,special,roundedGeometry,kit:{T,material,mesh,box,round,cylinder,sphere,torus,line,curve,geo,cached},
    stats:()=>({miniatures:prefabCache.size,materialCount:materials.size+ownerPaints.size,geometryTypes:geometryCache.size,parts:[...prefabCache.values()].reduce((n,g)=>n+g.userData.detailParts,0)})};

  // Inspect the actual game geometry up close, with mouse/touch and button controls.
  window.showCityModel=function(tileId=31){
    if(activeViewer)return;
    const previousFocus=document.activeElement,tiles=createMapTiles('vietnam').filter(t=>['city','tourism','start','jail','tour','festival'].includes(t.type)).concat(CHARACTER_ROSTER.map((c,i)=>({id:100+i,type:'character',name:c.name,charId:c.id,hex:c.hex})));
    const overlay=document.createElement('div');overlay.className='model-viewer';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-labelledby','model-view-title');
    overlay.innerHTML=`<section class="model-view-panel"><header><div><span class="model-view-eyebrow">XƯỞNG MÔ HÌNH / THREE.JS</span><h2 id="model-view-title">Công trình thành phố</h2><p id="model-view-subtitle"></p></div><button class="model-view-close" aria-label="Đóng trình xem mô hình">×</button></header><div class="model-view-controls"><label>Địa điểm<select id="model-place">${tiles.map(t=>`<option value="${t.id}">${t.name}</option>`).join('')}</select></label><label>Công trình<select id="model-level"><option value="city">Biểu tượng thành phố</option><option value="0">Đất & cờ sở hữu</option><option value="1">Nhà cấp 1</option><option value="2">Biệt thự cấp 2</option><option value="3">Khách sạn cấp 3</option><option value="4">Kỳ quan</option></select></label><label>Màu người sở hữu<select id="model-owner"><option value="">Chưa sở hữu</option>${(typeof PLAYER_COLORS!=='undefined'?PLAYER_COLORS:CHARACTER_ROSTER).map((c,i)=>`<option value="${i}" ${i===2?'selected':''}>${c.name}</option>`).join('')}</select></label></div><div class="model-view-canvas" aria-label="Mô hình 3D tương tác"></div><footer><span>Kéo để xoay · Cuộn để phóng to</span><div><button data-model-action="left" aria-label="Xoay trái">↶</button><button data-model-action="out" aria-label="Thu nhỏ">−</button><button data-model-action="reset">Góc chuẩn</button><button data-model-action="in" aria-label="Phóng to">+</button><button data-model-action="right" aria-label="Xoay phải">↷</button></div></footer></section>`;
    document.body.appendChild(overlay);
    const canvasWrap=overlay.querySelector('.model-view-canvas'),place=overlay.querySelector('#model-place'),level=overlay.querySelector('#model-level'),owner=overlay.querySelector('#model-owner');place.value=String(tileId);
    const liveGame=typeof currentMonopolyInstance!=='undefined'?currentMonopolyInstance:null,liveTile=liveGame&&!liveGame.destroyed?liveGame.tiles[tileId]:null;
    const previewColors=typeof PLAYER_COLORS!=='undefined'?PLAYER_COLORS:CHARACTER_ROSTER;
    if(liveTile){const actual=liveTile.owner!==null?liveGame.players[liveTile.owner]:null;owner.value=actual?String(previewColors.findIndex(c=>c.hex===actual.hex)):'';if(actual&&liveTile.type==='city')level.value=String(liveTile.level);}
    const renderer=new T.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.outputEncoding=T.sRGBEncoding;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;canvasWrap.appendChild(renderer.domElement);
    const scene=new T.Scene();scene.background=new T.Color(0x112d37);const camera=new T.OrthographicCamera(-2,2,1.5,-1.5,.1,30);
    scene.add(new T.HemisphereLight(0xdcebf0,0x304438,.8));const sun=new T.DirectionalLight(0xffeed3,1.0);sun.position.set(-3,6,4);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-3;sun.shadow.camera.right=3;sun.shadow.camera.top=3;sun.shadow.camera.bottom=-3;sun.shadow.normalBias=.015;scene.add(sun);
    const fill=new T.DirectionalLight(0x8ed1df,.35);fill.position.set(4,2,-2);scene.add(fill);
    const floor=new T.Mesh(new T.CylinderGeometry(2.2,2.2,.08,64),material(0x294851));floor.receiveShadow=true;scene.add(floor);
    const ring=new T.Mesh(new T.TorusGeometry(2.16,.012,6,64),material(0x819e9a,.15));ring.rotation.x=PI/2;scene.add(ring);
    let model,raf=0,yaw=.62,phi=.98,baseHeight=1.2,dragging=false,previousX=0,previousY=0;
    activeViewer={overlay,renderer};
    function fit(){const w=canvasWrap.clientWidth,h=canvasWrap.clientHeight;renderer.setSize(w,h);const aspect=w/Math.max(1,h);camera.left=-baseHeight*aspect;camera.right=baseHeight*aspect;camera.top=baseHeight;camera.bottom=-baseHeight;camera.updateProjectionMatrix();}
    function update(){
      if(model)scene.remove(model);const tile=tiles.find(t=>t.id===Number(place.value))||tiles[0];const isCity=tile.type==='city'||tile.type==='tourism';
      const isCharacter=tile.type==='character',choice=level.value,canColor=isCity||isCharacter;level.disabled=!isCity;owner.disabled=!canColor;
      level.parentElement.hidden=!isCity;owner.parentElement.hidden=!canColor;
      const controls=overlay.querySelector('.model-view-controls');controls.classList.toggle('model-view-single',!isCity&&!isCharacter);controls.classList.toggle('model-view-two',isCharacter);
      const previewOwner=owner.value===''?null:previewColors[Number(owner.value)];
      model=isCity?(!previewOwner?new T.Group():(choice==='city'||choice==='4'?city(tile,previewOwner,choice==='4'):buildingCluster(Number(choice),previewOwner.hex))):(isCharacter?Character3DFactory.createCharacter(tile.charId,previewOwner?.hex??tile.hex):special(tile.type));
      floor.visible=ring.visible=!isCity||!!previewOwner;
      const bounds=new T.Box3().setFromObject(model),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());model.position.sub(center);scene.add(model);
      baseHeight=Math.max(.9,size.y*.74,Math.max(size.x,size.z)*.76);const radius=Math.max(size.x,size.z)*.66+.17;floor.scale.set(radius/2.2,1,radius/2.2);ring.scale.setScalar(radius/2.16);floor.position.y=-size.y/2-.06;ring.position.y=floor.position.y+.045;camera.zoom=1;fit();
      overlay.querySelector('#model-view-title').textContent=tile.name;
      overlay.querySelector('#model-view-subtitle').textContent=isCity?(choice==='city'||choice==='4'?tile.lmLabel:level.selectedOptions[0].textContent):(tile.type==='character'?'Nhân vật 3D với trang phục & phụ kiện':({start:'Cổng xuất phát',jail:'Đảo cát, vách đá & hàng dừa',tour:'Nhà ga mái vòm & xe buýt',festival:'Cúp vàng, vòng nguyệt quế & bóng bay'})[tile.type]);
      if(isCity&&!previewOwner)overlay.querySelector('#model-view-subtitle').textContent='Chưa sở hữu · Ô đất trống';
    }
    function draw(){raf=requestAnimationFrame(draw);camera.position.set(5*Math.sin(phi)*Math.sin(yaw),5*Math.cos(phi),5*Math.sin(phi)*Math.cos(yaw));camera.lookAt(0,0,0);renderer.render(scene,camera);}
    function close(){cancelAnimationFrame(raf);resize.disconnect();window.removeEventListener('keydown',key,true);overlay.remove();renderer.dispose();renderer.forceContextLoss();floor.geometry.dispose();ring.geometry.dispose();activeViewer=null;previousFocus?.focus();}
    function key(e){
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return;}
      if(e.code==='Space'&&!/INPUT|SELECT|BUTTON/.test(e.target.tagName)){e.preventDefault();e.stopPropagation();}
      if(e.key==='Tab'){const items=[...overlay.querySelectorAll('button:not(:disabled),select:not(:disabled)')],first=items[0],last=items.at(-1);if(e.shiftKey&&(document.activeElement===first||!overlay.contains(document.activeElement))){e.preventDefault();last.focus();}else if(!e.shiftKey&&(document.activeElement===last||!overlay.contains(document.activeElement))){e.preventDefault();first.focus();}}
    }
    overlay.querySelector('.model-view-close').onclick=close;overlay.addEventListener('click',e=>{if(e.target===overlay)close();});
    for(const select of [place,level,owner])select.addEventListener('change',update);
    const dom=renderer.domElement;dom.addEventListener('pointerdown',e=>{dragging=true;previousX=e.clientX;previousY=e.clientY;dom.setPointerCapture(e.pointerId);});dom.addEventListener('pointermove',e=>{if(!dragging)return;yaw-=(e.clientX-previousX)*.008;phi=Math.max(.3,Math.min(1.35,phi-(e.clientY-previousY)*.006));previousX=e.clientX;previousY=e.clientY;});dom.addEventListener('pointerup',()=>dragging=false);dom.addEventListener('pointercancel',()=>dragging=false);
    dom.addEventListener('wheel',e=>{e.preventDefault();camera.zoom=Math.max(.55,Math.min(2.8,camera.zoom*(e.deltaY>0?.92:1.08)));camera.updateProjectionMatrix();},{passive:false});
    overlay.querySelectorAll('[data-model-action]').forEach(button=>button.onclick=()=>{const action=button.dataset.modelAction;if(action==='reset'){yaw=.62;phi=.98;camera.zoom=1;}else if(action==='left')yaw+=.24;else if(action==='right')yaw-=.24;else camera.zoom=Math.max(.55,Math.min(2.8,camera.zoom*(action==='in'?1.15:.87)));camera.updateProjectionMatrix();});
    const resize=new ResizeObserver(fit);resize.observe(canvasWrap);window.addEventListener('keydown',key,true);update();draw();overlay.querySelector('.model-view-close').focus();
  };
  const inspect=MonopolyGame.prototype.handleTileClick;
  MonopolyGame.prototype.handleTileClick=function(tileId){
    const selecting=this.selectMode||this.clientSelection;inspect.call(this,tileId);if(selecting)return;
    const tile=this.tiles[tileId];if(!tile||!['city','tourism','start','jail','tour','festival'].includes(tile.type))return;
    const button=document.createElement('button');button.className='model-inspect-button';button.textContent='Xem công trình 3D';button.onclick=()=>showCityModel(tileId);document.getElementById('insp-body').appendChild(button);
  };
  window.addEventListener('load',()=>{
    const button=document.createElement('button');button.id='btn-model-gallery';button.className='model-gallery-button';button.textContent='Khám phá mô hình 3D →';button.onclick=()=>showCityModel(31);document.getElementById('btn-hub-joinroom').after(button);
    const requested=new URL(location.href).searchParams.get('model');if(requested!==null&&/^\d+$/.test(requested))showCityModel(Number(requested));
  });
})();
