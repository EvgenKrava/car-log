import { useState } from 'react';
import { Box, ButtonBase, Card, Stack, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';
import type { Event } from '@carlog/contracts';
import { formatMoney } from '../../i18n/format';
import { spendByYear } from '../../lib/spend';
import { todayISO } from '../../lib/reminder-view';
import { modeColors } from '../../theme';

const BAR_AREA = 56;

// Yearly spend: the picked year (the current one at first) as a figure, every year as a bar.
export function SpendCard({ events }: { events: Event[] }) {
  const { t, i18n } = useTranslation(['vehicle']);
  const lang = i18n.language;
  const [picked, setPicked] = useState<string | null>(null);
  const spend = spendByYear(events, todayISO());
  if (!spend) return null;
  const { years, currency } = spend;
  const current = years.find((y) => y.year === picked) ?? years[years.length - 1]!;
  const max = Math.max(...years.map((y) => y.value));
  const money = (v: number) => formatMoney(Math.round(v), currency, lang);

  return (
    <Card component="section" sx={{ p: 2 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={2}>
        <Box sx={{ minWidth: 0 }}>
          <Typography component="h2" sx={{ fontSize: 14, lineHeight: '19px', fontWeight: 700, color: 'text.secondary' }}>{t('vehicle:spentIn', { year: current.year })}</Typography>
          <Typography sx={{ fontSize: 27, lineHeight: '33px', fontWeight: 900, letterSpacing: '-0.02em' }}>{money(current.value)}</Typography>
        </Box>
        <Typography sx={{ fontSize: 14, lineHeight: '19px', fontWeight: 700, color: 'text.secondary', textAlign: 'right' }}>
          {t('vehicle:recordsCount', { count: events.length })}<br />{t('vehicle:spentTotal', { sum: money(spend.total) })}
        </Typography>
      </Stack>
      {years.length > 1 ? (
        <Stack direction="row" spacing={1.25} sx={{ mt: 1.5 }}>
          {years.map(({ year, value }) => {
            const active = year === current.year;
            return (
              <ButtonBase
                key={year}
                onClick={() => setPicked(year)}
                aria-pressed={active}
                aria-label={`${year}: ${money(value)}`}
                sx={{ flex: 1, minWidth: 0, flexDirection: 'column', justifyContent: 'flex-end', gap: 0.75, borderRadius: 1, '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'text.primary' } }}
              >
                <Box sx={{ width: 1, height: BAR_AREA, display: 'flex', alignItems: 'flex-end' }}>
                  <Box sx={{
                    width: 1, height: value > 0 ? Math.max(6, (value / max) * BAR_AREA) : 3, borderRadius: value > 0 ? '8px' : '2px',
                    bgcolor: (theme) => (active ? theme.palette.primary.main : modeColors(theme).soft),
                  }} />
                </Box>
                <Box component="span" sx={{ fontSize: 12, lineHeight: '16px', fontWeight: active ? 900 : 700, color: active ? 'text.primary' : 'text.secondary' }}>{year}</Box>
              </ButtonBase>
            );
          })}
        </Stack>
      ) : null}
      {spend.mixed ? <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1.25, mb: 0 }}>{t('vehicle:statSpentMulti')}</Typography> : null}
    </Card>
  );
}
