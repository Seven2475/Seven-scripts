// ============================================================================
// iOS 全景智能终端系统 — 独立应用模块：Campus 校园门户 App
// 仓库路径：https://github.com/Seven2475/Seven-scripts/blob/main/iphone/apps/campus.js
// 模块结构：
//   - Tab 1: 日程 (Schedule) — 自动兼容学生版 (<日程面板>) 与教职工版 (<日程日期>) 双格式
//   - Tab 2: 校报 (News)     — 预留扩展位（后续直接接入）
//   - Tab 3: 匿名榜 (Ranking)— 预留扩展位（后续直接接入）
// ============================================================================

(function registerCampusPhoneApp(globalScope) {
    'use strict';

    const APP_ID = 'campus';

    const STYLE_TEXT = `
        /* ====================================================================
           Campus 校园 App 专属样式 (iOS 18 日历 / 提醒事项风格 + 身份色系自动适配)
           ==================================================================== */
        .cp-container {
            --cp-bg: #f2f2f7;
            --cp-surface: #ffffff;
            --cp-surface-soft: rgba(118, 118, 128, 0.1);
            --cp-border: rgba(60, 60, 67, 0.12);
            --cp-text: #111827;
            --cp-sub: #6b7280;
            --cp-muted: #9ca3af;
            --cp-accent: #007aff;
            --cp-accent-soft: rgba(0, 122, 255, 0.12);
            --cp-accent-border: rgba(0, 122, 255, 0.28);
            --cp-red: #ff3b30;
            --cp-red-soft: rgba(255, 59, 48, 0.12);
            --cp-amber: #ff9500;
            --cp-amber-soft: rgba(255, 149, 0, 0.14);
            --cp-green: #34c759;
            --cp-shadow: 0 2px 10px rgba(15, 23, 42, 0.05);
            --cp-tab-bg: rgba(249, 249, 251, 0.92);

            display: flex;
            flex-direction: column;
            flex: 1;
            min-height: 0;
            background: var(--cp-bg);
            color: var(--cp-text);
            position: relative;
            overflow: hidden;
            user-select: none;
            -webkit-user-select: none;
        }
        .cp-container.role-faculty {
            --cp-accent: #9f1239;
            --cp-accent-soft: rgba(159, 18, 57, 0.11);
            --cp-accent-border: rgba(159, 18, 57, 0.28);
        }
        .phone-shell.theme-dark .cp-container {
            --cp-bg: #000000;
            --cp-surface: #1c1c1e;
            --cp-surface-soft: rgba(118, 118, 128, 0.22);
            --cp-border: rgba(255, 255, 255, 0.11);
            --cp-text: #f3f4f6;
            --cp-sub: #9ca3af;
            --cp-muted: #6b7280;
            --cp-accent: #0a84ff;
            --cp-accent-soft: rgba(10, 132, 255, 0.18);
            --cp-accent-border: rgba(10, 132, 255, 0.36);
            --cp-red: #ff453a;
            --cp-red-soft: rgba(255, 69, 58, 0.18);
            --cp-amber: #ff9f0a;
            --cp-amber-soft: rgba(255, 159, 10, 0.18);
            --cp-green: #30d158;
            --cp-shadow: 0 4px 16px rgba(0, 0, 0, 0.36);
            --cp-tab-bg: rgba(22, 22, 24, 0.92);
        }
        .phone-shell.theme-dark .cp-container.role-faculty {
            --cp-accent: #fb7185;
            --cp-accent-soft: rgba(251, 113, 133, 0.16);
            --cp-accent-border: rgba(251, 113, 133, 0.34);
        }

        /* 顶部导航栏 */
        .cp-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 8px 14px 10px;
            background: var(--ios-bg-secondary);
            border-bottom: 1px solid var(--cp-border);
            gap: 8px;
            flex-shrink: 0;
        }
        .cp-header-left {
            display: flex;
            align-items: center;
            gap: 8px;
            min-width: 0;
        }
        .cp-back-btn {
            width: 30px;
            height: 30px;
            border-radius: 50%;
            border: none;
            background: var(--cp-surface-soft);
            color: var(--cp-accent);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 13px;
            cursor: pointer;
            flex-shrink: 0;
            transition: transform 0.15s ease, opacity 0.15s ease;
        }
        .cp-back-btn:active { transform: scale(0.92); }
        .cp-brand-wrap {
            display: flex;
            align-items: center;
            gap: 6px;
            min-width: 0;
        }
        .cp-brand-title {
            font-size: 17px;
            font-weight: 800;
            letter-spacing: -0.3px;
            color: var(--cp-text);
        }
        .cp-role-badge {
            font-size: 10px;
            font-weight: 800;
            padding: 2px 7px;
            border-radius: 999px;
            background: var(--cp-accent-soft);
            color: var(--cp-accent);
            border: 1px solid var(--cp-accent-border);
            letter-spacing: 0.3px;
            white-space: nowrap;
        }
        .cp-header-actions {
            display: flex;
            align-items: center;
            gap: 6px;
            flex-shrink: 0;
        }
        .cp-icon-btn {
            height: 28px;
            padding: 0 9px;
            border-radius: 999px;
            border: 1px solid var(--cp-border);
            background: var(--cp-surface);
            color: var(--cp-sub);
            font-size: 11px;
            font-weight: 700;
            display: inline-flex;
            align-items: center;
            gap: 4px;
            cursor: pointer;
            transition: transform 0.15s ease, color 0.15s ease, border-color 0.15s ease;
        }
        .cp-icon-btn:active { transform: scale(0.94); }
        .cp-icon-btn.active {
            background: var(--cp-accent-soft);
            color: var(--cp-accent);
            border-color: var(--cp-accent-border);
        }

        /* 主滚动内容区 */
        .cp-body {
            flex: 1;
            min-height: 0;
            overflow-y: auto;
            padding: 12px 13px 16px;
            display: flex;
            flex-direction: column;
            gap: 12px;
        }
        .cp-body::-webkit-scrollbar { width: 4px; }
        .cp-body::-webkit-scrollbar-thumb {
            background: rgba(120, 120, 128, 0.25);
            border-radius: 4px;
        }

        /* 历史日期切换条 */
        .cp-date-strip {
            display: flex;
            gap: 6px;
            overflow-x: auto;
            padding-bottom: 2px;
            flex-shrink: 0;
            scrollbar-width: none;
        }
        .cp-date-strip::-webkit-scrollbar { display: none; }
        .cp-date-pill {
            flex-shrink: 0;
            border: 1px solid var(--cp-border);
            background: var(--cp-surface);
            color: var(--cp-sub);
            border-radius: 12px;
            padding: 5px 10px;
            font-size: 11px;
            font-weight: 700;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            gap: 5px;
            transition: all 0.16s ease;
        }
        .cp-date-pill.active {
            background: var(--cp-accent);
            border-color: var(--cp-accent);
            color: #ffffff;
            box-shadow: 0 3px 10px var(--cp-accent-soft);
        }
        .cp-date-pill-tag {
            font-size: 9px;
            padding: 1px 4px;
            border-radius: 4px;
            background: rgba(255, 255, 255, 0.22);
        }

        /* 顶部日程概览大卡 */
        .cp-hero-card {
            background: var(--cp-surface);
            border: 1px solid var(--cp-border);
            border-radius: 16px;
            padding: 14px 15px;
            box-shadow: var(--cp-shadow);
            position: relative;
            overflow: hidden;
        }
        .cp-hero-card::before {
            content: '';
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            height: 3.5px;
            background: var(--cp-accent);
        }
        .cp-hero-top {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 10px;
        }
        .cp-hero-date {
            font-size: 17px;
            font-weight: 850;
            line-height: 1.3;
            color: var(--cp-text);
            letter-spacing: -0.3px;
            word-break: break-word;
        }
        .cp-hero-sub {
            margin-top: 4px;
            font-size: 12px;
            font-weight: 600;
            color: var(--cp-sub);
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 6px;
        }
        .cp-now-chip {
            flex-shrink: 0;
            display: inline-flex;
            align-items: center;
            gap: 5px;
            padding: 4px 10px;
            border-radius: 999px;
            background: var(--cp-red-soft);
            color: var(--cp-red);
            font-size: 12px;
            font-weight: 800;
            font-variant-numeric: tabular-nums;
        }
        .cp-now-dot {
            width: 6px;
            height: 6px;
            border-radius: 50%;
            background: var(--cp-red);
            animation: cpPulseDot 1.6s ease-in-out infinite;
        }
        @keyframes cpPulseDot {
            0%, 100% { transform: scale(1); opacity: 1; }
            50% { transform: scale(1.4); opacity: 0.5; }
        }
        .cp-hero-stats {
            margin-top: 10px;
            padding-top: 9px;
            border-top: 1px solid var(--cp-border);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            font-size: 11px;
            color: var(--cp-sub);
        }
        .cp-stat-group {
            display: flex;
            align-items: center;
            gap: 10px;
            flex-wrap: wrap;
        }
        .cp-stat-item {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            font-weight: 600;
        }
        .cp-stat-dot {
            width: 6px;
            height: 6px;
            border-radius: 50%;
        }

        /* 区块标题 */
        .cp-section-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 0 2px;
        }
        .cp-section-title {
            font-size: 12px;
            font-weight: 800;
            color: var(--cp-sub);
            letter-spacing: 0.4px;
            text-transform: uppercase;
            display: inline-flex;
            align-items: center;
            gap: 5px;
        }
        .cp-section-hint {
            font-size: 10.5px;
            color: var(--cp-muted);
        }

        /* 已完成日程折叠条 */
        .cp-past-toggle {
            width: 100%;
            border: 1px dashed var(--cp-border);
            background: var(--cp-surface-soft);
            color: var(--cp-sub);
            border-radius: 12px;
            padding: 7px 12px;
            font-size: 11.5px;
            font-weight: 700;
            display: flex;
            align-items: center;
            justify-content: space-between;
            cursor: pointer;
            transition: opacity 0.15s ease;
        }
        .cp-past-toggle:active { opacity: 0.75; }

        /* iOS 红色当前时间分割线 */
        .cp-now-divider {
            display: flex;
            align-items: center;
            gap: 6px;
            margin: 2px 0;
        }
        .cp-now-divider-dot {
            width: 8px;
            height: 8px;
            border-radius: 50%;
            background: var(--cp-red);
            flex-shrink: 0;
            box-shadow: 0 0 0 3px var(--cp-red-soft);
        }
        .cp-now-divider-line {
            flex: 1;
            height: 1.5px;
            background: linear-gradient(90deg, var(--cp-red) 0%, rgba(255, 59, 48, 0.22) 100%);
            border-radius: 2px;
        }
        .cp-now-divider-label {
            font-size: 10px;
            font-weight: 800;
            color: var(--cp-red);
            white-space: nowrap;
            font-variant-numeric: tabular-nums;
        }

        /* 时间轴日程卡片 */
        .cp-timeline {
            display: flex;
            flex-direction: column;
            gap: 8px;
        }
        .cp-event-card {
            display: flex;
            align-items: stretch;
            gap: 10px;
            background: var(--cp-surface);
            border: 1px solid var(--cp-border);
            border-radius: 14px;
            padding: 10px 12px;
            box-shadow: var(--cp-shadow);
            position: relative;
            transition: transform 0.15s ease, border-color 0.15s ease, background 0.15s ease;
        }
        .cp-event-card.is-clickable {
            cursor: pointer;
        }
        .cp-event-card.is-clickable:hover {
            border-color: var(--cp-accent-border);
            transform: translateY(-1px);
        }
        .cp-event-card.is-clickable:active {
            transform: scale(0.985);
        }
        .cp-event-bar {
            width: 3.5px;
            border-radius: 4px;
            background: var(--cp-accent);
            flex-shrink: 0;
        }
        .cp-event-main {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 4px;
        }
        .cp-event-row-top {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 6px;
        }
        .cp-event-time {
            font-size: 11.5px;
            font-weight: 800;
            color: var(--cp-accent);
            font-variant-numeric: tabular-nums;
            letter-spacing: -0.2px;
        }
        .cp-event-badges {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            flex-shrink: 0;
        }
        .cp-mini-badge {
            font-size: 9.5px;
            font-weight: 800;
            padding: 1.5px 6px;
            border-radius: 999px;
            white-space: nowrap;
        }
        .cp-mini-badge.live {
            background: var(--cp-red);
            color: #ffffff;
        }
        .cp-mini-badge.exam {
            background: var(--cp-red-soft);
            color: var(--cp-red);
            border: 1px solid rgba(255, 59, 48, 0.35);
        }
        .cp-event-title {
            font-size: 13.5px;
            font-weight: 750;
            color: var(--cp-text);
            line-height: 1.4;
            word-break: break-word;
        }
        .cp-event-overlays {
            display: flex;
            flex-wrap: wrap;
            gap: 5px;
            margin-top: 2px;
        }
        .cp-overlay-chip {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            font-size: 10.5px;
            font-weight: 700;
            padding: 2px 8px;
            border-radius: 8px;
            background: var(--cp-accent-soft);
            color: var(--cp-accent);
            line-height: 1.35;
            word-break: break-word;
        }
        .cp-overlay-chip.alert {
            background: var(--cp-red-soft);
            color: var(--cp-red);
            border: 1px solid rgba(255, 59, 48, 0.28);
        }
        .cp-event-action-icon {
            display: flex;
            align-items: center;
            color: var(--cp-muted);
            font-size: 11px;
            flex-shrink: 0;
            padding-left: 2px;
        }

        /* 状态样式：进行中 / 已结束 / 考试 */
        .cp-event-card.state-current {
            background: linear-gradient(135deg, var(--cp-accent-soft) 0%, var(--cp-surface) 72%);
            border-color: var(--cp-accent-border);
            box-shadow: 0 4px 14px var(--cp-accent-soft);
        }
        .cp-event-card.state-current .cp-event-bar {
            background: var(--cp-red);
        }
        .cp-event-card.state-current .cp-event-time {
            color: var(--cp-red);
        }
        .cp-event-card.is-exam {
            border-color: rgba(255, 59, 48, 0.35);
            background: linear-gradient(135deg, var(--cp-red-soft) 0%, var(--cp-surface) 75%);
        }
        .cp-event-card.is-exam .cp-event-bar {
            background: var(--cp-red);
        }
        .cp-event-card.is-exam .cp-event-title {
            color: var(--cp-red);
        }
        .cp-event-card.state-past {
            opacity: 0.56;
            box-shadow: none;
            pointer-events: none;
        }
        .cp-event-card.state-past .cp-event-bar {
            background: var(--cp-muted);
        }
        .cp-event-card.state-past .cp-event-time {
            color: var(--cp-muted);
        }
        .cp-event-card.state-past .cp-event-title {
            text-decoration: line-through;
            color: var(--cp-sub);
        }

        /* 全天横幅（周末 / 假期 / 自由日程） */
        .cp-weekend-card {
            background: linear-gradient(135deg, var(--cp-accent-soft) 0%, var(--cp-surface) 100%);
            border: 1.5px solid var(--cp-accent-border);
            border-radius: 16px;
            padding: 16px 14px;
            text-align: center;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 8px;
        }
        .cp-weekend-badge {
            font-size: 10px;
            font-weight: 800;
            letter-spacing: 0.8px;
            padding: 2px 9px;
            border-radius: 999px;
            background: var(--cp-accent);
            color: #ffffff;
            text-transform: uppercase;
        }
        .cp-weekend-text {
            font-size: 15px;
            font-weight: 800;
            color: var(--cp-text);
            line-height: 1.45;
        }
        .cp-weekend-overlays {
            display: flex;
            flex-wrap: wrap;
            justify-content: center;
            gap: 6px;
            margin-top: 2px;
        }

        /* 底部 iOS 提醒事项风格 To-Do 卡片 */
        .cp-todo-card {
            background: var(--cp-surface);
            border: 1px solid var(--cp-border);
            border-radius: 16px;
            padding: 12px 14px;
            box-shadow: var(--cp-shadow);
            display: flex;
            flex-direction: column;
            gap: 6px;
        }
        .cp-todo-list {
            display: flex;
            flex-direction: column;
        }
        .cp-todo-row {
            display: flex;
            align-items: flex-start;
            gap: 9px;
            padding: 7px 0;
            border-bottom: 1px solid var(--cp-border);
        }
        .cp-todo-row:last-child { border-bottom: none; padding-bottom: 2px; }
        .cp-todo-check {
            width: 18px;
            height: 18px;
            border-radius: 50%;
            border: 1.8px solid var(--cp-muted);
            background: transparent;
            color: #ffffff;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 9px;
            cursor: pointer;
            flex-shrink: 0;
            margin-top: 1px;
            padding: 0;
            transition: all 0.15s ease;
        }
        .cp-todo-row.done .cp-todo-check {
            background: var(--cp-accent);
            border-color: var(--cp-accent);
        }
        .cp-todo-text {
            flex: 1;
            min-width: 0;
            font-size: 12.5px;
            line-height: 1.5;
            color: var(--cp-text);
            word-break: break-word;
            cursor: pointer;
        }
        .cp-todo-row.done .cp-todo-text {
            color: var(--cp-muted);
            text-decoration: line-through;
        }
        .cp-todo-send-btn {
            border: none;
            background: var(--cp-surface-soft);
            color: var(--cp-sub);
            width: 24px;
            height: 24px;
            border-radius: 8px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 10.5px;
            cursor: pointer;
            flex-shrink: 0;
            transition: color 0.15s ease, background 0.15s ease;
        }
        .cp-todo-send-btn:hover {
            background: var(--cp-accent-soft);
            color: var(--cp-accent);
        }

        /* 空状态 & 预留 Tab 卡片 */
        .cp-empty-card {
            margin: auto 0;
            background: var(--cp-surface);
            border: 1px solid var(--cp-border);
            border-radius: 18px;
            padding: 26px 18px;
            text-align: center;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 10px;
            box-shadow: var(--cp-shadow);
        }
        .cp-empty-icon {
            width: 52px;
            height: 52px;
            border-radius: 16px;
            background: var(--cp-accent-soft);
            color: var(--cp-accent);
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 22px;
        }
        .cp-empty-title {
            font-size: 15px;
            font-weight: 800;
            color: var(--cp-text);
        }
        .cp-empty-desc {
            font-size: 12px;
            line-height: 1.6;
            color: var(--cp-sub);
            max-width: 260px;
        }
        .cp-empty-btn {
            margin-top: 4px;
            border: none;
            border-radius: 999px;
            padding: 8px 18px;
            background: var(--cp-accent);
            color: #ffffff;
            font-size: 12px;
            font-weight: 750;
            cursor: pointer;
        }
        .cp-empty-btn:active { transform: scale(0.96); }

        /* 底部三栏 TabBar */
        .cp-tabbar {
            display: flex;
            align-items: center;
            justify-content: space-around;
            padding: 6px 8px 8px;
            background: var(--cp-tab-bg);
            backdrop-filter: blur(16px);
            -webkit-backdrop-filter: blur(16px);
            border-top: 1px solid var(--cp-border);
            flex-shrink: 0;
        }
        .cp-tab-btn {
            flex: 1;
            border: none;
            background: transparent;
            color: var(--cp-muted);
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 3px;
            padding: 4px 2px;
            cursor: pointer;
            transition: color 0.15s ease, transform 0.12s ease;
        }
        .cp-tab-btn:active { transform: scale(0.93); }
        .cp-tab-btn i { font-size: 16px; }
        .cp-tab-btn span { font-size: 10px; font-weight: 700; }
        .cp-tab-btn.active {
            color: var(--cp-accent);
        }
    `;

    const cpEscapeHtml = (str) => {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    };

    const cpParseMinutes = (str) => {
        if (!str) return null;
        const m = String(str).match(/(\d{1,2}):(\d{2})/);
        if (!m) return null;
        return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
    };

    const cpSplitOverlays = (raw) => {
        if (!raw) return [];
        return String(raw)
            .split(/[；;]/)
            .map(s => s.trim())
            .filter(Boolean);
    };

    // 解析学生版时间轴：开始时间-结束时间|内容|叠加日程  或  周末|说明文字|叠加日程
    const parseStudentTimeline = (rawText, nowStr) => {
        const nowMin = cpParseMinutes(nowStr);
        const lines = String(rawText || '')
            .split(/\r?\n/)
            .map(s => s.trim())
            .filter(Boolean);

        const items = [];
        lines.forEach((line) => {
            const parts = line.split('|').map(s => s.trim());
            const first = parts[0] || '';

            if (first === '周末' || first === '假期' || first === '自由日程') {
                items.push({
                    kind: 'weekend',
                    badge: first,
                    title: parts[1] || '自由日程模式',
                    overlays: cpSplitOverlays(parts.slice(2).join(' | ').trim()).map(t => ({ text: t, alert: false }))
                });
                return;
            }

            const timeStr = first;
            const rawContent = parts[1] || '';
            const overlayRaw = parts.slice(2).join(' | ').trim();

            let state = 'future';
            const rangeMatch = timeStr.match(/(\d{1,2}:\d{2})\s*[-~—～]\s*(\d{1,2}:\d{2})/);
            if (rangeMatch && nowMin !== null) {
                const st = cpParseMinutes(rangeMatch[1]);
                const en = cpParseMinutes(rangeMatch[2]);
                if (st !== null && en !== null) {
                    if (nowMin >= en) state = 'past';
                    else if (nowMin >= st) state = 'current';
                    else state = 'future';
                }
            }

            const isExam = rawContent.indexOf('【考试】') !== -1;
            const cleanTitle = isExam ? rawContent.replace(/【考试】/g, '').trim() : rawContent;

            items.push({
                kind: 'event',
                time: timeStr,
                title: cleanTitle || rawContent || '未命名日程',
                state,
                isExam,
                overlays: cpSplitOverlays(overlayRaw).map(t => ({ text: t, alert: false }))
            });
        });

        return items;
    };

    // 解析教职工版时间轴：[状态|时间段|日程名称|备注]（同时兼容无方括号与周末行）
    const parseFacultyTimeline = (rawText, nowStr) => {
        const nowMin = cpParseMinutes(nowStr);
        const lines = String(rawText || '')
            .split(/\r?\n/)
            .map(s => s.trim())
            .filter(Boolean);

        const items = [];
        lines.forEach((line) => {
            const bracketMatch = line.match(/^\[([\s\S]*)\]$/);
            const inner = bracketMatch ? bracketMatch[1] : line;
            const parts = inner.split('|').map(s => s.trim());
            if (parts.length < 2) return;

            const first = parts[0] || '';
            if (first === '周末' || first === '假期' || first === '自由日程') {
                items.push({
                    kind: 'weekend',
                    badge: first,
                    title: parts[1] || '自由安排时段',
                    overlays: cpSplitOverlays(parts.slice(2).join(' | ').trim()).map(t => ({ text: t, alert: false }))
                });
                return;
            }

            let state = 'future';
            let time = '';
            let title = '';
            let note = '';

            if (first === '过去' || first === '当前' || first === '未来') {
                state = first === '过去' ? 'past' : (first === '当前' ? 'current' : 'future');
                time = parts[1] || '';
                title = parts[2] || '';
                note = parts.slice(3).join('|').trim();
            } else {
                // 兼容未写状态前缀的教职工行
                time = first;
                title = parts[1] || '';
                note = parts.slice(2).join('|').trim();
                const rangeMatch = time.match(/(\d{1,2}:\d{2})\s*[-~—～]\s*(\d{1,2}:\d{2})/);
                if (rangeMatch && nowMin !== null) {
                    const st = cpParseMinutes(rangeMatch[1]);
                    const en = cpParseMinutes(rangeMatch[2]);
                    if (st !== null && en !== null) {
                        if (nowMin >= en) state = 'past';
                        else if (nowMin >= st) state = 'current';
                    }
                }
            }

            if (!title && !time) return;
            const isExam = title.indexOf('【考试】') !== -1 || title.indexOf('监考') !== -1;
            const cleanTitle = title.replace(/【考试】/g, '').trim();

            const overlays = note
                ? [{ text: note, alert: state === 'current' }]
                : [];

            items.push({
                kind: 'event',
                time,
                title: cleanTitle || title || '教务安排',
                state,
                isExam,
                overlays
            });
        });

        return items;
    };

    const parseTodoLines = (rawNotes) => {
        return String(rawNotes || '')
            .split(/\r?\n/)
            .map(s => s.trim())
            .filter(Boolean)
            .map((line, idx) => {
                const cleaned = line.replace(/^(?:[-•*·]|☐|□|\[\s?\]|\d+[.、)])\s*/, '').trim();
                return {
                    idx,
                    text: cleaned || line
                };
            })
            .filter(item => item.text && !/^(?:无|暂无|none|n\/a)$/i.test(item.text));
    };

    // 从全部聊天楼层文本中提取所有学生版与教职工版日程（同身份同日期以最新楼层为准）
    const extractSchedulesFromFloors = (floorTexts) => {
        const list = Array.isArray(floorTexts) ? floorTexts : [];
        const studentRe = /<日程面板>[\s\S]*?<日期>([\s\S]*?)<\/日期>[\s\S]*?<阶段>([\s\S]*?)<\/阶段>[\s\S]*?<时间>([\s\S]*?)<\/时间>[\s\S]*?<时间轴>([\s\S]*?)<\/时间轴>[\s\S]*?<底栏>([\s\S]*?)<\/底栏>[\s\S]*?<\/日程面板>/g;
        const facultyRe = /<日程日期>([\s\S]*?)<\/日程日期>[\s\S]*?<日程副标题>([\s\S]*?)<\/日程副标题>[\s\S]*?<当前时间>([\s\S]*?)<\/当前时间>[\s\S]*?<日程时间轴>([\s\S]*?)<\/日程时间轴>[\s\S]*?<待办事项>([\s\S]*?)<\/待办事项>/g;

        const orderedKeys = [];
        const byKey = {};
        let seq = 0;

        const upsertRecord = (rec) => {
            const normDate = (rec.date || '未标注日期').replace(/\s+/g, ' ').trim();
            const key = `${rec.role}::${normDate}`;
            if (!byKey[key]) {
                orderedKeys.push(key);
            } else {
                // 保持按最新更新顺序排在后面（便于默认定位最新一天）
                const oldIdx = orderedKeys.indexOf(key);
                if (oldIdx >= 0) orderedKeys.splice(oldIdx, 1);
                orderedKeys.push(key);
            }
            byKey[key] = Object.assign({}, rec, { key, date: normDate, order: seq++ });
        };

        list.forEach((rawFloor, floorIdx) => {
            const text = String(rawFloor || '');
            if (!text) return;

            // 在同一楼层内按出现位置收集，确保多个块按真实先后顺序更新
            const hits = [];

            let m;
            studentRe.lastIndex = 0;
            while ((m = studentRe.exec(text)) !== null) {
                const date = (m[1] || '').trim();
                const subtitle = (m[2] || '').trim();
                const nowTime = (m[3] || '').trim();
                const rawTimeline = (m[4] || '').trim();
                const rawNotes = (m[5] || '').trim();
                hits.push({
                    pos: m.index,
                    record: {
                        role: 'student',
                        floorIdx,
                        date,
                        subtitle,
                        nowTime,
                        items: parseStudentTimeline(rawTimeline, nowTime),
                        todos: parseTodoLines(rawNotes),
                        rawNotes
                    }
                });
            }

            facultyRe.lastIndex = 0;
            while ((m = facultyRe.exec(text)) !== null) {
                const date = (m[1] || '').trim();
                const subtitle = (m[2] || '').trim();
                const nowTime = (m[3] || '').trim();
                const rawTimeline = (m[4] || '').trim();
                const rawNotes = (m[5] || '').trim();
                hits.push({
                    pos: m.index,
                    record: {
                        role: 'faculty',
                        floorIdx,
                        date,
                        subtitle,
                        nowTime,
                        items: parseFacultyTimeline(rawTimeline, nowTime),
                        todos: parseTodoLines(rawNotes),
                        rawNotes
                    }
                });
            }

            hits.sort((a, b) => a.pos - b.pos).forEach(h => upsertRecord(h.record));
        });

        return orderedKeys.map(k => byKey[k]);
    };

    const createCampusApp = (ctx) => {
        const {
            hostWin,
            hostDoc,
            shadow,
            localConfig,
            uiState,
            notifyIsland,
            renderCurrentApp,
            closePhone,
            getHostTextarea,
            writeHostTextarea,
            escapeForST,
            getCurrentChatKey,
            getChatFloorTexts,
            resyncChatHistory
        } = ctx;

        const triggerSlash = typeof ctx.triggerSlash === 'function'
            ? ctx.triggerSlash
            : (typeof globalScope.triggerSlash === 'function'
                ? globalScope.triggerSlash
                : (hostWin && typeof hostWin.triggerSlash === 'function' ? hostWin.triggerSlash : undefined));

        // 注入 Campus 专属样式到手机 Shadow DOM（自动去重）
        const styleId = 'st-phone-app-style-campus';
        if (shadow && !shadow.getElementById(styleId)) {
            const stEl = hostDoc.createElement('style');
            stEl.id = styleId;
            stEl.textContent = STYLE_TEXT;
            shadow.appendChild(stEl);
        }

        const TODO_STORAGE_PREFIX = 'st_phone_campus_todo_v1::';
        let scheduleRecords = [];
        let lastCampusInsertedText = '';

        const getChatKeySafe = () => {
            try {
                if (typeof getCurrentChatKey === 'function') return getCurrentChatKey() || 'default_chat';
            } catch (e) {}
            return 'default_chat';
        };

        const loadTodoCheckedMap = () => {
            try {
                const raw = localStorage.getItem(TODO_STORAGE_PREFIX + getChatKeySafe());
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (parsed && typeof parsed === 'object') return parsed;
                }
            } catch (e) {}
            return {};
        };

        const saveTodoCheckedMap = (map) => {
            try {
                localStorage.setItem(TODO_STORAGE_PREFIX + getChatKeySafe(), JSON.stringify(map || {}));
            } catch (e) {}
        };

        const syncFromFloors = (floorTexts) => {
            const prevLen = scheduleRecords.length;
            const prevLatestKey = prevLen > 0 ? scheduleRecords[prevLen - 1].key : '';
            scheduleRecords = extractSchedulesFromFloors(floorTexts);
            const nextLatestKey = scheduleRecords.length > 0 ? scheduleRecords[scheduleRecords.length - 1].key : '';
            // 如果产生了更新的日程日期，自动跟随最新日期
            if (nextLatestKey && nextLatestKey !== prevLatestKey) {
                uiState.campusSelectedKey = nextLatestKey;
            } else if (uiState.campusSelectedKey && !scheduleRecords.some(r => r.key === uiState.campusSelectedKey)) {
                uiState.campusSelectedKey = nextLatestKey || '';
            }
        };

        // 初始化时立刻拉取一次主手机已同步的聊天楼层文本
        if (typeof getChatFloorTexts === 'function') {
            syncFromFloors(getChatFloorTexts());
        }

        const fillCampusTextToHostInput = (text, toastMsg) => {
            const ta = typeof getHostTextarea === 'function' ? getHostTextarea() : null;
            if (ta && typeof writeHostTextarea === 'function') {
                let val = ta.value || '';
                if (lastCampusInsertedText && val.includes(lastCampusInsertedText)) {
                    val = val.replace(lastCampusInsertedText, () => text);
                } else if (val.trim()) {
                    val = val.replace(/\s+$/, '') + '\n' + text;
                } else {
                    val = text;
                }
                writeHostTextarea(ta, val);
                lastCampusInsertedText = text;
                try {
                    ta.focus({ preventScroll: true });
                    ta.setSelectionRange(val.length, val.length);
                    ta.scrollTop = ta.scrollHeight;
                } catch (e) {}
                notifyIsland(toastMsg || '📅 已将日程填入酒馆输入框');
                if (typeof closePhone === 'function') closePhone();
                return true;
            }
            if (typeof triggerSlash === 'function') {
                const escaped = typeof escapeForST === 'function' ? escapeForST(text) : text;
                triggerSlash(`/setinput ${escaped}`);
                lastCampusInsertedText = text;
                notifyIsland(toastMsg || '📅 已将日程填入输入框');
                if (typeof closePhone === 'function') closePhone();
                return true;
            }
            notifyIsland('⚠️ 未找到酒馆输入框');
            return false;
        };

        const buildActionText = (role, timeStr, title) => {
            const prefix = timeStr ? `${timeStr} ` : '';
            if (role === 'faculty') {
                return `${prefix}{{user}}去执行教职工安排：${title}`;
            }
            return `${prefix}{{user}}去执行日程：${title}`;
        };

        const renderScheduleTabHtml = (activeRecord, visibleRecords, activeRole) => {
            if (!activeRecord) {
                return `
                    <div class="cp-empty-card">
                        <div class="cp-empty-icon"><i class="fas fa-calendar-day"></i></div>
                        <div class="cp-empty-title">暂无校园日程数据</div>
                        <div class="cp-empty-desc">
                            Campus 会自动读取对话中的<b>学生日程</b>（&lt;日程面板&gt;）与<b>教职工日程</b>（&lt;日程日期&gt;），并按当前剧情时间自动标注进行中与待办事项。
                        </div>
                        <button class="cp-empty-btn" id="cp-empty-resync-btn">
                            <i class="fas fa-rotate" style="margin-right:5px;"></i>立即同步聊天记录
                        </button>
                    </div>
                `;
            }

            const items = Array.isArray(activeRecord.items) ? activeRecord.items : [];
            const pastEvents = items.filter(it => it.kind === 'event' && it.state === 'past');
            const currentEvents = items.filter(it => it.kind === 'event' && it.state === 'current');
            const futureEvents = items.filter(it => it.kind === 'event' && it.state === 'future');
            const weekendItems = items.filter(it => it.kind === 'weekend');

            const hasActiveOrFuture = currentEvents.length > 0 || futureEvents.length > 0 || weekendItems.length > 0;
            const showPast = Boolean(uiState.campusPastExpanded) || !hasActiveOrFuture;

            // 历史日期胶囊条（超过 1 天时显示）
            const dateStripHtml = visibleRecords.length > 1 ? `
                <div class="cp-date-strip" id="cp-date-strip">
                    ${visibleRecords.map((rec, idx) => {
                        const isLatest = idx === visibleRecords.length - 1;
                        const isActive = rec.key === activeRecord.key;
                        return `
                            <button class="cp-date-pill ${isActive ? 'active' : ''}" data-cp-date-key="${cpEscapeHtml(rec.key)}">
                                <span>${cpEscapeHtml(rec.date)}</span>
                                ${isLatest ? '<span class="cp-date-pill-tag">最新</span>' : ''}
                            </button>
                        `;
                    }).join('')}
                </div>
            ` : '';

            // 概览卡片
            const roleSubtitlePrefix = activeRole === 'faculty'
                ? '<i class="fas fa-id-badge"></i>'
                : '<i class="fas fa-graduation-cap"></i>';

            const heroHtml = `
                <div class="cp-hero-card">
                    <div class="cp-hero-top">
                        <div style="min-width:0;flex:1;">
                            <div class="cp-hero-date">${cpEscapeHtml(activeRecord.date)}</div>
                            ${activeRecord.subtitle ? `
                                <div class="cp-hero-sub">
                                    ${roleSubtitlePrefix}
                                    <span>${cpEscapeHtml(activeRecord.subtitle)}</span>
                                </div>
                            ` : ''}
                        </div>
                        ${activeRecord.nowTime ? `
                            <div class="cp-now-chip" title="当前剧情时间">
                                <span class="cp-now-dot"></span>
                                <span>${cpEscapeHtml(activeRecord.nowTime)}</span>
                            </div>
                        ` : ''}
                    </div>
                    <div class="cp-hero-stats">
                        <div class="cp-stat-group">
                            ${currentEvents.length > 0 ? `<span class="cp-stat-item"><span class="cp-stat-dot" style="background:var(--cp-red);"></span>进行中 ${currentEvents.length}</span>` : ''}
                            ${futureEvents.length > 0 ? `<span class="cp-stat-item"><span class="cp-stat-dot" style="background:var(--cp-accent);"></span>待执行 ${futureEvents.length}</span>` : ''}
                            ${pastEvents.length > 0 ? `<span class="cp-stat-item"><span class="cp-stat-dot" style="background:var(--cp-muted);"></span>已结束 ${pastEvents.length}</span>` : ''}
                            ${weekendItems.length > 0 && currentEvents.length === 0 && futureEvents.length === 0 ? `<span class="cp-stat-item"><span class="cp-stat-dot" style="background:var(--cp-green);"></span>自由日程</span>` : ''}
                        </div>
                        <span>点击日程填入行动</span>
                    </div>
                </div>
            `;

            const renderEventCard = (ev, flatIdx) => {
                const clickable = ev.state !== 'past';
                const overlaysHtml = Array.isArray(ev.overlays) && ev.overlays.length > 0 ? `
                    <div class="cp-event-overlays">
                        ${ev.overlays.map(ov => `
                            <span class="cp-overlay-chip ${ov.alert ? 'alert' : ''}">
                                ${ov.alert ? '<i class="fas fa-circle-exclamation"></i>' : '<i class="fas fa-tag" style="font-size:9px;opacity:0.8;"></i>'}
                                ${cpEscapeHtml(ov.text)}
                            </span>
                        `).join('')}
                    </div>
                ` : '';

                return `
                    <div class="cp-event-card state-${ev.state} ${ev.isExam ? 'is-exam' : ''} ${clickable ? 'is-clickable' : ''}"
                         ${clickable ? `data-cp-event-idx="${flatIdx}"` : ''}
                         title="${clickable ? '点击填入酒馆输入框' : '该时段已结束'}">
                        <div class="cp-event-bar"></div>
                        <div class="cp-event-main">
                            <div class="cp-event-row-top">
                                <span class="cp-event-time">${cpEscapeHtml(ev.time || '全天')}</span>
                                <span class="cp-event-badges">
                                    ${ev.state === 'current' ? '<span class="cp-mini-badge live">进行中</span>' : ''}
                                    ${ev.isExam ? '<span class="cp-mini-badge exam">考试</span>' : ''}
                                </span>
                            </div>
                            <div class="cp-event-title">${cpEscapeHtml(ev.title)}</div>
                            ${overlaysHtml}
                        </div>
                        ${clickable ? '<div class="cp-event-action-icon"><i class="fas fa-chevron-right"></i></div>' : ''}
                    </div>
                `;
            };

            // 组合时间轴 DOM（保持原顺序，同时把已结束项可折叠、在首个 current 前插入 iOS 红线）
            const pastToggleHtml = (pastEvents.length > 0 && hasActiveOrFuture) ? `
                <button class="cp-past-toggle" id="cp-past-toggle-btn">
                    <span><i class="fas fa-check-double" style="margin-right:6px;"></i>已结束日程（${pastEvents.length} 项）</span>
                    <span>${showPast ? '收起 <i class="fas fa-chevron-up"></i>' : '展开 <i class="fas fa-chevron-down"></i>'}</span>
                </button>
            ` : '';

            let nowDividerInserted = false;
            const timelineParts = [];

            items.forEach((it, idx) => {
                if (it.kind === 'weekend') {
                    const ovHtml = Array.isArray(it.overlays) && it.overlays.length > 0 ? `
                        <div class="cp-weekend-overlays">
                            ${it.overlays.map(ov => `<span class="cp-overlay-chip">${cpEscapeHtml(ov.text)}</span>`).join('')}
                        </div>
                    ` : '';
                    timelineParts.push(`
                        <div class="cp-weekend-card">
                            <span class="cp-weekend-badge">${cpEscapeHtml(it.badge || '自由日程')}</span>
                            <div class="cp-weekend-text">${cpEscapeHtml(it.title)}</div>
                            ${ovHtml}
                        </div>
                    `);
                    return;
                }

                if (it.state === 'past') {
                    if (showPast) timelineParts.push(renderEventCard(it, idx));
                    return;
                }

                if (it.state === 'current' && !nowDividerInserted) {
                    nowDividerInserted = true;
                    timelineParts.push(`
                        <div class="cp-now-divider">
                            <span class="cp-now-divider-dot"></span>
                            <span class="cp-now-divider-line"></span>
                            <span class="cp-now-divider-label">${activeRecord.nowTime ? `当前 · ${cpEscapeHtml(activeRecord.nowTime)}` : '当前时段'}</span>
                        </div>
                    `);
                }
                timelineParts.push(renderEventCard(it, idx));
            });

            // 底部 To-Do & Notes 区域（iOS 提醒事项风格可勾选清单）
            const todoCheckedMap = loadTodoCheckedMap();
            const todos = Array.isArray(activeRecord.todos) ? activeRecord.todos : [];
            const todoSectionTitle = activeRole === 'faculty' ? 'PENDING TASKS · 待处理教务' : 'TO-DO & NOTES · 提醒事项';
            const todoHtml = todos.length > 0 ? `
                <div class="cp-section-head" style="margin-top:2px;">
                    <span class="cp-section-title"><i class="fas fa-list-check"></i>${todoSectionTitle}</span>
                    <span class="cp-section-hint">${todos.filter(t => todoCheckedMap[`${activeRecord.key}::${t.text}`]).length}/${todos.length} 已完成</span>
                </div>
                <div class="cp-todo-card">
                    <div class="cp-todo-list">
                        ${todos.map((td, idx) => {
                            const tdKey = `${activeRecord.key}::${td.text}`;
                            const isDone = Boolean(todoCheckedMap[tdKey]);
                            return `
                                <div class="cp-todo-row ${isDone ? 'done' : ''}" data-cp-todo-idx="${idx}">
                                    <button class="cp-todo-check" data-cp-todo-toggle="${idx}" title="勾选/取消">
                                        ${isDone ? '<i class="fas fa-check"></i>' : ''}
                                    </button>
                                    <div class="cp-todo-text" data-cp-todo-toggle="${idx}">${cpEscapeHtml(td.text)}</div>
                                    <button class="cp-todo-send-btn" data-cp-todo-send="${idx}" title="将此待办填入酒馆输入框">
                                        <i class="fas fa-paper-plane"></i>
                                    </button>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
            ` : (activeRecord.rawNotes ? `
                <div class="cp-section-head" style="margin-top:2px;">
                    <span class="cp-section-title"><i class="fas fa-note-sticky"></i>${todoSectionTitle}</span>
                </div>
                <div class="cp-todo-card">
                    <div style="font-size:12.5px;line-height:1.6;color:var(--cp-sub);white-space:pre-wrap;">${cpEscapeHtml(activeRecord.rawNotes)}</div>
                </div>
            ` : '');

            return `
                ${dateStripHtml}
                ${heroHtml}
                <div class="cp-section-head">
                    <span class="cp-section-title">
                        <i class="fas fa-clock"></i>
                        ${activeRole === 'faculty' ? 'FACULTY ITINERARY · 教务时间轴' : 'DAILY TIMELINE · 今日时间轴'}
                    </span>
                </div>
                ${pastToggleHtml}
                <div class="cp-timeline">
                    ${timelineParts.join('') || '<div class="cp-todo-card" style="text-align:center;color:var(--cp-sub);font-size:12px;">今日暂无排期明细</div>'}
                </div>
                ${todoHtml}
            `;
        };

        const renderPlaceholderTabHtml = (tabKey) => {
            if (tabKey === 'news') {
                return `
                    <div class="cp-empty-card">
                        <div class="cp-empty-icon"><i class="fas fa-newspaper"></i></div>
                        <div class="cp-empty-title">WCMH 校报 · 频道已预留</div>
                        <div class="cp-empty-desc">
                            这里将承载校园周报头条、社团动态与风云人物专访。发来你的校报原格式后，即可直接无缝接入本页。
                        </div>
                        <button class="cp-empty-btn" data-cp-jump-tab="schedule">返回今日日程</button>
                    </div>
                `;
            }
            return `
                <div class="cp-empty-card">
                    <div class="cp-empty-icon"><i class="fas fa-fire"></i></div>
                    <div class="cp-empty-title">校园匿名榜 · 频道已预留</div>
                    <div class="cp-empty-desc">
                        这里将承载校园人气/风云匿名榜单、排名波动与吃瓜热议。发来你的榜单原格式后，即可直接无缝接入本页。
                    </div>
                    <button class="cp-empty-btn" data-cp-jump-tab="schedule">返回今日日程</button>
                </div>
            `;
        };

        const renderCampusApp = (viewport) => {
            // 每次渲染前若尚未同步到记录，尝试从主手机读取一次最新楼层
            if (scheduleRecords.length === 0 && typeof getChatFloorTexts === 'function') {
                syncFromFloors(getChatFloorTexts());
            }

            const curTab = uiState.campusTab || 'schedule';
            const hasStudent = scheduleRecords.some(r => r.role === 'student');
            const hasFaculty = scheduleRecords.some(r => r.role === 'faculty');
            const hasBothRoles = hasStudent && hasFaculty;

            let roleFilter = uiState.campusRoleFilter || 'auto';
            if (roleFilter === 'student' && !hasStudent) roleFilter = 'auto';
            if (roleFilter === 'faculty' && !hasFaculty) roleFilter = 'auto';

            const visibleRecords = roleFilter === 'auto'
                ? scheduleRecords
                : scheduleRecords.filter(r => r.role === roleFilter);

            let activeRecord = null;
            if (visibleRecords.length > 0) {
                activeRecord = visibleRecords.find(r => r.key === uiState.campusSelectedKey)
                    || visibleRecords[visibleRecords.length - 1];
                uiState.campusSelectedKey = activeRecord.key;
            }

            const activeRole = activeRecord
                ? activeRecord.role
                : (roleFilter === 'faculty' ? 'faculty' : 'student');

            const roleLabel = activeRole === 'faculty' ? '教务 · Faculty' : '学生 · Student';

            let bodyHtml = '';
            if (curTab === 'schedule') {
                bodyHtml = renderScheduleTabHtml(activeRecord, visibleRecords, activeRole);
            } else {
                bodyHtml = renderPlaceholderTabHtml(curTab);
            }

            viewport.innerHTML = `
                <div class="cp-container role-${activeRole}">
                    <div class="cp-header">
                        <div class="cp-header-left">
                            <button class="cp-back-btn" id="cp-back-home" title="返回桌面">
                                <i class="fas fa-chevron-left"></i>
                            </button>
                            <div class="cp-brand-wrap">
                                <span class="cp-brand-title">Campus</span>
                                <span class="cp-role-badge">${roleLabel}</span>
                            </div>
                        </div>
                        <div class="cp-header-actions">
                            ${hasBothRoles ? `
                                <button class="cp-icon-btn ${roleFilter !== 'auto' ? 'active' : ''}" id="cp-role-switch-btn" title="切换学生/教务视角">
                                    <i class="fas fa-repeat"></i>
                                    <span>${roleFilter === 'auto' ? '自动' : (roleFilter === 'faculty' ? '教务' : '学生')}</span>
                                </button>
                            ` : ''}
                            <button class="cp-icon-btn" id="cp-resync-btn" title="重新从聊天记录同步日程">
                                <i class="fas fa-rotate"></i>
                            </button>
                        </div>
                    </div>

                    <div class="cp-body scroll-y">
                        ${bodyHtml}
                    </div>

                    <div class="cp-tabbar">
                        <button class="cp-tab-btn ${curTab === 'schedule' ? 'active' : ''}" data-cp-tab="schedule">
                            <i class="fas fa-calendar-week"></i>
                            <span>日程</span>
                        </button>
                        <button class="cp-tab-btn ${curTab === 'news' ? 'active' : ''}" data-cp-tab="news">
                            <i class="fas fa-newspaper"></i>
                            <span>校报</span>
                        </button>
                        <button class="cp-tab-btn ${curTab === 'ranking' ? 'active' : ''}" data-cp-tab="ranking">
                            <i class="fas fa-fire"></i>
                            <span>匿名榜</span>
                        </button>
                    </div>
                </div>
            `;

            // 绑定事件
            viewport.querySelector('#cp-back-home')?.addEventListener('click', () => {
                uiState.currentApp = 'home';
                renderCurrentApp();
            });

            const doResync = () => {
                if (typeof resyncChatHistory === 'function') {
                    resyncChatHistory();
                } else if (typeof getChatFloorTexts === 'function') {
                    syncFromFloors(getChatFloorTexts());
                }
                notifyIsland('📅 Campus 日程已重新同步');
                renderCurrentApp();
            };
            viewport.querySelector('#cp-resync-btn')?.addEventListener('click', doResync);
            viewport.querySelector('#cp-empty-resync-btn')?.addEventListener('click', doResync);

            viewport.querySelector('#cp-role-switch-btn')?.addEventListener('click', () => {
                const order = ['auto', 'student', 'faculty'];
                const curIdx = order.indexOf(uiState.campusRoleFilter || 'auto');
                uiState.campusRoleFilter = order[(curIdx + 1) % order.length];
                uiState.campusSelectedKey = '';
                renderCurrentApp();
            });

            viewport.querySelectorAll('[data-cp-tab]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const nextTab = btn.getAttribute('data-cp-tab');
                    if (nextTab && nextTab !== uiState.campusTab) {
                        uiState.campusTab = nextTab;
                        renderCurrentApp();
                    }
                });
            });

            viewport.querySelectorAll('[data-cp-jump-tab]').forEach(btn => {
                btn.addEventListener('click', () => {
                    uiState.campusTab = btn.getAttribute('data-cp-jump-tab') || 'schedule';
                    renderCurrentApp();
                });
            });

            viewport.querySelectorAll('[data-cp-date-key]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const k = btn.getAttribute('data-cp-date-key');
                    if (k) {
                        uiState.campusSelectedKey = k;
                        renderCurrentApp();
                    }
                });
            });

            viewport.querySelector('#cp-past-toggle-btn')?.addEventListener('click', () => {
                uiState.campusPastExpanded = !uiState.campusPastExpanded;
                renderCurrentApp();
            });

            if (activeRecord) {
                viewport.querySelectorAll('[data-cp-event-idx]').forEach(card => {
                    card.addEventListener('click', () => {
                        const idx = parseInt(card.getAttribute('data-cp-event-idx'), 10);
                        const ev = activeRecord.items[idx];
                        if (!ev || ev.state === 'past') return;
                        const text = buildActionText(activeRecord.role, ev.time, ev.title);
                        fillCampusTextToHostInput(text, `📅 已填入日程：${ev.title}`);
                    });
                });

                viewport.querySelectorAll('[data-cp-todo-toggle]').forEach(el => {
                    el.addEventListener('click', () => {
                        const idx = parseInt(el.getAttribute('data-cp-todo-toggle'), 10);
                        const td = activeRecord.todos[idx];
                        if (!td) return;
                        const map = loadTodoCheckedMap();
                        const tdKey = `${activeRecord.key}::${td.text}`;
                        if (map[tdKey]) delete map[tdKey];
                        else map[tdKey] = true;
                        saveTodoCheckedMap(map);
                        renderCurrentApp();
                    });
                });

                viewport.querySelectorAll('[data-cp-todo-send]').forEach(btn => {
                    btn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const idx = parseInt(btn.getAttribute('data-cp-todo-send'), 10);
                        const td = activeRecord.todos[idx];
                        if (!td) return;
                        const text = buildActionText(activeRecord.role, '', td.text);
                        fillCampusTextToHostInput(text, `📋 已填入待办：${td.text}`);
                    });
                });
            }
        };

        return {
            id: APP_ID,
            render: renderCampusApp,
            onChatSync: (floorTexts) => {
                syncFromFloors(floorTexts);
            },
            onMessageSent: () => {
                lastCampusInsertedText = '';
            },
            onChatChanged: () => {
                scheduleRecords = [];
                lastCampusInsertedText = '';
            },
            getSchedules: () => scheduleRecords,
            cleanup: () => {}
        };
    };

    const moduleDef = {
        id: APP_ID,
        name: 'Campus',
        styleText: STYLE_TEXT,
        init: createCampusApp
    };

    // 注册到全局命名空间（同时兼容主手机动态拉取与外部预加载）
    const targets = [];
    try { if (globalScope) targets.push(globalScope); } catch (e) {}
    try {
        if (typeof window !== 'undefined' && window.parent && window.parent !== globalScope) {
            targets.push(window.parent);
        }
    } catch (e) {}
    targets.forEach((win) => {
        try {
            win.__ST_IOS_PHONE_APPS__ = win.__ST_IOS_PHONE_APPS__ || {};
            win.__ST_IOS_PHONE_APPS__[APP_ID] = moduleDef;
        } catch (e) {}
    });
})(typeof window !== 'undefined' ? window : globalThis);