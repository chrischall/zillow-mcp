// Resolve the localhost WebSocket port the fetchproxy bridge binds.
//
// ZILLOW_WS_PORT is read through mcp-utils' hardened `readPortEnv` (trimmed;
// blank / 'undefined' / 'null' / unsubstituted `${...}` placeholders count as
// unset; junk, non-integers and out-of-range values yield undefined), so a
// typo can no longer reach the transport as NaN (fleet-audit#916). A value
// that is set but unusable is reported on stderr — stdout belongs to the
// stdio JSON-RPC stream — and the bridge falls back to its default.
//
// With no override the port stays UNSET, so @fetchproxy/server applies its own
// `FETCHPROXY_WS_PORT ?? 37149` default; `effectivePort` mirrors that for the
// banner only.
import { readEnvVar, readPortEnv, type EnvSource } from '@chrischall/mcp-utils';
import { FETCHPROXY_DEFAULT_PORT } from '@chrischall/mcp-utils/fetchproxy';

const ENV_KEY = 'ZILLOW_WS_PORT';

export interface ResolvedWsPort {
  /** The validated override, or undefined when unset/invalid. */
  port: number | undefined;
  /** The port the bridge will actually listen on (for display). */
  effectivePort: number;
}

export function resolveWsPort(
  env: EnvSource = process.env,
  warn: (message: string) => void = (m) => console.error(m)
): ResolvedWsPort {
  const port = readPortEnv(ENV_KEY, undefined, { env });
  const fallback = readPortEnv('FETCHPROXY_WS_PORT', FETCHPROXY_DEFAULT_PORT, { env });
  if (port === undefined && readEnvVar(ENV_KEY, { env }) !== undefined) {
    warn(
      `[zillow-mcp] Ignoring ${ENV_KEY}: expected an integer port in 1-65535; ` +
        `using the default ${fallback}.`
    );
  }
  return { port, effectivePort: port ?? fallback };
}
