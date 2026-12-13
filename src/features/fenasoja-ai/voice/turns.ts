const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
export function joinSegments(previous: string, next: string) {
  const a = previous.trim().split(/\s+/),
    b = next.trim().split(/\s+/);
  if (!previous.trim()) return next.trim();
  if (!next.trim()) return previous.trim();
  for (let n = Math.min(a.length, b.length); n >= 1; n--) {
    if (normalize(a.slice(-n).join(' ')) === normalize(b.slice(0, n).join(' ')))
      return [...a.slice(0, -n), ...b].join(' ');
  }
  return previous.trim() + ' ' + next.trim();
}
export function incomplete(s: string) {
  const phrase = normalize(s);
  return (
    /\b(?:das|as|ate|com|e|mas|ali|vincula|amanha das|para|de|depois|entre|ah|quer dizer|na verdade)$/.test(
      phrase,
    ) ||
    /\b(?:das|entre) (?:\d{1,2}(?:h\d{0,2})?|[a-z]+)(?: e (?:meia|\d{1,2}|[a-z]+))?$/.test(phrase) ||
    /\b(?:com o|com a|e o|e a|na casa|da comissao|comissao|responsavel|expo|soja)$/.test(phrase)
  );
}
export function looksLikeEcho(text: string, said: string) {
  const heard = normalize(text),
    voice = normalize(said);
  if (!voice || !heard) return false;
  if ((' ' + voice + ' ').includes(' ' + heard + ' ')) return true;
  const words = heard.split(' ').filter((w) => w.length >= 3);
  const known = new Set(voice.split(' '));
  return words.length >= 4 && words.filter((x) => known.has(x)).length / words.length > 0.8;
}
export interface Heard {
  text: string;
  turn?: string;
  clean: boolean;
}
export interface Source {
  turn?: string;
  clean: boolean;
  said: string;
}
export class Segments {
  private tail = '';
  private preview = '';
  private first: Source | null = null;
  private detected = false;
  private timeout?: ReturnType<typeof setTimeout>;
  private recent = { at: -Infinity, text: '' };
  constructor(
    private source: () => Source,
    private partial: (s: string) => void,
    private final: (h: Heard) => void,
  ) {}
  start(detected = true) {
    this.first ??= this.source();
    this.detected ||= detected;
    clearTimeout(this.timeout);
  }
  read(text: string, stable: boolean) {
    const now = performance.now();
    text = text.trim().slice(0, 800);
    if (!text) {
      if (stable && this.tail) this.queue();
      return;
    }
    if (!this.first && now - this.recent.at < 1800 && normalize(text) === this.recent.text) return;
    this.start(false);
    if (stable && this.first && !this.first.clean && looksLikeEcho(text, this.first.said)) {
      this.reset();
      return;
    }
    this.preview = joinSegments(this.tail, text);
    this.partial(this.preview);
    if (!stable) return;
    this.tail = this.preview;
    this.queue();
  }
  private queue() {
    clearTimeout(this.timeout);
    this.timeout = setTimeout(
      () => {
        const text = this.tail;
        const first = this.first;
        const detected = this.detected;
        this.reset();
        if (!text || !first || first.turn !== this.source().turn) return;
        this.recent = { at: performance.now(), text: normalize(text) };
        this.final({ text, turn: first.turn, clean: detected && first.clean });
      },
      incomplete(this.tail) ? 1950 : 330,
    );
  }
  reset() {
    clearTimeout(this.timeout);
    this.first = null;
    this.detected = false;
    this.tail = '';
    this.preview = '';
    this.partial('');
  }
}
