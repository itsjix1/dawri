/**
 * Admin-only Supabase calls. The database checks is_admin() on every one of them
 * (RLS policies for services/templates, the admin_* functions for the rest).
 */
import { BOOKING_SELECT } from '@/features/bookings/api';
import { OPEN_STATUSES } from '@/features/bookings/rules';
import type { Booking } from '@/features/bookings/types';
import type { MaintenanceTemplate } from '@/features/maintenance/types';
import { emitDataChanged } from '@/lib/data-events';
import { run } from '@/lib/request';
import { supabase } from '@/lib/supabase';

import type { ServiceValues, TechnicianValues, TemplateValues } from './forms';
import type { AdminService, AdminTechnician, BookingFilter } from './types';

// ---------------------------------------------------------------------------------- overview
export type AdminCounts = { unassigned: number; open: number; unverified: number; services: number; applications: number; areaRequests: number };

async function count(query: PromiseLike<{ count: number | null; error: unknown }>): Promise<number> {
  const { count: n, error } = await query;
  if (error) throw error;
  return n ?? 0;
}

export async function getAdminCounts(): Promise<AdminCounts> {
  const [unassigned, open, unverified, services, applications, areaRequests] = await Promise.all([
    count(supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('status', 'pending')),
    count(supabase.from('bookings').select('id', { count: 'exact', head: true }).in('status', OPEN_STATUSES)),
    count(
      supabase.from('technician_profiles').select('id', { count: 'exact', head: true }).eq('is_verified', false),
    ),
    count(supabase.from('services').select('id', { count: 'exact', head: true }).eq('is_active', true)),
    count(
      supabase.from('technician_applications').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    ),
    count(supabase.from('area_requests').select('id', { count: 'exact', head: true }).eq('status', 'open')),
  ]);
  return { unassigned, open, unverified, services, applications, areaRequests };
}

// ---------------------------------------------------------------------------------- services
type ServiceRow = Omit<AdminService, 'template_ids'> & { service_templates: { template_id: string }[] };

const toService = ({ service_templates, ...s }: ServiceRow): AdminService => ({
  ...s,
  template_ids: service_templates.map((l) => l.template_id),
});

export async function listAllServices(): Promise<AdminService[]> {
  const rows = await run<ServiceRow[]>(
    supabase.from('services').select('*, service_templates(template_id)').order('asset_type').order('sort_order'),
  );
  return rows.map(toService);
}

export async function getService(id: string): Promise<AdminService> {
  return toService(
    await run<ServiceRow>(supabase.from('services').select('*, service_templates(template_id)').eq('id', id).single()),
  );
}

/** Creates (id = null) or updates a service and the tasks it covers. Prices of existing bookings never change. */
export async function saveService(id: string | null, values: ServiceValues): Promise<string> {
  const { template_ids, ...row } = values;
  const saved = id
    ? await run<{ id: string }>(supabase.from('services').update(row).eq('id', id).select('id').single())
    : await run<{ id: string }>(supabase.from('services').insert(row).select('id').single());

  const current = await run<{ template_id: string }[]>(
    supabase.from('service_templates').select('template_id').eq('service_id', saved.id),
  );
  const have = new Set(current.map((l) => l.template_id));
  const remove = [...have].filter((t) => !template_ids.includes(t));
  const add = template_ids.filter((t) => !have.has(t));
  if (remove.length > 0) {
    await run(supabase.from('service_templates').delete().eq('service_id', saved.id).in('template_id', remove));
  }
  if (add.length > 0) {
    await run(supabase.from('service_templates').insert(add.map((template_id) => ({ service_id: saved.id, template_id }))));
  }
  return saved.id;
}

// ---------------------------------------------------------------------------------- templates
export async function listAllTemplates(): Promise<MaintenanceTemplate[]> {
  return run<MaintenanceTemplate[]>(
    supabase.from('maintenance_templates').select('*').order('asset_type').order('sort_order'),
  );
}

export async function getTemplate(id: string): Promise<MaintenanceTemplate> {
  return run<MaintenanceTemplate>(supabase.from('maintenance_templates').select('*').eq('id', id).single());
}

/** New intervals apply the next time a task is done (existing due dates stay). */
export async function updateTemplate(id: string, values: TemplateValues): Promise<void> {
  await run(supabase.from('maintenance_templates').update(values).eq('id', id).select('id').single());
  emitDataChanged();
}

// ---------------------------------------------------------------------------------- technicians
type TechnicianRow = Omit<AdminTechnician, 'full_name' | 'open_jobs'> & {
  // A one-to-one embed; the typed client calls it a list, so accept both.
  profile: ProfileBit | ProfileBit[] | null;
};
type ProfileBit = { full_name: string; role: string };
const first = (p: ProfileBit | ProfileBit[] | null): ProfileBit | null => (Array.isArray(p) ? (p[0] ?? null) : p);

export async function listTechnicians(): Promise<AdminTechnician[]> {
  const [rows, jobs] = await Promise.all([
    run<TechnicianRow[]>(
      supabase
        .from('technician_profiles')
        .select('id, phone, specialties, cities, areas, is_verified, is_active, rating_avg, rating_count, profile:profiles(full_name, role)')
        .order('created_at'),
    ),
    run<{ technician_id: string }[]>(
      supabase.from('bookings').select('technician_id').in('status', ['assigned', 'accepted', 'on_the_way']),
    ),
  ]);
  return rows
    .filter((r) => first(r.profile)?.role === 'technician')
    .map(({ profile, ...r }) => ({
      ...r,
      full_name: first(profile)?.full_name ?? '',
      open_jobs: jobs.filter((j) => j.technician_id === r.id).length,
    }));
}

export async function getTechnician(id: string): Promise<AdminTechnician> {
  const found = (await listTechnicians()).find((t) => t.id === id);
  if (!found) throw new Error('TECHNICIAN_NOT_FOUND');
  return found;
}

/** Turns an existing (non-guest) account into an unverified technician. */
export async function addTechnician(email: string): Promise<string> {
  return run<string>(supabase.rpc('admin_add_technician', { p_email: email.trim() }));
}

export async function updateTechnician(id: string, v: TechnicianValues): Promise<void> {
  await run(
    supabase.rpc('admin_update_technician', {
      p_id: id,
      p_full_name: v.full_name,
      p_phone: v.phone,
      p_specialties: v.specialties,
      p_cities: v.cities,
      p_areas: v.areas,
      p_is_verified: v.is_verified,
      p_is_active: v.is_active,
    }),
  );
}

/** Back to a normal customer account; their not-yet-accepted jobs go to others. */
export async function removeTechnician(id: string): Promise<void> {
  await run(supabase.rpc('admin_remove_technician', { p_id: id }));
}

// ---------------------------------------------------------------------------------- bookings
/** The newest bookings first (at most 200), filtered on the server. */
export async function listAllBookings(filter: BookingFilter): Promise<Booking[]> {
  let query = supabase.from('bookings').select(BOOKING_SELECT).order('created_at', { ascending: false }).limit(200);
  if (filter === 'open') query = query.in('status', OPEN_STATUSES);
  else if (filter === 'unassigned') query = query.eq('status', 'pending');
  else if (filter !== 'all') query = query.eq('status', filter);
  return run<Booking[]>(query);
}

export async function assignBooking(id: string, technicianId: string, reason: string | null): Promise<void> {
  await run(supabase.rpc('assign_booking', { p_booking_id: id, p_technician_id: technicianId, p_note: reason }));
}

export async function cancelBookingAsAdmin(id: string, reason: string): Promise<void> {
  await run(supabase.rpc('set_booking_status', { p_booking_id: id, p_status: 'cancelled', p_note: reason.trim() }));
}
