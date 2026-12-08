import type { TaskDraft } from '@/features/maintenance/types';
import { emitDataChanged } from '@/lib/data-events';
import { run } from '@/lib/request';
import { supabase } from '@/lib/supabase';

import type { Asset, AssetInput, CarDetails, HomeDetails } from './types';

const ASSET_SELECT = '*, home_details(*), car_details(*)';

type AssetRow = Omit<Asset, 'home_details' | 'car_details'> & {
  home_details: HomeDetails | HomeDetails[] | null;
  car_details: CarDetails | CarDetails[] | null;
};

/** The API may return a 1-to-1 relation as an object or a one-item list. */
function one<T>(value: T | T[] | null): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function toAsset(row: AssetRow): Asset {
  return { ...row, home_details: one(row.home_details), car_details: one(row.car_details) };
}

export async function listAssets(): Promise<Asset[]> {
  const rows = await run<AssetRow[]>(
    supabase.from('assets').select(ASSET_SELECT).order('created_at', { ascending: true }),
  );
  return rows.map(toAsset);
}

export async function getAsset(id: string): Promise<Asset> {
  const row = await run<AssetRow>(supabase.from('assets').select(ASSET_SELECT).eq('id', id).single());
  return toAsset(row);
}

/** Creates the asset, its details and its first tasks in one database transaction. */
export async function createAsset(input: AssetInput, tasks: TaskDraft[]): Promise<string> {
  const id = await run<string>(
    supabase.rpc('create_asset', {
      p_type: input.type,
      p_name: input.name.trim(),
      p_details: input.details,
      p_tasks: tasks,
    }),
  );
  emitDataChanged();
  return id;
}

/** Saves the name and details. (Task changes are handled by syncTasksForAsset.) */
export async function updateAsset(asset: Asset, input: AssetInput): Promise<void> {
  if (input.name.trim() !== asset.name) {
    await run(supabase.from('assets').update({ name: input.name.trim() }).eq('id', asset.id));
  }
  if (input.type === 'home') {
    await run(supabase.from('home_details').update(input.details).eq('asset_id', asset.id));
  } else {
    const odometerChanged = input.details.odometer_km !== asset.car_details?.odometer_km;
    await run(
      supabase
        .from('car_details')
        .update({
          ...input.details,
          ...(odometerChanged ? { odometer_updated_at: new Date().toISOString() } : {}),
        })
        .eq('asset_id', asset.id),
    );
  }
  emitDataChanged();
}

/** Deleting an asset also deletes its details and tasks (database cascade). */
export async function deleteAsset(id: string): Promise<void> {
  await run(supabase.from('assets').delete().eq('id', id));
  emitDataChanged();
}

/** Records a newer odometer reading (never goes backwards). */
export async function raiseOdometer(assetId: string, currentKm: number, newKm: number): Promise<void> {
  if (newKm <= currentKm) return;
  await run(
    supabase
      .from('car_details')
      .update({ odometer_km: newKm, odometer_updated_at: new Date().toISOString() })
      .eq('asset_id', assetId),
  );
  emitDataChanged();
}
