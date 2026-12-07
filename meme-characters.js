/* Original procedural caricatures for this game. No downloaded face/model assets. */
const PLAYER_COLORS=[
  {id:'orange',name:'Cam',color:'#f97316'},{id:'yellow',name:'Vàng',color:'#eab308'},
  {id:'blue',name:'Xanh dương',color:'#3b82f6'},{id:'green',name:'Xanh lá',color:'#10b981'},
  {id:'purple',name:'Tím',color:'#a15af0'},{id:'pink',name:'Hồng',color:'#f04fa5'},
  {id:'red',name:'Đỏ',color:'#ed4545'},{id:'cyan',name:'Xanh ngọc',color:'#05b6d3'},
  {id:'lime',name:'Chanh',color:'#a3c72d'},{id:'coral',name:'San hô',color:'#ff8064'},
  {id:'indigo',name:'Chàm',color:'#6556e8'},{id:'teal',name:'Lam lục',color:'#15998f'}
].map(c=>({...c,hex:parseInt(c.color.slice(1),16)}));
function getPlayerColor(id,index=0){return PLAYER_COLORS.find(c=>c.id===id)||PLAYER_COLORS[index%PLAYER_COLORS.length];}
function resolveCharacter(id){return CHARACTER_ROSTER.some(c=>c.id===id)?id:CHARACTER_ROSTER[Math.floor(Math.random()*CHARACTER_ROSTER.length)].id;}
function normalizePlayerChoices(players){
  const used=new Set();return players.map((p,i)=>{
    let team=PLAYER_COLORS.find(c=>c.id===p.colorId&&!used.has(c.id));
    if(!team){const available=PLAYER_COLORS.filter(c=>!used.has(c.id));team=p.colorId==='random'?available[Math.floor(Math.random()*available.length)]:(available.find(c=>c.id===PLAYER_COLORS[i%PLAYER_COLORS.length].id)||available[0]);}
    used.add(team.id);return {...p,charId:resolveCharacter(p.charId),colorId:team.id};
  });
}
(() => {
  const K=CityDetailFactory.kit,{T,material,mesh,box,round,cylinder,sphere,torus,line,curve,geo,cached}=K,PI=Math.PI;
  const roster=[
    {id:'cat',name:'Mèo Meme',avatar:'🐱',kind:'cat',desc:'Mắt tròn, miệng há & áo hoodie'},
    {id:'duck',name:'Hà Nhân',avatar:'🐼',kind:'panda',desc:'Gấu trúc sa điêu, nón lá & nụ cười tinh quái'},
    {id:'bot',name:'Jensen Huang',avatar:'🕶️',kind:'jensen',desc:'Kính gọng, tóc bạc, áo da & chip mini'},
    {id:'frog',name:'Nguyễn Phương Hằng',avatar:'💎',kind:'hang',desc:'Tóc uốn, trang sức lấp lánh & quạt cầm tay'},
    {id:'musk',name:'Elon Musk',avatar:'🚀',kind:'musk',desc:'Nụ cười nhếch, áo tên lửa & mô hình rocket'},
    {id:'singer',name:'Đàm Vĩnh Long',avatar:'🎤',kind:'singer',desc:'Ngôi sao sân khấu chế: tóc dựng, vest & micro'},
    {id:'capy',name:'Capybara Chill',avatar:'🍊',kind:'capy',desc:'Mặt bình thản, trái cam đội đầu & khăn màu'},
    {id:'doge',name:'Doge',avatar:'🐕',kind:'doge',desc:'Shiba mắt liếc, lông vàng & đồng xu may mắn'}
  ].map((c,i)=>({...c,...{color:PLAYER_COLORS[i%PLAYER_COLORS.length].color,hex:PLAYER_COLORS[i%PLAYER_COLORS.length].hex}}));
  CHARACTER_ROSTER.splice(0,CHARACTER_ROSTER.length,...roster);
  const skin=0xe7b799,cream=0xfff2d3,black=0x252b34,gold=0xf5c14b;
  function eye(g,x,y,z,r=.03,squint=false){
    if(squint){curve(g,[[x-r,y,z],[x,y+r*.4,z+.012],[x+r,y,z]],.009,black,8);return;}
    sphere(g,r,0xf9f8ee,x,y,z,1,1.18,.42);sphere(g,r*.56,black,x+.002,y-.003,z+r*.36,.75,1.06,.5);sphere(g,r*.18,0xffffff,x+.008,y+.009,z+r*.55);
  }
  function smile(g,x,y,z,width=.15,open=false){
    if(open){sphere(g,width*.34,0x542b32,x,y,z,1,1.13,.28);sphere(g,width*.2,0xec8790,x,y-width*.2,z+.008,1,.7,.25);}
    else{curve(g,[[x-width/2,y+.012,z],[x,y-.025,z+.016],[x+width/2,y+.012,z]],.009,0x7b3b37,12);box(g,width*.6,.017,.008,cream,x,y-.004,z+.018);}
  }
  function cone(g,r,h,color,x,y,z,segments=12,rz=0){return cylinder(g,0,r,h,color,x,y,z,segments,0,0,rz);}
  function hair(g,x,y,z,color=0x383234){const q=geo('meme-hair-cap',()=>new T.SphereGeometry(.26,18,10,0,PI*2,0,PI*.46));const m=mesh(g,q,color,x,y,z);m.scale.set(.91,1,.86);return m;}
  function legs(g,team,robe=false){
    for(const x of [-.105,.105]){round(g,.14,.08,.25,black,x,.065,.04,.025);box(g,.11,.29,.13,robe?0x646b70:0x364755,x,.24,0);}
    if(robe){const shape=geo('meme-robe',()=>new T.CylinderGeometry(.19,.29,.47,16));mesh(g,shape,team,0,.54,0);}
  }
  function humanHead(g,kind){
    const female=kind==='hang',headY=.99;
    sphere(g,.255,skin,0,headY,0,female?.94:1,1.04,.9);
    for(const sign of [-1,1]){sphere(g,.038,skin,sign*.242,headY-.005,0,.7,1,.7);eye(g,sign*.087,headY+.02,.219,.035,kind==='jensen');sphere(g,.031,0xdd9c8d,sign*.153,headY-.05,.169,1,.5,.25);}
    sphere(g,.031,skin,0,headY-.03,.244,.75,1,1);
    if(kind==='musk'){
      hair(g,0,1.02,-.012,0x654e42);for(let i=0;i<6;i++)sphere(g,.07,0x654e42,-.17+i*.062,1.23+(i<3?.015:0),.07,1.1,.6,.65);
      smile(g,.025,.9,.217,.15);line(g,[-.13,1.1,.2],[-.055,1.115,.225],.011,0x654e42);line(g,[.055,1.115,.225],[.13,1.11,.2],.011,0x654e42);
    }else if(kind==='jensen'){
      hair(g,0,1.02,-.012,0xadb0b2);for(let i=0;i<7;i++)sphere(g,.044,0xd8d8cf,-.18+i*.06,1.22,.025,1.3,.7,1);
      for(const x of [-.09,.09]){torus(g,.064,.011,black,x,1.015,.235,0);line(g,[x-.06,1.016,.235],[x-.11,1.03,.13],.008,black);}line(g,[-.025,1.024,.24],[.025,1.024,.24],.009,black);
      smile(g,0,.905,.217,.17);
    }else if(female){
      hair(g,0,1.025,-.03,0x37272c);
      for(const side of [-1,1])for(let i=0;i<4;i++)sphere(g,.085,0x37272c,side*(.205+Math.sin(i*1.2)*.02),1.1-i*.095,-.02,.75,1,.85);
      for(const side of [-1,1]){line(g,[side*.052,1.106,.217],[side*.13,1.096,.188],.012,black);line(g,[side*.11,1.027,.23],[side*.15,1.045,.23],.006,black);torus(g,.028,.008,gold,side*.235,.94,.075,0);}
      sphere(g,.048,0xb94e64,.005,.907,.224,1,.42,.3);sphere(g,.065,0x37272c,.1,1.24,-.1,1.7,.75,1.1);
    }else{
      hair(g,0,1.015,-.025,0x564133);for(let i=0;i<6;i++)sphere(g,.077,0x7b5639,-.17+i*.061,1.25+i*.01,.035,1,1.2,.85);
      for(const sign of [-1,1])line(g,[sign*.05,1.107,.22],[sign*.14,1.105,.18],.013,0x564133);smile(g,0,.905,.224,.19);
    }
  }
  function humanBody(g,kind,team){
    legs(g,team,kind==='hang');const female=kind==='hang';
    round(g,.38,.36,.23,kind==='jensen'?0x222b31:team,0,.59,0,.045);box(g,.15,.29,.014,kind==='singer'?0xffeed1:0x39424a,0,.6,.13);
    cylinder(g,.05,.055,.08,skin,0,.82,0,10);
    for(const sign of [-1,1]){
      line(g,[sign*.21,.72,0],[sign*.25,.46,.025],.055,kind==='jensen'?0x26323b:team);sphere(g,.055,skin,sign*.25,.425,.035,.85,1,.8);
      box(g,.075,.17,.018,kind==='jensen'?0x515a61:cream,sign*.081,.68,.145,0,0,sign*.32);
    }
    if(kind==='jensen'){
      for(const sign of [-1,1])box(g,.026,.22,.024,team,sign*.17,.59,.125);box(g,.12,.095,.015,team,0,.63,.146);
      round(g,.18,.14,.025,0x43885d,.31,.49,.14,.012);box(g,.095,.07,.012,0x25323a,.31,.49,.16);
      for(let i=0;i<5;i++)box(g,.018,.025,.018,gold,.24+i*.035,.405,.14);
    }else if(kind==='musk'){
      cone(g,.03,.085,cream,0,.64,.15,10);box(g,.045,.09,.012,cream,0,.574,.15);cone(g,.025,.055,0xed8743,0,.505,.15,8,PI);
      const rocket=new T.Group();rocket.position.set(.28,.49,.07);rocket.rotation.z=-.25;g.add(rocket);cylinder(rocket,.045,.045,.18,0xe2e8e4,0,.09,0,12);cone(rocket,.046,.1,0xe2e8e4,0,.23,0);sphere(rocket,.023,0x5196bd,0,.12,.044,1,1,.2);cone(rocket,.03,.1,0xf3a341,0,-.04,0,8,PI);
    }else if(female){
      for(let i=0;i<9;i++){const a=PI*.08+i*PI*.105;sphere(g,.017,cream,Math.cos(a)*.115,.7-Math.sin(a)*.1,.146);}
      sphere(g,.038,gold,0,.565,.145,1,1,.3);sphere(g,.025,0xeef6f8,0,.565,.159,1,1,.25);
      const fan=new T.Group();fan.position.set(.25,.46,.085);fan.rotation.z=-.5;g.add(fan);for(let i=0;i<7;i++){const a=-.8+i*.27;line(fan,[0,0,0],[Math.sin(a)*.19,Math.cos(a)*.19,0],.017,i%2?team:0xf1cf85);}
      for(let i=0;i<4;i++)sphere(g,.01,gold,.09,.42+i*.05,.13);
    }else{
      for(const sign of [-1,1]){box(g,.065,.04,.025,0x6c2849,sign*.036,.713,.15,0,0,sign*.28);for(let i=0;i<8;i++)sphere(g,.009,cream,sign*.16,.43+i*.037,.137);}
      const mic=new T.Group();mic.position.set(-.27,.45,.1);mic.rotation.z=-.35;g.add(mic);cylinder(mic,.018,.024,.2,black,0,.09,0,10);sphere(mic,.042,0xc5c7ca,0,.22,0,1,1.2,1);
      for(let i=0;i<4;i++)torus(mic,.036,.003,0x797f86,0,.2+i*.012,0);
    }
    humanHead(g,kind);
  }
  function panda(g,team){
    legs(g,team,true);round(g,.42,.29,.27,0x5d6670,0,.62,0,.04);
    for(const sign of [-1,1]){box(g,.09,.31,.015,team,sign*.14,.61,.15,0,0,sign*.1);line(g,[sign*.23,.71,0],[sign*.26,.45,-.04],.057,black);sphere(g,.055,cream,sign*.25,.42,-.05);}
    sphere(g,.29,0xf5f4e9,0,1.02,0,1.06,.96,.8);
    for(const sign of [-1,1]){sphere(g,.092,black,sign*.22,1.22,-.025);sphere(g,.061,0x3e4246,sign*.105,1.015,.218,1.15,.65,.22);line(g,[sign*.05,1.081,.222],[sign*.16,1.068,.198],.014,black);sphere(g,.017,black,sign*.09,1.013,.239);}
    sphere(g,.023,black,0,.955,.237,.8,.65,.6);smile(g,.01,.903,.219,.22);curve(g,[[-.155,.95,.2],[-.17,.925,.197],[-.14,.917,.218]],.008,black,8);
    cylinder(g,.39,.41,.028,0xc59a54,0,1.29,0,24);cone(g,.31,.2,0xd7b871,0,1.397,0,24);
    for(let i=0;i<12;i++){const a=i*PI/6;line(g,[0,1.49,0],[Math.cos(a)*.38,1.3,Math.sin(a)*.38],.006,0x9e7b3e);}
    box(g,.34,.032,.29,team,0,.47,0);cylinder(g,.012,.015,.13,0xc75248,.13,.37,.16,7);
  }
  function cat(g,team){
    sphere(g,.255,0xf3ece0,0,.43,0,1,1.25,.84);round(g,.46,.29,.3,team,0,.42,.015,.07);
    for(const sign of [-1,1]){sphere(g,.09,0xf3ece0,sign*.14,.13,.1,1,.65,1.5);sphere(g,.068,0xf3ece0,sign*.26,.36,.07,.7,1.2,.8);}
    sphere(g,.29,0xf6f4e9,0,.86,0,1.12,.92,.85);
    for(const sign of [-1,1]){
      cone(g,.13,.25,0xf1e9d8,sign*.23,1.1,-.01,3,-sign*.22);cone(g,.075,.14,0xe8a2a4,sign*.23,1.115,.048,3,-sign*.22);
      eye(g,sign*.11,.92,.234,.067);sphere(g,.038,0xbdd59e,sign*.11,.92,.259,.75,1,.25);sphere(g,.018,black,sign*.11,.92,.271,.8,1.3,.2);
      for(let i=0;i<3;i++)line(g,[sign*.16,.82-i*.025,.23],[sign*.34,.84-i*.046,.19],.005,0x798086);
    }
    sphere(g,.024,0xd9858a,0,.835,.267,1,.6,.6);smile(g,0,.763,.244,.21,true);
    curve(g,[[.15,.26,-.12],[.38,.38,-.12],[.34,.64,-.13]],.045,0xe2ddd1,14);
    line(g,[-.08,.51,.173],[-.08,.4,.177],.009,cream);line(g,[.08,.51,.173],[.08,.4,.177],.009,cream);
  }
  function animal(g,team,doge=false){
    const fur=doge?0xd1a56a:0x9b7653;
    sphere(g,.255,fur,0,.39,0,1.1,1.12,1);sphere(g,.26,fur,0,.8,.02,doge?1.07:1.16,.9,1.02);
    for(const sign of [-1,1]){sphere(g,.085,fur,sign*.14,.14,.12,.8,.7,1.4);sphere(g,.06,fur,sign*.24,.4,.02,.65,1.3,.7);
      if(doge){cone(g,.11,.22,fur,sign*.19,1.035,0,3,-sign*.15);cone(g,.058,.12,0x6d5240,sign*.19,1.045,.045,3,-sign*.15);}
      else sphere(g,.052,fur,sign*.185,1.005,-.03,1,.7,.9);
      eye(g,sign*.095,.855,.247,.025,!doge);
    }
    sphere(g,.12,doge?0xf2ddb4:0xb9946d,0,.765,.223,1.1,.65,.55);sphere(g,.038,black,0,.79,.285,1,.68,.5);smile(g,.012,.72,.272,.12);
    const scarf=new T.Group();scarf.position.y=.59;g.add(scarf);torus(scarf,.213,.028,team,0,0,0);cone(scarf,.09,.18,team,.05,-.11,.2,3,PI);
    if(doge){cylinder(g,.065,.065,.024,gold,-.035,.49,.241,16,PI/2);torus(g,.05,.008,cream,-.035,.49,.257,0);}
    else{sphere(g,.075,0xee9e30,0,1.07,.02,1,.9,1);sphere(g,.024,0x5f9253,.03,1.132,.01,1.5,.35,.7);}
  }
  function createMeme(charId,teamHex=0x3b82f6){
    const entry=CHARACTER_ROSTER.find(c=>c.id===charId)||CHARACTER_ROSTER[0];
    const body=cached(`meme:${entry.id}:${teamHex}`,g=>{
      if(entry.kind==='panda')panda(g,teamHex);else if(entry.kind==='cat')cat(g,teamHex);else if(entry.kind==='capy'||entry.kind==='doge')animal(g,teamHex,entry.kind==='doge');else humanBody(g,entry.kind,teamHex);
    });body.position.y=.09;body.userData.idleBob=true;
    const root=new T.Group();root.userData={characterId:entry.id,colorHex:teamHex};cylinder(root,.285,.32,.08,teamHex,0,.045,0,24);torus(root,.3,.013,cream,0,.09,0);root.add(body);
    const ring=new T.Mesh(new T.RingGeometry(.34,.42,28),new T.MeshBasicMaterial({color:0xffd56a,side:T.DoubleSide,transparent:true,opacity:.85}));ring.rotation.x=-PI/2;ring.position.y=.02;ring.visible=false;ring.userData.isActiveRing=true;root.add(ring);
    const arrow=mesh(root,new T.ConeGeometry(.085,.17,6),gold,0,1.68,0,PI);arrow.visible=false;arrow.userData.isActiveRing=true;root.add(arrow);return root;
  }
  Character3DFactory.createCharacter=createMeme;
  window.MemeCharacterFactory={create:createMeme};
  let thumbnailRenderer,thumbnailScene,thumbnailCamera;const thumbnails=new Map();
  window.memeThumbnail=function(charId,hex){
    const key=charId+':'+hex;if(thumbnails.has(key))return thumbnails.get(key);
    if(!thumbnailRenderer){
      thumbnailRenderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});thumbnailRenderer.setSize(180,180);thumbnailRenderer.setPixelRatio(1);thumbnailRenderer.outputEncoding=T.sRGBEncoding;thumbnailRenderer.toneMapping=T.ACESFilmicToneMapping;
      thumbnailScene=new T.Scene();thumbnailScene.add(new T.HemisphereLight(0xffffff,0x4a5c67,.85));const light=new T.DirectionalLight(0xfff3df,1.1);light.position.set(-3,5,4);thumbnailScene.add(light);
      thumbnailCamera=new T.OrthographicCamera(-.84,.84,.9,-.9,.1,20);thumbnailCamera.position.set(1.9,1.8,3.5);thumbnailCamera.lookAt(0,.72,0);
    }
    const model=createMeme(charId,hex);thumbnailScene.add(model);thumbnailRenderer.render(thumbnailScene,thumbnailCamera);const data=thumbnailRenderer.domElement.toDataURL('image/png');thumbnailScene.remove(model);thumbnails.set(key,data);return data;
  };
})();
