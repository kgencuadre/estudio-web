export interface Package {
  id: number;
  name: string;
  description: string;
  price: number;
  deliverables: string;
  is_popular?: boolean;
  is_active: boolean;
  kind?: 'servicio' | 'producto';
  category?: string;
  duration_minutes?: number;
  stock?: number | null;
  photo_url?: string;
  created_at: string;
}

export interface Photo {
  id: number;
  gallery_id: number;
  filename: string;
  original_name: string;
  is_portfolio_featured: boolean;
  is_client_favorite?: boolean;
  storage_type?: string;
  url: string;
  created_at: string;
}

export interface Gallery {
  id: number;
  client_id: number | null;
  slug: string;
  title: string;
  event_date: string;
  allow_download: boolean;
  is_public: boolean;
  has_pin?: boolean;
  locked?: boolean;
  access_pin?: string;
  expires_at?: string | null;
  included_favorites?: number;
  extra_photo_price?: number;
  selection_submitted_at?: string | null;
  selection_locked?: boolean;
  selection_notes?: string;
  selected_count?: number;
  extra_count?: number;
  extra_cost?: number;
  require_full_payment?: boolean;
  watermark_enabled?: boolean;
  watermark_text?: string;
  payment_locked?: boolean;
  pending_balance?: number;
  created_at: string;
  client_name?: string | null;
  photos: Photo[];
}

export interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  author?: string;
  created_at: string;
  attachment_url?: string;
  attachment_type?: string;
  kind?: 'texto' | 'imagen' | 'video' | 'audio' | 'documento' | 'ubicacion' | 'contacto';
  status?: 'enviando' | 'enviado' | 'entregado' | 'leido' | 'fallido';
  sender?: 'cliente' | 'persona' | 'ia' | 'celular';
  reply_to_id?: number | null;
  meta?: Record<string, unknown>;
}

export interface Conversation {
  id: number;
  channel: 'web' | 'whatsapp' | 'instagram';
  session_key: string;
  phone: string;
  contact_name?: string;
  client_id: number | null;
  client_name?: string | null;
  ai_paused?: boolean;
  is_archived?: boolean;
  is_starred?: boolean;
  pinned?: boolean;
  muted?: boolean;
  blocked?: boolean;
  marked_unread?: boolean;
  unread?: number;
  labels?: string[];
  stage?: string;
  intent?: string;
  ai_resume_at?: string | null;
  needs_help?: boolean;
  assigned_to?: string;
  sales_stage?: string;
  follow_up?: string;
  created_at: string;
  updated_at: string;
  window_open?: boolean;
  window_seconds_left?: number | null;
  messages: ChatMessage[];
  message_count?: number;
}

export type Extra = Record<string, string | number | boolean | null>;

export interface FieldSpec {
  key: string;
  label: string;
  type: 'text' | 'longtext' | 'number' | 'date' | 'select' | 'boolean';
  required: boolean;
  options: string[];
}

export interface Client {
  extra: Extra;
  id: number;
  name: string;
  phone: string;
  email: string;
  color_tag: string;
  tag_label: string;
  package_id: number | null;
  package_name: string;
  total_amount?: number;
  orders_total?: number;
  amount_paid: number;
  session_date: string;
  notes: string;
  created_at: string;
  galleries: Gallery[];
  conversations: Conversation[];
}

export interface Booking {
  id: number;
  name: string;
  phone: string;
  email: string;
  package_id: number | null;
  package_name: string;
  preferred_date: string;
  preferred_time: string;
  message: string;
  status: string;
  client_id: number | null;
  created_at: string;
}

export interface Appointment {
  extra: Extra;
  id: number;
  title: string;
  client_id: number | null;
  client_name: string;
  phone: string;
  package_name: string;
  date: string;
  time: string;
  duration_minutes: number;
  is_personal: boolean;
  location: string;
  assigned_to: string;
  status: string;
  notes: string;
  created_by: string;
  created_at: string;
}

export interface AutomationNode {
  id: string;
  type: 'trigger' | 'condition' | 'action';
  action: string;
  label: string;
  enabled: boolean;
  config: Record<string, string>;
}

export interface AutomationWorkflow {
  id: number;
  name: string;
  description: string;
  trigger_type: string;
  is_active: boolean;
  nodes: AutomationNode[];
  created_at: string;
  updated_at: string;
}

export interface AutomationRun {
  id: number;
  workflow_id: number;
  workflow_name: string;
  trigger_type: string;
  status: string;
  summary: string;
  created_at: string;
}

export interface EmailConfigData {
  smtp_host: string;
  smtp_port: number;
  sender_name: string;
  sender_email: string;
  has_app_password: boolean;
  service_policies: string;
  enabled: boolean;
  last_error: string;
  gmail_connected: boolean;
  gmail_connected_email: string;
}

export interface EmailLog {
  id: number;
  client_id: number | null;
  recipient_email: string;
  recipient_name: string;
  subject: string;
  body: string;
  template_used: string;
  status: string;
  error_message: string;
  created_at: string;
}

export interface MessageContentSettingsData {
  email_templates: Record<string, { label: string; subject: string; body: string }>;
  ai_guidance: string;
  ai_fallback: Record<'booking' | 'gallery' | 'general', string>;
  appointment_email_enabled: boolean;
}

export interface ContractTemplate {
  id: number;
  name: string;
  package_id: number | null;
  body: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ContractItem {
  id: number;
  token: string;
  template_id: number | null;
  client_id: number;
  client_name: string;
  business_name: string;
  currency: string;
  package_id: number | null;
  title: string;
  rendered_body: string;
  amount: number;
  event_date: string;
  deliverables: string;
  status: 'borrador' | 'enviado' | 'firmado';
  signer_name: string;
  signature_data?: string;
  signed_at: string | null;
  content_hash: string;
  created_at: string;
  sign_url: string;
}

