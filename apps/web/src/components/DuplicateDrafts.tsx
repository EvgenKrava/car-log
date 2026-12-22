import { Alert, Button, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';
import type { Event } from '@carlog/contracts';
import { formatCost } from '../lib/format-cost';
import { formatDate, formatNumber } from '../i18n/format';

/** Above the drafts of an import or a scan: how many repeat the history, and one tap to drop them. */
export function DuplicateDraftsAlert({ count, onRemove }: { count: number; onRemove: () => void }) {
  const { t } = useTranslation(['import']);
  if (count === 0) return null;
  return (
    <Alert severity="warning">
      {t('import:dupSummary', { count })}
      <Button size="small" color="inherit" onClick={onRemove} sx={{ display: 'block', mt: 0.5, ml: -1.75 }}>
        {t('import:dupRemove')}
      </Button>
    </Alert>
  );
}

/** On a draft: the record in the history that it seems to repeat. */
export function DuplicateDraftHint({ record }: { record: Event }) {
  const { t, i18n } = useTranslation(['import', 'event', 'vehicle']);
  const lang = i18n.language;
  const details = [
    record.title || t(`event:category_${record.category}`),
    formatDate(`${record.date}T00:00:00.000Z`, lang),
    record.mileage > 0 ? `${formatNumber(record.mileage, lang)} ${t('vehicle:mileageUnit')}` : null,
    formatCost(record.cost, record.currency, lang),
  ].filter(Boolean).join(' · ');
  return (
    <Typography variant="body2" color="warning.main" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>
      {t('import:dupHint', { record: details })}
    </Typography>
  );
}
