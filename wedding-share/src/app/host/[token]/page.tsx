import { HostAlbum } from "@/components/HostAlbum";

export const dynamic = "force-dynamic";

export default async function HostTokenPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <HostAlbum token={token} />;
}
