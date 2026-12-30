import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { messages } from '../src/i18n.ts';
import { qaMessages } from '../src/qa-i18n.ts';

const globals = globalThis as Record<string, any>;
const names = ['window', 'document', 'localStorage', 'sessionStorage', 'matchMedia', '__BUILD_SHA__'];
const previous = Object.fromEntries(names.map((n) => [n, Object.getOwnPropertyDescriptor(globalThis, n)]));
const stored: Record<string, string> = {};
const define = (name: string, value: unknown) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });

beforeAll(() => {
  const storage = { getItem: (k: string) => stored[k] ?? null, setItem: () => {}, removeItem: () => {} };
  define('window', { location: { hash: '#/qa', origin: 'http://sapphire.test' } });
  define('document', { querySelector: () => ({ content: 'light dark' }) });
  define('localStorage', storage);
  define('sessionStorage', storage);
  define('matchMedia', () => ({ matches: false }));
  define('__BUILD_SHA__', '');
});

afterAll(() => {
  for (const name of names) {
    if (previous[name]) Object.defineProperty(globalThis, name, previous[name]);
    else delete globals[name];
  }
});

async function render(lang: 'es' | 'en') {
  stored['sapphire.lang'] = lang;
  const { App } = await import('../src/App.tsx');
  return renderToStaticMarkup(<App />);
}

describe('#/qa page', () => {
  test('es and en define the same keys with no empty text', () => {
    expect(Object.keys(qaMessages.es).sort()).toEqual(Object.keys(qaMessages.en).sort());
    for (const value of [...Object.values(qaMessages.es), ...Object.values(qaMessages.en)]) expect(value.length).toBeGreaterThan(0);
  });
  for (const lang of ['es', 'en'] as const) {
    test(`renders without a session in ${lang}`, async () => {
      const html = await render(lang);
      for (const id of ['qa-page', 'qa-build-sha', 'qa-accounts', 'qa-account-patient', 'qa-account-reception', 'qa-account-analyst', 'qa-reset', 'qa-dq-reader', 'qa-link']) {
        expect(html).toContain(`data-testid="${id}"`);
      }
      expect(html).toContain(qaMessages[lang].title);
      expect(html).toContain(messages[lang]['role.claims_analyst']);
      expect(html).toContain('Build: dev');
      expect(html).toContain('href="/api/docs"');
      expect(html).toContain('href="/api/openapi.json"');
      expect(html).toContain('dq-basic');
    });
  }
});
