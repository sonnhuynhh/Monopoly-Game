/* Lobby appearance choices and a decision rail that reserves map space. */
(() => {
  const oldLobby=renderLobbyPlayers;
  renderLobbyPlayers=function(){
    const prevName=document.getElementById('cfg-host-name')?.value||'Bạn',prevChar=document.getElementById('cfg-host-char')?.value||'cat',prevColor=document.getElementById('cfg-host-color')?.value||'orange';
    document.getElementById('cfg-players-list').innerHTML=`<div class="host-appearance"><img id="cfg-host-preview" class="host-meme-preview" alt="Nhân vật chủ phòng"><div class="host-appearance-fields"><label>Tên chủ phòng<input id="cfg-host-name" maxlength="14"></label><label>Nhân vật<select id="cfg-host-char"><option value="random">Ngẫu nhiên nhân vật</option>${CHARACTER_ROSTER.map(c=>`<option value="${c.id}">${c.name}</option>`).join('')}</select></label><label>Màu sở hữu<select id="cfg-host-color"><option value="random">Ngẫu nhiên màu</option>${PLAYER_COLORS.map(c=>`<option value="${c.id}">${c.name}</option>`).join('')}</select></label><button type="button" id="cfg-host-random">Random nhân vật & màu</button></div></div>`;
    const name=document.getElementById('cfg-host-name'),char=document.getElementById('cfg-host-char'),color=document.getElementById('cfg-host-color'),preview=document.getElementById('cfg-host-preview');name.value=prevName;char.value=prevChar;color.value=prevColor;
    function refresh(){const c=char.value==='random'?'cat':char.value,team=getPlayerColor(color.value);preview.src=memeThumbnail(c,team.hex);preview.style.setProperty('--seat-color',team.color);preview.alt=char.value==='random'?'Sẽ chọn nhân vật ngẫu nhiên':CHARACTER_ROSTER.find(c=>c.id===char.value).name;}
    char.onchange=refresh;color.onchange=refresh;document.getElementById('cfg-host-random').onclick=()=>{char.value='random';color.value='random';refresh();};refresh();
  };
  const oldCollect=collectLobbyConfig;
  collectLobbyConfig=function(){const config=oldCollect();config.hostColor=document.getElementById('cfg-host-color')?.value||'orange';config.players[0].colorId=config.hostColor;return config;};
  const oldJoin=openJoinRoomModal;
  openJoinRoomModal=function(){
    oldJoin();const body=ModalUI.getBody(),select=body.querySelector('#join-player-char');if(!select)return;
    select.insertAdjacentHTML('afterbegin','<option value="random">Ngẫu nhiên nhân vật</option>');
    const label=document.createElement('label');label.className='join-color-field';label.innerHTML=`Màu sở hữu<select id="join-player-color"><option value="random">Ngẫu nhiên màu còn trống</option>${PLAYER_COLORS.map(c=>`<option value="${c.id}">${c.name}</option>`).join('')}</select>`;select.parentElement.after(label);
  };
  const gameView=document.getElementById('view-game'),overlay=document.getElementById('modal-overlay'),panel=document.getElementById('select-quick-panel');
  const rail=document.createElement('aside');rail.id='decision-rail';rail.hidden=true;rail.setAttribute('aria-label','Lựa chọn trong lượt chơi');
  rail.innerHTML='<div id="decision-wallet" role="status" aria-live="polite"><div><span id="decision-player-name"></span><small>TIỀN HIỆN CÓ</small></div><strong id="decision-cash"></strong><div id="decision-assets"></div></div>';
  gameView.appendChild(rail);rail.appendChild(panel);
  let scheduled=false,latestGame=null;
  const cashText=value=>{const amount=Math.round(value);return Math.abs(amount)>=1000?(amount/1000).toFixed(3).replace(/\.?0+$/,'')+'M':amount+'K';};
  const activeGame=()=>{const g=typeof currentMonopolyInstance!=='undefined'?currentMonopolyInstance:null;return g&&!g.destroyed?g:(latestGame&&!latestGame.destroyed?latestGame:null);};
  const personalPlayer=g=>g.netRole==='client'?g.players[g.localPlayerIdx]:(g.netRole==='host'?g.players.find(p=>p.peerId==='host')||g.players[0]:g.players[g.currentIdx]);
  function wallet(g){
    const p=g?.players[g.currentIdx];if(!p)return;
    const cash=document.getElementById('decision-cash');cash.textContent=cashText(p.cash);cash.dataset.cash=p.cash;cash.dataset.playerId=p.id;cash.classList.toggle('cash-debt',p.cash<0);
    document.getElementById('decision-player-name').textContent=p.name;document.getElementById('decision-wallet').style.setProperty('--wallet-color',p.color);
    document.getElementById('decision-assets').textContent=`Tổng tài sản ${fmtMoney(g.getNetWorth(p))} · ${g.tiles.filter(t=>t.owner===p.id).length} ô sở hữu`;
    const viewer=document.querySelector('.model-viewer');
    const me=personalPlayer(g)||p;
    document.querySelectorAll('.inspector-money').forEach(el=>el.textContent=`Tiền ${me.name}: ${cashText(me.cash)}`);
    if(viewer&&!gameView.classList.contains('hidden')){let money=viewer.querySelector('.model-money');if(!money){money=document.createElement('div');money.className='model-money';viewer.querySelector('header>div').appendChild(money);}money.textContent=`Tiền ${me.name}: ${cashText(me.cash)}`;}
  }
  function toggle(cls,on){if(gameView.classList.contains(cls)!==on)gameView.classList.toggle(cls,on);}
  function layout(){
    const inGame=!gameView.classList.contains('hidden'),selection=inGame&&!panel.classList.contains('hidden'),modal=inGame&&!overlay.classList.contains('hidden');
    if(!inGame){if(overlay.parentElement===rail)document.body.appendChild(overlay);rail.hidden=true;toggle('decision-open',false);toggle('selection-active',false);return;}
    const active=selection||modal;
    if(overlay.parentElement!==rail)rail.appendChild(overlay);
    rail.hidden=!active;toggle('decision-open',active);toggle('selection-active',selection);
    if(active){document.getElementById('tile-inspector').classList.add('hidden');document.querySelector('.model-view-close')?.click();}
    if(selection){
      // No modal backdrop, inspector or preview can intercept a selectable tile.
      if(!overlay.classList.contains('hidden'))ModalUI.hide();
      document.querySelector('.model-view-close')?.click();document.getElementById('hud-log-drawer').classList.add('hidden');
      const g=activeGame(),p=g?.players[g.currentIdx],remote=g?.netRole==='host'&&p?.peerId&&p.peerId!=='host';
      panel.querySelectorAll('#select-quick-list button').forEach(b=>b.disabled=!!remote);
    }
    wallet(activeGame());
  }
  function schedule(){if(scheduled)return;scheduled=true;queueMicrotask(()=>{scheduled=false;layout();});}
  for(const element of [gameView,overlay,panel])new MutationObserver(schedule).observe(element,{attributes:true,attributeFilter:['class']});
  new MutationObserver(schedule).observe(document.body,{childList:true});window.addEventListener('resize',schedule);
  window.GameDecisionUI={refresh(g){if(g)latestGame=g;wallet(g||activeGame());schedule();},layout};
  const G=MonopolyGame.prototype,oldHUD=G.renderHUD;
  G.renderHUD=function(){oldHUD.call(this);GameDecisionUI.refresh(this);};
  const oldSelect=G.openQuickSelectPanel;
  G.openQuickSelectPanel=function(...args){ModalUI.hide();document.getElementById('tile-inspector').classList.add('hidden');oldSelect.apply(this,args);GameDecisionUI.refresh(this);};
  const oldInspect=G.handleTileClick;
  G.handleTileClick=function(id){const choosing=this.selectMode||this.clientSelection;oldInspect.call(this,id);if(choosing)return;const inspector=document.getElementById('tile-inspector');if(!inspector.classList.contains('hidden')){const money=document.createElement('div');money.className='inspector-money';const me=personalPlayer(this);money.textContent=`Tiền ${me.name}: ${cashText(me.cash)}`;document.getElementById('insp-body').prepend(money);}};
  const R=Monopoly3DRenderer.prototype,oldControls=R.bindControls,oldDispose=R.dispose;
  R.bindControls=function(){oldControls.call(this);this._decisionResize=new ResizeObserver(()=>{if(this.disposed)return;const w=this.container.clientWidth,h=this.container.clientHeight;if(!w||!h)return;this.renderer.setSize(w,h);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.fitCamera();});this._decisionResize.observe(this.container);};
  R.dispose=function(){this._decisionResize?.disconnect();oldDispose.call(this);};
  window.addEventListener('load',()=>{
    const button=document.createElement('button');button.className='model-gallery-button';button.id='btn-meme-gallery';button.textContent='Xem bộ nhân vật meme →';button.onclick=()=>showCityModel(100);document.getElementById('btn-model-gallery')?.after(button);layout();
  });
})();
