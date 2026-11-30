
import { NextResponse } from 'next/server';
import { chatAssistant } from '@/ai/flows/assistant-flow';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const result = await chatAssistant(body);
    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
