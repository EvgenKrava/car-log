import { useState } from 'react';
import {
  Alert, Box, Button, FormControlLabel, IconButton, InputAdornment, Stack, Switch, TextField, Typography,
} from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import IosShareIcon from '@mui/icons-material/IosShare';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { useTranslation } from 'react-i18next';
import { ShareSettingsSchema, type Car, type SetSharingInput } from '@carlog/contracts';
import { currentLanguage } from '../i18n/resolve-language';
import { carTitle } from '../lib/sale-page';
import { useSetCarSharing } from '../queries';
import { ListingText } from './ListingText';
import { Modal } from './ui/Modal';

type ShareCarDialogProps = {
  open: boolean;
  onClose: () => void;
  car: Car;
};

const DETAILS = [
  { key: 'vin', label: 'share:showVin' },
  { key: 'licensePlate', label: 'share:showPlate' },
  { key: 'costs', label: 'share:showCosts' },
  { key: 'notes', label: 'share:showNotes' },
] as const;

// Settings-style row: label on the left, switch on the right, tall enough to tap.
const ROW = { ml: 0, mr: 0, minHeight: 44, justifyContent: 'space-between' } as const;

// Owner-facing "Page for buyers" dialog: one switch opens the car's public page, the others
// add details that are private by default. The link is stable (derived from the car id).
export function ShareCarDialog({ open, onClose, car }: ShareCarDialogProps) {
  const { t, i18n } = useTranslation(['share', 'common']);
  const setSharing = useSetCarSharing();
  const [copied, setCopied] = useState(false);

  const link = `${window.location.origin}/s/${car.id}`;
  // While a change is being saved, show it as already made.
  const pending = setSharing.isPending ? setSharing.variables : undefined;
  const shared = pending?.shared ?? car.shared;
  const settings = pending?.settings ?? ShareSettingsSchema.parse(car.shareSettings ?? {});

  const save = (change: Partial<SetSharingInput>) => setSharing.mutate({
    carId: car.id, shared, ...change,
    settings: { ...settings, ...change.settings, lang: currentLanguage(i18n.language) },
  });

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard denied — no-op */
    }
  };

  const onShare = async () => {
    try {
      if (navigator.share) await navigator.share({ url: link, title: `${carTitle(car)}, ${car.year}` });
      else await onCopy();
    } catch {
      /* user dismissed the share sheet — no-op */
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('share:menu')}
      maxWidth="xs"
      actions={<Button onClick={onClose}>{t('share:done')}</Button>}
    >
      <Stack spacing={2} sx={{ mt: 1 }}>
        <FormControlLabel
          labelPlacement="start"
          sx={ROW}
          control={<Switch checked={shared} onChange={(e) => save({ shared: e.target.checked })} disabled={setSharing.isPending} />}
          label={t('share:toggle')}
        />
        <Typography variant="body2" color="text.secondary">
          {t('share:hint')}
        </Typography>
        {setSharing.isError ? <Alert severity="error">{t('share:saveFailed')}</Alert> : null}
        {shared ? (
          <>
            <Box>
              <Typography variant="subtitle2">{t('share:showTitle')}</Typography>
              <Stack>
                {DETAILS.map(({ key, label }) => (
                  <FormControlLabel
                    key={key}
                    labelPlacement="start"
                    sx={ROW}
                    control={(
                      <Switch
                        checked={settings[key]}
                        onChange={(e) => save({ settings: { ...settings, [key]: e.target.checked } })}
                        disabled={setSharing.isPending}
                      />
                    )}
                    label={t(label)}
                  />
                ))}
              </Stack>
            </Box>
            <TextField
              value={link}
              fullWidth
              size="small"
              helperText={copied ? t('share:copied') : ' '}
              InputProps={{
                readOnly: true,
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton aria-label={t('share:copy')} onClick={() => void onCopy()} edge="end">
                      <ContentCopyIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ),
              }}
              onFocus={(e) => e.target.select()}
            />
            <Stack spacing={1}>
              <Button variant="contained" startIcon={<IosShareIcon />} onClick={() => void onShare()}>
                {t('common:share')}
              </Button>
              <Button variant="outlined" startIcon={<OpenInNewIcon />} href={link} target="_blank" rel="noopener">
                {t('share:open')}
              </Button>
            </Stack>
            <ListingText car={car} settings={settings} link={link} />
          </>
        ) : null}
      </Stack>
    </Modal>
  );
}
