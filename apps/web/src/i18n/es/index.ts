import { es_core } from './core';
import { es_account } from './account';
import { es_founderAi } from './founder-ai';
import { es_founderTools } from './founder-tools';
import { es_adminOps } from './admin-ops';
import { es_adminContent } from './admin-content';
import { es_public } from './public';
import { es_legal } from './legal';

/** Spanish. Missing keys fall back to English. */
export const es: Record<string, string> = {
  ...es_core,
  ...es_account,
  ...es_founderAi,
  ...es_founderTools,
  ...es_adminOps,
  ...es_adminContent,
  ...es_public,
  ...es_legal,
};
