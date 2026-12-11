const SUPABASE_URL = "https://jynbpziqitriicruwqlz.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_l92pwfLLpWoFtNVv_QF39g_xzZOwqpZ";

function getSupabaseClient() {
  if (typeof window !== "undefined" && window.supabaseClient) {
    return window.supabaseClient;
  }
  if (typeof window !== "undefined" && window.supabase?.createClient) {
    window.supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    return window.supabaseClient;
  }
  if (typeof supabase !== "undefined" && supabase.createClient) {
    return supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return null;
}

const client = new Proxy({}, {
  get(target, prop) {
    const actualClient = getSupabaseClient();
    if (!actualClient) {
      if (prop === "auth") {
        const waitForClient = () =>
          new Promise((resolve) => {
            let tries = 0;
            const timer = setInterval(() => {
              tries++;
              const c = getSupabaseClient();
              if (c || tries > 60) {
                clearInterval(timer);
                resolve(c);
              }
            }, 50);
          });
        return {
          getSession: async () => {
            const c = getSupabaseClient() || (await waitForClient());
            return c ? c.auth.getSession() : { data: { session: null } };
          },
          onAuthStateChange: (cb) => {
            // 当 client 就绪后自动補訂閱
            const poll = setInterval(() => {
              const c = getSupabaseClient();
              if (c) {
                clearInterval(poll);
                c.auth.onAuthStateChange(cb);
              }
            }, 50);
            return { data: { subscription: { unsubscribe: () => clearInterval(poll) } } };
          },
          setSession: async (s) => {
            const c = getSupabaseClient() || (await waitForClient());
            return c ? c.auth.setSession(s) : { data: { session: null }, error: null };
          },
          signInWithPassword: (p) => {
            const c = getSupabaseClient();
            return c ? c.auth.signInWithPassword(p) : Promise.resolve({ data: {}, error: new Error("Client initializing") });
          },
          signUp: (p) => {
            const c = getSupabaseClient();
            return c ? c.auth.signUp(p) : Promise.resolve({ data: {}, error: new Error("Client initializing") });
          },
          signOut: () => {
            const c = getSupabaseClient();
            return c ? c.auth.signOut() : Promise.resolve({ error: null });
          }
        };
      }
      return (...args) => Promise.resolve({ data: null, error: new Error("Supabase client initializing") });
    }
    const val = actualClient[prop];
    return typeof val === "function" ? val.bind(actualClient) : val;
  }
});

let countdownInterval = null;
let exclusions = [];

function parseAutoCancel(m, dateStr) {
  if (!m) return null;
  const mt = String(m.gear || "").match(/AUTO_CANCEL:(\d+(?:\.\d+)?):(\d+)/);
  const hours = mt ? Number(mt[1]) : Number(m.auto_cancel_hours || 0);
  const minPlayers = mt ? Math.floor(Number(mt[2])) : Math.floor(Number(m.auto_cancel_min || 0));
  if (!(hours > 0 && minPlayers > 0)) return null;

  let deadlineDate = null;
  let deadlineTimeText = `開打前 ${hours} 小時`;
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) && m.start_time) {
    const [yr, mo, dy] = dateStr.split("-").map(Number);
    const [h, min] = String(m.start_time).slice(0, 5).split(":").map(Number);
    const gameStart = new Date(yr, (mo || 1) - 1, dy || 1, h || 0, min || 0, 0, 0);
    deadlineDate = new Date(gameStart.getTime() - hours * 60 * 60 * 1000);
    const dH = String(deadlineDate.getHours()).padStart(2, "0");
    const dM = String(deadlineDate.getMinutes()).padStart(2, "0");
    const sameDay =
      deadlineDate.getFullYear() === gameStart.getFullYear() &&
      deadlineDate.getMonth() === gameStart.getMonth() &&
      deadlineDate.getDate() === gameStart.getDate();
    deadlineTimeText = sameDay
      ? `${dH}:${dM}`
      : `${deadlineDate.getMonth() + 1}/${deadlineDate.getDate()} ${dH}:${dM}`;
  }

  return { hours, minPlayers, deadlineDate, deadlineTimeText };
}

function formatCountdownRemaining(ms) {
  if (ms <= 0) return "0秒";
  const totalSec = Math.ceil(ms / 1000);
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (d > 0) return `${d}天 ${h}小時${m}分`;
  if (h > 0) return `${h}小時 ${String(m).padStart(2, "0")}分${String(s).padStart(2, "0")}秒`;
  return `${m}分 ${String(s).padStart(2, "0")}秒`;
}

function getBookingWindow(m, dateStr) {
  if (!m || !dateStr) return { openDateTime: null, closeDateTime: null, autoCancel: null };
  const [yr, mo, dy] = dateStr.split("-").map(Number);
  const [h, min] = (m.start_time || "00:00").split(":");
  const gameStart = new Date(yr, mo - 1, dy, Number(h), Number(min), 0, 0);
  
  let openDateTime = null;
  if (m.booking_open_days_before !== null && m.booking_open_days_before !== undefined && Number(m.booking_open_days_before) > 0) {
    openDateTime = new Date(gameStart.getTime() - Number(m.booking_open_days_before) * 60 * 60 * 1000);
  }
  
  let closeDateTime = null;
  if (m.booking_close_days_before !== null && m.booking_close_days_before !== undefined && Number(m.booking_close_days_before) > 0) {
    closeDateTime = new Date(gameStart.getTime() - Number(m.booking_close_days_before) * 60 * 60 * 1000);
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
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  const h = String(dt.getHours()).padStart(2, '0');
  const min = String(dt.getMinutes()).padStart(2, '0');
  return `${m}/${d} ${h}:${min}`;
}

function startCountdownTicker() {
  if (countdownInterval) clearInterval(countdownInterval);
  countdownInterval = setInterval(() => {
    const now = new Date().getTime();
    let activeCountdowns = 0;
    
    document.querySelectorAll(".meetup-card[data-open-time]").forEach((card) => {
      const openTimeMs = Number(card.dataset.openTime);
      const btn = card.querySelector(".signup-btn");
      if (!btn) return;
      
      const delta = openTimeMs - now;
      if (delta > 0) {
        activeCountdowns++;
        if (delta <= 60000) {
          const seconds = Math.ceil(delta / 1000);
          btn.disabled = true;
          btn.textContent = `即將開放 (${seconds}秒)`;
        }
      } else {
        card.removeAttribute("data-open-time");
        const isFull = card.dataset.isFull === "true";
        btn.disabled = false;
        btn.textContent = isFull ? "候補" : "報名";
        if (isFull) {
          btn.style.background = "#fef3c7";
          btn.style.border = "1px solid #fde68a";
          btn.style.color = "#d97706";
          btn.style.boxShadow = "none";
        } else {
          btn.style.background = "";
          btn.style.border = "";
          btn.style.color = "";
          btn.style.boxShadow = "";
        }
        
        const badge = card.querySelector(".meetup-top > .badge");
        if (badge && badge.textContent.includes("尚未開放")) {
          const cap = Number(card.dataset.capacity || 0);
          const left = Number(card.dataset.slotsLeft || 0);
          badge.textContent = isFull ? "可備取" : cap > 0 ? `剩 ${left}` : "可報名";
          badge.className = `badge ${isFull ? "full" : ""}`;
        }
      }
    });

    document.querySelectorAll(".meetup-card[data-ac-deadline]").forEach((card) => {
      const deadlineMs = Number(card.dataset.acDeadline);
      const minPlayers = Number(card.dataset.acMin || 0);
      const confirmed = Number(card.dataset.confirmedCount || 0);
      const deadlineLabel = card.dataset.acDeadlineLabel || "";
      const bannerEl = card.querySelector(".auto-cancel-banner");
      const tagEl = card.querySelector(".auto-cancel-tag");
      const statusBadgeEl = card.querySelector(".meetup-top > .badge");
      const signupBtn = card.querySelector(".signup-btn");
      const quickBtn = card.querySelector(".quick-signup-btn");

      const delta = deadlineMs - now;
      if (delta > 0) {
        activeCountdowns++;
        const remStr = formatCountdownRemaining(delta);
        if (bannerEl) {
          if (confirmed >= minPlayers) {
            bannerEl.innerHTML = `🎉 <strong>已達 ${minPlayers} 人成團門檻</strong>（目前 ${confirmed} 人，確定開打！）｜報名倒數 <strong>${remStr}</strong>（${escapeHtml(deadlineLabel)} 截止）`;
          } else {
            const lack = Math.max(0, minPlayers - confirmed);
            bannerEl.innerHTML = `⏳ <strong>成團倒數 ${remStr}</strong>（${escapeHtml(deadlineLabel)} 截止）｜目標滿 <strong>${minPlayers} 人</strong>成團，目前 ${confirmed}/${minPlayers} 人（還差 ${lack} 人！）`;
          }
        }
      } else {
        card.removeAttribute("data-ac-deadline");
        const isFormed = confirmed >= minPlayers;
        if (signupBtn) {
          signupBtn.disabled = true;
          signupBtn.textContent = isFormed ? "已截止（已成團）" : "未成團（已截止）";
          signupBtn.style.background = "";
          signupBtn.style.border = "";
          signupBtn.style.color = "";
          signupBtn.style.boxShadow = "";
        }
        if (quickBtn) {
          quickBtn.disabled = true;
        }
        if (statusBadgeEl) {
          statusBadgeEl.textContent = isFormed ? "✅ 已成團" : "❌ 未成團";
          statusBadgeEl.className = "badge";
          statusBadgeEl.style.background = isFormed ? "#ecfdf5" : "#fef2f2";
          statusBadgeEl.style.color = isFormed ? "#059669" : "#dc2626";
          statusBadgeEl.style.border = isFormed ? "1px solid #a7f3d0" : "1px solid #fecaca";
        }
        if (tagEl) {
          tagEl.textContent = isFormed ? `✅ 已達 ${minPlayers} 人成團` : `❌ 未滿 ${minPlayers} 人流團`;
          tagEl.style.background = isFormed ? "#ecfdf5" : "#fef2f2";
          tagEl.style.color = isFormed ? "#059669" : "#dc2626";
          tagEl.style.border = isFormed ? "1px solid #a7f3d0" : "1px solid #fecaca";
        }
        if (bannerEl) {
          if (isFormed) {
            bannerEl.style.background = "#ecfdf5";
            bannerEl.style.border = "1px solid #a7f3d0";
            bannerEl.style.color = "#065f46";
            bannerEl.innerHTML = `🎉 <strong>報名已於 ${escapeHtml(deadlineLabel)} 截止</strong>｜已達 ${minPlayers} 人成團門檻（共 ${confirmed} 人），本場確定開打！`;
          } else {
            bannerEl.style.background = "#fef2f2";
            bannerEl.style.border = "1px solid #fecaca";
            bannerEl.style.color = "#991b1b";
            bannerEl.innerHTML = `🛑 <strong>報名已於 ${escapeHtml(deadlineLabel)} 截止</strong>｜未達 ${minPlayers} 人成團門檻（共 ${confirmed} 人），本場未成團取消`;
          }
        }
      }
    });
    
    if (activeCountdowns === 0) {
      clearInterval(countdownInterval);
      countdownInterval = null;
    }
  }, 1000);
}

function isCancelBlocked(meetup, selectedDate) {
  if (!meetup || !selectedDate) return { blocked: false, reason: "" };
  
  const [yr, mo, dy] = selectedDate.split("-").map(Number);
  const [h, min] = (meetup.start_time || "00:00").split(":");
  const gameStart = new Date(yr, mo - 1, dy, Number(h), Number(min), 0, 0);
  const now = new Date();
  
  if (now >= gameStart) {
    return { blocked: true, reason: "活動已開始，不可線上取消。" };
  }
  
  if (meetup.cancel_deadline_hours !== null && meetup.cancel_deadline_hours !== undefined && Number(meetup.cancel_deadline_hours) > 0) {
    const deadline = new Date(gameStart.getTime() - Number(meetup.cancel_deadline_hours) * 60 * 60 * 1000);
    if (now > deadline) {
      return { 
        blocked: true, 
        reason: `此場次限制於開始前 ${meetup.cancel_deadline_hours} 小時內不可線上取消預約，請聯絡團長。` 
      };
    }
  }

  const ac = parseAutoCancel(meetup, selectedDate);
  if (ac?.deadlineDate && now > ac.deadlineDate) {
    return {
      blocked: true,
      reason: `此場次已過成團統計截止時間（${ac.deadlineTimeText}），無法線上取消，如需臨時請假請直接聯絡主辦人。`
    };
  }
  
  return { blocked: false, reason: "" };
}



const fallbackAnnouncements = [
  { title: "歡迎使用線上預約", content: "最新公告會由發起人更新，請留意此頁資訊。", author_name: "系統" }
];
let announcements = [...fallbackAnnouncements];

const knowledgeItems = [
  { title: "發球：下手發球與落點", desc: "多數規則要求下手發球，球要落在對角發球區內。新手先追求穩定進場，再追求速度與旋轉。", image: { src: "https://i.postimg.cc/0NdMqvTG/s4.jpg", alt: "球場上的球示意" }, tags: [{ k: "重點", v: "下手、對角" }, { k: "新手", v: "先穩再快" }, { k: "練習", v: "固定落點" }] },
  { title: "禁區（廚房）：不能截擊", desc: "網前禁區內不能截擊（球未落地就打）。掌握禁區線附近的腳步與控球，能提升對戰穩定度。", image: { src: "https://i.postimg.cc/43b7TGDW/s5.png", alt: "球拍與球示意" }, tags: [{ k: "規則", v: "禁區不截擊" }, { k: "技巧", v: "腳步控制" }, { k: "策略", v: "打短球" }] },
  { title: "基本：站位與輪轉", desc: "先把站位與輪轉建立起來，比追求大力更容易快速進步；也更適合團體輪轉上場。", image: { src: "https://i.postimg.cc/5tqYMJhq/s6.jpg", alt: "球場上活動示意" }, tags: [{ k: "觀念", v: "先站位" }, { k: "團體", v: "輪轉順暢" }, { k: "新手", v: "更好上手" }] },
  { title: "得分規則：多數採 11 分制、需領先 2 分", desc: "常見賽制為 11 分（或 15/21 分），且需要領先 2 分才算勝。很多休閒玩法採「只有發球方能得分」。", image: { src: "https://i.postimg.cc/q7XhdrPw/s7.png", alt: "計分與比賽示意" }, tags: [{ k: "常見", v: "11 分制" }, { k: "規則", v: "領先 2 分" }, { k: "玩法", v: "發球方得分" }] },
  { title: "雙落地制：發球後前兩拍必須落地", desc: "發球後，接發球方必須讓球落地再回擊；接著發球方也必須讓回球落地再打。完成這兩次落地後，雙方才可以選擇截擊。", image: { src: "https://i.postimg.cc/yNXgzKMn/s8.png", alt: "對打示意" }, tags: [{ k: "關鍵", v: "前兩拍要落地" }, { k: "之後", v: "才可截擊" }, { k: "目的", v: "回合更公平" }] }
];

const weekdays = ["日", "一", "二", "三", "四", "五", "六"];
const weekdaysFull = ["週日", "週一", "週二", "週三", "週四", "週五", "週六"];
const taiwanCities = [
  "台北市", "新北市", "桃園市", "台中市", "台南市", "高雄市",
  "基隆市", "新竹市", "嘉義市", "新竹縣", "苗栗縣", "彰化縣",
  "南投縣", "雲林縣", "嘉義縣", "屏東縣", "宜蘭縣", "花蓮縣",
  "台東縣", "澎湖縣", "金門縣", "連江縣"
];
let selectedCity = "all";
const skillLabels = {
  first_time: "需教學 <2.0",
  "2.0": "需教學 <2.0",
  beginner: "初階 2.0",
  "2.5": "初階 2.0",
  normal: "中階 2.5",
  "2.75": "中階 2.5",
  "3.0": "中階 2.5",
  intermediate: "中階+ 2.75",
  advanced: "進階 3.0",
  "3.5": "進階 3.0",
  pro: "競技 3.5+",
  "4.0": "競技 3.5+"
};
function skillLabel(value, isBeginner) {
  return skillLabels[value] || (isBeginner ? "初階 2.0" : "中階 2.5");
}
function isBeginnerSkill(value) {
  return value === "first_time" || value === "beginner" || value === "2.0" || value === "2.5";
}
function mapSkillToSelect(level) {
  if (!level) return "beginner";
  const s = String(level).trim().toLowerCase();
  if (s === "first_time" || s === "2.0") return "first_time";
  if (s === "beginner" || s === "2.5") return "beginner";
  if (s === "normal" || s === "2.75" || s === "3.0") return "normal";
  if (s === "intermediate") return "intermediate";
  if (s === "advanced" || s === "3.5") return "advanced";
  if (s === "pro" || s === "4.0") return "pro";
  const num = parseFloat(s);
  if (!Number.isNaN(num)) {
    if (num <= 2.0) return "first_time";
    if (num <= 2.5) return "beginner";
    if (num <= 2.75) return "normal";
    if (num < 3.0) return "intermediate";
    if (num <= 3.5) return "advanced";
    return "pro";
  }
  return "beginner";
}

function normalizePushTokens(value) {
  if (!value) return [];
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

async function notifyNewSignup({ meetup, meetupId, reservationDate, nickname, skillLevel }) {
  const sourceMeetup = meetup || currentMeetup || {};
  const tokens = normalizePushTokens(sourceMeetup.push_tokens);

  try {
    const response = await fetch("/api/send-signup-notification", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pushTokens: tokens,
        meetupId: meetupId || sourceMeetup.id,
        meetupName: sourceMeetup.name || "開團",
        reservationDate,
        nickname,
        skillLevel,
      }),
    });

    const result = await response.json().catch(() => null);
    if (!response.ok || result?.ok === false) {
      console.log("notify new signup failed", result?.message || result);
    }
  } catch (error) {
    console.log("notify new signup failed", error?.message || error);
  }
}

async function notifyCancelSignup({ meetup, meetupId, reservationDate, nickname, meetupName }) {
  const sourceMeetup = meetup || currentMeetup || {};
  try {
    const response = await fetch("/api/send-cancel-notification", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        meetupId: meetupId || sourceMeetup.id,
        meetupName: meetupName || sourceMeetup.name || "開團",
        reservationDate,
        nickname,
      }),
    });

    const result = await response.json().catch(() => null);
    if (!response.ok || result?.ok === false) {
      console.log("notify cancel signup failed", result?.message || result);
    }
  } catch (error) {
    console.log("notify cancel signup failed", error?.message || error);
  }
}

// URL Query Parameter parsing (for shareable links & deep links)
const urlParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
let urlDate = urlParams.get("date");
let urlMeetupId = urlParams.get("meetup_id") || urlParams.get("id");

if (typeof window !== "undefined" && window.location.pathname.startsWith("/s/")) {
  const shortSlug = window.location.pathname.replace(/^\/s\//, "").replace(/\/+$/, "");
  if (shortSlug) {
    const parts = shortSlug.split("_");
    if (parts[0]) urlMeetupId = parts[0];
    if (parts[1]) {
      const d = parts[1];
      if (/^\d{8}$/.test(d)) {
        urlDate = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
      } else if (/^\d{6}$/.test(d)) {
        urlDate = `20${d.slice(0, 2)}-${d.slice(2, 4)}-${d.slice(4, 6)}`;
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
        urlDate = d;
      }
    }
  }
}
let hasHandledUrlMeetup = false;

function makeShortShareUrl(meetupId, date) {
  const dStr = String(date || "").replace(/-/g, "");
  const slug = `${meetupId}_${dStr}`;
  return `${window.location.origin}/s/${slug}`;
}

function formatMeetupShareText(m, dateStr, shareUrl, confirmedCount = null) {
  const title = m.name || m.meetup_name || "匹克球活動";
  let dateLabel = "";
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, mo, dy] = dateStr.split("-").map(Number);
    const dObj = new Date(y, (mo || 1) - 1, dy || 1);
    const wDay = ["日", "一", "二", "三", "四", "五", "六"][dObj.getDay()];
    dateLabel = `${mo}/${dy}（${wDay}）`;
  }
  const sTime = m.start_time ? String(m.start_time).slice(0, 5) : "";
  const eTime = m.end_time ? String(m.end_time).slice(0, 5) : "";
  const durText = calculateDurationText(m.start_time, m.end_time);
  const timeLabel = sTime && eTime
    ? `${sTime}–${eTime}${durText ? `（${durText}）` : ""}`
    : (sTime || "時間另行公告");

  const city = String(m.city || "").trim();
  const venue = String(m.address || "").trim();
  const street = String(m.street_address || "").trim();
  let locationLabel = "地點另行公告";
  if (venue && venue !== "地點另行公告" && street && street !== venue) {
    const fullStreet = (city && !street.includes(city) && !street.includes(city.replace("台", "臺")))
      ? `${city}${street}`
      : street;
    locationLabel = `${venue}｜${fullStreet}`;
  } else if (venue && venue !== "地點另行公告") {
    locationLabel = (city && !venue.includes(city) && !venue.includes(city.replace("台", "臺")))
      ? `${city}${venue}`
      : venue;
  } else if (street) {
    locationLabel = (city && !street.includes(city) && !street.includes(city.replace("台", "臺")))
      ? `${city}${street}`
      : street;
  }

  const cap = Number(m.capacity_override ?? m.capacity ?? 0);
  let capLabel = cap > 0 ? `${cap} 人` : "不限人數";
  const cnt = Number(confirmedCount);
  if (cap > 0 && confirmedCount !== null && confirmedCount !== undefined && !Number.isNaN(cnt) && cnt > 0) {
    capLabel = cnt >= cap ? `${cap} 人（已額滿）` : `${cap} 人（目前 ${cnt} 人，尚缺 ${cap - cnt} 位🔥）`;
  }

  const rawFee = (m.guest_fee_override !== null && m.guest_fee_override !== undefined && String(m.guest_fee_override).trim() !== "")
    ? m.guest_fee_override
    : (m.guest_fee !== null && m.guest_fee !== undefined && String(m.guest_fee).trim() !== "")
      ? m.guest_fee
      : m.fee;
  let feeLabel = "現場公告";
  if (rawFee !== null && rawFee !== undefined && String(rawFee).trim() !== "") {
    const str = String(rawFee).trim();
    const num = Number(str);
    if (str === "-1" || str.includes("平分") || str.includes("均分") || str.includes("分攤")) {
      feeLabel = "場租平分";
    } else if (!Number.isNaN(num)) {
      feeLabel = num === 0 ? "免費" : `$${num}／人`;
    } else if (str === "免費" || str === "免收") {
      feeLabel = "免費";
    } else if (str.includes("／人") || str.includes("/人")) {
      feeLabel = str.startsWith("$") || !/^\d/.test(str) ? str : `$${str}`;
    } else {
      feeLabel = (str.startsWith("$") || !/^\d/.test(str)) ? `${str}／人` : `$${str}／人`;
    }
  } else {
    feeLabel = "場租平分";
  }

  const autoCancel = parseAutoCancel(m, dateStr);
  let autoCancelLine = "";
  if (autoCancel) {
    if (confirmedCount !== null && confirmedCount !== undefined && !Number.isNaN(cnt)) {
      if (cnt >= autoCancel.minPlayers) {
        autoCancelLine = `✅ ${autoCancel.deadlineTimeText} 截止｜滿 ${autoCancel.minPlayers} 人成團（目前已達標成團🎉）`;
      } else if (cnt > 0) {
        autoCancelLine = `⏳ ${autoCancel.deadlineTimeText} 截止｜滿 ${autoCancel.minPlayers} 人成團（目前 ${cnt} 人，還差 ${autoCancel.minPlayers - cnt} 人！）`;
      } else {
        autoCancelLine = `⏳ ${autoCancel.deadlineTimeText} 截止｜滿 ${autoCancel.minPlayers} 人成團`;
      }
    } else {
      autoCancelLine = `⏳ ${autoCancel.deadlineTimeText} 截止｜滿 ${autoCancel.minPlayers} 人成團`;
    }
  }

  return [
    `🏓 ${title}`,
    `📅 ${dateLabel}${timeLabel}`,
    `📍 ${locationLabel}`,
    `👥 ${capLabel}｜💰 ${feeLabel}`,
    ...(autoCancelLine ? [autoCancelLine] : []),
    ``,
    `🔗 詳細資訊＆報名`,
    shareUrl
  ].join("\n");
}

function handleContactOrganizer(contactVal) {
  if (!contactVal) return;
  const raw = String(contactVal).trim();
  const urlMatch = raw.match(/https?:\/\/[^\s]+/);
  if (urlMatch) {
    window.open(urlMatch[0], "_blank");
    return;
  }
  
  // 複製 LINE ID 到剪貼簿備用
  try {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(raw).catch(() => {});
    }
  } catch (_) {}

  // 構造正確的 LINE 加好友連結
  const cleanId = raw.replace(/^~/, "");
  const lineUrl = cleanId.startsWith("@")
    ? `https://line.me/R/ti/p/${encodeURIComponent(cleanId)}`
    : `https://line.me/ti/p/~${encodeURIComponent(cleanId)}`;

  window.location.href = lineUrl;
}

let selectedDate = (urlDate && /^\d{4}-\d{2}-\d{2}$/.test(urlDate.trim())) ? urlDate.trim() : toISODate(new Date());
let visibleMonth = selectedDate.slice(0, 7) + "-01";
let availableRules = [];
let currentMeetup = null;
const rosterCache = new Map();

const $ = (id) => document.getElementById(id);

function toISODate(date) {
  const tz = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return tz.toISOString().slice(0, 10);
}
function dateFromISO(dateStr) {
  const [y, m, d] = String(dateStr).split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
function formatDate(dateStr) {
  const d = dateFromISO(dateStr);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${weekdaysFull[d.getDay()]}`;
}
function shortDate(dateStr) {
  const d = dateFromISO(dateStr);
  return `${d.getMonth() + 1}/${d.getDate()} ${weekdaysFull[d.getDay()]}`;
}
function addMonths(dateStr, amount) {
  const d = dateFromISO(dateStr);
  return toISODate(new Date(d.getFullYear(), d.getMonth() + amount, 1));
}
function monthTitle(dateStr) {
  const d = dateFromISO(dateStr);
  return `${d.getFullYear()}年 ${d.getMonth() + 1}月`;
}
function timeText(start, end) {
  if (!start || !end) return "時間另行公告";
  return `${String(start).slice(0,5)}–${String(end).slice(0,5)}`;
}
function calculateDurationText(start, end) {
  if (!start || !end) return "";
  const [sH, sM = 0] = String(start).split(":").map(Number);
  const [eH, eM = 0] = String(end).split(":").map(Number);
  if (isNaN(sH) || isNaN(eH)) return "";

  let diffMins = (eH * 60 + (Number(eM) || 0)) - (sH * 60 + (Number(sM) || 0));
  if (diffMins < 0) {
    diffMins += 24 * 60; // 跨夜時段處理 (例如 23:00 至 01:00)
  }
  if (diffMins <= 0 || diffMins > 24 * 60) return "";

  if (diffMins < 60) {
    return `${diffMins} 分鐘`;
  }
  const h = Math.floor(diffMins / 60);
  const m = diffMins % 60;
  if (m === 0) {
    return `${h} 小時`;
  } else if (m === 30) {
    return `${h}.5 小時`;
  } else {
    return `${h}小時${m}分`;
  }
}
function cleanPhone(phone) { return String(phone || "").replace(/\D/g, ""); }
function validatePhone(phone) { return /^09\d{8}$/.test(cleanPhone(phone)); }
function timeToMinutes(tStr) {
  if (!tStr) return 0;
  const parts = String(tStr).split(":");
  const h = parseInt(parts[0], 10) || 0;
  const m = parseInt(parts[1], 10) || 0;
  return h * 60 + m;
}
function isTimeOverlapping(startA, endA, startB, endB) {
  let realEndA = endA;
  if (realEndA <= startA) realEndA += 24 * 60;
  let realEndB = endB;
  if (realEndB <= startB) realEndB += 24 * 60;
  return startA < realEndB && realEndA > startB;
}

async function checkWebScheduleOverlap({ phone, targetMeetup, targetDate }) {
  try {
    if (!targetMeetup || !targetDate) return { hasOverlap: false, overlaps: [] };
    const targetStart = timeToMinutes(targetMeetup.start_time);
    let targetEnd = timeToMinutes(targetMeetup.end_time);
    if (targetEnd <= targetStart) targetEnd += 24 * 60;
    if (!targetStart && !targetEnd) return { hasOverlap: false, overlaps: [] };

    const clPhone = cleanPhone(phone);
    if (!clPhone) return { hasOverlap: false, overlaps: [] };

    const { data: usersByPhone } = await client
      .from("users")
      .select("id")
      .eq("phone", clPhone);

    const userIds = (usersByPhone || []).map(u => u.id).filter(Boolean);
    if (currentUser?.id) userIds.push(currentUser.id);
    if (userIds.length === 0) return { hasOverlap: false, overlaps: [] };

    const targetWeekday = dateFromISO(targetDate).getDay();

    const [partRes, omRes, sessionsRes] = await Promise.all([
      client
        .from("session_participants")
        .select(`
          id,
          user_id,
          status,
          session:sessions (
            id,
            meetup_id,
            session_date,
            status,
            session_notes,
            meetup:meetups (
              id,
              name,
              start_time,
              end_time,
              is_active
            )
          )
        `)
        .in("user_id", userIds)
        .neq("status", "cancelled"),
      client
        .from("organizer_members")
        .select(`
          id,
          user_id,
          status,
          member_meetup_subscriptions (
            meetup_id,
            meetup:meetups (
              id,
              name,
              start_time,
              end_time,
              is_active,
              is_one_off,
              one_off_date,
              start_date,
              end_date,
              weekdays
            )
          )
        `)
        .in("user_id", userIds)
        .eq("status", "active"),
      client
        .from("sessions")
        .select("id, meetup_id, session_date, status, session_notes")
        .eq("session_date", targetDate)
    ]);

    const absentMeetupIds = new Set();
    const overlapsMap = new Map();

    const cancelledSessionMeetupIds = new Set();
    (sessionsRes?.data || []).forEach((s) => {
      const isAutoCancel = s.status === "cancelled" && String(s.session_notes || "").includes("自動取消");
      if (s.status === "cancelled" && !isAutoCancel) {
        cancelledSessionMeetupIds.add(String(s.meetup_id));
      }
    });

    (partRes?.data || []).forEach((p) => {
      const s = p.session;
      if (!s || s.session_date !== targetDate) return;
      if (p.status === "absent") {
        absentMeetupIds.add(String(s.meetup_id));
        return;
      }
      if (!["confirmed", "waitlist", "attended", "tentative"].includes(p.status)) return;
      if (s.status === "cancelled") return;
      const m = s.meetup;
      if (!m || m.is_active === false) return;
      if (String(m.id) === String(targetMeetup.id)) return;

      const mStart = timeToMinutes(m.start_time);
      const mEnd = timeToMinutes(m.end_time);
      if (isTimeOverlapping(targetStart, targetEnd, mStart, mEnd)) {
        let statusLabel = "正取";
        if (p.status === "waitlist") statusLabel = "候補";
        else if (p.status === "tentative") statusLabel = "彈性候補";

        overlapsMap.set(String(m.id), {
          meetupId: String(m.id),
          meetupName: m.name || "未命名開團",
          startTime: String(m.start_time || "").slice(0, 5),
          endTime: String(m.end_time || "").slice(0, 5),
          statusLabel
        });
      }
    });

    (omRes?.data || []).forEach((om) => {
      (om.member_meetup_subscriptions || []).forEach((sub) => {
        const m = sub.meetup;
        if (!m || m.is_active === false) return;
        const mIdStr = String(m.id);
        if (mIdStr === String(targetMeetup.id)) return;
        if (absentMeetupIds.has(mIdStr)) return;
        if (cancelledSessionMeetupIds.has(mIdStr)) return;
        if (overlapsMap.has(mIdStr)) return;

        let runsOnDate = false;
        if (m.is_one_off) {
          runsOnDate = m.one_off_date === targetDate;
        } else {
          const wks = (m.weekdays || []).map(Number);
          runsOnDate = wks.includes(targetWeekday);
          if (runsOnDate && m.start_date && targetDate < m.start_date) runsOnDate = false;
          if (runsOnDate && m.end_date && targetDate > m.end_date) runsOnDate = false;
        }
        if (!runsOnDate) return;

        const mStart = timeToMinutes(m.start_time);
        const mEnd = timeToMinutes(m.end_time);
        if (isTimeOverlapping(targetStart, targetEnd, mStart, mEnd)) {
          overlapsMap.set(mIdStr, {
            meetupId: mIdStr,
            meetupName: m.name || "固定會員活動",
            startTime: String(m.start_time || "").slice(0, 5),
            endTime: String(m.end_time || "").slice(0, 5),
            statusLabel: "固定會員（正取）"
          });
        }
      });
    });

    const overlaps = Array.from(overlapsMap.values());
    return { hasOverlap: overlaps.length > 0, overlaps };
  } catch (err) {
    console.warn("checkWebScheduleOverlap error:", err);
    return { hasOverlap: false, overlaps: [] };
  }
}

function buildWebOverlapWarningMessage({ targetMeetup, targetDate, overlaps }) {
  const overlapLines = (overlaps || []).map(
    (o) => `•【${o.meetupName}】${o.startTime}–${o.endTime}（${o.statusLabel}）`
  ).join("\n");

  const targetTime = `${String(targetMeetup.start_time || "").slice(0, 5)}–${String(targetMeetup.end_time || "").slice(0, 5)}`;

  return (
    `⚠️【時段重疊提醒】\n\n` +
    `偵測到您在當天（${targetDate}）已報名其他場次：\n` +
    `${overlapLines}\n\n` +
    `與本場次【${targetMeetup.name}】（${targetTime}）時段有所重疊。\n\n` +
    `您確定仍要繼續報名本場次嗎？`
  );
}
function isTodayDate(dateStr) { return dateStr === toISODate(new Date()); }
function sameDayCancelMessage() { return "當天不開放線上取消預約，請直接聯絡團長處理續數與名額調整。"; }
function maskPhone(phone) {
  const p = cleanPhone(phone);
  if (p.length < 7) return "";
  return `${p.slice(0,4)}***${p.slice(-3)}`;
}
function setMessage(el, text, ok) {
  if (!el) return;
  if (!text) {
    clearMessage(el);
    return;
  }
  el.textContent = text;
  el.className = `message show ${ok ? "ok" : "err"}`;
}
function clearMessage(el) {
  if (!el) return;
  el.textContent = "";
  el.className = "message";
}

function renderCityFilter() {
  const select = $("cityFilter");
  if (!select) return;
  select.innerHTML = [
    `<option value="all">全部城市</option>`,
    ...taiwanCities.map((city) => `<option value="${escapeHtml(city)}">${escapeHtml(city)}</option>`)
  ].join("");
  select.value = selectedCity;
}

function normalizeCity(cityStr) {
  if (!cityStr) return "";
  const c = String(cityStr).trim().replace("臺", "台");
  if (c.length === 2) {
    if (["台北", "新北", "桃園", "台中", "台南", "高雄", "基隆", "新竹", "嘉義"].includes(c)) {
      return c + "市";
    }
    return c + "縣";
  }
  return c;
}

function getMeetupCity(m) {
  if (m?.city) {
    const norm = normalizeCity(m.city);
    if (norm) return norm;
  }
  const addr = ((m?.street_address || "") + " " + (m?.address || "") + " " + (m?.name || "")).replace("臺", "台");
  for (const c of taiwanCities) {
    const prefix = c.slice(0, 2);
    if (addr.includes(prefix)) {
      return c;
    }
  }
  return "台中市";
}

function applyCityFilter(query) {
  if (selectedCity && selectedCity !== "all") {
    return query.eq("city", selectedCity);
  }
  return query;
}

async function loadAvailableWeekdays(forceRefresh = false) {
  if (availableRules && availableRules.length > 0 && Array.isArray(exclusions) && !forceRefresh) {
    return; // Fast path: return cached rules without network request
  }
  let query = client
    .from("meetups")
    .select("*")
    .eq("is_active", true);

  try {
    const minSessDate = new Date();
    minSessDate.setDate(minSessDate.getDate() - 45);
    const minSessDateStr = toISODate(minSessDate);

    const [meetupsRes, allSessRes] = await Promise.all([
      query,
      client
        .from("sessions")
        .select("meetup_id, session_date, status, session_notes")
        .gte("session_date", minSessDateStr)
    ]);
    if (meetupsRes.error) throw meetupsRes.error;

    const rules = [];
    const activeMeetupMap = new Map();
    (meetupsRes.data || []).forEach((m) => {
      activeMeetupMap.set(String(m.id), m);
      const city = getMeetupCity(m);
      if (m.is_one_off) {
        rules.push({
          id: m.id,
          weekday: m.one_off_date ? dateFromISO(m.one_off_date).getDay() : 0,
          is_one_off: true,
          one_off_date: m.one_off_date,
          start_date: m.one_off_date || null,
          city: city
        });
      } else {
        (m.weekdays || []).forEach((w) => {
          rules.push({
            id: m.id,
            weekday: Number(w),
            is_one_off: false,
            one_off_date: null,
            start_date: m.start_date || null,
            end_date: m.end_date || null,
            city: city
          });
        });
      }
    });

    const cancelList = [];
    (allSessRes.data || []).forEach((s) => {
      if (!s.session_date) return;
      if (s.status === "cancelled" || (s.status === "closed" && String(s.session_notes || "").includes("自動取消"))) {
        cancelList.push({
          meetup_id: s.meetup_id,
          exclude_date: s.session_date,
          is_auto_cancel: String(s.session_notes || "").includes("自動取消")
        });
      } else {
        const m = activeMeetupMap.get(String(s.meetup_id));
        if (m) {
          if (!m.is_one_off && m.start_date && s.session_date < m.start_date) return;
          if (!m.is_one_off && m.end_date && s.session_date > m.end_date) return;
          rules.push({
            id: m.id,
            weekday: dateFromISO(s.session_date).getDay(),
            is_one_off: true,
            one_off_date: s.session_date,
            start_date: s.session_date,
            city: getMeetupCity(m)
          });
        }
      }
    });

    availableRules = rules;
    exclusions = cancelList;
  } catch (err) {
    console.error("載入開團規則或停開日期失敗", err);
  }
}

function hasAvailableMeetupOnDate(dateStr) {
  if (!availableRules || !availableRules.length) return false;
  const weekday = dateFromISO(dateStr).getDay();

  return availableRules.some((rule) => {
    // Check one-off vs recurring
    if (rule.is_one_off) {
      if (rule.one_off_date !== dateStr) return false;
    } else {
      if (rule.start_date && dateStr < rule.start_date) return false;
      if (rule.end_date && dateStr > rule.end_date) return false;
      if (Number(rule.weekday) !== weekday) return false;
    }

    const isExcluded = (exclusions || []).some(ex => String(ex.meetup_id) === String(rule.id) && ex.exclude_date === dateStr);
    if (isExcluded) return false;
    return true;
  });
}

let userDirectBookedDates = new Set();
let userAbsentKeys = new Set();
let userSubscribedMeetups = [];

async function loadUserCalendarBookings() {
  let targetMemberId = currentSystemMember?.id || null;
  if (currentSystemMember?.phone && validatePhone(cleanPhone(currentSystemMember.phone))) {
    try {
      localStorage.setItem("pickleball_user_phone", cleanPhone(currentSystemMember.phone));
    } catch (_) {}
  }

  if (!targetMemberId) {
    try {
      const savedPh = cleanPhone(localStorage.getItem("pickleball_user_phone") || "");
      if (savedPh && validatePhone(savedPh)) {
        const { data: userByPh } = await client
          .from("users")
          .select("id")
          .eq("phone", savedPh)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (userByPh?.id) {
          targetMemberId = userByPh.id;
        }
      }
    } catch (_) {}
  }

  if (!targetMemberId) {
    userDirectBookedDates = new Set();
    userAbsentKeys = new Set();
    userSubscribedMeetups = [];
    if ($("daysGrid")) renderCalendar();
    return;
  }

  try {
    const [signupsRes, omRes] = await Promise.all([
      client
        .from("session_participants")
        .select("status, session:sessions(id, meetup_id, session_date, status, session_notes, meetup:meetups(id, is_active, is_one_off, start_date, end_date))")
        .eq("user_id", targetMemberId)
        .neq("status", "cancelled"),
      client
        .from("organizer_members")
        .select("id, status, member_meetup_subscriptions(meetup_id, meetup:meetups(id, is_active, is_one_off, one_off_date, start_date, end_date, weekdays))")
        .eq("user_id", targetMemberId)
        .eq("status", "active")
    ]);

    const directDates = new Set();
    const absentKeys = new Set();
    (signupsRes.data || []).forEach((sp) => {
      const s = sp.session;
      if (!s || !s.session_date) return;
      if (sp.status === "absent") {
        absentKeys.add(`${s.meetup_id}_${s.session_date}`);
        return;
      }
      const isAutoCancel = s.status === "cancelled" && String(s.session_notes || "").includes("自動取消");
      if (s.status === "cancelled" && !isAutoCancel) return;
      const m = s.meetup;
      if (m && m.is_active === false) return;
      if (m && !m.is_one_off) {
        if (m.start_date && s.session_date < m.start_date) return;
        if (m.end_date && s.session_date > m.end_date) return;
      }
      if (["confirmed", "waitlist", "tentative", "attended"].includes(sp.status)) {
        directDates.add(s.session_date);
      }
    });

    const subMeetups = [];
    (omRes.data || []).forEach((om) => {
      (om.member_meetup_subscriptions || []).forEach((sub) => {
        if (sub.meetup && sub.meetup.is_active !== false) {
          subMeetups.push(sub.meetup);
        }
      });
    });

    userDirectBookedDates = directDates;
    userAbsentKeys = absentKeys;
    userSubscribedMeetups = subMeetups;
    if ($("daysGrid")) renderCalendar();
  } catch (err) {
    console.warn("loadUserCalendarBookings error:", err);
  }
}

function hasUserBookingOnDate(dateStr) {
  const hasAnyData = Boolean(
    (currentUser && currentSystemMember?.id) ||
    userDirectBookedDates.size > 0 ||
    userSubscribedMeetups.length > 0
  );
  if (!hasAnyData) return false;
  if (userDirectBookedDates.has(dateStr)) return true;
  if (!userSubscribedMeetups.length) return false;

  const weekday = dateFromISO(dateStr).getDay();
  return userSubscribedMeetups.some((m) => {
    const mId = String(m.id);
    if (userAbsentKeys.has(`${mId}_${dateStr}`)) return false;

    const isExcluded = (exclusions || []).some(
      (ex) => String(ex.meetup_id) === mId && ex.exclude_date === dateStr && !ex.is_auto_cancel
    );
    if (isExcluded) return false;

    const matchesRule = (availableRules || []).some((rule) => {
      if (String(rule.id) !== mId) return false;
      if (rule.is_one_off) return rule.one_off_date === dateStr;
      if (rule.start_date && dateStr < rule.start_date) return false;
      if (rule.end_date && dateStr > rule.end_date) return false;
      return Number(rule.weekday) === weekday;
    });
    if (matchesRule) return true;

    if (m.is_one_off) {
      return m.one_off_date === dateStr;
    }
    if (m.start_date && dateStr < m.start_date) return false;
    if (m.end_date && dateStr > m.end_date) return false;
    return (m.weekdays || []).map(Number).includes(weekday);
  });
}

function isMeetupEnded(m, dateStr) {
  if (!m || !dateStr) return false;
  const [yr, mo, dy] = dateStr.split("-").map(Number);
  const [hStart, minStart] = (m.start_time || "00:00").split(":");
  const gameStart = new Date(yr, mo - 1, dy, Number(hStart), Number(minStart), 0, 0);
  
  let gameEnd;
  if (m.end_time) {
    const [hEnd, minEnd] = m.end_time.split(":");
    gameEnd = new Date(yr, mo - 1, dy, Number(hEnd), Number(minEnd), 0, 0);
  } else {
    // 預設活動長度為 2 小時
    gameEnd = new Date(gameStart.getTime() + 2 * 60 * 60 * 1000);
  }
  return new Date() > gameEnd;
}

// 高效記憶體快取 (90 秒 TTL) 與並行請求去重
const MEETUP_CACHE = new Map();
const CACHE_TTL = 90 * 1000;
const inFlightMeetupRequests = new Map();

async function loadMeetupsByDate(dateStr, forceRefresh = false) {
  const cacheKey = `${selectedCity || "all"}_${dateStr}`;
  const cached = MEETUP_CACHE.get(cacheKey);
  const now = Date.now();
  if (cached && !forceRefresh && (now - cached.timestamp < CACHE_TTL)) {
    return cached.data; // 0ms 極速秒開！
  }

  // 若相同日期的請求正在進行中，共用同一個 Promise，避免重複發送請求
  if (inFlightMeetupRequests.has(cacheKey)) {
    return inFlightMeetupRequests.get(cacheKey);
  }

  const fetchPromise = (async () => {
    try {
      const weekday = dateFromISO(dateStr).getDay();

      const [sessionRes, meetupRes, subsRes] = await Promise.all([
        client
          .from("sessions")
          .select("*, meetup:meetups(*, organizer:organizers(name, line_id, phone), creator:users!creator_user_id(name, phone)), participants:session_participants(user_id, status, people_count)")
          .eq("session_date", dateStr),
        client
          .from("meetups")
          .select("*, organizer:organizers(name, line_id, phone), creator:users!creator_user_id(name, phone)")
          .eq("is_active", true)
          .order("start_time", { ascending: true }),
        client
          .from("member_meetup_subscriptions")
          .select("meetup_id, organizer_member_id, organizer_member:organizer_members(id, user_id, status)")
      ]);

      if (sessionRes.error) throw sessionRes.error;
      if (meetupRes.error) throw meetupRes.error;

      const sessionRows = sessionRes.data || [];
      const activeMeetups = meetupRes.data || [];
      const sessionMeetupIds = new Set(sessionRows.map((s) => String(s.meetup_id)));

      // 建立開團之固定會員訂閱映射
      const allSubs = subsRes?.data || [];
      const subsByMeetup = new Map();
      allSubs.forEach((s) => {
        if (s.organizer_member && s.organizer_member.status !== "active") return;
        const mId = String(s.meetup_id);
        if (!subsByMeetup.has(mId)) subsByMeetup.set(mId, []);
        subsByMeetup.get(mId).push(s);
      });

      const rows = [];

      // 1. 處理當天已實例化的場次
      sessionRows.forEach((s) => {
        const isAutoCancelled = s.status === "cancelled" && String(s.session_notes || "").includes("自動取消");
        if (s.status === "cancelled" && !isAutoCancelled) return;
        const m = s.meetup || {};
        if (m.is_active === false) return;
        if (!m.is_one_off && m.start_date && dateStr < m.start_date) return;
        if (!m.is_one_off && m.end_date && dateStr > m.end_date) return;

        const meetupCity = getMeetupCity(m);

        const rawCap = Number(s.capacity_override ?? m.capacity ?? 0);
        const reservedMatch = String(s.session_notes || "").match(/\[RESERVED:(\d+)\]/);
        const reservedCount = reservedMatch ? Math.max(0, parseInt(reservedMatch[1], 10) || 0) : 0;
        const cap = rawCap > 0 ? Math.max(0, rawCap - reservedCount) : 0;
        const mId = String(s.meetup_id || m.id);
        const subs = subsByMeetup.get(mId) || [];
        const absentUserIds = new Set((s.participants || []).filter(p => p.status === 'absent').map(p => String(p.user_id)));
        const activeSubs = subs.filter(sub => !absentUserIds.has(String(sub.organizer_member?.user_id)));
        const memberCount = activeSubs.length;
        const activeSubUserIds = new Set(activeSubs.map(sub => String(sub.organizer_member?.user_id)).filter(Boolean));

        // 計算非固定會員的正取人數 (排除已被 activeSubs 計算過的會員，避免重複加總)
        let nonMemberConfirmedCount = 0;
        (s.participants || []).forEach(p => {
          if (p.status === 'confirmed' || p.status === 'attended') {
            const uId = String(p.user_id);
            if (!activeSubUserIds.has(uId)) {
              nonMemberConfirmedCount += (Number(p.people_count) || 1);
            } else if (Number(p.people_count) > 1) {
              nonMemberConfirmedCount += (Number(p.people_count) - 1);
            }
          }
        });
        const signupConfirmed = nonMemberConfirmedCount;
        const realConfirmed = memberCount + signupConfirmed;
        const hasGuestFeeOverride = s.guest_fee_override !== null && s.guest_fee_override !== undefined && String(s.guest_fee_override).trim() !== "";
        const effectiveGuestFee = hasGuestFeeOverride ? String(s.guest_fee_override).trim() : m.guest_fee;
        const hasMemberFeeOverride = s.member_fee_override !== null && s.member_fee_override !== undefined && String(s.member_fee_override).trim() !== "";
        const effectiveMemberFee = hasMemberFeeOverride ? Number(s.member_fee_override) : m.member_fee;

        const hasForceFull = String(s.session_notes || "").includes("[FORCE_FULL]");
        const cleanedSessionNotes = String(s.session_notes || "")
          .replace(/\[FORCE_FULL\]\n?/g, "")
          .replace(/\[RESERVED:\d+\]\n?/g, "")
          .replace(/\[RESERVED_NAMES:[^\]]*\]\n?/g, "")
          .replace(/\[RESERVED_SKILLS:[^\]]*\]\n?/g, "")
          .trim();
        const effectiveSessionStatus = s.status === "full" || (s.status === "open" && hasForceFull) ? "full" : (s.status || "open");

        rows.push({
          ...m,
          guest_fee: effectiveGuestFee,
          guest_fee_override: hasGuestFeeOverride ? String(s.guest_fee_override).trim() : null,
          member_fee: effectiveMemberFee,
          member_fee_override: hasMemberFeeOverride ? Number(s.member_fee_override) : null,
          city: meetupCity,
          session_id: s.id,
          session_date: s.session_date,
          raw_capacity: rawCap,
          raw_capacity_override: s.capacity_override,
          reserved_count: reservedCount,
          capacity_override: s.capacity_override !== null && s.capacity_override !== undefined ? cap : null,
          capacity: cap,
          session_notes: cleanedSessionNotes || null,
          notes: m.notes && String(m.notes).trim() ? String(m.notes).trim() : null,
          status: effectiveSessionStatus,
          match_schedule: s.match_schedule || null,
          confirmed_count: realConfirmed,
          display_confirmed_count: cap > 0 ? Math.min(realConfirmed, cap) : realConfirmed,
          waitlist_count: Number(s.waitlist_count || 0),
          over_capacity_count: cap > 0 ? Math.max(realConfirmed - cap, 0) : 0,
          member_count: memberCount,
          confirmed_signup_count: signupConfirmed,
          organizer_name: m.organizer?.name || m.creator?.name || (!m.organizer_id || m.creator_user_id ? "球友自發" : "球友同樂會")
        });
      });

      // 2. 虛擬場次合成 (常態性每週開團但尚未有預約之日)
      activeMeetups.forEach((m) => {
        if (sessionMeetupIds.has(String(m.id))) return;

        const meetupCity = getMeetupCity(m);

        const matchesWeekday = !m.is_one_off && (m.weekdays || []).includes(weekday) && (!m.start_date || dateStr >= m.start_date) && (!m.end_date || dateStr <= m.end_date);
        const matchesOneOff = m.is_one_off && m.one_off_date === dateStr;
        if (matchesWeekday || matchesOneOff) {
          const cap = m.capacity ?? 0;
          const subs = subsByMeetup.get(String(m.id)) || [];
          const memberCount = subs.length;
          const realConfirmed = memberCount;
          rows.push({
            ...m,
            city: meetupCity,
            session_id: null,
            session_date: dateStr,
            capacity: cap,
            session_notes: null,
            status: "open",
            match_schedule: null,
            confirmed_count: realConfirmed,
            display_confirmed_count: cap > 0 ? Math.min(realConfirmed, cap) : realConfirmed,
            waitlist_count: 0,
            over_capacity_count: cap > 0 ? Math.max(realConfirmed - cap, 0) : 0,
            member_count: memberCount,
            confirmed_signup_count: 0,
            organizer_name: m.organizer?.name || m.creator?.name || (!m.organizer_id || m.creator_user_id ? "球友自發" : "球友同樂會")
          });
        }
      });

      // 排序邏輯：未結束的活動排前面，已結束的排後面；自訂排序 sort_order 優先（預設：上課 ➔ 覆訓 ➔ 球敘）；次依開始時間排序
      const DEFAULT_MEETUP_ORDER = {
        "匹克球初階（上課）": 1,
        "學長姊覆訓": 2,
        "匹克球初階（球敘）": 3
      };
      const getOrder = (m) => {
        if (m.sort_order !== null && m.sort_order !== undefined && Number(m.sort_order) > 0) return Number(m.sort_order);
        const name = m.name || m.meetup_name || "";
        return DEFAULT_MEETUP_ORDER[name] || 100;
      };

      rows.sort((a, b) => {
        const aEnded = isMeetupEnded(a, dateStr);
        const bEnded = isMeetupEnded(b, dateStr);
        if (aEnded !== bEnded) return aEnded ? 1 : -1;
        const orderA = getOrder(a);
        const orderB = getOrder(b);
        if (orderA !== orderB) return orderA - orderB;
        return String(a.start_time).localeCompare(String(b.start_time));
      });

      MEETUP_CACHE.set(cacheKey, {
        timestamp: Date.now(),
        data: rows
      });
      return rows;
    } finally {
      inFlightMeetupRequests.delete(cacheKey);
    }
  })();

  inFlightMeetupRequests.set(cacheKey, fetchPromise);
  return fetchPromise;
}

async function fetchRoster(meetupId, dateStr) {
  const key = `${meetupId}-${dateStr}`;
  if (rosterCache.has(key)) return rosterCache.get(key);

  try {
    const [sessionRes, subsRes, meetupRes] = await Promise.all([
      client
        .from("sessions")
        .select("id, session_notes, participants:session_participants(id, people_count, status, note, created_at, user:users(id, name, phone, is_beginner, skill_level, rating))")
        .eq("meetup_id", meetupId)
        .eq("session_date", dateStr)
        .maybeSingle(),
      client
        .from("member_meetup_subscriptions")
        .select("organizer_member_id, organizer_member:organizer_members(id, user_id, note, status, created_at, user:users(id, name, phone, is_beginner, skill_level, rating))")
        .eq("meetup_id", meetupId),
      client
        .from("meetups")
        .select("organizer_id")
        .eq("id", meetupId)
        .maybeSingle()
    ]);

    const organizerId = meetupRes?.data?.organizer_id || null;
    const clubMemberUserIds = new Set();
    if (organizerId) {
      const { data: orgMembers } = await client
        .from("organizer_members")
        .select("user_id")
        .eq("organizer_id", organizerId)
        .eq("status", "active");
      (orgMembers || []).forEach(om => {
        if (om.user_id) clubMemberUserIds.add(String(om.user_id));
      });
    }

    const session = sessionRes?.data;
    const reservedMatch = String(session?.session_notes || "").match(/\[RESERVED:(\d+)\]/);
    const reservedCount = reservedMatch ? Math.max(0, parseInt(reservedMatch[1], 10) || 0) : 0;
    const reservedNamesMatch = String(session?.session_notes || "").match(/\[RESERVED_NAMES:([^\]]*)\]/);
    let reservedNames = [];
    if (reservedNamesMatch && reservedNamesMatch[1]) {
      reservedNames = reservedNamesMatch[1].split(',').map(s => s.trim());
    }
    const reservedSkillsMatch = String(session?.session_notes || "").match(/\[RESERVED_SKILLS:([^\]]*)\]/);
    let reservedSkills = [];
    if (reservedSkillsMatch && reservedSkillsMatch[1]) {
      reservedSkills = reservedSkillsMatch[1].split(',').map(s => s.trim());
    }
    const participants = session?.participants || [];
    const absentUserIds = new Set(participants.filter(p => p.status === 'absent').map(p => String(p.user?.id)));

    // 1. 固定會員（保留名冊，依加入時間先後順序排序）
    const memberRows = [];
    (subsRes?.data || []).forEach(sub => {
      const om = sub.organizer_member;
      if (!om || om.status !== 'active') return;
      const uId = String(om.user?.id || om.user_id);
      if (absentUserIds.has(uId)) return; // 請假不列入
      const memberPart = participants.find(p => String(p.user?.id || p.user_id) === uId && p.status !== 'cancelled');
      const rawMemberNote = memberPart?.note || "";
      const cleanMemberNote = ["會員線上自主請假", "LINE行前提醒自主請假", "已登記請假"].includes(String(rawMemberNote).trim()) ? "" : rawMemberNote;
      memberRows.push({
        id: memberPart?.id || `member-${om.id}`,
        user_id: uId,
        nickname: om.user?.name || "固定會員",
        display_name: om.user?.name || "固定會員",
        phone: om.user?.phone || "",
        is_beginner: om.user?.is_beginner ?? true,
        skill_level: om.user?.skill_level || "beginner",
        rating: (om.user?.rating && Number(om.user.rating) > 0 && Number(om.user.rating) <= 10) ? Number(om.user.rating) : null,
        people_count: 1,
        status: "confirmed",
        note: cleanMemberNote,
        created_at: om.created_at || null,
        source: "member",
        is_member: true
      });
    });

    memberRows.sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));

    const subUserIds = new Set(memberRows.map(m => String(m.user_id)));

    // 2. 一般報名者（依報名時間先後順序排序）
    const signupRows = participants
      .filter(x => ["confirmed", "waitlist", "attended"].includes(x.status) && !subUserIds.has(String(x.user?.id)))
      .map(x => ({
        id: x.id,
        user_id: x.user?.id,
        nickname: x.user?.name || "球友",
        display_name: x.user?.name || "球友",
        phone: x.user?.phone || "",
        is_beginner: x.user?.is_beginner ?? true,
        skill_level: x.user?.skill_level || "beginner",
        rating: (x.user?.rating && Number(x.user.rating) > 0 && Number(x.user.rating) <= 10) ? Number(x.user.rating) : null,
        people_count: x.people_count || 1,
        status: x.status === "attended" ? "confirmed" : x.status,
        note: ["會員線上自主請假", "LINE行前提醒自主請假", "已登記請假"].includes(String(x.note || "").trim()) ? "" : x.note,
        created_at: x.created_at,
        source: "signup",
        is_member: Boolean(x.user?.id && clubMemberUserIds.has(String(x.user.id)))
      }));

    signupRows.sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));

    const rows = [...memberRows, ...signupRows];
    rows.reservedCount = reservedCount;
    rows.reservedNames = reservedNames;
    rows.reservedSkills = reservedSkills;
    rosterCache.set(key, rows);
    return rows;
  } catch (err) {
    console.error("fetchRoster error:", err);
    return [];
  }
}
function clearRosterCache() {
  rosterCache.clear();
  MEETUP_CACHE.clear();
  inFlightMeetupRequests.clear();
}

function renderCalendar() {
  const monthTitleEl = $("monthTitle");
  const weekRowEl = $("weekRow");
  const daysGridEl = $("daysGrid");
  if (!monthTitleEl || !weekRowEl || !daysGridEl) return;

  monthTitleEl.textContent = monthTitle(visibleMonth);
  weekRowEl.innerHTML = weekdays.map(w => `<div>${w}</div>`).join("");
  const base = dateFromISO(visibleMonth);
  const year = base.getFullYear();
  const month = base.getMonth();
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const cells = [];
  for (let i = 0; i < first.getDay(); i++) cells.push(null);
  for (let d = 1; d <= last.getDate(); d++) cells.push(toISODate(new Date(year, month, d)));
  while (cells.length % 7 !== 0) cells.push(null);
  const today = toISODate(new Date());
  daysGridEl.innerHTML = cells.map((dateStr) => {
    if (!dateStr) return `<button class="day empty" tabindex="-1"></button>`;
    const d = dateFromISO(dateStr);
    const isPast = dateStr < today;
    const has = hasAvailableMeetupOnDate(dateStr);
    const booked = !isPast && hasUserBookingOnDate(dateStr);
    const selected = dateStr === selectedDate;
    const isToday = dateStr === today;
    return `<button class="day ${isToday ? "today" : ""} ${isPast ? "past" : ""} ${has && !isPast ? "available" : ""} ${selected ? "selected" : ""}" data-date="${dateStr}">
      <span>${d.getDate()}</span>${booked ? `<span class="dot"></span>` : ""}
    </button>`;
  }).join("");
  const hintEl = $("calendarHint") || document.querySelector(".calendar-card .hint");
  if (hintEl) {
    hintEl.innerHTML = `<span class="hint-box"></span><span>可報名場次</span><span class="dot" style="margin-left: 10px;"></span><span>已預約場次</span>`;
  }
  document.querySelectorAll(".day[data-date]").forEach(btn => {
    btn.addEventListener("click", () => {
      selectedDate = btn.dataset.date;
      visibleMonth = selectedDate.slice(0, 7) + "-01";
      renderCalendar();
      refreshAll(false);
    });
  });
}

function hasRatingThreshold(m) {
  return false;
}

function isApprovalRequired(m) {
  return Boolean(m?.requires_approval || String(m?.gear || "").includes("REQUIRES_APPROVAL"));
}

function formatRatingMin(val) {
  const num = Number(val);
  if (num <= 10) {
    return `DUPR ${num.toFixed(1)} 以上`;
  }
  const minDupr = Math.max(2.0, 2.0 + (num - 1000) / 400).toFixed(2);
  return `${num}分 (等同 DUPR ${minDupr} 以上)`;
}

function formatFeeDisplay(m) {
  if (!m) return "現場公告";
  const gFee = m.guest_fee ?? m.fee;
  const mFee = m.member_fee;
  if (gFee !== null && gFee !== undefined && gFee !== "") {
    const gNum = Number(gFee);
    const isGNum = !isNaN(gNum);
    if (isGNum) {
      if (gNum === -1) return "場租平分";
      if (gNum === 0) return "免費";
      const gStr = `$${gNum}`;
      return `${gStr} / 人`;
    }
    const str = String(gFee).trim();
    if (str.includes("平分") || str.includes("均分") || str.includes("分攤")) return "場租平分";
    if (str === "免費" || str === "免收") return "免費";
    if (str.includes("$") || !/^\d/.test(str)) return str;
    return `$${str}`;
  }
  if (gFee === null || gFee === undefined || String(gFee).trim() === "") {
    return "場租平分";
  }
  return "現場公告";
}

function getMemberFeeDisplay(m) {
  if (!m || !m.organizer_id) return null;
  const rawGuest = m.guest_fee ?? m.fee;
  if (rawGuest === null || rawGuest === undefined || String(rawGuest).trim() === "") return null;
  const gStr = String(rawGuest).trim();
  if (gStr.includes("平分") || gStr.includes("均分") || gStr.includes("分攤") || gStr === "免費" || gStr === "免收") {
    return null;
  }
  const gNum = Number(gStr.replace(/^\$/, ""));
  if (isNaN(gNum) || gNum <= 0) return null;

  const rawMember = (m.member_fee_override !== null && m.member_fee_override !== undefined && String(m.member_fee_override).trim() !== "")
    ? m.member_fee_override
    : m.member_fee;
  if (rawMember === null || rawMember === undefined || String(rawMember).trim() === "") return null;
  const mNum = Number(rawMember);
  if (isNaN(mNum) || mNum <= 0 || mNum >= gNum) return null;

  return `會員價 $${mNum}`;
}

function renderMeetups(meetups) {
  const dateEl = $("selectedDateText");
  const listEl = $("meetupList");
  if (!listEl) return;
  if (dateEl) dateEl.textContent = formatDate(selectedDate);

  if (!meetups.length) {
    listEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">🏓</div>
        <div class="empty-title">這天目前沒有開放報名</div>
        <p class="empty-sub">在上方月曆點選有黃色小點的日期，即可查看當天可報名的球團！</p>
        <button class="btn-secondary" id="emptyStatePickupBtn" style="margin-top: 14px; font-weight: 800;">➕ 立即發起這天自揪</button>
      </div>
    `;
    $("emptyStatePickupBtn")?.addEventListener("click", () => openCreatePickupModal(selectedDate));
    return;
  }
  listEl.innerHTML = meetups.map((m) => {
    const cap = m.capacity_override ?? m.capacity ?? 0;
    const realConfirmed = Number(m.confirmed_count || 0);
    const displayConfirmed = Number(m.display_confirmed_count ?? (cap > 0 ? Math.min(realConfirmed, cap) : realConfirmed));
    const waitlistCount = Number(m.waitlist_count || 0);
    const mapAddr = m.street_address || m.address;
    const hasCity = mapAddr ? (mapAddr.includes("台中") || mapAddr.includes("臺中") || (m.city && mapAddr.includes(m.city))) : false;
    const queryStr = hasCity ? mapAddr : `${m.city || ""} ${mapAddr}`;
    const memberCount = Number(m.member_count || 0);
    const left = Math.max(0, cap - realConfirmed);
    const full = (cap > 0 && left <= 0) || m.status === "full" || m.session_status === "full";

    const { openDateTime, closeDateTime, autoCancel } = getBookingWindow(m, selectedDate);
    const now = new Date();
    const isAutoCancelled = ["cancelled", "closed"].includes(m.status || m.session_status) && String(m.session_notes || "").includes("自動取消");
    const isAcDeadlinePassed = Boolean(autoCancel && (isAutoCancelled || (autoCancel.deadlineDate && now >= autoCancel.deadlineDate)));
    const isAcFormed = Boolean(autoCancel && !isAutoCancelled && realConfirmed >= autoCancel.minPlayers);
    
    let isBookingNotOpen = !isAutoCancelled && openDateTime && now < openDateTime;
    let isBookingClosed = isAutoCancelled || isAcDeadlinePassed || (closeDateTime && now >= closeDateTime) || m.status === 'closed' || m.status === 'ended' || m.session_status === 'closed' || m.session_status === 'ended';
    
    let badgeText = "";
    let badgeClass = "";
    let badgeInlineStyle = "";
    if (isBookingNotOpen) {
      badgeText = "尚未開放";
      badgeClass = "muted";
    } else if (autoCancel && isAcDeadlinePassed) {
      badgeText = isAcFormed ? "✅ 已成團" : "❌ 未成團";
      badgeInlineStyle = isAcFormed
        ? "background:#ecfdf5;color:#059669;border:1px solid #a7f3d0;"
        : "background:#fef2f2;color:#dc2626;border:1px solid #fecaca;";
    } else if (isBookingClosed) {
      badgeText = "已截止";
      badgeClass = "muted";
    } else {
      badgeText = full ? "可備取" : cap > 0 ? `剩 ${left}` : "可報名";
      badgeClass = full ? "full" : "";
    }
    
    let primaryBtnText = "";
    let btnDisabledAttr = "";
    if (isBookingNotOpen) {
      const delta = openDateTime.getTime() - now.getTime();
      primaryBtnText = delta <= 60000 ? `即將開放 (${Math.ceil(delta / 1000)}秒)` : `${formatShortDateTime(openDateTime)} 開放`;
      btnDisabledAttr = "disabled";
    } else if (autoCancel && isAcDeadlinePassed) {
      primaryBtnText = isAcFormed ? "已截止（已成團）" : "未成團（已截止）";
      btnDisabledAttr = "disabled";
    } else if (isBookingClosed) {
      primaryBtnText = "截止";
      btnDisabledAttr = "disabled";
    } else {
      primaryBtnText = full ? "候補" : "報名";
    }

    let autoCancelTagHtml = "";
    let autoCancelBannerHtml = "";
    const hasActiveAcCountdown = Boolean(autoCancel?.deadlineDate && !isAcDeadlinePassed && now < autoCancel.deadlineDate);
    if (autoCancel) {
      if (isAcDeadlinePassed) {
        autoCancelTagHtml = isAcFormed
          ? `<span class="badge auto-cancel-tag" style="margin-right: 6px; font-size: 11px; padding: 2px 7px; background:#ecfdf5; color:#059669; border:1px solid #a7f3d0; font-weight:800;">✅ 已達 ${autoCancel.minPlayers} 人成團</span>`
          : `<span class="badge auto-cancel-tag" style="margin-right: 6px; font-size: 11px; padding: 2px 7px; background:#fef2f2; color:#dc2626; border:1px solid #fecaca; font-weight:800;">❌ 未滿 ${autoCancel.minPlayers} 人流團</span>`;
        autoCancelBannerHtml = isAcFormed
          ? `<div class="auto-cancel-banner" style="margin-top:8px; padding:8px 11px; border-radius:10px; font-size:12.5px; line-height:1.45; background:#ecfdf5; border:1px solid #a7f3d0; color:#065f46;">🎉 <strong>報名已於 ${escapeHtml(autoCancel.deadlineTimeText)} 截止</strong>｜已達 ${autoCancel.minPlayers} 人成團門檻（共 ${realConfirmed} 人），本場確定開打！</div>`
          : `<div class="auto-cancel-banner" style="margin-top:8px; padding:8px 11px; border-radius:10px; font-size:12.5px; line-height:1.45; background:#fef2f2; border:1px solid #fecaca; color:#991b1b;">🛑 <strong>報名已於 ${escapeHtml(autoCancel.deadlineTimeText)} 截止</strong>｜未達 ${autoCancel.minPlayers} 人成團門檻（共 ${realConfirmed} 人），本場未成團取消</div>`;
      } else {
        const remStr = autoCancel.deadlineDate ? formatCountdownRemaining(autoCancel.deadlineDate.getTime() - now.getTime()) : `開打前 ${autoCancel.hours} 小時`;
        const lack = Math.max(0, autoCancel.minPlayers - realConfirmed);
        autoCancelTagHtml = isAcFormed
          ? `<span class="badge auto-cancel-tag" style="margin-right: 6px; font-size: 11px; padding: 2px 7px; background:#ecfdf5; color:#059669; border:1px solid #a7f3d0; font-weight:800;">✅ 滿 ${autoCancel.minPlayers} 人成團（已達標）</span>`
          : `<span class="badge auto-cancel-tag" style="margin-right: 6px; font-size: 11px; padding: 2px 7px; background:#fff7ed; color:#ea580c; border:1px solid #fed7aa; font-weight:800;">🔥 滿 ${autoCancel.minPlayers} 人成團</span>`;
        autoCancelBannerHtml = isAcFormed
          ? `<div class="auto-cancel-banner" style="margin-top:8px; padding:8px 11px; border-radius:10px; font-size:12.5px; line-height:1.45; background:#ecfdf5; border:1px solid #a7f3d0; color:#065f46;">🎉 <strong>已達 ${autoCancel.minPlayers} 人成團門檻</strong>（目前 ${realConfirmed} 人，確定開打！）｜報名倒數 <strong>${remStr}</strong>（${escapeHtml(autoCancel.deadlineTimeText)} 截止）</div>`
          : `<div class="auto-cancel-banner" style="margin-top:8px; padding:8px 11px; border-radius:10px; font-size:12.5px; line-height:1.45; background:#fffbeb; border:1px solid #fde68a; color:#92400e;">⏳ <strong>成團倒數 ${remStr}</strong>（${escapeHtml(autoCancel.deadlineTimeText)} 截止）｜目標滿 <strong>${autoCancel.minPlayers} 人</strong>成團，目前 ${realConfirmed}/${autoCancel.minPlayers} 人（還差 ${lack} 人！）</div>`;
      }
    }

    const showQuickSignup = currentSystemMember && currentSystemMember.phone && currentSystemMember.nickname && !isBookingNotOpen && !isBookingClosed && !btnDisabledAttr && !hasRatingThreshold(m);
    const quickSignupBtnHtml = `<button class="btn-secondary quick-signup-btn" ${btnDisabledAttr} style="flex:1;height:42px;background:#f59e0b;border:1px solid #d97706;color:#ffffff;font-weight:900;border-radius:12px;font-size:14px;cursor:pointer;" title="使用個人資料快速報名">⚡ 快速</button>`;

    const fillPct = cap > 0 ? Math.min(100, Math.round((displayConfirmed / cap) * 100)) : 100;
    const isUrgent = cap > 0 && left <= 2 && left > 0;
    const capBarHtml = cap > 0 ? `
      <div class="capacity-bar-wrap" title="目前進度：${displayConfirmed}/${cap} 人">
        <div class="capacity-bar-track">
          <div class="capacity-bar-fill ${full ? 'full' : isUrgent ? 'urgent' : ''}" style="width: ${fillPct}%"></div>
        </div>
      </div>
    ` : "";

    const durationText = calculateDurationText(m.start_time, m.end_time);
    const durationBadgeHtml = durationText ? `<span class="badge duration-badge" style="margin-left: 6px; font-size: 11px; padding: 2px 7px; background: #f1f5f9; color: #334155; border: 1px solid #cbd5e1; font-weight: 800; border-radius: 6px; vertical-align: middle; display: inline-flex; align-items: center; gap: 3px;">⏱️ ${durationText}</span>` : "";
    const effectiveLineId = m.line_id || m.organizer?.line_id || null;
    const effectiveGroupUrl = m.group_url || null;
    const effectiveDoorUrl = m.door_url || null;

    const lineContactBtnHtml = effectiveLineId ? `<button class="line-contact-btn" data-contact="${escapeHtml(effectiveLineId)}" style="display: inline-flex; align-items: center; justify-content: center; gap: 3px; background: #f0fdf4; color: #15803d; border: 1px solid #16a34a; border-radius: 12px; font-size: 11px; font-weight: 800; height: 24px; box-sizing: border-box; padding: 0 9px; line-height: 1; cursor: pointer; vertical-align: middle; box-shadow: 0 1px 2px rgba(22,163,74,0.15);" title="一鍵加團主好友">💬 加 LINE ↗</button>` : "";
    const groupBtnHtml = effectiveGroupUrl ? `<button class="group-link-btn" data-url="${escapeHtml(effectiveGroupUrl)}" style="display: inline-flex; align-items: center; justify-content: center; gap: 3px; background: #ecfdf5; color: #047857; border: 1px solid #059669; border-radius: 12px; font-size: 11px; font-weight: 800; height: 24px; box-sizing: border-box; padding: 0 9px; line-height: 1; cursor: pointer; vertical-align: middle; box-shadow: 0 1px 2px rgba(5,150,105,0.15);" title="加入 LINE 活動群組">👥 加入群組 ↗</button>` : "";
    const doorBtnHtml = effectiveDoorUrl ? `<button class="door-link-btn" data-url="${escapeHtml(effectiveDoorUrl)}" style="display: inline-flex; align-items: center; justify-content: center; gap: 3px; background: #eff6ff; color: #1d4ed8; border: 1px solid #2563eb; border-radius: 12px; font-size: 11px; font-weight: 800; height: 24px; box-sizing: border-box; padding: 0 9px; line-height: 1; cursor: pointer; vertical-align: middle; box-shadow: 0 1px 2px rgba(37,99,235,0.15);" title="開啟球場開門網址">🚪 點此開門 ↗</button>` : "";
    const hasContactBtns = Boolean(lineContactBtnHtml || groupBtnHtml || doorBtnHtml);
    const showSessionNote = m.session_notes && !(autoCancel && String(m.session_notes).includes("系統自動取消"));

    return `<article class="meetup-card" id="meetup-card-${m.id}" data-meetup-id="${m.id}" 
      ${isBookingNotOpen ? `data-open-time="${openDateTime.getTime()}"` : ""}
      ${hasActiveAcCountdown ? `data-ac-deadline="${autoCancel.deadlineDate.getTime()}" data-ac-min="${autoCancel.minPlayers}" data-ac-deadline-label="${escapeHtml(autoCancel.deadlineTimeText)}"` : ""}
      data-confirmed-count="${realConfirmed}"
      data-is-full="${full}"
      data-capacity="${cap}"
      data-slots-left="${left}">
      <div class="meetup-top">
        <div>
          <h3 class="meetup-title">
            ${(m.creator_user_id || m.creator_member_id || !m.organizer_id) ? `<span class="badge pickup-badge" style="margin-right: 6px; font-size: 11px; padding: 2px 6px;">球友自發</span>` : ""}
            ${(m.join_password || m.has_password || m.is_private) ? `<span class="badge" style="margin-right: 6px; font-size: 11px; padding: 2px 6px; background:#fef3c7; color:#92400e; border:1px solid #fde68a;">🔒 私人密碼團</span>` : ""}
            ${isApprovalRequired(m) ? `<span class="badge" style="margin-right: 6px; font-size: 11px; padding: 2px 6px; background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe;">🛡️ 團主審核制</span>` : ""}
            ${autoCancelTagHtml}
            ${escapeHtml(m.name || "未命名活動")}
            ${durationBadgeHtml}
          </h3>
          <p class="muted">
            ${m.address && m.address !== "地點另行公告" ? `
              <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(queryStr)}" target="_blank" rel="noopener noreferrer" class="map-link" title="在地圖中搜尋">
                📍 ${escapeHtml(m.address)}${m.street_address ? ` <span class="street-addr">(${escapeHtml(m.street_address)})</span>` : ""}
              </a>
            ` : "📍 地點另行公告"}
          </p>
        </div>
        <span class="badge ${badgeClass}" ${badgeInlineStyle ? `style="${badgeInlineStyle}"` : ""}>${badgeText}</span>
      </div>
      <div class="info-grid">
        <div class="info" style="grid-column: 1 / -1; display: flex; align-items: center; flex-wrap: wrap; gap: 4px;">
          <strong>發起人</strong>${escapeHtml(m.organizer_name || (!m.organizer_id ? "球友自發" : "球友同樂會"))}${(m.creator_user_id || m.creator_member_id) && currentSystemMember && String(m.creator_user_id || m.creator_member_id) === String(currentSystemMember.id) ? ' <span style="color:var(--primary);font-weight:bold;">(我)</span>' : ''}
        </div>
        ${hasContactBtns ? `<div class="info" style="grid-column: 1 / -1; width: 100%; display: flex; align-items: center; flex-wrap: wrap; gap: 6px; padding: 4px 10px; min-height: 32px; box-sizing: border-box; margin: 0;"><strong style="color: var(--muted); font-size: 11px; margin-right: 4px; white-space: nowrap;">快速前往</strong>${lineContactBtnHtml}${groupBtnHtml}${doorBtnHtml}</div>` : ""}
        <div class="info"><strong>時間</strong>${timeText(m.start_time, m.end_time)}</div>
        <div class="info"><strong>費用</strong>${escapeHtml(formatFeeDisplay(m))}</div>
        <div class="info"><strong>人數</strong>${cap > 0 ? `${displayConfirmed}/${cap} 人` : `${realConfirmed} 人`}</div>
        ${waitlistCount > 0 ? `<div class="info"><strong>備取</strong>${waitlistCount} 人</div>` : ""}
        ${m.coach ? `<div class="info"><strong>教練</strong>${escapeHtml(m.coach)}</div>` : ""}
        ${hasRatingThreshold(m) ? `<div class="info" style="color:#D97706; font-weight:bold;"><strong>戰力門檻</strong>🏆 ${formatRatingMin(m.rating_min)}</div>` : ""}
      </div>
      ${capBarHtml}
      ${autoCancelBannerHtml}
      ${showSessionNote ? `<div class="session-note-banner" style="white-space: pre-line; line-height: 1.4;">📢 <strong>當日公告：</strong>${escapeHtml(String(m.session_notes).trim())}</div>` : ""}
      ${m.notes && String(m.notes).trim() ? (() => {
        const cleanNote = String(m.notes).trim();
        const isLongNote = cleanNote.length > 60 || cleanNote.split("\n").length > 2;
        return `<div class="note ${isLongNote ? 'collapsible-note' : ''}" style="white-space: normal; line-height: 1.4; ${isLongNote ? 'cursor: pointer;' : ''}"><div class="note-content" style="white-space: pre-line; line-height: 1.4; ${isLongNote ? 'display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;' : ''}">${escapeHtml(cleanNote)}</div>${isLongNote ? `<span class="note-toggle-hint" style="display: inline-block; font-size: 11.5px; color: var(--primary, #2563eb); font-weight: 700; margin-top: 2px;">展開完整說明 ▼</span>` : ""}</div>`;
      })() : ""}
      <div class="card-actions-wrapper" style="display:flex;flex-direction:column;gap:8px;margin-top:12px;">
        <div class="card-secondary-actions" style="display:flex;gap:6px;">
          <button class="btn-secondary roster-btn" style="flex:1;height:38px;font-size:13px;">查看名單</button>
          ${m.match_schedule?.courts?.length ? `<button class="btn-secondary schedule-btn" style="flex:1;height:38px;font-size:13px;background:#eff6ff; border-color:var(--primary); color:var(--primary); font-weight:800;">📅 賽程</button>` : ""}
          <button class="btn-ghost share-link-btn" style="height:38px;font-size:12.5px;font-weight:800;padding:0 12px;border:1px solid #e2e8f0;border-radius:10px;" title="複製此活動分享連結">🔗 分享</button>
        </div>
        <div class="card-primary-actions" style="display:flex;gap:6px;width:100%;">
          ${quickSignupBtnHtml}
          <button class="btn-primary signup-btn" ${btnDisabledAttr} style="flex:1;height:42px;font-size:14px;font-weight:900;border-radius:12px;${(!btnDisabledAttr && full) ? "background:#fef3c7;border:1px solid #fde68a;color:#d97706;box-shadow:none;" : ""}">${primaryBtnText}</button>
          <button class="btn-secondary cancel-btn" style="flex:1;height:42px;font-size:14px;background:#fef2f2;border:1px solid #fecaca;color:#dc2626;font-weight:900;border-radius:12px;">✕ 取消</button>
        </div>
      </div>
      <div class="roster" id="roster-${m.id}"></div>
      <div class="schedule" id="schedule-${m.id}"></div>
    </article>`;
  }).join("");

  document.querySelectorAll(".meetup-card").forEach((card) => {
    const id = String(card.dataset.meetupId);
    const meetup = meetups.find((x) => String(x.id) === id);
    card.querySelector(".line-contact-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      handleContactOrganizer(e.currentTarget.dataset.contact);
    });
    card.querySelector(".group-link-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const rawUrl = e.currentTarget.dataset.url;
      if (rawUrl) {
        const targetUrl = rawUrl.startsWith("http") ? rawUrl : "https://" + rawUrl;
        window.open(targetUrl, "_blank");
      }
    });
    card.querySelector(".door-link-btn")?.addEventListener("click", async (e) => {
      e.stopPropagation();
      const btn = e.currentTarget;
      const rawUrl = btn.dataset.url;
      if (!rawUrl) return;

      const doorMatch = rawUrl.match(/\/door(?:\/(\d+))?/i);
      const isHengfuUrl = /hengfu-i\.com/i.test(rawUrl);
      if (doorMatch || isHengfuUrl) {
        const deviceId = doorMatch?.[1] ? Number(doorMatch[1]) : 612;
        if (!confirm("🚪 確定要立即開啟球場大門嗎？（請確認已抵達球館門口）")) return;
        const origText = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = "⏳ 開門中...";
        try {
          const res = await fetch("/api/open-door", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ device_id: deviceId }),
          });
          const data = await res.json();
          if (data.ok) {
            alert("✅ 球場大門已開啟！請直接進入球場。");
          } else {
            alert("❌ 開門失敗：" + (data.error || "請稍後再試"));
          }
        } catch (err) {
          alert("❌ 網路連線失敗，請稍後再試");
        } finally {
          btn.disabled = false;
          btn.innerHTML = origText;
        }
        return;
      }

      const targetUrl = rawUrl.startsWith("http") ? rawUrl : "https://" + rawUrl;
      window.open(targetUrl, "_blank");
    });
    card.querySelector(".collapsible-note")?.addEventListener("click", (e) => {
      const noteEl = e.currentTarget;
      const contentEl = noteEl.querySelector(".note-content");
      const hintEl = noteEl.querySelector(".note-toggle-hint");
      if (!contentEl || !hintEl) return;
      const isExpanded = noteEl.dataset.expanded === "true";
      if (isExpanded) {
        noteEl.dataset.expanded = "false";
        contentEl.style.display = "-webkit-box";
        contentEl.style.webkitLineClamp = "2";
        contentEl.style.webkitBoxOrient = "vertical";
        contentEl.style.overflow = "hidden";
        hintEl.textContent = "展開完整說明 ▼";
      } else {
        noteEl.dataset.expanded = "true";
        contentEl.style.display = "block";
        contentEl.style.webkitLineClamp = "unset";
        contentEl.style.overflow = "visible";
        hintEl.textContent = "收起說明 ▲";
      }
    });
    card.querySelector(".signup-btn")?.addEventListener("click", () => openSignup(meetup));
    card.querySelector(".cancel-btn")?.addEventListener("click", () => openCancel(meetup));
    card.querySelector(".roster-btn")?.addEventListener("click", () => toggleRoster(meetup));
    card.querySelector(".schedule-btn")?.addEventListener("click", () => toggleSchedule(meetup));
    card.querySelector(".quick-signup-btn")?.addEventListener("click", (e) => handleQuickSignup(meetup, e.currentTarget));
    card.querySelector(".share-link-btn")?.addEventListener("click", () => {
      const shareUrl = makeShortShareUrl(meetup.short_id || meetup.id, selectedDate);
      const shareText = formatMeetupShareText(meetup, selectedDate, shareUrl, meetup.display_confirmed_count ?? meetup.confirmed_count);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(shareText).then(() => {
          alert(`🎉 已複製揪團分享資訊與報名連結！可直接貼到 LINE 群組：\n\n${shareText}`);
        }).catch(() => {
          prompt("請複製以下活動分享資訊：", shareText);
        });
      } else {
        prompt("請複製以下活動分享資訊：", shareText);
      }
    });
  });

  // Auto-scroll and auto-open signup modal if meetup_id is passed in URL (supports both short_id and UUID id)
  if (urlMeetupId && !hasHandledUrlMeetup && meetups && meetups.length) {
    const target = meetups.find(
      (x) =>
        String(x.id) === String(urlMeetupId) ||
        (x.short_id !== undefined && x.short_id !== null && String(x.short_id) === String(urlMeetupId))
    );
    if (target) {
      hasHandledUrlMeetup = true;
      setTimeout(() => {
        const card = document.getElementById(`meetup-card-${target.id}`);
        if (card) {
          card.scrollIntoView({ behavior: "smooth", block: "center" });
          card.style.transition = "box-shadow 0.4s ease, border-color 0.4s ease";
          card.style.borderColor = "var(--primary)";
          card.style.boxShadow = "0 0 0 4px rgba(37, 99, 235, 0.4)";
          setTimeout(() => {
            card.style.boxShadow = "";
            card.style.borderColor = "";
          }, 3000);
        }
        const { openDateTime: tOpen, closeDateTime: tClose } = getBookingWindow(target, selectedDate);
        const curNow = new Date();
        const isClosedTarget =
          (tOpen && curNow < tOpen) ||
          (tClose && curNow >= tClose) ||
          ["closed", "ended", "cancelled"].includes(target.status) ||
          ["closed", "ended", "cancelled"].includes(target.session_status);
        if (!isClosedTarget) {
          openSignup(target);
        }
      }, 400);
    }
  }

  if (document.querySelector(".meetup-card[data-open-time], .meetup-card[data-ac-deadline]")) {
    startCountdownTicker();
  }
}

function toggleSchedule(meetup) {
  if (!meetup) return;
  const url = `/schedule?meetup_id=${encodeURIComponent(meetup.id)}&date=${encodeURIComponent(selectedDate)}`;
  const win = window.open(url, "_blank");
  if (!win) {
    window.location.href = url;
  }
}

async function renderRosterIntoElement(el, meetupId, dateStr) {
  if (!el) return;
  el.innerHTML = `<p class="muted">讀取名單中...</p>`;
  try {
    const rows = await fetchRoster(meetupId, dateStr);
    const reservedCount = Number(rows?.reservedCount || 0);
    if (!rows.length && reservedCount <= 0) {
      el.innerHTML = `<p class="muted">目前還沒有人報名。</p>`;
      return;
    }
    const confirmedRows = rows.filter((r) => (r.status || "confirmed") === "confirmed");
    const waitlistRows = rows.filter((r) => r.status === "waitlist");
    const renderPerson = (r, idx) => {
      const countSuffix = (r.people_count > 1) ? ` (+${r.people_count - 1}人)` : '';
      const skillName = skillLabel(r.skill_level, r.is_beginner);
      let skillBadgeStyle = "background: #ecfdf5; color: #059669; border: 1px solid #a7f3d0;"; // default 初階
      if (skillName.startsWith("初階")) {
        skillBadgeStyle = "background: #ecfdf5; color: #059669; border: 1px solid #a7f3d0;";
      } else if (skillName.startsWith("需教學")) {
        skillBadgeStyle = "background: #fffbeb; color: #d97706; border: 1px solid #fde68a;";
      } else if (skillName.startsWith("中階+")) {
        skillBadgeStyle = "background: #eef2ff; color: #4f46e5; border: 1px solid #c7d2fe;";
      } else if (skillName.startsWith("中階")) {
        skillBadgeStyle = "background: #eff6ff; color: #2563eb; border: 1px solid #bfdbfe;";
      } else if (skillName.startsWith("進階")) {
        skillBadgeStyle = "background: #faf5ff; color: #7c3aed; border: 1px solid #e9d5ff;";
      } else if (skillName.startsWith("競技")) {
        skillBadgeStyle = "background: #fff1f2; color: #e11d48; border: 1px solid #fecdd3;";
      }

      const hasDupr = r.rating && !isNaN(Number(r.rating)) && Number(r.rating) > 0 && Number(r.rating) <= 10;
      const rightBadgeHtml = hasDupr
        ? `<span class="pill" style="background: #eff6ff; color: #1d4ed8; border: 1px solid #93c5fd; font-weight: 800; font-size: 11px; padding: 2px 8px; border-radius: 99px;">DUPR ${Number(r.rating).toFixed(2)}</span>`
        : `<span class="pill" style="${skillBadgeStyle}; font-weight: 800; font-size: 11px; padding: 2px 8px; border-radius: 99px;">${escapeHtml(skillName)}</span>`;

      return `
      <div class="person">
        <div class="person-main">
          <div class="person-name">${idx + 1}. ${escapeHtml(r.display_name || r.nickname || "球友")}${countSuffix} ${(r.source === "member" || r.is_member) ? "<span class=\"pill member-pill\" style=\"background:#dbeafe;color:#1e40af;border:1px solid #93c5fd;font-size:10.5px;padding:1px 6px;margin-left:4px;\">會員</span>" : ""}</div>
          ${r.note ? `<div class="person-note">${escapeHtml(r.note)}</div>` : ""}
        </div>
        <div style="display: flex; align-items: center; gap: 6px; flex-shrink: 0;">
          ${rightBadgeHtml}
        </div>
      </div>`;
    };
    const reservedNames = rows?.reservedNames || [];
    const reservedSkills = rows?.reservedSkills || [];
    let reservedRowHtml = "";
    if (reservedCount > 0) {
      const rHtmls = [];
      for (let i = 0; i < reservedCount; i++) {
        const customName = reservedNames[i] || "";
        const customSkill = reservedSkills[i] || "";
        const displayName = customName
          ? `🔒 團主保留：${escapeHtml(customName)}`
          : `🔒 團主保留名額${reservedCount > 1 ? ` (${i + 1})` : ""}`;
        let skillPillHtml = "";
        if (customSkill) {
          const sName = skillLabel(customSkill, false);
          let sStyle = "background: #ecfdf5; color: #059669; border: 1px solid #a7f3d0;";
          if (sName.startsWith("需教學")) {
            sStyle = "background: #fffbeb; color: #d97706; border: 1px solid #fde68a;";
          } else if (sName.startsWith("中階+")) {
            sStyle = "background: #eef2ff; color: #4f46e5; border: 1px solid #c7d2fe;";
          } else if (sName.startsWith("中階")) {
            sStyle = "background: #eff6ff; color: #2563eb; border: 1px solid #bfdbfe;";
          } else if (sName.startsWith("進階")) {
            sStyle = "background: #faf5ff; color: #7c3aed; border: 1px solid #e9d5ff;";
          } else if (sName.startsWith("競技")) {
            sStyle = "background: #fff1f2; color: #e11d48; border: 1px solid #fecdd3;";
          }
          skillPillHtml = `<span class="pill" style="${sStyle}; font-weight: 800; font-size: 11px; padding: 2px 8px; border-radius: 99px;">${escapeHtml(sName)}</span>`;
        }
        rHtmls.push(`
          <div class="person" style="background: #f5f3ff; border-color: #ddd6fe; margin-top: 4px;">
            <div class="person-main">
              <div class="person-name" style="color: #5b21b6; font-weight: 800;">${displayName}</div>
            </div>
            <div style="display: flex; align-items: center; gap: 6px; flex-shrink: 0;">
              <span class="pill" style="background: #ede9fe; color: #5b21b6; border: 1px solid #c4b5fd; font-weight: 800; font-size: 11px; padding: 2px 8px; border-radius: 99px;">團主保留</span>
              ${skillPillHtml}
            </div>
          </div>
        `);
      }
      reservedRowHtml = rHtmls.join("");
    }
    const confirmedListHtml = (confirmedRows.length || reservedCount > 0)
      ? `${confirmedRows.map(renderPerson).join("")}${reservedRowHtml}`
      : `<p class="muted">目前尚無正取。</p>`;
    el.innerHTML = `
      <strong>正取名單 (${confirmedRows.length}${reservedCount > 0 ? `，另團主保留 ${reservedCount} 位` : ""})</strong>
      <div class="roster-list">${confirmedListHtml}</div>
      <strong style="display:block;margin-top:12px;">備取名單 (${waitlistRows.length})</strong>
      <div class="roster-list">${waitlistRows.length ? waitlistRows.map(renderPerson).join("") : `<p class="muted">目前尚無備取。</p>`}</div>`;
  } catch (e) {
    el.innerHTML = `<p class="muted">名單讀取失敗，請稍後再試。</p>`;
  }
}

async function toggleRoster(meetup) {
  const el = $(`roster-${meetup.id}`);
  if (el.classList.contains("show")) { el.classList.remove("show"); return; }
  el.classList.add("show");
  await renderRosterIntoElement(el, meetup.id, selectedDate);
}

function openSignup(meetup, initialPwd = null) {
  const { openDateTime, closeDateTime, autoCancel } = getBookingWindow(meetup, selectedDate);
  const nowCheck = new Date();
  if (openDateTime && nowCheck < openDateTime) {
    alert(`預約尚未開放，開放時間為：${formatShortDateTime(openDateTime)}`);
    return;
  }
  if (
    (closeDateTime && nowCheck >= closeDateTime) ||
    ["closed", "ended", "cancelled"].includes(meetup.status) ||
    ["closed", "ended", "cancelled"].includes(meetup.session_status)
  ) {
    if (autoCancel) {
      const confirmed = Number(meetup.confirmed_count || 0);
      const isAutoCancelled = ["cancelled", "closed"].includes(meetup.status || meetup.session_status) && String(meetup.session_notes || "").includes("自動取消");
      const formed = !isAutoCancelled && confirmed >= autoCancel.minPlayers;
      alert(
        formed
          ? `此場次已於 ${autoCancel.deadlineTimeText} 截止報名（已達 ${autoCancel.minPlayers} 人成團開打）！`
          : `此場次已於 ${autoCancel.deadlineTimeText} 截止報名（未滿 ${autoCancel.minPlayers} 人，本場未成團）！`
      );
    } else {
      alert("此場次已截止報名！");
    }
    return;
  }
  currentMeetup = meetup;
  clearMessage($("formMessage"));
  $("signupForm").reset();
  $("modalTitle").textContent = meetup.name || "我要報名";
  $("modalSubtitle").textContent = `${formatDate(selectedDate)}｜${timeText(meetup.start_time, meetup.end_time)}`;
  
  if ($("modalFeeText")) {
    const methods = Array.isArray(meetup.payment_methods) && meetup.payment_methods.length > 0
      ? meetup.payment_methods.map((pm) => String(pm).trim()).filter(Boolean)
      : ["現金"];
    const pmText = methods.length > 0 ? `｜${methods.join(" / ")}` : "";
    $("modalFeeText").textContent = `${formatFeeDisplay(meetup)}${pmText}`;
  }
  const memberFeeBadge = $("modalMemberFeeBadge");
  const memberFeeTextEl = $("modalMemberFeeText");
  if (memberFeeBadge && memberFeeTextEl) {
    const memberFeeLabel = getMemberFeeDisplay(meetup);
    if (memberFeeLabel) {
      memberFeeTextEl.textContent = memberFeeLabel;
      memberFeeBadge.style.display = "inline-flex";
    } else {
      memberFeeTextEl.textContent = "--";
      memberFeeBadge.style.display = "none";
    }
  }
  if ($("modalAddressText")) {
    const loc = [meetup.city, meetup.address].filter(Boolean).join(" ");
    $("modalAddressText").textContent = loc ? `${loc}${meetup.street_address ? ` (${meetup.street_address})` : ""}` : "地點另行公告";
    const addrBadge = $("modalAddressBadge");
    if (addrBadge) {
      if (meetup.address && meetup.address !== "地點另行公告") {
        const queryStr = [meetup.city, meetup.street_address || meetup.address].filter(Boolean).join(" ");
        addrBadge.style.cursor = "pointer";
        addrBadge.title = "點擊開啟 Google 地圖導航";
        addrBadge.onclick = () => {
          window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(queryStr)}`, "_blank");
        };
      } else {
        addrBadge.style.cursor = "default";
        addrBadge.title = "";
        addrBadge.onclick = null;
      }
    }
  }

  const effectiveLineId = meetup.line_id || meetup.organizer?.line_id || null;
  const effectiveGroupUrl = meetup.group_url || null;
  const effectiveDoorUrl = meetup.door_url || null;

  const modalLineBtn = $("modalLineContactBtn");
  if (modalLineBtn) {
    if (effectiveLineId) {
      modalLineBtn.style.display = "inline-flex";
      modalLineBtn.onclick = () => handleContactOrganizer(effectiveLineId);
    } else {
      modalLineBtn.style.display = "none";
      modalLineBtn.onclick = null;
    }
  }

  const modalGroupBtn = $("modalGroupLinkBtn");
  if (modalGroupBtn) {
    if (effectiveGroupUrl) {
      modalGroupBtn.style.display = "inline-flex";
      modalGroupBtn.onclick = () => {
        const rawUrl = String(effectiveGroupUrl).trim();
        const targetUrl = rawUrl.startsWith("http") ? rawUrl : "https://" + rawUrl;
        window.open(targetUrl, "_blank");
      };
    } else {
      modalGroupBtn.style.display = "none";
      modalGroupBtn.onclick = null;
    }
  }

  const modalDoorBtn = $("modalDoorLinkBtn");
  if (modalDoorBtn) {
    if (effectiveDoorUrl) {
      modalDoorBtn.style.display = "inline-flex";
      modalDoorBtn.onclick = async () => {
        const rawUrl = String(effectiveDoorUrl).trim();
        const doorMatch = rawUrl.match(/\/door(?:\/(\d+))?/i);
        const isHengfuUrl = /hengfu-i\.com/i.test(rawUrl);
        if (doorMatch || isHengfuUrl) {
          const deviceId = doorMatch?.[1] ? Number(doorMatch[1]) : 612;
          if (!confirm("🚪 確定要立即開啟球場大門嗎？（請確認已抵達球館門口）")) return;
          const origText = modalDoorBtn.innerHTML;
          modalDoorBtn.disabled = true;
          modalDoorBtn.innerHTML = "⏳ 開門中...";
          try {
            const res = await fetch("/api/open-door", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ device_id: deviceId }),
            });
            const data = await res.json();
            if (data.ok) {
              alert("✅ 球場大門已開啟！請直接進入球場。");
            } else {
              alert("❌ 開門失敗：" + (data.error || "請稍後再試"));
            }
          } catch (err) {
            alert("❌ 網路連線失敗，請稍後再試");
          } finally {
            modalDoorBtn.disabled = false;
            modalDoorBtn.innerHTML = origText;
          }
          return;
        }
        const targetUrl = rawUrl.startsWith("http") ? rawUrl : "https://" + rawUrl;
        window.open(targetUrl, "_blank");
      };
    } else {
      modalDoorBtn.style.display = "none";
      modalDoorBtn.onclick = null;
    }
  }

  const modalContactRow = $("modalContactButtonsRow");
  if (modalContactRow) {
    modalContactRow.style.display = (effectiveLineId || effectiveGroupUrl || effectiveDoorUrl) ? "flex" : "none";
  }
  const cap = meetup.capacity_override ?? meetup.capacity ?? 0;
  const realConfirmed = Number(meetup.confirmed_count || 0);
  const displayConfirmed = Number(meetup.display_confirmed_count ?? (cap > 0 ? Math.min(realConfirmed, cap) : realConfirmed));
  const waitlistCount = Number(meetup.waitlist_count || 0);
  const left = Math.max(0, cap - realConfirmed);
  const full = (cap > 0 && left <= 0) || meetup.status === "full" || meetup.session_status === "full";

  const modalAcBadge = $("modalAutoCancelBadge");
  if (modalAcBadge) {
    if (autoCancel) {
      const formed = realConfirmed >= autoCancel.minPlayers;
      modalAcBadge.style.display = "inline-flex";
      if (formed) {
        modalAcBadge.style.background = "#ecfdf5";
        modalAcBadge.style.color = "#059669";
        modalAcBadge.style.borderColor = "#a7f3d0";
        modalAcBadge.textContent = `✅ ${autoCancel.deadlineTimeText} 截止｜滿 ${autoCancel.minPlayers} 人成團（目前已達標成團🎉）`;
      } else if (realConfirmed > 0) {
        modalAcBadge.style.background = "#fff7ed";
        modalAcBadge.style.color = "#c2410c";
        modalAcBadge.style.borderColor = "#fed7aa";
        modalAcBadge.textContent = `⏳ ${autoCancel.deadlineTimeText} 截止｜滿 ${autoCancel.minPlayers} 人成團（目前 ${realConfirmed} 人，還差 ${autoCancel.minPlayers - realConfirmed} 人！）`;
      } else {
        modalAcBadge.style.background = "#fff7ed";
        modalAcBadge.style.color = "#c2410c";
        modalAcBadge.style.borderColor = "#fed7aa";
        modalAcBadge.textContent = `⏳ ${autoCancel.deadlineTimeText} 截止｜滿 ${autoCancel.minPlayers} 人成團`;
      }
    } else {
      modalAcBadge.style.display = "none";
      modalAcBadge.textContent = "";
    }
  }

  const rosterBaseLabel = cap > 0
    ? `📋 目前 ${displayConfirmed}/${cap} 人${waitlistCount > 0 ? `（備取 ${waitlistCount}）` : full ? "（已額滿・可備取）" : `（剩 ${left} 名額）`}`
    : `📋 目前已報名 ${realConfirmed} 人`;

  const rosterToggleBtn = $("modalRosterToggleBtn");
  const rosterSummaryEl = $("modalRosterSummaryText");
  const rosterArrowEl = $("modalRosterArrow");
  const rosterListWrap = $("modalRosterListWrap");
  if (rosterSummaryEl) {
    rosterSummaryEl.textContent = `${rosterBaseLabel}・點擊查看名單`;
  }
  if (rosterArrowEl) {
    rosterArrowEl.textContent = "▾";
  }
  if (rosterListWrap) {
    rosterListWrap.style.display = "none";
    rosterListWrap.innerHTML = "";
  }
  if (rosterToggleBtn && rosterListWrap) {
    rosterToggleBtn.onclick = async () => {
      const isOpen = rosterListWrap.style.display === "block";
      if (isOpen) {
        rosterListWrap.style.display = "none";
        if (rosterArrowEl) rosterArrowEl.textContent = "▾";
        if (rosterSummaryEl) rosterSummaryEl.textContent = `${rosterBaseLabel}・點擊查看名單`;
      } else {
        rosterListWrap.style.display = "block";
        if (rosterArrowEl) rosterArrowEl.textContent = "▴";
        if (rosterSummaryEl) rosterSummaryEl.textContent = `${rosterBaseLabel}・點擊收起名單`;
        await renderRosterIntoElement(rosterListWrap, meetup.id, selectedDate);
      }
    };
  }

  const sessionNoteBox = $("modalSessionNoteBox");
  const sessionNoteText = $("modalSessionNoteText");
  if (sessionNoteBox && sessionNoteText) {
    if (meetup.session_notes && String(meetup.session_notes).trim()) {
      sessionNoteText.style.whiteSpace = "pre-line";
      sessionNoteText.textContent = String(meetup.session_notes).trim();
      sessionNoteBox.style.display = "block";
    } else {
      sessionNoteText.textContent = "";
      sessionNoteBox.style.display = "none";
    }
  }

  const notesBox = $("modalNotesBox");
  const notesText = $("modalNotesText");
  const notesToggleHint = $("modalNotesToggleHint");
  const noteParts = [];
  if (meetup.notes && String(meetup.notes).trim()) {
    noteParts.push(String(meetup.notes).trim());
  }
  if (meetup.weekday_notes && String(meetup.weekday_notes).trim()) {
    noteParts.push(String(meetup.weekday_notes).trim());
  }
  const fullNotes = noteParts.join("\n\n");
  if (notesBox && notesText) {
    if (fullNotes && fullNotes.trim()) {
      const cleanNotes = fullNotes.trim();
      const isLongModalNote = cleanNotes.length > 50 || cleanNotes.split("\n").length > 2;
      notesText.style.whiteSpace = "pre-line";
      notesText.innerHTML = `<strong style="color: var(--accent, #10b981);">📝 開團備註說明：</strong>${escapeHtml(cleanNotes)}`;
      notesBox.style.display = "block";

      if (isLongModalNote) {
        notesBox.style.cursor = "pointer";
        notesText.style.display = "-webkit-box";
        notesText.style.webkitLineClamp = "2";
        notesText.style.webkitBoxOrient = "vertical";
        notesText.style.overflow = "hidden";
        if (notesToggleHint) {
          notesToggleHint.style.display = "block";
          notesToggleHint.textContent = "展開完整說明 ▼";
        }
        let expanded = false;
        notesBox.onclick = () => {
          expanded = !expanded;
          if (expanded) {
            notesText.style.display = "block";
            notesText.style.webkitLineClamp = "unset";
            notesText.style.overflow = "visible";
            if (notesToggleHint) notesToggleHint.textContent = "收起說明 ▲";
          } else {
            notesText.style.display = "-webkit-box";
            notesText.style.webkitLineClamp = "2";
            notesText.style.webkitBoxOrient = "vertical";
            notesText.style.overflow = "hidden";
            if (notesToggleHint) notesToggleHint.textContent = "展開完整說明 ▼";
          }
        };
      } else {
        notesBox.style.cursor = "default";
        notesBox.onclick = null;
        notesText.style.display = "block";
        notesText.style.webkitLineClamp = "unset";
        notesText.style.overflow = "visible";
        if (notesToggleHint) notesToggleHint.style.display = "none";
      }
    } else {
      notesBox.style.display = "none";
    }
  }
  
  $("nickname").value = "";
  $("phone").value = "";
  if ($("skillLevel")) $("skillLevel").value = "beginner";
  $("nickname").readOnly = false;
  $("phone").readOnly = false;
  
  const peopleCountLabel = $("peopleCount")?.closest("label");
  if (peopleCountLabel) {
    peopleCountLabel.style.display = "none";
  }
  
  const ratingWarningEl = $("ratingLimitWarning");
  if (ratingWarningEl) {
    if (isApprovalRequired(meetup)) {
      ratingWarningEl.style.display = "block";
      ratingWarningEl.innerHTML = `🛡️ <b>本場次採團主審核制</b>：送出報名後將統一先排入<b>「備取名單（待審核）」</b>，待團主審核通過後即轉為正取！`;
    } else if (hasRatingThreshold(meetup)) {
      const ratingLabel = formatRatingMin(meetup.rating_min);
      ratingWarningEl.style.display = "block";
      ratingWarningEl.innerHTML = `🏆 <b>本場次設有戰力門檻</b>：報名門檻需達 <b>${ratingLabel}</b>。<br/>若您的戰力未達限制，報名送出後會<b>自動加入「彈性候補」</b>，待場主審核後即可轉為正取！`;
    } else {
      ratingWarningEl.style.display = "none";
    }
  }

  const pwdRow = $("signupPasswordRow");
  if (pwdRow) {
    if (meetup.join_password || meetup.has_password || meetup.is_private) {
      pwdRow.style.display = "block";
      if ($("signupPassword")) $("signupPassword").value = initialPwd || "";
    } else {
      pwdRow.style.display = "none";
      if ($("signupPassword")) $("signupPassword").value = "";
    }
  }

  const submitBtnEl = $("submitBtn");
  if (submitBtnEl) {
    const reqApproval = isApprovalRequired(meetup);
    const btnLabel = reqApproval
      ? "送出報名（團主審核制・先排備取）"
      : full
      ? "加入備取（目前正取已滿）"
      : cap > 0
      ? `確認報名（尚餘 ${left} 名額）`
      : "確認報名";
    submitBtnEl.textContent = btnLabel;
    submitBtnEl.dataset.defaultText = btnLabel;
    submitBtnEl.style.background = (full && !reqApproval) ? "#fef3c7" : "";
    submitBtnEl.style.border = (full && !reqApproval) ? "1px solid #fde68a" : "";
    submitBtnEl.style.color = (full && !reqApproval) ? "#d97706" : "";
    submitBtnEl.style.boxShadow = (full && !reqApproval) ? "none" : "";
  }

  setModalVisible($("signupModal"), true);
}
function closeSignup() { setModalVisible($("signupModal"), false); currentMeetup = null; }
function openCancel(meetup) {
  currentMeetup = meetup;
  clearMessage($("cancelMessage"));
  $("cancelForm").reset();
  $("cancelFormSecondStep").style.display = "none";
  $("queryResultText").textContent = "";
  if ($("guestPromoteBtn")) $("guestPromoteBtn").style.display = "none";
  const baseText = `${meetup.name || "活動"}｜${formatDate(selectedDate)}｜一般報名可在此查詢、取消或轉正；固定會員可登記請假。`;
  
  const blockCheck = isCancelBlocked(meetup, selectedDate);
  if (blockCheck.blocked) {
    $("cancelSubtitle").textContent = `${baseText}｜提醒：${blockCheck.reason}`;
    $("queryCancelBtn").disabled = true;
    $("cancelSubmitBtn").disabled = true;
    $("cancelSubmitBtn").textContent = "不可線上取消";
    setMessage($("cancelMessage"), blockCheck.reason, false);
  } else {
    $("cancelSubtitle").textContent = baseText;
    $("queryCancelBtn").disabled = false;
    $("cancelSubmitBtn").disabled = false;
    $("cancelSubmitBtn").textContent = "取消預約";
    if (currentSystemMember?.phone && validatePhone(cleanPhone(currentSystemMember.phone))) {
      $("cancelPhone").value = cleanPhone(currentSystemMember.phone);
      handleQueryCancel();
    }
  }
  setModalVisible($("cancelModal"), true);
}
function closeCancel() { setModalVisible($("cancelModal"), false); currentMeetup = null; }

function setModalVisible(el, visible) {
  if (!el) return;
  if (visible) {
    el.classList.add("show");
    document.body.classList.add("modal-open");
  } else {
    el.classList.remove("show");
    if (!document.querySelector(".modal.show")) {
      document.body.classList.remove("modal-open");
    }
  }
}

function initPickupModal() {
  const citySelect = $("pickupCity");
  if (citySelect && citySelect.options.length <= 1) {
    citySelect.innerHTML = taiwanCities.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
    if (selectedCity && selectedCity !== "all") {
      citySelect.value = selectedCity;
    } else {
      citySelect.value = "台中市";
    }
  }
  const editCitySelect = $("editPickupCity");
  if (editCitySelect && editCitySelect.options.length <= 1) {
    editCitySelect.innerHTML = taiwanCities.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
  }
  if ($("pickupLineId") && !$("pickupLineId").value) {
    try {
      const savedLineId = localStorage.getItem("last_pickup_line_id");
      if (savedLineId) $("pickupLineId").value = savedLineId;
    } catch (_) {}
  }
  if ($("pickupGroupUrl") && !$("pickupGroupUrl").value) {
    try {
      const savedGroupUrl = localStorage.getItem("last_pickup_group_url");
      if (savedGroupUrl) $("pickupGroupUrl").value = savedGroupUrl;
    } catch (_) {}
  }
  if ($("pickupDoorUrl") && !$("pickupDoorUrl").value) {
    try {
      const savedDoorUrl = localStorage.getItem("last_pickup_door_url");
      if (savedDoorUrl) $("pickupDoorUrl").value = savedDoorUrl;
    } catch (_) {}
  }
}

function openEditPickupModal(m) {
  if (!m) return;
  initPickupModal();
  let addr = m.address || "";
  let streetAddr = m.street_address || "";
  if (!streetAddr && addr.includes("(") && addr.endsWith(")")) {
    const match = addr.match(/^(.*?)\s*\((.*?)\)$/);
    if (match) {
      addr = match[1].trim();
      streetAddr = match[2].trim();
    }
  }

  if ($("editPickupId")) $("editPickupId").value = m.id;
  if ($("editPickupName")) $("editPickupName").value = m.name || "";
  if ($("editPickupDate")) $("editPickupDate").value = m.start_date || m.one_off_date || "";
  if ($("editPickupCity")) $("editPickupCity").value = m.city || "台中市";
  if ($("editPickupStartTime")) $("editPickupStartTime").value = m.start_time ? m.start_time.slice(0, 5) : "14:00";
  if ($("editPickupEndTime")) $("editPickupEndTime").value = m.end_time ? m.end_time.slice(0, 5) : "16:00";
  if ($("editPickupAddress")) $("editPickupAddress").value = addr;
  if ($("editPickupStreetAddress")) $("editPickupStreetAddress").value = streetAddr;
  if ($("editPickupCapacity")) $("editPickupCapacity").value = m.capacity || 4;

  let displayFee = "";
  if (m.guest_fee !== null && m.guest_fee !== undefined) {
    const gNum = Number(m.guest_fee);
    if (gNum === 0) displayFee = "0";
    else if (!isNaN(gNum) && gNum > 0) displayFee = String(gNum);
    else displayFee = "";
  } else if (m.fee) {
    if (m.fee === "免費" || m.fee === "0") displayFee = "0";
    else if (m.fee === "場租平分") displayFee = "";
    else displayFee = m.fee;
  }
  if ($("editPickupFee")) $("editPickupFee").value = displayFee;
  const editPmMethods = Array.isArray(m.payment_methods) && m.payment_methods.length > 0 ? m.payment_methods : ["現金"];
  document.querySelectorAll('input[name="editPickupPaymentMethod"]').forEach((cb) => {
    cb.checked = editPmMethods.includes(cb.value);
  });
  if ($("editPickupNotes")) $("editPickupNotes").value = m.notes || "";
  if ($("editPickupLineId")) $("editPickupLineId").value = m.line_id || "";
  if ($("editPickupGroupUrl")) $("editPickupGroupUrl").value = m.group_url || "";
  if ($("editPickupDoorUrl")) $("editPickupDoorUrl").value = m.door_url || "";
  if ($("editPickupJoinPassword")) $("editPickupJoinPassword").value = m.join_password || "";

  const editAcCheckbox = $("editPickupHasAutoCancel");
  const editAcWrap = $("editPickupAutoCancelWrap");
  const editAcCfg = parseAutoCancel(m, m.start_date || m.one_off_date || "");
  if (editAcCheckbox && editAcWrap) {
    editAcCheckbox.checked = Boolean(editAcCfg);
    editAcWrap.style.display = editAcCfg ? "block" : "none";
    if ($("editPickupAutoCancelHours")) $("editPickupAutoCancelHours").value = editAcCfg ? String(editAcCfg.hours) : "";
    if ($("editPickupAutoCancelMin")) $("editPickupAutoCancelMin").value = editAcCfg ? String(editAcCfg.minPlayers) : "";
    editAcCheckbox.onchange = () => {
      editAcWrap.style.display = editAcCheckbox.checked ? "block" : "none";
      if (editAcCheckbox.checked) {
        if ($("editPickupAutoCancelHours") && !$("editPickupAutoCancelHours").value) $("editPickupAutoCancelHours").value = "2";
        if ($("editPickupAutoCancelMin") && !$("editPickupAutoCancelMin").value) $("editPickupAutoCancelMin").value = "4";
        $("editPickupAutoCancelHours")?.focus();
      }
    };
  }

  clearMessage($("editPickupMessage"));
  setModalVisible($("editPickupModal"), true);
}

function closeEditPickupModal() {
  setModalVisible($("editPickupModal"), false);
}

function openPickupRosterModal(meetup) {
  if (!meetup) return;
  const modal = $("pickupRosterModal");
  if (!modal) return;

  const titleEl = $("pickupRosterModalTitle");
  const subEl = $("pickupRosterModalSubtitle");
  const listEl = $("pickupRosterModalList");
  const msgEl = $("pickupRosterMessage");
  if (msgEl) clearMessage(msgEl);

  if (titleEl) titleEl.textContent = `👥 名單管理：${meetup.name || "自揪活動"}`;
  if (subEl) subEl.textContent = `日期：${meetup.start_date || ""} ｜ 人數上限：${meetup.capacity || 0} 人`;
  if (listEl) listEl.innerHTML = `<p style="color: var(--muted); text-align: center; padding: 20px;">載入名單中...</p>`;

  setModalVisible(modal, true);

  renderPickupRosterList(meetup);
}

function closePickupRosterModal() {
  setModalVisible($("pickupRosterModal"), false);
}

async function renderPickupRosterList(meetup) {
  const listEl = $("pickupRosterModalList");
  const msgEl = $("pickupRosterMessage");
  if (!listEl) return;

  try {
    const { data: parts, error } = await client
      .from("session_participants")
      .select("id, session_id, user_id, status, people_count, note, created_at, user:users(id, name, phone, rating)")
      .eq("session_id", meetup.session_id)
      .neq("status", "cancelled")
      .order("created_at", { ascending: true });

    if (error) throw error;

    const participants = parts || [];
    const confirmed = participants.filter(p => p.status === "confirmed");
    const waitlist = participants.filter(p => p.status === "waitlist");

    const totalConfirmedPeople = confirmed.reduce((sum, p) => sum + (Number(p.people_count) || 1), 0);
    const subEl = $("pickupRosterModalSubtitle");
    if (subEl) {
      subEl.textContent = `日期：${meetup.start_date || ""} ｜ 正取：${totalConfirmedPeople}/${meetup.capacity || 0} 人 ${waitlist.length > 0 ? `(備取 ${waitlist.length} 人)` : ""}`;
    }

    let copyText = `【${meetup.name || "自揪活動"}】${meetup.start_date || ""} 名單：\n`;
    copyText += `--- 正取 (${totalConfirmedPeople}/${meetup.capacity || 0}人) ---\n`;
    if (confirmed.length) {
      copyText += confirmed.map((p, idx) => {
        const count = p.people_count || 1;
        return `${idx + 1}. ${p.user?.name || "球友"}${count > 1 ? ` (+${count - 1}人)` : ""}`;
      }).join("\n");
    } else {
      copyText += "(無)\n";
    }
    if (waitlist.length) {
      copyText += `\n--- 備取 (${waitlist.length}人) ---\n`;
      copyText += waitlist.map((p, idx) => {
        const count = p.people_count || 1;
        return `備${idx + 1}. ${p.user?.name || "球友"}${count > 1 ? ` (+${count - 1}人)` : ""}`;
      }).join("\n");
    }

    const copyBtn = $("copyPickupRosterModalBtn");
    if (copyBtn) {
      copyBtn.onclick = () => {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(copyText).then(() => {
            alert("📋 已複製活動名單到剪貼簿！可直接貼至 LINE 群組。");
          }).catch(() => {
            prompt("請手動複製以下名單：", copyText);
          });
        } else {
          prompt("請手動複製以下名單：", copyText);
        }
      };
    }

    if (participants.length === 0) {
      listEl.innerHTML = `
        <div style="text-align: center; padding: 30px; color: var(--muted);">
          <div style="font-size: 32px; margin-bottom: 8px;">📭</div>
          <p style="font-size: 14px; font-weight: 700;">目前尚無人報名</p>
        </div>
      `;
      return;
    }

    let html = "";

    // 1. 正取名單
    html += `
      <div style="margin-bottom: 6px;">
        <div style="font-size: 13px; font-weight: 900; color: #15803d; margin-bottom: 8px; display: flex; align-items: center; gap: 4px;">
          <span>✅ 正取名單 (${totalConfirmedPeople}/${meetup.capacity || 0}人)</span>
        </div>
        <div style="display: flex; flex-direction: column; gap: 8px;">
    `;

    if (confirmed.length === 0) {
      html += `<p style="color: var(--muted); font-size: 13px; margin: 0 0 10px 4px;">(目前無正取人員)</p>`;
    } else {
      confirmed.forEach((p, idx) => {
        const isCreator = String(p.user_id) === String(currentSystemMember?.id);
        const userName = p.user?.name || "球友";
        const count = p.people_count || 1;
        const countBadge = count > 1 ? `<span style="background: #e0f2fe; color: #0369a1; font-size: 11px; font-weight: 800; padding: 1px 6px; border-radius: 999px;">${count}人</span>` : "";
        const uRating = Number(p.user?.rating);
        const duprBadge = (uRating && !isNaN(uRating) && uRating > 0 && uRating <= 10)
          ? `<span style="background: #eff6ff; color: #1d4ed8; border: 1px solid #93c5fd; font-size: 11px; font-weight: 800; padding: 1px 6px; border-radius: 999px;">DUPR ${uRating.toFixed(2)}</span>`
          : "";

        html += `
          <div style="display: flex; justify-content: space-between; align-items: center; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 14px;">
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <span style="font-weight: 900; font-size: 13px; color: var(--muted); width: 20px;">${idx + 1}.</span>
              <strong style="font-size: 14px; color: var(--text);">${escapeHtml(userName)}</strong>
              ${countBadge}
              ${duprBadge}
              ${isCreator ? `<span style="background: #fef3c7; color: #92400e; font-size: 11px; font-weight: 800; padding: 1px 7px; border-radius: 999px; border: 1px solid #fde68a;">👑 發起人</span>` : ""}
            </div>
            <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              ${isCreator ? `
                <div style="display: flex; align-items: center; gap: 4px; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 6px; padding: 2px 6px;">
                  <span style="font-size: 11px; color: #64748b; font-weight: 700;">攜伴含本人</span>
                  <button type="button" class="adjust-pickup-count-btn" data-part-id="${p.id}" data-new-count="${Math.max(1, count - 1)}" ${count <= 1 ? "disabled" : ""} style="width: 22px; height: 22px; border: 1px solid #e2e8f0; border-radius: 4px; background: #f8fafc; font-weight: 900; cursor: pointer; color: #334155;">-</button>
                  <span style="font-size: 12px; font-weight: 900; min-width: 24px; text-align: center; color: #0f172a;">${count}人</span>
                  <button type="button" class="adjust-pickup-count-btn" data-part-id="${p.id}" data-new-count="${count + 1}" style="width: 22px; height: 22px; border: 1px solid #e2e8f0; border-radius: 4px; background: #f8fafc; font-weight: 900; cursor: pointer; color: #334155;">+</button>
                </div>
              ` : `
                <button type="button" class="btn-ghost demote-pickup-member-btn" data-part-id="${p.id}" data-name="${escapeHtml(userName)}" style="font-size: 12px; height: 28px; padding: 0 9px; border-radius: 6px; font-weight: 800; color: #b45309; border: 1px solid #fcd34d; background: #fffbeb; cursor: pointer;">
                  ⬇️ 改備取
                </button>
                <button type="button" class="btn-ghost remove-pickup-member-btn" data-part-id="${p.id}" data-name="${escapeHtml(userName)}" data-count="${count}" style="font-size: 12px; height: 28px; padding: 0 9px; border-radius: 6px; font-weight: 800; color: #dc2626; border: 1px solid #fca5a5; background: #fff5f5; cursor: pointer;">
                  🗑️ 移除
                </button>
              `}
            </div>
          </div>
        `;
      });
    }

    html += `</div></div>`;

    // 2. 備取名單
    if (waitlist.length > 0) {
      html += `
        <div style="margin-top: 10px;">
          <div style="font-size: 13px; font-weight: 900; color: #d97706; margin-bottom: 8px;">
            ⏳ 候補名單 (${waitlist.length}人)
          </div>
          <div style="display: flex; flex-direction: column; gap: 8px;">
      `;

      waitlist.forEach((p, idx) => {
        const userName = p.user?.name || "球友";
        const count = p.people_count || 1;
        const countBadge = count > 1 ? `<span style="background: #e0f2fe; color: #0369a1; font-size: 11px; font-weight: 800; padding: 1px 6px; border-radius: 999px;">${count}人</span>` : "";
        const uRating = Number(p.user?.rating);
        const duprBadge = (uRating && !isNaN(uRating) && uRating > 0 && uRating <= 10)
          ? `<span style="background: #eff6ff; color: #1d4ed8; border: 1px solid #93c5fd; font-size: 11px; font-weight: 800; padding: 1px 6px; border-radius: 999px;">DUPR ${uRating.toFixed(2)}</span>`
          : "";

        html += `
          <div style="display: flex; justify-content: space-between; align-items: center; background: #fffbeb; border: 1px solid #fef3c7; border-radius: 10px; padding: 10px 14px;">
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <span style="font-weight: 900; font-size: 13px; color: #b45309; width: 24px;">備${idx + 1}.</span>
              <strong style="font-size: 14px; color: var(--text);">${escapeHtml(userName)}</strong>
              ${countBadge}
              ${duprBadge}
            </div>
            <div style="display: flex; align-items: center; gap: 6px;">
              <button type="button" class="btn-ghost promote-pickup-member-btn" data-part-id="${p.id}" data-name="${escapeHtml(userName)}" data-count="${count}" style="font-size: 12px; height: 28px; padding: 0 9px; border-radius: 6px; font-weight: 800; color: #15803d; border: 1px solid #86efac; background: #f0fdf4; cursor: pointer;">
                ⬆️ 轉正取
              </button>
              <button type="button" class="btn-ghost remove-pickup-member-btn" data-part-id="${p.id}" data-name="${escapeHtml(userName)}" data-count="${count}" style="font-size: 12px; height: 28px; padding: 0 9px; border-radius: 6px; font-weight: 800; color: #dc2626; border: 1px solid #fca5a5; background: #fff; cursor: pointer;">
                🗑️ 移除
              </button>
            </div>
          </div>
        `;
      });

      html += `</div></div>`;
    }

    listEl.innerHTML = html;

    // 綁定調整發起人攜伴人數按鈕事件
    listEl.querySelectorAll(".adjust-pickup-count-btn").forEach(btn => {
      btn.addEventListener("click", async () => {
        const partId = btn.dataset.partId;
        const newCount = Number(btn.dataset.newCount);
        if (!newCount || newCount < 1) return;
        try {
          btn.disabled = true;
          if (msgEl) clearMessage(msgEl);
          const res = await fetch("/api/remove-pickup-participant", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              creator_user_id: currentSystemMember.id,
              participant_id: partId,
              meetup_id: meetup.id,
              action: "update_count",
              people_count: newCount
            })
          });
          const data = await res.json();
          if (!res.ok || !data.ok) throw new Error(data.error || "調整人數失敗");
          if (msgEl) {
            let msg = `✅ ${data.message || "已更新人數"}`;
            if (data.promoted) msg += `，候補球友「${data.promoted.name}」已自動遞補為正取！`;
            setMessage(msgEl, msg, true);
          }
          await renderPickupRosterList(meetup);
          if (typeof loadMemberDashboard === "function") loadMemberDashboard().catch(() => {});
        } catch (err) {
          alert(err.message || "調整人數失敗");
          btn.disabled = false;
        }
      });
    });

    // 綁定「轉正取」按鈕事件
    listEl.querySelectorAll(".promote-pickup-member-btn").forEach(btn => {
      btn.addEventListener("click", async () => {
        const partId = btn.dataset.partId;
        const userName = btn.dataset.name;
        const count = btn.dataset.count;
        if (!confirm(`確定要將候補球友「${userName}」(${count}人) 轉為正取，並發送遞補通知嗎？`)) return;
        try {
          btn.disabled = true;
          btn.textContent = "處理中...";
          if (msgEl) clearMessage(msgEl);
          const res = await fetch("/api/remove-pickup-participant", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              creator_user_id: currentSystemMember.id,
              participant_id: partId,
              meetup_id: meetup.id,
              action: "promote"
            })
          });
          const data = await res.json();
          if (!res.ok || !data.ok) throw new Error(data.error || "轉正取失敗");
          if (msgEl) setMessage(msgEl, `✅ ${data.message}`, true);
          await renderPickupRosterList(meetup);
          if (typeof loadMemberDashboard === "function") loadMemberDashboard().catch(() => {});
        } catch (err) {
          alert(err.message || "轉正取失敗");
          btn.disabled = false;
          btn.textContent = "⬆️ 轉正取";
        }
      });
    });

    // 綁定「改備取」按鈕事件
    listEl.querySelectorAll(".demote-pickup-member-btn").forEach(btn => {
      btn.addEventListener("click", async () => {
        const partId = btn.dataset.partId;
        const userName = btn.dataset.name;
        if (!confirm(`確定要將正取球友「${userName}」改為候補嗎？`)) return;
        try {
          btn.disabled = true;
          btn.textContent = "處理中...";
          if (msgEl) clearMessage(msgEl);
          const res = await fetch("/api/remove-pickup-participant", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              creator_user_id: currentSystemMember.id,
              participant_id: partId,
              meetup_id: meetup.id,
              action: "demote"
            })
          });
          const data = await res.json();
          if (!res.ok || !data.ok) throw new Error(data.error || "改備取失敗");
          if (msgEl) setMessage(msgEl, `✅ ${data.message}`, true);
          await renderPickupRosterList(meetup);
          if (typeof loadMemberDashboard === "function") loadMemberDashboard().catch(() => {});
        } catch (err) {
          alert(err.message || "改備取失敗");
          btn.disabled = false;
          btn.textContent = "⬇️ 改備取";
        }
      });
    });

    // 綁定移除按鈕事件
    listEl.querySelectorAll(".remove-pickup-member-btn").forEach(btn => {
      btn.addEventListener("click", async () => {
        const partId = btn.dataset.partId;
        const userName = btn.dataset.name;
        const count = btn.dataset.count;
        if (!confirm(`確定要將「${userName}」(${count}人) 從本自揪團名單中移除嗎？\n移除後名額將自動釋出，若有候補將自動遞補。`)) {
          return;
        }

        try {
          btn.disabled = true;
          btn.textContent = "移除中...";
          if (msgEl) clearMessage(msgEl);

          const res = await fetch("/api/remove-pickup-participant", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              creator_user_id: currentSystemMember.id,
              participant_id: partId,
              meetup_id: meetup.id,
              action: "remove"
            })
          });

          const data = await res.json();
          if (!res.ok || !data.ok) throw new Error(data.error || "移除失敗");

          if (msgEl) {
            let msg = `✅ ${data.message || "已成功移除報名人員"}`;
            if (data.promoted) msg += `，候補球友「${data.promoted.name}」已自動遞補為正取！`;
            setMessage(msgEl, msg, true);
          }

          // 重新整理名單
          await renderPickupRosterList(meetup);
          // 重新載入儀表板自揪團列表以更新人數
          if (typeof loadMemberDashboard === "function") {
            loadMemberDashboard().catch(() => {});
          }
        } catch (err) {
          alert("移除失敗：" + (err.message || String(err)));
          btn.disabled = false;
          btn.textContent = "🗑️ 移除";
        }
      });
    });

  } catch (err) {
    listEl.innerHTML = `<p style="color: var(--red); text-align: center; padding: 20px;">載入名單失敗：${escapeHtml(err.message || String(err))}</p>`;
  }
}

async function handleUpdatePickup(e) {
  e.preventDefault();
  if (!currentUser || !currentSystemMember) {
    return setMessage($("editPickupMessage"), "請先登入會員", false);
  }
  const meetupId = $("editPickupId")?.value;
  const name = $("editPickupName")?.value?.trim();
  const city = $("editPickupCity")?.value;
  const startTime = $("editPickupStartTime")?.value;
  const endTime = $("editPickupEndTime")?.value;
  const address = $("editPickupAddress")?.value?.trim();
  const streetAddress = $("editPickupStreetAddress")?.value?.trim() || "";
  const capacity = parseInt($("editPickupCapacity")?.value || "4", 10);
  const fee = $("editPickupFee")?.value?.trim() || "";
  const paymentMethods = Array.from(document.querySelectorAll('input[name="editPickupPaymentMethod"]:checked')).map((cb) => cb.value);
  if (paymentMethods.length === 0) paymentMethods.push("現金");
  const notes = $("editPickupNotes")?.value?.trim() || "";
  const lineId = $("editPickupLineId")?.value?.trim() || "";
  const groupUrl = $("editPickupGroupUrl")?.value?.trim() || "";
  const doorUrl = $("editPickupDoorUrl")?.value?.trim() || "";
  const joinPassword = $("editPickupJoinPassword")?.value?.trim() || null;

  const hasAutoCancel = Boolean($("editPickupHasAutoCancel")?.checked);
  const autoCancelHoursRaw = $("editPickupAutoCancelHours")?.value?.trim() || "";
  const autoCancelMinRaw = $("editPickupAutoCancelMin")?.value?.trim() || "";
  let autoCancelHours = "";
  let autoCancelMin = "";
  if (hasAutoCancel) {
    const acH = Number(autoCancelHoursRaw);
    const acM = Math.floor(Number(autoCancelMinRaw));
    if (!(acH > 0 && acM >= 2)) {
      return setMessage($("editPickupMessage"), "請填寫成團倒數的「開打前幾小時（大於 0）」與「滿幾人成團（至少 2 人）」，或取消勾選。", false);
    }
    if (acM > capacity) {
      return setMessage($("editPickupMessage"), `成團最低人數（${acM} 人）不能超過人數上限（${capacity} 人）。`, false);
    }
    autoCancelHours = acH;
    autoCancelMin = acM;
  }

  if (!meetupId || !name || !city || !startTime || !endTime || !address || !capacity) {
    return setMessage($("editPickupMessage"), "請填寫所有必填欄位", false);
  }

  const saveBtn = $("savePickupBtn");
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.textContent = "儲存中...";
  }
  clearMessage($("editPickupMessage"));

  try {
    const res = await fetch("/api/update-member-pickup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        creator_user_id: currentSystemMember.id,
        meetup_id: meetupId,
        name,
        city,
        address,
        street_address: streetAddress,
        start_time: startTime,
        end_time: endTime,
        capacity,
        fee,
        notes,
        join_password: joinPassword,
        line_id: lineId,
        group_url: groupUrl,
        door_url: doorUrl,
        payment_methods: paymentMethods,
        auto_cancel_hours: autoCancelHours,
        auto_cancel_min: autoCancelMin
      })
    });

    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "儲存修改失敗");
    }

    setMessage($("editPickupMessage"), `✅ ${data.message || "自揪活動修改成功！"}`, true);
    setTimeout(async () => {
      closeEditPickupModal();
      clearRosterCache();
      if (typeof MEETUP_CACHE !== "undefined" && MEETUP_CACHE?.clear) {
        MEETUP_CACHE.clear();
      }
      await loadAvailableWeekdays(true);
      await loadMeetupsByDate(selectedDate);
      if ($("memberDashboard")) loadMemberDashboard();
    }, 1000);
  } catch (err) {
    console.error("修改自揪失敗:", err);
    setMessage($("editPickupMessage"), err.message || "修改失敗，請稍候重試", false);
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = "儲存修改";
    }
  }
}

function openCreatePickupModal(presetDate, duplicateFrom = null) {
  if (!currentUser || !currentSystemMember) {
    if (confirm("發起自揪活動需要登入會員帳號，是否前往會員登入？")) {
      window.location.href = "/member";
    }
    return;
  }
  if (!currentSystemMember.phone) {
    openBindPhoneModal("發起自揪活動需要您的聯絡手機，請先完成手機綁定！");
    return;
  }

  initPickupModal();
  const todayStr = toISODate(new Date());
  const dupDate = duplicateFrom?.start_date || duplicateFrom?.one_off_date || "";
  const targetDate = presetDate || (dupDate && dupDate >= todayStr ? dupDate : null) || selectedDate || todayStr;
  if ($("pickupDate")) $("pickupDate").value = targetDate;
  if ($("pickupCity") && selectedCity && selectedCity !== "all") {
    $("pickupCity").value = selectedCity;
  }

  const addrInput = $("pickupAddress");
  if (addrInput && !$("pickupVenuePresets")) {
    const presetContainer = document.createElement("div");
    presetContainer.id = "pickupVenuePresets";
    presetContainer.style.cssText = "display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0 10px;";
    
    const venues = [
      { name: "匹克邦球館", city: "台中市", street: "411臺中市太平區太平里永豐路235-3號" },
      { name: "迪卡儂南屯店", city: "台中市", street: "臺中市南屯區大墩南路379號" },
      { name: "GooDink匹克球", city: "台中市", street: "台中市西屯區甘河路108號" },
      { name: "匹克王球館", city: "台中市", street: "臺中市南屯區新生里環中路四段2號" },
      { name: "朝馬運動中心", city: "台中市", street: "台中市西屯區朝貴路199號" },
      { name: "南屯運動中心", city: "台中市", street: "台中市南屯區黎明路一段998號" },
    ];

    presetContainer.innerHTML = venues.map(v => `
      <button type="button" class="btn-secondary" style="font-size: 11.5px; padding: 4px 10px; border-radius: 999px; background: #f1f5f9; border: 1px solid #cbd5e1; cursor: pointer; color: #334155; font-weight: 600;" data-name="${escapeHtml(v.name)}" data-city="${escapeHtml(v.city)}" data-street="${escapeHtml(v.street)}">
        ${escapeHtml(v.name)}
      </button>
    `).join("");

    presetContainer.querySelectorAll("button").forEach(btn => {
      btn.addEventListener("click", () => {
        addrInput.value = btn.dataset.name || "";
        if ($("pickupStreetAddress")) $("pickupStreetAddress").value = btn.dataset.street || "";
        if ($("pickupCity") && btn.dataset.city) $("pickupCity").value = btn.dataset.city;
      });
    });

    addrInput.parentNode.insertBefore(presetContainer, addrInput);
  }

  const autoCancelCheckbox = $("pickupHasAutoCancel");
  const autoCancelWrap = $("pickupAutoCancelWrap");
  if (autoCancelCheckbox && autoCancelWrap) {
    autoCancelCheckbox.checked = false;
    autoCancelWrap.style.display = "none";
    if ($("pickupAutoCancelHours")) $("pickupAutoCancelHours").value = "";
    if ($("pickupAutoCancelMin")) $("pickupAutoCancelMin").value = "";
    autoCancelCheckbox.onchange = () => {
      autoCancelWrap.style.display = autoCancelCheckbox.checked ? "block" : "none";
      if (autoCancelCheckbox.checked) {
        if ($("pickupAutoCancelHours") && !$("pickupAutoCancelHours").value) $("pickupAutoCancelHours").value = "2";
        if ($("pickupAutoCancelMin") && !$("pickupAutoCancelMin").value) $("pickupAutoCancelMin").value = "4";
        $("pickupAutoCancelHours")?.focus();
      }
    };
  }

  const privateCheckbox = $("pickupIsPrivate");
  const pwdWrap = $("pickupPasswordWrap");
  if (privateCheckbox && pwdWrap) {
    privateCheckbox.checked = false;
    pwdWrap.style.display = "none";
    if ($("pickupJoinPassword")) $("pickupJoinPassword").value = "";
    privateCheckbox.onchange = () => {
      pwdWrap.style.display = privateCheckbox.checked ? "block" : "none";
      if (privateCheckbox.checked) $("pickupJoinPassword")?.focus();
    };
  }

  if (duplicateFrom) {
    let addr = duplicateFrom.address || "";
    let streetAddr = duplicateFrom.street_address || "";
    if (!streetAddr && addr.includes("(") && addr.endsWith(")")) {
      const match = addr.match(/^(.*?)\s*\((.*?)\)$/);
      if (match) {
        addr = match[1].trim();
        streetAddr = match[2].trim();
      }
    }
    if ($("pickupName")) $("pickupName").value = `複製-${duplicateFrom.name || ""}`;
    if ($("pickupStartTime")) $("pickupStartTime").value = duplicateFrom.start_time ? duplicateFrom.start_time.slice(0, 5) : "14:00";
    if ($("pickupEndTime")) $("pickupEndTime").value = duplicateFrom.end_time ? duplicateFrom.end_time.slice(0, 5) : "16:00";
    if ($("pickupCity")) $("pickupCity").value = duplicateFrom.city || "台中市";
    if ($("pickupAddress")) $("pickupAddress").value = addr;
    if ($("pickupStreetAddress")) $("pickupStreetAddress").value = streetAddr;
    if ($("pickupCapacity")) $("pickupCapacity").value = duplicateFrom.capacity || 4;

    let displayFee = "";
    if (duplicateFrom.guest_fee !== null && duplicateFrom.guest_fee !== undefined) {
      const gNum = Number(duplicateFrom.guest_fee);
      if (gNum === 0) displayFee = "0";
      else if (!isNaN(gNum) && gNum > 0) displayFee = String(gNum);
      else displayFee = "";
    } else if (duplicateFrom.fee) {
      if (duplicateFrom.fee === "免費" || duplicateFrom.fee === "0") displayFee = "0";
      else if (duplicateFrom.fee === "場租平分") displayFee = "";
      else displayFee = duplicateFrom.fee;
    }
    if ($("pickupFee")) $("pickupFee").value = displayFee;
    const dupPmMethods = Array.isArray(duplicateFrom.payment_methods) && duplicateFrom.payment_methods.length > 0 ? duplicateFrom.payment_methods : ["現金"];
    document.querySelectorAll('input[name="pickupPaymentMethod"]').forEach((cb) => {
      cb.checked = dupPmMethods.includes(cb.value);
    });
    if ($("pickupNotes")) $("pickupNotes").value = duplicateFrom.notes || "";
    if ($("pickupLineId")) $("pickupLineId").value = duplicateFrom.line_id || "";
    if ($("pickupGroupUrl")) $("pickupGroupUrl").value = duplicateFrom.group_url || "";
    if ($("pickupDoorUrl")) $("pickupDoorUrl").value = duplicateFrom.door_url || "";

    if (privateCheckbox && pwdWrap) {
      const hasPwd = !!duplicateFrom.join_password;
      privateCheckbox.checked = hasPwd;
      pwdWrap.style.display = hasPwd ? "block" : "none";
      if ($("pickupJoinPassword")) $("pickupJoinPassword").value = duplicateFrom.join_password || "";
    }
    if (autoCancelCheckbox && autoCancelWrap) {
      const dupAc = parseAutoCancel(duplicateFrom, "");
      autoCancelCheckbox.checked = Boolean(dupAc);
      autoCancelWrap.style.display = dupAc ? "block" : "none";
      if ($("pickupAutoCancelHours")) $("pickupAutoCancelHours").value = dupAc ? String(dupAc.hours) : "";
      if ($("pickupAutoCancelMin")) $("pickupAutoCancelMin").value = dupAc ? String(dupAc.minPlayers) : "";
    }
  } else {
    document.querySelectorAll('input[name="pickupPaymentMethod"]').forEach((cb) => {
      cb.checked = cb.value === "現金";
    });
    if (addrInput && !addrInput.value) {
      try {
        const saved = JSON.parse(localStorage.getItem("last_pickup_venue") || "null");
        if (saved?.address) {
          addrInput.value = saved.address;
          if (saved.city && $("pickupCity")) $("pickupCity").value = saved.city;
          if (saved.streetAddress && $("pickupStreetAddress")) $("pickupStreetAddress").value = saved.streetAddress;
        }
      } catch (_) {}
    }
  }

  clearMessage($("pickupFormMessage"));
  setModalVisible($("createPickupModal"), true);
}

function closeCreatePickupModal() {
  setModalVisible($("createPickupModal"), false);
}

async function handleCreatePickup(e) {
  e.preventDefault();
  if (!currentUser || !currentSystemMember) {
    return setMessage($("pickupFormMessage"), "請先登入會員", false);
  }
  const name = $("pickupName")?.value?.trim();
  const date = $("pickupDate")?.value;
  const city = $("pickupCity")?.value;
  const startTime = $("pickupStartTime")?.value;
  const endTime = $("pickupEndTime")?.value;
  const address = $("pickupAddress")?.value?.trim();
  const streetAddress = $("pickupStreetAddress")?.value?.trim() || "";
  const capacity = parseInt($("pickupCapacity")?.value || "4", 10);
  const fee = $("pickupFee")?.value?.trim() || "";
  const paymentMethods = Array.from(document.querySelectorAll('input[name="pickupPaymentMethod"]:checked')).map((cb) => cb.value);
  if (paymentMethods.length === 0) paymentMethods.push("現金");
  const notes = $("pickupNotes")?.value?.trim() || "";
  const lineId = $("pickupLineId")?.value?.trim() || "";
  const groupUrl = $("pickupGroupUrl")?.value?.trim() || "";
  const doorUrl = $("pickupDoorUrl")?.value?.trim() || "";

  const isPrivate = $("pickupIsPrivate")?.checked;
  const joinPassword = isPrivate ? ($("pickupJoinPassword")?.value?.trim() || null) : null;
  if (isPrivate && !joinPassword) {
    return setMessage($("pickupFormMessage"), "請為私人團設定通關密碼，或取消勾選私人團。", false);
  }

  const hasAutoCancel = Boolean($("pickupHasAutoCancel")?.checked);
  let autoCancelHours = null;
  let autoCancelMin = null;
  if (hasAutoCancel) {
    const acH = Number($("pickupAutoCancelHours")?.value?.trim() || "");
    const acM = Math.floor(Number($("pickupAutoCancelMin")?.value?.trim() || ""));
    if (!(acH > 0 && acM >= 2)) {
      return setMessage($("pickupFormMessage"), "請填寫成團倒數的「開打前幾小時（大於 0）」與「滿幾人成團（至少 2 人）」，或取消勾選。", false);
    }
    if (acM > capacity) {
      return setMessage($("pickupFormMessage"), `成團最低人數（${acM} 人）不能超過人數上限（${capacity} 人）。`, false);
    }
    autoCancelHours = acH;
    autoCancelMin = acM;
  }

  if (!name || !date || !city || !startTime || !endTime || !address || !capacity) {
    return setMessage($("pickupFormMessage"), "請填寫所有必填欄位", false);
  }

  const submitBtn = $("submitPickupBtn");
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = "發起揪團中...";
  }
  clearMessage($("pickupFormMessage"));

  try {
    const res = await fetch("/api/create-member-pickup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        creator_user_id: currentSystemMember.id,
        name,
        city,
        address,
        street_address: streetAddress,
        date,
        start_time: startTime,
        end_time: endTime,
        capacity,
        fee,
        notes,
        join_password: joinPassword,
        line_id: lineId,
        group_url: groupUrl,
        door_url: doorUrl,
        payment_methods: paymentMethods,
        auto_cancel_hours: autoCancelHours,
        auto_cancel_min: autoCancelMin
      })
    });

    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "發起揪團失敗");
    }

    const newMeetupId = data?.short_id || data?.meetup_id;
    try {
      localStorage.setItem("last_pickup_venue", JSON.stringify({
        city,
        address,
        streetAddress
      }));
      if (lineId) localStorage.setItem("last_pickup_line_id", lineId);
      if (groupUrl) localStorage.setItem("last_pickup_group_url", groupUrl);
      if (doorUrl) localStorage.setItem("last_pickup_door_url", doorUrl);
    } catch (_) {}

    let successMsg = "🎉 自揪團發起成功！已自動將您加入正取第 1 位。";
    if (newMeetupId && navigator?.clipboard?.writeText) {
      const shareUrl = makeShortShareUrl(newMeetupId, date);
      try {
        await navigator.clipboard.writeText(shareUrl);
        successMsg += "（活動專屬短網址已複製至剪貼簿）";
      } catch (_) {}
    }
    setMessage($("pickupFormMessage"), successMsg, true);
    setTimeout(async () => {
      closeCreatePickupModal();
      $("createPickupForm")?.reset();
      selectedDate = date;
      if (selectedCity !== "all" && selectedCity !== city) {
        selectedCity = "all";
        if ($("cityFilter")) $("cityFilter").value = "all";
      }
      clearRosterCache();
      if (typeof MEETUP_CACHE !== "undefined" && MEETUP_CACHE?.clear) {
        MEETUP_CACHE.clear();
      }
      await loadAvailableWeekdays(true);
      await refreshAll(true);
      if ($("memberDashboard")) loadMemberDashboard();
    }, 1200);
  } catch (err) {
    console.error("發起自揪失敗:", err);
    setMessage($("pickupFormMessage"), err.message || "發起失敗，請稍候重試", false);
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = "確認發起揪團";
    }
  }
}

async function handleQueryCancel() {
  if (!currentMeetup) return;
  const blockCheck = isCancelBlocked(currentMeetup, selectedDate);
  if (blockCheck.blocked) return setMessage($("cancelMessage"), blockCheck.reason, false);
  const phone = cleanPhone($("cancelPhone").value);
  if (!validatePhone(phone)) return setMessage($("cancelMessage"), "請輸入正確手機號碼，例如 0912345678。", false);
  try {
    if (!currentSystemMember?.phone) localStorage.setItem("pickleball_user_phone", phone);
  } catch (_) {}

  clearMessage($("cancelMessage"));
  $("queryCancelBtn").disabled = true;
  $("queryCancelBtn").textContent = "查詢中...";
  window._pendingCancelTarget = null;

  try {
    const { data: user } = await client
      .from("users")
      .select("id, name, phone")
      .eq("phone", phone)
      .maybeSingle();

    if (!user) {
      $("cancelFormSecondStep").style.display = "none";
      return setMessage($("cancelMessage"), "找不到該手機的預約或會員紀錄。", false);
    }

    const [sessionRes, subRes] = await Promise.all([
      client
        .from("sessions")
        .select("id")
        .eq("meetup_id", currentMeetup.id)
        .eq("session_date", selectedDate)
        .maybeSingle(),
      client
        .from("member_meetup_subscriptions")
        .select("organizer_member_id, organizer_member:organizer_members(id, user_id, status, user:users(id, name, phone))")
        .eq("meetup_id", currentMeetup.id)
    ]);

    const session = sessionRes.data;
    const subData = subRes.data;

    let part = null;
    if (session) {
      const { data: pData, error } = await client
        .from("session_participants")
        .select("id, people_count, status, note")
        .eq("session_id", session.id)
        .eq("user_id", user.id)
        .in("status", ["confirmed", "waitlist", "absent"])
        .maybeSingle();

      if (error) throw error;
      part = pData;
    }

    // 優先檢查是否為此開團的固定會員 (member_meetup_subscriptions)
    // 即使 session_participants 已有 confirmed 紀錄，固定會員仍必須走 type: "member" (標記 absent) 才能從名單釋出名額
    const activeSub = (subData || []).find(s => {
      const om = s.organizer_member;
      if (!om || om.status !== "active") return false;
      return String(om.user_id) === String(user.id) || String(om.user?.id) === String(user.id);
    });

    if (activeSub) {
      if (part?.status === "absent") {
        $("cancelFormSecondStep").style.display = "none";
        return setMessage($("cancelMessage"), `查得紀錄：${user.name || "固定會員"} 此場次先前已完成請假。`, true);
      }

      window._pendingCancelTarget = {
        type: "member",
        session_id: session?.id || null,
        user_id: user.id,
        name: user.name || "固定會員",
        phone: user.phone
      };

      $("queryResultText").textContent = `查得身分：${user.name || "固定會員"} (固定會員 / 正取 1人)`;
      $("cancelSubmitBtn").textContent = "確認請假（釋出名額）";
      $("cancelFormSecondStep").style.display = "block";
      return;
    }

    if (part) {
      if (part.status === "absent") {
        $("cancelFormSecondStep").style.display = "none";
        return setMessage($("cancelMessage"), `查得紀錄：${user.name || "球友"} 此場次先前已完成請假。`, true);
      }

      const statusText = part.status === "waitlist" ? "備取" : "正取";
      window._pendingCancelTarget = {
        type: "participant",
        id: part.id,
        status: part.status,
        session_id: session.id,
        user_id: user.id,
        name: user.name || "球友",
        phone: user.phone
      };

      $("queryResultText").textContent = `查得預約：${user.name || "球友"} (${statusText} 1人)`;
      $("cancelSubmitBtn").textContent = "確認取消預約";
      $("cancelFormSecondStep").style.display = "block";
      return;
    }

    $("cancelFormSecondStep").style.display = "none";
    return setMessage($("cancelMessage"), "找不到該手機在此場次的有效預約或會員紀錄。", false);
  } catch (err) {
    setMessage($("cancelMessage"), err.message || "查詢失敗，請稍後再試。", false);
  } finally {
    $("queryCancelBtn").disabled = false;
    $("queryCancelBtn").textContent = "查詢紀錄";
  }
}

async function handleSignup(e) {
  e.preventDefault();
  if (!currentMeetup) return;
  const { openDateTime: sOpen, closeDateTime: sClose, autoCancel: sAc } = getBookingWindow(currentMeetup, selectedDate);
  const nowSubmit = new Date();
  if (sOpen && nowSubmit < sOpen) {
    return setMessage($("formMessage"), `預約尚未開放（開放時間：${formatShortDateTime(sOpen)}）`, false);
  }
  if (sClose && nowSubmit >= sClose) {
    return setMessage(
      $("formMessage"),
      sAc ? `本場次已於 ${sAc.deadlineTimeText} 截止報名，無法再送出預約！` : "本場次已截止線上報名！",
      false
    );
  }
  const nickname = $("nickname").value.trim();
  const phone = cleanPhone($("phone").value);
  const note = $("note").value.trim();
  const skillLevel = $("skillLevel").value || "normal";
  const isBeginner = isBeginnerSkill(skillLevel);
  const peopleCount = parseInt($("peopleCount")?.value || "1") || 1;
  const password = $("signupPassword")?.value?.trim() || null;

  if (currentMeetup.join_password && String(currentMeetup.join_password).trim() !== String(password || "").trim()) {
    return setMessage($("formMessage"), "此活動通關密碼錯誤，請確認後再試！", false);
  }
  if (!nickname) return setMessage($("formMessage"), "請填寫暱稱。", false);
  if (!validatePhone(phone)) return setMessage($("formMessage"), "請輸入正確手機號碼，例如 0912345678。", false);

  // 方案 A：檢查時段重疊，彈窗提醒球友確認
  try {
    const overlapCheck = await checkWebScheduleOverlap({
      phone,
      targetMeetup: currentMeetup,
      targetDate: selectedDate
    });

    if (overlapCheck?.hasOverlap) {
      const warningMsg = buildWebOverlapWarningMessage({
        targetMeetup: currentMeetup,
        targetDate: selectedDate,
        overlaps: overlapCheck.overlaps
      });

      const confirmed = window.confirm(warningMsg);
      if (!confirmed) {
        return;
      }
    }
  } catch (err) {
    console.warn("時段重疊檢查異常:", err);
  }
  try {
    if (!currentSystemMember?.phone) localStorage.setItem("pickleball_user_phone", phone);
  } catch (_) {}
  $("submitBtn").disabled = true;
  $("submitBtn").textContent = "送出中...";
  try {
    // 1. Find or create session
    let session = null;
    const { data: existingSession } = await client
      .from("sessions")
      .select("id, capacity_override, confirmed_count, waitlist_count, status, session_notes")
      .eq("meetup_id", currentMeetup.id)
      .eq("session_date", selectedDate)
      .maybeSingle();

    if (existingSession) {
      if (existingSession.status === "closed" || existingSession.status === "ended") {
        return setMessage($("formMessage"), "本場次主辦人已停止線上報名！", false);
      }
      if (existingSession.status === "cancelled") {
        return setMessage($("formMessage"), "本場次活動已取消/停開！", false);
      }
      session = existingSession;
    } else {
      const { data: newSession, error: createSessErr } = await client
        .from("sessions")
        .insert({
          meetup_id: currentMeetup.id,
          session_date: selectedDate,
          status: "open"
        })
        .select()
        .single();
      if (createSessErr) {
        const { data: retrySession } = await client
          .from("sessions")
          .select("id, capacity_override, confirmed_count, waitlist_count, status, session_notes")
          .eq("meetup_id", currentMeetup.id)
          .eq("session_date", selectedDate)
          .maybeSingle();
        if (!retrySession) throw createSessErr;
        if (retrySession.status === "closed" || retrySession.status === "ended") {
          return setMessage($("formMessage"), "本場次主辦人已停止線上報名！", false);
        }
        if (retrySession.status === "cancelled") {
          return setMessage($("formMessage"), "本場次活動已取消/停開！", false);
        }
        session = retrySession;
      } else {
        session = newSession;
      }
    }

    // 2. Find or create user (預設帶入登入者資料，若修改表單則為改後的報名人)
    let user = null;
    const memberPhone = cleanPhone(currentSystemMember?.phone || "");
    const memberName = String(currentSystemMember?.nickname || currentSystemMember?.name || "").trim();

    // 若登入者修改了表單暱稱（要幫別人報名），卻忘了把預設帶入的本人手機號碼改掉，提示填寫對方手機，避免覆蓋本人資料
    if (
      currentUser &&
      currentSystemMember?.id &&
      memberPhone &&
      phone === memberPhone &&
      memberName &&
      memberName !== "球友" &&
      nickname !== memberName
    ) {
      return setMessage(
        $("formMessage"),
        `手機號碼 ${phone} 為「${memberName}」的號碼！若要幫「${nickname}」報名，請一併修改為對方的手機號碼。`,
        false
      );
    }

    const { data: existingUserByPhone } = await client
      .from("users")
      .select("id, name, phone, skill_level")
      .eq("phone", phone)
      .maybeSingle();

    // 若該手機號碼已報名本場次，但表單填寫了不同暱稱，阻擋覆蓋並提示填寫對方手機
    if (existingUserByPhone && session?.id) {
      const { data: existingPartCheck } = await client
        .from("session_participants")
        .select("id, status")
        .eq("session_id", session.id)
        .eq("user_id", existingUserByPhone.id)
        .in("status", ["confirmed", "waitlist", "attended"])
        .maybeSingle();

      const existingName = String(existingUserByPhone.name || "").trim();
      if (existingPartCheck && existingName && existingName !== nickname) {
        return setMessage(
          $("formMessage"),
          `手機號碼 ${phone} 已由「${existingName}」報名本場次！若要幫「${nickname}」報名，請填寫對方的手機號碼。`,
          false
        );
      }
    }

    // 僅當表單手機與登入者本人一致（或登入者尚未綁定手機且未改名為他人）時，才視為登入者本人報名並同步會員資料
    const isLoggedInMemberSelf =
      currentUser &&
      currentSystemMember?.id &&
      ((memberPhone && phone === memberPhone && (!memberName || nickname === memberName)) ||
        (!memberPhone && !existingUserByPhone && nickname === memberName));

    if (isLoggedInMemberSelf) {
      user = currentSystemMember;
      try {
        const { data: updatedMember } = await client
          .from("users")
          .update({
            name: nickname,
            display_name: nickname,
            phone: phone || currentSystemMember.phone,
            skill_level: skillLevel,
            is_beginner: isBeginner,
            updated_at: new Date().toISOString()
          })
          .eq("id", currentSystemMember.id)
          .select()
          .single();
        if (updatedMember) {
          currentSystemMember = { ...updatedMember, nickname: updatedMember.display_name || updatedMember.name };
          user = currentSystemMember;
          if ($("profilePhone") && phone) $("profilePhone").value = phone;
          if ($("profileDisplayName")) $("profileDisplayName").value = nickname;
          if ($("profileNickname")) $("profileNickname").value = nickname;
          if ($("profileSkillLevel")) $("profileSkillLevel").value = skillLevel;
        }
      } catch (uErr) {
        console.warn("Update currentSystemMember in handleSignup non-fatal:", uErr);
      }
    } else if (existingUserByPhone) {
      user = existingUserByPhone;
      await client
        .from("users")
        .update({
          name: nickname,
          display_name: nickname,
          skill_level: skillLevel,
          is_beginner: isBeginner,
          updated_at: new Date().toISOString()
        })
        .eq("id", user.id);
    } else {
      const { data: newUser, error: createErr } = await client
        .from("users")
        .insert({
          phone: phone,
          name: nickname,
          display_name: nickname,
          skill_level: skillLevel,
          is_beginner: isBeginner
        })
        .select()
        .single();
      if (createErr) {
        const { data: retryUser } = await client
          .from("users")
          .select("id, name, phone, skill_level")
          .eq("phone", phone)
          .maybeSingle();
        if (!retryUser) throw createErr;
        user = retryUser;
      } else {
        user = newUser;
      }
    }

    // 檢查該球友是否已經報名過本場次（正取、備取或固定班底未請假），並即時從資料庫計算最新正取人數
    const [{ data: partData }, { data: subsCheck }] = await Promise.all([
      client
        .from("session_participants")
        .select("id, user_id, status, people_count, created_at")
        .eq("session_id", session.id),
      client
        .from("member_meetup_subscriptions")
        .select("organizer_member_id, organizer_member:organizer_members(user_id, status)")
        .eq("meetup_id", currentMeetup.id)
    ]);

    const allParts = partData || [];
    const existingPart = allParts.find(p => String(p.user_id) === String(user.id));

    const absentIds = new Set(allParts.filter(p => p.status === "absent").map(p => String(p.user_id)));
    const activeSubs = (subsCheck || []).filter(
      s => s.organizer_member?.status === "active" && !absentIds.has(String(s.organizer_member?.user_id))
    );
    const activeSubUserIds = new Set(activeSubs.map(s => String(s.organizer_member?.user_id)).filter(Boolean));
    const isActiveSubMember = activeSubUserIds.has(String(user.id));

    if (existingPart && ["confirmed", "waitlist", "attended"].includes(existingPart.status)) {
      const statusLabel = existingPart.status === "waitlist" ? "備取" : "正取";
      const dupMsg = `✅ 您（${nickname}）已報名過本場次（目前為：${statusLabel}），無須重複報名！`;
      setMessage($("formMessage"), dupMsg, true);
      alert(dupMsg);
      return;
    }
    if (isActiveSubMember) {
      const dupMsg = `✅ 您（${nickname}）為本場次固定班底（正取），無須重複報名！`;
      setMessage($("formMessage"), dupMsg, true);
      alert(dupMsg);
      return;
    }

    // 3. Calculate status (confirmed vs waitlist) using real-time DB count
    let nonMemberConfirmedCount = 0;
    allParts.forEach(p => {
      if (p.status === "confirmed" || p.status === "attended") {
        const uId = String(p.user_id);
        if (!activeSubUserIds.has(uId)) {
          nonMemberConfirmedCount += (Number(p.people_count) || 1);
        } else if (Number(p.people_count) > 1) {
          nonMemberConfirmedCount += (Number(p.people_count) - 1);
        }
      }
    });
    const rawCapacity = Number(session.capacity_override ?? (currentMeetup.raw_capacity ?? currentMeetup.capacity ?? 0));
    const reservedMatch = String(session.session_notes || "").match(/\[RESERVED:(\d+)\]/);
    const reservedCount = reservedMatch ? Math.max(0, parseInt(reservedMatch[1], 10) || 0) : Number(currentMeetup.reserved_count || 0);
    const capacity = rawCapacity > 0 ? Math.max(0, rawCapacity - reservedCount) : 0;
    const confirmed = activeSubs.length + nonMemberConfirmedCount;
    const requiresApproval = isApprovalRequired(currentMeetup);
    const isForcedFull = session.status === "full" || String(session.session_notes || "").includes("[FORCE_FULL]") || currentMeetup.status === "full" || currentMeetup.session_status === "full";
    let targetStatus = (requiresApproval || isForcedFull || (capacity > 0 && confirmed + peopleCount > capacity)) ? "waitlist" : "confirmed";

    // 4. Upsert session_participant（重設 created_at 避免曾取消者重新報名時插隊）
    const nowIso = new Date().toISOString();
    const { error: partErr } = await client
      .from("session_participants")
      .upsert(
        {
          session_id: session.id,
          user_id: user.id,
          people_count: peopleCount,
          status: targetStatus,
          payment_method: "cash",
          note: note || null,
          created_at: nowIso,
          updated_at: nowIso
        },
        { onConflict: "session_id,user_id" }
      );
    if (partErr) throw partErr;

    // 5. 寫入後二次校驗（防止多人同一毫秒搶最後名額導致超收，慢者自動轉為備取）
    if (targetStatus === "confirmed" && capacity > 0 && !activeSubUserIds.has(String(user.id))) {
      const { data: postParts } = await client
        .from("session_participants")
        .select("id, user_id, status, people_count, created_at")
        .eq("session_id", session.id);

      if (postParts && postParts.length > 0) {
        const postAbsentIds = new Set(postParts.filter(p => p.status === "absent").map(p => String(p.user_id)));
        const postActiveSubUserIds = new Set(
          (subsCheck || [])
            .filter(s => s.organizer_member?.status === "active" && !postAbsentIds.has(String(s.organizer_member?.user_id)))
            .map(s => String(s.organizer_member?.user_id))
            .filter(Boolean)
        );
        let runningConfirmed = postActiveSubUserIds.size;
        const confirmedRows = postParts
          .filter(p => p.status === "confirmed" || p.status === "attended")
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
            : (Number(row.people_count) || 1);
          if (uId === String(user.id)) {
            if (runningConfirmed + addCount > capacity) {
              shouldDowngrade = true;
            }
            break;
          }
          runningConfirmed += addCount;
        }

        if (shouldDowngrade) {
          await client
            .from("session_participants")
            .update({ status: "waitlist", updated_at: new Date().toISOString() })
            .eq("session_id", session.id)
            .eq("user_id", user.id);
          targetStatus = "waitlist";
        }
      }
    }

    const signedMeetup = currentMeetup;
    notifyNewSignup({ meetup: signedMeetup, meetupId: signedMeetup.id, reservationDate: selectedDate, nickname, skillLevel });
    closeSignup();
    clearRosterCache();
    await refreshMeetupListOnly();
    const rosterEl = $(`roster-${signedMeetup.id}`);
    if (rosterEl) {
      rosterEl.classList.remove("show");
      await toggleRoster(signedMeetup);
      rosterEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    alert(
      requiresApproval
        ? "⏳ 報名已送出！本場次採團主審核制，已將您排入備取名單（待審核），待團主審核通過後即轉為正取。"
        : targetStatus === "waitlist"
        ? "⏳ 報名成功！目前正取已滿，已幫您加入備取，為您開啟最新名單。"
        : "🎉 報名成功！已為您保留正取名額，為您展開最新名單。"
    );
  } catch (err) {
    setMessage($("formMessage"), err.message || "報名失敗，請稍後再試。", false);
  } finally {
    const submitBtnEl = $("submitBtn");
    if (submitBtnEl) {
      submitBtnEl.disabled = false;
      submitBtnEl.textContent = submitBtnEl.dataset.defaultText || "確認報名";
    }
  }
}

async function handleQuickSignup(meetup, btn) {
  if (!currentUser) {
    if (confirm("【快速預約】為會員專屬 1 鍵極速功能！\n點擊「確定」立即前往會員中心透過 LINE 免費登入。\n（若無須註冊，亦可直接點擊「報名」填寫表單送出）")) {
      window.location.href = "/member";
    }
    return;
  }

  if (!currentSystemMember || !currentSystemMember.phone || !currentSystemMember.nickname) {
    openBindPhoneModal("使用「快速」預約前，請先完成手機號碼綁定！");
    return;
  }

  const { openDateTime: qOpen, closeDateTime: qClose, autoCancel: qAc } = getBookingWindow(meetup, selectedDate);
  const qNow = new Date();
  if (qOpen && qNow < qOpen) {
    alert(`預約尚未開放，開放時間為：${formatShortDateTime(qOpen)}`);
    return;
  }
  if (
    (qClose && qNow >= qClose) ||
    ["closed", "ended", "cancelled"].includes(meetup.status) ||
    ["closed", "ended", "cancelled"].includes(meetup.session_status)
  ) {
    alert(qAc ? `此場次已於 ${qAc.deadlineTimeText} 截止報名！` : "此場次已截止線上報名！");
    return;
  }

  if (meetup.session_notes && String(meetup.session_notes).trim()) {
    const confirmNotice = confirm(
      `📢 本場次當日公告提醒：\n\n${String(meetup.session_notes).trim()}\n\n請問已閱讀並確認要繼續快速報名「${meetup.name}」嗎？`
    );
    if (!confirmNotice) return;
  }

  let passwordVal = null;
  if (meetup.join_password) {
    passwordVal = prompt(`活動「${meetup.name}」為私人密碼團，請輸入通關密碼：`);
    if (passwordVal === null) return;
    if (String(passwordVal).trim() !== String(meetup.join_password).trim()) {
      alert("通關密碼錯誤，請確認後再試！");
      return;
    }
  }

  btn.disabled = true;
  const originalText = btn.innerHTML;
  btn.innerHTML = "⏳ 傳送中...";
  try {
    const isBeginnerVal = currentSystemMember.is_beginner ?? true;
    const skillLevelVal = currentSystemMember.skill_level || "beginner";
    const phone = cleanPhone(currentSystemMember.phone);

    // 1. 快速報名：直接帶入當前會員設定的身分與程度
    let user = currentSystemMember;

    // 2. Find or create session
    let session = null;
    const { data: existingSession } = await client
      .from("sessions")
      .select("id, capacity_override, confirmed_count, waitlist_count, status, session_notes")
      .eq("meetup_id", meetup.id)
      .eq("session_date", selectedDate)
      .maybeSingle();

    if (existingSession) {
      if (existingSession.status === "closed" || existingSession.status === "ended") {
        alert("本場次主辦人已停止線上報名！");
        return;
      }
      if (existingSession.status === "cancelled") {
        alert("本場次活動已取消/停開！");
        return;
      }
      session = existingSession;
    } else {
      const { data: newSession, error: createSessErr } = await client
        .from("sessions")
        .insert({
          meetup_id: meetup.id,
          session_date: selectedDate,
          status: "open"
        })
        .select()
        .single();
      if (createSessErr) {
        const { data: retrySession } = await client
          .from("sessions")
          .select("id, capacity_override, confirmed_count, waitlist_count, status, session_notes")
          .eq("meetup_id", meetup.id)
          .eq("session_date", selectedDate)
          .maybeSingle();
        if (!retrySession) throw createSessErr;
        if (retrySession.status === "closed" || retrySession.status === "ended") {
          alert("本場次主辦人已停止線上報名！");
          return;
        }
        if (retrySession.status === "cancelled") {
          alert("本場次活動已取消/停開！");
          return;
        }
        session = retrySession;
      } else {
        session = newSession;
      }
    }

    // 檢查該球友是否已經報名過本場次（正取、備取或固定班底未請假），並即時從資料庫計算最新正取人數
    const [{ data: partData }, { data: subsCheck }] = await Promise.all([
      client
        .from("session_participants")
        .select("id, user_id, status, people_count, created_at")
        .eq("session_id", session.id),
      client
        .from("member_meetup_subscriptions")
        .select("organizer_member_id, organizer_member:organizer_members(user_id, status)")
        .eq("meetup_id", meetup.id)
    ]);

    const allParts = partData || [];
    const existingPart = allParts.find(p => String(p.user_id) === String(user.id));

    const absentIds = new Set(allParts.filter(p => p.status === "absent").map(p => String(p.user_id)));
    const activeSubs = (subsCheck || []).filter(
      s => s.organizer_member?.status === "active" && !absentIds.has(String(s.organizer_member?.user_id))
    );
    const activeSubUserIds = new Set(activeSubs.map(s => String(s.organizer_member?.user_id)).filter(Boolean));
    const isActiveSubMember = activeSubUserIds.has(String(user.id));

    if (existingPart && ["confirmed", "waitlist", "attended"].includes(existingPart.status)) {
      const statusLabel = existingPart.status === "waitlist" ? "備取" : "正取";
      alert(`✅ 您已報名過本場次（目前為：${statusLabel}），無須重複報名！`);
      return;
    }
    if (isActiveSubMember) {
      alert(`✅ 您為本場次固定班底（正取），無須重複報名！`);
      return;
    }

    // 3. Calculate status (confirmed vs waitlist) using real-time DB count
    let nonMemberConfirmedCount = 0;
    allParts.forEach(p => {
      if (p.status === "confirmed" || p.status === "attended") {
        const uId = String(p.user_id);
        if (!activeSubUserIds.has(uId)) {
          nonMemberConfirmedCount += (Number(p.people_count) || 1);
        } else if (Number(p.people_count) > 1) {
          nonMemberConfirmedCount += (Number(p.people_count) - 1);
        }
      }
    });
    const rawCapacity = Number(session.capacity_override ?? (meetup.raw_capacity ?? meetup.capacity ?? 0));
    const reservedMatch = String(session.session_notes || "").match(/\[RESERVED:(\d+)\]/);
    const reservedCount = reservedMatch ? Math.max(0, parseInt(reservedMatch[1], 10) || 0) : Number(meetup.reserved_count || 0);
    const capacity = rawCapacity > 0 ? Math.max(0, rawCapacity - reservedCount) : 0;
    const confirmed = activeSubs.length + nonMemberConfirmedCount;
    const requiresApproval = isApprovalRequired(meetup);
    const isForcedFull = session.status === "full" || String(session.session_notes || "").includes("[FORCE_FULL]") || meetup.status === "full" || meetup.session_status === "full";
    let targetStatus = (requiresApproval || isForcedFull || (capacity > 0 && confirmed + 1 > capacity)) ? "waitlist" : "confirmed";

    // 4. Upsert session_participant（重設 created_at 避免曾取消者重新報名時插隊）
    const nowIso = new Date().toISOString();
    const { error: partErr } = await client
      .from("session_participants")
      .upsert(
        {
          session_id: session.id,
          user_id: user.id,
          people_count: 1,
          status: targetStatus,
          payment_method: "cash",
          note: null,
          created_at: nowIso,
          updated_at: nowIso
        },
        { onConflict: "session_id,user_id" }
      );
    if (partErr) throw partErr;

    // 5. 寫入後二次校驗（防止多人同一毫秒搶最後名額導致超收，慢者自動轉為備取）
    if (targetStatus === "confirmed" && capacity > 0 && !activeSubUserIds.has(String(user.id))) {
      const { data: postParts } = await client
        .from("session_participants")
        .select("id, user_id, status, people_count, created_at")
        .eq("session_id", session.id);

      if (postParts && postParts.length > 0) {
        const postAbsentIds = new Set(postParts.filter(p => p.status === "absent").map(p => String(p.user_id)));
        const postActiveSubUserIds = new Set(
          (subsCheck || [])
            .filter(s => s.organizer_member?.status === "active" && !postAbsentIds.has(String(s.organizer_member?.user_id)))
            .map(s => String(s.organizer_member?.user_id))
            .filter(Boolean)
        );
        let runningConfirmed = postActiveSubUserIds.size;
        const confirmedRows = postParts
          .filter(p => p.status === "confirmed" || p.status === "attended")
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
            : (Number(row.people_count) || 1);
          if (uId === String(user.id)) {
            if (runningConfirmed + addCount > capacity) {
              shouldDowngrade = true;
            }
            break;
          }
          runningConfirmed += addCount;
        }

        if (shouldDowngrade) {
          await client
            .from("session_participants")
            .update({ status: "waitlist", updated_at: new Date().toISOString() })
            .eq("session_id", session.id)
            .eq("user_id", user.id);
          targetStatus = "waitlist";
        }
      }
    }

    const msg = requiresApproval
      ? "⏳ 報名已送出！本場次採團主審核制，已將您排入備取名單（待審核），待團主審核通過後即轉為正取！"
      : targetStatus === "waitlist"
      ? "正取已滿，已幫您排入備取！"
      : "恭喜！您已成功預約正取！";
    notifyNewSignup({ meetup, meetupId: meetup.id, reservationDate: selectedDate, nickname: currentSystemMember.nickname, skillLevel: skillLevelVal });
    clearRosterCache();
    await refreshMeetupListOnly();
    const rosterEl = $(`roster-${meetup.id}`);
    if (rosterEl) {
      rosterEl.classList.remove("show");
      await toggleRoster(meetup);
      rosterEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    alert(msg);
  } catch (err) {
    alert("預約失敗：" + (err.message || String(err)));
  } finally {
    btn.disabled = false;
    btn.innerHTML = originalText;
  }
}

async function tryAutoPromoteWaitlistForSession(sessionId, meetupId, reservationDate) {
  if (!sessionId) return;
  try {
    const { data: sInfo } = await client
      .from("sessions")
      .select("id, meetup_id, session_date, status, capacity_override, session_notes, meetup:meetups(capacity, gear)")
      .eq("id", sessionId)
      .maybeSingle();
    if (!sInfo) return;

    const reqApproval = isApprovalRequired(sInfo.meetup);
    const isForcedFull = sInfo.status === "full" || String(sInfo.session_notes || "").includes("[FORCE_FULL]");
    if (reqApproval || isForcedFull || sInfo.status === "cancelled" || sInfo.status === "closed") return;

    const rawCap = Number(sInfo.capacity_override ?? sInfo.meetup?.capacity ?? 0);
    const reservedMatch = String(sInfo.session_notes || "").match(/\[RESERVED:(\d+)\]/);
    const reservedCount = reservedMatch ? Math.max(0, parseInt(reservedMatch[1], 10) || 0) : 0;
    const effectiveCapacity = rawCap > 0 ? Math.max(0, rawCap - reservedCount) : 0;

    const [{ data: allSubs }, { data: sessionParts }] = await Promise.all([
      client
        .from("member_meetup_subscriptions")
        .select("meetup_id, organizer_member:organizer_members(user_id, status)")
        .eq("meetup_id", sInfo.meetup_id || meetupId),
      client
        .from("session_participants")
        .select("id, user_id, status, people_count, created_at, user:users(id, name, phone)")
        .eq("session_id", sessionId)
    ]);

    const allSessParts = sessionParts || [];
    const absentUserIds = new Set(
      allSessParts.filter(p => p.status === "absent").map(p => String(p.user_id))
    );
    const activeSubUserIds = new Set(
      (allSubs || [])
        .filter(sub => sub.organizer_member?.status === "active" && !absentUserIds.has(String(sub.organizer_member?.user_id)))
        .map(sub => String(sub.organizer_member?.user_id))
        .filter(Boolean)
    );

    let nonMemberConfirmed = 0;
    allSessParts.forEach(p => {
      if (p.status === "confirmed" || p.status === "attended") {
        const uId = String(p.user_id);
        if (!activeSubUserIds.has(uId)) {
          nonMemberConfirmed += Number(p.people_count || 1);
        } else if (Number(p.people_count || 1) > 1) {
          nonMemberConfirmed += Number(p.people_count || 1) - 1;
        }
      }
    });

    const currentConfirmedTotal = activeSubUserIds.size + nonMemberConfirmed;
    const waitlistRows = allSessParts
      .filter(p => p.status === "waitlist")
      .sort((a, b) => {
        const tDiff = String(a.created_at || "").localeCompare(String(b.created_at || ""));
        return tDiff !== 0 ? tDiff : String(a.id).localeCompare(String(b.id));
      });

    if (waitlistRows.length === 0) return;
    const candidate = waitlistRows[0];
    const addCount = Number(candidate.people_count || 1);
    if (rawCap > 0 && currentConfirmedTotal + addCount > effectiveCapacity) {
      return;
    }

    await client
      .from("session_participants")
      .update({ status: "confirmed", updated_at: new Date().toISOString() })
      .eq("id", candidate.id);

    const promotedUser = candidate.user;
    if (promotedUser?.phone || candidate.user_id) {
      fetch("/api/waitlist-notification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          meetup_id: sInfo.meetup_id || meetupId,
          user_id: candidate.user_id || promotedUser?.id,
          phone: promotedUser?.phone || "",
          nickname: promotedUser?.name || "球友",
          reservation_date: sInfo.session_date || reservationDate
        })
      }).catch(err => console.warn("notify waitlist error:", err));
    }
  } catch (err) {
    console.warn("tryAutoPromoteWaitlistForSession error:", err);
  }
}

async function handleCancel(e) {
  e.preventDefault();
  if (!currentMeetup) return;
  const blockCheck = isCancelBlocked(currentMeetup, selectedDate);
  if (blockCheck.blocked) return setMessage($("cancelMessage"), blockCheck.reason, false);
  const phone = cleanPhone($("cancelPhone").value);
  if (!validatePhone(phone)) return setMessage($("cancelMessage"), "請輸入報名或會員手機，例如 0912345678。", false);

  const target = window._pendingCancelTarget;
  if (!target) return setMessage($("cancelMessage"), "請先點擊「查詢紀錄」確認名單後再送出。", false);

  const isMember = target.type === "member";
  $("cancelSubmitBtn").disabled = true;
  $("cancelSubmitBtn").textContent = isMember ? "請假處理中..." : "取消處理中...";

  try {
    let sessionId = target.session_id;
    if (!sessionId) {
      const { data: existingSession } = await client
        .from("sessions")
        .select("id")
        .eq("meetup_id", currentMeetup.id)
        .eq("session_date", selectedDate)
        .maybeSingle();

      if (existingSession) {
        sessionId = existingSession.id;
      } else {
        const { data: newSession, error: sErr } = await client
          .from("sessions")
          .insert({
            meetup_id: currentMeetup.id,
            session_date: selectedDate,
            status: "open"
          })
          .select("id")
          .single();
        if (sErr) throw sErr;
        sessionId = newSession.id;
      }
    }

    if (isMember) {
      // 會員請假：在 session_participants upsert status = 'absent'
      const { error: absErr } = await client
        .from("session_participants")
        .upsert({
          session_id: sessionId,
          user_id: target.user_id,
          status: "absent",
          people_count: 1,
          note: "會員線上自主請假",
          updated_at: new Date().toISOString()
        }, { onConflict: "session_id,user_id" });

      if (absErr) throw absErr;
    } else {
      // 一般報名：整筆取消 (1人)
      const { error: cancelErr } = await client
        .from("session_participants")
        .update({ status: "cancelled", updated_at: new Date().toISOString() })
        .eq("id", target.id);

      if (cancelErr) throw cancelErr;
    }

    // 若為正取取消（會員請假 或 一般正取球友取消），且非團主審核制、非手動強制額滿，且扣除保留名額後確有空位，自動遞補第一位候補並發送通知
    if (isMember || target.status === "confirmed") {
      await tryAutoPromoteWaitlistForSession(sessionId, currentMeetup.id, selectedDate);
    }

    const successMsg = isMember ? "已成功完成會員請假，名額已釋出。" : "已成功取消預約，名額已釋出。";
    setMessage($("cancelMessage"), successMsg, true);

    notifyCancelSignup({
      meetup: currentMeetup,
      meetupId: currentMeetup.id,
      reservationDate: selectedDate,
      nickname: target.name || phone,
      meetupName: currentMeetup.name
    });

    $("cancelFormSecondStep").style.display = "none";
    $("queryResultText").textContent = "";
    window._pendingCancelTarget = null;
    clearRosterCache();
    await refreshMeetupListOnly();
  } catch (err) {
    setMessage($("cancelMessage"), err.message || "處理失敗，請稍後再試。", false);
  } finally {
    $("cancelSubmitBtn").disabled = false;
    $("cancelSubmitBtn").textContent = isMember ? "確認請假（釋出名額）" : "確認取消預約";
  }
}

async function refreshMeetupListOnly() {
  const [meetups] = await Promise.all([
    loadMeetupsByDate(selectedDate, true),
    loadUserCalendarBookings()
  ]);
  renderMeetups(meetups);
  updateDailyPulse(meetups);
}
async function refreshAll(showLoading = true) {
  if (!$("daysGrid") && !$("meetupList")) return;
  renderCalendar();
  const dateEl = $("selectedDateText");
  if (dateEl) dateEl.textContent = formatDate(selectedDate);
  
  const meetupEl = $("meetupList");
  const cacheKey = `${selectedCity || "all"}_${selectedDate}`;
  const cached = MEETUP_CACHE.get(cacheKey);
  const now = Date.now();
  const isFresh = cached && (now - cached.timestamp < CACHE_TTL);

  // 1. 若記憶體已有快取，0ms 極速秒開渲染！
  if (cached) {
    renderMeetups(cached.data);
    updateDailyPulse(cached.data);
    if (isFresh && !showLoading) {
      return;
    }
  } else if (meetupEl && showLoading) {
    meetupEl.innerHTML = `
      <div class="skeleton-card">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div class="skeleton-shimmer" style="width: 140px; height: 22px; border-radius: 6px;"></div>
          <div class="skeleton-shimmer" style="width: 60px; height: 20px; border-radius: 99px;"></div>
        </div>
        <div class="skeleton-shimmer" style="width: 180px; height: 14px; border-radius: 4px; margin-top: 6px;"></div>
        <div style="display:flex; gap: 8px; margin-top: 10px;">
          <div class="skeleton-shimmer" style="width: 70px; height: 26px; border-radius: 6px;"></div>
          <div class="skeleton-shimmer" style="width: 90px; height: 26px; border-radius: 6px;"></div>
          <div class="skeleton-shimmer" style="width: 60px; height: 26px; border-radius: 6px;"></div>
        </div>
        <div class="skeleton-shimmer" style="width: 100%; height: 44px; border-radius: 10px; margin-top: 14px;"></div>
      </div>
      <div class="skeleton-card" style="opacity: 0.65;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div class="skeleton-shimmer" style="width: 120px; height: 22px; border-radius: 6px;"></div>
          <div class="skeleton-shimmer" style="width: 60px; height: 20px; border-radius: 99px;"></div>
        </div>
        <div class="skeleton-shimmer" style="width: 160px; height: 14px; border-radius: 4px; margin-top: 6px;"></div>
        <div style="display:flex; gap: 8px; margin-top: 10px;">
          <div class="skeleton-shimmer" style="width: 80px; height: 26px; border-radius: 6px;"></div>
          <div class="skeleton-shimmer" style="width: 70px; height: 26px; border-radius: 6px;"></div>
        </div>
        <div class="skeleton-shimmer" style="width: 100%; height: 44px; border-radius: 10px; margin-top: 14px;"></div>
      </div>
    `;
  }
  try {
    const meetups = await loadMeetupsByDate(selectedDate, !isFresh);
    renderMeetups(meetups);
    updateDailyPulse(meetups);
  } catch (e) {
    if (meetupEl && !cached) {
      meetupEl.innerHTML = `<p class="empty">資料讀取失敗，請稍後再試。</p>`;
    }
    console.error(e);
  }
}

function updateDailyPulse(meetups) {
  const banner = $("dailyPulseBanner");
  const textEl = $("pulseText");
  const iconEl = $("pulseIcon");
  if (!banner || !textEl || !iconEl) return;

  const currentList = Array.isArray(meetups) ? meetups : [];
  const dateFormatted = formatDate(selectedDate);

  if (currentList.length === 0) {
    iconEl.textContent = "💡";
    textEl.innerHTML = `今日尚無開團，歡迎發起自揪！`;
    return;
  }

  let totalSlotsLeft = 0;
  currentList.forEach((m) => {
    const cap = m.capacity_override ?? m.capacity ?? 0;
    const confirmed = Number(m.confirmed_count || 0);
    const left = Math.max(0, cap - confirmed);
    totalSlotsLeft += left;
  });

  if (totalSlotsLeft > 0) {
    iconEl.textContent = "🔥";
    textEl.innerHTML = `今日 <b>${currentList.length}</b> 場球聚，尚餘 <b>${totalSlotsLeft}</b> 席！`;
  } else {
    iconEl.textContent = "🎉";
    textEl.innerHTML = `今日 <b>${currentList.length}</b> 場球聚已額滿！`;
  }
}
function escapeHtml(text) {
  return String(text ?? "").replace(/[&<>'"]/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c]));
}


function formatAnnouncementDate(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}`;
}

async function loadAnnouncements() {
  const ann = $("announcementList");
  if (ann) ann.innerHTML = `<p class="empty">公告讀取中...</p>`;
  try {
    const { data, error } = await client
      .from("announcements")
      .select("id,title,content,author_name,created_at")
      .eq("is_active", true)
      .order("created_at", { ascending: false });
    if (error) throw error;
    announcements = (data && data.length) ? data : [...fallbackAnnouncements];
  } catch (err) {
    console.error(err);
    announcements = [...fallbackAnnouncements];
  }
  renderAnnouncements();
}

function renderAnnouncements() {
  const ann = $("announcementList");
  if (ann) {
    ann.innerHTML = announcements.map((item, idx) => `
      <article class="notice-card">
        <span class="tag">公告 ${idx + 1}</span>
        <h3>${escapeHtml(item.title)}</h3>
        <p class="muted" style="white-space: pre-line;">${escapeHtml(item.content)}</p>
        <p class="muted" style="margin-top:10px;font-size:13px;font-weight:900;">${escapeHtml(item.author_name || "發起人")}${item.created_at ? ` · ${escapeHtml(formatAnnouncementDate(item.created_at))}` : ""}</p>
      </article>`).join("");
  }
}

// Image Lightbox System (點擊圖片全螢幕/放大檢視)
function openImageLightbox(src, title, desc) {
  if (!src) return;
  let modal = $("imageLightboxModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "imageLightboxModal";
    modal.className = "image-lightbox-overlay";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", "放大圖片預覽");
    modal.innerHTML = `
      <div class="image-lightbox-backdrop" id="lightboxBackdrop"></div>
      <div class="image-lightbox-container">
        <button type="button" class="image-lightbox-close" id="lightboxCloseBtn" aria-label="關閉預覽">✕</button>
        <div class="image-lightbox-content">
          <img id="lightboxImg" src="" alt="放大預覽" class="image-lightbox-img" />
          <div class="image-lightbox-info">
            <h4 id="lightboxTitle" class="image-lightbox-title"></h4>
            <p id="lightboxDesc" class="image-lightbox-desc"></p>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    modal.querySelector("#lightboxBackdrop").addEventListener("click", closeImageLightbox);
    modal.querySelector("#lightboxCloseBtn").addEventListener("click", closeImageLightbox);

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modal.style.display === "flex") {
        closeImageLightbox();
      }
    });
  }

  const imgEl = modal.querySelector("#lightboxImg");
  const titleEl = modal.querySelector("#lightboxTitle");
  const descEl = modal.querySelector("#lightboxDesc");

  if (imgEl) {
    imgEl.src = src;
    imgEl.alt = title || "放大預覽";
  }
  if (titleEl) titleEl.textContent = title || "";
  if (descEl) descEl.textContent = desc || "";

  modal.style.display = "flex";
  document.body.classList.add("modal-open");
}

function closeImageLightbox() {
  const modal = $("imageLightboxModal");
  if (modal) {
    modal.style.display = "none";
    if (!document.querySelector(".modal.show")) {
      document.body.classList.remove("modal-open");
    }
  }
}

function renderStaticContent() {
  renderAnnouncements();
  const know = $("knowledgeList");
  if (know) {
    know.innerHTML = knowledgeItems.map((item, idx) => `
      <article class="knowledge-card">
        <div class="knowledge-img-wrap" data-knowledge-idx="${idx}" title="點擊放大圖片">
          <img class="knowledge-img" src="${escapeHtml(item.image?.src || "")}" alt="${escapeHtml(item.image?.alt || item.title)}" loading="lazy" />
          <div class="knowledge-img-zoom-hint">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="11" y1="8" x2="11" y2="14"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>
            <span>點擊放大</span>
          </div>
        </div>
        <div class="knowledge-body">
          <h3>${escapeHtml(item.title)}</h3>
          <p class="muted">${item.desc}</p>
          <div class="tag-row">${(item.tags || []).map(tag => `<span class="mini-tag">${escapeHtml(tag.k)}｜${escapeHtml(tag.v)}</span>`).join("")}</div>
        </div>
      </article>`).join("");

    know.querySelectorAll(".knowledge-img-wrap").forEach((wrap) => {
      wrap.addEventListener("click", () => {
        const idx = parseInt(wrap.dataset.knowledgeIdx, 10);
        const item = knowledgeItems[idx];
        if (item) {
          openImageLightbox(item.image?.src, item.title, item.desc);
        }
      });
    });
  }
}

function openTab(tabId) {
  document.querySelectorAll(".nav a").forEach(link => {
    link.classList.toggle("active", link.dataset.openTab === tabId);
  });
  document.querySelectorAll(".tab-panel").forEach(panel => panel.classList.toggle("active", panel.id === tabId));
}

let currentUser = null;
let currentSystemMember = null;

function initAuthTabs() {
  const tabLogin = $("authTabLogin");
  const tabRegister = $("authTabRegister");
  const regFields = $("registerFields");
  if (!tabLogin || !tabRegister || !regFields) return;

  tabLogin.addEventListener("click", () => {
    tabLogin.classList.add("active");
    tabLogin.style.color = "var(--accent)";
    tabLogin.style.borderBottom = "2px solid var(--accent)";
    tabRegister.classList.remove("active");
    tabRegister.style.color = "var(--sub)";
    tabRegister.style.borderBottom = "none";
    regFields.style.display = "none";
  });

  tabRegister.addEventListener("click", () => {
    tabRegister.classList.add("active");
    tabRegister.style.color = "var(--accent)";
    tabRegister.style.borderBottom = "2px solid var(--accent)";
    tabLogin.classList.remove("active");
    tabLogin.style.color = "var(--sub)";
    tabLogin.style.borderBottom = "none";
    regFields.style.display = "flex";
  });
}

async function ensureSystemMember(user) {
  let defaultName = user.user_metadata?.full_name || user.user_metadata?.name || user.raw_user_meta_data?.name || user.user_metadata?.nickname;
  if (!defaultName) {
    if (user.email && !user.email.startsWith("line_")) {
      defaultName = user.email.split("@")[0];
    } else {
      defaultName = "球友";
    }
  }
  
  let lineUserId = null;
  const metaSub = user.raw_user_meta_data?.sub || user.user_metadata?.sub;
  if (metaSub && typeof metaSub === "string" && metaSub.startsWith("U") && metaSub.length === 33) {
    lineUserId = metaSub;
  }
  
  if (!lineUserId && user.user_metadata?.line_user_id) {
    lineUserId = user.user_metadata.line_user_id;
  }

  if (!lineUserId) {
    const identId = user.identities?.[0]?.identity_id;
    if (identId && typeof identId === "string" && identId.startsWith("U") && identId.length === 33) {
      lineUserId = identId;
    }
  }
  
  if (!lineUserId) {
    lineUserId = user.raw_user_meta_data?.sub || user.user_metadata?.sub || user.identities?.[0]?.identity_id || null;
  }

  // 1. 優先以 Auth user.id 查詢
  let data = null;
  const { data: userById } = await client
    .from("users")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (userById) {
    data = userById;
  } else if (lineUserId) {
    // 2. 若以 ID 查無資料，但有 LINE User ID，比對既有已匯入/已綁定的球友 (防止 duplicate key 衝突)
    const { data: userByLine } = await client
      .from("users")
      .select("*")
      .eq("line_user_id", lineUserId)
      .maybeSingle();
    if (userByLine) {
      data = userByLine;
    }
  }

  if (!data && user.user_metadata?.phone) {
    const cleanMetaPhone = cleanPhone(user.user_metadata.phone);
    if (cleanMetaPhone) {
      const { data: userByPhone } = await client
        .from("users")
        .select("*")
        .eq("phone", cleanMetaPhone)
        .maybeSingle();
      if (userByPhone) {
        data = userByPhone;
      }
    }
  }

  if (!data) {
    const defaultPhone = user.user_metadata?.phone || null;
    const { data: inserted, error: insertError } = await client
      .from("users")
      .insert({ id: user.id, name: defaultName, phone: defaultPhone, line_user_id: lineUserId })
      .select()
      .single();
    if (insertError) {
      console.error("Error creating user record:", insertError);
      // 若因 line_user_id unique 衝突，再次嘗試以 line_user_id 取得既有球友資料
      if (insertError.code === "23505" && lineUserId) {
        const { data: retryUser } = await client
          .from("users")
          .select("*")
          .eq("line_user_id", lineUserId)
          .maybeSingle();
        if (retryUser) return { ...retryUser, nickname: retryUser.name };
      }
      return null;
    }
    return { ...inserted, nickname: inserted.name };
  } else {
    const shouldUpdateName = (data.name === "球友" || !data.name) && defaultName && defaultName !== "球友";
    const hasValidLineId = data.line_user_id && typeof data.line_user_id === "string" && data.line_user_id.startsWith("U") && data.line_user_id.length === 33;
    const hasNewValidLineId = lineUserId && typeof lineUserId === "string" && lineUserId.startsWith("U") && lineUserId.length === 33;
    const shouldUpdateLine = hasNewValidLineId && (!hasValidLineId || lineUserId !== data.line_user_id);

    if (shouldUpdateName || shouldUpdateLine) {
      try {
        const { data: updated } = await client
          .from("users")
          .update({ 
            name: shouldUpdateName ? defaultName : data.name, 
            line_user_id: shouldUpdateLine ? lineUserId : data.line_user_id,
            updated_at: new Date().toISOString()
          })
          .eq("id", data.id)
          .select()
          .maybeSingle();
        if (updated) return { ...updated, nickname: updated.name };
      } catch (err) {
        console.warn("Update member record non-fatal warning:", err);
      }
    }
  }
  return { ...data, nickname: data.name };
}

let activeMemberTab = "clubs";
let lastEloTrend = [];
let cachedMemberUserIds = [];
let hasQueriedMatchRecords = false;

async function loadMemberMatchRecords(targetIds) {
  const allUserIds = (targetIds && targetIds.length > 0) ? targetIds : cachedMemberUserIds;
  const matchHistoryList = $("matchHistoryList");
  const matchStatsSummary = $("matchStatsSummary");

  if (!allUserIds || allUserIds.length === 0) {
    lastEloTrend = [];
    if (matchStatsSummary) matchStatsSummary.textContent = "0 場 ｜ 0勝 0敗 (勝率 0%)";
    if (matchHistoryList) {
      matchHistoryList.innerHTML = `
        <div class="empty-view-box">
          <span class="empty-icon">⚔️</span>
          <div class="empty-title">目前尚無任何積分對抗戰績</div>
          <div class="empty-desc">參加俱樂部的對抗賽並完成結算後，戰績將自動呈現在此！</div>
        </div>
      `;
    }
    drawEloChart([]);
    return;
  }

  let matches = [];
  try {
    try {
      const orFilterV2 = allUserIds.map(id => `team_a_user_ids.cs.{${id}},team_b_user_ids.cs.{${id}}`).join(",");
      const { data: v2Data } = await client
        .from("session_matches")
        .select("id, court_number, team_a_user_ids, team_b_user_ids, score_a, score_b, winner, rating_change, created_at, session:sessions(session_date, meetup_id, meetups(name, organizers(name)))")
        .or(orFilterV2)
        .order("created_at", { ascending: true });

      if (v2Data && v2Data.length > 0) {
        matches = v2Data.map(m => ({
          id: m.id,
          meetup_id: m.session?.meetup_id,
          reservation_date: m.session?.session_date,
          court_number: m.court_number,
          player_a1_id: m.team_a_user_ids?.[0],
          player_a2_id: m.team_a_user_ids?.[1],
          player_b1_id: m.team_b_user_ids?.[0],
          player_b2_id: m.team_b_user_ids?.[1],
          score_a: m.score_a,
          score_b: m.score_b,
          rating_change: m.rating_change,
          created_at: m.created_at,
          meetups: m.session?.meetups
        }));
      }
    } catch (errV2) {
      console.warn("V2 matches fetch notice:", errV2);
    }

    if (!matches || matches.length === 0) {
      const idsFilter = allUserIds.map(id => `"${id}"`).join(",");
      const orFilter = `player_a1_id.in.(${idsFilter}),player_a2_id.in.(${idsFilter}),player_b1_id.in.(${idsFilter}),player_b2_id.in.(${idsFilter})`;
      const { data: v1Data } = await client
        .from("session_match_records")
        .select(`id, meetup_id, reservation_date, court_number, player_a1_id, player_a2_id, player_b1_id, player_b2_id, score_a, score_b, rating_change, created_at, meetups(name, organizers(name))`)
        .or(orFilter)
        .order("created_at", { ascending: true });
      if (v1Data) matches = v1Data;
    }

    if (matches && matches.length > 0) {
      let currentElo = 1000;
      const eloTrend = [{ elo: 1000, date: "" }];
      const renderedMatches = [];
      let calcWins = 0;
      let calcLosses = 0;

      const playerNamesMap = new Map();
      const playerIdsQuery = [];
      matches.forEach(m => {
        [m.player_a1_id, m.player_a2_id, m.player_b1_id, m.player_b2_id].forEach(id => {
          if (id && !playerNamesMap.has(id)) {
            playerNamesMap.set(id, "");
            playerIdsQuery.push(id);
          }
        });
      });

      if (playerIdsQuery.length > 0) {
        const { data: usersData } = await client.from("users").select("id, name").in("id", playerIdsQuery);
        (usersData || []).forEach(x => {
          playerNamesMap.set(x.id, x.name);
        });
      }

      matches.forEach((m, index) => {
        const isTeamA = allUserIds.includes(m.player_a1_id) || allUserIds.includes(m.player_a2_id);
        
        let partnerName = "";
        let opponent1Name = "";
        let opponent2Name = "";
        let myScore = 0;
        let oppScore = 0;

        if (isTeamA) {
          partnerName = m.player_a2_id ? (playerNamesMap.get(m.player_a2_id) || "隊友") : "";
          opponent1Name = playerNamesMap.get(m.player_b1_id) || "對手A";
          opponent2Name = m.player_b2_id ? (playerNamesMap.get(m.player_b2_id) || "對手B") : "";
          myScore = m.score_a;
          oppScore = m.score_b;
        } else {
          partnerName = m.player_b2_id ? (playerNamesMap.get(m.player_b2_id) || "隊友") : "";
          opponent1Name = playerNamesMap.get(m.player_a1_id) || "對手A";
          opponent2Name = m.player_a2_id ? (playerNamesMap.get(m.player_a2_id) || "對手B") : "";
          myScore = m.score_b;
          oppScore = m.score_a;
        }

        let outcome = "TIE";
        if (myScore > oppScore) outcome = "WIN";
        else if (myScore < oppScore) outcome = "LOSS";

        if (outcome === "WIN") calcWins++;
        else if (outcome === "LOSS") calcLosses++;

        const change = m.rating_change || 0;
        if (outcome === "WIN") currentElo += change;
        else if (outcome === "LOSS") currentElo -= change;

        eloTrend.push({
          elo: currentElo,
          date: m.reservation_date ? m.reservation_date.slice(5) : `第${index + 1}場`
        });

        const isWin = outcome === "WIN";
        const badgeStyle = isWin
          ? "background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; font-weight: 800; font-size: 11px; padding: 2px 8px; border-radius: 6px;"
          : "background: #f8fafc; color: #64748b; border: 1px solid #e2e8f0; font-weight: 800; font-size: 11px; padding: 2px 8px; border-radius: 6px;";
        const changeColor = isWin ? "#1d4ed8" : "#64748b";
        const changeSymbol = isWin ? `+${change}` : (change > 0 ? `-${change}` : `${change}`);

        const clubPrefix = m.meetups?.organizers?.name ? `[${m.meetups.organizers.name}] ` : "";
        const formattedDate = m.reservation_date ? m.reservation_date.replace(/-/g, "/") : "";
        const partnerStr = partnerName ? ` + ${partnerName}` : "";
        const opponentsStr = opponent2Name ? `${opponent1Name} + ${opponent2Name}` : opponent1Name;

        renderedMatches.unshift(`
          <div class="match-history-row" style="display:flex; flex-direction:row; align-items:center; background:#ffffff; border:1px solid #e2e8f0; border-radius:14px; padding:14px; gap:12px; box-shadow:0 1px 3px rgba(0,0,0,0.01)">
            <div style="flex:1">
              <div style="display:flex; align-items:center; justify-content:space-between">
                <div style="display:flex; align-items:center; gap:8px">
                  <span style="${badgeStyle}">${outcome === "WIN" ? "勝" : (outcome === "LOSS" ? "敗" : "平")}</span>
                  <span style="font-size:15px; font-weight:800; color:#0f172a">${myScore} : ${oppScore}</span>
                </div>
                <span style="font-size:14px; font-weight:800; color:${changeColor}">${changeSymbol} 分</span>
              </div>
              <div style="font-size:13px; color:#475569; font-weight:700; margin-top:8px; display:flex; gap:6px; flex-wrap:wrap">
                <span>我${partnerStr}</span>
                <span style="color:#94a3b8">vs</span>
                <span>${opponentsStr}</span>
              </div>
              <div style="font-size:11px; color:#94a3b8; font-weight:600; margin-top:6px">
                📅 ${formattedDate} ｜ 🎾 ${escapeHtml(clubPrefix + (m.meetups?.name || "計分對戰"))} (第 ${m.court_number} 場)
              </div>
            </div>
          </div>
        `);
      });

      lastEloTrend = eloTrend;
      const winRate = matches.length > 0 ? ((calcWins / matches.length) * 100).toFixed(0) + "%" : "0%";
      if (matchStatsSummary) {
        matchStatsSummary.textContent = `${matches.length} 場 ｜ ${calcWins}勝 ${calcLosses}敗 (勝率 ${winRate})`;
      }
      if (matchHistoryList) {
        matchHistoryList.innerHTML = renderedMatches.join("");
      }

      drawEloChart(eloTrend);
    } else {
      lastEloTrend = [];
      if (matchStatsSummary) {
        matchStatsSummary.textContent = "0 場 ｜ 0勝 0敗 (勝率 0%)";
      }
      if (matchHistoryList) {
        matchHistoryList.innerHTML = `
          <div class="empty-view-box">
            <span class="empty-icon">⚔️</span>
            <div class="empty-title">目前尚無任何積分對抗戰績</div>
            <div class="empty-desc">參加俱樂部的對抗賽並完成結算後，戰績將自動呈現在此！</div>
          </div>
        `;
      }
      drawEloChart([]);
    }
  } catch (err) {
    if (err?.code !== "PGRST205" && !String(err?.message || "").includes("schema cache")) {
      console.warn("Match records notice:", err?.message || err);
    }
  }
}

function switchMemberTab(tab) {
  if (tab === "stats") tab = "clubs";
  activeMemberTab = tab;
  document.querySelectorAll(".member-tab-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.tab === tab);
  });
  const panels = {
    clubs: $("tabPanelClubs"),
    bookings: $("tabPanelBookings"),
    pickups: $("tabPanelPickups"),
    stats: $("tabPanelStats")
  };
  Object.entries(panels).forEach(([key, el]) => {
    if (el) el.style.display = (key === tab) ? "block" : "none";
  });
  if (tab === "stats") {
    if (!hasQueriedMatchRecords) {
      hasQueriedMatchRecords = true;
      loadMemberMatchRecords(cachedMemberUserIds);
    } else {
      setTimeout(() => {
        if (lastEloTrend && typeof drawEloChart === "function") {
          drawEloChart(lastEloTrend);
        }
      }, 60);
    }
  }
}

function initMemberTabs() {
  const tabsNav = $("memberTabsNav");
  if (!tabsNav) return;
  tabsNav.querySelectorAll(".member-tab-btn").forEach(btn => {
    btn.onclick = () => {
      const tab = btn.dataset.tab;
      switchMemberTab(tab);
    };
  });
}

function initSkillChips() {
  const chipsRow = $("skillChipsRow");
  if (!chipsRow) return;
  chipsRow.querySelectorAll(".skill-chip-btn").forEach(btn => {
    btn.onclick = () => {
      chipsRow.querySelectorAll(".skill-chip-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      if ($("profileSkillLevel")) {
        $("profileSkillLevel").value = btn.dataset.value;
      }
    };
  });
}

function drawEloChart(trend) {
  const container = $("eloChartContainer");
  if (!container) return;

  if (!trend || trend.length < 2) {
    container.innerHTML = `
      <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; padding:24px; gap:8px;">
        <span style="font-size:32px;">📊</span>
        <p style="color:var(--muted); font-style:italic; font-size:13.5px; font-weight:600; text-align:center;">需要至少 2 場對抗賽數據才能顯示積分走勢。</p>
      </div>
    `;
    return;
  }

  const width = Math.min(640, container.clientWidth || 340);
  const height = 190;
  const paddingLeft = 42;
  const paddingRight = 20;
  const paddingTop = 20;
  const paddingBottom = 32;

  const chartWidth = width - paddingLeft - paddingRight;
  const chartHeight = height - paddingTop - paddingBottom;

  const elos = trend.map(t => t.elo);
  const minElo = Math.min(...elos) - 15;
  const maxElo = Math.max(...elos) + 15;
  const range = maxElo - minElo || 40;
  const pointsCount = trend.length;

  const coords = trend.map((t, idx) => {
    const x = paddingLeft + (idx / (pointsCount - 1)) * chartWidth;
    const y = height - paddingBottom - ((t.elo - minElo) / range) * chartHeight;
    return { x, y, elo: t.elo, date: t.date };
  });

  const polylinePoints = coords.map(c => `${c.x},${c.y}`).join(" ");
  const polygonPoints = `${coords[0].x},${height - paddingBottom} ` + polylinePoints + ` ${coords[coords.length - 1].x},${height - paddingBottom}`;

  // Grid lines
  let gridsHtml = "";
  const gridCount = 4;
  for (let i = 0; i <= gridCount; i++) {
    const val = Math.round(minElo + (i / gridCount) * range);
    const y = height - paddingBottom - (i / gridCount) * chartHeight;
    gridsHtml += `
      <line x1="${paddingLeft}" y1="${y}" x2="${width - paddingRight}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="4 4" stroke-width="1"/>
      <text x="${paddingLeft - 8}" y="${y + 4}" fill="#94a3b8" font-size="10" text-anchor="end" font-weight="bold">${val}</text>
    `;
  }

  // Dots
  let dotsHtml = "";
  coords.forEach((c, idx) => {
    let dotColor = "#2563eb";
    if (idx > 0) {
      const prevElo = coords[idx - 1].elo;
      if (c.elo > prevElo) dotColor = "#3b82f6";
      else if (c.elo < prevElo) dotColor = "#ef4444";
    }
    dotsHtml += `
      <circle cx="${c.x}" cy="${c.y}" r="4.5" fill="${dotColor}" stroke="#ffffff" stroke-width="2" style="cursor:pointer;">
        <title>${idx === 0 ? "初始積分" : `第 ${idx} 局`}: ${c.elo} 分${c.date ? ` (${c.date})` : ""}</title>
      </circle>
    `;
  });

  let xLabelsHtml = "";
  const labelInterval = Math.max(1, Math.ceil(pointsCount / 6));
  coords.forEach((c, idx) => {
    if (idx % labelInterval === 0 || idx === pointsCount - 1) {
      xLabelsHtml += `
        <text x="${c.x}" y="${height - 10}" fill="#94a3b8" font-size="9.5" text-anchor="middle" font-weight="bold">${idx === 0 ? "起點" : `局${idx}`}</text>
      `;
    }
  });

  const svgHtml = `
    <svg width="100%" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" style="overflow:visible; display:block;">
      <defs>
        <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#2563eb" stop-opacity="0.25"/>
          <stop offset="100%" stop-color="#2563eb" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      ${gridsHtml}
      <polygon points="${polygonPoints}" fill="url(#chartGrad)"/>
      <polyline points="${polylinePoints}" fill="none" stroke="#2563eb" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      ${xLabelsHtml}
      ${dotsHtml}
    </svg>
  `;

  container.innerHTML = svgHtml;
}

window.renderMemberBookingsUI = function(targetContainer) {
  const container = targetContainer || $("userBookingsList");
  if (!container || !window._allMemberBookings) return;

  const data = window._allMemberBookings;
  const currentFilter = window._currentBookingFilter || "all";
  const displayItems = data[currentFilter] || data.all || [];

  if (data.all.length === 0) {
    container.innerHTML = `
      <div class="empty-view-box">
        <span class="empty-icon">📅</span>
        <div class="empty-title">目前無任何預約紀錄</div>
        <div class="empty-desc">歡迎至「立即預約」挑選心儀場次進行報名！</div>
      </div>
    `;
    return;
  }

  // 1. Subfilter bar
  let html = `
    <div class="booking-subfilter-bar">
      <button type="button" class="subfilter-btn ${currentFilter === 'all' ? 'active' : ''}" onclick="window.switchBookingFilter('all')">
        全部 (${data.all.length})
      </button>
      <button type="button" class="subfilter-btn ${currentFilter === 'upcoming' ? 'active' : ''}" onclick="window.switchBookingFilter('upcoming')">
        即將到來 (${data.upcoming.length})
      </button>
      <button type="button" class="subfilter-btn ${currentFilter === 'past' ? 'active' : ''}" onclick="window.switchBookingFilter('past')">
        歷史場次 (${data.past.length})
      </button>
    </div>
  `;

  // 2. Empty state for selected filter
  if (displayItems.length === 0) {
    if (currentFilter === "upcoming") {
      html += `
        <div class="empty-view-box" style="padding: 32px 16px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 18px;">
          <span class="empty-icon" style="font-size: 32px;">⏰</span>
          <div class="empty-title" style="font-size: 15px; margin-top: 6px;">目前沒有即將到來的預約</div>
          <div class="empty-desc" style="font-size: 13px; max-width: 380px;">您目前所有的預約場次均已順利結束。歡迎前往首頁挑選全新場次！</div>
          <a href="/#meetupsSection" class="btn-primary" style="margin-top: 14px; font-size: 13px; padding: 8px 18px; border-radius: 10px; text-decoration: none; display: inline-flex; align-items: center; gap: 6px;">
            🔍 探索最新活動場次
          </a>
        </div>
      `;
    } else {
      html += `
        <div class="empty-view-box" style="padding: 32px 16px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 18px;">
          <span class="empty-icon" style="font-size: 32px;">📅</span>
          <div class="empty-title" style="font-size: 15px;">此分類目前無預約紀錄</div>
        </div>
      `;
    }
    container.innerHTML = html;
    return;
  }

  // 3. Render Card List
  html += `<div class="booking-cards-list" style="display: flex; flex-direction: column; gap: 12px;">`;

  displayItems.forEach(s => {
    // Date Tile
    let monthStr = "--";
    let dayStr = "--";
    let weekdayStr = "";
    if (s.dateStr) {
      const d = dateFromISO(s.dateStr);
      monthStr = `${d.getMonth() + 1}月`;
      dayStr = d.getDate();
      weekdayStr = (typeof weekdaysFull !== 'undefined' && weekdaysFull[d.getDay()]) ? weekdaysFull[d.getDay()] : "";
    }

    // Status Badge
    let statusClass = "status-confirmed";
    let statusText = "✓ 正取";
    let statusInlineStyle = "";
    const isSessionAutoCancelled = Boolean(s.session_auto_cancelled);
    if (isSessionAutoCancelled) {
      statusClass = "status-absent";
      statusText = "❌ 未成團取消";
      statusInlineStyle = "background:#fef2f2;color:#dc2626;border:1px solid #fecaca;font-weight:900;";
    } else if (s.status === "absent") {
      statusClass = "status-absent";
      statusText = "已請假";
    } else if (s.isAttended) {
      statusClass = "status-attended";
      statusText = "✓ 已出席";
    } else if (s.isPast) {
      statusClass = "status-past";
      statusText = "🏁 已結束";
    } else if (s.is_member) {
      statusClass = "status-member";
      statusText = "👑 固定會員";
    } else if (s.status === "confirmed") {
      statusClass = "status-confirmed";
      statusText = "✓ 正取";
    } else if (s.is_tentative) {
      statusClass = "status-tentative";
      statusText = "⏳ 彈性候補";
    } else if (s.status === "waitlist") {
      statusClass = "status-waitlist";
      statusText = "⌛ 候補中";
    } else {
      statusClass = "status-other";
      statusText = escapeHtml(s.status);
    }

    // Time Text
    let timeStr = "";
    if (s.startTime && s.endTime) {
      timeStr = `${s.startTime} - ${s.endTime}`;
    } else if (s.startTime) {
      timeStr = `${s.startTime} 開始`;
    } else {
      timeStr = "時間另行公告";
    }

    const bDurationText = calculateDurationText(s.startTime, s.endTime);
    const bDurationBadgeHtml = bDurationText ? `<span class="badge duration-badge" style="margin-left: 6px; font-size: 11px; padding: 2px 7px; background: #f1f5f9; color: #334155; border: 1px solid #cbd5e1; font-weight: 800; border-radius: 6px; vertical-align: middle; display: inline-flex; align-items: center; gap: 3px;">⏱️ ${bDurationText}</span>` : "";

    // Location & Map
    const mObj = s.meetup || s.meetups || {};
    const address = mObj.address || "";
    const streetAddress = mObj.street_address || "";
    const city = mObj.city || "";
    const venueText = `${city ? city + " " : ""}${address}${streetAddress ? ` (${streetAddress})` : ""}`.trim() || "球館/場地另行通知";
    let mapChipHtml = "";
    const mapQuery = streetAddress || address;
    if (mapQuery && mapQuery.trim()) {
      const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`;
      mapChipHtml = `
        <a href="${mapUrl}" target="_blank" rel="noopener noreferrer" class="booking-map-chip" title="開啟 Google 地圖導航">
          導航 ↗
        </a>
      `;
    }

    // Fee & Payment
    const feeVal = mObj.member_fee || mObj.guest_fee;
    const feeLabel = feeVal ? `$${feeVal}/人` : "現場收費";
    let methodLabel = "";
    if (s.payment_method === "free") {
      methodLabel = "免費出席";
    } else if (s.is_member) {
      methodLabel = "會員保留席";
    } else if (s.payment_method === "wallet") {
      methodLabel = "點數扣款";
    } else if (s.payment_method === "cash") {
      methodLabel = "現場付現";
    } else if (s.payment_method) {
      methodLabel = escapeHtml(s.payment_method);
    }
    const paymentFeeText = s.payment_method === "free" ? "免費出席" : (methodLabel ? `${feeLabel} · ${methodLabel}` : feeLabel);

    const paidBadgeHtml = s.is_paid ? `<span class="badge-micro-paid">已繳費</span>` : "";
    const attendedBadgeHtml = s.arrived_count > 0
      ? `<span class="badge-micro-attended">${s.payment_method === "free" ? "已簽到（免費）" : s.payment_method === "wallet" ? "已簽到扣點" : "已簽到"}</span>`
      : "";

    // Note Box
    const noteHtml = s.note ? `<div class="booking-note-box">💬 備註：${escapeHtml(s.note)}</div>` : "";

    // Footer & Actions
    let footerTipHtml = "";
    let actionButtonsHtml = "";

    if (isSessionAutoCancelled) {
      footerTipHtml = `<span class="booking-tip-text warn" style="color:#dc2626;font-weight:800;">🛑 ${escapeHtml(s.auto_cancel_reason || "本場因未達成團人數門檻已自動取消，請勿前往球場")}</span>`;
    } else if (s.isPast) {
      footerTipHtml = `<span class="booking-tip-text muted">此場次活動已圓滿結束</span>`;
    } else if (s.is_tentative) {
      footerTipHtml = `<span class="booking-tip-text tentative">已為您保留候補資格，請確認出席</span>`;
      if (!s.blockCheck.blocked && s.arrived_count === 0) {
        actionButtonsHtml += `
          <button type="button" class="btn-booking-cancel" onclick="cancelMemberDashboardSignup('${s.id}', '${escapeHtml(s.meetupName)}')">
            取消預約
          </button>
        `;
      }
      actionButtonsHtml += `
        <button type="button" class="btn-booking-promote" onclick="promoteTentative('${s.id}')">
          確認出席轉正 ➔
        </button>
      `;
    } else if (s.status === "waitlist") {
      footerTipHtml = `<span class="booking-tip-text hint">排隊候補中，若有名額釋出將依序自動轉正</span>`;
      if (!s.blockCheck.blocked && s.arrived_count === 0) {
        actionButtonsHtml = `
          <button type="button" class="btn-booking-cancel" onclick="cancelMemberDashboardSignup('${s.id}', '${escapeHtml(s.meetupName)}')">
            退出候補
          </button>
        `;
      }
    } else if (s.is_member) {
      if (s.status === "absent") {
        footerTipHtml = `<span class="booking-tip-text muted" style="color:#b91c1c;">您此場次已線上登記請假，名額已釋出</span>`;
      } else if (!s.blockCheck.blocked && s.arrived_count === 0) {
        footerTipHtml = `<span class="booking-tip-text hint">固定會員席位・開賽前可線上請假</span>`;
        actionButtonsHtml = `
          <button type="button" class="btn-booking-cancel" style="color:#b91c1c;border-color:#fca5a5;" onclick="cancelMemberDashboardLeave('${s.meetup_id || s.meetup?.id}', '${s.dateStr || s.reservation_date}', '${escapeHtml(s.meetupName)}')">
            我要請假
          </button>
        `;
      } else if (s.arrived_count > 0) {
        footerTipHtml = `<span class="booking-tip-text attended">您已完成現場簽到出席</span>`;
      } else {
        footerTipHtml = `<span class="booking-tip-text warn">⚠️ ${s.blockCheck.reason || "已逾線上請假時限，如需請假請聯繫主辦方"}</span>`;
      }
    } else {
      // Confirmed upcoming
      if (!s.blockCheck.blocked && s.arrived_count === 0) {
        footerTipHtml = `<span class="booking-tip-text hint">開賽前可線上免費取消預約</span>`;
        actionButtonsHtml = `
          <button type="button" class="btn-booking-cancel" onclick="cancelMemberDashboardSignup('${s.id}', '${escapeHtml(s.meetupName)}')">
            取消預約
          </button>
        `;
      } else if (s.arrived_count > 0) {
        footerTipHtml = `<span class="booking-tip-text attended">您已完成現場簽到出席</span>`;
      } else {
        footerTipHtml = `<span class="booking-tip-text warn">⚠️ ${s.blockCheck.reason || "已逾線上取消時限，如需請假請聯繫主辦方"}</span>`;
      }
    }

    let canEditNote = !s.isPast && !isSessionAutoCancelled && s.status !== "absent" && s.status !== "cancelled" && s.arrived_count === 0;
    if (canEditNote) {
      const editNoteBtnHtml = `
        <button type="button" class="btn-booking-edit-note" onclick="editBookingNote('${s.id}', '${s.meetup_id || s.meetup?.id || ''}', '${s.dateStr || s.reservation_date || ''}', '${escapeHtml(s.meetupName || '')}', '${escapeHtml(s.note || '').replace(/'/g, "\\'")}', ${s.is_member ? 'true' : 'false'})" style="font-size:12.5px;padding:6px 12px;border-radius:8px;font-weight:800;color:#0284c7;background:#f0f9ff;border:1px solid #bae6fd;cursor:pointer;margin-right:6px;">
          📝 修改備註
        </button>
      `;
      actionButtonsHtml = editNoteBtnHtml + actionButtonsHtml;
    }

    html += `
      <div class="booking-item-card ${s.isPast ? 'is-past' : 'is-upcoming'}">
        <div class="booking-card-top">
          <!-- Calendar Date Tile -->
          <div class="booking-date-tile ${s.isPast ? 'is-past' : ''}">
            <span class="date-tile-month">${monthStr}</span>
            <span class="date-tile-day">${dayStr}</span>
            <span class="date-tile-weekday">${weekdayStr}</span>
          </div>

          <!-- Main Info Column -->
          <div class="booking-card-main-col">
            <!-- Title & Status Badge -->
            <div class="booking-card-title-row">
              <h4 class="booking-meetup-title">${escapeHtml(s.meetupName)}</h4>
              <span class="booking-status-badge ${statusClass}" ${statusInlineStyle ? `style="${statusInlineStyle}"` : ""}>${statusText}</span>
            </div>

            <!-- Meta Chips -->
            <div class="booking-info-chips">
              <div class="booking-info-item">
                <span class="chip-icon">⏰</span>
                <span style="white-space: nowrap;">${timeStr}</span>
                ${bDurationBadgeHtml}
              </div>

              <div class="booking-info-item">
                <span class="chip-icon">📍</span>
                <span class="booking-venue-text" title="${escapeHtml(venueText)}">${escapeHtml(venueText)}</span>
                ${mapChipHtml}
              </div>

              <div class="booking-info-item">
                <span class="chip-icon">💰</span>
                <span style="white-space: nowrap;">${paymentFeeText}</span>
                ${paidBadgeHtml}
                ${attendedBadgeHtml}
              </div>
            </div>

            ${noteHtml}
          </div>
        </div>

        <!-- Footer Row -->
        <div class="booking-card-footer">
          <div>${footerTipHtml}</div>
          ${actionButtonsHtml ? `<div class="booking-actions-group">${actionButtonsHtml}</div>` : ''}
        </div>
      </div>
    `;
  });

  html += `</div>`;
  container.innerHTML = html;
};

window.switchBookingFilter = function(filterType) {
  window._currentBookingFilter = filterType;
  window.renderMemberBookingsUI();
};

async function loadMemberDashboard() {
  if (!currentUser || !currentSystemMember) return;
  try {
  
  if ($("dashboardNickname")) $("dashboardNickname").textContent = currentSystemMember.nickname || "球友";
  if ($("dashboardPhone")) $("dashboardPhone").textContent = currentSystemMember.phone || "未設定";
  if ($("dashboardMemberId")) $("dashboardMemberId").textContent = currentSystemMember.id;
  if ($("memberQrImg")) $("memberQrImg").src = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${currentSystemMember.id}`;

  const phoneWarningBanner = $("phoneWarningBanner");
  if (phoneWarningBanner) {
    if (!currentSystemMember.phone) {
      phoneWarningBanner.style.display = "flex";
    } else {
      phoneWarningBanner.style.display = "none";
    }
  }

  const avatarEl = $("dashboardAvatar");
  if (avatarEl) {
    const firstChar = (currentSystemMember.nickname || "球").charAt(0).toUpperCase();
    avatarEl.textContent = firstChar;
  }
  
  if ($("profileLineName")) {
    const lName = currentSystemMember.line_name || (currentSystemMember.line_user_id ? (currentSystemMember.name || "") : "");
    $("profileLineName").value = lName ? `${lName}` : "尚未綁定 LINE";
  }
  if ($("profileDisplayName")) $("profileDisplayName").value = currentSystemMember.display_name || "";
  if ($("profileNickname")) $("profileNickname").value = currentSystemMember.display_name || currentSystemMember.name || "";
  if ($("profilePhone")) $("profilePhone").value = currentSystemMember.phone || "";
  let userSkill = currentSystemMember.skill_level || "beginner";
  if (userSkill === "2.0") userSkill = "first_time";
  else if (userSkill === "2.5") userSkill = "beginner";
  else if (userSkill === "2.75" || userSkill === "3.0") userSkill = "normal";
  else if (userSkill === "3.5") userSkill = "advanced";
  else if (userSkill === "4.0") userSkill = "pro";
  if ($("profileSkillLevel")) $("profileSkillLevel").value = userSkill;
  document.querySelectorAll("#skillChipsRow .skill-chip-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.value === userSkill);
  });

  if ($("profileDuprRating")) {
    const rNum = Number(currentSystemMember.rating);
    $("profileDuprRating").value = (!isNaN(rNum) && rNum > 0 && rNum <= 10) ? rNum.toFixed(2) : "";
  }
  if ($("profileDuprId")) {
    $("profileDuprId").value = currentSystemMember.dupr_id || "";
  }
  updateDuprStatusBadge(currentSystemMember.dupr_id, currentSystemMember.rating);

  const cleanPh = cleanPhone(currentSystemMember.phone);

  // ==========================================
  // Wave 1: 核心資料平行並發請求 (Promise.all)
  // ==========================================
  const pClubs = (async () => {
    const { data: rows } = await client
      .from("organizer_members")
      .select("id, balance, member_type, status, note, payer_member_id, organizer:organizers(id, name)")
      .eq("user_id", currentSystemMember.id);
    const list = rows || [];
    const payerIds = [...new Set(list.map(r => r.payer_member_id).filter(Boolean))];
    let payerMap = {};
    if (payerIds.length > 0) {
      const { data: payers } = await client
        .from("organizer_members")
        .select("id, balance")
        .in("id", payerIds);
      if (payers) {
        payers.forEach(p => { payerMap[p.id] = Number(p.balance || 0); });
      }
    }
    return list.map(r => {
      const rawNote = String(r.note || "");
      const match = rawNote.match(/\[FREE_UNTIL:(\d{4}-\d{2}-\d{2})\]/);
      const freeUntil = match ? match[1] : null;
      return {
        id: r.id,
        payer_member_id: r.payer_member_id || null,
        balance: r.payer_member_id && payerMap[r.payer_member_id] !== undefined
          ? payerMap[r.payer_member_id]
          : Number(r.balance || 0),
        free_until: freeUntil,
        remaining_times: null,
        status: r.status,
        rating: currentSystemMember.rating || 1000,
        organizers: r.organizer || { id: "", name: "特約球隊" }
      };
    });
  })();

  const pBookings = (async () => {
    try {
      const [signupsRes, omRes] = await Promise.all([
        client
          .from("session_participants")
          .select(`
            id,
            status,
            people_count,
            payment_method,
            is_paid,
            arrived_count,
            note,
            created_at,
            session:sessions (
              id,
              session_date,
              status,
              session_notes,
              meetup:meetups (
                id,
                name,
                start_time,
                end_time,
                start_date,
                end_date,
                is_one_off,
                one_off_date,
                is_active,
                address,
                street_address,
                city,
                guest_fee,
                member_fee,
                capacity,
                cancel_deadline_hours,
                gear
              )
            )
          `)
          .eq("user_id", currentSystemMember.id)
          .neq("status", "cancelled")
          .order("created_at", { ascending: false }),
        client
          .from("organizer_members")
          .select(`
            id,
            user_id,
            status,
            note,
            member_meetup_subscriptions (
              meetup_id,
              meetup:meetups (
                id,
                name,
                city,
                address,
                street_address,
                start_time,
                end_time,
                start_date,
                end_date,
                weekdays,
                is_one_off,
                one_off_date,
                is_active,
                guest_fee,
                member_fee,
                capacity,
                cancel_deadline_hours
              )
            )
          `)
          .eq("user_id", currentSystemMember.id)
          .eq("status", "active")
      ]);

      const regularSignups = signupsRes.data || [];
      const omList = omRes.data || [];

      // 1. 整理會員固定開團未來場次 (42天 / 6週內)
      const now = new Date();
      const activeMemberMeetups = [];
      omList.forEach(om => {
        (om.member_meetup_subscriptions || []).forEach(sub => {
          if (sub.meetup && sub.meetup.is_active !== false) {
            activeMemberMeetups.push({
              omId: om.id,
              omNote: om.note,
              meetup: sub.meetup
            });
          }
        });
      });

      const candidateMemberSessions = [];
      activeMemberMeetups.forEach(({ omId, omNote, meetup }) => {
        const weekdays = new Set((meetup.weekdays || []).map(Number));
        for (let i = 0; i <= 42; i++) {
          const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
          const dayOfWeek = d.getDay();
          const yr = d.getFullYear();
          const mo = String(d.getMonth() + 1).padStart(2, "0");
          const dy = String(d.getDate()).padStart(2, "0");
          const dateStr = `${yr}-${mo}-${dy}`;

          let matches = false;
          if (meetup.is_one_off && meetup.one_off_date === dateStr) {
            matches = true;
          } else if (!meetup.is_one_off && weekdays.has(dayOfWeek)) {
            if (meetup.start_date && dateStr < meetup.start_date) continue;
            if (meetup.end_date && dateStr > meetup.end_date) continue;
            matches = true;
          }
          if (!matches) continue;

          // 判斷當天是否已結束
          const timeToCheck = (meetup.end_time || meetup.start_time || "23:59").slice(0, 5);
          const [h, min] = timeToCheck.split(":").map(Number);
          const sessionEnd = new Date(yr, Number(mo) - 1, Number(dy), isNaN(h) ? 23 : h, isNaN(min) ? 59 : min, 0);
          if (now > sessionEnd) continue;

          candidateMemberSessions.push({
            omId,
            omNote,
            meetup,
            dateStr
          });
        }
      });

      let sessionMap = new Map();
      if (candidateMemberSessions.length > 0) {
        const meetupIds = [...new Set(candidateMemberSessions.map(c => c.meetup.id))];
        const dateStrs = [...new Set(candidateMemberSessions.map(c => c.dateStr))];
        const { data: dbSessions } = await client
          .from("sessions")
          .select("id, meetup_id, session_date, status, session_notes")
          .in("meetup_id", meetupIds)
          .in("session_date", dateStrs);

        (dbSessions || []).forEach(s => {
          sessionMap.set(`${s.meetup_id}_${s.session_date}`, s);
        });
      }

      const memberUpcoming = [];
      candidateMemberSessions.forEach(c => {
        const key = `${c.meetup.id}_${c.dateStr}`;
        const s = sessionMap.get(key);
        const isAutoCancel = s && ["cancelled", "closed"].includes(s.status) && String(s.session_notes || "").includes("自動取消");
        if (s && s.status === "cancelled" && !isAutoCancel) {
          return;
        }

        const existingParticipant = regularSignups.find(sp =>
          sp.session?.meetup?.id === c.meetup.id && sp.session?.session_date === c.dateStr
        );

        const isAbsent = existingParticipant?.status === "absent";
        const status = isAbsent ? "absent" : (existingParticipant?.status || "confirmed");
        const rawPartNote = existingParticipant?.note || "";
        const cleanPartNote = ["會員線上自主請假", "LINE行前提醒自主請假", "已登記請假"].includes(String(rawPartNote).trim()) ? "" : rawPartNote;

        memberUpcoming.push({
          id: existingParticipant?.id || `member-${c.omId}-${c.dateStr}`,
          session_id: s?.id || existingParticipant?.session?.id || existingParticipant?.session_id || null,
          status: status,
          session_auto_cancelled: Boolean(isAutoCancel),
          auto_cancel_reason: isAutoCancel
            ? String(s?.session_notes || "").replace(/\[FORCE_FULL\]\n?/g, "").replace(/\[RESERVED:\d+\]\n?/g, "").replace(/\[RESERVED_NAMES:[^\]]*\]\n?/g, "").replace(/\[RESERVED_SKILLS:[^\]]*\]\n?/g, "").trim()
            : "",
          is_member: true,
          people_count: 1,
          payment_method: "member_subscription",
          is_paid: true,
          arrived_count: existingParticipant?.arrived_count || 0,
          note: isAbsent ? "已登記請假" : cleanPartNote,
          created_at: null,
          reservation_date: c.dateStr,
          meetup_id: c.meetup.id,
          meetup: c.meetup,
          meetups: c.meetup
        });
      });

      // 2. 整理一般報名 (排除已在會員固定場次中的紀錄)
      const memberMeetupIds = new Set(activeMemberMeetups.map(x => x.meetup.id));
      const memberMeetupDateKeys = new Set(memberUpcoming.map(m => `${m.meetup_id}_${m.reservation_date}`));
      const regularMapped = regularSignups
        .filter(sp => {
          if (sp.status === "cancelled") return false;
          const isAutoCancel = ["cancelled", "closed"].includes(sp.session?.status) && String(sp.session?.session_notes || "").includes("自動取消");
          if (sp.session?.status === "cancelled" && !isAutoCancel) return false;
          const m = sp.session?.meetup;
          const dStr = sp.session?.session_date || "";
          if (m && !m.is_one_off) {
            if (m.start_date && dStr && dStr < m.start_date) return false;
            if (m.end_date && dStr && dStr > m.end_date) return false;
          }
          const key = `${sp.session?.meetup?.id}_${sp.session?.session_date}`;
          if (memberMeetupDateKeys.has(key)) return false;
          return true;
        })
        .map(s => {
          const isAutoCancel = ["cancelled", "closed"].includes(s.session?.status) && String(s.session?.session_notes || "").includes("自動取消");
          return {
            id: s.id,
            session_id: s.session?.id || s.session_id,
            status: s.status,
            session_auto_cancelled: Boolean(isAutoCancel),
            auto_cancel_reason: isAutoCancel
              ? String(s.session?.session_notes || "").replace(/\[FORCE_FULL\]\n?/g, "").replace(/\[RESERVED:\d+\]\n?/g, "").replace(/\[RESERVED_NAMES:[^\]]*\]\n?/g, "").replace(/\[RESERVED_SKILLS:[^\]]*\]\n?/g, "").trim()
              : "",
            is_member: memberMeetupIds.has(s.session?.meetup?.id),
            people_count: s.people_count || 1,
            payment_method: s.payment_method || "",
            is_paid: !!s.is_paid,
            arrived_count: s.arrived_count || (s.status === "attended" ? (s.people_count || 1) : 0),
            note: s.note || "",
            is_tentative: s.status === "tentative" || !!s.is_tentative,
            created_at: s.created_at,
            reservation_date: s.session?.session_date || "",
            meetup_id: s.session?.meetup?.id,
            meetup: s.session?.meetup || { id: "", name: "球敘活動" },
            meetups: s.session?.meetup || { id: "", name: "球敘活動" }
          };
        });

      return [...memberUpcoming, ...regularMapped];
    } catch (err) {
      console.error("pBookings exception:", err);
      return [];
    }
  })();

  const pPickups = (async () => {
    if (!currentSystemMember?.id) return { myMeetups: [], signupsByMeetup: {} };
    try {
      const { data, error } = await client
        .from("meetups")
        .select(`
          *,
          sessions (
            id,
            session_date,
            status,
            session_notes,
            session_participants (
              id,
              people_count,
              status,
              user:users (
                id,
                name,
                phone
              )
            )
          )
        `)
        .eq("creator_user_id", currentSystemMember.id)
        .order("created_at", { ascending: false });

      if (error) {
        console.warn("pPickups error:", error);
        return { myMeetups: [], signupsByMeetup: {} };
      }

      const myMeetups = (data || []).map(m => {
        const session = (m.sessions && m.sessions.length > 0) ? m.sessions[0] : null;
        let feeVal = "場租平分";
        if (m.guest_fee !== null && m.guest_fee !== undefined) {
          const gNum = Number(m.guest_fee);
          if (gNum === -1) feeVal = "場租平分";
          else if (gNum === 0) feeVal = "免費";
          else if (!isNaN(gNum) && gNum > 0) feeVal = `$${gNum} / 人`;
        }
        return {
          ...m,
          start_date: m.one_off_date || session?.session_date || "",
          fee: feeVal,
          guest_fee: m.guest_fee,
          session_id: session?.id,
          session_status: session?.status || "open",
          session_notes: session?.session_notes || ""
        };
      });

      const signupsByMeetup = {};
      (data || []).forEach(m => {
        const session = (m.sessions && m.sessions.length > 0) ? m.sessions[0] : null;
        const participants = session?.session_participants || [];
        signupsByMeetup[String(m.id)] = participants.map(p => ({
          id: p.id,
          nickname: p.user?.name || "球友",
          people_count: p.people_count || 1,
          status: p.status
        }));
      });

      return { myMeetups, signupsByMeetup };
    } catch (err) {
      console.warn("pPickups exception:", err);
      return { myMeetups: [], signupsByMeetup: {} };
    }
  })();
  const pSignupIds = Promise.resolve([]);
  const pFallbackRating = Promise.resolve(currentSystemMember.rating || 1000);

  const [clubMembers, upcomingSignups, pickupsData, userSignupIds, fallbackRating] = await Promise.all([
    pClubs,
    pBookings,
    pPickups,
    pSignupIds,
    pFallbackRating
  ]);

  // Update badge for Clubs
  const badgeClubs = $("badgeClubsCount");
  if (badgeClubs) {
    badgeClubs.textContent = clubMembers.length;
    badgeClubs.style.display = clubMembers.length > 0 ? "inline-flex" : "none";
  }

  // 取得並顯示會員/球友的最新戰力積分 (若有多個團，以最高分數顯示在個人主卡片)
  let userRating = null;
  if (clubMembers && clubMembers.length > 0) {
    const ratings = clubMembers.map(m => m.rating).filter(r => r !== null && r !== undefined);
    if (ratings.length > 0) {
      userRating = Math.max(...ratings);
    }
  }
  if (!userRating && fallbackRating) {
    userRating = fallbackRating;
  }

  if (userRating) {
    if ($("dashboardRating")) $("dashboardRating").textContent = userRating;
    if ($("dashboardDupr")) {
      const computedDupr = Math.max(2.0, 2.0 + (Number(userRating) - 1000) / 400);
      $("dashboardDupr").textContent = computedDupr.toFixed(2);
    }
    if ($("dashboardRatingPill")) $("dashboardRatingPill").style.display = "inline-flex";
    if ($("ratingInfoBanner")) $("ratingInfoBanner").style.display = "flex";
  } else {
    if ($("dashboardRatingPill")) $("dashboardRatingPill").style.display = "none";
    if ($("ratingInfoBanner")) $("ratingInfoBanner").style.display = "none";
  }

  const balancesList = $("balancesList");
  if (balancesList) {
    balancesList.innerHTML = "";
    
    let lowBalanceDetected = false;

    if (clubMembers.length === 0) {
      balancesList.innerHTML = `
        <div class="empty-view-box">
          <span class="empty-icon">🏢</span>
          <div class="empty-title">尚未加入任何俱樂部或無會員紀錄</div>
          <div class="empty-desc">向球館教練或團主出示您的專屬 QR Code / 系統 ID，即可完成跨場儲值與卡位綁定！</div>
        </div>
      `;
    } else {
      clubMembers.forEach(m => {
        const isActive = m.status === "active";
        const clubName = m.organizers?.name || m.meetups?.organizers?.name || m.meetups?.name || "未知俱樂部";
        const balanceVal = m.balance !== undefined ? m.balance : (m.remaining_times * 200);
        
        let feeVal = 200;
        if (m.member_meetup_subscriptions && m.member_meetup_subscriptions.length > 0) {
          const prices = m.member_meetup_subscriptions.map(s => s.meetups?.member_price || 200);
          feeVal = Math.max(...prices);
        } else if (m.meetups?.member_price !== undefined) {
          feeVal = m.meetups.member_price;
        }
        
        // 僅對「活躍」且不在免付費期限內的會員進行餘額不足的卡位警示
        const nowD = new Date();
        const todayStr = `${nowD.getFullYear()}-${String(nowD.getMonth() + 1).padStart(2, '0')}-${String(nowD.getDate()).padStart(2, '0')}`;
        const isFreeActive = Boolean(m.free_until && m.free_until >= todayStr);
        const isLow = isActive && !isFreeActive && (balanceVal < feeVal);
        if (isLow) lowBalanceDetected = true;

        const ratingVal = m.rating !== null && m.rating !== undefined ? m.rating : 1000;
        const duprVal = (ratingVal / 500).toFixed(2);

        const div = document.createElement("div");
        div.className = `wallet-item-card ${isActive ? 'active-wallet' : 'inactive-wallet'}`;
        div.style.background = "#ffffff";
        div.style.border = "1px solid #f1f5f9";
        div.style.boxShadow = "0 4px 12px rgba(15,23,42,0.03)";
        div.style.borderRadius = "18px";
        div.style.padding = "16px";
        div.style.display = "flex";
        div.style.flexDirection = "column";
        div.style.gap = "14px";
        div.style.marginTop = "12px";

        div.innerHTML = `
          <!-- Header Row -->
          <div style="display: flex; align-items: center; justify-content: space-between; width: 100%; gap: 12px;">
            <div style="display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1;">
              <!-- Circle Initials Icon -->
              <div style="width: 38px; height: 38px; border-radius: 50%; background: ${isActive ? 'rgba(37, 99, 235, 0.08)' : '#f1f5f9'}; border: 1px solid ${isActive ? 'rgba(37, 99, 235, 0.2)' : '#e2e8f0'}; display: flex; align-items: center; justify-content: center; color: ${isActive ? '#2563eb' : '#64748b'}; font-weight: 900; font-size: 15px; flex-shrink: 0;">
                ${escapeHtml(clubName.charAt(0))}
              </div>
              <div style="display: flex; flex-direction: column; min-width: 0;">
                <span style="font-weight: 900; font-size: 16px; color: ${isActive ? '#0f172a' : '#64748b'}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(clubName)}</span>
                <span style="font-size: 11px; color: ${isActive ? '#2563eb' : '#94a3b8'}; font-weight: 700; margin-top: 2px;">${isActive ? '🔵 使用中' : '⚪ 已停用'}</span>
              </div>
            </div>
          </div>
          
          <!-- Balance Row -->
          <div style="display: flex; align-items: center; justify-content: space-around; border-top: 1px solid #f1f5f9; border-bottom: 1px solid #f1f5f9; padding: 14px 0; width: 100%; gap: 12px;">
            <div style="display: flex; flex-direction: column; gap: 4px; align-items: center; justify-content: center; flex: 1;">
              <span style="font-size: 11px; color: #64748b; font-weight: 700; letter-spacing: 0.5px;">儲值餘額</span>
              <span style="font-size: 20px; font-weight: 900; color: #2563eb; white-space: nowrap;">
                ${balanceVal} <span style="font-size: 12px; font-weight: 700; color: #94a3b8;">點</span>
              </span>
            </div>
            ${m.free_until ? `
              <div style="width: 1px; height: 32px; background: #e2e8f0;"></div>
              <div style="display: flex; flex-direction: column; gap: 4px; align-items: center; justify-content: center; flex: 1;">
                <span style="font-size: 11px; color: #64748b; font-weight: 700; letter-spacing: 0.5px;">免付費期限</span>
                <span style="font-size: 15px; font-weight: 900; color: ${isFreeActive ? '#059669' : '#dc2626'}; white-space: nowrap;">
                  ${escapeHtml(m.free_until)}
                </span>
              </div>
            ` : ''}
          </div>

          ${isLow ? `
            <div style="color: var(--danger); font-size: 12px; font-weight: 700; background: rgba(239, 68, 68, 0.05); padding: 8px; border-radius: 8px; text-align: center; width: 100%;">
              ⚠️ 餘額不足以支付下週預約，請儘速儲值
            </div>
          ` : ''}
          
          <button type="button" class="btn-secondary" style="width: 100%; font-size: 13px; border-radius: 10px; height: 36px; display: inline-flex; align-items: center; justify-content: center; font-weight: 700; cursor: pointer; border: 1px solid #e2e8f0; background: #f8fafc; color: #475569; transition: all 0.2s;" onclick="showTransactions('${m.id}', '${escapeHtml(clubName)}', '${m.payer_member_id || ''}')">
            🔍 交易明細
          </button>
        `;
        balancesList.appendChild(div);
      });
    }

    const warningBanner = $("balanceWarningBanner");
    if (warningBanner) {
      warningBanner.style.display = lowBalanceDetected ? "flex" : "none";
    }
  }

  const upcomingList = $("userBookingsList");
  if (upcomingList) {
    let bookingCount = 0;
    if (currentSystemMember?.id || cleanPh) {
      const rawList = upcomingSignups || [];
      const now = new Date();
      
      const processed = rawList.map(s => {
        const dateStr = s.reservation_date || "";
        const meetup = s.meetup || s.meetups || {};
        const meetupName = meetup.name || "匹克球活動";
        const startTime = meetup.start_time ? meetup.start_time.slice(0, 5) : "";
        const endTime = meetup.end_time ? meetup.end_time.slice(0, 5) : "";
        
        let isPast = false;
        if (dateStr) {
          const [yr, mo, dy] = dateStr.split("-").map(Number);
          const timeToCheck = (meetup.end_time || meetup.start_time || "23:59").slice(0, 5);
          const [h, min] = timeToCheck.split(":").map(Number);
          const sessionEnd = new Date(yr, mo - 1, dy, isNaN(h) ? 23 : h, isNaN(min) ? 59 : min, 0);
          isPast = now > sessionEnd;
        }
        
        const blockCheck = isCancelBlocked(meetup, dateStr);
        const isAttended = s.arrived_count > 0 || s.status === "attended";
        
        return {
          ...s,
          dateStr,
          meetup,
          meetups: meetup,
          meetupName,
          startTime,
          endTime,
          isPast,
          blockCheck,
          isAttended
        };
      });

      // Sort upcoming chronologically (soonest first), past reverse-chronologically (newest first)
      // Limit upcoming to nearest 5 sessions as requested!
      const upcomingItems = processed
        .filter(s => !s.isPast)
        .sort((a, b) => (a.dateStr + a.startTime).localeCompare(b.dateStr + b.startTime))
        .slice(0, 5);
      const pastItems = processed
        .filter(s => s.isPast)
        .sort((a, b) => (b.dateStr + b.startTime).localeCompare(a.dateStr + a.startTime));
        
      window._allMemberBookings = {
        all: [...upcomingItems, ...pastItems],
        upcoming: upcomingItems,
        past: pastItems
      };
      
      bookingCount = processed.length;
      
      if (!window._currentBookingFilter) {
        window._currentBookingFilter = upcomingItems.length > 0 ? "upcoming" : "all";
      }
      
      window.renderMemberBookingsUI(upcomingList);
    } else {
      upcomingList.innerHTML = `
        <div class="empty-view-box">
          <span class="empty-icon">📱</span>
          <div class="empty-title">尚未綁定手機號碼</div>
          <div class="empty-desc">請在上方編輯個人資料填寫並儲存手機，以便讀取您的預約紀錄與出席狀態。</div>
        </div>
      `;
    }
    const badgeBookings = $("badgeBookingsCount");
    if (badgeBookings) {
      badgeBookings.textContent = bookingCount;
      badgeBookings.style.display = bookingCount > 0 ? "inline-flex" : "none";
    }
  }

  // 讀取我發起的自揪團
  const myPickupsList = $("myPickupsList");
  if (myPickupsList && currentSystemMember?.id) {
    try {
      const myMeetups = pickupsData?.myMeetups || [];
      const signupsByMeetup = pickupsData?.signupsByMeetup || {};

      const badgePickups = $("badgePickupsCount");
      if (badgePickups) {
        const count = myMeetups.length;
        badgePickups.textContent = count;
        badgePickups.style.display = count > 0 ? "inline-flex" : "none";
      }

      if (myMeetups.length === 0) {
        myPickupsList.innerHTML = `
          <div class="empty-view-box">
            <span class="empty-icon">🏓</span>
            <div class="empty-title">目前尚無自揪活動</div>
            <div class="empty-desc">點擊右上角「➕ 發起新揪團」邀請球友開打！</div>
          </div>
        `;
      } else {
        myPickupsList.innerHTML = myMeetups.map((m) => {
          const isEnded = m.start_date < toISODate(new Date());
          const mSignups = signupsByMeetup[String(m.id)] || [];
          const confirmedSignups = mSignups.filter(s => s.status === 'confirmed');
          const waitlistSignups = mSignups.filter(s => s.status === 'waitlist');
          const confirmedCount = confirmedSignups.reduce((sum, s) => sum + (s.people_count || 1), 0);
          
          let rosterText = `【${m.name}】${m.start_date} 名單：\n`;
          rosterText += `--- 正取 (${confirmedCount}/${m.capacity}人) ---\n`;
          if (confirmedSignups.length) {
            rosterText += confirmedSignups.map((s, idx) => `${idx + 1}. ${s.nickname || "球友"}${s.people_count > 1 ? ` (+${s.people_count - 1}人)` : ""}`).join("\n");
          } else {
            rosterText += "(無)";
          }
          if (waitlistSignups.length) {
            rosterText += `\n--- 備取 (${waitlistSignups.length}人) ---\n`;
            rosterText += waitlistSignups.map((s, idx) => `備${idx + 1}. ${s.nickname || "球友"}${s.people_count > 1 ? ` (+${s.people_count - 1}人)` : ""}`).join("\n");
          }

          const acCfg = parseAutoCancel(m, m.start_date);
          const isAutoCancelledSession = ["closed", "cancelled"].includes(m.session_status) && String(m.session_notes || "").includes("自動取消");
          const isDeadlinePassedUnformed = Boolean(
            acCfg?.deadlineDate &&
            new Date() >= acCfg.deadlineDate &&
            confirmedCount < acCfg.minPlayers
          );

          let statusBadge = "";
          if (!m.is_active) {
            statusBadge = `<span class="status-badge" style="background:#fee2e2;color:#b91c1c;white-space:nowrap;">已取消</span>`;
          } else if (isAutoCancelledSession || isDeadlinePassedUnformed) {
            statusBadge = `<span class="status-badge" style="background:#fef2f2;color:#dc2626;border:1px solid #fecaca;white-space:nowrap;">❌ 未成團 (${confirmedCount}/${acCfg ? acCfg.minPlayers : m.capacity}人)</span>`;
          } else if (isEnded) {
            statusBadge = `<span class="status-badge" style="background:#f1f5f9;color:#64748b;white-space:nowrap;">已結束</span>`;
          } else if (m.session_status === "closed") {
            statusBadge = `<span class="status-badge" style="background:#f1f5f9;color:#475569;white-space:nowrap;">截止報名 (${confirmedCount}/${m.capacity}人)</span>`;
          } else {
            statusBadge = `<span class="status-badge confirmed" style="white-space:nowrap;">開團中 (${confirmedCount}/${m.capacity}人)</span>`;
          }

          const acTagHtml = acCfg
            ? `<span class="badge" style="font-size: 11px; padding: 2px 8px; border-radius: 6px; font-weight: 700; background:${confirmedCount >= acCfg.minPlayers ? "#ecfdf5" : "#fffbeb"}; color:${confirmedCount >= acCfg.minPlayers ? "#059669" : "#b45309"}; border:1px solid ${confirmedCount >= acCfg.minPlayers ? "#a7f3d0" : "#fde68a"};">${confirmedCount >= acCfg.minPlayers ? "✅" : "⏳"} ${escapeHtml(acCfg.deadlineTimeText)} 截止｜滿 ${acCfg.minPlayers} 人成團</span>`
            : "";

          const shareUrl = makeShortShareUrl(m.short_id || m.id, m.start_date);
          const mDurationText = calculateDurationText(m.start_time, m.end_time);
          const mDurationBadgeHtml = mDurationText ? `<span class="badge duration-badge" style="margin-left: 6px; font-size: 11px; padding: 2px 7px; background: #f1f5f9; color: #334155; border: 1px solid #cbd5e1; font-weight: 800; border-radius: 6px; vertical-align: middle; display: inline-flex; align-items: center; gap: 3px;">⏱️ ${mDurationText}</span>` : "";

          return `
            <div class="booking-item-card" style="flex-direction: column; align-items: stretch; gap: 8px;">
              <div style="width: 100%;">
                <strong style="font-size: 16px; font-weight: 800; color: var(--text); line-height: 1.4; display: block; word-break: break-word;">${escapeHtml(m.name)}${mDurationBadgeHtml}</strong>
              </div>
              <div style="display: flex; justify-content: space-between; align-items: center; width: 100%; gap: 8px; flex-wrap: wrap;">
                <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                  ${m.join_password ? `<span class="badge" style="font-size: 11px; padding: 2px 8px; border-radius: 6px; font-weight: 700; background:#fef3c7; color:#92400e; border:1px solid #fde68a;">🔒 私人團 (密碼: ${escapeHtml(m.join_password)})</span>` : `<span class="badge" style="font-size: 11px; padding: 2px 8px; border-radius: 6px; font-weight: 700; background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe;">🌐 公開團</span>`}
                  ${acTagHtml}
                </div>
                <div>
                  ${statusBadge}
                </div>
              </div>
              <div style="font-size: 13px; color: var(--muted); line-height: 1.4; display: flex; flex-direction: column; gap: 2px;">
                <div>📅 ${escapeHtml(m.start_date)} ${m.start_time?.slice(0, 5)} ~ ${m.end_time?.slice(0, 5)}</div>
                <div>📍 ${escapeHtml(m.city || "")} ${escapeHtml(m.address || "")}<span class="pickup-card-street-address">${m.street_address ? ` (${escapeHtml(m.street_address)})` : ""}</span></div>
              </div>
              <div class="pickup-card-actions">
                <div class="pickup-action-row">
                  <button type="button" class="btn-secondary copy-link-btn" data-url="${escapeHtml(shareUrl)}">
                    🔗 複製連結
                  </button>
                  <button type="button" class="btn-secondary duplicate-pickup-btn" data-id="${m.id}">
                    📋 複製開團
                  </button>
                  ${m.session_id ? `
                    <button type="button" class="btn-secondary manage-roster-btn" data-id="${m.id}">
                      👥 名單管理
                    </button>
                  ` : ""}
                </div>
                ${m.is_active && !isEnded ? `
                  <div class="pickup-action-row">
                    <button type="button" class="btn-secondary edit-pickup-btn" data-id="${m.id}">
                      ✏️ 編輯
                    </button>
                    <button type="button" class="btn-ghost cancel-pickup-btn" data-id="${m.id}" data-name="${escapeHtml(m.name)}">
                      ❌ 取消活動
                    </button>
                  </div>
                ` : ""}
              </div>
            </div>
          `;
        }).join("");

        myPickupsList.querySelectorAll(".copy-link-btn").forEach(btn => {
          btn.addEventListener("click", () => {
            const url = btn.dataset.url;
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(url).then(() => {
                alert(`🎉 已複製專屬報名連結！可直接傳給朋友或貼到 LINE 群組：\n\n${url}`);
              }).catch(() => {
                prompt("請手動複製以下報名連結：", url);
              });
            } else {
              prompt("請手動複製以下報名連結：", url);
            }
          });
        });

        myPickupsList.querySelectorAll(".copy-roster-btn").forEach(btn => {
          btn.addEventListener("click", () => {
            const roster = btn.dataset.roster;
            navigator.clipboard.writeText(roster);
            alert("已複製活動名單到剪貼簿！");
          });
        });

        myPickupsList.querySelectorAll(".manage-roster-btn").forEach(btn => {
          btn.addEventListener("click", () => {
            const mId = btn.dataset.id;
            const meetup = myMeetups.find(x => String(x.id) === String(mId));
            if (meetup) openPickupRosterModal(meetup);
          });
        });

        myPickupsList.querySelectorAll(".duplicate-pickup-btn").forEach(btn => {
          btn.addEventListener("click", () => {
            const mId = btn.dataset.id;
            const meetup = myMeetups.find(x => String(x.id) === String(mId));
            if (meetup) openCreatePickupModal(null, meetup);
          });
        });

        myPickupsList.querySelectorAll(".edit-pickup-btn").forEach(btn => {
          btn.addEventListener("click", () => {
            const mId = btn.dataset.id;
            const meetup = myMeetups.find(x => String(x.id) === String(mId));
            if (meetup) openEditPickupModal(meetup);
          });
        });

        myPickupsList.querySelectorAll(".cancel-pickup-btn").forEach(btn => {
          btn.addEventListener("click", async () => {
            const meetupId = btn.dataset.id;
            const name = btn.dataset.name;
            if (!confirm(`確定要取消自揪活動「${name}」嗎？取消後球友將無法再預約，系統將自動推播通知已報名球友。`)) return;
            try {
              btn.disabled = true;
              const res = await fetch("/api/cancel-member-pickup", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  creator_user_id: currentSystemMember.id,
                  meetup_id: meetupId
                })
              });
              const data = await res.json();
              if (!res.ok || !data.ok) throw new Error(data.error || "取消失敗");
              alert(data.message || "自揪活動已成功取消！");
              clearRosterCache();
              await loadAvailableWeekdays(true);
              await loadMeetupsByDate(selectedDate);
              loadMemberDashboard();
            } catch (err) {
              console.error("取消自揪活動失敗:", err);
              alert(err.message || "取消失敗，請稍候重試");
              btn.disabled = false;
              btn.textContent = "❌ 取消活動";
            }
          });
        });
      }
    } catch (err) {
      console.warn("載入我的自揪團失敗:", err);
      myPickupsList.innerHTML = `<p style="color: var(--muted); font-size: 13px;">載入自揪團失敗，請稍候重試。</p>`;
    }
  }

  // 3. 讀取戰力走勢圖與歷史戰績
  const matchHistoryList = $("matchHistoryList");
  const matchStatsSummary = $("matchStatsSummary");

  const allUserIds = [];
  if (clubMembers && clubMembers.length > 0) {
    clubMembers.forEach(m => {
      if (m.id) allUserIds.push(m.id);
    });
  }
  if (userSignupIds && userSignupIds.length > 0) {
    userSignupIds.forEach(id => {
      allUserIds.push(id);
    });
  }

  cachedMemberUserIds = allUserIds;
  if (activeMemberTab === "stats" && allUserIds.length > 0) {
    let matches = [];
    try {
      try {
        const orFilterV2 = allUserIds.map(id => `team_a_user_ids.cs.{${id}},team_b_user_ids.cs.{${id}}`).join(",");
        const { data: v2Data } = await client
          .from("session_matches")
          .select("id, court_number, team_a_user_ids, team_b_user_ids, score_a, score_b, winner, rating_change, created_at, session:sessions(session_date, meetup_id, meetups(name, organizers(name)))")
          .or(orFilterV2)
          .order("created_at", { ascending: true });

        if (v2Data && v2Data.length > 0) {
          matches = v2Data.map(m => ({
            id: m.id,
            meetup_id: m.session?.meetup_id,
            reservation_date: m.session?.session_date,
            court_number: m.court_number,
            player_a1_id: m.team_a_user_ids?.[0],
            player_a2_id: m.team_a_user_ids?.[1],
            player_b1_id: m.team_b_user_ids?.[0],
            player_b2_id: m.team_b_user_ids?.[1],
            score_a: m.score_a,
            score_b: m.score_b,
            rating_change: m.rating_change,
            created_at: m.created_at,
            meetups: m.session?.meetups
          }));
        }
      } catch (errV2) {
        console.warn("V2 matches fetch notice:", errV2);
      }

      if (!matches || matches.length === 0) {
        const idsFilter = allUserIds.map(id => `"${id}"`).join(",");
        const orFilter = `player_a1_id.in.(${idsFilter}),player_a2_id.in.(${idsFilter}),player_b1_id.in.(${idsFilter}),player_b2_id.in.(${idsFilter})`;
        const { data: v1Data } = await client
          .from("session_match_records")
          .select(`id, meetup_id, reservation_date, court_number, player_a1_id, player_a2_id, player_b1_id, player_b2_id, score_a, score_b, rating_change, created_at, meetups(name, organizers(name))`)
          .or(orFilter)
          .order("created_at", { ascending: true });
        if (v1Data) matches = v1Data;
      }

      if (matches && matches.length > 0) {
        // Process matches to compute ELO trend & win rate stats
        let currentElo = 1000;
        const eloTrend = [{ elo: 1000, date: "" }];
        const renderedMatches = [];
        let calcWins = 0;
        let calcLosses = 0;

        // Query names mapping
        const uniquePlayerIds = new Set();
        matches.forEach(m => {
          if (m.player_a1_id) uniquePlayerIds.add(m.player_a1_id);
          if (m.player_a2_id) uniquePlayerIds.add(m.player_a2_id);
          if (m.player_b1_id) uniquePlayerIds.add(m.player_b1_id);
          if (m.player_b2_id) uniquePlayerIds.add(m.player_b2_id);
        });

        const playerNamesMap = new Map();
        allUserIds.forEach(id => playerNamesMap.set(id, "我"));

        const isUuid = (id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id || "").trim());
        const isInt = (id) => /^\d+$/.test(String(id || "").trim());

        const playerIdsQuery = [...uniquePlayerIds].filter(isUuid);

        // For non-UUID IDs (e.g. test dummy players), assign fallback names directly
        uniquePlayerIds.forEach(id => {
          if (!isUuid(id)) {
            if (!playerNamesMap.has(id)) {
              playerNamesMap.set(id, String(id).toLowerCase().includes("dummy") ? "練習球友" : id);
            }
          }
        });

        // 查詢球友姓名 (users)
        if (playerIdsQuery.length > 0) {
          const { data: usersData } = await client.from("users").select("id, name").in("id", playerIdsQuery);
          (usersData || []).forEach(x => {
            playerNamesMap.set(x.id, x.name);
          });
        }

        matches.forEach((m, index) => {
          const isTeamA = allUserIds.includes(m.player_a1_id) || allUserIds.includes(m.player_a2_id);
          
          let partnerName = "";
          let opponent1Name = "";
          let opponent2Name = "";
          let myScore = 0;
          let oppScore = 0;

          if (isTeamA) {
            partnerName = m.player_a2_id ? (playerNamesMap.get(m.player_a2_id) || "隊友") : "";
            opponent1Name = playerNamesMap.get(m.player_b1_id) || "對手A";
            opponent2Name = m.player_b2_id ? (playerNamesMap.get(m.player_b2_id) || "對手B") : "";
            myScore = m.score_a;
            oppScore = m.score_b;
          } else {
            partnerName = m.player_b2_id ? (playerNamesMap.get(m.player_b2_id) || "隊友") : "";
            opponent1Name = playerNamesMap.get(m.player_a1_id) || "對手A";
            opponent2Name = m.player_a2_id ? (playerNamesMap.get(m.player_a2_id) || "對手B") : "";
            myScore = m.score_b;
            oppScore = m.score_a;
          }

          let outcome = "TIE";
          let changeSymbol = "";
          let badgeStyle = "background-color:#e2e8f0; color:#475569; padding:3px 8px; border-radius:8px; font-size:11.5px; font-weight:900;";
          let changeColor = "#64748b";

          if (myScore > oppScore) {
            outcome = "WIN";
            calcWins++;
            currentElo += m.rating_change;
            changeSymbol = `+${m.rating_change}`;
            badgeStyle = "background-color:#eff6ff; color:#1d4ed8; padding:3px 8px; border-radius:8px; font-size:11.5px; font-weight:900; border:1px solid #bfdbfe;";
            changeColor = "#2563eb";
          } else if (myScore < oppScore) {
            outcome = "LOSS";
            calcLosses++;
            currentElo -= m.rating_change;
            changeSymbol = `-${m.rating_change}`;
            badgeStyle = "background-color:#fee2e2; color:#991b1b; padding:3px 8px; border-radius:8px; font-size:11.5px; font-weight:900;";
            changeColor = "#b91c1c";
          } else {
            changeSymbol = "±0";
          }

          eloTrend.push({
            elo: currentElo,
            date: m.reservation_date ? m.reservation_date.slice(5) : ""
          });

          const clubPrefix = m.meetups?.organizers?.name ? `[${m.meetups.organizers.name}] ` : "";
          const formattedDate = m.reservation_date ? m.reservation_date.replace(/-/g, "/") : "";
          const partnerStr = partnerName ? ` + ${partnerName}` : "";
          const opponentsStr = opponent2Name ? `${opponent1Name} + ${opponent2Name}` : opponent1Name;

          renderedMatches.unshift(`
            <div class="match-history-row" style="display:flex; flex-direction:row; align-items:center; background:#ffffff; border:1px solid #e2e8f0; border-radius:14px; padding:14px; gap:12px; box-shadow:0 1px 3px rgba(0,0,0,0.01)">
              <div style="flex:1">
                <div style="display:flex; align-items:center; justify-content:space-between">
                  <div style="display:flex; align-items:center; gap:8px">
                    <span style="${badgeStyle}">${outcome === "WIN" ? "勝" : (outcome === "LOSS" ? "敗" : "平")}</span>
                    <span style="font-size:15px; font-weight:800; color:#0f172a">${myScore} : ${oppScore}</span>
                  </div>
                  <span style="font-size:14px; font-weight:800; color:${changeColor}">${changeSymbol} 分</span>
                </div>
                <div style="font-size:13px; color:#475569; font-weight:700; margin-top:8px; display:flex; gap:6px; flex-wrap:wrap">
                  <span>我${partnerStr}</span>
                  <span style="color:#94a3b8">vs</span>
                  <span>${opponentsStr}</span>
                </div>
                <div style="font-size:11px; color:#94a3b8; font-weight:600; margin-top:6px">
                  📅 ${formattedDate} ｜ 🎾 ${escapeHtml(clubPrefix + (m.meetups?.name || "計分對戰"))} (第 ${m.court_number} 場)
                </div>
              </div>
            </div>
          `);
        });

        lastEloTrend = eloTrend;
        const winRate = matches.length > 0 ? ((calcWins / matches.length) * 100).toFixed(0) + "%" : "0%";
        if (matchStatsSummary) {
          matchStatsSummary.textContent = `${matches.length} 場 ｜ ${calcWins}勝 ${calcLosses}敗 (勝率 ${winRate})`;
        }
        if (matchHistoryList) {
          matchHistoryList.innerHTML = renderedMatches.join("");
        }

        drawEloChart(eloTrend);
      } else {
        lastEloTrend = [];
        if (matchStatsSummary) {
          matchStatsSummary.textContent = "0 場 ｜ 0勝 0敗 (勝率 0%)";
        }
        if (matchHistoryList) {
          matchHistoryList.innerHTML = `
            <div class="empty-view-box">
              <span class="empty-icon">⚔️</span>
              <div class="empty-title">目前尚無任何積分對抗戰績</div>
              <div class="empty-desc">參加俱樂部的對抗賽並完成結算後，戰績將自動呈現在此！</div>
            </div>
          `;
        }
        drawEloChart([]);
      }
    } catch (err) {
      if (err?.code !== "PGRST205" && !String(err?.message || "").includes("schema cache")) {
        console.warn("Match records notice:", err?.message || err);
      }
    }
  } else {
    lastEloTrend = [];
    if (matchStatsSummary) {
      matchStatsSummary.textContent = "0 場 ｜ 0勝 0敗 (勝率 0%)";
    }
    if (matchHistoryList) {
      matchHistoryList.innerHTML = `
        <div class="empty-view-box">
          <span class="empty-icon">⚔️</span>
          <div class="empty-title">目前尚無任何積分對抗戰績</div>
          <div class="empty-desc">參加俱樂部的對抗賽並完成結算後，戰績將自動呈現在此！</div>
        </div>
      `;
    }
    drawEloChart([]);
  }

  // Initialize tabs & skill chips and apply active tab
  initMemberTabs();
  initSkillChips();
  switchMemberTab(activeMemberTab);

  } catch (err) {
    console.error("loadMemberDashboard error:", err);
  }
}

window.cancelMemberDashboardSignup = async function(signupId, meetupName) {
  if (!confirm(`確定要取消「${meetupName}」的預約嗎？`)) return;
  try {
    const { data: part, error: getError } = await client
      .from("session_participants")
      .select("id, user_id, status, session:sessions(id, meetup_id, session_date, meetup:meetups(gear))")
      .eq("id", signupId)
      .single();
    if (getError) throw getError;

    // 雙重確認是否為此開團的固定會員（避免因曾修改備註或報名產生 session_participants 紀錄而誤標為 cancelled）
    let isFixedMember = false;
    if (part.session?.meetup_id && (part.user_id || currentSystemMember?.id)) {
      const targetUid = part.user_id || currentSystemMember?.id;
      const { data: subData } = await client
        .from("member_meetup_subscriptions")
        .select("organizer_member_id, organizer_member:organizer_members(id, user_id, status)")
        .eq("meetup_id", part.session.meetup_id);
      isFixedMember = (subData || []).some(
        s => s.organizer_member?.status === "active" && String(s.organizer_member?.user_id) === String(targetUid)
      );
    }

    const nextStatus = isFixedMember ? "absent" : "cancelled";
    const { error: cancelErr } = await client
      .from("session_participants")
      .update({
        status: nextStatus,
        ...(isFixedMember ? { note: "會員線上自主請假" } : {}),
        updated_at: new Date().toISOString()
      })
      .eq("id", signupId);
    if (cancelErr) throw cancelErr;

    // Auto-promote first waitlisted participant if status was confirmed and meetup has available capacity
    if ((part.status === "confirmed" || part.status === "attended") && part.session?.id) {
      await tryAutoPromoteWaitlistForSession(part.session.id, part.session?.meetup_id, part.session?.session_date);
    }

    alert("已成功取消預約！");
    notifyCancelSignup({
      meetupId: part.session?.meetup_id,
      reservationDate: part.session?.session_date,
      nickname: currentSystemMember?.nickname || "球友",
      meetupName: meetupName
    });
    if (typeof loadMemberDashboard === "function") {
      await loadMemberDashboard();
    }
    await refreshAll(true);
  } catch (err) {
    alert("取消失敗：" + (err.message || String(err)));
  }
};

window.editBookingNote = async function(signupId, meetupId, dateStr, meetupName, currentNote, isMember) {
  const newNote = prompt(`【${meetupName}】(${dateStr})\n請輸入要修改的備註內容：\n（例如：需借球拍、預計晚15分鐘到、同行球友名單...）`, currentNote || "");
  if (newNote === null) return; // user cancelled

  const cleanNote = newNote.trim();
  try {
    if (isMember || String(signupId).startsWith("member-")) {
      let sessionId = null;
      const { data: sess } = await client
        .from("sessions")
        .select("id")
        .eq("meetup_id", meetupId)
        .eq("session_date", dateStr)
        .maybeSingle();

      if (sess) {
        sessionId = sess.id;
      } else {
        const { data: newSess, error: sErr } = await client
          .from("sessions")
          .insert({ meetup_id: meetupId, session_date: dateStr, status: "open" })
          .select("id")
          .single();
        if (sErr) throw sErr;
        sessionId = newSess.id;
      }

      const { error: partErr } = await client
        .from("session_participants")
        .upsert(
          {
            session_id: sessionId,
            user_id: currentSystemMember?.id,
            status: "confirmed",
            people_count: 1,
            note: cleanNote || null,
            updated_at: new Date().toISOString()
          },
          { onConflict: "session_id,user_id" }
        );
      if (partErr) throw partErr;
    } else {
      const { error } = await client
        .from("session_participants")
        .update({
          note: cleanNote || null,
          updated_at: new Date().toISOString()
        })
        .eq("id", signupId);
      if (error) throw error;
    }

    if (typeof rosterCache !== "undefined" && rosterCache && typeof rosterCache.delete === "function") {
      rosterCache.delete(`${meetupId}-${dateStr}`);
    }

    alert("✅ 備註已更新成功！");
    if (typeof loadMemberDashboard === "function") {
      await loadMemberDashboard();
    }
  } catch (err) {
    console.error("editBookingNote error:", err);
    alert("修改備註失敗：" + (err.message || String(err)));
  }
};

window.cancelMemberDashboardLeave = async function(meetupId, reservationDate, meetupName) {
  if (!confirm(`確定要為「${meetupName}」(${reservationDate}) 登記請假嗎？\n請假後名額將自動釋出給候補球友。`)) return;
  try {
    const { data: existingSession } = await client
      .from("sessions")
      .select("id")
      .eq("meetup_id", meetupId)
      .eq("session_date", reservationDate)
      .maybeSingle();

    let sessionId = existingSession?.id;
    if (!sessionId) {
      const { data: newSession, error: sErr } = await client
        .from("sessions")
        .insert({
          meetup_id: meetupId,
          session_date: reservationDate,
          status: "open",
        })
        .select("id")
        .single();
      if (sErr) throw sErr;
      sessionId = newSession.id;
    }

    const { error: absErr } = await client
      .from("session_participants")
      .upsert({
        session_id: sessionId,
        user_id: currentSystemMember.id,
        status: "absent",
        people_count: 1,
        note: "會員線上自主請假",
        updated_at: new Date().toISOString(),
      }, { onConflict: "session_id,user_id" });

    if (absErr) throw absErr;

    // 遞補候補第一位（若非團主審核制、非手動強制額滿且扣除保留名額後確有空位）
    await tryAutoPromoteWaitlistForSession(sessionId, meetupId, reservationDate);

    notifyCancelSignup({
      meetupId,
      reservationDate,
      nickname: currentSystemMember?.nickname || "固定會員",
      meetupName
    });

    alert("已成功完成會員請假，名額已釋出！");
    if (typeof loadMemberDashboard === "function") {
      await loadMemberDashboard();
    }
    await refreshAll(true);
  } catch (err) {
    alert("請假失敗：" + (err.message || String(err)));
  }
};

window.promoteTentative = async function(signupId) {
  if (!confirm("確定要將此預約轉為正式席位嗎？")) return;
  try {
    const { error } = await client
      .from("session_participants")
      .update({ status: "confirmed", updated_at: new Date().toISOString() })
      .eq("id", signupId);
    if (error) throw error;
    alert("已成功轉為正式正取席位！");
    if (typeof loadMemberDashboard === "function") {
      await loadMemberDashboard();
    }
    await refreshAll(true);
  } catch (err) {
    alert("操作失敗：" + (err.message || String(err)));
  }
};

window.promoteTentativeGuest = async function(signupId) {
  if (!confirm("確定要將此預約轉為正式席位嗎？")) return;
  try {
    const { error } = await client
      .from("session_participants")
      .update({ status: "confirmed", updated_at: new Date().toISOString() })
      .eq("id", signupId);
    if (error) throw error;
    alert("已成功轉為正式正取席位！");
    $("cancelFormSecondStep").style.display = "none";
    $("queryResultText").textContent = "";
    if (typeof loadMemberDashboard === "function") {
      await loadMemberDashboard();
    }
    await refreshAll(true);
  } catch (err) {
    alert("操作失敗：" + (err.message || String(err)));
  }
};

window.showTransactions = async function(memberId, clubName, payerMemberId) {
  const container = $("transactionListContainer");
  const modalTitle = $("transactionModalTitle");
  if (!container || !modalTitle) return;

  modalTitle.textContent = `${clubName} 交易明細`;
  container.innerHTML = `<p style="color: var(--muted); text-align: center; padding: 20px;">載入中...</p>`;
  setModalVisible($("transactionModal"), true);

  const targetId = payerMemberId && payerMemberId !== 'null' ? payerMemberId : memberId;

  try {
    const { data, error } = await client
      .from("wallet_transactions")
      .select("id, amount, type, notes, created_at")
      .eq("organizer_member_id", targetId)
      .order("created_at", { ascending: false });

    if (error) throw error;

    if (!data || data.length === 0) {
      container.innerHTML = `<p style="color: var(--muted); text-align: center; padding: 20px;">尚無任何交易與扣點明細紀錄</p>`;
      return;
    }

    container.innerHTML = data.map(t => {
      const typeLabel = t.type === 'topup' ? '儲值' : (t.type === 'checkin' ? '出席扣款' : (t.type === 'refund' ? '退款' : '手動調整'));
      const numAmount = Number(t.amount || 0);
      const amountColor = numAmount >= 0 ? '#16A34A' : '#EF4444';
      const amountLabel = numAmount >= 0 ? `+${numAmount} 點` : `${numAmount} 點`;
      const notesText = t.notes ? `<p style="font-size: 11px; color: var(--muted); margin-top: 2px;">${escapeHtml(t.notes)}</p>` : '';
      const timeStr = new Date(t.created_at).toLocaleString();

      return `
        <div style="border-bottom: 1px solid var(--line); padding: 12px 6px; display: flex; justify-content: space-between; align-items: center;">
          <div>
            <span style="font-weight: 800; font-size: 13.5px; color: var(--text);">${typeLabel}</span>
            <p style="font-size: 11px; color: var(--muted); margin-top: 2px;">時間: ${timeStr}</p>
            ${notesText}
          </div>
          <span style="font-weight: 900; font-size: 15px; color: ${amountColor};">${amountLabel}</span>
        </div>
      `;
    }).join("");
  } catch (e) {
    container.innerHTML = `<p style="color: #EF4444; text-align: center; padding: 20px;">載入失敗: ${e.message || String(e)}</p>`;
  }
};

function checkAndPromptBindPhone(member) {
  if (!member) return;
  const cleanPh = cleanPhone(member.phone);
  if (cleanPh && cleanPh.length === 10) return; // Already has valid phone

  // If user clicked "稍後再說" during this browser session, do not auto-prompt
  if (sessionStorage.getItem("skip_bind_phone") === "true") return;

  openBindPhoneModal();
}

function openBindPhoneModal(customNotice) {
  if (!currentUser) return;
  if ($("bindNickname")) {
    $("bindNickname").value = currentSystemMember?.nickname || currentUser?.user_metadata?.full_name || currentUser?.user_metadata?.name || "";
  }
  if ($("bindPhone")) {
    $("bindPhone").value = currentSystemMember?.phone || "";
  }
  if ($("bindSkillLevel")) {
    $("bindSkillLevel").value = mapSkillToSelect(currentSystemMember?.skill_level);
  }
  const msgEl = $("bindPhoneMessage");
  if (msgEl) {
    if (customNotice) {
      setMessage(msgEl, customNotice, false);
    } else {
      msgEl.style.display = "none";
    }
  }
  setModalVisible($("bindPhoneModal"), true);
}

function closeBindPhoneModal(skip = false) {
  if (skip) {
    sessionStorage.setItem("skip_bind_phone", "true");
  }
  setModalVisible($("bindPhoneModal"), false);
}

async function handleBindPhoneSubmit(e) {
  e.preventDefault();
  if (!currentUser) return;
  const nickname = $("bindNickname")?.value?.trim() || "球友";
  const phoneVal = $("bindPhone")?.value || "";
  const phone = cleanPhone(phoneVal);
  const skillLevel = $("bindSkillLevel")?.value || "beginner";
  const isBeginner = (skillLevel === "first_time" || skillLevel === "beginner");
  const msgEl = $("bindPhoneMessage");

  if (!phone || !validatePhone(phone)) {
    return setMessage(msgEl, "請輸入正確的手機號碼 (09開頭共10碼數字)", false);
  }

  const submitBtn = $("bindPhoneSubmitBtn");
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = "綁定中...";
  }

  try {
    setMessage(msgEl, "正在為您綁定並連結球館資料...", true);

    // 1. Update users (若會員原本已有程度，保留其程度設定，不隨意覆蓋)
    const updatePayload = {
      name: nickname,
      display_name: nickname,
      phone,
      updated_at: new Date().toISOString()
    };
    if (!currentSystemMember?.skill_level) {
      updatePayload.skill_level = skillLevel;
      updatePayload.is_beginner = isBeginner;
    }

    let { data: updatedMember, error: updateErr } = await client
      .from("users")
      .update(updatePayload)
      .eq("id", currentSystemMember?.id || currentUser.id)
      .select()
      .single();

    if (updateErr && (updateErr.code === "23505" || String(updateErr.message || "").includes("users_phone_key"))) {
      const mergeRes = await fetch("/api/user/merge-phone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: currentSystemMember?.id || currentUser.id,
          phone,
          name: nickname,
          display_name: nickname,
          skill_level: updatePayload.skill_level
        })
      });
      const mergeData = await mergeRes.json();
      if (mergeRes.ok && mergeData.ok && mergeData.user) {
        updatedMember = mergeData.user;
        updateErr = null;
      }
    }

    if (updateErr) throw updateErr;

    currentSystemMember = { ...updatedMember, nickname: updatedMember.name };
    sessionStorage.removeItem("skip_bind_phone");
    closeBindPhoneModal(false);

    alert("🎉 手機號碼綁定成功！已為您連結會員資料。");

    // 2. Refresh views
    toggleAuthView(true);
    if ($("memberDashboard")) loadMemberDashboard();
    await refreshMeetupListOnly();
  } catch (err) {
    setMessage(msgEl, err.message || "綁定失敗，請稍候重試", false);
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = "立即綁定並連結資料";
    }
  }
}

function updateDuprStatusBadge(duprId, rating) {
  const badgeEl = $("profileDuprStatusBadge");
  const unbindBtn = $("unbindDuprBtn");
  const cleanId = (duprId || "").trim().toUpperCase();
  const rNum = Number(rating);
  const hasValidScore = !isNaN(rNum) && rNum > 0 && rNum <= 10;

  if (unbindBtn) {
    unbindBtn.style.display = (cleanId || hasValidScore) ? "inline-flex" : "none";
    unbindBtn.style.alignItems = "center";
  }
  if (!badgeEl) return;

  if (cleanId && hasValidScore) {
    badgeEl.style.background = "#eff6ff";
    badgeEl.style.color = "#1d4ed8";
    badgeEl.style.border = "1px solid #bfdbfe";
    badgeEl.innerHTML = `✅ 已綁定 DUPR ID：<b>${escapeHtml(cleanId)}</b> ・ 目前雙打分數：<b>DUPR ${rNum.toFixed(2)}</b>`;
  } else if (cleanId) {
    badgeEl.style.background = "#fefce8";
    badgeEl.style.color = "#a16207";
    badgeEl.style.border = "1px solid #fde047";
    badgeEl.innerHTML = `✅ 已綁定 DUPR ID：<b>${escapeHtml(cleanId)}</b> ・ 目前尚無積分 (NR)，報名名單顯示自評程度`;
  } else if (hasValidScore) {
    badgeEl.style.background = "#eff6ff";
    badgeEl.style.color = "#1d4ed8";
    badgeEl.style.border = "1px solid #bfdbfe";
    badgeEl.innerHTML = `✅ 目前雙打分數：<b>DUPR ${rNum.toFixed(2)}</b>`;
  } else {
    badgeEl.style.background = "#f1f5f9";
    badgeEl.style.color = "#64748b";
    badgeEl.style.border = "none";
    badgeEl.textContent = "尚未綁定 DUPR ID（報名名單將顯示上方的預設程度等級）";
  }
}

async function handleUpdateProfile(e) {
  e.preventDefault();
  if (!currentUser || !currentSystemMember) return;
  const lineName = $("profileLineName") ? $("profileLineName").value.trim() : (currentSystemMember.line_name || "");
  const rawDisplayName = $("profileDisplayName") ? $("profileDisplayName").value.trim() : ($("profileNickname") ? $("profileNickname").value.trim() : "");
  const customDisplayName = rawDisplayName || null;
  // 規則：若無自訂顯示名稱，預設顯示 LINE 名稱；若無 LINE 名稱，則維持現有名稱或「球友」
  const effectiveName = customDisplayName || (lineName && lineName !== "尚未綁定 LINE" ? lineName : null) || currentSystemMember.name || "球友";

  const rawPhone = $("profilePhone") ? $("profilePhone").value.trim() : "";
  const phone = rawPhone ? cleanPhone(rawPhone) : (currentSystemMember.phone || "");
  const skill_level = $("profileSkillLevel")?.value || "beginner";
  const is_beginner = (skill_level === "first_time" || skill_level === "beginner");
  const rawDuprId = $("profileDuprId") ? $("profileDuprId").value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "") : "";
  const msgEl = $("profileMessage");
  if (phone && !validatePhone(phone)) return setMessage(msgEl, "手機格式不正確", false);

  try {
    setMessage(msgEl, "更新中...", true);

    let parsedDupr = null;
    if (rawDuprId) {
      // 自動透過 DUPR ID 查詢雙打分數（若為 NR 則 rating 為 null，名單顯示自評程度）
      try {
        const syncRes = await fetch("/api/dupr-sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: currentSystemMember?.id || currentUser.id,
            dupr_id: rawDuprId,
            action: "lookup"
          })
        });
        const syncData = await syncRes.json();
        if (syncRes.ok && syncData.ok) {
          parsedDupr = syncData.rating ?? null;
        } else if (syncRes.status === 404) {
          return setMessage(msgEl, syncData.error || `查無 DUPR ID「${rawDuprId}」`, false);
        }
      } catch (e) {
        const curRating = Number(currentSystemMember?.rating);
        parsedDupr = (!isNaN(curRating) && curRating > 0 && curRating <= 10) ? curRating : null;
      }
    }

    const updatePayload = {
      name: effectiveName,
      display_name: customDisplayName,
      phone,
      skill_level,
      is_beginner,
      rating: parsedDupr,
      dupr_id: rawDuprId || null,
      updated_at: new Date().toISOString()
    };

    let { data, error } = await client
      .from("users")
      .update(updatePayload)
      .eq("id", currentSystemMember?.id || currentUser.id)
      .select()
      .single();

    if (error && (error.message?.includes("display_name") || error.message?.includes("dupr_id"))) {
      if (error.message?.includes("display_name")) delete updatePayload.display_name;
      if (error.message?.includes("dupr_id")) delete updatePayload.dupr_id;
      const res = await client
        .from("users")
        .update(updatePayload)
        .eq("id", currentSystemMember?.id || currentUser.id)
        .select()
        .single();
      data = res.data;
      error = res.error;
    }

    if (error && (error.code === "23505" || String(error.message || "").includes("users_phone_key"))) {
      const mergeRes = await fetch("/api/user/merge-phone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: currentSystemMember?.id || currentUser.id,
          phone,
          name: effectiveName,
          display_name: customDisplayName,
          skill_level,
          rating: parsedDupr,
          dupr_id: rawDuprId || null
        })
      });
      const mergeData = await mergeRes.json();
      if (mergeRes.ok && mergeData.ok && mergeData.user) {
        data = mergeData.user;
        error = null;
      }
    }

    if (error) throw error;
    currentSystemMember = { ...data, dupr_id: rawDuprId || null, rating: parsedDupr, nickname: data.name, display_name: customDisplayName, line_name: currentSystemMember.line_name };
    updateDuprStatusBadge(currentSystemMember.dupr_id, currentSystemMember.rating);

    setMessage(msgEl, "個人資料更新成功！", true);
    toggleAuthView(true);
    loadMemberDashboard();
  } catch (err) {
    setMessage(msgEl, err.message || "更新失敗，請重試", false);
  }
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  const email = $("authEmail").value.trim();
  const password = $("authPassword").value.trim();
  const isRegister = $("authTabRegister").classList.contains("active");
  const msgEl = $("authMessage");

  if (!email || !password) return setMessage(msgEl, "請填寫信箱與密碼。", false);
  if (password.length < 6) return setMessage(msgEl, "密碼長度至少為 6 位元。", false);

  $("authSubmitBtn").disabled = true;
  $("authSubmitBtn").textContent = "處理中...";

  try {
    if (isRegister) {
      const nickname = $("authNickname").value.trim();
      const phone = cleanPhone($("authPhone").value);
      if (!nickname) throw new Error("請填寫姓名/暱稱");
      if (!validatePhone(phone)) throw new Error("請填寫正確的手機號碼");

      const { data, error } = await client.auth.signUp({
        email,
        password,
        options: {
          data: { nickname, phone }
        }
      });
      if (error) throw error;
      
      if (data?.user) {
        currentUser = data.user;
        currentSystemMember = await ensureSystemMember(currentUser);
        toggleAuthView(true);
        loadMemberDashboard();
        setMessage(msgEl, "註冊成功！已自動登入。", true);
      } else {
        setMessage(msgEl, "註冊成功！請至信箱收取驗證信登入。", true);
      }
    } else {
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (data?.user) {
        currentUser = data.user;
        currentSystemMember = await ensureSystemMember(currentUser);
        toggleAuthView(true);
        loadMemberDashboard();
        setMessage(msgEl, "登入成功！", true);
      }
    }
  } catch (err) {
    setMessage(msgEl, err.message || "操作失敗，請稍候重試。", false);
  } finally {
    $("authSubmitBtn").disabled = false;
    $("authSubmitBtn").textContent = "確認";
  }
}

function showLoginWaiting(title, subtitle, tip) {
  const overlay = $("globalLoginOverlay");
  const mLoading = $("memberLoading");
  
  if (title) {
    if ($("globalLoginTitle")) $("globalLoginTitle").textContent = title;
    if ($("memberLoadingTitle")) $("memberLoadingTitle").textContent = title;
  }
  if (subtitle) {
    if ($("globalLoginSubtitle")) $("globalLoginSubtitle").textContent = subtitle;
    if ($("memberLoadingSubtitle")) $("memberLoadingSubtitle").textContent = subtitle;
  }
  if (tip) {
    if ($("globalLoginTip")) $("globalLoginTip").textContent = tip;
    if ($("memberLoadingTip")) $("memberLoadingTip").textContent = tip;
  }

  if (overlay) {
    overlay.style.display = "flex";
    requestAnimationFrame(() => overlay.classList.add("active"));
  }
  if (mLoading) {
    mLoading.style.display = "flex";
    const authContainer = $("authContainer");
    if (authContainer) authContainer.style.display = "none";
  }
}

function hideLoginWaiting() {
  const overlay = $("globalLoginOverlay");
  if (overlay) {
    overlay.classList.remove("active");
    setTimeout(() => {
      overlay.style.display = "none";
    }, 280);
  }
  const mLoading = $("memberLoading");
  if (mLoading && $("memberDashboard") && $("memberDashboard").style.display !== "none") {
    mLoading.style.display = "none";
  }
}

async function handleLineLogin(customReturnUrl) {
  const lineBtn = $("lineLoginBtn");
  if (lineBtn) {
    if (lineBtn.disabled) return;
    lineBtn.disabled = true;
    lineBtn.style.opacity = "0.75";
    lineBtn.innerHTML = '<span style="font-size:16px;">🔄</span> 正在跳轉 LINE 登入...';
  }

  showLoginWaiting(
    "會員登入中，請稍候...",
    "正在為您連線至 LINE 官方授權登入頁面...",
    "LINE 官方授權連線中，請勿關閉視窗"
  );

  // 採用後端直通架構：直接導向 LINE 官方授權端點，並記錄觸發登入的來源頁面以便授權後導回原處
  const clientId = "2010841175";
  const redirectUri = window.location.origin + "/api/auth/line/callback";
  const returnUrlParam = new URLSearchParams(window.location.search).get("returnUrl");
  let targetReturnUrl = "";
  if (typeof customReturnUrl === "string" && customReturnUrl.trim()) {
    targetReturnUrl = customReturnUrl.trim();
  } else if (returnUrlParam && returnUrlParam.startsWith("/")) {
    targetReturnUrl = window.location.origin + returnUrlParam;
  } else {
    targetReturnUrl = window.location.origin + (window.location.pathname || "/") + (window.location.search || "");
  }

  const statePayload = JSON.stringify({
    nonce: Math.random().toString(36).substring(2) + Date.now().toString(36),
    returnUrl: targetReturnUrl
  });
  sessionStorage.setItem("line_login_state", statePayload);

  const authUrl = `https://access.line.me/oauth2/v2.1/authorize?response_type=code&client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${encodeURIComponent(statePayload)}&scope=profile%20openid`;
  
  setTimeout(() => {
    window.location.href = authUrl;
  }, 120);
}

function toggleAuthView(isLoggedIn) {
  const loadingContainer = $("memberLoading");
  const authContainer = $("authContainer");
  const memberDashboard = $("memberDashboard");
  
  if (isLoggedIn) {
    if (authContainer) authContainer.style.display = "none";
    if (memberDashboard) memberDashboard.style.display = "flex";
  } else {
    if (loadingContainer) loadingContainer.style.display = "none";
    if (authContainer) authContainer.style.display = "block";
    if (memberDashboard) memberDashboard.style.display = "none";
    const lineBtn = $("lineLoginBtn");
    if (lineBtn) {
      lineBtn.disabled = false;
      lineBtn.style.opacity = "1";
      lineBtn.innerHTML = '<span style="font-weight:900;font-size:20px;">LINE</span> LINE 一鍵登入 / 註冊 (免費)';
    }
    hideLoginWaiting();
  }
  
  const welcomeEl = $("headerWelcome");
  if (welcomeEl) {
    if (isLoggedIn) {
      let name = currentSystemMember?.nickname || currentSystemMember?.name;
      if (!name || name === "球友") {
        name = currentUser?.user_metadata?.full_name || currentUser?.user_metadata?.name || "";
      }
      if (!name) {
        if (currentUser?.email && !currentUser.email.startsWith("line_")) {
          name = currentUser.email.split("@")[0];
        } else {
          name = "球友";
        }
      }
      let phoneWarningHtml = "";
      if (!currentSystemMember?.phone) {
        phoneWarningHtml = `<span style="background-color:#FFFBEB;color:#D97706;font-size:11.5px;font-weight:900;padding:2px 8px;border-radius:999px;margin-left:6px;border:1px solid #FDE68A;display:inline-flex;align-items:center;gap:3px;vertical-align:middle;">⚠️ 設定手機</span>`;
      }
      welcomeEl.innerHTML = `👋 您好，<span style="color:#2563eb;margin-left:2px">${name}</span>！${phoneWarningHtml}`;
      welcomeEl.style.display = "inline-flex";
    } else {
      welcomeEl.style.display = "none";
    }
  }

  // 手機版抽屜使用者名稱更新 (不顯示電話號碼)
  const drawerWelcomeEl = $("drawerUserWelcome");
  const drawerLogoutBtn = $("drawerLogoutBtn");
  if (drawerWelcomeEl) {
    if (isLoggedIn) {
      let name = currentSystemMember?.nickname || currentSystemMember?.name;
      if (!name || name === "球友") {
        name = currentUser?.user_metadata?.full_name || currentUser?.user_metadata?.name || "";
      }
      if (!name) {
        if (currentUser?.email && !currentUser.email.startsWith("line_")) {
          name = currentUser.email.split("@")[0];
        } else {
          name = "球友";
        }
      }
      drawerWelcomeEl.innerHTML = `<span class="drawer-greeting-title">👋 您好，<span style="color:#2563eb;">${name}</span>！</span>`;
      if (drawerLogoutBtn) drawerLogoutBtn.style.display = "block";
    } else {
      drawerWelcomeEl.innerHTML = `<span class="drawer-greeting-title">👋 歡迎球友！</span><a href="/member" style="font-size:12.5px;color:#2563eb;font-weight:800;text-decoration:none;margin-top:4px;display:inline-block;">登入 / 註冊會員 →</a>`;
      if (drawerLogoutBtn) drawerLogoutBtn.style.display = "none";
    }
  }

  const notifBtn = $("headerNotificationBtn");
  if (notifBtn) {
    if (isLoggedIn) {
      notifBtn.style.display = "inline-flex";
      if (currentSystemMember?.id) {
        loadUserNotifications(currentSystemMember.id);
      }
    } else {
      notifBtn.style.display = "none";
      const notifBadge = $("headerNotificationBadge");
      if (notifBadge) notifBadge.style.display = "none";
    }
  }
  
  if (isLoggedIn) {
    if (authContainer) authContainer.style.display = "none";
    if (memberDashboard) memberDashboard.style.display = "flex";
  } else {
    if (authContainer) authContainer.style.display = "block";
    if (memberDashboard) memberDashboard.style.display = "none";
    loadUserCalendarBookings().catch((e) => console.warn("loadUserCalendarBookings warning:", e));
  }
}

$("prevMonth")?.addEventListener("click", () => { visibleMonth = addMonths(visibleMonth, -1); renderCalendar(); });
$("nextMonth")?.addEventListener("click", () => { visibleMonth = addMonths(visibleMonth, 1); renderCalendar(); });
$("refreshBtn")?.addEventListener("click", async () => {
  clearRosterCache();
  await Promise.all([loadAvailableWeekdays(true), loadUserCalendarBookings()]);
  await refreshAll(true);
});
$("cityFilter")?.addEventListener("change", async (e) => {
  selectedCity = e.target.value || "all";
  clearRosterCache();
  renderCalendar();
  await refreshAll(true);
});
$("closeModal")?.addEventListener("click", closeSignup);
$("closeCancelModal")?.addEventListener("click", closeCancel);
$("closeCreatePickupModal")?.addEventListener("click", closeCreatePickupModal);
$("closeEditPickupModal")?.addEventListener("click", closeEditPickupModal);
$("closePickupRosterModal")?.addEventListener("click", closePickupRosterModal);
$("openCreatePickupBtn")?.addEventListener("click", () => openCreatePickupModal(selectedDate));
$("openCreatePickupInlineBtn")?.addEventListener("click", () => openCreatePickupModal(selectedDate));
$("memberCenterCreatePickupBtn")?.addEventListener("click", () => openCreatePickupModal(toISODate(new Date())));
$("closeTransactionModal")?.addEventListener("click", () => setModalVisible($("transactionModal"), false));
$("transactionModal")?.addEventListener("click", (e) => { if (e.target.id === "transactionModal") setModalVisible($("transactionModal"), false); });
$("signupModal")?.addEventListener("click", (e) => { if (e.target.id === "signupModal") closeSignup(); });
$("cancelModal")?.addEventListener("click", (e) => { if (e.target.id === "cancelModal") closeCancel(); });
$("createPickupModal")?.addEventListener("click", (e) => { if (e.target.id === "createPickupModal") closeCreatePickupModal(); });
$("editPickupModal")?.addEventListener("click", (e) => { if (e.target.id === "editPickupModal") closeEditPickupModal(); });
$("pickupRosterModal")?.addEventListener("click", (e) => { if (e.target.id === "pickupRosterModal") closePickupRosterModal(); });
$("createPickupForm")?.addEventListener("submit", handleCreatePickup);
$("editPickupForm")?.addEventListener("submit", handleUpdatePickup);
$("signupForm")?.addEventListener("submit", handleSignup);
$("cancelForm")?.addEventListener("submit", handleCancel);
$("queryCancelBtn")?.addEventListener("click", handleQueryCancel);
$("logoutBtn")?.addEventListener("click", async () => { try { localStorage.removeItem("pickleball_user_phone"); } catch (_) {} sessionStorage.setItem("user_logged_out", "true"); await client.auth.signOut(); currentUser = null; currentSystemMember = null; toggleAuthView(false); });
$("deleteAccountBtn")?.addEventListener("click", async () => {
  if (!confirm("確定要註銷並刪除您的會員資料嗎？此操作將解除綁定並清除所有登入資訊，且無法復原。")) return;
  try {
    if (currentSystemMember?.id) {
      await client.from("users").delete().eq("id", currentSystemMember.id);
    }
    sessionStorage.setItem("user_logged_out", "true");
    await client.auth.signOut();
    currentUser = null;
    currentSystemMember = null;
    toggleAuthView(false);
    alert("已成功註銷並清除會員帳號！");
  } catch (err) {
    console.error("註銷失敗:", err);
    sessionStorage.setItem("user_logged_out", "true");
    await client.auth.signOut();
    currentUser = null;
    currentSystemMember = null;
    toggleAuthView(false);
    alert("已完成本機登入資訊清除。");
  }
});
$("lineLoginBtn")?.addEventListener("click", handleLineLogin);
$("authForm")?.addEventListener("submit", handleAuthSubmit);
$("updateProfileForm")?.addEventListener("submit", handleUpdateProfile);
$("syncDuprBtn")?.addEventListener("click", async () => {
  if (!currentSystemMember?.id) return alert("請先登入會員");
  const duprIdVal = $("profileDuprId")?.value?.trim()?.toUpperCase()?.replace(/[^A-Z0-9]/g, "");
  if (!duprIdVal) return alert("請先輸入您的 6 碼 DUPR ID (例如 WMLGQQ)");
  const btn = $("syncDuprBtn");
  const msgEl = $("profileMessage");
  try {
    if (btn) {
      btn.disabled = true;
      btn.textContent = "查詢中...";
    }
    const res = await fetch("/api/dupr-sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: currentSystemMember.id,
        dupr_id: duprIdVal,
        action: "lookup"
      })
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "無法完成 DUPR 綁定，請確認 ID 是否正確");
    }
    if ($("profileDuprId")) $("profileDuprId").value = data.dupr_id || duprIdVal;
    if ($("profileDuprRating")) {
      $("profileDuprRating").value = data.rating ? Number(data.rating).toFixed(2) : "";
    }
    currentSystemMember.rating = data.rating ?? null;
    currentSystemMember.dupr_id = data.dupr_id || duprIdVal;
    updateDuprStatusBadge(currentSystemMember.dupr_id, currentSystemMember.rating);
    setMessage(msgEl, `✅ ${data.message}`, true);
  } catch (err) {
    setMessage(msgEl, err.message, false);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "🔗 綁定 / 同步";
    }
  }
});
$("unbindDuprBtn")?.addEventListener("click", async () => {
  if (!currentSystemMember?.id) return;
  if (!confirm("確定要解除 DUPR 綁定嗎？解除後報名名單將恢復顯示您的自評程度。")) return;
  const msgEl = $("profileMessage");
  try {
    const res = await fetch("/api/dupr-sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: currentSystemMember.id,
        action: "unbind"
      })
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || "解除失敗");
    if ($("profileDuprId")) $("profileDuprId").value = "";
    if ($("profileDuprRating")) $("profileDuprRating").value = "";
    currentSystemMember.rating = null;
    currentSystemMember.dupr_id = null;
    updateDuprStatusBadge(null, null);
    setMessage(msgEl, "✅ 已解除 DUPR 綁定，報名名單將顯示您的自評程度。", true);
  } catch (err) {
    setMessage(msgEl, err.message, false);
  }
});
$("bindPhoneForm")?.addEventListener("submit", handleBindPhoneSubmit);
$("skipBindPhoneBtn")?.addEventListener("click", () => closeBindPhoneModal(true));
$("closeBindPhoneModal")?.addEventListener("click", () => closeBindPhoneModal(true));
$("bindPhoneModal")?.addEventListener("click", (e) => {
  if (e.target.id === "bindPhoneModal") closeBindPhoneModal(true);
});
$("copyIdBtn")?.addEventListener("click", () => {
  if (currentSystemMember?.id) {
    navigator.clipboard.writeText(currentSystemMember.id);
    alert("會員 ID 已複製至剪貼簿！");
  }
});

document.querySelectorAll("[data-open-tab]").forEach(link => {
  link.addEventListener("click", () => openTab(link.dataset.openTab));
});
if ($("cityFilter")) renderCityFilter();
if ($("pickupCity") || $("editPickupCity")) initPickupModal();
if ($("knowledgeList")) renderStaticContent();

// 全局委託監聽：點擊任何知識卡片圖片或帶有 data-knowledge-idx 的元素直接觸發放大燈箱
document.addEventListener("click", (e) => {
  const wrap = e.target.closest(".knowledge-img-wrap");
  if (wrap && wrap.dataset.knowledgeIdx !== undefined) {
    const idx = parseInt(wrap.dataset.knowledgeIdx, 10);
    const item = knowledgeItems[idx];
    if (item) {
      openImageLightbox(item.image?.src, item.title, item.desc);
    }
  }
});

(async function init() {
  if ($("announcementList")) loadAnnouncements().catch(console.error);

  // 並行載入月曆規則與開團列表，首頁加載不再受阻塞
  if ($("daysGrid") || $("meetupList")) {
    const weekdaysPromise = $("daysGrid") ? loadAvailableWeekdays().catch(console.error) : Promise.resolve();
    refreshAll();
    weekdaysPromise.then(() => {
      if ($("daysGrid")) renderCalendar();
    });
  }

  // 統一身分同步處理 (避免 onAuthStateChange 與 getSession 重複並行呼叫造成多次資料庫查詢)
  let activeMemberPromise = null;
  async function syncUserAuth(user) {
    if (!user) {
      currentUser = null;
      currentSystemMember = null;
      toggleAuthView(false);
      hideLoginWaiting();
      return null;
    }
    sessionStorage.removeItem("user_logged_out");
    currentUser = user;
    if (!activeMemberPromise) {
      activeMemberPromise = ensureSystemMember(user).then(async (m) => {
        currentSystemMember = m;
        toggleAuthView(true);
        loadUserCalendarBookings().catch((e) => console.warn("loadUserCalendarBookings warning:", e));
        if ($("memberDashboard")) {
          showLoginWaiting(
            "會員個人中心載入中...",
            "正在同步您的會員資料、俱樂部與近期預約紀錄...",
            "即將進入個人中心"
          );
          try {
            await loadMemberDashboard();
          } catch (dashErr) {
            console.warn("loadMemberDashboard warning:", dashErr);
          }
        }
        checkAndPromptBindPhone(m);
        hideLoginWaiting();
        return m;
      }).catch((err) => {
        console.error("syncUserAuth error:", err);
        hideLoginWaiting();
      }).finally(() => {
        activeMemberPromise = null;
      });
    }
    return activeMemberPromise;
  }

  client.auth.onAuthStateChange((event, session) => {
    syncUserAuth(session?.user);
  });

  try {
    // 若網址 Hash 含有剛換發之 access_token 與 refresh_token，直接呼叫 setSession
    if (window.location.hash.includes("access_token")) {
      const isMemberPage = Boolean($("memberDashboard"));
      showLoginWaiting(
        "LINE 登入驗證中...",
        "LINE 授權成功！正在同步會員個人資料...",
        isMemberPage ? "即將進入個人中心" : "即將返回預約畫面"
      );
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const accessToken = hashParams.get("access_token");
      const refreshToken = hashParams.get("refresh_token");
      if (accessToken && refreshToken) {
        const { data: setSessionData } = await client.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken
        });
        if (setSessionData?.session?.user) {
          await syncUserAuth(setSessionData.session.user);
          try {
            history.replaceState(null, null, window.location.pathname + window.location.search);
          } catch (e) {}
        }
      }
    }

    const { data: { session } } = await client.auth.getSession();
    if (session?.user) {
      syncUserAuth(session.user);
    } else {
      const searchParams = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const rawError = searchParams.get("error_description") || hashParams.get("error_description") || searchParams.get("error");
      if (rawError) {
        hideLoginWaiting();
        if ($("authMessage")) {
          const errorText = decodeURIComponent(rawError.replace(/\+/g, " "));
          setMessage($("authMessage"), `⚠️ LINE 驗證未完成：${errorText}`, false);
        }
      }

      const isLineBrowser = /Line/i.test(navigator.userAgent);
      const hasAuthParams = window.location.hash.includes("access_token") || 
                            window.location.hash.includes("error") || 
                            window.location.search.includes("error");
      const userLoggedOut = sessionStorage.getItem("user_logged_out") === "true";
      
      if (isLineBrowser && !hasAuthParams && !userLoggedOut) {
        console.log("LINE in-app browser detected, performing seamless auto-login...");
        await handleLineLogin();
        return;
      }
    }
  } catch (err) {
    console.error("Auth init error:", err);
  }

  if ($("authTabLogin")) initAuthTabs();

  // ============================================================================
  // 🔔 Notification Center & 🍔 Mobile Drawer
  // ============================================================================
  initNotificationCenter();
  initMobileDrawer();
  initAppDownloadModal();

  if (window.location.hash === "#createPickupModal") {
    setTimeout(() => {
      openCreatePickupModal(selectedDate);
      history.replaceState(null, null, " ");
    }, 400);
  }
})();

// ============================================================================
// 🔔 Notification Center (通知中心) 核心邏輯
// ============================================================================
let userNotifications = [];
let activeNotifCategory = "all";

async function loadUserNotifications(userId) {
  if (!userId) return;
  try {
    const res = await fetch(`/api/user/notifications?userId=${userId}`);
    const data = await res.json();
    if (data.ok) {
      userNotifications = data.notifications || [];
      renderNotificationBadge();
      const modal = $("notificationModal");
      if (modal && modal.classList.contains("active")) {
        renderNotificationList();
      }
    }
  } catch (err) {
    console.warn("loadUserNotifications error:", err);
  }
}

function renderNotificationBadge() {
  const badge = $("headerNotificationBadge");
  const modalCount = $("notifModalUnreadCount");
  const markAllBtn = $("markAllReadBtn");
  const unreadCount = userNotifications.filter((n) => !n.is_read).length;

  if (badge) {
    if (unreadCount > 0) {
      badge.textContent = unreadCount > 99 ? "99+" : unreadCount;
      badge.style.display = "inline-block";
    } else {
      badge.style.display = "none";
    }
  }

  if (modalCount) {
    if (unreadCount > 0) {
      modalCount.textContent = `${unreadCount} 則未讀`;
      modalCount.style.display = "inline-block";
    } else {
      modalCount.style.display = "none";
    }
  }

  if (markAllBtn) {
    markAllBtn.style.display = unreadCount > 0 ? "inline-block" : "none";
  }

  // 🍔 漢堡按鈕紅點與抽屜通知角標同步
  const hamburgerDot = $("hamburgerNotifDot");
  if (hamburgerDot) {
    hamburgerDot.style.display = unreadCount > 0 ? "inline-block" : "none";
  }

  const drawerNotifBadge = $("drawerNotifBadge");
  if (drawerNotifBadge) {
    if (unreadCount > 0) {
      drawerNotifBadge.textContent = `${unreadCount} 則未讀`;
      drawerNotifBadge.style.display = "inline-block";
    } else {
      drawerNotifBadge.style.display = "none";
    }
  }
}

function formatNotificationTime(isoStr) {
  if (!isoStr) return "";
  try {
    const d = new Date(isoStr);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return "剛剛";
    if (diffMins < 60) return `${diffMins} 分鐘前`;
    if (diffHours < 24) return `${diffHours} 小時前`;
    if (diffDays === 1) return "昨天";
    if (diffDays < 7) return `${diffDays} 天前`;

    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const h = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    return `${m}/${day} ${h}:${min}`;
  } catch {
    return "";
  }
}

function getCategoryBadgeHtml(category) {
  switch (category) {
    case "match_reminder":
      return `<span class="notif-badge notif-badge-match">⏰ 球聚提醒</span>`;
    case "waitlist_update":
      return `<span class="notif-badge notif-badge-waitlist">🎉 遞補通知</span>`;
    case "billing_balance":
      return `<span class="notif-badge notif-badge-billing">💳 帳戶扣款</span>`;
    case "announcement":
      return `<span class="notif-badge notif-badge-announcement">📢 公告異動</span>`;
    default:
      return `<span class="notif-badge notif-badge-match">🔔 系統通知</span>`;
  }
}

function renderNotificationList() {
  const container = $("notifItemsWrap");
  const emptyState = $("notifEmptyState");
  if (!container) return;

  const filtered = activeNotifCategory === "all"
    ? userNotifications
    : userNotifications.filter((n) => n.category === activeNotifCategory);

  if (filtered.length === 0) {
    container.innerHTML = "";
    if (emptyState) emptyState.style.display = "block";
    return;
  }

  if (emptyState) emptyState.style.display = "none";

  container.innerHTML = filtered.map((n) => {
    const unreadCls = !n.is_read ? "notif-card-unread" : "";
    const badgeHtml = getCategoryBadgeHtml(n.category);
    const timeStr = formatNotificationTime(n.created_at);

    return `
      <div class="notif-card ${unreadCls}" data-id="${n.id}">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          ${badgeHtml}
          <span style="font-size:11.5px;color:#94a3b8;font-weight:700;">${timeStr}</span>
        </div>
        <div style="font-size:14px;font-weight:900;color:#0f172a;margin-top:2px;">${escapeHtml(n.title)}</div>
        <div style="font-size:13px;color:#475569;line-height:1.45;white-space:pre-line;">${escapeHtml(n.body)}</div>
      </div>
    `;
  }).join("");

  // Attach card click handlers for marking as read
  container.querySelectorAll(".notif-card").forEach((card) => {
    card.addEventListener("click", async () => {
      const notifId = card.getAttribute("data-id");
      const target = userNotifications.find((x) => x.id === notifId);
      if (target && !target.is_read) {
        target.is_read = true;
        renderNotificationBadge();
        card.classList.remove("notif-card-unread");
        try {
          await fetch("/api/user/notifications", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ notificationId: notifId }),
          });
        } catch (e) {
          console.warn("mark read error:", e);
        }
      }
    });
  });
}

function initNotificationCenter() {
  const btn = $("headerNotificationBtn");
  const modal = $("notificationModal");
  const closeBtn = $("closeNotificationModal");
  const markAllBtn = $("markAllReadBtn");
  const categoryBar = $("notifCategoryBar");

  if (!btn || !modal) return;

  const openModal = () => {
    modal.classList.add("show", "active");
    modal.style.display = "flex";
    document.body.style.overflow = "hidden";
    if (currentSystemMember?.id) {
      loadUserNotifications(currentSystemMember.id);
    }
    renderNotificationList();
  };

  const closeModal = () => {
    modal.classList.remove("show", "active");
    modal.style.display = "none";
    document.body.style.overflow = "";
  };

  btn?.addEventListener("click", openModal);
  closeBtn?.addEventListener("click", closeModal);

  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });

  markAllBtn?.addEventListener("click", async () => {
    if (!currentSystemMember?.id) return;
    userNotifications.forEach((n) => { n.is_read = true; });
    renderNotificationBadge();
    renderNotificationList();
    try {
      await fetch("/api/user/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: currentSystemMember.id, markAll: true }),
      });
    } catch (e) {
      console.warn("markAllRead error:", e);
    }
  });

  categoryBar?.querySelectorAll(".notif-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      categoryBar.querySelectorAll(".notif-tab").forEach((t) => t.classList.remove("notif-tab-active"));
      tab.classList.add("notif-tab-active");
      activeNotifCategory = tab.getAttribute("data-cat") || "all";
      renderNotificationList();
    });
  });
}

// ============================================================================
// 🍔 Mobile Navigation Drawer (手機版漢堡選單抽屜)
// ============================================================================
function initMobileDrawer() {
  const hamburgerBtn = $("hamburgerBtn");
  const drawerOverlay = $("mobileDrawerOverlay");
  const closeBtn = $("closeDrawerBtn");
  const backdrop = $("drawerBackdrop");
  const drawerNotifBtn = $("drawerNotificationBtn");
  const drawerLogoutBtn = $("drawerLogoutBtn");

  const openDrawer = () => {
    if (drawerOverlay) {
      drawerOverlay.classList.add("active");
      document.body.style.overflow = "hidden";
    }
  };

  const closeDrawer = () => {
    if (drawerOverlay) {
      drawerOverlay.classList.remove("active");
      document.body.style.overflow = "";
    }
  };

  hamburgerBtn?.addEventListener("click", openDrawer);
  closeBtn?.addEventListener("click", closeDrawer);
  backdrop?.addEventListener("click", closeDrawer);

  drawerOverlay?.querySelectorAll(".drawer-nav-link").forEach((link) => {
    link.addEventListener("click", closeDrawer);
  });

  drawerNotifBtn?.addEventListener("click", () => {
    closeDrawer();
    const modal = $("notificationModal");
    if (modal) {
      modal.classList.add("show", "active");
      modal.style.display = "flex";
      document.body.style.overflow = "hidden";
      if (currentSystemMember?.id) {
        loadUserNotifications(currentSystemMember.id);
      }
      renderNotificationList();
    }
  });

  drawerLogoutBtn?.addEventListener("click", async () => {
    closeDrawer();
    sessionStorage.setItem("user_logged_out", "true");
    await client.auth.signOut();
    currentUser = null;
    currentSystemMember = null;
    toggleAuthView(false);
    window.location.reload();
  });
}

// ============================================================================
// 📱 App Download Modal (App 下載說明彈窗)
// ============================================================================
function initAppDownloadModal() {
  const modal = $("appDownloadModal");
  const closeBtn = $("closeAppDownloadModal");
  const desktopBtn = $("headerAppDownloadBtn");
  const drawerBtn = $("drawerAppDownloadBtn");
  const banner = $("openAppDownloadBanner");
  const footerBtn = $("footerAppDownloadBtn");

  if (!modal) return;

  const openModal = (e) => {
    if (e) e.preventDefault();
    modal.classList.add("show", "active");
    modal.style.display = "flex";
    document.body.style.overflow = "hidden";
  };

  const closeModal = () => {
    modal.classList.remove("show", "active");
    modal.style.display = "none";
    document.body.style.overflow = "";
  };

  desktopBtn?.addEventListener("click", openModal);
  drawerBtn?.addEventListener("click", () => {
    const drawerOverlay = $("mobileDrawerOverlay");
    if (drawerOverlay) {
      drawerOverlay.classList.remove("active");
    }
    openModal();
  });
  banner?.addEventListener("click", openModal);
  footerBtn?.addEventListener("click", openModal);
  closeBtn?.addEventListener("click", closeModal);

  document.addEventListener("click", (e) => {
    if (e.target.closest(".open-app-modal-btn")) {
      openModal(e);
    }
  });

  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });
}
