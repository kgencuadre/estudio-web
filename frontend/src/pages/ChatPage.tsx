import { useEffect, useState } from 'react';
import { apiFetch } from '../api';
import { ChatWidget } from '../components/ChatWidget';
import { DEFAULT_SITE_CONTENT, type SiteContentData } from '../components/admin/WebsiteContentTab';
import { applyTheme } from '../ui/theme';
import { pageTitle } from '../components/pageTitle';

interface StudioChatInfo {
  studio_name: string;
  content: SiteContentData;
}

export function ChatPage() {
  const [studioName, setStudioName] = useState('');
  const [content, setContent] = useState(DEFAULT_SITE_CONTENT);

  useEffect(() => {
    apiFetch<StudioChatInfo>('/api/studio')
      .then((studio) => {
        setStudioName(studio.studio_name);
        setContent(studio.content);
        document.title = pageTitle('Chat', studio.studio_name);
        applyTheme(studio.content.site_theme, studio.content.brand_color);
      })
      .catch(() => {});
  }, []);

  return <main className="h-dvh overflow-hidden bg-ui-bg"><ChatWidget studioName={studioName} fullPage greeting={content.chat_greeting} buttonLabel={content.chat_button_label} statusLabel={content.chat_status_label} phoneLabel={content.chat_phone_label} phonePlaceholder={content.chat_phone_placeholder} inputPlaceholder={content.chat_input_placeholder} loadingLabel={content.chat_loading_label} errorMessage={content.chat_error_message} sendLabel={content.chat_send_label} uploadTitle={content.chat_upload_title} fullPageHint={content.chat_fullpage_hint} callsEnabled={content.web_calls_enabled ?? true} /></main>;
}
