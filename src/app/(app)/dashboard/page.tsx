import { appContext } from "@/lib/context";
export default async function Dashboard() {
  const { t, session } = await appContext();
  return <h1 className="h-display text-4xl">{t.dash.hello}, {session.name.split(" ")[0]}</h1>;
}
