import {ensureUatFixtures} from '../lib/uat-fixtures';
import handler from "vinext/server/fetch-handler";
import { runWithConnectorBinding } from "../lib/connector-context";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";

export default {
  async fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>) {
    const origin=new URL(request.url).origin;
    if(env.UAT_MODE!=='true'||!env.UAT_EXPECTED_ORIGIN||!env.UAT_SESSION_KEY)return new Response('UAT configuration incomplete',{status:503});
    if(origin!==env.UAT_EXPECTED_ORIGIN && !import.meta.env.DEV)return new Response('UAT origin mismatch',{status:403});
    const path=new URL(request.url).pathname;
    if(/^\/api\/(?:checkout\/(?:verification|resend)|merchants\/(?:email|verification)|affiliate\/apply)/.test(path))return Response.json({error:'OTP dan email eksternal dinonaktifkan di UAT. Gunakan data testing yang tersedia.'},{status:403});
    try{await ensureUatFixtures();}catch(error){console.error('UAT initialization failed',error);return new Response('Database UAT belum siap',{status:503});}
    let binding = ctx.props?.CONNECTORS;
    // Local preview emulates the same request-scoped capability. This branch and
    // the auxiliary service binding are absent from production builds.
    if (import.meta.env.DEV && !binding && env.CONNECTORS) {
      const preview = env.CONNECTORS;
      const expiresAt = Date.now() + 60_000;
      binding = {
        async getContext() {
          if (Date.now() >= expiresAt) return { status: "request_context_expired" };
          return preview.getContext?.() ?? { status: "binding_unavailable" };
        },
        async invoke(connectorId, actionName, args) {
          if (Date.now() >= expiresAt) {
            return { status: "request_context_expired", message: "This request has expired. Please try again." };
          }
          return preview.invoke(connectorId, actionName, args);
        },
      };
    }
    const response=await runWithConnectorBinding(binding, () => handler.fetch(request, env, ctx));
    if(response.headers.get('Content-Type')?.includes('text/html')&&!/^\/(?:uat|admin|partner-hub)(?:\/|$)/.test(path)){
      return new HTMLRewriter().on('body',{element(element){element.prepend('<div style="position:sticky;top:0;z-index:2147483647;background:#ffc30e;color:#30203f;padding:10px 16px;font:600 13px Arial;text-align:center">UAT VERSI 226 · ARSIP MERCHANT 2025 + CONTOH UJI · PUBLIKASI HANYA DI SITUS TESTING · <a href="/uat/" style="color:#5124a0">Ganti role</a> · <a href="/partner-hub/" style="color:#5124a0">Partner Hub</a></div>',{html:true});}}).transform(response);
    }
    return response;
  },
};
