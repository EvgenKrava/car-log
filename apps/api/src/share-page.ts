import type { PublicCar, ShareSettings } from '@carlog/contracts';

type Lang = ShareSettings['lang'];

const COPY: Record<Lang, { locale: string; og: string; title: string; km: string; records: Record<string, string>; empty: string }> = {
  en: {
    locale: 'en-US', og: 'en_US', title: 'service history', km: 'km',
    records: { one: 'record', other: 'records' }, empty: 'Service history in CarLog',
  },
  uk: {
    locale: 'uk-UA', og: 'uk_UA', title: 'історія обслуговування', km: 'км',
    records: { one: 'запис', few: 'записи', many: 'записів', other: 'записів' }, empty: 'Історія обслуговування у CarLog',
  },
  ru: {
    locale: 'ru-RU', og: 'ru_RU', title: 'история обслуживания', km: 'км',
    records: { one: 'запись', few: 'записи', many: 'записей', other: 'записей' }, empty: 'История обслуживания в CarLog',
  },
};

const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const yearOf = (date: string): string => date.slice(0, 4);

export function previewText(car: PublicCar, lang: Lang): { title: string; description: string } {
  const c = COPY[lang];
  const number = new Intl.NumberFormat(c.locale);
  const { recordCount, firstDate, lastDate } = car.summary;
  const facts: string[] = [];
  if (car.mileage > 0) facts.push(`${number.format(car.mileage)} ${c.km}`);
  if (recordCount > 0) {
    const form = new Intl.PluralRules(c.locale).select(recordCount);
    facts.push(`${number.format(recordCount)} ${c.records[form] ?? c.records.other}`);
  }
  if (firstDate && lastDate) {
    const [from, to] = [yearOf(firstDate), yearOf(lastDate)];
    facts.push(from === to ? from : `${from}–${to}`);
  }
  return {
    title: `${car.make} ${car.model}, ${car.year}: ${c.title}`,
    description: facts.join(' · ') || c.empty,
  };
}

/** The app shell with the tags messengers read to draw a link preview. */
export function withPreview(shell: string, car: PublicCar, lang: Lang, webOrigin: string): string {
  const { title, description } = previewText(car, lang);
  const image = `${webOrigin}/og/car-history-${lang}.png`;
  const tags = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    ...Object.entries({
      'og:type': 'website', 'og:site_name': 'CarLog', 'og:locale': COPY[lang].og,
      'og:title': title, 'og:description': description, 'og:url': `${webOrigin}/s/${car.id}`,
      'og:image': image, 'og:image:width': '1200', 'og:image:height': '630',
    }).map(([property, content]) => `<meta property="${property}" content="${escapeHtml(content)}" />`),
    '<meta name="twitter:card" content="summary_large_image" />',
  ].join('\n    ');
  // Function replacers: user text may contain "$&"-style patterns.
  return shell.replace(/<title>[^<]*<\/title>/, '').replace('</head>', () => `  ${tags}\n  </head>`);
}
