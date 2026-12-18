// The srcdoc an HTML body is previewed with (ADR 0005), and how much of a paged body it holds.

// The frame's own policy, first in its document, so Preview loads nothing from any origin whatever the page's CSP is:
// `npm run dev` sends none, and the production CSP admits `img-src 'self'`, which let a body's relative <img> reach
// the app's server (code review 2, html-response-preview). It only adds restrictions; the production CSP still applies.
export const PREVIEW_POLICY =
  "default-src 'none'; img-src data:; style-src 'unsafe-inline'";

// The policy, then a <base target="_blank">, which turns a plain link click into a popup the sandbox blocks. Both can
// precede a doctype: a srcdoc document is never in quirks mode (HTML, "iframe srcdoc document"; e2e/bodies.spec.ts).
export function previewDocument(text: string): string {
  // The decoder keeps a leading byte order mark (body-view.tsx, textDecoder). After the prefix it would be a text node,
  // which opens <body> and puts the page's <head> content in the body (code review, html-response-preview).
  const body = text.startsWith('\uFEFF') ? text.slice(1) : text;
  return `<meta http-equiv="Content-Security-Policy" content="${PREVIEW_POLICY}"><base target="_blank">${body}`;
}

// The most of a paged body Preview renders: joining every page loaded would meet V8's string limit, and a srcdoc of
// hundreds of MB stalls the renderer long before that (code review 2). Code shows the rest.
export const PREVIEW_MAX_CHARS = 16 * 1024 * 1024;

/** The loaded pages joined up to `limit` characters; `capped` when more text was loaded than that. */
export function previewPages(
  pages: readonly string[],
  limit: number = PREVIEW_MAX_CHARS,
): { text: string; capped: boolean } {
  const parts: string[] = [];
  let length = 0;
  for (const page of pages) {
    if (length + page.length > limit) {
      parts.push(page.slice(0, limit - length));
      return { text: parts.join(''), capped: true };
    }
    parts.push(page);
    length += page.length;
  }
  return { text: parts.join(''), capped: false };
}
