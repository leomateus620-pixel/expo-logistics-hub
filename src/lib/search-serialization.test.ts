import { expect, it } from 'vitest';
import { parsePlainSearch, stringifyPlainSearch } from './search-serialization';

it('keeps query strings exactly as links already use them', () => {
  expect(stringifyPlainSearch({ campanha: '2028', ecossistema: 'memorial' })).toBe('?campanha=2028&ecossistema=memorial');
  expect(parsePlainSearch('?campanha=2028&area=pavilhao-13')).toEqual({ campanha: '2028', area: 'pavilhao-13' });
  expect(stringifyPlainSearch(parsePlainSearch('?tag=a&tag=b'))).toBe('?tag=a&tag=b');
  expect(stringifyPlainSearch({})).toBe('');
});
