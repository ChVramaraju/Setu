import { z } from "zod";
export const healthResponseSchema = z.object({
  status: z.enum(["ok", "ready"]),
  service: z.literal("setu-api"),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;
