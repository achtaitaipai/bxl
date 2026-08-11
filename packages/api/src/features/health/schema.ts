import { z } from 'zod';

export const echoInput = z.object({ message: z.string() });
