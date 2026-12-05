import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

function loadEnvLocal(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(".env.local tidak ditemukan di root proyek.");
  }
  const content = fs.readFileSync(filePath, "utf8");
  const env = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

function redactSensitiveData(input) {
  return String(input || "")
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, "[REDACTED]")
    .replace(/\b(?:sb_secret_|sb_publishable_|whsec_|re_)[A-Za-z0-9_-]{6,}\b/g, "[REDACTED]")
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, "Bearer [REDACTED]")
    .replace(
      /((?:apikey|api_key|authorization|access_token|refresh_token|secret|password|passwd|signing_secret)\s*[:=]\s*["']?)([^\s,"'}\]]+)/gi,
      "$1[REDACTED]"
    )
    .replace(/\b\d{16}\b/g, "[REDACTED]")
    .replace(/(?<!\d)(?:\+?62|0)8[\d\s-]{7,13}\d(?!\d)/g, "[REDACTED]")
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[REDACTED]");
}

async function main() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  const env = loadEnvLocal(envPath);

  const webhookUrl = env.APMIA_WEBHOOK_URL;
  const signingSecret = env.APMIA_SIGNING_SECRET;
  const serviceKey = env.APMIA_SERVICE_KEY || "liman-pintar-web";
  const environment = env.APMIA_ENV || "production";

  if (!webhookUrl || !signingSecret) {
    console.error("APMIA_WEBHOOK_URL atau APMIA_SIGNING_SECRET belum diatur di .env.local.");
    process.exit(1);
  }

  // Simulasi error teknis + uji penyensoran PII otomatis
  const rawSimulatedMessage =
    "Query timeout (57014): connection pool exhausted during iuran_warga reconciliation for NIK 3601010101900001 / WA 081234567890 / email warga@contoh.id";
  const safeMessage = redactSensitiveData(rawSimulatedMessage);

  const eventId = crypto.randomUUID();
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const fingerprintHash = crypto
    .createHash("sha256")
    .update(`test-apmia|iuran-reconciliation|${safeMessage}`)
    .digest("hex");

  const payload = {
    schema_version: "1.0",
    event_id: eventId,
    event_type: "alert.firing",
    occurred_at: new Date().toISOString(),
    service: serviceKey,
    environment,
    severity: "SEV-1",
    fingerprint: `liman-pintar:${fingerprintHash}`,
    title: "[/actions/iuran] DatabaseTimeoutError: Simulasi timeout koneksi query PostgreSQL",
    labels: {
      route: "/actions/iuran",
      method: "POST",
      source: "test-apmia-alert",
      error_name: "DatabaseTimeoutError",
      simulation: "true",
    },
    summary: `Error: DatabaseTimeoutError: ${safeMessage}\nEnvironment: ${environment}\nService: ${serviceKey}`,
  };

  const rawBody = Buffer.from(JSON.stringify(payload), "utf8");
  const signingInput = Buffer.concat([
    Buffer.from(`v1:${timestamp}:`, "utf8"),
    rawBody,
  ]);
  const signature = `v1=${crypto
    .createHmac("sha256", signingSecret)
    .update(signingInput)
    .digest("hex")}`;

  console.log(`Mengirim simulasi alert ke ${webhookUrl} (service=${serviceKey}, env=${environment})...`);
  console.log(`PII redaction check -> summary aman: ${safeMessage}`);

  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Webhook-Timestamp": timestamp,
      "X-Webhook-Signature": signature,
      "Idempotency-Key": eventId,
    },
    body: rawBody,
    signal: AbortSignal.timeout(5000),
  });

  const bodyText = await response.text();
  console.log(`HTTP Status: ${response.status}`);
  console.log(`Response: ${bodyText}`);

  if (response.status !== 200 && response.status !== 202) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Gagal menjalankan skrip uji APMIA:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
