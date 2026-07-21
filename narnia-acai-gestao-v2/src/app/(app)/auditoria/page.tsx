import { redirect } from "next/navigation";
import { AuditManager } from "@/components/AuditManager";
import { can } from "@/lib/permissions";
import { getSessionUser } from "@/lib/session";
export const dynamic = "force-dynamic";

export default async function AuditPage(){const user=await getSessionUser();if(!user||!can(user.role,"audit:view"))redirect("/");return <AuditManager/>}
