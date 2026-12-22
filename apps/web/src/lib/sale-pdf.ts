import type { TFunction } from 'i18next';
import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import type { PublicCar } from '@carlog/contracts';
import { formatDate, formatNumber } from '../i18n/format';
import { formatCost } from './format-cost';
import { carTitle, eventsByYear, partLabel, periodLabel, spendLabel } from './sale-page';

const INK = '#2A2140';
const MUTED = '#71698A';
const ACCENT = '#C2410C';
const LINE = '#EFE4D8';

type PdfOptions = { t: TFunction; lang: string; url: string; today: string };

const day = (date: string, lang: string) => formatDate(`${date}T00:00:00.000Z`, lang);

export function buildSalePdf(car: PublicCar, { t, lang, url, today }: PdfOptions): TDocumentDefinitions {
  const km = (value: number) => (value > 0 ? `${formatNumber(value, lang)} ${t('vehicle:mileageUnit')}` : '');
  const title = carTitle(car);
  const { summary } = car;

  const facts: [string, string][] = [
    [t('vehicle:statOdometer'), km(car.mileage)],
    [t('share:records'), String(summary.recordCount)],
    [t('share:period'), periodLabel(summary)],
    [t('share:spent'), spendLabel(summary.spend, lang)],
    [t('car:vin'), car.vin ?? ''],
    [t('car:licensePlate'), car.licensePlate ?? ''],
  ];

  const records: Content[] = eventsByYear(car.events).flatMap(([, events]) => events).map((e) => ({
    stack: [
      {
        columns: [
          { text: `${day(e.date, lang)}  ·  ${e.title || t(`event:category_${e.category}`)}`, bold: true },
          {
            text: [km(e.mileage), formatCost(e.cost, e.currency, lang)].filter(Boolean).join('  ·  '),
            alignment: 'right', color: MUTED, width: 'auto',
          },
        ],
        columnGap: 12,
      },
      ...e.works.map((w): Content => ({
        text: [
          `• ${w.description}`,
          ...(w.parts.length ? [{ text: `  ${t('share:partsLine', { parts: w.parts.map(partLabel).join(', ') })}`, color: MUTED }] : []),
        ],
        margin: [8, 2, 0, 0],
      })),
      ...(e.notes ? [{ text: e.notes, color: MUTED, margin: [8, 2, 0, 0] } satisfies Content] : []),
    ],
    margin: [0, 0, 0, 10],
    // Long records may split over pages; short ones stay whole.
    unbreakable: e.works.length <= 8 && (e.notes?.length ?? 0) < 400,
  }));

  return {
    info: { title: `${title}, ${car.year}`, creator: 'CarLog' },
    pageMargins: [40, 40, 40, 50],
    defaultStyle: { fontSize: 10, color: INK, lineHeight: 1.15 },
    styles: { h2: { fontSize: 13, bold: true, margin: [0, 14, 0, 8] } },
    footer: (page, pages) => ({
      columns: [
        { text: t('share:pdfMade', { date: day(today, lang) }) },
        { text: `${page} / ${pages}`, alignment: 'right' },
      ],
      margin: [40, 16, 40, 0], fontSize: 8, color: MUTED,
    }),
    content: [
      {
        columns: [
          [
            { text: t('share:historyBadge'), color: ACCENT, bold: true },
            { text: title, fontSize: 24, bold: true, margin: [0, 2, 0, 2] },
            {
              text: [
                String(car.year), t(`car:fuelType_${car.fuelType}`),
                car.engineVolume ? `${formatNumber(car.engineVolume, lang)} L` : '',
              ].filter(Boolean).join(' · '),
              color: MUTED,
            },
          ],
          {
            width: 110,
            stack: [
              { qr: url, fit: 84, foreground: INK, alignment: 'right' },
              { text: t('share:pdfScan'), link: url, fontSize: 7, color: MUTED, alignment: 'right', margin: [0, 4, 0, 0] },
            ],
          },
        ],
      },
      {
        margin: [0, 14, 0, 0],
        layout: { hLineColor: () => LINE, vLineWidth: () => 0, hLineWidth: () => 1 },
        table: {
          widths: ['auto', '*'],
          body: facts.filter(([, value]) => value).map(([label, value]) => [
            { text: label, color: MUTED, margin: [0, 2, 16, 2] }, { text: value, bold: true, margin: [0, 2, 0, 2] },
          ]),
        },
      },
      ...(summary.latest.length ? [
        { text: t('share:latestTitle'), style: 'h2' } satisfies Content,
        ...summary.latest.map((l): Content => ({
          text: [
            { text: `${t(`event:category_${l.category}`)}: `, bold: true },
            [day(l.date, lang), l.mileage > 0 ? t('share:atMileage', { mileage: km(l.mileage) }) : ''].filter(Boolean).join(' '),
          ],
          margin: [0, 0, 0, 3],
        })),
      ] : []),
      { text: t('share:historyTitle'), style: 'h2' },
      ...(records.length ? records : [{ text: t('event:empty'), color: MUTED }]),
      { text: t('share:ownerNote'), color: MUTED, fontSize: 9, margin: [0, 6, 0, 0] },
    ],
  };
}

const pdfFilename = (car: PublicCar): string =>
  `${`${carTitle(car)} ${car.year}`.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')}.pdf`;

/** Makes the PDF in the browser. The library and its fonts (~1 MB) load only on this tap. */
export async function saveSalePdf(car: PublicCar, options: PdfOptions): Promise<void> {
  const [{ default: pdfMake }, { default: fonts }] = await Promise.all([
    import('pdfmake/build/pdfmake'), import('pdfmake/build/vfs_fonts'),
  ]);
  const blob = await new Promise<Blob>((resolve, reject) => {
    try { pdfMake.createPdf(buildSalePdf(car, options), undefined, undefined, fonts).getBlob(resolve); } catch (err) { reject(err); }
  });
  const file = new File([blob], pdfFilename(car), { type: 'application/pdf' });

  // On phones the share sheet both saves and sends, and works inside messengers' own
  // browsers, where a plain download often does nothing.
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return; // closed by the user
    }
  }
  const href = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = href;
  a.download = file.name;
  a.click();
  // Not at once: iOS Safari reads the blob after the click returns.
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
}
