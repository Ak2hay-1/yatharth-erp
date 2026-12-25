/** Stock movements written by a document. They go only when that document is deleted. */
const DOCUMENT_REFS = new Set(["INVOICE", "PURCHASE", "GRN", "PRODUCTION"]);

/** Manual adjustments, wastage and opening stock: movements with no document behind them. */
export function isLooseMove(refType: string) {
  return !DOCUMENT_REFS.has(refType);
}
