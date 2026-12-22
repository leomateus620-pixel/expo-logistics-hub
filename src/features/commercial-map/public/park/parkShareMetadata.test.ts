import { describe, expect, it } from 'vitest';
import { parkShareHead } from './parkShareMetadata';

const content = (key: string) => {
  const entry = parkShareHead().meta.find((meta) => ('property' in meta ? meta.property : 'name' in meta ? meta.name : undefined) === key);
  return entry && 'content' in entry ? entry.content : undefined;
};

describe('prévia do link do parque', () => {
  it('apresenta o parque em 3D, nunca o sistema de gestão', () => {
    const head = parkShareHead();
    expect(head.meta).toContainEqual({ title: 'Parque FENASOJA em 3D' });
    expect(content('og:title')).toBe('Parque FENASOJA em 3D');
    expect(content('og:site_name')).toBe('Parque FENASOJA em 3D');
    expect(JSON.stringify(head)).not.toMatch(/Gestão Operacional|gestão operacional/);
  });

  it('aponta para o endereço do mapa e traz imagem ampla própria', () => {
    expect(content('og:url')).toBe('https://mapafenasoja.com/parque-completo');
    expect(parkShareHead().links).toContainEqual({ rel: 'canonical', href: 'https://mapafenasoja.com/parque-completo' });
    expect(content('twitter:card')).toBe('summary_large_image');
    expect(content('og:image')).toMatch(/^https:\/\/mapafenasoja\.com\/.+parque-fenasoja-3d\.jpg$/);
  });
});
