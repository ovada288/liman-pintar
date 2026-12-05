import type { Instrumentation } from "next";
import { reportErrorToApmia } from "@/lib/apmiaReporter";

export async function register() {
  // Next.js 15 instrumentation hook entry point
}

export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context
) => {
  const digest =
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest?: unknown }).digest === "string"
      ? (error as { digest: string }).digest
      : undefined;

  await reportErrorToApmia(error, {
    route: context.routePath || request.path,
    method: request.method,
    source: `next_${context.routeType}`,
    severity: "SEV-1",
    labels: {
      router_kind: context.routerKind,
      route_type: context.routeType,
      render_source: context.renderSource,
      revalidate_reason: context.revalidateReason,
      digest,
      runtime: process.env.NEXT_RUNTIME || "nodejs",
    },
  });
};
