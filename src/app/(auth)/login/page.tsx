import { getDict } from "@/i18n/server";
import { Providers } from "@/components/providers";
import { LoginForm } from "@/components/auth/forms";

export const metadata = { title: "Connexion" };
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ invite?: string }> }) {
  const { t } = await getDict();
  const { invite } = await searchParams;
  return (
    <Providers>
      <h1 className="h-display text-4xl">{t.auth.loginTitle}</h1>
      <p className="mt-2 mb-8 text-muted">{t.auth.loginSub}</p>
      <LoginForm invite={invite} />
    </Providers>
  );
}
