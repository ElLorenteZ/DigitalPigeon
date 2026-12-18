// The encoding an HTML response body is read with (fix-preview-review-nits), in the order browsers use: a byte order
// mark, then the Content-Type charset parameter, then a <meta> within the first 1024 bytes, then UTF-8. A declared
// label no TextDecoder knows (new TextDecoder throws RangeError) is skipped, as browsers skip it, and reported, so the
// body can say so. Only the start of the bytes is read; the body is not parsed.

export interface HtmlCharset {
  /** The TextDecoder encoding name to decode with. */
  encoding: string;
  /** Where the encoding came from. */
  source: 'bom' | 'header' | 'meta' | 'default';
  /** The first declared label no decoder knows, skipped on the way to `encoding`. */
  unknown: string | null;
}

const PRESCAN_BYTES = 1024;
const COMMENT = /<!--[\s\S]*?(?:-->|$)/g;
const META_TAG = /<meta\b([^>]*)>?/gi;
const ATTRIBUTE = /([^\s=/>]+)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
const CONTENT_CHARSET = /charset\s*=\s*["']?\s*([^\s"';]+)/i;

// A <meta> cannot declare UTF-16 (the markup it sits in was readable as ASCII) or x-user-defined; browsers read UTF-8
// and windows-1252 instead. Applied to the label: Node's TextDecoder does not know x-user-defined at all.
const META_OVERRIDES: Record<string, string> = {
  'utf-16le': 'utf-8',
  'utf-16be': 'utf-8',
};
const metaLabel = (label: string) =>
  label.trim().toLowerCase() === 'x-user-defined' ? 'windows-1252' : label;

// The decoder's own name for a label, or null when no decoder knows it.
function encodingOf(label: string): string | null {
  try {
    return new TextDecoder(label).encoding;
  } catch {
    return null;
  }
}

function bomEncoding(bytes: Uint8Array): string | null {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf)
    return 'utf-8';
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return 'utf-16be';
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return 'utf-16le';
  return null;
}

// The charset parameter of a Content-Type value, parsed as multipartBoundary parses its boundary (multipart.ts).
function headerCharset(
  headers: readonly (readonly [string, string])[],
): string | null {
  const value = headers.find(
    ([name]) => name.toLowerCase() === 'content-type',
  )?.[1];
  if (value === undefined) return null;
  for (const param of value.split(';').slice(1)) {
    const eq = param.indexOf('=');
    if (eq === -1 || param.slice(0, eq).trim().toLowerCase() !== 'charset')
      continue;
    let label = param.slice(eq + 1).trim();
    if (label.length >= 2 && label.startsWith('"') && label.endsWith('"'))
      label = label.slice(1, -1);
    return label === '' ? null : label;
  }
  return null;
}

// A <meta>'s charset, read as the HTML prescan reads it: comments are skipped; a `charset` attribute counts, and so does
// `charset=` inside `content` when `http-equiv` is Content-Type (code review, fix-preview-review-nits).
function metaCharset(bytes: Uint8Array): string | null {
  // latin1 maps each byte to one character, so ASCII markup reads the same whatever the encoding.
  const head = String.fromCharCode(...bytes.subarray(0, PRESCAN_BYTES)).replace(
    COMMENT,
    '',
  );
  for (const [, inside = ''] of head.matchAll(META_TAG)) {
    const attributes = new Map<string, string>();
    for (const [, name = '', double, single, bare] of inside.matchAll(
      ATTRIBUTE,
    )) {
      const key = name.toLowerCase();
      if (!attributes.has(key))
        attributes.set(key, (double ?? single ?? bare ?? '').trim());
    }
    const charset = attributes.get('charset');
    if (charset) return charset;
    if (attributes.get('http-equiv')?.toLowerCase() === 'content-type') {
      const declared = CONTENT_CHARSET.exec(
        attributes.get('content') ?? '',
      )?.[1];
      if (declared) return declared;
    }
  }
  return null;
}

export function htmlCharset(
  headers: readonly (readonly [string, string])[],
  firstBytes: Uint8Array,
): HtmlCharset {
  const bom = bomEncoding(firstBytes);
  if (bom !== null) return { encoding: bom, source: 'bom', unknown: null };
  let unknown: string | null = null;
  const header = headerCharset(headers);
  if (header !== null) {
    const encoding = encodingOf(header);
    if (encoding !== null) return { encoding, source: 'header', unknown: null };
    unknown = header;
  }
  const meta = metaCharset(firstBytes);
  if (meta !== null) {
    const encoding = encodingOf(metaLabel(meta));
    if (encoding !== null) {
      return {
        encoding: META_OVERRIDES[encoding] ?? encoding,
        source: 'meta',
        unknown,
      };
    }
    unknown ??= meta;
  }
  return { encoding: 'utf-8', source: 'default', unknown };
}
