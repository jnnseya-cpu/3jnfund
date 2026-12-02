import { sw_core } from './core';
import { sw_account } from './account';
import { sw_founderAi } from './founder-ai';
import { sw_founderTools } from './founder-tools';
import { sw_adminOps } from './admin-ops';
import { sw_adminContent } from './admin-content';
import { sw_public } from './public';
import { sw_legal } from './legal';

/** Swahili. Missing keys fall back to English. */
export const sw: Record<string, string> = {
  ...sw_core,
  ...sw_account,
  ...sw_founderAi,
  ...sw_founderTools,
  ...sw_adminOps,
  ...sw_adminContent,
  ...sw_public,
  ...sw_legal,
};
