"use client";
import { useActionState } from "react";
import Link from "next/link";
import { login, signup, type FormState } from "@/app/actions/auth";
import { useT } from "@/i18n/client";
import { tk } from "@/i18n/lookup";
import { Field, Alert } from "@/components/ui/bits";
import { Submit } from "@/components/ui/submit";

export function LoginForm({ invite }: { invite?: string }) {
  const { t } = useT();
  const [state, action] = useActionState<FormState, FormData>(login, undefined);
  return (
    <form action={action} className="space-y-4">
      {invite ? <input type="hidden" name="invite" value={invite} /> : null}
      {state?.error ? <Alert>{tk(t, state.error)}</Alert> : null}
      <Field label={t.auth.email}><input className="input" name="email" type="email" autoComplete="email" required defaultValue={state?.fields?.email} /></Field>
      <Field label={t.auth.password}><input className="input" name="password" type="password" autoComplete="current-password" required /></Field>
      <Submit className="btn btn-primary w-full">{t.auth.login}</Submit>
      <p className="text-center text-sm text-muted">{t.auth.noAccount} <Link className="link" href={invite ? `/signup?invite=${invite}` : "/signup"}>{t.auth.signup}</Link></p>
      <p className="rounded-xl bg-sand-deep px-4 py-3 text-center text-xs text-ink-soft">{t.auth.demo}</p>
    </form>
  );
}

export function SignupForm({ invite, orgName }: { invite?: string; orgName?: string }) {
  const { t } = useT();
  const [state, action] = useActionState<FormState, FormData>(signup, undefined);
  return (
    <form action={action} className="space-y-4">
      {invite ? <input type="hidden" name="invite" value={invite} /> : null}
      {state?.error ? <Alert>{tk(t, state.error)}</Alert> : null}
      <Field label={t.auth.name}><input className="input" name="name" autoComplete="name" required minLength={2} defaultValue={state?.fields?.name} /></Field>
      {invite ? (
        <p className="rounded-xl bg-sage-soft px-4 py-3 text-sm text-sage">{t.team.joining} <strong>{orgName}</strong></p>
      ) : (
        <Field label={t.auth.orgName}><input className="input" name="orgName" required minLength={2} defaultValue={state?.fields?.orgName} /></Field>
      )}
      <Field label={t.auth.email}><input className="input" name="email" type="email" autoComplete="email" required defaultValue={state?.fields?.email} /></Field>
      <Field label={t.auth.password} hint={t.auth.passwordRule}><input className="input" name="password" type="password" autoComplete="new-password" required minLength={8} /></Field>
      <Submit className="btn btn-primary w-full">{t.auth.signup}</Submit>
      <p className="text-center text-sm text-muted">{t.auth.haveAccount} <Link className="link" href={invite ? `/login?invite=${invite}` : "/login"}>{t.auth.login}</Link></p>
    </form>
  );
}
