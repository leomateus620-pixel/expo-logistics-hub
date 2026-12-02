interface CalendarEvent {
  title: string;
  description: string;
  source: string;
  url: string;
}

const holidaySource = 'https://legis.sigepe.gov.br/sigepe-bgp-ws-legis/legis-service/download/?id=0026440285-ALPDF%2F2025#page=1';

function holiday(title: string): CalendarEvent {
  return { title, description: 'Feriado nacional.', source: 'Portaria MGI 11.460/2025', url: holidaySource };
}

export const renewalCalendarContext: Partial<Record<string, readonly CalendarEvent[]>> = {
  '2026-10-04': [{
    title: 'Primeiro turno das eleições gerais',
    description: 'A votação ocorreu em todo o país para cargos do Executivo e do Legislativo.',
    source: 'Tribunal Superior Eleitoral',
    url: 'https://www.tse.jus.br/comunicacao/radio/2026/Outubro/fato-ou-boato-justica-eleitoral-totaliza-e-divulga-os-resultados-no-mesmo-dia-da-eleicao',
  }],
  '2026-10-12': [holiday('Nossa Senhora Aparecida')],
  '2026-10-20': [{
    title: 'Vencimento do DAS do Simples Nacional',
    description: 'Prazo para recolhimento referente à apuração de setembro de 2026.',
    source: 'Agenda Tributária da Receita Federal',
    url: 'https://www.gov.br/receitafederal/pt-br/assuntos/agenda-tributaria/2026/Outubro/dia-20-10-2026',
  }],
  '2026-10-25': [{
    title: 'Segundo turno das eleições presidenciais',
    description: 'O país voltou às urnas no segundo turno para a Presidência.',
    source: 'Tribunal Superior Eleitoral',
    url: 'https://www.tse.jus.br/comunicacao/noticias/2026/Outubro/envio-rapido-de-boletins-de-urna-garante-totalizacao-recorde-no-2o-turno',
  }],
  '2026-11-02': [holiday('Finados')],
  '2026-11-04': [{
    title: 'Decisão do Copom sobre a Selic',
    description: 'O Copom manteve a taxa Selic em 13,75% ao ano na reunião de 3 e 4 de novembro.',
    source: 'Banco Central · Ata da 282ª reunião',
    url: 'https://www.bcb.gov.br/content/copom/atascopom/Copom282-not20261104282.pdf',
  }],
  '2026-11-15': [holiday('Proclamação da República')],
  '2026-11-20': [holiday('Dia Nacional de Zumbi e da Consciência Negra')],
  '2026-11-23': [{
    title: 'Vencimento do DAS do Simples Nacional',
    description: 'Prazo para recolhimento referente à apuração de outubro de 2026.',
    source: 'Agenda Tributária da Receita Federal',
    url: 'https://www.gov.br/receitafederal/pt-br/assuntos/agenda-tributaria/2026/Novembro/dia-23-11-2026',
  }],
  '2026-11-27': [{
    title: 'Black Friday',
    description: 'Data de promoções no varejo. O Procon RS organizou atendimento ao consumidor nos dias 26 e 27.',
    source: 'Procon RS',
    url: 'https://procon.rs.gov.br/unidade-movel-do-procon-rs-atendera-consumidores-em-porto-alegre-durante-a-black-friday',
  }],
};
