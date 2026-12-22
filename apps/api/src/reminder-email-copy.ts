import type { Car } from '@carlog/contracts';
import { daysBetween, NOTIFY_STALE_DAYS, type DueReminder } from '@carlog/domain';
import type { Email } from './email-sender';
import { carName, dateTargetBody, daysUntil, kmTargetBody, pick, type Lang } from './notify-copy';

export type CarSection = { car: Car; due: DueReminder[] };

const T = {
  heading: { uk: 'Час подбати про авто', ru: 'Пора позаботиться о машине', en: 'Your car needs attention' },
  today: { uk: 'Сьогодні', ru: 'Сегодня', en: 'Today' },
  open: { uk: 'Відкрити нагадування', ru: 'Открыть напоминания', en: 'Open reminders' },
  why: {
    uk: 'Ви отримали цей лист, бо ввімкнули нагадування на пошту в CarLog.',
    ru: 'Вы получили это письмо, потому что включили напоминания на почту в CarLog.',
    en: 'You got this email because you turned on email reminders in CarLog.',
  },
  off: { uk: 'Вимкнути листи', ru: 'Отключить письма', en: 'Turn emails off' },
} satisfies Record<string, Record<Lang, string>>;

const more = (n: number, lang: Lang): string =>
  n === 0 ? '' : pick(lang, { uk: ` і ще ${n}`, ru: ` и ещё ${n}`, en: ` and ${n} more` });

const staleOdometer = (days: number, lang: Lang): string => pick(lang, {
  uk: `Пробіг не оновлювався ${days} дн., тож нагадування за кілометрами можуть запізнюватися.`,
  ru: `Пробег не обновлялся ${days} дн., поэтому напоминания по километрам могут опаздывать.`,
  en: `The odometer has not been updated for ${days} days, so reminders by mileage may be late.`,
});

const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

// A push has room for one target; a letter shows both when both are set.
const whenText = ({ reminder }: DueReminder, car: Car, lang: Lang, today: string): string => {
  const parts: string[] = [];
  if (reminder.dueDate !== undefined) {
    const days = daysUntil(today, reminder.dueDate);
    parts.push(days === 0 ? pick(lang, T.today) : dateTargetBody(days, lang));
  }
  if (reminder.dueMileage !== undefined) parts.push(kmTargetBody(reminder.dueMileage - car.mileage, lang));
  return parts.join(' · ');
};

/** The letter for one owner. `sections` holds only cars that have something due. */
export function reminderEmail(sections: CarSection[], lang: Lang, today: string, webOrigin: string): Email {
  const all = sections.flatMap((s) => s.due.map((due) => ({ due, car: s.car })));
  const first = all.find((x) => x.due.status === 'overdue') ?? all[0]!;
  const offUrl = `${webOrigin}/profile#email-reminders`;

  const cars = sections.map(({ car, due }) => {
    const stale = daysBetween(car.mileageUpdatedAt, today);
    return {
      name: carName(car),
      url: `${webOrigin}/cars/${car.id}?tab=reminders`,
      note: stale > NOTIFY_STALE_DAYS ? staleOdometer(stale, lang) : '',
      items: due.map((d) => ({ title: d.reminder.title, when: whenText(d, car, lang, today), overdue: d.status === 'overdue' })),
    };
  });

  const text = [
    pick(lang, T.heading), '',
    ...cars.flatMap((c) => [c.name, ...c.items.map((i) => `- ${i.title}: ${i.when}`), ...(c.note ? [c.note] : []), `${pick(lang, T.open)}: ${c.url}`, '']),
    pick(lang, T.why), `${pick(lang, T.off)}: ${offUrl}`,
  ].join('\n');

  // Inline styles and tables only: mail clients drop most of the rest. Colours are the
  // app's warm light theme (apps/web/src/theme/tokens.ts).
  const carsHtml = cars.map((c) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border:1px solid #F1E7DB;border-radius:22px;margin:0 0 16px">
<tr><td style="padding:20px 20px 4px;font-size:18px;font-weight:800;color:#2A2140">${escapeHtml(c.name)}</td></tr>
${c.items.map((i) => `<tr><td style="padding:10px 20px 0"><div style="font-size:16px;font-weight:700;color:#2A2140">${escapeHtml(i.title)}</div><div style="font-size:14px;color:${i.overdue ? '#C42B3C' : '#6B6384'}">${escapeHtml(i.when)}</div></td></tr>`).join('\n')}
${c.note ? `<tr><td style="padding:14px 20px 0;font-size:13px;color:#6B6384">${escapeHtml(c.note)}</td></tr>` : ''}
<tr><td style="padding:18px 20px 20px"><a href="${escapeHtml(c.url)}" style="display:inline-block;background:#FF7A45;color:#2A1420;text-decoration:none;font-size:15px;font-weight:800;padding:12px 20px;border-radius:14px">${pick(lang, T.open)}</a></td></tr>
</table>`).join('');

  const html = `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>CarLog</title></head>
<body style="margin:0;padding:0;background:#FFF8F1;font-family:Nunito,-apple-system,'Segoe UI',Roboto,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFF8F1"><tr><td align="center" style="padding:24px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;text-align:left"><tr><td>
<div style="font-size:14px;font-weight:800;color:#C2480F;padding:0 4px 4px">CarLog</div>
<div style="font-size:24px;font-weight:900;color:#2A2140;padding:0 4px 18px">${pick(lang, T.heading)}</div>${carsHtml}
<div style="font-size:13px;line-height:19px;color:#6B6384;padding:4px">${pick(lang, T.why)} <a href="${escapeHtml(offUrl)}" style="color:#C2480F">${pick(lang, T.off)}</a></div>
</td></tr></table>
</td></tr></table>
</body></html>`;

  return {
    subject: `${first.due.reminder.title}${more(all.length - 1, lang)} · ${carName(first.car)}`,
    text, html, unsubscribeUrl: offUrl,
  };
}
