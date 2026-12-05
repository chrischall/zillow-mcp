// The full served `tools/list` (annotations, schemas, `_meta`), built from the
// registrar list src/index.ts serves (src/registrars.ts) — so the shared
// registrars (realty-core calculators, the mcp-utils session trio, the bridge
// healthcheck) are checked exactly as a client sees them.
import { vi } from 'vitest';
import { listRegisteredTools } from '@chrischall/mcp-utils/test';
import type { ZillowClient } from '../src/client.js';
import { buildTools } from '../src/registrars.js';
import { SessionRegistry } from '../src/sessions.js';

export const mockClient = {
  fetchHtml: vi.fn(),
  fetchJson: vi.fn(),
} as unknown as ZillowClient;

export function servedTools() {
  return listRegisteredTools(
    buildTools(new SessionRegistry()).map((register) => (server) => register(server, mockClient))
  );
}
