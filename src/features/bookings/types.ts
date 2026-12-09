import type { ISODate } from '@/features/maintenance/dates';
import type { AssetType } from '@/features/maintenance/types';

export type BookingStatus = 'pending' | 'assigned' | 'accepted' | 'on_the_way' | 'done' | 'cancelled';
export type BookingEventType =
  | 'created'
  | 'assigned'
  | 'rejected'
  | 'accepted'
  | 'on_the_way'
  | 'done'
  | 'cancelled'
  | 'quoted'
  | 'quote_approved'
  | 'quote_rejected';
/** fixed = one announced price · estimated = a range; the technician quotes after inspecting */
export type PricingType = 'fixed' | 'estimated';
export type QuoteStatus = 'none' | 'sent' | 'approved' | 'rejected';
export type TimeSlot = 'morning' | 'afternoon' | 'evening';
export const TIME_SLOTS: TimeSlot[] = ['morning', 'afternoon', 'evening'];

/** Mirrors `public.services` (+ the templates it covers). */
export type Service = {
  id: string;
  code: string;
  asset_type: AssetType;
  title_ar: string;
  title_en: string;
  description_ar: string;
  description_en: string;
  pricing_type: PricingType;
  /** Fixed price, or the minimum of the range. */
  price_iqd: number;
  /** Maximum of the range (estimated services only). */
  price_max_iqd: number | null;
  per_unit: boolean;
  duration_minutes: number;
  sort_order: number;
  template_ids: string[];
};

export type BookingEvent = {
  id: string;
  booking_id: string;
  event: BookingEventType;
  actor_role: 'customer' | 'technician' | 'admin' | 'system';
  note: string | null;
  created_at: string;
};

/** Mirrors `public.bookings`, with its service and (on the detail screen) its events. */
export type Booking = {
  id: string;
  customer_id: string;
  asset_id: string;
  task_id: string | null;
  service_id: string;
  technician_id: string | null;
  asset_type: AssetType;
  pricing_type: PricingType;
  /** At booking: the fixed price, or the minimum of the estimate. */
  price_iqd: number;
  price_max_iqd: number | null;
  /** What the customer pays: the fixed price or the approved quote (null = not known yet). */
  final_price_iqd: number | null;
  quote_iqd: number | null;
  quote_note: string | null;
  quote_status: QuoteStatus;
  quoted_at: string | null;
  asset_label: string;
  customer_name: string;
  technician_name: string | null;
  technician_phone: string | null;
  scheduled_date: ISODate;
  time_slot: TimeSlot;
  city: string;
  area: string;
  address: string;
  phone: string;
  notes: string | null;
  status: BookingStatus;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  service: { title_ar: string; title_en: string; duration_minutes: number };
  events?: BookingEvent[];
  /** The customer's rating of this job (detail screen only; null = not rated yet). */
  rating?: Rating | null;
  /** The technician's overall rating (detail screen only, when readable). */
  technician?: TechnicianRating | null;
};

export type Rating = { stars: number; comment: string | null; created_at: string };
export type TechnicianRating = { rating_avg: number | null; rating_count: number };

export type BookingInput = {
  assetId: string;
  taskId: string | null;
  serviceId: string;
  date: ISODate;
  slot: TimeSlot;
  city: string;
  area: string;
  address: string;
  phone: string;
  notes: string | null;
};
