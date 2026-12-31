#!/usr/bin/env python3
"""Generate only the Android local game, from the checked-in self-contained web build.
Every source anchor must match exactly once; an upstream mismatch fails closed.
"""
import argparse, html, pathlib, re, shutil
ROOT=pathlib.Path(__file__).resolve().parents[1]
API='https://edealina-multiplayer.vercel.app'
CSP="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; connect-src "+API+"/api/multiplayer data: blob:; worker-src blob:; frame-src 'none'; base-uri 'none'; form-action 'none'"
def once(text,old,new):
    if text.count(old)!=1: raise ValueError("Expected exactly one anchor: "+repr(old[:100]))
    return text.replace(old,new,1)
def generate(root,out):
    read=lambda name:(root/name).read_text(encoding='utf-8')
    source=read('index.html')
    source=once(source,read('src/pwa-head.html'),'')
    source=once(source,read('src/pwa.js'),'')
    source=once(source,read('src/location.js'),read('android/family-location.js'))
    origweather=read('src/weather.js')
    weather=once(origweather,re.search(r'^const WEATHER_URL=.*;$',origweather,re.M)[0],"const WEATHER_URL='';")
    start=weather.index('    async function refresh(){')
    end=weather.index('    function update(dt,now){',start)
    weather=weather[:start]+'''    function refresh(){lastAttempt=Date.now();failed=true;clock=localClock();apply();ui();}
'''+weather[end:]
    weather=once(weather,'🌎 Clima automático','☀ Céu limpo (offline)')
    weather=once(weather,'Sem previsão ao vivo · céu limpo','Clima simulado · céu limpo')
    source=once(source,origweather,weather)
    original=read('src/multiplayer.js').replace('__MULTIPLAYER_API__',API)
    mp=original
    mp=once(mp,'function virtualPose(state){',"""// Show deterministic fictional labels, never remote user-supplied aliases.
function familyDisplayAlias(id){
 let hash=2166136261;
 for(const ch of String(id??''))hash=Math.imul(hash^ch.charCodeAt(0),16777619)>>>0;
 return GIVEN_NAMES[hash%GIVEN_NAMES.length]+' '+FAMILY_NAMES[(hash>>>16)%FAMILY_NAMES.length];
}
function virtualPose(state){""")
    mp=once(mp,'  alias.value=randomAlias();\n','  alias.value=randomAlias();alias.readOnly=true;\n')
    mp=once(mp,"Sala privada: somente quem tiver o código verá sua posição virtual e apelido. Não use seu nome real.","Sala por convite. O responsável precisa autorizar cada entrada. Só a posição virtual e mensagens prontas são compartilhadas.")
    mp=once(mp,"const name=sanitizeAlias(p.alias);","const name=familyDisplayAlias(p.id);")
    mp=once(mp,"name=sanitizeAlias(e.alias);","name=familyDisplayAlias(e.playerId||e.id);")
    mp=once(mp,"if(!endpoint)throw new Error('offline');","if(!endpoint||!window.FamilyControl?.isAllowed())throw new Error('offline');")
    mp=once(mp,"function finish(reason){","function finish(reason,preserveGate=false){")
    mp=once(mp,"    markOnline(false);toggle.textContent=","    if(!preserveGate)window.FamilyControl?.revoke();markOnline(false);toggle.textContent=")
    mp=once(mp,"const previous=session;finish('Você saiu do modo online.');","const previous=session;finish('Você saiu do modo online.',!!previous);join.disabled=true;")
    mp=once(mp,"if(previous)try{await request({action:'leave',id:previous.id,token:previous.token,room:previous.room},true)}catch{}","if(previous)try{await request({action:'leave',id:previous.id,token:previous.token,room:previous.room},true)}catch{}finally{window.FamilyControl?.revoke();join.disabled=!endpoint;}else{window.FamilyControl?.revoke();join.disabled=!endpoint;}")
    mp=once(mp,"if(!endpoint||joining||session)return;","if(!endpoint||joining||session||join.disabled)return;")
    mp=once(mp,"  join.onclick=async()=>{","""  window.addEventListener('familyaccess',e=>{if(e.detail===true)join.click();else report('Acesso online não autorizado. Você pode jogar offline.');});
  window.addEventListener('familylock',()=>{if(session||joining)finish('Modo online encerrado pelo responsável.');});
  join.onclick=async()=>{""")
    mp=once(mp,"room.value=roomCode(room.value);if(room.value&&room.value.length!==6){report('Código de sala precisa ter 6 caracteres.');return}joining=true;", """room.value=roomCode(room.value);if(room.value&&room.value.length!==6){report('Código de sala precisa ter 6 caracteres.');return}
    if(!window.FamilyControl?.isAllowed()){report('Peça ao responsável para autorizar esta sala.');window.FamilyControl?.requestAccess(room.value);return}
    joining=true;""")
    # Never use an arbitrary incoming alias, including for error paths.
    mp=once(mp,"session.alias=sanitizeAlias(result.alias)||payload.alias||session.alias;","session.alias=payload.alias||session.alias;")
    mp=once(mp,"alias:sanitizeAlias(result.alias)||alias.value","alias:alias.value")
    source=once(source,original,mp)
    # Block credential/permission endpoints, remote scripts and untrusted navigation.
    source=once(source,'<meta charset="utf-8">','<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+CSP+'">')
    source=once(source,'</body></html>',"""<script>
document.addEventListener('click',e=>{
 const target=e.target.closest?.('#credit,#building-credit');
 if(!target)return;
 e.preventDefault();window.location.href='./credits.html';
},true);
</script></body></html>""")
    out.mkdir(parents=True,exist_ok=True)
    (out/'index.html').write_text(source,encoding='utf-8',newline='\n')
    shutil.copy2(root/'THREE-LICENSE.txt',out/'THREE-LICENSE.txt')
    shutil.copy2(root/'LICENSE-CDLA-Permissive-2.0.txt',out/'LICENSE-CDLA-Permissive-2.0.txt')
    (out/'credits.html').write_text('''<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'"><style>body{background:#122534;color:#fff;padding:24px;font:16px/1.5 sans-serif}a{color:#83efcd}pre{white-space:pre-wrap}h1{font-size:24px}</style><title>Créditos</title></head><body><a href="./index.html">← Voltar ao jogo</a><h1>Edealina Pixel Art</h1><p>Dados do mapa © OpenStreetMap contributors, sob ODbL 1.0 (openstreetmap.org/copyright). Base derivada: github.com/melkyfb/edealina-pixel-art, mapa.json.</p><p>Contornos: Microsoft Global ML Building Footprints, CDLA Permissive 2.0. Representações artísticas, sem imagens de satélite; mapa virtual aproximado.</p><p>Modelos: Kenney e Quaternius, CC0. Three.js e GLTFLoader, MIT. Vozes sintetizadas eSpeak NG.</p><h2>Licenças</h2><pre>'''+html.escape(read('THREE-LICENSE.txt'))+'</pre><pre>'+html.escape(read('LICENSE-CDLA-Permissive-2.0.txt'))+'''</pre><p>Modo família: sem GPS, anúncios ou rastreamento de publicidade. O progresso e o PIN ficam no aparelho. Uma conexão à sala privada, autorizada pelo responsável, compartilha apelido fictício, posição virtual e mensagens prontas. O servidor recebe IP técnico para limitar acessos; não envie códigos de sala a desconhecidos.</p></body></html>''',encoding='utf-8')
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--out',type=pathlib.Path,required=True)
    generate(ROOT,parser.parse_args().out)
