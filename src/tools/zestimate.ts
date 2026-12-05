import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/server';
import type { ZillowClient } from '../client.js';
import { minifiedResult, toIsoDateUtc } from '@chrischall/mcp-utils';
import { fetchPropertyRecord, zpidSchema } from './properties.js';
import { seriesAvailabilityNote } from './series-note.js';
import { homeMeta } from './hints.js';

/**
 * Zillow embeds Zestimate history inside the property record under
 * `homeValueChartData` (array of `{ points: [...] }` series).
 *
 * `priceHistory` is deliberately NOT used as a fallback (fleet-audit#290):
 * its entries are list prices, price cuts, sales and rental listings, not
 * Zestimates, and presenting them as a valuation trend misleads. When the
 * chart is absent the tool returns an empty series with an explanatory
 * note pointing at zillow_get_price_history instead.
 *
 * The record is fetched through the shared `fetchPropertyRecord` (the SSR
 * `/homedetails/` scrape) — the same source every other property tool
 * uses, so the chart fields arrive on the one `__NEXT_DATA__` property
 * object without a second fetch.
 */

export interface ZestimatePoint {
  date: string;
  value: number;
  rent?: number;
}

interface RawHomeValuePoint {
  x?: number; // unix ms
  y?: number; // value
  date?: string;
  value?: number;
}

interface RawHomeValueChart {
  points?: RawHomeValuePoint[];
  name?: string;
}

interface RawPropertyWithCharts {
  homeValueChartData?: RawHomeValueChart[];
  priceHistory?: unknown[];
  rentValueChartData?: RawHomeValueChart[];
}

function pointsFromChart(chart: RawHomeValueChart | undefined): ZestimatePoint[] {
  if (!chart?.points) return [];
  return chart.points
    .map((p) => {
      const date =
        p.date ??
        (typeof p.x === 'number'
          ? toIsoDateUtc(new Date(p.x))
          : undefined);
      const value = p.value ?? p.y;
      if (!date || typeof value !== 'number') return null;
      return { date, value };
    })
    .filter((p): p is ZestimatePoint => p !== null);
}

export function extractZestimateHistory(raw: RawPropertyWithCharts): ZestimatePoint[] {
  const this_home =
    raw.homeValueChartData?.find((c) => c.name === 'This home') ??
    raw.homeValueChartData?.[0];
  const value_points = pointsFromChart(this_home);

  if (value_points.length > 0) {
    const rent_series =
      raw.rentValueChartData?.find((c) => c.name === 'This home') ??
      raw.rentValueChartData?.[0];
    const rent_points = pointsFromChart(rent_series);
    const rent_by_date = new Map(rent_points.map((p) => [p.date, p.value]));
    return value_points.map((p) => ({
      ...p,
      ...(rent_by_date.has(p.date) ? { rent: rent_by_date.get(p.date) } : {}),
    }));
  }
  return [];
}

export function registerZestimateTools(
  server: McpServer,
  client: ZillowClient
): void {
  server.registerTool(
    'zillow_get_zestimate_history',
    {
      _meta: homeMeta('lookup', { aliases: ['zestimate', 'home value', 'house worth', 'value history'] }),
      title: 'Get Zestimate history for a property',
      description:
        "Historical Zestimate values for a property by zpid or homedetails URL. Returns a time series of {date, value, rent?} entries (rent included when Zillow has a rent Zestimate for the property). Note: zillow_get_property returns only the *current* Zestimate as a scalar — call this tool when you need the trend. For some listings (commonly non-Showcase) Zillow renders the trend client-side and omits it from the server-rendered page; then `points` is empty and an explanatory `note` is returned — distinct from a genuine no-history. Read-only; safe to call repeatedly.",
      annotations: {
        title: 'Get Zestimate history for a property',
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: true,
      },
      inputSchema: z.object({
        zpid: zpidSchema
          .optional()
          .describe('Zillow Property ID. Provide either zpid or url.'),
        url: z
          .string()
          .optional()
          .describe(
            'Zillow homedetails URL (or path). Provide either zpid or url.'
          ),
      }),
    },
    async ({ zpid, url }) => {
      if (zpid === undefined && !url) {
        throw new Error(
          'zillow_get_zestimate_history: must provide either zpid or url'
        );
      }
      const { raw } = await fetchPropertyRecord(client, { zpid, url });
      const withCharts = raw as RawPropertyWithCharts;
      const series = extractZestimateHistory(withCharts);
      const baseNote = seriesAvailabilityNote({
        empty: series.length === 0,
        sourcePresent: withCharts.homeValueChartData !== undefined,
        kind: 'Zestimate history',
      });
      const note =
        baseNote && withCharts.homeValueChartData === undefined && withCharts.priceHistory?.length
          ? `${baseNote} This listing does carry listing/sale price events — see zillow_get_price_history (those are prices, not Zestimates).`
          : baseNote;
      return minifiedResult({
        zpid: String(raw.zpid ?? zpid ?? ''),
        points: series,
        ...(note ? { note } : {}),
      });
    }
  );
}
