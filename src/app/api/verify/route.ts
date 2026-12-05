import { NextRequest, NextResponse } from "next/server";
import { verifyDocumentCode } from "@/lib/verification";
import { withApmiaGuard } from "@/lib/apmiaReporter";

export const GET = withApmiaGuard(
  async (request: NextRequest) => {
  const searchParams = request.nextUrl.searchParams;
  const rawCode = (
    searchParams.get("kode") ||
    searchParams.get("code") ||
    searchParams.get("token") ||
    searchParams.get("kwt") ||
    ""
  ).trim();

  if (!rawCode) {
    return NextResponse.json(
      {
        valid: false,
        tipe: "unknown",
        message: "Kode verifikasi QR Code tidak diberikan.",
        data: null,
      },
      {
        status: 400,
        headers: { "Cache-Control": "no-store, max-age=0" },
      }
    );
  }

  const result = await verifyDocumentCode(rawCode);

  return NextResponse.json(result, {
    status: 200,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
},
  {
    route: "/api/verify",
    source: "api_verify",
    severity: "SEV-1",
  }
);
