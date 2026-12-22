export const localeOf = (lng: string): 'uk-UA' | 'ru-RU' | 'en-US' => (lng.startsWith('uk') ? 'uk-UA' : lng.startsWith('ru') ? 'ru-RU' : 'en-US');

export function formatNumber(value: number, lng: string): string {
  return new Intl.NumberFormat(localeOf(lng)).format(value);
}

export function formatDate(iso: string, lng: string): string {
  // Render in UTC: event dates are date-only (parsed as UTC midnight); without a fixed
  // timeZone, a browser west of UTC would show the previous calendar day.
  return new Intl.DateTimeFormat(localeOf(lng), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(iso));
}

// "14 Nov": the year is left out where a heading already names it.
export function formatDayMonth(iso: string, lng: string): string {
  return new Intl.DateTimeFormat(localeOf(lng), { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(iso));
}

// Money with its short sign ("17 600 ₴"). The currency field is free text in old and imported
// records, so anything Intl does not accept falls back to the text itself.
export function formatMoney(value: number, currency: string, lng: string): string {
  const digits = Number.isInteger(value) ? 0 : 2;
  try {
    return new Intl.NumberFormat(localeOf(lng), {
      style: 'currency', currency, currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: digits, maximumFractionDigits: digits,
    }).format(value);
  } catch {
    return `${formatNumber(value, lng)} ${currency}`;
  }
}
