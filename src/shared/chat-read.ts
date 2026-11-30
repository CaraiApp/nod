import { z } from 'zod';

export const chatReadCursorSchema = z
  .object({
    createdAt: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
      .refine((value) => new Date(value).toISOString() === value),
    messageIds: z.array(z.uuid()).max(2048),
  })
  .strict();
