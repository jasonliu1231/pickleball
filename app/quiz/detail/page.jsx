"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";

const BASE_SCORE_OFFSET = 0.3;

const DUPR_SCORE_GUIDE = [
  { score: 0, tag: "0 分", short: "尚未接觸", desc: "還沒練過或幾乎不會使用這項技術" },
  { score: 1, tag: "1 分", short: "初學摸索", desc: "了解基本動作，偶爾成功但失誤率偏高" },
  { score: 2, tag: "2 分", short: "基本過網", desc: "定點或慢速來球能打出來，實戰仍不穩" },
  { score: 3, tag: "3 分", short: "漸趨穩定", desc: "一般球敘對打能穩定執行，少有低級失誤" },
  { score: 4, tag: "4 分", short: "實戰熟練", desc: "能穩定控制方向與落點，成為常用武器" },
  { score: 5, tag: "5 分", short: "精準控球", desc: "具備速度、深度或旋轉變化，能主動施壓" },
  { score: 6, tag: "6 分", short: "高壓穩定", desc: "快速對抗或關鍵分下仍能精準穩定執行" },
  { score: 7, tag: "7 分", short: "爐火純青", desc: "動作隱蔽、隨心所欲，失誤極低且具威脅" },
];

const CATEGORIES = [
  {
    id: "serve_return",
    name: "發球與接發",
    shortName: "發球與接發",
    icon: "🎾",
    color: "#2563eb",
    items: [
      { id: "serve_fh", label: "發球穩定度與深度", hint: "穩定過網並壓深至底線附近" },
      { id: "return_fh", label: "正手接發球", hint: "深球回擊並順暢上網", pairKey: "return", side: "fh" },
      { id: "return_bh", label: "反手接發球", hint: "面對壓迫仍能穩定回深", pairKey: "return", side: "bh" },
    ],
  },
  {
    id: "third_shot",
    name: "第三拍與推進",
    shortName: "第三拍推進",
    icon: "🚀",
    color: "#0284c7",
    items: [
      { id: "topspin_drop_fh", label: "正手上旋第三拍吊球", hint: "帶上旋落入對方廚房區", pairKey: "topspin_drop", side: "fh" },
      { id: "topspin_drop_bh", label: "反手上旋第三拍吊球", hint: "反手帶旋將球柔順過網", pairKey: "topspin_drop", side: "bh" },
      { id: "push_drop_fh", label: "正手推吊／切吊第三拍", hint: "以推送或微切控制弧線", pairKey: "push_drop", side: "fh" },
      { id: "push_drop_bh", label: "反手推吊／切吊第三拍", hint: "反手穩推落入非截擊區", pairKey: "push_drop", side: "bh" },
      { id: "transition_fh", label: "正手側過渡區推進", hint: "從底線推進至廚房線的站位與護球", pairKey: "transition", side: "fh" },
      { id: "transition_bh", label: "反手側過渡區推進", hint: "推進中遇到反手來球能穩住節奏", pairKey: "transition", side: "bh" },
      { id: "footwork_rhythm", label: "分腿墊步與移動節奏", hint: "對手擊球瞬間即時急停並啟動" },
    ],
  },
  {
    id: "net_reset",
    name: "網前與重置防守",
    shortName: "網前與重置",
    icon: "🛡️",
    color: "#059669",
    items: [
      { id: "dink_volley_fh", label: "正手小球（Dink）與截擊", hint: "廚房線柔和來回與穩定截擊", pairKey: "dink_volley", side: "fh" },
      { id: "dink_volley_bh", label: "反手小球（Dink）與截擊", hint: "反手貼網放短與網前對拉", pairKey: "dink_volley", side: "bh" },
      { id: "air_reset_fh", label: "正手凌空卸力重置", hint: "快球來襲時空中緩衝放短", pairKey: "air_reset", side: "fh" },
      { id: "air_reset_bh", label: "反手凌空卸力重置", hint: "反手空中擋卸對手重球", pairKey: "air_reset", side: "bh" },
      { id: "bounce_reset_fh", label: "正手落地卸力重置", hint: "球彈地後柔化球速救回廚房", pairKey: "bounce_reset", side: "fh" },
      { id: "bounce_reset_bh", label: "反手落地卸力重置", hint: "反手落地後穩穩化解攻勢", pairKey: "bounce_reset", side: "bh" },
    ],
  },
  {
    id: "attack_drive",
    name: "抽球與主動攻擊",
    shortName: "主動攻擊",
    icon: "⚡",
    color: "#ea580c",
    items: [
      { id: "drive_fh", label: "正手底線平抽（Drive）", hint: "低平帶旋穿越或壓迫中場", pairKey: "drive", side: "fh" },
      { id: "drive_bh", label: "反手底線平抽（Drive）", hint: "反手平抽球速與控球率", pairKey: "drive", side: "bh" },
      { id: "smash_fh", label: "正手高壓扣殺", hint: "高球下壓終結得分能力" },
      { id: "smash_bh", label: "反手高壓扣殺", hint: "反手側高球有效扣殺" },
      { id: "bounce_speedup_fh", label: "廚房線正手落地加速", hint: "抓高彈跳小球突然加速突襲" },
      { id: "bounce_speedup_bh", label: "廚房線反手落地加速", hint: "反手落地後出其不意提速" },
      { id: "air_speedup_fh", label: "正手凌空加速突襲", hint: "網前空中主動搶攻壓迫", pairKey: "air_speedup", side: "fh" },
      { id: "air_speedup_bh", label: "反手凌空加速突襲", hint: "反手快速彈擊（Flick / Roll）", pairKey: "air_speedup", side: "bh" },
      { id: "air_redirect_fh", label: "正手凌空變線", hint: "空中改變來球路線攻擊空檔", pairKey: "air_redirect", side: "fh" },
      { id: "air_redirect_bh", label: "反手凌空變線", hint: "反手空中變線反制對手站位", pairKey: "air_redirect", side: "bh" },
    ],
  },
  {
    id: "counter_special",
    name: "反擊與進階球路",
    shortName: "反擊與變化",
    icon: "🔥",
    color: "#dc2626",
    items: [
      { id: "counter_fh", label: "正手快球反擊（Counter）", hint: "面對對手加速直接壓回反殺", pairKey: "counter", side: "fh" },
      { id: "counter_bh", label: "反手快球反擊（Counter）", hint: "反手預判擋反保持主動權", pairKey: "counter", side: "bh" },
      { id: "lob_fh", label: "正手挑高球（Lob）", hint: "抓對手貼網時精準挑越頭頂" },
      { id: "lob_bh", label: "反手挑高球（Lob）", hint: "反手隱蔽性挑高球" },
      { id: "lob_defense", label: "過頂挑高球回追防守", hint: "快速轉身回追並安全救回" },
      { id: "erne_left", label: "左側網前突襲（Erne）", hint: "進階特技：判讀邊線球跨過廚房區截擊（尚未練習可略過）", advancedOptional: true },
      { id: "erne_right", label: "右側網前突襲（Erne）", hint: "進階特技：右側邊線起跳搶點截擊（尚未練習可略過）", advancedOptional: true },
      { id: "atp_fh", label: "正手繞柱球（ATP）", hint: "進階特技：極限大角度由網柱外側回擊（尚未練習可略過）", advancedOptional: true },
      { id: "atp_bh", label: "反手繞柱球（ATP）", hint: "進階特技：反手側追球打出繞柱得分（尚未練習可略過）", advancedOptional: true },
    ],
  },
  {
    id: "placement",
    name: "控球與落點",
    shortName: "落點控球",
    icon: "🎯",
    color: "#7c3aed",
    items: [
      { id: "placement_fh", label: "正手定點落點控制", hint: "精準打向腳邊、中縫或弱側", pairKey: "placement", side: "fh" },
      { id: "placement_bh", label: "反手定點落點控制", hint: "反手能有意識選擇目標區域", pairKey: "placement", side: "bh" },
    ],
  },
  {
    id: "tactics_mental",
    name: "戰術體能與心態",
    shortName: "戰術體能",
    icon: "🧠",
    color: "#0f766e",
    items: [
      { id: "tactics_pos", label: "雙打戰術與站位輪轉", hint: "跟隨球路同步移動、默契補位" },
      { id: "physical_fitness", label: "體能續航與場上敏捷度", hint: "連續多拍與多場次維持腳步質量" },
      { id: "mental_toughness", label: "關鍵分抗壓與心理穩定", hint: "失誤後快速調整、冷靜執行策略" },
    ],
  },
];

const HAND_PAIRS = [
  { key: "return", label: "接發球" },
  { key: "topspin_drop", label: "上旋吊球" },
  { key: "push_drop", label: "推切吊球" },
  { key: "transition", label: "過渡推進" },
  { key: "dink_volley", label: "小球/截擊" },
  { key: "air_reset", label: "凌空重置" },
  { key: "bounce_reset", label: "落地重置" },
  { key: "drive", label: "底線抽球" },
  { key: "air_speedup", label: "凌空加速" },
  { key: "air_redirect", label: "凌空變線" },
  { key: "counter", label: "快球反擊" },
  { key: "placement", label: "落點控球" },
];

const ALL_ITEMS = CATEGORIES.flatMap((cat) =>
  cat.items.map((item) => ({ ...item, categoryId: cat.id, categoryName: cat.name }))
);

function getRecommendedTier(avgScore) {
  if (avgScore < 2.0) {
    return {
      tier: "需教學 (<2.0)",
      desc: "建議先從發球、接發球穩定度與基本規則站位打好基礎。",
      color: "#d97706",
      bg: "#fffbeb",
      border: "#fde68a",
    };
  }
  if (avgScore < 2.5) {
    return {
      tier: "初階 (2.0 - 2.5)",
      desc: "已具備基本來回能力，可重點練習網前小球穩定度與雙打同步上網。",
      color: "#059669",
      bg: "#ecfdf5",
      border: "#a7f3d0",
    };
  }
  if (avgScore < 2.75) {
    return {
      tier: "中階 (2.5 - 2.75)",
      desc: "基礎對打漸趨穩定，建議開始強化第三拍吊球（Drop）與中場卸力重置。",
      color: "#2563eb",
      bg: "#eff6ff",
      border: "#bfdbfe",
    };
  }
  if (avgScore < 3.0) {
    return {
      tier: "中階+ (2.75 - 3.0)",
      desc: "多項技術已達穩定水準，補強弱側反手與快球反擊即可跨入進階！",
      color: "#4f46e5",
      bg: "#eef2ff",
      border: "#c7d2fe",
    };
  }
  if (avgScore < 3.5) {
    return {
      tier: "進階 (3.0 - 3.5)",
      desc: "各項技術實戰熟練且具備控球意識，可精進凌空變線、落點壓迫與關鍵分穩定度。",
      color: "#7c3aed",
      bg: "#faf5ff",
      border: "#e9d5ff",
    };
  }
  return {
    tier: "競技 (3.5+)",
    desc: "各項技術控球精準、高壓穩定度極佳，適合挑戰高強度對抗與分級賽事！",
    color: "#e11d48",
    bg: "#fff1f2",
    border: "#fecdd3",
  };
}

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function buildPolygonPoints(values, cx, cy, maxR, maxVal = 8) {
  const count = values.length;
  return values
    .map((val, idx) => {
      const clamped = Math.max(0, Math.min(maxVal, Number(val) || 0));
      const r = (clamped / maxVal) * maxR;
      const angle = (360 / count) * idx;
      const { x, y } = polarToCartesian(cx, cy, r, angle);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

function RadarChart({
  title,
  subtitle,
  axes,
  series,
  maxVal = 8,
  size = 360,
  labelRadiusOffset = 28,
}) {
  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * 0.31;
  const count = axes.length;
  const rings = Array.from({ length: maxVal }, (_, idx) => idx + 1);

  return (
    <div
      style={{
        backgroundColor: "#ffffff",
        borderRadius: "18px",
        border: "1px solid #e2e8f0",
        padding: "18px 14px 16px",
        boxShadow: "0 4px 16px rgba(15, 23, 42, 0.04)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
      }}
    >
      <div style={{ textAlign: "center", marginBottom: "6px" }}>
        <div style={{ fontSize: "16px", fontWeight: "900", color: "#0f172a" }}>{title}</div>
        {subtitle && (
          <div style={{ fontSize: "12px", color: "#64748b", marginTop: "2px" }}>{subtitle}</div>
        )}
      </div>

      {/* Legend */}
      <div
        style={{
          display: "flex",
          gap: "14px",
          flexWrap: "wrap",
          justifyContent: "center",
          marginBottom: "4px",
        }}
      >
        {series.map((s) => (
          <div key={s.name} style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", fontWeight: "800", color: "#334155" }}>
            <span
              style={{
                width: "14px",
                height: "4px",
                borderRadius: "999px",
                backgroundColor: s.stroke,
                display: "inline-block",
              }}
            />
            <span>{s.name}</span>
          </div>
        ))}
      </div>

      <svg
        viewBox={`0 0 ${size} ${size}`}
        style={{ width: "100%", maxWidth: `${size}px`, height: "auto", overflow: "visible" }}
      >
        {/* Concentric grid polygons */}
        {rings.map((ring) => {
          const r = (ring / maxVal) * maxR;
          const pts = axes
            .map((_, idx) => {
              const { x, y } = polarToCartesian(cx, cy, r, (360 / count) * idx);
              return `${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(" ");
          const isMajor = ring === maxVal || ring % 2 === 0;
          return (
            <polygon
              key={ring}
              points={pts}
              fill={ring % 2 === 0 ? "rgba(241, 245, 249, 0.42)" : "none"}
              stroke={isMajor ? "#cbd5e1" : "#e2e8f0"}
              strokeWidth={ring === maxVal ? "1.3" : "0.85"}
              strokeDasharray={ring === maxVal ? undefined : "2,2"}
            />
          );
        })}

        {/* Axis lines */}
        {axes.map((_, idx) => {
          const { x, y } = polarToCartesian(cx, cy, maxR, (360 / count) * idx);
          return (
            <line
              key={idx}
              x1={cx}
              y1={cy}
              x2={x}
              y2={y}
              stroke="#cbd5e1"
              strokeWidth="0.9"
            />
          );
        })}

        {/* Scale numbers along top axis */}
        {rings.map((ring) => {
          if (maxVal === 8 && ring % 2 !== 0 && ring !== 1) return null;
          const y = cy - (ring / maxVal) * maxR;
          return (
            <text
              key={`num-${ring}`}
              x={cx + 4}
              y={y + 3}
              fontSize="9"
              fontWeight="700"
              fill="#94a3b8"
            >
              {ring}.0
            </text>
          );
        })}

        {/* Data polygons */}
        {series.map((s) => {
          const pts = buildPolygonPoints(s.values, cx, cy, maxR, maxVal);
          return (
            <g key={s.name}>
              <polygon
                points={pts}
                fill={s.fill}
                stroke={s.stroke}
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              {s.values.map((val, idx) => {
                const clamped = Math.max(0, Math.min(maxVal, Number(val) || 0));
                const r = (clamped / maxVal) * maxR;
                const { x, y } = polarToCartesian(cx, cy, r, (360 / count) * idx);
                return (
                  <circle
                    key={idx}
                    cx={x}
                    cy={y}
                    r="3.3"
                    fill="#ffffff"
                    stroke={s.stroke}
                    strokeWidth="2.2"
                  />
                );
              })}
            </g>
          );
        })}

        {/* Axis Labels */}
        {axes.map((axis, idx) => {
          const angle = (360 / count) * idx;
          const { x, y } = polarToCartesian(cx, cy, maxR + labelRadiusOffset, angle);
          const normAngle = ((angle % 360) + 360) % 360;
          let textAnchor = "middle";
          if (normAngle > 15 && normAngle < 165) textAnchor = "start";
          else if (normAngle > 195 && normAngle < 345) textAnchor = "end";

          return (
            <g key={`lbl-${idx}`}>
              <text
                x={x}
                y={y}
                textAnchor={textAnchor}
                dominantBaseline="middle"
                fontSize={count > 8 ? "10.5" : "11.5"}
                fontWeight="800"
                fill="#1e293b"
              >
                {axis.label}
              </text>
              {axis.subValue ? (
                <text
                  x={x}
                  y={y + 13}
                  textAnchor={textAnchor}
                  dominantBaseline="middle"
                  fontSize="10"
                  fontWeight="800"
                  fill="#2563eb"
                >
                  {axis.subValue}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function DetailedQuizPage() {
  const [playerName, setPlayerName] = useState("");
  const [actualDuprInput, setActualDuprInput] = useState("");
  const [scores, setScores] = useState({});
  const [showReport, setShowReport] = useState(false);
  const [showAllBreakdown, setShowAllBreakdown] = useState(false);
  const [radarZoomMode, setRadarZoomMode] = useState("full"); // 'full' (1-8) | 'auto'

  const totalItems = ALL_ITEMS.length;
  const answeredCount = Object.keys(scores).length;
  const progressPct = Math.round((answeredCount / totalItems) * 100);

  const setScore = (itemId, val) => {
    setScores((prev) => {
      if (prev[itemId] === val) {
        const next = { ...prev };
        delete next[itemId];
        return next;
      }
      return { ...prev, [itemId]: val };
    });
  };

  const handleReset = () => {
    setScores({});
    setShowReport(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleOpenReport = () => {
    setShowReport(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const scrollToCategory = (catId) => {
    const el = document.getElementById(`cat-${catId}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const parsedActualDupr = useMemo(() => {
    const n = parseFloat(actualDuprInput);
    return !isNaN(n) && n >= 1.0 && n <= 8.5 ? Number(n.toFixed(2)) : null;
  }, [actualDuprInput]);

  const reportData = useMemo(() => {
    const categoryStats = CATEGORIES.map((cat) => {
      const vals = cat.items.map((it) => scores[it.id]).filter((v) => typeof v === "number");
      const avg = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length + BASE_SCORE_OFFSET : 0;
      return {
        id: cat.id,
        name: cat.name,
        shortName: cat.shortName,
        icon: cat.icon,
        color: cat.color,
        answered: vals.length,
        total: cat.items.length,
        avg: Number(avg.toFixed(2)),
      };
    });

    const allVals = Object.values(scores);
    const overallAvg =
      allVals.length > 0
        ? Number((allVals.reduce((a, b) => a + b, 0) / allVals.length + BASE_SCORE_OFFSET).toFixed(2))
        : 0;

    // 核心實戰平均（排除 Erne / ATP 四項選填特技，統一含基礎分 +0.5）
    const coreVals = ALL_ITEMS.filter((i) => !i.advancedOptional && typeof scores[i.id] === "number").map(
      (i) => scores[i.id]
    );
    const coreAvg =
      coreVals.length > 0
        ? Number((coreVals.reduce((a, b) => a + b, 0) / coreVals.length + BASE_SCORE_OFFSET).toFixed(2))
        : overallAvg;

    // Forehand vs Backhand 12 pairs (0 is a valid score; null means unanswered; radar values include +0.5 offset)
    const pairStats = HAND_PAIRS.map((pair) => {
      const fhItem = ALL_ITEMS.find((i) => i.pairKey === pair.key && i.side === "fh");
      const bhItem = ALL_ITEMS.find((i) => i.pairKey === pair.key && i.side === "bh");
      const fhVal = fhItem && typeof scores[fhItem.id] === "number" ? scores[fhItem.id] : null;
      const bhVal = bhItem && typeof scores[bhItem.id] === "number" ? scores[bhItem.id] : null;
      return {
        key: pair.key,
        label: pair.label,
        fh: fhVal !== null ? fhVal + BASE_SCORE_OFFSET : 0,
        bh: bhVal !== null ? bhVal + BASE_SCORE_OFFSET : 0,
        fhRaw: fhVal,
        bhRaw: bhVal,
        gap: fhVal !== null && bhVal !== null ? Number((fhVal - bhVal).toFixed(1)) : 0,
        absGap: fhVal !== null && bhVal !== null ? Math.abs(fhVal - bhVal) : 0,
      };
    });

    const fhVals = pairStats.map((p) => p.fhRaw).filter((v) => v !== null);
    const bhVals = pairStats.map((p) => p.bhRaw).filter((v) => v !== null);
    const fhAvg =
      fhVals.length > 0
        ? Number((fhVals.reduce((a, b) => a + b, 0) / fhVals.length + BASE_SCORE_OFFSET).toFixed(2))
        : null;
    const bhAvg =
      bhVals.length > 0
        ? Number((bhVals.reduce((a, b) => a + b, 0) / bhVals.length + BASE_SCORE_OFFSET).toFixed(2))
        : null;

    const maxRatedVal = allVals.length > 0 ? Math.max(...allVals) + BASE_SCORE_OFFSET : 4;
    const autoRadarMax = Math.min(8, Math.max(4, Math.ceil(maxRatedVal) + 1));

    // Strengths & weaknesses
    const ratedItems = ALL_ITEMS.filter((i) => typeof scores[i.id] === "number").map((i) => ({
      ...i,
      score: scores[i.id],
    }));
    const strongest = [...ratedItems].sort((a, b) => b.score - a.score).slice(0, 3);
    const weakest = [...ratedItems].sort((a, b) => a.score - b.score).slice(0, 3);
    const biggestGaps = [...pairStats]
      .filter((p) => p.absGap > 0)
      .sort((a, b) => b.absGap - a.absGap)
      .slice(0, 3);

    const tier = getRecommendedTier(overallAvg);

    return {
      categoryStats,
      overallAvg,
      coreAvg,
      pairStats,
      fhAvg,
      bhAvg,
      autoRadarMax,
      strongest,
      weakest,
      biggestGaps,
      tier,
    };
  }, [scores]);

  const effectiveRadarMax = radarZoomMode === "auto" ? reportData.autoRadarMax : 8;

  const todayLabel = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}`;
  }, []);

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#f8fafc", padding: "24px 14px 64px" }}>
      <style>{`
        @media print {
          .no-print { display: none !important; }
          body { background: #ffffff !important; }
        }
        .radar-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
          gap: 16px;
        }
        .insight-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
          gap: 12px;
        }
        .score-grid-8 {
          display: grid;
          grid-template-columns: repeat(8, minmax(32px, 38px));
          gap: 5px;
        }
        @media (max-width: 520px) {
          .score-grid-8 {
            grid-template-columns: repeat(4, 1fr);
            width: 100%;
          }
        }
        .score-btn:hover {
          transform: translateY(-1px);
        }
      `}</style>

      <div style={{ maxWidth: "960px", margin: "0 auto" }}>
        {/* Top Nav */}
        <div
          className="no-print"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "10px",
            marginBottom: "18px",
          }}
        >
          <Link
            href="/quiz"
            style={{
              textDecoration: "none",
              color: "#475569",
              fontSize: "13.5px",
              fontWeight: "700",
              backgroundColor: "#ffffff",
              border: "1px solid #e2e8f0",
              padding: "7px 14px",
              borderRadius: "999px",
            }}
          >
            ← 返回 30 秒簡單測驗
          </Link>
          <Link
            href="/"
            style={{
              textDecoration: "none",
              color: "#64748b",
              fontSize: "13px",
              fontWeight: "700",
            }}
          >
            返回預約首頁
          </Link>
        </div>

        {/* Page Title */}
        <div style={{ textAlign: "center", marginBottom: "20px" }}>
          <span
            style={{
              display: "inline-block",
              backgroundColor: "#eff6ff",
              color: "#1d4ed8",
              border: "1px solid #bfdbfe",
              borderRadius: "999px",
              padding: "4px 12px",
              fontSize: "12px",
              fontWeight: "800",
              marginBottom: "8px",
            }}
          >
            對齊 DUPR 0 – 7 熟練度（滿刻度 8.0）・共 {totalItems} 項（含 12 組正反手對照）
          </span>
          <h1
            style={{
              fontSize: "26px",
              fontWeight: "900",
              color: "#0f172a",
              margin: "0 0 6px",
            }}
          >
            📊 匹克球個人技術精細自評表（0–7 分制）
          </h1>
          <p style={{ fontSize: "13.5px", color: "#64748b", margin: 0, lineHeight: "1.6" }}>
            依各項技術的實戰熟練度打 0–7 分（所有均分自動加計基礎分 +0.3，落點 0.3–7.3／滿刻度 8.0），自動產生雙雷達圖與強弱項分析（純本機運算，結果可直接截圖留存）。
          </p>
        </div>

        {!showReport ? (
          <>
            {/* Optional Nickname + Actual DUPR + 1-8 DUPR Scale Guide */}
            <div
              style={{
                backgroundColor: "#ffffff",
                borderRadius: "18px",
                border: "1px solid #e2e8f0",
                padding: "16px 18px",
                marginBottom: "16px",
                boxShadow: "0 4px 14px rgba(15, 23, 42, 0.04)",
              }}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: "12px",
                  marginBottom: "16px",
                }}
              >
                <div>
                  <label
                    htmlFor="evalPlayerName"
                    style={{
                      display: "block",
                      fontSize: "12.5px",
                      fontWeight: "800",
                      color: "#334155",
                      marginBottom: "6px",
                    }}
                  >
                    球友暱稱（選填，顯示於截圖報告標題）
                  </label>
                  <input
                    id="evalPlayerName"
                    type="text"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="例如：子堯、Mars（可留空）"
                    maxLength={24}
                    style={{
                      width: "100%",
                      boxSizing: "border-box",
                      padding: "10px 14px",
                      borderRadius: "12px",
                      border: "1.5px solid #cbd5e1",
                      fontSize: "14px",
                      fontWeight: "700",
                      color: "#0f172a",
                      outline: "none",
                      backgroundColor: "#f8fafc",
                    }}
                  />
                </div>

                <div>
                  <label
                    htmlFor="evalActualDupr"
                    style={{
                      display: "block",
                      fontSize: "12.5px",
                      fontWeight: "800",
                      color: "#334155",
                      marginBottom: "6px",
                    }}
                  >
                    目前實際 DUPR 分數（選填，報告將自動並排對照）
                  </label>
                  <input
                    id="evalActualDupr"
                    type="number"
                    step="0.01"
                    min="1"
                    max="8"
                    value={actualDuprInput}
                    onChange={(e) => setActualDuprInput(e.target.value)}
                    placeholder="例如：2.95（尚無 DUPR 可留空）"
                    style={{
                      width: "100%",
                      boxSizing: "border-box",
                      padding: "10px 14px",
                      borderRadius: "12px",
                      border: "1.5px solid #cbd5e1",
                      fontSize: "14px",
                      fontWeight: "700",
                      color: "#0f172a",
                      outline: "none",
                      backgroundColor: "#f8fafc",
                    }}
                  />
                </div>
              </div>

              <div
                style={{
                  fontSize: "12px",
                  fontWeight: "800",
                  color: "#475569",
                  marginBottom: "8px",
                }}
              >
                技術熟練度 0–7 評分尺規（所有均分統一含基礎分 +0.3；再點一次已選分數可取消／略過）：
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))",
                  gap: "8px",
                }}
              >
                {DUPR_SCORE_GUIDE.map((g) => (
                  <div
                    key={g.score}
                    style={{
                      backgroundColor: "#f8fafc",
                      border: "1px solid #e2e8f0",
                      borderRadius: "10px",
                      padding: "7px 10px",
                      fontSize: "11.5px",
                      lineHeight: "1.45",
                    }}
                  >
                    <span
                      style={{
                        display: "inline-block",
                        minWidth: "20px",
                        height: "20px",
                        lineHeight: "20px",
                        textAlign: "center",
                        borderRadius: "6px",
                        backgroundColor: g.score === 0 ? "#64748b" : g.score >= 5 ? "#e11d48" : g.score >= 3 ? "#4f46e5" : "#2563eb",
                        color: "#ffffff",
                        fontWeight: "900",
                        fontSize: "11px",
                        marginRight: "6px",
                      }}
                    >
                      {g.score}
                    </span>
                    <strong style={{ color: "#0f172a" }}>
                      {g.tag} {g.short}
                    </strong>
                    <div style={{ color: "#64748b", marginTop: "2px" }}>{g.desc}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Sticky Progress Bar + Category Jump Chips */}
            <div
              style={{
                position: "sticky",
                top: "8px",
                zIndex: 30,
                backgroundColor: "rgba(255, 255, 255, 0.96)",
                backdropFilter: "blur(8px)",
                borderRadius: "16px",
                border: "1px solid #cbd5e1",
                padding: "12px 14px",
                marginBottom: "18px",
                boxShadow: "0 8px 24px rgba(15, 23, 42, 0.08)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "10px",
                  flexWrap: "wrap",
                  marginBottom: "8px",
                }}
              >
                <div style={{ fontSize: "13px", fontWeight: "800", color: "#0f172a" }}>
                  已完成{" "}
                  <span style={{ color: "#2563eb", fontSize: "15px" }}>
                    {answeredCount} / {totalItems}
                  </span>{" "}
                  項（{progressPct}%）
                  {answeredCount > 0 && (
                    <span style={{ marginLeft: "10px", color: "#4f46e5", fontSize: "13px" }}>
                      目前綜合均分：<strong>{reportData.overallAvg.toFixed(2)}</strong>
                    </span>
                  )}
                </div>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  {answeredCount > 0 && (
                    <button
                      type="button"
                      onClick={handleReset}
                      style={{
                        border: "1px solid #e2e8f0",
                        backgroundColor: "#f8fafc",
                        color: "#64748b",
                        fontSize: "12px",
                        fontWeight: "700",
                        padding: "6px 10px",
                        borderRadius: "8px",
                        cursor: "pointer",
                      }}
                    >
                      清空重填
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleOpenReport}
                    disabled={answeredCount === 0}
                    style={{
                      border: "none",
                      backgroundColor: answeredCount > 0 ? "#2563eb" : "#cbd5e1",
                      color: "#ffffff",
                      fontSize: "12.5px",
                      fontWeight: "800",
                      padding: "7px 14px",
                      borderRadius: "10px",
                      cursor: answeredCount > 0 ? "pointer" : "not-allowed",
                    }}
                  >
                    {answeredCount === totalItems ? "查看完整雷達圖 🎉" : "產生目前雷達圖 →"}
                  </button>
                </div>
              </div>

              <div
                style={{
                  width: "100%",
                  height: "6px",
                  backgroundColor: "#e2e8f0",
                  borderRadius: "999px",
                  overflow: "hidden",
                  marginBottom: "10px",
                }}
              >
                <div
                  style={{
                    width: `${progressPct}%`,
                    height: "100%",
                    backgroundColor: progressPct === 100 ? "#10b981" : "#2563eb",
                    transition: "width 0.25s ease",
                  }}
                />
              </div>

              <div style={{ display: "flex", gap: "6px", overflowX: "auto", paddingBottom: "2px" }}>
                {CATEGORIES.map((cat) => {
                  const done = cat.items.filter((i) => typeof scores[i.id] === "number").length;
                  const allDone = done === cat.items.length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => scrollToCategory(cat.id)}
                      style={{
                        border: allDone ? "1px solid #a7f3d0" : "1px solid #e2e8f0",
                        backgroundColor: allDone ? "#ecfdf5" : "#f8fafc",
                        color: allDone ? "#047857" : "#475569",
                        borderRadius: "999px",
                        padding: "4px 10px",
                        fontSize: "11.5px",
                        fontWeight: "800",
                        whiteSpace: "nowrap",
                        cursor: "pointer",
                      }}
                    >
                      {cat.icon} {cat.shortName} ({done}/{cat.items.length})
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Category Question Cards */}
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {CATEGORIES.map((cat, catIdx) => {
                const done = cat.items.filter((i) => typeof scores[i.id] === "number").length;
                return (
                  <section
                    key={cat.id}
                    id={`cat-${cat.id}`}
                    style={{
                      backgroundColor: "#ffffff",
                      borderRadius: "18px",
                      border: "1px solid #e2e8f0",
                      overflow: "hidden",
                      boxShadow: "0 4px 14px rgba(15, 23, 42, 0.04)",
                      scrollMarginTop: "120px",
                    }}
                  >
                    <div
                      style={{
                        padding: "14px 18px",
                        backgroundColor: "#f8fafc",
                        borderBottom: "1px solid #e2e8f0",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "8px",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <span style={{ fontSize: "18px" }}>{cat.icon}</span>
                        <h2 style={{ fontSize: "16px", fontWeight: "900", color: "#0f172a", margin: 0 }}>
                          {catIdx + 1}. {cat.name}
                        </h2>
                      </div>
                      <span
                        style={{
                          fontSize: "12px",
                          fontWeight: "800",
                          color: done === cat.items.length ? "#059669" : "#64748b",
                          backgroundColor: done === cat.items.length ? "#ecfdf5" : "#ffffff",
                          border: done === cat.items.length ? "1px solid #a7f3d0" : "1px solid #e2e8f0",
                          padding: "3px 10px",
                          borderRadius: "999px",
                        }}
                      >
                        {done} / {cat.items.length}
                      </span>
                    </div>

                    <div style={{ padding: "8px 16px" }}>
                      {cat.items.map((item, idx) => {
                        const currentVal = scores[item.id];
                        return (
                          <div
                            key={item.id}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              flexWrap: "wrap",
                              gap: "10px",
                              padding: "12px 2px",
                              borderBottom:
                                idx < cat.items.length - 1 ? "1px dashed #e2e8f0" : "none",
                            }}
                          >
                            <div style={{ flex: "1 1 240px", minWidth: "200px" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                                <span style={{ fontSize: "14.5px", fontWeight: "800", color: "#0f172a" }}>
                                  {item.label}
                                </span>
                                {item.side === "fh" && (
                                  <span
                                    style={{
                                      fontSize: "10.5px",
                                      fontWeight: "800",
                                      color: "#1d4ed8",
                                      backgroundColor: "#eff6ff",
                                      border: "1px solid #bfdbfe",
                                      borderRadius: "6px",
                                      padding: "1px 6px",
                                    }}
                                  >
                                    正手
                                  </span>
                                )}
                                {item.side === "bh" && (
                                  <span
                                    style={{
                                      fontSize: "10.5px",
                                      fontWeight: "800",
                                      color: "#dc2626",
                                      backgroundColor: "#fef2f2",
                                      border: "1px solid #fecaca",
                                      borderRadius: "6px",
                                      padding: "1px 6px",
                                    }}
                                  >
                                    反手
                                  </span>
                                )}
                                {item.advancedOptional && (
                                  <span
                                    style={{
                                      fontSize: "10.5px",
                                      fontWeight: "800",
                                      color: "#9a3412",
                                      backgroundColor: "#ffedd5",
                                      border: "1px solid #fed7aa",
                                      borderRadius: "6px",
                                      padding: "1px 6px",
                                    }}
                                  >
                                    進階特技・可略過
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: "12px", color: "#64748b", marginTop: "3px" }}>
                                {item.hint}
                              </div>
                            </div>

                            <div className="score-grid-8">
                              {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => {
                                const active = currentVal === n;
                                return (
                                  <button
                                    key={n}
                                    type="button"
                                    className="score-btn"
                                    onClick={() => setScore(item.id, n)}
                                    style={{
                                      height: "36px",
                                      borderRadius: "9px",
                                      border: active ? `2px solid ${cat.color}` : "1.5px solid #cbd5e1",
                                      backgroundColor: active ? cat.color : "#ffffff",
                                      color: active ? "#ffffff" : "#334155",
                                      fontSize: "13.5px",
                                      fontWeight: "900",
                                      cursor: "pointer",
                                      transition: "all 0.12s ease",
                                    }}
                                  >
                                    {n}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>

            {/* Bottom Submit CTA */}
            <div style={{ marginTop: "24px", textAlign: "center" }}>
              <button
                type="button"
                onClick={handleOpenReport}
                disabled={answeredCount === 0}
                style={{
                  width: "100%",
                  maxWidth: "460px",
                  padding: "15px 24px",
                  borderRadius: "14px",
                  border: "none",
                  backgroundColor: answeredCount > 0 ? "#2563eb" : "#cbd5e1",
                  color: "#ffffff",
                  fontSize: "16px",
                  fontWeight: "900",
                  cursor: answeredCount > 0 ? "pointer" : "not-allowed",
                  boxShadow:
                    answeredCount > 0 ? "0 8px 20px rgba(37, 99, 235, 0.28)" : "none",
                }}
              >
                {answeredCount === totalItems
                  ? "🎉 產生我的 DUPR 雙雷達圖分析報告"
                  : `產生分析報告（已填 ${answeredCount} / ${totalItems} 項）`}
              </button>
              {answeredCount > 0 && answeredCount < totalItems && (
                <div style={{ fontSize: "12px", color: "#94a3b8", marginTop: "8px" }}>
                  提示：未填項目（例如尚未練習的 Erne / ATP）不會列入平均計算，方便更貼近真實實戰 DUPR。
                </div>
              )}
            </div>
          </>
        ) : (
          /* ===================== REPORT VIEW (SCREENSHOT FRIENDLY) ===================== */
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            {/* Action Bar */}
            <div
              className="no-print"
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "10px",
                backgroundColor: "#eff6ff",
                border: "1px solid #bfdbfe",
                borderRadius: "14px",
                padding: "12px 16px",
              }}
            >
              <div style={{ fontSize: "13px", fontWeight: "800", color: "#1e40af" }}>
                📸 報告已生成！可直接截圖下方卡片留存，或按右側列印成 PDF。
              </div>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                <button
                  type="button"
                  onClick={() => setRadarZoomMode((m) => (m === "full" ? "auto" : "full"))}
                  style={{
                    border: "1px solid #93c5fd",
                    backgroundColor: "#ffffff",
                    color: "#1d4ed8",
                    fontSize: "12px",
                    fontWeight: "800",
                    padding: "7px 12px",
                    borderRadius: "10px",
                    cursor: "pointer",
                  }}
                >
                  {radarZoomMode === "full"
                    ? `🔍 雷達圖放大至 0–${reportData.autoRadarMax}`
                    : "📏 切回 DUPR 全刻度 0–8"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowReport(false)}
                  style={{
                    border: "1px solid #cbd5e1",
                    backgroundColor: "#ffffff",
                    color: "#334155",
                    fontSize: "12.5px",
                    fontWeight: "800",
                    padding: "7px 14px",
                    borderRadius: "10px",
                    cursor: "pointer",
                  }}
                >
                  ✏️ 返回修改分數
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  style={{
                    border: "none",
                    backgroundColor: "#2563eb",
                    color: "#ffffff",
                    fontSize: "12.5px",
                    fontWeight: "800",
                    padding: "7px 14px",
                    borderRadius: "10px",
                    cursor: "pointer",
                  }}
                >
                  🖨️ 列印 / 存成 PDF
                </button>
              </div>
            </div>

            {/* Hero Summary Banner */}
            <div
              style={{
                background: "linear-gradient(135deg, #0f172a 0%, #1e3a8a 60%, #2563eb 100%)",
                borderRadius: "20px",
                padding: "22px 22px",
                color: "#ffffff",
                boxShadow: "0 10px 28px rgba(15, 23, 42, 0.16)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  flexWrap: "wrap",
                  gap: "14px",
                }}
              >
                <div>
                  <div style={{ fontSize: "12px", fontWeight: "700", opacity: 0.85, marginBottom: "4px" }}>
                    匹克球個人技術雷達報告（0–7 熟練度・含基礎分 +0.3）・{todayLabel}
                  </div>
                  <div style={{ fontSize: "24px", fontWeight: "900", letterSpacing: "0.3px" }}>
                    {playerName.trim() ? `${playerName.trim()} 的技術檔案` : "我的匹克球技術檔案"}
                  </div>
                  <div style={{ marginTop: "10px", display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                    <span
                      style={{
                        backgroundColor: reportData.tier.bg,
                        color: reportData.tier.color,
                        border: `1.5px solid ${reportData.tier.border}`,
                        borderRadius: "999px",
                        padding: "4px 12px",
                        fontSize: "13px",
                        fontWeight: "900",
                      }}
                    >
                      參考程度：{reportData.tier.tier}
                    </span>
                    <span style={{ fontSize: "12px", opacity: 0.9, fontWeight: "700" }}>
                      已評量 {answeredCount} / {totalItems} 項
                    </span>
                  </div>
                </div>

                {/* Big KPI Boxes */}
                <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                  <div
                    style={{
                      backgroundColor: "rgba(255,255,255,0.14)",
                      border: "1px solid rgba(255,255,255,0.22)",
                      borderRadius: "14px",
                      padding: "10px 16px",
                      textAlign: "center",
                      minWidth: "100px",
                    }}
                  >
                    <div style={{ fontSize: "11px", opacity: 0.85, fontWeight: "700" }}>綜合熟練均分</div>
                    <div style={{ fontSize: "24px", fontWeight: "900", marginTop: "2px" }}>
                      {reportData.overallAvg.toFixed(2)}
                      <span style={{ fontSize: "12px", opacity: 0.75 }}>/8</span>
                    </div>
                    <div style={{ fontSize: "10px", opacity: 0.8, marginTop: "1px" }}>含基礎分 +0.3</div>
                  </div>

                  {parsedActualDupr !== null && (
                    <div
                      style={{
                        backgroundColor: "rgba(16, 185, 129, 0.24)",
                        border: "1px solid rgba(110, 231, 183, 0.4)",
                        borderRadius: "14px",
                        padding: "10px 14px",
                        textAlign: "center",
                        minWidth: "94px",
                      }}
                    >
                      <div style={{ fontSize: "11px", opacity: 0.9, fontWeight: "700" }}>實際 DUPR</div>
                      <div style={{ fontSize: "22px", fontWeight: "900", marginTop: "2px" }}>
                        {parsedActualDupr.toFixed(2)}
                      </div>
                      <div style={{ fontSize: "10.5px", fontWeight: "800", opacity: 0.95 }}>
                        差距 {reportData.overallAvg - parsedActualDupr >= 0 ? "+" : ""}
                        {(reportData.overallAvg - parsedActualDupr).toFixed(2)}
                      </div>
                    </div>
                  )}

                  <div
                    style={{
                      backgroundColor: "rgba(59, 130, 246, 0.25)",
                      border: "1px solid rgba(147, 197, 253, 0.35)",
                      borderRadius: "14px",
                      padding: "10px 14px",
                      textAlign: "center",
                      minWidth: "78px",
                    }}
                  >
                    <div style={{ fontSize: "11px", opacity: 0.9, fontWeight: "700" }}>正手均分</div>
                    <div style={{ fontSize: "20px", fontWeight: "900", marginTop: "2px" }}>
                      {reportData.fhAvg !== null ? reportData.fhAvg.toFixed(2) : "—"}
                    </div>
                  </div>

                  <div
                    style={{
                      backgroundColor: "rgba(239, 68, 68, 0.25)",
                      border: "1px solid rgba(252, 165, 165, 0.35)",
                      borderRadius: "14px",
                      padding: "10px 14px",
                      textAlign: "center",
                      minWidth: "78px",
                    }}
                  >
                    <div style={{ fontSize: "11px", opacity: 0.9, fontWeight: "700" }}>反手均分</div>
                    <div style={{ fontSize: "20px", fontWeight: "900", marginTop: "2px" }}>
                      {reportData.bhAvg !== null ? reportData.bhAvg.toFixed(2) : "—"}
                    </div>
                  </div>
                </div>
              </div>

              <div
                style={{
                  marginTop: "14px",
                  paddingTop: "12px",
                  borderTop: "1px solid rgba(255,255,255,0.16)",
                  fontSize: "13px",
                  lineHeight: "1.6",
                  opacity: 0.95,
                  display: "flex",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "8px",
                }}
              >
                <span>💡 {reportData.tier.desc}</span>
                {Math.abs(reportData.coreAvg - reportData.overallAvg) >= 0.05 && (
                  <span style={{ fontSize: "12px", opacity: 0.9, fontWeight: "800" }}>
                    （不含 Erne/ATP 之核心實戰均分：{reportData.coreAvg.toFixed(2)}）
                  </span>
                )}
              </div>
            </div>

            {/* Dual Radar Charts */}
            <div className="radar-grid">
              <RadarChart
                title="七大技術面向雷達圖"
                subtitle={`目前刻度：0 – ${effectiveRadarMax}.0（含基礎分 +0.3）`}
                maxVal={effectiveRadarMax}
                size={360}
                labelRadiusOffset={30}
                axes={reportData.categoryStats.map((c) => ({
                  label: c.shortName,
                  subValue: c.answered > 0 ? c.avg.toFixed(2) : "未填",
                }))}
                series={[
                  {
                    name: "能力分佈",
                    values: reportData.categoryStats.map((c) => c.avg),
                    stroke: "#2563eb",
                    fill: "rgba(37, 99, 235, 0.22)",
                  },
                ]}
              />

              <RadarChart
                title="12 組正反手對照雷達圖"
                subtitle={`藍線＝正手 / 紅線＝反手（刻度 0 – ${effectiveRadarMax}.0，含基礎分 +0.3）`}
                maxVal={effectiveRadarMax}
                size={360}
                labelRadiusOffset={28}
                axes={reportData.pairStats.map((p) => ({
                  label: p.label,
                }))}
                series={[
                  {
                    name: "正手 Forehand",
                    values: reportData.pairStats.map((p) => p.fh),
                    stroke: "#2563eb",
                    fill: "rgba(37, 99, 235, 0.16)",
                  },
                  {
                    name: "反手 Backhand",
                    values: reportData.pairStats.map((p) => p.bh),
                    stroke: "#ef4444",
                    fill: "rgba(239, 68, 68, 0.15)",
                  },
                ]}
              />
            </div>

            {/* 3 Insight Cards */}
            <div className="insight-grid">
              <div
                style={{
                  backgroundColor: "#ffffff",
                  borderRadius: "16px",
                  border: "1px solid #d1fae5",
                  padding: "16px",
                }}
              >
                <div style={{ fontSize: "14px", fontWeight: "900", color: "#047857", marginBottom: "10px" }}>
                  🏆 核心優勢項目
                </div>
                {reportData.strongest.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "6px 0",
                      borderBottom: "1px dashed #ecfdf5",
                      fontSize: "13px",
                    }}
                  >
                    <span style={{ color: "#0f172a", fontWeight: "700" }}>{item.label}</span>
                    <span
                      style={{
                        fontWeight: "900",
                        color: "#059669",
                        backgroundColor: "#ecfdf5",
                        padding: "2px 8px",
                        borderRadius: "999px",
                        fontSize: "12px",
                      }}
                    >
                      {item.score}.0
                    </span>
                  </div>
                ))}
              </div>

              <div
                style={{
                  backgroundColor: "#ffffff",
                  borderRadius: "16px",
                  border: "1px solid #fed7aa",
                  padding: "16px",
                }}
              >
                <div style={{ fontSize: "14px", fontWeight: "900", color: "#c2410c", marginBottom: "10px" }}>
                  🎯 優先練球補強
                </div>
                {reportData.weakest.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "6px 0",
                      borderBottom: "1px dashed #fff7ed",
                      fontSize: "13px",
                    }}
                  >
                    <span style={{ color: "#0f172a", fontWeight: "700" }}>{item.label}</span>
                    <span
                      style={{
                        fontWeight: "900",
                        color: "#ea580c",
                        backgroundColor: "#fff7ed",
                        padding: "2px 8px",
                        borderRadius: "999px",
                        fontSize: "12px",
                      }}
                    >
                      {item.score}.0
                    </span>
                  </div>
                ))}
              </div>

              <div
                style={{
                  backgroundColor: "#ffffff",
                  borderRadius: "16px",
                  border: "1px solid #ddd6fe",
                  padding: "16px",
                }}
              >
                <div style={{ fontSize: "14px", fontWeight: "900", color: "#6d28d9", marginBottom: "10px" }}>
                  ⚖️ 正反手落差提醒
                </div>
                {reportData.biggestGaps.length === 0 ? (
                  <div style={{ fontSize: "12.5px", color: "#64748b", lineHeight: "1.5" }}>
                    目前正反手分數非常均衡（或尚未同時填寫成對項目），左右拍銜接表現穩定！
                  </div>
                ) : (
                  reportData.biggestGaps.map((g) => (
                    <div
                      key={g.key}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "6px 0",
                        borderBottom: "1px dashed #f5f3ff",
                        fontSize: "13px",
                      }}
                    >
                      <span style={{ color: "#0f172a", fontWeight: "700" }}>{g.label}</span>
                      <span style={{ fontSize: "12px", fontWeight: "800", color: "#5b21b6" }}>
                        正 {g.fhRaw} 分 vs 反 {g.bhRaw} 分（差 {g.absGap}）
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* 7 Category Bar Breakdown */}
            <div
              style={{
                backgroundColor: "#ffffff",
                borderRadius: "18px",
                border: "1px solid #e2e8f0",
                padding: "18px 20px",
              }}
            >
              <div style={{ fontSize: "15px", fontWeight: "900", color: "#0f172a", marginBottom: "14px" }}>
                📋 七大分類 DUPR 均分總覽
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {reportData.categoryStats.map((c) => (
                  <div key={c.id}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "13px",
                        fontWeight: "800",
                        marginBottom: "4px",
                      }}
                    >
                      <span style={{ color: "#1e293b" }}>
                        {c.icon} {c.name}
                      </span>
                      <span style={{ color: c.answered > 0 ? c.color : "#94a3b8" }}>
                        {c.answered > 0 ? `${c.avg.toFixed(2)} / 8.00` : "未評分"}
                      </span>
                    </div>
                    <div
                      style={{
                        width: "100%",
                        height: "9px",
                        backgroundColor: "#f1f5f9",
                        borderRadius: "999px",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          width: `${(c.avg / 8) * 100}%`,
                          height: "100%",
                          backgroundColor: c.color,
                          borderRadius: "999px",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Optional Expandable 40-item table */}
            <div
              style={{
                backgroundColor: "#ffffff",
                borderRadius: "18px",
                border: "1px solid #e2e8f0",
                padding: "16px 20px",
              }}
            >
              <button
                type="button"
                className="no-print"
                onClick={() => setShowAllBreakdown((p) => !p)}
                style={{
                  width: "100%",
                  border: "none",
                  background: "transparent",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  cursor: "pointer",
                  padding: 0,
                  fontSize: "14px",
                  fontWeight: "900",
                  color: "#0f172a",
                }}
              >
                <span>🔍 檢視全部 {totalItems} 項細項評分明細</span>
                <span style={{ color: "#2563eb", fontSize: "13px" }}>
                  {showAllBreakdown ? "收合 ▲" : "展開 ▼"}
                </span>
              </button>

              {showAllBreakdown && (
                <div style={{ marginTop: "14px", display: "flex", flexDirection: "column", gap: "12px" }}>
                  {CATEGORIES.map((cat) => (
                    <div key={cat.id}>
                      <div
                        style={{
                          fontSize: "13px",
                          fontWeight: "900",
                          color: cat.color,
                          marginBottom: "6px",
                        }}
                      >
                        {cat.icon} {cat.name}
                      </div>
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                          gap: "6px",
                        }}
                      >
                        {cat.items.map((it) => {
                          const v = scores[it.id];
                          return (
                            <div
                              key={it.id}
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                backgroundColor: "#f8fafc",
                                border: "1px solid #e2e8f0",
                                borderRadius: "10px",
                                padding: "6px 10px",
                                fontSize: "12.5px",
                              }}
                            >
                              <span style={{ color: "#334155", fontWeight: "700" }}>{it.label}</span>
                              <span
                                style={{
                                  fontWeight: "900",
                                  color: typeof v === "number" ? "#0f172a" : "#94a3b8",
                                }}
                              >
                                {typeof v === "number" ? `${v}.0` : "略過"}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer actions */}
            <div
              className="no-print"
              style={{
                display: "flex",
                justifyContent: "center",
                gap: "12px",
                flexWrap: "wrap",
                marginTop: "6px",
              }}
            >
              <Link
                href="/"
                style={{
                  textDecoration: "none",
                  backgroundColor: "#2563eb",
                  color: "#ffffff",
                  padding: "12px 24px",
                  borderRadius: "12px",
                  fontSize: "14px",
                  fontWeight: "800",
                }}
              >
                前往預約打球
              </Link>
              <button
                type="button"
                onClick={handleReset}
                style={{
                  border: "1px solid #cbd5e1",
                  backgroundColor: "#ffffff",
                  color: "#475569",
                  padding: "12px 20px",
                  borderRadius: "12px",
                  fontSize: "14px",
                  fontWeight: "800",
                  cursor: "pointer",
                }}
              >
                🔄 清空重新自評
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
