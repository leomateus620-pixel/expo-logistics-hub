# Critérios de revisão antes da modelagem · 17/12/2026

A base é `ea5b10ff`. O ganho de escala vem de testar todos os imóveis a cada alteração. Uma avaliação manual por fachada deixa passar vãos encobertos. Uma troca de materiais isolada mantém esses defeitos.

```text
Quero reconhecer o parque de Santa Rosa de dia, desde a órbita até a altura da rua.
Passo zero. Reproduza as interseções nos eixos das peças, congele inventário e poses, compare builds com o mesmo renderizador.
Preserve implantação, regras comerciais, links públicos, DPR, atalhos e horários.
Reprove vãos bloqueados, perda de entradas e variação de módulo acima de 5%.
Não carregue ativos novos na abertura. Respeite 72 chamadas no distrito e os limites de cada pavilhão.
Entregue testes, capturas e tempos com a PR. Declare limites das fotos e do equipamento.
Se a evidência falhar, retire a experiência e registre o impedimento em IMPOSSIBLE.md.
```

## Decisão de integração

1. As fotos e os estudos ficam fora da aplicação. As peças estimadas devem respeitar a planta e os grupos de instâncias. A geometria em cinza deve mostrar as aberturas. Medir a projeção da luz com uma haste virtual de 3 m.
2. Acrescentar testes de interseção, coordenadas métricas e transição solar. Rodar `npm test`, `npm run typecheck` e `npm run build`. Verificar os limites de 600 caixas e 12 materiais por pavilhão e medir o conjunto separadamente.
3. Comparar em loopback com dados sintéticos de Gestão e Parque Completo. Manter commits separados para reverter geometria, materiais e sol independentemente. Exposição limitada à PR.
4. Investigar aumento mediano acima de 5% até o primeiro gesto. Retirar mudanças com regressão repetida acima de 5% no P95 de movimento pareado, perda de seleção ou crescimento contínuo de recursos. Data de corte do ensaio local em 18/12/2026. Após integração, conferir as mesmas ações em hardware real antes de atribuir metas de fluidez aos visitantes.
