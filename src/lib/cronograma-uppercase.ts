/**
 * Padrão da Agenda Fenasoja: todo texto livre (título, descrição, local, observações)
 * é gravado em maiúsculo, mesmo que digitado em minúsculo.
 * Links e e-mails ficam como foram digitados, porque maiúsculas quebram o endereço.
 */
const PROTECTED = /(https?:\/\/\S+|www\.\S+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)/gi;

export function toAgendaUppercase<T extends string | null | undefined>(value: T): T {
  if (typeof value !== 'string') return value;
  return value
    .split(PROTECTED)
    .map((part, index) => (index % 2 === 1 ? part : part.toLocaleUpperCase('pt-BR')))
    .join('') as T;
}

/** Devolve uma cópia com os campos indicados em maiúsculo; campos ausentes continuam ausentes. */
export function uppercaseAgendaFields<T extends object>(source: T, fields: readonly (keyof T)[]): T {
  const next = { ...source };
  for (const field of fields) {
    const value = next[field];
    if (typeof value === 'string') next[field] = toAgendaUppercase(value) as T[keyof T];
  }
  return next;
}
