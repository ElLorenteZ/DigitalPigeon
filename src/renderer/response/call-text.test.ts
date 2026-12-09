import { describe, expect, it } from 'vitest';
import { authKey, msText, sentTo, shortId, statusClass } from './call-text';

describe('authKey', () => {
  it('names no auth', () => {
    expect(authKey(null)).toBe('no auth');
  });

  it('writes a long credential after a known scheme as the scheme and its last four characters', () => {
    expect(
      authKey({
        header: 'Authorization',
        value: 'Bearer eyJhbGciOiJIUzI1NiJ9.a91f',
      }),
    ).toBe('Bearer …a91f');
  });

  it('shows no character of a short credential', () => {
    expect(authKey({ header: 'Authorization', value: 'Basic dXNlcjpw' })).toBe(
      'Basic …',
    );
    expect(authKey({ header: 'Authorization', value: 'Bearer A' })).toBe(
      'Bearer …',
    );
    expect(authKey({ header: 'Cookie', value: 'session=x' })).toBe('Cookie …');
  });

  it('treats an unknown first word as part of the credential', () => {
    expect(
      authKey({ header: 'Authorization', value: 'hunter2 0123456789abcd' }),
    ).toBe('…abcd');
  });

  it('never shows the first pairs of a cookie header', () => {
    expect(
      authKey({ header: 'Cookie', value: 'sid=abc; tok=SECRETVALUE1234' }),
    ).toBe('Cookie …1234');
  });
});

describe('msText', () => {
  it('writes milliseconds below one second and seconds from there', () => {
    expect(msText(7.4)).toBe('7 ms');
    expect(msText(999)).toBe('999 ms');
    expect(msText(1500)).toBe('1.5 s');
    expect(msText(999.7)).toBe('1.0 s');
  });
});

describe('sentTo', () => {
  it('names the host of an absolute address', () => {
    expect(sentTo('http://127.0.0.1:4380/api/x?api_key=SECRET')).toBe(
      '127.0.0.1:4380',
    );
  });

  it('shows an address that does not parse without its query and fragment', () => {
    expect(sentTo('example.com/x?api_key=SECRET#frag')).toBe('example.com/x');
    expect(sentTo('example.com/x#api_key=SECRET')).toBe('example.com/x');
  });

  it('shows an address with no host without its user info', () => {
    expect(sentTo('user:pass@example.com/x?k=1')).toBe('example.com/x');
  });
});

describe('statusClass', () => {
  it('colours only 2xx as success; 1xx and 3xx are informational', () => {
    expect(statusClass(101)).toBe('info');
    expect(statusClass(103)).toBe('info');
    expect(statusClass(200)).toBe('ok');
    expect(statusClass(299)).toBe('ok');
    expect(statusClass(304)).toBe('info');
    expect(statusClass(404)).toBe('warn');
    expect(statusClass(503)).toBe('err');
  });
});

describe('shortId', () => {
  it('writes a long id as its first 8 and last 4 characters, as the breadcrumb of screen 02 does', () => {
    expect(shortId('672e04b1d2f3a4b5c6d7c3a9')).toBe('672e04b1…c3a9');
    expect(shortId('abc')).toBe('abc');
  });
});
