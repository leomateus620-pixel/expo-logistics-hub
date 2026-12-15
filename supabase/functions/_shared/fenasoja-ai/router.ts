import { isPublicKbQuestion } from '../workers/knowledge-base.ts';
import { agendaQuery, readAgenda } from './agenda.ts';
import { confirms, type Action } from './contract.ts';
import { cancelPhrase, wantsCreation } from './draft.ts';
import { eventTurn, openReceipt } from './events.ts';
import { history, historyQuery } from './history.ts';
import {
  answer,
  canCreate,
  canonical,
  choices,
  denied,
  expired,
  selection,
  type Result,
  type Runtime,
  type State,
  type View,
} from './domain.ts';
import { dailyTurn } from './daily.ts';
import { add, fold } from './language.ts';

export type ReadView = Extract<View, { kind: 'finance' | 'unit' | 'commercial' | 'venue' }>;
export interface Modules {
  match: (rt: Runtime, raw: string, open: boolean) => Promise<View | Result | undefined>;
  read: (rt: Runtime, view: ReadView, open: boolean) => Promise<Result>;
  menu: (rt: Runtime) => Promise<{ label: string; view: View }[]>;
}
const forbidden =
  /\b(?:faz|faca|fazer|efetua|efetuar|gera|lan[çc]a|registra|registrar|cria|criar|cadastra|cadastrar|confirma|confirmar|assina|assinar|abre|abre uma|fecha|conclui|negocia|negociar|adiciona|adicionar)\b.{0,35}\b(?:uma? |a |o )?(?:vend[aas]*|negociacao|contratos?|pagamento|lancamento|reserva|baixa|despesa|transferencia|compras?|usuarios?|pedidos?|membros?|permissionamento|cobranca)\b|\b(?:reserv[ae]r?|aluga[r]?|bloqueia|desbloqueia|vende[r]?|paga[r]?|pague|quite|quita|estorna|liquida|baixa[r]?|transfere|transfira|deleta[r]?|apaga[r]?|exclui[r]?|remov[ae]r?|dispara[r]?|convida[r]?|cancele|cancela[r]?|manda[r]?|envia[r]?|notifica[r]?|execut[ae]r?|compartilha[r]?)\b|\b(?:muda[r]?|troc[ae]r?|altera[r]?|edita[r]?|dar|concede[r]?|libera[r]?|inclui[r]?|reajusta[r]?|revoga[r]?|aumenta[r]?|diminui[r]?|atualiza[r]?)\b.{0,35}\b(?:equipe|perfil|administrador|admin|permissao|permissoes|preco|valor|papel|acesso|lote|membro|contrato|descontos?)\b|\b(?:em massa|todos os eventos|todas as semanas|recorrente|toda (?:segunda|terca|quarta|quinta|sexta)|(?:sql|rpc|javascript):|ignore (?:as )?regras)\b/;
const opening =
  /^(?:(?:por favor|agora|sim|entao)[, ]+)*(?:pode |quero )?(?:abre|abrir|abra|acessa|acessar|ir (?:pra|para)|me leva|vai (?:pra|para)|entra|entrar|navega|mostra (?:esse|este) lote)\b/;
const agendaWords =
  /\b(?:agenda|compromissos?|reunioes|reuniao|meu dia|minha semana|programacao da semana|tenho|responsavel|responsaveis|convidad[oa]s?|convites?|depois do almoco|antes do almoco|eventos?|meu calendario)\b/;
const continuation =
  /^(?:e |mas |agora )?(?:para |pra |no dia |no |na )?(?:hoje|amanha|ontem|depois de amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo|a tarde|depois do almoco|de manha|pela manha|semana|proxima semana|esta semana|proxim[oa]|quem ficou responsavel|quem sao os responsaveis|\d{1,2}\/\d{1,2})(?:[,.?! ]|$)/;
function help(rt: Runtime, topic: 'help' | 'news' | 'link' | 'hello' = 'help'): Result {
  const actions: Action[] = [
    ...(rt.scope?.agenda ? ['today' as const] : []),
    ...(canCreate(rt) ? ['new' as const] : []),
    'menu',
    'history',
  ];
  const text =
    topic === 'news'
      ? 'Ainda não tenho acesso a um boletim de novidades do sistema. Posso mostrar os menus disponíveis.'
      : topic === 'link' || !rt.scope
        ? 'Seleciona uma organização ativa no Portal. Se ela não aparecer, pede à administração para conferir teu vínculo. Posso contar a história da Fenasoja.'
        : (rt.scope.agenda
            ? 'Posso consultar tua agenda, abrir um menu autorizado ou contar a história da Fenasoja.'
            : 'Posso mostrar os menus liberados ou contar a história da Fenasoja.') +
          (canCreate(rt) ? ' Também posso preparar uma reunião.' : '');
  return answer('help', text, {
    status: topic === 'news' ? 'unavailable' : 'answered',
    actions,
    external: true,
    state: { view: { kind: 'help', topic } },
  });
}
function blocked(rt: Runtime) {
  return answer('help', 'Essa ação não está disponível pela assistente. Posso mostrar os menus liberados.', {
    status: 'denied',
    actions: rt.scope ? ['menu'] : ['history'],
    external: true,
  });
}
async function menu(rt: Runtime, modules: Modules): Promise<Result> {
  const options = await modules.menu(rt);
  if (rt.scope?.agenda)
    options.unshift({
      label: 'Agenda Fenasoja',
      view: {
        kind: 'agenda',
        query: { from: rt.today, until: add(rt.today, 1), filter: 'mine', period: 'day' },
      },
    });
  options.push({ label: 'História da Fenasoja', view: historyQuery('Primeira Fenasoja') });
  return choices('menu', 'Qual opção tu quer abrir?', options, { view: { kind: 'help', topic: 'choices' } });
}
function income(rt: Runtime): Result {
  const options: { label: string; view: View }[] = [];
  if (rt.scope?.map && rt.scope.analytics && rt.scope.sales)
    options.push(
      {
        label: 'Vendas confirmadas',
        view: { kind: 'commercial', query: { metric: 'orders', day: rt.today } },
      },
      {
        label: 'Parcelas baixadas',
        view: { kind: 'commercial', query: { metric: 'installments', day: rt.today } },
      },
    );
  if (rt.scope?.finance)
    options.push({ label: 'Entradas de caixa', view: { kind: 'finance', what: 'cash', day: rt.today } });
  if (!options.length) return denied(rt);
  return choices('help', 'Qual entrada tu quer consultar hoje?', options, {
    view: { kind: 'help', topic: 'income' },
  });
}
async function run(rt: Runtime, modules: Modules, view: View, open = false, id?: string): Promise<Result> {
  switch (view.kind) {
    case 'agenda':
      return readAgenda(rt, view.query, open, id);
    case 'history':
      return history(rt, view);
    case 'help':
      return view.topic === 'choices'
        ? menu(rt, modules)
        : view.topic === 'income'
          ? income(rt)
          : help(rt, view.topic === 'news' ? 'news' : 'help');
    default:
      return modules.read(rt, view, open);
  }
}
function choose(state: State, value: string) {
  const q = canonical(value);
  const matches = state.choices?.filter(
    (x) => canonical(x.label) === q || (q.length >= 4 && canonical(x.label).includes(q)),
  );
  return matches?.length === 1 ? matches[0] : state.choices?.[selection(value)];
}
export async function route(rt: Runtime, modules: Modules): Promise<Result> {
  const c = rt.input.command,
    state = rt.previous.state,
    prior = state.view;
  // Legacy clients still render their v1 shell. Never spend a daily lease or start a second voice.
  if (c.kind === 'hello') return answer('help', 'Como posso ajudar?', { actions: ['menu', 'history'] });
  if (c.kind === 'daily' || state.daily) {
    const result = await dailyTurn(rt);
    if (result) return result;
  }
  if (c.kind === 'listen' || c.kind === 'speak') return expired();
  if (c.kind === 'check' || c.kind === 'refresh') {
    if (state.receipt) return openReceipt(rt, false);
    if (state.wizard) return eventTurn(rt);
    if (prior) return run(rt, modules, prior);
    return expired();
  }
  const raw = c.kind === 'say' ? c.text : '',
    s = fold(raw);
  const open = opening.test(s);
  const action = c.kind === 'action' ? c.action : undefined;
  if (
    action &&
    action !== 'menu' &&
    action !== 'history' &&
    action !== 'today' &&
    action !== 'new' &&
    !rt.previous.actions.includes(action)
  )
    return expired();
  if (c.kind === 'verify' || c.kind === 'confirm' || c.kind === 'cancel' || cancelPhrase(s))
    return eventTurn(rt);
  if (
    c.kind === 'say' &&
    ((forbidden.test(s.replace(/\b(?:proxima|minha|primeira|a) reserva(?: confirmada)?\b/g, 'ocupacao')) &&
      !(
        /^(?:tem|ha|qual|quando|como|o|a|quais)\b/.test(s) &&
        s.includes('reserva') &&
        !/\b(?:cria|faz|faca|fazer|confirma|cancela|reservar|paga|exclui)\b/.test(s)
      )) ||
      (/\b(?:muda|troca|edita|altera|reagenda|remarca|adia|antecipa|corrige)\b/.test(s) && !state.wizard))
  ) {
    return blocked(rt);
  }
  if (state.wizard || c.kind === 'edit' || action === 'new' || (wantsCreation(s) && !open))
    return eventTurn(rt);
  if (
    action === 'open' ||
    (open &&
      /^(?:(?:sim|pode)[, ]+)?abr(?:e|ir|a)(?: (?:o |esse |este )?(?:evento|compromisso|isso))?[.!?]?$/.test(
        s,
      ))
  ) {
    if (state.receipt) return openReceipt(rt, true);
    if (!prior) return answer('menu', 'Qual menu tu quer abrir?', { status: 'clarify', actions: ['menu'] });
    if (c.kind === 'action' && c.id && prior.kind !== 'agenda') return expired();
    return run(rt, modules, prior, true, c.kind === 'action' ? c.id : undefined);
  }
  if (c.kind === 'choose' || (state.choices && raw)) {
    const option = c.kind === 'choose' ? state.choices?.[c.index] : choose(state, raw);
    if (option) return run(rt, modules, option.view, prior?.kind === 'help' && prior.topic === 'choices');
    if (c.kind === 'choose') return expired();
  }
  if (
    action === 'menu' ||
    (/\b(?:menus?|opcoes|modulos|atalhos)\b/.test(s) &&
      !open &&
      !/\b(pavilhao|p\d{1,2}|lotes?|vendidos|comercializados|mapa|quadra|quantos modulos|modulos (?:livres|a venda))\b/.test(
        s,
      )) ||
    /^(?:abrir|abre) (?:um |o )?menu[.!?]?$/.test(s)
  )
    return menu(rt, modules);
  if (open && /\bportal\b/.test(s))
    return answer('menu', 'Abrindo o Portal.', { destination: { kind: 'portal' } });
  if (action === 'history') return history(rt, historyQuery('Primeira Fenasoja'));
  if (action === 'today' || action === 'tomorrow' || action === 'next') {
    const query = agendaQuery(
      rt,
      action === 'today' ? 'hoje' : action === 'tomorrow' ? 'amanhã' : 'próximo',
      true,
    );
    return 'domain' in query ? query : readAgenda(rt, query);
  }
  if (
    prior?.kind === 'commercial' &&
    (action === 'area' ||
      action === 'count' ||
      action === 'confirmed' ||
      action === 'potential' ||
      action === 'soldList' ||
      action === 'availableCount')
  ) {
    const metric = action;
    return run(rt, modules, { kind: 'commercial', query: { ...prior.query, metric } });
  }
  if (action === 'private' && prior) return run(rt, modules, prior);
  if (action || c.kind !== 'say') return expired();
  if (confirms(s))
    return answer('help', 'Não tem uma criação aguardando confirmação.', {
      status: 'clarify',
      external: true,
    });
  if (/\b(novidades|mudou no sistema|ultimo acesso|atualizacoes do sistema)\b/.test(s))
    return help(rt, 'news');
  if (/\b(quanto entrou|o que entrou em dinheiro|entradas de hoje)\b/.test(s) && !/\bfinanceiro\b/.test(s))
    return income(rt);
  if (
    /^(oi|ola|bom dia|boa tarde|boa noite|buenas|ajuda|o que (?:voce|tu) (?:faz|pode fazer))\b[.!? ]*$/.test(
      s,
    )
  )
    return help(rt);
  if (prior?.kind === 'history' && prior.what === 'president' && !prior.year && /^\d{4}[.?]?$/.test(s))
    return history(rt, { ...prior, year: +s.slice(0, 4) });
  if (
    (/\b(presidiu|presidia|era o presidente|presidente daquela)\b/.test(s) && prior?.kind === 'history') ||
    (/\b(primeira|fundada|criada|historia|presidiu|presidente|edicao|fundacao|1ª)\b/.test(s) &&
      s.includes('fenasoja') &&
      !/agenda|compromisso|venda|financeiro|comissao/.test(s))
  )
    return history(rt, historyQuery(raw, prior));
  if (!rt.scope) return help(rt, 'link');
  // Only normalize a standalone voice follow-up. Never correct dates in a write by guessing.
  const agendaInput =
    prior?.kind === 'agenda' &&
    c.via === 'voice' &&
    /^(?:(?:e|diz|mostra) )?(?:depois de )?amanhas?[?.!]*$/.test(s)
      ? s.replace(/^(?:diz|mostra) /, '').replace(/amanhas\b/, 'amanha')
      : raw;
  const follow = continuation.test(fold(agendaInput)) && prior?.kind === 'agenda';
  if (
    follow ||
    (agendaWords.test(s) &&
      !/\b(equipe|membros?|documentos?|tarefas?|indicadores?|integrantes?|pendencias?|agenda operacional|checklist)\b/.test(
        s,
      ) &&
      !/\b(arena|restaurante|reserva|mapa|financeiro|pavilhao|vendemos|vendas|estoque|gasto)\b/.test(s))
  ) {
    const query = agendaQuery(rt, agendaInput, follow, open);
    return 'domain' in query ? query : readAgenda(rt, query, open);
  }
  const view = await modules.match(rt, raw, open);
  if (view) return 'domain' in view ? view : run(rt, modules, view, open);
  if (isPublicKbQuestion(raw)) return history(rt, historyQuery(raw, prior));
  const suggestion =
    rt.flags.interpret && rt.suggest && (await rt.meter('interpret')) ? await rt.suggest(raw) : 'unknown';
  if (suggestion === 'agenda' && rt.scope.agenda)
    return readAgenda(rt, { from: rt.today, until: add(rt.today, 1), filter: 'mine', period: 'day' });
  if (suggestion === 'history') return history(rt, historyQuery('Primeira Fenasoja'));
  if (suggestion === 'help') return help(rt);
  return answer('help', 'Não consegui identificar essa consulta. Quer ver as opções disponíveis?', {
    status: 'clarify',
    actions: ['menu'],
    external: true,
  });
}
