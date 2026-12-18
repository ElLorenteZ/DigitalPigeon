import { describe, expect, test } from 'vitest';
import {
  PREVIEW_POLICY,
  previewDocument,
  previewPages,
} from './preview-document';

const PREFIX = `<meta http-equiv="Content-Security-Policy" content="${PREVIEW_POLICY}"><base target="_blank">`;

describe('previewDocument', () => {
  test('the frame gets its own policy, then the base element, then the body; a doctype included (a srcdoc document is never in quirks mode)', () => {
    expect(previewDocument('<p>hi</p>')).toBe(`${PREFIX}<p>hi</p>`);
    expect(previewDocument('<!DOCTYPE html><p>x</p>')).toBe(
      `${PREFIX}<!DOCTYPE html><p>x</p>`,
    );
  });

  test('the policy loads nothing from any origin: no default source, data: images and inline styles only', () => {
    expect(PREVIEW_POLICY).toBe(
      "default-src 'none'; img-src data:; style-src 'unsafe-inline'",
    );
  });

  test('a leading byte order mark is dropped, so it does not open the body before the head', () => {
    expect(previewDocument('\uFEFF<!DOCTYPE html><p>x</p>')).toBe(
      `${PREFIX}<!DOCTYPE html><p>x</p>`,
    );
    expect(previewDocument('\uFEFF')).toBe(PREFIX);
  });

  test('a byte order mark later in the body is kept', () => {
    expect(previewDocument('<p>a\uFEFFb</p>')).toBe(`${PREFIX}<p>a\uFEFFb</p>`);
  });
});

describe('previewPages', () => {
  test('pages within the limit are joined whole', () => {
    expect(previewPages(['ab', 'cd'], 4)).toEqual({
      text: 'abcd',
      capped: false,
    });
    expect(previewPages([], 4)).toEqual({ text: '', capped: false });
  });

  test('pages past the limit are cut at the limit, and say so', () => {
    expect(previewPages(['ab', 'cd', 'ef'], 3)).toEqual({
      text: 'abc',
      capped: true,
    });
    expect(previewPages(['abcdef'], 3)).toEqual({ text: 'abc', capped: true });
  });

  test('a page that ends exactly at the limit is not capped until more follows', () => {
    expect(previewPages(['ab', 'c'], 3)).toEqual({
      text: 'abc',
      capped: false,
    });
    expect(previewPages(['ab', 'c', 'd'], 3)).toEqual({
      text: 'abc',
      capped: true,
    });
  });
});
