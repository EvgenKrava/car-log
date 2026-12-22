import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Box, ButtonBase, Divider, IconButton, ListItemIcon, ListItemText, Menu, MenuItem, Typography } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import EditIcon from '@mui/icons-material/EditOutlined';
import FileDownloadIcon from '@mui/icons-material/FileDownloadOutlined';
import GarageIcon from '@mui/icons-material/WarehouseOutlined';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import MoreHorizIcon from '@mui/icons-material/MoreHoriz';
import PublicIcon from '@mui/icons-material/Public';
import SettingsIcon from '@mui/icons-material/SettingsOutlined';
import type { Car } from '@carlog/contracts';
import { useCars } from '../../queries';
import { formatNumber } from '../../i18n/format';
import { carName } from '../../lib/car-name';
import { GARAGE_PATH } from '../../lib/paths';
import { tokens } from '../../theme/tokens';
import { CarDrawing } from './CarDrawing';

const GLASS = 'rgba(255, 255, 255, 0.24)';
const focusRing = { outline: `3px solid ${tokens.color.onAccent}`, outlineOffset: 2 };

// The pill with the car's name: switches between cars and leads back to the garage.
function CarSwitcher({ car }: { car: Car }) {
  const { t } = useTranslation(['garage']);
  const navigate = useNavigate();
  const { data: cars } = useCars();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const go = (path: string) => { setAnchor(null); navigate(path); };
  return (
    <>
      <ButtonBase
        onClick={(e) => setAnchor(e.currentTarget)}
        aria-haspopup="menu"
        aria-expanded={anchor ? true : undefined}
        sx={{ height: 44, minWidth: 0, borderRadius: 999, pl: 2, pr: 1.25, gap: 0.5, bgcolor: GLASS, '&.Mui-focusVisible': focusRing }}
      >
        <Typography component="h1" noWrap sx={{ fontSize: 17, fontWeight: 800 }}>{carName(car)}</Typography>
        <KeyboardArrowDownIcon sx={{ fontSize: 22 }} />
      </ButtonBase>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
        {(cars ?? [car]).map((c) => (
          <MenuItem key={c.id} selected={c.id === car.id} onClick={() => go(`/cars/${c.id}`)}>
            <ListItemText primaryTypographyProps={{ noWrap: true, sx: { maxWidth: 240 } }}>{carName(c)}</ListItemText>
            {c.id === car.id ? <CheckIcon fontSize="small" sx={{ ml: 2 }} /> : null}
          </MenuItem>
        ))}
        <Divider />
        <MenuItem onClick={() => go(GARAGE_PATH)}>
          <ListItemIcon><GarageIcon fontSize="small" /></ListItemIcon>
          <ListItemText>{t('garage:title')}</ListItemText>
        </MenuItem>
      </Menu>
    </>
  );
}

export type CarActions = { onEdit: () => void; onShare: () => void; onExport: () => void; onDelete: () => void; canExport: boolean };

function CarMenu({ actions }: { actions: CarActions }) {
  const { t } = useTranslation(['vehicle', 'share', 'common']);
  const navigate = useNavigate();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const pick = (run: () => void) => () => { setAnchor(null); run(); };
  return (
    <>
      <IconButton
        aria-label={t('vehicle:carActions')}
        aria-haspopup="menu"
        onClick={(e) => setAnchor(e.currentTarget)}
        sx={{ width: 44, height: 44, flexShrink: 0, color: 'inherit', bgcolor: GLASS, '&:hover': { bgcolor: 'rgba(255,255,255,0.34)' }, '&.Mui-focusVisible': focusRing }}
      >
        <MoreHorizIcon />
      </IconButton>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
        <MenuItem onClick={pick(actions.onEdit)}>
          <ListItemIcon><EditIcon fontSize="small" /></ListItemIcon>
          <ListItemText>{t('common:edit')}</ListItemText>
        </MenuItem>
        <MenuItem onClick={pick(actions.onShare)}>
          <ListItemIcon><PublicIcon fontSize="small" /></ListItemIcon>
          <ListItemText>{t('share:menu')}</ListItemText>
        </MenuItem>
        <MenuItem onClick={pick(actions.onExport)} disabled={!actions.canExport}>
          <ListItemIcon><FileDownloadIcon fontSize="small" /></ListItemIcon>
          <ListItemText>{t('vehicle:exportHistory')}</ListItemText>
        </MenuItem>
        <MenuItem onClick={pick(actions.onDelete)} sx={{ color: 'error.main' }}>
          <ListItemIcon><DeleteIcon fontSize="small" color="error" /></ListItemIcon>
          <ListItemText>{t('common:delete')}</ListItemText>
        </MenuItem>
        <Divider />
        <MenuItem onClick={pick(() => navigate('/profile'))}>
          <ListItemIcon><SettingsIcon fontSize="small" /></ListItemIcon>
          <ListItemText>{t('common:settings')}</ListItemText>
        </MenuItem>
      </Menu>
    </>
  );
}

// The orange top of the "Car" tab: which car, how far it has gone, and the car itself
// standing on the edge.
export function CarHero({ car, actions, onOdometer }: { car: Car; actions: CarActions; onOdometer: () => void }) {
  const { t, i18n } = useTranslation(['vehicle']);
  return (
    <Box
      component="header"
      sx={{
        bgcolor: 'primary.main', color: tokens.color.onAccent, overflow: 'hidden',
        pt: { xs: 'calc(env(safe-area-inset-top) + 16px)', md: '28px' }, px: { xs: 2, sm: 3, md: 4.5 },
      }}
    >
      <Box sx={{ maxWidth: { xs: 640, md: 1120 }, mx: 'auto', position: 'relative' }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
          <CarSwitcher car={car} />
          <CarMenu actions={actions} />
        </Box>
        <Box sx={{ display: { md: 'flex' }, justifyContent: 'space-between', alignItems: 'flex-end', gap: 3 }}>
          <Box sx={{ mt: 1.75, px: 0.5, pb: { md: 3.5 }, display: 'flex', alignItems: 'center', justifyContent: { xs: 'space-between', md: 'flex-start' }, gap: 2.5 }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: { xs: 15, md: 16 }, lineHeight: '20px', fontWeight: 800, color: tokens.color.onAccentMuted }}>{t('vehicle:statOdometer')}</Typography>
              <Typography sx={{ fontSize: { xs: 46, md: 60 }, lineHeight: 1.1, fontWeight: 900, letterSpacing: '-0.03em', whiteSpace: 'nowrap' }}>
                {car.mileage > 0 ? formatNumber(car.mileage, i18n.language) : t('vehicle:statNotRecorded')}
                {car.mileage > 0 ? (
                  <Box component="span" sx={{ fontSize: { xs: 21, md: 26 }, letterSpacing: 0, ml: 0.75 }}>{t('vehicle:mileageUnit')}</Box>
                ) : null}
              </Typography>
            </Box>
            <IconButton
              onClick={onOdometer}
              aria-label={t('vehicle:odometerTitle')}
              sx={{ width: 44, height: 44, flexShrink: 0, bgcolor: tokens.color.onAccent, color: '#FFFFFF', '&:hover': { bgcolor: tokens.color.onAccentMuted }, '&.Mui-focusVisible': focusRing }}
            >
              <EditIcon sx={{ fontSize: 21 }} />
            </IconButton>
          </Box>
          <Box sx={{ mt: { xs: 1, md: -3 }, display: 'flex', justifyContent: 'center' }}>
            <CarDrawing width={{ xs: 300, md: 420 }} />
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
