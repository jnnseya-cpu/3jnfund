import { describe, it, expect } from 'vitest';
import { anthropicContent } from '../../packages/backend/src/ai/providers/anthropic';
import { openaiContent } from '../../packages/backend/src/ai/providers/openai';
import { geminiPart } from '../../packages/backend/src/ai/providers/gemini';

const pdf = { type: 'document' as const, mediaType: 'application/pdf' as const, data: 'JVBERi0xLjQ=', filename: 'passport.pdf' };
const png = { type: 'image' as const, mediaType: 'image/png' as const, data: 'iVBORw0KGgo=' };

describe('documents sent to the AI', () => {
  it('gives Claude PDFs as documents it can read, and images as images', () => {
    expect(anthropicContent(pdf)).toEqual({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: pdf.data }, title: 'passport.pdf' });
    expect(anthropicContent(png)).toMatchObject({ type: 'image', source: { media_type: 'image/png' } });
  });

  it('gives ChatGPT PDFs as attached files', () => {
    expect(openaiContent(pdf)).toEqual({ type: 'input_file', filename: 'passport.pdf', file_data: `data:application/pdf;base64,${pdf.data}` });
    expect(openaiContent(png)).toMatchObject({ type: 'input_image' });
  });

  it('gives Gemini PDFs as inline data', () => {
    expect(geminiPart(pdf)).toEqual({ inlineData: { mimeType: 'application/pdf', data: pdf.data } });
    expect(geminiPart({ type: 'text', text: 'hello' })).toEqual({ text: 'hello' });
  });
});
