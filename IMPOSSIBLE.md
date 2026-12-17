# Verificações que exigiram nova tentativa

## 2026-12-17 · Composição dos materiais de telhado no Ultra

- **Status** `SOLVED`
- **Diagnóstico** `missing-check`
- **Ambiente** Codex, Chrome no Apple M5 com ANGLE Metal, Playwright e os shaders reais da aplicação.
- **Objetivo** Manter o módulo de telha nas duas direções da água quando o usuário escolhe Ultra Realista.
- **Pedido resumido** Integrar a revisão diurna ao mapa comercial e verificar qualidade e desempenho.
- **Contexto** A partir de `ea5b10ff`, combinar o acabamento métrico de `lateralResidentialAssets.ts` com o de `ultra-realistic/finishes.ts`.
- **Falha observada** A ativação pelo seletor de qualidade retornou `Vertex shader is not compiled`. A prova de escala em CPU havia passado. Faltava compilar a composição das camadas no WebGL.
- **Correção** Escopo local no GLSL e nome específico para as dimensões da cobertura. A nova tomada chegou ao estado ativo do Ultra e apresentou os telhados com o mapa pronto. A correção do código e a nova verificação resolveram o problema nesta execução.
- **Como repetir** Com os dois parâmetros locais do [roteiro de validação](docs/validation/arquitetura-diurna/reproduzir.md), executar o comando abaixo. Ele ativa o perfil pelo menu e valida a posição e o estado do renderizador.

```bash
POSES='^(Q2|Q2-coberturas|C-frente-b4)$' node scripts/commercial-map-performance/daylight-review.cjs "$PORT" "$FIXTURE" "$OUT/ultra" ultra-realistic
```

A próxima alteração na composição de materiais deve repetir a ativação com o mapa quente e após restauração de contexto.

## 2026-12-17 · Registro fotográfico das marquises

- **Status** `OPEN`
- **Diagnóstico** `underspecified`
- **Objetivo** Desvio mediano dos marcos inferior ou igual a 3% da largura projetada na comparação fotográfica.
- **Ambiente** Fotos do kit, geometria dos pavilhões em coordenadas do mapa, Python e NumPy. As posições comerciais e a via são fixas.
- **Contexto** Ajuste de uma câmera de perspectiva a pontos manuais de cada imagem. Os controles entram na avaliação do desenho, sem participar do ajuste da câmera.
- **Evidência** As medianas de controle chegaram a 1,80% em F06, 4,54% em F07, 2,72% em F08 e 3,72% em F11. F07 e F11 excedem 3%. Na Arena, F17 e F21 ficaram em 2,47% e 1,89% com apenas quatro e dois controles. O próprio ajuste da câmera nessas duas tomadas ainda supera 3%. As imagens não determinam univocamente distância focal, distorção, largura, recuo e altura. F06 chegou ao limite superior da faixa de ângulos testada e F21 ao inferior. A posição da rua limita o balanço da cobertura. A altura do pé foi conferida em relação ao piso externo e à placa de apoio. Os [pontos anotados](docs/validation/arquitetura-diurna/marcos.csv) e o [intervalo de sensibilidade](docs/validation/arquitetura-diurna/ajuste.csv) registram os erros.
- **Próxima evidência decisiva** Fotos frontais e oblíquas originais de P8 e P13 com distância focal e posição de câmera, medidas de largura e projeção da marquise e altura da travessa acima do piso. Usar uma terceira tomada independente para validar o ajuste. Não deslocar lotes, pavilhões ou rua para acomodar uma perspectiva incerta.
- **Como repetir** Na raiz do projeto, com `OUT` apontando para uma pasta de ensaio local, executar

```bash
tsx scripts/commercial-map-performance/daylight-inventory.ts "$OUT"
python3 scripts/commercial-map-performance/daylight-fit.py "$OUT/fachadas.json" "$OUT/photo"
```

## 2026-12-17 · Distância entre juntas do piso da Arena

- **Status** `SOLVED`
- **Diagnóstico** `missing-check`
- **Ambiente** PNGs do Chrome em dois painéis de controle, cada um visto a 0° e 30°.
- **Objetivo** Verificar os módulos no buffer renderizado, incluindo a paginação nominal de 1,50 m.
- **Falha observada** O pico espectral das manchas de cor chegou a sugerir 1,99 m. A régua visual mostrava juntas escuras bem definidas e o espectro misturava iluminação com repetição.
- **Correção** Para o piso, detectar as faixas de junta e usar a distância entre os centros das faixas. Os quatro painéis passaram a indicar 1,50 m. Tijolo, telha e chapa conservam seus próprios ensaios.
- **Como repetir** Executar a etapa `scales` do [roteiro de validação](docs/validation/arquitetura-diurna/reproduzir.md) e comparar [os módulos medidos](docs/validation/arquitetura-diurna/piloto/modulos.csv).

## 2026-12-17 · Encontro dos pisos na Rua Argentina

- **Status** `SOLVED`
- **Diagnóstico** `missing-check`
- **Ambiente** Gerador local dos pavilhões, níveis de detalhe e acabamento opcional Ultra Realista.
- **Objetivo** Manter o piso contínuo do pátio à laje do portão durante a troca de perfil.
- **Falha observada** O complemento de piso do Ultra só procurava o degrau quando o grupo tinha uma peça. Ao incluir dois pés de coluna, a mesma busca ignorava toda a frente de P8 e P13. O perfil comum já deixava uma faixa fora da laje interna.
- **Correção** A fachada gera o trecho frontal e os dois retornos dentro do próprio limite. P8, P12 e P13 usam o mesmo grupo de piso nos dois níveis e no Ultra. O material opcional conserva apenas a borda vertical da calçada pública.
- **Como repetir** Executar `npm test -- src/test/commercialMapPavilionArchitecture.test.ts` e visitar as tomadas `C-frente-b3`, `C-frente-b4` e `C-frente-b5` nas qualidades Detalhe e Ultra Realista.
