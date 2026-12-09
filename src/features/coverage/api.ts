import type { AssetType } from '@/features/maintenance/types';
import { run } from '@/lib/request';
import { supabase } from '@/lib/supabase';

import type { AreaRequest } from './types';

/** Does at least one active, verified technician work on this asset type in this city? */
export async function isServiceAvailable(assetType: AssetType, city: string): Promise<boolean> {
  return run<boolean>(supabase.rpc('is_service_available', { p_asset_type: assetType, p_city: city }));
}

/** "Notify me": saved for the admin. Asking again for the same city just updates it. */
export async function requestAreaNotification(input: {
  assetType: AssetType;
  city: string;
  area: string | null;
  serviceId: string | null;
}): Promise<void> {
  await run(
    supabase.rpc('request_area_notification', {
      p_asset_type: input.assetType,
      p_city: input.city,
      p_area: input.area,
      p_service_id: input.serviceId,
    }),
  );
}

// ------------------------------------------------------------------------------ admin
type Row = Omit<AreaRequest, 'profile'> & {
  profile: AreaRequest['profile'] | NonNullable<AreaRequest['profile']>[];
};

/** Open requests with the person's name and phone (admins can read all profiles). */
export async function listOpenAreaRequests(): Promise<AreaRequest[]> {
  const rows = await run<Row[]>(
    supabase
      .from('area_requests')
      .select('*, profile:profiles(full_name, phone)')
      .eq('status', 'open')
      .order('created_at', { ascending: false })
      .limit(500),
  );
  return rows.map((r) => ({ ...r, profile: Array.isArray(r.profile) ? (r.profile[0] ?? null) : r.profile }));
}

/** A technician now covers this city: mark everyone waiting for it as handled. */
export async function handleAreaRequests(assetType: AssetType, city: string): Promise<number> {
  return run<number>(supabase.rpc('admin_handle_area_requests', { p_asset_type: assetType, p_city: city }));
}
