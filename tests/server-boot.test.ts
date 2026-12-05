// End-to-end boot guard: spawns the REAL built artifact (the npm bin, and the
// bundle alone with no node_modules — the .mcpb runtime) and runs the
// handshake an MCP host runs at install time. package.json `bin` IS
// dist/bundle.js: the build is `tsc --noEmit` plus the bundle.
import { join } from 'node:path';
import { defineServerBootSuite } from '@chrischall/mcp-utils/test';

defineServerBootSuite({
  root: join(import.meta.dirname, '..'),
  bin: 'dist/bundle.js',
  minTools: 20, // a floor: PR CI runs the branch merged with main
  mustInclude: ['zillow_healthcheck', 'zillow_search_properties', 'zillow_get_saved_searches'],
  // Keep the boot off the shared fleet port (37149) so it can never disturb —
  // or be disturbed by — a real bridge on this machine.
  env: { ZILLOW_WS_PORT: '39736' },
});
