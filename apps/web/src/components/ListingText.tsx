import { useState } from 'react';
import { Box, Button, FormControlLabel, Stack, Switch, TextField, Typography } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import { useTranslation } from 'react-i18next';
import type { Car, ShareSettings } from '@carlog/contracts';
import { buildListingText } from '../lib/listing-text';
import { useEvents } from '../queries';

/** A ready description for auto.ria, OLX and the like, with the same details as the page for buyers. */
export function ListingText({ car, settings, link }: { car: Car; settings: ShareSettings; link: string }) {
  const { t, i18n } = useTranslation(['share', 'car', 'event', 'vehicle']);
  const { data: events, isError } = useEvents(car.id);
  // Off by default: auto.ria's rules forbid links in a listing and allow it to be removed.
  const [withLink, setWithLink] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!events) return isError ? <Typography variant="body2" color="error">{t('event:loadError')}</Typography> : null;

  const text = buildListingText(car, events, settings, { t, lang: i18n.language, link: withLink ? link : undefined });
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard denied: the text can still be selected by hand */
    }
  };

  return (
    <Box>
      <Typography variant="subtitle2">{t('share:listingTitle')}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{t('share:listingHint')}</Typography>
      <FormControlLabel
        labelPlacement="start"
        sx={{ ml: 0, mr: 0, minHeight: 44, width: '100%', justifyContent: 'space-between' }}
        control={<Switch checked={withLink} onChange={(e) => setWithLink(e.target.checked)} />}
        label={t('share:listingLink')}
      />
      {withLink ? <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{t('share:listingLinkHint')}</Typography> : null}
      <Stack spacing={1}>
        <TextField
          value={text} multiline maxRows={10} fullWidth
          InputProps={{ readOnly: true }} inputProps={{ 'aria-label': t('share:listingTitle') }}
        />
        <Button variant="outlined" startIcon={<ContentCopyIcon />} onClick={() => void onCopy()}>
          {copied ? t('share:copied') : t('share:listingCopy')}
        </Button>
      </Stack>
    </Box>
  );
}
