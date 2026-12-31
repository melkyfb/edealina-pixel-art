/* Opt-in virtual multiplayer. No GPS, local saves, email, or real names required.
 * Only pseudonym, virtual game state and an allowlisted preset are published.
 * Explicit session state stays in memory and is cleared on disconnect. */
(function(){
"use strict";
const MP_API='__MULTIPLAYER_API__';
const GIVEN_NAMES=Object.freeze(("Ana Maria João José Pedro Lucas Gabriel Rafael Miguel Davi Arthur Heitor Bernardo Thiago Bruno André Paulo Marcos Mateus Felipe Daniel Gustavo Guilherme Leonardo Henrique Eduardo Murilo Vinícius Ricardo Marcelo Carlos Luiz Antônio Francisco Joaquim Fernando Roberto Alex Renato Samuel Ian Enzo Caio Vitor Hugo Nicolas Isaac Theo Raul Alan Igor Matias Júlio Oscar Elias Emanuel Benício Augusto Leandro Diego Wesley Luciano Alice Helena Laura Valentina Heloísa Lívia Cecília Elisa Sofia Isabella Manuela Júlia Beatriz Mariana Lorena Gabriela Clara Vitória Luiza Letícia Camila Amanda Aline Bruna Carolina Natália Patrícia Bianca Rafaela Roberta Adriana Isadora Yasmin Alícia Nicole Ester Priscila Mônica").split(' '));
const FAMILY_NAMES=Object.freeze(("Silva Santos Oliveira Souza Rodrigues Ferreira Alves Pereira Lima Gomes Ribeiro Carvalho Almeida Lopes Soares Fernandes Vieira Barbosa Rocha Dias Nascimento Andrade Moreira Nunes Marques Machado Mendes Freitas Cardoso Ramos Gonçalves Santana Teixeira Castro Correia Campos Costa Araújo Martins Moraes Monteiro Pinto Melo Moura Rezende Borges Batista Cunha Torres Xavier Faria Pires Peixoto Assis Dantas Braga Neves Miranda Tavares Guimarães Franco Coelho Leite Bueno Queiroz Azevedo Siqueira Cavalcante Brito Brandão Sales Viana Duarte Cruz Abreu Lacerda Aguiar Barreto Medeiros Rosa Fonseca Figueiredo Macedo Couto Reis Lemos Pacheco Bastos Jordão Camargo Goulart Rios Valente Vilela Peres Arantes Quevedo Rangel Cordeiro Sampaio").split(' '));
const QUICK_CHAT=Object.freeze(['Oi!','Tudo bem?','Vamos passear?','Até logo!','Que legal!','Bom dia!','Boa noite!','Obrigado!','Venha comigo!','Tchau!']);
function sanitizeAlias(value){
  const clean=String(value??'').normalize('NFC').replace(/[^A-Za-zÀ-ÖØ-öø-ÿ ]/gu,'').replace(/ +/g,' ').trim().split(' ').slice(0,2).join(' ').slice(0,24).trim();return clean.length>=2?clean:'';
}
function randomAlias(random=Math.random){
  const pick=names=>names[Math.max(0,Math.min(names.length-1,Math.floor(random()*names.length)))];
  const first=pick(GIVEN_NAMES),last=pick(FAMILY_NAMES);return first+' '+last;
}
function virtualPose(state){
  if(!state||state.length<7)return null;
  const [x,y,z,yaw]=state, mode=state[6];
  if(![x,y,z,yaw].every(Number.isFinite)||![0,1,2,3,4].includes(mode)||Math.abs(x)>254.001||Math.abs(z)>222.001||y<0||y>125.001)return null;
  const round=(n)=>Math.round(n*100)/100;
  const ref={x:round(Math.max(-254,Math.min(254,x))),y:round(Math.min(125,y)),z:round(Math.max(-222,Math.min(222,z))),yaw:round(Math.atan2(Math.sin(yaw),Math.cos(yaw))),mode};
  const got=typeof window!=='undefined'?window.edealinaBlood?.sessionPose(x,y,z,yaw,mode):null;
  return got&&Object.keys(ref).every(k=>Object.is(ref[k],got[k]))?got:ref;
}
function chatPreset(value){return QUICK_CHAT.includes(value)?value:null;}
function roomCode(value){return String(value??'').trim().toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);}
function pollPayload(session,state,alias,chat){
  const pose=virtualPose(state);
  if(!session||!pose||typeof session.id!=='string'||typeof session.token!=='string'||roomCode(session.room)!==session.room||session.room.length!==6)return null;
  const p={action:'poll',id:session.id,token:session.token,room:session.room,pose};
  const clean=sanitizeAlias(alias);if(clean)p.alias=clean;
  if(chatPreset(chat))p.chat=chat;
  return p;
}
function apiEndpoint(base){
  if(typeof base!=='string'||!base.trim()||base.startsWith('__'))return '';
  try{const u=new URL(base);if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)))return '';if(u.username||u.password||u.search||u.hash)return '';return u.href.replace(/\/+$/,'')+'/api/multiplayer';}catch{return ''}
}
function createEdealinaMultiplayer({T,scene,locate,setOnline=()=>{},apiBase=MP_API}){
  const endpoint=apiEndpoint(apiBase), root=document.createElement('div');
  root.id='edealina-multiplayer';
  root.innerHTML='<button type="button" class="mp-toggle">🌐 Jogar online</button><div class="mp-panel" hidden><div class="mp-notice">Sala privada: somente quem tiver o código verá sua posição virtual e apelido. Não use seu nome real.</div><label>Apelido <input class="mp-alias" aria-label="Apelido online" maxlength="24" autocomplete="off" spellcheck="false"></label><label>Código de sala (em branco para criar)<input class="mp-room" maxlength="6" aria-label="Código da sala" autocomplete="off"></label><div class="mp-actions"><button type="button" class="mp-random">🎲 Sortear</button><button type="button" class="mp-join">Entrar</button></div><div class="mp-online" hidden><div class="mp-code"></div><button type="button" class="mp-copy">Copiar código</button><div class="mp-count"></div><select class="mp-chat" aria-label="Mensagem rápida"><option value="">Mensagem rápida…</option></select><button type="button" class="mp-send">Enviar</button><div role="log" aria-live="polite" class="mp-log"></div><button type="button" class="mp-leave">Sair do online</button></div><div role="status" class="mp-status"></div></div>';
  const style=document.createElement('style');style.textContent=`
#edealina-multiplayer{position:fixed;z-index:5;top:225px;left:24px;width:230px;color:#fff;font:600 11px Arial}
#edealina-multiplayer [hidden]{display:none!important}
#edealina-multiplayer button,#edealina-multiplayer select{background:#122534ed;border:1px solid #ffffff55;border-radius:8px;padding:7px;color:white;font:inherit;margin:0}
#edealina-multiplayer button:hover{background:#31566b}
#edealina-multiplayer button:disabled{opacity:.55;cursor:not-allowed}
#edealina-multiplayer .mp-panel{background:#122534ed;border:1px solid #ffffff55;border-radius:12px;padding:9px;margin-top:4px;box-shadow:0 4px 15px #10243555}
#edealina-multiplayer .mp-notice{color:#bcd3dc;font-size:10px;line-height:1.35;margin:3px 0 8px}
#edealina-multiplayer .mp-alias,#edealina-multiplayer .mp-room{cursor:text;user-select:text;background:#263b49;border:1px solid #ffffff55;border-radius:5px;color:#fff;padding:6px;font:inherit;margin:4px 0 7px}
#edealina-multiplayer .mp-actions{display:flex;gap:5px}
#edealina-multiplayer .mp-count{color:#8ff0db;margin:6px 0}
#edealina-multiplayer .mp-chat{width:65%;max-width:130px}
#edealina-multiplayer .mp-log{max-height:75px;overflow:auto;margin:5px 0;line-height:1.35;font-size:10px;touch-action:pan-y}
#edealina-multiplayer .mp-status{font-size:10px;color:#ffcf82;line-height:1.4;margin-top:5px}
@media(pointer:coarse),(max-width:990px){#edealina-multiplayer{left:10px;top:195px;width:180px}#edealina-multiplayer button,#edealina-multiplayer select{padding:5px}#edealina-multiplayer .mp-chat{width:57%}#edealina-multiplayer .mp-panel{max-height:calc(100vh - 225px);overflow:auto;touch-action:pan-y}}
@media(max-height:520px){#edealina-multiplayer{left:118px;top:184px;width:180px}}
`;document.head.append(style);document.body.append(root);
  const el=selector=>root.querySelector(selector);
  const toggle=el('.mp-toggle'),panel=el('.mp-panel'),alias=el('.mp-alias'),random=el('.mp-random'),join=el('.mp-join'),online=el('.mp-online'),status=el('.mp-status'),count=el('.mp-count'),picker=el('.mp-chat'),send=el('.mp-send'),log=el('.mp-log'),leave=el('.mp-leave'),room=el('.mp-room'),code=el('.mp-code'),copy=el('.mp-copy');
  for(const message of QUICK_CHAT){const opt=document.createElement('option');opt.value=message;opt.textContent=message;picker.append(opt);}
  alias.value=randomAlias();
  // Inputs must not steer vehicles. Keep the game's existing global keyboard listeners isolated.
  root.addEventListener('keydown',e=>e.stopPropagation());root.addEventListener('keyup',e=>e.stopPropagation());
  root.addEventListener('pointerdown',e=>e.stopPropagation());root.addEventListener('touchstart',e=>e.stopPropagation(),{passive:true});
  toggle.onclick=()=>{panel.hidden=!panel.hidden;toggle.setAttribute('aria-expanded',String(!panel.hidden));toggle.blur();};
  random.onclick=()=>{alias.value=randomAlias();random.blur()};
  alias.addEventListener('change',()=>{alias.value=sanitizeAlias(alias.value)||randomAlias()});room.addEventListener('input',()=>{room.value=roomCode(room.value)});
  let session=null,joining=false,epoch=0,nextPoll=0,busy=false,queuedChat=null,failures=0,chatReadyAt=0,seen=new Set(),history=[];
  const remotes=new Map();
  function markOnline(flag){
    setOnline(flag);const gps=document.getElementById('gps-locate');
    if(gps){gps.disabled=flag;}
  }
  const report=message=>status.textContent=message;
  async function request(payload,keepalive=false){
    if(!endpoint)throw new Error('offline');
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),7000);
    try{
      const response=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal,keepalive});
      if(!response.ok){let err;try{err=(await response.json()).error}catch{};throw new Error(response.status===401?'expired':response.status===429?'busy':err||'offline');}
      const data=await response.json();
      if(!data||!data.ok)throw new Error(data?.error||'offline');
      return data;
    }finally{clearTimeout(timer)}
  }
  function removeRemote(id){const obj=remotes.get(id);if(!obj)return;scene.remove(obj.root);obj.root.traverse(o=>{o.geometry?.dispose();if(o.material){o.material.map?.dispose();o.material.dispose()}});remotes.delete(id)}
  function clearRemote(){for(const id of remotes.keys())removeRemote(id);}
  function finish(reason){
    ++epoch;joining=false;session=null;busy=false;queuedChat=null;nextPoll=0;failures=0;chatReadyAt=0;seen.clear();history=[];log.replaceChildren();clearRemote();online.hidden=true;join.hidden=false;join.disabled=!endpoint;random.disabled=false;alias.disabled=false;room.disabled=false;send.disabled=false;code.textContent='';
    markOnline(false);toggle.textContent='🌐 Jogar online';report(reason||'Modo offline · sem compartilhamento');
  }
  async function disconnect(){
    if(!session&&!joining)return;
    const previous=session;finish('Você saiu do modo online.');
    if(previous)try{await request({action:'leave',id:previous.id,token:previous.token,room:previous.room},true)}catch{}
  }
  leave.onclick=disconnect;
  window.addEventListener('pagehide',()=>{if(session){const {id,token,room}=session;request({action:'leave',id,token,room},true).catch(()=>{})}});
  function makeRemote(id,mode,name){
    const group=new T.Group,model=new T.Group,paint=[0x22c4ef,0xf7914d,0xae92ff,0x72dc91,0xf2dc57,0xf27fa9][Array.from(id).reduce((n,ch)=>(n*31+ch.charCodeAt(0))>>>0,0)%6];
    group.add(model);scene.add(group);let pet=null;
    function part(x,y,z,w,h,d,color,geometry=null){
      const m=new T.Mesh(geometry||new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial({color,flatShading:true,roughness:.85}));m.position.set(x,y,z);m.scale.set(w,h,d);model.add(m);return m;
    }
    if(mode===3||mode===4){
      if(typeof window.makeEdealinaPet==="function"){pet=window.makeEdealinaPet(T,mode,paint);model.add(pet.root)}else{part(0,.2,0,.22,.22,.43,paint);part(0,.3,-.22,.19,.17,.19,paint);}
    }else if(mode===1){
      part(0,.35,0,.9,.37,1.88,paint);part(0,.69,.1,.77,.38,1.04,paint);part(0,.72,-.39,.73,.27,.08,0x224b60).rotation.x=-.2;part(0,.72,.62,.73,.27,.06,0x224b60);part(0,.23,-.96,.85,.13,.09,0x222b2d);
      for(const s of [-1,1]){part(s*.41,.7,.11,.035,.25,.84,0x25465a);for(const z of [-.6,.6])part(s*.43,.2,z,.37,.15,.37,0x191c1f,new T.CylinderGeometry(.5,.5,1,8)).rotation.z=Math.PI/2;part(s*.28,.38,-.94,.16,.15,.07,0xfff5cf)}
    }else if(mode===2){
      part(0,.86,0,.54,.57,1.33,paint);part(0,1.25,-.48,.35,.64,.35,paint).rotation.x=-.35;part(0,1.58,-.71,.32,.34,.58,paint);part(0,.94,.71,.1,.46,.09,0x342d26).rotation.x=-.45;
      for(const s of [-1,1]){for(const z of [-.42,.43])part(s*.18,.34,z,.13,.67,.13,paint);part(s*.13,1.83,-.67,.07,.2,.1,paint)}
      part(0,1.17,.05,.65,.16,.63,0x433125);
    }else{
      part(0,0,0,1.25,.46,.95,paint);part(0,.2,0,.8,.22,.78,0x17374c);for(const s of [-1,1])for(const t of [-1,1]){part(.78*s,0,.5*t,1.2,.12,.19,0x27323a).rotation.y=-s*t*.57;part(1.26*s,.16,.8*t,.36,.3,.36,paint,new T.CylinderGeometry(.5,.5,1,8));part(1.26*s,.36,.8*t,1.18,.043,.10,0x253039)}
    }
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=100;const context=canvas.getContext('2d');
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
    const tag=new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,depthTest:true}));tag.position.y=mode===3?.83:mode===4?.72:mode===2?2.32:mode===1?1.45:1.05;tag.scale.set(mode>=3?2.5:4,mode>=3?.49:0.78,1);group.add(tag);
    function nameTag(newName){
      context.clearRect(0,0,512,100);context.fillStyle='rgba(10,32,45,.9)';context.fillRect(8,8,496,84);context.strokeStyle='#a7f4e8';context.lineWidth=4;context.strokeRect(8,8,496,84);context.fillStyle='white';context.font='bold 40px Arial';context.textAlign='center';context.textBaseline='middle';context.fillText(newName,256,50,470);texture.needsUpdate=true;
    }
    nameTag(name);return {root:group,mode,name,nameTag,target:null,pet};
  }
  function applyPlayers(players){
    const active=new Set();
    if(!Array.isArray(players))return;
    for(const p of players.slice(0,50)){
      const pose=virtualPose([p.x,p.y,p.z,p.yaw,0,0,p.mode]);const name=sanitizeAlias(p.alias);
      if(!pose||!name||typeof p.id!=='string'||p.id===session?.id||active.has(p.id))continue;
      active.add(p.id);let obj=remotes.get(p.id);
      if(obj&&obj.mode!==pose.mode){removeRemote(p.id);obj=null;}
      if(!obj){obj=makeRemote(p.id,pose.mode,name);obj.root.position.set(pose.x,pose.y,pose.z);obj.root.rotation.y=pose.yaw;remotes.set(p.id,obj);}
      if(obj.name!==name){obj.name=name;obj.nameTag(name);}
      obj.target=pose;
    }
    for(const id of remotes.keys())if(!active.has(id))removeRemote(id);
    count.textContent=(active.size+1)+' jogador(es) online · '+(active.size?'explore com eles!':'você está sozinho por enquanto');
  }
  function applyEvents(events){
    if(!Array.isArray(events))return;
    for(const e of events.slice(-30)){
      const message=chatPreset(e.message),name=sanitizeAlias(e.alias);
      if(!message||!name||typeof e.id!=='string'||seen.has(e.id))continue;
      seen.add(e.id);history.push(name+': '+message);
    }
    if(seen.size>300)seen=new Set([...seen].slice(-200));history=history.slice(-7);
    log.replaceChildren(...history.map(text=>{const d=document.createElement('div');d.textContent=text;return d}));
  }
  join.onclick=async()=>{
    if(!endpoint||joining||session)return;
    alias.value=sanitizeAlias(alias.value)||randomAlias();room.value=roomCode(room.value);if(room.value&&room.value.length!==6){report('Código de sala precisa ter 6 caracteres.');return}joining=true;join.disabled=true;alias.disabled=true;random.disabled=true;room.disabled=true;
    const current=++epoch;markOnline(true);locate(NaN,NaN,7,.14,0);report('Conectando…');
    try{
      const result=await request({action:'join',alias:alias.value,...(room.value?{room:room.value}:{})});
      if(current!==epoch){if(result.id&&result.token)request({action:'leave',id:result.id,token:result.token,room:result.room},true).catch(()=>{});return}
      if(typeof result.id!=='string'||typeof result.token!=='string'||roomCode(result.room)!==result.room||result.room.length!==6)throw new Error('offline');
      session={id:result.id,token:result.token,room:result.room,alias:sanitizeAlias(result.alias)||alias.value};
      const myself=result.players?.find(p=>p.id===session.id);if(myself){const pose=virtualPose([myself.x,myself.y,myself.z,myself.yaw,0,0,myself.mode]);if(pose)locate(pose.x,pose.z,pose.y,pose.yaw,pose.mode);}alias.value=session.alias;room.value=result.room;code.textContent='Sala privada: '+result.room;joining=false;join.hidden=true;join.disabled=false;alias.disabled=false;random.disabled=false;online.hidden=false;
      toggle.textContent='🟢 Online';report('Online · somente a posição do jogo é compartilhada');nextPoll=0;
      applyPlayers(result.players);applyEvents(result.events);
    }catch(error){if(current===epoch)finish(error.message==='alias_taken'?'Apelido já usado. Escolha outro.':error.message==='room_not_found'?'Sala não encontrada ou encerrada. Confira o código.':'Não foi possível conectar. O jogo continua offline.')}
  };
  copy.onclick=async()=>{if(!session)return;try{await navigator.clipboard.writeText(session.room);report('Código copiado. Compartilhe apenas com pessoas de confiança.')}catch{report('Código da sala: '+session.room)}copy.blur()};
  send.onclick=()=>{const msg=chatPreset(picker.value);if(session&&msg&&!queuedChat&&performance.now()>=chatReadyAt){queuedChat=msg;picker.value='';send.disabled=true;}send.blur()};
  async function poll(now,state){
    const payload=pollPayload(session,state,alias.value,queuedChat);
    if(!payload)return;const current=epoch;const sentChat=payload.chat;busy=true;nextPoll=now+2000;
    try{
      const result=await request(payload);if(current!==epoch)return;
      failures=0;report('Online · somente a posição do jogo é compartilhada');
      if(sentChat&&sentChat===queuedChat){queuedChat=null;chatReadyAt=now+3100;}session.alias=sanitizeAlias(result.alias)||payload.alias||session.alias;
      applyPlayers(result.players);applyEvents(result.events);
    }catch(error){
      if(current!==epoch)return;
      if(sentChat===queuedChat&&sentChat){queuedChat=null;chatReadyAt=now+3100;}
      if(error.message==='alias_taken'){alias.value=session.alias;report('Apelido já usado. Escolha outro.');nextPoll=now+2000;return;}
      failures++;
      if(error.message==='expired'||failures>=3){finish('Conexão encerrada. Entre novamente para jogar online.');return;}
      report('Conexão instável · reconectando…');nextPoll=now+2200;
    }finally{if(current===epoch)busy=false;}
  }
  if(!endpoint){join.disabled=true;report('Servidor online não configurado · jogue offline.');}
  return {isOnline:()=>joining||!!session,disconnect,remotePoses:()=>Array.from(remotes,([id,obj])=>({id,mode:obj.mode,x:obj.root.position.x,y:obj.root.position.y,z:obj.root.position.z,yaw:obj.root.rotation.y})),update(dt,now,state){
    if(session){send.disabled=!!queuedChat||now<chatReadyAt;if(!busy&&now>=nextPoll)poll(now,state);}
    const f=1-Math.exp(-Math.max(0,dt)*6);
    for(const obj of remotes.values()){if(!obj.target)continue;const p=obj.target,r=obj.root;const move=Math.hypot(p.x-r.position.x,p.z-r.position.z)*6,air=Math.abs(p.y-r.position.y)>.025;obj.pet?.animate(dt,now,move,air);r.position.x+=(p.x-r.position.x)*f;r.position.y+=(p.y-r.position.y)*f;r.position.z+=(p.z-r.position.z)*f;r.rotation.y+=Math.atan2(Math.sin(p.yaw-r.rotation.y),Math.cos(p.yaw-r.rotation.y))*f;}
  }};
}
if(typeof module!=='undefined'&&module.exports)module.exports={GIVEN_NAMES,FAMILY_NAMES,QUICK_CHAT,sanitizeAlias,randomAlias,virtualPose,pollPayload,chatPreset,apiEndpoint,roomCode};
else window.createEdealinaMultiplayer=createEdealinaMultiplayer;
})();
