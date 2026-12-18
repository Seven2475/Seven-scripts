// ============================================================================
// iOS 全景智能终端系统 — 独立应用模块：Campus 校园门户 App
// 仓库路径：https://github.com/Seven2475/Seven-scripts/blob/main/iphone/apps/campus.js
// 三大完整功能模块：
//   - Tab 1: 日程 (Schedule) — 自动兼容学生版 (<日程面板>) 与教职工版 (<日程日期>)
//   - Tab 2: 校报 (News)     — 《The Sharks Tribune》(<wcmh_newspaper>) 官方/传闻/隐秘情报
//   - Tab 3: 匿名榜 (Ranking)— SFW 心动榜 (<cute_poster>) + 地下八卦榜 (<gossip_poster>)
// ============================================================================

(function registerCampusPhoneApp(globalScope) {
    'use strict';

    const APP_ID = 'campus';

    const STYLE_TEXT = `
        /* ====================================================================
           Campus 校园 App 专属样式 (iOS 18 日历 / 校报 / 双风格匿名榜)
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
            --cp-tab-bg: rgba(249, 249, 251, 0.94);

            /* 校报 The Sharks Tribune 配色 */
            --cp-news-bg: #ffffff;
            --cp-news-accent: #2563eb;
            --cp-news-accent-soft: rgba(37, 99, 235, 0.1);
            --cp-news-masthead-bg: linear-gradient(150deg, #0f1f35 0%, #162e4d 100%);
            --cp-news-secret-accent: #2563eb;

            /* SFW 心动榜配色 */
            --cp-cute-bg: #fff9fb;
            --cp-cute-card: #ffffff;
            --cp-cute-accent: #ec5d84;
            --cp-cute-soft: rgba(236, 93, 132, 0.12);
            --cp-cute-border: rgba(236, 93, 132, 0.26);
            --cp-cute-marker: linear-gradient(transparent 58%, rgba(255, 166, 193, 0.52) 58%);

            /* 地下八卦榜配色 */
            --cp-ug-banner: linear-gradient(135deg, #db2777 0%, #7e22ce 100%);
            --cp-ug-accent: #e11d74;
            --cp-ug-neon: #ff2e97;
            --cp-ug-paper: #fffdf8;
            --cp-ug-paper-line: rgba(15, 23, 42, 0.06);
            --cp-ug-comment-bg: #ffe0ec;
            --cp-ug-comment-text: #880e3b;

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
            --cp-tab-bg: rgba(22, 22, 24, 0.94);

            --cp-news-bg: #0f1f35;
            --cp-news-accent: #4da8da;
            --cp-news-accent-soft: rgba(77, 168, 218, 0.16);
            --cp-news-masthead-bg: linear-gradient(150deg, #091424 0%, #122640 100%);
            --cp-news-secret-accent: #60a5fa;

            --cp-cute-bg: #231929;
            --cp-cute-card: #2d2136;
            --cp-cute-accent: #ffa6c9;
            --cp-cute-soft: rgba(255, 166, 201, 0.15);
            --cp-cute-border: rgba(255, 166, 201, 0.28);
            --cp-cute-marker: linear-gradient(transparent 58%, rgba(219, 112, 160, 0.45) 58%);

            --cp-ug-banner: linear-gradient(135deg, #3b0764 0%, #9d174d 100%);
            --cp-ug-accent: #ff4fa3;
            --cp-ug-neon: #ff4fa3;
            --cp-ug-paper: #1a1820;
            --cp-ug-paper-line: rgba(255, 255, 255, 0.06);
            --cp-ug-comment-bg: rgba(219, 39, 119, 0.22);
            --cp-ug-comment-text: #ffc2dc;
        }
        .phone-shell.theme-dark .cp-container.role-faculty {
            --cp-accent: #fb7185;
            --cp-accent-soft: rgba(251, 113, 133, 0.16);
            --cp-accent-border: rgba(251, 113, 133, 0.34);
        }

        /* 顶部导航栏 */
        .cp-header {
            display: grid;
            grid-template-columns: 1fr auto 1fr;
            align-items: center;
            padding: 8px 14px 10px;
            background: var(--ios-bg-secondary);
            border-bottom: 1px solid var(--cp-border);
            gap: 8px;
            flex-shrink: 0;
        }
        .cp-header-left {
            display: flex;
            align-items: center;
            justify-self: start;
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
            justify-content: center;
            justify-self: center;
            gap: 6px;
            min-width: 0;
        }
        .cp-brand-title {
            font-size: 19px;
            font-weight: 850;
            letter-spacing: -0.2px;
            line-height: 1.2;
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
            justify-self: end;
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
            -webkit-overflow-scrolling: touch;
            touch-action: pan-y;
            padding: 12px 13px 18px;
            display: flex;
            flex-direction: column;
            gap: 12px;
        }
        .cp-body > * {
            flex-shrink: 0;
        }
        .cp-body::-webkit-scrollbar { width: 4px; }
        .cp-body::-webkit-scrollbar-thumb {
            background: rgba(120, 120, 128, 0.25);
            border-radius: 4px;
        }

        /* 通用分段控件 (iOS Segmented Control) */
        .cp-segment {
            display: flex;
            background: var(--cp-surface-soft);
            border-radius: 12px;
            padding: 3px;
            gap: 3px;
            flex-shrink: 0;
        }
        .cp-seg-btn {
            flex: 1;
            border: none;
            background: transparent;
            color: var(--cp-sub);
            font-size: 12px;
            font-weight: 750;
            padding: 7px 8px;
            border-radius: 9px;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 5px;
            transition: all 0.18s ease;
        }
        .cp-seg-btn.active {
            background: var(--cp-surface);
            color: var(--cp-text);
            box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08);
        }
        .cp-seg-count {
            font-size: 10px;
            font-weight: 800;
            padding: 1px 5px;
            border-radius: 999px;
            background: var(--cp-surface-soft);
            color: var(--cp-sub);
        }
        .cp-seg-btn.active .cp-seg-count {
            background: var(--cp-accent-soft);
            color: var(--cp-accent);
        }
        .cp-seg-btn.is-cute.active {
            color: var(--cp-cute-accent);
        }
        .cp-seg-btn.is-cute.active .cp-seg-count {
            background: var(--cp-cute-soft);
            color: var(--cp-cute-accent);
        }
        .cp-seg-btn.is-ug.active {
            color: var(--cp-ug-accent);
        }
        .cp-seg-btn.is-ug.active .cp-seg-count {
            background: rgba(225, 29, 116, 0.14);
            color: var(--cp-ug-accent);
        }

        /* 历史期数 / 日期切换条 */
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
            max-width: 240px;
            transition: all 0.16s ease;
        }
        .cp-date-pill > span:first-child {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .cp-date-pill.active {
            background: var(--cp-accent);
            border-color: var(--cp-accent);
            color: #ffffff;
            box-shadow: 0 3px 10px var(--cp-accent-soft);
        }
        .cp-date-pill.is-cute.active {
            background: var(--cp-cute-accent);
            border-color: var(--cp-cute-accent);
            color: #ffffff;
        }
        .cp-date-pill.is-ug.active {
            background: var(--cp-ug-accent);
            border-color: var(--cp-ug-accent);
            color: #ffffff;
        }
        .cp-date-pill-tag {
            font-size: 9px;
            padding: 1px 4px;
            border-radius: 4px;
            background: rgba(255, 255, 255, 0.22);
            flex-shrink: 0;
        }

        /* ================================================================
           TAB 1：日程 (Schedule)
           ================================================================ */
        .cp-hero-card {
            flex-shrink: 0;
            background: var(--cp-surface);
            border: 1px solid var(--cp-border);
            border-radius: 16px;
            padding: 15px 15px 13px;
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
            flex-wrap: wrap;
            gap: 8px 10px;
        }
        .cp-hero-date {
            font-size: 16.5px;
            font-weight: 850;
            line-height: 1.35;
            color: var(--cp-text);
            letter-spacing: -0.25px;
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
            line-height: 1.4;
        }
        .cp-now-chip {
            flex-shrink: 0;
            max-width: 100%;
            display: inline-flex;
            align-items: center;
            gap: 5px;
            padding: 4px 10px;
            border-radius: 999px;
            background: var(--cp-red-soft);
            color: var(--cp-red);
            font-size: 12px;
            font-weight: 800;
            line-height: 1.3;
            font-variant-numeric: tabular-nums;
            white-space: normal;
            word-break: break-word;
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
        .cp-event-card.is-clickable { cursor: pointer; }
        .cp-event-card.is-clickable:hover {
            border-color: var(--cp-accent-border);
            transform: translateY(-1px);
        }
        .cp-event-card.is-clickable:active { transform: scale(0.985); }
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
        .cp-mini-badge.live { background: var(--cp-red); color: #ffffff; }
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
        .cp-event-card.state-current {
            background: linear-gradient(135deg, var(--cp-accent-soft) 0%, var(--cp-surface) 72%);
            border-color: var(--cp-accent-border);
            box-shadow: 0 4px 14px var(--cp-accent-soft);
        }
        .cp-event-card.state-current .cp-event-bar { background: var(--cp-red); }
        .cp-event-card.state-current .cp-event-time { color: var(--cp-red); }
        .cp-event-card.is-exam {
            border-color: rgba(255, 59, 48, 0.35);
            background: linear-gradient(135deg, var(--cp-red-soft) 0%, var(--cp-surface) 75%);
        }
        .cp-event-card.is-exam .cp-event-bar { background: var(--cp-red); }
        .cp-event-card.is-exam .cp-event-title { color: var(--cp-red); }
        .cp-event-card.state-past {
            opacity: 0.56;
            box-shadow: none;
            pointer-events: none;
        }
        .cp-event-card.state-past .cp-event-bar { background: var(--cp-muted); }
        .cp-event-card.state-past .cp-event-time { color: var(--cp-muted); }
        .cp-event-card.state-past .cp-event-title {
            text-decoration: line-through;
            color: var(--cp-sub);
        }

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
        .cp-todo-list { display: flex; flex-direction: column; }
        .cp-todo-subheading {
            font-size: 11px;
            font-weight: 800;
            color: var(--cp-accent);
            letter-spacing: 0.3px;
            padding: 8px 0 3px;
            display: flex;
            align-items: center;
            gap: 5px;
        }
        .cp-todo-subheading:first-child {
            padding-top: 2px;
        }
        .cp-todo-subheading::before {
            content: '';
            width: 3px;
            height: 10px;
            border-radius: 2px;
            background: var(--cp-accent);
            flex-shrink: 0;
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
        }
        .cp-todo-send-btn:hover {
            background: var(--cp-accent-soft);
            color: var(--cp-accent);
        }

        /* ================================================================
           TAB 2：校报 (The Sharks Tribune)
           ================================================================ */
        .cp-tribune-masthead {
            background: var(--cp-news-masthead-bg);
            color: #f8fafc;
            border-radius: 16px;
            padding: 16px 14px 14px;
            text-align: center;
            position: relative;
            box-shadow: var(--cp-shadow);
            border: 1px solid rgba(77, 168, 218, 0.25);
        }
        .cp-tribune-masthead::after {
            content: '';
            display: block;
            width: 56px;
            height: 2px;
            background: #4da8da;
            opacity: 0.7;
            margin: 9px auto 0;
            border-radius: 2px;
        }
        .cp-tribune-eyebrow {
            font-size: 9px;
            font-weight: 700;
            letter-spacing: 2.2px;
            text-transform: uppercase;
            color: #7dd3fc;
            margin-bottom: 4px;
        }
        .cp-tribune-title {
            font-family: Georgia, 'Times New Roman', serif;
            font-size: 22px;
            font-weight: 900;
            letter-spacing: -0.3px;
            line-height: 1.15;
            color: #ffffff;
        }
        .cp-tribune-sub {
            font-family: Georgia, serif;
            font-style: italic;
            font-size: 11px;
            color: rgba(226, 232, 240, 0.78);
            margin-top: 4px;
        }

        /* 官方版文章卡片 */
        .cp-news-list {
            display: flex;
            flex-direction: column;
            gap: 10px;
        }
        .cp-news-article {
            background: var(--cp-news-bg);
            border: 1px solid var(--cp-border);
            border-radius: 15px;
            padding: 14px 15px;
            box-shadow: var(--cp-shadow);
        }
        .cp-news-article.is-lead {
            border-top: 3px solid var(--cp-news-accent);
        }
        .cp-news-meta {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            margin-bottom: 8px;
        }
        .cp-news-tag {
            font-size: 9.5px;
            font-weight: 800;
            letter-spacing: 1.1px;
            text-transform: uppercase;
            color: var(--cp-news-accent);
            background: var(--cp-news-accent-soft);
            padding: 2.5px 8px;
            border-radius: 6px;
        }
        .cp-news-date {
            font-size: 10.5px;
            color: var(--cp-muted);
            font-variant-numeric: tabular-nums;
        }
        .cp-news-headline {
            font-size: 15.5px;
            font-weight: 850;
            line-height: 1.38;
            color: var(--cp-text);
            margin: 0 0 8px 0;
            word-break: break-word;
        }
        .cp-news-article.is-lead .cp-news-headline {
            font-size: 17px;
        }
        .cp-news-body {
            font-size: 12.5px;
            line-height: 1.72;
            color: var(--cp-sub);
            margin: 0;
            white-space: pre-wrap;
            word-break: break-word;
        }

        /* 校报八卦卡片 */
        .cp-gossip-card {
            background: var(--cp-news-bg);
            border: 1px solid var(--cp-border);
            border-radius: 16px;
            padding: 14px 15px;
            box-shadow: var(--cp-shadow);
            display: flex;
            flex-direction: column;
            gap: 8px;
        }
        .cp-gossip-tag {
            align-self: flex-start;
            font-size: 10px;
            font-weight: 800;
            color: var(--cp-news-accent);
            background: var(--cp-news-accent-soft);
            padding: 3px 9px;
            border-radius: 999px;
            letter-spacing: 0.5px;
        }
        .cp-gossip-title {
            font-size: 14.5px;
            font-weight: 800;
            line-height: 1.4;
            color: var(--cp-text);
            margin: 0;
        }
        .cp-gossip-text {
            font-size: 12.5px;
            line-height: 1.68;
            color: var(--cp-sub);
            margin: 0;
            white-space: pre-wrap;
            word-break: break-word;
        }
        .cp-gossip-footer {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            padding-top: 9px;
            border-top: 1px dashed var(--cp-border);
        }
        .cp-gossip-author {
            font-size: 11px;
            font-style: italic;
            color: var(--cp-muted);
        }
        .cp-vote-group {
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .cp-vote-btn {
            border: none;
            background: var(--cp-surface-soft);
            color: var(--cp-sub);
            font-size: 11.5px;
            font-weight: 700;
            padding: 4px 10px;
            border-radius: 999px;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            gap: 4px;
            transition: all 0.15s ease;
        }
        .cp-vote-btn:active { transform: scale(0.93); }
        .cp-vote-btn.active.up {
            background: var(--cp-news-accent-soft);
            color: var(--cp-news-accent);
        }
        .cp-vote-btn.active.down {
            background: var(--cp-red-soft);
            color: var(--cp-red);
        }

        /* 隐秘情报区 (Classified Intel) */
        .cp-secret-zone {
            margin-top: 4px;
            padding-top: 12px;
            border-top: 1px dashed var(--cp-border);
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 10px;
        }
        .cp-secret-trigger {
            border: 1px solid var(--cp-border);
            background: var(--cp-surface);
            color: var(--cp-sub);
            border-radius: 999px;
            padding: 8px 18px;
            font-size: 11px;
            font-weight: 800;
            letter-spacing: 1.2px;
            text-transform: uppercase;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            transition: all 0.18s ease;
        }
        .cp-secret-trigger.revealed {
            border-color: var(--cp-news-secret-accent);
            color: var(--cp-news-secret-accent);
            background: var(--cp-news-accent-soft);
        }
        .cp-secret-list {
            width: 100%;
            display: flex;
            flex-direction: column;
            gap: 8px;
        }
        .cp-secret-entry {
            background: var(--cp-news-bg);
            border: 1px solid var(--cp-border);
            border-left: 3.5px solid var(--cp-news-secret-accent);
            border-radius: 12px;
            padding: 12px 13px;
            box-shadow: var(--cp-shadow);
        }
        .cp-secret-target {
            font-size: 10px;
            font-weight: 800;
            letter-spacing: 1px;
            text-transform: uppercase;
            color: var(--cp-news-secret-accent);
            margin-bottom: 6px;
            display: flex;
            align-items: center;
            gap: 5px;
        }
        .cp-secret-text {
            font-size: 12.5px;
            line-height: 1.65;
            color: var(--cp-text);
            margin: 0;
            white-space: pre-wrap;
            word-break: break-word;
            min-height: 18px;
        }
        .cp-caret {
            display: inline-block;
            color: var(--cp-news-secret-accent);
            font-weight: 900;
            margin-left: 2px;
            animation: cpBlink 0.9s step-end infinite;
        }
        @keyframes cpBlink {
            0%, 100% { opacity: 1; }
            50% { opacity: 0; }
        }

        /* ================================================================
           TAB 3：匿名榜 — SFW 心动榜 & 地下八卦榜
           ================================================================ */
        /* SFW 心动榜卡片 */
        .cp-cute-sheet {
            background: var(--cp-cute-bg);
            border: 1.5px solid var(--cp-cute-border);
            border-radius: 18px;
            padding: 16px 14px;
            box-shadow: var(--cp-shadow);
            display: flex;
            flex-direction: column;
            gap: 12px;
            position: relative;
        }
        .cp-cute-eyebrow {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            align-self: center;
            font-size: 10.5px;
            font-weight: 800;
            color: var(--cp-cute-accent);
            background: var(--cp-cute-soft);
            padding: 3px 10px;
            border-radius: 999px;
        }
        .cp-cute-title {
            text-align: center;
            font-size: 16.5px;
            font-weight: 900;
            line-height: 1.4;
            color: var(--cp-text);
        }
        .cp-cute-title span {
            background: var(--cp-cute-marker);
            padding: 0 6px;
            border-radius: 4px;
            box-decoration-break: clone;
            -webkit-box-decoration-break: clone;
        }
        .cp-cute-list {
            display: flex;
            flex-direction: column;
            gap: 8px;
        }
        .cp-cute-item {
            display: flex;
            align-items: flex-start;
            gap: 9px;
            background: var(--cp-cute-card);
            border: 1px dashed var(--cp-cute-border);
            border-radius: 13px;
            padding: 10px 12px;
            font-size: 12.5px;
            line-height: 1.6;
            color: var(--cp-text);
            word-break: break-word;
        }
        .cp-cute-emoji {
            font-size: 16px;
            line-height: 1.3;
            flex-shrink: 0;
        }
        .cp-cute-name {
            font-weight: 850;
            color: var(--cp-cute-accent);
            margin-right: 5px;
        }
        .cp-cute-extra {
            background: var(--cp-cute-soft);
            border: 1.5px dashed var(--cp-cute-border);
            border-radius: 14px;
            padding: 12px;
            display: flex;
            flex-direction: column;
            gap: 8px;
        }
        .cp-cute-extra-title {
            text-align: center;
            font-size: 13px;
            font-weight: 850;
            color: var(--cp-cute-accent);
        }
        .cp-cute-comment {
            background: var(--cp-cute-card);
            border-left: 3.5px solid var(--cp-cute-accent);
            border-radius: 4px 13px 13px 13px;
            padding: 11px 13px;
            font-size: 12.5px;
            line-height: 1.65;
            font-style: italic;
            color: var(--cp-text);
            white-space: pre-wrap;
            word-break: break-word;
        }

        /* 地下八卦榜卡片 */
        .cp-ug-sheet {
            flex-shrink: 0;
            border-radius: 18px;
            border: 1px solid rgba(236, 72, 153, 0.35);
            box-shadow: var(--cp-shadow);
            background: var(--cp-ug-banner);
            padding: 14px 13px 16px;
            display: flex;
            flex-direction: column;
            gap: 12px;
            position: relative;
        }
        .cp-ug-top {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            color: rgba(255, 255, 255, 0.9);
            font-size: 10.5px;
            font-weight: 800;
            letter-spacing: 0.6px;
        }
        .cp-ug-live-pill {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            background: rgba(0, 0, 0, 0.42);
            padding: 3px 9px;
            border-radius: 999px;
            color: #ffd1e8;
        }
        .cp-ug-title-wrap {
            text-align: center;
        }
        .cp-ug-title {
            display: inline-block;
            background: #0b0b0f;
            color: #ffffff;
            font-size: 16px;
            font-weight: 900;
            line-height: 1.4;
            padding: 7px 12px;
            border-radius: 8px;
            letter-spacing: 0.5px;
            text-shadow: 1.5px 1.5px 0 #ff1493, -1px -1px 0 #22d3ee;
            box-shadow: 3px 3px 0 rgba(0, 0, 0, 0.45);
            word-break: break-word;
        }
        .cp-ug-paper {
            background: var(--cp-ug-paper);
            background-image: repeating-linear-gradient(transparent, transparent 25px, var(--cp-ug-paper-line) 26px);
            color: var(--cp-text);
            border-radius: 12px;
            padding: 14px 13px;
            font-size: 12.5px;
            line-height: 1.75;
            white-space: pre-wrap;
            word-break: break-word;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.18);
        }
        .cp-ug-comment {
            background: var(--cp-ug-comment-bg);
            color: var(--cp-ug-comment-text);
            border-radius: 12px;
            padding: 12px 13px 16px;
            font-size: 12.5px;
            line-height: 1.65;
            font-style: italic;
            font-weight: 600;
            position: relative;
            box-shadow: -3px 3px 0 rgba(255, 46, 151, 0.45);
            white-space: pre-wrap;
            word-break: break-word;
        }
        .cp-ug-comment::after {
            content: 'XOXO';
            position: absolute;
            right: 10px;
            bottom: 4px;
            font-size: 13px;
            font-style: normal;
            font-weight: 900;
            letter-spacing: 1px;
            color: var(--cp-ug-neon);
            opacity: 0.9;
        }

        /* 空状态卡片 */
        .cp-empty-card {
            margin: auto 0;
            background: var(--cp-surface);
            border: 1px solid var(--cp-border);
            border-radius: 18px;
            padding: 24px 18px;
            text-align: center;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 10px;
            box-shadow: var(--cp-shadow);
        }
        .cp-empty-icon {
            width: 50px;
            height: 50px;
            border-radius: 15px;
            background: var(--cp-accent-soft);
            color: var(--cp-accent);
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 21px;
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
            max-width: 265px;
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
            position: relative;
            transition: color 0.15s ease, transform 0.12s ease;
        }
        .cp-tab-btn:active { transform: scale(0.93); }
        .cp-tab-btn i { font-size: 16px; }
        .cp-tab-btn span { font-size: 10px; font-weight: 700; }
        .cp-tab-btn.active { color: var(--cp-accent); }
        .cp-tab-dot {
            position: absolute;
            top: 1px;
            right: calc(50% - 18px);
            min-width: 15px;
            height: 15px;
            padding: 0 4px;
            border-radius: 999px;
            background: var(--cp-red, #ff3b30);
            color: #ffffff;
            font-size: 9px;
            font-weight: 800;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            line-height: 1;
            box-shadow: 0 1px 4px rgba(255, 59, 48, 0.45);
        }
        .cp-seg-unread {
            min-width: 15px;
            height: 15px;
            padding: 0 4px;
            border-radius: 999px;
            background: var(--cp-red, #ff3b30);
            color: #ffffff;
            font-size: 9px;
            font-weight: 800;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            line-height: 1;
            box-shadow: 0 1px 3px rgba(255, 59, 48, 0.4);
        }

        /* 紧凑翻页器（方案一：校报 & 匿名榜共用） */
        .cp-pager-bar {
            display: flex;
            align-items: center;
            gap: 5px;
            padding: 4px;
            border-radius: 13px;
            background: var(--cp-surface);
            border: 1px solid var(--cp-border);
            box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04);
            flex-shrink: 0;
        }
        .cp-pager-bar.is-news { --cp-pg-accent: var(--cp-news-accent); --cp-pg-soft: var(--cp-news-accent-soft); }
        .cp-pager-bar.is-cute { --cp-pg-accent: var(--cp-cute-accent); --cp-pg-soft: var(--cp-cute-soft); }
        .cp-pager-bar.is-ug   { --cp-pg-accent: var(--cp-ug-accent); --cp-pg-soft: rgba(225, 29, 116, 0.14); }
        .cp-pager-nav,
        .cp-pager-star {
            width: 28px;
            height: 28px;
            border-radius: 9px;
            border: none;
            background: var(--cp-surface-soft);
            color: var(--cp-text);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 11px;
            cursor: pointer;
            flex-shrink: 0;
            transition: background 0.15s ease, color 0.15s ease, transform 0.12s ease;
        }
        .cp-pager-nav:active:not(:disabled),
        .cp-pager-star:active { transform: scale(0.92); }
        .cp-pager-nav:disabled {
            opacity: 0.34;
            cursor: default;
        }
        .cp-pager-star {
            color: var(--cp-muted);
        }
        .cp-pager-star.starred {
            background: rgba(245, 158, 11, 0.15);
            color: #f59e0b;
        }
        .cp-pager-center {
            flex: 1;
            min-width: 0;
            height: 28px;
            border: none;
            border-radius: 9px;
            background: var(--cp-pg-soft, var(--cp-accent-soft));
            color: var(--cp-text);
            padding: 0 9px;
            display: flex;
            align-items: center;
            gap: 6px;
            cursor: pointer;
            transition: filter 0.15s ease, transform 0.12s ease;
        }
        .cp-pager-center:active { transform: scale(0.98); }
        .cp-pager-idx {
            font-size: 10px;
            font-weight: 800;
            color: var(--cp-pg-accent, var(--cp-accent));
            font-variant-numeric: tabular-nums;
            flex-shrink: 0;
        }
        .cp-pager-title {
            flex: 1;
            min-width: 0;
            font-size: 11.5px;
            font-weight: 750;
            color: var(--cp-text);
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            text-align: left;
        }
        .cp-pager-caret {
            font-size: 10px;
            color: var(--cp-pg-accent, var(--cp-accent));
            flex-shrink: 0;
        }

        /* 往期归档抽屉（支持搜索 & 收藏） */
        @keyframes cpSlideUp {
            from { transform: translateY(22px); opacity: 0; }
            to { transform: translateY(0); opacity: 1; }
        }
        .cp-archive-overlay {
            position: absolute;
            inset: 0;
            z-index: 40;
            background: rgba(15, 23, 42, 0.48);
            backdrop-filter: blur(4px);
            -webkit-backdrop-filter: blur(4px);
            display: flex;
            flex-direction: column;
            justify-content: flex-end;
        }
        .cp-archive-sheet {
            max-height: 82%;
            background: var(--cp-surface);
            color: var(--cp-text);
            border-radius: 20px 20px 0 0;
            border-top: 1px solid var(--cp-border);
            box-shadow: 0 -10px 30px rgba(0, 0, 0, 0.22);
            display: flex;
            flex-direction: column;
            overflow: hidden;
            animation: cpSlideUp 0.2s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .cp-archive-sheet.is-news { --cp-ar-accent: var(--cp-news-accent); --cp-ar-soft: var(--cp-news-accent-soft); }
        .cp-archive-sheet.is-cute { --cp-ar-accent: var(--cp-cute-accent); --cp-ar-soft: var(--cp-cute-soft); }
        .cp-archive-sheet.is-ug   { --cp-ar-accent: var(--cp-ug-accent); --cp-ar-soft: rgba(225, 29, 116, 0.14); }
        .cp-archive-handle {
            width: 36px;
            height: 4px;
            border-radius: 999px;
            background: var(--cp-border);
            margin: 8px auto 2px;
            flex-shrink: 0;
        }
        .cp-archive-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 8px 14px 8px;
            flex-shrink: 0;
        }
        .cp-archive-title-wrap {
            display: flex;
            align-items: center;
            gap: 7px;
            min-width: 0;
        }
        .cp-archive-title {
            font-size: 14.5px;
            font-weight: 850;
            color: var(--cp-text);
        }
        .cp-archive-total {
            font-size: 10.5px;
            font-weight: 750;
            color: var(--cp-ar-accent, var(--cp-accent));
            background: var(--cp-ar-soft, var(--cp-accent-soft));
            padding: 2px 7px;
            border-radius: 999px;
        }
        .cp-archive-close {
            width: 26px;
            height: 26px;
            border-radius: 999px;
            border: none;
            background: var(--cp-surface-soft);
            color: var(--cp-sub);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 12px;
            cursor: pointer;
        }
        .cp-archive-close:active { transform: scale(0.92); }
        .cp-archive-controls {
            padding: 0 14px 10px;
            display: flex;
            flex-direction: column;
            gap: 8px;
            border-bottom: 1px solid var(--cp-border);
            flex-shrink: 0;
        }
        .cp-archive-search-wrap {
            display: flex;
            align-items: center;
            gap: 7px;
            background: var(--cp-surface-soft);
            border: 1px solid transparent;
            border-radius: 11px;
            padding: 6px 10px;
            transition: border-color 0.15s ease;
        }
        .cp-archive-search-wrap:focus-within {
            border-color: var(--cp-ar-accent, var(--cp-accent));
        }
        .cp-archive-search-wrap i {
            font-size: 11.5px;
            color: var(--cp-muted);
            flex-shrink: 0;
        }
        .cp-archive-search-input {
            flex: 1;
            min-width: 0;
            border: none;
            outline: none;
            background: transparent;
            color: var(--cp-text);
            font-size: 12.5px;
            font-family: inherit;
            user-select: text;
            -webkit-user-select: text;
        }
        .cp-archive-search-input::placeholder {
            color: var(--cp-muted);
        }
        .cp-archive-clear-btn {
            border: none;
            background: transparent;
            color: var(--cp-muted);
            font-size: 12px;
            padding: 0 2px;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
        }
        .cp-archive-filters {
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .cp-archive-filter-btn {
            border: 1px solid var(--cp-border);
            background: transparent;
            color: var(--cp-sub);
            border-radius: 999px;
            padding: 4px 10px;
            font-size: 11px;
            font-weight: 700;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            gap: 4px;
            transition: all 0.15s ease;
        }
        .cp-archive-filter-btn.active {
            background: var(--cp-ar-accent, var(--cp-accent));
            border-color: var(--cp-ar-accent, var(--cp-accent));
            color: #ffffff;
        }
        .cp-archive-list {
            flex: 1;
            min-height: 0;
            overflow-y: auto;
            -webkit-overflow-scrolling: touch;
            touch-action: pan-y;
            padding: 10px 12px 18px;
            display: flex;
            flex-direction: column;
            gap: 7px;
        }
        .cp-archive-list > * { flex-shrink: 0; }
        .cp-archive-row {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 10px 11px;
            border-radius: 13px;
            background: var(--cp-bg);
            border: 1px solid var(--cp-border);
            cursor: pointer;
            text-align: left;
            transition: border-color 0.15s ease, background 0.15s ease, transform 0.12s ease;
        }
        .cp-archive-row:active { transform: scale(0.985); }
        .cp-archive-row.active {
            border-color: var(--cp-ar-accent, var(--cp-accent));
            background: var(--cp-ar-soft, var(--cp-accent-soft));
        }
        .cp-archive-row-main {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 3px;
        }
        .cp-archive-row-meta {
            display: flex;
            align-items: center;
            gap: 5px;
            flex-wrap: wrap;
        }
        .cp-archive-num {
            font-size: 10px;
            font-weight: 850;
            color: var(--cp-ar-accent, var(--cp-accent));
            font-variant-numeric: tabular-nums;
        }
        .cp-archive-pill {
            font-size: 9px;
            font-weight: 800;
            padding: 1px 5px;
            border-radius: 5px;
            background: var(--cp-surface-soft);
            color: var(--cp-sub);
        }
        .cp-archive-pill.is-latest {
            background: var(--cp-ar-soft, var(--cp-accent-soft));
            color: var(--cp-ar-accent, var(--cp-accent));
        }
        .cp-archive-pill.is-current {
            background: var(--cp-ar-accent, var(--cp-accent));
            color: #ffffff;
        }
        .cp-archive-row-title {
            font-size: 12.5px;
            font-weight: 800;
            color: var(--cp-text);
            line-height: 1.35;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .cp-archive-row-snippet {
            font-size: 11px;
            color: var(--cp-sub);
            line-height: 1.4;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .cp-archive-row-star {
            width: 30px;
            height: 30px;
            border-radius: 9px;
            border: none;
            background: transparent;
            color: var(--cp-muted);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 13px;
            cursor: pointer;
            flex-shrink: 0;
        }
        .cp-archive-row-star.starred {
            color: #f59e0b;
        }
        .cp-archive-empty {
            text-align: center;
            padding: 28px 14px;
            font-size: 12px;
            color: var(--cp-sub);
            line-height: 1.6;
        }

        /* 顶栏快捷操作按钮 */
        .cp-icon-btn.is-icon-only {
            width: 28px;
            padding: 0;
            justify-content: center;
        }
        .cp-icon-btn.cp-quick-btn {
            background: var(--cp-accent-soft);
            color: var(--cp-accent);
            border-color: var(--cp-accent-border);
        }
        .cp-icon-btn.cp-quick-btn.is-cute {
            background: var(--cp-cute-soft);
            color: var(--cp-cute-accent);
            border-color: var(--cp-cute-border);
        }
        .cp-icon-btn.cp-quick-btn.is-ug {
            background: rgba(225, 29, 116, 0.14);
            color: var(--cp-ug-accent);
            border-color: rgba(225, 29, 116, 0.3);
        }
        .cp-empty-actions {
            margin-top: 4px;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-wrap: wrap;
            gap: 8px;
        }
        .cp-empty-actions .cp-empty-btn {
            margin-top: 0;
        }
        .cp-empty-btn.is-secondary {
            background: var(--cp-surface-soft);
            color: var(--cp-text);
        }

        /* 匿名榜单发起抽屉 */
        .cp-board-body {
            padding: 10px 14px 18px;
            display: flex;
            flex-direction: column;
            gap: 10px;
            overflow-y: auto;
            -webkit-overflow-scrolling: touch;
        }
        .cp-board-list {
            display: flex;
            flex-direction: column;
            gap: 8px;
        }
        .cp-board-card {
            background: var(--cp-bg);
            border: 1px solid var(--cp-border);
            border-radius: 14px;
            overflow: hidden;
            transition: border-color 0.16s ease, background 0.16s ease;
        }
        .cp-board-card.expanded {
            border-color: var(--cp-ar-accent, var(--cp-accent));
            background: var(--cp-ar-soft, var(--cp-accent-soft));
        }
        .cp-board-card-head {
            width: 100%;
            border: none;
            background: transparent;
            color: var(--cp-text);
            padding: 11px 12px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            cursor: pointer;
            text-align: left;
            font-family: inherit;
        }
        .cp-board-card-head:active { opacity: 0.78; }
        .cp-board-card-left {
            display: flex;
            align-items: center;
            gap: 9px;
            min-width: 0;
        }
        .cp-board-emoji {
            font-size: 17px;
            line-height: 1;
            flex-shrink: 0;
        }
        .cp-board-name {
            font-size: 13.5px;
            font-weight: 800;
            color: var(--cp-text);
        }
        .cp-board-card-right {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            flex-shrink: 0;
            font-size: 11px;
            color: var(--cp-muted);
        }
        .cp-board-direct-tag {
            font-size: 10px;
            font-weight: 750;
            padding: 2px 7px;
            border-radius: 999px;
            background: var(--cp-ar-soft, var(--cp-accent-soft));
            color: var(--cp-ar-accent, var(--cp-accent));
        }
        .cp-board-options {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 6px;
            padding: 0 10px 10px;
        }
        .cp-board-opt-btn {
            border: 1px solid var(--cp-border);
            background: var(--cp-surface);
            color: var(--cp-text);
            border-radius: 10px;
            padding: 8px 6px;
            font-size: 11.5px;
            font-weight: 750;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 4px;
            white-space: nowrap;
            transition: transform 0.12s ease, border-color 0.15s ease, color 0.15s ease;
        }
        .cp-board-opt-btn:hover {
            border-color: var(--cp-ar-accent, var(--cp-accent));
            color: var(--cp-ar-accent, var(--cp-accent));
        }
        .cp-board-opt-btn:active { transform: scale(0.95); }
        .cp-board-tip {
            font-size: 11px;
            color: var(--cp-muted);
            text-align: center;
            line-height: 1.5;
            padding-top: 2px;
        }
    `;

    // =========================================================================
    // 通用文本处理工具
    // =========================================================================
    const cpEscapeHtml = (str) => {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    };

    const cpNormalizeTextBlock = (raw) => {
        return String(raw == null ? '' : raw)
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&amp;/g, '&')
            .trim();
    };

    const cpStableHash = (str) => {
        let h = 2166136261;
        const s = String(str || '');
        for (let i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return h >>> 0;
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

    // =========================================================================
    // 1. 日程数据解析器（学生版 <日程面板> + 教职工版 <日程日期>）
    // =========================================================================
    const parseStudentTimeline = (rawText, nowStr) => {
        const nowMin = cpParseMinutes(nowStr);
        const lines = cpNormalizeTextBlock(rawText)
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

    const parseFacultyTimeline = (rawText, nowStr) => {
        const nowMin = cpParseMinutes(nowStr);
        const lines = cpNormalizeTextBlock(rawText)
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

            items.push({
                kind: 'event',
                time,
                title: cleanTitle || title || '教务安排',
                state,
                isExam,
                overlays: note ? [{ text: note, alert: state === 'current' }] : []
            });
        });

        return items;
    };

    const TODO_HEADING_KEYWORDS = [
        '今日待办', '待办事项', '今日提醒', '提醒事项', '重要提醒', '注意事项',
        '近期重要日期', '重要日期', '近期重要日程', '重要日程', '近期活动',
        '温馨提示', '备忘事项', '备忘录', '备忘', '教务待办', '待处理教务',
        '待处理事项', '作业提醒', '作业与提醒', '特别提醒', '今日备忘',
        'to-do', 'todo', 'to-do & notes', 'notes', 'reminders', 'pending tasks',
        'upcoming dates', 'important dates', 'key dates'
    ];

    const isEmptyPlaceholderText = (text) => /^(?:无|暂无|暂无事项|暂无待办|暂无提醒|暂无重要日期|暂无近期重要日期|暂无近期安排|没有|none|n\/a|-|—|——)$/i.test(String(text || '').trim());

    const matchTodoHeadingLine = (line) => {
        const stripped = String(line || '')
            .replace(/^[\s\-*•·☐□\[\]()（）【】📌📝📋⚠️🔔✨💡🔖📅📆🗓️⏰⭐>]+/, '')
            .trim();
        if (!stripped) return null;

        // 1) 整行就是一个标题，如「今日待办：」「【提醒事项】」「📌 提醒事项」
        const pureLabel = stripped
            .replace(/[\s*】\]）)「」『』]+$/g, '')
            .replace(/[:：—–-]+$/g, '')
            .trim();
        const pureLower = pureLabel.toLowerCase();
        if (TODO_HEADING_KEYWORDS.includes(pureLower)) {
            return { heading: pureLabel, rest: '' };
        }

        // 2) 标题 + 冒号 + 同行内容，如「提醒事项：下午放学去体育馆」
        const colonMatch = stripped.match(/^([^:：]{1,18})[:：]\s*(.+)$/);
        if (colonMatch) {
            const left = colonMatch[1]
                .replace(/^[\s*【\[（(「『]+|[\s*】\]）)」』]+$/g, '')
                .trim();
            const right = colonMatch[2].trim();
            if (TODO_HEADING_KEYWORDS.includes(left.toLowerCase())) {
                return { heading: left, rest: right };
            }
        }
        return null;
    };

    const parseTodoLines = (rawNotes) => {
        const rawLines = cpNormalizeTextBlock(rawNotes)
            .split(/\r?\n/)
            .map(s => s.trim())
            .filter(Boolean);

        const entries = [];
        rawLines.forEach((line) => {
            // 跳过纯分割线
            if (/^[-_=—–~·*•]{3,}$/.test(line)) return;

            const headHit = matchTodoHeadingLine(line);
            if (headHit) {
                entries.push({ kind: 'heading', text: headHit.heading });
                if (headHit.rest && !isEmptyPlaceholderText(headHit.rest)) {
                    const cleanedRest = headHit.rest.replace(/^(?:[-•*·]|☐|□|\[\s?\]|\d+[.、)])\s*/, '').trim();
                    if (cleanedRest && !isEmptyPlaceholderText(cleanedRest)) {
                        entries.push({ kind: 'item', text: cleanedRest });
                    }
                }
                return;
            }

            const cleaned = line.replace(/^(?:[-•*·]|☐|□|\[\s?\]|\d+[.、)])\s*/, '').trim();
            const finalText = cleaned || line;
            if (!finalText || isEmptyPlaceholderText(finalText)) return;
            entries.push({ kind: 'item', text: finalText });
        });

        // 清理空标题（如果某个标题下面紧跟另一个标题或已到末尾且没有实际待办项，则不显示）
        const pruned = [];
        for (let i = 0; i < entries.length; i++) {
            const cur = entries[i];
            if (cur.kind === 'heading') {
                const next = entries[i + 1];
                if (!next || next.kind === 'heading') continue;
            }
            pruned.push(Object.assign({}, cur, { idx: pruned.length }));
        }
        return pruned;
    };

    const extractSchedulesFromFloors = (floorTexts) => {
        const list = Array.isArray(floorTexts) ? floorTexts : [];
        const studentRe = /<日程面板>([\s\S]*?)<\/日程面板>/g;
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
                const oldIdx = orderedKeys.indexOf(key);
                if (oldIdx >= 0) orderedKeys.splice(oldIdx, 1);
                orderedKeys.push(key);
            }
            byKey[key] = Object.assign({}, rec, { key, date: normDate, order: seq++ });
        };

        list.forEach((rawFloor, floorIdx) => {
            const text = String(rawFloor || '');
            if (!text) return;
            const hits = [];

            let m;
            studentRe.lastIndex = 0;
            while ((m = studentRe.exec(text)) !== null) {
                const block = m[1] || '';
                const pickTag = (tagName) => {
                    const tm = block.match(new RegExp(`<${tagName}>([\\s\\S]*?)<\/${tagName}>`));
                    return tm ? tm[1].trim() : '';
                };
                const date = pickTag('日期');
                const subtitle = pickTag('阶段');
                const nowTime = pickTag('时间');
                const rawTimeline = pickTag('时间轴');
                const rawFooter = pickTag('底栏');
                const rawKeyDates = pickTag('近期重要日期') || pickTag('重要日期');
                if (!date && !rawTimeline && !rawFooter && !rawKeyDates) continue;
                const rawNotes = rawKeyDates
                    ? (rawFooter ? `${rawFooter}\n近期重要日期：\n${rawKeyDates}` : `近期重要日期：\n${rawKeyDates}`)
                    : rawFooter;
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
                        rawNotes: cpNormalizeTextBlock(rawNotes)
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
                        rawNotes: cpNormalizeTextBlock(rawNotes)
                    }
                });
            }

            hits.sort((a, b) => a.pos - b.pos).forEach(h => upsertRecord(h.record));
        });

        return orderedKeys.map(k => byKey[k]);
    };

    // =========================================================================
    // 2. 校报解析器 (<wcmh_newspaper>) — Official / Gossip / Secret
    // =========================================================================
    const extractNewsSection = (text, name) => {
        const re = new RegExp(`\\[${name}\\]([\\s\\S]*?)(?=\\[Official\\]|\\[Gossip\\]|\\[Secret\\]|$)`, 'i');
        const m = String(text || '').match(re);
        return m ? m[1].trim() : '';
    };

    const parseNewsEntries = (sectionText) => {
        const lines = cpNormalizeTextBlock(sectionText).split(/\r?\n/);
        const results = [];
        lines.forEach((rawLine) => {
            const line = rawLine.trim();
            if (line.startsWith('[') && line.endsWith(']')) {
                const parts = line.slice(1, -1).split('|').map(s => s.trim());
                if (parts.length > 1) results.push(parts);
            }
        });
        return results;
    };

    const extractNewspapersFromFloors = (floorTexts) => {
        const list = Array.isArray(floorTexts) ? floorTexts : [];
        const newsRe = /<wcmh_newspaper>\s*([\s\S]*?)(?:<\/wcmh_newspaper>|$)/gi;
        const issues = [];
        const seenFp = new Set();

        list.forEach((rawFloor, floorIdx) => {
            const text = String(rawFloor || '');
            if (!text || text.toLowerCase().indexOf('<wcmh_newspaper>') === -1) return;
            newsRe.lastIndex = 0;
            let m;
            while ((m = newsRe.exec(text)) !== null) {
                const rawBody = (m[1] || '').trim();
                if (!rawBody) continue;
                const fp = cpStableHash(rawBody).toString(36);
                if (seenFp.has(fp)) continue;
                seenFp.add(fp);

                const official = parseNewsEntries(extractNewsSection(rawBody, 'Official')).map(p => ({
                    type: p[0] || 'Notice',
                    title: p[1] || 'Untitled',
                    body: p[2] || '',
                    date: p[3] || ''
                }));
                const gossip = parseNewsEntries(extractNewsSection(rawBody, 'Gossip')).map((p, idx) => {
                    const title = p[1] || 'Untitled';
                    const body = p[2] || '';
                    const seed = cpStableHash(`${fp}:${idx}:${title}`);
                    return {
                        id: `${fp}_g_${idx}`,
                        tag: p[0] || 'Rumor',
                        title,
                        body,
                        author: p[3] || 'Anonymous',
                        baseUp: (seed % 45) + 6,
                        baseDown: ((seed >>> 8) % 8)
                    };
                });
                const secrets = parseNewsEntries(extractNewsSection(rawBody, 'Secret')).map(p => ({
                    target: p[0] || 'Unknown',
                    text: p.length > 2 ? p.slice(1).join(' | ') : (p[1] || '')
                }));

                if (official.length === 0 && gossip.length === 0 && secrets.length === 0) continue;

                const issueDate = (official.find(a => a.date) && official.find(a => a.date).date) || `第 ${issues.length + 1} 期`;
                issues.push({
                    id: `news_${issues.length}_${fp}`,
                    issueNo: issues.length + 1,
                    label: issueDate,
                    floorIdx,
                    official,
                    gossip,
                    secrets
                });
            }
        });

        return issues;
    };

    // =========================================================================
    // 3. 匿名榜单解析器（SFW 心动榜 <cute_poster> + 地下榜 <gossip_poster>）
    // =========================================================================
    const parseCuteListLines = (rawText) => {
        const emojis = ['🌸', '🍓', '🎀', '✨', '🐾', '🍒', '🐰'];
        return cpNormalizeTextBlock(rawText)
            .split(/\r?\n/)
            .map(l => l.trim())
            .filter(Boolean)
            .map((line, idx) => {
                const splitMatch = line.match(/^([^:：\-—]+)[:：\-—]\s*(.+)$/);
                return {
                    emoji: emojis[idx % emojis.length],
                    name: splitMatch ? splitMatch[1].trim() : '',
                    reason: splitMatch ? splitMatch[2].trim() : line
                };
            });
    };

    const extractRankingsFromFloors = (floorTexts) => {
        const list = Array.isArray(floorTexts) ? floorTexts : [];
        const cuteRe = /<cute_poster>\s*<榜单标题>([\s\S]*?)<\/榜单标题>\s*<榜单内容>([\s\S]*?)<\/榜单内容>\s*(?:<附加环节>([\s\S]*?)<\/附加环节>\s*)?<结语点评>([\s\S]*?)<\/结语点评>\s*<\/cute_poster>/gi;
        const gossipRe = /<gossip_poster>\s*<榜单标题>([\s\S]*?)<\/榜单标题>\s*<榜单内容>([\s\S]*?)<\/榜单内容>\s*<恶俗点评>([\s\S]*?)<\/恶俗点评>\s*<\/gossip_poster>/gi;

        const sfwPosters = [];
        const undergroundPosters = [];
        const seenSfw = new Set();
        const seenUg = new Set();
        let latestKind = '';

        list.forEach((rawFloor, floorIdx) => {
            const text = String(rawFloor || '');
            if (!text) return;

            const hits = [];
            let m;

            cuteRe.lastIndex = 0;
            while ((m = cuteRe.exec(text)) !== null) {
                hits.push({
                    kind: 'sfw',
                    pos: m.index,
                    title: cpNormalizeTextBlock(m[1]),
                    contentRaw: cpNormalizeTextBlock(m[2]),
                    extraRaw: cpNormalizeTextBlock(m[3] || ''),
                    comment: cpNormalizeTextBlock(m[4])
                });
            }

            gossipRe.lastIndex = 0;
            while ((m = gossipRe.exec(text)) !== null) {
                hits.push({
                    kind: 'underground',
                    pos: m.index,
                    title: cpNormalizeTextBlock(m[1]),
                    content: cpNormalizeTextBlock(m[2]),
                    comment: cpNormalizeTextBlock(m[3])
                });
            }

            hits.sort((a, b) => a.pos - b.pos).forEach(h => {
                if (h.kind === 'sfw') {
                    const fp = cpStableHash(`${h.title}|${h.contentRaw}|${h.comment}`).toString(36);
                    if (seenSfw.has(fp)) return;
                    seenSfw.add(fp);
                    const extraItems = (h.extraRaw && h.extraRaw !== 'undefined' && h.extraRaw.length > 2)
                        ? parseCuteListLines(h.extraRaw)
                        : [];
                    sfwPosters.push({
                        id: `sfw_${sfwPosters.length}_${fp}`,
                        indexNo: sfwPosters.length + 1,
                        floorIdx,
                        title: h.title || '校园匿名心动榜',
                        items: parseCuteListLines(h.contentRaw),
                        extraItems,
                        comment: h.comment
                    });
                    latestKind = 'sfw';
                } else {
                    const fp = cpStableHash(`${h.title}|${h.content}|${h.comment}`).toString(36);
                    if (seenUg.has(fp)) return;
                    seenUg.add(fp);
                    undergroundPosters.push({
                        id: `ug_${undergroundPosters.length}_${fp}`,
                        indexNo: undergroundPosters.length + 1,
                        floorIdx,
                        title: h.title || 'WCMH 地下匿名榜',
                        content: h.content,
                        comment: h.comment
                    });
                    latestKind = 'underground';
                }
            });
        });

        return { sfw: sfwPosters, underground: undergroundPosters, latestKind };
    };

    // =========================================================================
    // Campus App 主工厂
    // =========================================================================
    const createCampusApp = (ctx) => {
        const {
            hostWin,
            hostDoc,
            shadow,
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

        const styleId = 'st-phone-app-style-campus';
        if (shadow && !shadow.getElementById(styleId)) {
            const stEl = hostDoc.createElement('style');
            stEl.id = styleId;
            stEl.textContent = STYLE_TEXT;
            shadow.appendChild(stEl);
        }

        const TODO_STORAGE_PREFIX = 'st_phone_campus_todo_v1::';
        const VOTE_STORAGE_PREFIX = 'st_phone_campus_vote_v1::';
        const READ_STORAGE_PREFIX = 'st_phone_campus_read_v1::';
        const STAR_STORAGE_PREFIX = 'st_phone_campus_star_v1::';

        let scheduleRecords = [];
        let newspaperIssues = [];
        let rankingData = { sfw: [], underground: [], latestKind: '' };
        let lastCampusInsertedText = '';

        // 匿名榜单快捷发起配置（SFW / NSFW）
        const CAMPUS_BOARD_CATALOG = {
            SFW: [
                {
                    id: 'angel',
                    emoji: '💍',
                    label: '天使榜',
                    options: [
                        { emoji: '🚹', label: '好男孩榜', boardName: '好男孩榜', gender: '' },
                        { emoji: '🚺', label: '好女孩榜', boardName: '好女孩榜', gender: '' },
                        { emoji: '🔀', label: '混合天使榜', boardName: '好男孩/好女孩混合榜', gender: '' }
                    ]
                },
                {
                    id: 'love',
                    emoji: '💕',
                    label: '看TA恋爱榜',
                    options: [
                        { emoji: '🚹', label: '男榜', boardName: '最想看TA恋爱榜', gender: '男榜' },
                        { emoji: '🚺', label: '女榜', boardName: '最想看TA恋爱榜', gender: '女榜' },
                        { emoji: '🔀', label: '混合榜', boardName: '最想看TA恋爱榜', gender: '混合榜' }
                    ]
                },
                {
                    id: 'funny',
                    emoji: '🍉',
                    label: '随机搞笑榜',
                    options: [
                        { emoji: '🚹', label: '男榜', boardName: '随机可爱搞笑榜', gender: '男榜' },
                        { emoji: '🚺', label: '女榜', boardName: '随机可爱搞笑榜', gender: '女榜' },
                        { emoji: '🔀', label: '混合榜', boardName: '随机可爱搞笑榜', gender: '混合榜' }
                    ]
                }
            ],
            NSFW: [
                {
                    id: 'exp',
                    emoji: '👀',
                    label: '性爱经验榜',
                    options: [
                        { emoji: '🚹', label: '男榜', boardName: '性爱经验排行榜', gender: '男榜' },
                        { emoji: '🚺', label: '女榜', boardName: '性爱经验排行榜', gender: '女榜' },
                        { emoji: '🔀', label: '混合榜', boardName: '性爱经验排行榜', gender: '混合榜' }
                    ]
                },
                {
                    id: 'eat',
                    emoji: '🍑',
                    label: '全校必吃榜',
                    options: [
                        { emoji: '🚹', label: '男榜', boardName: '全校必吃榜', gender: '男榜' },
                        { emoji: '🚺', label: '女榜', boardName: '全校必吃榜', gender: '女榜' },
                        { emoji: '🔀', label: '混合榜', boardName: '全校必吃榜', gender: '混合榜' }
                    ]
                },
                {
                    id: 'size',
                    emoji: '🍆',
                    label: '尺寸排行榜',
                    direct: { boardName: '尺寸排行榜', gender: '男榜' }
                }
            ]
        };

        // 校报 & 匿名榜局部视图状态（独立在模块内部，无需改动主手机 uiState）
        const localView = {
            newsSubTab: 'official',      // 'official' | 'gossip'
            newsSelectedId: '',
            secretRevealedIds: {},       // { issueId: true }
            secretTypedIds: {},          // { issueId: true } 已完成过打字机动画
            rankingSubTab: '',           // ''(auto) | 'sfw' | 'underground'
            sfwSelectedId: '',
            ugSelectedId: '',
            archiveKind: '',             // '' | 'news' | 'sfw' | 'underground'
            archiveQuery: '',
            archiveFilter: 'all',        // 'all' | 'starred'
            boardDrawerOpen: false,      // 是否展开匿名榜单发起抽屉
            boardDrawerCat: 'SFW',       // 'SFW' | 'NSFW'
            boardDrawerExpandedId: ''    // 当前展开选项的榜单 id
        };

        let activeTypingToken = 0;
        let entryGuardUntil = 0;
        const isEntryGuarded = () => Date.now() < entryGuardUntil;

        const getChatKeySafe = () => {
            try {
                if (typeof getCurrentChatKey === 'function') return getCurrentChatKey() || 'default_chat';
            } catch (e) {}
            return 'default_chat';
        };

        const loadChatJsonMap = (prefix) => {
            try {
                const raw = localStorage.getItem(prefix + getChatKeySafe());
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (parsed && typeof parsed === 'object') return parsed;
                }
            } catch (e) {}
            return {};
        };

        const saveChatJsonMap = (prefix, map) => {
            try {
                localStorage.setItem(prefix + getChatKeySafe(), JSON.stringify(map || {}));
            } catch (e) {}
        };

        // 已读状态持久化（按聊天隔离）：校报点进即清，匿名榜按心动/地下分栏细粒度消红点
        const loadReadState = () => {
            const raw = loadChatJsonMap(READ_STORAGE_PREFIX);
            return {
                news: (raw.news && typeof raw.news === 'object') ? raw.news : {},
                sfw: (raw.sfw && typeof raw.sfw === 'object') ? raw.sfw : {},
                underground: (raw.underground && typeof raw.underground === 'object') ? raw.underground : {}
            };
        };

        const markCategoryRead = (kind, list) => {
            if (!['news', 'sfw', 'underground'].includes(kind)) return false;
            const arr = Array.isArray(list) ? list : [];
            if (arr.length === 0) return false;
            const state = loadReadState();
            let changed = false;
            arr.forEach((item) => {
                if (item && item.id && !state[kind][item.id]) {
                    state[kind][item.id] = 1;
                    changed = true;
                }
            });
            if (changed) saveChatJsonMap(READ_STORAGE_PREFIX, state);
            return changed;
        };

        const getUnreadCounts = () => {
            const state = loadReadState();
            const news = (newspaperIssues || []).filter(n => n && n.id && !state.news[n.id]).length;
            const sfw = (rankingData.sfw || []).filter(p => p && p.id && !state.sfw[p.id]).length;
            const underground = (rankingData.underground || []).filter(p => p && p.id && !state.underground[p.id]).length;
            const ranking = sfw + underground;
            return { news, sfw, underground, ranking, total: news + ranking };
        };

        const resolveEffectiveRankingSubTab = () => {
            const sfwList = rankingData.sfw || [];
            const ugList = rankingData.underground || [];
            let subTab = localView.rankingSubTab;
            if (!subTab) {
                subTab = rankingData.latestKind || (sfwList.length > 0 ? 'sfw' : 'underground');
            }
            if (subTab === 'sfw' && sfwList.length === 0 && ugList.length > 0) subTab = 'underground';
            if (subTab === 'underground' && ugList.length === 0 && sfwList.length > 0) subTab = 'sfw';
            return subTab;
        };

        // 收藏夹持久化（按聊天隔离，校报与匿名榜共用）
        const toggleItemStar = (itemId) => {
            if (!itemId) return false;
            const map = loadChatJsonMap(STAR_STORAGE_PREFIX);
            if (map[itemId]) {
                delete map[itemId];
                saveChatJsonMap(STAR_STORAGE_PREFIX, map);
                return false;
            }
            map[itemId] = 1;
            saveChatJsonMap(STAR_STORAGE_PREFIX, map);
            return true;
        };

        // 统一提取归档列表元信息（用于翻页条、归档列表展示与全文搜索）
        const getArchiveMetaForItem = (kind, item) => {
            if (kind === 'news') {
                const lead = (item.official && item.official[0] && item.official[0].title)
                    || (item.gossip && item.gossip[0] && item.gossip[0].title)
                    || item.label
                    || `第 ${item.issueNo} 期`;
                const counts = [];
                if (item.official && item.official.length) counts.push(`公告 ${item.official.length}`);
                if (item.gossip && item.gossip.length) counts.push(`传闻 ${item.gossip.length}`);
                if (item.secrets && item.secrets.length) counts.push(`绝密 ${item.secrets.length}`);
                const pagerTitle = item.label && item.label !== `第 ${item.issueNo} 期`
                    ? `第${item.issueNo}期 · ${item.label}`
                    : `第${item.issueNo}期 · ${lead}`;
                const searchBlob = [
                    `第${item.issueNo}期`,
                    item.label,
                    ...(item.official || []).map(a => `${a.type} ${a.title} ${a.body} ${a.date}`),
                    ...(item.gossip || []).map(g => `${g.tag} ${g.title} ${g.body} ${g.author}`),
                    ...(item.secrets || []).map(s => `${s.target} ${s.text}`)
                ].join(' ').toLowerCase();
                return {
                    id: item.id,
                    numLabel: `第 ${item.issueNo} 期`,
                    pagerTitle,
                    rowTitle: lead,
                    snippet: `${item.label ? item.label + ' · ' : ''}${counts.join(' · ') || '校园专刊'}`,
                    searchBlob
                };
            }
            if (kind === 'sfw') {
                const names = (item.items || []).map(it => it.name || it.reason).filter(Boolean).slice(0, 3);
                const snippet = names.length > 0
                    ? names.join(' / ')
                    : (item.comment || '校园匿名心动投递');
                const searchBlob = [
                    `#${item.indexNo}`,
                    `第${item.indexNo}期`,
                    item.title,
                    ...(item.items || []).map(it => `${it.name} ${it.reason}`),
                    ...(item.extraItems || []).map(it => `${it.name} ${it.reason}`),
                    item.comment
                ].join(' ').toLowerCase();
                return {
                    id: item.id,
                    numLabel: `#${item.indexNo}`,
                    pagerTitle: `#${item.indexNo} ${item.title}`,
                    rowTitle: item.title || '校园匿名心动榜',
                    snippet,
                    searchBlob
                };
            }
            // underground
            const firstLine = String(item.content || '').split(/\r?\n/).map(s => s.trim()).find(Boolean) || item.comment || 'WCMH 地下八卦推送';
            const searchBlob = [
                `#${item.indexNo}`,
                `第${item.indexNo}期`,
                item.title,
                item.content,
                item.comment
            ].join(' ').toLowerCase();
            return {
                id: item.id,
                numLabel: `#${item.indexNo}`,
                pagerTitle: `#${item.indexNo} ${item.title}`,
                rowTitle: item.title || 'WCMH 地下匿名榜',
                snippet: firstLine,
                searchBlob
            };
        };

        const renderPagerBarHtml = (kind, list, activeItem, starMap) => {
            if (!Array.isArray(list) || list.length <= 1 || !activeItem) return '';
            const curIdx = list.findIndex(x => x.id === activeItem.id);
            const safeIdx = curIdx >= 0 ? curIdx : list.length - 1;
            const meta = getArchiveMetaForItem(kind, activeItem);
            const isStarred = Boolean(starMap && starMap[activeItem.id]);
            const themeCls = kind === 'news' ? 'is-news' : (kind === 'sfw' ? 'is-cute' : 'is-ug');
            return `
                <div class="cp-pager-bar ${themeCls}">
                    <button class="cp-pager-nav" data-cp-page-kind="${kind}" data-cp-page-step="-1" ${safeIdx <= 0 ? 'disabled' : ''} title="上一期（更早）">
                        <i class="fas fa-chevron-left"></i>
                    </button>
                    <button class="cp-pager-center" data-cp-open-archive="${kind}" title="查看全部往期归档与搜索">
                        <span class="cp-pager-idx">${safeIdx + 1}/${list.length}</span>
                        <span class="cp-pager-title">${cpEscapeHtml(meta.pagerTitle)}</span>
                        <i class="fas fa-chevron-down cp-pager-caret"></i>
                    </button>
                    <button class="cp-pager-star ${isStarred ? 'starred' : ''}" data-cp-star-id="${cpEscapeHtml(activeItem.id)}" title="${isStarred ? '取消收藏' : '收藏本期'}">
                        <i class="${isStarred ? 'fas' : 'far'} fa-star"></i>
                    </button>
                    <button class="cp-pager-nav" data-cp-page-kind="${kind}" data-cp-page-step="1" ${safeIdx >= list.length - 1 ? 'disabled' : ''} title="下一期（更新）">
                        <i class="fas fa-chevron-right"></i>
                    </button>
                </div>
            `;
        };

        const getArchiveListByKind = (kind) => {
            if (kind === 'news') return newspaperIssues || [];
            if (kind === 'sfw') return rankingData.sfw || [];
            if (kind === 'underground') return rankingData.underground || [];
            return [];
        };

        const getSelectedIdByKind = (kind) => {
            if (kind === 'news') return localView.newsSelectedId;
            if (kind === 'sfw') return localView.sfwSelectedId;
            if (kind === 'underground') return localView.ugSelectedId;
            return '';
        };

        const setSelectedIdByKind = (kind, id) => {
            if (kind === 'news') localView.newsSelectedId = id;
            else if (kind === 'sfw') localView.sfwSelectedId = id;
            else if (kind === 'underground') localView.ugSelectedId = id;
        };

        const renderArchiveListItemsHtml = (kind, queryText, filterMode) => {
            const list = getArchiveListByKind(kind);
            const starMap = loadChatJsonMap(STAR_STORAGE_PREFIX);
            const selectedId = getSelectedIdByKind(kind);
            const latestId = list.length > 0 ? list[list.length - 1].id : '';
            const q = String(queryText || '').trim().toLowerCase();

            const reversed = list.slice().reverse();
            const filtered = reversed.filter((item) => {
                if (filterMode === 'starred' && !starMap[item.id]) return false;
                if (q) {
                    const meta = getArchiveMetaForItem(kind, item);
                    if (meta.searchBlob.indexOf(q) === -1) return false;
                }
                return true;
            });

            if (filtered.length === 0) {
                if (filterMode === 'starred' && !q) {
                    return `<div class="cp-archive-empty"><i class="far fa-star" style="font-size:20px;display:block;margin-bottom:6px;opacity:0.6;"></i>还没有收藏过任何期数<br>点击翻页条或右侧星标即可加入收藏</div>`;
                }
                return `<div class="cp-archive-empty"><i class="fas fa-magnifying-glass" style="font-size:18px;display:block;margin-bottom:6px;opacity:0.55;"></i>没有找到包含「${cpEscapeHtml(queryText.trim())}」的往期记录</div>`;
            }

            return filtered.map((item) => {
                const meta = getArchiveMetaForItem(kind, item);
                const isLatest = item.id === latestId;
                const isCurrent = item.id === selectedId;
                const isStarred = Boolean(starMap[item.id]);
                return `
                    <div class="cp-archive-row ${isCurrent ? 'active' : ''}" data-cp-archive-select="${cpEscapeHtml(item.id)}">
                        <div class="cp-archive-row-main">
                            <div class="cp-archive-row-meta">
                                <span class="cp-archive-num">${cpEscapeHtml(meta.numLabel)}</span>
                                ${isLatest ? '<span class="cp-archive-pill is-latest">最新</span>' : ''}
                                ${isCurrent ? '<span class="cp-archive-pill is-current">当前</span>' : ''}
                            </div>
                            <div class="cp-archive-row-title">${cpEscapeHtml(meta.rowTitle)}</div>
                            <div class="cp-archive-row-snippet">${cpEscapeHtml(meta.snippet)}</div>
                        </div>
                        <button class="cp-archive-row-star ${isStarred ? 'starred' : ''}" data-cp-archive-star="${cpEscapeHtml(item.id)}" title="${isStarred ? '取消收藏' : '收藏'}">
                            <i class="${isStarred ? 'fas' : 'far'} fa-star"></i>
                        </button>
                    </div>
                `;
            }).join('');
        };

        const renderArchiveDrawerHtml = () => {
            const kind = localView.archiveKind;
            if (!kind) return '';
            const list = getArchiveListByKind(kind);
            if (list.length === 0) return '';
            const starMap = loadChatJsonMap(STAR_STORAGE_PREFIX);
            const starredCount = list.filter(it => Boolean(starMap[it.id])).length;
            const themeCls = kind === 'news' ? 'is-news' : (kind === 'sfw' ? 'is-cute' : 'is-ug');
            const titleText = kind === 'news'
                ? '📰 校报往期归档'
                : (kind === 'sfw' ? '💌 心动榜往期归档' : '💋 地下榜往期归档');
            const q = localView.archiveQuery || '';
            const filterMode = localView.archiveFilter === 'starred' ? 'starred' : 'all';

            return `
                <div class="cp-archive-overlay" id="cp-archive-overlay">
                    <div class="cp-archive-sheet ${themeCls}" id="cp-archive-sheet">
                        <div class="cp-archive-handle"></div>
                        <div class="cp-archive-head">
                            <div class="cp-archive-title-wrap">
                                <span class="cp-archive-title">${titleText}</span>
                                <span class="cp-archive-total">共 ${list.length} 期</span>
                            </div>
                            <button class="cp-archive-close" id="cp-archive-close-btn" title="关闭归档">
                                <i class="fas fa-xmark"></i>
                            </button>
                        </div>
                        <div class="cp-archive-controls">
                            <div class="cp-archive-search-wrap">
                                <i class="fas fa-magnifying-glass"></i>
                                <input type="text" class="cp-archive-search-input" id="cp-archive-search-input" value="${cpEscapeHtml(q)}" placeholder="搜索标题、人名或正文关键词…" autocomplete="off" />
                                <button class="cp-archive-clear-btn" id="cp-archive-clear-btn" style="${q ? '' : 'display:none;'}" title="清空搜索">
                                    <i class="fas fa-circle-xmark"></i>
                                </button>
                            </div>
                            <div class="cp-archive-filters" id="cp-archive-filters">
                                <button class="cp-archive-filter-btn ${filterMode === 'all' ? 'active' : ''}" data-cp-archive-filter="all">
                                    全部 (${list.length})
                                </button>
                                <button class="cp-archive-filter-btn ${filterMode === 'starred' ? 'active' : ''}" data-cp-archive-filter="starred" id="cp-archive-star-filter-btn">
                                    <i class="fas fa-star"></i> 已收藏 (${starredCount})
                                </button>
                            </div>
                        </div>
                        <div class="cp-archive-list scroll-y" id="cp-archive-list">
                            ${renderArchiveListItemsHtml(kind, q, filterMode)}
                        </div>
                    </div>
                </div>
            `;
        };

        const syncFromFloors = (floorTexts) => {
            // 1) 日程
            const prevLatestSchKey = scheduleRecords.length > 0 ? scheduleRecords[scheduleRecords.length - 1].key : '';
            scheduleRecords = extractSchedulesFromFloors(floorTexts);
            const nextLatestSchKey = scheduleRecords.length > 0 ? scheduleRecords[scheduleRecords.length - 1].key : '';
            if (nextLatestSchKey && nextLatestSchKey !== prevLatestSchKey) {
                uiState.campusSelectedKey = nextLatestSchKey;
            } else if (uiState.campusSelectedKey && !scheduleRecords.some(r => r.key === uiState.campusSelectedKey)) {
                uiState.campusSelectedKey = nextLatestSchKey || '';
            }

            // 2) 校报
            const prevLatestNewsId = newspaperIssues.length > 0 ? newspaperIssues[newspaperIssues.length - 1].id : '';
            newspaperIssues = extractNewspapersFromFloors(floorTexts);
            const nextLatestNewsId = newspaperIssues.length > 0 ? newspaperIssues[newspaperIssues.length - 1].id : '';
            if (nextLatestNewsId && nextLatestNewsId !== prevLatestNewsId) {
                localView.newsSelectedId = nextLatestNewsId;
            } else if (localView.newsSelectedId && !newspaperIssues.some(n => n.id === localView.newsSelectedId)) {
                localView.newsSelectedId = nextLatestNewsId || '';
            }

            // 3) 匿名榜单
            const prevSfwId = rankingData.sfw.length > 0 ? rankingData.sfw[rankingData.sfw.length - 1].id : '';
            const prevUgId = rankingData.underground.length > 0 ? rankingData.underground[rankingData.underground.length - 1].id : '';
            rankingData = extractRankingsFromFloors(floorTexts);
            const nextSfwId = rankingData.sfw.length > 0 ? rankingData.sfw[rankingData.sfw.length - 1].id : '';
            const nextUgId = rankingData.underground.length > 0 ? rankingData.underground[rankingData.underground.length - 1].id : '';

            if (nextSfwId && nextSfwId !== prevSfwId) {
                localView.sfwSelectedId = nextSfwId;
                if (uiState.campusTab !== 'ranking') localView.rankingSubTab = '';
            } else if (localView.sfwSelectedId && !rankingData.sfw.some(p => p.id === localView.sfwSelectedId)) {
                localView.sfwSelectedId = nextSfwId || '';
            }
            if (nextUgId && nextUgId !== prevUgId) {
                localView.ugSelectedId = nextUgId;
                if (uiState.campusTab !== 'ranking') localView.rankingSubTab = '';
            } else if (localView.ugSelectedId && !rankingData.underground.some(p => p.id === localView.ugSelectedId)) {
                localView.ugSelectedId = nextUgId || '';
            }
        };

        if (typeof getChatFloorTexts === 'function') {
            syncFromFloors(getChatFloorTexts());
        }

        const safeEscapeForST = (str) => {
            if (typeof escapeForST === 'function') return escapeForST(str);
            if (typeof str !== 'string') return str;
            return str.replace(/(\\+)?([|{}])/g, (match, slashes, char) => {
                const s = slashes || '';
                return s + s + '\\' + char;
            });
        };

        const fillCampusTextToHostInput = (text, toastMsg, options) => {
            const appendOnly = Boolean(options && options.appendOnly);
            const ta = typeof getHostTextarea === 'function' ? getHostTextarea() : null;
            if (ta && typeof writeHostTextarea === 'function') {
                let val = ta.value || '';
                if (!appendOnly && lastCampusInsertedText && val.includes(lastCampusInsertedText)) {
                    val = val.replace(lastCampusInsertedText, () => text);
                } else if (val.trim()) {
                    val = val.replace(/\s+$/, '') + '\n' + text;
                } else {
                    val = text;
                }
                writeHostTextarea(ta, val);
                lastCampusInsertedText = appendOnly ? '' : text;
                try {
                    ta.scrollTop = ta.scrollHeight;
                } catch (e) {}
                notifyIsland(toastMsg || '📅 已将日程填入酒馆输入框');
                return true;
            }
            if (typeof triggerSlash === 'function') {
                let currentText = '';
                try {
                    const fallbackTa = (hostDoc && hostDoc.getElementById('send_textarea')) || null;
                    if (fallbackTa) currentText = fallbackTa.value || '';
                } catch (e) {}
                const finalText = currentText.trim()
                    ? `${currentText.replace(/\s+$/, '')}\n${text}`
                    : text;
                const escaped = safeEscapeForST(finalText);
                triggerSlash(`/setinput ${escaped}`);
                lastCampusInsertedText = appendOnly ? '' : text;
                notifyIsland(toastMsg || '📅 已将日程填入输入框');
                return true;
            }
            notifyIsland('⚠️ 未找到酒馆输入框');
            return false;
        };

        const triggerBoardCommand = (boardName, gender, category) => {
            const genderText = gender ? `（${gender}）` : '';
            const promptMsg = category === 'SFW'
                ? `[系统提示：{{user}}手机收到了校园匿名论坛推送。请立即中断常规叙事，根据设定规则生成SFW榜单【${boardName}${genderText}】。必须严格使用<cute_poster>标签格式输出榜单内容及结语点评。]`
                : `[系统提示：{{user}}手机收到了校园匿名论坛推送。请立即中断常规叙事，根据设定规则生成NSFW榜单【${boardName}${genderText}】。必须严格使用<gossip_poster>标签格式输出榜单内容及恶俗点评。]`;

            localView.boardDrawerOpen = false;
            localView.boardDrawerExpandedId = '';
            fillCampusTextToHostInput(
                promptMsg,
                `🔥 已追加榜单指令：${boardName}${genderText}`,
                { appendOnly: true }
            );
            renderCurrentApp();
        };

        const renderBoardDrawerHtml = () => {
            if (!localView.boardDrawerOpen) return '';
            const cat = localView.boardDrawerCat === 'NSFW' ? 'NSFW' : 'SFW';
            const themeCls = cat === 'NSFW' ? 'is-ug' : 'is-cute';
            const boards = CAMPUS_BOARD_CATALOG[cat] || [];
            return `
                <div class="cp-archive-overlay" id="cp-board-overlay">
                    <div class="cp-archive-sheet ${themeCls}" id="cp-board-sheet">
                        <div class="cp-archive-handle"></div>
                        <div class="cp-archive-head">
                            <div class="cp-archive-title-wrap">
                                <span class="cp-archive-title">🔥 发起匿名榜单</span>
                                <span class="cp-archive-total">${cat}</span>
                            </div>
                            <button class="cp-archive-close" id="cp-board-close-btn" title="关闭">
                                <i class="fas fa-xmark"></i>
                            </button>
                        </div>
                        <div class="cp-board-body scroll-y">
                            <div class="cp-segment">
                                <button class="cp-seg-btn is-cute ${cat === 'SFW' ? 'active' : ''}" data-cp-board-cat="SFW">
                                    <span>😇 SFW 心动榜</span>
                                </button>
                                <button class="cp-seg-btn is-ug ${cat === 'NSFW' ? 'active' : ''}" data-cp-board-cat="NSFW">
                                    <span>😈 NSFW 地下榜</span>
                                </button>
                            </div>
                            <div class="cp-board-list">
                                ${boards.map((b) => {
                                    const isDirect = Boolean(b.direct);
                                    const isExpanded = !isDirect && localView.boardDrawerExpandedId === b.id;
                                    return `
                                        <div class="cp-board-card ${isExpanded ? 'expanded' : ''}">
                                            <button class="cp-board-card-head" data-cp-board-toggle="${b.id}">
                                                <span class="cp-board-card-left">
                                                    <span class="cp-board-emoji">${b.emoji}</span>
                                                    <span class="cp-board-name">${cpEscapeHtml(b.label)}</span>
                                                </span>
                                                <span class="cp-board-card-right">
                                                    ${isDirect
                                                        ? '<span class="cp-board-direct-tag">直出男榜</span><i class="fas fa-paper-plane"></i>'
                                                        : `<i class="fas fa-chevron-${isExpanded ? 'up' : 'down'}"></i>`}
                                                </span>
                                            </button>
                                            ${isExpanded && Array.isArray(b.options) ? `
                                                <div class="cp-board-options">
                                                    ${b.options.map((opt, oIdx) => `
                                                        <button class="cp-board-opt-btn" data-cp-board-id="${b.id}" data-cp-board-opt="${oIdx}">
                                                            <span>${opt.emoji}</span>
                                                            <span>${cpEscapeHtml(opt.label)}</span>
                                                        </button>
                                                    `).join('')}
                                                </div>
                                            ` : ''}
                                        </div>
                                    `;
                                }).join('')}
                            </div>
                            <div class="cp-board-tip">选择后将追加至酒馆输入框，确认后手动发送即可</div>
                        </div>
                    </div>
                </div>
            `;
        };

        const buildActionText = (role, timeStr, title) => {
            const prefix = timeStr ? `${timeStr} ` : '';
            if (role === 'faculty') {
                return `${prefix}{{user}}去执行教职工安排：${title}`;
            }
            return `${prefix}{{user}}去执行日程：${title}`;
        };

        // ---------------------------------------------------------------------
        // Tab 1 视图：日程
        // ---------------------------------------------------------------------
        const renderScheduleTabHtml = (activeRecord, visibleRecords, activeRole) => {
            if (!activeRecord) {
                return `
                    <div class="cp-empty-card">
                        <div class="cp-empty-icon"><i class="fas fa-calendar-day"></i></div>
                        <div class="cp-empty-title">暂无校园日程数据</div>
                        <div class="cp-empty-desc">
                            Campus 会自动读取对话中的<b>学生日程</b>（&lt;日程面板&gt;）与<b>教职工日程</b>（&lt;日程日期&gt;），并按当前剧情时间自动标注进行中与待办事项。
                        </div>
                        <div class="cp-empty-actions">
                            <button class="cp-empty-btn" data-cp-quick-action="schedule">
                                <i class="fas fa-calendar-plus" style="margin-right:5px;"></i>查看日程
                            </button>
                            <button class="cp-empty-btn is-secondary" id="cp-empty-resync-btn">
                                <i class="fas fa-rotate" style="margin-right:5px;"></i>同步记录
                            </button>
                        </div>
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

            const dateStripHtml = visibleRecords.length > 1 ? `
                <div class="cp-date-strip">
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

            const todoCheckedMap = loadChatJsonMap(TODO_STORAGE_PREFIX);
            const todos = Array.isArray(activeRecord.todos) ? activeRecord.todos : [];
            const actionableTodos = todos.filter(t => t.kind !== 'heading');
            const doneTodoCount = actionableTodos.filter(t => todoCheckedMap[`${activeRecord.key}::${t.text}`]).length;
            const todoSectionTitle = activeRole === 'faculty' ? 'PENDING TASKS · 待处理教务' : 'TO-DO & NOTES · 提醒事项';
            const todoHtml = actionableTodos.length > 0 ? `
                <div class="cp-section-head" style="margin-top:2px;">
                    <span class="cp-section-title"><i class="fas fa-list-check"></i>${todoSectionTitle}</span>
                    <span class="cp-section-hint">${doneTodoCount}/${actionableTodos.length} 已完成</span>
                </div>
                <div class="cp-todo-card">
                    <div class="cp-todo-list">
                        ${todos.map((td, idx) => {
                            if (td.kind === 'heading') {
                                return `<div class="cp-todo-subheading">${cpEscapeHtml(td.text)}</div>`;
                            }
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

        // ---------------------------------------------------------------------
        // Tab 2 视图：校报 《The Sharks Tribune》
        // ---------------------------------------------------------------------
        const renderNewsTabHtml = () => {
            if (newspaperIssues.length === 0) {
                return `
                    <div class="cp-empty-card">
                        <div class="cp-empty-icon"><i class="fas fa-newspaper"></i></div>
                        <div class="cp-empty-title">暂无《The Sharks Tribune》校报</div>
                        <div class="cp-empty-desc">
                            Campus 会自动抓取对话中的 <b>&lt;wcmh_newspaper&gt;</b> 校报内容，分为官方公告（Bulletin）、校园传闻（Gossip）与隐秘情报（Classified Intel）。
                        </div>
                        <div class="cp-empty-actions">
                            <button class="cp-empty-btn" data-cp-quick-action="news">
                                <i class="fas fa-newspaper" style="margin-right:5px;"></i>查看校报
                            </button>
                            <button class="cp-empty-btn is-secondary" id="cp-empty-resync-btn">
                                <i class="fas fa-rotate" style="margin-right:5px;"></i>同步记录
                            </button>
                        </div>
                    </div>
                `;
            }

            const activeIssue = newspaperIssues.find(n => n.id === localView.newsSelectedId)
                || newspaperIssues[newspaperIssues.length - 1];
            localView.newsSelectedId = activeIssue.id;

            const subTab = localView.newsSubTab === 'gossip' ? 'gossip' : 'official';
            const voteMap = loadChatJsonMap(VOTE_STORAGE_PREFIX);
            const isSecretOpen = Boolean(localView.secretRevealedIds[activeIssue.id]);
            const isSecretAlreadyTyped = Boolean(localView.secretTypedIds[activeIssue.id]);

            const starMap = loadChatJsonMap(STAR_STORAGE_PREFIX);
            const issueStripHtml = renderPagerBarHtml('news', newspaperIssues, activeIssue, starMap);

            const segHtml = `
                <div class="cp-segment">
                    <button class="cp-seg-btn ${subTab === 'official' ? 'active' : ''}" data-cp-news-sub="official">
                        <i class="fas fa-bullhorn"></i>
                        <span>官方公告</span>
                        <span class="cp-seg-count">${activeIssue.official.length}</span>
                    </button>
                    <button class="cp-seg-btn ${subTab === 'gossip' ? 'active' : ''}" data-cp-news-sub="gossip">
                        <i class="fas fa-comment-dots"></i>
                        <span>传闻八卦</span>
                        <span class="cp-seg-count">${activeIssue.gossip.length + (activeIssue.secrets.length > 0 ? '+' : '')}</span>
                    </button>
                </div>
            `;

            let feedHtml = '';
            if (subTab === 'official') {
                if (activeIssue.official.length > 0) {
                    feedHtml = `
                        <div class="cp-news-list">
                            ${activeIssue.official.map((art, idx) => `
                                <div class="cp-news-article ${idx === 0 ? 'is-lead' : ''}">
                                    <div class="cp-news-meta">
                                        <span class="cp-news-tag">${cpEscapeHtml(art.type)}</span>
                                        ${art.date ? `<span class="cp-news-date">${cpEscapeHtml(art.date)}</span>` : ''}
                                    </div>
                                    <h3 class="cp-news-headline">${cpEscapeHtml(art.title)}</h3>
                                    <p class="cp-news-body">${cpEscapeHtml(art.body)}</p>
                                </div>
                            `).join('')}
                        </div>
                    `;
                } else {
                    feedHtml = `<div class="cp-todo-card" style="text-align:center;color:var(--cp-sub);font-size:12px;padding:24px 12px;">本期暂无官方公告</div>`;
                }
            } else {
                const gossipListHtml = activeIssue.gossip.length > 0
                    ? activeIssue.gossip.map((g) => {
                        const userVote = voteMap[g.id] || '';
                        const upNum = g.baseUp + (userVote === 'up' ? 1 : 0);
                        const downNum = g.baseDown + (userVote === 'down' ? 1 : 0);
                        return `
                            <div class="cp-gossip-card">
                                <span class="cp-gossip-tag">${cpEscapeHtml(g.tag)}</span>
                                <h4 class="cp-gossip-title">${cpEscapeHtml(g.title)}</h4>
                                <p class="cp-gossip-text">${cpEscapeHtml(g.body)}</p>
                                <div class="cp-gossip-footer">
                                    <span class="cp-gossip-author">— ${cpEscapeHtml(g.author)}</span>
                                    <div class="cp-vote-group">
                                        <button class="cp-vote-btn up ${userVote === 'up' ? 'active' : ''}" data-cp-vote-id="${cpEscapeHtml(g.id)}" data-cp-vote-dir="up">
                                            <i class="fas fa-fire"></i>
                                            <span>${upNum}</span>
                                        </button>
                                        <button class="cp-vote-btn down ${userVote === 'down' ? 'active' : ''}" data-cp-vote-id="${cpEscapeHtml(g.id)}" data-cp-vote-dir="down">
                                            <i class="fas fa-thumbs-down"></i>
                                            <span>${downNum}</span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        `;
                    }).join('')
                    : `<div class="cp-todo-card" style="text-align:center;color:var(--cp-sub);font-size:12px;padding:24px 12px;">本期暂无校园传闻</div>`;

                const secretZoneHtml = activeIssue.secrets.length > 0 ? `
                    <div class="cp-secret-zone">
                        <button class="cp-secret-trigger ${isSecretOpen ? 'revealed' : ''}" id="cp-secret-toggle-btn">
                            <i class="fas ${isSecretOpen ? 'fa-unlock' : 'fa-lock'}"></i>
                            <span>${isSecretOpen ? 'Redact · 收起绝密' : `Classified Intel · 绝密情报 (${activeIssue.secrets.length})`}</span>
                        </button>
                        ${isSecretOpen ? `
                            <div class="cp-secret-list" id="cp-secret-list">
                                ${activeIssue.secrets.map((sec, idx) => `
                                    <div class="cp-secret-entry">
                                        <div class="cp-secret-target">
                                            <i class="fas fa-triangle-exclamation"></i>
                                            <span>TARGET: ${cpEscapeHtml(sec.target)}</span>
                                        </div>
                                        <p class="cp-secret-text" data-cp-secret-idx="${idx}">${isSecretAlreadyTyped ? cpEscapeHtml(sec.text) : ''}</p>
                                    </div>
                                `).join('')}
                            </div>
                        ` : ''}
                    </div>
                ` : '';

                feedHtml = `
                    <div class="cp-news-list">
                        ${gossipListHtml}
                    </div>
                    ${secretZoneHtml}
                `;
            }

            return {
                html: `${issueStripHtml}${segHtml}${feedHtml}`,
                activeIssue
            };
        };

        // ---------------------------------------------------------------------
        // Tab 3 视图：匿名榜（SFW 心动榜 + 地下八卦榜）
        // ---------------------------------------------------------------------
        const renderRankingTabHtml = (unreadCounts) => {
            const sfwList = rankingData.sfw || [];
            const ugList = rankingData.underground || [];

            if (sfwList.length === 0 && ugList.length === 0) {
                return `
                    <div class="cp-empty-card">
                        <div class="cp-empty-icon"><i class="fas fa-fire"></i></div>
                        <div class="cp-empty-title">暂无匿名榜单推送</div>
                        <div class="cp-empty-desc">
                            Campus 会自动收录全校<b>心动榜</b>（&lt;cute_poster&gt;）与<b>地下八卦榜</b>（&lt;gossip_poster&gt;），并完整保留历期榜单供随时翻看。
                        </div>
                        <div class="cp-empty-actions">
                            <button class="cp-empty-btn" data-cp-quick-action="ranking">
                                <i class="fas fa-fire" style="margin-right:5px;"></i>发起匿名榜单
                            </button>
                            <button class="cp-empty-btn is-secondary" id="cp-empty-resync-btn">
                                <i class="fas fa-rotate" style="margin-right:5px;"></i>同步记录
                            </button>
                        </div>
                    </div>
                `;
            }

            // 自动选中有内容的默认分栏
            const subTab = resolveEffectiveRankingSubTab();
            const starMap = loadChatJsonMap(STAR_STORAGE_PREFIX);
            const sfwUnread = unreadCounts ? unreadCounts.sfw : 0;
            const ugUnread = unreadCounts ? unreadCounts.underground : 0;

            const segHtml = `
                <div class="cp-segment">
                    <button class="cp-seg-btn is-cute ${subTab === 'sfw' ? 'active' : ''}" data-cp-rank-sub="sfw">
                        <span>💌 心动榜</span>
                        <span class="cp-seg-count">${sfwList.length}</span>
                        ${sfwUnread > 0 ? `<span class="cp-seg-unread">${sfwUnread > 99 ? '99+' : sfwUnread}</span>` : ''}
                    </button>
                    <button class="cp-seg-btn is-ug ${subTab === 'underground' ? 'active' : ''}" data-cp-rank-sub="underground">
                        <span>💋 地下榜</span>
                        <span class="cp-seg-count">${ugList.length}</span>
                        ${ugUnread > 0 ? `<span class="cp-seg-unread">${ugUnread > 99 ? '99+' : ugUnread}</span>` : ''}
                    </button>
                </div>
            `;

            if (subTab === 'sfw') {
                if (sfwList.length === 0) {
                    return `
                        ${segHtml}
                        <div class="cp-empty-card">
                            <div class="cp-empty-icon" style="background:var(--cp-cute-soft);color:var(--cp-cute-accent);">💌</div>
                            <div class="cp-empty-title">暂未收到心动榜投递</div>
                            <div class="cp-empty-desc">目前还没有 &lt;cute_poster&gt; 心动榜单记录，可以先切到右侧查看地下榜。</div>
                        </div>
                    `;
                }

                const poster = sfwList.find(p => p.id === localView.sfwSelectedId) || sfwList[sfwList.length - 1];
                localView.sfwSelectedId = poster.id;

                const stripHtml = renderPagerBarHtml('sfw', sfwList, poster, starMap);

                const renderCuteRows = (arr) => arr.map(it => `
                    <div class="cp-cute-item">
                        <span class="cp-cute-emoji">${it.emoji}</span>
                        <div style="flex:1;min-width:0;">
                            ${it.name ? `<span class="cp-cute-name">${cpEscapeHtml(it.name)}</span>` : ''}
                            <span>${cpEscapeHtml(it.reason)}</span>
                        </div>
                    </div>
                `).join('');

                return `
                    ${segHtml}
                    ${stripHtml}
                    <div class="cp-cute-sheet">
                        <div class="cp-cute-eyebrow">💌 校园悄悄话投递 · 全校匿名心动榜</div>
                        <div class="cp-cute-title"><span>${cpEscapeHtml(poster.title)}</span></div>
                        <div class="cp-cute-list">
                            ${renderCuteRows(poster.items)}
                        </div>
                        ${poster.extraItems.length > 0 ? `
                            <div class="cp-cute-extra">
                                <div class="cp-cute-extra-title">📌 ✨ 磕CP特别专区 ✨</div>
                                <div class="cp-cute-list">
                                    ${renderCuteRows(poster.extraItems)}
                                </div>
                            </div>
                        ` : ''}
                        ${poster.comment ? `
                            <div class="cp-cute-comment">${cpEscapeHtml(poster.comment)}</div>
                        ` : ''}
                    </div>
                `;
            }

            // 地下榜 (Underground)
            if (ugList.length === 0) {
                return `
                    ${segHtml}
                    <div class="cp-empty-card">
                        <div class="cp-empty-icon" style="background:rgba(225,29,116,0.14);color:var(--cp-ug-accent);">💋</div>
                        <div class="cp-empty-title">暂未收到地下榜推送</div>
                        <div class="cp-empty-desc">目前还没有 &lt;gossip_poster&gt; 地下八卦榜单记录，可以先切到左侧查看心动榜。</div>
                    </div>
                `;
            }

            const ugPoster = ugList.find(p => p.id === localView.ugSelectedId) || ugList[ugList.length - 1];
            localView.ugSelectedId = ugPoster.id;

            const ugStripHtml = renderPagerBarHtml('underground', ugList, ugPoster, starMap);

            return `
                ${segHtml}
                ${ugStripHtml}
                <div class="cp-ug-sheet">
                    <div class="cp-ug-top">
                        <span class="cp-ug-live-pill">💋 WCMH 匿名八卦网</span>
                        <span>地下推送 #${ugPoster.indexNo}</span>
                    </div>
                    <div class="cp-ug-title-wrap">
                        <div class="cp-ug-title">${cpEscapeHtml(ugPoster.title)}</div>
                    </div>
                    <div class="cp-ug-paper">${cpEscapeHtml(ugPoster.content)}</div>
                    ${ugPoster.comment ? `<div class="cp-ug-comment">${cpEscapeHtml(ugPoster.comment)}</div>` : ''}
                </div>
            `;
        };

        // 隐秘情报打字机特效
        const runSecretTypewriter = async (viewport, issue) => {
            if (!issue || !Array.isArray(issue.secrets) || issue.secrets.length === 0) return;
            const token = ++activeTypingToken;
            localView.secretTypedIds[issue.id] = true;

            for (let i = 0; i < issue.secrets.length; i++) {
                if (token !== activeTypingToken) return;
                const el = viewport.querySelector(`[data-cp-secret-idx="${i}"]`);
                if (!el) continue;
                const fullText = issue.secrets[i].text || '';
                const chars = Array.from(fullText);
                el.textContent = '';

                const textSpan = hostDoc.createElement('span');
                const caretSpan = hostDoc.createElement('span');
                caretSpan.className = 'cp-caret';
                caretSpan.textContent = '▌';
                el.appendChild(textSpan);
                el.appendChild(caretSpan);

                for (let c = 0; c < chars.length; c++) {
                    if (token !== activeTypingToken) return;
                    textSpan.textContent += chars[c];
                    await new Promise(r => setTimeout(r, 18));
                }
                if (token !== activeTypingToken) return;
                caretSpan.remove();
            }
        };

        // ---------------------------------------------------------------------
        // 主渲染函数
        // ---------------------------------------------------------------------
        const renderCampusApp = (viewport) => {
            activeTypingToken++; // 中断可能正在进行的旧打字机协程
            if (!viewport.querySelector('.cp-container')) {
                entryGuardUntil = Date.now() + 420; // 防止从桌面点进应用时的点击穿透误触
            }

            if (scheduleRecords.length === 0 && newspaperIssues.length === 0 && rankingData.sfw.length === 0 && rankingData.underground.length === 0) {
                if (typeof getChatFloorTexts === 'function') {
                    syncFromFloors(getChatFloorTexts());
                }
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

            const roleLabel = curTab === 'news'
                ? 'Tribune'
                : (curTab === 'ranking'
                    ? 'Pulse'
                    : (activeRole === 'faculty' ? 'Faculty' : 'Student'));

            // 查看即已读：校报点进即消除全部校报红点；匿名榜按当前所在子分栏（心动/地下）分别消红点
            if (curTab === 'news' && newspaperIssues.length > 0) {
                markCategoryRead('news', newspaperIssues);
            } else if (curTab === 'ranking') {
                const effRankSub = resolveEffectiveRankingSubTab();
                if (effRankSub === 'sfw' && rankingData.sfw.length > 0) {
                    markCategoryRead('sfw', rankingData.sfw);
                } else if (effRankSub === 'underground' && rankingData.underground.length > 0) {
                    markCategoryRead('underground', rankingData.underground);
                }
            }

            const unreadCounts = getUnreadCounts();

            let bodyHtml = '';
            let activeNewsIssue = null;
            if (curTab === 'schedule') {
                bodyHtml = renderScheduleTabHtml(activeRecord, visibleRecords, activeRole);
            } else if (curTab === 'news') {
                const newsRes = renderNewsTabHtml();
                if (typeof newsRes === 'string') {
                    bodyHtml = newsRes;
                } else {
                    bodyHtml = newsRes.html;
                    activeNewsIssue = newsRes.activeIssue;
                }
            } else {
                bodyHtml = renderRankingTabHtml(unreadCounts);
            }

            const archiveDrawerHtml = (curTab === 'news' || curTab === 'ranking') ? renderArchiveDrawerHtml() : '';
            const boardDrawerHtml = renderBoardDrawerHtml();
            const effRankThemeCls = resolveEffectiveRankingSubTab() === 'underground' ? 'is-ug' : 'is-cute';
            const quickActionBtnHtml = curTab === 'schedule'
                ? `<button class="cp-icon-btn is-icon-only cp-quick-btn" data-cp-quick-action="schedule" title="查看日程">
                       <i class="fas fa-calendar-plus"></i>
                   </button>`
                : (curTab === 'news'
                    ? `<button class="cp-icon-btn is-icon-only cp-quick-btn" data-cp-quick-action="news" title="查看校报">
                           <i class="fas fa-newspaper"></i>
                       </button>`
                    : `<button class="cp-icon-btn is-icon-only cp-quick-btn ${effRankThemeCls}" data-cp-quick-action="ranking" title="发起匿名榜单">
                           <i class="fas fa-fire"></i>
                       </button>`);

            viewport.innerHTML = `
                <div class="cp-container role-${activeRole}">
                    <div class="cp-header">
                        <div class="cp-header-left">
                            <button class="cp-back-btn" id="cp-back-home" title="返回桌面">
                                <i class="fas fa-chevron-left"></i>
                            </button>
                        </div>
                        <div class="cp-brand-wrap">
                            <span class="cp-brand-title">${roleLabel}</span>
                        </div>
                        <div class="cp-header-actions">
                            ${quickActionBtnHtml}
                            ${curTab === 'schedule' && hasBothRoles ? `
                                <button class="cp-icon-btn ${roleFilter !== 'auto' ? 'active' : ''}" id="cp-role-switch-btn" title="切换学生/教务视角">
                                    <i class="fas fa-repeat"></i>
                                    <span>${roleFilter === 'auto' ? '自动' : (roleFilter === 'faculty' ? '教务' : '学生')}</span>
                                </button>
                            ` : ''}
                            <button class="cp-icon-btn is-icon-only" id="cp-resync-btn" title="重新从聊天记录同步">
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
                            ${unreadCounts.news > 0 ? `<span class="cp-tab-dot">${unreadCounts.news > 99 ? '99+' : unreadCounts.news}</span>` : ''}
                        </button>
                        <button class="cp-tab-btn ${curTab === 'ranking' ? 'active' : ''}" data-cp-tab="ranking">
                            <i class="fas fa-fire"></i>
                            <span>匿名榜</span>
                            ${unreadCounts.ranking > 0 ? `<span class="cp-tab-dot">${unreadCounts.ranking > 99 ? '99+' : unreadCounts.ranking}</span>` : ''}
                        </button>
                    </div>
                    ${archiveDrawerHtml}
                    ${boardDrawerHtml}
                </div>
            `;

            // --- 顶部通用事件 ---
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
                notifyIsland('🎓 Campus 数据已重新同步');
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

            viewport.querySelectorAll('[data-cp-quick-action]').forEach(btn => {
                btn.addEventListener('click', () => {
                    if (isEntryGuarded()) return;
                    const action = btn.getAttribute('data-cp-quick-action');
                    if (action === 'schedule') {
                        fillCampusTextToHostInput('{{user}}查看日程', '📅 已追加：查看日程', { appendOnly: true });
                    } else if (action === 'news') {
                        fillCampusTextToHostInput('{{user}}查看校报', '📰 已追加：查看校报', { appendOnly: true });
                    } else if (action === 'ranking') {
                        const effSub = resolveEffectiveRankingSubTab();
                        localView.archiveKind = '';
                        localView.boardDrawerCat = effSub === 'underground' ? 'NSFW' : 'SFW';
                        localView.boardDrawerExpandedId = '';
                        localView.boardDrawerOpen = true;
                        renderCurrentApp();
                    }
                });
            });

            // 匿名榜单发起抽屉交互
            const boardOverlayEl = viewport.querySelector('#cp-board-overlay');
            if (boardOverlayEl && localView.boardDrawerOpen) {
                const closeBoardDrawer = () => {
                    localView.boardDrawerOpen = false;
                    localView.boardDrawerExpandedId = '';
                    renderCurrentApp();
                };
                boardOverlayEl.addEventListener('click', (e) => {
                    if (e.target === boardOverlayEl) closeBoardDrawer();
                });
                viewport.querySelector('#cp-board-close-btn')?.addEventListener('click', closeBoardDrawer);

                viewport.querySelectorAll('[data-cp-board-cat]').forEach(catBtn => {
                    catBtn.addEventListener('click', () => {
                        const nextCat = catBtn.getAttribute('data-cp-board-cat');
                        if (nextCat && nextCat !== localView.boardDrawerCat) {
                            localView.boardDrawerCat = nextCat;
                            localView.boardDrawerExpandedId = '';
                            renderCurrentApp();
                        }
                    });
                });

                viewport.querySelectorAll('[data-cp-board-toggle]').forEach(headBtn => {
                    headBtn.addEventListener('click', () => {
                        const bid = headBtn.getAttribute('data-cp-board-toggle');
                        const cat = localView.boardDrawerCat === 'NSFW' ? 'NSFW' : 'SFW';
                        const board = (CAMPUS_BOARD_CATALOG[cat] || []).find(item => item.id === bid);
                        if (!board) return;
                        if (board.direct) {
                            triggerBoardCommand(board.direct.boardName, board.direct.gender, cat);
                            return;
                        }
                        localView.boardDrawerExpandedId = localView.boardDrawerExpandedId === bid ? '' : bid;
                        renderCurrentApp();
                    });
                });

                viewport.querySelectorAll('[data-cp-board-opt]').forEach(optBtn => {
                    optBtn.addEventListener('click', () => {
                        const bid = optBtn.getAttribute('data-cp-board-id');
                        const oIdx = parseInt(optBtn.getAttribute('data-cp-board-opt'), 10);
                        const cat = localView.boardDrawerCat === 'NSFW' ? 'NSFW' : 'SFW';
                        const board = (CAMPUS_BOARD_CATALOG[cat] || []).find(item => item.id === bid);
                        const opt = board && Array.isArray(board.options) ? board.options[oIdx] : null;
                        if (!opt) return;
                        triggerBoardCommand(opt.boardName, opt.gender, cat);
                    });
                });
            }

            viewport.querySelectorAll('[data-cp-tab]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const nextTab = btn.getAttribute('data-cp-tab');
                    if (nextTab && nextTab !== uiState.campusTab) {
                        localView.archiveKind = '';
                        localView.archiveQuery = '';
                        localView.archiveFilter = 'all';
                        localView.boardDrawerOpen = false;
                        localView.boardDrawerExpandedId = '';
                        uiState.campusTab = nextTab;
                        renderCurrentApp();
                    }
                });
            });

            // --- Tab 1：日程事件 ---
            if (curTab === 'schedule') {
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
                        let downPos = null;
                        let movedTooFar = false;

                        const recordDown = (x, y) => {
                            downPos = { x, y };
                            movedTooFar = false;
                        };
                        const checkMove = (x, y) => {
                            if (!downPos) return;
                            if (Math.hypot(x - downPos.x, y - downPos.y) > 8) {
                                movedTooFar = true;
                            }
                        };

                        card.addEventListener('pointerdown', (e) => recordDown(e.clientX, e.clientY));
                        card.addEventListener('pointermove', (e) => checkMove(e.clientX, e.clientY));
                        card.addEventListener('touchstart', (e) => {
                            const t = e.touches && e.touches[0];
                            if (t) recordDown(t.clientX, t.clientY);
                        }, { passive: true });
                        card.addEventListener('touchmove', (e) => {
                            const t = e.touches && e.touches[0];
                            if (t) checkMove(t.clientX, t.clientY);
                        }, { passive: true });

                        card.addEventListener('click', (e) => {
                            if (isEntryGuarded()) return;
                            // 拦截桌面点击穿透（未在本卡片按下）及滑动过程中的误触
                            if (!downPos || movedTooFar) {
                                downPos = null;
                                movedTooFar = false;
                                return;
                            }
                            downPos = null;
                            movedTooFar = false;
                            const idx = parseInt(card.getAttribute('data-cp-event-idx'), 10);
                            const ev = activeRecord.items[idx];
                            if (!ev || ev.state === 'past') return;
                            const text = buildActionText(activeRecord.role, ev.time, ev.title);
                            fillCampusTextToHostInput(text, `📅 已追加日程：${ev.title}`, { appendOnly: true });
                        });
                    });

                    viewport.querySelectorAll('[data-cp-todo-toggle]').forEach(el => {
                        el.addEventListener('click', () => {
                            if (isEntryGuarded()) return;
                            const idx = parseInt(el.getAttribute('data-cp-todo-toggle'), 10);
                            const td = activeRecord.todos[idx];
                            if (!td || td.kind === 'heading') return;
                            const map = loadChatJsonMap(TODO_STORAGE_PREFIX);
                            const tdKey = `${activeRecord.key}::${td.text}`;
                            if (map[tdKey]) delete map[tdKey];
                            else map[tdKey] = true;
                            saveChatJsonMap(TODO_STORAGE_PREFIX, map);
                            renderCurrentApp();
                        });
                    });

                    viewport.querySelectorAll('[data-cp-todo-send]').forEach(btn => {
                        btn.addEventListener('click', (e) => {
                            e.stopPropagation();
                            if (isEntryGuarded()) return;
                            const idx = parseInt(btn.getAttribute('data-cp-todo-send'), 10);
                            const td = activeRecord.todos[idx];
                            if (!td || td.kind === 'heading') return;
                            const text = buildActionText(activeRecord.role, '', td.text);
                            fillCampusTextToHostInput(text, `📋 已追加待办：${td.text}`, { appendOnly: true });
                        });
                    });
                }
            }

            // --- Tab 2：校报事件 ---
            if (curTab === 'news' && activeNewsIssue) {
                viewport.querySelectorAll('[data-cp-news-id]').forEach(btn => {
                    btn.addEventListener('click', () => {
                        localView.newsSelectedId = btn.getAttribute('data-cp-news-id') || '';
                        renderCurrentApp();
                    });
                });

                viewport.querySelectorAll('[data-cp-news-sub]').forEach(btn => {
                    btn.addEventListener('click', () => {
                        localView.newsSubTab = btn.getAttribute('data-cp-news-sub') || 'official';
                        renderCurrentApp();
                    });
                });

                viewport.querySelectorAll('[data-cp-vote-id]').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const vid = btn.getAttribute('data-cp-vote-id');
                        const dir = btn.getAttribute('data-cp-vote-dir');
                        if (!vid || !dir) return;
                        const map = loadChatJsonMap(VOTE_STORAGE_PREFIX);
                        if (map[vid] === dir) delete map[vid];
                        else map[vid] = dir;
                        saveChatJsonMap(VOTE_STORAGE_PREFIX, map);
                        renderCurrentApp();
                    });
                });

                viewport.querySelector('#cp-secret-toggle-btn')?.addEventListener('click', () => {
                    const id = activeNewsIssue.id;
                    const nextOpen = !localView.secretRevealedIds[id];
                    localView.secretRevealedIds[id] = nextOpen;
                    renderCurrentApp();
                });

                // 若刚刚解锁隐秘情报且尚未播放过打字机动画，则立刻播放
                if (localView.newsSubTab === 'gossip'
                    && localView.secretRevealedIds[activeNewsIssue.id]
                    && !localView.secretTypedIds[activeNewsIssue.id]) {
                    runSecretTypewriter(viewport, activeNewsIssue);
                }
            }

            // --- Tab 3：匿名榜事件 ---
            if (curTab === 'ranking') {
                viewport.querySelectorAll('[data-cp-rank-sub]').forEach(btn => {
                    btn.addEventListener('click', () => {
                        localView.rankingSubTab = btn.getAttribute('data-cp-rank-sub') || 'sfw';
                        localView.archiveKind = '';
                        localView.archiveQuery = '';
                        localView.archiveFilter = 'all';
                        renderCurrentApp();
                    });
                });
            }

            // --- 通用翻页条 & 往期归档抽屉事件（校报 & 匿名榜共用） ---
            if (curTab === 'news' || curTab === 'ranking') {
                viewport.querySelectorAll('[data-cp-page-step]').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const kind = btn.getAttribute('data-cp-page-kind');
                        const step = parseInt(btn.getAttribute('data-cp-page-step'), 10);
                        const list = getArchiveListByKind(kind);
                        if (!list.length || !step) return;
                        const curId = getSelectedIdByKind(kind);
                        const curIdx = list.findIndex(x => x.id === curId);
                        const baseIdx = curIdx >= 0 ? curIdx : list.length - 1;
                        const nextIdx = Math.max(0, Math.min(list.length - 1, baseIdx + step));
                        if (nextIdx !== baseIdx) {
                            setSelectedIdByKind(kind, list[nextIdx].id);
                            renderCurrentApp();
                        }
                    });
                });

                viewport.querySelectorAll('[data-cp-star-id]').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const id = btn.getAttribute('data-cp-star-id');
                        if (!id) return;
                        const starred = toggleItemStar(id);
                        notifyIsland(starred ? '⭐ 已收藏本期内容' : '已取消收藏');
                        renderCurrentApp();
                    });
                });

                viewport.querySelectorAll('[data-cp-open-archive]').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const kind = btn.getAttribute('data-cp-open-archive') || '';
                        localView.archiveKind = kind;
                        localView.archiveQuery = '';
                        localView.archiveFilter = 'all';
                        renderCurrentApp();
                    });
                });

                const overlayEl = viewport.querySelector('#cp-archive-overlay');
                if (overlayEl && localView.archiveKind) {
                    const activeKind = localView.archiveKind;
                    const closeArchive = () => {
                        localView.archiveKind = '';
                        localView.archiveQuery = '';
                        localView.archiveFilter = 'all';
                        renderCurrentApp();
                    };

                    overlayEl.addEventListener('click', (e) => {
                        if (e.target === overlayEl) closeArchive();
                    });
                    viewport.querySelector('#cp-archive-close-btn')?.addEventListener('click', closeArchive);

                    const listEl = viewport.querySelector('#cp-archive-list');
                    const searchInput = viewport.querySelector('#cp-archive-search-input');
                    const clearBtn = viewport.querySelector('#cp-archive-clear-btn');
                    const starFilterBtn = viewport.querySelector('#cp-archive-star-filter-btn');

                    const bindArchiveListEvents = () => {
                        if (!listEl) return;
                        listEl.querySelectorAll('[data-cp-archive-select]').forEach(row => {
                            row.addEventListener('click', () => {
                                const selId = row.getAttribute('data-cp-archive-select');
                                if (!selId) return;
                                setSelectedIdByKind(activeKind, selId);
                                localView.archiveKind = '';
                                localView.archiveQuery = '';
                                localView.archiveFilter = 'all';
                                renderCurrentApp();
                                const bodyEl = viewport.querySelector('.cp-body');
                                if (bodyEl) bodyEl.scrollTop = 0;
                            });
                        });
                        listEl.querySelectorAll('[data-cp-archive-star]').forEach(starBtn => {
                            starBtn.addEventListener('click', (e) => {
                                e.stopPropagation();
                                const sid = starBtn.getAttribute('data-cp-archive-star');
                                if (!sid) return;
                                toggleItemStar(sid);
                                refreshArchiveListInPlace();
                            });
                        });
                    };

                    const refreshArchiveListInPlace = () => {
                        if (!listEl) return;
                        listEl.innerHTML = renderArchiveListItemsHtml(activeKind, localView.archiveQuery, localView.archiveFilter);
                        if (clearBtn) clearBtn.style.display = localView.archiveQuery ? '' : 'none';
                        if (starFilterBtn) {
                            const fullList = getArchiveListByKind(activeKind);
                            const sMap = loadChatJsonMap(STAR_STORAGE_PREFIX);
                            const sCount = fullList.filter(it => Boolean(sMap[it.id])).length;
                            starFilterBtn.innerHTML = `<i class="fas fa-star"></i> 已收藏 (${sCount})`;
                        }
                        bindArchiveListEvents();
                    };

                    bindArchiveListEvents();

                    if (searchInput) {
                        searchInput.addEventListener('input', () => {
                            localView.archiveQuery = searchInput.value;
                            refreshArchiveListInPlace();
                        });
                    }
                    if (clearBtn) {
                        clearBtn.addEventListener('click', () => {
                            localView.archiveQuery = '';
                            if (searchInput) {
                                searchInput.value = '';
                                searchInput.focus();
                            }
                            refreshArchiveListInPlace();
                        });
                    }
                    viewport.querySelectorAll('[data-cp-archive-filter]').forEach(fBtn => {
                        fBtn.addEventListener('click', () => {
                            const mode = fBtn.getAttribute('data-cp-archive-filter') || 'all';
                            localView.archiveFilter = mode;
                            viewport.querySelectorAll('[data-cp-archive-filter]').forEach(b => {
                                b.classList.toggle('active', b.getAttribute('data-cp-archive-filter') === mode);
                            });
                            refreshArchiveListInPlace();
                        });
                    });
                }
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
                activeTypingToken++;
                scheduleRecords = [];
                newspaperIssues = [];
                rankingData = { sfw: [], underground: [], latestKind: '' };
                lastCampusInsertedText = '';
                localView.newsSubTab = 'official';
                localView.newsSelectedId = '';
                localView.secretRevealedIds = {};
                localView.secretTypedIds = {};
                localView.rankingSubTab = '';
                localView.sfwSelectedId = '';
                localView.ugSelectedId = '';
                localView.archiveKind = '';
                localView.archiveQuery = '';
                localView.archiveFilter = 'all';
                localView.boardDrawerOpen = false;
                localView.boardDrawerCat = 'SFW';
                localView.boardDrawerExpandedId = '';
            },
            getUnreadCount: () => {
                if (scheduleRecords.length === 0 && newspaperIssues.length === 0 && rankingData.sfw.length === 0 && rankingData.underground.length === 0) {
                    if (typeof getChatFloorTexts === 'function') {
                        const floors = getChatFloorTexts();
                        if (Array.isArray(floors) && floors.length > 0) syncFromFloors(floors);
                    }
                }
                return getUnreadCounts().total;
            },
            getUnreadDetail: () => getUnreadCounts(),
            getSchedules: () => scheduleRecords,
            getNewspapers: () => newspaperIssues,
            getRankings: () => rankingData,
            cleanup: () => {
                activeTypingToken++;
            }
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