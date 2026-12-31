/* Edealina GPS and local resume: coordinates never leave this module's browser.
   The public city map uses the same approximate origin and scale as mapa.json. */
const EDEALINA_ORIGIN = Object.freeze({lat:-17.42315,lon:-49.66484});
const EDEALINA_UNITS_PER_DEG = 111320 / 4;
const EDEALINA_LONG_UNITS = EDEALINA_UNITS_PER_DEG*Math.cos(EDEALINA_ORIGIN.lat*Math.PI/180);
const EDEALINA_PROGRESS_KEY='edealina.game-progress.v1';
function toGamePosition(latitude,longitude) {
    if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180) return null;
    const rule=typeof window!=="undefined"?window.edealinaBlood?.project(latitude,longitude):null;
    if(rule!=null)return rule.valid?{x:rule.x||0,z:rule.z||0}:null;
    const x=(longitude-EDEALINA_ORIGIN.lon)*EDEALINA_LONG_UNITS;
    const z=(EDEALINA_ORIGIN.lat-latitude)*EDEALINA_UNITS_PER_DEG;
    // The map represents the urban area, not the full municipality.
    if(Math.abs(x)>254+1e-6||Math.abs(z)>222+1e-6) return null;
    return {x:Math.max(-254,Math.min(254,x))||0,z:Math.max(-222,Math.min(222,z))||0};
}
function locationDecision(coords) {
    const p=toGamePosition(coords?.latitude,coords?.longitude);
    if(!p) return {position:null,reason:'outside'};
    if(!Number.isFinite(coords.accuracy)||coords.accuracy<0||coords.accuracy>350) return {position:null,reason:'inaccurate'};
    return {position:p,reason:'local'};
}
function progressFromState(state) {
    if(!state||state.length<7) return null;
    const [x,y,z,yaw,,,,]=state, mode=state[6];
    if(![x,y,z,yaw].every(Number.isFinite)||Math.abs(x)>254||Math.abs(z)>222||y<0||y>125||!Number.isInteger(mode)||mode<0||mode>4) return null;
    return {v:1,latitude:EDEALINA_ORIGIN.lat-z/EDEALINA_UNITS_PER_DEG,longitude:EDEALINA_ORIGIN.lon+x/EDEALINA_LONG_UNITS,y,yaw,mode};
}
function parseProgress(text) {
    let s;
    try{s=JSON.parse(text)}catch{return null}
    if(!s||s.v!==1||!Number.isFinite(s.y)||s.y<0||s.y>125||!Number.isFinite(s.yaw)||!Number.isInteger(s.mode)||s.mode<0||s.mode>4) return null;
    const p=toGamePosition(s.latitude,s.longitude);
    return p ? {...p,y:s.y,yaw:s.yaw,mode:s.mode} : null;
}
function installEdealinaLocation(locate) {
    let latest=null,lastSave=-Infinity,lastEncoded='',pending=false,restored=false,autoLookupCancelled=false;
    let online=false,gpsEpoch=0,soloSnapshot=null;
    const wrap=document.createElement('div'); wrap.id='gps-controls';
    const button=document.createElement('button'); button.type='button';button.id='gps-locate';button.textContent='📍 Minha localização';
    const soloTitle='GPS opcional: usado somente para posicionar você no mapa. O ponto do jogo é salvo neste navegador.';
    button.title=soloTitle;
    const status=document.createElement('div');status.id='gps-status';status.setAttribute('role','status');
    wrap.append(button,status);document.body.append(wrap);
    const style=document.createElement('style');
    style.textContent=`
#gps-controls{position:fixed;top:184px;left:24px;z-index:3;max-width:180px;display:flex;flex-direction:column;align-items:flex-start;gap:4px;pointer-events:none}
#gps-locate{pointer-events:auto;background:#122534ed;color:white;border:1px solid #ffffff55;border-radius:10px;padding:8px 11px;font-size:11px;box-shadow:0 4px 12px #10243555}
#gps-locate:hover{background:#20445a}#gps-locate:disabled{opacity:.65;cursor:wait}
#gps-status{font-size:10px;line-height:1.25;text-shadow:0 1px 3px #09151e;background:#122534d9;border-radius:8px;padding:5px 7px;color:#fff}
#gps-status:empty{display:none}
@media(pointer:coarse),(max-width:990px){#gps-controls{top:132px;left:10px;max-width:145px}#gps-locate{font-size:10px;padding:7px 9px}#gps-status{font-size:9px}}
@media(max-height:520px){#gps-controls{left:118px;top:139px}}
`;document.head.append(style);
    function report(message){status.textContent=message}
    function fallback(message) {locate(NaN,NaN,7,.14,0);report(message)}
    function readSaved() {
        try{return parseProgress(localStorage.getItem(EDEALINA_PROGRESS_KEY))}catch{return null}
    }
    function save(now,force=false){
        if(online||!latest||(!force&&now-lastSave<2200))return;
        lastSave=now;
        const s=progressFromState(latest);if(!s)return;
        try{const encoded=JSON.stringify(s);if(encoded!==lastEncoded){localStorage.setItem(EDEALINA_PROGRESS_KEY,encoded);lastEncoded=encoded}}catch{/* Safari private mode etc. */}
    }
    function requestLocation(automatic=false) {
        // Online sessions never request GPS, even if a caller triggers the button.
        if(online||pending)return;
        if(!navigator.geolocation){fallback('GPS indisponível · Praça central');return}
        const generation=++gpsEpoch;
        pending=true;button.disabled=true;report('Buscando localização…');
        const finish=()=>{
            // A browser permission prompt or GPS result can outlive the room.
            // Never let stale callbacks unlock the button or change the game pose.
            if(online||generation!==gpsEpoch)return false;
            pending=false;button.disabled=false;return true
        };
        try{navigator.geolocation.getCurrentPosition(position=>{
            if(!finish())return;
            if(automatic&&autoLookupCancelled){report('Use Minha localização para voltar ao GPS.');return}
            const d=locationDecision(position.coords);
            if(d.position){locate(d.position.x,d.position.z,9,.14,0);report('GPS aproximado · Edealina')}
            else fallback(d.reason==='inaccurate'?'GPS impreciso · Praça central':'Fora do mapa · Praça central');
        },error=>{
            if(!finish())return;
            if(automatic&&autoLookupCancelled){report('');return}
            fallback(error.code===1?'GPS não autorizado · Praça central':'GPS indisponível · Praça central');
        },{enableHighAccuracy:true,timeout:10000,maximumAge:15000})}
        catch {if(finish())fallback('GPS indisponível · Praça central')}
    }
    function setOnline(flag){
        flag=!!flag;
        if(flag===online)return;
        // Save the last SOLO frame before the multiplayer caller resets to the plaza.
        if(flag){
            const snapshot=progressFromState(latest);
            soloSnapshot=(snapshot&&parseProgress(JSON.stringify(snapshot)))||readSaved();
            save(performance.now(),true);
        }
        online=flag;
        ++gpsEpoch;
        pending=false;
        autoLookupCancelled=true;
        latest=null;
        button.disabled=online;
        if(online){
            button.textContent='📍 GPS desativado online';
            button.title='Sua localização real não é usada no modo online.';
            report('');
        }else{
            button.textContent='📍 Minha localização';
            button.title=soloTitle;
            lastSave=-Infinity;
            // On both failed join and normal exit, never keep the shared virtual pose
            // as the next solo state. Return to the original solo snapshot or plaza.
            const prior=soloSnapshot;
            soloSnapshot=null;
            if(prior){
                locate(prior.x,prior.z,prior.y,prior.yaw,prior.mode);
                report('Partida solo retomada');
            }else{
                fallback('Modo solo · Praça central');
            }
        }
    }
    button.addEventListener('click',()=>{button.blur();requestLocation(false)});
    const previous=readSaved();
    if(previous){
        locate(previous.x,previous.z,previous.y,previous.yaw,previous.mode);
        restored=true;report('Partida retomada');
        try{lastEncoded=localStorage.getItem(EDEALINA_PROGRESS_KEY)||''}catch{}
    } else if(navigator.permissions&&navigator.permissions.query) {
        // A prompt is never triggered automatically; only an existing grant is reused.
        const permissionEpoch=gpsEpoch;
        navigator.permissions.query({name:'geolocation'}).then(result=>{
            if(result.state==='granted'&&!online&&permissionEpoch===gpsEpoch&&!autoLookupCancelled&&!restored)requestLocation(true);
        }).catch(()=>{});
        // A delayed auto-location must not teleport someone who already began playing.
        const cancelAuto=()=>{autoLookupCancelled=true};
        window.addEventListener('keydown',cancelAuto,{once:true});
        document.getElementById('view')?.addEventListener('pointerdown',cancelAuto,{once:true});
        document.getElementById('dest')?.addEventListener('change',cancelAuto,{once:true});
    }
    window.addEventListener('pagehide',()=>save(performance.now(),true));
    document.addEventListener('visibilitychange',()=>{if(document.hidden)save(performance.now(),true)});
    return {setOnline,update(state,now){if(!online){latest=Array.from(state);save(now)}}};
}
if(typeof module!=='undefined'&&module.exports) module.exports={toGamePosition,locationDecision,progressFromState,parseProgress,installEdealinaLocation};
