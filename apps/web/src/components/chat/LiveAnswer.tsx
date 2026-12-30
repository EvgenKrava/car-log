import { useTranslation } from 'react-i18next';
import { Box } from '@mui/material';
import { AiAnswer, type AiRunState } from '@onlytools/ai-chat/react';
import '@onlytools/ai-chat/ai-chat.css';
import type { ChatAction } from '@carlog/contracts';
import { localeOf } from '../../i18n/format';
import { assistantBubble, ChatMarkdown } from './ChatBubble';
import { ChatActions } from './ChatActions';

const noop = () => undefined;

export const aiLocale = (lng: string) => localeOf(lng).slice(0, 2) as 'uk' | 'ru' | 'en';

// The shared live answer in CarLog's look. A proposed delete can be confirmed once the answer
// is finished and saved, so its buttons are off here.
export function LiveAnswer({ state }: { state: AiRunState<ChatAction> }) {
  const { t, i18n } = useTranslation(['chat']);
  return (
    <Box sx={(theme) => ({
      mt: state.run ? 2 : 0,
      '--ai-accent': theme.palette.primary.main,
      '--ai-on-accent': theme.palette.primary.contrastText,
      '--ai-muted': theme.palette.text.secondary,
      '--ai-bubble-width': 'none',
      '& .ai-bubble': { ...assistantBubble, whiteSpace: 'normal' },
    })}>
      <AiAnswer
        state={state}
        locale={aiLocale(i18n.language)}
        steps={{
          create_reminder: t('chat:stepReminder'), update_reminder: t('chat:stepReminder'), delete_reminder: t('chat:stepReminder'),
          create_event: t('chat:stepEvent'), update_event: t('chat:stepEvent'), delete_event: t('chat:stepEvent'),
          update_car: t('chat:stepCar'),
          search_events: t('chat:stepSearch'),
          sum_spend: t('chat:stepSum'),
        }}
        renderText={(text) => <ChatMarkdown>{text}</ChatMarkdown>}
        renderItems={(items) => <ChatActions actions={items} onResolve={noop} busy />}
      />
    </Box>
  );
}
