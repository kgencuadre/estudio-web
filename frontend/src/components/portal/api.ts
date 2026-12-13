import { apiFetch } from '../../api';

export type PortalAppointment = { id: number; title: string; date: string; time: string; location: string; package_name: string; status: string };
export type PortalGallery = { id: number; slug: string; title: string; event_date: string; photo_count: number; cover_url: string | null };
export type PortalPayment = { total: number; paid: number; balance: number; credit: number };
export type PortalOverview = { name: string; currency: string; payment: PortalPayment; appointments: PortalAppointment[]; galleries: PortalGallery[] };

const post = <T>(path: string, body: object) => apiFetch<T>(`/api/client-portal/${path}`, { method: 'POST', body: JSON.stringify(body) });

export const login = (email: string, password: string) => post<{ token: string }>('login', { email, password });
export const askRecovery = (email: string) => post<{ detail: string }>('recover', { email });
export const resetPassword = (token: string, password: string) => post<{ detail: string }>('reset', { token, password });
export const getOverview = (token: string) => apiFetch<PortalOverview>('/api/client-portal/overview', { headers: { Authorization: `Bearer ${token}` } });

export const errorText = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);
