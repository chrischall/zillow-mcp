// Every `// x-release-please-version` annotation in src/ must match
// package.json's version (the shared versionSyncTest walks src for them).
import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import { versionSyncTest } from '@chrischall/mcp-utils/test';

const ROOT = join(import.meta.dirname, '..');

describe('version sync', () => {
  it('every `x-release-please-version` annotation matches package.json', () => {
    const mismatches = versionSyncTest({ srcDir: join(ROOT, 'src'), pkgPath: join(ROOT, 'package.json') });
    expect(mismatches, mismatches.join('\n')).toEqual([]);
  });
});
