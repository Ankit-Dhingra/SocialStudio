// Number and date formats shared by the Credits tabs.
export const formatCredits = value => Number(value ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
export const signedCredits = value => `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatCredits(Math.abs(value))}`;
export const rupees = value => `₹${Number(value ?? 0).toLocaleString('en-IN')}`;
export const shortDate = value => new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
export const dateTime = value => new Date(value).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
