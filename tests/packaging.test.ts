// Publish-time invariants (package.json / plugin.json / .mcp.json /
// server.json / the mcpb manifest schema), the manifest/README tool roster and
// the release-please version files, from the mcp-utils /test kit.
// plugin.json must declare its MCP config under `mcpServers` — an `mcp` key is
// silently ignored by Claude Code.
import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import { checkManifestRoster, checkPackaging, checkReleaseFiles } from '@chrischall/mcp-utils/test';
import { servedTools } from './_tools.js';

const ROOT = join(import.meta.dirname, '..');

describe('packaging', () => {
  it('passes the fleet packaging checks', () => {
    expect(checkPackaging({ root: ROOT })).toEqual([]);
  });

  // fleet-audit#813: the .mcpb manifest's tool list is what Claude Desktop
  // shows for the extension, so it must name exactly the registered tools.
  it('manifest.json and the README name exactly the served tools', async () => {
    expect(
      checkManifestRoster({ root: ROOT, registered: await servedTools(), readme: true, prefix: 'zillow' })
    ).toEqual([]);
  });

  it('every version-bearing file matches package.json and is in release-please extra-files', () => {
    expect(checkReleaseFiles({ root: ROOT, versionFiles: ['src/index.ts'] })).toEqual([]);
  });
});
