import { env } from 'cloudflare:workers';
import { handleOfficeRequest } from '../../../../lib/office-service.mjs';

export const dynamic = 'force-dynamic';
export function POST(request: Request) {
  return handleOfficeRequest(request, env.DB);
}
