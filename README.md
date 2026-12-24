# Edealina em Pixel Art

Explore o centro de Edealina, Goiás, com um drone em terceira pessoa. Abra `index.html` em um navegador com WebGL. O site funciona offline.

![Vista da praça](Edealina.jpg)

## Controles

- WASD movimenta o drone. Q e E giram. As setas para cima e para baixo controlam a altitude. R retorna à praça.
- Em telas sensíveis ao toque, use os dois conjuntos de botões.
- Escolha um destino no canto superior esquerdo. A etiqueta inferior indica a via mais próxima com nome conhecido.
- Alterne entre dia, pôr do sol e noite e ajuste o efeito pixel art.

## Desenvolvimento

Na raiz do projeto, com Blood 0.0.22 instalado, execute

```sh
blood test
blood check
blood lint
blood build
blood run
```

O programa em Blood monta o HTML autônomo a partir de `modelo.html`, `mapa.json` e Three.js r160. A cena é gerada em JavaScript com instâncias de geometria compartilhada. Os sete GLBs são cópias independentes dos modelos para edição externa. Alterações nos GLBs não atualizam o HTML automaticamente.

## Cartografia e créditos

Dados viários © [colaboradores do OpenStreetMap](https://www.openstreetmap.org/copyright), sob [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). A base derivada mapa.json é disponibilizada sob a mesma licença. [Ver região](https://www.openstreetmap.org/#map=16/-17.42315/-49.66484).

Cada segmento em roads contém x inicial, z inicial, x final, z final, nome e classe. A origem aproximada é -17.42315, -49.66484. X aponta para leste e Z para sul. Cada unidade representa cerca de 4 m. Os lotes em homes são procedurais. O modelo cobre parte da área urbana. Edificações, vegetação, relevo, cores e monumentos são interpretações artísticas. A praça foi conferida visualmente com Esri World Imagery. O projeto não distribui imagens de satélite.

Three.js sob licença MIT, incluída em THREE-LICENSE.txt.

## Pontos de referência

- A [Diocese de Itumbiara](https://diocesedeitumbiara.com.br/nossa-senhora-da-conceicao-aparecida-edealina/) situa a matriz na Avenida 21, quadra 46. A praça fica entre a fachada representada e a via.
- O [Pit Dog do Zezé](https://www.solutudo.com.br/empresas/go/edealina/lanches-lanchonetes/pit-dog-do-zeze-22513015) foi posicionado aproximadamente junto à Rua 21. O letreiro é desenhado pelo navegador.
- O coreto fica na praça da igreja. A praça circular das ruas 12 e 13 tem duas construções ligadas por um arco. A localização relativa segue a descrição local. As formas, cores e dimensões são aproximadas.
