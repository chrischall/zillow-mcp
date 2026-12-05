import type { McpServer } from '@modelcontextprotocol/server';
import type { ToolServerLike } from '@chrischall/realty-core';
import { mintMeta, withMintMeta, type MintMeta } from '@chrischall/mcp-utils/mint';

/**
 * Context-group hints, published on each tool as `_meta.mint` (the mcp-host
 * contract, held in `@chrischall/mcp-utils/mint`): which canonical group a
 * tool belongs to, what kind of ask it answers, and the everyday words its
 * name and description lack. Inert data to any other client.
 *
 * Every zillow tool is in the `home` group. Exactly one read is canonical —
 * `zillow_get_saved_searches` for `whats-new` ("anything new on my saved
 * searches?"), which is the only what's-new/due/on question Zillow answers.
 * No tool declares a `subject`: nothing here can LIST a person's subjects at
 * start (a saved search is a query, not a person, property or account), so
 * the contract's subject enum has nothing honest to publish.
 */
export const homeMeta = mintMeta('home');

/** What people say when they mean a listing or a property on Zillow. */
export const PROPERTY_ALIASES = ['house', 'home', 'listing', 'property', 'real estate'];

/** What people say when they mean the money side of buying a home. */
export const MONEY_ALIASES = ['mortgage', 'monthly payment', 'afford', 'home loan', 'rent or buy'];

/**
 * `server` as the `ToolServerLike` realty-core's calculator registrars take,
 * with `hint` merged into the `_meta` of the one tool they register.
 * realty-core's `registerMortgageTool` / `registerAffordabilityTool` take no
 * `_meta` option yet; this adapter goes once they do.
 */
export function withHint(server: McpServer, hint: MintMeta): ToolServerLike {
  return {
    registerTool: (name, config, handler) =>
      (server.registerTool as (n: string, c: unknown, h: unknown) => unknown)(
        name,
        { ...config, _meta: withMintMeta((config as { _meta?: Record<string, unknown> })._meta, hint) },
        handler
      ),
  };
}
