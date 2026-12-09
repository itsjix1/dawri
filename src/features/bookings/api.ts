import type { AssetType } from '@/features/maintenance/types';
import { emitDataChanged } from '@/lib/data-events';
import { run } from '@/lib/request';
import { supabase } from '@/lib/supabase';

import { OPEN_STATUSES } from './rules';
import type { Booking, BookingEvent, BookingInput, BookingStatus, Service, TechnicianRating } from './types';

type ServiceRow = Omit<Service, 'template_ids'> & { service_templates: { template_id: string }[] };

/** Active services for an asset type, with the maintenance tasks each one covers. */
export async function listServices(assetType: AssetType): Promise<Service[]> {
  const rows = await run<ServiceRow[]>(
    supabase
      .from('services')
      .select('*, service_templates(template_id)')
      .eq('asset_type', assetType)
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
  );
  return rows.map(({ service_templates, ...service }) => ({
    ...service,
    template_ids: service_templates.map((link) => link.template_id),
  }));
}

/** Creates the booking; the database picks a technician straight away if one fits. */
export async function createBooking(input: BookingInput): Promise<string> {
  const id = await run<string>(
    supabase.rpc('create_booking', {
      p_asset_id: input.assetId,
      p_task_id: input.taskId,
      p_service_id: input.serviceId,
      p_date: input.date,
      p_slot: input.slot,
      p_city: input.city,
      p_area: input.area.trim(),
      p_address: input.address.trim(),
      p_phone: input.phone.trim(),
      p_notes: input.notes,
    }),
  );
  return id;
}

export const BOOKING_SELECT = '*, service:services(title_ar, title_en, duration_minutes)';

/** The customer's bookings (newest first). */
export async function listMyBookings(customerId: string): Promise<Booking[]> {
  return run<Booking[]>(
    supabase
      .from('bookings')
      .select(BOOKING_SELECT)
      .eq('customer_id', customerId)
      .order('created_at', { ascending: false }),
  );
}

/** The technician's jobs (soonest first). */
export async function listJobs(technicianId: string): Promise<Booking[]> {
  return run<Booking[]>(
    supabase
      .from('bookings')
      .select(BOOKING_SELECT)
      .eq('technician_id', technicianId)
      .order('scheduled_date', { ascending: true })
      .order('created_at', { ascending: true }),
  );
}

/** One booking with its timeline (oldest event first). */
export async function getBooking(id: string): Promise<Booking> {
  const booking = await run<Booking>(
    supabase
      .from('bookings')
      .select(
        `${BOOKING_SELECT}, events:booking_events(*), rating:ratings(stars, comment, created_at), technician:technician_profiles(rating_avg, rating_count)`,
      )
      .eq('id', id)
      .single(),
  );
  const events = [...(booking.events ?? [])].sort((a: BookingEvent, b: BookingEvent) =>
    a.created_at.localeCompare(b.created_at),
  );
  // One-to-one embeds can come back as an object or a one-item list.
  const one = <T,>(value: T | T[] | null | undefined): T | null =>
    Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
  return { ...booking, events, rating: one(booking.rating), technician: one(booking.technician) };
}

/** The customer rates a finished job once (1–5 stars, optional comment). */
export async function rateBooking(id: string, stars: number, comment: string | null): Promise<void> {
  await run(supabase.rpc('rate_booking', { p_booking_id: id, p_stars: stars, p_comment: comment }));
}

/** A technician's own rating summary (for the Jobs screen). */
export async function getMyTechnicianRating(technicianId: string): Promise<TechnicianRating | null> {
  const rows = await run<TechnicianRating[]>(
    supabase.from('technician_profiles').select('rating_avg, rating_count').eq('id', technicianId).limit(1),
  );
  return rows[0] ?? null;
}

/** An open booking for this task, if there is one (to show "Already booked"). */
export async function findOpenBookingForTask(taskId: string): Promise<Booking | null> {
  const rows = await run<Booking[]>(
    supabase.from('bookings').select(BOOKING_SELECT).eq('task_id', taskId).in('status', OPEN_STATUSES).limit(1),
  );
  return rows[0] ?? null;
}

/** Cancel (customer) or move a job forward (technician). The database checks the rules. */
export async function setBookingStatus(id: string, status: BookingStatus): Promise<void> {
  await run(supabase.rpc('set_booking_status', { p_booking_id: id, p_status: status }));
  // "Done" moves the customer's task forward (reminders reschedule on their phone).
  if (status === 'done') emitDataChanged();
}

/** Technician declines: the job goes to the next suitable technician. */
export async function rejectBooking(id: string): Promise<void> {
  await run(supabase.rpc('reject_booking', { p_booking_id: id }));
}

/** Technician: the final price after inspecting (estimated services). Can be corrected until approved. */
export async function sendQuote(id: string, amount: number, note: string | null): Promise<void> {
  await run(supabase.rpc('send_quote', { p_booking_id: id, p_amount: amount, p_note: note }));
}

/** Customer: approve the quote (work may start) or reject it (the booking is cancelled). */
export async function respondToQuote(id: string, approve: boolean, note: string | null): Promise<void> {
  await run(supabase.rpc('respond_to_quote', { p_booking_id: id, p_approve: approve, p_note: note }));
}
