
/**
 * @fileOverview Intelligence Response Normalization Node.
 */

export interface NormalizedResponse {
  message: string;
  data?: any;
  confidences: 'High' | 'Medium' | 'Low';
}

export function normalizeResponse(raw: any): NormalizedResponse {
  // OS standard: clean user output from provider-specific noise
  let message = '';
  if (typeof raw === 'string') message = raw;
  else if (raw.text) message = raw.text;
  else if (raw.message) message = raw.message;
  else message = JSON.stringify(raw);

  return {
    message: message.trim(),
    confidences: 'High'
  };
}
