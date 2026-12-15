import { apiFetch } from '../../api';

export type PortalAppointment = { id: number; title: string; date: string; time: string; location: string; package_name: string; status: string };
export type PortalGallery = {
  id: number;
  slug: string;
  title: string;
  event_date: string;
  photo_count: number;
  cover_url: string | null;
  payment_locked?: boolean;
  selected_count?: number;
  included_favorites?: number;
};
export type PortalPayment = { total: number; paid: number; balance: number; credit: number };
export type PortalReceipt = { id: number; amount: number; paid_on: string; method: string; receipt_url: string };
export type PortalWorkItem = { id: number; title: string; stage: string; due_date: string; subtasks_done: number; subtasks_total: number };
export type PortalContract = { id: number; title: string; status: string; token: string; amount: number; signed_at: string | null; sign_url: string; pdf_url: string };
export type PortalQuestionnaire = { id: number; title: string; status: string; token: string; submitted_at: string | null; url: string };
export type PortalQuote = { id: number; status: string; total: number; created_at: string; quote_url: string };

export type PortalOverview = {
  name: string;
  currency: string;
  payment: PortalPayment;
  receipts?: PortalReceipt[];
  appointments: PortalAppointment[];
  galleries: PortalGallery[];
  work_status?: PortalWorkItem[];
  contracts?: PortalContract[];
  questionnaires?: PortalQuestionnaire[];
  quotes?: PortalQuote[];
};

const post = <T>(path: string, body: object) => apiFetch<T>(`/api/client-portal/${path}`, { method: 'POST', body: JSON.stringify(body) });

export const login = (email: string, password: string) => post<{ token: string }>('login', { email, password });
export const askRecovery = (email: string) => post<{ detail: string }>('recover', { email });
export const resetPassword = (token: string, password: string) => post<{ detail: string }>('reset', { token, password });
export const getOverview = (token: string) => apiFetch<PortalOverview>('/api/client-portal/overview', { headers: { Authorization: `Bearer ${token}` } });

export const errorText = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);
