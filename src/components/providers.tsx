import { getDict } from "@/i18n/server";
import { I18nProvider } from "@/i18n/client";
export async function Providers({ children }: { children: React.ReactNode }) {
  const { t, locale } = await getDict();
  return <I18nProvider t={t} locale={locale}>{children}</I18nProvider>;
}
