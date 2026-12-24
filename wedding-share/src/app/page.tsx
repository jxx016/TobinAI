import { GuestAlbum } from "@/components/GuestAlbum";
import { getSettings, publicSettings } from "@/lib/album";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const settings = publicSettings(await getSettings());
  return <GuestAlbum initial={settings} />;
}
