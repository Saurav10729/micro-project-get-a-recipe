import type { Ingredient } from './types.ts';

const MEAT = /\b(chicken|beef|pork|bacon|ham|lamb|mutton|goat meat|veal|turkey|duck|meat|meatballs?|sausages?|chorizo|pancetta|prosciutto|salami|p[âa]t[ée]|lard|suet|gelatine?|fish|anchov\w+|salmon|tuna|cod|sardines?|shrimps?|prawns?|crab|crayfish|clams?|mussels?|squid|oysters?|worcestershire|dashi|bonito)\b/i;
const ANIMAL = /\b(milk|buttermilk|butter|eggs?|honey|cheese|parmesan|mozzarella|feta|paneer|cream|yogh?urt|curds?|ghee|whey|mayonnaise)\b/i;
const GLUTEN = /\b(wheat|flour|bread|breadcrumbs|crumbs|pasta|noodles?|spaghetti|macaroni|soy sauce|barley|rye|semolina|couscous|bulgur|seitan|beer|malt|crackers?|biscuits?|cookies)\b/i;
/** Plant versions, taken out before looking: soy milk isn't milk and rice flour isn't wheat. */
const PLANT = /\b(soya?|almond|coconut|oat|rice|cashew|nut|peanut|cocoa|shea|vegan|veggie|dairy-free|non-dairy|soy dream vanilla ice|plant(-based)?|tiger nut)[ -](milk|butter|cream|yogh?urt|cheese|mayonnaise)\b|\bcream of tartar\b|\bbutter ?(beans?|nut)\b/gi;
const NO_WHEAT = /\b(rice|almond|buckwheat|chickpea|gram|besan|teff|plantain|corn|cassava|yam|potato|tapioca|coconut|millet|sorghum|bean|lentil|gluten[- ]free)[\w ()/-]*?(flour|noodles?|pasta|bread|soy sauce)\b/gi;
const IMITATION = /["“]?\b(veggie|vegetarian|vegan|imitation|meatless)\b.*|\bsubstitute\b.*|\bchicken eggs?\b/gi;

/** The diet labels that a recipe's own ingredients don't contradict. A doubtful label is dropped: a wrong one can hurt somebody. */
export function honestDiet(claimed: string[], ingredients: Ingredient[]): string[] {
  const any = (re: RegExp, except: RegExp) => ingredients.some((i) => re.test(`${i.measure} ${i.name}`.replace(except, ' ')));
  const meat = any(MEAT, IMITATION), animal = any(ANIMAL, PLANT), gluten = any(GLUTEN, NO_WHEAT);
  return claimed.filter((d) => (d === 'Gluten-free' ? !gluten : !meat && (d !== 'Vegan' || !animal)));
}
