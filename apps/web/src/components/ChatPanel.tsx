import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button, ButtonBase, Box, Card, IconButton, ListItemIcon, ListItemText, Menu, MenuItem, Stack, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import MoreHorizIcon from '@mui/icons-material/MoreHoriz';
import SmartToyOutlinedIcon from '@mui/icons-material/SmartToyOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubbleOutline';
import type { Car } from '@carlog/contracts';
import { useChatSessions, useDeleteChatSession, useRenameChatSession } from '../queries';
import { formatDate } from '../i18n/format';
import { carName } from '../lib/car-name';
import { GroupSkeleton } from './ui/skeletons';
import { ScreenTitle } from './ui/ScreenTitle';
import { SoftBadge } from './ui/SoftBadge';
import { Modal } from './ui/Modal';
import { ConfirmDialog } from './ConfirmDialog';

// The Chat tab: a list of the car's chat sessions. Opening one navigates to the
// dedicated full-screen conversation page (/cars/:id/chat/:sid).
export function ChatPanel({ car, onNew }: { car: Car; onNew: () => void }) {
  const carId = car.id;
  const { t, i18n } = useTranslation(['chat', 'common', 'vehicle']);
  const navigate = useNavigate();
  const sessions = useChatSessions(carId);
  const deleteSession = useDeleteChatSession(carId);
  const renameSession = useRenameChatSession(carId);

  const [renaming, setRenaming] = useState<{ sid: string; title: string } | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const [menu, setMenu] = useState<{ anchor: HTMLElement; sid: string; title: string } | null>(null);

  const openChat = (sid: string) => navigate(`/cars/${carId}/chat/${sid}`);

  const list = sessions.data ?? [];

  return (
    <Stack spacing={2.5}>
      <ScreenTitle title={t('vehicle:tabChat')} overline={carName(car)} />
      {sessions.isLoading ? (
        <GroupSkeleton rows={3} />
      ) : list.length === 0 ? (
        <Stack spacing={2} alignItems="center" sx={{ textAlign: 'center', py: 5, px: 2 }}>
          <SoftBadge><SmartToyOutlinedIcon sx={{ fontSize: 32 }} /></SoftBadge>
          <Typography color="text.secondary" sx={{ maxWidth: 360 }}>{t('chat:empty')}</Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={onNew}>{t('chat:newChat')}</Button>
        </Stack>
      ) : (
        <Card>
          {list.map((s, i) => (
            <Stack key={s.id} direction="row" alignItems="center" sx={{ position: 'relative', pr: 1 }}>
              {i > 0 ? <Box aria-hidden sx={{ position: 'absolute', top: 0, left: 66, right: 0, borderTop: 1, borderColor: 'divider' }} /> : null}
              <ButtonBase onClick={() => openChat(s.id)} sx={{ flexGrow: 1, minWidth: 0, minHeight: 64, pl: 1.75, py: 1.25, gap: 1.5, justifyContent: 'flex-start', textAlign: 'left', font: 'inherit', '&.Mui-focusVisible': { bgcolor: 'action.focus' } }}>
                <SoftBadge size={40}><ChatBubbleOutlineIcon sx={{ fontSize: 21 }} /></SoftBadge>
                <Box sx={{ minWidth: 0 }}>
                  <Typography noWrap sx={{ fontSize: 16, lineHeight: '21px', fontWeight: 800 }}>{s.title || t('chat:newChat')}</Typography>
                  <Typography sx={{ fontSize: 13, lineHeight: '18px', fontWeight: 700, color: 'text.secondary' }}>{formatDate(s.updatedAt, i18n.language)}</Typography>
                </Box>
              </ButtonBase>
              <IconButton aria-label={t('chat:sessionActions')} aria-haspopup="menu" onClick={(e) => setMenu({ anchor: e.currentTarget, sid: s.id, title: s.title })}>
                <MoreHorizIcon />
              </IconButton>
            </Stack>
          ))}
        </Card>
      )}
      <Menu anchorEl={menu?.anchor} open={menu !== null} onClose={() => setMenu(null)}>
        <MenuItem onClick={() => { if (menu) setRenaming({ sid: menu.sid, title: menu.title }); setMenu(null); }}>
          <ListItemIcon><EditOutlinedIcon fontSize="small" /></ListItemIcon>
          <ListItemText>{t('chat:rename')}</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => { if (menu) setDeleting(menu.sid); setMenu(null); }} sx={{ color: 'error.main' }}>
          <ListItemIcon><DeleteOutlineIcon fontSize="small" color="error" /></ListItemIcon>
          <ListItemText>{t('common:delete')}</ListItemText>
        </MenuItem>
      </Menu>

      <Modal
        open={renaming !== null} onClose={() => setRenaming(null)} title={t('chat:renameTitle')}
        onSubmit={(e) => {
          e.preventDefault();
          if (renaming && renaming.title.trim()) void renameSession.mutateAsync({ sid: renaming.sid, title: renaming.title.trim() });
          setRenaming(null);
        }}
        actions={<Button type="submit" variant="contained">{t('common:save')}</Button>}
      >
        <TextField autoFocus fullWidth size="small" value={renaming?.title ?? ''}
          onChange={(e) => setRenaming((r) => (r ? { ...r, title: e.target.value } : r))} inputProps={{ maxLength: 120 }} />
      </Modal>

      <ConfirmDialog
        open={deleting !== null} title={t('chat:deleteTitle')} message={t('chat:deleteConfirm')}
        confirmLabel={t('common:delete')} loading={deleteSession.isPending}
        onConfirm={async () => { if (deleting) { await deleteSession.mutateAsync(deleting); setDeleting(null); } }}
        onClose={() => setDeleting(null)} />
    </Stack>
  );
}
