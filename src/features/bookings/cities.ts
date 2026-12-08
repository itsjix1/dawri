/** Cities we can serve. Names are translated (`cities.<code>`); the code is stored. */
export const CITY_CODES = [
  'baghdad',
  'basra',
  'erbil',
  'mosul',
  'najaf',
  'karbala',
  'sulaymaniyah',
  'kirkuk',
  'hillah',
  'nasiriyah',
  'diwaniyah',
  'kut',
  'ramadi',
  'duhok',
  'amarah',
  'baqubah',
] as const;

export type CityCode = (typeof CITY_CODES)[number];

/** Common spellings people type in their profile ("Baghdad", "بغداد"), for prefilling. */
const ALIASES: Record<string, CityCode> = {
  بغداد: 'baghdad',
  البصرة: 'basra',
  بصرة: 'basra',
  اربيل: 'erbil',
  أربيل: 'erbil',
  الموصل: 'mosul',
  موصل: 'mosul',
  النجف: 'najaf',
  نجف: 'najaf',
  كربلاء: 'karbala',
  السليمانية: 'sulaymaniyah',
  كركوك: 'kirkuk',
  الحلة: 'hillah',
  hilla: 'hillah',
  الناصرية: 'nasiriyah',
  الديوانية: 'diwaniyah',
  الكوت: 'kut',
  الرمادي: 'ramadi',
  دهوك: 'duhok',
  العمارة: 'amarah',
  بعقوبة: 'baqubah',
  sulaimani: 'sulaymaniyah',
  sulaimaniya: 'sulaymaniyah',
};

/** Best guess of the city code from free text (the profile's city). Default: Baghdad. */
export function cityFromText(text: string | null | undefined): CityCode {
  const value = (text ?? '').trim().toLowerCase();
  if ((CITY_CODES as readonly string[]).includes(value)) return value as CityCode;
  return ALIASES[value] ?? ALIASES[(text ?? '').trim()] ?? 'baghdad';
}
