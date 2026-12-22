import { useMemo, useState } from 'react';
import { Box, Button, Chip, IconButton, InputAdornment, Stack, TextField, Typography, useTheme } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import SearchIcon from '@mui/icons-material/Search';
import ClearIcon from '@mui/icons-material/Clear';
import { useTranslation } from 'react-i18next';
import { EVENT_CATEGORIES, type Car, type Event, type EventCategory } from '@carlog/contracts';
import { useEvents } from '../queries';
import { formatMoney } from '../i18n/format';
import { CATEGORY_META, categoryColor } from '../lib/event-category';
import { carName } from '../lib/car-name';
import { singleCurrencyTotal } from '../lib/spend';
import { EventCard } from './EventCard';
import { EmptyState } from './ui/EmptyState';
import { StatusView } from './ui/StatusView';
import { GroupSkeleton } from './ui/skeletons';
import { Group } from './ui/Group';
import { Reveal } from './ui/Reveal';
import { RoundButton } from './ui/RoundButton';
import { ScreenTitle } from './ui/ScreenTitle';

// Does an event match the free-text query? Searches the fields a user would
// reasonably remember: title, notes, and every work description / part name.
function matchesQuery(e: Event, q: string): boolean {
  if (!q) return true;
  const hay = [
    e.title, e.notes,
    ...e.works.flatMap((w) => [w.description, ...w.parts.map((p) => p.name)]),
  ].filter(Boolean).join(' ').toLowerCase();
  return hay.includes(q);
}

const yearOf = (dateISO: string): string => dateISO.slice(0, 4);

// The History tab: every record, newest first, a card per year. `onAdd` opens the page's
// add sheet; the add button itself lives in the navigation.
export function ServiceTimeline({ car, onAdd }: { car: Car; onAdd: () => void }) {
  const { t, i18n } = useTranslation(['event', 'vehicle']);
  const { palette } = useTheme();
  const { data: events, isLoading, isError } = useEvents(car.id);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<EventCategory | 'all'>('all');

  const total = events?.length ?? 0;
  // Offering a filter that matches nothing only leads to an empty screen.
  const categories = EVENT_CATEGORIES.filter((c) => events?.some((e) => e.category === c));

  // Newest first, then filter by category + query, then group by year.
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = [...(events ?? [])]
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .filter((e) => (category === 'all' || e.category === category) && matchesQuery(e, q));
    const byYear = new Map<string, Event[]>();
    for (const e of filtered) {
      const y = yearOf(e.date);
      (byYear.get(y) ?? byYear.set(y, []).get(y)!).push(e);
    }
    return [...byYear.entries()]; // insertion order === sorted (newest) order
  }, [events, query, category]);

  const toggleSearch = () => {
    if (searchOpen) setQuery('');
    setSearchOpen(!searchOpen);
  };

  const chip = (key: EventCategory | 'all') => {
    const active = category === key;
    const meta = key === 'all' ? null : CATEGORY_META[key];
    return (
      <Chip
        key={key}
        clickable
        aria-pressed={active}
        icon={meta && !active ? <meta.Icon sx={{ fontSize: 17, color: `${categoryColor(meta.color, palette.mode)} !important` }} /> : undefined}
        label={key === 'all' ? t('event:filterAll') : t(`event:category_${key}`)}
        onClick={() => setCategory(active ? 'all' : key)}
        sx={{
          flexShrink: 0, height: 36, fontSize: 14, fontWeight: 800, px: 0.5,
          '&&&&, &&&&:hover, &&&&.Mui-focusVisible': active
            ? { bgcolor: 'text.primary', color: 'background.default' }
            : { bgcolor: 'background.paper', color: 'text.primary' },
          '&&&&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main' },
        }}
      />
    );
  };

  return (
    <Stack spacing={2}>
      <ScreenTitle
        title={t('vehicle:tabHistory')}
        overline={carName(car)}
        actions={total > 0 ? (
          <RoundButton aria-label={t('event:searchPlaceholder')} aria-expanded={searchOpen} onClick={toggleSearch}>
            {searchOpen ? <ClearIcon /> : <SearchIcon />}
          </RoundButton>
        ) : null}
      />

      {searchOpen ? (
        <TextField
          fullWidth
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('event:searchPlaceholder')}
          inputProps={{ 'aria-label': t('event:searchPlaceholder') }}
          InputProps={{
            startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>,
            endAdornment: query ? (
              <InputAdornment position="end">
                <IconButton size="small" edge="end" aria-label={t('event:clearFilters')} onClick={() => setQuery('')}><ClearIcon fontSize="small" /></IconButton>
              </InputAdornment>
            ) : null,
          }}
        />
      ) : null}

      {categories.length > 1 ? (
        // Runs to the screen edge on phones, so a cut-off chip shows there is more.
        <Box>
          <Stack direction="row" spacing={1} sx={{ overflowX: 'auto', mx: { xs: -2, sm: 0 }, px: { xs: 2, sm: 0 }, py: 0.25, scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' } }}>
            {chip('all')}
            {categories.map(chip)}
          </Stack>
        </Box>
      ) : null}

      {isLoading ? (
        <StatusView state="loading" skeleton={<GroupSkeleton rows={5} />} />
      ) : isError ? (
        <StatusView state="error" message={t('event:loadError')} />
      ) : total === 0 ? (
        <EmptyState
          title={t('event:empty')}
          description={t('event:emptyHint')}
          action={<Button variant="contained" startIcon={<AddIcon />} onClick={onAdd}>{t('event:emptyAction')}</Button>}
        />
      ) : groups.length === 0 ? (
        <Stack alignItems="center" spacing={1.5} sx={{ py: 6, textAlign: 'center' }}>
          <Typography color="text.secondary">{t('event:noMatches')}</Typography>
          <Button onClick={() => { setQuery(''); setCategory('all'); }}>{t('event:clearFilters')}</Button>
        </Stack>
      ) : (
        <Box sx={{ display: 'grid', gap: 2.5 }}>
          {groups.map(([year, list], i) => {
            const sum = singleCurrencyTotal(list);
            return (
              <Reveal key={year} index={i}>
                <Group title={year} aside={sum ? formatMoney(sum.value, sum.currency, i18n.language) : undefined}>
                  {list.map((e) => <EventCard key={e.id} carId={car.id} event={e} />)}
                </Group>
              </Reveal>
            );
          })}
        </Box>
      )}
    </Stack>
  );
}
