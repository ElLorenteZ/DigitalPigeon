// Screen 09 gives each environment a dot of its own colour. No colour is stored, so the dot takes one of five palette
// colours by a hash of the name: a name keeps its colour across reloads and list changes (environment-pill, D1).
const PALETTE = ['violet', 'warn', 'err', 'info', 'ok'] as const;
export type EnvironmentColour = (typeof PALETTE)[number];

export function environmentColour(name: string): EnvironmentColour {
  let hash = 0;
  for (const char of name)
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  return PALETTE[hash % PALETTE.length] ?? 'violet';
}
