import { Box, Card, CardActionArea, Stack, Typography } from '@mui/material';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import { useTranslation } from 'react-i18next';
import type { Car } from '@carlog/contracts';
import { formatNumber } from '../../i18n/format';
import { useReminders } from '../../queries';
import { carName } from '../../lib/car-name';
import { reminderStatus, todayISO } from '../../lib/reminder-view';
import { CarDrawing } from '../car/CarDrawing';

function DueBadge({ car }: { car: Car }) {
  const { data: reminders } = useReminders(car.id);
  const { t } = useTranslation(['reminders']);
  if (!reminders?.length) return null;
  const today = todayISO();
  const statuses = reminders.map((r) => reminderStatus(r, car.mileage, today));
  const overdue = statuses.filter((s) => s === 'overdue').length;
  const dueSoon = statuses.filter((s) => s === 'due_soon').length;
  if (!overdue && !dueSoon) return null;
  return (
    <Stack direction="row" spacing={0.5} alignItems="center" role="img"
      aria-label={`${t(overdue ? 'reminders:badgeOverdue' : 'reminders:badgeDueSoon')}: ${overdue + dueSoon}`}
      sx={{ position: 'absolute', top: 12, right: 12, height: 30, px: 1.25, borderRadius: 999, bgcolor: 'background.paper', color: overdue ? 'error.main' : 'warning.main' }}>
      <NotificationsActiveIcon sx={{ fontSize: 17 }} />
      <Typography component="span" sx={{ fontSize: 14, fontWeight: 900 }}>{overdue + dueSoon}</Typography>
    </Stack>
  );
}

export function VehicleCard({ car, onClick }: { car: Car; onClick: () => void }) {
  const { t, i18n } = useTranslation(['vehicle', 'car']);
  return (
    // height: 100%: grid items stretch, so every card in a row matches the tallest one.
    <Card sx={{ height: 1 }}>
      <CardActionArea onClick={onClick} sx={{ height: 1, display: 'flex', flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start' }}>
        <Box sx={{ position: 'relative', height: 118, bgcolor: 'primary.main', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <CarDrawing width={210} />
          <DueBadge car={car} />
        </Box>
        <Stack direction="row" justifyContent="space-between" alignItems="flex-end" spacing={2} sx={{ px: 2, py: 1.75 }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography component="h2" noWrap sx={{ fontSize: 18, lineHeight: '24px', fontWeight: 900 }}>{carName(car)}</Typography>
            <Typography noWrap variant="body2" color="text.secondary" sx={{ fontWeight: 700 }}>
              {[car.nickname ? `${car.make} ${car.model}` : t(`car:fuelType_${car.fuelType}`), car.year].join(', ')}
            </Typography>
          </Box>
          {car.mileage > 0 ? (
            <Typography sx={{ flexShrink: 0, fontSize: 15, lineHeight: '20px', fontWeight: 800, whiteSpace: 'nowrap' }}>
              {formatNumber(car.mileage, i18n.language)} {t('vehicle:mileageUnit')}
            </Typography>
          ) : null}
        </Stack>
      </CardActionArea>
    </Card>
  );
}
