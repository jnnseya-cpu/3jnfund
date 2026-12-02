import { pt_core } from './core';
import { pt_account } from './account';
import { pt_founderAi } from './founder-ai';
import { pt_founderTools } from './founder-tools';
import { pt_adminOps } from './admin-ops';
import { pt_adminContent } from './admin-content';
import { pt_public } from './public';
import { pt_legal } from './legal';

/** Portuguese. Missing keys fall back to English. */
export const pt: Record<string, string> = {
  ...pt_core,
  ...pt_account,
  ...pt_founderAi,
  ...pt_founderTools,
  ...pt_adminOps,
  ...pt_adminContent,
  ...pt_public,
  ...pt_legal,
};
