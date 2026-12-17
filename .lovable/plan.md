# Agenda Fenasoja: lista de pessoas em ordem hierárquica

## O que muda para quem cadastra um evento

Hoje, ao escolher os responsáveis de um evento, a lista traz todas as pessoas em ordem alfabética de A a Z, sem separar quem é quem. Ela passa a seguir a hierarquia da Fenasoja, em blocos com título:

```text
Presidência          Fabiano Soltis, Djeison Drey
CCPF                 conselheiros
Comissão Central     demais integrantes da Comissão Central
Comissões            uma a uma, em ordem alfabética do nome da comissão
                     (Acolhimento e Bem Comum, Agricultura..., Arte e Cultura, ...)
Assessorias          uma a uma, em ordem alfabética
Membros do sistema   contas sem vínculo com comissão ou assessoria, de A a Z
```

Regras da organização:

- Dentro de cada comissão ou assessoria, o presidente (responsável principal) vem primeiro, depois os demais na ordem em que estão cadastrados na equipe.
- Cada pessoa aparece uma única vez, no bloco mais alto a que pertence. Exemplo: quem é do CCPF e da Comissão Central aparece em CCPF; a linha continua mostrando todas as áreas dela.
- A busca por nome, comissão ou função continua igual, e o resultado respeita a mesma ordem hierárquica.
- Os atalhos de seleção rápida ficam por bloco amplo (Presidência, CCPF, Comissão Central, Comissões, Assessorias), sem criar um botão para cada comissão.
- Vale nos dois lugares que usam essa lista: o cadastro/edição do evento e o planejamento das atividades do evento (subeventos).

## O que não muda

- Quem já está vinculado a eventos, o responsável principal marcado e a forma de salvar.
- A lista de comissões e assessorias do evento (já começa pelo CCPF).
- A Agenda Restaurante e Arena e os demais módulos.
- Nenhuma mudança no banco de dados nem nas permissões.

## Ponto assumido

- Roque Lugoch está cadastrado como responsável principal da Comissão Central; ele abre o bloco Comissão Central, logo depois de Presidência e CCPF. Se ele deve subir para Presidência, basta dizer.

## Detalhes técnicos

- `src/components/cronograma-eventos/useCronogramaRelationOptions.ts`, função `buildInstitutionalPersonOptions`: trocar o `sort` alfabético final por uma ordenação em níveis (presidência → `conselho` → comissão `central` → comissões por nome → assessorias por nome → membros do sistema). Cada opção recebe `group` com o título do bloco (nome da comissão/assessoria nos dois níveis intermediários) e um novo campo opcional de bloco amplo para os atalhos.
- Presidência identificada pelo cargo da conta vinculada (`Presidente FENASOJA…` / `Vice-presidente FENASOJA…`, hoje nas contas de Fabiano Soltis e Djeison Drey), para que a troca de gestão seja feita no cadastro, sem mexer no código. Primeiro passo da implementação: confirmar que o cargo chega junto com os membros carregados e que as duas pessoas estão ligadas às suas contas; se não estiver, usar a ordem cadastrada da Comissão Central como fonte.
- Posição dentro da unidade: ordem em que `useOrgCommissions` já entrega os responsáveis (`display_order`), com principal primeiro.
- `RelationalMultiSelect.tsx`: campo opcional de bloco amplo em `RelationalOption`; a barra de seleção rápida usa esse campo quando existir (comportamento atual preservado para as outras listas).
- Teste novo ao lado do arquivo cobrindo: ordem dos blocos, comissões em ordem alfabética, principal primeiro, pessoa em duas áreas aparecendo só no bloco mais alto, e membros do sistema por último.
- Conferência na tela da Agenda (formulário de evento) em computador e celular.
