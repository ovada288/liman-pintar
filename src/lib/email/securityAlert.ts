/**
 * LIMAN PINTAR — Security Alert Email Service
 * Engineered by programmer Ovada Dharma Yudha
 *
 * Automatically dispatches transactional security alert emails via Resend API
 * the moment an account fails login 5 consecutive times (5-hour lockout).
 */

import { reportErrorToApmia } from "@/lib/apmiaReporter";
import { escapeHtml } from "@/lib/security";

interface SendSecurityAlertParams {
  toEmail: string;
  residentName?: string;
  lockedUntil: string | Date;
  attemptCount?: number;
}

export async function sendSecurityAlertEmail({
  toEmail,
  residentName = "Warga Lingkungan",
  lockedUntil,
  attemptCount = 5,
}: SendSecurityAlertParams): Promise<{ success: boolean; simulated?: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  const rawFrom = process.env.SECURITY_ALERT_FROM_EMAIL || "onboarding@resend.dev";
  const fromEmail = rawFrom.includes("<")
    ? rawFrom
    : `LIMAN PINTAR Keamanan <${rawFrom}>`;

  const lockDate = new Date(lockedUntil);
  const timeFormattedWIB =
    lockDate.toLocaleString("id-ID", {
      timeZone: "Asia/Jakarta",
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }) + " WIB";

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  // Exact Subject required by security specification
  const emailSubject = "Pemberitahuan Keamanan: 5 Kali Percobaan Login Gagal di Akun LIMAN PINTAR";

  // If no Resend API key is configured, log simulated response
  if (!apiKey || apiKey.trim() === "") {
    console.warn(
      `[RESEND_AUTO_ALERT] Status: 200 (SIMULATED) Response: ${JSON.stringify({
        simulated: true,
        to: toEmail,
        subject: emailSubject,
        lockedUntil: timeFormattedWIB,
        note: "Tambahkan RESEND_API_KEY di .env.local untuk mengirim surel nyata.",
      })}`
    );
    return { success: true, simulated: true };
  }

  const emailHtml = `
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Pemberitahuan Keamanan LIMAN PINTAR</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; line-height: 1.6; margin: 0; padding: 0; background-color: #f8fafc; }
    .wrapper { max-width: 580px; margin: 32px auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; }
    .header { background: #0369a1; padding: 24px; color: #ffffff; text-align: center; }
    .header h1 { margin: 0; font-size: 20px; font-weight: 700; letter-spacing: 0.3px; }
    .header p { margin: 4px 0 0; font-size: 13px; opacity: 0.92; }
    .content { padding: 32px 28px; background-color: #ffffff; color: #1e293b; }
    .alert-box { background-color: #fffbeb; border: 1px solid #d97706; border-radius: 8px; padding: 16px; margin: 20px 0; color: #92400e; }
    .alert-title { font-weight: 700; font-size: 15px; margin-bottom: 6px; color: #78350f; }
    .details-table { width: 100%; border-collapse: collapse; margin: 20px 0; font-size: 13px; }
    .details-table td { padding: 9px 12px; border-bottom: 1px solid #f1f5f9; }
    .details-table td:first-child { color: #64748b; font-weight: 600; width: 44%; }
    .details-table td:last-child { color: #0f172a; font-weight: 700; }
    .guidance-box { background-color: #f8fafc; border-left: 4px solid #0369a1; padding: 14px 16px; margin: 20px 0; font-size: 13px; color: #334155; }
    .btn { display: inline-block; background: #0369a1; color: #ffffff !important; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-weight: 600; font-size: 14px; margin-top: 16px; }
    .footer { background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px; text-align: center; font-size: 12px; color: #64748b; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <h1>Sistem Keamanan LIMAN PINTAR</h1>
      <p>Sistem Informasi & Pelayanan Lingkungan RT/RW</p>
    </div>
    <div class="content">
      <p style="margin-top: 0;">Yth. <strong>${escapeHtml(residentName)}</strong>,</p>
      
      <div class="alert-box">
        <div class="alert-title">Akun Anda Dikunci Otomatis Selama 5 Jam</div>
        Terdeteksi percobaan login mencurigakan ke akun LIMAN PINTAR Anda dengan kata sandi yang salah sebanyak ${attemptCount} kali berturut-turut. Demi melindungi data kependudukan dan privasi warga, sistem telah mengunci akses akun Anda secara otomatis.
      </div>

      <table class="details-table">
        <tr>
          <td>Identitas Akun / Email</td>
          <td>${escapeHtml(toEmail)}</td>
        </tr>
        <tr>
          <td>Status Penguncian</td>
          <td style="color: #dc2626;">Terkunci Otomatis (5 Jam)</td>
        </tr>
        <tr>
          <td>Waktu Percobaan / Buka Kunci</td>
          <td>${timeFormattedWIB}</td>
        </tr>
      </table>

      <div class="guidance-box">
        <strong>Panduan Keamanan Warga:</strong><br/>
        Jika aktivitas ini bukan dilakukan oleh pemilik akun, segera ubah kata sandi atau hubungi Pengurus RT 006 / RW 003, Desa Munjul untuk bantuan pengamanan akun Anda.
      </div>

      <p style="font-size: 13px; color: #475569; margin-top: 16px;">
        Jika ini adalah Anda dan Anda lupa kata sandi yang benar, Anda dapat menggunakan tautan <em>Lupa Kata Sandi</em> pada halaman login untuk mengatur ulang kata sandi dan membuka kunci akun.
      </p>

      <div style="text-align: center; margin: 28px 0 16px;">
        <a href="${appUrl}/login" class="btn">Buka Portal LIMAN PINTAR</a>
      </div>
    </div>
    <div class="footer">
      <p style="margin: 0;">Pemberitahuan otomatis ini dikirimkan oleh Layanan Keamanan Lingkungan LIMAN PINTAR.</p>
      <p style="margin: 4px 0 0;">© 2026 Lingkungan LIMAN PINTAR — Programmer: Ovada Dharma Yudha</p>
    </div>
  </div>
</body>
</html>
  `.trim();

  const emailText = `
Yth. ${residentName},

[PEMBERITAHUAN KEAMANAN LIMAN PINTAR]
Terdeteksi percobaan login mencurigakan ke akun LIMAN PINTAR Anda dengan kata sandi yang salah sebanyak ${attemptCount} kali berturut-turut.

Rincian Status Keamanan:
- Identitas Akun: ${toEmail}
- Status: Terkunci Otomatis Selama 5 Jam
- Waktu Buka Kunci: ${timeFormattedWIB}

Panduan Keamanan Warga:
Jika aktivitas ini bukan dilakukan oleh pemilik akun, segera ubah kata sandi atau hubungi Pengurus RT 006 / RW 003, Desa Munjul.
Jika ini adalah Anda dan Anda lupa kata sandi, silakan gunakan fitur Lupa Kata Sandi di portal LIMAN PINTAR untuk membuka kunci akun Anda.

Portal: ${appUrl}/login

© 2026 Lingkungan LIMAN PINTAR — Programmer: Ovada Dharma Yudha
  `.trim();

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        subject: emailSubject,
        html: emailHtml,
        text: emailText,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text();
      console.error(`[RESEND_AUTO_ALERT] Status: ${res.status} Response: ${errBody}`);
      if (res.status >= 500) {
        await reportErrorToApmia(new Error(`Resend API error status ${res.status}`), {
          route: "/notifications/security-alert",
          method: "POST",
          source: "sendSecurityAlertEmail",
          severity: "SEV-2",
        });
      }
      return { success: false, error: errBody };
    }

    const jsonRes = await res.json();
    console.log(`[RESEND_AUTO_ALERT] Status: ${res.status} Response: ${JSON.stringify(jsonRes)}`);
    return { success: true };
  } catch (err: unknown) {
    await reportErrorToApmia(err, {
      route: "/notifications/security-alert",
      method: "POST",
      source: "sendSecurityAlertEmail",
      severity: "SEV-2",
    });
    const msg = err instanceof Error ? err.message : "Gagal menghubungi layanan Resend.";
    console.error(`[RESEND_AUTO_ALERT] Status: 500 Response: ${JSON.stringify({ error: msg })}`);
    return { success: false, error: msg };
  }
}
