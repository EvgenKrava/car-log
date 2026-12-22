import { useState } from 'react';
import { Button, Stack, Typography } from '@mui/material';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import { useTranslation } from 'react-i18next';
import type { Event } from '@carlog/contracts';
import { formatDate, formatDayMonth, formatMoney, formatNumber } from '../i18n/format';
import { CATEGORY_META } from '../lib/event-category';
import { useDeleteEvent, useProofs } from '../queries';
import { EventFormDialog } from './EventFormDialog';
import { ConfirmDialog } from './ConfirmDialog';
import { ProofList } from './ProofList';
import { GroupRow } from './ui/Group';

// One record as a row of a Group; tapping it opens the works, receipts and actions in place.
// `showYear` is for lists without a year heading.
export function EventCard({ carId, event, showYear }: { carId: string; event: Event; showYear?: boolean }) {
  const { t, i18n } = useTranslation(['event', 'common', 'vehicle']);
  const lang = i18n.language;
  const del = useDeleteEvent(carId);
  const [expanded, setExpanded] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Shown as a paperclip on the closed row; ProofList reads the same cached query.
  const { data: proofs } = useProofs(carId, event.id);
  const proofCount = proofs?.length ?? 0;
  const { color, Icon } = CATEGORY_META[event.category];
  const category = t(`event:category_${event.category}`);
  const iso = `${event.date}T00:00:00.000Z`;

  return (
    <>
      <GroupRow
        icon={Icon} color={color} iconLabel={category}
        title={event.title || event.works[0]?.description || category}
        // Records without a known odometer reading are stored as 0, which is not worth showing.
        subtitle={[
          showYear ? formatDate(iso, lang) : formatDayMonth(iso, lang),
          event.mileage > 0 ? `${formatNumber(event.mileage, lang)}\u00a0${t('vehicle:mileageUnit')}` : null,
        ].filter(Boolean).join(' · ')}
        value={proofCount > 0 || event.cost > 0 ? (
          <>
            {proofCount > 0 ? <AttachFileIcon role="img" aria-label={t('event:proofCount', { count: proofCount })} sx={{ fontSize: 16, color: 'text.secondary' }} /> : null}
            {event.cost > 0 ? formatMoney(event.cost, event.currency, lang) : null}
          </>
        ) : undefined}
        expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
      >
        {event.notes ? <Typography variant="body2" color="text.secondary" sx={{ mb: 1, overflowWrap: 'anywhere' }}>{event.notes}</Typography> : null}
        {event.works.length ? (
          <Stack component="ul" spacing={0.75} sx={{ m: 0, pl: 2.25 }}>
            {event.works.map((w, i) => (
              <li key={i}>
                <Typography variant="body2">{w.description}</Typography>
                {w.parts.length ? (
                  <Typography variant="caption" color="text.secondary" component="div">
                    {w.parts.map((p) => (p.quantity > 1 ? `${p.name} × ${p.quantity}` : p.name)).join(', ')}
                  </Typography>
                ) : null}
              </li>
            ))}
          </Stack>
        ) : null}
        <ProofList carId={carId} eventId={event.id} />
        <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
          <Button size="small" variant="outlined" onClick={() => setEditOpen(true)}>{t('common:edit')}</Button>
          <Button size="small" color="error" onClick={() => setConfirmOpen(true)}>{t('common:delete')}</Button>
        </Stack>
      </GroupRow>
      <EventFormDialog open={editOpen} onClose={() => setEditOpen(false)} carId={carId} mode="edit" event={event} />
      <ConfirmDialog open={confirmOpen} title={t('event:deleteTitle')} message={t('event:deleteConfirm')}
        confirmLabel={t('common:delete')} loading={del.isPending}
        onConfirm={async () => { await del.mutateAsync(event.id); setConfirmOpen(false); }}
        onClose={() => setConfirmOpen(false)} />
    </>
  );
}
