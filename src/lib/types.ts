export interface Ingredient { name: string; measure: string }
export interface Step { title?: string; text: string }

/** What cards, search and matching need. Loaded at start. */
export interface Recipe {
  id: string;
  name: string;
  category: string;
  country: string;
  image: string;
  ingredients: Ingredient[];
  video?: string;
  source?: string;
  serves?: string;
  /** Ingredients the original method never mentions. */
  unused?: string[];
  /** Only on imported recipes. Catalog steps are in their own file. */
  steps?: Step[];
}
