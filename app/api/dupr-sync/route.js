export const runtime = "nodejs";

import { supabase, getSupabaseAdmin } from "@/lib/supabase";
import { fetchDuprProfileById } from "@/lib/dupr";

export async function POST(request) {
  try {
    const client = getSupabaseAdmin() || supabase;
    const body = await request.json();
    const { user_id, dupr_id, action } = body;

    if (!user_id) {
      return Response.json({ ok: false, error: "請先登入會員帳號" }, { status: 401 });
    }

    // 1. 解除綁定 / 清除 DUPR 分數
    if (action === "unbind") {
      const clearPayload = { rating: null, dupr_id: null, updated_at: new Date().toISOString() };
      let { error } = await client.from("users").update(clearPayload).eq("id", user_id);
      if (error && error.message?.includes("dupr_id")) {
        delete clearPayload.dupr_id;
        const retry = await client.from("users").update(clearPayload).eq("id", user_id);
        error = retry.error;
      }
      if (error) throw error;
      return Response.json({ ok: true, rating: null, dupr_id: null, message: "已解除 DUPR 分數綁定" });
    }

    const cleanDuprId = String(dupr_id || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");

    if (!cleanDuprId) {
      return Response.json(
        { ok: false, error: "請輸入您的 6 碼 DUPR ID（例如 WMLGQQ）" },
        { status: 400 }
      );
    }

    let finalRating = null;
    let playerName = null;
    let isNr = false;

    // 2. 透過 DUPR ID 自動向官方查詢雙打分數
    const lookup = await fetchDuprProfileById(cleanDuprId, client);
    if (lookup.ok && lookup.player) {
      playerName =
        lookup.player.fullName ||
        [lookup.player.firstName, lookup.player.lastName].filter(Boolean).join(" ") ||
        null;
      const rawDoubles =
        lookup.player.ratings?.doubles ??
        lookup.player.doubles ??
        lookup.player.ratings?.default;
      const numDoubles = parseFloat(rawDoubles);
      if (!isNaN(numDoubles) && numDoubles >= 1.0 && numDoubles <= 8.5) {
        finalRating = Number(numDoubles.toFixed(2));
      } else {
        // 雙打分數為 NR (尚無計分紀錄)：記錄 DUPR ID，並將 rating 設為 null（名單顯示自評程度）
        finalRating = null;
        isNr = true;
      }
    } else if (lookup.reason === "not_found") {
      return Response.json(
        {
          ok: false,
          code: "DUPR_NOT_FOUND",
          error: `查無 DUPR ID「${cleanDuprId}」，請確認您的 6 碼 ID 是否正確。`
        },
        { status: 404 }
      );
    } else if (lookup.reason === "auth_expired" || lookup.reason === "no_token") {
      return Response.json(
        {
          ok: false,
          code: "DUPR_SESSION_EXPIRED",
          error: "DUPR 官方查分服務憑證已過期，暫時無法驗證與同步分數，請通知管理員重新授權後再試。"
        },
        { status: 503 }
      );
    } else {
      return Response.json(
        {
          ok: false,
          code: "DUPR_UPSTREAM_ERROR",
          error: "目前無法連線至 DUPR 官方查分服務，請稍後再試。"
        },
        { status: 503 }
      );
    }

    // 3. 寫入 users 資料表（僅更新 DUPR 欄位，不動基本資料與自評程度）
    const updatePayload = {
      rating: finalRating,
      dupr_id: cleanDuprId,
      updated_at: new Date().toISOString()
    };

    let { error: updateErr } = await client
      .from("users")
      .update(updatePayload)
      .eq("id", user_id);

    if (updateErr && updateErr.message?.includes("dupr_id")) {
      delete updatePayload.dupr_id;
      const retry = await client.from("users").update(updatePayload).eq("id", user_id);
      updateErr = retry.error;
    }

    if (updateErr) {
      if (updateErr.message?.includes("integer")) {
        return Response.json(
          {
            ok: false,
            error: "資料庫 users.rating 欄位目前仍為整數型別，請先在 Supabase SQL Editor 執行 ALTER TABLE 將 rating 改為 NUMERIC(4,2)。"
          },
          { status: 500 }
        );
      }
      throw updateErr;
    }

    let message = "";
    if (finalRating !== null) {
      message = playerName
        ? `已綁定 DUPR (${playerName}・${cleanDuprId})，雙打分數：${finalRating.toFixed(2)}！`
        : `已綁定 DUPR ID (${cleanDuprId})，雙打分數：${finalRating.toFixed(2)}！`;
    } else {
      message = playerName
        ? `已綁定 DUPR (${playerName}・${cleanDuprId})！目前尚無積分 (NR)，名單將顯示您的自評程度。`
        : `已綁定 DUPR ID (${cleanDuprId})！目前尚無積分 (NR)，名單將顯示您的自評程度。`;
    }

    return Response.json({
      ok: true,
      dupr_id: cleanDuprId,
      rating: finalRating,
      is_nr: isNr,
      player_name: playerName,
      message
    });
  } catch (error) {
    console.error("dupr-sync error:", error);
    return Response.json({ ok: false, error: error.message || "綁定失敗" }, { status: 500 });
  }
}
