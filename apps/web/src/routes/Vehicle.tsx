import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Alert, Box, Button, Container, Fade, Stack, Typography } from '@mui/material';
import type { Car } from '@carlog/contracts';
import { useCar, useCreateChatSession, useDeleteCar, useEvents, useReminders } from '../queries';
import { reminderStatus, todayISO } from '../lib/reminder-view';
import { BottomNav, SideNav, TAB_KEYS, type DueCount, type TabKey } from '../components/car/CarNav';
import { CarHero } from '../components/car/CarHero';
import { CarOverview } from '../components/car/CarOverview';
import { CarFormDialog } from '../components/CarFormDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EventFormDialog } from '../components/EventFormDialog';
import { ShareCarDialog } from '../components/ShareCarDialog';
import { AddRecordSheet } from '../components/AddRecordSheet';
import { ImportEventsDialog } from '../components/ImportEventsDialog';
import { ScanInvoiceDialog } from '../components/ScanInvoiceDialog';
import { ChatPanel } from '../components/ChatPanel';
import { RemindersSection, type RemindersSectionHandle } from '../components/RemindersSection';
import { QuickOdometerSheet } from '../components/QuickOdometerSheet';
import { ReminderFormDialog } from '../components/ReminderFormDialog';
import { ServiceTimeline } from '../components/ServiceTimeline';
import { AppShell } from '../components/ui/AppShell';
import { GroupSkeleton } from '../components/ui/skeletons';
import { GARAGE_PATH } from '../lib/paths';
import { tokens } from '../theme/tokens';
import { buildCarExport } from '../lib/car-export';
import { downloadJson, exportFilename } from '../lib/download-json';

const isTabKey = (v: string | null): v is TabKey => TAB_KEYS.includes(v as TabKey);

function VehicleDetail({ car }: { car: Car }) {
  const { t } = useTranslation(['vehicle', 'car', 'event', 'reminders', 'chat']);
  const navigate = useNavigate();
  const del = useDeleteCar();
  const [editOpen, setEditOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [reminderFormOpen, setReminderFormOpen] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);
  const [odometerOpen, setOdometerOpen] = useState(false);
  // The reminders tab owns its form (it also edits), so its "+" goes through this handle.
  const remindersRef = useRef<RemindersSectionHandle>(null);
  // The active tab lives in the URL (?tab=reminders) so refresh and back/forward keep the
  // user's place; the default (the car itself) stays out of the URL.
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const tab: TabKey = isTabKey(tabParam) ? tabParam : 'car';
  const setTab = (next: TabKey) => {
    setSearchParams(next === 'car' ? {} : { tab: next }, { replace: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  // A push notification (stale odometer) deep-links here with ?odometer=1 to open the
  // quick-update sheet directly; strip the param immediately so it doesn't reopen on
  // back-navigation or a refresh.
  useEffect(() => {
    if (searchParams.get('odometer') !== '1') return;
    setOdometerOpen(true);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('odometer');
      return next;
    }, { replace: true });
  }, [searchParams, setSearchParams]);

  // The add button follows the active tab: chat starts a conversation, reminders adds a
  // reminder, the rest offer the ways to add a record.
  const createChatSession = useCreateChatSession(car.id);
  const triggerAdd = () => {
    if (tab === 'chat') void createChatSession.mutateAsync().then((s) => navigate(`/cars/${car.id}/chat/${s.id}`));
    else if (tab === 'reminders') remindersRef.current?.openAdd();
    else setAddSheetOpen(true);
  };
  const addLabel = tab === 'chat' ? t('chat:newChat') : tab === 'reminders' ? t('reminders:add') : t('event:addService');

  const { data: events, isError: eventsFailed } = useEvents(car.id);
  const { data: reminders, isError: remindersFailed } = useReminders(car.id);
  const statuses = (reminders ?? []).map((r) => reminderStatus(r, car.mileage, todayISO()));
  const due: DueCount = {
    overdue: statuses.filter((s) => s === 'overdue').length,
    dueSoon: statuses.filter((s) => s === 'due_soon').length,
  };

  const onDelete = async () => { await del.mutateAsync(car.id); navigate(GARAGE_PATH, { replace: true }); };
  const onExport = () => {
    if (!events || !reminders) return;
    setExportFailed(false);
    try {
      const file = buildCarExport(car, events, reminders, new Date().toISOString());
      downloadJson(exportFilename(car.make, car.model, todayISO()), file);
    } catch {
      // buildCarExport ends in CarExportSchema.parse, which throws for e.g. a car with
      // more than MAX_JOB_EVENTS events: surface it instead of failing silently.
      setExportFailed(true);
    }
  };

  const nav = { tab, onTab: setTab, onAdd: triggerAdd, addLabel, due };

  return (
    <Box sx={{ display: 'flex', bgcolor: 'background.default' }}>
      <SideNav {...nav} />
      <Box component="main" sx={{ flexGrow: 1, minWidth: 0 }}>
        <AppShell>
          {tab === 'car' ? (
            <CarHero
              car={car}
              onOdometer={() => setOdometerOpen(true)}
              actions={{
                onEdit: () => setEditOpen(true), onShare: () => setShareOpen(true), onExport,
                onDelete: () => setConfirmOpen(true), canExport: Boolean(events && reminders),
              }}
            />
          ) : null}
          <Box sx={{
            maxWidth: { xs: 688, md: tab === 'car' ? 1192 : 760 }, mx: 'auto', px: { xs: 2, sm: 3, md: 4.5 },
            pt: tab === 'car' ? { xs: 1.75, md: 3 } : { xs: 'calc(env(safe-area-inset-top) + 16px)', md: 3.5 },
          }}>
            {/* `key` remounts the panel on a tab switch, which is what plays the fade. */}
            <Fade in key={tab} timeout={tokens.motion.duration.fast}>
              <Box>
                {tab === 'car' ? (
                  <CarOverview
                    car={car} events={events} reminders={reminders} failed={eventsFailed || remindersFailed}
                    onReminders={() => setTab('reminders')} onHistory={() => setTab('history')}
                    onAddReminder={() => setReminderFormOpen(true)} onAddRecord={() => setAddSheetOpen(true)}
                  />
                ) : tab === 'history' ? (
                  <ServiceTimeline car={car} onAdd={() => setAddSheetOpen(true)} />
                ) : tab === 'reminders' ? (
                  <RemindersSection ref={remindersRef} car={car} />
                ) : (
                  <ChatPanel car={car} onNew={triggerAdd} />
                )}
              </Box>
            </Fade>
            {del.isError || exportFailed ? (
              <Stack spacing={1} sx={{ mt: 2 }}>
                {del.isError ? <Alert severity="error">{t('vehicle:deleteFailed')}</Alert> : null}
                {exportFailed ? <Alert severity="error" onClose={() => setExportFailed(false)}>{t('vehicle:exportFailed')}</Alert> : null}
              </Stack>
            ) : null}
          </Box>
        </AppShell>
      </Box>
      <BottomNav {...nav} />

      <CarFormDialog open={editOpen} onClose={() => setEditOpen(false)} mode="edit" car={car} />
      <ConfirmDialog
        open={confirmOpen}
        title={t('car:deleteTitle')}
        message={t('car:deleteConfirm')}
        onConfirm={onDelete}
        onClose={() => setConfirmOpen(false)}
        loading={del.isPending}
      />
      <ShareCarDialog open={shareOpen} onClose={() => setShareOpen(false)} car={car} />
      <ImportEventsDialog carId={car.id} open={importOpen} onClose={() => setImportOpen(false)} />
      <ScanInvoiceDialog carId={car.id} open={scanOpen} onClose={() => setScanOpen(false)} />
      <QuickOdometerSheet open={odometerOpen} onClose={() => setOdometerOpen(false)} car={car} />
      <EventFormDialog open={manualOpen} onClose={() => setManualOpen(false)} carId={car.id} mode="create" />
      <ReminderFormDialog open={reminderFormOpen} onClose={() => setReminderFormOpen(false)} carId={car.id} mode="create" />
      <AddRecordSheet
        open={addSheetOpen}
        onClose={() => setAddSheetOpen(false)}
        onScan={() => setScanOpen(true)}
        onImport={() => setImportOpen(true)}
        onManual={() => setManualOpen(true)}
      />
    </Box>
  );
}

export function Vehicle() {
  const { t } = useTranslation(['vehicle', 'common']);
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data: car, isLoading, isError } = useCar(id);

  if (isLoading) {
    return (
      <AppShell>
        {/* The orange area at its real height, so the page does not jump when the car arrives. */}
        <Box sx={{ bgcolor: 'primary.main', height: { xs: 'calc(env(safe-area-inset-top) + 262px)', md: 210 } }} />
        <Container maxWidth="sm" sx={{ pt: 2 }}><GroupSkeleton rows={3} /></Container>
      </AppShell>
    );
  }
  if (isError || !car) {
    return (
      <AppShell>
        <Container sx={{ py: 8, textAlign: 'center' }}>
          <Typography variant="h6" gutterBottom>{t('vehicle:notFound')}</Typography>
          <Button variant="contained" onClick={() => navigate(GARAGE_PATH)}>{t('vehicle:backToGarage')}</Button>
        </Container>
      </AppShell>
    );
  }
  return <VehicleDetail key={car.id} car={car} />;
}
