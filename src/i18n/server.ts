import "server-only";
import { cookies } from "next/headers";
import { dictionaries, type Locale } from ".";

export async function getLocale(): Promise<Locale> {
  const c = (await cookies()).get("locale")?.value;
  return c === "en" ? "en" : "fr";
}
export async function getDict() {
  const locale = await getLocale();
  return { t: dictionaries[locale], locale };
}
