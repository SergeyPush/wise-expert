import { beforeEach, describe, expect, it } from 'vitest';

// в node-окружении localStorage нет — простой стаб в памяти
const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  clear: () => store.clear(),
} as unknown as Storage;
import { captureUtm, getStoredUtm, parseUtm, UTM_TTL_MS } from './utm.utils';

describe('parseUtm', () => {
  it('берёт только известные непустые ключи', () => {
    expect(
      parseUtm('?utm_source=google&utm_medium=cpc&utm_term=&foo=bar&gclid=abc'),
    ).toEqual({ utm_source: 'google', utm_medium: 'cpc', gclid: 'abc' });
  });
  it('ловит iOS-замены gclid', () => {
    expect(parseUtm('?gbraid=g1&wbraid=w1')).toEqual({ gbraid: 'g1', wbraid: 'w1' });
  });
  it('пусто без меток', () => {
    expect(parseUtm('?page=2')).toEqual({});
  });
});

describe('captureUtm / getStoredUtm', () => {
  beforeEach(() => localStorage.clear());

  it('сохраняет и отдаёт метки', () => {
    captureUtm('?utm_source=google&utm_campaign=fop', 1000);
    expect(getStoredUtm(2000)).toEqual({ utm_source: 'google', utm_campaign: 'fop' });
  });
  it('заход без меток не затирает старые', () => {
    captureUtm('?utm_source=google', 1000);
    captureUtm('', 2000);
    expect(getStoredUtm(3000)).toEqual({ utm_source: 'google' });
  });
  it('новые метки целиком заменяют старые', () => {
    captureUtm('?utm_source=google&utm_campaign=a', 1000);
    captureUtm('?utm_source=facebook', 2000);
    expect(getStoredUtm(3000)).toEqual({ utm_source: 'facebook' });
  });
  it('протухшие метки не отдаёт', () => {
    captureUtm('?utm_source=google', 0);
    expect(getStoredUtm(UTM_TTL_MS + 1)).toEqual({});
  });
  it('битый storage — пустой объект', () => {
    localStorage.setItem('wx_utm', '{oops');
    expect(getStoredUtm()).toEqual({});
  });
});
