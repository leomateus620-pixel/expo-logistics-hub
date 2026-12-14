# Prévia dedicada do Parque Fenasoja em 3D

## Resultado esperado
- Ao compartilhar `https://mapafenasoja.com/parque-completo`, o WhatsApp e outros aplicativos mostrarão o título **Parque Fenasoja em 3D**, uma descrição do mapa interativo e uma imagem real do parque — não o painel de gestão.
- A página pública e a aba do navegador usarão a mesma identidade, sem alterar o mapa, os controles, os links, o QR Code ou a necessidade de não exigir login.
- O domínio e as páginas do sistema de gestão continuarão com sua própria apresentação.

## Textos e imagem
- **Título:** `Parque Fenasoja em 3D`.
- **Descrição:** `Explore o Parque de Exposições da Fenasoja em um mapa 3D interativo, com pavilhões, setores e espaços do evento.`
- Produzir uma imagem horizontal de **1200 × 630**, leve e legível, a partir da vista pública real do parque em 3D, sem painéis administrativos, dados pessoais ou informações comerciais detalhadas.
- Configurar endereço canônico e `og:url` para o próprio link do parque, além de Open Graph e Twitter com a mesma imagem e textos.

## Implementação
1. Usar o fluxo oficial de migração para **TanStack Start**, com renderização no servidor, pois o projeto atual entrega aos aplicativos de mensagem somente o HTML geral do sistema; as trocas feitas hoje por JavaScript acontecem tarde demais para o WhatsApp. A migração será feita somente se a verificação de compatibilidade da plataforma for aprovada. [O que a atualização oferece](https://lovable.dev/blog/building-apps-using-tanstack-start).
2. Preservar as rotas, a navegação e os dados públicos existentes durante essa atualização. Se a plataforma não permitir a migração, interromper essa etapa e informar o bloqueio, sem aplicar uma solução que altere também a prévia do sistema de gestão.
3. Entregar no HTML inicial de `/parque-completo` o título, a descrição, o endereço canônico e a imagem dedicados, sem tags duplicadas nem a imagem genérica da hospedagem.
4. Atualizar a identificação visível da página pública para **Parque Fenasoja em 3D**, mantendo intactos o mapa e sua navegação.
5. Manter inalterados os metadados do sistema em `fenasojagestao.com`, os links públicos por área e suas validações de acesso.
6. Não alterar DNS, domínio, QR Code, banco de dados ou permissões.

## Validação
- Testar os metadados com uma leitura do HTML que não execute JavaScript, simulando o acesso dos aplicativos de mensagem.
- Conferir título, descrição, URL e imagem, inclusive formato, dimensões, peso e carregamento da imagem.
- Abrir o parque em celular e computador, verificar a renderização do mapa e confirmar que não houve alteração no sistema interno.
- Executar os testes existentes das rotas públicas e acrescentar cobertura para a prévia específica do parque.
- A alteração só aparecerá no domínio real depois de uma publicação, que não será feita sem autorização explícita. Depois da publicação, o WhatsApp poderá manter temporariamente a prévia antiga já armazenada em seu cache até buscar o link novamente.
