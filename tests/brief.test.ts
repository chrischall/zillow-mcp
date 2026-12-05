// The context-groups `view: "brief"` rung on the one canonical read,
// zillow_get_saved_searches: one `name — date — status` line per search,
// inside the untrusted envelope (mcp-utils' briefResult) as `data: string[]`.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ZillowClient } from '../src/client.js';
import { buildTools } from '../src/registrars.js';
import { SessionRegistry } from '../src/sessions.js';
import { createTestHarness, parseToolResult } from './helpers.js';

const mockFetchHtml = vi.fn();
const client = { fetchHtml: mockFetchHtml } as unknown as ZillowClient;

type Listed = {
  name: string;
  inputSchema: { properties?: Record<string, { enum?: unknown[]; description?: string }> };
  _meta?: { mint?: Record<string, unknown> };
};

interface BriefEnvelope {
  untrusted_content: true;
  note: string;
  data: string[];
}

async function harness() {
  const sessions = new SessionRegistry();
  return createTestHarness((server) => {
    for (const register of buildTools(sessions)) register(server, client);
  });
}

function htmlWith(pageProps: Record<string, unknown>): string {
  return `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
    props: { pageProps },
  })}</script>`;
}

async function brief(savedSearches: unknown[]): Promise<BriefEnvelope> {
  mockFetchHtml.mockResolvedValue(htmlWith({ savedSearches }));
  const h = await harness();
  const result = await h.callTool('zillow_get_saved_searches', { view: 'brief' });
  await h.close();
  expect(result.isError).toBeFalsy();
  return parseToolResult<BriefEnvelope>(result);
}

const BRIEF_LINE = /^.+ — (\d{4}-\d{2}-\d{2}|no date) — .+$/;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('MCP_USER_TZ', 'UTC');
  return () => vi.unstubAllEnvs();
});

describe('zillow_get_saved_searches view: brief', () => {
  it('offers view: full | brief and names every status a line can carry', async () => {
    const h = await harness();
    const { tools } = await h.client.listTools();
    await h.close();
    const t = (tools as Listed[]).find((x) => x.name === 'zillow_get_saved_searches')!;
    expect(t.inputSchema.properties?.view?.enum).toEqual(['full', 'brief']);
    const desc = t.inputSchema.properties?.view?.description ?? '';
    for (const status of ['N new', 'no new listings', 'new count unknown']) {
      expect(desc, status).toContain(status);
    }
    // Callers must be told the brief answer's real shape: a JSON untrusted
    // envelope whose `data` holds the lines, with dates in the user's zone.
    expect(desc).toContain('untrusted envelope');
    expect(desc).toContain('`data`');
    expect(desc).toContain("user's time zone");
    expect(desc).toContain('MCP_USER_TZ');
  });

  it("reads the last update as a date in the user's time zone, not UTC", async () => {
    vi.stubEnv('MCP_USER_TZ', 'America/New_York');
    const env = await brief([
      { id: 1, name: 'Late update', newCount: 1, updatedAt: '2026-10-31T02:00:00Z', searchQueryState: {} },
    ]);
    expect(env.data).toEqual(['Late update — 2026-10-30 — 1 new']);
  });

  it('answers one shaped line ≤ 120 chars per search, in the untrusted envelope', async () => {
    const env = await brief([
      { id: 1, name: 'Lakeside 3 bed', newCount: 4, updatedAt: '2026-10-30T14:00:00Z', searchQueryState: {} },
      { id: 2, name: 'Downtown condos', newCount: 0, searchQueryState: {} },
      { id: 3, name: 'x'.repeat(200), updatedAt: 1793404800000, filterState: {} },
    ]);
    expect(env.untrusted_content).toBe(true);
    expect(env.data).toHaveLength(3);
    for (const line of env.data) {
      expect(line.length, line).toBeLessThanOrEqual(120);
      expect(line, line).toMatch(BRIEF_LINE);
    }
  });

  it('names the search, its last update and the new-listing count', async () => {
    const env = await brief([
      { id: 1, name: 'Lakeside 3 bed', newCount: 4, updatedAt: '2026-10-30T14:00:00Z', searchQueryState: {} },
      { id: 2, name: 'Downtown condos', newCount: 0, searchQueryState: {} },
      { id: 3, updatedAt: 'not a date', filterState: {} },
    ]);
    expect(env.data).toEqual([
      'Lakeside 3 bed — 2026-10-30 — 4 new',
      'Downtown condos — no date — no new listings',
      '(unnamed search) — no date — new count unknown',
    ]);
  });

  it('an empty saved-search list answers the single `-- none` note, not an error', async () => {
    expect((await brief([])).data).toEqual(['-- none']);
  });

  it('a search named like a note, or starting with a backslash, is escaped with one leading backslash', async () => {
    const env = await brief([
      { id: 1, name: '-- none', newCount: 2, searchQueryState: {} },
      { id: 2, name: '\\server share', newCount: 0, searchQueryState: {} },
      { id: 3, name: '--tight', newCount: 0, searchQueryState: {} },
    ]);
    expect(env.data).toEqual([
      '\\-- none — no date — 2 new',
      '\\\\server share — no date — no new listings',
      '--tight — no date — no new listings',
    ]);
  });

  it('an escaped long name is still cut so the whole line stays ≤ 120 chars', async () => {
    const env = await brief([{ id: 1, name: `-- ${'y'.repeat(200)}`, newCount: 1, searchQueryState: {} }]);
    const [line] = env.data;
    expect(line!.length).toBe(120);
    expect(line!.startsWith('\\-- yyy')).toBe(true);
    expect(line!.endsWith('… — no date — 1 new')).toBe(true);
  });

  it('view omitted keeps the full JSON answer', async () => {
    mockFetchHtml.mockResolvedValue(
      htmlWith({ savedSearches: [{ id: 1, name: 'Lakeside 3 bed', newCount: 4, searchQueryState: {} }] }),
    );
    const h = await harness();
    const result = await h.callTool('zillow_get_saved_searches', {});
    await h.close();
    const parsed = parseToolResult<Array<Record<string, unknown>>>(result);
    expect(parsed[0]).toMatchObject({ id: '1', name: 'Lakeside 3 bed', new_count: 4 });
  });
});
