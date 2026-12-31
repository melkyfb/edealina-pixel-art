# Edealina — experimento Blood/WASM
Isolado em `experiment/blood-wasm`, a partir de `4817910`. Não mesclar nem publicar em produção sem decisão explícita. O jogo original continua em Rust/Yew + Three.js e o backend em Node/Vercel.

## O que migrou
A cinemática do drone (aceleração, inércia, rotação, atualização da posição proposta, limites e parada/reversão vertical) reside em `blood/drone.blood`. O código Rust de referência foi extraído sem mudar as regras de `Flight::step` para `src/drone_motion.rs`; o mesmo núcleo é usado pelo jogo Rust e pelo benchmark. A implementação Blood expõe `drone_step(ptr, len, dt, turn, forward, side, vertical)` e modifica um buffer de 8 floats64.
A build experimental chama o WASM Blood de verdade via uma ponte Rust → JS → Blood. A resolução de colisão do mapa e os outros veículos continuam em Rust; render, HUD, GPS, clima e áudio continuam em JS. O modo online e instalação PWA não são conectados na versão experimental, para evitar impacto na produção. O HTML experimental não substitui `index.html`.

## Reproduzir no Linux
Blood 0.0.28 (de7e0ab5), Clang 21.1.8 local, Rust 1.101.0, wasm32-unknown-unknown e wasm-ld 23.1.8 (distribuído com Rust). Se necessário, indique `BLOOD_CC` e `BLOOD_WASM_LD` para os caminhos locais. O script usa banco de compilação isolado em out/.
```sh
bash experiments/blood-wasm/build.sh
python3 build.py --experimental-blood experiments/blood-wasm/out/blood-drone.wasm --output experiments/blood-wasm/out/game-blood.html
cd experiments/blood-wasm/out
python3 -m http.server 8128 --bind 127.0.0.1
```
Abra no navegador `http://127.0.0.1:8128/benchmark.html` ou `http://127.0.0.1:8128/game-blood.html`. Fora do servidor, o benchmark HTML é autônomo e não precisa de rede. O arquivo do jogo é autônomo para o modo solo, mas o clima atual usa Open-Meteo, como no jogo original.

## Resultados (31/12/2026, HP OmniBook Intel Core Ultra 7 258V)
Ambos binários WASM freestanding, sem imports, interface igual, otimizados para tamanho; 12.008 quadros comparados incluindo limites e reversão; erro absoluto máximo 3,091e-13. O benchmark mede a chamada JS→WASM e cinemática, sem colisões, render ou áudio; aquecimento e alternância de ordem, 9 amostras de 192.000 chamadas, mediana. gzip em ambos pelo mesmo compressor Python 9 no HTML.

| Métrica | Blood | Rust |
|---|---:|---:|
| WASM bytes | 7.274 | 23.540 |
| gzip bytes (Python 9) | 4.797 | 9.635 |
| Navegador desktop, mediana | 13,30 ms | 10,60 ms |
| Node 26.15.1, segunda medição | 15,15 ms | 12,56 ms |

Blood: ~69% menor bruto, ~50% menor comprimido; ~25,5% mais tempo no navegador neste teste. As duas execuções do Node também favoreceram Rust. A diferença absoluta por passo é pequena, não implica impacto semelhante no FPS do jogo. Não há medição física em Android/iPhone, nem comparação de renderização, bateria ou colisões. O HTML de benchmark permite rodar diretamente em outro navegador.

Validações: 3 testes Blood, check + lint; 20 testes Rust, 38 JS, 10 backend na branch; paridade e módulos sem imports; demo navegável (subida 28 → 52 m, altitude estável ao soltar, avanço/giro, contador de passos Blood aumentou, troca para carro Rust sem erro). Layout de benchmark verificado em viewport móvel; não equivale a hardware móvel. Sem regressão publicada em main.

## Decisão
O Blood é viável para kernels numéricos; a redução do módulo é interessante, mas a vantagem de tamanho isolado não justifica uma reescrita completa. Rust foi mais rápido neste cenário e Blood continua pré-alfa. Manter produção e, se necessário, comparar em celular físico antes da próxima migração.
