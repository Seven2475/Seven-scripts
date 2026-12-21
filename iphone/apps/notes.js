// ============================================================================
// iOS 全景智能终端系统 — 独立应用模块：备忘录（人物档案 + 随手记）
// 仓库路径：https://github.com/Seven2475/Seven-scripts/blob/main/iphone/apps/notes.js
// 核心特性：
//   - 全应用三色主题一键切换（仿 iOS 18 原生备忘录 / 原版樱花粉手账 🌸 / 原版鲨鱼冷蓝 🦈）
//   - 切换主题后，首页列表、顶部栏、搜索框、筛选项、档案详情与随手记整体同步换肤并联动日/夜模式
//   - 全量兼容 <人物档案>（向下兼容 <NPC档案>）与 <HP人物档案>，HP 档案自动启用独立学院配色与霍格沃茨院徽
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
           1.5 HP 人物档案独立学院配色系统（不随美高三色主题变化，按阵营自动切换）
               日间：温润羊皮纸基底 + 学院主副色双细线饰带 + 霍格沃茨实拍院徽
               夜间：霍格沃茨夜石基底 + 学院柔光描边
           ==================================================================== */
        .nt-container.hp-mode {
            --nt-canvas: #f4efe6;
            --nt-header-bg: #f4efe6;
            --nt-header-border: rgba(120, 98, 72, 0.16);
            --nt-surface: #fcf9f2;
            --nt-surface-bg-img: radial-gradient(ellipse at 92% 6%, var(--hp-glow), transparent 48%);
            --nt-tile-bg: rgba(120, 98, 72, 0.055);
            --nt-input-bg: rgba(120, 98, 72, 0.10);
            --nt-border: rgba(120, 98, 72, 0.16);
            --nt-divider: rgba(120, 98, 72, 0.14);
            --nt-text: #221d18;
            --nt-sub: #5c5349;
            --nt-muted: #8a7f72;
            --nt-card-radius: 12px;
            --nt-card-shadow: 0 2px 10px rgba(45, 34, 20, 0.05);
            --nt-track-bg: rgba(120, 98, 72, 0.13);
            --nt-track-border: transparent;
            --nt-track-shadow: none;
            --nt-bar-h: 7px;
            --nt-bar-radius: 999px;
            --nt-tape-color: transparent;
        }
        .phone-shell.theme-dark .nt-container.hp-mode {
            --nt-canvas: #0f1014;
            --nt-header-bg: #0f1014;
            --nt-header-border: rgba(255, 255, 255, 0.08);
            --nt-surface: #171920;
            --nt-surface-bg-img: radial-gradient(ellipse at 92% 6%, var(--hp-glow-dark), transparent 52%);
            --nt-tile-bg: rgba(255, 255, 255, 0.045);
            --nt-input-bg: rgba(255, 255, 255, 0.09);
            --nt-border: rgba(255, 255, 255, 0.09);
            --nt-divider: rgba(255, 255, 255, 0.09);
            --nt-text: #f1ece4;
            --nt-sub: #b5aea4;
            --nt-muted: #7f7970;
            --nt-card-shadow: 0 4px 16px rgba(0, 0, 0, 0.42);
            --nt-track-bg: rgba(255, 255, 255, 0.09);
        }

        /* 格兰芬多 Gryffindor */
        .nt-container.hp-gryffindor {
            --hp-primary: #b91c1c;
            --hp-secondary: #c59b27;
            --hp-glow: rgba(217, 56, 41, 0.09);
            --hp-glow-dark: rgba(217, 56, 41, 0.18);
            --nt-accent: #b91c1c;
            --nt-accent-sub: #991b1b;
            --nt-accent-soft: rgba(217, 56, 41, 0.11);
            --nt-accent-border: rgba(217, 56, 41, 0.34);
            --nt-stat-int: #c2410c; --nt-stat-int-bd: #9a3412;
            --nt-stat-cha: #d93829; --nt-stat-cha-bd: #b91c1c;
            --nt-stat-str: #b91c1c; --nt-stat-str-bd: #7f1d1d;
            --nt-stat-rep: #ca8a04; --nt-stat-rep-bd: #a16207;
            --nt-stat-ind: #881337; --nt-stat-ind-bd: #6b0f2b;
        }
        .phone-shell.theme-dark .nt-container.hp-gryffindor {
            --hp-primary: #ef4444;
            --hp-secondary: #eab308;
            --nt-accent: #f87171;
            --nt-accent-sub: #fca5a5;
            --nt-accent-soft: rgba(239, 68, 68, 0.16);
            --nt-accent-border: rgba(248, 113, 113, 0.36);
            --nt-canvas: #130d0e;
            --nt-header-bg: #130d0e;
            --nt-surface: #1c1315;
        }

        /* 斯莱特林 Slytherin */
        .nt-container.hp-slytherin {
            --hp-primary: #1e6b43;
            --hp-secondary: #708090;
            --hp-glow: rgba(46, 139, 87, 0.09);
            --hp-glow-dark: rgba(46, 139, 87, 0.19);
            --nt-accent: #1e6b43;
            --nt-accent-sub: #14532d;
            --nt-accent-soft: rgba(46, 139, 87, 0.11);
            --nt-accent-border: rgba(46, 139, 87, 0.34);
            --nt-stat-int: #0f766e; --nt-stat-int-bd: #115e59;
            --nt-stat-cha: #2e8b57; --nt-stat-cha-bd: #1e6b43;
            --nt-stat-str: #166534; --nt-stat-str-bd: #14532d;
            --nt-stat-rep: #64748b; --nt-stat-rep-bd: #475569;
            --nt-stat-ind: #3f6212; --nt-stat-ind-bd: #365314;
        }
        .phone-shell.theme-dark .nt-container.hp-slytherin {
            --hp-primary: #2e8b57;
            --hp-secondary: #cbd5e1;
            --nt-accent: #4ade80;
            --nt-accent-sub: #86efac;
            --nt-accent-soft: rgba(74, 222, 128, 0.14);
            --nt-accent-border: rgba(74, 222, 128, 0.32);
            --nt-canvas: #0b120e;
            --nt-header-bg: #0b120e;
            --nt-surface: #121c17;
        }

        /* 拉文克劳 Ravenclaw */
        .nt-container.hp-ravenclaw {
            --hp-primary: #2563eb;
            --hp-secondary: #b46936;
            --hp-glow: rgba(59, 130, 246, 0.09);
            --hp-glow-dark: rgba(59, 130, 246, 0.19);
            --nt-accent: #2563eb;
            --nt-accent-sub: #1d4ed8;
            --nt-accent-soft: rgba(59, 130, 246, 0.11);
            --nt-accent-border: rgba(59, 130, 246, 0.34);
            --nt-stat-int: #2563eb; --nt-stat-int-bd: #1d4ed8;
            --nt-stat-cha: #4f46e5; --nt-stat-cha-bd: #4338ca;
            --nt-stat-str: #0284c7; --nt-stat-str-bd: #0369a1;
            --nt-stat-rep: #b46936; --nt-stat-rep-bd: #924e24;
            --nt-stat-ind: #6d28d9; --nt-stat-ind-bd: #5b21b6;
        }
        .phone-shell.theme-dark .nt-container.hp-ravenclaw {
            --hp-primary: #3b82f6;
            --hp-secondary: #d98a54;
            --nt-accent: #60a5fa;
            --nt-accent-sub: #93c5fd;
            --nt-accent-soft: rgba(96, 165, 250, 0.15);
            --nt-accent-border: rgba(96, 165, 250, 0.35);
            --nt-canvas: #0b0f17;
            --nt-header-bg: #0b0f17;
            --nt-surface: #121926;
        }

        /* 赫奇帕奇 Hufflepuff */
        .nt-container.hp-hufflepuff {
            --hp-primary: #ca8a04;
            --hp-secondary: #3f3a34;
            --hp-glow: rgba(234, 179, 8, 0.12);
            --hp-glow-dark: rgba(234, 179, 8, 0.16);
            --nt-accent: #a16207;
            --nt-accent-sub: #854d0e;
            --nt-accent-soft: rgba(234, 179, 8, 0.15);
            --nt-accent-border: rgba(202, 138, 4, 0.42);
            --nt-stat-int: #b45309; --nt-stat-int-bd: #92400e;
            --nt-stat-cha: #ca8a04; --nt-stat-cha-bd: #a16207;
            --nt-stat-str: #57534e; --nt-stat-str-bd: #44403c;
            --nt-stat-rep: #eab308; --nt-stat-rep-bd: #ca8a04;
            --nt-stat-ind: #78350f; --nt-stat-ind-bd: #5c270b;
        }
        .phone-shell.theme-dark .nt-container.hp-hufflepuff {
            --hp-primary: #eab308;
            --hp-secondary: #d6d3d1;
            --nt-accent: #facc15;
            --nt-accent-sub: #fde047;
            --nt-accent-soft: rgba(250, 204, 21, 0.15);
            --nt-accent-border: rgba(250, 204, 21, 0.35);
            --nt-canvas: #13110b;
            --nt-header-bg: #13110b;
            --nt-surface: #1c1911;
        }

        /* 教职工 Hogwarts Staff */
        .nt-container.hp-faculty {
            --hp-primary: #7e3af2;
            --hp-secondary: #c5a059;
            --hp-glow: rgba(155, 89, 182, 0.10);
            --hp-glow-dark: rgba(155, 89, 182, 0.20);
            --nt-accent: #7c3aed;
            --nt-accent-sub: #6d28d9;
            --nt-accent-soft: rgba(155, 89, 182, 0.12);
            --nt-accent-border: rgba(155, 89, 182, 0.36);
            --nt-stat-int: #7c3aed; --nt-stat-int-bd: #6d28d9;
            --nt-stat-cha: #9333ea; --nt-stat-cha-bd: #7e22ce;
            --nt-stat-str: #6366f1; --nt-stat-str-bd: #4f46e5;
            --nt-stat-rep: #c5a059; --nt-stat-rep-bd: #a6823a;
            --nt-stat-ind: #a21caf; --nt-stat-ind-bd: #86198f;
        }
        .phone-shell.theme-dark .nt-container.hp-faculty {
            --hp-primary: #9b59b6;
            --hp-secondary: #e2c074;
            --nt-accent: #c084fc;
            --nt-accent-sub: #d8b4fe;
            --nt-accent-soft: rgba(192, 132, 252, 0.15);
            --nt-accent-border: rgba(192, 132, 252, 0.36);
            --nt-canvas: #110d16;
            --nt-header-bg: #110d16;
            --nt-surface: #1a1423;
        }

        /* 其他 Wizarding World */
        .nt-container.hp-other {
            --hp-primary: #64748b;
            --hp-secondary: #94a3b8;
            --hp-glow: rgba(142, 142, 147, 0.10);
            --hp-glow-dark: rgba(142, 142, 147, 0.18);
            --nt-accent: #52525b;
            --nt-accent-sub: #3f3f46;
            --nt-accent-soft: rgba(142, 142, 147, 0.14);
            --nt-accent-border: rgba(142, 142, 147, 0.36);
            --nt-stat-int: #475569; --nt-stat-int-bd: #334155;
            --nt-stat-cha: #64748b; --nt-stat-cha-bd: #475569;
            --nt-stat-str: #52525b; --nt-stat-str-bd: #3f3f46;
            --nt-stat-rep: #78716c; --nt-stat-rep-bd: #57534e;
            --nt-stat-ind: #6b7280; --nt-stat-ind-bd: #4b5563;
        }
        .phone-shell.theme-dark .nt-container.hp-other {
            --hp-primary: #8e8e93;
            --hp-secondary: #cbd5e1;
            --nt-accent: #a1a1aa;
            --nt-accent-sub: #d4d4d8;
            --nt-accent-soft: rgba(161, 161, 170, 0.15);
            --nt-accent-border: rgba(161, 161, 170, 0.34);
            --nt-canvas: #111214;
            --nt-header-bg: #111214;
            --nt-surface: #1a1b1f;
        }

        /* HP 专属徽章、双细线饰带与 0-4 猜忌阶梯 */
        .nt-container.hp-mode .nt-card.nt-hero-card {
            border-top: 3px solid var(--hp-primary);
            padding-top: 15px;
        }
        .nt-container.hp-mode .nt-card.nt-hero-card::after {
            content: '';
            position: absolute;
            top: 3px;
            left: 0;
            right: 0;
            height: 1px;
            background: var(--hp-secondary);
            opacity: 0.55;
            pointer-events: none;
        }
        .nt-container.hp-mode .nt-card-title {
            border-bottom: 1px solid var(--nt-divider);
            padding-bottom: 6px;
        }
        .nt-container.hp-mode .nt-avatar-wrap.large .nt-avatar-monogram {
            border: 2px solid var(--hp-secondary);
            box-shadow: 0 0 0 2px var(--nt-surface), 0 3px 10px rgba(0, 0, 0, 0.18);
            font-family: Georgia, "Songti SC", "STSong", serif;
        }
        .nt-container.hp-mode .nt-hero-info {
            padding-right: 44px;
        }
        .nt-container.hp-mode .nt-hero-name {
            font-family: Georgia, "Songti SC", "STSong", serif;
            letter-spacing: 0.2px;
        }
        .nt-hero-name-en {
            font-size: 11.5px;
            font-weight: 600;
            color: var(--nt-muted);
            font-family: Georgia, "Times New Roman", serif;
            font-style: italic;
            margin-top: 1px;
        }
        .hp-crest-emblem {
            position: absolute;
            right: 12px;
            top: 13px;
            width: 38px;
            height: 38px;
            border-radius: 9px;
            object-fit: cover;
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.14), 0 0 0 1px var(--nt-accent-border);
            background: var(--nt-accent-soft);
            pointer-events: none;
            z-index: 2;
        }
        .hp-header-badge {
            position: absolute;
            left: 50%;
            top: 50%;
            transform: translate(-50%, -50%);
            display: inline-flex;
            align-items: center;
            gap: 5px;
            font-size: 11px;
            font-weight: 700;
            padding: 3px 9px 3px 5px;
            border-radius: 999px;
            background: var(--nt-accent-soft);
            color: var(--nt-accent);
            border: 1px solid var(--nt-accent-border);
            letter-spacing: 0.25px;
            white-space: nowrap;
            max-width: 44%;
            overflow: hidden;
            text-overflow: ellipsis;
            pointer-events: none;
            z-index: 1;
        }
        .hp-header-crest {
            width: 15px;
            height: 15px;
            border-radius: 4px;
            object-fit: cover;
            display: block;
            flex-shrink: 0;
        }
        .hp-list-crest {
            width: 14px;
            height: 14px;
            border-radius: 3.5px;
            object-fit: cover;
            display: block;
            flex-shrink: 0;
        }
        .hp-loc-pill {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            font-size: 10.5px;
            font-weight: 700;
            padding: 2px 7px;
            border-radius: 999px;
            background: var(--nt-tile-bg);
            color: var(--nt-sub);
        }
        .hp-loc-dot {
            width: 6px;
            height: 6px;
            border-radius: 50%;
            background: #9ca3af;
            flex-shrink: 0;
        }
        .hp-loc-dot.present { background: #16a34a; }
        .hp-susp-pips {
            display: inline-flex;
            align-items: center;
            gap: 3px;
            margin-right: 4px;
        }
        .hp-susp-pip {
            width: 13px;
            height: 5px;
            border-radius: 999px;
            background: var(--nt-track-bg);
        }
        .hp-susp-pip.on-warn { background: #d97706; }
        .hp-susp-pip.on-danger { background: #dc2626; }
        .nt-container.hp-mode .nt-stat-row {
            grid-template-columns: 54px 1fr 56px;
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
            position: relative;
        }
        .nt-header.nt-header-home {
            padding: 11px 14px 8px;
        }
        .nt-header-left {
            display: flex;
            align-items: center;
            gap: 6px;
            min-width: 0;
            flex: 1;
        }
        .nt-home-title {
            font-size: 23px;
            font-weight: 800;
            letter-spacing: -0.45px;
            color: var(--nt-text);
            line-height: 1.15;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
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
            padding: 8px 14px 8px;
            background: var(--nt-canvas);
            display: flex;
            flex-direction: column;
            gap: 8px;
            flex-shrink: 0;
        }
        .nt-container.theme-native .nt-toolbar {
            padding-top: 4px;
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
        if (n !== null && n >= 0 && n <= 4) {
            if (n >= 3) return 'danger';
            if (n >= 1) return 'warn';
            return 'normal';
        }
        if (/高危|极高|高度|严重|警惕|暴露|怀疑极大|爆发/.test(s)) return 'danger';
        if (/中|略高|起疑|察觉|戒备|试探/.test(s)) return 'warn';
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
    // HP 学院独立配置（含正则同款霍格沃茨学院院徽 WebP Base64）
    // ========================================================================
    const HP_HOUSES = {
        '格兰芬多': { key: 'gryffindor', color: '#d93829', en: 'GRYFFINDOR', icon: "data:image/webp;base64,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" },
        '斯莱特林': { key: 'slytherin', color: '#2e8b57', en: 'SLYTHERIN', icon: "data:image/webp;base64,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" },
        '拉文克劳': { key: 'ravenclaw', color: '#3b82f6', en: 'RAVENCLAW', icon: "data:image/webp;base64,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" },
        '赫奇帕奇': { key: 'hufflepuff', color: '#eab308', en: 'HUFFLEPUFF', icon: "data:image/webp;base64,UklGRpgFAABXRUJQVlA4IIwFAAAwHQCdASpgAGAAPl0mjUUjoiEZW86oOAXEsoBg4gvfIXdA8f7HeJ88ppwG9H4jdJYbPfemxvVCtRcGmuxGhsDpa9B1X75cOB0ZApnKydboltRLz5IviLBIv0u57n3zFe3iDssN7xmv0KSbY3tXTrX/x155HabeOHnjoHSsuPZoz3Q8YYFE/UUX8tVJVo5g+Ui7dKVmwUDxT0a/D/QGmn1bz36hmvl5XhwE0fTRhjKaq1F33pkJsZWuXtDXnsSXo200TaSFb25Y1HcV8Kq1u47/DDGQt3ATJokGdg69q7pl9unooxjPKGQ652wehinQG35OAAD97Al+rBHGd0lgt02Zfop+zSD17vmTXVf/52D/wR/+B+DL/9wfUH8QU8sG3cia5si7H2ssRIoiKnGC5sdo7lihBsRVu5N9zigIdOGdN+yG9iRnSap698bS3MXI+713oPxPpMhRUK1EiCwm1inBzXFKQa2BqF5CReubF3VpHchr59ZX6q9GXk6aaB2ioKyWQZzwN4hJfdAwlp5xiKz6IrdYifAEgYYvyJck4vCYmKI5Hxb8LH+3V6lYz4O6uzzbXC1UKvOkI/BUT8/s5y6GTGG/TkwbT9uLbPxJjuu/0jo1EVsW4FsnbXUxi9VGNMlI/yGAMw20R5ji6VH74qPtJo1XKkKQ1OziGx69n9de3RnK+cmZchbXJBX2e/kuFTdfUXOpIQQrACSxXmZOgZE/Fg1iIihEwy8/++AgLedRdy3k2DjZZr6JiD7aleEN4B2fUS+Y2tT/cK/JmU2LtFs4dvQklGEOBjSu9fe/CFv6KpdXHfVcnqAXucpGCQkVteaQnG9Drqg89fD8XauvKjHSWsbGM854g42avVKE9CiX0ujRPdLHeeE9zu6BZfyslT1levk3qTadJyu6bCvTBrLJRtjI7DzkCeua/R5ImvUNu1ZDtknikO0Xf9y7xGk1RRVTQJeaT9cz7vr2TR5k81NqVJjr2KHdtMSqyf7emTC8HPKTnW8E+RgVRFjeZf35gZLhWwdjqqVscuIeMaEPutwq3PM60x2dQibGGZZfQBM4k7M8xk+bnNIZT7E9wYEXMGEFarcs7gLOOdj6OxYEYSlQHf7Audmaxe66Wcq/jIDFXPZrMoRwkUyWmkpGjYEwcPvo0aanzTPKaZtTq1uN90d7T3tuIgQ8c6VzOEWN7qxVAQDI0nX2zqWFesDFB7zKd6RBuRzVfYontxFSBH+XcmC8N5CV8YlbqZJcI/EA3r/nfwuJFiLoxXQm4mx/jAA5VZBZGLOjXFCecjTPvVanXYnRR14170kDf28j38gyxAGmBb347NgUUNXKcq3DpRvyUh9lVKIH9hr302N3aXxy+m5U1e8IEyjvb+71qG8hucMgj0bYxRyCKZQDI8LEb3FLnzdzJ3U6eEk8RUGYsGakqK+SqdMckMeG0DusLtmSeWOQb0UHnCjZE30EmjUfyTf1Hzctkba75Cr1F4w7bs59hOFs16y65VN4U1Ll1UoNyLEssl768UnQ2adBIC87T9WJkcgq5M6CsjzciU4UzH5u5RgAaZTP9XLpHfVPaH3HtHUWAsdOY2c+TQt5Uu04v+uc35GoWBNuR8XID/FRJ/goue8w7ubnh2CqIO7/HpeW/9RC1F+dIZ78OhSO84XpU8z0h9ihHcGyEeOu7lwjpVP6i+dzkbhh7XLuTeLIN/pTkdoIQYI88SAHoWCAcnaTPRTQWD+4+9cYj1NxWAs4miaMtDOOVglCD3qXFysFi9IwVXIX/SwW1S0bf6caUymS4mcq2SiJV1M2F7B0pxpzqegcAtXpMcF2KfK3nf1gfw1JPQrjKDTQKa8EpKOgklWOOi2x00mrFEJMVb+nAXF+ainsZ07HXsp7DfjXnqxn9QAA" },
        '教职工': { key: 'faculty', color: '#9b59b6', en: 'HOGWARTS STAFF', icon: "data:image/webp;base64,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" },
        '其他': { key: 'other', color: '#8e8e93', en: 'WIZARDING WORLD', icon: "data:image/webp;base64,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" }
    };

    const HP_SUSPICION_LABELS = {
        0: { text: '0 · 平静无疑', level: 'normal' },
        1: { text: '1 · 隐约起疑', level: 'warn' },
        2: { text: '2 · 暗中试探', level: 'warn' },
        3: { text: '3 · 高度警惕', level: 'danger' },
        4: { text: '4 · 修罗场爆发', level: 'danger' }
    };

    const getHpHouseMeta = (faction) => {
        const key = String(faction || '').trim();
        return HP_HOUSES[key] || HP_HOUSES['其他'];
    };

    const NORMAL_FACTION_COLORS = {
        '顶层': '#ffd60a',
        '中层': '#c7c7cc',
        '边缘': '#5e5ce6',
        '游离': '#ff3b30',
        '无阵营': '#8e8e93',
        '教职工': '#0a84ff'
    };

    const getNormalFactionColor = (faction) => {
        const key = String(faction || '').trim();
        return NORMAL_FACTION_COLORS[key] || '#64748b';
    };

    const resolveAffinityColor = (affinityRaw) => {
        const n = parseNumeric(affinityRaw);
        if (n === null) return '#8e8e93';
        if (n <= -60) return '#ff3b30';
        if (n <= -20) return '#ff9500';
        if (n <= 19) return '#8e8e93';
        if (n <= 59) return '#5ac8fa';
        if (n <= 79) return '#5e5ce6';
        return '#ffd60a';
    };

    const splitCnEnName = (fullName) => {
        const raw = String(fullName || '').trim();
        const m = raw.match(/^([^（(]+)[（(]([^）)]+)[）)]$/);
        if (m) return { cn: m[1].trim(), en: m[2].trim() };
        return { cn: raw, en: '' };
    };

    // ========================================================================
    // <人物档案>（兼容旧版 <NPC档案>）与 <HP人物档案> 统一解析器
    // ========================================================================
    const DOSSIER_BLOCK_REGEX = /<(HP人物档案|人物档案|NPC档案)>([\s\S]*?)<\/\1>/g;

    const extractTag = (block, tagName) => {
        const re = new RegExp(`<${tagName}>([\\s\\S]*?)<\\/${tagName}>`);
        const m = block.match(re);
        return m ? String(m[1] || '').trim() : '';
    };

    const buildSnapshotSignature = (snap) => [
        snap.dossierType, snap.name, snap.initial, snap.faction, snap.factionColor,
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
            if (!text || (text.indexOf('<人物档案>') === -1 && text.indexOf('<HP人物档案>') === -1 && text.indexOf('<NPC档案>') === -1)) {
                return;
            }

            DOSSIER_BLOCK_REGEX.lastIndex = 0;
            let match;
            while ((match = DOSSIER_BLOCK_REGEX.exec(text)) !== null) {
                const tagKind = match[1];
                const body = match[2] || '';
                const name = extractTag(body, '名称');
                if (!name) continue;

                const isHp = tagKind === 'HP人物档案';
                const faction = extractTag(body, '阵营') || (isHp ? '其他' : '未分类');
                const hpMeta = isHp ? getHpHouseMeta(faction) : null;
                const affinity = extractTag(body, '好感');
                const rawFactionColor = extractTag(body, '阵色');
                const rawAffinityColor = extractTag(body, '好色');

                const snap = {
                    floorIndex: floorIdx,
                    dossierType: isHp ? 'hp' : 'normal',
                    name,
                    initial: extractTag(body, '首字') || name.charAt(0).toUpperCase(),
                    faction,
                    factionColor: rawFactionColor || (isHp ? hpMeta.color : getNormalFactionColor(faction)),
                    idLeft: extractTag(body, '档左'),
                    idRight: extractTag(body, '档右'),
                    intellect: extractTag(body, '智力'),
                    charm: extractTag(body, '魅力'),
                    strength: isHp ? (extractTag(body, '体能') || extractTag(body, '力量')) : (extractTag(body, '力量') || extractTag(body, '体能')),
                    reputation: extractTag(body, '名声'),
                    indulgence: extractTag(body, '放纵'),
                    depth: extractTag(body, '状态'),
                    affinity,
                    affinityColor: rawAffinityColor || resolveAffinityColor(affinity),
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
                    dossierType: snap.dossierType,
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
                            对话中出现 <code>&lt;人物档案&gt;</code> 或 <code>&lt;HP人物档案&gt;</code> 后，这里会自动按人物归档（HP 档案自带独立学院配色）。<br>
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
                const isHp = s.dossierType === 'hp';
                const hpMeta = isHp ? getHpHouseMeta(s.faction) : null;
                const isPinned = Boolean(pinnedMap[entry.name]);
                const fColor = sanitizeColor(s.factionColor, isHp ? hpMeta.color : '#64748b');
                const aColor = sanitizeColor(s.affinityColor, theme === 'blue' ? '#0055d4' : (theme === 'pink' ? '#d84315' : '#e11d48'));
                const suspLevel = classifySuspicion(s.suspicion, isHp);
                const suspCls = suspLevel === 'danger' ? 'danger' : (suspLevel === 'warn' ? 'warn' : '');
                const suspNum = parseNumeric(s.suspicion);
                const suspLabel = (suspNum !== null && suspNum >= 0 && suspNum <= 4)
                    ? (suspNum > 0 ? `猜忌 Lv.${Math.round(suspNum)}` : '')
                    : (s.suspicion ? `猜忌 ${s.suspicion}` : '');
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
                                        ${isHp ? `<img class="hp-list-crest" src="${hpMeta.icon}" alt="${escapeHtml(s.faction)}" />` : `<span class="nt-chip-dot" style="background:${fColor};"></span>`}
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
                                ${suspLabel ? `<span class="nt-susp-pill ${suspCls}">${escapeHtml(suspLabel)}</span>` : ''}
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

            const isHp = s.dossierType === 'hp';
            const hpMeta = isHp ? getHpHouseMeta(s.faction) : null;
            const containerCls = isHp
                ? `nt-container hp-mode hp-${hpMeta.key}`
                : `nt-container theme-${theme}`;

            const fColor = sanitizeColor(s.factionColor, isHp ? hpMeta.color : '#64748b');
            const fTextColor = getContrastTextColor(fColor);
            const aColor = sanitizeColor(s.affinityColor, resolveAffinityColor(s.affinity));
            const aTextColor = getContrastTextColor(aColor);
            const affPct = calcBiDirectionalPct(s.affinity);
            const suspLevel = classifySuspicion(s.suspicion, isHp);
            const suspCls = suspLevel === 'danger' ? 'danger' : (suspLevel === 'warn' ? 'warn' : '');
            const watermark = isHp ? '' : (theme === 'pink' ? '🌸' : (theme === 'blue' ? '🦈' : ''));

            const nameParts = isHp ? splitCnEnName(s.name) : { cn: s.name, en: '' };
            const isPresent = String(s.location || '').trim() === '在场';
            const suspNumRaw = parseNumeric(s.suspicion);
            const useHpSuspScale = suspNumRaw !== null && suspNumRaw >= 0 && suspNumRaw <= 4;
            const suspInt = useHpSuspScale ? clamp(Math.round(suspNumRaw), 0, 4) : 0;
            const hpSuspInfo = HP_SUSPICION_LABELS[suspInt] || HP_SUSPICION_LABELS[0];

            const memoMap = getNpcMemoMap();
            const curMemo = memoMap[entry.name] || { text: '', updatedAt: 0 };

            const relatedNpcs = [];
            if (s.network) {
                npcList.forEach((other) => {
                    if (other.name !== entry.name) {
                        const shortName = splitCnEnName(other.name).cn;
                        if ((other.name.length >= 2 && s.network.includes(other.name))
                            || (shortName.length >= 2 && s.network.includes(shortName))) {
                            relatedNpcs.push(other.name);
                        }
                    }
                });
            }

            const isFaculty = isHp && s.faction === '教职工';
            const stats = [
                { key: 'intellect', label: isHp ? '魔法素养' : '智力', raw: s.intellect, pct: calcZeroToHundredPct(s.intellect), centered: false, bgVar: 'var(--nt-stat-int)', bdVar: 'var(--nt-stat-int-bd)' },
                { key: 'charm', label: '魅力', raw: s.charm, pct: calcZeroToHundredPct(s.charm), centered: false, bgVar: 'var(--nt-stat-cha)', bdVar: 'var(--nt-stat-cha-bd)' },
                { key: 'strength', label: isHp ? '体能' : '力量', raw: s.strength, pct: calcZeroToHundredPct(s.strength), centered: false, bgVar: 'var(--nt-stat-str)', bdVar: 'var(--nt-stat-str-bd)' },
                { key: 'reputation', label: '名声', raw: s.reputation, pct: calcBiDirectionalPct(s.reputation), centered: true, bgVar: 'var(--nt-stat-rep)', bdVar: 'var(--nt-stat-rep-bd)' },
                { key: 'indulgence', label: isFaculty ? '越界度' : '放纵', raw: s.indulgence, pct: calcZeroToHundredPct(s.indulgence), centered: false, bgVar: 'var(--nt-stat-ind)', bdVar: 'var(--nt-stat-ind-bd)' }
            ];

            viewport.innerHTML = `
                <div class="${containerCls}">
                    <div class="nt-header">
                        <div class="nt-header-left">
                            <button type="button" class="nt-back-btn" id="nt-detail-back">
                                <i class="fas fa-chevron-left"></i><span>备忘录</span>
                            </button>
                        </div>
                        ${isHp ? `
                            <span class="hp-header-badge">
                                <img class="hp-header-crest" src="${hpMeta.icon}" alt="${escapeHtml(s.faction)}" />
                                <span>${escapeHtml(s.faction)}</span>
                            </span>
                        ` : ''}
                        <div class="nt-header-actions">
                            ${isHp ? '' : buildThemeSwatchesHtml(theme)}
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
                            ${isHp ? `<img class="hp-crest-emblem" src="${hpMeta.icon}" alt="${escapeHtml(s.faction)}" />` : (watermark ? `<div class="nt-card-watermark" aria-hidden="true">${watermark}</div>` : '')}
                            <div class="nt-hero">
                                ${buildNpcAvatarMarkup(s, { large: true, editable: true })}
                                <div class="nt-hero-info">
                                    <div class="nt-hero-name-line">
                                        <span class="nt-hero-name">${escapeHtml(nameParts.cn)}</span>
                                        ${!isHp ? `<span class="nt-hero-faction" style="background:${fColor};color:${fTextColor};">${escapeHtml(s.faction)}</span>` : ''}
                                    </div>
                                    ${nameParts.en ? `<div class="nt-hero-name-en">${escapeHtml(nameParts.en)}</div>` : ''}
                                    ${isHp ? `
                                        <div class="nt-hero-name-line" style="margin-top:5px;margin-bottom:0;">
                                            <span class="nt-hero-faction" style="background:${fColor};color:${fTextColor};">${escapeHtml(s.faction)}</span>
                                            ${s.location ? `<span class="hp-loc-pill"><span class="hp-loc-dot ${isPresent ? 'present' : ''}"></span>${escapeHtml(cleanInlineText(s.location, ' '))}</span>` : ''}
                                        </div>
                                    ` : '<div class="nt-avatar-hint">轻点头像可自定义人物照片</div>'}
                                </div>
                            </div>
                            ${(s.idLeft || s.idRight) ? `
                                <div class="nt-id-grid ${(!s.idLeft || !s.idRight) ? 'single' : ''}">
                                    ${s.idLeft ? `
                                        <div class="nt-id-col">
                                            <div class="nt-id-col-label">${isHp ? '基础档案' : '身份特征'}</div>
                                            <div class="nt-id-col-body">${formatMultilineHtml(s.idLeft)}</div>
                                        </div>
                                    ` : ''}
                                    ${s.idRight ? `
                                        <div class="nt-id-col">
                                            <div class="nt-id-col-label">${isHp ? '校内履历' : '社交阵营'}</div>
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
                                <span>${isHp ? '猜忌等级' : '⚠️ 猜忌值'}</span>
                                <span class="nt-susp-val">
                                    ${useHpSuspScale ? `
                                        <span class="hp-susp-pips" aria-label="猜忌 ${suspInt}/4">
                                            ${[1, 2, 3, 4].map((step) => `<span class="hp-susp-pip ${step <= suspInt ? (suspInt >= 3 ? 'on-danger' : 'on-warn') : ''}"></span>`).join('')}
                                        </span>
                                        <span>${escapeHtml(hpSuspInfo.text)}</span>
                                    ` : escapeHtml(s.suspicion || '无')}
                                    ${renderDeltaBadge(d.suspicion)}
                                </span>
                            </div>
                        </div>

                        <!-- 实时状态 3 格 -->
                        <div class="nt-card">
                            <div class="nt-card-title"><span>当前状态</span></div>
                            <div class="nt-status-grid">
                                <div class="nt-status-tile">
                                    <span class="nt-status-label">${isHp ? '情绪' : '🎭 情绪'}</span>
                                    <span class="nt-status-val">${formatMultilineHtml(s.mood) || '—'}</span>
                                </div>
                                <div class="nt-status-tile">
                                    <span class="nt-status-label">${isHp ? '穿着' : '👕 穿着'}</span>
                                    <span class="nt-status-val">${formatMultilineHtml(s.outfit) || '—'}</span>
                                </div>
                                <div class="nt-status-tile">
                                    <span class="nt-status-label">${isHp ? '位置' : '📍 位置'}</span>
                                    <span class="nt-status-val">${formatMultilineHtml(s.location) || '—'}</span>
                                </div>
                            </div>
                        </div>

                        <!-- 五维属性 -->
                        <div class="nt-card">
                            <div class="nt-card-title">
                                <span>${isHp ? '魔法与个人属性' : '五维属性'}</span>
                                ${isHp ? `<span style="font-size:10px;opacity:0.65;font-family:Georgia,serif;">${hpMeta.en}</span>` : ''}
                            </div>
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
                            <div class="nt-card-title"><span>${isHp ? '档案情报与交际网' : '情报与关系网'}</span></div>
                            <div class="nt-intel-block">
                                <div class="nt-intel-label">${isHp ? '外貌、性格与魔杖特质' : '📝 黑料与备注'}</div>
                                <div class="nt-intel-text">${formatMultilineHtml(s.intel) || '暂无记录'}</div>
                            </div>
                            <div class="nt-intel-block">
                                <div class="nt-intel-label">${isHp ? '交际记录' : '🕸️ 盘踞网'}</div>
                                <div class="nt-intel-text">${formatMultilineHtml(s.network) || '暂无记录'}</div>
                                ${relatedNpcs.length > 0 ? `
                                    <div class="nt-related-row">
                                        <span class="nt-related-label">关联档案：</span>
                                        ${relatedNpcs.map((rName) => `<button type="button" class="nt-related-chip" data-nt-jump-npc="${escapeHtml(rName)}">${escapeHtml(splitCnEnName(rName).cn)}</button>`).join('')}
                                    </div>
                                ` : ''}
                            </div>
                        </div>

                        <!-- 私人批注 -->
                        <div class="nt-card">
                            <div class="nt-card-title">
                                <span>${isHp ? '私人批注' : '✍️ 私人批注'}</span>
                                <span class="nt-memo-status" id="nt-memo-status">
                                    ${curMemo.updatedAt ? `已保存 · ${formatClockTime(curMemo.updatedAt)}` : '按对话自动保存'}
                                </span>
                            </div>
                            <textarea class="nt-memo-area" id="nt-npc-memo-input" placeholder="记下你对 ${escapeHtml(nameParts.cn)} 的观察、怀疑或攻略计划…">${escapeHtml(curMemo.text || '')}</textarea>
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
                    `五维：${isHp ? '魔法素养' : '智力'} ${s.intellect} / 魅力 ${s.charm} / ${isHp ? '体能' : '力量'} ${s.strength} / 名声 ${s.reputation} / ${isFaculty ? '越界度' : '放纵'} ${s.indulgence}`,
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
                    <div class="nt-header nt-header-home">
                        <div class="nt-header-left">
                            <span class="nt-home-title">备忘录</span>
                        </div>
                        <div class="nt-header-actions">
                            ${buildThemeSwatchesHtml(theme)}
                            <button type="button" class="nt-icon-btn" id="nt-sync-btn" title="重新扫描对话中的人物档案">
                                <i class="fas fa-rotate"></i>
                            </button>
                        </div>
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