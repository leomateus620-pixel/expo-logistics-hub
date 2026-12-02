# Corrigir o download do relatório do Fenasoja Meeting

## Situação verificada
- A imagem mostra o erro ao usar **Baixar relatório em PDF** na reunião **REUNIÃO COMISSÃO CENTRAL**.
- O botão solicita a versão escolhida à função `agenda-meeting-export`, que gera ou recupera o arquivo privado antes de entregá-lo ao navegador.
- Os registros recentes dessa função mostram apenas inicializações, sem revelar a causa da falha. **O diagnóstico ainda não está confirmado.**

## Correção proposta
1. Reproduzir o download com uma conta autorizada e identificar o erro real da solicitação, distinguindo falha de geração, recuperação do arquivo, registro ou entrega ao navegador.
2. Corrigir somente a etapa comprovadamente responsável. Preservar a reunião, o relatório existente, suas versões e as regras de privacidade; não exigir nova geração ou revisão humana para baixar um rascunho acessível.
3. Garantir que o botão entregue um PDF válido, com nome adequado, e permita tentar novamente se houver uma falha temporária. Ajustar a mensagem de erro para refletir a causa sem expor dados internos.
4. Validar o download da reunião afetada pelo próprio botão, abrir o PDF e conferir conteúdo, acentos e páginas. Verificar também versões anteriores e que a transcrição continua podendo ser baixada.

## Detalhes técnicos
- Pontos a investigar: `AgendaMeetingWorkspace.tsx`, `AgendaMeetingEdgeClient.ts`, `agenda-meeting-export/index.ts` e `export-render.ts`.
- Atualizar os testes existentes do cliente, da tela e do gerador conforme a causa encontrada; executar os testes afetados.
- Conferir na mesma tentativa os erros do navegador e a resposta da função; salvar o download temporariamente para comprovar tamanho e formato.
- Não alterar permissões, migrações ou dados comerciais. Se a correção depender de alteração da função no Lovable Cloud, limitar a atualização à função de exportação.
- Não publicar o site. Se não houver acesso autorizado à reunião, informar essa limitação e não apresentar um teste simulado como comprovação do caso real.

## Resultado esperado
O relatório da reunião poderá ser baixado e aberto corretamente, sem perder conteúdo nem flexibilizar seu acesso privado.
