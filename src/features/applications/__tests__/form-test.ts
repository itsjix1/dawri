import { checkApplicationForm, emptyApplicationForm } from '../form';

const valid = {
  ...emptyApplicationForm({ fullName: ' Hadi Ali ', phone: '٠٧٧٠ ١١١ ٢٢٣٣', city: 'baghdad' }),
  specialties: ['home' as const],
  areasText: 'Karrada، karrada, Jadriya',
  yearsText: '٥',
  experience: '  AC repair  ',
};

describe('checkApplicationForm', () => {
  it('cleans up valid input (Arabic digits, areas, spaces)', () => {
    expect(checkApplicationForm(valid)).toEqual({
      errors: {},
      values: {
        fullName: 'Hadi Ali',
        phone: '0770 111 2233',
        specialties: ['home'],
        city: 'baghdad',
        areas: ['Karrada', 'Jadriya'],
        experienceYears: 5,
        experience: 'AC repair',
      },
    });
  });

  it('reports every missing or wrong field', () => {
    const { values, errors } = checkApplicationForm(emptyApplicationForm({}));
    expect(values).toBeNull();
    expect(errors).toEqual({
      fullName: 'admin.errors.name',
      phone: 'bookings.errors.phone',
      specialties: 'admin.errors.specialties',
      city: 'apply.errors.city',
      years: 'apply.errors.years',
    });
  });

  it('limits years of experience to 0–60', () => {
    expect(checkApplicationForm({ ...valid, yearsText: '0' }).values?.experienceYears).toBe(0);
    expect(checkApplicationForm({ ...valid, yearsText: '61' }).errors.years).toBe('apply.errors.years');
  });
});
