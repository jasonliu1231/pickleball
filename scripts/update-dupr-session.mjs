#!/usr/bin/env node
/**
 * 更新 Supabase organizers.__dupr_system_session__ 並即時驗證 DUPR 查分是否正常。
 *
 * 用法：
 *   node scripts/update-dupr-session.mjs --at "<__Host-dupr_at>" --rt "<__Host-dupr_rt>"
 * 或直接貼上瀏覽器 DevTools 複製的整段 Cookie 字串：
 *   node scripts/update-dupr-session.mjs --cookie "__Host-dupr_at=...; __Host-dupr_rt=..."
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, "../.env.local");

function loadEnv(file) {
  if (!fs.existsSync(file)) throw new Error(`找不到 ${file}`);
  const env = {};
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return env;
}

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k === "--at" || k === "--rt" || k === "--cookie" || k === "--test-id") {
      args[k.slice(2)] = argv[++i] || "";
    }
  }
  if (args.cookie) {
    const parts = args.cookie.split(";").map((s) => s.trim());
    for (const p of parts) {
      if (p.startsWith("__Host-dupr_at=")) args.at = p.slice("__Host-dupr_at=".length).trim();
      if (p.startsWith("__Host-dupr_rt=")) args.rt = p.slice("__Host-dupr_rt=".length).trim();
    }
  }
  return args;
}

function decodeExp(jwt) {
  try {
    const payload = JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString("utf8"));
    return payload?.exp ? new Date(payload.exp * 1000).toISOString() : "unknown";
  } catch {
    return "unknown";
  }
}

async function main() {
  const args = parseArgs(process.argv);
  const at = (args.at || "").trim();
  const rt = (args.rt || "").trim();
  const testId = (args["test-id"] || "WMLGQQ").trim().toUpperCase();

  if (!at) {
    console.error("請提供 --at 與 --rt，或 --cookie 字串。");
    process.exit(1);
  }

  // 1. 先驗證這組 Cookie 能否查到 DUPR
  const cookieStr = [
    `__Host-dupr_at=${at}`,
    rt ? `__Host-dupr_rt=${rt}` : ""
  ]
    .filter(Boolean)
    .join("; ");

  const verifyRes = await fetch("https://api.dupr.com/player/v1.0/search", {
    method: "POST",
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      Accept: "application/json",
      Cookie: cookieStr,
      Origin: "https://dashboard.dupr.com",
      Referer: "https://dashboard.dupr.com/",
      "X-DUPR-Client-Capabilities": "totp,webauthn"
    },
    body: JSON.stringify({
      limit: 5,
      offset: 0,
      query: testId,
      exclude: [],
      filter: {}
    })
  });

  if (!verifyRes.ok) {
    const text = await verifyRes.text();
    console.error(`❌ DUPR 驗證失敗 (HTTP ${verifyRes.status}):`, text.slice(0, 300));
    process.exit(1);
  }

  const verifyJson = await verifyRes.json();
  const hits = verifyJson?.result?.hits || verifyJson?.result || [];
  const exact = (Array.isArray(hits) ? hits : []).find(
    (h) => String(h.duprId || "").toUpperCase() === testId
  );
  console.log(
    `✅ DUPR API 驗證通過！測試 ID=${testId} ->`,
    exact ? `${exact.fullName || ""} (doubles: ${exact.ratings?.doubles ?? "NR"})` : "查詢成功 (200 OK)"
  );

  // 2. 寫入 Supabase organizers.__dupr_system_session__
  const env = loadEnv(envPath);
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const payload = JSON.stringify({
    at,
    rt,
    updated_at: new Date().toISOString()
  });

  const patchRes = await fetch(
    `${supabaseUrl}/rest/v1/organizers?account=eq.__dupr_system_session__`,
    {
      method: "PATCH",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "return=representation"
      },
      body: JSON.stringify({
        password_hash: payload,
        updated_at: new Date().toISOString()
      })
    }
  );

  if (!patchRes.ok) {
    console.error(`❌ 更新 Supabase 失敗 (HTTP ${patchRes.status}):`, await patchRes.text());
    process.exit(1);
  }

  console.log("✅ 已成功寫入 Supabase organizers.__dupr_system_session__！");
  console.log("   Access Token 到期時間 (UTC):", decodeExp(at));
  if (rt) console.log("   Refresh Token 到期時間 (UTC):", decodeExp(rt));
}

main().catch((err) => {
  console.error("執行失敗:", err);
  process.exit(1);
});
