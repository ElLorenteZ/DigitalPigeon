// Where the server's token comes from (ADR 0003): DP_TOKEN when set, so a bookmark survives a container restart;
// otherwise a random one per launch, as before.
import { describe, expect, test } from 'vitest';
import { resolveToken } from './token';

const random = () => 'r'.repeat(64);

describe('resolveToken', () => {
  test('without DP_TOKEN the token is random and not fixed', () => {
    expect(resolveToken({}, random)).toEqual({
      token: 'r'.repeat(64),
      fixed: false,
    });
  });

  test('an empty DP_TOKEN counts as unset', () => {
    expect(resolveToken({ DP_TOKEN: '' }, random)).toEqual({
      token: 'r'.repeat(64),
      fixed: false,
    });
  });

  test('DP_TOKEN of 32 or more characters is the token, and fixed', () => {
    const value = 'a1'.repeat(16);
    expect(resolveToken({ DP_TOKEN: value }, random)).toEqual({
      token: value,
      fixed: true,
    });
  });

  test('DP_TOKEN shorter than 32 characters is refused, naming the variable', () => {
    expect(() => resolveToken({ DP_TOKEN: 'x'.repeat(31) }, random)).toThrow(
      /DP_TOKEN/,
    );
  });

  // The token travels in `?token=` (where `+` decodes to a space) and in Set-Cookie (where `;` and spaces end the
  // value, and non-ASCII throws). Anything outside the URL- and cookie-safe set would lock the user out with a 403.
  test.each([
    ['base64 with + and /', 'ab+/'.repeat(11)],
    ['a semicolon', 'a'.repeat(32) + ';'],
    ['a space', 'a'.repeat(32) + ' '],
    ['non-ASCII', 'a'.repeat(32) + 'ż'],
    ['padding =', 'a'.repeat(32) + '='],
  ])(
    'DP_TOKEN with %s is refused, naming the allowed characters',
    (_, value) => {
      expect(() => resolveToken({ DP_TOKEN: value }, random)).toThrow(
        /DP_TOKEN.*A-Z a-z 0-9 _ -/,
      );
    },
  );

  test('DP_TOKEN of letters, digits, _ and - is accepted', () => {
    const value = 'Az09_-'.repeat(6);
    expect(resolveToken({ DP_TOKEN: value }, random).token).toBe(value);
  });
});
