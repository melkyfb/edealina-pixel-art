# Edealina em Pixel Art

Explore o centro de Edealina, Goiás, com um drone em terceira pessoa. Abra `index.html` em um navegador com WebGL. O site funciona offline.

![Vista da praça](Edealina.jpg)

## Controles

- WASD movimenta o drone. Q e E giram. As setas para cima e para baixo controlam a altitude. R retorna à praça.
- Em telas sensíveis ao toque, use os dois conjuntos de botões.
- Escolha um destino no canto superior esquerdo. A etiqueta inferior indica a via mais próxima com nome conhecido.
- Alterne entre dia, pôr do sol e noite e ajuste o efeito pixel art.

## Desenvolvimento

A interface usa Yew em Rust. O WebAssembly controla o voo, a inércia, o teclado, o toque e os destinos. Three.js desenha a cidade e o minimapa. O HTML inclui o módulo compilado e todos os dados necessários.

Para recompilar, use Rust estável e PowerShell 7 na raiz do projeto.

```powershell
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.105 --locked
./build.ps1
```

O script aceita `-Bindgen` com o caminho do executável. Edite `src/main.rs` para a interface, `src/flight.rs` para o voo, `src/style.css` para o estilo e `src/scene.js` para a cena. Use `cargo test` para testar a física. O HTML gerado é substituído em cada compilação.

A [versão anterior em Blood](https://github.com/melkyfb/edealina-pixel-art/tree/dbe2250b20f202454772a06617e8df001d3ed318) permanece no histórico.

Os sete GLBs são cópias independentes dos modelos para edição externa. Alterações nos GLBs não atualizam o HTML automaticamente.

## Cartografia e créditos

Dados viários © [colaboradores do OpenStreetMap](https://www.openstreetmap.org/copyright), sob [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). A base derivada mapa.json é disponibilizada sob a mesma licença. [Ver região](https://www.openstreetmap.org/#map=16/-17.42315/-49.66484).

Cada segmento em roads contém x inicial, z inicial, x final, z final, nome e classe. A origem aproximada é -17.42315, -49.66484. X aponta para leste e Z para sul. Cada unidade representa cerca de 4 m. Os lotes em homes são procedurais. O modelo cobre parte da área urbana. Edificações, vegetação, relevo, cores e monumentos são interpretações artísticas. A praça foi conferida visualmente com Esri World Imagery. O projeto não distribui imagens de satélite.

Three.js sob licença MIT, incluída em THREE-LICENSE.txt.

## Pontos de referência

- A [Diocese de Itumbiara](https://diocesedeitumbiara.com.br/nossa-senhora-da-conceicao-aparecida-edealina/) situa a matriz na Avenida 21, quadra 46. A praça fica entre a fachada representada e a via.
- O [Pit Dog do Zezé](https://www.solutudo.com.br/empresas/go/edealina/lanches-lanchonetes/pit-dog-do-zeze-22513015) foi posicionado aproximadamente junto à Rua 21. O letreiro é desenhado pelo navegador.
- O coreto fica na praça da igreja. A praça circular das ruas 12 e 13 tem duas construções ligadas por um arco. A localização relativa segue a descrição local. As formas, cores e dimensões são aproximadas.

## Edealina no chão

O botão alterna **Drone → Gol branco → Cavalo → Drone**. No carro, W/↑ acelera, S/↓ dá ré, A/D ou ←/→ viram e Espaço freia; R retorna ao início. Ao trocar para o carro ou selecionar um destino, o veículo começa na via mapeada mais próxima. O carro segue o corredor viário e o minimapa mostra a velocidade. O cavalo pode sair das vias e explorar terrenos gramados, desviando dos contornos de casas mapeadas; W/↑ cavalga, S/↓ recua, A/D vira e Espaço pula (ou ↟ na tela de toque). Animações de repouso, caminhada, galope e salto acompanham a velocidade.

### Edificações mais próximas da realidade

O mapa inclui 2.056 contornos de edifícios detectados por imagens aéreas, dentro da área do jogo, obtidos do conjunto [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints) (Brasil, quadkey 210133003, atualização 2026-02-03), licenciado sob [CDLA Permissive 2.0](LICENSE-CDLA-Permissive-2.0.txt). Os contornos foram projetados na mesma origem e escala das vias. Os monumentos modelados manualmente são preservados. As alturas, cores, fachadas e telhados são estimativas artísticas em low poly, não medições nem fotografias das casas reais. Nenhuma imagem do Google Maps foi copiada ou distribuída. A contribuição OpenStreetMap permanece sob ODbL.

### Modelos low poly CC0

- Kenney: [House 1](https://poly.pizza/m/gAIES4rNfE) e [House 2](https://poly.pizza/m/7VSVwAg2T3), [City Kit – Suburban](https://kenney-assets.itch.io/city-kit-suburban).
- Quaternius: [Normal Car 1](https://poly.pizza/m/Cz6yDaUcM9), [Cars](https://quaternius.com/packs/cars.html).
- Quaternius: [Horse animado](https://poly.pizza/m/qvTrSG9pZF), com animações Idle, Walk, Gallop e Gallop_Jump; GLTFLoader r160 (MIT) incorporado no HTML.
- Todos sob [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Os GLBs originais estão em assets/; o JSON contém geometria convertida para renderização instanciada e offline. Casas retangulares selecionadas recebem modelos ajustados à dimensão/orientação do contorno aberto; demais contornos usam paredes poligonais próprias. O Gol jogável é uma criação procedural inspirada no hatch brasileiro, não um modelo oficial Volkswagen.

Para compilar no Linux: instale o target Rust e o wasm-bindgen 0.2.105 indicados acima e rode `python3 build.py` (opcional `--bindgen /caminho/wasm-bindgen`).

## Cidade viva e clima
- Carros NPC circulam pelas vias mapeadas, param diante do jogador e buzinam se o caminho continuar bloqueado; pedestres caminham e cumprimentam quando o jogador está perto. Cães, gatos e pássaros animados caminham/voam nas áreas livres. Cores, animais e personagens são representações low poly fictícias.
- Sons originais de buzina sintetizados via Web Audio; três saudações offline em português são voz sintetizada eSpeak NG. Botão **Sons** para silenciar. Som inicia só depois de interação.
- **Auto** usa o fuso de Edealina (America/Sao_Paulo), e o clima automático consulta a previsão modelada do [Open-Meteo](https://open-meteo.com/) nas coordenadas fixas da cidade. Sem conexão ou API indisponível, o horário permanece local e os efeitos manuais funcionam. Selecione dia, amanhecer, pôr do sol, noite, sol, nublado, chuva, neblina, neve, vento e poeira. A neve manual é uma simulação divertida, não uma previsão.
- Botão **Minha localização** usa a geolocalização do navegador só se autorizada, convertida para o mapa por projeção aproximada; fora da área jogável volta à praça central. Coordenadas do GPS não são transmitidas. Progresso versionado (posição virtual, lat/lon correspondentes, altitude, direção e modo) e preferências de clima/sons ficam no armazenamento local deste navegador; não existe conta ou sincronização entre dispositivos.
- Testes JS de simulação e preferências: `node --test src/*.test.cjs`.

### Correções geométricas
O auditor reproduzível `scripts/audit_map.py` (Shapely 2.x) compara o contorno de cada casa ao corredor visual de asfalto e calçada, preservando os centros e contornos quando não há conflito. O conjunto original tinha 754 edificações visíveis intersectando calçadas, 443 das quais intersectavam asfalto. Após recortar as interseções e descartar 23 fragmentos inviáveis, há 1.987 casas visíveis sem interseção com os corredores auditados; 46 registros de pontos de referência manuais permanecem preservados. A auditoria não equivale a levantamento físico das fachadas reais. Os telhados inclinados respeitam o polígono da casa, e todos os colidores de casas usam os mesmos anéis, incluindo recessos e pátios. Os sólidos selecionados de monumentos têm dimensões e alturas correspondentes à geometria visível; meios-fios e pisos baixos são transitáveis e o salto pode vencer obstáculos baixos, não paredes. As bases decorativas da praça e da igreja foram ajustadas às calçadas, e refletores do estádio foram movidos para dentro dos limites. Colisões usam uma aproximação do corpo do cavalo.

## Novos personagens e modo online
Use o seletor de personagem para escolher drone, Gol branco, cavalo, cachorro ágil ou gato saltador. O gato consegue subir em telhados comuns com Espaço enquanto avança em direção à casa; o cachorro é pequeno e rápido. A simulação atualiza obstáculos móveis (carros, pessoas, cães, gatos, passarinhos e jogadores remotos) e troncos/copas de árvores; corpos simplificados evitam atravessamentos sem dano. O terreno, os muros e os tetos usam alturas aproximadas.
- **Jogar online** é opcional: crie uma sala privada e compartilhe o código com pessoas conhecidas, ou digite um código. Escolha um apelido fictício, sorteado de 100 nomes e 100 sobrenomes ou editado. As mensagens rápidas são predefinidas, sem chat livre. Salas suportam até 16 pessoas, presença é aproximada e atualizada a cada dois segundos.
- A localização GPS e a partida solo nunca entram no modo online: o jogo salva a sessão solo, cancela o GPS e começa na praça. Ao sair, restaura a partida solo. Somente posição virtual, modo, apelido e mensagens selecionadas transitam na API do jogo. O serviço Redis gratuito tem franquia; sem rede, o modo solo funciona normalmente.
- O backend em `server/` é implantado na Vercel e usa Upstash Redis. Veja [documentação do backend](server/README.md). Não coloque segredos no cliente.

## Instalação no celular (PWA)
Abra o jogo em HTTPS no Chrome/Edge para Android e escolha **Instalar app** ou **Adicionar à tela inicial** no menu. No iPhone, abra no Safari, toque em Compartilhar e em **Adicionar à Tela de Início**. O ícone usa a casinha original em versões PNG, inclusive adaptativa. Depois do primeiro carregamento completo, o modo solo pode funcionar offline; multiplayer e clima ao vivo precisam de conexão. A cache do service worker é limitada à pasta do jogo e aos arquivos públicos da instalação, não às chamadas de GPS/clima/multiplayer. A atualização usa a rede primeiro e mantém a última versão disponível para jogar sem internet. As preferências continuam no armazenamento local.

## Regras do jogo em Blood (WASM)
A build padrão compila os módulos de regras de `blood/` e usa Blood primeiro com fallback Rust/JS. Veja [arquitetura, testes e estágio de migração](blood/README.md). A renderização, orquestração de estado e infraestrutura web existentes são preservadas.
