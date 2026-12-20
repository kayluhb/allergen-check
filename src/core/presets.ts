import type { AllergenTerm, Level } from './types';

/**
 * Starting points for common contact allergens (patch-test baseline series, DermNet NZ, cosmetic-allergy reviews).
 * Pick the ones that apply in the app, then edit them with your dermatologist's advice. Not medical advice.
 *
 * A term ending in `*` is a stem that also matches inside longer words (see match.ts).
 */
export type AllergenPreset = {
  id: string;
  name: string;
  terms: { term: string; level: Level; requiresFragranceToggle?: boolean }[];
};

const terms = (level: Level, list: string[], requiresFragranceToggle = false) =>
  list.map((term) => ({ term, level, requiresFragranceToggle }));

export const ALLERGEN_PRESETS: AllergenPreset[] = [
  {
    id: 'benzalkonium',
    name: 'Benzalkonium chloride (quaternary ammonium)',
    terms: [
      ...terms('definite', [
        'benzalkonium chloride',
        'benzalkonium bromide',
        'benzalkonium saccharinate',
        'benzalkonium',
        'alkyl dimethyl benzyl ammonium chloride',
        'alkyldimethylbenzylammonium chloride',
        'ADBAC',
        'BKC',
        'BAC',
        'chlorure de benzalkonium',
        'benzalkoniumchlorid',
        'cloruro de benzalconio',
        'benzalconio',
        'BAK',
        'BZK',
        'dimethyl benzyl ammonium',
        'benzyl dimethyl ammonium',
        'dimethylbenzylammonium*',
        'benzyldimethylammonium*',
        'benzalkon*',
        'benzalcon*',
        'bensalkon*',
      ]),
      ...terms('check', [
        'alkyl dimethyl ethyl benzyl ammonium chloride',
        'benzethonium chloride',
        'cetrimonium chloride',
        'cetrimide',
        'cetylpyridinium chloride',
        'behentrimonium methosulfate',
        'distearoylethyl dimonium chloride',
        'guar hydroxypropyltrimonium chloride',
        'alkyldimethyl ammonium chloride',
      ]),
    ],
  },
  {
    id: 'propolis',
    name: 'Propolis (bee glue)',
    terms: [
      ...terms('definite', [
        'propolis',
        'propolis extract',
        'propolis cera',
        'propolis wax',
        'bee propolis',
        'bee glue',
        'propoli',
        'propóleo',
        'propoleo',
        'bienenharz',
        'propol*',
      ]),
      ...terms('check', [
        'beeswax',
        'cera alba',
        'cera flava',
        'synthetic beeswax',
        'beeswax acid',
        'colophonium',
        'colophony',
        'rosin',
        'carnauba wax',
        'copernicia cerifera wax',
        'poplar bud extract',
        'populus nigra bud extract',
      ]),
      // Fragrance cross-reactors: only flagged while the Settings switch is on.
      ...terms('check', [
        'myroxylon pereirae',
        'balsam of peru',
        'fragrance',
        'parfum',
        'aroma',
        'cinnamyl alcohol',
        'cinnamal',
        'cinnamic acid',
        'benzyl cinnamate',
        'methyl cinnamate',
        'benzyl salicylate',
        'vanillin',
        'eugenol',
        'isoeugenol',
        'geraniol',
        'hydroxycitronellal',
        'evernia prunastri extract',
        'oak moss extract',
        'amyl cinnamal',
      ], true),
    ],
  },
  {
    id: 'isothiazolinones',
    name: 'Methylisothiazolinone (MI/MCI)',
    terms: [
      ...terms('definite', ['methylisothiazolinone', 'methylchloroisothiazolinone', 'kathon cg']),
      ...terms('check', ['benzisothiazolinone', 'octylisothiazolinone']),
    ],
  },
  {
    id: 'formaldehyde',
    name: 'Formaldehyde and formaldehyde releasers',
    terms: [
      ...terms('definite', ['formaldehyde', 'formalin', 'methylene glycol', 'methanal']),
      ...terms('check', [
        'quaternium-15',
        'dmdm hydantoin',
        'imidazolidinyl urea',
        'diazolidinyl urea',
        '2-bromo-2-nitropropane-1,3-diol',
        'bronopol',
        'sodium hydroxymethylglycinate',
        'polyoxymethylene urea',
      ]),
    ],
  },
  {
    id: 'fragrance',
    name: 'Fragrance',
    terms: [
      ...terms('definite', ['fragrance', 'parfum', 'perfume', 'aroma']),
      ...terms('check', [
        'amyl cinnamal',
        'cinnamal',
        'cinnamyl alcohol',
        'citral',
        'citronellol',
        'coumarin',
        'eugenol',
        'isoeugenol',
        'geraniol',
        'hydroxycitronellal',
        'limonene',
        'linalool',
        'evernia prunastri extract',
        'evernia furfuracea extract',
      ]),
    ],
  },
  {
    id: 'balsam-of-peru',
    name: 'Balsam of Peru (Myroxylon pereirae)',
    terms: [
      ...terms('definite', ['myroxylon pereirae', 'balsam of peru', 'peru balsam']),
      ...terms('check', ['benzyl cinnamate', 'benzyl benzoate', 'cinnamal', 'cinnamyl alcohol', 'eugenol', 'isoeugenol', 'vanillin']),
    ],
  },
  {
    id: 'colophonium',
    name: 'Colophonium (rosin)',
    terms: [
      ...terms('definite', ['colophonium', 'colophony', 'rosin', 'abietic acid']),
      ...terms('check', ['glyceryl rosinate', 'methyl hydrogenated rosinate', 'pentaerythrityl rosinate']),
    ],
  },
  {
    id: 'lanolin',
    name: 'Lanolin (wool wax)',
    terms: [
      ...terms('definite', [
        'lanolin',
        'lanolin alcohol',
        'lanolin oil',
        'wool wax',
        'wool alcohols',
        'adeps lanae',
        'acetylated lanolin',
        'hydrogenated lanolin',
      ]),
    ],
  },
  {
    id: 'cocamidopropyl-betaine',
    name: 'Cocamidopropyl betaine',
    terms: [
      ...terms('definite', ['cocamidopropyl betaine']),
      ...terms('check', [
        'cocamidopropyl hydroxysultaine',
        'lauramidopropyl betaine',
        'cocamidopropylamine oxide',
        'dimethylaminopropylamine',
      ]),
    ],
  },
  {
    id: 'ppd',
    name: 'p-Phenylenediamine (hair dye)',
    terms: [
      ...terms('definite', ['p-phenylenediamine', 'paraphenylenediamine', 'para-phenylenediamine', 'PPD']),
      ...terms('check', ['toluene-2,5-diamine', 'toluene-2,5-diamine sulfate', 'p-aminophenol']),
    ],
  },
  {
    id: 'tocopherol',
    name: 'Tocopherol (vitamin E)',
    terms: [...terms('definite', ['tocopherol', 'tocopheryl acetate', 'tocopheryl linoleate', 'vitamin e'])],
  },
  {
    id: 'propylene-glycol',
    name: 'Propylene glycol',
    terms: [...terms('definite', ['propylene glycol'])],
  },
  {
    id: 'alkyl-glucosides',
    name: 'Alkyl glucosides (decyl, lauryl, coco)',
    terms: [
      ...terms('definite', ['decyl glucoside']),
      ...terms('check', ['lauryl glucoside', 'coco-glucoside', 'caprylyl/capryl glucoside', 'cetearyl glucoside']),
    ],
  },
];

/** The terms of the given presets, tagged with the preset id as their allergen. */
export function presetTerms(ids: string[]): AllergenTerm[] {
  return ALLERGEN_PRESETS.filter((p) => ids.includes(p.id)).flatMap((p) =>
    p.terms.map((t) => ({ allergen: p.id, term: t.term, level: t.level, requiresFragranceToggle: t.requiresFragranceToggle ?? false })),
  );
}

/** Human-readable name for an allergen id: the preset name, or the id itself for custom allergens. */
export const allergenName = (id: string) => ALLERGEN_PRESETS.find((p) => p.id === id)?.name ?? id;
