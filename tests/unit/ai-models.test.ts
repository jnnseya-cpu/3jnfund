import { describe, it, expect } from 'vitest';
import { DEFAULT_AI_SETTINGS, modelForTask } from '@3jn/backend/ai/gateway';

describe('AI model per task (cost control)', () => {
  const s = DEFAULT_AI_SETTINGS;
  it('uses cheaper models for chat, short texts and research gathering', () => {
    expect(modelForTask(s, 'anthropic', 'agent:support-concierge')).toBe('claude-haiku-5-5');
    expect(modelForTask(s, 'anthropic', 'seo:project')).toBe('claude-haiku-5-5');
    expect(modelForTask(s, 'anthropic', 'agent:risk-assessor', 'research')).toBe('claude-sonnet-5-5');
    expect(modelForTask(s, 'anthropic', 'prompt:discoverNichesPrompt', 'research')).toBe('claude-sonnet-5-5');
  });
  it('keeps the default (strongest) model for judgement', () => {
    expect(modelForTask(s, 'anthropic', 'agent:risk-assessor')).toBeNull();
    expect(modelForTask(s, 'anthropic', 'agent:kyc-compliance')).toBeNull();
    expect(modelForTask(s, 'anthropic', 'prompt:generateReadinessScorePrompt')).toBeNull();
  });
  it('only changes models for the provider it names', () => {
    expect(modelForTask(s, 'openai', 'agent:support-concierge')).toBeNull();
  });
  it('prices every Claude model it routes to', () => {
    for (const m of ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5']) expect(s.pricing[m]).toBeTruthy();
  });
});
