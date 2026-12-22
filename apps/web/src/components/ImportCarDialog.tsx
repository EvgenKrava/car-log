import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Alert, Box, Button, Stack, Typography } from '@mui/material';
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined';
import { CarExportSchema, CAR_EXPORT_FORMAT, type Car, type CarExport } from '@carlog/contracts';
import { Modal } from './ui/Modal';
import { useCars, useCreateEvent, useEvents, useImportCar } from '../queries';
import { carName } from '../lib/car-name';
import { findSameCar, missingRecords } from '../lib/duplicates';
import { formatDate, formatNumber } from '../i18n/format';

type ParseResult =
  | { kind: 'ok'; file: CarExport }
  | { kind: 'badFile' }
  | { kind: 'newerVersion' }
  | { kind: 'corrupt' };

// Distinguish "not our file at all" from "our file, newer version" so the error
// message can tell the user to update instead of blaming the file.
function parseExport(text: string): ParseResult {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { kind: 'badFile' }; }
  const parsed = CarExportSchema.safeParse(raw);
  if (parsed.success) return { kind: 'ok', file: parsed.data };
  // Nothing below may dereference `raw` unless it's a non-null object — `raw` can
  // legitimately be `null`, a number, a string, etc. (JSON.parse('null') succeeds).
  const isObject = typeof raw === 'object' && raw !== null;
  const looksOurs = isObject && (raw as { format?: unknown }).format === CAR_EXPORT_FORMAT;
  const version = isObject && typeof (raw as { version?: unknown }).version === 'number'
    ? (raw as { version: number }).version
    : undefined;
  const newer = looksOurs && typeof version === 'number' && version > 1;
  if (looksOurs && (version === 1 || version === undefined)) return { kind: 'corrupt' };
  return newer ? { kind: 'newerVersion' } : { kind: 'badFile' };
}

// "Галя (Toyota Corolla, 2020)"; without a nickname, just "Toyota Corolla, 2020".
const carLabel = (car: Car): string => {
  const model = `${car.make} ${car.model}, ${car.year}`;
  return car.nickname ? `${carName(car)} (${model})` : model;
};

export function ImportCarDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation(['garage', 'common']);
  const navigate = useNavigate();
  const importCar = useImportCar();
  const inputRef = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<CarExport | null>(null);
  const [error, setError] = useState<'badFile' | 'newerVersion' | 'corrupt' | 'failed' | 'addFailed' | null>(null);

  // The file may be a car that is already here: importing always makes a new one, so offer
  // to open that car, or to add only what it lacks, before making a second copy.
  const { data: cars, isLoading: carsLoading } = useCars();
  const same = picked && cars ? findSameCar(picked.car, cars) : null;
  const { data: history } = useEvents(same?.car.id ?? '');
  const addRecord = useCreateEvent(same?.car.id ?? '');
  const missing = picked && history ? missingRecords(picked.events, history) : [];
  const [adding, setAdding] = useState(false);
  const busy = importCar.isPending || adding;

  const reset = () => { setPicked(null); setError(null); };
  const close = () => { reset(); onClose(); };

  const onPick = async (fl: FileList | null) => {
    reset();
    const f = fl?.[0];
    if (!f) return;
    const result = parseExport(await f.text());
    if (result.kind === 'ok') setPicked(result.file);
    else setError(result.kind);
  };

  const doImport = async () => {
    if (!picked) return;
    try {
      const car = await importCar.mutateAsync(picked);
      close();
      navigate(`/cars/${car.id}`);
    } catch {
      setError('failed');
    }
  };

  // One by one, as the text import does: after a failure the rest is still listed as missing.
  const addMissing = async () => {
    if (!same) return;
    setError(null);
    setAdding(true);
    try {
      for (const record of missing) await addRecord.mutateAsync(record);
      close();
      navigate(`/cars/${same.car.id}?tab=history`);
    } catch {
      setError('addFailed');
    } finally {
      setAdding(false);
    }
  };

  const errorText = {
    badFile: 'garage:importBadFile', newerVersion: 'garage:importNewerVersion', corrupt: 'garage:importCorrupt',
    failed: 'garage:importFailed', addFailed: 'garage:importAddFailed',
  } as const;

  return (
    <Modal open={open} onClose={busy ? undefined : close} title={t('garage:importTitle')}
      actions={
        <>
          <Button onClick={close} disabled={busy}>{t('common:cancel')}</Button>
          {same ? null : (
            <Button variant="contained" onClick={() => void doImport()} disabled={!picked || carsLoading || busy}>
              {t('garage:importAction')}
            </Button>
          )}
        </>
      }>
      <Stack spacing={2} sx={{ pt: 0.5 }}>
        {error ? (
          <Alert severity={error === 'failed' || error === 'addFailed' ? 'error' : 'warning'}>
            {t(errorText[error])}
          </Alert>
        ) : null}
        <input ref={inputRef} type="file" accept="application/json,.json" hidden
          onChange={(e) => { void onPick(e.target.files); e.target.value = ''; }} />
        <Button variant="outlined" startIcon={<UploadFileOutlinedIcon />}
          onClick={() => inputRef.current?.click()} disabled={busy}>
          {t('garage:importPick')}
        </Button>
        {picked ? (
          <Stack spacing={0.5}>
            <Typography sx={{ fontWeight: 600 }}>
              {t('garage:importPreview', {
                make: picked.car.make, model: picked.car.model,
                events: picked.events.length, reminders: picked.reminders.length,
              })}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {t('garage:importExportedAt', { date: formatDate(picked.exportedAt, i18n.language) })}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {t('garage:importMileage', { km: formatNumber(picked.car.mileage, i18n.language) })}
            </Typography>
          </Stack>
        ) : null}
        {picked && same ? (
          <>
            <Alert severity="warning">
              {t(same.certain ? 'garage:importSameCar' : 'garage:importSimilarCar', { name: carLabel(same.car) })}
              {history && picked.events.length > 0 ? (
                <Box sx={{ mt: 0.5 }}>
                  {missing.length > 0
                    ? t('garage:importMissing', { missing: missing.length, total: picked.events.length })
                    : t('garage:importNothingNew')}
                </Box>
              ) : null}
              {missing.length > 0 && picked.reminders.length > 0 ? (
                <Box sx={{ mt: 0.5 }}>{t('garage:importNoReminders')}</Box>
              ) : null}
            </Alert>
            <Stack spacing={1}>
              {missing.length > 0 ? (
                <Button variant="contained" onClick={() => void addMissing()} disabled={busy}>
                  {t('garage:importAddMissing', { count: missing.length })}
                </Button>
              ) : null}
              <Button variant={missing.length > 0 ? 'outlined' : 'contained'} disabled={busy}
                onClick={() => { close(); navigate(`/cars/${same.car.id}`); }}>
                {t('garage:importOpenExisting')}
              </Button>
              <Button onClick={() => void doImport()} disabled={busy}>{t('garage:importSeparate')}</Button>
            </Stack>
          </>
        ) : null}
      </Stack>
    </Modal>
  );
}
