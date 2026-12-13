import type { SiteContentData } from '../admin/WebsiteContentTab';
import type { Package, Photo } from '../../types';

export interface StudioData {
  studio_name: string;
  public_description?: string;
  currency: string;
  packages: Package[];
  portfolio: Photo[];
  content: SiteContentData;
}

export const formatPrice = (currency: string, value: number) => `${currency}${Math.round(value).toLocaleString('es-CL')}`;
