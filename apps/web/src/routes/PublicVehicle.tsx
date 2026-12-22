import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Alert, Box, Button, Card, CardContent, Container, Stack, Typography, useTheme,
} from '@mui/material';
import LocalGasStationIcon from '@mui/icons-material/LocalGasStation';
import EvStationIcon from '@mui/icons-material/EvStation';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import type { EventCategory, FuelType, PublicCar, PublicEvent } from '@carlog/contracts';
import { usePublicCar } from '../queries';
import { CATEGORY_META, categoryTint } from '../lib/event-category';
import { formatDate, formatNumber } from '../i18n/format';
import { VehicleHeroSkeleton, TimelineEntrySkeleton } from '../components/ui/skeletons';
import { EmptyState } from '../components/ui/EmptyState';
import { formatCost } from '../lib/format-cost';
import { carTitle, eventsByYear, ownLogUrl, partLabel, periodLabel, spendLabel } from '../lib/sale-page';
import { saveSalePdf } from '../lib/sale-pdf';
import { modeColors } from '../theme';
import { todayISO } from '../lib/reminder-view';

const FUEL_ICONS: Record<FuelType, React.ReactNode> = {
  petrol: <LocalGasStationIcon sx={{ fontSize: 16 }} />,
  diesel: <LocalGasStationIcon sx={{ fontSize: 16 }} />,
  lpg: <LocalGasStationIcon sx={{ fontSize: 16 }} />,
  electric: <EvStationIcon sx={{ fontSize: 16 }} />,
  hybrid: <EvStationIcon sx={{ fontSize: 16 }} />,
  other: <LocalGasStationIcon sx={{ fontSize: 16 }} />,
};

// VIN/plate as a quiet reference detail — label chip + monospace value, mirroring
// Vehicle.tsx's VinRow but generic enough for either field.
function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, letterSpacing: '0.06em' }}>
        {label}
      </Typography>
      <Typography
        variant="body2"
        sx={{
          fontFamily: '"SFMono-Regular", ui-monospace, Menlo, monospace',
          fontWeight: 500,
          letterSpacing: '0.04em',
          wordBreak: 'break-all',
          color: 'text.secondary',
        }}
      >
        {value}
      </Typography>
    </Stack>
  );
}

const eventDay = (date: string, lang: string) => formatDate(`${date}T00:00:00.000Z`, lang);

function CategoryDot({ category, size = 34 }: { category: EventCategory; size?: number }) {
  const { t } = useTranslation(['event']);
  const theme = useTheme();
  const { color, Icon } = CATEGORY_META[category];
  return (
    <Box
      role="img"
      aria-label={t(`event:category_${category}`)}
      sx={{
        width: size, height: size, borderRadius: '50%', flexShrink: 0,
        display: 'grid', placeItems: 'center',
        color, bgcolor: categoryTint(color, theme.palette.mode),
      }}
    >
      <Icon sx={{ fontSize: size * 0.56 }} />
    </Box>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary" component="div">{label}</Typography>
      <Typography sx={{ fontWeight: 800, overflowWrap: 'anywhere' }}>{value}</Typography>
    </Box>
  );
}

function PublicHero({ car }: { car: PublicCar }) {
  const { t, i18n } = useTranslation(['share', 'car', 'vehicle']);
  const lang = i18n.language;
  const { summary } = car;
  const facts = [
    { label: t('vehicle:statOdometer'), value: car.mileage > 0 ? `${formatNumber(car.mileage, lang)} ${t('vehicle:mileageUnit')}` : '' },
    { label: t('share:records'), value: String(summary.recordCount) },
    { label: t('share:period'), value: periodLabel(summary) },
    { label: t('share:spent'), value: spendLabel(summary.spend, lang) },
  ].filter((f) => f.value);

  return (
    <Card>
      <CardContent sx={{ p: { xs: 2.5, sm: 3 }, '&:last-child': { pb: { xs: 2.5, sm: 3 } } }}>
        <Typography variant="body2" sx={{ fontWeight: 800, color: (theme) => modeColors(theme).accentText }}>{t('share:historyBadge')}</Typography>
        <Typography variant="h4" component="h1" sx={{ mt: 0.5, overflowWrap: 'anywhere' }}>{carTitle(car)}</Typography>
        <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mt: 0.75, color: 'text.secondary' }}>
          {FUEL_ICONS[car.fuelType]}
          <Typography variant="body2" sx={{ fontWeight: 500 }}>
            {[
              car.year, t(`car:fuelType_${car.fuelType}`),
              car.engineVolume ? `${formatNumber(car.engineVolume, lang)} L` : null,
            ].filter(Boolean).join(' · ')}
          </Typography>
        </Stack>

        <Box sx={{ mt: 2.5, display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', sm: `repeat(${facts.length}, 1fr)` } }}>
          {facts.map((f) => <Fact key={f.label} {...f} />)}
        </Box>

        {car.vin || car.licensePlate ? (
          <Stack spacing={1} sx={{ mt: 2.5, pt: 2, borderTop: 1, borderColor: 'divider' }}>
            {car.vin ? <DetailRow label={t('car:vin')} value={car.vin} /> : null}
            {car.licensePlate ? <DetailRow label={t('car:licensePlate')} value={car.licensePlate} /> : null}
          </Stack>
        ) : null}
      </CardContent>
    </Card>
  );
}

// "When was the oil last changed?" is a buyer's first question, so it is answered up front.
function LatestWorks({ latest }: { latest: PublicCar['summary']['latest'] }) {
  const { t, i18n } = useTranslation(['share', 'event', 'vehicle']);
  if (!latest.length) return null;
  return (
    <Card>
      <CardContent>
        <Typography variant="h6" component="h2">{t('share:latestTitle')}</Typography>
        <Stack spacing={1.5} sx={{ mt: 1.5 }}>
          {latest.map((l) => (
            <Stack key={l.category} direction="row" spacing={1.5} alignItems="center">
              <CategoryDot category={l.category} />
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontWeight: 700 }}>{t(`event:category_${l.category}`)}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {eventDay(l.date, i18n.language)}
                  {l.mileage > 0 ? ` ${t('share:atMileage', { mileage: `${formatNumber(l.mileage, i18n.language)} ${t('vehicle:mileageUnit')}` })}` : ''}
                </Typography>
              </Box>
            </Stack>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}

function PdfButton({ car }: { car: PublicCar }) {
  const { t, i18n } = useTranslation(['share', 'event', 'vehicle', 'car']);
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  const onClick = async () => {
    setState('busy');
    try {
      await saveSalePdf(car, { t, lang: i18n.language, url: `${window.location.origin}/s/${car.id}`, today: todayISO() });
      setState('idle');
    } catch (err) {
      console.error('pdf failed', err);
      setState('failed');
    }
  };
  return (
    <Stack spacing={1}>
      <Button variant="outlined" startIcon={<PictureAsPdfIcon />} onClick={() => void onClick()} disabled={state === 'busy'}>
        {t('share:pdf')}
      </Button>
      {state === 'failed' ? <Alert severity="error">{t('share:pdfFailed')}</Alert> : null}
    </Stack>
  );
}

function OwnLogCard() {
  const { t, i18n } = useTranslation(['share']);
  return (
    <Card sx={{ bgcolor: (theme) => (theme.palette.mode === 'dark' ? 'rgba(255,122,69,0.16)' : 'rgba(255,122,69,0.12)') }}>
      <CardContent sx={{ p: { xs: 2.5, sm: 3 }, '&:last-child': { pb: { xs: 2.5, sm: 3 } } }}>
        <Typography variant="h5" component="h2">{t('share:ctaTitle')}</Typography>
        <Typography color="text.secondary" sx={{ mt: 1 }}>{t('share:ctaBody')}</Typography>
        <Button variant="contained" size="large" href={ownLogUrl(i18n.language)} sx={{ mt: 2, width: { xs: '100%', sm: 'auto' } }}>
          {t('share:ctaButton')}
        </Button>
      </CardContent>
    </Card>
  );
}

function PageFrame({ children }: { children: React.ReactNode }) {
  const { t, i18n } = useTranslation(['share']);
  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <Container maxWidth="sm" sx={{ pt: 'calc(env(safe-area-inset-top) + 12px)', pb: 5 }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" component="header" sx={{ mb: 1.5 }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Box component="img" src="/icons/icon-192.png" alt="" sx={{ width: 32, height: 32, borderRadius: 2 }} />
            <Typography sx={{ fontWeight: 900 }}>CarLog</Typography>
          </Stack>
          <Button href={ownLogUrl(i18n.language)}>{t('share:ctaShort')}</Button>
        </Stack>
        {children}
      </Container>
    </Box>
  );
}

function PublicEventCard({ event }: { event: PublicEvent }) {
  const { t, i18n } = useTranslation(['event', 'share', 'vehicle']);
  const isKnownCategory = (Object.keys(CATEGORY_META) as string[]).includes(event.category);
  const category: EventCategory = isKnownCategory ? (event.category as EventCategory) : 'other';

  return (
    <Card sx={{ borderRadius: 2 }}>
      <CardContent>
        <Stack direction="row" spacing={1.25} alignItems="center">
          <CategoryDot category={category} />
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>
              {event.title || t(`event:category_${category}`)}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {[
                eventDay(event.date, i18n.language),
                event.mileage > 0 ? `${formatNumber(event.mileage, i18n.language)} ${t('vehicle:mileageUnit')}` : null,
                formatCost(event.cost, event.currency, i18n.language),
              ].filter(Boolean).join(' · ')}
            </Typography>
          </Box>
        </Stack>

        {event.notes ? <Typography variant="body2" color="text.secondary" sx={{ mt: 1, overflowWrap: 'anywhere' }}>{event.notes}</Typography> : null}

        {event.works.length ? (
          <Stack component="ul" spacing={0.75} sx={{ mt: 1.25, mb: 0, pl: 2.5 }}>
            {event.works.map((w, i) => (
              <li key={i}>
                <Typography variant="body2">{w.description}</Typography>
                {w.parts.length ? (
                  <Typography variant="caption" color="text.secondary" component="div">
                    {t('share:partsLine', { parts: w.parts.map(partLabel).join(', ') })}
                  </Typography>
                ) : null}
              </li>
            ))}
          </Stack>
        ) : null}
      </CardContent>
    </Card>
  );
}

function PublicVehicleDetail({ car }: { car: PublicCar }) {
  const { t } = useTranslation(['share', 'event']);
  useEffect(() => {
    const previous = document.title;
    document.title = `${carTitle(car)}, ${car.year}`;
    return () => { document.title = previous; };
  }, [car]);

  return (
    <Stack spacing={{ xs: 2, sm: 2.5 }}>
      <PublicHero car={car} />
      <LatestWorks latest={car.summary.latest} />
      <PdfButton car={car} />

      <Typography variant="h5" component="h2" sx={{ pt: 1 }}>{t('share:historyTitle')}</Typography>
      {car.events.length ? eventsByYear(car.events).map(([year, events]) => (
        <Stack key={year} spacing={1.5}>
          <Typography variant="subtitle2" component="h3" color="text.secondary">{year}</Typography>
          {events.map((event) => <PublicEventCard key={event.id} event={event} />)}
        </Stack>
      )) : <Typography color="text.secondary">{t('event:empty')}</Typography>}
      <Typography variant="body2" color="text.secondary">{t('share:ownerNote')}</Typography>

      <OwnLogCard />
    </Stack>
  );
}

export function PublicVehicle() {
  const { t } = useTranslation(['share']);
  const { carId = '' } = useParams<{ carId: string }>();
  const { data: car, isLoading, isError } = usePublicCar(carId);

  if (isLoading) {
    return (
      <PageFrame>
        <Stack spacing={2}>
          <VehicleHeroSkeleton />
          {[0, 1, 2].map((i) => <TimelineEntrySkeleton key={i} />)}
        </Stack>
      </PageFrame>
    );
  }

  if (isError || !car) {
    return (
      <PageFrame>
        <EmptyState title={t('share:notShared')} description={t('share:notSharedHint')} />
        <OwnLogCard />
      </PageFrame>
    );
  }

  return <PageFrame><PublicVehicleDetail car={car} /></PageFrame>;
}
