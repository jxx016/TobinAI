import { QrCard } from "@/components/QrCard";
import { getSettings, publicSettings } from "@/lib/album";

export const dynamic = "force-dynamic";

export default async function CardPage() {
  const settings = publicSettings(await getSettings());
  return <QrCard initial={settings} />;
}
