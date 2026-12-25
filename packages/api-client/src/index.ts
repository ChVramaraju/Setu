import { healthResponseSchema, type HealthResponse } from "@setu/shared-schemas";
const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";
export async function getApiHealth(): Promise<HealthResponse> {
  const response = await fetch(new URL("/health/live", apiBaseUrl), {
    headers: { Accept: "application/json" }, cache: "no-store",
  });
  if (!response.ok) throw new Error(`Setu API health request failed: ${response.status}`);
  return healthResponseSchema.parse(await response.json());
}
