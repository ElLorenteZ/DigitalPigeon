import { describe, expect, it } from 'vitest';
import { statusClass } from './call-text';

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
