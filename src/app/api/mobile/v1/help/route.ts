import { MANUAL_SECTIONS, MANUAL_SUBTITLE, MANUAL_TITLE } from "@/lib/user-manual";
import { handle, json, requireApiUser } from "@/lib/mobile/api";

export const runtime = "nodejs";

/** The same user manual as the web Help page. */
export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser(request);
    return json({ title: MANUAL_TITLE, subtitle: MANUAL_SUBTITLE, sections: MANUAL_SECTIONS });
  });
}
