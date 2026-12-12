// Business details shown on the public pages (Terms, Privacy, Refunds, Data deletion, Contact).
// FILL THESE IN before going live: every value in [brackets] is a placeholder.
export const business = {
  brand: 'SocialStudio',
  /** Legal name of the person or company that runs SocialStudio (as on GST / PAN / bank KYC). */
  legalName: '[Legal business name]',
  /** Support inbox shown on every page; also where data-deletion requests go. */
  email: '[support@yourdomain.com]',
  phone: '[+91 phone number]',
  /** Registered address, one line. */
  address: '[Registered address]',
  /** City whose courts handle disputes (Terms → governing law). */
  city: '[City]',
  /** Grievance Officer under the IT Rules 2021 and the Consumer Protection (E-Commerce) Rules 2020. */
  grievanceOfficer: '[Grievance officer name]',
  /** Shown as "Last updated" on the legal pages. */
  updated: '12 December 2026',
};

/** True while any value above is still a [placeholder]. */
export const businessIncomplete = Object.values(business).some(value => /^\[.*\]$/.test(value));
