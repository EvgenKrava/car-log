import { Box, Button, Card, Stack, Typography, useMediaQuery, useTheme } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { useTranslation } from 'react-i18next';
import type { Car, Event, Reminder } from '@carlog/contracts';
import { formatMoney, formatNumber } from '../../i18n/format';
import { CATEGORY_META } from '../../lib/event-category';
import { groupReminders, todayISO } from '../../lib/reminder-view';
import { singleCurrencyTotal } from '../../lib/spend';
import { EventCard } from '../EventCard';
import { EmptyState } from '../ui/EmptyState';
import { Group, GroupRow } from '../ui/Group';
import { Reveal } from '../ui/Reveal';
import { GroupSkeleton } from '../ui/skeletons';
import { StatusView } from '../ui/StatusView';
import { SpendCard } from './SpendCard';
import { useReminderText } from './useReminderText';

const MIN_ROWS = 3;
const RECENT = 6;

function ReminderRow({ reminder, car, onClick }: { reminder: Reminder; car: Car; onClick: () => void }) {
  const { status, when, target } = useReminderText(reminder, car);
  const { color, Icon } = CATEGORY_META[reminder.category];
  const overdue = status === 'overdue';
  return (
    <GroupRow
      icon={Icon} color={color} title={reminder.title} onClick={onClick}
      subtitle={overdue ? when : target} subtitleColor={overdue ? 'error.main' : undefined}
      value={overdue ? undefined : when} valueColor={status === 'due_soon' ? 'warning.main' : undefined}
    />
  );
}

function Attention({ car, reminders, onOpen, onAdd }: { car: Car; reminders: Reminder[]; onOpen: () => void; onAdd: () => void }) {
  const { t } = useTranslation(['vehicle', 'garage', 'reminders']);
  if (!reminders.length) {
    return (
      <Card component="section" sx={{ p: 2 }}>
        <Typography component="h2" sx={{ fontWeight: 900, fontSize: 18 }}>{t('reminders:emptyTitle')}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 1.5 }}>{t('reminders:emptyBody')}</Typography>
        <Button variant="outlined" startIcon={<AddIcon />} onClick={onAdd}>{t('reminders:add')}</Button>
      </Card>
    );
  }
  const { overdue, dueSoon, later } = groupReminders(reminders, car.mileage, todayISO());
  const urgent = [...overdue, ...dueSoon];
  // Everything urgent, topped up with what comes next so the list is never a single line.
  const shown = [...urgent, ...later.slice(0, Math.max(0, MIN_ROWS - urgent.length))];
  return (
    <Group title={urgent.length ? t('garage:attentionTitle') : t('vehicle:upcoming')}>
      {shown.map((r) => <ReminderRow key={r.id} reminder={r} car={car} onClick={onOpen} />)}
    </Group>
  );
}

function AboutCar({ car }: { car: Car }) {
  const { t, i18n } = useTranslation(['vehicle', 'car']);
  const rows = [
    { label: t('vehicle:model'), value: `${car.make} ${car.model}, ${car.year}` },
    {
      label: t('car:fuelType'),
      value: [
        t(`car:fuelType_${car.fuelType}`),
        car.engineVolume ? t('vehicle:litres', { value: formatNumber(car.engineVolume, i18n.language) }) : null,
      ].filter(Boolean).join(', '),
    },
    { label: t('car:licensePlate'), value: car.licensePlate },
    { label: t('car:vin'), value: car.vin },
  ].filter((r) => r.value);
  return (
    <Card component="section" sx={{ px: 2, py: 0.5 }}>
      <Box component="dl" sx={{ m: 0 }}>
        {rows.map((r, i) => (
          <Stack key={r.label} direction="row" justifyContent="space-between" spacing={2} sx={{ py: 1.25, borderTop: i ? 1 : 0, borderColor: 'divider' }}>
            <Typography component="dt" variant="body2" color="text.secondary" sx={{ fontWeight: 700 }}>{r.label}</Typography>
            <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: 800, textAlign: 'right', overflowWrap: 'anywhere' }}>{r.value}</Typography>
          </Stack>
        ))}
      </Box>
    </Card>
  );
}

type CarOverviewProps = {
  car: Car;
  events: Event[] | undefined;
  reminders: Reminder[] | undefined;
  failed: boolean;
  onReminders: () => void;
  onHistory: () => void;
  onAddReminder: () => void;
  onAddRecord: () => void;
};

// The "Car" tab under the hero: what needs doing, what it has cost, and the car's details.
// Desktop has room for the latest records beside them.
export function CarOverview({ car, events, reminders, failed, onReminders, onHistory, onAddReminder, onAddRecord }: CarOverviewProps) {
  const { t, i18n } = useTranslation(['vehicle', 'event']);
  const wide = useMediaQuery(useTheme().breakpoints.up('md'));

  if (failed) return <StatusView state="error" />;
  if (!events || !reminders) return <StatusView state="loading" skeleton={<GroupSkeleton rows={3} />} />;

  const recent = [...events].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, RECENT);
  const year = recent[0]?.date.slice(0, 4);
  const yearTotal = singleCurrencyTotal(events.filter((e) => e.date.startsWith(`${year}-`)));

  const noRecords = (
    <Card component="section">
      <EmptyState
        title={t('event:empty')} description={t('event:emptyHint')}
        action={<Button variant="contained" startIcon={<AddIcon />} onClick={onAddRecord}>{t('event:emptyAction')}</Button>}
      />
    </Card>
  );

  return (
    <Reveal>
      <Box sx={{ display: 'grid', gap: { xs: 2, md: 3 }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'start' }}>
        <Stack spacing={{ xs: 2, md: 2.5 }}>
          <Attention car={car} reminders={reminders} onOpen={onReminders} onAdd={onAddReminder} />
          <SpendCard events={events} />
          {!wide && !events.length ? noRecords : null}
          <AboutCar car={car} />
        </Stack>
        {wide ? (
          recent.length ? (
            <Stack spacing={1.5}>
              <Group
                title={t('vehicle:tabHistory')}
                aside={yearTotal && year ? `${year} · ${formatMoney(yearTotal.value, yearTotal.currency, i18n.language)}` : undefined}
              >
                {recent.map((e) => <EventCard key={e.id} carId={car.id} event={e} showYear={!e.date.startsWith(`${year}-`)} />)}
              </Group>
              {events.length > recent.length ? <Button onClick={onHistory} sx={{ alignSelf: 'center' }}>{t('vehicle:allHistory')}</Button> : null}
            </Stack>
          ) : noRecords
        ) : null}
      </Box>
    </Reveal>
  );
}
