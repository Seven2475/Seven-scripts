// ============================================================================
// iOS 全景智能终端系统 — 独立应用模块：备忘录（人物档案 + 随手记）
// 仓库路径：https://github.com/Seven2475/Seven-scripts/blob/main/iphone/apps/notes.js
// 核心特性：
//   - 全应用三色主题一键切换（仿 iOS 18 原生备忘录 / 原版樱花粉手账 🌸 / 原版鲨鱼冷蓝 🦈）
//   - 切换主题后，首页列表、顶部栏、搜索框、筛选项、档案详情与随手记整体同步换肤并联动日/夜模式
//   - 全量兼容 <NPC档案> 21 项正则字段，跨楼层自动聚合、历史快照对比与数值变化 Delta
//   - 自动复用主手机 avatars.json / 自定义头像（含中英括号别名），缺失时回退 <首字> + <阵色>
//   - 安全还原 <br> 多行排版，支持关联人物跳转、人物私人批注与按对话隔离的「随手记」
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
           1. 全应用三色主题变量系统（作用于整个 .nt-container）
              - theme-native : 仿 iOS 18 原生备忘录（浅灰底 + 纯白分组 + 苹果琥珀金）
              - theme-pink   : 原版樱花粉手账（#fdfbf7 横线纸 + #ffb6c1 胶带 + #d84315/#8b0000 + 马卡龙五维）
              - theme-blue   : 原版鲨鱼冷蓝档案（#fbfcfd 档案纸 + #0055d4/#00e5ff + 深海蓝五维）
           ==================================================================== */
        .nt-container {
            /* 默认 theme-native (真实 iOS 18 备忘录浅色：纯正明亮苹果黄 #e4b409) */
            --nt-canvas: #f2f2f7;
            --nt-header-bg: #f2f2f7;
            --nt-header-border: transparent;
            --nt-surface: #ffffff;
            --nt-surface-bg-img: none;
            --nt-tile-bg: #f5f5f7;
            --nt-input-bg: rgba(118, 118, 128, 0.12);
            --nt-border: transparent;
            --nt-divider: rgba(60, 60, 67, 0.11);
            --nt-text: #000000;
            --nt-sub: #6e6e73;
            --nt-muted: #8e8e93;
            --nt-accent: #e4b409;
            --nt-accent-sub: #d4a400;
            --nt-accent-soft: rgba(228, 180, 9, 0.14);
            --nt-accent-border: rgba(228, 180, 9, 0.38);
            --nt-chip-active-bg: rgba(228, 180, 9, 0.16);
            --nt-chip-active-text: #cfa000;
            --nt-chip-active-border: rgba(228, 180, 9, 0.45);
            --nt-fab-bg: #e4b409;
            --nt-fab-text: #ffffff;
            --nt-card-radius: 12px;
            --nt-card-shadow: none;
            --nt-track-bg: #e5e5ea;
            --nt-track-border: transparent;
            --nt-track-shadow: none;
            --nt-bar-h: 8px;
            --nt-bar-radius: 999px;
            --nt-tape-color: transparent;
            --nt-red: #ff3b30;
            --nt-red-soft: rgba(255, 59, 48, 0.11);
            --nt-green: #16a34a;
            --nt-green-soft: rgba(22, 163, 74, 0.12);
            --nt-amber: #d97706;
            --nt-amber-soft: rgba(217, 119, 6, 0.13);

            /* iOS 语义五维色 */
            --nt-stat-int: #007aff;
            --nt-stat-int-bd: #0062cc;
            --nt-stat-cha: #ff2d55;
            --nt-stat-cha-bd: #d61f43;
            --nt-stat-str: #ff9500;
            --nt-stat-str-bd: #d97c00;
            --nt-stat-rep: #eab308;
            --nt-stat-rep-bd: #ca8a04;
            --nt-stat-ind: #af52de;
            --nt-stat-ind-bd: #8e38ba;

            display: flex;
            flex-direction: column;
            flex: 1;
            min-height: 0;
            background: var(--nt-canvas);
            color: var(--nt-text);
            position: relative;
            overflow: hidden;
            user-select: none;
            -webkit-user-select: none;
            transition: background 0.22s ease, color 0.22s ease;
        }

        /* iOS 18 原生备忘录 — Dark Mode */
        .phone-shell.theme-dark .nt-container.theme-native {
            --nt-canvas: #000000;
            --nt-header-bg: #000000;
            --nt-header-border: transparent;
            --nt-surface: #1c1c1e;
            --nt-surface-bg-img: none;
            --nt-tile-bg: #262629;
            --nt-input-bg: rgba(118, 118, 128, 0.24);
            --nt-border: transparent;
            --nt-divider: rgba(255, 255, 255, 0.1);
            --nt-text: #ffffff;
            --nt-sub: #aeaeb2;
            --nt-muted: #8e8e93;
            --nt-accent: #ffd60a;
            --nt-accent-sub: #ffe666;
            --nt-accent-soft: rgba(255, 214, 10, 0.15);
            --nt-accent-border: rgba(255, 214, 10, 0.32);
            --nt-chip-active-bg: rgba(255, 214, 10, 0.2);
            --nt-chip-active-text: #ffd60a;
            --nt-chip-active-border: rgba(255, 214, 10, 0.42);
            --nt-fab-bg: #ffd60a;
            --nt-fab-text: #1c1c1e;
            --nt-track-bg: #2c2c2e;
            --nt-track-border: transparent;
            --nt-red: #ff453a;
            --nt-red-soft: rgba(255, 69, 58, 0.18);
            --nt-green: #30d158;
            --nt-green-soft: rgba(48, 209, 88, 0.18);
            --nt-amber: #ff9f0a;
            --nt-amber-soft: rgba(255, 159, 10, 0.18);
            --nt-stat-int: #0a84ff;
            --nt-stat-int-bd: #3b82f6;
            --nt-stat-cha: #ff375f;
            --nt-stat-cha-bd: #fb7185;
            --nt-stat-str: #ff9f0a;
            --nt-stat-str-bd: #fbbf24;
            --nt-stat-rep: #ffd60a;
            --nt-stat-rep-bd: #eab308;
            --nt-stat-ind: #bf5af2;
            --nt-stat-ind-bd: #c084fc;
        }

        /* ====================================================================
           主题 2：原版樱花粉手账 (Light & Dark)
           完整保留原版色值：#fdfbf7 / #161415、横线纹理、#ffb6c1 胶带、
           #d84315 / #8b0000 / #ffb6c1 高亮与马卡龙五维条
           ==================================================================== */
        .nt-container.theme-pink {
            --nt-canvas: #fdf2f4;
            --nt-header-bg: #fdfbf7;
            --nt-header-border: rgba(255, 182, 193, 0.45);
            --nt-surface: #fdfbf7;
            --nt-surface-bg-img: radial-gradient(circle at 85% 15%, rgba(216, 67, 21, 0.08), transparent 42%),
                                 repeating-linear-gradient(transparent, transparent 27px, rgba(216, 67, 21, 0.18) 28px);
            --nt-tile-bg: rgba(255, 240, 244, 0.72);
            --nt-input-bg: rgba(255, 182, 193, 0.22);
            --nt-border: #e0dcd3;
            --nt-divider: rgba(216, 67, 21, 0.16);
            --nt-text: #1a1a1a;
            --nt-sub: #444444;
            --nt-muted: #7a6b6d;
            --nt-accent: #d84315;
            --nt-accent-sub: #8b0000;
            --nt-accent-soft: rgba(255, 182, 193, 0.34);
            --nt-accent-border: rgba(255, 140, 163, 0.55);
            --nt-chip-active-bg: rgba(255, 182, 193, 0.85);
            --nt-chip-active-text: #8b0000;
            --nt-chip-active-border: #e88ca0;
            --nt-fab-bg: #ffb6c1;
            --nt-fab-text: #8b0000;
            --nt-card-radius: 6px;
            --nt-card-shadow: 2px 5px 14px rgba(0, 0, 0, 0.11), 0 0 10px rgba(216, 67, 21, 0.08);
            --nt-track-bg: #fdfbf7;
            --nt-track-border: #e0dcd3;
            --nt-track-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.14);
            --nt-bar-h: 10px;
            --nt-bar-radius: 2px;
            --nt-tape-color: rgba(255, 182, 193, 0.85);

            /* 原版马卡龙五维配色 */
            --nt-stat-int: #81c7a5;
            --nt-stat-int-bd: #559677;
            --nt-stat-cha: #f29cae;
            --nt-stat-cha-bd: #cc6b80;
            --nt-stat-str: #f7a072;
            --nt-stat-str-bd: #d97847;
            --nt-stat-rep: #f5d67a;
            --nt-stat-rep-bd: #c9aa51;
            --nt-stat-ind: #b9a3d4;
            --nt-stat-ind-bd: #8e7bb3;
        }
        .phone-shell.theme-dark .nt-container.theme-pink {
            --nt-canvas: #100d0e;
            --nt-header-bg: #161415;
            --nt-header-border: #3a3234;
            --nt-surface: #161415;
            --nt-surface-bg-img: radial-gradient(circle at 85% 15%, rgba(255, 182, 193, 0.12), transparent 42%),
                                 repeating-linear-gradient(transparent, transparent 27px, rgba(255, 182, 193, 0.18) 28px);
            --nt-tile-bg: rgba(255, 182, 193, 0.08);
            --nt-input-bg: rgba(255, 182, 193, 0.13);
            --nt-border: #3a3234;
            --nt-divider: rgba(255, 182, 193, 0.18);
            --nt-text: #f5f5f5;
            --nt-sub: #c4b9bb;
            --nt-muted: #988b8e;
            --nt-accent: #ffb6c1;
            --nt-accent-sub: #ffe4e1;
            --nt-accent-soft: rgba(255, 182, 193, 0.16);
            --nt-accent-border: rgba(255, 182, 193, 0.36);
            --nt-chip-active-bg: rgba(255, 182, 193, 0.26);
            --nt-chip-active-text: #ffe4e1;
            --nt-chip-active-border: #ffb6c1;
            --nt-fab-bg: #ffb6c1;
            --nt-fab-text: #161415;
            --nt-card-shadow: 2px 6px 16px rgba(0, 0, 0, 0.65), 0 0 12px rgba(255, 182, 193, 0.13);
            --nt-track-bg: #1f1b1d;
            --nt-track-border: #3a3234;
            --nt-track-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.35);
            --nt-tape-color: rgba(255, 182, 193, 0.35);
            --nt-red: #ff6b81;
            --nt-red-soft: rgba(255, 107, 129, 0.18);
            --nt-green: #6ee7b7;
            --nt-green-soft: rgba(110, 231, 183, 0.16);
            --nt-amber: #fbbf24;
            --nt-amber-soft: rgba(251, 191, 36, 0.16);
        }

        /* ====================================================================
           主题 3：原版鲨鱼冷蓝档案 (Light & Dark)
           完整保留原版色值：#fbfcfd / #0a0e14、蓝线档案纸、
           #0055d4/#003380（日间）与 #00e5ff/#80f2ff（夜间）+ 深海蓝五维条
           ==================================================================== */
        .nt-container.theme-blue {
            --nt-canvas: #edf2f8;
            --nt-header-bg: #fbfcfd;
            --nt-header-border: #cbd5e0;
            --nt-surface: #fbfcfd;
            --nt-surface-bg-img: radial-gradient(circle at 85% 15%, rgba(0, 85, 212, 0.05), transparent 42%),
                                 repeating-linear-gradient(transparent, transparent 27px, rgba(0, 85, 212, 0.15) 28px);
            --nt-tile-bg: rgba(0, 85, 212, 0.055);
            --nt-input-bg: rgba(0, 85, 212, 0.08);
            --nt-border: #cbd5e0;
            --nt-divider: rgba(0, 85, 212, 0.15);
            --nt-text: #1a202c;
            --nt-sub: #4a5568;
            --nt-muted: #718096;
            --nt-accent: #0055d4;
            --nt-accent-sub: #003380;
            --nt-accent-soft: rgba(0, 85, 212, 0.11);
            --nt-accent-border: rgba(0, 85, 212, 0.32);
            --nt-chip-active-bg: #0055d4;
            --nt-chip-active-text: #ffffff;
            --nt-chip-active-border: #0055d4;
            --nt-fab-bg: #0055d4;
            --nt-fab-text: #ffffff;
            --nt-card-radius: 6px;
            --nt-card-shadow: 2px 5px 14px rgba(0, 51, 128, 0.09), 0 0 10px rgba(0, 85, 212, 0.06);
            --nt-track-bg: #fbfcfd;
            --nt-track-border: #cbd5e0;
            --nt-track-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.12);
            --nt-bar-h: 10px;
            --nt-bar-radius: 2px;
            --nt-tape-color: rgba(0, 85, 212, 0.25);

            /* 原版鲨鱼深海蓝五维配色 */
            --nt-stat-int: rgba(10, 132, 255, 0.65);
            --nt-stat-int-bd: #0055d4;
            --nt-stat-cha: rgba(0, 229, 255, 0.65);
            --nt-stat-cha-bd: #00b4d2;
            --nt-stat-str: rgba(88, 86, 214, 0.65);
            --nt-stat-str-bd: #5856d6;
            --nt-stat-rep: rgba(100, 149, 237, 0.68);
            --nt-stat-rep-bd: #4169e1;
            --nt-stat-ind: rgba(0, 51, 153, 0.68);
            --nt-stat-ind-bd: #002266;
        }
        .phone-shell.theme-dark .nt-container.theme-blue {
            --nt-canvas: #05080d;
            --nt-header-bg: #0a0e14;
            --nt-header-border: #2d3748;
            --nt-surface: #0a0e14;
            --nt-surface-bg-img: radial-gradient(circle at 85% 15%, rgba(0, 229, 255, 0.08), transparent 42%),
                                 repeating-linear-gradient(transparent, transparent 27px, rgba(0, 229, 255, 0.14) 28px);
            --nt-tile-bg: rgba(0, 229, 255, 0.07);
            --nt-input-bg: rgba(0, 229, 255, 0.1);
            --nt-border: #2d3748;
            --nt-divider: rgba(0, 229, 255, 0.16);
            --nt-text: #e2e8f0;
            --nt-sub: #a0aec0;
            --nt-muted: #718096;
            --nt-accent: #00e5ff;
            --nt-accent-sub: #80f2ff;
            --nt-accent-soft: rgba(0, 229, 255, 0.14);
            --nt-accent-border: rgba(0, 229, 255, 0.38);
            --nt-chip-active-bg: rgba(0, 229, 255, 0.2);
            --nt-chip-active-text: #80f2ff;
            --nt-chip-active-border: #00e5ff;
            --nt-fab-bg: #00e5ff;
            --nt-fab-text: #0a0e14;
            --nt-card-shadow: 2px 6px 18px rgba(0, 0, 0, 0.68), 0 0 12px rgba(0, 229, 255, 0.12);
            --nt-track-bg: #111824;
            --nt-track-border: #2d3748;
            --nt-track-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.4);
            --nt-tape-color: rgba(0, 229, 255, 0.28);
            --nt-red: #ff5c72;
            --nt-red-soft: rgba(255, 92, 114, 0.18);
            --nt-green: #34d399;
            --nt-green-soft: rgba(52, 211, 153, 0.16);
            --nt-amber: #fbbf24;
            --nt-amber-soft: rgba(251, 191, 36, 0.16);
        }

        /* ====================================================================
           2. 顶部导航栏 & 极简纯色圆点换肤器
           ==================================================================== */
        .nt-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 8px 14px 6px;
            background: var(--nt-header-bg);
            border-bottom: 1px solid var(--nt-header-border);
            gap: 8px;
            flex-shrink: 0;
        }
        .nt-header-left {
            display: flex;
            align-items: center;
            gap: 6px;
            min-width: 0;
            flex: 1;
        }
        .nt-back-btn {
            height: 28px;
            padding: 0 4px;
            border-radius: 8px;
            border: none;
            background: transparent;
            color: var(--nt-accent);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 4px;
            font-size: 14px;
            font-weight: 700;
            cursor: pointer;
            flex-shrink: 0;
            transition: opacity 0.15s ease, transform 0.15s ease;
        }
        .nt-back-btn:active { opacity: 0.6; transform: scale(0.95); }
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
            font-size: 10.5px;
            font-weight: 700;
            padding: 1.5px 7px;
            border-radius: 999px;
            background: var(--nt-accent-soft);
            color: var(--nt-accent-sub);
            border: 1px solid var(--nt-accent-border);
            white-space: nowrap;
            flex-shrink: 0;
        }
        .nt-header-actions {
            display: flex;
            align-items: center;
            gap: 4px;
            flex-shrink: 0;
        }
        .nt-icon-btn {
            width: 30px;
            height: 30px;
            border-radius: 50%;
            border: none;
            background: transparent;
            color: var(--nt-accent);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 14px;
            cursor: pointer;
            transition: background 0.15s ease, transform 0.15s ease;
        }
        .nt-icon-btn:hover { background: var(--nt-accent-soft); }
        .nt-icon-btn:active { transform: scale(0.9); }
        .nt-icon-btn.active {
            background: var(--nt-accent-soft);
            color: var(--nt-accent);
            box-shadow: inset 0 0 0 1px var(--nt-accent-border);
        }

        /* 极简三色圆点切换器（仅显示纯色圆点，无文字） */
        .nt-swatch-group {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 3px 6px;
            border-radius: 999px;
            background: var(--nt-input-bg);
            flex-shrink: 0;
        }
        .nt-swatch-btn {
            width: 14px;
            height: 14px;
            padding: 0;
            border-radius: 50%;
            border: 1.5px solid rgba(0, 0, 0, 0.12);
            cursor: pointer;
            position: relative;
            transition: transform 0.16s ease, box-shadow 0.16s ease;
            flex-shrink: 0;
        }
        .phone-shell.theme-dark .nt-swatch-btn {
            border-color: rgba(255, 255, 255, 0.22);
        }
        .nt-swatch-btn:active { transform: scale(0.88); }
        .nt-swatch-btn.active {
            transform: scale(1.12);
            border-color: var(--nt-surface);
            box-shadow: 0 0 0 1.8px var(--nt-accent);
        }

        /* 首页 iOS 大标题区 */
        .nt-large-title-row {
            display: flex;
            align-items: baseline;
            justify-content: space-between;
            padding: 2px 14px 6px;
            background: var(--nt-canvas);
            flex-shrink: 0;
        }
        .nt-large-title {
            font-size: 25px;
            font-weight: 800;
            letter-spacing: -0.5px;
            color: var(--nt-text);
            line-height: 1.15;
        }

        /* 仿 iOS 备忘录底部统计与新建栏 */
        .nt-footer-bar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 7px 16px 9px;
            background: var(--nt-header-bg);
            border-top: 1px solid var(--nt-divider);
            flex-shrink: 0;
        }
        .nt-footer-spacer {
            width: 28px;
            flex-shrink: 0;
        }
        .nt-footer-count {
            font-size: 11.5px;
            font-weight: 500;
            color: var(--nt-sub);
            text-align: center;
            flex: 1;
        }
        .nt-footer-compose {
            width: 28px;
            height: 28px;
            border: none;
            background: transparent;
            color: var(--nt-accent);
            font-size: 17px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            padding: 0;
            flex-shrink: 0;
            transition: opacity 0.15s ease, transform 0.15s ease;
        }
        .nt-footer-compose:active { opacity: 0.6; transform: scale(0.9); }

        /* ====================================================================
           3. 首页工具栏（Tab 切换 + 搜索框 + 阵营胶囊）
           ==================================================================== */
        .nt-toolbar {
            padding: 9px 14px 8px;
            background: var(--nt-canvas);
            display: flex;
            flex-direction: column;
            gap: 8px;
            flex-shrink: 0;
        }
        .nt-seg {
            display: grid;
            grid-template-columns: 1fr 1fr;
            background: var(--nt-input-bg);
            border-radius: 9px;
            padding: 2px;
            gap: 2px;
        }
        .nt-seg-btn {
            border: none;
            background: transparent;
            color: var(--nt-sub);
            font-size: 12.5px;
            font-weight: 700;
            padding: 5.5px 8px;
            border-radius: 7px;
            cursor: pointer;
            transition: background 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
        }
        .nt-seg-btn.active {
            background: var(--nt-surface);
            color: var(--nt-text);
            box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
        }
        .nt-container.theme-pink .nt-seg-btn.active {
            color: var(--nt-accent-sub);
        }
        .phone-shell.theme-dark .nt-container.theme-pink .nt-seg-btn.active {
            color: var(--nt-accent);
        }
        .nt-container.theme-blue .nt-seg-btn.active {
            color: var(--nt-accent);
        }

        .nt-search-box {
            display: flex;
            align-items: center;
            gap: 7px;
            background: var(--nt-input-bg);
            border: 1px solid transparent;
            border-radius: 10px;
            padding: 6.5px 10px;
            transition: border-color 0.15s ease, background 0.15s ease;
        }
        .nt-search-box:focus-within {
            border-color: var(--nt-accent-border);
            background: var(--nt-surface);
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
            background: rgba(142, 142, 147, 0.25);
            color: var(--nt-text);
            width: 17px;
            height: 17px;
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
            padding-bottom: 1px;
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
            background: var(--nt-chip-active-bg);
            border-color: var(--nt-chip-active-border);
            color: var(--nt-chip-active-text);
        }
        .nt-chip-dot {
            width: 7px;
            height: 7px;
            border-radius: 50%;
            flex-shrink: 0;
        }

        /* ====================================================================
           4. 主滚动区与分组列表卡片
           ==================================================================== */
        .nt-scroll {
            flex: 1;
            min-height: 0;
            overflow-y: auto;
            -webkit-overflow-scrolling: touch;
            padding: 4px 14px 22px;
            scrollbar-width: thin;
        }
        .nt-scroll::-webkit-scrollbar { width: 4px; }
        .nt-scroll::-webkit-scrollbar-thumb {
            background: rgba(128, 128, 128, 0.24);
            border-radius: 4px;
        }

        .nt-section-title {
            display: flex;
            align-items: center;
            justify-content: space-between;
            font-size: 11.5px;
            font-weight: 800;
            color: var(--nt-sub);
            letter-spacing: 0.3px;
            padding: 7px 4px 6px;
        }
        .nt-container.theme-pink .nt-section-title { color: var(--nt-accent-sub); }
        .phone-shell.theme-dark .nt-container.theme-pink .nt-section-title { color: var(--nt-accent); }
        .nt-container.theme-blue .nt-section-title { color: var(--nt-accent); }

        .nt-group-list {
            background-color: var(--nt-surface);
            background-image: var(--nt-surface-bg-img);
            background-position: 0 8px;
            border-radius: var(--nt-card-radius);
            border: 1px solid var(--nt-border);
            overflow: hidden;
            box-shadow: var(--nt-card-shadow);
            margin-bottom: 12px;
            position: relative;
        }
        /* 樱粉 & 冷蓝模式下列表卡片顶部细装饰条 */
        .nt-container.theme-pink .nt-group-list {
            border-top: 3px solid var(--nt-tape-color);
        }
        .nt-container.theme-blue .nt-group-list {
            border-top: 3px solid var(--nt-accent);
        }

        .nt-npc-row {
            display: flex;
            align-items: flex-start;
            gap: 11px;
            padding: 11px 12px;
            cursor: pointer;
            transition: background 0.14s ease;
            position: relative;
        }
        .nt-npc-row::after {
            content: '';
            position: absolute;
            left: 66px;
            right: 12px;
            bottom: 0;
            height: 1px;
            background: var(--nt-divider);
        }
        .nt-npc-row:last-child::after { display: none; }
        .nt-npc-row:active { background: var(--nt-accent-soft); }

        /* 头像（真实照片或首字阵色圆章） */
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
            width: 56px;
            height: 56px;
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
            border: 2px solid rgba(255, 255, 255, 0.45);
            box-sizing: border-box;
        }
        .nt-avatar-wrap.large .nt-avatar-monogram { font-size: 23px; }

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
            max-width: 150px;
        }
        .nt-faction-tag {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            font-size: 10.5px;
            font-weight: 700;
            padding: 1px 7px;
            border-radius: 999px;
            background: var(--nt-tile-bg);
            border: 1px solid var(--nt-border);
            color: var(--nt-sub);
            white-space: nowrap;
            max-width: 110px;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .nt-row-right {
            display: flex;
            align-items: center;
            gap: 4px;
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
        .nt-pin-mini.pinned { color: var(--nt-accent); }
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
            background: var(--nt-tile-bg);
            border: 1px solid var(--nt-border);
        }
        .nt-susp-pill {
            display: inline-flex;
            align-items: center;
            gap: 3px;
            font-size: 10.5px;
            font-weight: 700;
            padding: 1px 6px;
            border-radius: 999px;
            background: var(--nt-tile-bg);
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
        }
        .nt-snap-badge {
            font-size: 10px;
            font-weight: 700;
            color: var(--nt-accent-sub);
            background: var(--nt-accent-soft);
            padding: 1px 5px;
            border-radius: 6px;
            flex-shrink: 0;
        }
        .phone-shell.theme-dark .nt-snap-badge { color: var(--nt-accent); }

        /* 随手记列表项 */
        .nt-free-row {
            padding: 11px 13px;
            border-bottom: 1px solid var(--nt-divider);
            cursor: pointer;
            display: flex;
            flex-direction: column;
            gap: 3px;
            transition: background 0.14s ease;
        }
        .nt-free-row:last-child { border-bottom: none; }
        .nt-free-row:active { background: var(--nt-accent-soft); }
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
            flex-shrink: 0;
        }

        .nt-fab-new {
            position: absolute;
            right: 16px;
            bottom: 16px;
            height: 38px;
            padding: 0 14px;
            border-radius: 999px;
            border: 1px solid var(--nt-accent-border);
            background: var(--nt-fab-bg);
            color: var(--nt-fab-text);
            font-size: 12.5px;
            font-weight: 800;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            box-shadow: 0 5px 16px rgba(0, 0, 0, 0.2);
            cursor: pointer;
            z-index: 6;
            transition: transform 0.15s ease;
        }
        .nt-fab-new:active { transform: scale(0.94); }

        /* 空状态 */
        .nt-empty {
            background-color: var(--nt-surface);
            background-image: var(--nt-surface-bg-img);
            border: 1px dashed var(--nt-accent-border);
            border-radius: var(--nt-card-radius);
            padding: 26px 18px;
            text-align: center;
            margin-top: 10px;
            box-shadow: var(--nt-card-shadow);
        }
        .nt-empty-icon { font-size: 28px; margin-bottom: 8px; }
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
            border: 1px solid var(--nt-accent-border);
            border-radius: 999px;
            padding: 7px 16px;
            font-size: 12.5px;
            font-weight: 800;
            background: var(--nt-fab-bg);
            color: var(--nt-fab-text);
            cursor: pointer;
        }

        /* ====================================================================
           5. 档案详情页卡片与三色专属视觉气质
           ==================================================================== */
        .nt-history-bar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            background: var(--nt-surface);
            border: 1px solid var(--nt-border);
            border-radius: var(--nt-card-radius);
            padding: 6px 10px;
            margin: 6px 0 10px;
            font-size: 11.5px;
            color: var(--nt-sub);
        }
        .nt-history-nav {
            border: none;
            background: var(--nt-accent-soft);
            color: var(--nt-accent);
            width: 24px;
            height: 24px;
            border-radius: 50%;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 11px;
            cursor: pointer;
        }
        .nt-history-nav:disabled { opacity: 0.32; cursor: default; }
        .nt-history-label {
            font-weight: 700;
            color: var(--nt-text);
            text-align: center;
            flex: 1;
        }

        .nt-card {
            background-color: var(--nt-surface);
            background-image: var(--nt-surface-bg-img);
            background-position: 0 10px;
            border: 1px solid var(--nt-border);
            border-radius: var(--nt-card-radius);
            padding: 13px 14px;
            margin-bottom: 10px;
            box-shadow: var(--nt-card-shadow);
            position: relative;
            overflow: hidden;
        }
        /* 樱花粉手账胶带装饰（原版标志性元素） */
        .nt-container.theme-pink .nt-card.nt-hero-card {
            padding-top: 18px;
            margin-top: 8px;
            overflow: visible;
        }
        .nt-container.theme-pink .nt-card.nt-hero-card::before {
            content: '';
            position: absolute;
            top: -8px;
            left: 50%;
            transform: translateX(-50%) rotate(-1.5deg);
            width: 84px;
            height: 16px;
            background: var(--nt-tape-color);
            border-radius: 2px;
            box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
            pointer-events: none;
            z-index: 3;
        }
        /* 鲨鱼冷蓝顶部档案封条 */
        .nt-container.theme-blue .nt-card.nt-hero-card {
            border-top: 3px solid var(--nt-accent);
        }
        .nt-container.theme-blue .nt-card {
            font-variant-numeric: tabular-nums;
        }

        .nt-card-watermark {
            position: absolute;
            right: 11px;
            top: 9px;
            font-size: 26px;
            opacity: 0.16;
            pointer-events: none;
            line-height: 1;
        }
        .nt-card-title {
            font-size: 12px;
            font-weight: 800;
            color: var(--nt-accent);
            letter-spacing: 0.35px;
            margin-bottom: 10px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 6px;
        }
        .nt-container.theme-pink .nt-card-title {
            border-bottom: 1px dashed var(--nt-accent-border);
            padding-bottom: 5px;
        }
        .nt-container.theme-blue .nt-card-title {
            border-bottom: 1px solid var(--nt-divider);
            padding-bottom: 5px;
        }

        /* Hero 头部名片 */
        .nt-hero {
            display: flex;
            align-items: center;
            gap: 12px;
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
            margin-bottom: 3px;
        }
        .nt-hero-name {
            font-size: 18px;
            font-weight: 900;
            color: var(--nt-text);
            letter-spacing: -0.3px;
        }
        .nt-hero-faction {
            font-size: 11px;
            font-weight: 800;
            padding: 2px 8px;
            border-radius: 999px;
            color: #ffffff;
        }
        .nt-avatar-hint {
            font-size: 10.5px;
            color: var(--nt-muted);
            margin-top: 3px;
        }

        /* 两栏身份特征 / 社交阵营（完美还原原版 <档左> / <档右>） */
        .nt-id-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 8px;
            margin-top: 11px;
            padding-top: 10px;
            border-top: 1px dashed var(--nt-divider);
            position: relative;
            z-index: 1;
        }
        .nt-id-grid.single { grid-template-columns: 1fr; }
        .nt-id-col {
            background: var(--nt-tile-bg);
            border: 1px solid var(--nt-border);
            border-radius: 8px;
            padding: 8px 10px;
            min-width: 0;
        }
        .nt-id-col-label {
            font-size: 10.5px;
            font-weight: 800;
            color: var(--nt-accent-sub);
            margin-bottom: 4px;
            letter-spacing: 0.3px;
        }
        .phone-shell.theme-dark .nt-id-col-label { color: var(--nt-accent); }
        .nt-id-col-body {
            font-size: 11.5px;
            line-height: 1.54;
            color: var(--nt-text);
            word-break: break-word;
            user-select: text;
            -webkit-user-select: text;
        }

        /* 情感牵扯与猜忌 */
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
            font-size: 12px;
            font-weight: 800;
            padding: 2px 9px;
            border-radius: 999px;
            color: #ffffff;
        }
        .nt-depth-badge {
            font-size: 11px;
            font-weight: 700;
            color: var(--nt-sub);
            background: var(--nt-tile-bg);
            border: 1px solid var(--nt-border);
            padding: 1.5px 8px;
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
            height: var(--nt-bar-h);
            border-radius: var(--nt-bar-radius);
            background: var(--nt-track-bg);
            border: 1px solid var(--nt-track-border);
            box-shadow: var(--nt-track-shadow);
            overflow: hidden;
        }
        .nt-bar-track.centered::after {
            content: '';
            position: absolute;
            left: 50%;
            top: 0;
            bottom: 0;
            width: 0;
            border-left: 1.5px dashed var(--nt-muted);
            opacity: 0.72;
            z-index: 2;
            pointer-events: none;
        }
        .nt-bar-fill {
            height: 100%;
            border-radius: var(--nt-bar-radius);
            transition: width 0.35s ease;
            box-sizing: border-box;
        }
        .nt-scale-ticks {
            display: flex;
            justify-content: space-between;
            font-size: 9.5px;
            color: var(--nt-muted);
            margin-top: 3px;
            padding: 0 2px;
        }
        .nt-susp-strip {
            margin-top: 10px;
            padding: 8px 10px;
            border-radius: 9px;
            background: var(--nt-tile-bg);
            border: 1px solid var(--nt-border);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            font-size: 12px;
        }
        .nt-susp-strip.warn {
            background: var(--nt-amber-soft);
            border-color: rgba(217, 119, 6, 0.32);
        }
        .nt-susp-strip.danger {
            background: var(--nt-red-soft);
            border-color: rgba(255, 59, 48, 0.34);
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
            background: var(--nt-tile-bg);
            border: 1px solid var(--nt-border);
            border-radius: 9px;
            padding: 8px 9px;
            display: flex;
            flex-direction: column;
            gap: 4px;
            min-width: 0;
        }
        .nt-status-label {
            font-size: 10.5px;
            font-weight: 800;
            color: var(--nt-accent);
        }
        .nt-status-val {
            font-size: 12px;
            font-weight: 600;
            color: var(--nt-text);
            line-height: 1.4;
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
            grid-template-columns: 42px 1fr 56px;
            align-items: center;
            gap: 8px;
        }
        .nt-stat-name {
            font-size: 12px;
            font-weight: 800;
            color: var(--nt-text);
        }
        .nt-stat-val-wrap {
            display: flex;
            align-items: center;
            justify-content: flex-end;
            gap: 4px;
            font-size: 12px;
            font-weight: 800;
            color: var(--nt-text);
            white-space: nowrap;
        }
        .nt-delta {
            font-size: 10px;
            font-weight: 800;
            padding: 1px 4px;
            border-radius: 5px;
        }
        .nt-delta.up { background: var(--nt-green-soft); color: var(--nt-green); }
        .nt-delta.down { background: var(--nt-red-soft); color: var(--nt-red); }

        /* 情报与盘踞网 */
        .nt-intel-block { margin-bottom: 10px; }
        .nt-intel-block:last-child { margin-bottom: 0; }
        .nt-intel-label {
            font-size: 11.5px;
            font-weight: 800;
            color: var(--nt-accent-sub);
            margin-bottom: 5px;
        }
        .phone-shell.theme-dark .nt-intel-label { color: var(--nt-accent); }
        .nt-intel-text {
            font-size: 12.5px;
            line-height: 1.64;
            color: var(--nt-text);
            white-space: pre-wrap;
            word-break: break-word;
            background: var(--nt-tile-bg);
            border: 1px solid var(--nt-border);
            border-radius: 9px;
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
            color: var(--nt-muted);
            font-weight: 700;
        }
        .nt-related-chip {
            border: 1px solid var(--nt-accent-border);
            background: var(--nt-accent-soft);
            color: var(--nt-accent-sub);
            font-size: 11px;
            font-weight: 800;
            padding: 3px 9px;
            border-radius: 999px;
            cursor: pointer;
        }
        .phone-shell.theme-dark .nt-related-chip { color: var(--nt-accent); }
        .nt-related-chip:active { transform: scale(0.94); }

        /* 私人批注 */
        .nt-memo-area {
            width: 100%;
            min-height: 76px;
            box-sizing: border-box;
            border: 1px solid var(--nt-border);
            border-radius: 9px;
            background: var(--nt-tile-bg);
            color: var(--nt-text);
            padding: 9px 11px;
            font-size: 12.5px;
            line-height: 1.56;
            font-family: inherit;
            resize: vertical;
            outline: none;
            user-select: text;
            -webkit-user-select: text;
        }
        .nt-memo-area:focus { border-color: var(--nt-accent); }
        .nt-memo-status {
            font-size: 10.5px;
            color: var(--nt-muted);
            font-weight: 600;
        }

        /* ====================================================================
           6. 随手记编辑器（同样完整联动三色主题与横线纸背景）
           ==================================================================== */
        .nt-editor-wrap {
            flex: 1;
            min-height: 0;
            display: flex;
            flex-direction: column;
            padding: 14px 16px 18px;
            gap: 8px;
            background-color: var(--nt-surface);
            background-image: var(--nt-surface-bg-img);
            background-position: 0 12px;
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
        .nt-editor-title::placeholder { color: var(--nt-muted); }
        .nt-editor-meta {
            display: flex;
            align-items: center;
            justify-content: space-between;
            font-size: 11px;
            color: var(--nt-muted);
            padding-bottom: 7px;
            border-bottom: 1px solid var(--nt-divider);
        }
        .nt-editor-body {
            flex: 1;
            min-height: 160px;
            border: none;
            outline: none;
            background: transparent;
            color: var(--nt-text);
            font-size: 13.5px;
            line-height: 28px;
            font-family: inherit;
            resize: none;
            width: 100%;
            user-select: text;
            -webkit-user-select: text;
        }
        .nt-editor-body::placeholder { color: var(--nt-muted); }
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

        /* ====================================================================
           7. 快捷查看档案弹窗（联动三色主题与日/夜模式）
           ==================================================================== */
        .nt-footer-action {
            width: 28px;
            height: 28px;
            border: none;
            background: transparent;
            color: var(--nt-accent);
            font-size: 16.5px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            padding: 0;
            flex-shrink: 0;
            transition: opacity 0.15s ease, transform 0.15s ease;
        }
        .nt-footer-action:active { opacity: 0.6; transform: scale(0.9); }

        .nt-modal-backdrop {
            position: absolute;
            inset: 0;
            background: rgba(0, 0, 0, 0.36);
            backdrop-filter: blur(4px);
            -webkit-backdrop-filter: blur(4px);
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 18px;
            z-index: 20;
            animation: ntFadeIn 0.14s ease;
        }
        @keyframes ntFadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
        }
        .nt-modal-card {
            width: 100%;
            max-width: 280px;
            background-color: var(--nt-surface);
            background-image: var(--nt-surface-bg-img);
            border: 1px solid var(--nt-accent-border);
            border-radius: 14px;
            padding: 15px 15px 13px;
            box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28);
            display: flex;
            flex-direction: column;
            gap: 10px;
        }
        .nt-modal-title {
            font-size: 14.5px;
            font-weight: 800;
            color: var(--nt-text);
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .nt-modal-title i {
            color: var(--nt-accent);
            font-size: 14px;
        }
        .nt-modal-input {
            width: 100%;
            box-sizing: border-box;
            border: 1px solid var(--nt-accent-border);
            border-radius: 10px;
            background: var(--nt-tile-bg);
            color: var(--nt-text);
            padding: 8.5px 11px;
            font-size: 13.5px;
            font-family: inherit;
            outline: none;
            user-select: text;
            -webkit-user-select: text;
            transition: border-color 0.15s ease, background 0.15s ease;
        }
        .nt-modal-input:focus {
            border-color: var(--nt-accent);
            background: var(--nt-surface);
        }
        .nt-modal-input::placeholder { color: var(--nt-muted); }
        .nt-modal-quick-wrap {
            display: flex;
            flex-direction: column;
            gap: 5px;
        }
        .nt-modal-quick-label {
            font-size: 10.5px;
            font-weight: 700;
            color: var(--nt-muted);
        }
        .nt-modal-quick-row {
            display: flex;
            align-items: center;
            gap: 5px;
            overflow-x: auto;
            padding-bottom: 2px;
            scrollbar-width: none;
        }
        .nt-modal-quick-row::-webkit-scrollbar { display: none; }
        .nt-modal-quick-chip {
            border: 1px solid var(--nt-accent-border);
            background: var(--nt-accent-soft);
            color: var(--nt-accent-sub);
            font-size: 11px;
            font-weight: 700;
            padding: 3px 9px;
            border-radius: 999px;
            white-space: nowrap;
            cursor: pointer;
            flex-shrink: 0;
        }
        .phone-shell.theme-dark .nt-modal-quick-chip { color: var(--nt-accent); }
        .nt-modal-quick-chip:active { transform: scale(0.94); }
        .nt-modal-actions {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 8px;
            margin-top: 2px;
        }
        .nt-modal-btn {
            border: 1px solid var(--nt-border);
            border-radius: 10px;
            padding: 7.5px 10px;
            font-size: 12.5px;
            font-weight: 800;
            cursor: pointer;
            font-family: inherit;
            transition: opacity 0.14s ease, transform 0.14s ease;
        }
        .nt-modal-btn:active { transform: scale(0.96); }
        .nt-modal-btn.cancel {
            background: var(--nt-input-bg);
            color: var(--nt-sub);
        }
        .nt-modal-btn.confirm {
            background: var(--nt-fab-bg);
            color: var(--nt-fab-text);
            border-color: var(--nt-accent-border);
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

    // 将含 <br> 或换行的文本整理为干净单行（用于列表摘要与复制）
    const cleanInlineText = (raw, sep = ' · ') => {
        const s = String(raw == null ? '' : raw)
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<\/?(p|div|li|span|b|strong|i|em|small|u)[^>]*>/gi, '')
            .replace(/\r\n?/g, '\n');
        return s.split('\n').map((part) => part.trim()).filter(Boolean).join(sep);
    };

    // 安全渲染多行文本：先转义防注入，再将 <br> 和换行还原为真实 <br>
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
    // <NPC档案> 解析器（兼容全部 21 项正则字段 + 跨楼层聚合与去重）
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

                // 同一角色的人物档案优先以最新楼层为主，直接覆盖旧记录
                npcMap.set(name, {
                    name,
                    latestFloorIndex: floorIdx,
                    history: [snap]
                });
            }
        });

        const list = [];
        npcMap.forEach((entry) => {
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
            factionFilter: 'all',
            snapshotIndexMap: {},
            confirmDeleteFreeId: '',
            draftFreeNote: null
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
            if (!trimmed.trim()) delete map[name];
            else map[name] = { text: trimmed, updatedAt: Date.now() };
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

        // --- 头像匹配（兼容中英括号别名） ---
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

        // --- 极简三色圆点切换器（仅展示配色圆点，不显示颜色名称） ---
        const buildThemeSwatchesHtml = (theme) => `
            <div class="nt-swatch-group" role="tablist" aria-label="切换配色">
                <button type="button" class="nt-swatch-btn ${theme === 'native' ? 'active' : ''}" data-nt-theme="native" style="background:#f2c94c;" aria-label="原生配色"></button>
                <button type="button" class="nt-swatch-btn ${theme === 'pink' ? 'active' : ''}" data-nt-theme="pink" style="background:#ffb6c1;" aria-label="樱粉配色"></button>
                <button type="button" class="nt-swatch-btn ${theme === 'blue' ? 'active' : ''}" data-nt-theme="blue" style="background:#0055d4;" aria-label="冷蓝配色"></button>
            </div>
        `;

        const bindThemePills = (viewport) => {
            viewport.querySelectorAll('[data-nt-theme]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const nextTheme = btn.getAttribute('data-nt-theme');
                    if (VALID_THEMES.includes(nextTheme)) {
                        saveTheme(nextTheme);
                        renderCurrentApp();
                    }
                });
            });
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

        // --- 向酒馆主输入框无损追加文本（不覆盖已有内容、不自动发送） ---
        const appendToSillyTavernInput = (lineText) => {
            const text = String(lineText || '').trim();
            if (!text) return false;

            const findTextarea = () => {
                const docs = [];
                try { if (hostDoc) docs.push(hostDoc); } catch (e) {}
                try { if (typeof document !== 'undefined' && !docs.includes(document)) docs.push(document); } catch (e) {}
                try { if (typeof window !== 'undefined' && window.parent && window.parent.document && !docs.includes(window.parent.document)) docs.push(window.parent.document); } catch (e) {}
                for (const d of docs) {
                    try {
                        const el = d.querySelector('#send_textarea');
                        if (el) return el;
                    } catch (e) {}
                }
                return null;
            };

            const textarea = findTextarea();
            if (!textarea) {
                copyTextSafe(text, `未找到输入框，已复制：${text}`);
                return false;
            }

            const curVal = String(textarea.value || '');
            const nextVal = !curVal.trim()
                ? text
                : (curVal.endsWith('\n') ? `${curVal}${text}` : `${curVal}\n${text}`);

            textarea.value = nextVal;
            try {
                textarea.dispatchEvent(new Event('input', { bubbles: true }));
                textarea.dispatchEvent(new Event('change', { bubbles: true }));
            } catch (e) {}

            if (typeof notifyIsland === 'function') {
                notifyIsland(`已追加：${text}`);
            }
            return true;
        };

        // --- 快捷查看档案弹窗 ---
        const openLookupNpcModal = (viewport) => {
            const container = viewport?.querySelector('.nt-container');
            if (!container) return;
            container.querySelector('.nt-modal-backdrop')?.remove();

            const quickNames = npcList.slice(0, 8).map((item) => item.name);
            const modalEl = hostDoc.createElement('div');
            modalEl.className = 'nt-modal-backdrop';
            modalEl.innerHTML = `
                <div class="nt-modal-card" role="dialog" aria-modal="true" aria-label="查看人物档案">
                    <div class="nt-modal-title">
                        <i class="far fa-address-card"></i>
                        <span>查看人物档案</span>
                    </div>
                    <input type="text" class="nt-modal-input" id="nt-lookup-input" placeholder="输入想查看的角色名字…" autocomplete="off" />
                    ${quickNames.length > 0 ? `
                        <div class="nt-modal-quick-wrap">
                            <span class="nt-modal-quick-label">快速填入已收录角色</span>
                            <div class="nt-modal-quick-row">
                                ${quickNames.map((n) => `<button type="button" class="nt-modal-quick-chip" data-nt-quick-name="${escapeHtml(n)}">${escapeHtml(n)}</button>`).join('')}
                            </div>
                        </div>
                    ` : ''}
                    <div class="nt-modal-actions">
                        <button type="button" class="nt-modal-btn cancel" id="nt-lookup-cancel">取消</button>
                        <button type="button" class="nt-modal-btn confirm" id="nt-lookup-confirm">确认</button>
                    </div>
                </div>
            `;

            const closeModal = () => {
                modalEl.remove();
            };

            const submitLookup = () => {
                const input = modalEl.querySelector('#nt-lookup-input');
                const rawName = String(input?.value || '').trim();
                if (!rawName) {
                    input?.focus();
                    return;
                }
                const cmd = rawName.startsWith('查看') ? rawName : `查看${rawName}`;
                appendToSillyTavernInput(cmd);
                closeModal();
            };

            modalEl.addEventListener('click', (e) => {
                if (e.target === modalEl) closeModal();
            });
            modalEl.querySelector('#nt-lookup-cancel')?.addEventListener('click', closeModal);
            modalEl.querySelector('#nt-lookup-confirm')?.addEventListener('click', submitLookup);

            const inputEl = modalEl.querySelector('#nt-lookup-input');
            inputEl?.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    submitLookup();
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    closeModal();
                }
            });

            modalEl.querySelectorAll('[data-nt-quick-name]').forEach((chip) => {
                chip.addEventListener('click', () => {
                    const name = chip.getAttribute('data-nt-quick-name') || '';
                    if (inputEl && name) {
                        inputEl.value = name;
                        inputEl.focus();
                    }
                });
            });

            container.appendChild(modalEl);
            setTimeout(() => {
                try { inputEl?.focus(); } catch (e) {}
            }, 30);
        };

        const renderDeltaBadge = (val) => {
            if (typeof val !== 'number' || !Number.isFinite(val) || val === 0) return '';
            const cls = val > 0 ? 'up' : 'down';
            const prefix = val > 0 ? '+' : '';
            return `<span class="nt-delta ${cls}">${prefix}${val}</span>`;
        };

        // ====================================================================
        // 渲染：首页人物列表 HTML
        // ====================================================================
        const buildNpcListHtml = (theme) => {
            const pinnedMap = getPinnedMap();
            const q = localView.searchQuery.trim().toLowerCase();
            const emptyEmoji = theme === 'pink' ? '🌸' : (theme === 'blue' ? '🦈' : '📒');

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
                        <div class="nt-empty-icon">${emptyEmoji}</div>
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
                const aColor = sanitizeColor(s.affinityColor, theme === 'blue' ? '#0055d4' : (theme === 'pink' ? '#d84315' : '#e11d48'));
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
                                ${s.mood ? `<span>🎭 ${escapeHtml(cleanInlineText(s.mood, ' '))}</span>` : ''}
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
        const buildFreeListHtml = (theme) => {
            const notes = getFreeNotes().slice().sort((a, b) => {
                if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
                return (b.updatedAt || 0) - (a.updatedAt || 0);
            });
            const q = localView.searchQuery.trim().toLowerCase();
            const filtered = q
                ? notes.filter((n) => `${n.title || ''} ${n.body || ''}`.toLowerCase().includes(q))
                : notes;

            if (notes.length === 0) {
                const emptyEmoji = theme === 'pink' ? '🌸' : (theme === 'blue' ? '🦈' : '📝');
                return `
                    <div class="nt-empty">
                        <div class="nt-empty-icon">${emptyEmoji}</div>
                        <div class="nt-empty-title">暂无随手记</div>
                        <div class="nt-empty-desc">
                            记录剧情线索、伏笔、攻略计划或灵感，数据按当前对话自动保存。
                        </div>
                        <button type="button" class="nt-empty-btn" id="nt-empty-new-free">新建备忘</button>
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
        // 渲染：人物档案详情页
        // ====================================================================
        const renderNpcDetailView = (viewport, entry, theme) => {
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

            const relatedNpcs = [];
            if (s.network) {
                npcList.forEach((other) => {
                    if (other.name !== entry.name && other.name.length >= 2 && s.network.includes(other.name)) {
                        relatedNpcs.push(other.name);
                    }
                });
            }

            const stats = [
                { key: 'intellect', label: '智力', raw: s.intellect, pct: calcZeroToHundredPct(s.intellect), centered: false, bgVar: 'var(--nt-stat-int)', bdVar: 'var(--nt-stat-int-bd)' },
                { key: 'charm', label: '魅力', raw: s.charm, pct: calcZeroToHundredPct(s.charm), centered: false, bgVar: 'var(--nt-stat-cha)', bdVar: 'var(--nt-stat-cha-bd)' },
                { key: 'strength', label: '力量', raw: s.strength, pct: calcZeroToHundredPct(s.strength), centered: false, bgVar: 'var(--nt-stat-str)', bdVar: 'var(--nt-stat-str-bd)' },
                { key: 'reputation', label: '名声', raw: s.reputation, pct: calcBiDirectionalPct(s.reputation), centered: true, bgVar: 'var(--nt-stat-rep)', bdVar: 'var(--nt-stat-rep-bd)' },
                { key: 'indulgence', label: '放纵', raw: s.indulgence, pct: calcZeroToHundredPct(s.indulgence), centered: false, bgVar: 'var(--nt-stat-ind)', bdVar: 'var(--nt-stat-ind-bd)' }
            ];

            viewport.innerHTML = `
                <div class="nt-container theme-${theme}">
                    <div class="nt-header">
                        <div class="nt-header-left">
                            <button type="button" class="nt-back-btn" id="nt-detail-back">
                                <i class="fas fa-chevron-left"></i><span>备忘录</span>
                            </button>
                        </div>
                        <div class="nt-header-actions">
                            ${buildThemeSwatchesHtml(theme)}
                            <button type="button" class="nt-icon-btn ${isPinned ? 'active' : ''}" id="nt-detail-pin" title="${isPinned ? '取消置顶' : '置顶该人物'}">
                                <i class="fas fa-thumbtack"></i>
                            </button>
                            <button type="button" class="nt-icon-btn" id="nt-copy-dossier" title="复制档案摘要">
                                <i class="far fa-copy"></i>
                            </button>
                            <button type="button" class="nt-icon-btn" id="nt-detail-sync" title="重新扫描对话">
                                <i class="fas fa-rotate"></i>
                            </button>
                        </div>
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
                        <div class="nt-card nt-hero-card">
                            ${watermark ? `<div class="nt-card-watermark" aria-hidden="true">${watermark}</div>` : ''}
                            <div class="nt-hero">
                                ${buildNpcAvatarMarkup(s, { large: true, editable: true })}
                                <div class="nt-hero-info">
                                    <div class="nt-hero-name-line">
                                        <span class="nt-hero-name">${escapeHtml(s.name)}</span>
                                        <span class="nt-hero-faction" style="background:${fColor};color:${fTextColor};">${escapeHtml(s.faction)}</span>
                                    </div>
                                    <div class="nt-avatar-hint">轻点头像可自定义人物照片</div>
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
                                    <span class="nt-aff-stage" style="background:${aColor};color:${aTextColor};">${escapeHtml(s.stage || '关系状态')}</span>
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

                        <!-- 私人批注 -->
                        <div class="nt-card">
                            <div class="nt-card-title">
                                <span>✍️ 私人批注</span>
                                <span class="nt-memo-status" id="nt-memo-status">
                                    ${curMemo.updatedAt ? `已保存 · ${formatClockTime(curMemo.updatedAt)}` : '按对话自动保存'}
                                </span>
                            </div>
                            <textarea class="nt-memo-area" id="nt-npc-memo-input" placeholder="记下你对 ${escapeHtml(s.name)} 的观察、怀疑或攻略计划…">${escapeHtml(curMemo.text || '')}</textarea>
                        </div>
                    </div>
                </div>
            `;

            bindThemePills(viewport);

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
        // 渲染：随手记编辑器（同步三色主题）
        // ====================================================================
        const renderFreeNoteEditor = (viewport, noteId, theme) => {
            const notes = getFreeNotes();
            let note = notes.find((n) => n.id === noteId);
            const isUnsavedDraft = !note && localView.draftFreeNote && localView.draftFreeNote.id === noteId;
            if (isUnsavedDraft) {
                note = localView.draftFreeNote;
            }
            if (!note) {
                uiState.notesSelectedFreeId = '';
                renderNotesApp(viewport);
                return;
            }
            const confirmingDel = localView.confirmDeleteFreeId === note.id;
            const initialStatusText = isUnsavedDraft && !(note.title || '').trim() && !(note.body || '').trim()
                ? '空白备忘不会保存'
                : `更新于 ${escapeHtml(formatClockTime(note.updatedAt))}`;

            viewport.innerHTML = `
                <div class="nt-container theme-${theme}">
                    <div class="nt-header">
                        <div class="nt-header-left">
                            <button type="button" class="nt-back-btn" id="nt-free-back">
                                <i class="fas fa-chevron-left"></i><span>备忘录</span>
                            </button>
                        </div>
                        <div class="nt-header-actions">
                            ${buildThemeSwatchesHtml(theme)}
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
                            <span id="nt-free-save-status">${initialStatusText}</span>
                            <span id="nt-free-char-count">${(note.body || '').length} 字</span>
                        </div>
                        <textarea class="nt-editor-body" id="nt-free-body-input" placeholder="在这里写下剧情线索、备忘或想法…">${escapeHtml(note.body || '')}</textarea>
                    </div>
                </div>
            `;

            bindThemePills(viewport);

            const titleInput = viewport.querySelector('#nt-free-title-input');
            const bodyInput = viewport.querySelector('#nt-free-body-input');
            const statusEl = viewport.querySelector('#nt-free-save-status');
            const countEl = viewport.querySelector('#nt-free-char-count');

            let saveTimer = null;
            const persistFree = () => {
                const titleVal = titleInput ? titleInput.value : (note.title || '');
                const bodyVal = bodyInput ? bodyInput.value : (note.body || '');
                const isBlank = !titleVal.trim() && !bodyVal.trim();
                const list = getFreeNotes();
                const idx = list.findIndex((x) => x.id === note.id);

                if (isBlank) {
                    if (idx !== -1) {
                        list.splice(idx, 1);
                        saveFreeNotes(list);
                    }
                    localView.draftFreeNote = {
                        id: note.id,
                        title: titleVal,
                        body: bodyVal,
                        pinned: Boolean(localView.draftFreeNote?.pinned ?? note.pinned),
                        updatedAt: Date.now()
                    };
                    if (statusEl) statusEl.textContent = '空白备忘不会保存';
                    if (countEl) countEl.textContent = '0 字';
                    return;
                }

                const now = Date.now();
                if (idx !== -1) {
                    list[idx].title = titleVal;
                    list[idx].body = bodyVal;
                    list[idx].updatedAt = now;
                } else {
                    list.unshift({
                        id: note.id,
                        title: titleVal,
                        body: bodyVal,
                        pinned: Boolean(localView.draftFreeNote?.pinned ?? note.pinned),
                        updatedAt: now
                    });
                }
                localView.draftFreeNote = null;
                saveFreeNotes(list);
                if (statusEl) statusEl.textContent = `已保存 · ${formatClockTime(now)}`;
                if (countEl) countEl.textContent = `${bodyVal.length} 字`;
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
                localView.draftFreeNote = null;
                localView.confirmDeleteFreeId = '';
                uiState.notesSelectedFreeId = '';
                renderCurrentApp();
            });

            viewport.querySelector('#nt-free-pin')?.addEventListener('click', () => {
                if (saveTimer) clearTimeout(saveTimer);
                persistFree();
                const list = getFreeNotes();
                const target = list.find((x) => x.id === note.id);
                if (target) {
                    target.pinned = !target.pinned;
                    target.updatedAt = Date.now();
                    saveFreeNotes(list);
                } else if (localView.draftFreeNote && localView.draftFreeNote.id === note.id) {
                    localView.draftFreeNote.pinned = !localView.draftFreeNote.pinned;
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
                localView.draftFreeNote = null;
                localView.confirmDeleteFreeId = '';
                uiState.notesSelectedFreeId = '';
                if (typeof notifyIsland === 'function') notifyIsland('已删除该随手记');
                renderCurrentApp();
            });
        };

        // ====================================================================
        // 列表事件绑定
        // ====================================================================
        const createAndOpenFreeNote = () => {
            const newId = `fn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
            localView.draftFreeNote = {
                id: newId,
                title: '',
                body: '',
                pinned: false,
                updatedAt: Date.now()
            };
            localView.confirmDeleteFreeId = '';
            uiState.notesTab = 'free';
            uiState.notesSelectedFreeId = newId;
            renderCurrentApp();
        };

        const bindListBodyEvents = (listBodyEl, theme) => {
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
                        listBodyEl.innerHTML = buildNpcListHtml(theme);
                        bindListBodyEvents(listBodyEl, theme);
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

        // ====================================================================
        // 主渲染入口
        // ====================================================================
        const renderNotesApp = (viewport) => {
            if (!viewport) return;
            ensureNotesStyle();

            if (npcList.length === 0) {
                syncFromFloors();
            }

            const theme = loadTheme();

            // 详情页：人物档案
            if (uiState.notesSelectedNpc && npcByName.has(uiState.notesSelectedNpc)) {
                renderNpcDetailView(viewport, npcByName.get(uiState.notesSelectedNpc), theme);
                return;
            }
            if (uiState.notesSelectedNpc && !npcByName.has(uiState.notesSelectedNpc)) {
                uiState.notesSelectedNpc = '';
            }

            // 详情页：随手记编辑器
            if (uiState.notesSelectedFreeId) {
                renderFreeNoteEditor(viewport, uiState.notesSelectedFreeId, theme);
                return;
            }

            const curTab = uiState.notesTab === 'free' ? 'free' : 'npc';
            const freeNotes = getFreeNotes();
            const pinnedMap = getPinnedMap();
            const pinnedCount = npcList.filter((e) => Boolean(pinnedMap[e.name])).length;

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

            const footerText = curTab === 'npc' ? `${npcList.length} 份人物档案` : `${freeNotes.length} 个备忘录`;

            viewport.innerHTML = `
                <div class="nt-container theme-${theme}">
                    <div class="nt-header">
                        <div class="nt-header-left">
                            <button type="button" class="nt-back-btn" id="nt-home-btn" title="返回桌面">
                                <i class="fas fa-chevron-left"></i><span>桌面</span>
                            </button>
                        </div>
                        <div class="nt-header-actions">
                            ${buildThemeSwatchesHtml(theme)}
                            <button type="button" class="nt-icon-btn" id="nt-sync-btn" title="重新扫描对话中的人物档案">
                                <i class="fas fa-rotate"></i>
                            </button>
                        </div>
                    </div>

                    <div class="nt-large-title-row">
                        <span class="nt-large-title">备忘录</span>
                    </div>

                    <div class="nt-toolbar">
                        <div class="nt-search-box">
                            <i class="fas fa-magnifying-glass"></i>
                            <input type="text" class="nt-search-input" id="nt-search-input"
                                placeholder="${curTab === 'npc' ? '搜索' : '搜索随手记'}"
                                value="${escapeHtml(localView.searchQuery)}" />
                            ${localView.searchQuery ? `<button type="button" class="nt-search-clear" id="nt-search-clear"><i class="fas fa-xmark"></i></button>` : ''}
                        </div>

                        <div class="nt-seg">
                            <button type="button" class="nt-seg-btn ${curTab === 'npc' ? 'active' : ''}" data-nt-tab="npc">
                                人物档案 (${npcList.length})
                            </button>
                            <button type="button" class="nt-seg-btn ${curTab === 'free' ? 'active' : ''}" data-nt-tab="free">
                                随手记 (${freeNotes.length})
                            </button>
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
                        ${curTab === 'npc' ? buildNpcListHtml(theme) : buildFreeListHtml(theme)}
                    </div>

                    <div class="nt-footer-bar">
                        <button type="button" class="nt-footer-action" id="nt-lookup-npc-btn" title="查看人物档案">
                            <i class="far fa-address-card"></i>
                        </button>
                        <span class="nt-footer-count">${footerText}</span>
                        <button type="button" class="nt-footer-compose" id="nt-fab-new" title="新建随手记">
                            <i class="far fa-pen-to-square"></i>
                        </button>
                    </div>
                </div>
            `;

            bindThemePills(viewport);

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
            bindListBodyEvents(listBodyEl, theme);

            const searchInput = viewport.querySelector('#nt-search-input');
            if (searchInput && listBodyEl) {
                searchInput.addEventListener('input', () => {
                    localView.searchQuery = searchInput.value;
                    listBodyEl.innerHTML = curTab === 'npc' ? buildNpcListHtml(theme) : buildFreeListHtml(theme);
                    bindListBodyEvents(listBodyEl, theme);
                });
            }

            viewport.querySelector('#nt-search-clear')?.addEventListener('click', () => {
                localView.searchQuery = '';
                renderCurrentApp();
            });

            viewport.querySelector('#nt-lookup-npc-btn')?.addEventListener('click', () => {
                openLookupNpcModal(viewport);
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
                localView.draftFreeNote = null;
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