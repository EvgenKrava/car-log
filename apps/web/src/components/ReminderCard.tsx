import { useState } from 'react';
import { Box, Button, Card, IconButton, Stack, Typography } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import EditIcon from '@mui/icons-material/EditOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import RepeatIcon from '@mui/icons-material/Repeat';
import { useTranslation } from 'react-i18next';
import type { Car, Reminder } from '@carlog/contracts';
import { CATEGORY_META } from '../lib/event-category';
import { reminderProgress, todayISO } from '../lib/reminder-view';
import { modeColors } from '../theme';
import { tokens } from '../theme/tokens';
import { useReminderText } from './car/useReminderText';
import { GroupRow, IconTile, ProgressBar } from './ui/Group';

type ReminderProps = { reminder: Reminder; car: Car; onEdit: () => void; onDelete: () => void; onDone: () => void };

function Actions({ onEdit, onDelete, onDone, primary }: Pick<ReminderProps, 'onEdit' | 'onDelete' | 'onDone'> & { primary?: boolean }) {
  const { t } = useTranslation(['reminders', 'common']);
  const round = { width: 44, height: 44, bgcolor: (theme: Parameters<typeof modeColors>[0]) => modeColors(theme).fill, color: 'text.primary' };
  return (
    <Stack direction="row" spacing={1} alignItems="center">
      <Button variant={primary ? 'contained' : 'outlined'} startIcon={<CheckIcon />} onClick={onDone} sx={{ flexGrow: { xs: 1, sm: 0 }, minWidth: { sm: 200 } }}>{t('reminders:done')}</Button>
      <IconButton aria-label={t('common:edit')} onClick={onEdit} sx={round}><EditIcon fontSize="small" /></IconButton>
      <IconButton aria-label={t('common:delete')} onClick={onDelete} sx={round}><DeleteIcon fontSize="small" /></IconButton>
    </Stack>
  );
}

function Repeats({ reminder }: { reminder: Reminder }) {
  const { t } = useTranslation(['reminders']);
  if (reminder.repeatMonths === undefined && reminder.repeatKm === undefined) return null;
  return (
    <Stack direction="row" spacing={0.5} alignItems="center" sx={{ color: 'text.secondary' }}>
      <RepeatIcon sx={{ fontSize: 16 }} />
      <Typography variant="caption" sx={{ fontWeight: 700 }}>{t('reminders:repeats')}</Typography>
    </Stack>
  );
}

// Overdue: a card of its own with the action in plain sight.
export function OverdueReminderCard({ reminder, car, ...actions }: ReminderProps) {
  const { color, Icon } = CATEGORY_META[reminder.category];
  const { t } = useTranslation(['event']);
  const { when, target } = useReminderText(reminder, car);
  return (
    <Card sx={{ p: 1.75 }}>
      <Stack direction="row" spacing={1.5} alignItems="center">
        <IconTile icon={Icon} color={color} label={t(`event:category_${reminder.category}`)} />
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontSize: 16, lineHeight: '21px', fontWeight: 800, overflowWrap: 'anywhere' }}>{reminder.title}</Typography>
          <Typography sx={{ fontSize: 13, lineHeight: '18px', fontWeight: 700, color: 'error.main' }}>{when}</Typography>
        </Box>
      </Stack>
      <Stack spacing={0.5} sx={{ mt: 1, mb: 1.75 }}>
        <Typography variant="body2" color="text.secondary">{target}</Typography>
        {reminder.notes ? <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{reminder.notes}</Typography> : null}
        <Repeats reminder={reminder} />
      </Stack>
      <Actions {...actions} primary />
    </Card>
  );
}

// Everything else: a row with the time or distance left; tapping it opens the actions.
export function ReminderRow({ reminder, car, ...actions }: ReminderProps) {
  const { t } = useTranslation(['event']);
  const [expanded, setExpanded] = useState(false);
  const { color, Icon } = CATEGORY_META[reminder.category];
  const { status, when, target } = useReminderText(reminder, car);
  const progress = reminderProgress(reminder, car.mileage, todayISO());
  const soon = status === 'due_soon';
  return (
    <GroupRow
      icon={Icon} color={color} iconLabel={t(`event:category_${reminder.category}`)}
      title={reminder.title} subtitle={target}
      value={when} valueColor={soon ? 'warning.main' : undefined}
      progress={progress === null ? undefined : <ProgressBar value={progress} color={soon ? tokens.color.light.progress : 'primary.main'} />}
      expanded={expanded} onClick={() => setExpanded((v) => !v)}
    >
      <Stack spacing={1.25}>
        {reminder.notes ? <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{reminder.notes}</Typography> : null}
        <Repeats reminder={reminder} />
        <Actions {...actions} />
      </Stack>
    </GroupRow>
  );
}
