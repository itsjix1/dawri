/**
 * Groups "Notify me" requests for the admin: one group per home/car type + city,
 * the most wanted first. Pure function; unit tests: ./__tests__/group-test.ts
 */
import type { AreaRequest, AreaRequestGroup } from './types';

export function groupAreaRequests(requests: AreaRequest[]): AreaRequestGroup[] {
  const groups = new Map<string, AreaRequestGroup>();
  for (const r of requests) {
    const key = `${r.asset_type}:${r.city}`;
    let g = groups.get(key);
    if (!g) {
      g = { assetType: r.asset_type, city: r.city, requests: [], areas: [], newest: r.created_at };
      groups.set(key, g);
    }
    g.requests.push(r);
    if (r.created_at > g.newest) g.newest = r.created_at;
  }
  for (const g of groups.values()) {
    // Districts by how often they were asked for (case-insensitive), keeping the first spelling.
    const counts = new Map<string, { name: string; n: number }>();
    for (const r of g.requests) {
      const area = r.area?.trim();
      if (!area) continue;
      const k = area.toLowerCase();
      counts.set(k, { name: counts.get(k)?.name ?? area, n: (counts.get(k)?.n ?? 0) + 1 });
    }
    g.areas = [...counts.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)).map((x) => x.name);
  }
  return [...groups.values()].sort(
    (a, b) => b.requests.length - a.requests.length || b.newest.localeCompare(a.newest),
  );
}
