import { NextResponse, type NextRequest } from "next/server";
import { INVOICES, findClient } from "@/lib/data";

/**
 * Unknown ids answer 404 before anything renders.
 *
 * The coach area has a loading screen (app/coach/loading.tsx), so pages stream: by the time a
 * page calls notFound() the response has already gone out as 200. Checking the id here, before
 * rendering, gives a real 404 with the normal not-found page. When the backend arrives this
 * becomes the same lookup against the database (and sits next to the sign-in check).
 */
export function middleware(req: NextRequest) {
  const parts = req.nextUrl.pathname.split("/").filter(Boolean);
  // /coach/clients/[id]/…, /coach/plans/[clientId]/print, /coach/plans/diet/[clientId]/print
  const clientId =
    parts[1] === "clients" ? parts[2] : parts[1] === "plans" && parts.at(-1) === "print" ? parts.at(-2) : undefined;
  if (clientId && !findClient(clientId)) return notFound(req);
  // /coach/billing/[invoice]
  if (parts[1] === "billing" && parts[2] && !INVOICES.some((i) => i.id === parts[2])) return notFound(req);
  return NextResponse.next();
}

/** Render the app's not-found page with a 404 status. */
function notFound(req: NextRequest) {
  return NextResponse.rewrite(new URL("/__not-found", req.url), { status: 404 });
}

export const config = {
  matcher: ["/coach/clients/:id*", "/coach/plans/:clientId/print", "/coach/plans/diet/:clientId/print", "/coach/billing/:invoice"],
};
