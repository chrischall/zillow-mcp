import { describe, it, expect, beforeAll } from 'vitest';
import { expectMintHintContract, listRegisteredTools, mintHintReport } from '@chrischall/mcp-utils/test';
import type { ZillowClient } from '../src/client.js';
import { buildTools } from '../src/registrars.js';
import { SessionRegistry } from '../src/sessions.js';

/**
 * Context-group hints (`_meta.mint`), asserted on `tools/list` — what a host
 * sees — for the exact registrar list index.ts serves, so a new tool cannot
 * skip the decision. The host-contract rules are mcp-utils' kit; the intent
 * table below is this repo's decision. The brief view is pinned in
 * tests/brief.test.ts.
 */
const client = {} as ZillowClient;

/** The tools each intent covers — this table is the assertion. */
const EXPECTED_BY_INTENT: Record<string, string[]> = {
  lookup: [
    'zillow_bulk_get',
    'zillow_compare_properties',
    'zillow_get_by_address',
    'zillow_get_market_report',
    'zillow_get_price_history',
    'zillow_get_property',
    'zillow_get_property_photos',
    'zillow_get_saved_homes',
    'zillow_get_tax_history',
    'zillow_get_zestimate_history',
    'zillow_resolve_addresses',
    'zillow_search_properties',
    'zillow_sweep_area',
  ],
  'whats-new': ['zillow_get_saved_searches'],
  other: [
    'zillow_calculate_affordability',
    'zillow_calculate_mortgage',
    'zillow_estimate_rent_vs_buy',
    'zillow_get_session_context',
    'zillow_register_session',
    'zillow_set_active_session',
  ],
};

let tools: Awaited<ReturnType<typeof listRegisteredTools>>;
beforeAll(async () => {
  const sessions = new SessionRegistry();
  tools = await listRegisteredTools(buildTools(sessions).map((register) => (server) => register(server, client)));
});

describe('_meta.mint on tools/list', () => {
  it('every hint meets the host contract, in the home group', () => {
    expectMintHintContract(tools, { prefix: 'zillow', domain: 'home' });
  });

  it('every tool but the healthcheck declares the intent in the table', () => {
    const byIntent = Object.fromEntries(
      Object.entries(mintHintReport(tools, { prefix: 'zillow' }).byIntent).map(([k, v]) => [k, [...v].sort()]),
    );
    expect(byIntent).toEqual(EXPECTED_BY_INTENT);
  });

  it('the healthcheck joins no group (spec D4)', () => {
    expect(tools.find((t) => t.name === 'zillow_healthcheck')?._meta?.mint).toBeUndefined();
  });

  it('saved searches is the one canonical read: whats-new, no subject, no range', () => {
    expect(mintHintReport(tools, { prefix: 'zillow' }).canonical).toEqual(['zillow_get_saved_searches']);
    expect(tools.find((t) => t.name === 'zillow_get_saved_searches')?._meta?.mint).toEqual({
      domain: 'home',
      intent: 'whats-new',
      canonical: true,
      aliases: ['new listings', 'saved searches', 'house hunting', 'homes for sale'],
    });
  });

  it('the calculators carry the money aliases', () => {
    for (const name of ['zillow_calculate_mortgage', 'zillow_calculate_affordability']) {
      expect(tools.find((t) => t.name === name)?._meta?.mint, name).toEqual({
        domain: 'home',
        intent: 'other',
        aliases: ['mortgage', 'monthly payment', 'afford', 'home loan', 'rent or buy'],
      });
    }
  });
});
