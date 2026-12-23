# Ofícios e solicitações

## Uso

Use `/` para buscar por número, órgão ou assunto. Na caixa, selecione o assunto com Enter ou Espaço para expandir ou recolher o andamento. Ao voltar de **Abrir ofício**, a caixa recupera a consulta e o foco na correspondência. O prazo de resposta considera a data do servidor em São Paulo.

No editor, fechar e reabrir mantém o conteúdo enquanto a tela continua montada. Antes de sair da tela, guarde o rascunho privado no servidor. Ele preserva os campos de texto. Selecione novamente os anexos pendentes ao retornar e confira as confirmações antes de salvar. A migração 0066 permite até 130.000 caracteres no JSON do rascunho. O limite do corpo do ofício continua em 40.000.

A minuta, o documento preparado para assinatura e o original assinado têm finalidades distintas. A prévia compõe o texto e deixa o espaço da assinatura em branco. Depois de anexar o arquivo assinado, consulte esse original para conferir a assinatura. Uma revisão precisa de seu próprio arquivo. Emissão, envio, resposta e encerramento são registros separados.

## Homologação local

Use o [ambiente de navegador](EXPERIENCIA.md#reprodução) com Playwright e axe-core. Os roteiros exercitam bancos descartáveis e gravam as capturas em `$INFRA_EVIDENCE`.

```sh
node_modules/.bin/vitest run src/features/infraestrutura/documents/letterModel.test.ts
node scripts/infraestrutura/documents-letters.mjs
node scripts/infraestrutura/experience-letters.mjs
INFRA_MENUS=oficios node scripts/infraestrutura/menus.mjs
```

| Caso | Verificação | Evidência |
| --- | --- | --- |
| D02 | Aprovado em PostgreSQL 17.6 e PostgREST 16.8. O ensaio cobriu falta de modelo e de escopo numérico, concorrência pelo mesmo número, assinatura ausente ou desatualizada, emissão, envio, resposta, encerramento, retificação, histórico e revogação. As 22 relações externas monitoradas ficaram inalteradas. | `documents-letters.log`, `letters.json`, `experience-letters.log` |
| N05 | Parcial. Foram verificadas 19 configurações da tela em Chrome de 320 a 1920 px, incluindo texto a 200%, navegação por teclado, foco e movimento reduzido. Não houve estouro horizontal da página. Seis verificações automáticas com axe-core passaram. Faltam leitor de tela humano e dispositivo físico. | `letters-layout.json`, `oficio-caixa-1440.png`, `oficio-caixa-390.png`, `oficio-caixa-200.png` |
| N06 | Parcial. A caixa vazia, a busca sem resultado e a recuperação de 44.643 caracteres de um rascunho privado passaram. A conexão, a sessão e a troca de organização exigem ensaios próprios. | `oficio-vazio.png`, `oficio-sem-resultados.png`, `oficio-longo.pdf` |

Os dados são fictícios. O ensaio usa um arquivo de teste para o fluxo de assinatura. Nenhuma pessoa assinou e nenhuma mensagem foi enviada.

### Conferência da prévia

O roteiro exporta as páginas da prévia, os textos e suas coordenadas em JSON e os PDFs correspondentes com os prefixos `oficio-minuta`, `oficio-para-assinatura` e `oficio-longo`. Para repetir a conferência independente, abra os PDFs em PyMuPDF, valide as dimensões A4 e compare as origens de cada linha em milímetros com o JSON da mesma página. Renderize o PDF e confira também símbolo, espaçamento, paginação e área da assinatura.

Na conferência local, a minuta e o ofício para assinatura tiveram duas páginas cada. O documento longo teve 15. As 793 linhas coincidiram em texto e página nas duas saídas. A diferença máxima de posição foi de 0,000035 mm. A suavização de bordas pelo navegador e pelo leitor de PDF varia. O resultado da medição independente ficou em `comparacao-pdf.json`.

As referências de interação e organização do conteúdo foram [Libraries.dev](https://github.com/Jakubantalik/Libraries.dev) e o [Manual de Padronização de Documentos da UFOP](https://ufop.br/sites/default/files/manual_de_padronizacao_de_documentos_2023.pdf#page=22).
