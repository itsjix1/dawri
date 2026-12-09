import { groupAreaRequests } from '../group';
import type { AreaRequest } from '../types';

const req = (id: string, asset_type: 'home' | 'car', city: string, area: string | null, created_at: string): AreaRequest => ({
  id,
  user_id: `u${id}`,
  asset_type,
  service_id: null,
  city,
  area,
  status: 'open',
  created_at,
});

describe('groupAreaRequests', () => {
  it('groups by type + city, most wanted first, districts by popularity', () => {
    const groups = groupAreaRequests([
      req('1', 'home', 'basra', 'Ashar', '2026-12-01'),
      req('2', 'home', 'basra', ' ashar ', '2026-12-03'),
      req('3', 'home', 'basra', 'Jazaer', '2026-12-02'),
      req('4', 'car', 'basra', null, '2026-12-05'),
      req('5', 'home', 'erbil', 'Ankawa', '2026-12-04'),
    ]);
    expect(groups.map((g) => `${g.assetType}:${g.city}:${g.requests.length}`)).toEqual([
      'home:basra:3',
      'car:basra:1', // same size as Erbil, but newer
      'home:erbil:1',
    ]);
    expect(groups[0].areas).toEqual(['Ashar', 'Jazaer']);
    expect(groups[0].newest).toBe('2026-12-03');
    expect(groups[1].areas).toEqual([]);
  });

  it('handles no requests', () => {
    expect(groupAreaRequests([])).toEqual([]);
  });
});
