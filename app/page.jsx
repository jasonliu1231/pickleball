"use client";

export default function Page() {
  return (
    <>
      {/* App Download Recommendation Banner (Compact & Slim) */}
      <div className="app-download-home-banner" id="openAppDownloadBanner">
        <div className="app-banner-main">
          <span className="app-banner-icon">📱</span>
          <div className="app-banner-text">
            <div className="app-banner-title-line">
              <span className="app-banner-title">「匹克同樂會」App 上架</span>
              <span className="app-banner-badge-ios">🍎 iOS</span>
            </div>
          </div>
        </div>
        <div className="app-banner-btn">
          <span className="app-btn-text">下載</span>
          <span className="app-btn-arrow">›</span>
        </div>
      </div>

      {/* Quiz Entry Banner (Responsive Web Design) */}
      <a href="/quiz" className="quiz-home-banner" id="quizHomeBanner">
        <div className="quiz-banner-main">
          <span className="quiz-banner-icon">🏓</span>
          <div className="quiz-banner-text">
            <div className="quiz-banner-title-line">
              <span className="quiz-banner-title">程度自測 (30秒)</span>
              <span className="quiz-banner-badge">免登入</span>
            </div>
            <div className="quiz-banner-desc">不確定打哪種團？5 題快速評估適合自己的開團級別</div>
          </div>
        </div>
        <div className="quiz-banner-btn">
          <span className="quiz-btn-text">開始自測</span>
          <span className="quiz-btn-arrow">→</span>
        </div>
      </a>

      <div className="tab-shell">
        <div className="tab-panel active">
          <section id="booking" className="section">
            <div className="section-head">
              <div>
                <div className="section-kicker">BOOKING</div>
                <h2 className="section-title">線上預約</h2>
                <p className="section-sub">選擇日期後，就能看到當天可報名的團。</p>
              </div>
              <div className="booking-controls">
                <label className="city-filter-label" style={{ display: "none" }}>城市
                  <select id="cityFilter" className="city-filter-select" aria-label="篩選城市">
                    <option value="all">全部城市</option>
                  </select>
                </label>
                <button className="btn-secondary" id="refreshBtn">重新整理</button>
                <button className="btn-pickup-trigger" id="openCreatePickupBtn">
                  <span>➕</span> 自揪
                </button>
              </div>
            </div>
            <div className="booking-card">
              <div className="layout">
                <div className="calendar-card">
                  <div className="calendar-head">
                    <button className="icon-btn" id="prevMonth" aria-label="上一個月">‹</button>
                    <div className="month-title" id="monthTitle">--</div>
                    <button className="icon-btn" id="nextMonth" aria-label="下一個月">›</button>
                  </div>
                  <div className="week-row" id="weekRow"></div>
                  <div className="days-grid" id="daysGrid"></div>
                  <div className="hint" id="calendarHint"><span className="hint-box"></span><span>可報名場次</span><span className="dot" style={{ marginLeft: "10px" }}></span><span>已預約場次</span></div>
                </div>

                <div className="list-card">
                  <div className="list-head">
                    <div>
                      <h2 className="section-title" style={{ fontSize: "24px" }}>當天可報名</h2>
                      <p className="muted"><span id="selectedDateText" className="selected-date">--</span></p>
                    </div>
                  </div>
                  <div className="cards" id="meetupList"></div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Modals */}
      <div className="modal" id="signupModal">
        <div className="modal-card">
          <div className="modal-head">
            <div style={{ flex: 1, minWidth: 0 }}>
              <h2 className="section-title" id="modalTitle" style={{ fontSize: "24px" }}>我要報名</h2>
              <p className="muted" id="modalSubtitle">--</p>
              <div id="modalInfoBadges" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "8px", marginTop: "10px" }}>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px", maxWidth: "100%" }}>
                  <span id="modalFeeBadge" style={{ display: "inline-flex", alignItems: "center", gap: "4px", background: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0", padding: "4px 10px", borderRadius: "8px", fontSize: "12.5px", fontWeight: "800", lineHeight: "1.4" }}>
                    💰 <span id="modalFeeText">--</span>
                  </span>
                  <span id="modalMemberFeeBadge" style={{ display: "none", alignItems: "center", gap: "4px", background: "#fffbeb", color: "#b45309", border: "1px solid #fde68a", padding: "4px 10px", borderRadius: "8px", fontSize: "12.5px", fontWeight: "800", lineHeight: "1.4" }}>
                    👑 <span id="modalMemberFeeText">--</span>
                  </span>
                </div>
                <div id="modalContactButtonsRow" style={{ display: "none", flexWrap: "wrap", alignItems: "center", gap: "6px", maxWidth: "100%", padding: "4px 10px", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "8px", minHeight: "32px", boxSizing: "border-box" }}>
                  <strong style={{ color: "#64748b", fontSize: "11px", marginRight: "4px", whiteSpace: "nowrap" }}>快速前往</strong>
                  <button type="button" id="modalLineContactBtn" style={{ display: "none", alignItems: "center", justifyContent: "center", gap: "3px", background: "#f0fdf4", color: "#15803d", border: "1px solid #16a34a", padding: "0 9px", height: "24px", boxSizing: "border-box", borderRadius: "12px", fontSize: "11px", fontWeight: "800", lineHeight: "1", cursor: "pointer", boxShadow: "0 1px 2px rgba(22,163,74,0.15)", whiteSpace: "nowrap", flexShrink: 0 }} title="一鍵加團主好友">
                    💬 加 LINE ↗
                  </button>
                  <button type="button" id="modalGroupLinkBtn" style={{ display: "none", alignItems: "center", justifyContent: "center", gap: "3px", background: "#ecfdf5", color: "#047857", border: "1px solid #059669", padding: "0 9px", height: "24px", boxSizing: "border-box", borderRadius: "12px", fontSize: "11px", fontWeight: "800", lineHeight: "1", cursor: "pointer", boxShadow: "0 1px 2px rgba(5,150,105,0.15)", whiteSpace: "nowrap", flexShrink: 0 }} title="加入 LINE 活動群組">
                    👥 加入群組 ↗
                  </button>
                  <button type="button" id="modalDoorLinkBtn" style={{ display: "none", alignItems: "center", justifyContent: "center", gap: "3px", background: "#eff6ff", color: "#1d4ed8", border: "1px solid #2563eb", padding: "0 9px", height: "24px", boxSizing: "border-box", borderRadius: "12px", fontSize: "11px", fontWeight: "800", lineHeight: "1", cursor: "pointer", boxShadow: "0 1px 2px rgba(37,99,235,0.15)", whiteSpace: "nowrap", flexShrink: 0 }} title="開啟球場開門網址">
                    🚪 點此開門 ↗
                  </button>
                </div>
                <span id="modalAddressBadge" style={{ display: "inline-flex", alignItems: "center", gap: "4px", background: "#f1f5f9", color: "#334155", border: "1px solid #e2e8f0", padding: "4px 10px", borderRadius: "8px", fontSize: "13px", fontWeight: "700" }}>
                  📍 <span id="modalAddressText">--</span>
                </span>
                <span id="modalAutoCancelBadge" style={{ display: "none", alignItems: "center", gap: "4px", background: "#fff7ed", color: "#c2410c", border: "1px solid #fed7aa", padding: "4px 10px", borderRadius: "8px", fontSize: "12.5px", fontWeight: "800", lineHeight: "1.4" }}></span>
              </div>
              <div id="modalRosterContainer" style={{ marginTop: "8px" }}>
                <button
                  type="button"
                  id="modalRosterToggleBtn"
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    background: "#f8fafc",
                    color: "#1e40af",
                    border: "1px solid #cbd5e1",
                    padding: "7px 12px",
                    borderRadius: "8px",
                    fontSize: "13px",
                    fontWeight: "800",
                    cursor: "pointer",
                    textAlign: "left"
                  }}
                >
                  <span id="modalRosterSummaryText">📋 目前 -- 人・點擊查看名單</span>
                  <span id="modalRosterArrow" style={{ fontSize: "12px", color: "#64748b" }}>▾</span>
                </button>
                <div
                  id="modalRosterListWrap"
                  style={{
                    display: "none",
                    marginTop: "6px",
                    maxHeight: "200px",
                    overflowY: "auto",
                    background: "#ffffff",
                    border: "1px solid #e2e8f0",
                    borderRadius: "8px",
                    padding: "10px 12px"
                  }}
                ></div>
              </div>
              <div id="modalSessionNoteBox" style={{ display: "none", background: "#eff6ff", border: "1px solid #bfdbfe", borderLeft: "4px solid #2563eb", padding: "10px 12px", borderRadius: "8px", color: "#1e40af", fontSize: "13px", fontWeight: "700", marginTop: "10px", lineHeight: "1.6", whiteSpace: "pre-line" }}>
                <strong style={{ color: "#1e3a8a", display: "block", marginBottom: "3px" }}>📢 當日公告：</strong>
                <span id="modalSessionNoteText"></span>
              </div>
              <div id="modalNotesBox" style={{ display: "none", background: "#f8fafc", border: "1px solid #e2e8f0", borderLeft: "4px solid var(--accent, #10b981)", padding: "8px 12px", borderRadius: "8px", color: "#334155", fontSize: "13px", fontWeight: "600", marginTop: "8px", lineHeight: "1.4" }}>
                <div id="modalNotesText" style={{ whiteSpace: "pre-line", lineHeight: "1.4" }}></div>
                <div id="modalNotesToggleHint" style={{ display: "none", fontSize: "11.5px", color: "var(--primary, #2563eb)", fontWeight: "700", marginTop: "2px" }}>展開完整說明 ▼</div>
              </div>
              <div id="ratingLimitWarning" style={{ display: "none", background: "#FEF3C7", border: "1px solid #D97706", padding: "10px 12px", borderRadius: "10px", color: "#B45309", fontSize: "13px", fontWeight: "700", marginTop: "10px", lineHeight: "1.4" }}></div>
            </div>
            <button className="close-btn" id="closeModal">×</button>
          </div>
          <form className="form" id="signupForm">
            <label>暱稱
              <input id="nickname" placeholder="例如：小明" autoComplete="name" />
            </label>
            <label>手機
              <input id="phone" placeholder="0912345678" inputMode="numeric" autoComplete="tel" />
              <span className="muted" style={{ fontSize: "13px" }}>電話僅作為取消預約或會員請假識別使用，不作其他用途。</span>
            </label>
            <label>
              <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>你的程度</span>
                <a
                  href="/quiz"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    fontSize: "12px",
                    color: "#2563eb",
                    backgroundColor: "#eff6ff",
                    border: "1px solid #bfdbfe",
                    padding: "2px 8px",
                    borderRadius: "6px",
                    textDecoration: "none",
                    fontWeight: "700",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "3px"
                  }}
                >
                  ❓ 不確定程度？30秒自測
                </a>
              </span>
              <select id="skillLevel" defaultValue="beginner">
                <option value="first_time">需教學 (2.0 以下)</option>
                <option value="beginner">初階 (2.0 - 2.5)</option>
                <option value="normal">中階 (2.5 - 2.75)</option>
                <option value="intermediate">中階+ (2.75 - 3.0)</option>
                <option value="advanced">進階 (3.0 - 3.5)</option>
                <option value="pro">競技 (3.5 以上)</option>
              </select>
              <span className="muted" style={{ fontSize: "13px" }}>讓發起人更好安排分組與實力平衡。</span>
            </label>
            <label style={{ display: "none" }}>預約人數
              <select id="peopleCount" defaultValue="1">
                <option value="1">1 人</option>
              </select>
            </label>
            <label style={{ display: "none" }}>
              <input type="checkbox" id="isTentative" style={{ width: "18px", height: "18px", margin: 0, cursor: "pointer" }} />
              <span style={{ fontSize: "13.5px", fontWeight: "700", color: "var(--text)" }}>排彈性候補 (直接排備取，不佔正取名額)</span>
            </label>
            <div id="signupPasswordRow" style={{ display: "none", background: "#fef3c7", border: "1px solid #fde68a", borderRadius: "10px", padding: "12px", margin: "10px 0" }}>
              <label style={{ margin: 0, color: "#92400e", fontWeight: "800", fontSize: "13.5px" }}>
                🔒 報名通關密碼 (本場次為私人密碼團)
                <input id="signupPassword" placeholder="請輸入發起人提供的通關密碼" style={{ marginTop: "6px", borderColor: "#f59e0b", background: "#ffffff" }} />
              </label>
            </div>
            <label>備註，可不填
              <textarea id="note" placeholder="有想先告知的事可以寫在這裡"></textarea>
            </label>
            <button className="btn-primary" id="submitBtn" type="submit">確認報名</button>
          </form>
          <div className="message" id="formMessage"></div>
        </div>
      </div>

      <div className="modal" id="cancelModal">
        <div className="modal-card">
          <div className="modal-head">
            <div>
              <h2 className="section-title" style={{ fontSize: "24px" }}>取消預約</h2>
              <p className="muted" id="cancelSubtitle">輸入報名或會員手機即可查詢、取消預約或自主請假。</p>
            </div>
            <button className="close-btn" id="closeCancelModal">×</button>
          </div>
          <form className="form" id="cancelForm">
            <label>報名或會員手機
              <input id="cancelPhone" placeholder="0912345678" inputMode="numeric" autoComplete="tel" />
              <button className="btn-primary" id="queryCancelBtn" type="button" style={{ marginTop: "8px" }}>查詢紀錄</button>
            </label>
            <div id="cancelFormSecondStep" style={{ display: "none", marginTop: "16px" }}>
              <p id="queryResultText" style={{ fontWeight: "bold", color: "#0d9488", marginBottom: "12px", fontSize: "15px" }}></p>
              <div style={{ display: "flex", gap: "10px", marginTop: "12px" }}>
                <button className="btn-danger" id="cancelSubmitBtn" type="submit" style={{ flex: 1, margin: 0 }}>取消預約</button>
                <button className="btn-primary" id="guestPromoteBtn" type="button" style={{ flex: 1, margin: 0, display: "none", backgroundColor: "var(--accent)", borderColor: "var(--accent)" }}>確認出席轉正</button>
              </div>
            </div>
          </form>
          <div className="message" id="cancelMessage"></div>
        </div>
      </div>

      {/* Create Member Pickup Modal */}
      <div className="modal" id="createPickupModal">
        <div className="modal-card">
          <div className="modal-head">
            <div>
              <h2 className="section-title" style={{ fontSize: "24px" }}>發起單日自揪</h2>
              <p className="muted">自發臨時揪團，發起後系統會自動將您加入正取第 1 位！</p>
            </div>
            <button className="close-btn" id="closeCreatePickupModal">×</button>
          </div>
          <form className="form" id="createPickupForm">
            <label>活動主題
              <input id="pickupName" placeholder="例如：週六下午暢打、新手交流" required />
            </label>
            <label>活動日期
              <input id="pickupDate" type="date" required />
            </label>
            <label>開始時間
              <input id="pickupStartTime" type="time" defaultValue="14:00" required />
            </label>
            <label>結束時間
              <input id="pickupEndTime" type="time" defaultValue="16:00" required />
            </label>
            <label>活動縣市
              <select id="pickupCity" required></select>
            </label>
            <label>球場地點
              <input id="pickupAddress" placeholder="例如：南屯匹克球場 2 號場" required />
            </label>
            <label>詳細地址（選填，供導航）
              <input id="pickupStreetAddress" placeholder="例如：文心南七路 (填寫後可直接在地圖導航)" />
            </label>
            <label>人數上限
              <input id="pickupCapacity" type="number" min="2" max="32" defaultValue="4" required />
            </label>
            <label>每人費用
              <input id="pickupFee" placeholder="例如：200、或留空" defaultValue="" />
            </label>
            <p className="muted" style={{ fontSize: "12px", margin: "-6px 0 10px 2px", color: "#64748b", lineHeight: "18px" }}>
              💡 <strong>費用說明：</strong>填 <strong>0</strong> 代表免費；<strong>留空</strong>代表均分；填<strong>數字</strong>代表每人固定費用。
            </p>
            <div>
              <span style={{ display: "block", fontSize: "13.5px", fontWeight: "800", color: "var(--text)", marginBottom: "6px" }}>收款方式（可複選）</span>
              <div id="pickupPaymentMethodsGroup" style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "6px" }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", flexDirection: "row", margin: 0, padding: "6px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", cursor: "pointer", fontSize: "13px", fontWeight: "700" }}>
                  <input type="checkbox" name="pickupPaymentMethod" value="現金" defaultChecked style={{ width: "16px", height: "16px", margin: 0, cursor: "pointer" }} />
                  <span>現金</span>
                </label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", flexDirection: "row", margin: 0, padding: "6px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", cursor: "pointer", fontSize: "13px", fontWeight: "700" }}>
                  <input type="checkbox" name="pickupPaymentMethod" value="LINE Pay" style={{ width: "16px", height: "16px", margin: 0, cursor: "pointer" }} />
                  <span>LINE Pay</span>
                </label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", flexDirection: "row", margin: 0, padding: "6px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", cursor: "pointer", fontSize: "13px", fontWeight: "700" }}>
                  <input type="checkbox" name="pickupPaymentMethod" value="銀行轉帳" style={{ width: "16px", height: "16px", margin: 0, cursor: "pointer" }} />
                  <span>銀行轉帳</span>
                </label>
              </div>
            </div>
            <label>備註說明（選填）
              <textarea id="pickupNotes" placeholder="例如：自備球拍，使用 Dura 40 競賽球，歡迎友善切磋交流。"></textarea>
            </label>
            <label>團主 LINE ID（選填）
              <input id="pickupLineId" placeholder="例如：jason123 (球友點擊可一鍵加好友)" />
            </label>
            <label>LINE 群組連結（選填）
              <input id="pickupGroupUrl" placeholder="例如：https://line.me/ti/g2/... (LINE 群組或社群邀請連結)" />
            </label>
            <label>球場開門連結（選填）
              <input id="pickupDoorUrl" placeholder="例如：https://... (球館門禁、智慧鎖或開門網址)" />
            </label>
            <p className="muted" style={{ fontSize: "12px", margin: "-6px 0 10px 2px", color: "#64748b", lineHeight: "18px" }}>
              💡 以上資訊皆為非必填，填寫後卡片會自動產生對應的專屬按鈕供球友使用。
            </p>
            <div style={{ background: "#fffbeb", border: "1.5px dashed #fcd34d", borderRadius: "12px", padding: "14px", marginTop: "8px" }}>
              <label style={{ display: "flex", alignItems: "center", gap: "8px", flexDirection: "row", cursor: "pointer", margin: 0, userSelect: "none" }}>
                <input type="checkbox" id="pickupHasAutoCancel" style={{ width: "18px", height: "18px", margin: 0, cursor: "pointer" }} />
                <span style={{ fontSize: "14px", fontWeight: "800", color: "#92400e" }}>⏳ 設定成團人數與截止倒數（選填）</span>
              </label>
              <div id="pickupAutoCancelWrap" style={{ display: "none", marginTop: "10px" }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  <label style={{ margin: 0, fontSize: "13px" }}>開打前幾小時截止
                    <input id="pickupAutoCancelHours" type="number" step="0.5" min="0.5" max="72" placeholder="例如：2 或 0.5" style={{ marginTop: "4px" }} />
                  </label>
                  <label style={{ margin: 0, fontSize: "13px" }}>滿幾人成團（含本人）
                    <input id="pickupAutoCancelMin" type="number" step="1" min="2" max="32" placeholder="例如：4" style={{ marginTop: "4px" }} />
                  </label>
                </div>
                <p className="muted" style={{ fontSize: "12px", margin: "6px 0 0 0", color: "#92400e", lineHeight: "18px" }}>
                  💡 截止時間一到自動鎖定報名與線上取消；若正取人數未達標，系統將改為「未成團（截止報名）」並推播通知球友。
                </p>
              </div>
            </div>
            <div style={{ background: "#f8fafc", border: "1.5px dashed #cbd5e1", borderRadius: "12px", padding: "14px", marginTop: "8px" }}>
              <label style={{ display: "flex", alignItems: "center", gap: "8px", flexDirection: "row", cursor: "pointer", margin: 0, userSelect: "none" }}>
                <input type="checkbox" id="pickupIsPrivate" style={{ width: "18px", height: "18px", margin: 0, cursor: "pointer" }} />
                <span style={{ fontSize: "14px", fontWeight: "800", color: "#0f172a" }}>🔒 設為私人密碼團（先讓朋友報名）</span>
              </label>
              <div id="pickupPasswordWrap" style={{ display: "none", marginTop: "10px" }}>
                <label style={{ margin: 0, fontSize: "13px" }}>設定通關密碼 (例如：1234 或通關暗號)
                  <input id="pickupJoinPassword" placeholder="輸入通關密碼，朋友憑此密碼報名" style={{ marginTop: "4px" }} />
                </label>
                <p className="muted" style={{ fontSize: "12px", margin: "4px 0 0 0", color: "#64748b" }}>
                  💡 好友報名確認後，發起人可隨時在「預約管理」將密碼清空，直接轉為公開團開放大眾！
                </p>
              </div>
            </div>
            <button className="btn-primary" id="submitPickupBtn" type="submit" style={{ height: "46px", fontSize: "15px", marginTop: "12px" }}>
              確認發起揪團
            </button>
          </form>
          <div className="message" id="pickupFormMessage"></div>
        </div>
      </div>
    </>
  );
}
