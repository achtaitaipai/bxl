import type { z } from 'zod';
import type { echoInput } from '#features/health/schema';

export function healthCheck() {
  return { status: 'ok' as const, uptime: process.uptime() };
}

export function echo(input: z.infer<typeof echoInput>) {
  return { message: input.message };
}
