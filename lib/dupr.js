import { supabase, getSupabaseAdmin } from "@/lib/supabase";

let cachedDuprSession = null;
let cachedDuprSessionExpiry = 0;

const PROACTIVE_REFRESH_WINDOW_MS = 7 * 24 * 60 * 60 * 1000; // 剩餘不到 7 天時主動續期
const CRON_REFRESH_WINDOW_MS = 14 * 24 * 60 * 60 * 1000; // 每日排程在剩餘不到 14 天時提前續期

export function decodeJwtExpMs(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length < 2) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return typeof payload?.exp === "number" ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

export function clearDuprSessionCache() {
  cachedDuprSession = null;
  cachedDuprSessionExpiry = 0;
}

export async function refreshDuprCookieSession(db, rowId, oldAt, oldRt) {
  try {
    const cookieStr = [
      oldAt ? `__Host-dupr_at=${oldAt}` : "",
      oldRt ? `__Host-dupr_rt=${oldRt}` : ""
    ]
      .filter(Boolean)
      .join("; ");

    if (!cookieStr) return null;

    const res = await fetch("https://api.dupr.com/auth/v2.0/refresh", {
      method: "POST",
      headers: {
        Accept: "application/json",
        Cookie: cookieStr,
        Origin: "https://dashboard.dupr.com",
        Referer: "https://dashboard.dupr.com/",
        "X-DUPR-Client-Capabilities": "totp,webauthn"
      }
    });

    if (!res.ok) {
      console.warn(`DUPR cookie refresh HTTP ${res.status}`);
      return null;
    }

    const setCookies = res.headers.getSetCookie
      ? res.headers.getSetCookie()
      : [res.headers.get("set-cookie")].filter(Boolean);

    const extractedAt = setCookies
      .find((c) => c.startsWith("__Host-dupr_at="))
      ?.split(";")[0]
      ?.replace("__Host-dupr_at=", "")
      ?.trim();
    const extractedRt = setCookies
      .find((c) => c.startsWith("__Host-dupr_rt="))
      ?.split(";")[0]
      ?.replace("__Host-dupr_rt=", "")
      ?.trim();

    // 避免 DUPR 清空 Cookie 時把空字串寫進資料庫
    const newAt = extractedAt && extractedAt.length > 20 ? extractedAt : null;
    const newRt = extractedRt && extractedRt.length > 20 ? extractedRt : oldRt;

    if (!newAt) {
      console.warn("DUPR cookie refresh succeeded but returned empty __Host-dupr_at");
      return null;
    }

    if (db && rowId) {
      await db
        .from("organizers")
        .update({
          password_hash: JSON.stringify({
            at: newAt,
            rt: newRt,
            updated_at: new Date().toISOString()
          })
        })
        .eq("id", rowId);
    }

    const sessionObj = { type: "cookie", at: newAt, rt: newRt, rowId };
    cachedDuprSession = sessionObj;
    cachedDuprSessionExpiry = Date.now() + 10 * 60 * 1000;
    return sessionObj;
  } catch (e) {
    console.warn("DUPR cookie refresh failed:", e);
    return null;
  }
}

export async function getDuprAuthMaterial(
  client,
  { forceRefresh = false, proactiveWindowMs = PROACTIVE_REFRESH_WINDOW_MS } = {}
) {
  const now = Date.now();
  if (!forceRefresh && cachedDuprSession && now < cachedDuprSessionExpiry) {
    if (cachedDuprSession.type !== "cookie") return cachedDuprSession;
    const cachedExp = decodeJwtExpMs(cachedDuprSession.at);
    if (!cachedExp || cachedExp - now > proactiveWindowMs) {
      return cachedDuprSession;
    }
  }

  let cookieSessionExpired = false;

  // 1. Read persisted DUPR Cookie session (__Host-dupr_at & __Host-dupr_rt) from Supabase
  try {
    const db = client || getSupabaseAdmin() || supabase;
    const { data: sysRow } = await db
      .from("organizers")
      .select("id, password_hash")
      .eq("account", "__dupr_system_session__")
      .maybeSingle();

    if (sysRow?.password_hash) {
      const parsed = JSON.parse(sysRow.password_hash);
      if (parsed?.at) {
        const expMs = decodeJwtExpMs(parsed.at);
        const isExpired = expMs !== null && now >= expMs - 60 * 1000;
        const isExpiringSoon = expMs !== null && expMs - now <= proactiveWindowMs;

        if ((forceRefresh || isExpired || isExpiringSoon) && parsed?.rt) {
          const refreshed = await refreshDuprCookieSession(db, sysRow.id, parsed.at, parsed.rt);
          if (refreshed) return refreshed;
        }

        // 若未強制重刷且 access token 還沒過期，仍可繼續使用
        if (!forceRefresh && !isExpired) {
          const sessionObj = {
            type: "cookie",
            at: parsed.at,
            rt: parsed.rt || "",
            rowId: sysRow.id
          };
          cachedDuprSession = sessionObj;
          cachedDuprSessionExpiry = now + 10 * 60 * 1000;
          return sessionObj;
        }

        cookieSessionExpired = true;
        clearDuprSessionCache();
      }
    }
  } catch (e) {
    console.warn("Failed to load DUPR session from DB:", e);
  }

  // 2. Fallback: Static Bearer Access Token
  if (process.env.DUPR_ACCESS_TOKEN) {
    return { type: "bearer", token: process.env.DUPR_ACCESS_TOKEN };
  }

  // 3. Fallback: Official Partner Key + Secret Auth
  const clientKey = process.env.DUPR_CLIENT_KEY;
  const clientSecret = process.env.DUPR_CLIENT_SECRET;
  const baseUrl = process.env.DUPR_API_BASE_URL || "https://api.dupr.com";

  if (clientKey && clientSecret) {
    try {
      const encoded = Buffer.from(`${clientKey}:${clientSecret}`).toString("base64");
      const res = await fetch(`${baseUrl}/auth/v1.0/token`, {
        method: "POST",
        headers: {
          "x-authorization": encoded,
          "Content-Type": "application/json"
        }
      });
      const data = await res.json();
      const token = data?.result?.token || data?.result || data?.token;
      if (res.ok && token && typeof token === "string") {
        const sessionObj = { type: "bearer", token };
        cachedDuprSession = sessionObj;
        cachedDuprSessionExpiry = now + 50 * 60 * 1000;
        return sessionObj;
      }
    } catch (e) {
      console.warn("DUPR partner token fetch failed:", e);
    }
  }

  return cookieSessionExpired ? { type: "expired" } : null;
}

export async function fetchDuprProfileById(duprId, client, isRetry = false) {
  const auth = await getDuprAuthMaterial(client, { forceRefresh: isRetry });
  if (!auth) {
    return { ok: false, reason: "no_token" };
  }
  if (auth.type === "expired") {
    return { ok: false, reason: "auth_expired" };
  }

  const baseUrl = process.env.DUPR_API_BASE_URL || "https://api.dupr.com";
  const headers =
    auth.type === "cookie"
      ? {
          "Content-Type": "application/json; charset=utf-8",
          Accept: "application/json",
          Cookie: [
            auth.at ? `__Host-dupr_at=${auth.at}` : "",
            auth.rt ? `__Host-dupr_rt=${auth.rt}` : ""
          ]
            .filter(Boolean)
            .join("; "),
          Origin: "https://dashboard.dupr.com",
          Referer: "https://dashboard.dupr.com/",
          "X-DUPR-Client-Capabilities": "totp,webauthn"
        }
      : {
          Authorization: `Bearer ${auth.token}`,
          "Content-Type": "application/json"
        };

  try {
    const res = await fetch(`${baseUrl}/player/v1.0/search`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        limit: 10,
        offset: 0,
        query: duprId,
        exclude: [],
        filter: {}
      })
    });

    if (res.status === 401 && !isRetry && auth.type === "cookie") {
      clearDuprSessionCache();
      return fetchDuprProfileById(duprId, client, true);
    }

    if (res.status === 401 || res.status === 403) {
      clearDuprSessionCache();
      return { ok: false, reason: "auth_expired", status: res.status };
    }

    if (!res.ok) {
      console.warn(`DUPR v1.0/search HTTP ${res.status}`);
      return { ok: false, reason: "upstream_error", status: res.status };
    }

    const json = await res.json();
    const hits = json?.result?.hits || json?.result || [];
    const exact = (Array.isArray(hits) ? hits : []).find(
      (h) => String(h.duprId || "").toUpperCase() === duprId.toUpperCase()
    );
    if (exact) {
      return { ok: true, player: exact };
    }
    return { ok: false, reason: "not_found" };
  } catch (e) {
    console.warn("DUPR v1.0/search lookup failed:", e);
    return { ok: false, reason: "upstream_error", error: e.message };
  }
}

/**
 * 供每日排程呼叫，主動在 Cookie 過期前續期，避免放到過期導致無法自動 refresh。
 */
export async function keepAliveDuprSession(client) {
  try {
    const db = client || getSupabaseAdmin() || supabase;
    const { data: sysRow } = await db
      .from("organizers")
      .select("id, password_hash")
      .eq("account", "__dupr_system_session__")
      .maybeSingle();

    if (!sysRow?.password_hash) {
      return { ok: false, status: "missing_session" };
    }

    const parsed = JSON.parse(sysRow.password_hash);
    if (!parsed?.at) {
      return { ok: false, status: "empty_at" };
    }

    const expMs = decodeJwtExpMs(parsed.at);
    const now = Date.now();
    if (expMs !== null && expMs - now > CRON_REFRESH_WINDOW_MS) {
      return {
        ok: true,
        status: "healthy",
        expires_at: new Date(expMs).toISOString()
      };
    }

    if (!parsed?.rt) {
      return {
        ok: false,
        status: "no_refresh_token",
        expires_at: expMs ? new Date(expMs).toISOString() : null
      };
    }

    const refreshed = await refreshDuprCookieSession(db, sysRow.id, parsed.at, parsed.rt);
    if (refreshed?.at) {
      const newExpMs = decodeJwtExpMs(refreshed.at);
      return {
        ok: true,
        status: "refreshed",
        expires_at: newExpMs ? new Date(newExpMs).toISOString() : null
      };
    }

    return {
      ok: false,
      status: "refresh_failed_needs_relogin",
      expires_at: expMs ? new Date(expMs).toISOString() : null
    };
  } catch (e) {
    return { ok: false, status: "error", error: e?.message || String(e) };
  }
}
