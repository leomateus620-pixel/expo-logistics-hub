# FENASOJA 2028 · Abertura do portal

O cartão começa com a Terra e a Via Láctea. O foguete cruza o céu, desaparece atrás do planeta e reaparece à direita. Na aproximação, a luz acompanha as coordenadas de Santa Rosa. A legenda menor identifica o município como [Berço Nacional da Soja](https://turismo.santarosa.rs.gov.br/index.php/historia-santa-rosa-rs/). O amanhecer com a colheitadeira precede o retorno à contagem oficial.

O veículo tem uma pintura própria inspirada no memorial do parque. A escala e a trajetória favorecem a leitura no cartão. A passagem é silenciosa. A contagem narrada e o som do motor continuam vinculados ao lançamento interativo do mapa comercial.

| Etapa | Computador | Celular emulado |
| --- | --- | --- |
| Versão anterior | ![Antes no desktop](desktop-antes.webp) | ![Antes no celular](mobile-antes.webp) |
| Terra | ![Via Láctea](desktop-abertura.webp) | ![Via Láctea no celular](mobile-abertura.webp) |
| Entrada | ![Foguete entrando](desktop-entrada.webp) | ![Foguete entrando no celular](mobile-entrada.webp) |
| Atrás do globo | ![Ocultação](desktop-oculto.webp) | ![Ocultação no celular](mobile-oculto.webp) |
| Saída | ![Foguete reaparecendo](desktop-saida.webp) | ![Foguete reaparecendo no celular](mobile-saida.webp) |
| Santa Rosa | ![Localização da cidade](desktop-chegada.webp) | ![Localização no celular](mobile-chegada.webp) |
| Amanhecer | ![Colheita](desktop-amanhecer.webp) | ![Colheita no celular](mobile-amanhecer.webp) |

## Medições

Chrome 159.0.8154.113 com ANGLE Metal em Apple M5. A página de teste usa o componente real `FenasojaPortalHero` e o CSS do portal, compilados com Vite em modo de produção. A base foi `5080f5db`. Cada perfil teve três execuções com processos novos, arquivos locais, sem capturas de tela durante a medição. O cache do driver pode sobreviver entre processos.

| Perfil | Primeiro quadro da Terra, mediana | Maior intervalo entre quadros até 5,8 s | Arquivos do cenário orbital |
| --- | --- | --- | --- |
| 1440 × 900, DPR 2 | 714,8 → 603,8 ms | 133,4 → 16,8 ms | 2.566.477 → 1.551.006 bytes |
| 390 × 844, toque e DPR 3 | 599,1 → 599,6 ms | 100,0 → 16,8 ms | 1.936.281 → 741.410 bytes |
| Mesmo celular, CPU limitada em 4× | 860,5 → 939,8 ms | 16,8 → 16,8 ms | 1.936.281 → 741.410 bytes |

O primeiro quadro é a primeira amostra de `data-elapsed` desde o início da navegação. O intervalo é a diferença de timestamps de `requestAnimationFrame` entre avanços do relógio da cena. O percentil 95 ficou entre 16,7 e 16,8 ms nas duas versões. Os picos da base ocorreram na primeira execução, incluindo 66,7 ms durante o globo no perfil móvel. As outras passagens pela base já eram fluidas. Os bytes somam os arquivos locais de textura e os dois GeoJSON anteriores. Não incluem JavaScript, a marca ou a foto da colheita.

Com a CPU limitada, a preparação variou mais que a animação. Em uma segunda série alternando as versões (base, nova, nova, base, base, nova), as medianas até a Terra foram 994,5 e 906,5 ms. A versão nova levou de 871,1 a 1.149,2 ms nessa série. As medições não demonstram ganho consistente no tempo de início com CPU limitada. O maior intervalo durante a viagem na versão nova permaneceu em 16,8 ms.

Não houve teste em telefone físico, em rede celular nem com sessão autenticada em produção. Os vídeos e as imagens usam uma execução separada, com tempo controlado para observar cada quadro.

## O que mudou na renderização

- O fundo aplica uma [textura local derivada do catálogo estelar da NASA](../../../public/alvorada/ATTRIBUTION.md) e calcula a luz na borda a partir do raio, da câmera e da direção solar. Não há linhas de fronteira ou coordenadas desenhadas.
- A Terra começa em movimento. O quadro de abertura espera apenas pela superfície base. As camadas opcionais entram uma por quadro. O detalhe desktop usa um recorte de 1024 × 1024 da superfície 4K, mantendo a resolução original sobre Santa Rosa.
- A névoa é instalada antes da compilação. Uma passagem restrita durante a preparação inicializa os materiais que o navegador adiava até o primeiro uso. Na inspeção separada em desktop e celular, as chamadas de `linkProgram` após o início passaram de dez a zero.
- A renderização direta elimina os passes de pós-processamento. O ajuste de resolução considera duas janelas seguidas de desempenho baixo. O foguete usa duas chamadas de desenho, compartilha o relógio da Terra e sai com a cena.
- A legenda usa texto nativo e acompanha o ponto projetado pela câmera. O modo de contingência usa renderizações locais transparentes da nave e da Terra. Esses dois arquivos só são pedidos na contingência.

## Verificação

TypeScript, build e 1.468 testes passaram. No Chrome local também foram verificados rotação da tela, pular a animação, movimento reduzido, ausência de WebGL2, falha do fundo e falha da superfície obrigatória. No WebKit, o perfil móvel completou a sequência com WebGL. Todos voltaram à contagem oficial. O movimento reduzido não iniciou a abertura nem solicitou seus recursos.

Para reproduzir, use Node com as dependências do projeto, Chrome e Playwright disponíveis. O processo de medição aceita `PLAYWRIGHT_PATH` se o pacote estiver fora da instalação local. Compile a página de teste separada das rotas do sistema e inicie a prévia.

```sh
node --input-type=module -e "import { build } from 'vite'; await build({ configFile: 'scripts/alvorada-qa.config.ts', build: { rollupOptions: { input: 'scripts/alvorada-host-qa.html' } } })"
node_modules/.bin/vite preview --config scripts/alvorada-qa.config.ts --host 127.0.0.1 --port 4180 --strictPort
```

Execute em outro terminal. O último comando instrumenta o WebGL em uma passagem independente.

```sh
node scripts/measure-alvorada-orbit.mjs http://127.0.0.1:4180 3
node scripts/measure-alvorada-orbit.mjs http://127.0.0.1:4180 1 --trace
```
