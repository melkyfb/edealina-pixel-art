#!/usr/bin/env python3
"""Generate a standalone, offline, mobile-friendly benchmark HTML."""
from pathlib import Path
import base64, gzip, json
root = Path(__file__).resolve().parent
data = {k:(root/'out'/f'{k}-drone.wasm').read_bytes() for k in ('blood','rust')}
encoded={k:base64.b64encode(v).decode() for k,v in data.items()}
sizes={k:len(gzip.compress(v,compresslevel=9,mtime=0)) for k,v in data.items()}
html='''<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Edealina • Blood × Rust</title><style>
*{box-sizing:border-box}body{margin:0;background:#0d1b29;color:#eaf1f4;font:16px system-ui,sans-serif;line-height:1.5}main{max-width:700px;margin:auto;padding:24px 18px}h1{font-size:30px;margin:6px 0}h2{font-size:18px}p{color:#bdd0df}small{color:#92a8ba}button{border:0;background:#80dfc8;color:#10212d;font-weight:800;padding:14px 20px;border-radius:8px;cursor:pointer;font-size:16px}button:disabled{opacity:.6}table{border-collapse:collapse;width:100%;margin:14px 0}th,td{border-bottom:1px solid #395065;padding:10px 5px;text-align:right}th:first-child,td:first-child{text-align:left}.card{border:1px solid #344d61;border-radius:12px;background:#152735;padding:15px;margin-top:18px}.good{color:#80dfc8}.warn{color:#fcc97f}pre{white-space:pre-wrap;font-size:11px}a{color:#8fd5f1}
</style><main><small>PROVA DE CONCEITO • 31/12/2026</small><h1>Drone: Blood × Rust</h1>
<p>Mesmo cálculo de movimento, duas implementações WASM. Sem rede, sem coleta de dados. Execute no laptop ou celular para medir o seu próprio navegador.</p>
<button id="run">Executar benchmark</button> <span id="status" role="status">Pronto para testar.</span><div id="output" class="card" hidden></div>
<div class="card"><h2>Escopo</h2><p>12.008 passos comparados, incluindo limites do mapa, soltura e inversão vertical. Após aquecimento, 9 amostras alternadas de 192.000 chamadas por linguagem. O medidor inclui a passagem JavaScript → WASM, não as colisões, WebGL, HUD, energia ou FPS do jogo.</p><small>Blood 0.0.28 e Rust 1.101.0, otimizados para tamanho, sem imports do host. Resultados variam com CPU, navegador e carga do sistema.</small></div></main>
<script>'''+(root/'benchmark.js').read_text()+'''
const wasm=__DATA__,zipSizes=__SIZES__;
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const btn=document.querySelector('#run'),status=document.querySelector('#status'),out=document.querySelector('#output');
btn.onclick=()=>{btn.disabled=true;status.textContent='Executando…';out.hidden=true;setTimeout(()=>{
try{const r=compareDroneWasm(decode(wasm.blood),decode(wasm.rust)),pct=(r.bloodMs/r.rustMs-1)*100;
out.innerHTML='<h2 class="good">Paridade numérica aprovada</h2><p>'+r.frames.toLocaleString('pt-BR')+' passos • erro máximo '+r.maxError.toExponential(3)+'</p><table><thead><tr><th>Métrica</th><th>Blood</th><th>Rust</th></tr></thead><tbody><tr><td>Mediana (ms)</td><td>'+r.bloodMs.toFixed(2)+'</td><td>'+r.rustMs.toFixed(2)+'</td></tr><tr><td>WASM (bytes)</td><td>'+r.bloodBytes.toLocaleString('pt-BR')+'</td><td>'+r.rustBytes.toLocaleString('pt-BR')+'</td></tr><tr><td>gzip (bytes)</td><td>'+zipSizes.blood.toLocaleString('pt-BR')+'</td><td>'+zipSizes.rust.toLocaleString('pt-BR')+'</td></tr></tbody></table><p>Blood levou '+Math.abs(pct).toFixed(1)+'% '+(pct>0?'mais':'menos')+' tempo nesse teste.</p><details><summary>Amostras individuais</summary><pre>'+JSON.stringify(r.rawTimings,null,2)+'</pre></details>';out.hidden=false;status.textContent='Concluído.';
}catch(e){status.textContent='Falha: '+e.message;}finally{btn.disabled=false;}
},30)};
</script></html>'''
(root/'out'/'benchmark.html').write_text(html.replace('__DATA__',json.dumps(encoded)).replace('__SIZES__',json.dumps(sizes)),encoding='utf8')
