/** All money is integer paise. */
export const toPaise = (rupees: number) => Math.round(rupees * 100);
export function formatINR(paise: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: paise % 100 ? 2 : 0 }).format(paise / 100);
}
/**
 * GST on a ticket price, per the configurable rule: exempt up to `exemptUpToPaise`, else `ratePercent`.
 * Default mirrors docs/01-PRD.md (₹500 exemption, 18%) and MUST be confirmed by a tax advisor before launch.
 */
export function ticketTaxPaise(pricePaise: number, rule = { exemptUpToPaise: 50_000, ratePercent: 18 }) {
  return pricePaise <= rule.exemptUpToPaise ? 0 : Math.round((pricePaise * rule.ratePercent) / 100);
}
