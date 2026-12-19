// Reel genres: what the reel is about decides which scenes, box looks and icons the visual director uses.
// The user picks a genre per reel (with the theme). Tech is the original channel format; the others get their own vocabulary
// so a finance reel shows a money jar and a growth chart, not a database cylinder and a server.

export const genreIds = ['tech', 'finance', 'science', 'facts', 'history'] as const;
export type GenreId = typeof genreIds[number];

export interface Genre {
  id: GenreId;
  label: string;
  description: string;
  /** Theme pre-selected when the user picks this genre (any theme works). */
  suggestedTheme: import('./themes.js').ThemeId;
  /** Example topics shown on the Create reel screen. */
  examples: string[];
  /** Default header series and CTA kicker. */
  series: string;
  ctaKicker: string;
  /** CTA line when the model's own line is unusable. */
  ctaLine: string;
  /** The same line for English reels. */
  ctaLineEnglish: string;
  /** One paragraph for the director: what kind of reel this is. */
  intro: string;
  /** The reel's middle section (between story hook and payoff). */
  middle: string;
  /** Scene kinds in order of preference for the explanation. */
  scenes: string[];
  /** Box looks the flow "store" node may use, and when. */
  looks: string;
  /** Example icon names (Lucide) that fit the genre. */
  icons: string[];
  /** Hard rules for this genre. */
  rules: string[];
  kickers: string;
}

export const genres: Record<GenreId, Genre> = {
  tech: {
    id: 'tech', label: 'Tech', description: 'How apps and systems work behind the screen',
    suggestedTheme: 'dark', examples: ['How UPI works when the bank server is down', 'How Zomato decides the delivery fee in rain', 'How WhatsApp delivers a message offline'],
    series: 'System design', ctaKicker: 'SYSTEM DESIGN · REELS', ctaLine: 'Har app ke peeche ki engineering', ctaLineEnglish: 'The engineering behind every app',
    intro: 'A Hinglish tech-explainer reel: how a real app or system works behind the screen.',
    middle: 'TECH EXPLANATION: problem (phone / cards), principles (cards), then the mechanism step by step (flow, record, window, diagram).',
    scenes: ['flow', 'phone', 'cards', 'record', 'window', 'diagram', 'compare', 'calc', 'list', 'stat', 'chart', 'timeline'],
    looks: 'store look: "cylinder" (database, queue, cache) by default; "box" for a warehouse or parcel store; "vault" for secure storage.',
    icons: ['server', 'database', 'smartphone', 'cloud', 'cpu', 'router', 'shield-check', 'key-round', 'clock', 'wifi', 'wifi-off', 'zap', 'cog', 'git-branch', 'globe'],
    rules: ['Servers, databases, packets and queues are welcome here.'],
    kickers: '"❌ PROBLEM", "❌ NAIVE APPROACH", "✓ THE FIX", "FLOW", "01 · <PRINCIPLE>", "✓ HOW IT WORKS"',
  },
  finance: {
    id: 'finance', label: 'Finance', description: 'Money, investing, loans, tax and the economy',
    suggestedTheme: 'light', examples: ['Why credit card minimum due keeps you in debt', 'SIP vs FD over 10 years', 'How a home loan EMI is split into interest and principal'],
    series: 'Money explained', ctaKicker: 'MONEY · EXPLAINED', ctaLine: 'Paise ke peeche ka logic', ctaLineEnglish: 'The logic behind your money',
    intro: 'A Hinglish personal-finance reel: how money, investing, loans, tax or the economy really work, for everyday Indian viewers.',
    middle: 'MONEY EXPLANATION: the numbers first (stat, compare), then how the money moves or grows (flow with money looks, chart), then the rule or trick (cards).',
    scenes: ['chart', 'stat', 'calc', 'compare', 'flow', 'list', 'cards', 'record', 'diagram', 'timeline', 'phone'],
    looks: 'store look: "jar" (savings or an investment growing; the count fills the jar with coins), "piggy" (small savings), "wallet" (cash in hand), "bank" (a bank or fund house), "vault" (locked money, FD, lock-in). Never "cylinder".',
    icons: ['indian-rupee', 'piggy-bank', 'wallet', 'landmark', 'coins', 'banknote', 'trending-up', 'trending-down', 'percent', 'calculator', 'credit-card', 'receipt', 'chart-line', 'shield-check', 'calendar'],
    rules: [
      'No servers, databases, packets-as-data or tech words. Money flows are shown with money looks and ₹ labels.',
      'Every number comes from the script. Mark examples honestly (sub: "example", "12% maan ke").',
      'Show growth with "chart" and big amounts with "stat"; compare options with "compare".',
      'Never give personal investment advice on screen; show how it works.',
    ],
    kickers: '"❌ MISTAKE", "✓ SMART MOVE", "THE MATH", "01 · <RULE>", "✓ KEY TAKEAWAY"',
  },
  science: {
    id: 'science', label: 'Science', description: 'How nature, the body and the universe work',
    suggestedTheme: 'whiteboard', examples: ['Why a pressure cooker cooks faster', 'Why onions make you cry', 'Why the sky turns orange at sunset'],
    series: 'Science explained', ctaKicker: 'SCIENCE · EXPLAINED', ctaLine: 'Roz ki cheezon ke peeche ka science', ctaLineEnglish: 'The science of everyday things',
    intro: 'A Hinglish science-explainer reel: how something in nature, the human body, space or everyday physics/chemistry works.',
    middle: 'SCIENCE EXPLANATION: what we see (story), what is inside (diagram), how it happens step by step (cards or flow with science looks), the surprising number (stat).',
    scenes: ['diagram', 'cards', 'flow', 'calc', 'list', 'stat', 'compare', 'chart', 'timeline', 'record'],
    looks: 'store look: "beaker" (a liquid, a reaction, a level that fills), "globe" (the planet, the atmosphere), "box" (a container or cell). Never "cylinder".',
    icons: ['atom', 'flask-conical', 'microscope', 'dna', 'heart-pulse', 'brain', 'sun', 'moon', 'orbit', 'droplets', 'flame', 'zap', 'leaf', 'thermometer', 'magnet'],
    rules: [
      'No servers, databases or app screens unless the topic is about them.',
      'Accuracy first: show only what the narration says; label simplifications ("simplified").',
      'Use "diagram" to name the parts of the thing, "cards" or "flow" for the process in order.',
    ],
    kickers: '"WHY IT HAPPENS", "INSIDE LOOK", "STEP 1", "✓ RESULT", "😮 FACT"',
  },
  facts: {
    id: 'facts', label: 'Facts', description: 'Surprising facts, records and comparisons',
    suggestedTheme: 'cartoon', examples: ['Why honey never spoils', 'Why an octopus has three hearts', 'How big the Indian Railways network really is'],
    series: 'Did you know', ctaKicker: 'FACTS · DAILY', ctaLine: 'Roz ek naya fact', ctaLineEnglish: 'A new fact every day',
    intro: 'A Hinglish facts reel: one surprising fact or record, why it is true, and what it means, with big numbers on screen.',
    middle: 'FACT BUILD-UP: the shocking number (stat), the comparison that makes it real (compare, chart), why it happens (cards or diagram).',
    scenes: ['stat', 'list', 'compare', 'calc', 'chart', 'cards', 'diagram', 'timeline', 'flow'],
    looks: 'store look: "box" (a pile or a collection), "globe" (world-scale numbers), "jar" (something filling up). Never "cylinder".',
    icons: ['circle-help', 'trophy', 'globe', 'ruler', 'scale', 'timer', 'users', 'mountain', 'plane', 'train-front', 'star', 'flag', 'crown', 'lightbulb'],
    rules: [
      'Lead with the biggest number on screen ("stat") within the first explanation beat.',
      'Make every big number relatable with a "compare" ("Mount Everest × 3", "India ki aabadi se zyada").',
      'Only facts the narration states; no invented numbers.',
    ],
    kickers: '"😮 FACT", "COMPARE", "SCALE CHECK", "✓ WHY IT MATTERS"',
  },
  history: {
    id: 'history', label: 'History', description: 'Stories from the past and how they shaped today',
    suggestedTheme: 'cartoon', examples: ['India\'s first passenger train in 1853', 'How the Grand Trunk Road was built', 'Why Mumbai was once seven islands'],
    series: 'History explained', ctaKicker: 'HISTORY · STORIES', ctaLine: 'Itihaas ke peeche ki kahaniyan', ctaLineEnglish: 'The stories behind history',
    intro: 'A Hinglish history reel: a real event or person from the past, told as a story in order, and why it matters today.',
    middle: 'HISTORY STORY: when and where (timeline), who and what (diagram, record), the turning point (stat or compare), the result today (cards).',
    scenes: ['timeline', 'list', 'record', 'diagram', 'compare', 'stat', 'calc', 'cards', 'chart', 'flow'],
    looks: 'store look: "book" (records, laws, archives), "vault" (treasure, a kingdom\'s wealth), "globe" (empires, trade routes), "box" (goods, cargo). Never "cylinder".',
    icons: ['scroll', 'landmark', 'crown', 'swords', 'castle', 'ship', 'map', 'map-pin', 'book-open', 'feather', 'hourglass', 'calendar', 'flag', 'users', 'shield'],
    rules: [
      'Tell it in time order; use "timeline" for any sequence of years or dates.',
      'No servers, databases or app screens.',
      'Dates, names and numbers only as the narration says them; mark disputed points ("maana jaata hai").',
    ],
    kickers: '"📜 KEY YEAR", "STORY", "TURNING POINT", "✓ IMPACT TODAY"',
  },
};

export const defaultGenre: GenreId = 'tech';

export function genreOf(id: string | undefined): Genre {
  return genres[(genreIds as readonly string[]).includes(id ?? '') ? id as GenreId : defaultGenre];
}

/** The genre section added to the director's guide. */
export function genreGuide(id: string | undefined): string {
  const genre = genreOf(id);
  return [
    `## Genre: ${genre.label}`,
    genre.intro,
    `Middle of the reel — ${genre.middle}`,
    `Preferred scene kinds (best first): ${genre.scenes.join(', ')}.`,
    genre.looks,
    `Icons that fit best: ${genre.icons.join(', ')} (or any other name from the icon list).`,
    `Kicker style: ${genre.kickers}.`,
    `Header: "series": "${genre.series}". CTA kicker: "${genre.ctaKicker}".`,
    'Rules for this genre:',
    ...genre.rules.map(rule => `- ${rule}`),
  ].join('\n');
}
