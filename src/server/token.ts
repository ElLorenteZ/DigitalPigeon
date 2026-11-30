// Where the server's token comes from (ADR 0003). DP_TOKEN, when set, is the token, so the bookmark
// http://127.0.0.1:<port>/?token=<DP_TOKEN> survives a container restart; it must be at least 32 characters so it stays
// unguessable. Without it the token is random per launch, as on the host.
const MIN_LENGTH = 32;

export interface ResolvedToken {
  token: string;
  /** True when the token came from DP_TOKEN: it is a stored secret and must not be printed. */
  fixed: boolean;
}

export function resolveToken(
  env: Record<string, string | undefined>,
  random: () => string,
): ResolvedToken {
  const value = env.DP_TOKEN;
  if (!value) return { token: random(), fixed: false };
  if (value.length < MIN_LENGTH) {
    throw new Error(
      `DP_TOKEN must be at least ${MIN_LENGTH} characters (it has ${value.length}). Generate one with: openssl rand -hex 32`,
    );
  }
  // `?token=` decodes `+` to a space, and Set-Cookie ends the value at `;` or a space and throws on non-ASCII: any
  // other character would lock the user out with a 403 or a 500.
  if (!/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error(
      'DP_TOKEN may contain only A-Z a-z 0-9 _ - (base64 output has + / =). Generate one with: openssl rand -hex 32',
    );
  }
  return { token: value, fixed: true };
}
