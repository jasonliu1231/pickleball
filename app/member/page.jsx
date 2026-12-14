"use client";

export default function MemberPage() {
  return (
    <div className="tab-shell">
      <div className="tab-panel active">
        <section className="section">
          <div className="section-head">
            <div>
              <div className="section-kicker">MEMBER CENTER</div>
              <h2 className="section-title">個人中心</h2>
              <p className="section-sub" id="memberCenterSub">註冊或登入會員，享有 1 鍵快速預約、跨場儲值餘額與交易紀錄查詢。</p>
            </div>
          </div>
          
          {/* 🎾 會員登入等待畫面 (Login Waiting Screen) */}
          <div id="memberLoading" className="login-waiting-card">
            <div className="login-waiting-glow"></div>
            <div className="login-waiting-logo-wrapper">
              <img src="/logo.png" alt="匹克球同樂會 Logo" className="login-waiting-logo" width="72" height="72" />
              <div className="login-waiting-ring"></div>
            </div>
            
            <div className="login-waiting-badge">
              <span className="line-icon-badge">LINE</span>
              <span>會員安全連線</span>
            </div>

            <h3 id="memberLoadingTitle" className="login-waiting-title">登入驗證中，請稍候...</h3>
            
            <p id="memberLoadingSubtitle" className="login-waiting-desc">
              正在確認會員身分與同步個人資料
            </p>

            <div className="login-waiting-progress-track">
              <div className="login-waiting-progress-bar"></div>
            </div>

            <div className="login-waiting-tips">
              <span className="login-waiting-tip-icon">🔒</span>
              <span id="memberLoadingTip">LINE 官方授權連線 ｜ 資料安全加密傳輸</span>
            </div>
          </div>

          {/* Auth Form (Hidden if logged in) - 純 LINE 一鍵登入與註冊 */}
          <div id="authContainer" className="booking-card" style={{ maxWidth: "480px", margin: "0 auto", padding: "36px 24px", display: "none", textAlign: "center" }}>
            <div style={{ display: "flex", justifyContent: "center", marginBottom: "16px" }}>
              <img src="/logo.png" alt="Pickleball App Icon" width="80" height="80" style={{ borderRadius: "22px", boxShadow: "0 10px 25px rgba(37, 99, 235, 0.22)" }} />
            </div>
            <h3 style={{ fontSize: "22px", fontWeight: "900", color: "var(--primary)", marginBottom: "8px" }}>
              會員 LINE 一鍵登入 / 註冊
            </h3>
            <p style={{ fontSize: "14px", color: "var(--sub)", lineHeight: "1.6", marginBottom: "24px" }}>
              無須記憶密碼！使用 LINE 一鍵快速綁定，享有個人 1 鍵快速報名、儲值扣點與出席紀錄查詢。
            </p>

            <button className="btn-secondary" id="lineLoginBtn" type="button" style={{ width: "100%", background: "#06C755", color: "#fff", borderColor: "#06C755", display: "flex", alignItems: "center", justifyContent: "center", gap: "10px", padding: "16px", borderRadius: "16px", fontSize: "17px", fontWeight: "900", cursor: "pointer", boxShadow: "0 4px 14px rgba(6,199,85,0.25)" }}>
              <span style={{ fontWeight: "900", fontSize: "20px" }}>LINE</span> LINE 一鍵登入 / 註冊 (免費)
            </button>

            <div style={{ marginTop: "24px", padding: "14px 16px", background: "#eff6ff", borderRadius: "14px", border: "1px solid #bfdbfe", fontSize: "13px", color: "var(--sub)", textAlign: "left", lineHeight: "1.6" }}>
              💡 <strong>散客溫馨提醒：</strong>如您只是臨時打球，<strong>無須註冊會員</strong>！直接前往「<a href="/" style={{ color: "var(--primary)", fontWeight: "800", textDecoration: "underline" }}>線上預約</a>」選擇場次並填寫姓名電話即可快速報名。
            </div>

            <div id="authMessage" className="message" style={{ marginTop: "12px" }}></div>
          </div>
          
          {/* Member Dashboard (Hidden if logged out) */}
          <div id="memberDashboard" style={{ display: "none", flexDirection: "column", gap: "20px" }}>
            {/* Profile Summary Card */}
            <div className="member-profile-card" style={{ background: "linear-gradient(135deg, #0f172a 0%, #1e3a8a 50%, #2563eb 100%)", color: "#ffffff", flexDirection: "column", alignItems: "stretch" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", gap: "16px", flexWrap: "wrap" }}>
                <div className="profile-main-info" style={{ flex: 1, minWidth: "240px" }}>
                  <div className="profile-text-group" style={{ alignItems: "flex-start" }}>
                    <h3 className="profile-welcome" style={{ color: "#ffffff", display: "flex", alignItems: "center", gap: "6px" }}>
                      👋 哈囉，<span id="dashboardNickname">球友</span>
                    </h3>
                    <div className="profile-badges-row">
                      <span className="info-pill info-pill-id" style={{ color: "rgba(255, 255, 255, 0.95)", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                        🆔 ID: <span id="dashboardMemberId" style={{ maxWidth: "120px", display: "inline-block", verticalAlign: "middle", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>--</span>
                        <button id="copyIdBtn" type="button" className="copy-btn-sleek">複製 ID</button>
                      </span>
                    </div>
                  </div>
                </div>

                {/* QR Code Section */}
                <div id="memberQrContainer" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", background: "rgba(255, 255, 255, 0.08)", padding: "12px 18px", borderRadius: "18px", border: "1px solid rgba(255,255,255,0.15)" }}>
                  <img id="memberQrImg" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" alt="會員 QR Code" style={{ width: "130px", height: "130px", borderRadius: "10px", backgroundColor: "#ffffff", padding: "6px" }} />
                  <span style={{ fontSize: "11.5px", fontWeight: "800", opacity: 0.9, letterSpacing: "0.5px" }}>出示給教練/團主掃描綁定</span>
                </div>
              </div>

              {/* Bottom Actions Row: Delete Account & Logout */}
              <div className="member-card-footer-actions">
                <button className="delete-account-btn-sleek" id="deleteAccountBtn" type="button">
                  註銷帳號
                </button>
                <button className="logout-btn-sleek" id="logoutBtn" type="button">
                  登出帳號
                </button>
              </div>
            </div>
            
            {/* Warning Banners */}
            <div id="phoneWarningBanner" style={{ display: "none", background: "#FFFBEB", border: "1px solid #FDE68A", borderRadius: "16px", padding: "14px", color: "#B45309", fontWeight: "bold", flexDirection: "row", alignItems: "center", gap: "8px" }}>
              <span style={{ fontSize: "18px" }}>📱</span>
              <span style={{ fontSize: "13.5px", flex: 1 }}>您尚未設定手機號碼！請在下方「編輯個人資料」填寫並儲存手機，以便接收 LINE 遞補通知與自動連通歷史報名紀錄。</span>
            </div>

            <div id="balanceWarningBanner" style={{ display: "none", background: "#FFF1F2", border: "1px solid #FECACA", borderRadius: "16px", padding: "14px", color: "#991B1B", fontWeight: "bold", flexDirection: "row", alignItems: "center", gap: "8px" }}>
              <span style={{ fontSize: "18px" }}>⚠️</span>
              <span style={{ fontSize: "13.5px", flex: 1 }}>您的餘額不足以支付下週的出席費用，請聯絡團長進行儲值，以免影響自動卡位權益。</span>
            </div>

            {/* Update Profile Form */}
            <div className="edit-profile-section">
              <h4 style={{ fontSize: "16px", fontWeight: "900", marginBottom: "16px" }}>✏️ 編輯個人資料</h4>
              <form id="updateProfileForm" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <div className="modern-form-row">
                  <div className="modern-input-group">
                    <label htmlFor="profileLineName">LINE 設定名稱 <span style={{ fontSize: "11px", color: "#64748b", fontWeight: "normal" }}>🔒 登入時自動覆蓋，不給修改</span></label>
                    <input id="profileLineName" className="modern-text-input" disabled readOnly style={{ background: "#f1f5f9", color: "#64748b", cursor: "not-allowed", opacity: 0.9 }} placeholder="尚未綁定 LINE" />
                  </div>
                  <div className="modern-input-group">
                    <label htmlFor="profileDisplayName">自訂名稱 <span style={{ fontSize: "11px", color: "#64748b", fontWeight: "normal" }}>（留空時預設顯示 LINE 名稱）</span></label>
                    <input id="profileDisplayName" className="modern-text-input" placeholder="例如：莎拉、Mars（留空則顯示 LINE 名稱）" />
                    <input type="hidden" id="profileNickname" />
                  </div>
                  <div className="modern-input-group">
                    <label htmlFor="profilePhone">手機號碼 <span style={{ fontSize: "11px", color: "#64748b", fontWeight: "normal" }}>（供教練與團主辨識）</span></label>
                    <input id="profilePhone" className="modern-text-input" placeholder="0912345678" inputMode="numeric" />
                  </div>
                  <div className="modern-input-group" style={{ gridColumn: "1 / -1" }}>
                    <label style={{ margin: "0 0 6px 0", display: "block" }}>預設程度等級</label>
                    <input type="hidden" id="profileSkillLevel" defaultValue="beginner" />
                    <div className="skill-chips-row" id="skillChipsRow">
                      <button type="button" className="skill-chip-btn" data-value="first_time">需教學 (&lt;2.0)</button>
                      <button type="button" className="skill-chip-btn active" data-value="beginner">初階 (2.0-2.5)</button>
                      <button type="button" className="skill-chip-btn" data-value="normal">中階 (2.5-2.75)</button>
                      <button type="button" className="skill-chip-btn" data-value="intermediate">中階+ (2.75-3.0)</button>
                      <button type="button" className="skill-chip-btn" data-value="advanced">進階 (3.0-3.5)</button>
                      <button type="button" className="skill-chip-btn" data-value="pro">競技 (3.5+)</button>
                    </div>
                  </div>
                </div>
                <button className="btn-primary save-profile-btn" type="submit">儲存基本資料</button>
              </form>
              <div id="profileMessage" className="message" style={{ marginTop: "8px" }}></div>

              {/* Independent DUPR Binding Section (decoupled from basic profile save) */}
              <div style={{ marginTop: "20px", paddingTop: "18px", borderTop: "1px dashed #e2e8f0" }}>
                <div className="modern-input-group" style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "12px" }}>
                  <label htmlFor="profileDuprId" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "4px", marginBottom: "8px" }}>
                    <span>🏆 DUPR 官方積分綁定 <span style={{ fontSize: "11px", color: "#64748b", fontWeight: "normal" }}>（獨立設定：輸入 6 碼 ID 點擊綁定自動查分，不影響上方基本資料儲存）</span></span>
                  </label>
                  <input type="hidden" id="profileDuprRating" />
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                    <input
                      id="profileDuprId"
                      className="modern-text-input"
                      style={{ flex: "1", minWidth: "160px", background: "#ffffff", textTransform: "uppercase", letterSpacing: "0.5px", fontWeight: "800" }}
                      placeholder="輸入 6 碼 DUPR ID (例如 WMLGQQ)"
                      maxLength={12}
                    />
                    <button
                      type="button"
                      id="syncDuprBtn"
                      className="btn-secondary"
                      style={{ height: "40px", padding: "0 14px", fontSize: "12.5px", fontWeight: "800", whiteSpace: "nowrap", background: "#eff6ff", color: "#1d4ed8", border: "1px solid #bfdbfe" }}
                    >
                      🔗 綁定 / 同步
                    </button>
                    <button
                      type="button"
                      id="unbindDuprBtn"
                      className="btn-secondary"
                      style={{ display: "none", height: "40px", padding: "0 12px", fontSize: "12px", fontWeight: "700", whiteSpace: "nowrap", background: "#fff1f2", color: "#e11d48", border: "1px solid #fecdd3" }}
                    >
                      解除
                    </button>
                  </div>
                  <div
                    id="profileDuprStatusBadge"
                    style={{ marginTop: "8px", fontSize: "12px", fontWeight: "700", color: "#64748b", background: "#f1f5f9", padding: "6px 10px", borderRadius: "8px" }}
                  >
                    尚未綁定 DUPR ID（報名名單將顯示上方的預設程度等級）
                  </div>
                  <div id="duprMessage" className="message" style={{ marginTop: "8px" }}></div>
                </div>
              </div>
            </div>

            {/* 4 Feature Tabs (Matching Mobile App Logic) */}
            <div className="member-tabs-nav" id="memberTabsNav">
              <button type="button" className="member-tab-btn active" data-tab="clubs" id="tabBtnClubs">
                <span className="tab-icon">🏢</span>
                <span className="tab-label">我的俱樂部</span>
                <span className="member-tab-badge" id="badgeClubsCount" style={{ display: "none" }}>0</span>
              </button>
              <button type="button" className="member-tab-btn" data-tab="bookings" id="tabBtnBookings">
                <span className="tab-icon">📅</span>
                <span className="tab-label">近期預約</span>
                <span className="member-tab-badge" id="badgeBookingsCount" style={{ display: "none" }}>0</span>
              </button>
              <button type="button" className="member-tab-btn" data-tab="pickups" id="tabBtnPickups">
                <span className="tab-icon">🏓</span>
                <span className="tab-label">我的自揪團</span>
                <span className="member-tab-badge" id="badgePickupsCount" style={{ display: "none" }}>0</span>
              </button>
              <button type="button" className="member-tab-btn" data-tab="stats" id="tabBtnStats" style={{ display: "none" }}>
                <span className="tab-icon">⚔️</span>
                <span className="tab-label">戰績與積分</span>
              </button>
            </div>

            {/* Tab 1: 我的俱樂部 */}
            <div className="member-tab-panel active" id="tabPanelClubs">
              <div className="dashboard-panel-card" style={{ width: "100%" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
                  <h4 className="panel-header-title" style={{ margin: 0 }}>🏢 我的俱樂部</h4>
                </div>
                <div id="balancesList" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  <p style={{ color: "var(--muted)", fontSize: "13px", fontStyle: "italic" }}>載入俱樂部資料中...</p>
                </div>
              </div>
            </div>

            {/* Tab 2: 近期預約 */}
            <div className="member-tab-panel" id="tabPanelBookings" style={{ display: "none" }}>
              <div className="dashboard-panel-card" style={{ width: "100%" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
                  <h4 className="panel-header-title" style={{ margin: 0 }}>📅 近期預約與出席狀態</h4>
                </div>
                <div id="userBookingsList" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  <p style={{ color: "var(--muted)", fontSize: "13px", fontStyle: "italic" }}>載入預約紀錄中...</p>
                </div>
              </div>
            </div>

            {/* Tab 3: 我的自揪團 */}
            <div className="member-tab-panel" id="tabPanelPickups" style={{ display: "none" }}>
              <div className="dashboard-panel-card" style={{ width: "100%" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "10px" }}>
                  <h4 className="panel-header-title" style={{ margin: 0 }}>🏓 我發起的自揪團</h4>
                  <button type="button" id="memberCenterCreatePickupBtn" className="btn-secondary" style={{ fontSize: "13px", padding: "6px 14px", borderRadius: "10px", fontWeight: "800", background: "#eff6ff", border: "1px solid #bfdbfe", color: "#1d4ed8", display: "inline-flex", alignItems: "center", gap: "4px", cursor: "pointer" }}>
                    ➕ 發起新揪團
                  </button>
                </div>
                <div id="myPickupsList" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  <p style={{ color: "var(--muted)", fontSize: "13px", fontStyle: "italic" }}>載入自揪活動中...</p>
                </div>
              </div>
            </div>

            {/* Tab 4: 戰績與積分 */}
            <div className="member-tab-panel" id="tabPanelStats" style={{ display: "none" }}>
              <div className="dashboard-panel-card" style={{ width: "100%", marginBottom: "20px" }}>
                <h4 className="panel-header-title">📈 我的戰力積分走勢</h4>
                <div className="profile-tip-banner" id="ratingInfoBanner" style={{ display: "flex", background: "rgba(245, 158, 11, 0.05)", border: "1px solid rgba(245, 158, 11, 0.18)", color: "#9A3412", marginBottom: "16px" }}>
                  <span style={{ fontSize: "16px" }}>🏆</span>
                  <span><strong>戰力評級提示</strong>：戰力分數以 1000 為起步（等同 DUPR 2.0），會依對戰成績與分差自動結算。本轉換分數僅供俱樂部內部對戰分場參考，非 DUPR 官方正式認證。</span>
                </div>
                <div id="eloChartContainer" style={{ minHeight: "220px", display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", background: "#f8fafc", borderRadius: "16px", padding: "16px", border: "1px solid #e2e8f0", position: "relative" }}>
                  <p style={{ color: "var(--muted)", fontStyle: "italic", fontSize: "13.5px" }}>載入對戰數據中...</p>
                </div>
              </div>

              <div className="dashboard-panel-card" style={{ width: "100%" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "8px" }}>
                  <h4 className="panel-header-title" style={{ margin: 0 }}>⚔️ 近期對戰戰績紀錄</h4>
                  <span id="matchStatsSummary" style={{ fontSize: "13px", fontWeight: "800", color: "#1d4ed8", background: "#eff6ff", border: "1px solid #bfdbfe", padding: "3px 12px", borderRadius: "100px" }}>0 場 ｜ 0勝 0敗 (勝率 0%)</span>
                </div>
                <div id="matchHistoryList" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  <p style={{ color: "var(--muted)", fontSize: "13px", fontStyle: "italic" }}>目前尚無任何積分對戰紀錄</p>
                </div>
              </div>
            </div>

            <div className="profile-tip-banner" style={{ marginTop: "10px" }}>
              <span style={{ fontSize: "16px" }}>💡</span>
              <span><strong>系統關聯提示</strong>：將您的「系統 ID」提供給球館或團主，即可在後台進行儲值與卡位扣點！若需要接收即時通知與遞補提醒，請 <a href="https://line.me/R/ti/p/%40657kasvh" target="_blank" rel="noopener noreferrer" style={{ color: "#06C755", fontWeight: "900", textDecoration: "underline" }}>點此加入 LINE 官方好友</a>。</span>
            </div>
          </div>

          <div className="modal" id="transactionModal">
            <div className="modal-card" style={{ maxWidth: "520px" }}>
              <div className="modal-head">
                <div>
                  <h2 className="section-title" id="transactionModalTitle" style={{ fontSize: "20px" }}>交易明細紀錄</h2>
                  <p className="muted" style={{ fontSize: "13px" }}>查看您在此俱樂部的儲值、簽到扣款與退款明細。</p>
                </div>
                <button className="close-btn" id="closeTransactionModal">×</button>
              </div>
              <div style={{ maxHeight: "380px", overflowY: "auto", marginTop: "12px" }} id="transactionListContainer">
                <p style={{ color: "var(--muted)", textAlign: "center", padding: "20px" }}>載入中...</p>
              </div>
            </div>
          </div>

          {/* Edit Member Pickup Modal */}
          <div className="modal" id="editPickupModal">
            <div className="modal-card" style={{ maxWidth: "520px" }}>
              <div className="modal-head">
                <div>
                  <h2 className="section-title" style={{ fontSize: "22px" }}>✏️ 編輯自揪活動</h2>
                  <p className="muted">修改此場自揪活動的時間、地點或名額設定。</p>
                </div>
                <button className="close-btn" id="closeEditPickupModal">×</button>
              </div>
              <form className="form" id="editPickupForm">
                <input type="hidden" id="editPickupId" />
                <label>活動主題
                  <input id="editPickupName" placeholder="例如：週六下午暢打、新手交流" required />
                </label>
                <label>活動日期
                  <input id="editPickupDate" type="date" disabled style={{ background: "#f1f5f9", cursor: "not-allowed" }} />
                </label>
                <label>開始時間
                  <input id="editPickupStartTime" type="time" required />
                </label>
                <label>結束時間
                  <input id="editPickupEndTime" type="time" required />
                </label>
                <label>活動縣市
                  <select id="editPickupCity" required></select>
                </label>
                <label>球場地點
                  <input id="editPickupAddress" placeholder="例如：南屯匹克球場 2 號場" required />
                </label>
                <label>詳細地址（選填，供導航）
                  <input id="editPickupStreetAddress" placeholder="例如：文心南七路" />
                </label>
                <label>人數上限
                  <input id="editPickupCapacity" type="number" min="2" max="32" required />
                </label>
                <label>每人費用
                  <input id="editPickupFee" placeholder="例如：200、或留空" />
                </label>
                <p className="muted" style={{ fontSize: "12px", margin: "-6px 0 10px 2px", color: "#64748b", lineHeight: "18px" }}>
                  💡 <strong>費用說明：</strong>填 <strong>0</strong> 代表免費；<strong>留空</strong>代表均分；填<strong>數字</strong>代表每人固定費用。
                </p>
                <div>
                  <span style={{ display: "block", fontSize: "13.5px", fontWeight: "800", color: "var(--text)", marginBottom: "6px" }}>收款方式（可複選）</span>
                  <div id="editPickupPaymentMethodsGroup" style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "6px" }}>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", flexDirection: "row", margin: 0, padding: "6px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", cursor: "pointer", fontSize: "13px", fontWeight: "700" }}>
                      <input type="checkbox" name="editPickupPaymentMethod" value="現金" defaultChecked style={{ width: "16px", height: "16px", margin: 0, cursor: "pointer" }} />
                      <span>現金</span>
                    </label>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", flexDirection: "row", margin: 0, padding: "6px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", cursor: "pointer", fontSize: "13px", fontWeight: "700" }}>
                      <input type="checkbox" name="editPickupPaymentMethod" value="LINE Pay" style={{ width: "16px", height: "16px", margin: 0, cursor: "pointer" }} />
                      <span>LINE Pay</span>
                    </label>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", flexDirection: "row", margin: 0, padding: "6px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#f8fafc", cursor: "pointer", fontSize: "13px", fontWeight: "700" }}>
                      <input type="checkbox" name="editPickupPaymentMethod" value="銀行轉帳" style={{ width: "16px", height: "16px", margin: 0, cursor: "pointer" }} />
                      <span>銀行轉帳</span>
                    </label>
                  </div>
                </div>
                <label>備註說明（選填）
                  <textarea id="editPickupNotes" placeholder="例如：自備球拍，使用 Dura 40 競賽球"></textarea>
                </label>
                <label>團主 LINE ID（選填）
                  <input id="editPickupLineId" placeholder="例如：jason123 (球友點擊可一鍵加好友)" />
                </label>
                <label>LINE 群組連結（選填）
                  <input id="editPickupGroupUrl" placeholder="例如：https://line.me/ti/g2/... (LINE 群組或社群邀請連結)" />
                </label>
                <label>球場開門連結（選填）
                  <input id="editPickupDoorUrl" placeholder="例如：https://... (球館門禁、智慧鎖或開門網址)" />
                </label>
                <p className="muted" style={{ fontSize: "12px", margin: "-6px 0 10px 2px", color: "#64748b", lineHeight: "18px" }}>
                  💡 以上資訊皆為非必填，填寫後卡片會自動產生對應的專屬按鈕供球友使用。
                </p>
                <div style={{ background: "#fffbeb", border: "1.5px dashed #fcd34d", borderRadius: "12px", padding: "14px", marginTop: "8px" }}>
                  <label style={{ display: "flex", alignItems: "center", gap: "8px", flexDirection: "row", cursor: "pointer", margin: 0, userSelect: "none" }}>
                    <input type="checkbox" id="editPickupHasAutoCancel" style={{ width: "18px", height: "18px", margin: 0, cursor: "pointer" }} />
                    <span style={{ fontSize: "14px", fontWeight: "800", color: "#92400e" }}>⏳ 設定成團人數與截止倒數</span>
                  </label>
                  <div id="editPickupAutoCancelWrap" style={{ display: "none", marginTop: "10px" }}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                      <label style={{ margin: 0, fontSize: "13px" }}>開打前幾小時截止
                        <input id="editPickupAutoCancelHours" type="number" step="0.5" min="0.5" max="72" placeholder="例如：2 或 0.5" style={{ marginTop: "4px" }} />
                      </label>
                      <label style={{ margin: 0, fontSize: "13px" }}>滿幾人成團（含本人）
                        <input id="editPickupAutoCancelMin" type="number" step="1" min="2" max="32" placeholder="例如：4" style={{ marginTop: "4px" }} />
                      </label>
                    </div>
                    <p className="muted" style={{ fontSize: "12px", margin: "6px 0 0 0", color: "#92400e", lineHeight: "18px" }}>
                      💡 截止時間一到自動鎖定報名與線上取消；若未滿人數將自動改為「未成團」。若先前已截止，調整開始時間或截止時數至未來時間並儲存，系統會自動重新開放報名！
                    </p>
                  </div>
                </div>
                <div style={{ background: "#f8fafc", border: "1.5px dashed #cbd5e1", borderRadius: "12px", padding: "14px", marginTop: "8px" }}>
                  <label style={{ margin: 0, fontWeight: "800", color: "#0f172a" }}>
                    🔒 私人團報名密碼設定
                    <input id="editPickupJoinPassword" placeholder="留空即為完全公開團；輸入密碼則為私人團" style={{ marginTop: "6px" }} />
                  </label>
                  <p className="muted" style={{ fontSize: "12px", margin: "6px 0 0 0", color: "#64748b", lineHeight: "18px" }}>
                    💡 <strong>好友都報名完了？</strong> 只要將上方密碼<strong>全部清空</strong>並點擊儲存，活動便會立即開放給所有球友自由報名！
                  </p>
                </div>
                <button className="btn-primary" id="savePickupBtn" type="submit" style={{ height: "46px", fontSize: "15px", marginTop: "12px" }}>
                  儲存修改
                </button>
              </form>
              <div className="message" id="editPickupMessage"></div>
            </div>
          </div>

          {/* Pickup Roster Management Modal */}
          <div className="modal" id="pickupRosterModal">
            <div className="modal-card" style={{ maxWidth: "520px" }}>
              <div className="modal-head">
                <div>
                  <h2 className="section-title" id="pickupRosterModalTitle" style={{ fontSize: "22px" }}>👥 自揪團名單管理</h2>
                  <p className="muted" id="pickupRosterModalSubtitle">檢視目前報名球友，發起人可直接移除成員並釋出名額。</p>
                </div>
                <button className="close-btn" id="closePickupRosterModal">×</button>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "10px" }}>
                <button type="button" id="copyPickupRosterModalBtn" className="btn-secondary" style={{ fontSize: "13px", height: "34px", padding: "0 14px", borderRadius: "8px", fontWeight: "800", display: "inline-flex", alignItems: "center", gap: "6px", background: "#f8fafc", border: "1px solid #cbd5e1", color: "#334155" }}>
                  📋 複製名單到剪貼簿
                </button>
              </div>
              <div id="pickupRosterModalList" style={{ maxHeight: "380px", overflowY: "auto", marginTop: "10px", display: "flex", flexDirection: "column", gap: "10px" }}>
                <p style={{ color: "var(--muted)", textAlign: "center", padding: "20px" }}>載入名單中...</p>
              </div>
              <div className="message" id="pickupRosterMessage" style={{ marginTop: "10px" }}></div>
            </div>
          </div>

          {/* Create Member Pickup Modal */}
          <div className="modal" id="createPickupModal">
            <div className="modal-card" style={{ maxWidth: "520px" }}>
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
        </section>
      </div>
    </div>
  );
}
