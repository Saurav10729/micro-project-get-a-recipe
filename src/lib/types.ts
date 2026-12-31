export interface Ingredient { name: string; measure: string; /** The part of the dish it is for, such as "Dough". */ group?: string }
export interface Step { title?: string; text: string }

/** What cards, search and matching need. Loaded at start. */
export interface Recipe {
  id: string;
  name: string;
  category: string;
  /** The cuisine, such as "Indian". */
  country: string;
  image: string;
  /** A smaller copy of the photo, for cards. */
  small?: string;
  ingredients: Ingredient[];
  video?: string;
  source?: string;
  serves?: string;
  time?: string;
  /** 1 (very easy) to 5 (very hard). */
  difficulty?: number;
  /** Vegetarian, vegan or gluten-free, where Wikibooks says so. */
  diet?: string[];
  /** Ingredients the original method never mentions. */
  unused?: string[];
  /** Only on imported recipes. The catalog keeps these in a file of their own, see Details. */
  steps?: Step[];
}

/** The rest of a catalog recipe, loaded after the page is up. */
export interface Details {
  steps: Step[];
  about?: string;
  notes?: string[];
  photo: { by?: string; license: string; licenseUrl?: string; page: string };
}
