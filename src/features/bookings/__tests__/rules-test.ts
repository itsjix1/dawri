import { cityFromText } from '../cities';
import {
  bookableDates,
  bookingErrorKey,
  canCustomerCancel,
  servicePrice,
  sortServicesForTask,
  technicianNextStatus,
  validateDetails,
} from '../rules';

describe('bookableDates', () => {
  it('starts tomorrow and crosses the year end', () => {
    const dates = bookableDates('2026-12-30', 4);
    expect(dates).toEqual(['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
  });
});

describe('servicePrice', () => {
  it('multiplies per-unit services by AC units (at least 1)', () => {
    expect(servicePrice({ price_iqd: 15000, per_unit: true }, 3)).toBe(45000);
    expect(servicePrice({ price_iqd: 15000, per_unit: true }, 0)).toBe(15000);
    expect(servicePrice({ price_iqd: 15000, per_unit: true }, null)).toBe(15000);
    expect(servicePrice({ price_iqd: 35000, per_unit: false }, 3)).toBe(35000);
  });
});

describe('sortServicesForTask', () => {
  it('puts services covering the task first', () => {
    const services = [
      { id: 'a', template_ids: [], sort_order: 1 },
      { id: 'b', template_ids: ['t1'], sort_order: 2 },
      { id: 'c', template_ids: [], sort_order: 0 },
    ];
    expect(sortServicesForTask(services, 't1').map((s) => s.id)).toEqual(['b', 'c', 'a']);
    expect(sortServicesForTask(services, null).map((s) => s.id)).toEqual(['c', 'a', 'b']);
  });
});

describe('validateDetails', () => {
  const ok = { area: 'Karrada', address: 'Street 52, house 10', phone: '0770 123 4567', notes: '' };
  it('accepts a normal address and Arabic-digit phone numbers', () => {
    expect(validateDetails(ok)).toEqual({});
    expect(validateDetails({ ...ok, phone: '٠٧٧٠١٢٣٤٥٦٧' })).toEqual({});
    expect(validateDetails({ ...ok, phone: '+964 770 123 4567' })).toEqual({});
  });
  it('rejects short fields and bad phones', () => {
    expect(validateDetails({ area: 'K', address: 'x', phone: '12ab', notes: 'n'.repeat(501) })).toEqual({
      area: 'bookings.errors.area',
      address: 'bookings.errors.address',
      phone: 'bookings.errors.phone',
      notes: 'bookings.errors.notes',
    });
  });
});

describe('status rules', () => {
  it('lets the customer cancel only before acceptance', () => {
    expect(canCustomerCancel('pending')).toBe(true);
    expect(canCustomerCancel('assigned')).toBe(true);
    expect(canCustomerCancel('accepted')).toBe(false);
    expect(canCustomerCancel('done')).toBe(false);
  });
  it('walks the technician through accepted → on the way → done', () => {
    expect(technicianNextStatus('assigned')).toBe('accepted');
    expect(technicianNextStatus('accepted')).toBe('on_the_way');
    expect(technicianNextStatus('on_the_way')).toBe('done');
    expect(technicianNextStatus('done')).toBeNull();
    expect(technicianNextStatus('pending')).toBeNull();
  });
});

describe('bookingErrorKey', () => {
  it('maps database codes to messages', () => {
    expect(bookingErrorKey({ message: 'ACCOUNT_REQUIRED' })).toBe('bookings.errors.accountRequired');
    expect(bookingErrorKey({ message: 'INVALID_STATUS_CHANGE' })).toBe('bookings.errors.statusChanged');
    expect(bookingErrorKey({ message: 'ASSET_NOT_FOUND' })).toBe('bookings.errors.assetNotFound');
    expect(bookingErrorKey({ message: 'TASK_NOT_FOUND' })).toBe('bookings.errors.taskNotFound');
    expect(bookingErrorKey(new Error('Network request failed'))).toBeNull();
  });
});

describe('cityFromText', () => {
  it('understands English and Arabic city names', () => {
    expect(cityFromText('Baghdad')).toBe('baghdad');
    expect(cityFromText('البصرة')).toBe('basra');
    expect(cityFromText(' Erbil ')).toBe('erbil');
    expect(cityFromText(null)).toBe('baghdad');
    expect(cityFromText('Atlantis')).toBe('baghdad');
  });
});
