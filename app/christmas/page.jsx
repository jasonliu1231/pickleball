"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/lib/supabase";
import "./christmas.css";

const ORGANIZER_LINE_ID = "nagic1596";
const ORGANIZER_LINE_URL = `https://line.me/ti/p/~${ORGANIZER_LINE_ID}`;

const DEFAULT_EVENT_DATE = "2026-12-19";
const EVENT_START_ISO = "2026-12-19T18:00:00+08:00";
const COURT_C_THRESHOLD = 30;
const COURT_C_DEADLINE_ISO = "2026-12-17T00:00:00+08:00"; // 2026/12/16 (三) 晚上 12:00

// 固定飄雪參數（避免 SSR / Hydration 隨機數不一致）
const SNOWFLAKES = Array.from({ length: 34 }, (_, i) => ({
  id: i,
  left: `${((i * 29 + 7) % 98) + 1}%`,
  size: `${4 + (i % 5) * 1.8}px`,
  duration: `${8 + (i % 7) * 2.1}s`,
  delay: `${-((i * 1.7) % 14)}s`,
  drift: `${(i % 2 === 0 ? 1 : -1) * (16 + (i % 4) * 10)}px`,
  opacity: 0.35 + (i % 5) * 0.13,
}));

const FAIRY_BULBS = Array.from({ length: 16 }, (_, i) => {
  const palette = ["gold", "red", "green", "ice"];
  return {
    id: i,
    color: palette[i % palette.length],
    delay: `${(i % 5) * 0.38}s`,
  };
});

const CONFETTI_PIECES = Array.from({ length: 38 }, (_, i) => {
  const angle = (i / 38) * Math.PI * 2;
  const dist = 110 + (i % 5) * 48;
  const tx = Math.round(Math.cos(angle) * dist);
  const ty = Math.round(Math.sin(angle) * dist - 60);
  const colors = ["#fde047", "#ef4444", "#22c55e", "#ffffff", "#f59e0b", "#38bdf8"];
  return {
    id: i,
    tx: `${tx}px`,
    ty: `${ty}px`,
    rot: `${(i % 2 === 0 ? 1 : -1) * (240 + (i % 4) * 120)}deg`,
    color: colors[i % colors.length],
    w: `${6 + (i % 3) * 3}px`,
    h: `${9 + (i % 4) * 3}px`,
    r: i % 3 === 0 ? "50%" : "2px",
    dur: `${1.15 + (i % 4) * 0.22}s`,
  };
});

function cleanPhone(phone) {
  return String(phone || "").replace(/\D/g, "");
}

function validatePhone(phone) {
  return /^09\d{8}$/.test(cleanPhone(phone));
}

function dateFromISO(dateStr) {
  const [y, m, d] = String(dateStr || DEFAULT_EVENT_DATE).split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function normalizePushTokens(value) {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
    } catch (_) {
      return value ? [value] : [];
    }
  }
  return [];
}

function isApprovalRequired(m) {
  return Boolean(m?.requires_approval || String(m?.gear || "").includes("REQUIRES_APPROVAL"));
}

function parseAutoCancel(m, dateStr) {
  const raw = String(m?.gear || "") + " " + String(m?.notes || "");
  const match = raw.match(/\[AUTO_CANCEL:(\d+):(\d+)\]/);
  if (!match || !dateStr) return null;
  const hoursBefore = Number(match[1]) || 0;
  const minPlayers = Number(match[2]) || 0;
  if (hoursBefore <= 0) return null;
  const [yr, mo, dy] = dateStr.split("-").map(Number);
  const [h, min] = (m.start_time || "00:00").split(":");
  const gameStart = new Date(yr, mo - 1, dy, Number(h), Number(min), 0, 0);
  const deadlineDate = new Date(gameStart.getTime() - hoursBefore * 60 * 60 * 1000);
  const mm = String(deadlineDate.getMonth() + 1).padStart(2, "0");
  const dd = String(deadlineDate.getDate()).padStart(2, "0");
  const hh = String(deadlineDate.getHours()).padStart(2, "0");
  const mi = String(deadlineDate.getMinutes()).padStart(2, "0");
  return {
    hoursBefore,
    minPlayers,
    deadlineDate,
    deadlineTimeText: `${mm}/${dd} ${hh}:${mi}`,
  };
}

function getBookingWindow(m, dateStr) {
  if (!m || !dateStr) return { openDateTime: null, closeDateTime: null, autoCancel: null };
  const [yr, mo, dy] = dateStr.split("-").map(Number);
  const [h, min] = (m.start_time || "00:00").split(":");
  const gameStart = new Date(yr, mo - 1, dy, Number(h), Number(min), 0, 0);

  let openDateTime = null;
  if (
    m.booking_open_days_before !== null &&
    m.booking_open_days_before !== undefined &&
    Number(m.booking_open_days_before) > 0
  ) {
    openDateTime = new Date(
      gameStart.getTime() - Number(m.booking_open_days_before) * 60 * 60 * 1000
    );
  }

  let closeDateTime = null;
  if (
    m.booking_close_days_before !== null &&
    m.booking_close_days_before !== undefined &&
    Number(m.booking_close_days_before) > 0
  ) {
    closeDateTime = new Date(
      gameStart.getTime() - Number(m.booking_close_days_before) * 60 * 60 * 1000
    );
  } else {
    closeDateTime = gameStart;
  }

  const autoCancel = parseAutoCancel(m, dateStr);
  if (autoCancel?.deadlineDate) {
    closeDateTime = closeDateTime
      ? new Date(Math.min(closeDateTime.getTime(), autoCancel.deadlineDate.getTime()))
      : autoCancel.deadlineDate;
  }

  return { openDateTime, closeDateTime, autoCancel };
}

function formatShortDateTime(dt) {
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  const h = String(dt.getHours()).padStart(2, "0");
  const min = String(dt.getMinutes()).padStart(2, "0");
  return `${m}/${d} ${h}:${min}`;
}

function pickDefaultChristmasMeetup(list, preferredMeetupId, targetDate) {
  if (!list || list.length === 0) return null;
  if (preferredMeetupId) {
    const byId = list.find((m) => String(m.id) === String(preferredMeetupId));
    if (byId) return byId;
  }
  // 1. 名稱包含聖誕或命運卡
  const byTitle = list.find((m) => /聖誕|命運卡|christmas/i.test(String(m.name || "")));
  if (byTitle) return byTitle;
  // 2. 當天單次活動且 18:00 開場
  const oneOff18 = list.find(
    (m) => m.is_one_off && m.one_off_date === targetDate && String(m.start_time || "").startsWith("18:")
  );
  if (oneOff18) return oneOff18;
  // 3. 任何 18:00 開場場次
  const any18 = list.find((m) => String(m.start_time || "").startsWith("18:"));
  if (any18) return any18;
  // 4. 任何當天單次活動
  const anyOneOff = list.find((m) => m.is_one_off && m.one_off_date === targetDate);
  if (anyOneOff) return anyOneOff;
  return list[0];
}

export default function ChristmasInvitationPage() {
  // 信封狀態：sealed -> opening -> opened
  const [stage, setStage] = useState("sealed");
  const [fadingOut, setFadingOut] = useState(false);
  const [confettiKey, setConfettiKey] = useState(0);

  // 翻牌互動狀態
  const [flippedCards, setFlippedCards] = useState({ skill: false, chance: false });
  const [showPosterModal, setShowPosterModal] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // 倒數計時與加場截止判斷（客戶端掛載後更新）
  const [countdown, setCountdown] = useState(null);
  const [isPastCourtCDeadline, setIsPastCourtCDeadline] = useState(false);

  // 活動日期與 URL 參數支援（預設 2026-12-19，可用 ?date=YYYY-MM-DD&meetupId=... 覆蓋）
  const [targetDate, setTargetDate] = useState(DEFAULT_EVENT_DATE);
  const [preferredMeetupId, setPreferredMeetupId] = useState(null);

  // 即時報名場次與名單資料
  const [loadingData, setLoadingData] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [dayMeetups, setDayMeetups] = useState([]);
  const [selectedMeetup, setSelectedMeetup] = useState(null);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [confirmedRoster, setConfirmedRoster] = useState([]);
  const [waitlistRoster, setWaitlistRoster] = useState([]);
  const [lastSignedName, setLastSignedName] = useState("");

  // 報名表單欄位
  const [nickname, setNickname] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [hasChristmasDress, setHasChristmasDress] = useState(false);
  const [joinPassword, setJoinPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formFeedback, setFormFeedback] = useState(null); // { type: 'success' | 'error' | 'info', text: string }

  const bookingSectionRef = useRef(null);
  const selectedMeetupIdRef = useRef(null);

  // 加上 body class 作為不支援 :has() 舊瀏覽器的降級相容
  useEffect(() => {
    document.body.classList.add("xmas-standalone-body");
    try {
      const params = new URLSearchParams(window.location.search);
      const qDate = params.get("date");
      const qMeetupId = params.get("meetupId");
      if (qDate && /^\d{4}-\d{2}-\d{2}$/.test(qDate)) {
        setTargetDate(qDate);
      }
      if (qMeetupId) {
        setPreferredMeetupId(qMeetupId);
      }
      if (params.get("skip") === "1") {
        setStage("opened");
      }
      const savedPhone = localStorage.getItem("pickleball_user_phone");
      if (savedPhone) {
        setPhone(savedPhone);
      }
    } catch (_) {}

    return () => {
      document.body.classList.remove("xmas-standalone-body");
    };
  }, []);

  // 活動倒數計時器與加場截止時間檢查
  useEffect(() => {
    const targetMs = new Date(EVENT_START_ISO).getTime();
    const deadlineMs = new Date(COURT_C_DEADLINE_ISO).getTime();
    const tick = () => {
      const nowMs = Date.now();
      setIsPastCourtCDeadline(nowMs >= deadlineMs);
      const diff = targetMs - nowMs;
      if (diff <= 0) {
        setCountdown({ ended: true, days: 0, hours: 0, mins: 0, secs: 0 });
        return;
      }
      const totalSecs = Math.floor(diff / 1000);
      setCountdown({
        ended: false,
        days: Math.floor(totalSecs / 86400),
        hours: Math.floor((totalSecs % 86400) / 3600),
        mins: Math.floor((totalSecs % 3600) / 60),
        secs: totalSecs % 60,
      });
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  // 載入指定場次的即時報名名單（與主站 fetchRoster 相同邏輯）
  const loadRosterForMeetup = useCallback(async (meetup, dateStr) => {
    if (!meetup?.id) {
      setConfirmedRoster([]);
      setWaitlistRoster([]);
      return;
    }
    setRosterLoading(true);
    try {
      const [sessionRes, subsRes] = await Promise.all([
        supabase
          .from("sessions")
          .select(
            "id, capacity_override, status, session_notes, participants:session_participants(id, people_count, status, note, created_at, user:users(id, name, display_name, phone, is_beginner, skill_level, rating))"
          )
          .eq("meetup_id", meetup.id)
          .eq("session_date", dateStr)
          .maybeSingle(),
        supabase
          .from("member_meetup_subscriptions")
          .select(
            "organizer_member_id, organizer_member:organizer_members(id, user_id, note, status, created_at, user:users(id, name, display_name, phone, is_beginner, skill_level, rating))"
          )
          .eq("meetup_id", meetup.id),
      ]);

      const session = sessionRes?.data;
      const participants = session?.participants || [];
      const absentUserIds = new Set(
        participants.filter((p) => ["absent", "waitlist", "cancelled"].includes(p.status)).map((p) => String(p.user?.id || p.user_id))
      );

      // 預留名額解析
      const reservedMatch = String(session?.session_notes || "").match(/\[RESERVED:(\d+)\]/);
      const reservedCount = reservedMatch ? Math.max(0, parseInt(reservedMatch[1], 10) || 0) : 0;
      const reservedNamesMatch = String(session?.session_notes || "").match(
        /\[RESERVED_NAMES:([^\]]*)\]/
      );
      const reservedNames =
        reservedNamesMatch && reservedNamesMatch[1]
          ? reservedNamesMatch[1].split(",").map((s) => s.trim())
          : [];

      // 1. 固定會員
      const memberRows = [];
      (subsRes?.data || []).forEach((sub) => {
        const om = sub.organizer_member;
        if (!om || om.status !== "active") return;
        const uId = String(om.user?.id || om.user_id);
        if (absentUserIds.has(uId)) return;
        const memberPart = participants.find(
          (p) => String(p.user?.id || p.user_id) === uId && p.status !== "cancelled"
        );
        const rawNote = memberPart?.note || "";
        const cleanNote = ["會員線上自主請假", "LINE行前提醒自主請假", "已登記請假"].includes(
          String(rawNote).trim()
        )
          ? ""
          : rawNote;
        memberRows.push({
          id: memberPart?.id || `member-${om.id}`,
          name: om.user?.display_name || om.user?.name || "固定會員",
          status: "confirmed",
          note: cleanNote,
          created_at: om.created_at || "",
          source: "member",
        });
      });
      memberRows.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));

      const subUserIds = new Set(
        (subsRes?.data || [])
          .filter(
            (sub) =>
              sub.organizer_member?.status === "active" &&
              !absentUserIds.has(String(sub.organizer_member?.user?.id || sub.organizer_member?.user_id))
          )
          .map((sub) => String(sub.organizer_member?.user?.id || sub.organizer_member?.user_id))
      );

      // 2. 預留名額
      const reservedRows = Array.from({ length: reservedCount }, (_, idx) => ({
        id: `reserved-${idx}`,
        name: reservedNames[idx] || `保留名額 ${idx + 1}`,
        status: "confirmed",
        note: "主辦保留",
        created_at: "",
        source: "reserved",
      }));

      // 3. 一般報名者
      const signupRows = participants
        .filter(
          (x) =>
            ["confirmed", "waitlist", "attended"].includes(x.status) &&
            !subUserIds.has(String(x.user?.id))
        )
        .map((x) => {
          const rawNote = x.note || "";
          const cleanNote = ["會員線上自主請假", "LINE行前提醒自主請假", "已登記請假"].includes(
            String(rawNote).trim()
          )
            ? ""
            : rawNote;
          return {
            id: x.id,
            name: x.user?.display_name || x.user?.name || "球友",
            status: x.status === "attended" ? "confirmed" : x.status,
            note: cleanNote,
            created_at: x.created_at || "",
            source: "signup",
          };
        })
        .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));

      const confirmedList = [
        ...memberRows,
        ...reservedRows,
        ...signupRows.filter((r) => r.status === "confirmed"),
      ];
      const waitlistList = signupRows.filter((r) => r.status === "waitlist");

      setConfirmedRoster(confirmedList);
      setWaitlistRoster(waitlistList);
    } catch (err) {
      console.error("loadRosterForMeetup error:", err);
    } finally {
      setRosterLoading(false);
    }
  }, []);

  // 載入活動當日場次（與主站 loadMeetupsByDate 相同邏輯）
  const loadDayEvents = useCallback(
    async (dateStr, prefId) => {
      setLoadingData(true);
      setLoadError("");
      try {
        const weekday = dateFromISO(dateStr).getDay();
        const [sessionRes, meetupRes, subsRes] = await Promise.all([
          supabase
            .from("sessions")
            .select(
              "*, meetup:meetups(*, organizer:organizers(name, line_id, phone)), participants:session_participants(user_id, status, people_count)"
            )
            .eq("session_date", dateStr),
          supabase
            .from("meetups")
            .select("*, organizer:organizers(name, line_id, phone)")
            .eq("is_active", true)
            .order("start_time", { ascending: true }),
          supabase
            .from("member_meetup_subscriptions")
            .select("meetup_id, organizer_member_id, organizer_member:organizer_members(id, user_id, status)"),
        ]);

        if (sessionRes.error) throw sessionRes.error;
        if (meetupRes.error) throw meetupRes.error;

        const sessionRows = sessionRes.data || [];
        const activeMeetups = meetupRes.data || [];
        const sessionMeetupIds = new Set(sessionRows.map((s) => String(s.meetup_id)));

        const subsByMeetup = new Map();
        (subsRes?.data || []).forEach((s) => {
          if (s.organizer_member && s.organizer_member.status !== "active") return;
          const mId = String(s.meetup_id);
          if (!subsByMeetup.has(mId)) subsByMeetup.set(mId, []);
          subsByMeetup.get(mId).push(s);
        });

        const rows = [];

        // 1. 當天已實例化的場次
        sessionRows.forEach((s) => {
          const isAutoCancelled =
            s.status === "cancelled" && String(s.session_notes || "").includes("自動取消");
          if (s.status === "cancelled" && !isAutoCancelled) return;
          const m = s.meetup || {};
          if (m.is_active === false) return;
          if (!m.is_one_off && m.start_date && dateStr < m.start_date) return;
          if (!m.is_one_off && m.end_date && dateStr > m.end_date) return;

          const rawCap = Number(s.capacity_override ?? m.capacity ?? 0);
          const reservedMatch = String(s.session_notes || "").match(/\[RESERVED:(\d+)\]/);
          const reservedCount = reservedMatch ? Math.max(0, parseInt(reservedMatch[1], 10) || 0) : 0;
          const hasForceFull = String(s.session_notes || "").includes("[FORCE_FULL]");
          const effectiveStatus =
            s.status === "full" || (s.status === "open" && hasForceFull)
              ? "full"
              : s.status || "open";

          rows.push({
            ...m,
            session_id: s.id,
            session_date: s.session_date,
            raw_capacity: rawCap,
            reserved_count: reservedCount,
            capacity: rawCap,
            session_notes: s.session_notes || null,
            status: effectiveStatus,
          });
        });

        // 2. 當天虛擬場次
        activeMeetups.forEach((m) => {
          if (sessionMeetupIds.has(String(m.id))) return;
          const matchesWeekday =
            !m.is_one_off &&
            (m.weekdays || []).includes(weekday) &&
            (!m.start_date || dateStr >= m.start_date) &&
            (!m.end_date || dateStr <= m.end_date);
          const matchesOneOff = m.is_one_off && m.one_off_date === dateStr;
          if (matchesWeekday || matchesOneOff) {
            const cap = Number(m.capacity ?? 0);
            rows.push({
              ...m,
              session_id: null,
              session_date: dateStr,
              raw_capacity: cap,
              reserved_count: 0,
              capacity: cap,
              session_notes: null,
              status: "open",
            });
          }
        });

        setDayMeetups(rows);

        const currentId = selectedMeetupIdRef.current;
        const keepSelected = currentId
          ? rows.find((r) => String(r.id) === String(currentId))
          : null;
        const chosen = keepSelected || pickDefaultChristmasMeetup(rows, prefId, dateStr);
        setSelectedMeetup(chosen);
        selectedMeetupIdRef.current = chosen ? chosen.id : null;

        if (chosen) {
          await loadRosterForMeetup(chosen, dateStr);
        } else {
          setConfirmedRoster([]);
          setWaitlistRoster([]);
        }
      } catch (err) {
        console.error("loadDayEvents error:", err);
        setLoadError("暫時無法取得當日報名資料，請點擊重新整理再試。");
      } finally {
        setLoadingData(false);
      }
    },
    [loadRosterForMeetup]
  );

  useEffect(() => {
    loadDayEvents(targetDate, preferredMeetupId);
  }, [targetDate, preferredMeetupId, loadDayEvents]);

  // 開啟信封動畫流程
  const handleOpenEnvelope = () => {
    if (stage !== "sealed") return;
    setStage("opening");
    setConfettiKey((k) => k + 1);
    setTimeout(() => {
      setFadingOut(true);
    }, 1050);
    setTimeout(() => {
      setStage("opened");
      setFadingOut(false);
    }, 1580);
  };

  const handleSkipToContent = () => {
    setStage("opened");
    setFadingOut(false);
  };

  const handleReplayEnvelope = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    setFadingOut(false);
    setStage("sealed");
  };

  const scrollToBooking = () => {
    bookingSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleSelectMeetup = async (meetup) => {
    setSelectedMeetup(meetup);
    selectedMeetupIdRef.current = meetup.id;
    setFormFeedback(null);
    await loadRosterForMeetup(meetup, targetDate);
  };

  // 與行事曆報名完全相同的 API 流程（Supabase + /api/send-signup-notification）
  const handleSubmitSignup = async (e) => {
    e.preventDefault();
    setFormFeedback(null);

    if (!selectedMeetup) {
      setFormFeedback({
        type: "error",
        text: `目前尚未在行事曆找到 ${targetDate} 的活動場次，請稍後再試或聯繫團主確認開團！`,
      });
      return;
    }

    const { openDateTime, closeDateTime, autoCancel } = getBookingWindow(
      selectedMeetup,
      targetDate
    );
    const now = new Date();
    if (openDateTime && now < openDateTime) {
      setFormFeedback({
        type: "error",
        text: `預約尚未開放（開放時間：${formatShortDateTime(openDateTime)}）`,
      });
      return;
    }
    if (closeDateTime && now >= closeDateTime) {
      setFormFeedback({
        type: "error",
        text: autoCancel
          ? `本場次已於 ${autoCancel.deadlineTimeText} 截止報名，無法再送出預約！`
          : "本場次已截止線上報名！",
      });
      return;
    }

    const trimmedName = nickname.trim();
    const cleanedPhone = cleanPhone(phone);
    const trimmedNote = note.trim();
    const finalNote = hasChristmasDress
      ? trimmedNote
        ? `🎅聖誕裝扮｜${trimmedNote}`
        : "🎅聖誕裝扮"
      : trimmedNote;

    if (
      selectedMeetup.join_password &&
      String(selectedMeetup.join_password).trim() !== String(joinPassword || "").trim()
    ) {
      setFormFeedback({ type: "error", text: "此活動通關密碼錯誤，請確認後再試！" });
      return;
    }
    if (!trimmedName) {
      setFormFeedback({ type: "error", text: "請填寫您的名稱（暱稱）。" });
      return;
    }
    if (!validatePhone(cleanedPhone)) {
      setFormFeedback({
        type: "error",
        text: "請輸入正確的台灣手機號碼（10 碼，例如 0912345678）。",
      });
      return;
    }

    try {
      localStorage.setItem("pickleball_user_phone", cleanedPhone);
    } catch (_) {}

    setSubmitting(true);
    try {
      // 1. 取得或建立當日 session
      let session = null;
      const { data: existingSession } = await supabase
        .from("sessions")
        .select("id, capacity_override, confirmed_count, waitlist_count, status, session_notes")
        .eq("meetup_id", selectedMeetup.id)
        .eq("session_date", targetDate)
        .maybeSingle();

      if (existingSession) {
        if (existingSession.status === "closed" || existingSession.status === "ended") {
          setFormFeedback({ type: "error", text: "本場次主辦人已停止線上報名！" });
          return;
        }
        if (existingSession.status === "cancelled") {
          setFormFeedback({ type: "error", text: "本場次活動已取消／停開！" });
          return;
        }
        session = existingSession;
      } else {
        const { data: newSession, error: createSessErr } = await supabase
          .from("sessions")
          .insert({
            meetup_id: selectedMeetup.id,
            session_date: targetDate,
            status: "open",
          })
          .select()
          .single();

        if (createSessErr) {
          const { data: retrySession } = await supabase
            .from("sessions")
            .select("id, capacity_override, confirmed_count, waitlist_count, status, session_notes")
            .eq("meetup_id", selectedMeetup.id)
            .eq("session_date", targetDate)
            .maybeSingle();
          if (!retrySession) throw createSessErr;
          if (retrySession.status === "closed" || retrySession.status === "ended") {
            setFormFeedback({ type: "error", text: "本場次主辦人已停止線上報名！" });
            return;
          }
          if (retrySession.status === "cancelled") {
            setFormFeedback({ type: "error", text: "本場次活動已取消／停開！" });
            return;
          }
          session = retrySession;
        } else {
          session = newSession;
        }
      }

      // 2. 取得或建立 user（若該手機已有既有程度紀錄則保留原設定不覆蓋）
      let user = null;
      const { data: existingUserByPhone } = await supabase
        .from("users")
        .select("id, name, display_name, phone, skill_level, is_beginner")
        .eq("phone", cleanedPhone)
        .maybeSingle();

      // 若該手機號碼已報名本場次但填寫不同名稱，阻擋覆蓋並提示
      if (existingUserByPhone && session?.id) {
        const { data: existingPartCheck } = await supabase
          .from("session_participants")
          .select("id, status")
          .eq("session_id", session.id)
          .eq("user_id", existingUserByPhone.id)
          .in("status", ["confirmed", "waitlist", "attended"])
          .maybeSingle();

        const existingName = String(
          existingUserByPhone.display_name || existingUserByPhone.name || ""
        ).trim();
        if (existingPartCheck && existingName && existingName !== trimmedName) {
          setFormFeedback({
            type: "error",
            text: `手機號碼 ${cleanedPhone} 已由「${existingName}」報名本場次！若要幫「${trimmedName}」報名，請填寫對方的手機號碼。`,
          });
          return;
        }
      }

      const effectiveSkillLevel = existingUserByPhone?.skill_level || "normal";
      const effectiveIsBeginner =
        existingUserByPhone?.is_beginner !== undefined &&
        existingUserByPhone?.is_beginner !== null
          ? existingUserByPhone.is_beginner
          : false;

      if (existingUserByPhone) {
        user = existingUserByPhone;
        await supabase
          .from("users")
          .update({
            name: trimmedName,
            display_name: trimmedName,
            updated_at: new Date().toISOString(),
          })
          .eq("id", user.id);
      } else {
        const { data: newUser, error: createErr } = await supabase
          .from("users")
          .insert({
            phone: cleanedPhone,
            name: trimmedName,
            display_name: trimmedName,
            skill_level: effectiveSkillLevel,
            is_beginner: effectiveIsBeginner,
          })
          .select()
          .single();

        if (createErr) {
          const { data: retryUser } = await supabase
            .from("users")
            .select("id, name, display_name, phone, skill_level")
            .eq("phone", cleanedPhone)
            .maybeSingle();
          if (!retryUser) throw createErr;
          user = retryUser;
        } else {
          user = newUser;
        }
      }

      // 3. 檢查是否重複報名，並即時計算最新正取名額
      const [{ data: partData }, { data: subsCheck }] = await Promise.all([
        supabase
          .from("session_participants")
          .select("id, user_id, status, people_count, created_at")
          .eq("session_id", session.id),
        supabase
          .from("member_meetup_subscriptions")
          .select("organizer_member_id, organizer_member:organizer_members(user_id, status)")
          .eq("meetup_id", selectedMeetup.id),
      ]);

      const allParts = partData || [];
      const existingPart = allParts.find((p) => String(p.user_id) === String(user.id));

      const absentIds = new Set(
        allParts.filter((p) => ["absent", "waitlist", "cancelled"].includes(p.status)).map((p) => String(p.user_id))
      );
      const isSubscribedMember = (subsCheck || []).some(
        (s) =>
          s.organizer_member?.status === "active" &&
          String(s.organizer_member?.user_id) === String(user.id)
      );
      const activeSubs = (subsCheck || []).filter(
        (s) =>
          s.organizer_member?.status === "active" &&
          !absentIds.has(String(s.organizer_member?.user_id))
      );
      const activeSubUserIds = new Set(
        activeSubs.map((s) => String(s.organizer_member?.user_id)).filter(Boolean)
      );
      const isActiveSubMember = activeSubUserIds.has(String(user.id));

      if (existingPart && ["confirmed", "waitlist", "attended"].includes(existingPart.status)) {
        const statusLabel = existingPart.status === "waitlist" ? "候補" : "正取";
        setFormFeedback({
          type: "info",
          text: `✅ 您（${trimmedName}）已經報名過本場次囉（目前狀態：${statusLabel}），無須重複報名！`,
        });
        return;
      }
      if (isActiveSubMember) {
        setFormFeedback({
          type: "info",
          text: `✅ 您（${trimmedName}）為本場次固定班底（正取），無須重複報名！`,
        });
        return;
      }

      let nonMemberConfirmedCount = 0;
      allParts.forEach((p) => {
        if (p.status === "confirmed" || p.status === "attended") {
          const uId = String(p.user_id);
          if (!activeSubUserIds.has(uId)) {
            nonMemberConfirmedCount += Number(p.people_count) || 1;
          } else if (Number(p.people_count) > 1) {
            nonMemberConfirmedCount += Number(p.people_count) - 1;
          }
        }
      });

      const rawCapacity = Number(
        session.capacity_override ?? selectedMeetup.raw_capacity ?? selectedMeetup.capacity ?? 0
      );
      const reservedMatch = String(session.session_notes || "").match(/\[RESERVED:(\d+)\]/);
      const reservedCount = reservedMatch
        ? Math.max(0, parseInt(reservedMatch[1], 10) || 0)
        : Number(selectedMeetup.reserved_count || 0);
      const capacity = rawCapacity > 0 ? Math.max(0, rawCapacity - reservedCount) : 0;
      const confirmed = activeSubs.length + nonMemberConfirmedCount;
      const requiresApproval = isApprovalRequired(selectedMeetup);
      const isForcedFull =
        session.status === "full" ||
        String(session.session_notes || "").includes("[FORCE_FULL]") ||
        selectedMeetup.status === "full";

      let targetStatus =
        requiresApproval || isForcedFull || (capacity > 0 && confirmed + 1 > capacity)
          ? "waitlist"
          : "confirmed";

      // 4. 寫入 session_participants（與主站一致）
      const nowIso = new Date().toISOString();
      const { error: partErr } = await supabase.from("session_participants").upsert(
        {
          session_id: session.id,
          user_id: user.id,
          people_count: 1,
          status: targetStatus,
          payment_method: isSubscribedMember ? "wallet" : "cash",
          note: finalNote || null,
          created_at: nowIso,
          updated_at: nowIso,
        },
        { onConflict: "session_id,user_id" }
      );
      if (partErr) throw partErr;

      // 5. 寫入後二次校驗（防止同毫秒搶最後名額超收）
      if (targetStatus === "confirmed" && capacity > 0 && !activeSubUserIds.has(String(user.id))) {
        const { data: postParts } = await supabase
          .from("session_participants")
          .select("id, user_id, status, people_count, created_at")
          .eq("session_id", session.id);

        if (postParts && postParts.length > 0) {
          const postAbsentIds = new Set(
            postParts.filter((p) => ["absent", "waitlist", "cancelled"].includes(p.status)).map((p) => String(p.user_id))
          );
          const postActiveSubUserIds = new Set(
            (subsCheck || [])
              .filter(
                (s) =>
                  s.organizer_member?.status === "active" &&
                  !postAbsentIds.has(String(s.organizer_member?.user_id))
              )
              .map((s) => String(s.organizer_member?.user_id))
              .filter(Boolean)
          );
          let runningConfirmed = postActiveSubUserIds.size;
          const confirmedRows = postParts
            .filter((p) => p.status === "confirmed" || p.status === "attended")
            .sort((a, b) => {
              const tCmp = String(a.created_at || "").localeCompare(String(b.created_at || ""));
              if (tCmp !== 0) return tCmp;
              return String(a.id || "").localeCompare(String(b.id || ""));
            });

          let shouldDowngrade = false;
          for (const row of confirmedRows) {
            const uId = String(row.user_id);
            const addCount = postActiveSubUserIds.has(uId)
              ? Math.max(0, (Number(row.people_count) || 1) - 1)
              : Number(row.people_count) || 1;
            if (uId === String(user.id)) {
              if (runningConfirmed + addCount > capacity) {
                shouldDowngrade = true;
              }
              break;
            }
            runningConfirmed += addCount;
          }

          if (shouldDowngrade) {
            await supabase
              .from("session_participants")
              .update({ status: "waitlist", updated_at: new Date().toISOString() })
              .eq("session_id", session.id)
              .eq("user_id", user.id);
            targetStatus = "waitlist";
          }
        }
      }

      // 6. 發送與行事曆相同的團主報名通知 API
      try {
        await fetch("/api/send-signup-notification", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pushTokens: normalizePushTokens(selectedMeetup.push_tokens),
            meetupId: selectedMeetup.id,
            meetupName: selectedMeetup.name || "聖誕命運卡挑戰賽",
            reservationDate: targetDate,
            nickname: trimmedName,
            skillLevel: effectiveSkillLevel,
          }),
        });
      } catch (notifyErr) {
        console.warn("send-signup-notification warning:", notifyErr);
      }

      // 7. 刷新即時名單並觸發慶祝效果
      setLastSignedName(trimmedName);
      setConfettiKey((k) => k + 1);
      setNickname("");
      setNote("");
      setHasChristmasDress(false);
      setJoinPassword("");
      await loadRosterForMeetup(selectedMeetup, targetDate);

      setFormFeedback({
        type: "success",
        text: requiresApproval
          ? `🎄 報名已送出！本場次採團主審核制，已將「${trimmedName}」排入候補名單，待審核通過即轉為正取！`
          : targetStatus === "waitlist"
          ? `⏳ 報名成功！目前正取已滿，已將「${trimmedName}」加入候補名單，右側名單已同步更新。`
          : `🎉 聖誕邀請接受成功！「${trimmedName}」已保留正取名額，12/19 球場見！`,
      });
    } catch (err) {
      console.error("Christmas signup error:", err);
      setFormFeedback({
        type: "error",
        text: err?.message || "報名送出失敗，請稍後再試。",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleContactOrganizer = () => {
    try {
      if (navigator?.clipboard?.writeText) {
        navigator.clipboard.writeText(ORGANIZER_LINE_ID).catch(() => {});
      }
    } catch (_) {}
  };

  const handleCopyInviteLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2400);
    } catch (_) {
      window.prompt("請複製以下邀請函網址分享給球友：", window.location.href);
    }
  };

  const googleCalendarUrl = (() => {
    const title = encodeURIComponent("🎄 聖誕命運卡挑戰賽｜匹克球限定趣味賽");
    const details = encodeURIComponent(
      "換個規則、換個挑戰！技巧限制卡 × 機會卡聖誕限定趣味球賽！\n人數：基本 24 人（額滿可排備取；12/16(三) 晚上 12:00 前總報名達 30 人加開 C 場地至 32 人）\n球場：A・B・D（共 3 面場地；達標加開 C 場地共 4 面）\n報名費：$500/人（聖誕主題裝扮現折 $50）\n人人有獎，歡樂挑戰！"
    );
    const location = encodeURIComponent(selectedMeetup?.location || "匹克球場 A・B・D（達 30 人加開 C 場）");
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=20261219T180000/20261219T220000&ctz=Asia/Taipei&details=${details}&location=${location}`;
  })();

  const capacityDisplay = selectedMeetup?.capacity ? Number(selectedMeetup.capacity) : 24;
  const confirmedCount = confirmedRoster.length;
  const waitlistCount = waitlistRoster.length;
  const totalSignupCount = confirmedCount + waitlistCount;
  const isCourtCOpened = capacityDisplay > 24 || confirmedCount > 24;
  const reachedCourtCThreshold = totalSignupCount >= COURT_C_THRESHOLD;
  const neededForCourtC = Math.max(0, COURT_C_THRESHOLD - totalSignupCount);
  const slotsLeft = Math.max(0, capacityDisplay - confirmedCount);
  const progressPct =
    capacityDisplay > 0 ? Math.min(100, Math.round((confirmedCount / capacityDisplay) * 100)) : 0;
  const isSessionClosed =
    selectedMeetup && ["closed", "ended", "cancelled"].includes(selectedMeetup.status);
  const isSessionFull =
    selectedMeetup &&
    (selectedMeetup.status === "full" ||
      String(selectedMeetup.session_notes || "").includes("[FORCE_FULL]") ||
      (capacityDisplay > 0 && confirmedCount >= capacityDisplay));

  const showSwitcher =
    dayMeetups.length > 1 &&
    !dayMeetups.some((m) => /聖誕|命運卡|christmas/i.test(String(m.name || "")));

  return (
    <div className="xmas-root">
      {/* 頂部聖誕燈串 */}
      <div className="xmas-lights-bar" aria-hidden="true">
        {FAIRY_BULBS.map((bulb) => (
          <span
            key={bulb.id}
            className={`xmas-bulb xmas-bulb-${bulb.color}`}
            style={{ animationDelay: bulb.delay }}
          />
        ))}
      </div>

      {/* 全螢幕輕量飄雪層 */}
      <div className="xmas-snow-layer" aria-hidden="true">
        {SNOWFLAKES.map((f) => (
          <span
            key={f.id}
            className="xmas-flake"
            style={{
              left: f.left,
              width: f.size,
              height: f.size,
              animationDuration: f.duration,
              animationDelay: f.delay,
              "--flake-drift": f.drift,
              "--flake-opacity": f.opacity,
            }}
          />
        ))}
      </div>

      {/* 拆封 / 報名成功 彩紙特效 */}
      {confettiKey > 0 && (
        <div key={confettiKey} className="xmas-confetti-layer" aria-hidden="true">
          {CONFETTI_PIECES.map((c) => (
            <span
              key={c.id}
              className="xmas-confetti-piece"
              style={{
                "--c-tx": c.tx,
                "--c-ty": c.ty,
                "--c-rot": c.rot,
                "--c-bg": c.color,
                "--c-w": c.w,
                "--c-h": c.h,
                "--c-r": c.r,
                "--c-dur": c.dur,
              }}
            />
          ))}
        </div>
      )}

      {/* ====================================================================
          階段一：立體開信封動畫
         ==================================================================== */}
      {stage !== "opened" && (
        <section className={`xmas-envelope-stage ${fadingOut ? "is-fading" : ""}`}>
          <div className="xmas-intro-kicker">✨ 2026.12.19 • PICKLEBALL INVITATION</div>
          <h1 className="xmas-intro-heading">您收到一封聖誕特別邀請函</h1>
          <p className="xmas-intro-sub">
            輕點金色火漆印章拆開信封，解鎖聖誕限定《命運卡挑戰賽》與即時報名名額！
          </p>

          <div
            className={`xmas-envelope-wrap ${stage === "opening" ? "is-opening" : ""}`}
            onClick={handleOpenEnvelope}
            role="button"
            tabIndex={0}
            aria-label="點擊拆開聖誕邀請函信封"
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleOpenEnvelope();
              }
            }}
          >
            <div className="xmas-envelope-glow" />
            <div className="xmas-env-back" />

            {/* 內層邀請卡（拆開時向上滑出） */}
            <div className="xmas-env-letter">
              <div className="xmas-letter-badge">🎄 CHRISTMAS SPECIAL</div>
              <div className="xmas-letter-title">聖誕命運卡挑戰賽</div>
              <div className="xmas-letter-meta">2026 / 12 / 19 (六) 18:00 - 22:00</div>
              <div className="xmas-letter-divider" />
              <div className="xmas-letter-desc">
                技巧限制卡 × 機會卡・歡樂挑戰人人有獎
                <br />
                聖誕裝扮現場再折 $50！
              </div>
            </div>

            {/* 信封正面折疊口袋 */}
            <div className="xmas-env-front">
              <div className="xmas-env-pocket-left" />
              <div className="xmas-env-pocket-right" />
              <div className="xmas-env-pocket-bottom" />
            </div>
            <div className="xmas-env-trim" />

            {/* 3D 翻蓋 */}
            <div className="xmas-env-flap">
              <div className="xmas-env-flap-shape" />
              <div className="xmas-env-flap-goldline" />
            </div>

            {/* 金色火漆封蠟印章 */}
            <div className="xmas-wax-seal">
              <span className="xmas-wax-seal-icon">🏓</span>
              <span className="xmas-wax-seal-text">拆封</span>
            </div>
          </div>

          <button
            type="button"
            className="xmas-open-btn"
            onClick={handleOpenEnvelope}
            disabled={stage === "opening"}
          >
            {stage === "opening" ? "✨ 正在開啟聖誕邀請函..." : "✉️ 點擊開啟邀請函"}
          </button>

          <button type="button" className="xmas-skip-link" onClick={handleSkipToContent}>
            略過動畫，直接查看報名 →
          </button>
        </section>
      )}

      {/* ====================================================================
          階段二：精緻網頁互動邀請函 + 即時名單與直接報名
         ==================================================================== */}
      {stage === "opened" && (
        <div className="xmas-content-shell">
          {/* 1. Hero 主視覺卡片 */}
          <header className="xmas-hero">
            <div className="xmas-hero-ribbon">🏓 匹克球 Pickleball • 聖誕限定特別企劃</div>
            <h1 className="xmas-hero-title">聖誕命運卡挑戰賽</h1>
            <p className="xmas-hero-subtitle">
              換個規則、換個挑戰！每場隨機抽出 <strong>技巧限制卡</strong> 或{" "}
              <strong>機會卡</strong>，聖誕限定的趣味球賽，等你來挑戰！
            </p>

            {/* 活動倒數計時 */}
            {countdown && !countdown.ended && (
              <div className="xmas-countdown-row" aria-label="距離活動開打倒數">
                <div className="xmas-cd-box">
                  <span className="xmas-cd-num">{countdown.days}</span>
                  <span className="xmas-cd-unit">天</span>
                </div>
                <div className="xmas-cd-box">
                  <span className="xmas-cd-num">{String(countdown.hours).padStart(2, "0")}</span>
                  <span className="xmas-cd-unit">時</span>
                </div>
                <div className="xmas-cd-box">
                  <span className="xmas-cd-num">{String(countdown.mins).padStart(2, "0")}</span>
                  <span className="xmas-cd-unit">分</span>
                </div>
                <div className="xmas-cd-box">
                  <span className="xmas-cd-num">{String(countdown.secs).padStart(2, "0")}</span>
                  <span className="xmas-cd-unit">秒</span>
                </div>
              </div>
            )}

            <div className="xmas-hero-actions">
              <button type="button" className="xmas-cta-primary" onClick={scrollToBooking}>
                🎅 立即報名卡位
              </button>
              <button
                type="button"
                className="xmas-cta-secondary"
                onClick={() => setShowPosterModal(true)}
              >
                🖼️ 查看活動海報
              </button>
              <a
                href={ORGANIZER_LINE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="xmas-cta-line"
                onClick={handleContactOrganizer}
              >
                💬 聯繫主辦人
              </a>
            </div>
          </header>

          {/* 2. 核心活動資訊 Bento Grid */}
          <section className="xmas-info-grid" aria-label="活動基本資訊">
            <div className="xmas-info-item">
              <span className="xmas-info-icon">📅</span>
              <div className="xmas-info-label">活動日期</div>
              <div className="xmas-info-value">2026/12/19</div>
              <div className="xmas-info-sub">星期六</div>
            </div>
            <div className="xmas-info-item">
              <span className="xmas-info-icon">⏰</span>
              <div className="xmas-info-label">活動時間</div>
              <div className="xmas-info-value">18:00 - 22:00</div>
              <div className="xmas-info-sub">暢打 4 小時</div>
            </div>
            <div className="xmas-info-item">
              <span className="xmas-info-icon">👥</span>
              <div className="xmas-info-label">參加人數</div>
              <div className="xmas-info-value">{isCourtCOpened ? `${capacityDisplay} 人` : "24 人"}</div>
              <div className="xmas-info-sub">
                {loadingData
                  ? "載入中..."
                  : isCourtCOpened
                  ? `目前正取 ${confirmedCount} 人`
                  : "達 30 人加開至 32 人"}
              </div>
            </div>
            <div className="xmas-info-item">
              <span className="xmas-info-icon">🏟️</span>
              <div className="xmas-info-label">使用球場</div>
              <div className="xmas-info-value">{isCourtCOpened ? "A・B・C・D" : "A・B・D"}</div>
              <div className="xmas-info-sub">
                {isCourtCOpened ? "🎉 已加開 C 場（4 面）" : "12/16(三) 達 30 人加開 C 場"}
              </div>
            </div>
            <div className="xmas-info-item">
              <span className="xmas-info-icon">💰</span>
              <div className="xmas-info-label">報名費用</div>
              <div className="xmas-info-value">$500 / 人</div>
              <div className="xmas-info-sub">聖誕裝扮現折 $50</div>
            </div>
          </section>

          {/* 3. 命運卡 3D 翻牌互動區 */}
          <section aria-label="命運卡雙重機制介紹">
            <div className="xmas-section-head">
              <h2 className="xmas-section-title">🃏 聖誕命運卡・點擊翻牌搶先看</h2>
            </div>

            <div className="xmas-cards-grid">
              {/* 技巧限制卡 */}
              <div
                className={`xmas-flip-card xmas-flip-red ${flippedCards.skill ? "is-flipped" : ""}`}
                onClick={() =>
                  setFlippedCards((prev) => ({ ...prev, skill: !prev.skill }))
                }
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setFlippedCards((prev) => ({ ...prev, skill: !prev.skill }));
                  }
                }}
              >
                <div className="xmas-flip-inner">
                  <div className="xmas-flip-face xmas-flip-front">
                    <div className="xmas-card-top">
                      <span className="xmas-card-pill">SKILL CHALLENGE</span>
                      <span className="xmas-card-emoji">🔥</span>
                    </div>
                    <div>
                      <div className="xmas-card-name">技巧限制卡</div>
                      <div className="xmas-card-desc">
                        8 種特殊挑戰，考驗你的臨場應變力與手感默契！
                      </div>
                    </div>
                    <div className="xmas-card-flip-cue">↻ 點擊翻牌查看機制</div>
                  </div>
                  <div className="xmas-flip-face xmas-flip-back">
                    <div className="xmas-card-top">
                      <span className="xmas-card-pill">8 種特殊限制</span>
                      <span className="xmas-card-emoji">🏓</span>
                    </div>
                    <div className="xmas-card-desc">
                      開賽前現場抽出！可能限制特定擊球方式、站位策略或趣味條件——讓高手也有意想不到的挑戰，人人都有機會上演逆轉勝！
                    </div>
                    <div className="xmas-card-flip-cue">↺ 點擊翻回正面</div>
                  </div>
                </div>
              </div>

              {/* 機會卡 */}
              <div
                className={`xmas-flip-card xmas-flip-green ${
                  flippedCards.chance ? "is-flipped" : ""
                }`}
                onClick={() =>
                  setFlippedCards((prev) => ({ ...prev, chance: !prev.chance }))
                }
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setFlippedCards((prev) => ({ ...prev, chance: !prev.chance }));
                  }
                }}
              >
                <div className="xmas-flip-inner">
                  <div className="xmas-flip-face xmas-flip-front">
                    <div className="xmas-card-top">
                      <span className="xmas-card-pill">LUCKY CHANCE</span>
                      <span className="xmas-card-emoji">🍀</span>
                    </div>
                    <div>
                      <div className="xmas-card-name">機會卡</div>
                      <div className="xmas-card-desc">
                        6 種驚喜效果，讓每一場戰局充滿翻盤變數！
                      </div>
                    </div>
                    <div className="xmas-card-flip-cue">↻ 點擊翻牌查看機制</div>
                  </div>
                  <div className="xmas-flip-face xmas-flip-back">
                    <div className="xmas-card-top">
                      <span className="xmas-card-pill">6 種驚喜彩蛋</span>
                      <span className="xmas-card-emoji">🎁</span>
                    </div>
                    <div className="xmas-card-desc">
                      關鍵時刻啟動聖誕驚喜 Buff！分數加倍或神祕增益效果，讓每一場都笑聲不斷、變數滿滿，絕對是最歡樂的聖誕匹克球之夜！
                    </div>
                    <div className="xmas-card-flip-cue">↺ 點擊翻回正面</div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 4. 賽制說明 & 活動獎勵 */}
          <section className="xmas-details-grid" aria-label="賽制說明與活動獎勵">
            <div className="xmas-parchment-card">
              <h2 className="xmas-parchment-head">🎅 賽制說明</h2>
              <ul className="xmas-rules-list">
                <li>
                  <span className="xmas-rule-dot">✅</span>
                  <div>
                    <strong>分組輪搭</strong>｜依報名人數分組（每組 6～8 人；基本 24 人，12/16(三) 晚上 12:00 前總報名達 30 人將加開 C 場至 32 人），組內全員輪流搭檔一次
                  </div>
                </li>
                <li>
                  <span className="xmas-rule-dot">✅</span>
                  <div>
                    <strong>計分方式</strong>｜<span className="xmas-rule-tag">15 分鐘</span>
                    ・落地得分
                  </div>
                </li>
                <li>
                  <span className="xmas-rule-dot">✅</span>
                  <div>
                    <strong>賽程安排</strong>｜各組完成所有輪次，打好打滿
                  </div>
                </li>
                <li>
                  <span className="xmas-rule-dot">✅</span>
                  <div>
                    <strong>命運卡機制</strong>｜每場抽取技巧限制卡或機會卡，增添挑戰與樂趣
                  </div>
                </li>
                <li>
                  <span className="xmas-rule-dot">🎯</span>
                  <div>
                    <strong>復賽資格</strong>｜<span className="xmas-rule-tag">每組前 2 名</span>
                    進入復賽爭奪總冠軍
                  </div>
                </li>
              </ul>
            </div>

            <div className="xmas-parchment-card">
              <h2 className="xmas-parchment-head">🏆 活動獎勵（人人有獎）</h2>
              <div className="xmas-prize-list">
                <div className="xmas-prize-row is-champion">
                  <span className="xmas-prize-rank">🥇 總冠軍</span>
                  <span className="xmas-prize-amount">獎金 $500 / 人</span>
                </div>
                <div className="xmas-prize-row">
                  <span className="xmas-prize-rank">🥈 總亞軍</span>
                  <span className="xmas-prize-amount">獎金 $300 / 人</span>
                </div>
                <div className="xmas-prize-row">
                  <span className="xmas-prize-rank">🥉 總季軍</span>
                  <span className="xmas-prize-amount">獎金 $200 / 人</span>
                </div>
                <div className="xmas-prize-row">
                  <span className="xmas-prize-rank">⭐ 晉級復賽未進前三</span>
                  <span className="xmas-prize-amount">獎金 $150 / 人</span>
                </div>
                <div className="xmas-prize-row">
                  <span className="xmas-prize-rank">🎁 其餘參加者</span>
                  <span className="xmas-prize-amount">每人 $100</span>
                </div>
              </div>
            </div>
          </section>

          {/* 5. 聖誕裝扮優惠橫幅 */}
          <section className="xmas-discount-banner" aria-label="聖誕裝扮優惠">
            <div className="xmas-discount-left">
              <span className="xmas-discount-icon">🎄</span>
              <div>
                <div className="xmas-discount-title">聖誕裝扮・報名費優惠！</div>
                <div className="xmas-discount-sub">
                  當天以聖誕主題裝扮（聖誕帽、麋鹿髮箍、聖誕服飾等）出席，現場立即享優惠！
                </div>
              </div>
            </div>
            <div className="xmas-discount-badge">現折 $50！</div>
          </section>

          {/* 6. 即時報名名單 + 直接報名表單（同步行事曆 API） */}
          <section
            ref={bookingSectionRef}
            id="xmas-booking"
            className="xmas-booking-section"
            aria-label="當日報名名單與線上報名"
          >
            {/* 左側：當日即時報名人員 */}
            <div className="xmas-glass-panel">
              <div className="xmas-panel-head">
                <h2 className="xmas-panel-title">📋 當日報名名單</h2>
                <button
                  type="button"
                  className="xmas-refresh-btn"
                  disabled={loadingData || rosterLoading}
                  onClick={() => loadDayEvents(targetDate, preferredMeetupId)}
                >
                  {loadingData || rosterLoading ? "更新中..." : "🔄 重新整理"}
                </button>
              </div>

              {/* 若當天有多場活動且未以「聖誕」命名，提供快速切換 */}
              {showSwitcher && (
                <div className="xmas-meetup-switcher">
                  {dayMeetups.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`xmas-switcher-chip ${
                        selectedMeetup?.id === m.id ? "is-active" : ""
                      }`}
                      onClick={() => handleSelectMeetup(m)}
                    >
                      {m.name} ({String(m.start_time || "").slice(0, 5)})
                    </button>
                  ))}
                </div>
              )}

              {loadError && <div className="xmas-alert xmas-alert-error">{loadError}</div>}

              {!loadingData && !selectedMeetup && !loadError ? (
                <div className="xmas-empty-roster">
                  <div style={{ fontSize: "26px", marginBottom: "8px" }}>📅</div>
                  目前行事曆尚未建立 <strong>{targetDate}</strong> 的開放場次。
                  <br />
                  團主開團後，這裡就會自動顯示即時報名名單並開放報名！
                </div>
              ) : (
                <>
                  {/* 名額進度條 */}
                  <div className="xmas-progress-box">
                    <div className="xmas-progress-stats">
                      <div className="xmas-count-main">
                        正取 <span>{confirmedCount}</span> / {capacityDisplay} 人
                      </div>
                      <span
                        className={`xmas-status-pill ${
                          isSessionClosed
                            ? "xmas-status-closed"
                            : isSessionFull
                            ? "xmas-status-full"
                            : "xmas-status-open"
                        }`}
                      >
                        {isSessionClosed
                          ? "已截止"
                          : isSessionFull
                          ? `已額滿（候補 ${waitlistRoster.length} 人）`
                          : `尚餘 ${slotsLeft} 名額`}
                      </span>
                    </div>
                    <div className="xmas-progress-track">
                      <div
                        className="xmas-progress-fill"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <div
                      className={`xmas-court-milestone ${
                        isCourtCOpened || (!isPastCourtCDeadline && reachedCourtCThreshold)
                          ? "is-unlocked"
                          : ""
                      }`}
                    >
                      {isCourtCOpened
                        ? `🎉 已正式加開 C 場地（A・B・C・D 共 4 面場・上限 ${capacityDisplay} 人）！`
                        : isPastCourtCDeadline
                        ? "🏟️ 本場次維持 A・B・D（3 面場・正取 24 人），額滿仍可排備取，有空缺將依序遞補！"
                        : reachedCourtCThreshold
                        ? `🎉 總報名已達 ${totalSignupCount} 人（達 30 人加場門檻）！準備加開第四面 C 場地，將依備取順序通知轉為正取！`
                        : confirmedCount >= capacityDisplay
                        ? `🔥 正取 24 人已滿，歡迎排備取！目前共 ${totalSignupCount} 人，12/16（三）24:00 前再差 ${neededForCourtC} 人即加開第四面 C 場地（上限 32 人）！`
                        : "🏟️ 基本 24 人（A・B・D 三面場）｜額滿可排備取，12/16（三）晚上 12:00 前總人數達 30 人將加開 C 場地（上限 32 人）"}
                    </div>
                  </div>

                  {/* 正取名單 */}
                  <div className="xmas-roster-group-title">
                    🎄 正取球友（{confirmedRoster.length} 人）
                  </div>

                  {loadingData || rosterLoading ? (
                    <div className="xmas-empty-roster">正在讀取最新報名名單...</div>
                  ) : confirmedRoster.length === 0 ? (
                    <div className="xmas-empty-roster">
                      目前還沒有人報名，快來搶頭香成為第 1 位挑戰者吧！🎅
                    </div>
                  ) : (
                    <div className="xmas-roster-grid">
                      {confirmedRoster.map((player, idx) => (
                        <div
                          key={player.id || idx}
                          className={`xmas-player-chip ${
                            lastSignedName && player.name === lastSignedName ? "is-new" : ""
                          }`}
                        >
                          <span className="xmas-player-num">{idx + 1}</span>
                          <div className="xmas-player-info">
                            <div className="xmas-player-name">{player.name}</div>
                            {player.note && (
                              <div className="xmas-player-note">{player.note}</div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* 候補名單 */}
                  {waitlistRoster.length > 0 && (
                    <div style={{ marginTop: "16px" }}>
                      <div className="xmas-roster-group-title" style={{ color: "#fcd34d" }}>
                        ⏳ 候補名單（{waitlistRoster.length} 人）
                      </div>
                      <div className="xmas-roster-grid">
                        {waitlistRoster.map((player, idx) => (
                          <div
                            key={player.id || idx}
                            className={`xmas-player-chip is-waitlist ${
                              lastSignedName && player.name === lastSignedName ? "is-new" : ""
                            }`}
                          >
                            <span className="xmas-player-num">備{idx + 1}</span>
                            <div className="xmas-player-info">
                              <div className="xmas-player-name">{player.name}</div>
                              {player.note && (
                                <div className="xmas-player-note">{player.note}</div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* 右側：直接報名表單 */}
            <div className="xmas-glass-panel">
              <div className="xmas-panel-head">
                <h2 className="xmas-panel-title">✍️ 立即線上報名</h2>
              </div>

              <form className="xmas-form" onSubmit={handleSubmitSignup}>
                <div className="xmas-field">
                  <label htmlFor="xmas-nickname">
                    名稱（暱稱）<span className="xmas-field-req">*</span>
                  </label>
                  <input
                    id="xmas-nickname"
                    className="xmas-input"
                    type="text"
                    placeholder="請輸入您的名稱，例如：小明"
                    autoComplete="name"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    disabled={submitting || !selectedMeetup || isSessionClosed}
                    required
                  />
                </div>

                <div className="xmas-field">
                  <label htmlFor="xmas-phone">
                    手機號碼<span className="xmas-field-req">*</span>
                  </label>
                  <input
                    id="xmas-phone"
                    className="xmas-input"
                    type="tel"
                    inputMode="numeric"
                    placeholder="0912345678"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    disabled={submitting || !selectedMeetup || isSessionClosed}
                    required
                  />
                  <div className="xmas-field-hint">
                    與行事曆預約系統同步，電話僅供報名識別或取消預約使用。
                  </div>
                </div>

                <label className="xmas-dress-check">
                  <input
                    type="checkbox"
                    checked={hasChristmasDress}
                    onChange={(e) => setHasChristmasDress(e.target.checked)}
                    disabled={submitting || !selectedMeetup || isSessionClosed}
                  />
                  <span>🎅 當天預計聖誕主題裝扮出席（現場報名費折抵 $50）</span>
                </label>

                {selectedMeetup?.join_password && (
                  <div className="xmas-field">
                    <label htmlFor="xmas-password">
                      🔒 報名通關密碼<span className="xmas-field-req">*</span>
                    </label>
                    <input
                      id="xmas-password"
                      className="xmas-input"
                      type="text"
                      placeholder="請輸入團主提供的通關密碼"
                      value={joinPassword}
                      onChange={(e) => setJoinPassword(e.target.value)}
                      disabled={submitting || isSessionClosed}
                      required
                    />
                  </div>
                )}

                <div className="xmas-field">
                  <label htmlFor="xmas-note">備註（選填）</label>
                  <input
                    id="xmas-note"
                    className="xmas-input"
                    type="text"
                    placeholder="有想先告知團主的事可以寫在這裡"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    disabled={submitting || !selectedMeetup || isSessionClosed}
                  />
                </div>

                {formFeedback && (
                  <div className={`xmas-alert xmas-alert-${formFeedback.type}`}>
                    {formFeedback.text}
                  </div>
                )}

                <button
                  type="submit"
                  className="xmas-submit-btn"
                  disabled={submitting || !selectedMeetup || isSessionClosed}
                >
                  {submitting
                    ? "⏳ 正在送出報名..."
                    : isSessionClosed
                    ? "本場次已截止報名"
                    : !selectedMeetup
                    ? "等待開團中"
                    : isSessionFull
                    ? "🎄 確認加入候補名單"
                    : "🎄 確認報名聖誕挑戰賽"}
                </button>
              </form>
            </div>
          </section>

          {/* 7. 分享與實用小工具列 */}
          <footer className="xmas-footer-tools">
            <a
              href={ORGANIZER_LINE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="xmas-tool-pill xmas-tool-pill-line"
              onClick={handleContactOrganizer}
            >
              💬 聯繫主辦人
            </a>
            <button type="button" className="xmas-tool-pill" onClick={handleCopyInviteLink}>
              {copiedLink ? "✅ 已複製邀請函連結！" : "📤 分享邀請函給球友"}
            </button>
            <a
              href={googleCalendarUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="xmas-tool-pill"
            >
              📅 加入 Google 行事曆
            </a>
            <button type="button" className="xmas-tool-pill" onClick={handleReplayEnvelope}>
              ✉️ 重播開信封動畫
            </button>
            <a href="/" className="xmas-tool-pill">
              🏓 回到預約首頁
            </a>
          </footer>

          <div className="xmas-footnote">
            基本 24 人（A・B・D 三面場），額滿可排備取；12/16（三）晚上 12:00 前總報名達 30 人將加開 C 場地至 32 人・歡樂挑戰・人人有獎！
            <br />
            匹克球同樂會 © 2026 Merry Christmas
          </div>
        </div>
      )}

      {/* 海報原圖預覽燈箱 */}
      {showPosterModal && (
        <div
          className="xmas-lightbox"
          onClick={() => setShowPosterModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label="活動海報原圖"
        >
          <img
            src="/images/christmas-2026-poster.jpg"
            alt="聖誕命運卡挑戰賽活動海報"
            className="xmas-lightbox-img"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            type="button"
            className="xmas-lightbox-close"
            onClick={() => setShowPosterModal(false)}
          >
            ✕ 關閉預覽
          </button>
        </div>
      )}
    </div>
  );
}
