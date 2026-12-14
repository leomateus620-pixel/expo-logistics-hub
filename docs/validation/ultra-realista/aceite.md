# Critérios antes da implementação · 14/12/2026

Controle local e origin/main em `79a8ea112211a17e59a2059021630a32a989bb4a`. A meta visual cobre cada direção e distância. O teste decisivo termina na ficha do mesmo lote depois de subir da avenida, girar e voltar. A referência do usuário não contém a matriz da câmera. A tomada A reconstrói o ângulo e registra a matriz que será repetida nos dois perfis.

## Decisão

- Ambição de 100× na abrangência dos ensaios, sem multiplicador subjetivo. Em vez de revisar direções uma a uma, gravar a sequência uma vez, repetir com a mesma lente e rejeitar desvio de pose, conteúdo comercial ou solicitação antecipada. Aumentar a margem atual ou pintar uma cidade sem posição de origem arriscaria continuidade falsa.
- O que continua dependendo de terceiros é a medição de campo, a autorização municipal e o acesso a dispositivos físicos. O controle usa a prévia de produção e fixtures locais do projeto. A coleta de origens e o ensaio do controle podem ocorrer em paralelo.
- Revisão em 15/12/2026. Manter a PR em rascunho se faltarem evidências ou houver regressão sustentada. A experiência deve ser reversível pelo seletor comum e por uma chave de build. Nenhuma migração, acesso de escrita ou mudança de rota pública.

## Critérios de rejeição

1. `npm run typecheck`, `npm run build -- --manifest`, ESLint nos arquivos alterados e `npm test -- --maxWorkers=4 --testTimeout=60000 --reporter=json --outputFile=...` comparado à base. Não aceitar novas falhas, alteração de dados ou de permissão. Falha de setor preserva a cobertura. Falha essencial restaura o comum.
2. Antes de selecionar, zero pedidos específicos inclusive hover, abertura de painel, navegação comum e Portal. Instrumentar rede, clique e gesto na prévia local com `management-review.cjs`, `startup-matrix.cjs`, `render-isolation.cjs` e ensaio do perfil. Investigar aumento sustentado de 3% na mediana ou 5% no P95. Pelo menos 20 aberturas por condição crítica para P95.
3. Verificar manifesto e hash, cobertura contínua inclusive a faixa 50–70 km, perfis a cada 30°, curvatura única, costura de bordas, escala e afastamentos. Não considerar resíduos dos três pontos de ajuste como precisão de campo. Sem invadir o cenário do parque, BVH, navegação ou cálculo de extensão.
4. Registrar em Chrome os quadros nativos, o custo do pedido até a primeira cena completa e a fila vazia, a resposta do seletor, a órbita, os recursos após 20 ciclos e o repouso. Metas de 100 ms, 4 s a 25 Mb/s e RTT de 60 ms, 1,5 s quente, 6 MiB essenciais e P95 de 20 ms em desktop / 40 ms em celular. Separar observações, estimativas e emulação. Sem telemetria de produção adicionada.

## Fluxo observado

A rota de gestão aplica `ManagedMapPreferences`, lendo as três qualidades persistentes da conta. O diálogo do Portal grava essa preferência em `commercial_map_user_preferences`. `MapPanels` escolhe o perfil em sessão pelo store do mapa, que também grava localmente. `CommercialMapCanvas` determina gestão pela ausência de viewer e política pública, fornece aparência e passa a preferência ao controlador adaptativo. Este é o único dono do DPR.

`NightAwareEnvironment` monta céu, luz solar, plano externo, contexto territorial e o dono do frame `SunrisePostProcessing` (direto ou compositor). `RoadInfrastructure`, pavilhões e `CommercialTreeLayer` são irmãos, no grupo exterior. A cena interior possui visibilidade própria. `CameraRig` restaura lente, enquadramento e deslocamento, inclusive no retorno interno. O protótipo `RegionalLandscapeLayer` não está montado. O recorte de 15 unidades preserva eixos longos. O novo domínio precisa de recursos, profundidade e descarte independentes.

```text
Entregue na gestão do Mapa Comercial a experiência optativa da Benvenuto ao horizonte real de Santa Rosa, em todas as direções, e de volta ao lote. Comece pelos testes de poses, rede, integridade e recuperação. Preserve os polígonos, a conta, a câmera, o repouso e o escopo de cada rota. Aceite com capturas pareadas, dados com licença, custos observados e retorno imediato. Registre em IMPOSSIBLE.md qualquer meta não demonstrada.
```
