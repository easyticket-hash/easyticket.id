import { redirect } from 'next/navigation';
import { getChatGPTUser,chatGPTSignInPath } from '../../chatgpt-auth';
import { isAdminIdentity } from '../../../lib/admin-auth';
import AffiliatePortal from '../../affiliate/portal';
export default async function Page(){const u=await getChatGPTUser();if(!u)redirect(chatGPTSignInPath('/admin/affiliates/'));if(!isAdminIdentity(u.userId,u.email))return <main>Akses Admin terbatas.</main>;return <AffiliatePortal admin/>;}
