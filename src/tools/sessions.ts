import type { McpServer } from '@modelcontextprotocol/server';
import { registerSessionTools as registerSharedSessionTools } from '@chrischall/mcp-utils/session';
import type { SessionRegistry } from '../sessions.js';
import { homeMeta } from './hints.js';

/**
 * MCP tool surface for the session registry (`src/sessions.ts`).
 *
 * - `zillow_register_session` — adds (or refreshes) an authenticated
 *   session. (Issue #47.)
 * - `zillow_set_active_session` — mark which registered session is the
 *   current account label (label only — see `routing` below). (Issue #47.)
 * - `zillow_get_session_context` — returns the full registry plus
 *   `active_session_id`. (Issue #48.)
 *
 * Tools that touch account-scoped data (`zillow_get_saved_homes`,
 * `zillow_get_saved_searches`) accept an optional `session_id`
 * parameter — wired through their own registrations in saved.ts.
 *
 * The trio is the fleet-shared `registerSessionTools` from
 * `@chrischall/mcp-utils/session`, bound to the `zillow` prefix. It's
 * wrapped here (rather than called directly in index.ts) so the
 * `zillow`-specific prefix lives in one place and the existing
 * `(server, registry)` call sites stay unchanged. mcp-utils >= 3.13 takes
 * the `_meta` hint and the annotation overrides as options, replacing the
 * two Proxies over `server.registerTool` that used to patch them in.
 */
export function registerSessionTools(
  server: McpServer,
  registry: SessionRegistry
): void {
  registerSharedSessionTools(server, registry, {
    prefix: 'zillow',
    serviceLabel: 'Zillow',
    // Nothing in zillow-mcp reads the registry to route a request — every
    // call rides the one bound browser tab — so the descriptions must not
    // promise routing (fleet-audit#1092).
    routing: 'label-only',
    labelOnlyNote:
      'Every zillow tool call goes through whichever browser tab the ContextMint Bridge ' +
      'extension is signed into; to read a different account, sign that tab into it.',
    // One hint for the trio (the shared option takes one `_meta`): all three
    // read or write only process-local, label-only bookkeeping — nothing at
    // zillow.com — so `other`, as in redfin, homes and compass.
    _meta: homeMeta('other'),
    // The two writes, classified by the inverse test. The shared registrar
    // sets `readOnlyHint: false` but no `destructiveHint`, which the spec
    // defaults to TRUE. Neither is destructive: they touch only the
    // process-local, label-only registry (nothing routes on it, nothing
    // reaches another person, a restart clears it), and the one piece of
    // prior state either replaces — which session is active — is restored
    // by `zillow_set_active_session`.
    annotations: {
      register: { destructiveHint: false },
      setActive: { destructiveHint: false },
    },
  });
}
