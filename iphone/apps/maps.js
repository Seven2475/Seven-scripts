// ============================================================================
// iOS 全景智能终端系统 — 独立应用模块：地图 App
// 仓库路径：https://github.com/Seven2475/Seven-scripts/blob/main/iphone/apps/maps.js
// 说明：由主手机脚本动态加载，保留全部手绘日夜全景图、定位图钉、地点分类/搜索/收藏、奥尔德海滩与快捷前往填入功能
// ============================================================================

(function registerMapsPhoneApp(globalScope) {
    'use strict';

    const APP_ID = 'maps';
    const MAP_ASPECT = 4 / 3;

    const STYLE_TEXT = `
        /* ====================================================================
           地图 App (仿 Google Maps 移动端界面 + 手绘全景缩放画布 + 底部地点抽屉)
           ==================================================================== */
        .gm-container {
            --gm-blue: #1a73e8;
            --gm-blue-hover: #1557b0;
            --gm-blue-soft: rgba(26, 115, 232, 0.12);
            --gm-red: #ea4335;
            --gm-red-soft: rgba(234, 67, 53, 0.12);
            --gm-green: #1e8e3e;
            --gm-green-soft: rgba(30, 142, 62, 0.12);
            --gm-orange: #e37400;
            --gm-orange-soft: rgba(227, 116, 0, 0.13);
            --gm-amber: #d97706;
            --gm-amber-soft: rgba(251, 188, 4, 0.16);
            --gm-purple: #9334e6;
            --gm-purple-soft: rgba(147, 52, 230, 0.12);
            --gm-teal: #007b83;
            --gm-brown: #8d6e63;
            --gm-surface: #ffffff;
            --gm-surface-2: #f1f3f4;
            --gm-surface-glass: rgba(255, 255, 255, 0.9);
            --gm-text: #202124;
            --gm-sub: #5f6368;
            --gm-border: rgba(60, 64, 67, 0.14);
            --gm-shadow: 0 2px 10px rgba(0, 0, 0, 0.14);
            flex: 1;
            min-height: 0;
            display: flex;
            flex-direction: column;
            background: var(--gm-surface-2);
            color: var(--gm-text);
            position: relative;
            overflow: hidden;
        }
        .phone-shell.theme-dark .gm-container,
        .gm-container.is-dark-fallback {
            --gm-blue: #8ab4f8;
            --gm-blue-hover: #aecbfa;
            --gm-blue-soft: rgba(138, 180, 248, 0.16);
            --gm-red: #f28b82;
            --gm-red-soft: rgba(242, 139, 130, 0.16);
            --gm-green: #81c995;
            --gm-green-soft: rgba(129, 201, 149, 0.16);
            --gm-orange: #fdd663;
            --gm-orange-soft: rgba(253, 214, 99, 0.16);
            --gm-amber: #fcd34d;
            --gm-amber-soft: rgba(251, 188, 4, 0.18);
            --gm-purple: #d7aefb;
            --gm-purple-soft: rgba(215, 174, 251, 0.16);
            --gm-teal: #78d9ec;
            --gm-brown: #d7ccc8;
            --gm-surface: #202124;
            --gm-surface-2: #17181b;
            --gm-surface-glass: rgba(32, 33, 36, 0.9);
            --gm-text: #e8eaed;
            --gm-sub: #9aa0a6;
            --gm-border: rgba(255, 255, 255, 0.12);
            --gm-shadow: 0 4px 16px rgba(0, 0, 0, 0.45);
        }

        /* 顶部 Google Maps 悬浮搜索栏与分类胶囊 */
        .gm-top-overlay {
            padding: 6px 10px 6px;
            background: var(--gm-surface);
            border-bottom: 1px solid var(--gm-border);
            display: flex;
            flex-direction: column;
            gap: 6px;
            flex-shrink: 0;
            z-index: 25;
        }
        .gm-search-pill {
            display: flex;
            align-items: center;
            gap: 7px;
            height: 35px;
            padding: 0 8px 0 6px;
            border-radius: 999px;
            background: var(--gm-surface-2);
            border: 1px solid var(--gm-border);
            box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
            transition: border-color 0.2s ease, box-shadow 0.2s ease;
        }
        .gm-search-pill:focus-within {
            border-color: var(--gm-blue);
            box-shadow: 0 0 0 2px var(--gm-blue-soft);
        }
        .gm-icon-btn {
            width: 26px;
            height: 26px;
            border-radius: 50%;
            border: none;
            background: transparent;
            color: var(--gm-sub);
            font-size: 13px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
            transition: var(--transition-base);
        }
        .gm-icon-btn:hover {
            background: var(--gm-blue-soft);
            color: var(--gm-blue);
        }
        .gm-icon-btn:active {
            transform: scale(0.9);
        }
        .gm-search-input {
            flex: 1;
            min-width: 0;
            border: none;
            background: transparent;
            color: var(--gm-text);
            font-size: 12.5px;
            font-weight: 500;
            outline: none;
        }
        .gm-search-input::placeholder {
            color: var(--gm-sub);
        }
        .gm-pin-logo {
            width: 17px;
            height: 17px;
            flex-shrink: 0;
            display: block;
        }
        .gm-chips-row {
            display: flex;
            align-items: center;
            gap: 6px;
            overflow-x: auto;
            scrollbar-width: none;
            padding-bottom: 1px;
        }
        .gm-chips-row::-webkit-scrollbar {
            display: none;
        }
        .gm-chip {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            padding: 4px 9px;
            border-radius: 999px;
            border: 1px solid var(--gm-border);
            background: var(--gm-surface);
            color: var(--gm-text);
            font-size: 11.5px;
            font-weight: 600;
            white-space: nowrap;
            cursor: pointer;
            flex-shrink: 0;
            transition: var(--transition-base);
        }
        .gm-chip:hover {
            background: var(--gm-surface-2);
            border-color: var(--gm-blue);
        }
        .gm-chip:active {
            transform: scale(0.94);
        }
        .gm-chip.active {
            background: var(--gm-blue);
            border-color: var(--gm-blue);
            color: #ffffff;
            box-shadow: 0 2px 8px rgba(26, 115, 232, 0.28);
        }
        .phone-shell.theme-dark .gm-chip.active,
        .gm-container.is-dark-fallback .gm-chip.active {
            color: #111827;
        }
        .gm-chip.is-starred {
            border-color: rgba(251, 188, 4, 0.45);
            background: var(--gm-amber-soft);
            color: var(--gm-amber);
        }
        .gm-chip.is-starred:hover {
            border-color: #fbbc04;
        }
        .gm-chip.is-starred.active {
            background: #f59e0b;
            border-color: #f59e0b;
            color: #ffffff;
            box-shadow: 0 2px 8px rgba(245, 158, 11, 0.34);
        }
        .phone-shell.theme-dark .gm-chip.is-starred.active,
        .gm-container.is-dark-fallback .gm-chip.is-starred.active {
            color: #111827;
        }
        .gm-chip.is-secret {
            border-style: dashed;
            border-color: var(--gm-red);
            color: var(--gm-red);
            opacity: 0.78;
        }
        .gm-chip.is-secret.active {
            opacity: 1;
            border-style: solid;
            background: var(--gm-red);
            border-color: var(--gm-red);
            color: #ffffff;
        }

        /* 地图画布区域（默认按 4:3 原比例完整展示手绘鸟瞰图 + 缩放平移 + 定位图钉） */
        .gm-map-stage {
            position: relative;
            width: 100%;
            aspect-ratio: 4 / 3;
            height: auto;
            max-height: 60%;
            flex-shrink: 0;
            background: #cadbb7;
            overflow: hidden;
            touch-action: none;
            cursor: grab;
            transition: max-height 0.26s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease;
        }
        .phone-shell.theme-dark .gm-map-stage,
        .gm-container.is-dark-fallback .gm-map-stage {
            background: #17232c;
        }
        .gm-map-stage:active {
            cursor: grabbing;
        }
        .gm-container.sheet-collapsed .gm-map-stage {
            flex: 1;
            aspect-ratio: auto;
            height: auto;
            max-height: none;
            min-height: 240px;
        }
        .gm-container.sheet-full .gm-map-stage {
            aspect-ratio: auto;
            height: 0;
            min-height: 0;
            max-height: 0;
            opacity: 0;
            pointer-events: none;
        }
        .gm-map-canvas {
            position: absolute;
            top: 50%;
            left: 50%;
            width: 100%;
            aspect-ratio: 4 / 3;
            transform-origin: center center;
            background-image: var(--gm-bg-day);
            background-size: cover;
            background-position: center;
            background-repeat: no-repeat;
            user-select: none;
        }
        .phone-shell.theme-dark .gm-container .gm-map-canvas,
        .gm-container.is-dark-fallback .gm-map-canvas {
            background-image: var(--gm-bg-night);
        }
        .gm-ocean-tag {
            position: absolute;
            top: 2.5%;
            left: 25%;
            font-size: 9px;
            font-weight: 800;
            letter-spacing: 3px;
            color: rgba(255, 255, 255, 0.9);
            text-shadow: 0 1px 4px rgba(10, 35, 66, 0.65);
            pointer-events: none;
            z-index: 2;
        }

        /* 仿 Google Maps 地标定位标记（常显文字标签，针尖严格对齐坐标） */
        .gm-pin {
            position: absolute;
            transform: translate(-50%, -100%) scale(var(--gm-pin-scale, 1));
            transform-origin: 50% 100%;
            z-index: 5;
            display: inline-flex;
            flex-direction: column;
            align-items: center;
            cursor: pointer;
            transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease;
        }
        .gm-pin:hover {
            transform: translate(-50%, -100%) scale(calc(var(--gm-pin-scale, 1) * 1.16));
            z-index: 22;
        }
        .gm-pin.dimmed {
            opacity: 0.2;
            pointer-events: none;
        }
        .gm-pin.starred {
            z-index: 10;
        }
        .gm-pin.selected {
            transform: translate(-50%, -100%) scale(calc(var(--gm-pin-scale, 1) * 1.24));
            z-index: 28;
        }
        .gm-pin-dot {
            width: 12px;
            height: 12px;
            border-radius: 50% 50% 50% 0;
            transform: rotate(-45deg);
            background: var(--pin-color, #1a73e8);
            border: 1.5px solid #ffffff;
            box-shadow: 0 1.5px 4px rgba(0, 0, 0, 0.38);
            display: flex;
            align-items: center;
            justify-content: center;
            position: relative;
            flex-shrink: 0;
        }
        .gm-pin-dot::after {
            content: '';
            width: 4px;
            height: 4px;
            border-radius: 50%;
            background: #ffffff;
            transform: rotate(45deg);
        }
        .gm-pin.starred .gm-pin-dot {
            border-color: #fbbc04;
            box-shadow: 0 0 0 1px rgba(251, 188, 4, 0.45), 0 2px 5px rgba(0, 0, 0, 0.4);
        }
        .gm-pin.selected .gm-pin-dot {
            background: #ea4335;
            border-color: #ffffff;
            width: 16px;
            height: 16px;
            box-shadow: 0 3px 9px rgba(234, 67, 53, 0.55);
        }
        .gm-pin.selected .gm-pin-dot::after {
            width: 5px;
            height: 5px;
        }
        .gm-pin-label {
            position: absolute;
            top: calc(100% + 1px);
            left: 50%;
            transform: translateX(-50%);
            padding: 0.5px 3.5px;
            border-radius: 3.5px;
            background: rgba(255, 255, 255, 0.88);
            border: 0.5px solid rgba(15, 23, 42, 0.14);
            color: #111827;
            font-size: 7px;
            font-weight: 700;
            line-height: 1.25;
            white-space: nowrap;
            box-shadow: 0 1px 2.5px rgba(0, 0, 0, 0.22);
            pointer-events: auto;
            cursor: pointer;
        }
        .phone-shell.theme-dark .gm-pin-label,
        .gm-container.is-dark-fallback .gm-pin-label {
            background: rgba(15, 23, 34, 0.88);
            border-color: rgba(255, 255, 255, 0.18);
            color: #f3f4f6;
        }
        .gm-pin.starred .gm-pin-label {
            border-color: rgba(251, 188, 4, 0.72);
        }
        .gm-pin.starred .gm-pin-label::before {
            content: '★ ';
            color: #f59e0b;
        }
        .gm-pin.selected .gm-pin-label {
            background: #ea4335;
            border-color: rgba(255, 255, 255, 0.35);
            color: #ffffff;
        }
        .gm-pin.selected.starred .gm-pin-label::before {
            color: #fde68a;
        }

        /* 地图右侧悬浮控件（缩放 / 复位） */
        .gm-map-fab-col {
            position: absolute;
            top: 8px;
            right: 8px;
            z-index: 18;
            display: flex;
            flex-direction: column;
            gap: 6px;
        }
        .gm-fab-btn {
            width: 28px;
            height: 28px;
            border-radius: 50%;
            border: 1px solid var(--gm-border);
            background: var(--gm-surface-glass);
            backdrop-filter: blur(10px);
            -webkit-backdrop-filter: blur(10px);
            color: var(--gm-text);
            font-size: 11.5px;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            box-shadow: var(--gm-shadow);
            transition: var(--transition-base);
        }
        .gm-fab-btn:hover {
            color: var(--gm-blue);
            transform: scale(1.06);
        }
        .gm-fab-btn:active {
            transform: scale(0.92);
        }
        .gm-zoom-pill {
            display: flex;
            flex-direction: column;
            border-radius: 999px;
            background: var(--gm-surface-glass);
            backdrop-filter: blur(10px);
            -webkit-backdrop-filter: blur(10px);
            border: 1px solid var(--gm-border);
            box-shadow: var(--gm-shadow);
            overflow: hidden;
        }
        .gm-zoom-pill button {
            width: 28px;
            height: 25px;
            border: none;
            background: transparent;
            color: var(--gm-text);
            font-size: 12px;
            font-weight: 700;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            transition: background 0.16s ease;
        }
        .gm-zoom-pill button:first-child {
            border-bottom: 1px solid var(--gm-border);
        }
        .gm-zoom-pill button:hover {
            background: var(--gm-blue-soft);
            color: var(--gm-blue);
        }
        .gm-map-badge-bl {
            position: absolute;
            left: 7px;
            bottom: 6px;
            z-index: 16;
            padding: 2px 8px;
            border-radius: 999px;
            background: var(--gm-surface-glass);
            border: 1px solid var(--gm-border);
            font-size: 9.5px;
            font-weight: 700;
            color: var(--gm-text);
            box-shadow: 0 2px 6px rgba(0, 0, 0, 0.16);
            pointer-events: none;
            max-width: 74%;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        /* 仿 Google Maps 底部抽屉面板 (Bottom Sheet) */
        .gm-sheet {
            flex: 1;
            min-height: 0;
            display: flex;
            flex-direction: column;
            background: var(--gm-surface);
            border-top-left-radius: 16px;
            border-top-right-radius: 16px;
            border-top: 1px solid var(--gm-border);
            box-shadow: 0 -3px 14px rgba(0, 0, 0, 0.1);
            margin-top: 0;
            z-index: 20;
            overflow: hidden;
            transition: flex 0.25s ease;
        }
        .gm-container.sheet-collapsed .gm-sheet {
            flex: 0 0 auto;
            max-height: 54px;
        }
        .gm-sheet-handle-bar {
            padding: 7px 14px 6px;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 4px;
            cursor: pointer;
            border-bottom: 1px solid var(--gm-border);
            flex-shrink: 0;
            user-select: none;
        }
        .gm-sheet-pill {
            width: 34px;
            height: 4px;
            border-radius: 999px;
            background: var(--gm-border);
        }
        .gm-sheet-bar-row {
            width: 100%;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            font-size: 12px;
            font-weight: 700;
            color: var(--gm-text);
        }
        .gm-sheet-scroll {
            flex: 1;
            overflow-y: auto;
            overflow-x: hidden;
            padding: 6px 12px 14px;
            scrollbar-width: none;
        }
        .gm-sheet-scroll::-webkit-scrollbar {
            display: none;
        }

        /* 抽屉内的分类标题与地点卡片 */
        .gm-sec-head {
            font-size: 11px;
            font-weight: 800;
            color: var(--gm-sub);
            letter-spacing: 0.4px;
            padding: 8px 4px 5px;
            display: flex;
            align-items: center;
            justify-content: space-between;
        }
        .gm-sec-head.is-starred-sec {
            color: var(--gm-amber);
        }
        .gm-place-item {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 9px 10px;
            border-radius: 12px;
            border: 1px solid var(--gm-border);
            background: var(--gm-surface);
            margin-bottom: 7px;
            cursor: pointer;
            transition: var(--transition-base);
        }
        .gm-place-item.is-starred {
            border-color: rgba(251, 188, 4, 0.36);
            background: linear-gradient(135deg, var(--gm-amber-soft), transparent 55%);
        }
        .gm-place-item:hover {
            border-color: var(--gm-blue);
            background: var(--gm-blue-soft);
            transform: translateY(-1px);
        }
        .gm-place-item:active {
            transform: scale(0.98);
        }
        .gm-place-icon {
            width: 34px;
            height: 34px;
            border-radius: 10px;
            background: var(--gm-surface-2);
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 16px;
            flex-shrink: 0;
        }
        .gm-place-meta {
            flex: 1;
            min-width: 0;
        }
        .gm-place-name {
            font-size: 13px;
            font-weight: 700;
            color: var(--gm-text);
            display: flex;
            align-items: center;
            gap: 5px;
        }
        .gm-place-sub {
            font-size: 11px;
            color: var(--gm-sub);
            margin-top: 2px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .gm-quick-go-btn {
            padding: 5px 10px;
            border-radius: 999px;
            border: none;
            background: var(--gm-blue-soft);
            color: var(--gm-blue);
            font-size: 11px;
            font-weight: 700;
            cursor: pointer;
            flex-shrink: 0;
            display: inline-flex;
            align-items: center;
            gap: 4px;
            transition: var(--transition-base);
        }
        .gm-quick-go-btn:hover {
            background: var(--gm-blue);
            color: #ffffff;
        }
        .gm-quick-go-btn.is-adult {
            background: var(--gm-red-soft);
            color: var(--gm-red);
        }
        .gm-quick-go-btn.is-adult:hover {
            background: var(--gm-red);
            color: #ffffff;
        }

        /* 地点详情卡片 (Google Maps Place Detail Sheet) */
        .gm-detail-head {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 8px;
            margin-bottom: 8px;
        }
        .gm-detail-title {
            font-size: 16px;
            font-weight: 800;
            color: var(--gm-text);
            display: flex;
            align-items: center;
            gap: 6px;
            line-height: 1.3;
        }
        .gm-detail-sub {
            font-size: 11.5px;
            color: var(--gm-sub);
            margin-top: 2px;
        }
        .gm-detail-actions {
            display: flex;
            align-items: center;
            gap: 8px;
            margin: 10px 0;
        }
        .gm-primary-nav-btn {
            flex: 1;
            padding: 9px 14px;
            border-radius: 999px;
            border: none;
            background: var(--gm-blue);
            color: #ffffff;
            font-size: 12.5px;
            font-weight: 700;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            box-shadow: 0 3px 10px rgba(26, 115, 232, 0.3);
            transition: var(--transition-base);
        }
        .phone-shell.theme-dark .gm-primary-nav-btn,
        .gm-container.is-dark-fallback .gm-primary-nav-btn {
            color: #111827;
        }
        .gm-primary-nav-btn:hover {
            filter: brightness(1.06);
            transform: translateY(-1px);
        }
        .gm-primary-nav-btn:active {
            transform: scale(0.96);
        }
        .gm-primary-nav-btn.is-adult {
            background: var(--gm-red);
            color: #ffffff;
            box-shadow: 0 3px 10px rgba(234, 67, 53, 0.32);
        }
        .gm-secondary-pill-btn {
            padding: 8px 12px;
            border-radius: 999px;
            border: 1px solid var(--gm-border);
            background: var(--gm-surface-2);
            color: var(--gm-text);
            font-size: 12px;
            font-weight: 700;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            gap: 5px;
            transition: var(--transition-base);
        }
        .gm-secondary-pill-btn:hover {
            border-color: var(--gm-blue);
            color: var(--gm-blue);
        }
        .gm-secondary-pill-btn.starred {
            color: #fbbc04;
            border-color: rgba(251, 188, 4, 0.45);
            background: rgba(251, 188, 4, 0.12);
        }
        .gm-detail-desc {
            font-size: 12.5px;
            line-height: 1.62;
            color: var(--gm-text);
            padding: 10px 12px;
            border-radius: 12px;
            background: var(--gm-surface-2);
            border: 1px solid var(--gm-border);
            word-break: break-word;
            margin-bottom: 8px;
        }
        .gm-tags-wrap {
            display: flex;
            flex-wrap: wrap;
            gap: 5px;
            margin-bottom: 8px;
        }
        .gm-tag {
            padding: 2px 8px;
            border-radius: 999px;
            font-size: 10.5px;
            font-weight: 700;
            border: 1px solid transparent;
        }
        .gm-tag.safe { color: var(--gm-green); background: var(--gm-green-soft); border-color: rgba(30, 142, 62, 0.25); }
        .gm-tag.warn { color: var(--gm-orange); background: var(--gm-orange-soft); border-color: rgba(227, 116, 0, 0.28); }
        .gm-tag.danger { color: var(--gm-red); background: var(--gm-red-soft); border-color: rgba(234, 67, 53, 0.3); }
        .gm-tag.social { color: var(--gm-blue); background: var(--gm-blue-soft); border-color: rgba(26, 115, 232, 0.25); }
        .gm-tag.nsfw { color: var(--gm-purple); background: var(--gm-purple-soft); border-color: rgba(147, 52, 230, 0.28); }

        .gm-plays-box {
            margin-top: 8px;
            padding-top: 8px;
            border-top: 1px dashed var(--gm-border);
            display: flex;
            flex-direction: column;
            gap: 6px;
        }
        .gm-plays-grid {
            display: flex;
            flex-wrap: wrap;
            gap: 6px;
        }
        .gm-play-chip {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            padding: 5px 10px;
            border-radius: 8px;
            border: 1px solid var(--gm-purple);
            background: var(--gm-purple-soft);
            color: var(--gm-purple);
            font-size: 11.5px;
            font-weight: 700;
            cursor: pointer;
            transition: var(--transition-base);
        }
        .gm-play-chip:hover {
            background: var(--gm-purple);
            color: #ffffff;
            transform: translateY(-1px);
        }
        .gm-play-chip:active {
            transform: scale(0.94);
        }
        .gm-play-chip.night {
            border-color: var(--gm-orange);
            background: var(--gm-orange-soft);
            color: var(--gm-orange);
        }
        .gm-play-chip.night:hover {
            background: var(--gm-orange);
            color: #ffffff;
        }
        .gm-alder-alert {
            padding: 8px 10px;
            border-radius: 10px;
            background: var(--gm-red-soft);
            border: 1px dashed var(--gm-red);
            color: var(--gm-red);
            font-size: 11px;
            font-weight: 700;
            line-height: 1.5;
            margin-bottom: 8px;
        }
        .gm-footer-note {
            text-align: center;
            font-size: 10.5px;
            color: var(--gm-sub);
            padding: 10px 6px 4px;
            line-height: 1.55;
            font-style: italic;
        }
    `;

    const createMapsApp = (ctx) => {
        const {
            hostWin,
            hostDoc,
            shadow,
            rootContainer,
            localConfig,
            saveLocalConfig,
            uiState,
            notifyIsland,
            renderCurrentApp,
            renderActiveModals,
            closePhone,
            getHostTextarea,
            writeHostTextarea,
            escapeForST
        } = ctx;

        const triggerSlash = typeof ctx.triggerSlash === 'function'
            ? ctx.triggerSlash
            : (typeof globalScope.triggerSlash === 'function'
                ? globalScope.triggerSlash
                : (hostWin && typeof hostWin.triggerSlash === 'function' ? hostWin.triggerSlash : undefined));

        // 注入地图 App 专属样式到手机 Shadow DOM（自动去重并覆盖旧样式）
        const styleId = 'st-phone-app-style-maps';
        if (shadow) {
            let gmStyleEl = shadow.getElementById(styleId);
            if (!gmStyleEl) {
                gmStyleEl = hostDoc.createElement('style');
                gmStyleEl.id = styleId;
                shadow.appendChild(gmStyleEl);
            }
            gmStyleEl.textContent = STYLE_TEXT;
        }

        // =========================================================================
        // 地图 App (仿 Google Maps + WCMH 手绘全景导览与快捷前往)
        // =========================================================================
        const MAPS_CONFIG = {
            BG_DAY_URL: 'https://img.baibai.cv/f/p8p6iE/%E6%89%8B%E7%BB%98%E5%9C%B0%E5%9B%BE%E6%97%A5%E9%97%B4%E7%89%88.png',
            BG_NIGHT_URL: 'https://img.baibai.cv/f/YoO8Uy/%E6%89%8B%E7%BB%98%E5%9C%B0%E5%9B%BE%E5%A4%9C%E9%97%B4%E7%89%88.png',
            MOVE_TEMPLATE: '*我动身前往了 {loc}。*',
            PLAY_TEMPLATE: '*我动身前往了 {loc}，并参与了「{play}」。*',
            PLAY_NIGHT_TEMPLATE: '*夜幕降临。我前往了 {loc}，并参与了「{play}」。*'
        };

        // 预加载手绘地图日夜底图
        [MAPS_CONFIG.BG_DAY_URL, MAPS_CONFIG.BG_NIGHT_URL].forEach(url => {
            try { const im = new hostWin.Image(); im.src = url; } catch (e) {}
        });

        const MAPS_PIN_COLORS = {
            't-campus': '#1a73e8',
            't-sports': '#1e8e3e',
            't-admin': '#8d6e63',
            't-arts': '#9334e6',
            't-outdoor': '#e37400',
            't-fringe': '#d93025',
            't-off': '#007b83',
            't-res': '#3b71b8',
            't-danger': '#d93025',
            't-beach': '#0284c7',
            't-town': '#a16207'
        };

        const MAPS_PINS = [
            { id: 'o-beach', cat: 'offcampus', type: 't-beach', label: '盐溪海滩', x: 14.5, y: 19 },
            { id: 'o-dock', cat: 'offcampus', type: 't-off', label: '码头', x: 51, y: 21 },
            { id: 'o-lighthouse', cat: 'offcampus', type: 't-danger', label: '废弃灯塔', x: 71, y: 15.8 },
            { id: '__alder__', cat: 'alder', type: 't-danger', label: '🔞 奥尔德海滩', x: 87.5, y: 15.5, isAlderGate: true },
            { id: 'o-club', cat: 'offcampus', type: 't-off', label: '乡村俱乐部', x: 8.8, y: 31 },
            { id: 't-church-h', cat: 'town', type: 't-town', label: '高级教堂', x: 21.8, y: 31.2 },
            { id: 'o-lounge', cat: 'offcampus', type: 't-off', label: '深蓝酒廊', x: 32.2, y: 35.8 },
            { id: 'r-sea', cat: 'residential', type: 't-res', label: '海风丘', x: 22.8, y: 48.8 },
            { id: 'c-roof', cat: 'campus', type: 't-outdoor', label: '天台', x: 53.2, y: 39.2 },
            { id: 'c-hall', cat: 'campus', type: 't-campus', label: '主教学楼', x: 51.5, y: 46 },
            { id: 'c-admin-office', cat: 'campus', type: 't-admin', label: '行政楼', x: 64.8, y: 42.2 },
            { id: 'c-council', cat: 'campus', type: 't-admin', label: '学生会', x: 64.8, y: 48 },
            { id: 'c-audi-stage', cat: 'campus', type: 't-arts', label: '礼堂', x: 45.8, y: 55.8 },
            { id: 'c-quad', cat: 'campus', type: 't-outdoor', label: '中庭广场', x: 55, y: 55.5 },
            { id: 'c-cafe', cat: 'campus', type: 't-campus', label: '食堂', x: 64.8, y: 56 },
            { id: 'c-wc', cat: 'campus', type: 't-fringe', label: '废弃厕所', x: 53.8, y: 64.4 },
            { id: 'c-pool', cat: 'campus', type: 't-fringe', label: '废弃泳池', x: 64.8, y: 64.4 },
            { id: 'c-boiler', cat: 'campus', type: 't-fringe', label: '锅炉房', x: 59, y: 69.8 },
            { id: 'c-archery', cat: 'campus', type: 't-sports', label: '射箭场', x: 73.5, y: 26.2 },
            { id: 'c-field', cat: 'campus', type: 't-sports', label: '室外运动场', x: 80.2, y: 35.8 },
            { id: 'c-baseball', cat: 'campus', type: 't-sports', label: '棒球场', x: 74.5, y: 48.2 },
            { id: 'c-tennis', cat: 'campus', type: 't-sports', label: '网球场', x: 75, y: 59.2 },
            { id: 'c-gym', cat: 'campus', type: 't-sports', label: '体育馆', x: 85.5, y: 47.2 },
            { id: 'c-swim', cat: 'campus', type: 't-sports', label: '游泳中心', x: 86.2, y: 56.8 },
            { id: 'c-park', cat: 'campus', type: 't-outdoor', label: '停车场', x: 95.2, y: 50.5 },
            { id: 'r-lin', cat: 'residential', type: 't-res', label: '林登道', x: 11.5, y: 73 },
            { id: 'o-pub', cat: 'offcampus', type: 't-off', label: '爱尔兰酒吧', x: 22.2, y: 90.2 },
            { id: 't-diner', cat: 'town', type: 't-town', label: '复古餐厅', x: 27.2, y: 66.5 },
            { id: 'o-st', cat: 'offcampus', type: 't-off', label: '商业街', x: 26, y: 78 },
            { id: 'o-mall', cat: 'offcampus', type: 't-off', label: '购物中心', x: 40.5, y: 74 },
            { id: 't-lib', cat: 'town', type: 't-town', label: '图书馆', x: 33.2, y: 89.5 },
            { id: 't-church', cat: 'town', type: 't-town', label: '教堂', x: 42.5, y: 88.5 },
            { id: 't-market', cat: 'town', type: 't-town', label: '农贸市场', x: 50.9, y: 89.5 },
            { id: 'o-skate', cat: 'offcampus', type: 't-off', label: '冰场', x: 55.8, y: 80.5 },
            { id: 't-shelter', cat: 'town', type: 't-town', label: '救助站', x: 59.4, y: 90.5 },
            { id: 'r-palm', cat: 'residential', type: 't-res', label: '棕榈庭', x: 81, y: 74.2 },
            { id: 'o-motel', cat: 'offcampus', type: 't-danger', label: '汽车旅馆带', x: 81, y: 85.9 },
            { id: 'o-lot', cat: 'offcampus', type: 't-danger', label: '废弃停车场', x: 81, y: 93.8 }
        ];

        const MAPS_PLACES = [
            // === 校内：主教学楼 ===
            { id: 'c-hall', cat: 'campus', group: '📚 主教学楼', icon: '🚶', name: '教室走廊', sub: '两侧靠墙金属储物柜', desc: '课间聚集地，视线开阔。', tags: [['safe', '无死角监控'], ['social', '社交热区']], moveName: '教室走廊' },
            { id: 'c-class', cat: 'campus', group: '📚 主教学楼', icon: '🏫', name: '普通教室', sub: '阶梯座位·单人课桌', desc: '阶梯式座位或单人课桌组合，配有黑板与投影设备。课间门通常开着，备课时间偶有教师独处。', tags: [['safe', '正常区域']], moveName: '普通教室' },
            { id: 'c-lab', cat: 'campus', group: '📚 主教学楼', icon: '🧪', name: '科学实验室', sub: '二、三层西侧·物化生专用', desc: '分为物理、化学、生物专用教室，配备实验台、水槽、通风橱与器材柜。课余时间由对应学科教师上锁管理。', tags: [['safe', '课余上锁'], ['warn', '教师管辖']], moveName: '科学实验室' },
            { id: 'c-restroom', cat: 'campus', group: '📚 主教学楼', icon: '🚻', name: '卫生间', sub: '各层走廊拐角·高频使用', desc: '全校日常高频使用，内部无监控。女厕为课间补妆、交换八卦与争吵冲突高发地；男厕上课期间常有逃课学生聚集（尤其是橄榄球队核心成员）。', tags: [['warn', '内部无监控'], ['social', '八卦冲突']], moveName: '卫生间' },
            { id: 'c-lib', cat: 'campus', group: '📚 主教学楼', icon: '📖', name: '图书馆', sub: '一层东侧走廊尽头', desc: '分为借阅区、自习桌区与高耸书架区。书架深处光线较暗，历史文献区等边缘书架后方存在监控死角。', tags: [['warn', '边缘书架死角'], ['nsfw', '隐秘越界']], moveName: '图书馆' },
            { id: 'c-seminar', cat: 'campus', group: '📚 主教学楼', icon: '🗣️', name: '旧研讨室', sub: '图书馆边缘独立隔间', desc: '辩论队专属据点，关门后隔音出色，常用于队内闭门会议或私密谈判。', tags: [['safe', '隔音出色'], ['warn', '闭门谈判']], moveName: '旧研讨室' },

            // === 校内：体育设施区 ===
            { id: 'c-gym', cat: 'campus', group: '🏟️ 体育设施区', icon: '🏀', name: '室内体育馆', sub: '标准木地板球场·折叠看台', desc: '篮球队与女子排球队主要训练场地，常因场地排期发生摩擦。附带器材室，并连接男女更衣室与淋浴间。', tags: [['safe', '开阔'], ['social', '排期摩擦']], moveName: '室内体育馆' },
            { id: 'c-equip', cat: 'campus', group: '🏟️ 体育设施区', icon: '🏈', name: '器材室', sub: '体育馆附带', desc: '空间狭窄，堆满器材与软垫。门内锁外不开，充斥沉闷橡胶味。', tags: [['danger', '内部反锁'], ['nsfw', '闭嘴交易区']], moveName: '器材室' },
            { id: 'c-locker', cat: 'campus', group: '🏟️ 体育设施区', icon: '🚿', name: '更衣室与淋浴间', sub: '连接体育馆', desc: '水雾弥漫，无监控覆盖，霸凌与秘密交易等事件频发。', tags: [['danger', '无监控'], ['nsfw', '高危事件']], moveName: '更衣室与淋浴间' },
            { id: 'c-swim', cat: 'campus', group: '🏟️ 体育设施区', icon: '🏊‍♂️', name: '室内游泳中心', sub: '紧邻体育馆·八泳道恒温池', desc: '独立玻璃幕墙建筑，游泳队专属领地。附设无监控更衣室与独立泳装试穿隔间；看台下方器材存放区及独立淋浴间存在监控死角。', tags: [['warn', '试穿隔间无监控'], ['nsfw', '看台下死角']], moveName: '室内游泳中心' },
            { id: 'c-field', cat: 'campus', group: '🏟️ 体育设施区', icon: '⚽', name: '室外运动场', sub: '田径跑道·橄榄球草坪·看台', desc: '环形田径跑道与橄榄球草坪（啦啦队常在边缘排练）。大型露天金属看台下方结构交错、光线昏暗，常有学生在此藏匿物品或逃课。', tags: [['safe', '开阔区域'], ['warn', '看台下方藏匿']], moveName: '室外运动场' },
            { id: 'c-archery', cat: 'campus', group: '🏟️ 体育设施区', icon: '🏹', name: '室外射箭场', sub: '运动场北侧外缘·近旧校舍', desc: '由老校友出资建成，设有防护网与简易箭靶区，弓箭社专属训练场地。位置偏僻、人迹罕至，非社团训练时间几乎无人经过。', tags: [['safe', '弓箭社领地'], ['warn', '偏僻少人']], moveName: '室外射箭场' },
            { id: 'c-baseball', cat: 'campus', group: '🏟️ 体育设施区', icon: '⚾', name: '棒球场', sub: '运动场西侧·含击球笼', desc: '红土内野、草坪外野与铁丝网击球笼，棒球队专属领地。两侧半下沉式球员休息区(Dugout)视线低于地平面，外部难以观察内部情况。', tags: [['safe', '专属领地'], ['warn', '半下沉死角']], moveName: '棒球场' },
            { id: 'c-tennis', cat: 'campus', group: '🏟️ 体育设施区', icon: '🎾', name: '网球中心', sub: '六块标准硬地·绿色防风网', desc: '网球队活动区，场边设有带遮阳棚的长椅与单独储物柜。视野开阔，但高耸的绿色防风网能有效阻挡校道视线。', tags: [['safe', '视野开阔'], ['warn', '防风网遮挡']], moveName: '网球中心' },

            // === 校内：生活与行政区 ===
            { id: 'c-cafe', cat: 'campus', group: '🏛️ 生活与行政区', icon: '🍽️', name: '食堂', sub: '独立建筑·容纳约600人', desc: '中心长桌(顶层)→靠窗(中层)→角落(边缘)，阶级分化清晰可见。监控覆盖全面，但噪音很大，适合掩盖私密对话。', tags: [['safe', '全面监控'], ['social', '阶级领地']], moveName: '食堂' },
            { id: 'c-clinic', cat: 'campus', group: '🏛️ 生活与行政区', icon: '🏥', name: '医务室', sub: '行政区一楼靠后门', desc: '磨砂玻璃木门，内有隔帘且可从内部反锁。等候区有监控，诊疗区无监控；后门通向行政楼外侧草坪，可绕过主走廊离开。', tags: [['warn', '内部无监控'], ['nsfw', '隔帘后私密']], moveName: '医务室' },
            { id: 'c-psy', cat: 'campus', group: '🏛️ 生活与行政区', icon: '🛋️', name: '心理咨询室', sub: '医务室左侧小房·仅一三五开放', desc: '门挂Counseling小牌，内设软椅与白噪音发生器。门可反锁、无监控，正常说话传不出去，但哭喊声能被诊疗区听到。', tags: [['warn', '无监控'], ['nsfw', '越界信任']], moveName: '心理咨询室' },
            { id: 'c-council', cat: 'campus', group: '🏛️ 生活与行政区', icon: '📋', name: '学生会办公室', sub: '主教学楼二层·紧邻行政区连廊', desc: '有独立门禁，配打印机与小型会议桌，顶层精英行政据点，社团预算审批与权力交易处。', tags: [['safe', '门禁管控'], ['social', '权力中心']], moveName: '学生会办公室' },
            { id: 'c-admin-office', cat: 'campus', group: '🏛️ 生活与行政区', icon: '☕', name: '教职工休息室', sub: '行政区一楼', desc: '内设沙发、咖啡机与茶水台，午休或课间偶有教职工独处。室内无监控，但随时可能有人推门进入；18:00后基本清空。', tags: [['warn', '室内无监控'], ['nsfw', '随时有人推门']], moveName: '教职工休息室' },
            { id: 'c-guard', cat: 'campus', group: '🏛️ 生活与行政区', icon: '🔑', name: '门卫值班室', sub: '行政区一楼', desc: '监控调取处，掌握全校钥匙。', tags: [['safe', '正常区域']], moveName: '门卫值班室' },
            { id: 'c-principal', cat: 'campus', group: '🏛️ 生活与行政区', icon: '👔', name: '校长室', sub: '行政区二楼', desc: '压丑闻、见权贵的终极决策地。', tags: [['safe', '高层领地'], ['warn', '室内无监控']], moveName: '校长室' },
            { id: 'c-vp', cat: 'campus', group: '🏛️ 生活与行政区', icon: '🗂️', name: '副校长办公室', sub: '行政区二楼', desc: '实际掌控校园日常运转，享受权力和奉承。', tags: [['safe', '高层领地'], ['warn', '室内无监控']], moveName: '副校长办公室' },
            { id: 'c-dean', cat: 'campus', group: '🏛️ 生活与行政区', icon: '⚖️', name: '教导主任办公室', sub: '行政区二楼', desc: '纪律处分、警告谈话地点。', tags: [['safe', '高压区域']], moveName: '教导主任办公室' },
            { id: 'c-counselor', cat: 'campus', group: '🏛️ 生活与行政区', icon: '🎓', name: '升学顾问办公室', sub: '行政区二楼', desc: '掌握推荐信撰写权。', tags: [['warn', '室内无监控']], moveName: '升学顾问办公室' },
            { id: 'c-sro', cat: 'campus', group: '🏛️ 生活与行政区', icon: '🚓', name: 'SRO驻点办公室', sub: '行政区二楼', desc: '驻校警察办公室，执法与违禁品没收处。', tags: [['safe', '警力驻扎']], moveName: 'SRO驻点办公室' },
            { id: 'c-archive', cat: 'campus', group: '🏛️ 生活与行政区', icon: '📦', name: '没收品仓库', sub: '行政区二楼走廊尽头', desc: '原为旧杂物储藏室，被教导主任征用并更换新锁。存放所有被没收的违禁品，仅教导主任和纪律协调员持有钥匙。', tags: [['danger', '专属门禁'], ['warn', '违禁品集中地'], ['nsfw', '密闭独处']], moveName: '没收品仓库' },
            { id: 'c-old-archive', cat: 'campus', group: '🏛️ 生活与行政区', icon: '🗄️', name: '旧档案室', sub: '行政区地下一层', desc: '空间狭窄闷热、通风差、无监控，堆满历年纸质档案与废弃文件箱，常用于罚学生留堂整理或教职工私下调档。', tags: [['danger', '地下无监控'], ['nsfw', '留堂密闭']], moveName: '旧档案室' },

            // === 校内：文艺与专用教室区 ===
            { id: 'c-audi-stage', cat: 'campus', group: '🎨 文艺与专用教室区', icon: '🎭', name: '大礼堂舞台与观众区', sub: '独立建筑·阶梯座椅', desc: '戏剧社排练、舞会与动员大会场地。', tags: [['safe', '活动场地']], moveName: '大礼堂舞台' },
            { id: 'c-audi-back', cat: 'campus', group: '🎨 文艺与专用教室区', icon: '🪞', name: '大礼堂后台', sub: '化妆间·储物间', desc: '光线昏暗，非演出无人管。戏剧社自由进出换装。', tags: [['danger', '无人管理'], ['nsfw', '戏服换装区']], moveName: '大礼堂后台' },
            { id: 'c-art', cat: 'campus', group: '🎨 文艺与专用教室区', icon: '🎨', name: '美术教室', sub: '一层西侧走廊尽头', desc: '带厚窗帘，位置偏僻。美术社和边缘群体放学后常驻。', tags: [['social', '边缘据点'], ['nsfw', '画室隐秘']], moveName: '美术教室' },
            { id: 'c-music', cat: 'campus', group: '🎨 文艺与专用教室区', icon: '🎹', name: '音乐教室', sub: '一层文艺走廊中段', desc: '墙壁覆有隔音海绵，门带双层玻璃。包含乐器储藏室，空间局促且隔音出色。', tags: [['safe', '乐队排练'], ['nsfw', '储藏室隔音']], moveName: '音乐教室' },
            { id: 'c-media', cat: 'campus', group: '🎨 文艺与专用教室区', icon: '📰', name: '校园媒体与年鉴编辑室', sub: '主教学楼三层', desc: '与摄影社共享部分资料与人手，室内摆放排版电脑、样刊架、采访录音设备与投稿箱。年鉴主编及校园媒体整理全校影像的据点。', tags: [['safe', '社团据点'], ['social', '影像情报']], moveName: '校园媒体与年鉴编辑室' },
            { id: 'c-darkroom', cat: 'campus', group: '🎨 文艺与专用教室区', icon: '📸', name: '摄影暗房', sub: '旧校舍地下一层·无窗隔间', desc: '摄影社洗底片专属区域，钥匙由社内保管。工作时只亮红灯，弥漫显影液气味；门须从内部反锁防漏光，无监控，高度隐蔽的合法独处空间。', tags: [['danger', '内部反锁'], ['nsfw', '无监控隐蔽']], moveName: '摄影暗房' },
            { id: 'c-radio', cat: 'campus', group: '🎨 文艺与专用教室区', icon: '📻', name: '广播室 (STS)', sub: '主教学楼二楼东侧走廊尽头', desc: '门常年上锁，隔音处理粗糙。午休匿名点歌是表白、公开羞辱与传暗号的核心渠道；放学后走廊清空，反锁即成私密空间。', tags: [['warn', '内部反锁'], ['nsfw', '放学后私密']], moveName: '广播室' },
            { id: 'c-pc', cat: 'campus', group: '🎨 文艺与专用教室区', icon: '💻', name: '计算机机房', sub: '主教学楼三层·极客领地', desc: '配备三排高配台式机与大型打印机。上课时间由教师刷卡开门，非上课时间极客可全天候自由进出；教职工也可借处理课件或打印刷卡进入。', tags: [['safe', '极客据点'], ['warn', '刷卡进出']], moveName: '计算机机房' },

            // === 校内：校园户外区 ===
            { id: 'c-quad', cat: 'campus', group: '🌳 校园户外区', icon: '🌿', name: '中庭广场与中央草坪 (The Quad)', sub: '教学楼·食堂·体育区中心地带', desc: '连接全校主要人流通道，分布大片草坪、露天长桌椅、食堂外侧零食窗口(Snack Bar)与成排自动贩卖机。短课间与午休的核心社交及用餐分流区，也是社团招新、公开告白与舞会吹风的常见地点。', tags: [['safe', '视线开阔'], ['social', '核心社交区']], moveName: '中庭广场与中央草坪' },
            { id: 'c-roof', cat: 'campus', group: '🌳 校园户外区', icon: '☁️', name: '天台', sub: '主教学楼顶层', desc: '独行侠独处与混混午休抽烟据点。无监控，铁门常年虚掩，被风吹关后有概率自动锁死。', tags: [['danger', '无监控'], ['nsfw', '意外反锁']], moveName: '天台' },
            { id: 'c-park', cat: 'campus', group: '🌳 校园户外区', icon: '🅿️', name: '露天停车场', sub: '校园东侧·紧邻体育区', desc: '师生混停，入口单监控、内部无覆盖，放学后混混聚集。体育馆后墙与停车场之间有一条无监控窄巷。', tags: [['warn', '内部盲区']], moveName: '露天停车场' },
            { id: 'c-boiler', cat: 'campus', group: '🌳 校园户外区', icon: '⚠️', name: '旧锅炉房后巷', sub: '旧校舍背面·紧邻校园围栏', desc: '锅炉房早已停用上锁，但围栏有缺口可绕入后巷。狭窄无光无监控，违禁品交易与边缘群体聚集地。', tags: [['danger', '无光无监控']], moveName: '旧锅炉房后巷' },

            // === 校内：校园边缘区 ===
            {
                id: 'c-wc', cat: 'campus', group: '🚫 校园边缘区', icon: '🚽', name: '废弃厕所', sub: '旧校舍一楼走廊尽头',
                desc: '暂停使用，光线昏暗无监控。男女厕所共用一面隔墙，最后一个隔间靠墙处、腰部高度的隔墙被凿出一个拳头大小的洞，两侧互通，洞口使用痕迹明显。霸凌、私下交易或隐秘亲密行为发生地。',
                tags: [['danger', '监控死角'], ['nsfw', '越界高发']], moveName: '废弃厕所',
                plays: [{ label: '🕳️ 最后一个隔间', moveTarget: '废弃厕所，并走进最后一个隔间', tip: '男女共用隔墙，靠墙处腰部高度被凿出一个洞，使用痕迹明显' }]
            },
            { id: 'c-pool', cat: 'campus', group: '🚫 校园边缘区', icon: '🏚️', name: '废弃室内泳池', sub: '旧校舍', desc: '干涸，底部积有死水和落叶，回音严重，弥漫漂白粉霉味。少有人踏足的高危越界事件发生地。', tags: [['danger', '完全废弃'], ['nsfw', '高危越界']], moveName: '废弃室内泳池' },

            // === 校外：商业与休闲 ===
            { id: 'o-st', cat: 'offcampus', group: '🛍️ 商业与休闲', icon: '🛍️', name: '商业街', sub: '步行10min·快餐/咖啡/唱片', desc: '放学后闲逛默认路线。分布有快餐厅、咖啡馆、便利店、手机维修店等。', tags: [['safe', '公共区域'], ['social', '放学聚集']], moveName: '商业街' },
            { id: 'o-mall', cat: 'offcampus', group: '🛍️ 商业与休闲', icon: '🏬', name: '波因特购物中心', sub: '车程15min', desc: '服装店、美食广场、电影院。阵营壁垒比校内松散。试衣间、电影院后排、停车场为半隐蔽空间。', tags: [['social', '周末聚会'], ['nsfw', '试衣间半隐蔽']], moveName: '波因特购物中心' },
            { id: 'o-briny', cat: 'offcampus', group: '🛍️ 商业与休闲', icon: '🍔', name: "Briny's汉堡店", sub: '商业街·打工地点', desc: '连锁快餐厅，时薪接近最低工资。后厨和后巷无顾客监控，校内阶级在围裙后面不成立。', tags: [['warn', '后巷无监控'], ['social', '打工偶遇']], moveName: "Briny's汉堡店" },
            { id: 'o-super', cat: 'offcampus', group: '🛍️ 商业与休闲', icon: '🛒', name: '海景超市', sub: '商业街尽头', desc: '收银台和仓库搬货为常见兼职岗位。仓库区域封闭，仅员工进出。', tags: [['safe', '收银台'], ['warn', '封闭仓库']], moveName: '海景超市' },
            { id: 'o-cafe', cat: 'offcampus', group: '🛍️ 商业与休闲', icon: '☕', name: '咖啡馆', sub: '商业街', desc: '放学后常见的社交场所，角落卡座适合私密交谈。', tags: [['safe', '公共区域'], ['social', '约见碰面']], moveName: '咖啡馆' },

            // === 校外：运动与户外 ===
            { id: 'o-beach', cat: 'offcampus', group: '🏖️ 运动与户外', icon: '🏖️', name: '盐溪海滩', sub: '车程20min', desc: '篝火派对、春假聚会固定地点。夜间无照明，岩石区和防波堤后方隐蔽。手机和篝火是唯一光源。', tags: [['social', '派对热区'], ['danger', '夜间岩石区']], moveName: '盐溪海滩' },
            { id: 'o-skate', cat: 'offcampus', group: '🏖️ 运动与户外', icon: '⛸️', name: '圣安地列斯社区滑冰场', sub: '常年湿冷·Ilya领地', desc: '冬季赛季的“法外之地”，由冰球队长Ilya主导掌控。看台死角、后巷为监控盲区。', tags: [['warn', '无校方监管'], ['danger', '盲区隐秘']], moveName: '圣安地列斯社区滑冰场' },
            { id: 'o-club', cat: 'offcampus', group: '🏖️ 运动与户外', icon: '⛳', name: '私人乡村俱乐部', sub: '会员制·老钱领地', desc: '18洞高尔夫、室内外网球场、无边泳池与高级餐厅。安保严格，非会员禁入。VIP包厢与高级更衣室隐秘性高。', tags: [['safe', '安保严格'], ['nsfw', 'VIP私密区']], moveName: '私人乡村俱乐部' },

            // === 校外：边缘与海岸 ===
            { id: 'o-dock', cat: 'offcampus', group: '🌊 边缘与海岸', icon: '⚓', name: '码头', sub: '普通区·私人游艇区', desc: '普通区停靠渔船与小型客船，人员混杂。私人游艇区设有金属闸门和安保人员，木质栈道定期维护。', tags: [['safe', '普通区公开'], ['warn', '游艇区受限']], moveName: '码头' },
            { id: 'o-lighthouse', cat: 'offcampus', group: '🌊 边缘与海岸', icon: '🏚️', name: '废弃灯塔', sub: '海岸线边缘礁石上', desc: '白色外墙涂料大面积剥落，内部螺旋楼梯生锈。远离常规生活区，无监控无照明。学生的秘密聚会地点及违禁品交易死角。', tags: [['danger', '无监控无照明'], ['nsfw', '秘密聚会']], moveName: '废弃灯塔' },
            { id: 'o-lot', cat: 'offcampus', group: '🌊 边缘与海岸', icon: '💀', name: '废弃停车场', sub: '校园南侧旧商业区', desc: '原属倒闭超市。水泥地面开裂，杂草丛生。混混和校外青年夜间聚集地。无监控、无照明、无巡逻。', tags: [['danger', '高危区域']], moveName: '废弃停车场' },

            // === 校外：成年人与隐秘社交 ===
            { id: 'o-pub', cat: 'offcampus', group: '🍸 成年人与隐秘社交', icon: '🍺', name: "O'Reilly爱尔兰酒吧", sub: '教职工安全区', desc: '离学校几公里外，学区外的成年人安全区。昏暗嘈杂，周五晚教职工常驻，卡座隐蔽。', tags: [['social', '职场八卦'], ['nsfw', '办公室恋情']], moveName: "O'Reilly爱尔兰酒吧", adult: true },
            { id: 'o-lounge', cat: 'offcampus', group: '🍸 成年人与隐秘社交', icon: '🥂', name: '深蓝酒廊', sub: '海风丘边缘高档场所', desc: '消费门槛高，私密性强。管理层、校董、富裕家长及政客的社交场所。利益交换、大额赞助谈判与权力交易。', tags: [['warn', '利益交换']], moveName: '深蓝酒廊', adult: true },
            { id: 'o-motel', cat: 'offcampus', group: '🍸 成年人与隐秘社交', icon: '🏨', name: '汽车旅馆带', sub: '商业街延伸方向', desc: '不查身份证，现金入住。春假出行或需要私密空间时的备选地点。', tags: [['danger', '治安较差'], ['nsfw', '盲盒邀约']], moveName: '汽车旅馆带' },

            // === 小镇：商业与餐饮 ===
            { id: 't-diner', cat: 'town', group: '🍟 小镇商业与餐饮', icon: '🍟', name: '复古餐厅', sub: '50年代风格·投币点唱机', desc: '红白相间皮质卡座，角落摆放投币点唱机。提供汉堡、薯条和奶昔。店面不大但总是很热闹。学生放学后或周末的常见聚会点。', tags: [['safe', '公共区域'], ['social', '放学聚会']], moveName: '复古餐厅' },
            { id: 't-laundry', cat: 'town', group: '🍟 小镇商业与餐饮', icon: '🧺', name: '自助洗衣店', sub: '24小时营业', desc: '投币式洗衣机和烘干机靠墙排列，中间摆放连排座椅。提供旧杂志和自动贩卖机。夜间无店员值守，属于半隐蔽公共空间。', tags: [['warn', '夜间无人值守'], ['nsfw', '深夜半隐蔽']], moveName: '自助洗衣店' },
            { id: 't-bookstore', cat: 'town', group: '🍟 小镇商业与餐饮', icon: '📕', name: '二手书店', sub: '门面狭窄·常驻橘猫', desc: '木质书架从地面延伸至天花板，通道狭窄。充斥旧纸张气味。常驻一只橘猫趴在收银台。书架深处形成视觉死角。', tags: [['safe', '安静角落'], ['warn', '书架深处死角']], moveName: '二手书店' },
            { id: 't-record', cat: 'town', group: '🍟 小镇商业与餐饮', icon: '🎵', name: '唱片行', sub: '黑胶·CD·试听台', desc: '玻璃橱窗展示最新发行专辑。靠墙设有带耳机的试听机。墙面贴满乐队海报。音乐社成员及亚文化群体的常驻地。', tags: [['safe', '公共区域'], ['social', '亚文化据点']], moveName: '唱片行' },

            // === 小镇：公共与社区设施 ===
            { id: 't-lib', cat: 'town', group: '🏛️ 公共与社区设施', icon: '📚', name: '镇立公共图书馆', sub: '红砖双层建筑', desc: '一楼设借阅区和报刊阅览室，二楼设自习区和电脑检索区。保持安静环境。书架间和二楼角落适合隐秘交谈。', tags: [['safe', '公共设施'], ['warn', '角落私密']], moveName: '镇立公共图书馆' },
            { id: 't-shelter', cat: 'town', group: '🏛️ 公共与社区设施', icon: '🐾', name: '动物救助站', sub: '镇子边缘·铁丝网围栏', desc: '分为室内猫舍和室外狗舍。气味混杂消毒水和动物毛发。提供学生志愿者岗位，适合积累履历或刷取好感。', tags: [['safe', '志愿服务'], ['social', '好感加分']], moveName: '动物救助站' },
            { id: 't-market', cat: 'town', group: '🏛️ 公共与社区设施', icon: '🥕', name: '露天农贸市场', sub: '仅周末上午·社区广场', desc: '新鲜蔬果、手工艺品、鲜花等摊位。有街头艺人表演。视野开阔，容易发生熟人偶遇。', tags: [['safe', '开放空间'], ['social', '偶遇热区']], moveName: '露天农贸市场' },
            { id: 't-church', cat: 'town', group: '🏛️ 公共与社区设施', icon: '⛪', name: '镇中心传统教堂', sub: '传统尖顶·彩绘玻璃', desc: '内部摆放长条木椅，有彩绘玻璃窗。面向所有人开放，举办常规礼拜。', tags: [['safe', '公共开放']], moveName: '镇中心传统教堂' },
            { id: 't-church-h', cat: 'town', group: '🏛️ 公共与社区设施', icon: '💒', name: '海风丘高级教堂', sub: '悬崖边·现代简约设计', desc: '三面全透明落地玻璃面朝大海。不定期对外开放，主要用于高端婚礼和私人仪式。', tags: [['warn', '受限开放'], ['social', '高端仪式']], moveName: '海风丘高级教堂' },

            // === 住宅区 ===
            { id: 'r-sea', cat: 'residential', group: '🏠 住宅区', icon: '🏡', name: '海风丘', sub: '顶层精英与富裕家庭', desc: '独栋别墅、后院私人泳池、隔音车库与地下室。街道宽阔，棕榈树和三角梅。夜间路灯覆盖但行人稀少，翻窗不易发现。宵禁：周五六23:00/周日21:00，易偷溜。', tags: [['safe', '高端住宅'], ['nsfw', '隐秘派对']], moveName: '海风丘' },
            { id: 'r-lin', cat: 'residential', group: '🏠 住宅区', icon: '🏘️', name: '林登道', sub: '中产与教职工家庭', desc: '联排别墅，邻居间距近隔音差。有社区公园和公共篮球场。后巷放置垃圾桶和回收箱，无监控。宵禁：周五六00:00/周日22:00。', tags: [['safe', '普通住宅'], ['warn', '易被目击']], moveName: '林登道' },
            { id: 'r-palm', cat: 'residential', group: '🏠 住宅区', icon: '🏢', name: '棕榈庭公寓区', sub: '低收入与蓝领家庭', desc: '3-5层公寓楼，外墙有涂鸦和褪色油漆。公共洗衣房24h开放、昏暗地下车库监控不全、楼顶天台门锁损坏、外侧金属消防梯可绕过正门。无宵禁，但治安差。', tags: [['warn', '治安较差'], ['danger', '夜间高危']], moveName: '棕榈庭公寓区' },

            // === 奥尔德海滩（隐藏海岸线） ===
            {
                id: 'a-entrance', cat: 'alder', group: '🚶 入口区', icon: '🪵', name: '木栈道与更衣长凳', sub: '海滩唯一入口',
                desc: '踏上栈道即进入规则区域。长凳供换装，路人可能直接帮你“脱掉多余的衣物”。有人脱光充当人体躺椅，路过即可跨坐。',
                tags: [['danger', '无监控'], ['nsfw', '扒衣高发']], moveName: '奥尔德海滩·入口区',
                plays: [{ label: '🪑 人体躺椅', playName: '人体躺椅', tip: '脱光充当人体躺椅，任意路过的NPC都可跨坐上来让对方口交或直接性爱' }]
            },
            {
                id: 'a-sunbath', cat: 'alder', group: '🏖️ 主沙滩区', icon: '☀️', name: '日光浴与沙滩区', sub: '沙滩巾·折叠椅·遮阳伞',
                desc: '裸晒是默认状态。独自躺下可能被路人“偷袭”。折叠椅遮阳伞只挡住上半身，下半身暴露。入夜后燃起篝火，围火跳舞时可随意亲吻。',
                tags: [['nsfw', '日光浴偷袭'], ['nsfw', '折叠椅半遮半露']], moveName: '奥尔德海滩·主沙滩',
                plays: [
                    { label: '☀️ 日光浴', playName: '日光浴', tip: '躺下裸晒，可能被路人偷袭或邀人同晒' },
                    { label: '🏖️ 折叠椅', playName: '折叠椅', tip: '双腿搁在折叠椅扶手上，遮阳伞只挡上半身，下半身暴露在外供路人围观抽插' },
                    { label: '🧴 防晒霜互涂', playName: '防晒霜互涂', tip: '让人帮你涂防晒霜，手指会去到不该去的地方' },
                    { label: '🍹 身体美食', playName: '身体美食', tip: '平躺，身上洒满盐粒和饮料，挑战者用嘴吮吸干净' },
                    { label: '🔥 篝火晚会', playName: '篝火晚会', night: true, tip: '围火跳舞，随意亲吻，可能误亲到不想亲的人' }
                ]
            },
            {
                id: 'a-rocks', cat: 'alder', group: '🪨 岩石区', icon: '🪨', name: '岩石群', sub: '天然遮挡·调情热区',
                desc: '背靠岩石调情或被按在岩石上。旁边常有人遮挡放风。熟人撞见时可能强行加入或抢人。',
                tags: [['nsfw', '调情·后入·撞见']], moveName: '奥尔德海滩·岩石区'
            },
            {
                id: 'a-water', cat: 'alder', group: '🌊 水域区', icon: '🌊', name: '浅水区与水上项目', sub: '海水·皮划艇·水上摩托',
                desc: '水面下发生的事只有当事人知道。双人皮划艇后座负责干扰前座。水上摩托高速颠簸中身体紧贴。',
                tags: [['nsfw', '水下遮掩']], moveName: '奥尔德海滩·水域区',
                plays: [
                    { label: '🏊 浅水嬉戏', playName: '浅水嬉戏', tip: '半没入海水中，水下的事只有当事人知道' },
                    { label: '🛶 皮划艇竞速', playName: '双人皮划艇竞速', tip: '前座划桨，后座从背后伸手干扰' },
                    { label: '🚤 水上摩托', playName: '水上摩托', tip: '一手操控摩托一手搂腰，结合与否看默契' }
                ]
            },
            {
                id: 'a-facilities', cat: 'alder', group: '🚿 设施区', icon: '🚿', name: '公共设施', sub: '淋浴·告解室·隔板·泡泡池·帐篷',
                desc: '露天淋浴无遮挡，洗澡即围观。告解室双隔间中间开洞，不知对面是谁。泡泡池泡沫天然润滑，易演变多人。帐篷侧面拉链口可偷窥或伸手参与。',
                tags: [['nsfw', '匿名·围观·多人']], moveName: '奥尔德海滩·设施区',
                plays: [
                    { label: '🚿 露天淋浴', playName: '露天淋浴', tip: '全开放淋浴，洗澡时被围观点评是常态' },
                    { label: '🕳️ 告解室', playName: '告解室', tip: '双隔间，隔板底部有洞，不知对面是谁' },
                    { label: '🧱 沙滩隔板', playName: '沙滩隔板', tip: '隔断底部开孔，自愿者跪伏露出身体，路人随用随走' },
                    { label: '🫧 泡泡池', playName: '公共泡泡池', tip: '充气浅水池倒满肥皂泡，踏入即被揽，易多人混战' },
                    { label: '⛺ 偷窥帐篷', playName: '偷窥帐篷', tip: '拉链口偷看或伸手参与，里面的人不知道是谁' },
                    { label: '⏱️ 天堂七分钟', playName: '天堂七分钟', tip: '帐篷内共处七分钟，外面可看帐篷抖不抖' },
                    { label: '🛟 救生员高台', playName: '救生员高台', tip: '在高台上做爱会被周围人注视，能看清抽插动作和体液滴落' }
                ]
            },
            {
                id: 'a-dj', cat: 'alder', group: '🎶 活动区', icon: '🎧', name: 'DJ台与舞台', sub: '大型活动·LED大屏直播',
                desc: 'DJ实况解说，大屏高清直播被围住的人的状态。沙滩巡游、乱舞圈、竞标均在此发起。',
                tags: [['nsfw', '现场直播·解说']], moveName: '奥尔德海滩·活动区',
                plays: [
                    { label: '🏄 沙滩巡游', playName: '沙滩巡游', tip: '被众人抬举在头顶传递，下方无数双手触碰全身' },
                    { label: '💃 乱舞圈', playName: '乱舞圈', tip: '围成圆圈贴身磨蹭，音乐停时定格姿势' },
                    { label: '🌊 潮吹/硬度竞标', playName: '潮吹竞标', tip: '多人同时挑逗，比赛谁能最快让你起反应' }
                ]
            },
            {
                id: 'a-games', cat: 'alder', group: '🎶 活动区', icon: '🎲', name: '多人游戏区', sub: '骰子·纸牌·轮盘·扭扭乐',
                desc: '各类多人游戏，落败者接受通用惩罚：被马克笔在身上写满侮辱标记。标记越多，路人越放肆。',
                tags: [['nsfw', '多人游戏·落败惩罚']], moveName: '奥尔德海滩·游戏区',
                plays: [
                    { label: '💋 群亲', playName: '群亲', tip: '蒙眼随机被NPC亲吻，或往嘴里传递唾液与酒水；亲吻部位不局限于嘴唇，还有乳头、性器官' },
                    { label: '🎲 性爱骰子', playName: '性爱骰子', tip: '大型发光骰子，掷出的动作必须立刻执行' },
                    { label: '👑 双王游戏', playName: '双王游戏', tip: '国王可下令指定人，小丑可下令但必须包含自己' },
                    { label: '🎡 沙滩轮盘', playName: '沙滩轮盘', tip: '坐中间转轮盘，转到谁就由谁出题，拒绝则被两人轮上' },
                    { label: '🤸 湿身扭扭乐', playName: '湿身扭扭乐', tip: '润滑油地毯，频繁滑倒摔向彼此，倒下任人摆布' },
                    { label: '🏓 脱衣乒乓', playName: '脱衣乒乓', tip: '投进一球脱一件，脱光后惩罚升级' },
                    { label: '🃏 纸牌接力', playName: '纸牌接力', tip: '用嘴吸住扑克牌传递，掉落则深吻三十秒' },
                    { label: '🙈 盲眼防晒', playName: '盲眼防晒', tip: '蒙眼平躺，他人用身体部位涂抹椰子油，猜错任由处置' },
                    { label: '🥤 翻转杯盲盒', playName: '翻转杯盲盒', tip: '喝完翻杯，输了从赢家泳装内抽惩罚签' },
                    { label: '🐱 猫捉老鼠', playName: '猫捉老鼠', night: true, tip: '你是猫，抓到谁就和谁当场进行，鼠之间互相下绊子' }
                ]
            },
            {
                id: 'a-stakes', cat: 'alder', group: '🎶 活动区', icon: '🪵', name: '沙滩木桩', sub: '固定·展示·惩罚用',
                desc: '四肢固定在四角木桩上，多人轮流使用。通常作为游戏落败惩罚或事后展示。',
                tags: [['nsfw', '固定·轮流·涂鸦']], moveName: '奥尔德海滩·沙滩木桩'
            },
            {
                id: 'a-bowling', cat: 'alder', group: '🎳 斜坡区', icon: '🎳', name: '人体保龄斜坡', sub: '塑料薄膜·婴儿油·温水',
                desc: '全裸从坡顶飞速滑下撞进坡底人堆，离谁最近就和谁当场进行，其余人可围观参与。',
                tags: [['nsfw', '人体保龄']], moveName: '奥尔德海滩·人体保龄斜坡'
            }
        ];

        const MAPS_PLACE_MAP = {};
        MAPS_PLACES.forEach(p => { MAPS_PLACE_MAP[p.id] = p; });

        let lastMapInsertedText = '';
        let activeResizeObserver = null;

        const disconnectResizeObserver = () => {
            if (activeResizeObserver) {
                try { activeResizeObserver.disconnect(); } catch (e) {}
                activeResizeObserver = null;
            }
        };

        const fillMapTextToHostInput = (text, labelTip) => {
            const ta = getHostTextarea();
            if (ta) {
                let val = ta.value || '';
                if (lastMapInsertedText && val.includes(lastMapInsertedText)) {
                    val = val.replace(lastMapInsertedText, () => text);
                } else if (val.trim()) {
                    val = val.replace(/\s+$/, '') + '\n' + text;
                } else {
                    val = text;
                }
                writeHostTextarea(ta, val);
                lastMapInsertedText = text;
                try {
                    ta.focus({ preventScroll: true });
                    ta.setSelectionRange(val.length, val.length);
                    ta.scrollTop = ta.scrollHeight;
                } catch (e) {}
                notifyIsland(labelTip || '📍 已将移动路线填入酒馆输入框');
                closePhone();
                return true;
            }
            if (typeof triggerSlash === 'function') {
                triggerSlash(`/setinput ${escapeForST(text)}`);
                lastMapInsertedText = text;
                notifyIsland(labelTip || '📍 已将移动路线填入输入框');
                closePhone();
                return true;
            }
            notifyIsland('⚠️ 未找到酒馆输入框');
            return false;
        };

        const triggerMapMove = (locName, requireAdultCheck = false) => {
            const execMove = () => {
                const text = MAPS_CONFIG.MOVE_TEMPLATE.replace('{loc}', locName);
                fillMapTextToHostInput(text, `📍 已导航至：${locName}`);
            };
            if (requireAdultCheck) {
                uiState.confirmModalConfig = {
                    title: '🍺 年龄确认 (21+)',
                    desc: `「${locName}」仅限成年人进入。你确定自己已年满 21 周岁吗？`,
                    confirmText: '是的，让我进去',
                    isDanger: true,
                    onConfirm: () => {
                        execMove();
                    }
                };
                renderActiveModals();
                return;
            }
            execMove();
        };

        const triggerMapPlay = (locName, playName, isNight = false) => {
            const tpl = isNight ? MAPS_CONFIG.PLAY_NIGHT_TEMPLATE : MAPS_CONFIG.PLAY_TEMPLATE;
            const text = tpl.replace('{loc}', locName).replace('{play}', playName);
            fillMapTextToHostInput(text, `📍 前往 ${locName} · ${playName}`);
        };

        const calcPinScale = (z) => Number((1 / Math.pow(Math.max(1, z), 0.65)).toFixed(3));

        const renderMapsApp = (viewport) => {
            disconnectResizeObserver();

            const curCat = uiState.mapsCategory || 'all';
            const query = String(uiState.mapsSearchQuery || '').trim();
            const lowerQuery = query.toLowerCase();
            const starredIds = Array.isArray(localConfig.mapsStarredIds) ? localConfig.mapsStarredIds : [];
            const starredSet = new Set(starredIds);
            const selectedPlace = uiState.mapsSelectedPlaceId ? MAPS_PLACE_MAP[uiState.mapsSelectedPlaceId] : null;
            const sheetState = uiState.mapsSheetState || 'half';

            // 严格跟随主手机日夜模式：有 .phone-shell 时由 CSS .phone-shell.theme-dark 实时响应；无壳层时回退到 localConfig.theme
            const hasPhoneShell = Boolean(
                viewport?.closest?.('.phone-shell') ||
                shadow?.querySelector?.('.phone-shell') ||
                rootContainer?.querySelector?.('.phone-shell')
            );
            const useDarkFallback = !hasPhoneShell && localConfig.theme === 'dark';

            const isPlaceMatchedQuery = (p) => {
                if (!lowerQuery) return true;
                if (p.name.toLowerCase().includes(lowerQuery)) return true;
                if ((p.sub || '').toLowerCase().includes(lowerQuery)) return true;
                if ((p.desc || '').toLowerCase().includes(lowerQuery)) return true;
                if ((p.group || '').toLowerCase().includes(lowerQuery)) return true;
                if (Array.isArray(p.tags) && p.tags.some(t => String(t[1] || '').toLowerCase().includes(lowerQuery))) return true;
                if (Array.isArray(p.plays) && p.plays.some(pl => String(pl.label || '').toLowerCase().includes(lowerQuery) || String(pl.tip || '').toLowerCase().includes(lowerQuery))) return true;
                return false;
            };

            // 筛选列表地点（全部视角下默认不混入隐藏海滩，需点隐藏胶囊或搜索关键词才出现）
            const filteredPlaces = MAPS_PLACES.filter(p => {
                if (lowerQuery) {
                    if (curCat !== 'all' && curCat !== 'starred' && p.cat !== curCat) return false;
                    if (curCat === 'starred' && !starredSet.has(p.id)) return false;
                    return isPlaceMatchedQuery(p);
                }
                if (curCat === 'starred') return starredSet.has(p.id);
                if (curCat === 'all') return p.cat !== 'alder';
                return p.cat === curCat;
            });

            const matchedIdSet = new Set(filteredPlaces.map(p => p.id));

            // 收藏胶囊前置至第二顺位（紧随“全部”之后），首屏即可一键切换
            const catChips = [
                { key: 'all', label: '🗺️ 全部' },
                { key: 'starred', label: `⭐ 收藏${starredIds.length > 0 ? `(${starredIds.length})` : ''}`, starred: true },
                { key: 'campus', label: '🏫 校内' },
                { key: 'offcampus', label: '🌴 校外' },
                { key: 'town', label: '🏘️ 小镇' },
                { key: 'residential', label: '🏠 住宅' },
                { key: 'alder', label: '🔞 · · ·', secret: true }
            ];

            const zoom = Math.max(1, Math.min(2.6, Number(uiState.mapsZoom) || 1));
            const panX = Number(uiState.mapsPanX) || 0;
            const panY = Number(uiState.mapsPanY) || 0;
            const pinScale = calcPinScale(zoom);

            // 渲染鸟瞰地图上的定位图钉（所有地标常显文字标签）
            const pinsHtml = MAPS_PINS.map(pin => {
                const color = MAPS_PIN_COLORS[pin.type] || '#1a73e8';
                const isSelected = selectedPlace && selectedPlace.id === pin.id;
                const isStarredPin = starredSet.has(pin.id);
                let dimmed = false;
                if (lowerQuery) {
                    dimmed = !pin.isAlderGate && !matchedIdSet.has(pin.id);
                } else if (curCat === 'starred') {
                    dimmed = !isStarredPin;
                } else if (curCat !== 'all') {
                    dimmed = pin.cat !== curCat;
                }
                return `
                    <div class="gm-pin ${dimmed ? 'dimmed' : ''} ${isStarredPin ? 'starred' : ''} ${isSelected ? 'selected' : ''}"
                         data-gm-pin="${pin.id}"
                         data-gm-pin-alder="${pin.isAlderGate ? '1' : '0'}"
                         style="left:${pin.x}%;top:${pin.y}%;--pin-color:${color};"
                         title="${pin.label}">
                        <span class="gm-pin-dot"></span>
                        <span class="gm-pin-label">${pin.label}</span>
                    </div>
                `;
            }).join('');

            const renderPlaceRow = (p) => {
                const starred = starredSet.has(p.id);
                return `
                    <div class="gm-place-item ${starred ? 'is-starred' : ''}" data-gm-open-place="${p.id}">
                        <div class="gm-place-icon">${p.icon}</div>
                        <div class="gm-place-meta">
                            <div class="gm-place-name">
                                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${p.name}</span>
                                ${starred ? '<i class="fas fa-star" style="font-size:10px;color:#fbbc04;flex-shrink:0;"></i>' : ''}
                                ${Array.isArray(p.plays) && p.plays.length > 0 ? `<span style="font-size:9.5px;padding:1px 5px;border-radius:999px;background:var(--gm-purple-soft);color:var(--gm-purple);flex-shrink:0;">${p.plays.length}玩法</span>` : ''}
                            </div>
                            <div class="gm-place-sub">${p.sub}</div>
                        </div>
                        <button class="gm-quick-go-btn ${p.adult ? 'is-adult' : ''}" data-gm-quick-go="${p.id}" title="直接填入前往此地">
                            <i class="fas ${p.adult ? 'fa-wine-glass' : 'fa-diamond-turn-right'}"></i> 前往
                        </button>
                    </div>
                `;
            };

            // 渲染底部抽屉内容：选中了具体地点时展示 Place Detail Sheet，否则展示分类地点列表
            let sheetHeaderTitle = '';
            let sheetBodyHtml = '';

            if (selectedPlace) {
                const isStarred = starredSet.has(selectedPlace.id);
                const hasPin = MAPS_PINS.some(pin => pin.id === selectedPlace.id);
                sheetHeaderTitle = `${selectedPlace.icon} ${selectedPlace.name}`;
                const tagsHtml = (selectedPlace.tags || []).map(([cls, txt]) => `<span class="gm-tag ${cls}">${txt}</span>`).join('');
                const playsHtml = Array.isArray(selectedPlace.plays) && selectedPlace.plays.length > 0 ? `
                    <div class="gm-plays-box">
                        <div style="font-size:11px;font-weight:800;color:var(--gm-sub);">✨ 特色互动与快捷行动（点击直接填入输入框）</div>
                        <div class="gm-plays-grid">
                            ${selectedPlace.plays.map((pl, idx) => `
                                <button class="gm-play-chip ${pl.night ? 'night' : ''}"
                                        data-gm-play-idx="${idx}"
                                        title="${String(pl.tip || '').replace(/"/g, '&quot;')}">
                                    ${pl.label}${pl.night ? ' · 夜间' : ''}
                                </button>
                            `).join('')}
                        </div>
                    </div>
                ` : '';

                sheetBodyHtml = `
                    <div class="gm-detail-head">
                        <div style="min-width:0;flex:1;">
                            <div class="gm-detail-title">
                                <span>${selectedPlace.icon}</span>
                                <span>${selectedPlace.name}</span>
                            </div>
                            <div class="gm-detail-sub">${selectedPlace.group} · ${selectedPlace.sub}</div>
                        </div>
                        <button class="gm-icon-btn" id="gm-close-detail" title="返回地点列表"><i class="fas fa-xmark"></i></button>
                    </div>

                    <div class="gm-detail-actions">
                        <button class="gm-primary-nav-btn ${selectedPlace.adult ? 'is-adult' : ''}" id="gm-detail-go-btn">
                            <i class="fas ${selectedPlace.adult ? 'fa-wine-glass' : 'fa-diamond-turn-right'}"></i>
                            <span>${selectedPlace.adult ? '🔞 21+ 验证前往' : (selectedPlace.plays ? '仅前往此地' : '路线前往')}</span>
                        </button>
                        <button class="gm-secondary-pill-btn ${isStarred ? 'starred' : ''}" id="gm-detail-star-btn" title="收藏/取消收藏">
                            <i class="${isStarred ? 'fas' : 'far'} fa-star"></i>
                            <span>${isStarred ? '已收藏' : '收藏'}</span>
                        </button>
                        ${hasPin ? `
                        <button class="gm-secondary-pill-btn" id="gm-detail-locate-btn" title="在地图上居中放大定位">
                            <i class="fas fa-location-crosshairs"></i>
                        </button>
                        ` : ''}
                    </div>

                    <div class="gm-tags-wrap">${tagsHtml}</div>
                    <div class="gm-detail-desc">${selectedPlace.desc}</div>
                    ${playsHtml}
                `;
            } else {
                const catTitleMap = {
                    all: `探索 WCMH 周边 (${filteredPlaces.length})`,
                    campus: `🏫 校内建筑与区域 (${filteredPlaces.length})`,
                    offcampus: `🌴 校外商圈与海岸 (${filteredPlaces.length})`,
                    town: `🏘️ 小镇公共与餐饮 (${filteredPlaces.length})`,
                    residential: `🏠 住宅区 (${filteredPlaces.length})`,
                    starred: `⭐ 我的收藏地点 (${filteredPlaces.length})`,
                    alder: `🔞 奥尔德海滩 · 隐藏海岸线 (${filteredPlaces.length})`
                };
                sheetHeaderTitle = lowerQuery
                    ? `🔍 搜索「${query}」· ${filteredPlaces.length} 个结果`
                    : (catTitleMap[curCat] || `探索地图 (${filteredPlaces.length})`);

                const alderBannerHtml = curCat === 'alder' ? `
                    <div class="gm-alder-alert">
                        ⚠ Clothing-Optional · 废弃灯塔以南2km · 碎石小路步行15min · 两侧礁石遮挡，外部无法目视
                    </div>
                ` : '';

                if (filteredPlaces.length === 0) {
                    sheetBodyHtml = `
                        ${alderBannerHtml}
                        <div style="padding:32px 16px;text-align:center;color:var(--gm-sub);font-size:12.5px;line-height:1.6;">
                            <i class="fas fa-map-location-dot" style="font-size:24px;margin-bottom:8px;display:block;opacity:0.45;"></i>
                            ${curCat === 'starred' ? '还没有收藏过任何地点，点开任意地点后点击「收藏」即可保存' : '未找到匹配的地点，试试更换关键词或切换分类'}
                        </div>
                    `;
                } else {
                    // 非收藏标签下，将当前视图中已收藏的地点自动置顶为独立分组，避免翻找
                    let starredSectionHtml = '';
                    let listForGroups = filteredPlaces;

                    if (curCat !== 'starred') {
                        const starredInView = filteredPlaces.filter(p => starredSet.has(p.id));
                        if (starredInView.length > 0) {
                            starredInView.sort((a, b) => starredIds.indexOf(a.id) - starredIds.indexOf(b.id));
                            starredSectionHtml = `
                                <div class="gm-sec-head is-starred-sec"><span>⭐ 已收藏</span><span>${starredInView.length}</span></div>
                                ${starredInView.map(renderPlaceRow).join('')}
                            `;
                            listForGroups = filteredPlaces.filter(p => !starredSet.has(p.id));
                        }
                    }

                    // 其余地点按 group 分组呈现
                    const groupsOrder = [];
                    const grouped = {};
                    listForGroups.forEach(p => {
                        if (!grouped[p.group]) {
                            grouped[p.group] = [];
                            groupsOrder.push(p.group);
                        }
                        grouped[p.group].push(p);
                    });

                    const groupsHtml = groupsOrder.map(gName => {
                        const itemsHtml = grouped[gName].map(renderPlaceRow).join('');
                        return `<div class="gm-sec-head"><span>${gName}</span><span>${grouped[gName].length}</span></div>${itemsHtml}`;
                    }).join('');

                    sheetBodyHtml = alderBannerHtml + starredSectionHtml + groupsHtml + `
                        <div class="gm-footer-note">
                            “有些地方，摄像头看不到。” — 历届学生口口相传<br>
                            🦈 WCMH · Est.1985 · ~2500 Students · Ocean Blue & Silver
                        </div>
                    `;
                }
            }

            const sheetToggleIcon = sheetState === 'full'
                ? 'fa-chevron-down'
                : (sheetState === 'collapsed' ? 'fa-chevron-up' : 'fa-up-right-and-down-left-from-center');
            const sheetToggleText = sheetState === 'full' ? '看地图' : (sheetState === 'collapsed' ? '展开' : '全屏列表');

            viewport.innerHTML = `
                <div class="gm-container sheet-${sheetState} ${useDarkFallback ? 'is-dark-fallback' : ''}"
                     id="gm-root"
                     style="--gm-bg-day:url('${MAPS_CONFIG.BG_DAY_URL}');--gm-bg-night:url('${MAPS_CONFIG.BG_NIGHT_URL}');">
                    <!-- 仿 Google Maps 顶部搜索与分类栏 -->
                    <div class="gm-top-overlay">
                        <div class="gm-search-pill">
                            <button class="gm-icon-btn" id="gm-back-home" title="返回桌面"><i class="fas fa-chevron-left"></i></button>
                            <svg class="gm-pin-logo" viewBox="0 0 48 48" aria-hidden="true">
                                <path fill="#1a73e8" d="M24 4c-4.7 0-9 2-12 5.2l7.2 6C20.4 13.8 22.1 13 24 13c3.9 0 7 3.1 7 7 0 1.7-.6 3.3-1.7 4.5l7.2 6C38.7 27.6 40 24 40 20c0-8.8-7.2-16-16-16z"/>
                                <path fill="#ea4335" d="M12 9.2C9.5 12 8 15.8 8 20c0 3.3 1 6.4 2.8 9l8.3-6.9C17.8 21.1 17 19.6 17 18c0-1 .3-2 .8-2.8L12 9.2z"/>
                                <path fill="#fbbc04" d="M10.8 29c1.9 2.9 4.6 5.9 7.2 9.2l11.3-13.7C28 26 26.1 27 24 27c-3.9 0-7-3.1-7-7 0-.7.1-1.3.3-1.9L10.8 29z"/>
                                <path fill="#34a853" d="M18 38.2c2.1 2.7 4.2 5.4 5.2 6.9.4.6 1.2.6 1.6 0 2.5-3.7 8.4-11.2 11.7-14.6l-7.2-6L18 38.2z"/>
                                <circle cx="24" cy="20" r="5" fill="#ffffff"/>
                            </svg>
                            <input class="gm-search-input" id="gm-search-input" value="${query.replace(/"/g, '&quot;')}" placeholder="搜索 WCMH 校园、海滩或小镇地点...">
                            ${query ? `<button class="gm-icon-btn" id="gm-clear-search" title="清空搜索"><i class="fas fa-xmark"></i></button>` : ''}
                        </div>
                        <div class="gm-chips-row">
                            ${catChips.map(ch => `
                                <button class="gm-chip ${curCat === ch.key ? 'active' : ''} ${ch.starred ? 'is-starred' : ''} ${ch.secret ? 'is-secret' : ''}" data-gm-cat="${ch.key}">${ch.label}</button>
                            `).join('')}
                        </div>
                    </div>

                    <!-- 手绘全景交互式地图画布（日夜图层自动跟随主手机主题） -->
                    <div class="gm-map-stage" id="gm-map-stage">
                        <div class="gm-map-canvas" id="gm-map-canvas"
                             style="--gm-pin-scale:${pinScale};transform:translate(calc(-50% + ${panX}px), calc(-50% + ${panY}px)) scale(${zoom});">
                            <div class="gm-ocean-tag">～ PACIFIC · 太平洋 ～</div>
                            ${pinsHtml}
                        </div>

                        <div class="gm-map-fab-col">
                            <div class="gm-zoom-pill">
                                <button id="gm-zoom-in" title="放大地图">+</button>
                                <button id="gm-zoom-out" title="缩小地图">−</button>
                            </div>
                            <button class="gm-fab-btn" id="gm-reset-view" title="复位全景视角">
                                <i class="fas fa-compass"></i>
                            </button>
                        </div>

                        <div class="gm-map-badge-bl" id="gm-map-status-badge">
                            ${selectedPlace ? `📍 ${selectedPlace.name} · ${selectedPlace.sub}` : `🦈 WCMH 全景地图 · ${zoom.toFixed(1)}x`}
                        </div>
                    </div>

                    <!-- 仿 Google Maps 底部抽屉 -->
                    <div class="gm-sheet">
                        <div class="gm-sheet-handle-bar" id="gm-sheet-toggle" title="点击切换抽屉高度">
                            <span class="gm-sheet-pill"></span>
                            <div class="gm-sheet-bar-row">
                                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${sheetHeaderTitle}</span>
                                <span style="font-size:11px;color:var(--gm-blue);display:inline-flex;align-items:center;gap:4px;flex-shrink:0;">
                                    <i class="fas ${sheetToggleIcon}"></i> ${sheetToggleText}
                                </span>
                            </div>
                        </div>
                        <div class="gm-sheet-scroll" id="gm-sheet-scroll">
                            ${sheetBodyHtml}
                        </div>
                    </div>
                </div>
            `;

            const mapStageEl = viewport.querySelector('#gm-map-stage');
            const mapCanvasEl = viewport.querySelector('#gm-map-canvas');
            const statusBadgeEl = viewport.querySelector('#gm-map-status-badge');

            // 按 4:3 等比完整适配舞台，确保默认 1.0x 下整张手绘地图完整显示不被裁切
            const syncCanvasFit = () => {
                if (!mapStageEl || !mapCanvasEl) return { cw: 360, ch: 270, sw: 360, sh: 270 };
                const sw = mapStageEl.clientWidth || 360;
                const sh = mapStageEl.clientHeight || Math.round(sw / MAP_ASPECT);
                if (sw <= 0 || sh <= 0) return { cw: 360, ch: 270, sw: 360, sh: 270 };
                let cw = sw;
                let ch = sw / MAP_ASPECT;
                if (ch > sh) {
                    ch = sh;
                    cw = sh * MAP_ASPECT;
                }
                mapCanvasEl.style.width = `${cw}px`;
                mapCanvasEl.style.height = `${ch}px`;
                return { cw, ch, sw, sh };
            };

            const clampMapPan = (z, x, y) => {
                const { cw, ch, sw, sh } = syncCanvasFit();
                const margin = z > 1.02 ? 18 : 0;
                const maxX = Math.max(0, (cw * z - sw) / 2 + margin);
                const maxY = Math.max(0, (ch * z - sh) / 2 + margin);
                return {
                    x: Math.max(-maxX, Math.min(maxX, x)),
                    y: Math.max(-maxY, Math.min(maxY, y))
                };
            };

            const applyMapTransform = (z, x, y) => {
                const safeZ = Math.max(1, Math.min(2.6, Number(z) || 1));
                const next = safeZ <= 1.02 ? { x: 0, y: 0 } : clampMapPan(safeZ, x, y);
                const finalZ = safeZ <= 1.02 ? 1 : Number(safeZ.toFixed(2));
                uiState.mapsZoom = finalZ;
                uiState.mapsPanX = next.x;
                uiState.mapsPanY = next.y;
                if (mapCanvasEl) {
                    mapCanvasEl.style.setProperty('--gm-pin-scale', String(calcPinScale(finalZ)));
                    mapCanvasEl.style.transform = `translate(calc(-50% + ${next.x}px), calc(-50% + ${next.y}px)) scale(${finalZ})`;
                }
                if (statusBadgeEl && !selectedPlace) {
                    statusBadgeEl.textContent = `🦈 WCMH 全景地图 · ${finalZ.toFixed(1)}x`;
                }
            };

            syncCanvasFit();
            if (typeof hostWin?.requestAnimationFrame === 'function') {
                hostWin.requestAnimationFrame(() => {
                    const clamped = clampMapPan(uiState.mapsZoom || 1, uiState.mapsPanX || 0, uiState.mapsPanY || 0);
                    applyMapTransform(uiState.mapsZoom || 1, clamped.x, clamped.y);
                });
            }
            if (mapStageEl && typeof hostWin?.ResizeObserver === 'function') {
                activeResizeObserver = new hostWin.ResizeObserver(() => {
                    syncCanvasFit();
                    applyMapTransform(uiState.mapsZoom || 1, uiState.mapsPanX || 0, uiState.mapsPanY || 0);
                });
                activeResizeObserver.observe(mapStageEl);
            }

            // 事件绑定：返回桌面
            viewport.querySelector('#gm-back-home')?.addEventListener('click', () => {
                uiState.currentApp = 'home';
                renderCurrentApp();
            });

            // 搜索框实时过滤（保持焦点与光标位置）
            const searchInp = viewport.querySelector('#gm-search-input');
            searchInp?.addEventListener('input', (e) => {
                const val = e.target.value;
                const selStart = e.target.selectionStart;
                uiState.mapsSearchQuery = val;
                if (val.trim()) uiState.mapsSelectedPlaceId = null;
                renderCurrentApp();
                const nextInp = shadow.getElementById('gm-search-input');
                if (nextInp) {
                    nextInp.focus();
                    if (typeof selStart === 'number') {
                        try { nextInp.setSelectionRange(selStart, selStart); } catch (err) {}
                    }
                }
            });
            viewport.querySelector('#gm-clear-search')?.addEventListener('click', () => {
                uiState.mapsSearchQuery = '';
                renderCurrentApp();
                shadow.getElementById('gm-search-input')?.focus();
            });

            // 分类胶囊切换
            viewport.querySelectorAll('[data-gm-cat]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const nextCat = btn.getAttribute('data-gm-cat') || 'all';
                    uiState.mapsCategory = nextCat;
                    uiState.mapsSelectedPlaceId = null;
                    if ((nextCat === 'alder' || nextCat === 'starred') && uiState.mapsSheetState === 'collapsed') {
                        uiState.mapsSheetState = 'half';
                    }
                    renderCurrentApp();
                });
            });

            // 抽屉高度切换（半屏 -> 全屏 -> 折叠看大图 -> 半屏）
            viewport.querySelector('#gm-sheet-toggle')?.addEventListener('click', () => {
                const cycle = { half: 'full', full: 'collapsed', collapsed: 'half' };
                uiState.mapsSheetState = cycle[uiState.mapsSheetState] || 'half';
                renderCurrentApp();
            });

            // 缩放与复位
            viewport.querySelector('#gm-zoom-in')?.addEventListener('click', () => {
                const curZ = Number(uiState.mapsZoom) || 1;
                applyMapTransform(Math.min(2.6, curZ + 0.35), uiState.mapsPanX || 0, uiState.mapsPanY || 0);
            });

            viewport.querySelector('#gm-zoom-out')?.addEventListener('click', () => {
                const curZ = Number(uiState.mapsZoom) || 1;
                applyMapTransform(Math.max(1, curZ - 0.35), uiState.mapsPanX || 0, uiState.mapsPanY || 0);
            });

            viewport.querySelector('#gm-reset-view')?.addEventListener('click', () => {
                applyMapTransform(1, 0, 0);
            });

            // 地图画布鼠标/手指拖拽平移 + 滚轮缩放
            if (mapStageEl && mapCanvasEl) {
                let dragStartX = 0;
                let dragStartY = 0;
                let initPanX = 0;
                let initPanY = 0;
                let draggingMap = false;

                mapStageEl.addEventListener('wheel', (e) => {
                    e.preventDefault();
                    const curZ = Number(uiState.mapsZoom) || 1;
                    const step = e.deltaY < 0 ? 0.2 : -0.2;
                    applyMapTransform(curZ + step, uiState.mapsPanX || 0, uiState.mapsPanY || 0);
                }, { passive: false });

                const onMapDown = (e) => {
                    if (e.target.closest('.gm-pin, .gm-map-fab-col')) return;
                    const pt = e.touches ? e.touches[0] : e;
                    dragStartX = pt.clientX;
                    dragStartY = pt.clientY;
                    initPanX = uiState.mapsPanX || 0;
                    initPanY = uiState.mapsPanY || 0;
                    draggingMap = false;

                    const onMapMove = (mv) => {
                        const mpt = mv.touches ? mv.touches[0] : mv;
                        const dx = mpt.clientX - dragStartX;
                        const dy = mpt.clientY - dragStartY;
                        if (!draggingMap && Math.hypot(dx, dy) > 4) draggingMap = true;
                        if (!draggingMap) return;
                        if (mv.cancelable) mv.preventDefault();
                        const curZ = Number(uiState.mapsZoom) || 1;
                        applyMapTransform(curZ, initPanX + dx, initPanY + dy);
                    };
                    const onMapUp = () => {
                        hostDoc.removeEventListener('mousemove', onMapMove);
                        hostDoc.removeEventListener('touchmove', onMapMove);
                        hostDoc.removeEventListener('mouseup', onMapUp);
                        hostDoc.removeEventListener('touchend', onMapUp);
                    };
                    hostDoc.addEventListener('mousemove', onMapMove, { passive: false });
                    hostDoc.addEventListener('touchmove', onMapMove, { passive: false });
                    hostDoc.addEventListener('mouseup', onMapUp);
                    hostDoc.addEventListener('touchend', onMapUp);
                };
                mapStageEl.addEventListener('mousedown', onMapDown);
                mapStageEl.addEventListener('touchstart', onMapDown, { passive: true });
            }

            // 点击地图定位图钉：高亮并弹出详情抽屉
            viewport.querySelectorAll('[data-gm-pin]').forEach(pinEl => {
                pinEl.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (pinEl.getAttribute('data-gm-pin-alder') === '1') {
                        uiState.mapsCategory = 'alder';
                        uiState.mapsSelectedPlaceId = null;
                        uiState.mapsSheetState = 'half';
                        renderCurrentApp();
                        return;
                    }
                    const pid = pinEl.getAttribute('data-gm-pin');
                    if (!pid || !MAPS_PLACE_MAP[pid]) return;
                    uiState.mapsSelectedPlaceId = pid;
                    if (uiState.mapsSheetState === 'collapsed') uiState.mapsSheetState = 'half';
                    renderCurrentApp();
                });
            });

            // 列表点击打开地点详情 / 快捷前往按钮
            viewport.querySelectorAll('[data-gm-open-place]').forEach(row => {
                row.addEventListener('click', (e) => {
                    if (e.target.closest('[data-gm-quick-go]')) return;
                    const pid = row.getAttribute('data-gm-open-place');
                    if (!pid || !MAPS_PLACE_MAP[pid]) return;
                    uiState.mapsSelectedPlaceId = pid;
                    if (uiState.mapsSheetState === 'full') uiState.mapsSheetState = 'half';
                    renderCurrentApp();
                });
            });

            viewport.querySelectorAll('[data-gm-quick-go]').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const pid = btn.getAttribute('data-gm-quick-go');
                    const place = MAPS_PLACE_MAP[pid];
                    if (!place) return;
                    triggerMapMove(place.moveName || place.name, Boolean(place.adult));
                });
            });

            // 地点详情卡片事件绑定
            if (selectedPlace) {
                viewport.querySelector('#gm-close-detail')?.addEventListener('click', () => {
                    uiState.mapsSelectedPlaceId = null;
                    renderCurrentApp();
                });

                viewport.querySelector('#gm-detail-go-btn')?.addEventListener('click', () => {
                    triggerMapMove(selectedPlace.moveName || selectedPlace.name, Boolean(selectedPlace.adult));
                });

                viewport.querySelector('#gm-detail-star-btn')?.addEventListener('click', () => {
                    if (!Array.isArray(localConfig.mapsStarredIds)) localConfig.mapsStarredIds = [];
                    const idx = localConfig.mapsStarredIds.indexOf(selectedPlace.id);
                    if (idx >= 0) {
                        localConfig.mapsStarredIds.splice(idx, 1);
                        notifyIsland(`已取消收藏「${selectedPlace.name}」`);
                    } else {
                        localConfig.mapsStarredIds.push(selectedPlace.id);
                        notifyIsland(`⭐ 已收藏「${selectedPlace.name}」`);
                    }
                    saveLocalConfig();
                    renderCurrentApp();
                });

                viewport.querySelector('#gm-detail-locate-btn')?.addEventListener('click', () => {
                    const pin = MAPS_PINS.find(p => p.id === selectedPlace.id);
                    if (!pin) return;
                    const targetZ = 1.85;
                    if (uiState.mapsSheetState === 'full') {
                        uiState.mapsSheetState = 'half';
                        const sw = viewport.clientWidth || 360;
                        const cw = sw;
                        const ch = sw / MAP_ASPECT;
                        uiState.mapsZoom = targetZ;
                        uiState.mapsPanX = ((50 - pin.x) / 100) * cw * targetZ;
                        uiState.mapsPanY = ((50 - pin.y) / 100) * ch * targetZ;
                        renderCurrentApp();
                        return;
                    }
                    const { cw, ch } = syncCanvasFit();
                    const rawX = ((50 - pin.x) / 100) * cw * targetZ;
                    const rawY = ((50 - pin.y) / 100) * ch * targetZ;
                    applyMapTransform(targetZ, rawX, rawY);
                });

                viewport.querySelectorAll('[data-gm-play-idx]').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const idx = parseInt(btn.getAttribute('data-gm-play-idx'), 10);
                        const playObj = Array.isArray(selectedPlace.plays) ? selectedPlace.plays[idx] : null;
                        if (!playObj) return;
                        if (playObj.moveTarget) {
                            triggerMapMove(playObj.moveTarget, false);
                        } else {
                            triggerMapPlay(selectedPlace.moveName || selectedPlace.name, playObj.playName || playObj.label, Boolean(playObj.night));
                        }
                    });
                });
            }
        };

        return {
            id: APP_ID,
            render: renderMapsApp,
            onMessageSent: () => {
                lastMapInsertedText = '';
            },
            getPlaces: () => MAPS_PLACES,
            getPins: () => MAPS_PINS,
            cleanup: () => {
                disconnectResizeObserver();
            }
        };
    };

    const moduleDef = {
        id: APP_ID,
        name: '地图',
        styleText: STYLE_TEXT,
        init: createMapsApp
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
