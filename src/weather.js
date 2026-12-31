/* Edealina weather: manual playground + current model conditions at the fixed city.
 * Source: Open-Meteo (https://open-meteo.com/), non-commercial forecast API.
 * No device location, account, credential or external music/sound is used. */
(function(){
"use strict";
const WEATHER_URL="https://api.open-meteo.com/v1/forecast?latitude=-17.42315&longitude=-49.66484&current=temperature_2m,weather_code,wind_speed_10m,wind_direction_10m,cloud_cover&daily=sunrise,sunset&timezone=America%2FSao_Paulo&forecast_days=1";
const labels={sunny:"☀ Ensolarado",cloud:"☁ Nublado",rain:"🌧 Chuva",fog:"🌫 Neblina",snow:"❄ Neve",wind:"💨 Ventando",dust:"🟤 Empoeirado"};
const periods=["Dia","Pôr do sol","Noite","Amanhecer"];
const WEATHER_PREF_KEY="edealina-weather-v1";
function readWeatherPreferences(storage){
    const defaults={timeMode:"auto",weatherMode:"auto"};
    try{
        const saved=JSON.parse(storage?.getItem(WEATHER_PREF_KEY)||"null");
        if(saved?.version!==1)return defaults;
        return {
            timeMode:["auto","0","1","2","3"].includes(saved.timeMode)?saved.timeMode:"auto",
            weatherMode:saved.weatherMode==="auto"||Object.hasOwn(labels,saved.weatherMode)?saved.weatherMode:"auto"
        };
    }catch(_){return defaults;}
}

function classifyWeather(code,wind){
    const rule=typeof window!=="undefined"?window.edealinaBlood?.weather(code,wind):null;
    if(rule!=null)return ["sunny","cloud","rain","fog","snow","wind","dust"][rule];

    if([45,48].includes(code))return "fog";
    if([71,73,75,77,85,86].includes(code))return "snow";
    if((code>=51&&code<=67)||(code>=80&&code<=82)||(code>=95&&code<=99))return "rain";
    if(wind>=28)return "wind";
    if([1,2,3].includes(code))return "cloud";
    return "sunny";
}
function auroraIntensity(time,weather){return time===2&&weather==="snow"?1:0;}
function classifyTime(minutes,rise=360,set=1080){
    const rule=typeof window!=="undefined"?window.edealinaBlood?.period(minutes,rise,set):null;
    if(rule!=null)return rule;

    if(minutes>=rise-35&&minutes<rise+35)return 3;
    if(minutes>=set-45&&minutes<set+35)return 1;
    if(minutes>=rise+35&&minutes<set-45)return 0;
    return 2;
}
function localClock(date=new Date()){
    const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(date);
    const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));
    return {date:p.year+"-"+p.month+"-"+p.day,minutes:Number(p.hour)*60+Number(p.minute),text:p.hour+":"+p.minute};
}
function sunMinutes(s,fallback){
    const m=typeof s==="string"&&s.match(/T(\d\d):(\d\d)/);
    return m?Number(m[1])*60+Number(m[2]):fallback;
}
function createEdealinaWeather({T,scene,cam,renderer,setLight,sky,sun,ambient}){
    let storage;try{storage=window.localStorage;}catch(_){}
    let {timeMode,weatherMode}=readWeatherPreferences(storage);
    const savePreferences=()=>{try{storage?.setItem(WEATHER_PREF_KEY,JSON.stringify({version:1,timeMode,weatherMode}));}catch(_){}};
    let actual=null,lastAttempt=0,failed=false;
    let activeTime=-1,activeWeather="",lastClock="",lastStatus="",nextUi=0,clock=localClock();
    const root=document.createElement("div");root.id="edealina-weather";
    root.innerHTML='<div class="weather-clock"><span class="weather-time-label"></span><button type="button" data-time="auto" aria-label="Horário automático">Auto</button><button type="button" data-time="3" aria-label="Amanhecer">🌅</button></div><select aria-label="Clima de Edealina"><option value="auto">🌎 Clima automático</option>'+Object.entries(labels).map(([id,label])=>'<option value="'+id+'">'+label+'</option>').join("")+'</select><div class="weather-source" role="status"></div>';
    document.body.append(root);
    const style=document.createElement("style");
    style.textContent='#edealina-weather{position:fixed;z-index:4;right:24px;top:84px;width:235px;border:1px solid #ffffff45;border-radius:14px;background:#122534ed;color:#fff;padding:7px 9px;font:600 11px Arial;box-shadow:0 5px 18px #10243533}#edealina-weather .weather-clock{display:flex;align-items:center;gap:5px;white-space:nowrap}#edealina-weather .weather-time-label{flex:1;overflow:hidden;text-overflow:ellipsis;color:#ffdeae}#edealina-weather button{padding:5px 8px;font-size:11px;border-radius:7px;border:1px solid #ffffff24}#edealina-weather button.on{background:#ffce76;color:#182938}#edealina-weather select{width:100%;background:#253b49;color:#fff;font:600 12px Arial;border-radius:7px;border:1px solid #ffffff35;padding:6px;margin:6px 0 4px;cursor:pointer}#edealina-weather .weather-source{font-size:10px;color:#bfd3d6;line-height:1.25;min-height:12px;text-align:center}@media(pointer:coarse),(max-width:990px){#edealina-weather{top:57px;right:10px;width:150px;padding:5px;font-size:10px}#edealina-weather button{padding:3px 4px;font-size:10px}#edealina-weather select{padding:3px 4px;font-size:10px;margin:4px 0 2px}#edealina-weather .weather-source{font-size:9px}}';
    document.head.append(style);
    const picker=root.querySelector("select"),source=root.querySelector(".weather-source"),timeLabel=root.querySelector(".weather-time-label");
    picker.value=weatherMode;
    const autoBtn=root.querySelector('[data-time="auto"]'),dawnBtn=root.querySelector('[data-time="3"]');
    let localSky=null,localFog=null,sunStrength=1,ambientStrength=1;
    // One weather volume follows the camera, and GPU objects remain allocated on switches.
    const count=410,volume=30,height=23;
    const drops=new Float32Array(count*3),velocity=new Float32Array(count),lines=new Float32Array(count*6);
    for(let i=0;i<count;i++){drops[i*3]=(Math.random()-.5)*volume;drops[i*3+1]=(Math.random()-.45)*height;drops[i*3+2]=(Math.random()-.5)*volume;velocity[i]=.65+Math.random()*.7;}
    const lg=new T.BufferGeometry();lg.setAttribute("position",new T.BufferAttribute(lines,3).setUsage(T.DynamicDrawUsage));
    const lm=new T.LineBasicMaterial({color:0xb5e1ff,transparent:true,opacity:.58,depthWrite:false,fog:false});
    const streaks=new T.LineSegments(lg,lm);streaks.frustumCulled=false;streaks.visible=false;scene.add(streaks);
    const pg=new T.BufferGeometry();pg.setAttribute("position",new T.BufferAttribute(drops,3).setUsage(T.DynamicDrawUsage));
    const pm=new T.PointsMaterial({color:0xf8fbff,size:4.2,sizeAttenuation:false,transparent:true,opacity:.9,depthWrite:false,fog:false});
    const specks=new T.Points(pg,pm);specks.frustumCulled=false;specks.visible=false;scene.add(specks);
    const snowMat=new T.MeshBasicMaterial({color:0xf0f6fe,transparent:true,opacity:.78,depthWrite:false});
    const snowyGround=new T.Mesh(new T.PlaneGeometry(1395,1395),snowMat);
    snowyGround.rotation.x=-Math.PI/2;snowyGround.position.y=-.043;snowyGround.visible=false;scene.add(snowyGround);
    const tint={sunny:null,cloud:{fog:0xc4c9cb,sky:0x8a9ea9,density:.007,light:.78,blend:.65},rain:{fog:0x8299ac,sky:0x495b70,density:.018,light:.55,blend:.8},fog:{fog:0xc9d3d4,sky:0xb6c4c7,density:.042,light:.76,blend:.85},snow:{fog:0xdbeaf3,sky:0xa5c9dd,density:.016,light:.8,blend:.75},wind:{fog:0xbdd2ce,sky:0x91bdc9,density:.008,light:.95,blend:.25},dust:{fog:0xc59666,sky:0xbc8c5a,density:.027,light:.7,blend:.85}};
    function apply(){
        const sunrise=sunMinutes(actual?.daily?.sunrise?.[0],360),sunset=sunMinutes(actual?.daily?.sunset?.[0],1080);
        const nextTime=timeMode==="auto"?classifyTime(clock.minutes,sunrise,sunset):Number(timeMode);
        const nextWeather=weatherMode==="auto"?(actual?classifyWeather(actual.current.weather_code,actual.current.wind_speed_10m):"sunny"):weatherMode;
        if(nextTime===activeTime&&nextWeather===activeWeather)return;
        activeTime=nextTime;activeWeather=nextWeather;setLight(nextTime);
        sky.material.uniforms.aurora.value=auroraIntensity(nextTime,nextWeather);
        localFog=scene.fog?.color?.clone();localSky=sky?.material?.uniforms?.topC?.value?.clone();
        sunStrength=sun?.intensity??1;ambientStrength=ambient?.intensity??1;
        const w=tint[nextWeather];
        if(scene.fog){
            scene.fog.density=w?.density??.005;
            if(w&&localFog)scene.fog.color.copy(localFog).lerp(new T.Color(w.fog),w.blend*(nextTime===2?.7:1));
        }
        if(w&&localSky)sky.material.uniforms.topC.value.copy(localSky).lerp(new T.Color(w.sky),w.blend*(nextTime===2?.5:1));
        if(sun)sun.intensity=sunStrength*(w?.light??1);
        if(ambient)ambient.intensity=ambientStrength*(w?Math.max(.65,w.light):1);
        renderer.shadowMap.needsUpdate=true;
        streaks.visible=nextWeather==="rain"||nextWeather==="wind";
        specks.visible=nextWeather==="snow"||nextWeather==="dust";
        snowyGround.visible=nextWeather==="snow";
        lm.color.set(nextWeather==="wind"?0xe6edd8:0xc7e7ff);lm.opacity=nextWeather==="wind"?.32:.7;
        pm.color.set(nextWeather==="dust"?0xe2b47f:0xffffff);pm.size=nextWeather==="dust"?2.2:4.2;
        pm.opacity=nextWeather==="dust"?.48:.9;
    }
    function ui(){
        const sourceText=weatherMode==="auto"?(actual?(failed?"Último clima · ":"Open-Meteo · ")+Math.round(actual.current.temperature_2m)+"°C · "+labels[activeWeather]:(failed?"Sem previsão ao vivo · céu limpo":"Consultando clima local…")):"Clima simulado · "+labels[activeWeather];
        const condition=activeWeather==="sunny"&&activeTime===2?"Céu limpo":labels[activeWeather];
        const live=weatherMode==="auto"&&actual&&!failed;
        const status=live?"Open-Meteo · "+Math.round(actual.current.temperature_2m)+"°C · "+condition+" · "+Math.round(actual.current.wind_speed_10m)+" km/h":sourceText;
        if(status!==lastStatus){
            lastStatus=status;
            if(live){
                const anchor=document.createElement("a");anchor.href="https://open-meteo.com/";anchor.target="_blank";
                anchor.rel="noopener noreferrer";anchor.textContent="Open-Meteo";anchor.style.color="inherit";
                source.replaceChildren(anchor,document.createTextNode(status.slice("Open-Meteo".length)));
            }else source.textContent=status;
        }
        const displayedClock=clock.text+" · "+periods[activeTime];
        if(displayedClock!==lastClock){timeLabel.textContent=displayedClock;lastClock=displayedClock;}
        autoBtn.classList.toggle("on",timeMode==="auto");
        dawnBtn.classList.toggle("on",timeMode==="3");
        autoBtn.setAttribute("aria-pressed",String(timeMode==="auto"));dawnBtn.setAttribute("aria-pressed",String(timeMode==="3"));
        // Keep the existing three native buttons consistent with auto and dawn.
        for(const [i,btn] of [...document.querySelectorAll("nav button")].entries()){
            if(i<3)btn.classList.toggle("on",timeMode===String(i));
        }
    }
    function setManualTime(index){
        if(index==="auto")timeMode="auto";
        else if(Number.isInteger(Number(index))&&Number(index)>=0&&Number(index)<=3)timeMode=String(index);
        else return;
        savePreferences();clock=localClock();apply();ui();
    }
    autoBtn.addEventListener("click",()=>{setManualTime("auto");autoBtn.blur();});
    dawnBtn.addEventListener("click",()=>{setManualTime(3);dawnBtn.blur();});
    picker.addEventListener("change",()=>{weatherMode=picker.value;savePreferences();apply();ui();picker.blur();});
    async function refresh(){
        lastAttempt=Date.now();failed=false;
        const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
        try{
            const res=await fetch(WEATHER_URL,{signal:controller.signal,credentials:"omit",cache:"no-store"});
            if(!res.ok)throw new Error("weather HTTP "+res.status);
            const data=await res.json();const c=data.current;
            if(!c||!Number.isFinite(c.temperature_2m)||!Number.isFinite(c.weather_code)||!Number.isFinite(c.wind_speed_10m))throw new Error("weather data incomplete");
            actual=data;
        }catch(_){failed=true;}finally{clearTimeout(timer);clock=localClock();apply();ui();}
    }
    function update(dt,now){
        sky.material.uniforms.skyTime.value=now*.001;
        if(now>=nextUi){
            nextUi=now+1000;clock=localClock();apply();ui();
            // One light request per ten minutes, with retry and no automatic position access.
            if(Date.now()-lastAttempt>600000)refresh();
        }
        if(!streaks.visible&&!specks.visible)return;
        const w=activeWeather;
        const direction=weatherMode==="auto"?(actual?.current?.wind_direction_10m??75):75;
        const strength=weatherMode==="auto"?(actual?.current?.wind_speed_10m??12):30;
        // Meteorological direction indicates where the wind comes from.
        const windX=-Math.sin(direction*Math.PI/180),windZ=Math.cos(direction*Math.PI/180);
        const drift=w==="rain"?Math.max(.6,strength*.06):w==="wind"?6:w==="dust"?2.8:.65;
        const fall=w==="rain"?17:w==="snow"?1.35:w==="dust"?.12:0;
        const wrap=(n,extent)=>n>extent/2?n-extent:n< -extent/2?n+extent:n;
        for(let i=0;i<count;i++){
            const k=i*3,v=velocity[i];drops[k]=wrap(drops[k]+dt*windX*drift*v,volume);
            drops[k+2]=wrap(drops[k+2]+dt*windZ*drift*v,volume);
            drops[k+1]=wrap(drops[k+1]-dt*fall*v+Math.sin(now*.001+i)*dt*(w==="dust"?.4:0),height);
            if(streaks.visible){let j=i*6;lines[j]=drops[k];lines[j+1]=drops[k+1];lines[j+2]=drops[k+2];const scale=w==="rain"?.035:.17;lines[j+3]=drops[k]-windX*drift*scale;lines[j+4]=drops[k+1]+fall*scale;lines[j+5]=drops[k+2]-windZ*drift*scale;}
        }
        const surface=Math.max(2,cam.position.y);
        streaks.position.set(cam.position.x,surface,cam.position.z);specks.position.copy(streaks.position);
        if(streaks.visible)lg.attributes.position.needsUpdate=true;
        if(specks.visible)pg.attributes.position.needsUpdate=true;
    }
    apply();ui();refresh();
    return {update,setManualTime};
}
if(typeof module!=="undefined"&&module.exports)module.exports={classifyWeather,classifyTime,auroraIntensity,localClock,readWeatherPreferences,WEATHER_URL};
if(typeof window!=="undefined")window.createEdealinaWeather=createEdealinaWeather;
})();
