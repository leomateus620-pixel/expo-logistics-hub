# Segurança do Trabalho

A conferência vale para a combinação de obra, prestador e data. A matriz vigente determina quais exigências se aplicam e se uma pendência impede a mobilização. A autorização do serviço e a liberação técnica são decisões separadas. Sem critérios aplicáveis, a tela mostra **Critérios a definir**.

## Uso e verificação

| Etapa                      | Como verificar                                                                                                                                                                                                           | Evidência gerada                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| 1. Selecionar uma frente   | Use a busca com `/`, navegue com as setas e consulte a obra, o local e o prestador. Amplie a ficha e volte com Escape.                                                                                                   | `01-frentes-1440.png`, `01-frentes-390.png`, `02-ficha.png`                                            |
| 2. Conferir o vínculo      | Em Prestadores, filtre pela origem ou situação. A conferência do vínculo identifica a empresa e independe da análise documental.                                                                                         | `03-prestadores-1440.png`                                                                              |
| 3. Definir a matriz        | Consulte a matriz a partir da frente. Confira a disciplina, a vigência, o revisor e as restrições da exigência antes de publicar. Uma nova versão começa como rascunho.                                                  | `04-matriz-1440.png`, `05-rascunho-390.png`, `05-revisao.png`                                          |
| 4. Solicitar e revisar     | Com requisito impeditivo, teste a tentativa de início, o convite privado, um envio vencido, a recusa, a devolução para correção e a aprovação de uma nova versão. Altere o dia de conferência para reavaliar a validade. | `06-pendente.png`, `07-solicitar.png`, `08-vencido.png`, `09-parecer.png`, `09-vencimento-proximo.png` |
| 5. Consultar versões       | Abra o histórico de pareceres. Confira autoria, validade e versão da entrega. No celular, volte à fila pelo botão da ficha.                                                                                              | `10-historico.png`, `11-ficha-390.png`, `12-ampliada-1440.png`                                         |
| 6. Verificar a providência | Registre achado, foto restrita, responsável e prazo. Confira o resultado antes de encerrar. Depois abra a ficha encerrada. Uma nova inspeção da mesma obra mantém o histórico da anterior.                               | `13-inspecao-390.png`, `14-verificacao.png`, `15-encerrada-1440.png`                                   |

## Escopo e privacidade

- A consulta autorizada `safety_read` entrega local e disciplina junto com a frente. Os nomes de obra e prestador nas restrições da matriz são resolvidos no mesmo contexto. A revisão preserva os identificadores anteriores até que o usuário altere ou remova o vínculo.
- Ao abrir a obra, o ponto de retorno fica em memória na sessão ativa. A fila mantém a seleção pela combinação de obra e prestador quando o parecer altera a ordenação do servidor.
- O link de envio é individual e restrito. O teste usa uma segunda sessão local, sem remessa de mensagem, assinatura ou publicação. Nenhuma captura de evidência inclui o segredo do convite.

## Reprodução local

Use o ambiente de homologação de Infraestrutura com PostgreSQL, PostgREST, Chrome e o servidor local do projeto. Defina `INFRA_EVIDENCE` para uma pasta de saída. A opção `INFRA_A11Y=1` exige o pacote de QA `axe-core` acessível ao processo Node.

```sh
node scripts/infraestrutura/documents-safety.mjs
INFRA_A11Y=1 node scripts/infraestrutura/experience-safety.mjs
INFRA_MENUS=seguranca-do-trabalho node scripts/infraestrutura/menus.mjs
```

O ensaio usa os comandos do módulo em bases descartáveis. `safety.json` registra o fluxo D01 e `safety-layout.json` reúne as medidas em 320, 360, 375, 390, 768, 1024, 1152, 1366, 1440 e 1920 px. As verificações de acessibilidade cobrem as áreas e diálogos abertos no Chrome com movimento reduzido. Não houve avaliação com leitor de tela ou aparelhos físicos neste ensaio.
