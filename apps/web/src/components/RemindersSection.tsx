import { forwardRef, useImperativeHandle, useState } from 'react';
import { Box, Button, Chip, Collapse, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { useTranslation } from 'react-i18next';
import type { Car, CreateEventInput, CreateReminderInput, Reminder } from '@carlog/contracts';
import { useDeleteReminder, useReminders } from '../queries';
import { groupReminders, todayISO } from '../lib/reminder-view';
import { availablePresets, buildReminderPreset, type ReminderPresetKey } from '../lib/reminder-presets';
import { SUPPORTED } from '../i18n/resolve-language';
import { tokens } from '../theme/tokens';
import { OverdueReminderCard, ReminderRow } from './ReminderCard';
import { PushOffer } from './PushOffer';
import { EmailRemindersOffer } from './EmailRemindersOffer';
import { ReminderFormDialog } from './ReminderFormDialog';
import { CompleteReminderDialog } from './CompleteReminderDialog';
import { ConfirmDialog } from './ConfirmDialog';
import { EventFormDialog } from './EventFormDialog';
import { StatusView } from './ui/StatusView';
import { EmptyState } from './ui/EmptyState';
import { GroupSkeleton } from './ui/skeletons';
import { Group } from './ui/Group';
import { Reveal } from './ui/Reveal';
import { ScreenTitle } from './ui/ScreenTitle';
import { carName } from '../lib/car-name';

export type RemindersSectionHandle = { openAdd: () => void };

export const RemindersSection = forwardRef<RemindersSectionHandle, { car: Car }>(function RemindersSection({ car }, ref) {
  const { t, i18n } = useTranslation(['reminders', 'common']);
  const { data: reminders, isLoading, isError } = useReminders(car.id);
  const del = useDeleteReminder(car.id);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Reminder | undefined>();
  // Values of the ready-made reminder the form was opened with (undefined = blank form).
  const [preset, setPreset] = useState<CreateReminderInput | undefined>();
  const openCreate = () => { setEditing(undefined); setPreset(undefined); setFormOpen(true); };
  const openPreset = (key: ReminderPresetKey) => {
    setEditing(undefined);
    setPreset(buildReminderPreset(key, t(`reminders:preset_${key}`), car.mileage, todayISO()));
    setFormOpen(true);
  };
  useImperativeHandle(ref, () => ({ openAdd: openCreate }), []);
  const [deleting, setDeleting] = useState<Reminder | undefined>();
  const [completing, setCompleting] = useState<Reminder | undefined>();
  // After a completion, offer to log the done work as a service event (skippable).
  const [eventPrefill, setEventPrefill] = useState<Partial<CreateEventInput> | undefined>();
  // Ids mid-removal (complete or delete): kept out of view via Collapse while the
  // exit animation plays, then dropped once the underlying mutation has settled.
  const [removing, setRemoving] = useState<Set<string>>(new Set());

  const groups = groupReminders(reminders ?? [], car.mileage, todayISO());
  // A preset saved in another language still counts as taken, so it is matched by every translation.
  const presets = availablePresets(reminders ?? [], (key) =>
    SUPPORTED.map((lng) => i18n.getFixedT(lng, 'reminders')(`preset_${key}`)));
  const presetChips = presets.length ? (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{t('reminders:presetsTitle')}</Typography>
      <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1}>
        {presets.map((key) => (
          <Chip key={key} icon={<AddIcon />} label={t(`reminders:preset_${key}`)} variant="outlined"
            onClick={() => openPreset(key)} />
        ))}
      </Stack>
    </Box>
  ) : null;
  const handlers = (reminder: Reminder) => ({
    reminder, car,
    onEdit: () => { setEditing(reminder); setFormOpen(true); },
    onDelete: () => setDeleting(reminder),
    onDone: () => setCompleting(reminder),
  });
  const row = (reminder: Reminder) => (
    <Collapse key={reminder.id} in={!removing.has(reminder.id)} timeout={tokens.motion.duration.base} unmountOnExit>
      <ReminderRow {...handlers(reminder)} />
    </Collapse>
  );

  return (
    <Stack spacing={2.5}>
      <ScreenTitle title={t('reminders:sectionTitle')} overline={carName(car)} />
      {reminders?.length ? <PushOffer /> : null}
      {isLoading ? (
        <StatusView state="loading" skeleton={<GroupSkeleton rows={3} />} />
      ) : isError ? (
        <StatusView state="error" message={t('reminders:loadError')} />
      ) : !reminders?.length ? (
        <EmptyState
          title={t('reminders:emptyTitle')}
          description={t('reminders:emptyBody')}
          action={<Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>{t('reminders:add')}</Button>}
        />
      ) : (
        <Reveal>
          <Stack spacing={2.5}>
            {groups.overdue.length ? (
              <Box>
                {groups.overdue.map((reminder, i) => (
                  <Collapse key={reminder.id} in={!removing.has(reminder.id)} timeout={tokens.motion.duration.base} unmountOnExit>
                    <Box sx={{ pt: i ? 1.25 : 0 }}><OverdueReminderCard {...handlers(reminder)} /></Box>
                  </Collapse>
                ))}
              </Box>
            ) : null}
            {groups.dueSoon.length ? <Group title={t('reminders:groupDueSoon')}>{groups.dueSoon.map(row)}</Group> : null}
            {groups.later.length ? <Group title={t('reminders:groupLater')}>{groups.later.map(row)}</Group> : null}
          </Stack>
        </Reveal>
      )}
      {isLoading || isError ? null : presetChips}
      {reminders?.length ? <EmailRemindersOffer /> : null}

      <ReminderFormDialog open={formOpen} onClose={() => setFormOpen(false)} carId={car.id}
        mode={editing ? 'edit' : 'create'} reminder={editing} initial={preset} />

      {deleting ? (
        <ConfirmDialog open title={t('reminders:deleteTitle')} message={t('reminders:deleteConfirm')}
          confirmLabel={t('common:delete')} loading={del.isPending}
          onConfirm={() => {
            const id = deleting.id;
            // Close the dialog first — its backdrop would otherwise hide the card's exit
            // animation. With the list visible again, start the Collapse, and only fire
            // the mutation once it has played so the refetch it triggers doesn't reflow
            // the list mid-animation. If the delete fails, clearing `removing` in onSettled
            // simply lets the (still-present) card reappear.
            setDeleting(undefined);
            setRemoving((prev) => new Set(prev).add(id));
            setTimeout(() => {
              del.mutate(id, {
                onSettled: () => setRemoving((prev) => {
                  const next = new Set(prev);
                  next.delete(id);
                  return next;
                }),
              });
            }, tokens.motion.duration.base);
          }}
          onClose={() => setDeleting(undefined)} />
      ) : null}

      {completing ? (
        <CompleteReminderDialog open carId={car.id} reminder={completing} carMileage={car.mileage}
          onClose={() => setCompleting(undefined)}
          onCompleted={(prefill) => {
            const id = completing.id;
            setCompleting(undefined);
            // The dialog already ran the mutation (and its onSuccess invalidation) before
            // calling us, so we can only collapse AFTER the fact here — see report for why.
            setRemoving((prev) => new Set(prev).add(id));
            setTimeout(() => setRemoving((prev) => {
              const next = new Set(prev);
              next.delete(id);
              return next;
            }), tokens.motion.duration.base);
            setEventPrefill(prefill);
          }} />
      ) : null}

      <EventFormDialog open={Boolean(eventPrefill)} onClose={() => setEventPrefill(undefined)}
        carId={car.id} mode="create" initial={eventPrefill} />
    </Stack>
  );
});
