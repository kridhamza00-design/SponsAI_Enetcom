import fr, { type Dict } from "./fr";
import en from "./en";
export type Locale = "fr" | "en";
export const dictionaries: Record<Locale, Dict> = { fr, en };
export type { Dict };
