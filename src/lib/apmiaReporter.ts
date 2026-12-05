import type { NextRequest } from "next/server";

export type ApmiaSeverity = "SEV-0" | "SEV-1" | "SEV-2" | "SEV-3";

export interface ApmiaReportContext {
  route?: string;
  method?: string;
  source?: string;
  severity?: ApmiaSeverity;
  fingerprint?: string;
  labels?: Record<string, string | number | boolean | undefined | null>;
  extraSummary?: string;
}

export interface ApmiaReportResult {
  sent: boolean;
  skipped?: boolean;
  status?: number;
}

const MAX_TITLE_LEN = 500;
const MAX_SUMMARY_LEN = 16_384;
const MAX_FINGERPRINT_LEN = 256;
const REQUEST_TIMEOUT_MS = 3_000;

/**
 * Redacts PII, citizen identifiers, credentials, and bearer/Supabase tokens
 * before any payload leaves the LIMAN PINTAR server boundary.
 */
export function redactSensitiveData(input: string): string {
  if (!input) return "";

  return input
    // JWT tokens (e.g., Supabase session/anon/service JWTs)
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, "[REDACTED]")
    // Prefixed API/webhook secrets (Supabase, APMIA, Resend)
    .replace(/\b(?:sb_secret_|sb_publishable_|whsec_|re_)[A-Za-z0-9_-]{6,}\b/g, "[REDACTED]")
    // Authorization Bearer headers
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, "Bearer [REDACTED]")
    // Explicit key=value / key: value credentials
    .replace(
      /((?:apikey|api_key|authorization|access_token|refresh_token|secret|password|passwd|signing_secret)\s*[:=]\s*["']?)([^\s,"'}\]]+)/gi,
      "$1[REDACTED]"
    )
    // 16-digit Indonesian NIK / Kartu Keluarga numbers
    .replace(/\b\d{16}\b/g, "[REDACTED]")
    // Indonesian mobile / WhatsApp numbers (08..., +628..., 628...)
    .replace(/(?<!\d)(?:\+?62|0)8[\d\s-]{7,13}\d(?!\d)/g, "[REDACTED]")
    // Email addresses
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[REDACTED]");
}

function bytesToHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function computeApmiaSignature(
  secret: string,
  timestamp: string,
  rawBody: string
): Promise<string> {
  const encoder = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signingPayload = encoder.encode(`v1:${timestamp}:${rawBody}`);
  const signatureBytes = await globalThis.crypto.subtle.sign("HMAC", key, signingPayload);
  return `v1=${bytesToHex(signatureBytes)}`;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value)
  );
  return bytesToHex(digest);
}

function normalizeError(err: unknown): { name: string; message: string; stack?: string } {
  if (err instanceof Error) {
    return {
      name: err.name || "Error",
      message: err.message || "Unknown server error",
      stack: err.stack,
    };
  }
  if (typeof err === "string") {
    return {
      name: "ServerError",
      message: err,
    };
  }
  try {
    return {
      name: "UnknownError",
      message: JSON.stringify(err) || "Unknown server error",
    };
  } catch {
    return {
      name: "UnknownError",
      message: String(err),
    };
  }
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(0, maxLen - 3))}...`;
}

function buildSanitizedLabels(
  context: ApmiaReportContext,
  errorName: string
): Record<string, string> {
  const labels: Record<string, string> = {
    error_name: redactSensitiveData(errorName).slice(0, 128),
  };

  if (context.route) {
    labels.route = redactSensitiveData(context.route).slice(0, 256);
  }
  if (context.method) {
    labels.method = redactSensitiveData(context.method).slice(0, 32);
  }
  if (context.source) {
    labels.source = redactSensitiveData(context.source).slice(0, 128);
  }

  if (context.labels) {
    for (const [rawKey, rawVal] of Object.entries(context.labels)) {
      if (rawVal === undefined || rawVal === null) continue;
      const safeKey = rawKey.trim().slice(0, 64);
      if (!safeKey) continue;
      labels[safeKey] = redactSensitiveData(String(rawVal)).slice(0, 256);
    }
  }

  return labels;
}

/**
 * Server-only APMIA alert reporter.
 * Silently no-ops on client/browser runtimes or when APMIA credentials are absent,
 * and never throws or leaks secrets if the monitoring endpoint is offline.
 */
export async function reportErrorToApmia(
  error: unknown,
  context: ApmiaReportContext = {}
): Promise<ApmiaReportResult> {
  // Runtime server-only guard: never execute in browser contexts
  if (typeof window !== "undefined") {
    return { sent: false, skipped: true };
  }

  const webhookUrl = process.env.APMIA_WEBHOOK_URL?.trim();
  const signingSecret = process.env.APMIA_SIGNING_SECRET?.trim();

  if (!webhookUrl || !signingSecret) {
    return { sent: false, skipped: true };
  }

  try {
    const normalized = normalizeError(error);
    const redactedMessage = redactSensitiveData(normalized.message).trim() || "Unhandled server error";
    const redactedName = redactSensitiveData(normalized.name).trim() || "Error";
    const redactedStack = normalized.stack ? redactSensitiveData(normalized.stack) : "";
    const redactedExtra = context.extraSummary ? redactSensitiveData(context.extraSummary) : "";

    const routeTag = context.route ? `[${redactSensitiveData(context.route)}] ` : "";
    const title = truncateText(`${routeTag}${redactedName}: ${redactedMessage}`, MAX_TITLE_LEN);

    const summaryParts = [
      `Error: ${redactedName}: ${redactedMessage}`,
      context.route ? `Route: ${redactSensitiveData(context.route)}` : "",
      context.method ? `Method: ${redactSensitiveData(context.method)}` : "",
      context.source ? `Source: ${redactSensitiveData(context.source)}` : "",
      redactedExtra ? `Context: ${redactedExtra}` : "",
      redactedStack ? `Stack:\n${redactedStack}` : "",
    ].filter(Boolean);

    const summary = truncateText(summaryParts.join("\n"), MAX_SUMMARY_LEN);

    const fingerprintSeed =
      context.fingerprint ||
      `${context.source || "server"}|${context.route || "unknown"}|${redactedName}|${redactedMessage.slice(0, 120)}`;
    const fingerprintHash = await sha256Hex(redactSensitiveData(fingerprintSeed));
    const fingerprint = truncateText(`liman-pintar:${fingerprintHash}`, MAX_FINGERPRINT_LEN);

    const service = (process.env.APMIA_SERVICE_KEY?.trim() || "liman-pintar-web").slice(0, 128);
    const environment = (
      process.env.APMIA_ENV?.trim() ||
      process.env.NODE_ENV ||
      "production"
    ).slice(0, 64);

    const eventId = globalThis.crypto.randomUUID();
    const timestamp = Math.floor(Date.now() / 1000).toString();

    // Matches APMIA POST /webhooks/alerts/:integrationId strict Zod schema
    const payload = {
      schema_version: "1.0",
      event_id: eventId,
      event_type: "alert.firing" as const,
      occurred_at: new Date().toISOString(),
      service,
      environment,
      severity: context.severity ?? ("SEV-2" as const),
      fingerprint,
      title,
      labels: buildSanitizedLabels(context, redactedName),
      summary,
    };

    const rawBody = JSON.stringify(payload);
    const signature = await computeApmiaSignature(signingSecret, timestamp, rawBody);

    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Webhook-Timestamp": timestamp,
        "X-Webhook-Signature": signature,
        "Idempotency-Key": eventId,
      },
      body: rawBody,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    return {
      sent: response.ok,
      status: response.status,
    };
  } catch {
    // Fail-open: never disrupt resident/admin service if APMIA is unreachable
    return { sent: false };
  }
}

export interface ApmiaGuardOptions {
  route?: string;
  source?: string;
  severity?: ApmiaSeverity;
  fallbackMessage?: string;
}

/**
 * Wraps Next.js API Route Handlers so unhandled server exceptions are
 * redacted, signed, and forwarded to APMIA before returning a safe 500 JSON response.
 */
export function withApmiaGuard<TContext = unknown>(
  handler: (request: NextRequest, context: TContext) => Promise<Response> | Response,
  options: ApmiaGuardOptions = {}
) {
  return async (request: NextRequest, context?: TContext): Promise<Response> => {
    try {
      return await handler(request, context as TContext);
    } catch (error: unknown) {
      const route = options.route || request.nextUrl?.pathname || "/api";
      await reportErrorToApmia(error, {
        route,
        method: request.method,
        source: options.source || "api_route",
        severity: options.severity || "SEV-1",
      });

      return Response.json(
        {
          error: options.fallbackMessage || "Terjadi kesalahan internal server.",
        },
        {
          status: 500,
          headers: { "Cache-Control": "no-store, max-age=0" },
        }
      );
    }
  };
}
