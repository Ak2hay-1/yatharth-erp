import * as labels from "@/lib/labels";
import { ITEM_TYPES } from "@/lib/divisions";
import { GST_RATES, INDIAN_STATES, UNITS } from "@/lib/utils";
import { handle, json, requireApiUser } from "@/lib/mobile/api";

export const runtime = "nodejs";

/** Option lists (value + label) the web forms use, so the app's dropdowns match. */
export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser(request);
    return json({
      itemTypes: ITEM_TYPES,
      productLanes: labels.PRODUCT_LANES,
      skuTiers: labels.SKU_TIERS,
      packTypes: labels.PACK_TYPES,
      buyerClusters: labels.BUYER_CLUSTERS,
      partyLifecycles: labels.PARTY_LIFECYCLES,
      orderKinds: labels.ORDER_KINDS,
      wasteCauses: labels.WASTE_CAUSES,
      complaintIssues: labels.COMPLAINT_ISSUES,
      complaintStatuses: labels.COMPLAINT_STATUSES,
      documentTags: labels.DOCUMENT_TAGS,
      sopLocales: labels.SOP_LOCALES,
      // Party and company forms send the state as "code|name", like the web select.
      states: INDIAN_STATES.map((st) => ({ value: `${st.code}|${st.name}`, label: st.name, code: st.code })),
      gstRates: GST_RATES.map((r) => ({ value: String(r), label: `${r}%` })),
      units: UNITS.map((u) => ({ value: String(u), label: String(u) })),
    });
  });
}
