"use client";

import React, { useEffect, useState, useCallback, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { generateRotationSchedule, hasValidRoundScore, computeScheduleStats } from "@/lib/matchScheduler";

function formatDateLabel(dateStr) {
  if (!dateStr) return "";
  const [y, m, d] = String(dateStr).split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const dateObj = new Date(y, m - 1, d);
  const weekdays = ["週日", "週一", "週二", "週三", "週四", "週五", "週六"];
  return `${y}年${m}月${d}日 ${weekdays[dateObj.getDay()]}`;
}

function formatTimeRange(startTime, endTime) {
  const s = String(startTime || "").slice(0, 5);
  const e = String(endTime || "").slice(0, 5);
  if (s && e) return `${s} - ${e}`;
  return s || e || "";
}

function LiveSessionScheduleContent({ meetupId, dateStr }) {
    const [loading, setLoading] = useState(true);
  const [meetup, setMeetup] = useState(null);
  const [schedule, setSchedule] = useState(null);
  const [activeCourt, setActiveCourt] = useState(null);

  const loadSchedule = useCallback(
    async (silent = false) => {
      if (!meetupId || !dateStr) {
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      try {
        const res = await fetch(
          `/api/match-schedule-toggle?meetup_id=${encodeURIComponent(meetupId)}&date=${encodeURIComponent(dateStr)}`,
          { cache: "no-store" }
        );
        const data = await res.json();
        if (data.ok) {
          setMeetup(data.meetup);
          const ms = data.session?.match_schedule || null;
          setSchedule(ms);
          setActiveCourt((prev) => {
            if (prev !== null) return prev;
            return ms?.courts?.[0]?.courtNumber || 1;
          });
        }
      } catch (err) {
        console.error("Failed to load schedule:", err);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [meetupId, dateStr]
  );

  // 初次載入 + 每 3 分鐘背景自動刷新（僅在畫面可見時執行，切回畫面時也自動同步）
  useEffect(() => {
    loadSchedule(false);

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        loadSchedule(true);
      }
    }, 3 * 60 * 1000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        loadSchedule(true);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [loadSchedule]);

  const handleToggleRound = async (courtNumber, roundNumber, currentCompleted) => {
    const nextCompleted = !currentCompleted;

    // 1. 立即更新前端狀態（0 延遲反應）
    setSchedule((prev) => {
      if (!prev?.courts) return prev;
      return {
        ...prev,
        courts: prev.courts.map((c) => {
          if (Number(c.courtNumber) !== Number(courtNumber)) return c;
          return {
            ...c,
            rounds: (c.rounds || []).map((r) => {
              if (Number(r.roundNumber) !== Number(roundNumber)) return r;
              return { ...r, completed: nextCompleted };
            }),
          };
        }),
      };
    });

    // 2. 寫入資料庫，讓全場球友同步看到劃掉狀態
    try {
      const res = await fetch("/api/match-schedule-toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          meetup_id: meetupId,
          date: dateStr,
          courtNumber,
          roundNumber,
          completed: nextCompleted,
        }),
      });
      const data = await res.json();
      if (data.ok && data.match_schedule) {
        setSchedule(data.match_schedule);
      }
    } catch (err) {
      console.warn("Sync schedule toggle error:", err);
    }
  };

  const courts = schedule?.courts || [];
  const currentCourt =
    courts.find((c) => Number(c.courtNumber) === Number(activeCourt)) || courts[0];
  const courtStats = useMemo(
    () => computeScheduleStats(currentCourt ? [currentCourt] : []),
    [currentCourt]
  );

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#f8fafc",
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        padding: "16px 12px 48px",
        color: "#0f172a",
      }}
    >
      <style>{`
        .topbar, .footer { display: none !important; }
        main.page { padding: 0 !important; max-width: none !important; }
      `}</style>

      <div
        style={{
          maxWidth: "520px",
          margin: "0 auto",
          background: "#ffffff",
          borderRadius: "20px",
          border: "1px solid #e2e8f0",
          boxShadow: "0 4px 20px rgba(15, 23, 42, 0.05)",
          overflow: "hidden",
        }}
      >
        {/* 上方三項基本資料：標題、日期、時間 */}
        <div
          style={{
            padding: "20px 20px 16px",
            borderBottom: "1px solid #e2e8f0",
            background: "#ffffff",
          }}
        >
          <h1
            style={{
              margin: "0 0 8px 0",
              fontSize: "21px",
              fontWeight: 900,
              color: "#0f172a",
              letterSpacing: "-0.3px",
            }}
          >
            {meetup?.name || "今日賽程表"}
          </h1>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "14px",
              fontSize: "14px",
              fontWeight: 700,
              color: "#475569",
            }}
          >
            <span>{formatDateLabel(dateStr)}</span>
            {meetup && (meetup.start_time || meetup.end_time) ? (
              <span>{formatTimeRange(meetup.start_time, meetup.end_time)}</span>
            ) : null}
          </div>
        </div>

        {/* 若有多個球場，顯示球場切換 */}
        {courts.length > 1 && (
          <div
            style={{
              display: "flex",
              gap: "8px",
              padding: "10px 16px",
              background: "#f8fafc",
              borderBottom: "1px solid #e2e8f0",
              overflowX: "auto",
            }}
          >
            {courts.map((c) => {
              const isAct = Number(c.courtNumber) === Number(currentCourt?.courtNumber);
              return (
                <button
                  key={c.courtNumber}
                  type="button"
                  onClick={() => setActiveCourt(c.courtNumber)}
                  style={{
                    padding: "6px 15px",
                    borderRadius: "999px",
                    border: isAct ? "1px solid #2563eb" : "1px solid #cbd5e1",
                    background: isAct ? "#2563eb" : "#ffffff",
                    color: isAct ? "#ffffff" : "#475569",
                    fontSize: "13px",
                    fontWeight: 800,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  第 {c.courtNumber} 球場
                </button>
              );
            })}
          </div>
        )}

        {/* 下方對戰組合列表 */}
        <div style={{ padding: "2px 16px" }}>
          {loading ? (
            <div style={{ padding: "40px 16px", textAlign: "center", color: "#64748b", fontWeight: 700 }}>
              載入賽程中...
            </div>
          ) : !currentCourt || !currentCourt.rounds || currentCourt.rounds.length === 0 ? (
            <div style={{ padding: "40px 16px", textAlign: "center", color: "#64748b", fontWeight: 700 }}>
              目前尚未排定賽程。
            </div>
          ) : (
            currentCourt.rounds.map((round, idx) => {
              const isCompleted = Boolean(round.completed);
              const scored = hasValidRoundScore(round);
              const sA = scored ? Number(round.scoreA) : null;
              const sB = scored ? Number(round.scoreB) : null;
              const aWon = scored && sA > sB;
              const bWon = scored && sB > sA;
              const strikeOnly = isCompleted && !scored;

              const isOpenSlot =
                (round.teamA?.length || 0) > 0 && (!round.teamB || round.teamB.length === 0);
              const pA1 = round.teamA?.[0]?.nickname || round.teamA?.[0]?.name || "—";
              const pA2 = round.teamA?.[1]?.nickname || round.teamA?.[1]?.name || "";
              const pB1 = isOpenSlot
                ? "空位"
                : round.teamB?.[0]?.nickname || round.teamB?.[0]?.name || "—";
              const pB2 = isOpenSlot
                ? "（現場補位）"
                : round.teamB?.[1]?.nickname || round.teamB?.[1]?.name || "";

              const baseTextStyle = {
                fontSize: "16px",
                fontWeight: 800,
                lineHeight: "1.45",
                color: strikeOnly ? "#94a3b8" : "#0f172a",
                textDecoration: strikeOnly ? "line-through" : "none",
                wordBreak: "break-word",
              };

              const teamATextStyle = aWon
                ? { ...baseTextStyle, color: "#15803d", fontWeight: 900 }
                : baseTextStyle;
              const teamBTextStyle = isOpenSlot
                ? { ...baseTextStyle, color: strikeOnly ? "#94a3b8" : "#b45309" }
                : bWon
                ? { ...baseTextStyle, color: "#15803d", fontWeight: 900 }
                : baseTextStyle;
              const teamBSubStyle = isOpenSlot
                ? { ...teamBTextStyle, fontSize: "12.5px", fontWeight: 700 }
                : teamBTextStyle;

              return (
                <div
                  key={round.roundNumber || idx}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "14px 4px",
                    borderBottom:
                      idx < currentCourt.rounds.length - 1 ? "1px dashed #cbd5e1" : "none",
                    opacity: strikeOnly ? 0.5 : 1,
                    transition: "opacity 0.15s ease",
                  }}
                >
                  {/* 對戰組合：
                      Ａ                 Ｃ
                      Ｂ     ＶＳ        Ｄ
                  */}
                  <div
                    style={{
                      flex: 1,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      paddingRight: "14px",
                      gap: "10px",
                    }}
                  >
                    {/* 左隊 (A / B) */}
                    <div
                      style={{
                        flex: 1,
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "flex-start",
                        gap: "2px",
                      }}
                    >
                      <div style={teamATextStyle}>{pA1}</div>
                      {pA2 ? <div style={teamATextStyle}>{pA2}</div> : null}
                    </div>

                    {/* 中間 VS 或比分 */}
                    {scored ? (
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "5px",
                          padding: "4px 10px",
                          borderRadius: "10px",
                          background: "#f1f5f9",
                          fontSize: "16px",
                          fontWeight: 900,
                          color: "#0f172a",
                          flexShrink: 0,
                        }}
                      >
                        <span style={{ color: aWon ? "#15803d" : "#0f172a" }}>{sA}</span>
                        <span style={{ color: "#94a3b8", fontSize: "14px" }}>:</span>
                        <span style={{ color: bWon ? "#15803d" : "#0f172a" }}>{sB}</span>
                      </div>
                    ) : (
                      <div
                        style={{
                          fontSize: "13px",
                          fontWeight: 900,
                          color: strikeOnly ? "#cbd5e1" : "#64748b",
                          textDecoration: strikeOnly ? "line-through" : "none",
                          padding: "0 8px",
                          flexShrink: 0,
                        }}
                      >
                        VS
                      </div>
                    )}

                    {/* 右隊 (C / D) */}
                    <div
                      style={{
                        flex: 1,
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "flex-end",
                        textAlign: "right",
                        gap: "2px",
                      }}
                    >
                      <div style={teamBTextStyle}>{pB1}</div>
                      {pB2 ? <div style={teamBSubStyle}>{pB2}</div> : null}
                    </div>
                  </div>

                  {/* 最右邊：結束按鈕 */}
                  <button
                    type="button"
                    onClick={() =>
                      handleToggleRound(
                        currentCourt.courtNumber,
                        round.roundNumber,
                        isCompleted
                      )
                    }
                    style={{
                      flexShrink: 0,
                      height: "36px",
                      padding: "0 14px",
                      borderRadius: "10px",
                      border: isCompleted ? "1px solid #cbd5e1" : "1px solid #fecaca",
                      background: isCompleted ? "#f1f5f9" : "#fef2f2",
                      color: isCompleted ? "#64748b" : "#dc2626",
                      fontSize: "13px",
                      fontWeight: 800,
                      cursor: "pointer",
                    }}
                  >
                    結束
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* 唯讀戰績統計表（團主計分後自動顯示） */}
        {courtStats.scoredRounds > 0 && courtStats.standings.length > 0 && (
          <div
            style={{
              padding: "16px",
              borderTop: "1px solid #e2e8f0",
              background: "#f8fafc",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "10px",
              }}
            >
              <span style={{ fontSize: "15px", fontWeight: 900, color: "#0f172a" }}>
                📊 戰績統計
              </span>
              <span style={{ fontSize: "12px", fontWeight: 700, color: "#64748b" }}>
                已計分 {courtStats.scoredRounds} / {courtStats.totalRounds} 輪
              </span>
            </div>

            <div
              style={{
                background: "#ffffff",
                borderRadius: "12px",
                border: "1px solid #e2e8f0",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 56px 56px 72px",
                  padding: "8px 12px",
                  background: "#f1f5f9",
                  fontSize: "12px",
                  fontWeight: 800,
                  color: "#475569",
                  textAlign: "center",
                }}
              >
                <div style={{ textAlign: "left" }}>球員</div>
                <div>勝場數</div>
                <div>敗場數</div>
                <div>得分總計</div>
              </div>
              {courtStats.standings.map((row, idx) => (
                <div
                  key={row.key}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 56px 56px 72px",
                    padding: "10px 12px",
                    borderTop: "1px solid #f1f5f9",
                    fontSize: "14px",
                    fontWeight: 800,
                    alignItems: "center",
                    textAlign: "center",
                  }}
                >
                  <div style={{ textAlign: "left", color: "#0f172a", wordBreak: "break-word" }}>
                    {idx + 1}. {row.nickname}
                  </div>
                  <div style={{ color: row.wins > 0 ? "#15803d" : "#0f172a" }}>{row.wins}</div>
                  <div style={{ color: row.losses > 0 ? "#dc2626" : "#0f172a" }}>{row.losses}</div>
                  <div style={{ color: "#2563eb" }}>{row.totalPoints}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}



function RotationPlannerContent() {
  // Inputs (stored as strings so users can freely clear and retype)
  const [playersCount, setPlayersCount] = useState("6");
  const [courtsCount, setCourtsCount] = useState("2");
  const [gamesPerPlayer, setGamesPerPlayer] = useState("6");
  const [totalMinutes, setTotalMinutes] = useState("120");
  const [matchMinutes, setMatchMinutes] = useState("15");
  const [bufferMinutes, setBufferMinutes] = useState("10");
  const [playerNamesText, setPlayerNamesText] = useState("");
  const [mode, setMode] = useState("casual"); // 'casual' (球敘模式), 'multi' (多場模式) or 'dupr' (DUPR 全員互搭)

  const [scheduleData, setScheduleData] = useState(null);
  const [copied, setCopied] = useState(false);
  const [showModeHelp, setShowModeHelp] = useState(false);

  const safePlayersCount = Math.max(4, Math.floor(Number(playersCount) || 4));
  const safeCourtsCount = Math.max(1, Math.floor(Number(courtsCount) || 1));
  const safeGamesPerPlayer = Math.max(1, Math.floor(Number(gamesPerPlayer) || 1));
  const safeTotalMinutes = Math.max(10, Number(totalMinutes) || 120);
  const safeMatchMinutes = Math.max(5, Number(matchMinutes) || 15);
  const safeBufferMinutes = Math.max(0, Number(bufferMinutes) || 0);

  // Generate schedule algorithm (unified with organizer app)
  const generateSchedule = useCallback((overrides = {}) => {
    const rawPlayers = overrides.playersCount ?? playersCount;
    const rawCourts = overrides.courtsCount ?? courtsCount;
    const rawGames = overrides.gamesPerPlayer ?? gamesPerPlayer;
    const rawTotal = overrides.totalMinutes ?? totalMinutes;
    const rawMatch = overrides.matchMinutes ?? matchMinutes;
    const rawBuffer = overrides.bufferMinutes ?? bufferMinutes;
    const res = generateRotationSchedule({
      playersCount: Math.max(4, Math.floor(Number(rawPlayers) || 4)),
      courtsCount: Math.max(1, Math.floor(Number(rawCourts) || 1)),
      gamesPerPlayer: Math.max(1, Math.floor(Number(rawGames) || 1)),
      totalMinutes: Math.max(10, Number(rawTotal) || 120),
      matchMinutes: Math.max(5, Number(rawMatch) || 15),
      bufferMinutes: Math.max(0, Number(rawBuffer) || 0),
      playerNamesText: overrides.playerNamesText ?? playerNamesText,
      mode: overrides.mode ?? mode,
    });
    setScheduleData(res);
  }, [playersCount, courtsCount, gamesPerPlayer, totalMinutes, matchMinutes, bufferMinutes, playerNamesText, mode]);

  // Auto-generate on initial load and when mode, playersCount, courtsCount, or gamesPerPlayer changes
  useEffect(() => {
    if (playersCount === "" || Number(playersCount) < 4) return;
    if (mode === "multi" && (courtsCount === "" || Number(courtsCount) < 1)) return;
    if (mode === "multi" && (gamesPerPlayer === "" || Number(gamesPerPlayer) < 1)) return;
    generateSchedule();
  }, [mode, playersCount, courtsCount, gamesPerPlayer]);

  // Copy plain text schedule to clipboard
  const handleCopyText = () => {
    if (!scheduleData) return;
    const modeLabel =
      scheduleData.mode === "dupr"
        ? "🏆 DUPR 全員互搭"
        : scheduleData.mode === "multi"
        ? `🏟️ 多場模式（${scheduleData.courtsCount} 場同時）`
        : "🍀 球敘均等輪替";
    let txt = `🏓 匹克球對戰輪替表（${modeLabel}）\n`;
    txt += `⏱️ 預計用時：${scheduleData.actualUsedMinutes} 分鐘 ｜ 單場：${scheduleData.matchMinutes} 分鐘 ｜ 共 ${scheduleData.totalRounds} 輪`;
    if (scheduleData.mode === "multi") {
      txt += `（共 ${scheduleData.totalMatches} 場）`;
    }
    txt += `\n👥 人數：${scheduleData.playersCount} 人 ｜ 每人出賽：${scheduleData.isTotallyEqual ? `${scheduleData.minPlayed} 場` : `${scheduleData.minPlayed}～${scheduleData.maxPlayed} 場`}\n`;
    txt += `----------------------------------------\n`;
    scheduleData.rounds.forEach(r => {
      if (scheduleData.mode === "multi" && Array.isArray(r.matches)) {
        txt += `【第 ${r.roundNum} 輪】\n`;
        r.matches.forEach(m => {
          txt += `  第 ${m.courtNum} 場：${m.teamA}  vs  ${m.teamB}\n`;
        });
        if (r.resting && r.resting !== "無") {
          txt += `  （休：${r.resting}）\n`;
        }
      } else {
        txt += `第 ${r.roundNum} 輪：${r.teamA}  vs  ${r.teamB}${r.resting && r.resting !== "無" ? `（休：${r.resting}）` : ""}\n`;
      }
    });
    txt += `----------------------------------------\n`;
    txt += `匹克球同樂會・賽程排班產生器`;

    navigator.clipboard.writeText(txt).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    });
  };

  return (
    <div className="schedule-page-container">
      {/* Non-printable Control Form */}
      <div className="control-panel no-print">
        <div className="panel-header">
          <div className="panel-title-area">
            <h1 className="panel-title">🏓 線上賽程排班產生器</h1>
            <p className="panel-desc">自訂人數與分鐘數，自動計算絕對公平輪替組合，支援一鍵 A4 完美列印與 LINE 複製</p>
          </div>
          <a href="/pickleball_2h_rules_a4.html" target="_blank" className="fixed-sheet-link">
            📑 開啟 2 小時固定 4 頁手冊 ↗
          </a>
        </div>

        <div className="inputs-grid">
          {/* Players count */}
          <div className="input-group">
            <label className="input-label">
              👥 到場人數
              <span className="label-badge">{playersCount === "" ? "—" : `${safePlayersCount} 人`}</span>
            </label>
            <input
              type="number"
              min="4"
              max={mode === "multi" ? undefined : 12}
              className="number-input"
              value={playersCount}
              onChange={e => setPlayersCount(e.target.value)}
              onBlur={() => {
                const v = Math.max(4, Math.floor(Number(playersCount) || 4));
                setPlayersCount(String(mode === "multi" ? v : Math.min(12, v)));
              }}
            />
          </div>

          {/* Courts count (multi-court mode) */}
          {mode === "multi" && (
            <div className="input-group">
              <label className="input-label">
                🏟️ 同時場地數
                <span className="label-badge">
                  {courtsCount === "" ? "—" : `${Math.max(1, Math.min(safeCourtsCount, Math.floor(safePlayersCount / 4)))} 場`}
                </span>
              </label>
              <input
                type="number"
                min="1"
                step="1"
                className="number-input"
                value={courtsCount}
                onChange={e => setCourtsCount(e.target.value)}
                onBlur={() => {
                  const v = Math.max(1, Math.floor(Number(courtsCount) || 1));
                  setCourtsCount(String(v));
                }}
              />
            </div>
          )}

          {/* Games per Player (multi-court mode) OR Total Minutes (other modes) */}
          {mode === "multi" ? (
            <div className="input-group">
              <label className="input-label">
                🎯 每人場數
                <span className="label-badge">{gamesPerPlayer === "" ? "—" : `${safeGamesPerPlayer} 場`}</span>
              </label>
              <input
                type="number"
                min="1"
                step="1"
                className="number-input"
                value={gamesPerPlayer}
                onChange={e => setGamesPerPlayer(e.target.value)}
                onBlur={() => {
                  const v = Math.max(1, Math.floor(Number(gamesPerPlayer) || 1));
                  setGamesPerPlayer(String(v));
                }}
              />
              {scheduleData?.mode === "multi" && scheduleData?.invalidGamesInfo && (
                <div style={{ fontSize: "12px", fontWeight: 700, color: "#dc2626", lineHeight: 1.4 }}>
                  ⚠️ {safePlayersCount} 人每人 {safeGamesPerPlayer} 場（共 {safePlayersCount * safeGamesPerPlayer} 人次）不是 4 的倍數，請改選{" "}
                  <button
                    type="button"
                    onClick={() => setGamesPerPlayer(String(scheduleData.invalidGamesInfo.lower))}
                    style={{ textDecoration: "underline", color: "#b91c1c", background: "none", border: "none", padding: 0, cursor: "pointer", fontWeight: 800 }}
                  >
                    {scheduleData.invalidGamesInfo.lower} 場
                  </button>
                  {" 或 "}
                  <button
                    type="button"
                    onClick={() => setGamesPerPlayer(String(scheduleData.invalidGamesInfo.upper))}
                    style={{ textDecoration: "underline", color: "#b91c1c", background: "none", border: "none", padding: 0, cursor: "pointer", fontWeight: 800 }}
                  >
                    {scheduleData.invalidGamesInfo.upper} 場
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="input-group">
              <label className="input-label">
                ⏱️ 活動總時間（分鐘）
                <span className="label-badge">{totalMinutes === "" ? "—" : `${safeTotalMinutes} 分鐘`}</span>
              </label>
              <input
                type="number"
                min="10"
                step="5"
                className="number-input"
                value={totalMinutes}
                onChange={e => setTotalMinutes(e.target.value)}
                onBlur={() => {
                  const v = Math.max(10, Number(totalMinutes) || 120);
                  setTotalMinutes(String(v));
                }}
              />
            </div>
          )}

          {/* Match Minutes */}
          <div className="input-group">
            <label className="input-label">
              ⚡ 一場最大時間（分鐘）
              <span className="label-badge">{matchMinutes === "" ? "—" : `${safeMatchMinutes} 分鐘/輪`}</span>
            </label>
            <input
              type="number"
              min="5"
              step="1"
              className="number-input"
              value={matchMinutes}
              onChange={e => setMatchMinutes(e.target.value)}
              onBlur={() => {
                const v = Math.max(5, Number(matchMinutes) || 15);
                setMatchMinutes(String(v));
              }}
            />
          </div>

          {/* Warm-up Buffer Minutes */}
          <div className="input-group">
            <label className="input-label">
              🧘 開場暖身/緩衝（分鐘）
              <span className="label-badge">{bufferMinutes === "" ? "—" : `${safeBufferMinutes} 分鐘`}</span>
            </label>
            <input
              type="number"
              min="0"
              step="1"
              className="number-input"
              value={bufferMinutes}
              onChange={e => setBufferMinutes(e.target.value)}
              onBlur={() => {
                const v = Math.max(0, Number(bufferMinutes) || 0);
                setBufferMinutes(String(v));
              }}
            />
          </div>
        </div>

        {/* Optional Player Names Input & Mode Selection */}
        <div className="advanced-grid">
          <div className="input-group" style={{ flex: 2 }}>
            <label className="input-label">
              📝 球員姓名/暱稱（選填，以逗號或空格分隔；若留空自動以 1, 2, 3... 數字代表）
            </label>
            <input
              type="text"
              className="text-input"
              placeholder="例：子堯, 小明, 阿強, 佳佳, 志偉, 冠宇"
              value={playerNamesText}
              onChange={e => setPlayerNamesText(e.target.value)}
            />
          </div>

          <div className="input-group" style={{ flex: 1, minWidth: "280px" }}>
            <label className="input-label">
              <span>🎯 排序模式（與團主端一致）</span>
              <button
                type="button"
                className="mode-help-btn"
                onClick={() => setShowModeHelp(true)}
              >
                ℹ️ 模式說明
              </button>
            </label>
            <div className="mode-select-group">
              <button
                type="button"
                className={`mode-card ${mode === "casual" ? "active" : ""}`}
                onClick={() => setMode("casual")}
              >
                <span className="mode-title">🍀 球敘模式</span>
              </button>
              <button
                type="button"
                className={`mode-card ${mode === "multi" ? "active" : ""}`}
                onClick={() => setMode("multi")}
              >
                <span className="mode-title">🏟️ 多場模式</span>
              </button>
              <button
                type="button"
                className={`mode-card ${mode === "dupr" ? "active" : ""}`}
                onClick={() => setMode("dupr")}
              >
                <span className="mode-title">🏆 DUPR 模式</span>
              </button>
            </div>
          </div>
        </div>

        {/* Mode Help Modal */}
        {showModeHelp && (
          <div className="mode-modal-backdrop" onClick={() => setShowModeHelp(false)}>
            <div className="mode-modal" onClick={e => e.stopPropagation()}>
              <div className="mode-modal-header">
                <h3>🎯 排序模式說明</h3>
                <button
                  type="button"
                  className="mode-modal-close"
                  onClick={() => setShowModeHelp(false)}
                  aria-label="關閉說明"
                >
                  ✕
                </button>
              </div>
              <div className="mode-modal-body">
                <div className={`mode-help-item ${mode === "casual" ? "active" : ""}`}>
                  <div className="mode-help-title">🍀 球敘模式（單場地・4～12 人）</div>
                  <p>依活動時長對齊公平循環週期，確保每人場次完全均等、混打不鎖死成固定小圈圈。</p>
                </div>
                <div className={`mode-help-item ${mode === "multi" ? "active" : ""}`}>
                  <div className="mode-help-title">🏟️ 多場模式（多場地同時・不限人數）</div>
                  <p>可自訂同時場地數與每人想打幾場（不限人數），預估總時間會自動算出；同一輪絕不重複上場、每人場次完全相同，並優先原地續打不卡場、減少連打、盡量不重複隊友與對手。</p>
                </div>
                <div className={`mode-help-item ${mode === "dupr" ? "active" : ""}`}>
                  <div className="mode-help-title">🏆 DUPR 模式（全員循環互搭）</div>
                  <p>4～9 人每人皆配對 1 次（0 重複搭檔）；人數排不滿偶數組時，末輪對手會留空位待現場補位，場次完全均等。</p>
                </div>
              </div>
              <button
                type="button"
                className="mode-modal-ok"
                onClick={() => setShowModeHelp(false)}
              >
                知道了
              </button>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="action-bar">
          <button className="primary-generate-btn" onClick={generateSchedule}>
            ⚡ 立即產生對戰輪替表
          </button>
          <div className="secondary-btn-group">
            <button className="secondary-tool-btn" onClick={handleCopyText}>
              {copied ? "✅ 已複製賽程純文字！" : "📋 複製文字至 LINE"}
            </button>
            <button className="secondary-tool-btn print-action" onClick={() => window.print()}>
              🖨️ 列印 A4 板夾表格
            </button>
          </div>
        </div>
      </div>

      {/* Metrics Summary Strip */}
      {scheduleData && (
        <div className="metrics-summary-strip no-print">
          <div className="metric-item">
            <div className="metric-label">總進行輪次</div>
            <div className="metric-value highlight">{scheduleData.totalRounds} <span className="unit">輪</span></div>
          </div>
          <div className="metric-item">
            <div className="metric-label">每人出賽場次</div>
            <div className="metric-value">
              {scheduleData.isTotallyEqual
                ? `${scheduleData.minPlayed} 場`
                : `${scheduleData.minPlayed} ~ ${scheduleData.maxPlayed} 場`}
              {scheduleData.isTotallyEqual && <span className="fair-tag">100% 均等</span>}
            </div>
          </div>
          <div className="metric-item">
            <div className="metric-label">每人實際上場時間</div>
            <div className="metric-value">
              {scheduleData.minPlayed * scheduleData.matchMinutes}
              {!scheduleData.isTotallyEqual && ` ~ ${scheduleData.maxPlayed * scheduleData.matchMinutes}`}
              <span className="unit"> 分鐘</span>
            </div>
          </div>
          <div className="metric-item">
            <div className="metric-label">平均上場率</div>
            <div className="metric-value">
              {Math.min(100, Math.round(((scheduleData.courtsCount || 1) * 4 / scheduleData.playersCount) * 100))}%
            </div>
          </div>
          <div className="metric-item">
            <div className="metric-label">預估活動總耗時</div>
            <div className="metric-value">
              {scheduleData.mode === "dupr" || scheduleData.mode === "multi"
                ? <>{scheduleData.actualUsedMinutes} <span className="unit">分鐘</span></>
                : <>{scheduleData.actualUsedMinutes} / {scheduleData.totalMinutes} <span className="unit">分鐘</span></>}
            </div>
          </div>
        </div>
      )}

      {/* Printable Sheet (Standard A4 Format) */}
      {scheduleData && !scheduleData.invalidGamesInfo && (
        <div className="a4-sheet-container print-area">
          {/* Header */}
          <div className="print-header">
            <div className="print-title-row">
              <h2 className="print-title">
                {scheduleData.mode === "multi" ? "🏓 匹克球多場對戰輪替紀錄表" : "🏓 匹克球單場對戰輪替紀錄表"}
              </h2>
              <div className="print-badge">
                {scheduleData.playersCount} 人制・
                {scheduleData.mode === "dupr"
                  ? "DUPR 全員互搭"
                  : scheduleData.mode === "multi"
                  ? `多場模式（${scheduleData.courtsCount} 場同時）`
                  : "球敘輪替"}
              </div>
            </div>
            <div className="print-meta-grid">
              <span><strong>活動日期：</strong>______年____月____日</span>
              <span><strong>球場地點：</strong>__________</span>
              <span>
                <strong>活動時間：</strong>
                {scheduleData.mode === "multi"
                  ? `預估 ${scheduleData.actualUsedMinutes} 分鐘（每人 ${scheduleData.minPlayed} 場・每輪 ${scheduleData.matchMinutes} 分）`
                  : `${scheduleData.totalMinutes} 分鐘（每輪 ${scheduleData.matchMinutes} 分）`}
              </span>
              <span><strong>主辦場主：</strong>__________</span>
            </div>
          </div>

          {/* Roster & Standings */}
          <div className="sheet-sub-title">
            <span>📋 球員簽到與個人戰績統計表</span>
            <span className="sub-note">
              ★ {scheduleData.isTotallyEqual ? `每人恰好出賽 ${scheduleData.minPlayed} 場` : `每人出賽 ${scheduleData.minPlayed}～${scheduleData.maxPlayed} 場`}，請於賽後統計勝負場
            </span>
          </div>
          <table className="print-roster-table">
            <thead>
              <tr>
                <th style={{ width: "55px" }}>編號</th>
                <th style={{ width: "220px" }}>球員姓名 / 暱稱</th>
                <th style={{ width: "80px" }}>應出賽</th>
                <th style={{ width: "80px" }}>勝</th>
                <th style={{ width: "80px" }}>敗</th>
                <th>名次 / 備註</th>
              </tr>
            </thead>
            <tbody>
              {scheduleData.playerList.map(p => (
                <tr key={p.id}>
                  <td className="p-num">{p.id}號</td>
                  <td className="p-name">{p.name !== `${p.id}號` ? p.name : ""}</td>
                  <td>{p.playedCount} 場</td>
                  <td></td>
                  <td></td>
                  <td></td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Match Rounds */}
          <div className="sheet-sub-title" style={{ marginTop: "14px" }}>
            <span>
              🏓 循環賽程對戰與計分記錄表 (共 {scheduleData.totalRounds} 輪
              {scheduleData.mode === "multi" ? ` / ${scheduleData.totalMatches} 場` : ""})
            </span>
            <span className="sub-note">★ 依序喊號碼上場，填入比分並圈選勝方</span>
          </div>
          <table className="print-match-table">
            <thead>
              <tr>
                <th style={{ width: "60px" }}>輪次</th>
                {scheduleData.mode === "multi" && <th style={{ width: "65px" }}>場地</th>}
                <th style={{ width: scheduleData.mode === "multi" ? "230px" : "265px" }}>隊伍一</th>
                <th style={{ width: "100px" }}>比分記錄</th>
                <th style={{ width: scheduleData.mode === "multi" ? "230px" : "265px" }}>隊伍二</th>
              </tr>
            </thead>
            <tbody>
              {scheduleData.mode === "multi"
                ? scheduleData.rounds.map(r => (
                    <React.Fragment key={r.roundNum}>
                      {(r.matches || []).map((m, mIdx) => (
                        <tr key={`${r.roundNum}-${m.courtNum}`}>
                          {mIdx === 0 && (
                            <td className="r-num" rowSpan={r.matches.length}>
                              {r.roundNum}
                            </td>
                          )}
                          <td className="r-num">第{m.courtNum}場</td>
                          <td className="r-teama">{m.teamA}</td>
                          <td className="r-score">
                            <span className="score-box-print">：</span>
                          </td>
                          <td className="r-teamb">{m.teamB}</td>
                        </tr>
                      ))}
                    </React.Fragment>
                  ))
                : scheduleData.rounds.map(r => (
                    <tr key={r.roundNum}>
                      <td className="r-num">{r.roundNum}</td>
                      <td className="r-teama">{r.teamA}</td>
                      <td className="r-score">
                        <span className="score-box-print">：</span>
                      </td>
                      <td className={r.isOpenSlot ? "r-teamb r-open-slot" : "r-teamb"}>{r.teamB}</td>
                    </tr>
                  ))}
            </tbody>
          </table>

          {/* Footer */}
          <div className="print-footer">
            <span>● 核心演算法：零連續乾等 ｜ 出賽場次絕對平衡 ｜ 搭檔組合全覆蓋</span>
            <span>場主確認簽名：________________</span>
          </div>
        </div>
      )}

      {/* In-page Styles */}
      <style jsx>{`
        .schedule-page-container {
          max-width: 1000px;
          margin: 0 auto;
          padding: 24px 16px 60px;
        }

        /* Control Panel */
        .control-panel {
          background: #ffffff;
          border-radius: 16px;
          border: 1px solid #e2e8f0;
          padding: 24px;
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.05);
          margin-bottom: 24px;
        }
        .panel-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          border-bottom: 1px solid #e2e8f0;
          padding-bottom: 16px;
          margin-bottom: 20px;
          flex-wrap: wrap;
          gap: 12px;
        }
        .panel-title {
          font-size: 22px;
          font-weight: 900;
          color: #0f172a;
          margin: 0 0 4px 0;
        }
        .panel-desc {
          font-size: 13px;
          color: #64748b;
          margin: 0;
        }
        .fixed-sheet-link {
          font-size: 12.5px;
          font-weight: 800;
          color: #0284c7;
          text-decoration: none;
          background: #f0f9ff;
          border: 1px solid #bae6fd;
          padding: 6px 14px;
          border-radius: 8px;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          transition: all 0.2s;
        }
        .fixed-sheet-link:hover {
          background: #e0f2fe;
        }

        .inputs-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 16px;
          margin-bottom: 20px;
        }
        .input-group {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .input-label {
          font-size: 13px;
          font-weight: 800;
          color: #334155;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .label-badge {
          font-size: 11px;
          background: #e2e8f0;
          color: #0f172a;
          padding: 2px 8px;
          border-radius: 6px;
          font-weight: 800;
        }
        .quick-tags {
          display: flex;
          gap: 6px;
          flex-wrap: wrap;
        }
        .tag-btn {
          background: #f8fafc;
          border: 1px solid #cbd5e1;
          color: #475569;
          font-size: 11.5px;
          font-weight: 700;
          padding: 4px 8px;
          border-radius: 6px;
          cursor: pointer;
          transition: all 0.15s;
        }
        .tag-btn:hover {
          background: #f1f5f9;
        }
        .tag-btn.active {
          background: #0f172a;
          color: #ffffff;
          border-color: #0f172a;
        }
        .number-input, .text-input {
          border: 1.5px solid #cbd5e1;
          border-radius: 8px;
          padding: 8px 12px;
          font-size: 16px;
          font-weight: 700;
          color: #0f172a;
          background: #ffffff;
          outline: none;
        }
        .number-input:focus, .text-input:focus {
          border-color: #0284c7;
        }

        .advanced-grid {
          display: flex;
          gap: 16px;
          margin-bottom: 20px;
          flex-wrap: wrap;
        }
        .mode-help-btn {
          background: #f0f9ff;
          border: 1px solid #bae6fd;
          color: #0284c7;
          font-size: 11.5px;
          font-weight: 800;
          padding: 3px 9px;
          border-radius: 999px;
          cursor: pointer;
          white-space: nowrap;
        }
        .mode-help-btn:hover {
          background: #e0f2fe;
        }
        .mode-select-group {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }
        .mode-card {
          flex: 1;
          min-width: 96px;
          border: 1.5px solid #cbd5e1;
          border-radius: 10px;
          padding: 10px 12px;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: all 0.2s;
          background: #f8fafc;
        }
        .mode-card.active {
          border-color: #2563eb;
          background: #eff6ff;
          box-shadow: 0 0 0 1px #2563eb inset;
        }
        .mode-title {
          font-size: 13px;
          font-weight: 800;
          color: #0f172a;
          white-space: nowrap;
        }
        .mode-card.active .mode-title {
          color: #1d4ed8;
        }
        .mode-modal-backdrop {
          position: fixed;
          inset: 0;
          background: rgba(15, 23, 42, 0.45);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 16px;
          z-index: 1000;
        }
        .mode-modal {
          width: 100%;
          max-width: 440px;
          background: #ffffff;
          border-radius: 16px;
          padding: 20px;
          box-shadow: 0 20px 45px rgba(15, 23, 42, 0.2);
        }
        .mode-modal-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 14px;
        }
        .mode-modal-header h3 {
          margin: 0;
          font-size: 17px;
          font-weight: 900;
          color: #0f172a;
        }
        .mode-modal-close {
          background: #f1f5f9;
          border: none;
          width: 28px;
          height: 28px;
          border-radius: 999px;
          cursor: pointer;
          font-weight: 800;
          color: #475569;
        }
        .mode-modal-body {
          display: flex;
          flex-direction: column;
          gap: 10px;
          margin-bottom: 16px;
        }
        .mode-help-item {
          border: 1px solid #e2e8f0;
          border-radius: 10px;
          padding: 10px 12px;
          background: #f8fafc;
        }
        .mode-help-item.active {
          border-color: #93c5fd;
          background: #eff6ff;
        }
        .mode-help-title {
          font-size: 13.5px;
          font-weight: 800;
          color: #0f172a;
          margin-bottom: 4px;
        }
        .mode-help-item p {
          margin: 0;
          font-size: 12.5px;
          line-height: 1.5;
          color: #475569;
        }
        .mode-modal-ok {
          width: 100%;
          background: #2563eb;
          color: #ffffff;
          border: none;
          border-radius: 10px;
          padding: 10px;
          font-size: 14px;
          font-weight: 800;
          cursor: pointer;
        }

        .action-bar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          flex-wrap: wrap;
          padding-top: 16px;
          border-top: 1px solid #e2e8f0;
        }
        .primary-generate-btn {
          background: #2563eb;
          color: #ffffff;
          border: none;
          font-size: 14px;
          font-weight: 800;
          padding: 10px 24px;
          border-radius: 8px;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          transition: all 0.2s;
        }
        .primary-generate-btn:hover {
          background: #1d4ed8;
        }
        .secondary-btn-group {
          display: flex;
          gap: 10px;
        }
        .secondary-tool-btn {
          background: #ffffff;
          border: 1px solid #cbd5e1;
          color: #334155;
          font-size: 13px;
          font-weight: 800;
          padding: 8px 16px;
          border-radius: 8px;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          transition: all 0.2s;
        }
        .secondary-tool-btn:hover {
          background: #f8fafc;
        }
        .secondary-tool-btn.print-action {
          background: #0284c7;
          border-color: #0284c7;
          color: #ffffff;
        }
        .secondary-tool-btn.print-action:hover {
          background: #0369a1;
        }

        /* Metrics Strip */
        .metrics-summary-strip {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
          gap: 12px;
          background: #0f172a;
          color: #ffffff;
          border-radius: 12px;
          padding: 14px 20px;
          margin-bottom: 24px;
        }
        .metric-item {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .metric-label {
          font-size: 11px;
          color: #94a3b8;
          font-weight: 700;
        }
        .metric-value {
          font-size: 18px;
          font-weight: 900;
          color: #ffffff;
          display: flex;
          align-items: baseline;
          gap: 4px;
        }
        .metric-value.highlight {
          color: #38bdf8;
        }
        .metric-value .unit {
          font-size: 12px;
          color: #94a3b8;
          font-weight: normal;
        }
        .fair-tag {
          font-size: 10px;
          background: #2563eb;
          color: #ffffff;
          padding: 1px 6px;
          border-radius: 4px;
          font-weight: 800;
          margin-left: 4px;
        }

        /* A4 Print Area */
        .a4-sheet-container {
          background: #ffffff;
          border: 1px solid #cbd5e1;
          border-radius: 12px;
          padding: 24px 28px;
          box-shadow: 0 4px 20px rgba(0,0,0,0.06);
        }
        .print-header {
          border-bottom: 2px solid #0f172a;
          padding-bottom: 10px;
          margin-bottom: 12px;
        }
        .print-title-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 6px;
        }
        .print-title {
          font-size: 20px;
          font-weight: 900;
          color: #0f172a;
          margin: 0;
        }
        .print-badge {
          background: #0f172a;
          color: #ffffff;
          font-size: 12px;
          font-weight: 800;
          padding: 3px 10px;
          border-radius: 6px;
        }
        .print-meta-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          font-size: 11px;
          color: #475569;
          font-weight: 600;
        }

        .sheet-sub-title {
          font-size: 12.5px;
          font-weight: 800;
          color: #0f172a;
          margin-bottom: 6px;
          display: flex;
          justify-content: space-between;
          align-items: baseline;
        }
        .sub-note {
          font-size: 10.5px;
          color: #64748b;
          font-weight: normal;
        }

        .print-roster-table, .print-match-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 11px;
          text-align: center;
        }
        .print-roster-table th, .print-match-table th {
          background: #f1f5f9;
          color: #334155;
          font-weight: 800;
          padding: 5px 4px;
          border-top: 1px solid #cbd5e1;
          border-bottom: 1px solid #cbd5e1;
        }
        .print-roster-table td, .print-match-table td {
          padding: 5px 4px;
          border-bottom: 1px solid #e2e8f0;
          color: #1e293b;
        }
        .print-roster-table tr:nth-child(even) td, .print-match-table tr:nth-child(even) td {
          background: #fafafa;
        }

        .p-num { font-weight: 800; color: #0284c7; }
        .p-name { font-weight: 700; color: #0f172a; }

        .r-num { font-weight: 800; color: #334155; font-size: 12px; }
        .r-teama { font-size: 13.5px; font-weight: 800; color: #d97706; }
        .r-teamb { font-size: 13.5px; font-weight: 800; color: #1d4ed8; }
        .r-open-slot { color: #b45309; background: #fffbeb !important; font-weight: 800; }
        .score-box-print {
          display: inline-block;
          width: 65px;
          height: 22px;
          line-height: 22px;
          border: 1px solid #94a3b8;
          border-radius: 4px;
          background: #ffffff;
          color: #94a3b8;
          font-weight: 800;
          font-size: 12px;
        }

        .print-footer {
          margin-top: 12px;
          border-top: 1px solid #cbd5e1;
          padding-top: 8px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 10.5px;
          color: #64748b;
        }

        /* Print Specific Media Query */
        @media print {
          body {
            background: transparent !important;
          }
          .no-print {
            display: none !important;
          }
          .schedule-page-container {
            max-width: 100% !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .a4-sheet-container {
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            padding: 0 !important;
            margin: 0 !important;
            width: 100% !important;
          }
        }
      `}</style>
    </div>
  );
}


function ScheduleRouter() {
  const searchParams = useSearchParams();
  const meetupId = searchParams.get("meetup_id") || "";
  const dateStr = searchParams.get("date") || "";

  if (meetupId && dateStr) {
    return <LiveSessionScheduleContent meetupId={meetupId} dateStr={dateStr} />;
  }

  return <RotationPlannerContent />;
}

export default function SchedulePage() {
  return (
    <Suspense
      fallback={
        <div style={{ padding: "40px", textAlign: "center", color: "#64748b", fontWeight: 700 }}>
          載入賽程頁面中...
        </div>
      }
    >
      <ScheduleRouter />
    </Suspense>
  );
}
