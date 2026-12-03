export interface SpecialDayBanner {
  title: string;
  badge: string;
  emoji: string;
  message: string;
  isPublicHoliday: boolean;
}

interface CalendarSpecialDay {
  title: string;
  emoji: string;
  message: string;
}

// Fixed annual Special Days of the Year (MM-DD)
const ANNUAL_SPECIAL_DAYS: Record<string, CalendarSpecialDay> = {
  '01-01': {
    title: "New Year's Day",
    emoji: '✨',
    message: 'Happy New Year! Wishing you health, happiness, and success all year long.',
  },
  '01-26': {
    title: 'India Republic Day',
    emoji: '🇮🇳',
    message: 'Wishing everyone celebrating a proud and happy Republic Day!',
  },
  '02-14': {
    title: 'Appreciation Day',
    emoji: '❤️',
    message: 'Thank you for your teamwork, care, and dedication every day.',
  },
  '03-08': {
    title: "International Women's Day",
    emoji: '🌸',
    message: 'Celebrating the achievements, strength, and contributions of women everywhere.',
  },
  '03-21': {
    title: "Mother's Day",
    emoji: '💐',
    message: 'Warmest wishes to all mothers for their love, care, and inspiration.',
  },
  '04-22': {
    title: 'Earth Day',
    emoji: '🌍',
    message: 'Together we build a cleaner, greener, and more sustainable future.',
  },
  '04-28': {
    title: 'World Day for Safety & Health at Work',
    emoji: '🦺',
    message: 'Safety first, every task, every site. Thank you for keeping our team safe!',
  },
  '05-01': {
    title: "International Workers' Day",
    emoji: '🛠️',
    message: 'Happy Labour Day! Thank you for your hard work, skill, and commitment.',
  },
  '06-05': {
    title: 'World Environment Day',
    emoji: '🌿',
    message: 'Small sustainable choices every day make a lasting difference.',
  },
  '06-21': {
    title: "Father's Day",
    emoji: '👔',
    message: 'Wishing all fathers a wonderful day filled with appreciation and joy.',
  },
  '08-14': {
    title: 'Pakistan Independence Day',
    emoji: '🇵🇰',
    message: 'Wishing everyone celebrating a proud and joyful Independence Day!',
  },
  '08-15': {
    title: 'India Independence Day',
    emoji: '🇮🇳',
    message: 'Wishing everyone celebrating a proud and joyful Independence Day!',
  },
  '08-28': {
    title: "Emirati Women's Day",
    emoji: '🇦🇪',
    message: 'Celebrating the inspiring achievements and leadership of Emirati women.',
  },
  '11-03': {
    title: 'UAE Flag Day',
    emoji: '🇦🇪',
    message: 'Celebrating unity, pride, and the spirit of the UAE Flag!',
  },
  '11-30': {
    title: 'UAE Commemoration Day',
    emoji: '🇦🇪',
    message: "Honoring the courage, service, and sacrifice of the UAE's heroes.",
  },
  '12-02': {
    title: 'UAE National Day (Eid Al Etihad)',
    emoji: '🇦🇪',
    message: 'Happy UAE National Day! Wishing you pride, unity, and a joyful celebration.',
  },
  '12-03': {
    title: 'UAE National Day Holiday',
    emoji: '🇦🇪',
    message: 'Happy UAE National Day! Wishing you a proud and joyful holiday.',
  },
  '12-25': {
    title: 'Christmas Day',
    emoji: '🎄',
    message: 'Merry Christmas! Wishing you warmth, peace, and happiness.',
  },
  '12-31': {
    title: "New Year's Eve",
    emoji: '🎆',
    message: 'Wishing you a safe, joyful, and memorable New Year’s Eve!',
  },
};

function pickHolidayEmoji(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes('eid') || lower.includes('ramadan') || lower.includes('hijri') || lower.includes('isra') || lower.includes('arafat') || lower.includes('mawlid') || lower.includes('prophet')) return '🌙';
  if (lower.includes('national day') || lower.includes('etihad') || lower.includes('uae') || lower.includes('flag') || lower.includes('commemoration')) return '🇦🇪';
  if (lower.includes('new year')) return '✨';
  if (lower.includes('christmas')) return '🎄';
  if (lower.includes('diwali') || lower.includes('deepavali')) return '🪔';
  if (lower.includes('onam')) return '🌼';
  if (lower.includes('pongal') || lower.includes('holi')) return '🎊';
  return '🎉';
}

function buildHolidayMessage(holiday: { name: string; type: string; note?: string }): string {
  const name = holiday.name || 'Holiday';
  const lower = name.toLowerCase();
  let msg = `Happy ${name}! Wishing you a wonderful and relaxing day.`;
  if (lower.includes('eid')) {
    msg = `Eid Mubarak! Wishing you and your family joy, peace, and blessings on ${name}.`;
  } else if (lower.includes('national day') || lower.includes('etihad')) {
    msg = `Happy ${name}! Wishing you a proud and joyful celebration with your loved ones.`;
  } else if (lower.includes('new year')) {
    msg = `Happy ${name}! Wishing you a wonderful and successful year ahead.`;
  } else if (lower.includes('christmas')) {
    msg = `Merry Christmas! Wishing you warmth, peace, and happiness.`;
  } else if (lower.includes('diwali') || lower.includes('deepavali')) {
    msg = `Happy Diwali! Wishing you light, happiness, and prosperity.`;
  } else if (lower.includes('ramadan')) {
    msg = `Ramadan Kareem! Wishing you peace and blessings.`;
  }
  const extra = holiday.note?.trim();
  return extra ? `${msg} • ${extra}` : msg;
}

/**
 * Returns a Special Day banner for `dateStr` (YYYY-MM-DD), prioritizing
 * any admin-configured Public/Normal Holiday, and falling back to fixed
 * annual Special Days of the Year.
 */
export function getSpecialDayForDate(
  dateStr: string,
  configuredHoliday?: { name: string; type: string; note?: string } | null
): SpecialDayBanner | null {
  if (configuredHoliday && configuredHoliday.name) {
    return {
      title: configuredHoliday.name,
      badge: (configuredHoliday.type || 'Public Holiday').toUpperCase(),
      emoji: pickHolidayEmoji(configuredHoliday.name),
      message: buildHolidayMessage(configuredHoliday),
      isPublicHoliday: true,
    };
  }

  const mmdd = String(dateStr || '').trim().slice(5, 10);
  const annual = ANNUAL_SPECIAL_DAYS[mmdd];
  if (annual) {
    return {
      title: annual.title,
      badge: 'SPECIAL DAY',
      emoji: annual.emoji,
      message: annual.message,
      isPublicHoliday: false,
    };
  }

  return null;
}
