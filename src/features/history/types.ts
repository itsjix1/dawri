import type { ISODate } from '@/features/maintenance/dates';
import type { AssetType, TaskTrigger } from '@/features/maintenance/types';

export type PerformedBy = 'self' | 'technician' | 'workshop';
export const PERFORMED_BY: PerformedBy[] = ['self', 'technician', 'workshop'];

/** Mirrors `public.maintenance_logs` (the columns the app reads). */
export type MaintenanceLog = {
  id: string;
  asset_id: string;
  task_id: string | null;
  template_id: string | null;
  booking_id?: string | null;
  /** Set for unplanned repairs; planned ones show the template's title. */
  title: string | null;
  performed_at: ISODate;
  odometer_km: number | null;
  cost_iqd: number | null;
  performed_by: PerformedBy;
  notes: string | null;
  created_at: string;
};

/** A log with what's needed to show it in a list. */
export type LogWithContext = MaintenanceLog & {
  template: { title_ar: string; title_en: string; trigger: TaskTrigger } | null;
  asset: { id: string; name: string; type: AssetType };
};

/** What the add / edit forms send. */
export type LogInput = {
  title: string | null;
  performedAt: ISODate;
  km: number | null;
  costIqd: number | null;
  performedBy: PerformedBy;
  notes: string | null;
};
