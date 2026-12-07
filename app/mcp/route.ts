import { env } from 'cloudflare:workers';
import { handleMcpRequest } from '../../lib/office-service.mjs';

export const dynamic = 'force-dynamic';
export function POST(request: Request) {
  return handleMcpRequest(request, env.DB);
}
