// How the balance is shown: neutral normally, amber when one or two reels are left, rose when no reel can be made.
// A reel costs 1 credit; extras (a new plan, picture or render) cost 0.25.
export const LOW_CREDITS = 3;

export function creditLevel(credits) {
  const value = Number(credits ?? 0);
  if (value < 1) return 'empty';
  if (value < LOW_CREDITS) return 'low';
  return 'ok';
}
