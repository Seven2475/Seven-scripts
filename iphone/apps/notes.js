// ============================================================================
// iOS 全景智能终端系统 — 独立应用模块：备忘录（人物档案 + 随手记）
// 仓库路径：https://github.com/Seven2475/Seven-scripts/blob/main/iphone/apps/notes.js
// 核心特性：
//   - iOS 18 原生备忘录外壳（自动同步主手机日/夜模式、搜索、阵营筛选、置顶）
//   - 全量兼容 <NPC档案> 21 项正则字段，跨楼层自动聚合、历史快照对比与数值变化 Delta
//   - 详情页三色主题一键切换（原生暖黄 / 樱粉手账 🌸 / 鲨鱼冷蓝 🦈），全局记忆
//   - 自动复用主手机 avatars.json / 自定义头像，缺失时无缝回退 <首字> + <阵色>
//   - 内置每人物私人批注 + 独立「随手记」自由备忘录（按对话隔离持久化）
// ============================================================================

(function registerNotesPhoneApp(globalScope) {
    'use strict';

    const APP_ID = 'notes';

    const THEME_STORAGE_KEY = 'st_phone_notes_theme_v1';
    const PIN_STORAGE_PREFIX = 'st_phone_notes_pins_v1::';
    const NPC_MEMO_STORAGE_PREFIX = 'st_phone_notes_npc_memo_v1::';
    const FREE_NOTES_STORAGE_PREFIX = 'st_phone_notes_free_v1::';

    const VALID_THEMES = ['native', 'pink', 'blue'];

    const STYLE_TEXT = `
        /* ====================================================================
           备忘录 App 专属样式 (iOS 18 Notes 外壳 + 三色人物档案详情主题)
           ==================================================================== */
        .nt-container {
            --nt-bg: #f2f2f7;
            --nt-surface: #ffffff;
            --nt-surface-soft: rgba(118, 118, 128, 0.11);
            --nt-border: rgba(60, 60, 67, 0.12);
            --nt-text: #111827;
            --nt-sub: #6b7280;
            --nt-muted: #9ca3af;
            --nt-gold: #d99300;
            --nt-gold-soft: rgba(245, 166, 35, 0.14);
            --nt-gold-border: rgba(217, 147, 0, 0.3);
            --nt-red: #ff3b30;
            --nt-red-soft: rgba(255, 59, 48, 0.12);
            --nt-green: #16a34a;
            --nt-green-soft: rgba(22, 163, 74, 0.12);
            --nt-amber: #d97706;
            --nt-amber-soft: rgba(217, 119, 6, 0.13);
            --nt-shadow: 0 2px 10px rgba(15, 23, 42, 0.05);

            display: flex;
            flex-direction: column;
            flex: 1;
            min-height: 0;
            background: var(--nt-bg);
            color: var(--nt-text);
            position: relative;
            overflow: hidden;
            user-select: none;
            -webkit-user-select: none;
        }
        .phone-shell.theme-dark .nt-container {
            --nt-bg: #000000;
            --nt-surface: #1c1c1e;
            --nt-surface-soft: rgba(118, 118, 128, 0.22);
            --nt-border: rgba(255, 255, 255, 0.11);
            --nt-text: #f3f4f6;
            --nt-sub: #9ca3af;
            --nt-muted: #6b7280;
            --nt-gold: #ffd60a;
            --nt-gold-soft: rgba(255, 214, 10, 0.15);
            --nt-gold-border: rgba(255, 214, 10, 0.34);
            --nt-red: #ff453a;
            --nt-red-soft: rgba(255, 69, 58, 0.18);
            --nt-green: #30d158;
            --nt-green-soft: rgba(48, 209, 88, 0.18);
            --nt-amber: #ff9f0a;
            --nt-amber-soft: rgba(255, 159, 10, 0.18);
            --nt-shadow: 0 4px 16px rgba(0, 0, 0, 0.36);
        }

        /* 顶部导航栏 */
        .nt-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 8px 14px 10px;
            background: var(--ios-bg-secondary);
            border-bottom: 1px solid var(--nt-border);
            gap: 8px;
            flex-shrink: 0;
        }
        .nt-header-left {
            display: flex;
            align-items: center;
            gap: 8px;
            min-width: 0;
        }
        .nt-back-btn {
            height: 30px;
            min-width: 30px;
            padding: 0 8px;
            border-radius: 999px;
            border: none;
            background: var(--nt-surface-soft);
            color: var(--nt-gold);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 4px;
            font-size: 13px;
            font-weight: 700;
            cursor: pointer;
            flex-shrink: 0;
            transition: transform 0.15s ease, opacity 0.15s ease;
        }
        .nt-back-btn:active { transform: scale(0.93); }
        .nt-brand-wrap {
            display: flex;
            align-items: center;
            gap: 6px;
            min-width: 0;
        }
        .nt-brand-title {
            font-size: 17px;
            font-weight: 800;
            letter-spacing: -0.3px;
            color: var(--nt-text);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .nt-count-pill {
            font-size: 10px;
            font-weight: 800;
            padding: 2px 7px;
            border-radius: 999px;
            background: var(--nt-gold-soft);
            color: var(--nt-gold);
            border: 1px solid var(--nt-gold-border);
            white-space: nowrap;
        }
        .nt-header-actions {
            display: flex;
            align-items: center;
            gap: 6px;
            flex-shrink: 0;
        }
        .nt-icon-btn {
            width: 30px;
            height: 30px;
            border-radius: 50%;
            border: none;
            background: var(--nt-surface-soft);
            color: var(--nt-gold);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 13px;
            cursor: pointer;
            transition: transform 0.15s ease, background 0.15s ease;
        }
        .nt-icon-btn:active { transform: scale(0.9); }
        .nt-icon-btn.active {
            background: var(--nt-gold);
            color: #111827;
        }

        /* 首页顶部模式切换 & 搜索区 */
        .nt-toolbar {
            padding: 10px 14px 8px;
            background: var(--nt-bg);
            display: flex;
            flex-direction: column;
            gap: 8px;
            flex-shrink: 0;
        }
        .nt-seg {
            display: grid;
            grid-template-columns: 1fr 1fr;
            background: var(--nt-surface-soft);
            border-radius: 10px;
            padding: 2px;
            gap: 2px;
        }
        .nt-seg-btn {
            border: none;
            background: transparent;
            color: var(--nt-sub);
            font-size: 12.5px;
            font-weight: 700;
            padding: 6px 8px;
            border-radius: 8px;
            cursor: pointer;
            transition: background 0.18s ease, color 0.18s ease, box-shadow 0.18s ease;
        }
        .nt-seg-btn.active {
            background: var(--nt-surface);
            color: var(--nt-text);
            box-shadow: 0 1px 4px rgba(0, 0, 0, 0.1);
        }
        .nt-search-box {
            display: flex;
            align-items: center;
            gap: 7px;
            background: var(--nt-surface);
            border: 1px solid var(--nt-border);
            border-radius: 11px;
            padding: 7px 10px;
        }
        .nt-search-box i {
            font-size: 12px;
            color: var(--nt-muted);
            flex-shrink: 0;
        }
        .nt-search-input {
            border: none;
            outline: none;
            background: transparent;
            color: var(--nt-text);
            font-size: 13px;
            width: 100%;
            min-width: 0;
            font-family: inherit;
        }
        .nt-search-input::placeholder { color: var(--nt-muted); }
        .nt-search-clear {
            border: none;
            background: var(--nt-surface-soft);
            color: var(--nt-sub);
            width: 18px;
            height: 18px;
            border-radius: 50%;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 10px;
            cursor: pointer;
            flex-shrink: 0;
        }

        /* 阵营筛选横向胶囊 */
        .nt-chip-row {
            display: flex;
            align-items: center;
            gap: 6px;
            overflow-x: auto;
            padding-bottom: 2px;
            scrollbar-width: none;
        }
        .nt-chip-row::-webkit-scrollbar { display: none; }
        .nt-chip {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            padding: 4px 10px;
            border-radius: 999px;
            border: 1px solid var(--nt-border);
            background: var(--nt-surface);
            color: var(--nt-sub);
            font-size: 11.5px;
            font-weight: 700;
            white-space: nowrap;
            cursor: pointer;
            flex-shrink: 0;
            transition: all 0.15s ease;
        }
        .nt-chip.active {
            background: var(--nt-gold);
            border-color: var(--nt-gold);
            color: #111827;
        }
        .nt-chip-dot {
            width: 7px;
            height: 7px;
            border-radius: 50%;
            flex-shrink: 0;
        }

        /* 滚动主体 */
        .nt-scroll {
            flex: 1;
            min-height: 0;
            overflow-y: auto;
            -webkit-overflow-scrolling: touch;
            padding: 4px 14px 20px;
            scrollbar-width: thin;
        }
        .nt-scroll::-webkit-scrollbar { width: 4px; }
        .nt-scroll::-webkit-scrollbar-thumb {
            background: rgba(128, 128, 128, 0.25);
            border-radius: 4px;
        }

        /* 分组标题 */
        .nt-section-title {
            display: flex;
            align-items: center;
            justify-content: space-between;
            font-size: 11.5px;
            font-weight: 800;
            color: var(--nt-sub);
            letter-spacing: 0.4px;
            padding: 8px 4px 6px;
        }

        /* iOS 分组列表卡片 */
        .nt-group-list {
            background: var(--nt-surface);
            border-radius: 14px;
            border: 1px solid var(--nt-border);
            overflow: hidden;
            box-shadow: var(--nt-shadow);
            margin-bottom: 12px;
        }
        .nt-npc-row {
            display: flex;
            align-items: flex-start;
            gap: 11px;
            padding: 11px 12px;
            border-bottom: 1px solid var(--nt-border);
            cursor: pointer;
            transition: background 0.15s ease;
            position: relative;
        }
        .nt-npc-row:last-child { border-bottom: none; }
        .nt-npc-row:active { background: var(--nt-surface-soft); }

        /* 头像（支持真实头像或首字阵色回退） */
        .nt-avatar-wrap {
            width: 44px;
            height: 44px;
            border-radius: 50%;
            flex-shrink: 0;
            position: relative;
            overflow: hidden;
            box-shadow: 0 2px 6px rgba(0, 0, 0, 0.12);
        }
        .nt-avatar-wrap.large {
            width: 58px;
            height: 58px;
            box-shadow: 0 3px 10px rgba(0, 0, 0, 0.16);
        }
        .nt-avatar-wrap .nt-avatar-photo {
            width: 100% !important;
            height: 100% !important;
            border-radius: 50% !important;
            font-size: 18px !important;
            background-size: cover !important;
            background-position: center !important;
        }
        .nt-avatar-monogram {
            width: 100%;
            height: 100%;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            color: #ffffff;
            font-size: 18px;
            font-weight: 800;
            text-shadow: 0 1px 2px rgba(0, 0, 0, 0.22);
            border: 2px solid rgba(255, 255, 255, 0.35);
            box-sizing: border-box;
        }
        .nt-avatar-wrap.large .nt-avatar-monogram {
            font-size: 24px;
        }

        .nt-npc-main {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 4px;
        }
        .nt-npc-top {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 6px;
        }
        .nt-npc-name-row {
            display: flex;
            align-items: center;
            gap: 5px;
            min-width: 0;
            flex-wrap: wrap;
        }
        .nt-npc-name {
            font-size: 14.5px;
            font-weight: 800;
            color: var(--nt-text);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            max-width: 135px;
        }
        .nt-faction-tag {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            font-size: 10.5px;
            font-weight: 700;
            padding: 1px 7px;
            border-radius: 999px;
            background: var(--nt-surface-soft);
            color: var(--nt-sub);
            white-space: nowrap;
            max-width: 110px;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .nt-row-right {
            display: flex;
            align-items: center;
            gap: 5px;
            flex-shrink: 0;
        }
        .nt-pin-mini {
            border: none;
            background: transparent;
            color: var(--nt-muted);
            font-size: 12px;
            padding: 2px 4px;
            cursor: pointer;
            border-radius: 6px;
            transition: color 0.15s ease, transform 0.15s ease;
        }
        .nt-pin-mini.pinned { color: var(--nt-gold); }
        .nt-pin-mini:active { transform: scale(0.86); }

        .nt-npc-meta {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 6px;
            font-size: 11.5px;
            color: var(--nt-sub);
        }
        .nt-aff-pill {
            display: inline-flex;
            align-items: center;
            gap: 3px;
            font-size: 11px;
            font-weight: 800;
            padding: 1px 7px;
            border-radius: 999px;
            background: var(--nt-surface-soft);
        }
        .nt-susp-pill {
            display: inline-flex;
            align-items: center;
            gap: 3px;
            font-size: 10.5px;
            font-weight: 700;
            padding: 1px 6px;
            border-radius: 999px;
            background: var(--nt-surface-soft);
            color: var(--nt-sub);
        }
        .nt-susp-pill.warn {
            background: var(--nt-amber-soft);
            color: var(--nt-amber);
        }
        .nt-susp-pill.danger {
            background: var(--nt-red-soft);
            color: var(--nt-red);
        }
        .nt-npc-sub {
            font-size: 12px;
            color: var(--nt-sub);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .nt-snap-badge {
            font-size: 10px;
            font-weight: 700;
            color: var(--nt-muted);
            background: var(--nt-surface-soft);
            padding: 1px 5px;
            border-radius: 6px;
            flex-shrink: 0;
        }

        /* 随手记列表项 */
        .nt-free-row {
            padding: 11px 13px;
            border-bottom: 1px solid var(--nt-border);
            cursor: pointer;
            display: flex;
            flex-direction: column;
            gap: 3px;
            transition: background 0.15s ease;
        }
        .nt-free-row:last-child { border-bottom: none; }
        .nt-free-row:active { background: var(--nt-surface-soft); }
        .nt-free-top {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
        }
        .nt-free-title {
            font-size: 14px;
            font-weight: 800;
            color: var(--nt-text);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .nt-free-preview {
            font-size: 12px;
            color: var(--nt-sub);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .nt-free-time {
            font-size: 10.5px;
            color: var(--nt-muted);
        }
        .nt-fab-new {
            position: absolute;
            right: 16px;
            bottom: 16px;
            height: 40px;
            padding: 0 14px;
            border-radius: 999px;
            border: none;
            background: var(--nt-gold);
            color: #111827;
            font-size: 12.5px;
            font-weight: 800;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            box-shadow: 0 6px 18px rgba(0, 0, 0, 0.22);
            cursor: pointer;
            z-index: 6;
            transition: transform 0.15s ease;
        }
        .nt-fab-new:active { transform: scale(0.94); }

        /* 空状态 */
        .nt-empty {
            background: var(--nt-surface);
            border: 1px dashed var(--nt-border);
            border-radius: 16px;
            padding: 26px 18px;
            text-align: center;
            margin-top: 10px;
        }
        .nt-empty-icon {
            font-size: 30px;
            margin-bottom: 8px;
        }
        .nt-empty-title {
            font-size: 14.5px;
            font-weight: 800;
            color: var(--nt-text);
            margin-bottom: 6px;
        }
        .nt-empty-desc {
            font-size: 12px;
            color: var(--nt-sub);
            line-height: 1.55;
            margin-bottom: 14px;
        }
        .nt-empty-btn {
            border: none;
            border-radius: 999px;
            padding: 8px 16px;
            font-size: 12.5px;
            font-weight: 800;
            background: var(--nt-gold);
            color: #111827;
            cursor: pointer;
        }

        /* ====================================================================
           详情页：三色主题变量系统 (native / pink / blue) + 日夜模式联动
           ==================================================================== */
        .nt-detail-wrap {
            /* 默认：原生备忘录暖黄 (Light) */
            --d-page-bg: #f2f2f7;
            --d-card-bg: #ffffff;
            --d-card-bg-img: none;
            --d-text: #1c1c1e;
            --d-mute: #6b7280;
            --d-border: rgba(60, 60, 67, 0.12);
            --d-accent: #d99300;
            --d-accent-sub: #9a6700;
            --d-accent-soft: rgba(245, 166, 35, 0.14);
            --d-track: rgba(118, 118, 128, 0.14);
            --d-shadow: 0 2px 10px rgba(15, 23, 42, 0.05);
            --d-stat-int: #007aff;
            --d-stat-int-bd: #0062cc;
            --d-stat-cha: #ff2d55;
            --d-stat-cha-bd: #d61f43;
            --d-stat-str: #ff9500;
            --d-stat-str-bd: #d97c00;
            --d-stat-rep: #eab308;
            --d-stat-rep-bd: #ca8a04;
            --d-stat-ind: #af52de;
            --d-stat-ind-bd: #8e38ba;

            display: flex;
            flex-direction: column;
            flex: 1;
            min-height: 0;
            background: var(--d-page-bg);
            color: var(--d-text);
            overflow: hidden;
        }
        .phone-shell.theme-dark .nt-detail-wrap.theme-native {
            --d-page-bg: #000000;
            --d-card-bg: #1c1c1e;
            --d-card-bg-img: none;
            --d-text: #f3f4f6;
            --d-mute: #9ca3af;
            --d-border: rgba(255, 255, 255, 0.11);
            --d-accent: #ffd60a;
            --d-accent-sub: #fde047;
            --d-accent-soft: rgba(255, 214, 10, 0.15);
            --d-track: rgba(255, 255, 255, 0.11);
            --d-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
            --d-stat-int: #0a84ff;
            --d-stat-int-bd: #3b82f6;
            --d-stat-cha: #ff375f;
            --d-stat-cha-bd: #fb7185;
            --d-stat-str: #ff9f0a;
            --d-stat-str-bd: #fbbf24;
            --d-stat-rep: #ffd60a;
            --d-stat-rep-bd: #eab308;
            --d-stat-ind: #bf5af2;
            --d-stat-ind-bd: #c084fc;
        }

        /* 主题 2：樱粉手账 (Light & Dark) — 保留原版纸感与马卡龙进度条 */
        .nt-detail-wrap.theme-pink {
            --d-page-bg: #f6efe9;
            --d-card-bg: #fdfbf7;
            --d-card-bg-img: radial-gradient(circle at 88% 12%, rgba(216, 67, 21, 0.08), transparent 44%),
                             repeating-linear-gradient(transparent, transparent 27px, rgba(216, 67, 21, 0.08) 28px);
            --d-text: #1a1a1a;
            --d-mute: #574c48;
            --d-border: #e0dcd3;
            --d-accent: #d84315;
            --d-accent-sub: #8b0000;
            --d-accent-soft: rgba(255, 182, 193, 0.28);
            --d-track: rgba(216, 67, 21, 0.09);
            --d-shadow: 0 4px 14px rgba(139, 0, 0, 0.08);
            --d-stat-int: #81c7a5;
            --d-stat-int-bd: #559677;
            --d-stat-cha: #f29cae;
            --d-stat-cha-bd: #cc6b80;
            --d-stat-str: #f7a072;
            --d-stat-str-bd: #d97847;
            --d-stat-rep: #f5d67a;
            --d-stat-rep-bd: #c9aa51;
            --d-stat-ind: #b9a3d4;
            --d-stat-ind-bd: #8e7bb3;
        }
        .phone-shell.theme-dark .nt-detail-wrap.theme-pink {
            --d-page-bg: #0f0d0e;
            --d-card-bg: #161415;
            --d-card-bg-img: radial-gradient(circle at 88% 12%, rgba(255, 182, 193, 0.12), transparent 44%),
                             repeating-linear-gradient(transparent, transparent 27px, rgba(255, 182, 193, 0.08) 28px);
            --d-text: #f5f5f5;
            --d-mute: #c4b9bb;
            --d-border: #3a3234;
            --d-accent: #ffb6c1;
            --d-accent-sub: #ffe4e1;
            --d-accent-soft: rgba(255, 182, 193, 0.16);
            --d-track: rgba(255, 182, 193, 0.12);
            --d-shadow: 0 6px 18px rgba(0, 0, 0, 0.45);
        }

        /* 主题 3：鲨鱼冷蓝 (Light & Dark) — 保留原版情报冷蓝与深海进度条 */
        .nt-detail-wrap.theme-blue {
            --d-page-bg: #eef3f9;
            --d-card-bg: #fbfcfd;
            --d-card-bg-img: radial-gradient(circle at 88% 12%, rgba(0, 85, 212, 0.06), transparent 44%),
                             repeating-linear-gradient(transparent, transparent 27px, rgba(0, 85, 212, 0.06) 28px);
            --d-text: #1a202c;
            --d-mute: #4a5568;
            --d-border: #cbd5e0;
            --d-accent: #0055d4;
            --d-accent-sub: #003380;
            --d-accent-soft: rgba(0, 85, 212, 0.11);
            --d-track: rgba(0, 85, 212, 0.09);
            --d-shadow: 0 4px 14px rgba(0, 51, 128, 0.08);
            --d-stat-int: rgba(10, 132, 255, 0.72);
            --d-stat-int-bd: #0055d4;
            --d-stat-cha: rgba(0, 195, 224, 0.72);
            --d-stat-cha-bd: #0092ab;
            --d-stat-str: rgba(88, 86, 214, 0.72);
            --d-stat-str-bd: #5856d6;
            --d-stat-rep: rgba(100, 149, 237, 0.76);
            --d-stat-rep-bd: #4169e1;
            --d-stat-ind: rgba(0, 62, 165, 0.76);
            --d-stat-ind-bd: #002a7a;
        }
        .phone-shell.theme-dark .nt-detail-wrap.theme-blue {
            --d-page-bg: #05080d;
            --d-card-bg: #0a0e14;
            --d-card-bg-img: radial-gradient(circle at 88% 12%, rgba(0, 229, 255, 0.09), transparent 44%),
                             repeating-linear-gradient(transparent, transparent 27px, rgba(0, 229, 255, 0.06) 28px);
            --d-text: #e2e8f0;
            --d-mute: #a0aec0;
            --d-border: #2d3748;
            --d-accent: #00e5ff;
            --d-accent-sub: #80f2ff;
            --d-accent-soft: rgba(0, 229, 255, 0.14);
            --d-track: rgba(0, 229, 255, 0.11);
            --d-shadow: 0 6px 18px rgba(0, 0, 0, 0.5);
            --d-stat-int: rgba(10, 132, 255, 0.8);
            --d-stat-int-bd: #38bdf8;
            --d-stat-cha: rgba(0, 229, 255, 0.78);
            --d-stat-cha-bd: #22d3ee;
            --d-stat-str: rgba(110, 108, 240, 0.8);
            --d-stat-str-bd: #818cf8;
            --d-stat-rep: rgba(100, 149, 237, 0.82);
            --d-stat-rep-bd: #60a5fa;
            --d-stat-ind: rgba(29, 94, 214, 0.82);
            --d-stat-ind-bd: #3b82f6;
        }

        /* 详情页顶部三色切换栏 */
        .nt-theme-strip {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            padding: 8px 14px;
            background: var(--d-page-bg);
            border-bottom: 1px solid var(--d-border);
            flex-shrink: 0;
        }
        .nt-theme-pills {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            background: var(--nt-surface-soft);
            padding: 3px;
            border-radius: 999px;
        }
        .nt-theme-pill {
            border: none;
            background: transparent;
            color: var(--d-mute);
            font-size: 11px;
            font-weight: 800;
            padding: 4px 9px;
            border-radius: 999px;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            gap: 4px;
            transition: all 0.16s ease;
        }
        .nt-theme-pill.active {
            background: var(--d-card-bg);
            color: var(--d-accent);
            box-shadow: 0 1px 4px rgba(0, 0, 0, 0.14);
        }
        .nt-theme-dot {
            width: 8px;
            height: 8px;
            border-radius: 50%;
            flex-shrink: 0;
        }
        .nt-copy-btn {
            border: 1px solid var(--d-border);
            background: var(--d-card-bg);
            color: var(--d-accent);
            font-size: 11px;
            font-weight: 700;
            padding: 4px 9px;
            border-radius: 999px;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            gap: 4px;
        }
        .nt-copy-btn:active { transform: scale(0.94); }

        /* 历史快照切换条 */
        .nt-history-bar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            background: var(--d-card-bg);
            border: 1px solid var(--d-border);
            border-radius: 12px;
            padding: 6px 10px;
            margin-bottom: 10px;
            font-size: 11.5px;
            color: var(--d-mute);
        }
        .nt-history-nav {
            border: none;
            background: var(--d-accent-soft);
            color: var(--d-accent);
            width: 24px;
            height: 24px;
            border-radius: 50%;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 11px;
            cursor: pointer;
        }
        .nt-history-nav:disabled {
            opacity: 0.35;
            cursor: default;
        }
        .nt-history-label {
            font-weight: 700;
            color: var(--d-text);
            text-align: center;
            flex: 1;
        }

        /* 档案详情通用卡片 */
        .nt-card {
            background-color: var(--d-card-bg);
            background-image: var(--d-card-bg-img);
            border: 1px solid var(--d-border);
            border-radius: 15px;
            padding: 13px 14px;
            margin-bottom: 10px;
            box-shadow: var(--d-shadow);
            position: relative;
            overflow: hidden;
        }
        .nt-card-watermark {
            position: absolute;
            right: 10px;
            top: 8px;
            font-size: 28px;
            opacity: 0.14;
            pointer-events: none;
            line-height: 1;
        }
        .nt-card-title {
            font-size: 12px;
            font-weight: 800;
            color: var(--d-accent);
            letter-spacing: 0.4px;
            margin-bottom: 10px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 6px;
        }

        /* Hero 头部卡片 */
        .nt-hero {
            display: flex;
            align-items: center;
            gap: 13px;
            position: relative;
            z-index: 1;
        }
        .nt-hero-info {
            flex: 1;
            min-width: 0;
        }
        .nt-hero-name-line {
            display: flex;
            align-items: center;
            gap: 7px;
            flex-wrap: wrap;
            margin-bottom: 5px;
        }
        .nt-hero-name {
            font-size: 19px;
            font-weight: 900;
            color: var(--d-text);
            letter-spacing: -0.3px;
        }
        .nt-hero-faction {
            font-size: 11px;
            font-weight: 800;
            padding: 2px 8px;
            border-radius: 999px;
            color: #ffffff;
            text-shadow: 0 1px 1px rgba(0, 0, 0, 0.25);
        }
        .nt-hero-pills {
            display: flex;
            flex-wrap: wrap;
            gap: 5px;
        }
        .nt-id-pill {
            font-size: 11px;
            font-weight: 700;
            padding: 2px 8px;
            border-radius: 7px;
            background: var(--d-accent-soft);
            color: var(--d-accent-sub);
            border: 1px solid var(--d-border);
        }
        .nt-avatar-hint {
            font-size: 10px;
            color: var(--d-mute);
            margin-top: 4px;
        }
        .nt-id-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 8px;
            margin-top: 11px;
            padding-top: 10px;
            border-top: 1px dashed var(--d-border);
            position: relative;
            z-index: 1;
        }
        .nt-id-grid.single {
            grid-template-columns: 1fr;
        }
        .nt-id-col {
            background: var(--d-track);
            border: 1px solid var(--d-border);
            border-radius: 10px;
            padding: 8px 10px;
            min-width: 0;
        }
        .nt-id-col-label {
            font-size: 10px;
            font-weight: 800;
            color: var(--d-accent);
            margin-bottom: 4px;
            letter-spacing: 0.3px;
        }
        .nt-id-col-body {
            font-size: 11.5px;
            line-height: 1.52;
            color: var(--d-text);
            word-break: break-word;
            user-select: text;
            -webkit-user-select: text;
        }

        /* 情感与牵扯条 */
        .nt-aff-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            margin-bottom: 7px;
            flex-wrap: wrap;
        }
        .nt-aff-stage-wrap {
            display: flex;
            align-items: center;
            gap: 6px;
            flex-wrap: wrap;
        }
        .nt-aff-stage {
            font-size: 12.5px;
            font-weight: 800;
            padding: 2px 9px;
            border-radius: 999px;
            color: #ffffff;
            text-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
        }
        .nt-depth-badge {
            font-size: 11px;
            font-weight: 700;
            color: var(--d-mute);
            background: var(--d-track);
            padding: 2px 8px;
            border-radius: 999px;
        }
        .nt-aff-val {
            font-size: 15px;
            font-weight: 900;
            display: inline-flex;
            align-items: center;
            gap: 4px;
        }
        .nt-bar-track {
            position: relative;
            height: 10px;
            border-radius: 999px;
            background: var(--d-track);
            border: 1px solid var(--d-border);
            overflow: hidden;
        }
        .nt-bar-track.centered::after {
            content: '';
            position: absolute;
            left: 50%;
            top: 0;
            bottom: 0;
            width: 0;
            border-left: 1.5px dashed var(--d-mute);
            opacity: 0.65;
            z-index: 2;
            pointer-events: none;
        }
        .nt-bar-fill {
            height: 100%;
            border-radius: 999px;
            transition: width 0.35s ease;
            box-sizing: border-box;
        }
        .nt-scale-ticks {
            display: flex;
            justify-content: space-between;
            font-size: 9.5px;
            color: var(--d-mute);
            margin-top: 3px;
            padding: 0 2px;
        }
        .nt-susp-strip {
            margin-top: 10px;
            padding: 8px 10px;
            border-radius: 10px;
            background: var(--d-track);
            border: 1px solid var(--d-border);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            font-size: 12px;
        }
        .nt-susp-strip.warn {
            background: var(--nt-amber-soft);
            border-color: rgba(217, 119, 6, 0.3);
        }
        .nt-susp-strip.danger {
            background: var(--nt-red-soft);
            border-color: rgba(255, 59, 48, 0.32);
        }
        .nt-susp-val {
            font-weight: 800;
            display: inline-flex;
            align-items: center;
            gap: 4px;
        }

        /* 实时状态 3 格 */
        .nt-status-grid {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 7px;
        }
        .nt-status-tile {
            background: var(--d-track);
            border: 1px solid var(--d-border);
            border-radius: 11px;
            padding: 8px 9px;
            display: flex;
            flex-direction: column;
            gap: 4px;
            min-width: 0;
        }
        .nt-status-label {
            font-size: 10.5px;
            font-weight: 800;
            color: var(--d-accent);
        }
        .nt-status-val {
            font-size: 12px;
            font-weight: 600;
            color: var(--d-text);
            line-height: 1.38;
            word-break: break-word;
            user-select: text;
            -webkit-user-select: text;
        }

        /* 五维属性条 */
        .nt-stat-list {
            display: flex;
            flex-direction: column;
            gap: 9px;
        }
        .nt-stat-row {
            display: grid;
            grid-template-columns: 44px 1fr 56px;
            align-items: center;
            gap: 8px;
        }
        .nt-stat-name {
            font-size: 12px;
            font-weight: 800;
            color: var(--d-text);
        }
        .nt-stat-val-wrap {
            display: flex;
            align-items: center;
            justify-content: flex-end;
            gap: 4px;
            font-size: 12px;
            font-weight: 800;
            color: var(--d-text);
            white-space: nowrap;
        }
        .nt-delta {
            font-size: 10px;
            font-weight: 800;
            padding: 1px 4px;
            border-radius: 5px;
        }
        .nt-delta.up {
            background: var(--nt-green-soft);
            color: var(--nt-green);
        }
        .nt-delta.down {
            background: var(--nt-red-soft);
            color: var(--nt-red);
        }

        /* 黑料与社交网 */
        .nt-intel-block {
            margin-bottom: 10px;
        }
        .nt-intel-block:last-child { margin-bottom: 0; }
        .nt-intel-label {
            font-size: 11.5px;
            font-weight: 800;
            color: var(--d-accent-sub);
            margin-bottom: 5px;
        }
        .nt-intel-text {
            font-size: 12.5px;
            line-height: 1.62;
            color: var(--d-text);
            white-space: pre-wrap;
            word-break: break-word;
            background: var(--d-track);
            border: 1px solid var(--d-border);
            border-radius: 10px;
            padding: 9px 11px;
            user-select: text;
            -webkit-user-select: text;
        }
        .nt-related-row {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 6px;
            margin-top: 8px;
        }
        .nt-related-label {
            font-size: 11px;
            color: var(--d-mute);
            font-weight: 700;
        }
        .nt-related-chip {
            border: 1px solid var(--d-border);
            background: var(--d-accent-soft);
            color: var(--d-accent);
            font-size: 11px;
            font-weight: 800;
            padding: 3px 9px;
            border-radius: 999px;
            cursor: pointer;
        }
        .nt-related-chip:active { transform: scale(0.94); }

        /* 私人批注输入 */
        .nt-memo-area {
            width: 100%;
            min-height: 76px;
            box-sizing: border-box;
            border: 1px solid var(--d-border);
            border-radius: 10px;
            background: var(--d-track);
            color: var(--d-text);
            padding: 9px 11px;
            font-size: 12.5px;
            line-height: 1.55;
            font-family: inherit;
            resize: vertical;
            outline: none;
            user-select: text;
            -webkit-user-select: text;
        }
        .nt-memo-area:focus {
            border-color: var(--d-accent);
        }
        .nt-memo-status {
            font-size: 10.5px;
            color: var(--d-mute);
            font-weight: 600;
        }

        /* 随手记编辑器 */
        .nt-editor-wrap {
            flex: 1;
            min-height: 0;
            display: flex;
            flex-direction: column;
            padding: 12px 14px 16px;
            gap: 8px;
            background: var(--nt-surface);
        }
        .nt-editor-title {
            border: none;
            outline: none;
            background: transparent;
            color: var(--nt-text);
            font-size: 18px;
            font-weight: 900;
            font-family: inherit;
            width: 100%;
            user-select: text;
            -webkit-user-select: text;
        }
        .nt-editor-meta {
            display: flex;
            align-items: center;
            justify-content: space-between;
            font-size: 11px;
            color: var(--nt-muted);
            padding-bottom: 6px;
            border-bottom: 1px solid var(--nt-border);
        }
        .nt-editor-body {
            flex: 1;
            min-height: 160px;
            border: none;
            outline: none;
            background: transparent;
            color: var(--nt-text);
            font-size: 13.5px;
            line-height: 1.7;
            font-family: inherit;
            resize: none;
            width: 100%;
            user-select: text;
            -webkit-user-select: text;
        }
        .nt-danger-btn {
            border: 1px solid rgba(255, 59, 48, 0.35);
            background: var(--nt-red-soft);
            color: var(--nt-red);
            font-size: 11.5px;
            font-weight: 800;
            padding: 4px 10px;
            border-radius: 999px;
            cursor: pointer;
        }
    `;

    // ========================================================================
    // 工具函数
    // ========================================================================
    const escapeHtml = (str) => String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const sanitizeColor = (raw, fallback) => {
        const s = String(raw || '').trim();
        if (!s) return fallback;
        if (/^#[0-9a-fA-F]{3,8}$/.test(s)) return s;
        if (/^(rgb|rgba|hsl|hsla)\(\s*[0-9.,%\s/+-]+\s*\)$/i.test(s)) return s;
        if (/^[a-zA-Z]{3,24}$/.test(s)) return s;
        return fallback;
    };

    const getContrastTextColor = (colorStr) => {
        const s = String(colorStr || '').trim().toLowerCase();
        let r = null, g = null, b = null;
        if (/^#[0-9a-f]{3}$/.test(s)) {
            r = parseInt(s[1] + s[1], 16);
            g = parseInt(s[2] + s[2], 16);
            b = parseInt(s[3] + s[3], 16);
        } else if (/^#[0-9a-f]{6}([0-9a-f]{2})?$/.test(s)) {
            r = parseInt(s.slice(1, 3), 16);
            g = parseInt(s.slice(3, 5), 16);
            b = parseInt(s.slice(5, 7), 16);
        } else {
            const m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
            if (m) {
                r = parseInt(m[1], 10);
                g = parseInt(m[2], 10);
                b = parseInt(m[3], 10);
            } else if (['yellow', 'gold', 'lime', 'cyan', 'aqua', 'white', 'ivory', 'beige', 'khaki', 'pink', 'lightpink', 'lavender', 'wheat'].includes(s)) {
                return '#111827';
            }
        }
        if (r === null || g === null || b === null) return '#ffffff';
        const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        return luminance > 0.66 ? '#111827' : '#ffffff';
    };

    // 将含 <br> 或换行的文本整理为单行干净摘要（用于列表卡片与复制）
    const cleanInlineText = (raw, sep = ' · ') => {
        const s = String(raw == null ? '' : raw)
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<\/?(p|div|li|span|b|strong|i|em|small|u)[^>]*>/gi, '')
            .replace(/\r\n?/g, '\n');
        return s.split('\n').map((part) => part.trim()).filter(Boolean).join(sep);
    };

    // 安全渲染多行文本：先做 HTML 转义，再将 <br> 和换行还原为真实 <br>
    const formatMultilineHtml = (raw) => {
        const normalized = String(raw == null ? '' : raw)
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/\r\n?/g, '\n')
            .trim();
        if (!normalized) return '';
        return escapeHtml(normalized).replace(/\n/g, '<br>');
    };

    const parseNumeric = (raw) => {
        const s = String(raw == null ? '' : raw).trim();
        if (!s) return null;
        const m = s.match(/[+-]?\d+(?:\.\d+)?/);
        if (!m) return null;
        const n = parseFloat(m[0]);
        return Number.isFinite(n) ? n : null;
    };

    const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

    const calcZeroToHundredPct = (raw) => {
        const n = parseNumeric(raw);
        if (n === null) return 0;
        return clamp(n, 0, 100);
    };

    const calcBiDirectionalPct = (raw) => {
        const n = parseNumeric(raw);
        if (n === null) return 50;
        return clamp((clamp(n, -100, 100) + 100) / 2, 0, 100);
    };

    const classifySuspicion = (raw) => {
        const s = String(raw || '').trim();
        const n = parseNumeric(s);
        if (/高危|极高|高度|严重|警惕|暴露|怀疑极大/.test(s)) return 'danger';
        if (/中|略高|起疑|察觉|戒备/.test(s)) return 'warn';
        if (n !== null) {
            if (n >= 70) return 'danger';
            if (n >= 35) return 'warn';
        }
        return 'normal';
    };

    const formatClockTime = (ts) => {
        try {
            const d = new Date(ts || Date.now());
            const pad = (x) => String(x).padStart(2, '0');
            return `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
        } catch (e) {
            return '';
        }
    };

    // ========================================================================
    // <NPC档案> 解析器（完全兼容 21 项正则字段，同时容错空白与标签顺序）
    // ========================================================================
    const NPC_BLOCK_REGEX = /<NPC档案>([\s\S]*?)<\/NPC档案>/g;

    const extractTag = (block, tagName) => {
        const re = new RegExp(`<${tagName}>([\\s\\S]*?)<\\/${tagName}>`);
        const m = block.match(re);
        return m ? String(m[1] || '').trim() : '';
    };

    const buildSnapshotSignature = (snap) => [
        snap.name, snap.initial, snap.faction, snap.factionColor,
        snap.idLeft, snap.idRight,
        snap.intellect, snap.charm, snap.strength, snap.reputation, snap.indulgence,
        snap.depth, snap.affinity, snap.affinityColor, snap.stage,
        snap.mood, snap.outfit, snap.location,
        snap.intel, snap.network, snap.suspicion
    ].join('\u0001');

    const parseNpcDossiersFromFloors = (floorTexts) => {
        const floors = Array.isArray(floorTexts) ? floorTexts : [];
        const npcMap = new Map();

        floors.forEach((rawFloor, floorIdx) => {
            const text = String(rawFloor || '');
            if (!text || text.indexOf('<NPC档案>') === -1) return;

            NPC_BLOCK_REGEX.lastIndex = 0;
            let match;
            while ((match = NPC_BLOCK_REGEX.exec(text)) !== null) {
                const body = match[1] || '';
                const name = extractTag(body, '名称');
                if (!name) continue;

                const snap = {
                    floorIndex: floorIdx,
                    name,
                    initial: extractTag(body, '首字') || name.charAt(0).toUpperCase(),
                    faction: extractTag(body, '阵营') || '未分类',
                    factionColor: extractTag(body, '阵色') || '#64748b',
                    idLeft: extractTag(body, '档左'),
                    idRight: extractTag(body, '档右'),
                    intellect: extractTag(body, '智力'),
                    charm: extractTag(body, '魅力'),
                    strength: extractTag(body, '力量'),
                    reputation: extractTag(body, '名声'),
                    indulgence: extractTag(body, '放纵'),
                    depth: extractTag(body, '状态'),
                    affinity: extractTag(body, '好感'),
                    affinityColor: extractTag(body, '好色'),
                    stage: extractTag(body, '阶段'),
                    mood: extractTag(body, '情绪'),
                    outfit: extractTag(body, '穿着'),
                    location: extractTag(body, '位置'),
                    intel: extractTag(body, '信息'),
                    network: extractTag(body, '网络'),
                    suspicion: extractTag(body, '猜忌')
                };
                snap._sig = buildSnapshotSignature(snap);

                if (!npcMap.has(name)) {
                    npcMap.set(name, {
                        name,
                        latestFloorIndex: floorIdx,
                        history: [snap]
                    });
                } else {
                    const entry = npcMap.get(name);
                    entry.latestFloorIndex = floorIdx;
                    const prev = entry.history[entry.history.length - 1];
                    if (!prev || prev._sig !== snap._sig) {
                        entry.history.push(snap);
                    } else {
                        prev.floorIndex = floorIdx;
                    }
                }
            }
        });

        const list = [];
        npcMap.forEach((entry) => {
            // 计算每个快照相较上一个快照的数值 Delta
            entry.history.forEach((snap, idx) => {
                const prev = idx > 0 ? entry.history[idx - 1] : null;
                const deltas = {};
                if (prev) {
                    ['intellect', 'charm', 'strength', 'reputation', 'indulgence', 'affinity', 'suspicion'].forEach((k) => {
                        const curN = parseNumeric(snap[k]);
                        const prevN = parseNumeric(prev[k]);
                        if (curN !== null && prevN !== null) {
                            const diff = Math.round((curN - prevN) * 10) / 10;
                            if (diff !== 0) deltas[k] = diff;
                        }
                    });
                }
                snap.deltas = deltas;
            });
            entry.latest = entry.history[entry.history.length - 1];
            list.push(entry);
        });

        list.sort((a, b) => b.latestFloorIndex - a.latestFloorIndex);
        return list;
    };

    // ========================================================================
    // 创建备忘录独立 App 实例
    // ========================================================================
    const createNotesApp = (ctx) => {
        const {
            hostWin,
            hostDoc,
            shadow,
            localConfig,
            uiState,
            notifyIsland,
            renderCurrentApp,
            getCurrentChatKey,
            getChatFloorTexts,
            resyncChatHistory,
            renderAvatarHtml
        } = ctx;

        const STYLE_ELEMENT_ID = 'st-phone-app-style-notes';
        const ensureNotesStyle = () => {
            if (!shadow || !hostDoc) return;
            try {
                let stEl = typeof shadow.getElementById === 'function'
                    ? shadow.getElementById(STYLE_ELEMENT_ID)
                    : null;
                if (!stEl) {
                    stEl = hostDoc.createElement('style');
                    stEl.id = STYLE_ELEMENT_ID;
                    stEl.textContent = STYLE_TEXT;
                    shadow.appendChild(stEl);
                } else if (stEl.textContent !== STYLE_TEXT) {
                    stEl.textContent = STYLE_TEXT;
                }
            } catch (e) {}
        };
        ensureNotesStyle();

        let npcList = [];
        let npcByName = new Map();

        const localView = {
            searchQuery: '',
            factionFilter: 'all',        // 'all' | 'pinned' | factionName
            snapshotIndexMap: {},        // npcName -> selected history index (default latest)
            confirmDeleteFreeId: ''
        };

        // --- 持久化辅助 ---
        const getStorage = () => {
            try { return hostWin.localStorage; } catch (e) {}
            try { return window.localStorage; } catch (e) {}
            return null;
        };

        const getChatKeySafe = () => {
            try {
                const k = typeof getCurrentChatKey === 'function' ? getCurrentChatKey() : '';
                return k || 'default_chat';
            } catch (e) {
                return 'default_chat';
            }
        };

        const loadTheme = () => {
            const st = getStorage();
            if (!st) return 'native';
            try {
                const saved = st.getItem(THEME_STORAGE_KEY);
                return VALID_THEMES.includes(saved) ? saved : 'native';
            } catch (e) {
                return 'native';
            }
        };

        const saveTheme = (theme) => {
            if (!VALID_THEMES.includes(theme)) return;
            const st = getStorage();
            if (!st) return;
            try { st.setItem(THEME_STORAGE_KEY, theme); } catch (e) {}
        };

        const loadChatJson = (prefix, fallback) => {
            const st = getStorage();
            if (!st) return fallback;
            try {
                const raw = st.getItem(prefix + getChatKeySafe());
                if (!raw) return fallback;
                const parsed = JSON.parse(raw);
                return parsed != null ? parsed : fallback;
            } catch (e) {
                return fallback;
            }
        };

        const saveChatJson = (prefix, value) => {
            const st = getStorage();
            if (!st) return;
            try { st.setItem(prefix + getChatKeySafe(), JSON.stringify(value)); } catch (e) {}
        };

        const getPinnedMap = () => {
            const m = loadChatJson(PIN_STORAGE_PREFIX, {});
            return (m && typeof m === 'object' && !Array.isArray(m)) ? m : {};
        };

        const togglePinNpc = (name) => {
            const map = getPinnedMap();
            if (map[name]) delete map[name];
            else map[name] = Date.now();
            saveChatJson(PIN_STORAGE_PREFIX, map);
        };

        const getNpcMemoMap = () => {
            const m = loadChatJson(NPC_MEMO_STORAGE_PREFIX, {});
            return (m && typeof m === 'object' && !Array.isArray(m)) ? m : {};
        };

        const saveNpcMemo = (name, text) => {
            const map = getNpcMemoMap();
            const trimmed = String(text || '');
            if (!trimmed.trim()) {
                delete map[name];
            } else {
                map[name] = { text: trimmed, updatedAt: Date.now() };
            }
            saveChatJson(NPC_MEMO_STORAGE_PREFIX, map);
        };

        const getFreeNotes = () => {
            const arr = loadChatJson(FREE_NOTES_STORAGE_PREFIX, []);
            return Array.isArray(arr) ? arr : [];
        };

        const saveFreeNotes = (list) => {
            saveChatJson(FREE_NOTES_STORAGE_PREFIX, Array.isArray(list) ? list : []);
        };

        // --- 数据同步 ---
        const syncFromFloors = (floorTexts) => {
            const texts = Array.isArray(floorTexts)
                ? floorTexts
                : (typeof getChatFloorTexts === 'function' ? getChatFloorTexts() : []);
            npcList = parseNpcDossiersFromFloors(texts);
            npcByName = new Map();
            npcList.forEach((item) => npcByName.set(item.name, item));
        };

        // --- 头像渲染：优先匹配主手机 customAvatars / avatars.json（含中英括号别名），否则回退首字+阵色 ---
        const resolveCustomAvatarKey = (name) => {
            try {
                const map = localConfig && localConfig.customAvatars;
                if (!map || typeof map !== 'object') return '';
                const raw = String(name || '').trim();
                if (!raw) return '';
                const candidates = [raw];
                const stripped = raw.replace(/[（(][^）)]*[）)]/g, '').trim();
                if (stripped && stripped !== raw) candidates.push(stripped);
                const parenMatch = raw.match(/[（(]([^）)]+)[）)]/);
                if (parenMatch && parenMatch[1]) candidates.push(parenMatch[1].trim());
                for (const key of candidates) {
                    if (map[key] && map[key].value) return key;
                }
                return '';
            } catch (e) {
                return '';
            }
        };

        const buildNpcAvatarMarkup = (snap, { large = false, editable = false } = {}) => {
            const safeName = escapeHtml(snap.name);
            const sizeCls = large ? 'large' : '';
            const matchedKey = resolveCustomAvatarKey(snap.name);
            if (matchedKey && typeof renderAvatarHtml === 'function') {
                return `<div class="nt-avatar-wrap ${sizeCls}">${renderAvatarHtml(matchedKey, 'nt-avatar-photo', { editable })}</div>`;
            }
            const bgColor = sanitizeColor(snap.factionColor, '#64748b');
            const textColor = getContrastTextColor(bgColor);
            const shadowStyle = textColor === '#ffffff' ? 'text-shadow:0 1px 2px rgba(0,0,0,0.22);' : 'text-shadow:none;';
            const initial = escapeHtml((snap.initial || snap.name.charAt(0) || '?').slice(0, 2));
            const editAttrs = editable
                ? ` data-npc-avatar="${safeName}" title="点击为 ${safeName} 设置自定义头像" style="cursor:pointer;background:${bgColor};color:${textColor};${shadowStyle}"`
                : ` style="background:${bgColor};color:${textColor};${shadowStyle}"`;
            return `<div class="nt-avatar-wrap ${sizeCls}"><div class="nt-avatar-monogram"${editAttrs}>${initial}</div></div>`;
        };

        // --- 复制文本辅助 ---
        const copyTextSafe = async (text, toastMsg) => {
            let copied = false;
            try {
                if (hostWin.navigator && hostWin.navigator.clipboard && hostWin.navigator.clipboard.writeText) {
                    await hostWin.navigator.clipboard.writeText(text);
                    copied = true;
                }
            } catch (e) {}
            if (!copied) {
                try {
                    const ta = hostDoc.createElement('textarea');
                    ta.value = text;
                    ta.style.position = 'fixed';
                    ta.style.opacity = '0';
                    hostDoc.body.appendChild(ta);
                    ta.select();
                    copied = hostDoc.execCommand('copy');
                    ta.remove();
                } catch (e) {}
            }
            if (typeof notifyIsland === 'function') {
                notifyIsland(copied ? (toastMsg || '已复制到剪贴板') : '复制失败，请手动选中复制');
            }
        };

        const renderDeltaBadge = (val) => {
            if (typeof val !== 'number' || !Number.isFinite(val) || val === 0) return '';
            const cls = val > 0 ? 'up' : 'down';
            const prefix = val > 0 ? '+' : '';
            return `<span class="nt-delta ${cls}">${prefix}${val}</span>`;
        };

        // ====================================================================
        // 渲染：首页人物列表 HTML（支持搜索原地增量刷新）
        // ====================================================================
        const buildNpcListHtml = () => {
            const pinnedMap = getPinnedMap();
            const q = localView.searchQuery.trim().toLowerCase();

            const filtered = npcList.filter((entry) => {
                const s = entry.latest;
                if (localView.factionFilter === 'pinned' && !pinnedMap[entry.name]) return false;
                if (localView.factionFilter !== 'all' && localView.factionFilter !== 'pinned' && s.faction !== localView.factionFilter) {
                    return false;
                }
                if (!q) return true;
                const haystack = [
                    s.name, s.faction, s.idLeft, s.idRight, s.stage,
                    s.mood, s.outfit, s.location, s.intel, s.network
                ].join(' ').toLowerCase();
                return haystack.includes(q);
            });

            if (npcList.length === 0) {
                return `
                    <div class="nt-empty">
                        <div class="nt-empty-icon">📒</div>
                        <div class="nt-empty-title">还没有收录人物档案</div>
                        <div class="nt-empty-desc">
                            对话中出现 <code>&lt;NPC档案&gt;</code> 后，这里会自动按人物归档并记录每次数值变动。<br>
                            也可以切换到「随手记」自己写备忘。
                        </div>
                        <button type="button" class="nt-empty-btn" id="nt-empty-sync-btn">刷新扫描对话</button>
                    </div>
                `;
            }

            if (filtered.length === 0) {
                return `
                    <div class="nt-empty">
                        <div class="nt-empty-icon">🔍</div>
                        <div class="nt-empty-title">没有匹配的人物档案</div>
                        <div class="nt-empty-desc">试试更换关键词或切换阵营筛选条件。</div>
                    </div>
                `;
            }

            const pinnedItems = filtered.filter((e) => Boolean(pinnedMap[e.name]));
            const normalItems = filtered.filter((e) => !pinnedMap[e.name]);

            const renderRow = (entry) => {
                const s = entry.latest;
                const isPinned = Boolean(pinnedMap[entry.name]);
                const fColor = sanitizeColor(s.factionColor, '#64748b');
                const aColor = sanitizeColor(s.affinityColor, '#e11d48');
                const suspLevel = classifySuspicion(s.suspicion);
                const suspCls = suspLevel === 'danger' ? 'danger' : (suspLevel === 'warn' ? 'warn' : '');
                const cleanLoc = cleanInlineText(s.location, ' ');
                const cleanLeft = cleanInlineText(s.idLeft, ' · ');
                const cleanIntel = cleanInlineText(s.intel, ' ');
                const snippet = cleanLoc
                    ? `📍 ${cleanLoc}${cleanLeft ? ` · ${cleanLeft}` : ''}`
                    : (cleanLeft || cleanIntel || '点击查看完整档案');

                return `
                    <div class="nt-npc-row" data-nt-open-npc="${escapeHtml(entry.name)}">
                        ${buildNpcAvatarMarkup(s, { large: false, editable: false })}
                        <div class="nt-npc-main">
                            <div class="nt-npc-top">
                                <div class="nt-npc-name-row">
                                    <span class="nt-npc-name">${escapeHtml(s.name)}</span>
                                    <span class="nt-faction-tag">
                                        <span class="nt-chip-dot" style="background:${fColor};"></span>
                                        ${escapeHtml(s.faction)}
                                    </span>
                                </div>
                                <div class="nt-row-right">
                                    ${entry.history.length > 1 ? `<span class="nt-snap-badge">${entry.history.length}条</span>` : ''}
                                    <button type="button" class="nt-pin-mini ${isPinned ? 'pinned' : ''}" data-nt-pin-npc="${escapeHtml(entry.name)}" title="${isPinned ? '取消置顶' : '置顶档案'}">
                                        <i class="fas fa-thumbtack"></i>
                                    </button>
                                </div>
                            </div>
                            <div class="nt-npc-meta">
                                <span class="nt-aff-pill" style="color:${aColor};">
                                    ♥ ${escapeHtml(s.stage || '好感')} ${escapeHtml(s.affinity || '0')}
                                </span>
                                ${s.suspicion ? `<span class="nt-susp-pill ${suspCls}">猜忌 ${escapeHtml(s.suspicion)}</span>` : ''}
                                ${s.mood ? `<span>🎭 ${escapeHtml(s.mood)}</span>` : ''}
                            </div>
                            <div class="nt-npc-sub">${escapeHtml(snippet)}</div>
                        </div>
                    </div>
                `;
            };

            let html = '';
            if (pinnedItems.length > 0) {
                html += `<div class="nt-section-title"><span>📌 已置顶</span><span>${pinnedItems.length}</span></div>`;
                html += `<div class="nt-group-list">${pinnedItems.map(renderRow).join('')}</div>`;
            }
            if (normalItems.length > 0) {
                html += `<div class="nt-section-title"><span>人物档案</span><span>${normalItems.length}</span></div>`;
                html += `<div class="nt-group-list">${normalItems.map(renderRow).join('')}</div>`;
            }
            return html;
        };

        // ====================================================================
        // 渲染：首页随手记列表 HTML
        // ====================================================================
        const buildFreeListHtml = () => {
            const notes = getFreeNotes().slice().sort((a, b) => {
                if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
                return (b.updatedAt || 0) - (a.updatedAt || 0);
            });
            const q = localView.searchQuery.trim().toLowerCase();
            const filtered = q
                ? notes.filter((n) => `${n.title || ''} ${n.body || ''}`.toLowerCase().includes(q))
                : notes;

            if (notes.length === 0) {
                return `
                    <div class="nt-empty">
                        <div class="nt-empty-icon">📝</div>
                        <div class="nt-empty-title">暂无随手记</div>
                        <div class="nt-empty-desc">
                            记录剧情线索、伏笔、攻略计划或灵感，数据按当前对话自动保存。
                        </div>
                        <button type="button" class="nt-empty-btn" id="nt-empty-new-free">新建一条备忘</button>
                    </div>
                `;
            }

            if (filtered.length === 0) {
                return `
                    <div class="nt-empty">
                        <div class="nt-empty-icon">🔍</div>
                        <div class="nt-empty-title">没有找到相关随手记</div>
                        <div class="nt-empty-desc">换个关键词试试吧。</div>
                    </div>
                `;
            }

            const renderFreeRow = (n) => {
                const title = (n.title || '').trim() || '无标题备忘';
                const preview = (n.body || '').trim().replace(/\s+/g, ' ') || '暂无正文内容';
                return `
                    <div class="nt-free-row" data-nt-open-free="${escapeHtml(n.id)}">
                        <div class="nt-free-top">
                            <span class="nt-free-title">${n.pinned ? '📌 ' : ''}${escapeHtml(title)}</span>
                            <span class="nt-free-time">${escapeHtml(formatClockTime(n.updatedAt))}</span>
                        </div>
                        <div class="nt-free-preview">${escapeHtml(preview)}</div>
                    </div>
                `;
            };

            return `
                <div class="nt-section-title"><span>我的随手记</span><span>${filtered.length}</span></div>
                <div class="nt-group-list">${filtered.map(renderFreeRow).join('')}</div>
            `;
        };

        // ====================================================================
        // 渲染：人物档案详情页（三色主题）
        // ====================================================================
        const renderNpcDetailView = (viewport, entry) => {
            const theme = loadTheme();
            const pinnedMap = getPinnedMap();
            const isPinned = Boolean(pinnedMap[entry.name]);
            const totalSnaps = entry.history.length;
            let snapIdx = typeof localView.snapshotIndexMap[entry.name] === 'number'
                ? localView.snapshotIndexMap[entry.name]
                : totalSnaps - 1;
            snapIdx = clamp(snapIdx, 0, totalSnaps - 1);
            const s = entry.history[snapIdx];
            const d = s.deltas || {};

            const fColor = sanitizeColor(s.factionColor, '#64748b');
            const fTextColor = getContrastTextColor(fColor);
            const aColor = sanitizeColor(s.affinityColor, theme === 'blue' ? '#0055d4' : (theme === 'pink' ? '#d84315' : '#e11d48'));
            const aTextColor = getContrastTextColor(aColor);
            const affPct = calcBiDirectionalPct(s.affinity);
            const suspLevel = classifySuspicion(s.suspicion);
            const suspCls = suspLevel === 'danger' ? 'danger' : (suspLevel === 'warn' ? 'warn' : '');
            const watermark = theme === 'pink' ? '🌸' : (theme === 'blue' ? '🦈' : '');

            const memoMap = getNpcMemoMap();
            const curMemo = memoMap[entry.name] || { text: '', updatedAt: 0 };

            // 自动探测「盘踞网」中提到的其他已收录人物，提供一键跳转胶囊
            const relatedNpcs = [];
            if (s.network) {
                npcList.forEach((other) => {
                    if (other.name !== entry.name && other.name.length >= 2 && s.network.includes(other.name)) {
                        relatedNpcs.push(other.name);
                    }
                });
            }

            const stats = [
                { key: 'intellect', label: '智力', raw: s.intellect, pct: calcZeroToHundredPct(s.intellect), centered: false, bgVar: 'var(--d-stat-int)', bdVar: 'var(--d-stat-int-bd)' },
                { key: 'charm', label: '魅力', raw: s.charm, pct: calcZeroToHundredPct(s.charm), centered: false, bgVar: 'var(--d-stat-cha)', bdVar: 'var(--d-stat-cha-bd)' },
                { key: 'strength', label: '力量', raw: s.strength, pct: calcZeroToHundredPct(s.strength), centered: false, bgVar: 'var(--d-stat-str)', bdVar: 'var(--d-stat-str-bd)' },
                { key: 'reputation', label: '名声', raw: s.reputation, pct: calcBiDirectionalPct(s.reputation), centered: true, bgVar: 'var(--d-stat-rep)', bdVar: 'var(--d-stat-rep-bd)' },
                { key: 'indulgence', label: '放纵', raw: s.indulgence, pct: calcZeroToHundredPct(s.indulgence), centered: false, bgVar: 'var(--d-stat-ind)', bdVar: 'var(--d-stat-ind-bd)' }
            ];

            viewport.innerHTML = `
                <div class="nt-container">
                    <div class="nt-header">
                        <div class="nt-header-left">
                            <button type="button" class="nt-back-btn" id="nt-detail-back">
                                <i class="fas fa-chevron-left"></i><span>档案</span>
                            </button>
                            <div class="nt-brand-wrap">
                                <span class="nt-brand-title">${escapeHtml(s.name)}</span>
                            </div>
                        </div>
                        <div class="nt-header-actions">
                            <button type="button" class="nt-icon-btn ${isPinned ? 'active' : ''}" id="nt-detail-pin" title="${isPinned ? '取消置顶' : '置顶该人物'}">
                                <i class="fas fa-thumbtack"></i>
                            </button>
                            <button type="button" class="nt-icon-btn" id="nt-detail-sync" title="重新扫描对话">
                                <i class="fas fa-rotate"></i>
                            </button>
                        </div>
                    </div>

                    <div class="nt-detail-wrap theme-${theme}">
                        <div class="nt-theme-strip">
                            <div class="nt-theme-pills" role="tablist" aria-label="档案配色主题">
                                <button type="button" class="nt-theme-pill ${theme === 'native' ? 'active' : ''}" data-nt-theme="native">
                                    <span class="nt-theme-dot" style="background:#f5a623;"></span>原生
                                </button>
                                <button type="button" class="nt-theme-pill ${theme === 'pink' ? 'active' : ''}" data-nt-theme="pink">
                                    <span class="nt-theme-dot" style="background:#f29cae;"></span>樱粉
                                </button>
                                <button type="button" class="nt-theme-pill ${theme === 'blue' ? 'active' : ''}" data-nt-theme="blue">
                                    <span class="nt-theme-dot" style="background:#0055d4;"></span>冷蓝
                                </button>
                            </div>
                            <button type="button" class="nt-copy-btn" id="nt-copy-dossier">
                                <i class="far fa-copy"></i> 复制摘要
                            </button>
                        </div>

                        <div class="nt-scroll">
                            ${totalSnaps > 1 ? `
                                <div class="nt-history-bar">
                                    <button type="button" class="nt-history-nav" id="nt-snap-prev" ${snapIdx <= 0 ? 'disabled' : ''} title="查看更早记录">
                                        <i class="fas fa-chevron-left"></i>
                                    </button>
                                    <span class="nt-history-label">
                                        记录 ${snapIdx + 1} / ${totalSnaps}${snapIdx === totalSnaps - 1 ? '（最新）' : ''} · 楼层 #${s.floorIndex + 1}
                                    </span>
                                    <button type="button" class="nt-history-nav" id="nt-snap-next" ${snapIdx >= totalSnaps - 1 ? 'disabled' : ''} title="查看更新记录">
                                        <i class="fas fa-chevron-right"></i>
                                    </button>
                                </div>
                            ` : ''}

                            <!-- 头部人物名片 -->
                            <div class="nt-card">
                                ${watermark ? `<div class="nt-card-watermark" aria-hidden="true">${watermark}</div>` : ''}
                                <div class="nt-hero">
                                    ${buildNpcAvatarMarkup(s, { large: true, editable: true })}
                                    <div class="nt-hero-info">
                                        <div class="nt-hero-name-line">
                                            <span class="nt-hero-name">${escapeHtml(s.name)}</span>
                                            <span class="nt-hero-faction" style="background:${fColor};color:${fTextColor};${fTextColor === '#ffffff' ? '' : 'text-shadow:none;'}">${escapeHtml(s.faction)}</span>
                                        </div>
                                        <div class="nt-avatar-hint">轻点头像可自定义人物立绘 / 照片</div>
                                    </div>
                                </div>
                                ${(s.idLeft || s.idRight) ? `
                                    <div class="nt-id-grid ${(!s.idLeft || !s.idRight) ? 'single' : ''}">
                                        ${s.idLeft ? `
                                            <div class="nt-id-col">
                                                <div class="nt-id-col-label">身份特征</div>
                                                <div class="nt-id-col-body">${formatMultilineHtml(s.idLeft)}</div>
                                            </div>
                                        ` : ''}
                                        ${s.idRight ? `
                                            <div class="nt-id-col">
                                                <div class="nt-id-col-label">社交阵营</div>
                                                <div class="nt-id-col-body">${formatMultilineHtml(s.idRight)}</div>
                                            </div>
                                        ` : ''}
                                    </div>
                                ` : ''}
                            </div>

                            <!-- 情感牵扯与猜忌 -->
                            <div class="nt-card">
                                <div class="nt-card-title">
                                    <span>情感与牵扯</span>
                                    ${s.depth ? `<span class="nt-depth-badge">${escapeHtml(s.depth)}</span>` : ''}
                                </div>
                                <div class="nt-aff-header">
                                    <div class="nt-aff-stage-wrap">
                                        <span class="nt-aff-stage" style="background:${aColor};color:${aTextColor};${aTextColor === '#ffffff' ? '' : 'text-shadow:none;'}">${escapeHtml(s.stage || '关系状态')}</span>
                                    </div>
                                    <span class="nt-aff-val" style="color:${aColor};">
                                        ${escapeHtml(s.affinity || '0')}
                                        ${renderDeltaBadge(d.affinity)}
                                    </span>
                                </div>
                                <div class="nt-bar-track centered">
                                    <div class="nt-bar-fill" style="width:${affPct}%;background:${aColor};"></div>
                                </div>
                                <div class="nt-scale-ticks">
                                    <span>-100</span>
                                    <span>0</span>
                                    <span>+100</span>
                                </div>
                                <div class="nt-susp-strip ${suspCls}">
                                    <span>⚠️ 猜忌值</span>
                                    <span class="nt-susp-val">
                                        ${escapeHtml(s.suspicion || '无')}
                                        ${renderDeltaBadge(d.suspicion)}
                                    </span>
                                </div>
                            </div>

                            <!-- 实时状态 3 格 -->
                            <div class="nt-card">
                                <div class="nt-card-title"><span>当前状态</span></div>
                                <div class="nt-status-grid">
                                    <div class="nt-status-tile">
                                        <span class="nt-status-label">🎭 情绪</span>
                                        <span class="nt-status-val">${formatMultilineHtml(s.mood) || '—'}</span>
                                    </div>
                                    <div class="nt-status-tile">
                                        <span class="nt-status-label">👕 穿着</span>
                                        <span class="nt-status-val">${formatMultilineHtml(s.outfit) || '—'}</span>
                                    </div>
                                    <div class="nt-status-tile">
                                        <span class="nt-status-label">📍 位置</span>
                                        <span class="nt-status-val">${formatMultilineHtml(s.location) || '—'}</span>
                                    </div>
                                </div>
                            </div>

                            <!-- 五维属性 -->
                            <div class="nt-card">
                                <div class="nt-card-title"><span>五维属性</span></div>
                                <div class="nt-stat-list">
                                    ${stats.map((st) => `
                                        <div class="nt-stat-row">
                                            <span class="nt-stat-name">${st.label}</span>
                                            <div class="nt-bar-track ${st.centered ? 'centered' : ''}">
                                                <div class="nt-bar-fill" style="width:${st.pct}%;background:${st.bgVar};border-right:2px solid ${st.bdVar};"></div>
                                            </div>
                                            <span class="nt-stat-val-wrap">
                                                ${escapeHtml(st.raw || '0')}
                                                ${renderDeltaBadge(d[st.key])}
                                            </span>
                                        </div>
                                    `).join('')}
                                </div>
                            </div>

                            <!-- 情报与社交网 -->
                            <div class="nt-card">
                                <div class="nt-card-title"><span>情报与关系网</span></div>
                                <div class="nt-intel-block">
                                    <div class="nt-intel-label">📝 黑料与备注</div>
                                    <div class="nt-intel-text">${formatMultilineHtml(s.intel) || '暂无记录'}</div>
                                </div>
                                <div class="nt-intel-block">
                                    <div class="nt-intel-label">🕸️ 盘踞网</div>
                                    <div class="nt-intel-text">${formatMultilineHtml(s.network) || '暂无记录'}</div>
                                    ${relatedNpcs.length > 0 ? `
                                        <div class="nt-related-row">
                                            <span class="nt-related-label">关联档案：</span>
                                            ${relatedNpcs.map((rName) => `<button type="button" class="nt-related-chip" data-nt-jump-npc="${escapeHtml(rName)}">${escapeHtml(rName)}</button>`).join('')}
                                        </div>
                                    ` : ''}
                                </div>
                            </div>

                            <!-- 我的私人批注 -->
                            <div class="nt-card">
                                <div class="nt-card-title">
                                    <span>✍️ 我的私人批注</span>
                                    <span class="nt-memo-status" id="nt-memo-status">
                                        ${curMemo.updatedAt ? `已保存 · ${formatClockTime(curMemo.updatedAt)}` : '按对话自动保存'}
                                    </span>
                                </div>
                                <textarea class="nt-memo-area" id="nt-npc-memo-input" placeholder="记下你对 ${escapeHtml(s.name)} 的观察、怀疑或攻略计划…">${escapeHtml(curMemo.text || '')}</textarea>
                            </div>
                        </div>
                    </div>
                </div>
            `;

            // 绑定详情页事件
            viewport.querySelector('#nt-detail-back')?.addEventListener('click', () => {
                uiState.notesSelectedNpc = '';
                renderCurrentApp();
            });

            viewport.querySelector('#nt-detail-pin')?.addEventListener('click', () => {
                togglePinNpc(entry.name);
                renderCurrentApp();
            });

            viewport.querySelector('#nt-detail-sync')?.addEventListener('click', () => {
                if (typeof resyncChatHistory === 'function') resyncChatHistory();
                syncFromFloors();
                delete localView.snapshotIndexMap[entry.name];
                if (typeof notifyIsland === 'function') notifyIsland(`已刷新档案（共 ${npcList.length} 位）`);
                renderCurrentApp();
            });

            viewport.querySelectorAll('[data-nt-theme]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const nextTheme = btn.getAttribute('data-nt-theme');
                    if (VALID_THEMES.includes(nextTheme)) {
                        saveTheme(nextTheme);
                        renderCurrentApp();
                    }
                });
            });

            viewport.querySelector('#nt-snap-prev')?.addEventListener('click', () => {
                if (snapIdx > 0) {
                    localView.snapshotIndexMap[entry.name] = snapIdx - 1;
                    renderCurrentApp();
                }
            });

            viewport.querySelector('#nt-snap-next')?.addEventListener('click', () => {
                if (snapIdx < totalSnaps - 1) {
                    localView.snapshotIndexMap[entry.name] = snapIdx + 1;
                    renderCurrentApp();
                }
            });

            viewport.querySelectorAll('[data-nt-jump-npc]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const target = btn.getAttribute('data-nt-jump-npc');
                    if (target && npcByName.has(target)) {
                        uiState.notesSelectedNpc = target;
                        renderCurrentApp();
                    }
                });
            });

            viewport.querySelector('#nt-copy-dossier')?.addEventListener('click', () => {
                const summary = [
                    `【人物档案】${s.name}（${s.faction}）`,
                    `身份：${[cleanInlineText(s.idLeft), cleanInlineText(s.idRight)].filter(Boolean).join(' / ') || '无'}`,
                    `关系：${s.stage || ''}（好感 ${s.affinity || '0'}｜牵扯 ${s.depth || '无'}｜猜忌 ${s.suspicion || '无'}）`,
                    `状态：情绪 ${cleanInlineText(s.mood) || '—'}｜穿着 ${cleanInlineText(s.outfit) || '—'}｜位置 ${cleanInlineText(s.location) || '—'}`,
                    `五维：智力 ${s.intellect} / 魅力 ${s.charm} / 力量 ${s.strength} / 名声 ${s.reputation} / 放纵 ${s.indulgence}`,
                    s.intel ? `黑料与备注：${cleanInlineText(s.intel, '\n')}` : '',
                    s.network ? `盘踞网：${cleanInlineText(s.network, '\n')}` : ''
                ].filter(Boolean).join('\n');
                copyTextSafe(summary, `已复制 ${s.name} 的档案摘要`);
            });

            const memoInput = viewport.querySelector('#nt-npc-memo-input');
            const memoStatus = viewport.querySelector('#nt-memo-status');
            if (memoInput) {
                let saveTimer = null;
                const commitMemo = () => {
                    saveNpcMemo(entry.name, memoInput.value);
                    if (memoStatus) {
                        memoStatus.textContent = memoInput.value.trim()
                            ? `已保存 · ${formatClockTime(Date.now())}`
                            : '已清空';
                    }
                };
                memoInput.addEventListener('input', () => {
                    if (memoStatus) memoStatus.textContent = '正在保存…';
                    if (saveTimer) clearTimeout(saveTimer);
                    saveTimer = setTimeout(commitMemo, 260);
                });
                memoInput.addEventListener('blur', () => {
                    if (saveTimer) clearTimeout(saveTimer);
                    commitMemo();
                });
            }
        };

        // ====================================================================
        // 渲染：随手记详情/编辑页
        // ====================================================================
        const renderFreeNoteEditor = (viewport, noteId) => {
            const notes = getFreeNotes();
            const note = notes.find((n) => n.id === noteId);
            if (!note) {
                uiState.notesSelectedFreeId = '';
                renderNotesApp(viewport);
                return;
            }
            const confirmingDel = localView.confirmDeleteFreeId === note.id;

            viewport.innerHTML = `
                <div class="nt-container">
                    <div class="nt-header">
                        <div class="nt-header-left">
                            <button type="button" class="nt-back-btn" id="nt-free-back">
                                <i class="fas fa-chevron-left"></i><span>随手记</span>
                            </button>
                        </div>
                        <div class="nt-header-actions">
                            <button type="button" class="nt-icon-btn ${note.pinned ? 'active' : ''}" id="nt-free-pin" title="${note.pinned ? '取消置顶' : '置顶'}">
                                <i class="fas fa-thumbtack"></i>
                            </button>
                            <button type="button" class="nt-danger-btn" id="nt-free-del">
                                ${confirmingDel ? '确认删除' : '删除'}
                            </button>
                        </div>
                    </div>
                    <div class="nt-editor-wrap">
                        <input type="text" class="nt-editor-title" id="nt-free-title-input" placeholder="备忘录标题" value="${escapeHtml(note.title || '')}" />
                        <div class="nt-editor-meta">
                            <span id="nt-free-save-status">更新于 ${escapeHtml(formatClockTime(note.updatedAt))}</span>
                            <span id="nt-free-char-count">${(note.body || '').length} 字</span>
                        </div>
                        <textarea class="nt-editor-body" id="nt-free-body-input" placeholder="在这里写下剧情线索、备忘或想法…">${escapeHtml(note.body || '')}</textarea>
                    </div>
                </div>
            `;

            const titleInput = viewport.querySelector('#nt-free-title-input');
            const bodyInput = viewport.querySelector('#nt-free-body-input');
            const statusEl = viewport.querySelector('#nt-free-save-status');
            const countEl = viewport.querySelector('#nt-free-char-count');

            let saveTimer = null;
            const persistFree = () => {
                const list = getFreeNotes();
                const target = list.find((x) => x.id === note.id);
                if (!target) return;
                target.title = titleInput ? titleInput.value : target.title;
                target.body = bodyInput ? bodyInput.value : target.body;
                target.updatedAt = Date.now();
                saveFreeNotes(list);
                if (statusEl) statusEl.textContent = `已保存 · ${formatClockTime(target.updatedAt)}`;
                if (countEl) countEl.textContent = `${target.body.length} 字`;
            };

            const scheduleSave = () => {
                if (statusEl) statusEl.textContent = '正在保存…';
                if (countEl && bodyInput) countEl.textContent = `${bodyInput.value.length} 字`;
                if (saveTimer) clearTimeout(saveTimer);
                saveTimer = setTimeout(persistFree, 220);
            };

            titleInput?.addEventListener('input', scheduleSave);
            bodyInput?.addEventListener('input', scheduleSave);
            titleInput?.addEventListener('blur', () => { if (saveTimer) clearTimeout(saveTimer); persistFree(); });
            bodyInput?.addEventListener('blur', () => { if (saveTimer) clearTimeout(saveTimer); persistFree(); });

            viewport.querySelector('#nt-free-back')?.addEventListener('click', () => {
                if (saveTimer) clearTimeout(saveTimer);
                persistFree();
                localView.confirmDeleteFreeId = '';
                uiState.notesSelectedFreeId = '';
                renderCurrentApp();
            });

            viewport.querySelector('#nt-free-pin')?.addEventListener('click', () => {
                const list = getFreeNotes();
                const target = list.find((x) => x.id === note.id);
                if (target) {
                    target.pinned = !target.pinned;
                    target.updatedAt = Date.now();
                    saveFreeNotes(list);
                }
                renderCurrentApp();
            });

            viewport.querySelector('#nt-free-del')?.addEventListener('click', () => {
                if (localView.confirmDeleteFreeId !== note.id) {
                    localView.confirmDeleteFreeId = note.id;
                    renderCurrentApp();
                    return;
                }
                const nextList = getFreeNotes().filter((x) => x.id !== note.id);
                saveFreeNotes(nextList);
                localView.confirmDeleteFreeId = '';
                uiState.notesSelectedFreeId = '';
                if (typeof notifyIsland === 'function') notifyIsland('已删除该随手记');
                renderCurrentApp();
            });
        };

        // ====================================================================
        // 绑定列表容器内点击事件（供首次渲染与搜索原地刷新复用）
        // ====================================================================
        const bindListBodyEvents = (listBodyEl) => {
            if (!listBodyEl) return;

            listBodyEl.querySelectorAll('[data-nt-open-npc]').forEach((row) => {
                row.addEventListener('click', (e) => {
                    if (e.target.closest('[data-nt-pin-npc]')) return;
                    const name = row.getAttribute('data-nt-open-npc');
                    if (name && npcByName.has(name)) {
                        uiState.notesSelectedNpc = name;
                        renderCurrentApp();
                    }
                });
            });

            listBodyEl.querySelectorAll('[data-nt-pin-npc]').forEach((btn) => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const name = btn.getAttribute('data-nt-pin-npc');
                    if (name) {
                        togglePinNpc(name);
                        listBodyEl.innerHTML = buildNpcListHtml();
                        bindListBodyEvents(listBodyEl);
                    }
                });
            });

            listBodyEl.querySelectorAll('[data-nt-open-free]').forEach((row) => {
                row.addEventListener('click', () => {
                    const id = row.getAttribute('data-nt-open-free');
                    if (id) {
                        localView.confirmDeleteFreeId = '';
                        uiState.notesSelectedFreeId = id;
                        renderCurrentApp();
                    }
                });
            });

            listBodyEl.querySelector('#nt-empty-sync-btn')?.addEventListener('click', () => {
                if (typeof resyncChatHistory === 'function') resyncChatHistory();
                syncFromFloors();
                if (typeof notifyIsland === 'function') notifyIsland(`已同步人物档案（${npcList.length} 位）`);
                renderCurrentApp();
            });

            listBodyEl.querySelector('#nt-empty-new-free')?.addEventListener('click', () => {
                createAndOpenFreeNote();
            });
        };

        const createAndOpenFreeNote = () => {
            const list = getFreeNotes();
            const newId = `fn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
            list.unshift({
                id: newId,
                title: '',
                body: '',
                pinned: false,
                updatedAt: Date.now()
            });
            saveFreeNotes(list);
            localView.confirmDeleteFreeId = '';
            uiState.notesTab = 'free';
            uiState.notesSelectedFreeId = newId;
            renderCurrentApp();
        };

        // ====================================================================
        // 主渲染入口
        // ====================================================================
        const renderNotesApp = (viewport) => {
            if (!viewport) return;
            ensureNotesStyle();
            if (npcList.length === 0) {
                syncFromFloors();
            }

            // 详情页：人物档案
            if (uiState.notesSelectedNpc && npcByName.has(uiState.notesSelectedNpc)) {
                renderNpcDetailView(viewport, npcByName.get(uiState.notesSelectedNpc));
                return;
            }
            if (uiState.notesSelectedNpc && !npcByName.has(uiState.notesSelectedNpc)) {
                uiState.notesSelectedNpc = '';
            }

            // 详情页：随手记编辑器
            if (uiState.notesSelectedFreeId) {
                renderFreeNoteEditor(viewport, uiState.notesSelectedFreeId);
                return;
            }

            const curTab = uiState.notesTab === 'free' ? 'free' : 'npc';
            const freeNotes = getFreeNotes();
            const pinnedMap = getPinnedMap();
            const pinnedCount = npcList.filter((e) => Boolean(pinnedMap[e.name])).length;

            // 提取所有阵营及其代表色
            const factionMap = new Map();
            npcList.forEach((e) => {
                const f = e.latest.faction || '未分类';
                if (!factionMap.has(f)) {
                    factionMap.set(f, sanitizeColor(e.latest.factionColor, '#64748b'));
                }
            });
            if (localView.factionFilter !== 'all'
                && localView.factionFilter !== 'pinned'
                && !factionMap.has(localView.factionFilter)) {
                localView.factionFilter = 'all';
            }

            const totalBadge = curTab === 'npc' ? `${npcList.length} 份档案` : `${freeNotes.length} 条`;

            viewport.innerHTML = `
                <div class="nt-container">
                    <div class="nt-header">
                        <div class="nt-header-left">
                            <button type="button" class="nt-back-btn" id="nt-home-btn" title="返回桌面">
                                <i class="fas fa-chevron-left"></i>
                            </button>
                            <div class="nt-brand-wrap">
                                <span class="nt-brand-title">备忘录</span>
                                <span class="nt-count-pill">${totalBadge}</span>
                            </div>
                        </div>
                        <div class="nt-header-actions">
                            <button type="button" class="nt-icon-btn" id="nt-sync-btn" title="重新扫描对话中的人物档案">
                                <i class="fas fa-rotate"></i>
                            </button>
                        </div>
                    </div>

                    <div class="nt-toolbar">
                        <div class="nt-seg">
                            <button type="button" class="nt-seg-btn ${curTab === 'npc' ? 'active' : ''}" data-nt-tab="npc">
                                人物档案 (${npcList.length})
                            </button>
                            <button type="button" class="nt-seg-btn ${curTab === 'free' ? 'active' : ''}" data-nt-tab="free">
                                随手记 (${freeNotes.length})
                            </button>
                        </div>

                        <div class="nt-search-box">
                            <i class="fas fa-magnifying-glass"></i>
                            <input type="text" class="nt-search-input" id="nt-search-input"
                                placeholder="${curTab === 'npc' ? '搜索姓名、阵营、位置或黑料…' : '搜索随手记标题或内容…'}"
                                value="${escapeHtml(localView.searchQuery)}" />
                            ${localView.searchQuery ? `<button type="button" class="nt-search-clear" id="nt-search-clear"><i class="fas fa-xmark"></i></button>` : ''}
                        </div>

                        ${curTab === 'npc' && npcList.length > 0 ? `
                            <div class="nt-chip-row">
                                <button type="button" class="nt-chip ${localView.factionFilter === 'all' ? 'active' : ''}" data-nt-faction="all">全部</button>
                                ${pinnedCount > 0 ? `<button type="button" class="nt-chip ${localView.factionFilter === 'pinned' ? 'active' : ''}" data-nt-faction="pinned">📌 置顶 (${pinnedCount})</button>` : ''}
                                ${Array.from(factionMap.entries()).map(([fName, fCol]) => `
                                    <button type="button" class="nt-chip ${localView.factionFilter === fName ? 'active' : ''}" data-nt-faction="${escapeHtml(fName)}">
                                        <span class="nt-chip-dot" style="background:${fCol};"></span>${escapeHtml(fName)}
                                    </button>
                                `).join('')}
                            </div>
                        ` : ''}
                    </div>

                    <div class="nt-scroll" id="nt-list-body">
                        ${curTab === 'npc' ? buildNpcListHtml() : buildFreeListHtml()}
                    </div>

                    ${curTab === 'free' ? `
                        <button type="button" class="nt-fab-new" id="nt-fab-new">
                            <i class="fas fa-pen-to-square"></i> 新建备忘
                        </button>
                    ` : ''}
                </div>
            `;

            // 导航事件
            viewport.querySelector('#nt-home-btn')?.addEventListener('click', () => {
                uiState.currentApp = 'home';
                renderCurrentApp();
            });

            viewport.querySelector('#nt-sync-btn')?.addEventListener('click', () => {
                if (typeof resyncChatHistory === 'function') resyncChatHistory();
                syncFromFloors();
                if (typeof notifyIsland === 'function') notifyIsland(`已扫描人物档案（共 ${npcList.length} 位）`);
                renderCurrentApp();
            });

            viewport.querySelectorAll('[data-nt-tab]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    uiState.notesTab = btn.getAttribute('data-nt-tab') || 'npc';
                    renderCurrentApp();
                });
            });

            viewport.querySelectorAll('[data-nt-faction]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    localView.factionFilter = btn.getAttribute('data-nt-faction') || 'all';
                    renderCurrentApp();
                });
            });

            const listBodyEl = viewport.querySelector('#nt-list-body');
            bindListBodyEvents(listBodyEl);

            // 搜索框原地更新列表（不丢失输入法焦点）
            const searchInput = viewport.querySelector('#nt-search-input');
            if (searchInput && listBodyEl) {
                searchInput.addEventListener('input', () => {
                    localView.searchQuery = searchInput.value;
                    listBodyEl.innerHTML = curTab === 'npc' ? buildNpcListHtml() : buildFreeListHtml();
                    bindListBodyEvents(listBodyEl);
                });
            }

            viewport.querySelector('#nt-search-clear')?.addEventListener('click', () => {
                localView.searchQuery = '';
                renderCurrentApp();
            });

            viewport.querySelector('#nt-fab-new')?.addEventListener('click', () => {
                createAndOpenFreeNote();
            });
        };

        return {
            id: APP_ID,
            render: renderNotesApp,
            onChatSync: (floorTexts) => {
                syncFromFloors(floorTexts);
            },
            onMessageSent: () => {},
            onChatChanged: () => {
                npcList = [];
                npcByName = new Map();
                localView.searchQuery = '';
                localView.factionFilter = 'all';
                localView.snapshotIndexMap = {};
                localView.confirmDeleteFreeId = '';
            },
            getNpcs: () => npcList,
            cleanup: () => {}
        };
    };

    const moduleDef = {
        id: APP_ID,
        name: '备忘录',
        styleText: STYLE_TEXT,
        init: createNotesApp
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