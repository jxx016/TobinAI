import { redirect } from "next/navigation";
import { AdminPresent } from "@/components/AdminPresent";
import { isAdminRequest } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function AdminPresentPage() {
  if (!(await isAdminRequest())) redirect("/admin/login");
  return <AdminPresent />;
}
