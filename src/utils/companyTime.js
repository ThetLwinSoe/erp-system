/**
 * The UTC instant at which a company-timezone calendar date (yyyy-MM-dd) begins - lets a
 * date-range filter compare against a row's real UTC createdAt using the company's own day
 * boundaries, never the app server's UTC clock (Render runs UTC, but a tenant is almost never
 * in UTC) - same rationale as callPlans.service.js's getCompanyToday. Without this, a row
 * created shortly after local midnight in any UTC+ timezone has a createdAt that's still
 * "yesterday" in UTC, and silently falls outside a "today" filter.
 */
const startOfCompanyDayUtc = (dateStr, timeZone) => {
  const naiveUtc = new Date(`${dateStr}T00:00:00.000Z`);
  const asTz = new Date(naiveUtc.toLocaleString('en-US', { timeZone }));
  const asUtc = new Date(naiveUtc.toLocaleString('en-US', { timeZone: 'UTC' }));
  return new Date(naiveUtc.getTime() - (asTz.getTime() - asUtc.getTime()));
};

// The next calendar date string (yyyy-MM-dd) after dateStr - used with startOfCompanyDayUtc
// to get the true start of the following company-day, rather than a flat +24h, so the
// end-of-range boundary stays correct on a DST transition day.
const nextCalendarDateStr = (dateStr) => {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

module.exports = { startOfCompanyDayUtc, nextCalendarDateStr };
