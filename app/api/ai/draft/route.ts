import { env } from 'cloudflare:workers';
import { handleAiDraft } from '../../../../lib/ai-engine.mjs';

export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  return handleAiDraft(request, env);
}
