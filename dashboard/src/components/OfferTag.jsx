// A pack's live offer (set in admin): its label, e.g. "New Year offer" or "Save 25%", and the end date when it has one.
import React from 'react';

export function OfferTag({ offer, className }) {
  const ends = offer.endsAt ? new Date(offer.endsAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }) : null;
  return <p className={className}><span>{offer.label}</span>{ends && <small>Ends {ends}</small>}</p>;
}
