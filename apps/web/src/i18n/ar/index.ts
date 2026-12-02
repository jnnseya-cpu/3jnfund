import { ar_core } from './core';
import { ar_account } from './account';
import { ar_founderAi } from './founder-ai';
import { ar_founderTools } from './founder-tools';
import { ar_adminOps } from './admin-ops';
import { ar_adminContent } from './admin-content';
import { ar_public } from './public';
import { ar_legal } from './legal';

/** Arabic. Missing keys fall back to English. */
export const ar: Record<string, string> = {
  ...ar_core,
  ...ar_account,
  ...ar_founderAi,
  ...ar_founderTools,
  ...ar_adminOps,
  ...ar_adminContent,
  ...ar_public,
  ...ar_legal,
};
