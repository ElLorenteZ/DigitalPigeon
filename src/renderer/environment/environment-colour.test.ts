import { describe, expect, it } from 'vitest';
import { environmentColour } from './environment-colour';

describe('environmentColour', () => {
  it('gives a name the same colour every time, from the palette', () => {
    const colours = ['violet', 'warn', 'err', 'info', 'ok'];
    for (const name of ['local', 'staging', 'production', 'ąę', '']) {
      expect(environmentColour(name)).toBe(environmentColour(name));
      expect(colours).toContain(environmentColour(name));
    }
  });

  it('spreads different names over more than one colour', () => {
    const names = ['local', 'staging', 'production', 'dev', 'qa', 'uat'];
    expect(new Set(names.map(environmentColour)).size).toBeGreaterThan(1);
  });
});
