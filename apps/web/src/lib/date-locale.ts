import { ar, enGB, es, fr, pt } from 'date-fns/locale';
import type { Locale } from 'date-fns';

/** date-fns locale for a page language (Swahili has none in date-fns, so English is used). */
export const dateFnsLocale = (lang: string): Locale => ({ fr, es, pt, ar } as Record<string, Locale>)[lang] ?? enGB;
