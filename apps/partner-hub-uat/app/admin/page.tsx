import {headers} from 'next/headers';
import {env} from 'cloudflare:workers';
import {isUatAdmin} from '../../lib/uat-auth';
import { redirect } from "next/navigation";
import { AdminDashboard } from "./dashboard";
import { chatGPTSignInPath, getChatGPTUser } from "../chatgpt-auth";
import { isAdminIdentity } from "../../lib/admin-auth";
import "./admin.css";
import "./admin-workspace.css";
import "../../public/dashboard-brand.css";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  if(env.UAT_MODE==='true'){const h=await headers();if(!isUatAdmin(new Request('https://uat.local/admin/',{headers:{cookie:h.get('cookie')||''}})))redirect('/uat/');return <AdminDashboard adminName="Super Admin UAT"/>;}
  const user = await getChatGPTUser();
  if (!user) redirect(chatGPTSignInPath("/admin/"));
  if (!isAdminIdentity(user.userId, user.email)) {
    return (
      <main className="admin-denied">
        <div className="admin-lock">🔒</div>
        <h1>Akses admin terbatas</h1>
        <p>Dashboard ini hanya tersedia untuk akun Super Admin EasyTicket.</p>
      </main>
    );
  }

  return <AdminDashboard adminName={user.fullName ?? user.email} />;
}
