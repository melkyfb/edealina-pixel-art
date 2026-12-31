# Edealina — Blood-first, fase 5

Blood 0.0.28 é a implementação principal das regras determinísticas aqui documentadas. O compilador é pré-alfa; preserve os testes e o fallback enquanto a integração amadurece. O mesmo módulo freestanding WASM, sem imports, é embarcado pelo build no PWA e no backend Node. A versão da aplicação continua compatível com a existente, sem mudança no armazenamento local, protocolo multiplayer, Cloudflare ou Redis.

| Arquivo | Responsabilidade |
|---|---|
| drone.blood | Cinemática do drone, limites e parada vertical |
| rules.blood | Cinemática terrestre dos quatro modos, salto, gato, clima, período, grupos de comandos, projeção GPS, câmera e campo de visão do trânsito |
| geometry.blood | Teste poligonal exterior/furos, distância à parede e tangente de contato |
| world.blood | Projeção rodoviária, altura de telhados, colisões estáticas/dinâmicas e sweep terrestre/aéreo |
| session.blood | Spawn virtual, normalização da pose, expiração e cooldown com referência Node |
| city.blood | Grafo dirigido, spawn determinístico, tráfego, pedestres, buzinas, saudações e órbitas ambientais |
| flight.blood | Máquina de estado Flight: movimento, troca de personagem, destino, restauração, salto e recuperação de colisões |
| root.blood | Exportações ABI da aplicação |
| rules_tests.blood / drone_tests.blood | Testes Blood |
| verify.cjs | Paridade numérica da ABI real em milhares de casos e fallback |

## Desenvolvimento com IA

Peça ao agente para editar primeiro a regra em `blood/` e seu teste; não modifique arquivos gerados `index.html`, `sw.js` ou `server/lib/blood-kernel.mjs`. A interface de WASM usa arrays f64 e escala/unidades existentes; não introduza dados privados no módulo ou rede. O host Rust/JS mantém referência equivalente como fallback. Qualquer mudança intencional de comportamento deve atualizar a referência e testar a mesma entrada nos dois motores.

```sh
# Dev rápido
cd blood
blood test
blood check
blood lint
cd ..
# Build de produção, paridade e regressões de todas as camadas
bash blood/build.sh --bindgen /caminho/wasm-bindgen
```

`python3 build.py` compila o Blood por padrão. Use `--rust-only --output /tmp/edealina-reference.html` para referência sem alterar o HTML público; este modo não regenera o kernel Node. Ambiente testado: Blood 0.0.28, Clang 21.1.8, Rust 1.101.0, wasm-ld do Rust 23.1.8, Node 26.15.1; para outras versões, repetir todas as verificações. Use caminhos `BLOOD_CC` e `BLOOD_WASM_LD` se necessário.

## Limites de migração

Esta é a quinta etapa da migração, **não uma reescrita 100% Blood**. Foi testada a preservação do comportamento, incluindo a HUD móvel (viewport emulado). Three.js, WebGL/shaders, animações/modelos, DOM/Yew, PWA/service worker, APIs browser, persistência, validação de espaço livre dos animais, materialização de modelos e efeitos, rede e orquestração de sessão ainda permanecem nos hosts existentes. O backend usa as regras de posição virtual, spawn, normalização, expiração e cooldown Blood com referência e validação de segurança Node mantidas. Hash/HMAC, aleatoriedade segura, CAS, isolamento/sessões, limites, CORS e filtragem de apelidos permanecem inalterados. Não substitua por criptografia Blood não auditada.

O motor de colisões e projeção rodoviária agora usa buffers de mundo estático/dinâmico, com 7.200 consultas determinísticas do mapa real verificadas contra o Rust. A máquina de estado Flight agora é Blood-first; Rust preserva a referência e fallback atômico. O grafo e os atores terrestres da cidade agora são Blood-first, com 1.600 frames de paridade (74 NPCs no mapa real) e 4.000 órbitas de animais/pássaros. O domínio numérico da sessão também foi portado. Permanecem a orquestração dos protocolos, UI/renderização, validação de strings, credenciais, CAS e I/O nos adaptadores do navegador/Node e Three.js. Não substituir criptografia auditada; melhorias de componentes de UI e regras restantes devem ser portadas individualmente e verificadas. A substituição do renderer exige outro projeto de engine, não um ganho automático da linguagem. A regressão tem precedência sobre percentual de código migrado.
