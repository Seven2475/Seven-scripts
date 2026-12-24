const WIDGET_ID = 'st-map-float-widget';

(function initMapWidget() {
    const CONFIG = {
        ID: WIDGET_ID,
        Z_INDEX: 2147483646,
        SAFE_MARGIN: 10,
        CLICK_DIST_THRESHOLD: 5,

        // ===== 可自行修改的设置 =====
        MAP_BG_URL: 'https://img.baibai.cv/f/p8p6iE/%E6%89%8B%E7%BB%98%E5%9C%B0%E5%9B%BE%E6%97%A5%E9%97%B4%E7%89%88.png',
        MAP_BG_DARK_URL: 'https://img.baibai.cv/f/YoO8Uy/%E6%89%8B%E7%BB%98%E5%9C%B0%E5%9B%BE%E5%A4%9C%E9%97%B4%E7%89%88.png',
        MOVE_TEMPLATE: '*我动身前往了 {loc}。*',
        PLAY_TEMPLATE: '*我动身前往了 {loc}，并参与了「{play}」。*',
        PLAY_NIGHT_TEMPLATE: '*夜幕降临。我前往了 {loc}，并参与了「{play}」。*',
        AUTO_CLOSE_AFTER_FILL: true,
        APPEND_TO_INPUT: true
    };

    const STATES = {
        IDLE: 'IDLE',
        BALL_DRAGGING: 'BALL_DRAGGING',
        PANEL_OPEN: 'PANEL_OPEN',
        PANEL_DRAGGING: 'PANEL_DRAGGING'
    };

    let currentState = STATES.IDLE;

    let isDarkMode = true;
    try {
        const saved = localStorage.getItem('mf_theme') || localStorage.getItem('mbp_theme');
        if (saved === 'light') isDarkMode = false;
    } catch (e) {}

    let targetWindow = window;
    let targetDocument = document;
    try {
        if (window.parent && window.parent.document) {
            targetWindow = window.parent;
            targetDocument = window.parent.document;
        }
    } catch (e) {
        console.warn('[MapFloat] 跨域限制，降级至当前环境。');
    }

    const oldContainer = targetDocument.getElementById(CONFIG.ID);
    if (oldContainer) oldContainer.remove();

    const container = targetDocument.createElement('div');
    container.id = CONFIG.ID;
    container.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;overflow:visible;pointer-events:none;z-index:' + CONFIG.Z_INDEX;
    targetDocument.body.appendChild(container);
    const shadow = container.attachShadow({ mode: 'open' });

    // Font Awesome & 寒蝉半圆体（同时挂载到主文档 head 与 Shadow DOM，确保各浏览器正常加载字体）
    const faLink = targetDocument.createElement('link');
    faLink.rel = 'stylesheet';
    faLink.href = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css';
    shadow.appendChild(faLink);

    const FONT_URL = 'https://fontsapi.zeoseven.com/243/main/result.css';
    if (!targetDocument.getElementById('mf-hanchian-font')) {
        const docFontLink = targetDocument.createElement('link');
        docFontLink.id = 'mf-hanchian-font';
        docFontLink.rel = 'stylesheet';
        docFontLink.href = FONT_URL;
        (targetDocument.head || targetDocument.documentElement).appendChild(docFontLink);
    }
    const shadowFontLink = targetDocument.createElement('link');
    shadowFontLink.rel = 'stylesheet';
    shadowFontLink.href = FONT_URL;
    shadow.appendChild(shadowFontLink);

    // ==================== 样式 ====================
    const style = targetDocument.createElement('style');
    style.textContent = `
        @import url("https://fontsapi.zeoseven.com/243/main/result.css");
        :host { all: initial; }
        * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
            -webkit-tap-highlight-color: transparent;
            outline: none !important;
        }

        .force-hide { display: none !important; }

        /* === 主题变量 === */
        .mf-root {
            --mf-accent: rgba(45, 118, 196, 0.92);
            --mf-accent-soft: rgba(74, 152, 232, 0.35);
        }
        .mf-root.dark {
            --mf-accent: rgba(114, 184, 255, 0.92);
            --mf-accent-soft: rgba(114, 184, 255, 0.35);
            --mf-ball-icon: rgba(160, 210, 255, 0.9);
            --mf-ball-bg: rgba(34, 56, 86, 0.65);
            --mf-ball-border: rgba(130, 195, 255, 0.42);
        }
        .mf-root.light {
            --mf-accent: rgba(31, 90, 158, 0.92);
            --mf-accent-soft: rgba(66, 138, 212, 0.35);
            --mf-ball-icon: rgba(31, 90, 158, 0.95);
            --mf-ball-bg: rgba(251, 245, 232, 0.9);
            --mf-ball-border: rgba(31, 90, 158, 0.35);
        }

        /* === 悬浮球 === */
        .mf-float-ball {
            position: absolute;
            width: 42px;
            height: 42px;
            border-radius: 50%;
            background: var(--mf-ball-bg);
            border: 1px solid var(--mf-ball-border);
            color: var(--mf-ball-icon);
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: grab;
            pointer-events: auto;
            box-shadow: 0 2px 12px rgba(0, 0, 0, 0.14);
            transition: transform 0.2s, box-shadow 0.2s, opacity 0.3s;
            user-select: none;
            font-size: 16px;
            z-index: 10;
            backdrop-filter: blur(10px);
            -webkit-backdrop-filter: blur(10px);
        }
        .mf-float-ball:hover {
            box-shadow: 0 0 15px var(--mf-accent-soft);
            transform: scale(1.05);
        }
        .mf-float-ball:active { cursor: grabbing; }
        .mf-float-ball.dragging { transition: none; transform: scale(1.1); opacity: 0.85; }
        .mf-float-ball.hidden { transform: scale(0); opacity: 0; pointer-events: none; }

        .mf-mini-icon {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 100%;
            height: 100%;
            color: var(--mf-ball-icon);
            transition: color 0.3s, text-shadow 0.3s;
        }

        /* === 遮罩层 === */
        .mf-overlay {
            position: fixed; top: 0; left: 0; width: 100vw; height: 100vh;
            background: rgba(15, 23, 34, 0.54);
            backdrop-filter: blur(3px);
            -webkit-backdrop-filter: blur(3px);
            z-index: 5500; display: none;
            overflow-y: auto; overflow-x: hidden;
            overscroll-behavior: contain; -webkit-overflow-scrolling: touch;
            pointer-events: auto;
            padding: 22px 12px;
        }
        .mf-overlay.show {
            display: flex;
            justify-content: center;
            align-items: flex-start;
        }
        .mf-overlay::-webkit-scrollbar { width: 6px; }
        .mf-overlay::-webkit-scrollbar-thumb { background: rgba(160, 152, 138, 0.45); border-radius: 999px; }

        .mf-close-float { display: none; }

        /* === 成人确认弹窗（复古通行印章风） === */
        .mf-adult-overlay {
            position: fixed; top: 0; left: 0; width: 100vw; height: 100vh;
            background: rgba(15, 20, 28, 0.62);
            backdrop-filter: blur(3px);
            -webkit-backdrop-filter: blur(3px);
            z-index: 5550;
            display: flex; align-items: center; justify-content: center;
            pointer-events: auto;
            padding: 16px;
        }
        .mf-adult-box {
            background: var(--mp-paper, #fbf6eb);
            border: 2px solid var(--mp-ink, #233347);
            outline: 1px dashed var(--mp-border, #c8b89d);
            outline-offset: -6px;
            padding: 24px 26px 20px;
            max-width: 300px;
            width: 100%;
            text-align: center;
            font-family: var(--mp-font);
            color: var(--mp-ink, #233347);
            box-shadow: 0 14px 32px rgba(0, 0, 0, 0.28), 4px 5px 0 rgba(35, 51, 71, 0.18);
            border-radius: 10px;
            animation: mpPopIn 0.22s cubic-bezier(0.2, 0.9, 0.3, 1.1);
        }
        .mf-adult-box .mf-ab-icon {
            width: 44px; height: 44px; margin: 0 auto 10px;
            border-radius: 50%;
            background: rgba(209, 73, 63, 0.12);
            border: 1.5px dashed var(--mp-red, #c94a38);
            display: flex; align-items: center; justify-content: center;
            font-size: 1.3rem;
        }
        .mf-adult-box .mf-ab-title { font-size: 0.95rem; font-weight: 800; margin-bottom: 6px; letter-spacing: 1px; }
        .mf-adult-box .mf-ab-desc { font-size: 0.76rem; line-height: 1.6; color: var(--mp-muted, #5c6876); margin-bottom: 16px; }
        .mf-adult-box .mf-ab-btns { display: flex; gap: 10px; justify-content: center; }
        .mf-adult-box .mf-ab-btn {
            flex: 1;
            padding: 8px 12px; font-size: 0.75rem; font-weight: 700;
            color: #fff; border: 1.5px solid transparent; border-radius: 6px; cursor: pointer;
            box-shadow: 0 2px 0 rgba(0, 0, 0, 0.18); transition: all 0.18s;
            font-family: var(--mp-font);
        }
        .mf-adult-box .mf-ab-btn:hover { transform: translateY(-1px); filter: brightness(1.06); }
        .mf-adult-box .mf-ab-btn:active { transform: translateY(1px); box-shadow: none; }
        .mf-ab-btn-no { background: var(--mp-ink-soft, #4b5a6b); }
        .mf-ab-btn-yes { background: var(--mp-red, #c94a38); }

        /* ==================== 地图主体（手绘校园指南 · 复古明信片风） ==================== */
        #wcmh-map-root {
            font-size: 16px;
            --mp-blue: #1d4e89;
            --mp-blue-soft: rgba(29, 78, 137, 0.11);
            --mp-red: #c94a38;
            --mp-red-soft: rgba(201, 74, 56, 0.11);
            --mp-ink: #22303f;
            --mp-ink-soft: #4e5e70;
            --mp-muted: #687584;
            --mp-paper: #fbf6eb;
            --mp-card-bg: #fffdf7;
            --mp-paper-dot: rgba(138, 121, 93, 0.22);
            --mp-line: rgba(157, 176, 184, 0.32);
            --mp-border: #d5c8b0;
            --mp-border-strong: #2b3c4e;
            --mp-tape: rgba(235, 222, 190, 0.78);
            --mp-tape-stripe: rgba(255, 255, 255, 0.35);
            --mp-green: #2c7342;
            --mp-purple: #6f358c;
            --mp-orange: #c96b17;
            --mp-teal: #18706b;
            --mp-brown: #6e4e39;
            --mp-danger: #c63636;
            --mp-font: "寒蝉半圆体", "YouYuan", "幼圆", "PingFang SC", "Microsoft YaHei", sans-serif;
            --mp-display: 'Georgia', 'Cambria', 'Times New Roman', serif;
            --mp-map-fallback: #dce8ca;
            --mp-compass-bg: rgba(251, 246, 235, 0.92);
            --mp-legend-bg: rgba(255, 253, 247, 0.78);
            --mp-tip-bg: rgba(34, 48, 63, 0.92);
            --mp-tip-text: #fdf9f0;

            background: transparent;
            width: 100%;
            max-width: 556px;
            margin: auto;
        }

        #wcmh-map-root.dark-mode {
            --mp-blue: #6aa9f5;
            --mp-blue-soft: rgba(106, 169, 245, 0.14);
            --mp-red: #f07665;
            --mp-red-soft: rgba(240, 118, 101, 0.14);
            --mp-ink: #e5ebf3;
            --mp-ink-soft: #b2bfd0;
            --mp-muted: #8b9bb0;
            --mp-paper: #181f29;
            --mp-card-bg: #1f2835;
            --mp-paper-dot: rgba(140, 168, 204, 0.14);
            --mp-line: rgba(92, 118, 148, 0.24);
            --mp-border: #313f52;
            --mp-border-strong: #6c839e;
            --mp-tape: rgba(92, 112, 138, 0.55);
            --mp-tape-stripe: rgba(255, 255, 255, 0.1);
            --mp-green: #69c281;
            --mp-purple: #c582e6;
            --mp-orange: #f0a14b;
            --mp-teal: #4bc4ba;
            --mp-brown: #b68d71;
            --mp-danger: #f26464;
            --mp-map-fallback: #1f2e28;
            --mp-compass-bg: rgba(26, 35, 48, 0.9);
            --mp-legend-bg: rgba(31, 40, 53, 0.82);
            --mp-tip-bg: rgba(240, 245, 252, 0.95);
            --mp-tip-text: #161f2b;
        }

        #wcmh-map-root * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
            user-select: none;
            -webkit-user-select: none;
            font-family: var(--mp-font);
        }

        @keyframes mpPopIn {
            from { opacity: 0; transform: translateY(10px) scale(0.97); }
            to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes mpDangerPulse {
            0%, 100% { box-shadow: 0 0 0 0 rgba(209, 73, 63, 0.45); }
            50% { box-shadow: 0 0 0 4px rgba(209, 73, 63, 0); }
        }
        @keyframes mpCardFlash {
            0% { box-shadow: 0 0 0 0 rgba(29, 78, 137, 0.55); transform: scale(1.01); }
            45% { box-shadow: 0 0 0 7px rgba(29, 78, 137, 0.14); transform: scale(1); }
            100% { box-shadow: 0 2px 6px rgba(0, 0, 0, 0.06); transform: scale(1); }
        }

        /* === 外层纸张容器 === */
        #wcmh-map-root .mp-outer {
            position: relative;
            max-width: 556px;
            margin: 0 auto;
            background-color: var(--mp-paper);
            background-image:
                radial-gradient(var(--mp-paper-dot) 1px, transparent 1px),
                linear-gradient(180deg, rgba(255, 255, 255, 0.18) 0%, transparent 18%);
            background-size: 16px 16px, 100% 100%;
            border: 1.5px solid var(--mp-border);
            box-shadow:
                0 18px 44px rgba(0, 0, 0, 0.28),
                0 2px 0 var(--mp-border),
                inset 0 0 0 4px var(--mp-paper),
                inset 0 0 0 5px var(--mp-line);
            border-radius: 12px;
            padding-bottom: 14px;
            color: var(--mp-ink);
            transform: rotate(-0.3deg);
            transition: background-color 0.3s, color 0.3s, border-color 0.3s;
            overflow: visible;
        }

        /* 复古胶带装饰 */
        #wcmh-map-root .mp-tape {
            position: absolute; top: -11px; left: 50%;
            transform: translateX(-50%) rotate(-2.2deg);
            width: 112px; height: 22px;
            background: repeating-linear-gradient(
                -45deg,
                var(--mp-tape),
                var(--mp-tape) 6px,
                var(--mp-tape-stripe) 6px,
                var(--mp-tape-stripe) 10px
            );
            border-left: 1px dashed rgba(0, 0, 0, 0.08);
            border-right: 1px dashed rgba(0, 0, 0, 0.08);
            box-shadow: 0 2px 4px rgba(0, 0, 0, 0.12);
            border-radius: 2px;
            z-index: 12;
            pointer-events: none;
        }
        #wcmh-map-root .mp-tape-r {
            position: absolute; top: 34px; right: -16px;
            transform: rotate(84deg);
            width: 66px; height: 18px;
            background: var(--mp-tape);
            box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
            border-radius: 2px;
            z-index: 12;
            pointer-events: none;
        }

        /* 顶部功能按钮 */
        #wcmh-map-root .mp-theme-btn,
        #wcmh-map-root .mp-close-btn {
            position: absolute; top: 14px;
            background: var(--mp-card-bg);
            border: 1.5px solid var(--mp-border-strong);
            color: var(--mp-ink);
            width: 32px; height: 32px; border-radius: 50%; cursor: pointer;
            display: flex; align-items: center; justify-content: center; font-size: 14px;
            box-shadow: 0 2px 0 rgba(0, 0, 0, 0.14);
            transition: transform 0.2s, background-color 0.2s, color 0.2s, border-color 0.2s;
            z-index: 20;
        }
        #wcmh-map-root .mp-theme-btn { left: 16px; }
        #wcmh-map-root .mp-close-btn { right: 16px; font-weight: 700; }
        #wcmh-map-root .mp-theme-btn:hover { transform: scale(1.08) rotate(14deg); border-color: var(--mp-blue); }
        #wcmh-map-root .mp-close-btn:hover { transform: scale(1.08) rotate(90deg); color: var(--mp-red); border-color: var(--mp-red); }
        #wcmh-map-root .mp-theme-btn:active,
        #wcmh-map-root .mp-close-btn:active { transform: scale(0.94); box-shadow: none; }

        /* 复古邮戳水印 */
        #wcmh-map-root .mp-stamp-mark {
            position: absolute; top: 10px; right: 56px;
            width: 52px; height: 52px; border-radius: 50%;
            border: 1.5px dashed var(--mp-blue);
            color: var(--mp-blue);
            opacity: 0.18;
            display: flex; flex-direction: column; align-items: center; justify-content: center;
            font-size: 0.48rem; font-weight: 800; letter-spacing: 0.8px; line-height: 1.15;
            transform: rotate(14deg);
            pointer-events: none;
        }

        /* 标题头 */
        #wcmh-map-root .mp-header {
            text-align: center;
            padding: 20px 56px 10px;
            position: relative;
            cursor: grab;
        }
        #wcmh-map-root .mp-header:active { cursor: grabbing; }
        #wcmh-map-root .mp-kicker {
            display: inline-block;
            font-size: 0.56rem; font-weight: 800; letter-spacing: 2px;
            color: var(--mp-blue);
            background: var(--mp-blue-soft);
            padding: 2px 9px; border-radius: 999px;
            margin-bottom: 5px;
            text-transform: uppercase;
        }
        #wcmh-map-root .mp-title {
            color: var(--mp-ink);
            font-family: var(--mp-display);
            font-size: 1.24rem; font-weight: 900; letter-spacing: 1.4px;
            border-bottom: 2px solid var(--mp-blue);
            padding-bottom: 3px;
            display: inline-block;
            transition: color 0.3s, border-color 0.3s;
        }
        #wcmh-map-root .mp-subtitle {
            color: var(--mp-red);
            font-size: 0.72rem; font-weight: 700; letter-spacing: 0.8px;
            margin-top: 5px; display: block;
            font-style: italic;
        }

        /* 标签导航 */
        #wcmh-map-root .mp-tabs {
            display: flex; flex-wrap: wrap; gap: 6px;
            justify-content: center;
            padding: 6px 14px 8px;
        }
        #wcmh-map-root .mp-tab {
            padding: 5px 11px;
            font-size: 0.72rem; font-weight: 700;
            border: 1.5px solid var(--mp-border);
            border-radius: 8px;
            color: var(--mp-ink-soft);
            background: var(--mp-card-bg);
            cursor: pointer;
            transition: all 0.18s ease;
            letter-spacing: 0.4px;
            box-shadow: 0 2px 0 rgba(0, 0, 0, 0.06);
        }
        #wcmh-map-root .mp-tab:hover {
            transform: translateY(-2px);
            border-color: var(--mp-blue);
            color: var(--mp-blue);
        }
        #wcmh-map-root .mp-tab.active {
            background: var(--mp-blue);
            border-color: var(--mp-blue);
            color: #fff;
            box-shadow: 0 3px 8px rgba(29, 78, 137, 0.28);
            transform: translateY(-1px);
        }
        #wcmh-map-root .mp-tab-hidden {
            border-style: dashed;
            border-color: var(--mp-danger);
            color: var(--mp-danger);
            opacity: 0.55;
            font-size: 0.66rem;
            letter-spacing: 1.5px;
        }
        #wcmh-map-root .mp-tab-hidden:hover { opacity: 0.95; background: var(--mp-red-soft); }
        #wcmh-map-root .mp-tab-hidden.active {
            opacity: 1;
            background: var(--mp-danger);
            border-color: var(--mp-danger);
            color: #fff;
            box-shadow: 0 3px 10px rgba(198, 54, 54, 0.35);
        }

        #wcmh-map-root .mp-panel { display: none; padding: 6px 14px 4px; }
        #wcmh-map-root .mp-panel.active { display: block; animation: mpPopIn 0.22s ease; }

        /* ==================== 鸟瞰图画布（手绘背景图 4:3 适配） ==================== */
        #wcmh-map-root .mp-map-wrap {
            position: relative;
            width: 100%;
            padding-top: 75%;
            border: 2px solid var(--mp-border-strong);
            border-radius: 10px;
            overflow: hidden;
            margin-bottom: 10px;
            background-color: var(--mp-map-fallback);
            box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.25), 0 4px 14px rgba(0, 0, 0, 0.16);
            transition: border-color 0.3s;
        }
        #wcmh-map-root .mp-map-inner {
            position: absolute; top: 0; left: 0; right: 0; bottom: 0;
        }

        /* 手绘水彩背景图层 + 日夜滤镜适配 */
        #wcmh-map-root .mp-bg-img {
            position: absolute;
            inset: 0;
            background-size: cover;
            background-position: center;
            background-repeat: no-repeat;
            z-index: 0;
            pointer-events: none;
            filter: saturate(1.03) contrast(1.02);
            transition: filter 0.35s ease;
        }
        #wcmh-map-root.dark-mode:not(.has-dark-bg) .mp-bg-img {
            filter: brightness(0.46) contrast(1.14) saturate(0.72) hue-rotate(-10deg);
        }
        #wcmh-map-root.dark-mode.has-dark-bg .mp-bg-img {
            filter: saturate(1.03) contrast(1.02);
        }

        /* 纸张暗角与夜间月光罩层 */
        #wcmh-map-root .mp-bg-tint {
            position: absolute;
            inset: 0;
            z-index: 1;
            pointer-events: none;
            background: radial-gradient(circle at 50% 45%, transparent 62%, rgba(62, 48, 28, 0.14) 100%);
            transition: background 0.35s ease;
        }
        #wcmh-map-root.dark-mode:not(.has-dark-bg) .mp-bg-tint {
            background:
                linear-gradient(180deg, rgba(10, 22, 42, 0.36) 0%, rgba(14, 22, 34, 0.24) 100%),
                radial-gradient(circle at 50% 45%, transparent 55%, rgba(6, 12, 22, 0.48) 100%);
        }
        #wcmh-map-root.dark-mode.has-dark-bg .mp-bg-tint {
            background: radial-gradient(circle at 50% 45%, transparent 62%, rgba(6, 12, 22, 0.24) 100%);
        }

        #wcmh-map-root .mp-ocean-label {
            position: absolute; top: 2.5%; left: 26%;
            color: rgba(255, 255, 255, 0.9);
            font-family: var(--mp-display);
            font-size: 0.68rem; font-style: italic; font-weight: 700;
            letter-spacing: 5px; z-index: 2;
            text-shadow: 0 1px 4px rgba(10, 35, 66, 0.55);
            pointer-events: none;
        }

        /* 区域手写注记 */
        #wcmh-map-root .mp-note {
            position: absolute; z-index: 2;
            font-size: 0.52rem; font-weight: 800;
            color: rgba(34, 48, 63, 0.62);
            background: rgba(251, 246, 235, 0.62);
            padding: 1px 5px;
            border-radius: 4px;
            letter-spacing: 1px;
            pointer-events: none;
        }
        #wcmh-map-root.dark-mode .mp-note {
            color: rgba(229, 235, 243, 0.78);
            background: rgba(18, 26, 38, 0.55);
        }

        /* 精致罗盘 */
        #wcmh-map-root .mp-compass {
            position: absolute; top: 7px; right: 7px;
            width: 34px; height: 34px;
            border: 1.5px solid var(--mp-border-strong);
            border-radius: 50%;
            background: var(--mp-compass-bg);
            display: flex; align-items: center; justify-content: center;
            z-index: 6;
            box-shadow: 0 2px 6px rgba(0, 0, 0, 0.2);
            transition: transform 0.4s cubic-bezier(0.2, 0.9, 0.3, 1.2);
            cursor: default;
        }
        #wcmh-map-root .mp-compass:hover { transform: rotate(22deg) scale(1.06); }

        /* 悬浮预览提示条 */
        #wcmh-map-root .mp-map-tip {
            position: absolute; left: 50%; bottom: 7px;
            transform: translateX(-50%) translateY(6px);
            background: var(--mp-tip-bg);
            color: var(--mp-tip-text);
            padding: 4px 11px;
            border-radius: 999px;
            font-size: 0.66rem; font-weight: 600;
            white-space: nowrap;
            max-width: 92%;
            overflow: hidden;
            text-overflow: ellipsis;
            opacity: 0;
            pointer-events: none;
            z-index: 30;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
            transition: opacity 0.18s ease, transform 0.18s ease;
        }
        #wcmh-map-root .mp-map-tip.visible {
            opacity: 1;
            transform: translateX(-50%) translateY(0);
        }

        /* 地标建筑块（全透明 + 手绘虚线框 + 圆幼体字 + 地图自适应清晰描边） */
        #wcmh-map-root .mp-b {
            position: absolute; z-index: 4;
            display: flex; align-items: center; justify-content: center; flex-direction: column;
            font-family: "寒蝉半圆体", "YouYuan", "幼圆", "STYuanti", "PingFang SC", sans-serif !important;
            font-size: 0.6rem; font-weight: normal; text-align: center; line-height: 1.18;
            padding: 2px 4px;
            cursor: pointer;
            background: transparent;
            border: 1.5px dashed var(--b-border, rgba(30, 58, 95, 0.78));
            border-radius: 9px;
            color: var(--b-ink, #173459);
            text-shadow:
                0 0 3px rgba(255, 252, 245, 0.98),
                0 0 6px rgba(255, 252, 245, 0.94),
                1px 0 0 rgba(255, 252, 245, 0.88),
                -1px 0 0 rgba(255, 252, 245, 0.88),
                0 1px 0 rgba(255, 252, 245, 0.88),
                0 -1px 0 rgba(255, 252, 245, 0.88);
            letter-spacing: 0.3px;
            transition: transform 0.18s cubic-bezier(0.2, 0.9, 0.3, 1.25), background-color 0.18s, box-shadow 0.18s, opacity 0.2s, border-color 0.18s;
        }
        #wcmh-map-root.dark-mode .mp-b {
            text-shadow:
                0 0 4px rgba(10, 16, 26, 0.98),
                0 0 8px rgba(10, 16, 26, 0.92),
                1px 0 1px rgba(10, 16, 26, 0.9),
                -1px 0 1px rgba(10, 16, 26, 0.9),
                0 1px 1px rgba(10, 16, 26, 0.9),
                0 -1px 1px rgba(10, 16, 26, 0.9);
        }
        #wcmh-map-root .mp-b:hover {
            transform: translateY(-2px) scale(1.09);
            z-index: 22;
            background: rgba(255, 253, 247, 0.45);
            border-style: solid;
            box-shadow: 0 4px 12px rgba(20, 32, 48, 0.18);
        }
        #wcmh-map-root.dark-mode .mp-b:hover {
            background: rgba(24, 36, 54, 0.55);
            box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45);
        }
        #wcmh-map-root .mp-b:active { transform: scale(0.96); }
        #wcmh-map-root .mp-b.dimmed { opacity: 0.18; filter: grayscale(0.6); }
        #wcmh-map-root .mp-b.highlighted {
            z-index: 18;
            transform: scale(1.08);
            background: rgba(255, 253, 247, 0.55);
            border-style: solid;
            border-width: 2px;
            box-shadow: 0 4px 12px rgba(20, 32, 48, 0.22);
        }
        #wcmh-map-root.dark-mode .mp-b.highlighted {
            background: rgba(26, 40, 60, 0.62);
            box-shadow: 0 4px 14px rgba(0, 0, 0, 0.5);
        }

        /* 分类自适应色系（日间：高对比深墨水色；夜间：柔亮粉彩色） */
        #wcmh-map-root .mp-b.t-campus  { --b-ink: #123b70; --b-border: rgba(18, 59, 112, 0.78); }
        #wcmh-map-root .mp-b.t-sports  { --b-ink: #17542a; --b-border: rgba(23, 84, 42, 0.78); }
        #wcmh-map-root .mp-b.t-admin   { --b-ink: #573724; --b-border: rgba(87, 55, 36, 0.78); }
        #wcmh-map-root .mp-b.t-arts    { --b-ink: #5c227a; --b-border: rgba(92, 34, 122, 0.78); }
        #wcmh-map-root .mp-b.t-outdoor { --b-ink: #994d05; --b-border: rgba(153, 77, 5, 0.8); }
        #wcmh-map-root .mp-b.t-fringe  { --b-ink: #a61e1e; --b-border: rgba(166, 30, 30, 0.85); animation: mpDangerPulse 3.2s infinite; }
        #wcmh-map-root .mp-b.t-off     { --b-ink: #0c544f; --b-border: rgba(12, 84, 79, 0.8); }
        #wcmh-map-root .mp-b.t-res     { --b-ink: #1a4785; --b-border: rgba(26, 71, 133, 0.8); }
        #wcmh-map-root .mp-b.t-danger  { --b-ink: #a31818; --b-border: rgba(163, 24, 24, 0.88); animation: mpDangerPulse 2.8s infinite; }
        #wcmh-map-root .mp-b.t-beach   { --b-ink: #0a4d70; --b-border: rgba(10, 77, 112, 0.82); }
        #wcmh-map-root .mp-b.t-town    { --b-ink: #664222; --b-border: rgba(102, 66, 34, 0.8); }

        #wcmh-map-root.dark-mode .mp-b.t-campus  { --b-ink: #a8d2ff; --b-border: rgba(138, 192, 255, 0.8); }
        #wcmh-map-root.dark-mode .mp-b.t-sports  { --b-ink: #9ef0b5; --b-border: rgba(126, 224, 154, 0.8); }
        #wcmh-map-root.dark-mode .mp-b.t-admin   { --b-ink: #ebd0bc; --b-border: rgba(224, 186, 158, 0.8); }
        #wcmh-map-root.dark-mode .mp-b.t-arts    { --b-ink: #e4b5ff; --b-border: rgba(212, 154, 245, 0.8); }
        #wcmh-map-root.dark-mode .mp-b.t-outdoor { --b-ink: #ffd18a; --b-border: rgba(248, 192, 108, 0.82); }
        #wcmh-map-root.dark-mode .mp-b.t-fringe  { --b-ink: #ff9c9c; --b-border: rgba(255, 128, 128, 0.88); }
        #wcmh-map-root.dark-mode .mp-b.t-off     { --b-ink: #8ef2ea; --b-border: rgba(110, 224, 215, 0.82); }
        #wcmh-map-root.dark-mode .mp-b.t-res     { --b-ink: #adcfff; --b-border: rgba(145, 190, 255, 0.82); }
        #wcmh-map-root.dark-mode .mp-b.t-danger  { --b-ink: #ff9494; --b-border: rgba(255, 120, 120, 0.9); }
        #wcmh-map-root.dark-mode .mp-b.t-beach   { --b-ink: #8ce4ff; --b-border: rgba(118, 214, 245, 0.85); }
        #wcmh-map-root.dark-mode .mp-b.t-town    { --b-ink: #f0cfa8; --b-border: rgba(226, 186, 140, 0.82); }

        /* 可交互图例栏 */
        #wcmh-map-root .mp-legend {
            display: flex; flex-wrap: wrap; gap: 5px 6px;
            padding: 7px 8px;
            border: 1.5px dashed var(--mp-border);
            border-radius: 8px;
            margin-bottom: 6px;
            justify-content: center;
            background: var(--mp-legend-bg);
            transition: background 0.3s, border-color 0.3s;
        }
        #wcmh-map-root .mp-legend-item {
            display: inline-flex; align-items: center; gap: 4px;
            font-size: 0.65rem; font-weight: 700;
            color: var(--mp-ink-soft);
            padding: 3px 7px;
            border-radius: 999px;
            border: 1px solid transparent;
            cursor: pointer;
            transition: all 0.16s ease;
        }
        #wcmh-map-root .mp-legend-item:hover {
            background: var(--mp-blue-soft);
            color: var(--mp-ink);
        }
        #wcmh-map-root .mp-legend-item.active {
            background: var(--mp-blue);
            color: #fff;
            border-color: var(--mp-blue);
            box-shadow: 0 2px 5px rgba(29, 78, 137, 0.25);
        }
        #wcmh-map-root .mp-legend-dot {
            width: 9px; height: 9px;
            border: 1.5px solid rgba(0, 0, 0, 0.35);
            border-radius: 3px;
            flex-shrink: 0;
        }
        #wcmh-map-root .mp-legend-hint {
            width: 100%;
            text-align: center;
            font-size: 0.58rem;
            color: var(--mp-muted);
            margin-top: 2px;
        }

        /* ==================== 分类与详情卡片 ==================== */
        #wcmh-map-root .mp-category { margin-bottom: 12px; }
        #wcmh-map-root .mp-category-hd {
            display: flex; align-items: center; justify-content: space-between;
            cursor: pointer;
            padding: 7px 11px;
            border-radius: 8px;
            background: var(--mp-blue-soft);
            border-left: 4px solid var(--mp-blue);
            margin-bottom: 8px;
            transition: background 0.2s, transform 0.15s;
        }
        #wcmh-map-root .mp-category-hd:hover { filter: brightness(0.97); }
        #wcmh-map-root .mp-sec-title {
            margin: 0;
            font-size: 0.86rem; font-weight: 800;
            color: var(--mp-ink); letter-spacing: 0.5px;
        }
        #wcmh-map-root .mp-category-arrow {
            font-size: 0.7rem; color: var(--mp-blue); font-weight: 900;
            transition: transform 0.28s;
        }
        #wcmh-map-root .mp-category.expanded .mp-category-arrow { transform: rotate(180deg); }
        #wcmh-map-root .mp-category-body { max-height: 0; overflow: hidden; transition: max-height 0.38s ease; }
        #wcmh-map-root .mp-category.expanded .mp-category-body { max-height: 5000px; }

        #wcmh-map-root .mp-cards { display: flex; flex-direction: column; gap: 8px; }
        #wcmh-map-root .mp-card {
            border: 1.5px solid var(--mp-border);
            border-radius: 9px;
            background: var(--mp-card-bg);
            box-shadow: 0 2px 5px rgba(0, 0, 0, 0.05);
            overflow: hidden;
            transition: border-color 0.2s, box-shadow 0.2s, transform 0.18s;
        }
        #wcmh-map-root .mp-card:hover {
            transform: translateY(-1px);
            border-color: var(--mp-blue);
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.09);
        }
        #wcmh-map-root .mp-card.expanded {
            border-color: var(--mp-blue);
            box-shadow: 0 5px 14px rgba(29, 78, 137, 0.12);
        }
        #wcmh-map-root .mp-card.flash { animation: mpCardFlash 0.85s ease; }

        #wcmh-map-root .mp-card-hd {
            padding: 9px 11px;
            display: flex; align-items: center; gap: 10px;
            cursor: pointer;
            transition: background 0.18s;
        }
        #wcmh-map-root .mp-card.expanded .mp-card-hd {
            border-bottom: 1px dashed var(--mp-line);
        }
        #wcmh-map-root .mp-card-hd:hover { background: var(--mp-blue-soft); }

        #wcmh-map-root .mp-card-icon {
            width: 34px; height: 34px;
            border-radius: 8px;
            background: var(--mp-blue-soft);
            display: flex; align-items: center; justify-content: center;
            font-size: 1.15rem; flex-shrink: 0;
        }
        #wcmh-map-root .mp-card-info { flex: 1; min-width: 0; }
        #wcmh-map-root .mp-card-name { font-size: 0.86rem; font-weight: 800; color: var(--mp-ink); }
        #wcmh-map-root .mp-card-sub { font-size: 0.68rem; color: var(--mp-muted); font-weight: 500; margin-top: 2px; }
        #wcmh-map-root .mp-card-arrow {
            font-size: 0.64rem; color: var(--mp-muted);
            transition: transform 0.25s, color 0.2s; font-weight: 900;
        }
        #wcmh-map-root .mp-card.expanded .mp-card-arrow {
            transform: rotate(180deg); color: var(--mp-blue);
        }

        #wcmh-map-root .mp-card-body {
            max-height: 0; overflow: hidden;
            transition: max-height 0.32s ease, padding 0.22s ease;
            padding: 0 12px;
            font-size: 0.76rem; line-height: 1.72;
            color: var(--mp-ink-soft);
        }
        #wcmh-map-root .mp-card.expanded .mp-card-body { max-height: 900px; padding: 10px 12px 12px; }
        #wcmh-map-root .mp-card-body p { margin-bottom: 8px; }
        #wcmh-map-root .mp-card-body strong { color: var(--mp-red); }

        /* 印章式标签 */
        #wcmh-map-root .mp-tag {
            display: inline-block;
            padding: 2px 8px;
            font-size: 0.62rem; font-weight: 700;
            border: 1px solid;
            border-radius: 999px;
            margin: 2px 4px 2px 0;
        }
        #wcmh-map-root .mp-tag.safe   { color: var(--mp-green);  border-color: var(--mp-green);  background: rgba(44, 115, 66, 0.08); }
        #wcmh-map-root .mp-tag.warn   { color: var(--mp-orange); border-color: var(--mp-orange); background: rgba(201, 107, 23, 0.09); }
        #wcmh-map-root .mp-tag.danger { color: var(--mp-danger); border-color: var(--mp-danger); background: rgba(198, 54, 54, 0.09); }
        #wcmh-map-root .mp-tag.social { color: var(--mp-blue);   border-color: var(--mp-blue);   background: var(--mp-blue-soft); }
        #wcmh-map-root .mp-tag.nsfw   { color: var(--mp-purple); border-color: var(--mp-purple); background: rgba(111, 53, 140, 0.09); }

        /* 按钮排版 */
        #wcmh-map-root .mp-play-list {
            display: flex; flex-wrap: wrap; gap: 6px;
            margin-top: 9px;
            padding-top: 8px;
            border-top: 1px dashed var(--mp-line);
        }
        #wcmh-map-root .mp-play-btn {
            display: inline-flex; align-items: center; gap: 3px;
            padding: 4px 10px;
            font-size: 0.68rem; font-weight: 700;
            color: var(--mp-purple);
            background: rgba(111, 53, 140, 0.07);
            border: 1.5px solid var(--mp-purple);
            border-radius: 6px;
            cursor: pointer; transition: all 0.16s;
        }
        #wcmh-map-root .mp-play-btn:hover { background: var(--mp-purple); color: #fff; transform: translateY(-1px); }
        #wcmh-map-root .mp-play-btn:active { transform: translateY(1px); }
        #wcmh-map-root .mp-play-btn.night {
            color: var(--mp-orange);
            border-color: var(--mp-orange);
            background: rgba(201, 107, 23, 0.08);
        }
        #wcmh-map-root .mp-play-btn.night:hover { background: var(--mp-orange); color: #fff; }

        #wcmh-map-root .mp-move-btn {
            display: inline-flex; align-items: center; gap: 4px;
            margin-top: 10px;
            padding: 6px 14px;
            font-size: 0.72rem; font-weight: 700;
            color: #fff;
            background: var(--mp-blue);
            border: none; border-radius: 7px; cursor: pointer;
            box-shadow: 0 2px 0 rgba(0, 0, 0, 0.2);
            transition: all 0.18s;
            float: right;
        }
        #wcmh-map-root .mp-move-btn:hover { background: var(--mp-red); transform: translateY(-1px); box-shadow: 0 3px 8px rgba(201, 74, 56, 0.3); }
        #wcmh-map-root .mp-move-btn:active { transform: translateY(1px); box-shadow: none; }
        #wcmh-map-root .mp-move-btn.adult-btn { background: var(--mp-danger); }
        #wcmh-map-root .mp-move-btn.adult-btn:hover { background: var(--mp-purple); }

        /* 页脚 */
        #wcmh-map-root .mp-footer {
            text-align: center;
            padding: 10px 14px 4px;
            font-size: 0.64rem;
            color: var(--mp-muted);
            font-weight: 600;
            font-style: italic;
            border-top: 1px dashed var(--mp-line);
            margin: 10px 14px 0;
            line-height: 1.6;
        }

        /* 隐藏海滩顶部提示条 */
        #wcmh-map-root .mp-alder-banner {
            text-align: center;
            padding: 8px 12px;
            font-size: 0.7rem;
            color: var(--mp-danger);
            font-weight: 700;
            font-style: italic;
            background: var(--mp-red-soft);
            border: 1.5px dashed var(--mp-danger);
            border-radius: 8px;
            margin-bottom: 12px;
        }

        @media (max-width: 500px) {
            #wcmh-map-root .mp-b { font-size: 0.45rem; padding: 1px 2px; border-radius: 5px; }
            #wcmh-map-root .mp-tab { font-size: 0.66rem; padding: 4px 8px; }
            #wcmh-map-root .mp-title { font-size: 1.06rem; }
            #wcmh-map-root .mp-stamp-mark { display: none; }
        }
    `;
    shadow.appendChild(style);

    let isWidgetVisible = true;

    // ==================== DOM ====================
    const root = targetDocument.createElement('div');
    root.className = 'mf-root ' + (isDarkMode ? 'dark' : 'light');
    shadow.appendChild(root);

    const overlay = targetDocument.createElement('div');
    overlay.className = 'mf-overlay';
    overlay.innerHTML = `
        <div id="wcmh-map-root" class="${isDarkMode ? 'dark-mode' : ''}">
<div class="mp-outer" id="mp-outer-scroll">
  <div class="mp-tape"></div>
  <div class="mp-tape-r"></div>
  <div class="mp-stamp-mark"><span>WCMH</span><span>EST.1985</span><span>CA</span></div>
  <button class="mp-theme-btn" title="切换日夜模式"></button>
  <button class="mp-close-btn" title="关闭地图">✕</button>

  <div class="mp-header">
    <span class="mp-kicker">West Coast Marine High · Field Guide</span><br>
    <span class="mp-title">\u{1F988} WCMH Campus Map</span>
    <span class="mp-subtitle">— 如果你迷路了，看这里准没错 —</span>
  </div>

  <div class="mp-tabs" id="mp-tabs">
    <button class="mp-tab active" data-p="overview" data-act="tab" data-a="overview">\u{1F5FA}\uFE0F 鸟瞰图</button>
    <button class="mp-tab" data-p="campus" data-act="tab" data-a="campus">\u{1F3EB} 校内</button>
    <button class="mp-tab" data-p="offcampus" data-act="tab" data-a="offcampus">\u{1F334} 校外</button>
    <button class="mp-tab" data-p="town" data-act="tab" data-a="town">\u{1F3D8}\uFE0F 小镇</button>
    <button class="mp-tab" data-p="residential" data-act="tab" data-a="residential">\u{1F3E0} 住宅</button>
    <button class="mp-tab mp-tab-hidden" data-p="alder" data-act="tab" data-a="alder" title="你确定要去那里吗？">\u{1F51E} · · ·</button>
  </div>

  <!-- ======== 鸟瞰图 ======== -->
  <div class="mp-panel active" id="p-overview">
    <div class="mp-map-wrap">
      <div class="mp-map-inner">
        <!-- 手绘水彩地图背景 -->
        <div class="mp-bg-img" id="mp-bg-img"></div>
        <div class="mp-bg-tint"></div>

        <div class="mp-ocean-label">～ PACIFIC · 太平洋 ～</div>
        <div class="mp-compass" title="北">
          <svg viewBox="0 0 36 36" width="26" height="26" aria-hidden="true">
            <polygon points="18,3 21.5,16 18,13.5 14.5,16" fill="var(--mp-red)"/>
            <polygon points="18,33 21.5,20 18,22.5 14.5,20" fill="var(--mp-ink)" opacity="0.55"/>
            <polygon points="3,18 15,15.5 13,18 15,20.5" fill="var(--mp-ink)" opacity="0.35"/>
            <polygon points="33,18 21,15.5 23,18 21,20.5" fill="var(--mp-ink)" opacity="0.35"/>
            <circle cx="18" cy="18" r="2.2" fill="var(--mp-paper)" stroke="var(--mp-ink)" stroke-width="1.2"/>
          </svg>
        </div>

        <!-- 海岸线地标（精准对齐盐溪海滩、双区码头、灯塔与奥尔德海湾） -->
        <div class="mp-b t-beach" data-act="block" data-a="offcampus" data-b="o-beach" style="top:15%;left:4%;width:21%;height:8%;">\u{1F3D6} 盐溪海滩</div>
        <div class="mp-b t-off" data-act="block" data-a="offcampus" data-b="o-dock" style="top:15%;left:43%;width:16%;height:12%;">⚓ 码头</div>
        <div class="mp-b t-danger" data-act="block" data-a="offcampus" data-b="o-lighthouse" style="top:12%;left:64.5%;width:13%;height:7.5%;">\u{1F3DA} 废弃灯塔</div>
        <div class="mp-b t-danger" data-act="tab" data-a="alder" data-tip="Clothing-Optional · 隐藏海岸线" style="top:11.5%;left:79.5%;width:16.5%;height:8%;">\u{1F51E} 奥尔德海滩</div>

        <!-- 海风丘与崖顶设施（对齐左上高尔夫俱乐部、崖边教堂、深蓝酒廊与泳池别墅区） -->
        <div class="mp-b t-off" data-act="block" data-a="offcampus" data-b="o-club" style="top:25.5%;left:1.5%;width:14.5%;height:11%;">⛳ 乡村俱乐部</div>
        <div class="mp-b t-town" data-act="block" data-a="town" data-b="t-church-h" style="top:28.5%;left:17%;width:9.5%;height:5.5%;font-size:0.48rem;">⛪ 高级教堂</div>
        <div class="mp-b t-off" data-act="block" data-a="offcampus" data-b="o-lounge" style="top:33%;left:27%;width:10.5%;height:5.5%;font-size:0.48rem;">\u{1F942} 深蓝酒廊</div>
        <div class="mp-b t-res" data-act="block" data-a="residential" data-b="r-sea" style="top:39.5%;left:11.5%;width:22.5%;height:18.5%;">\u{1F3E1} 海风丘</div>

        <!-- WCMH 校园核心（精准对齐主楼、行政连廊、中庭、礼堂、食堂与旧校舍；鸟瞰图已移除美术教室） -->
        <div class="mp-b t-outdoor" data-act="block" data-a="campus" data-b="c-roof" style="top:37%;left:48.5%;width:9.5%;height:4.5%;">☁ 天台</div>
        <div class="mp-b t-campus" data-act="block" data-a="campus" data-b="c-hall" style="top:42%;left:43%;width:17%;height:8%;">\u{1F4DA} 主教学楼</div>
        <div class="mp-b t-admin" data-act="block" data-a="campus" data-b="c-admin-office" style="top:39.5%;left:61%;width:7.5%;height:5.5%;font-size:0.48rem;">\u{1F3DB} 行政楼</div>
        <div class="mp-b t-admin" data-act="block" data-a="campus" data-b="c-council" style="top:45.5%;left:61%;width:7.5%;height:5%;font-size:0.48rem;">\u{1F4CB} 学生会</div>
        <div class="mp-b t-arts" data-act="block" data-a="campus" data-b="c-audi-stage" style="top:51.5%;left:41.5%;width:8.5%;height:8.5%;">\u{1F3AD} 礼堂</div>
        <div class="mp-b t-outdoor" data-act="block" data-a="campus" data-b="c-quad" style="top:50.5%;left:50%;width:10%;height:10%;">\u{1F33F} 中庭广场</div>
        <div class="mp-b t-campus" data-act="block" data-a="campus" data-b="c-cafe" style="top:52%;left:60.5%;width:8.5%;height:8%;">\u{1F37D} 食堂</div>
        <div class="mp-b t-fringe" data-act="block" data-a="campus" data-b="c-wc" style="top:62%;left:48.5%;width:10.5%;height:4.8%;font-size:0.48rem;">\u{1F6AB} 废弃厕所</div>
        <div class="mp-b t-fringe" data-act="block" data-a="campus" data-b="c-pool" style="top:62%;left:59.5%;width:10.5%;height:4.8%;font-size:0.48rem;">\u{1F3CA} 废弃泳池</div>
        <div class="mp-b t-fringe" data-act="block" data-a="campus" data-b="c-boiler" style="top:67.5%;left:53.5%;width:11%;height:4.5%;font-size:0.48rem;">⚠ 锅炉房</div>

        <!-- 体育设施区与东侧停车场（精准对齐田径场、红土棒球场、六片网球场、体育馆、玻璃泳馆与东停车场） -->
        <div class="mp-b t-sports" data-act="block" data-a="campus" data-b="c-archery" style="top:23.8%;left:68.5%;width:10%;height:4.8%;font-size:0.5rem;">\u{1F3F9} 射箭场</div>
        <div class="mp-b t-sports" data-act="block" data-a="campus" data-b="c-field" style="top:29%;left:69.5%;width:21.5%;height:13.5%;">⚽ 室外运动场</div>
        <div class="mp-b t-sports" data-act="block" data-a="campus" data-b="c-baseball" style="top:44%;left:69.5%;width:10%;height:8.5%;">⚾ 棒球场</div>
        <div class="mp-b t-sports" data-act="block" data-a="campus" data-b="c-tennis" style="top:53.5%;left:70%;width:10%;height:11.5%;">\u{1F3BE} 网球场</div>
        <div class="mp-b t-sports" data-act="block" data-a="campus" data-b="c-gym" style="top:44%;left:80.5%;width:10%;height:6.5%;">\u{1F3DF} 体育馆</div>
        <div class="mp-b t-sports" data-act="block" data-a="campus" data-b="c-swim" style="top:51.5%;left:81.5%;width:9.5%;height:10.5%;">\u{1F3CA} 游泳中心</div>
        <div class="mp-b t-outdoor" data-act="block" data-a="campus" data-b="c-park" style="top:40%;left:91.5%;width:7.5%;height:21%;">\u{1F17F} 停车场</div>

        <!-- 小镇、林登道与商业区（精准对齐左下联排、商业街、爱尔兰酒吧、购物中心、图书馆、教堂、农贸市场、冰场与救助站） -->
        <div class="mp-b t-res" data-act="block" data-a="residential" data-b="r-lin" style="top:64%;left:3.5%;width:16%;height:18%;">\u{1F3D8} 林登道</div>
        <div class="mp-b t-off" data-act="block" data-a="offcampus" data-b="o-pub" style="top:87%;left:16.5%;width:11.5%;height:6.5%;font-size:0.48rem;">\u{1F37A} 爱尔兰酒吧</div>
        <div class="mp-b t-town" data-act="block" data-a="town" data-b="t-diner" style="top:63.5%;left:22%;width:10.5%;height:6%;font-size:0.48rem;">\u{1F35F} 复古餐厅</div>
        <div class="mp-b t-off" data-act="block" data-a="offcampus" data-b="o-st" style="top:71%;left:20.5%;width:11%;height:14%;">\u{1F6CD} 商业街</div>
        <div class="mp-b t-off" data-act="block" data-a="offcampus" data-b="o-mall" style="top:68%;left:33%;width:15%;height:12%;">\u{1F3EC} 购物中心</div>
        <div class="mp-b t-town" data-act="block" data-a="town" data-b="t-lib" style="top:85.5%;left:28.5%;width:9.5%;height:8%;font-size:0.48rem;">\u{1F4DA} 图书馆</div>
        <div class="mp-b t-town" data-act="block" data-a="town" data-b="t-church" style="top:83.5%;left:38.5%;width:8%;height:10%;font-size:0.48rem;">⛪ 教堂</div>
        <div class="mp-b t-town" data-act="block" data-a="town" data-b="t-market" style="top:85.5%;left:47%;width:7.8%;height:8%;font-size:0.46rem;">\u{1F955} 农贸市场</div>
        <div class="mp-b t-off" data-act="block" data-a="offcampus" data-b="o-skate" style="top:76.5%;left:50.5%;width:10.5%;height:8%;">\u{1F3D2} 冰场</div>
        <div class="mp-b t-town" data-act="block" data-a="town" data-b="t-shelter" style="top:87%;left:55.2%;width:8.5%;height:7%;font-size:0.48rem;">\u{1F43E} 救助站</div>

        <!-- 棕榈庭、旅馆带与废弃停车场（精准对齐右下公寓群、旅馆带与杂草停车场） -->
        <div class="mp-b t-res" data-act="block" data-a="residential" data-b="r-palm" style="top:67%;left:66%;width:30%;height:14.5%;">\u{1F3E2} 棕榈庭</div>
        <div class="mp-b t-danger" data-act="block" data-a="offcampus" data-b="o-motel" style="top:83%;left:66%;width:30%;height:5.8%;">\u{1F3E8} 汽车旅馆带</div>
        <div class="mp-b t-danger" data-act="block" data-a="offcampus" data-b="o-lot" style="top:89.5%;left:66%;width:30%;height:8.5%;">\u{1F480} 废弃停车场</div>

        <div class="mp-map-tip" id="mp-map-tip"></div>
      </div>
    </div>
    <div class="mp-legend" id="mp-legend">
      <div class="mp-legend-item" data-filter="t-campus"><div class="mp-legend-dot" style="background:#2b65ad;"></div>教学</div>
      <div class="mp-legend-item" data-filter="t-sports"><div class="mp-legend-dot" style="background:#3e8e55;"></div>体育</div>
      <div class="mp-legend-item" data-filter="t-admin"><div class="mp-legend-dot" style="background:#7d5b47;"></div>行政</div>
      <div class="mp-legend-item" data-filter="t-arts"><div class="mp-legend-dot" style="background:#8648a6;"></div>文艺</div>
      <div class="mp-legend-item" data-filter="t-outdoor"><div class="mp-legend-dot" style="background:#de8c2b;"></div>户外</div>
      <div class="mp-legend-item" data-filter="t-fringe,t-danger"><div class="mp-legend-dot" style="background:#c23636;border-style:dashed;"></div>危险</div>
      <div class="mp-legend-item" data-filter="t-off,t-beach"><div class="mp-legend-dot" style="background:#27857e;"></div>校外</div>
      <div class="mp-legend-item" data-filter="t-town"><div class="mp-legend-dot" style="background:#99724d;"></div>小镇</div>
      <div class="mp-legend-item" data-filter="t-res"><div class="mp-legend-dot" style="background:#3b71b8;"></div>住宅</div>
      <div class="mp-legend-hint">点击图例可高亮对应分类 · 点击任意建筑查看详情</div>
    </div>
  </div>

  <!-- ======== 校内 ======== -->
  <div class="mp-panel" id="p-campus">
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F4DA} 主教学楼</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="c-hall"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F6B6}</span><div class="mp-card-info"><div class="mp-card-name">教室走廊</div><div class="mp-card-sub">两侧靠墙金属储物柜</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>课间聚集地，视线开阔。</p><div><span class="mp-tag safe">无死角监控</span><span class="mp-tag social">社交热区</span></div><button class="mp-move-btn" data-act="move" data-a="教室走廊">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-class"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3EB}</span><div class="mp-card-info"><div class="mp-card-name">普通教室</div><div class="mp-card-sub">阶梯座位·单人课桌</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>阶梯式座位或单人课桌组合，配有黑板与投影设备。课间门通常开着，备课时间偶有教师独处。</p><div><span class="mp-tag safe">正常区域</span></div><button class="mp-move-btn" data-act="move" data-a="普通教室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-lab"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F9EA}</span><div class="mp-card-info"><div class="mp-card-name">科学实验室</div><div class="mp-card-sub">二、三层西侧·物化生专用</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>分为物理、化学、生物专用教室，配备实验台、水槽、通风橱与器材柜。课余时间由对应学科教师上锁管理。</p><div><span class="mp-tag safe">课余上锁</span><span class="mp-tag warn">教师管辖</span></div><button class="mp-move-btn" data-act="move" data-a="科学实验室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-restroom"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F6BB}</span><div class="mp-card-info"><div class="mp-card-name">卫生间</div><div class="mp-card-sub">各层走廊拐角·高频使用</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>全校日常高频使用，内部无监控。女厕为课间补妆、交换八卦与争吵冲突高发地；男厕上课期间常有逃课学生聚集（尤其是橄榄球队核心成员）。</p><div><span class="mp-tag warn">内部无监控</span><span class="mp-tag social">八卦冲突</span></div><button class="mp-move-btn" data-act="move" data-a="卫生间">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-lib"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F4D6}</span><div class="mp-card-info"><div class="mp-card-name">图书馆</div><div class="mp-card-sub">一层东侧走廊尽头</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>分为借阅区、自习桌区与高耸书架区。书架深处光线较暗，历史文献区等边缘书架后方存在监控死角。</p><div><span class="mp-tag warn">边缘书架死角</span><span class="mp-tag nsfw">隐秘越界</span></div><button class="mp-move-btn" data-act="move" data-a="图书馆">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-seminar"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F5E3}</span><div class="mp-card-info"><div class="mp-card-name">旧研讨室</div><div class="mp-card-sub">图书馆边缘独立隔间</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>辩论队专属据点，关门后隔音出色，常用于队内闭门会议或私密谈判。</p><div><span class="mp-tag safe">隔音出色</span><span class="mp-tag warn">闭门谈判</span></div><button class="mp-move-btn" data-act="move" data-a="旧研讨室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F3DF} 体育设施区</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="c-gym"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3C0}</span><div class="mp-card-info"><div class="mp-card-name">室内体育馆</div><div class="mp-card-sub">标准木地板球场·折叠看台</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>篮球队与女子排球队主要训练场地，常因场地排期发生摩擦。附带器材室，并连接男女更衣室与淋浴间。</p><div><span class="mp-tag safe">开阔</span><span class="mp-tag social">排期摩擦</span></div><button class="mp-move-btn" data-act="move" data-a="室内体育馆">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-equip"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3C8}</span><div class="mp-card-info"><div class="mp-card-name">器材室</div><div class="mp-card-sub">体育馆附带</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>空间狭窄，堆满器材与软垫。门内锁外不开，充斥沉闷橡胶味。</p><div><span class="mp-tag danger">内部反锁</span><span class="mp-tag nsfw">闭嘴交易区</span></div><button class="mp-move-btn" data-act="move" data-a="器材室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-locker"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F6BF}</span><div class="mp-card-info"><div class="mp-card-name">更衣室与淋浴间</div><div class="mp-card-sub">连接体育馆</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>水雾弥漫，无监控覆盖，霸凌与秘密交易等事件频发。</p><div><span class="mp-tag danger">无监控</span><span class="mp-tag nsfw">高危事件</span></div><button class="mp-move-btn" data-act="move" data-a="更衣室与淋浴间">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-swim"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3CA}\u200D\u2642\uFE0F</span><div class="mp-card-info"><div class="mp-card-name">室内游泳中心</div><div class="mp-card-sub">紧邻体育馆·八泳道恒温池</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>独立玻璃幕墙建筑，游泳队专属领地。附设无监控更衣室与独立泳装试穿隔间；看台下方器材存放区及独立淋浴间存在监控死角。</p><div><span class="mp-tag warn">试穿隔间无监控</span><span class="mp-tag nsfw">看台下死角</span></div><button class="mp-move-btn" data-act="move" data-a="室内游泳中心">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-field"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">⚽</span><div class="mp-card-info"><div class="mp-card-name">室外运动场</div><div class="mp-card-sub">田径跑道·橄榄球草坪·看台</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>环形田径跑道与橄榄球草坪（啦啦队常在边缘排练）。大型露天金属看台下方结构交错、光线昏暗，常有学生在此藏匿物品或逃课。</p><div><span class="mp-tag safe">开阔区域</span><span class="mp-tag warn">看台下方藏匿</span></div><button class="mp-move-btn" data-act="move" data-a="室外运动场">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-archery"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3F9}</span><div class="mp-card-info"><div class="mp-card-name">室外射箭场</div><div class="mp-card-sub">运动场北侧外缘·近旧校舍</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>由老校友出资建成，设有防护网与简易箭靶区，弓箭社专属训练场地。位置偏僻、人迹罕至，非社团训练时间几乎无人经过。</p><div><span class="mp-tag safe">弓箭社领地</span><span class="mp-tag warn">偏僻少人</span></div><button class="mp-move-btn" data-act="move" data-a="室外射箭场">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-baseball"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">⚾</span><div class="mp-card-info"><div class="mp-card-name">棒球场</div><div class="mp-card-sub">运动场西侧·含击球笼</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>红土内野、草坪外野与铁丝网击球笼，棒球队专属领地。两侧半下沉式球员休息区(Dugout)视线低于地平面，外部难以观察内部情况。</p><div><span class="mp-tag safe">专属领地</span><span class="mp-tag warn">半下沉死角</span></div><button class="mp-move-btn" data-act="move" data-a="棒球场">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-tennis"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3BE}</span><div class="mp-card-info"><div class="mp-card-name">网球中心</div><div class="mp-card-sub">六块标准硬地·绿色防风网</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>网球队活动区，场边设有带遮阳棚的长椅与单独储物柜。视野开阔，但高耸的绿色防风网能有效阻挡校道视线。</p><div><span class="mp-tag safe">视野开阔</span><span class="mp-tag warn">防风网遮挡</span></div><button class="mp-move-btn" data-act="move" data-a="网球中心">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F3DB} 生活与行政区</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="c-cafe"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F37D}</span><div class="mp-card-info"><div class="mp-card-name">食堂</div><div class="mp-card-sub">独立建筑·容纳约600人</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>中心长桌(顶层)→靠窗(中层)→角落(边缘)，阶级分化清晰可见。监控覆盖全面，但噪音很大，适合掩盖私密对话。</p><div><span class="mp-tag safe">全面监控</span><span class="mp-tag social">阶级领地</span></div><button class="mp-move-btn" data-act="move" data-a="食堂">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-clinic"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3E5}</span><div class="mp-card-info"><div class="mp-card-name">医务室</div><div class="mp-card-sub">行政区一楼靠后门</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>磨砂玻璃木门，内有隔帘且可从内部反锁。等候区有监控，诊疗区无监控；后门通向行政楼外侧草坪，可绕过主走廊离开。</p><div><span class="mp-tag warn">内部无监控</span><span class="mp-tag nsfw">隔帘后私密</span></div><button class="mp-move-btn" data-act="move" data-a="医务室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-psy"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F6CB}</span><div class="mp-card-info"><div class="mp-card-name">心理咨询室</div><div class="mp-card-sub">医务室左侧小房·仅一三五开放</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>门挂Counseling小牌，内设软椅与白噪音发生器。门可反锁、无监控，正常说话传不出去，但哭喊声能被诊疗区听到。</p><div><span class="mp-tag warn">无监控</span><span class="mp-tag nsfw">越界信任</span></div><button class="mp-move-btn" data-act="move" data-a="心理咨询室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-council"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F4CB}</span><div class="mp-card-info"><div class="mp-card-name">学生会办公室</div><div class="mp-card-sub">主教学楼二层·紧邻行政区连廊</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>有独立门禁，配打印机与小型会议桌，顶层精英行政据点，社团预算审批与权力交易处。</p><div><span class="mp-tag safe">门禁管控</span><span class="mp-tag social">权力中心</span></div><button class="mp-move-btn" data-act="move" data-a="学生会办公室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-admin-office"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">☕</span><div class="mp-card-info"><div class="mp-card-name">教职工休息室</div><div class="mp-card-sub">行政区一楼</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>内设沙发、咖啡机与茶水台，午休或课间偶有教职工独处。室内无监控，但随时可能有人推门进入；18:00后基本清空。</p><div><span class="mp-tag warn">室内无监控</span><span class="mp-tag nsfw">随时有人推门</span></div><button class="mp-move-btn" data-act="move" data-a="教职工休息室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-guard"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F511}</span><div class="mp-card-info"><div class="mp-card-name">门卫值班室</div><div class="mp-card-sub">行政区一楼</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>监控调取处，掌握全校钥匙。</p><div><span class="mp-tag safe">正常区域</span></div><button class="mp-move-btn" data-act="move" data-a="门卫值班室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-principal"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F454}</span><div class="mp-card-info"><div class="mp-card-name">校长室</div><div class="mp-card-sub">行政区二楼</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>压丑闻、见权贵的终极决策地。</p><div><span class="mp-tag safe">高层领地</span><span class="mp-tag warn">室内无监控</span></div><button class="mp-move-btn" data-act="move" data-a="校长室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-vp"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F5C2}</span><div class="mp-card-info"><div class="mp-card-name">副校长办公室</div><div class="mp-card-sub">行政区二楼</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>实际掌控校园日常运转，享受权力和奉承。</p><div><span class="mp-tag safe">高层领地</span><span class="mp-tag warn">室内无监控</span></div><button class="mp-move-btn" data-act="move" data-a="副校长办公室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-dean"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">⚖</span><div class="mp-card-info"><div class="mp-card-name">教导主任办公室</div><div class="mp-card-sub">行政区二楼</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>纪律处分、警告谈话地点。</p><div><span class="mp-tag safe">高压区域</span></div><button class="mp-move-btn" data-act="move" data-a="教导主任办公室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-counselor"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F393}</span><div class="mp-card-info"><div class="mp-card-name">升学顾问办公室</div><div class="mp-card-sub">行政区二楼</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>掌握推荐信撰写权。</p><div><span class="mp-tag warn">室内无监控</span></div><button class="mp-move-btn" data-act="move" data-a="升学顾问办公室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-sro"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F693}</span><div class="mp-card-info"><div class="mp-card-name">SRO驻点办公室</div><div class="mp-card-sub">行政区二楼</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>驻校警察办公室，执法与违禁品没收处。</p><div><span class="mp-tag safe">警力驻扎</span></div><button class="mp-move-btn" data-act="move" data-a="SRO驻点办公室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-archive"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F4E6}</span><div class="mp-card-info"><div class="mp-card-name">没收品仓库</div><div class="mp-card-sub">行政区二楼走廊尽头</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>原为旧杂物储藏室，被教导主任征用并更换新锁。存放所有被没收的违禁品，仅教导主任和纪律协调员持有钥匙。</p><div><span class="mp-tag danger">专属门禁</span><span class="mp-tag warn">违禁品集中地</span><span class="mp-tag nsfw">密闭独处</span></div><button class="mp-move-btn" data-act="move" data-a="没收品仓库">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-old-archive"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F5C4}\uFE0F</span><div class="mp-card-info"><div class="mp-card-name">旧档案室</div><div class="mp-card-sub">行政区地下一层</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>空间狭窄闷热、通风差、无监控，堆满历年纸质档案与废弃文件箱，常用于罚学生留堂整理或教职工私下调档。</p><div><span class="mp-tag danger">地下无监控</span><span class="mp-tag nsfw">留堂密闭</span></div><button class="mp-move-btn" data-act="move" data-a="旧档案室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F3A8} 文艺与专用教室区</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="c-audi-stage"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3AD}</span><div class="mp-card-info"><div class="mp-card-name">大礼堂舞台与观众区</div><div class="mp-card-sub">独立建筑·阶梯座椅</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>戏剧社排练、舞会与动员大会场地。</p><div><span class="mp-tag safe">活动场地</span></div><button class="mp-move-btn" data-act="move" data-a="大礼堂舞台">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-audi-back"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1FA9E}</span><div class="mp-card-info"><div class="mp-card-name">大礼堂后台</div><div class="mp-card-sub">化妆间·储物间</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>光线昏暗，非演出无人管。戏剧社自由进出换装。</p><div><span class="mp-tag danger">无人管理</span><span class="mp-tag nsfw">戏服换装区</span></div><button class="mp-move-btn" data-act="move" data-a="大礼堂后台">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-art"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3A8}</span><div class="mp-card-info"><div class="mp-card-name">美术教室</div><div class="mp-card-sub">一层西侧走廊尽头</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>带厚窗帘，位置偏僻。美术社和边缘群体放学后常驻。</p><div><span class="mp-tag social">边缘据点</span><span class="mp-tag nsfw">画室隐秘</span></div><button class="mp-move-btn" data-act="move" data-a="美术教室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-music"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3B9}</span><div class="mp-card-info"><div class="mp-card-name">音乐教室</div><div class="mp-card-sub">一层文艺走廊中段</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>墙壁覆有隔音海绵，门带双层玻璃。包含乐器储藏室，空间局促且隔音出色。</p><div><span class="mp-tag safe">乐队排练</span><span class="mp-tag nsfw">储藏室隔音</span></div><button class="mp-move-btn" data-act="move" data-a="音乐教室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-media"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F4F0}</span><div class="mp-card-info"><div class="mp-card-name">校园媒体与年鉴编辑室</div><div class="mp-card-sub">主教学楼三层</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>与摄影社共享部分资料与人手，室内摆放排版电脑、样刊架、采访录音设备与投稿箱。年鉴主编及校园媒体整理全校影像的据点。</p><div><span class="mp-tag safe">社团据点</span><span class="mp-tag social">影像情报</span></div><button class="mp-move-btn" data-act="move" data-a="校园媒体与年鉴编辑室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-darkroom"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F4F8}</span><div class="mp-card-info"><div class="mp-card-name">摄影暗房</div><div class="mp-card-sub">旧校舍地下一层·无窗隔间</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>摄影社洗底片专属区域，钥匙由社内保管。工作时只亮红灯，弥漫显影液气味；门须从内部反锁防漏光，无监控，高度隐蔽的合法独处空间。</p><div><span class="mp-tag danger">内部反锁</span><span class="mp-tag nsfw">无监控隐蔽</span></div><button class="mp-move-btn" data-act="move" data-a="摄影暗房">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-radio"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F4FB}</span><div class="mp-card-info"><div class="mp-card-name">广播室 (STS)</div><div class="mp-card-sub">主教学楼二楼东侧走廊尽头</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>门常年上锁，隔音处理粗糙。午休匿名点歌是表白、公开羞辱与传暗号的核心渠道；放学后走廊清空，反锁即成私密空间。</p><div><span class="mp-tag warn">内部反锁</span><span class="mp-tag nsfw">放学后私密</span></div><button class="mp-move-btn" data-act="move" data-a="广播室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-pc"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F4BB}</span><div class="mp-card-info"><div class="mp-card-name">计算机机房</div><div class="mp-card-sub">主教学楼三层·极客领地</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>配备三排高配台式机与大型打印机。上课时间由教师刷卡开门，非上课时间极客可全天候自由进出；教职工也可借处理课件或打印刷卡进入。</p><div><span class="mp-tag safe">极客据点</span><span class="mp-tag warn">刷卡进出</span></div><button class="mp-move-btn" data-act="move" data-a="计算机机房">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F333} 校园户外区</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="c-quad"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F33F}</span><div class="mp-card-info"><div class="mp-card-name">中庭广场与中央草坪 (The Quad)</div><div class="mp-card-sub">教学楼·食堂·体育区中心地带</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>连接全校主要人流通道，分布大片草坪、露天长桌椅、食堂外侧零食窗口(Snack Bar)与成排自动贩卖机。短课间与午休的核心社交及用餐分流区，也是社团招新、公开告白与舞会吹风的常见地点。</p><div><span class="mp-tag safe">视线开阔</span><span class="mp-tag social">核心社交区</span></div><button class="mp-move-btn" data-act="move" data-a="中庭广场与中央草坪">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-roof"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">☁</span><div class="mp-card-info"><div class="mp-card-name">天台</div><div class="mp-card-sub">主教学楼顶层</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>独行侠独处与混混午休抽烟据点。无监控，铁门常年虚掩，被风吹关后有概率自动锁死。</p><div><span class="mp-tag danger">无监控</span><span class="mp-tag nsfw">意外反锁</span></div><button class="mp-move-btn" data-act="move" data-a="天台">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-park"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F17F}</span><div class="mp-card-info"><div class="mp-card-name">露天停车场</div><div class="mp-card-sub">校园东侧·紧邻体育区</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>师生混停，入口单监控、内部无覆盖，放学后混混聚集。体育馆后墙与停车场之间有一条无监控窄巷。</p><div><span class="mp-tag warn">内部盲区</span></div><button class="mp-move-btn" data-act="move" data-a="露天停车场">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-boiler"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">⚠</span><div class="mp-card-info"><div class="mp-card-name">旧锅炉房后巷</div><div class="mp-card-sub">旧校舍背面·紧邻校园围栏</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>锅炉房早已停用上锁，但围栏有缺口可绕入后巷。狭窄无光无监控，违禁品交易与边缘群体聚集地。</p><div><span class="mp-tag danger">无光无监控</span></div><button class="mp-move-btn" data-act="move" data-a="旧锅炉房后巷">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F6AB} 校园边缘区</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="c-wc"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F6BD}</span><div class="mp-card-info"><div class="mp-card-name">废弃厕所</div><div class="mp-card-sub">旧校舍一楼走廊尽头</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>暂停使用，光线昏暗无监控。男女厕所共用一面隔墙，最后一个隔间靠墙处、腰部高度的隔墙被凿出一个拳头大小的洞，两侧互通，洞口使用痕迹明显。霸凌、私下交易或隐秘亲密行为发生地。</p><div><span class="mp-tag danger">监控死角</span><span class="mp-tag nsfw">越界高发</span></div><div class="mp-play-list"><button class="mp-play-btn" data-act="move" data-a="废弃厕所，并走进最后一个隔间" title="男女共用隔墙，靠墙处腰部高度被凿出一个洞，使用痕迹明显">\u{1F573}\uFE0F 最后一个隔间</button></div><button class="mp-move-btn" data-act="move" data-a="废弃厕所">\u{1F4CD} 仅前往此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-pool"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3DA}</span><div class="mp-card-info"><div class="mp-card-name">废弃室内泳池</div><div class="mp-card-sub">旧校舍</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>干涸，底部积有死水和落叶，回音严重，弥漫漂白粉霉味。少有人踏足的高危越界事件发生地。</p><div><span class="mp-tag danger">完全废弃</span><span class="mp-tag nsfw">高危越界</span></div><button class="mp-move-btn" data-act="move" data-a="废弃室内泳池">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
  </div>

  <!-- ======== 校外 ======== -->
  <div class="mp-panel" id="p-offcampus">
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F6CD} 商业与休闲</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="o-st"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F6CD}</span><div class="mp-card-info"><div class="mp-card-name">商业街</div><div class="mp-card-sub">步行10min·快餐/咖啡/唱片</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>放学后闲逛默认路线。分布有快餐厅、咖啡馆、便利店、手机维修店等。</p><div><span class="mp-tag safe">公共区域</span><span class="mp-tag social">放学聚集</span></div><button class="mp-move-btn" data-act="move" data-a="商业街">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="o-mall"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3EC}</span><div class="mp-card-info"><div class="mp-card-name">波因特购物中心</div><div class="mp-card-sub">车程15min</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>服装店、美食广场、电影院。阵营壁垒比校内松散。试衣间、电影院后排、停车场为半隐蔽空间。</p><div><span class="mp-tag social">周末聚会</span><span class="mp-tag nsfw">试衣间半隐蔽</span></div><button class="mp-move-btn" data-act="move" data-a="波因特购物中心">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="o-briny"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F354}</span><div class="mp-card-info"><div class="mp-card-name">Briny's汉堡店</div><div class="mp-card-sub">商业街·打工地点</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>连锁快餐厅，时薪接近最低工资。后厨和后巷无顾客监控，校内阶级在围裙后面不成立。</p><div><span class="mp-tag warn">后巷无监控</span><span class="mp-tag social">打工偶遇</span></div><button class="mp-move-btn" data-act="move" data-a="Briny&#x27;s汉堡店">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="o-super"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F6D2}</span><div class="mp-card-info"><div class="mp-card-name">海景超市</div><div class="mp-card-sub">商业街尽头</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>收银台和仓库搬货为常见兼职岗位。仓库区域封闭，仅员工进出。</p><div><span class="mp-tag safe">收银台</span><span class="mp-tag warn">封闭仓库</span></div><button class="mp-move-btn" data-act="move" data-a="海景超市">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="o-cafe"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">☕</span><div class="mp-card-info"><div class="mp-card-name">咖啡馆</div><div class="mp-card-sub">商业街</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>放学后常见的社交场所，角落卡座适合私密交谈。</p><div><span class="mp-tag safe">公共区域</span><span class="mp-tag social">约见碰面</span></div><button class="mp-move-btn" data-act="move" data-a="咖啡馆">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F3D6} 运动与户外</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="o-beach"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3D6}</span><div class="mp-card-info"><div class="mp-card-name">盐溪海滩</div><div class="mp-card-sub">车程20min</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>篝火派对、春假聚会固定地点。夜间无照明，岩石区和防波堤后方隐蔽。手机和篝火是唯一光源。</p><div><span class="mp-tag social">派对热区</span><span class="mp-tag danger">夜间岩石区</span></div><button class="mp-move-btn" data-act="move" data-a="盐溪海滩">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="o-skate"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">⛸\uFE0F</span><div class="mp-card-info"><div class="mp-card-name">圣安地列斯社区滑冰场</div><div class="mp-card-sub">常年湿冷·Ilya领地</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>冬季赛季的"法外之地"，由冰球队长Ilya绝对掌控。看台死角、后巷为监控盲区。</p><div><span class="mp-tag warn">无校方监管</span><span class="mp-tag danger">盲区隐秘</span></div><button class="mp-move-btn" data-act="move" data-a="圣安地列斯社区滑冰场">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="o-club"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">⛳</span><div class="mp-card-info"><div class="mp-card-name">私人乡村俱乐部</div><div class="mp-card-sub">会员制·老钱领地</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>18洞高尔夫、室内外网球场、无边泳池与高级餐厅。安保严格，非会员禁入。VIP包厢与高级更衣室隐秘性高。</p><div><span class="mp-tag safe">安保严格</span><span class="mp-tag nsfw">VIP私密区</span></div><button class="mp-move-btn" data-act="move" data-a="私人乡村俱乐部">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F30A} 边缘与海岸</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="o-dock"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">⚓</span><div class="mp-card-info"><div class="mp-card-name">码头</div><div class="mp-card-sub">普通区·私人游艇区</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>普通区停靠渔船与小型客船，人员混杂。私人游艇区设有金属闸门和安保人员，木质栈道定期维护。</p><div><span class="mp-tag safe">普通区公开</span><span class="mp-tag warn">游艇区受限</span></div><button class="mp-move-btn" data-act="move" data-a="码头">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="o-lighthouse"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3DA}</span><div class="mp-card-info"><div class="mp-card-name">废弃灯塔</div><div class="mp-card-sub">海岸线边缘礁石上</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>白色外墙涂料大面积剥落，内部螺旋楼梯生锈。远离常规生活区，无监控无照明。学生的秘密聚会地点及违禁品交易死角。</p><div><span class="mp-tag danger">无监控无照明</span><span class="mp-tag nsfw">秘密聚会</span></div><button class="mp-move-btn" data-act="move" data-a="废弃灯塔">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="o-lot"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F480}</span><div class="mp-card-info"><div class="mp-card-name">废弃停车场</div><div class="mp-card-sub">校园南侧旧商业区</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>原属倒闭超市。水泥地面开裂，杂草丛生。混混和校外青年夜间聚集地。无监控、无照明、无巡逻。</p><div><span class="mp-tag danger">极度危险</span></div><button class="mp-move-btn" data-act="move" data-a="废弃停车场">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F378} 成年人与隐秘社交</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="o-pub"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F37A}</span><div class="mp-card-info"><div class="mp-card-name">O'Reilly爱尔兰酒吧</div><div class="mp-card-sub">教职工安全区</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>离学校几公里外，学区外的成年人安全区。昏暗嘈杂，周五晚教职工常驻，卡座隐蔽。</p><div><span class="mp-tag social">职场八卦</span><span class="mp-tag nsfw">办公室恋情</span></div><button class="mp-move-btn adult-btn" data-act="move-adult" data-a="O&#x27;Reilly爱尔兰酒吧">\u{1F51E} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="o-lounge"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F942}</span><div class="mp-card-info"><div class="mp-card-name">深蓝酒廊</div><div class="mp-card-sub">海风丘边缘高档场所</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>消费门槛高，私密性强。管理层、校董、富裕家长及政客的社交场所。利益交换、大额赞助谈判与权力交易。</p><div><span class="mp-tag warn">利益交换</span></div><button class="mp-move-btn adult-btn" data-act="move-adult" data-a="深蓝酒廊">\u{1F51E} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="o-motel"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3E8}</span><div class="mp-card-info"><div class="mp-card-name">汽车旅馆带</div><div class="mp-card-sub">商业街延伸方向</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>不查身份证，现金入住。春假出行或需要私密空间时的备选地点。</p><div><span class="mp-tag danger">治安较差</span><span class="mp-tag nsfw">盲盒邀约</span></div><button class="mp-move-btn" data-act="move" data-a="汽车旅馆带">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
  </div>

  <!-- ======== 小镇 ======== -->
  <div class="mp-panel" id="p-town">
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F35F} 小镇商业与餐饮</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="t-diner"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F35F}</span><div class="mp-card-info"><div class="mp-card-name">复古餐厅</div><div class="mp-card-sub">50年代风格·投币点唱机</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>红白相间皮质卡座，角落摆放投币点唱机。提供汉堡、薯条和奶昔。店面不大但总是很热闹。学生放学后或周末的常见聚会点。</p><div><span class="mp-tag safe">公共区域</span><span class="mp-tag social">放学聚会</span></div><button class="mp-move-btn" data-act="move" data-a="复古餐厅">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="t-laundry"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F9FA}</span><div class="mp-card-info"><div class="mp-card-name">自助洗衣店</div><div class="mp-card-sub">24小时营业</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>投币式洗衣机和烘干机靠墙排列，中间摆放连排座椅。提供旧杂志和自动贩卖机。夜间无店员值守，属于半隐蔽公共空间。</p><div><span class="mp-tag warn">夜间无人值守</span><span class="mp-tag nsfw">深夜半隐蔽</span></div><button class="mp-move-btn" data-act="move" data-a="自助洗衣店">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="t-bookstore"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F4D5}</span><div class="mp-card-info"><div class="mp-card-name">二手书店</div><div class="mp-card-sub">门面狭窄·常驻橘猫</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>木质书架从地面延伸至天花板，通道狭窄。充斥旧纸张气味。常驻一只橘猫趴在收银台。书架深处形成视觉死角。</p><div><span class="mp-tag safe">安静角落</span><span class="mp-tag warn">书架深处死角</span></div><button class="mp-move-btn" data-act="move" data-a="二手书店">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="t-record"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3B5}</span><div class="mp-card-info"><div class="mp-card-name">唱片行</div><div class="mp-card-sub">黑胶·CD·试听台</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>玻璃橱窗展示最新发行专辑。靠墙设有带耳机的试听机。墙面贴满乐队海报。音乐社成员及亚文化群体的常驻地。</p><div><span class="mp-tag safe">公共区域</span><span class="mp-tag social">亚文化据点</span></div><button class="mp-move-btn" data-act="move" data-a="唱片行">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F3DB} 公共与社区设施</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="t-lib"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F4DA}</span><div class="mp-card-info"><div class="mp-card-name">镇立公共图书馆</div><div class="mp-card-sub">红砖双层建筑</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>一楼设借阅区和报刊阅览室，二楼设自习区和电脑检索区。保持绝对安静。书架间和二楼角落适合隐秘交谈。</p><div><span class="mp-tag safe">公共设施</span><span class="mp-tag warn">角落私密</span></div><button class="mp-move-btn" data-act="move" data-a="镇立公共图书馆">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="t-shelter"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F43E}</span><div class="mp-card-info"><div class="mp-card-name">动物救助站</div><div class="mp-card-sub">镇子边缘·铁丝网围栏</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>分为室内猫舍和室外狗舍。气味混杂消毒水和动物毛发。提供学生志愿者岗位，适合积累履历或刷取好感。</p><div><span class="mp-tag safe">志愿服务</span><span class="mp-tag social">好感加分</span></div><button class="mp-move-btn" data-act="move" data-a="动物救助站">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="t-market"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F955}</span><div class="mp-card-info"><div class="mp-card-name">露天农贸市场</div><div class="mp-card-sub">仅周末上午·社区广场</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>新鲜蔬果、手工艺品、鲜花等摊位。有街头艺人表演。视野开阔，极易发生熟人偶遇。</p><div><span class="mp-tag safe">开放空间</span><span class="mp-tag social">偶遇热区</span></div><button class="mp-move-btn" data-act="move" data-a="露天农贸市场">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="t-church"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">⛪</span><div class="mp-card-info"><div class="mp-card-name">镇中心传统教堂</div><div class="mp-card-sub">传统尖顶·彩绘玻璃</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>内部摆放长条木椅，有彩绘玻璃窗。面向所有人开放，举办常规礼拜。</p><div><span class="mp-tag safe">公共开放</span></div><button class="mp-move-btn" data-act="move" data-a="镇中心传统教堂">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="t-church-h"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F492}</span><div class="mp-card-info"><div class="mp-card-name">海风丘高级教堂</div><div class="mp-card-sub">悬崖边·现代极简设计</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>三面全透明落地玻璃面朝大海。不定期对外开放，主要用于高端婚礼和私人仪式。</p><div><span class="mp-tag warn">受限开放</span><span class="mp-tag social">高端仪式</span></div><button class="mp-move-btn" data-act="move" data-a="海风丘高级教堂">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
  </div>

  <!-- ======== 奥尔德海滩 ======== -->
  <div class="mp-panel" id="p-alder">
    <div class="mp-alder-banner">
      ⚠ Clothing-Optional · 废弃灯塔以南2km · 碎石小路步行15min · 两侧礁石遮挡，外部无法目视
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle" style="border-left-color:var(--mp-danger);background:var(--mp-red-soft);"><div class="mp-sec-title">\u{1F6B6} 入口区</div><span class="mp-category-arrow" style="color:var(--mp-danger);">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="a-entrance"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1FAB5}</span><div class="mp-card-info"><div class="mp-card-name">木栈道与更衣长凳</div><div class="mp-card-sub">海滩唯一入口</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>踏上栈道即进入规则区域。长凳供换装，路人可能直接帮你"脱掉多余的衣物"。有人脱光充当人体躺椅，路过即可跨坐。</p><div><span class="mp-tag danger">无监控</span><span class="mp-tag nsfw">扒衣高发</span></div><div class="mp-play-list"><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·入口区" data-b="人体躺椅" title="脱光充当人体躺椅，任意路过的NPC都可跨坐上来让对方口交或直接性爱">\u{1FA91} 人体躺椅</button></div><button class="mp-move-btn" data-act="move" data-a="奥尔德海滩·入口区">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle" style="border-left-color:var(--mp-danger);background:var(--mp-red-soft);"><div class="mp-sec-title">\u{1F3D6} 主沙滩区</div><span class="mp-category-arrow" style="color:var(--mp-danger);">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="a-sunbath"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">☀\uFE0F</span><div class="mp-card-info"><div class="mp-card-name">日光浴与沙滩区</div><div class="mp-card-sub">沙滩巾·折叠椅·遮阳伞</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>裸晒是默认状态。独自躺下可能被路人"偷袭"。折叠椅遮阳伞只挡住上半身，下半身暴露。入夜后燃起篝火，围火跳舞时可随意亲吻。</p><div><span class="mp-tag nsfw">日光浴偷袭</span><span class="mp-tag nsfw">折叠椅半遮半露</span></div><div class="mp-play-list"><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·主沙滩" data-b="日光浴" title="躺下裸晒，可能被路人偷袭或邀人同晒">☀ 日光浴</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·主沙滩" data-b="折叠椅" title="双腿搁在折叠椅扶手上，遮阳伞只挡上半身，下半身暴露在外供路人围观抽插">\u{1F3D6}\uFE0F 折叠椅</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·主沙滩" data-b="防晒霜互涂" title="让人帮你涂防晒霜，手指会去到不该去的地方">\u{1F9F4} 防晒霜互涂</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·主沙滩" data-b="身体美食" title="平躺，身上洒满盐粒和饮料，挑战者用嘴吮吸干净">\u{1F379} 身体美食</button><button class="mp-play-btn night" data-act="play" data-a="奥尔德海滩·主沙滩" data-b="篝火晚会" data-time="night" title="围火跳舞，随意亲吻，可能误亲到不想亲的人">\u{1F525} 篝火晚会</button></div><button class="mp-move-btn" data-act="move" data-a="奥尔德海滩·主沙滩">\u{1F4CD} 仅前往此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle" style="border-left-color:var(--mp-danger);background:var(--mp-red-soft);"><div class="mp-sec-title">\u{1FAA8} 岩石区</div><span class="mp-category-arrow" style="color:var(--mp-danger);">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="a-rocks"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1FAA8}</span><div class="mp-card-info"><div class="mp-card-name">岩石群</div><div class="mp-card-sub">天然遮挡·调情热区</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>背靠岩石调情或被按在岩石上。旁边常有人遮挡放风。熟人撞见时可能强行加入或抢人。</p><div><span class="mp-tag nsfw">调情·后入·撞见</span></div><button class="mp-move-btn" data-act="move" data-a="奥尔德海滩·岩石区">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle" style="border-left-color:var(--mp-danger);background:var(--mp-red-soft);"><div class="mp-sec-title">\u{1F30A} 水域区</div><span class="mp-category-arrow" style="color:var(--mp-danger);">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="a-water"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F30A}</span><div class="mp-card-info"><div class="mp-card-name">浅水区与水上项目</div><div class="mp-card-sub">海水·皮划艇·水上摩托</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>水面下发生的事只有当事人知道。双人皮划艇后座负责干扰前座。水上摩托高速颠簸中身体紧贴。</p><div><span class="mp-tag nsfw">水下遮掩</span></div><div class="mp-play-list"><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·水域区" data-b="浅水嬉戏" title="半没入海水中，水下的事只有当事人知道">\u{1F3CA} 浅水嬉戏</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·水域区" data-b="双人皮划艇竞速" title="前座划桨，后座从背后伸手干扰">\u{1F6F6} 皮划艇竞速</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·水域区" data-b="水上摩托" title="一手操控摩托一手搂腰，结合与否看默契">\u{1F6A4} 水上摩托</button></div><button class="mp-move-btn" data-act="move" data-a="奥尔德海滩·水域区">\u{1F4CD} 仅前往此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle" style="border-left-color:var(--mp-danger);background:var(--mp-red-soft);"><div class="mp-sec-title">\u{1F6BF} 设施区</div><span class="mp-category-arrow" style="color:var(--mp-danger);">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="a-facilities"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F6BF}</span><div class="mp-card-info"><div class="mp-card-name">公共设施</div><div class="mp-card-sub">淋浴·告解室·隔板·泡泡池·帐篷</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>露天淋浴无遮挡，洗澡即围观。告解室双隔间中间开洞，不知对面是谁。泡泡池泡沫天然润滑，易演变多人。帐篷侧面拉链口可偷窥或伸手参与。</p><div><span class="mp-tag nsfw">匿名·围观·多人</span></div><div class="mp-play-list"><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·设施区" data-b="露天淋浴" title="全开放淋浴，洗澡时被围观点评是常态">\u{1F6BF} 露天淋浴</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·设施区" data-b="告解室" title="双隔间，隔板底部有洞，不知对面是谁">\u{1F573}\uFE0F 告解室</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·设施区" data-b="沙滩隔板" title="隔断底部开孔，自愿者跪伏露出身体，路人随用随走">\u{1F9F1} 沙滩隔板</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·设施区" data-b="公共泡泡池" title="充气浅水池倒满肥皂泡，踏入即被揽，易多人混战">\u{1FAE7} 泡泡池</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·设施区" data-b="偷窥帐篷" title="拉链口偷看或伸手参与，里面的人不知道是谁">⛺ 偷窥帐篷</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·设施区" data-b="天堂七分钟" title="帐篷内共处七分钟，外面可看帐篷抖不抖">⏱ 天堂七分钟</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·设施区" data-b="救生员高台" title="在高台上做爱会被周围人注视，能看清抽插动作和体液滴落">\u{1F6DF} 救生员高台</button></div><button class="mp-move-btn" data-act="move" data-a="奥尔德海滩·设施区">\u{1F4CD} 仅前往此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle" style="border-left-color:var(--mp-danger);background:var(--mp-red-soft);"><div class="mp-sec-title">\u{1F3B6} 活动区</div><span class="mp-category-arrow" style="color:var(--mp-danger);">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="a-dj"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3A7}</span><div class="mp-card-info"><div class="mp-card-name">DJ台与舞台</div><div class="mp-card-sub">大型活动·LED大屏直播</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>DJ实况解说，大屏高清直播被围住的人的状态。沙滩巡游、乱舞圈、竞标均在此发起。</p><div><span class="mp-tag nsfw">现场直播·解说</span></div><div class="mp-play-list"><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·活动区" data-b="沙滩巡游" title="被众人抬举在头顶传递，下方无数双手触碰全身">\u{1F3C4} 沙滩巡游</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·活动区" data-b="乱舞圈" title="围成圆圈贴身磨蹭，音乐停时定格姿势">\u{1F483} 乱舞圈</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·活动区" data-b="潮吹竞标" title="多人同时挑逗，比赛谁能最快让你起反应">\u{1F30A} 潮吹/硬度竞标</button></div><button class="mp-move-btn" data-act="move" data-a="奥尔德海滩·活动区">\u{1F4CD} 仅前往此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="a-games"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3B2}</span><div class="mp-card-info"><div class="mp-card-name">多人游戏区</div><div class="mp-card-sub">骰子·纸牌·轮盘·扭扭乐</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>各类多人游戏，落败者接受通用惩罚：被马克笔在身上写满侮辱标记。标记越多，路人越放肆。</p><div><span class="mp-tag nsfw">多人游戏·落败惩罚</span></div><div class="mp-play-list"><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·游戏区" data-b="群亲" title="蒙眼随机被NPC亲吻，或往嘴里传递唾液与酒水；亲吻部位不局限于嘴唇，还有乳头、性器官">\u{1F48B} 群亲</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·游戏区" data-b="性爱骰子" title="大型发光骰子，掷出的动作必须立刻执行">\u{1F3B2} 性爱骰子</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·游戏区" data-b="双王游戏" title="国王可下令指定人，小丑可下令但必须包含自己">\u{1F451} 双王游戏</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·游戏区" data-b="沙滩轮盘" title="坐中间转轮盘，转到谁就由谁出题，拒绝则被两人轮上">\u{1F3A1} 沙滩轮盘</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·游戏区" data-b="湿身扭扭乐" title="润滑油地毯，频繁滑倒摔向彼此，倒下任人摆布">\u{1F938} 湿身扭扭乐</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·游戏区" data-b="脱衣乒乓" title="投进一球脱一件，脱光后惩罚升级">\u{1F3D3} 脱衣乒乓</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·游戏区" data-b="纸牌接力" title="用嘴吸住扑克牌传递，掉落则深吻三十秒">\u{1F0CF} 纸牌接力</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·游戏区" data-b="盲眼防晒" title="蒙眼平躺，他人用身体部位涂抹椰子油，猜错任由处置">\u{1F648} 盲眼防晒</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·游戏区" data-b="翻转杯盲盒" title="喝完翻杯，输了从赢家泳装内抽惩罚签">\u{1F964} 翻转杯盲盒</button><button class="mp-play-btn night" data-act="play" data-a="奥尔德海滩·游戏区" data-b="猫捉老鼠" data-time="night" title="你是猫，抓到谁就和谁当场进行，鼠之间互相下绊子">\u{1F431} 猫捉老鼠</button></div><button class="mp-move-btn" data-act="move" data-a="奥尔德海滩·游戏区">\u{1F4CD} 仅前往此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="a-stakes"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1FAB5}</span><div class="mp-card-info"><div class="mp-card-name">沙滩木桩</div><div class="mp-card-sub">固定·展示·惩罚用</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>四肢固定在四角木桩上，多人轮流使用。通常作为游戏落败惩罚或事后展示。</p><div><span class="mp-tag nsfw">固定·轮流·涂鸦</span></div><button class="mp-move-btn" data-act="move" data-a="奥尔德海滩·沙滩木桩">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle" style="border-left-color:var(--mp-danger);background:var(--mp-red-soft);"><div class="mp-sec-title">\u{1F3B3} 斜坡区</div><span class="mp-category-arrow" style="color:var(--mp-danger);">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="a-bowling"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3B3}</span><div class="mp-card-info"><div class="mp-card-name">人体保龄斜坡</div><div class="mp-card-sub">塑料薄膜·婴儿油·温水</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>全裸从坡顶飞速滑下撞进坡底人堆，离谁最近就和谁当场进行，其余人可围观参与。</p><div><span class="mp-tag nsfw">人体保龄</span></div><button class="mp-move-btn" data-act="move" data-a="奥尔德海滩·人体保龄斜坡">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
  </div>

  <!-- ======== 住宅 ======== -->
  <div class="mp-panel" id="p-residential">
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F3E0} 住宅区</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="r-sea"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3E1}</span><div class="mp-card-info"><div class="mp-card-name">海风丘</div><div class="mp-card-sub">顶层精英与富裕家庭</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>独栋别墅、后院私人泳池、隔音车库与地下室。街道宽阔，棕榈树和三角梅。夜间路灯覆盖但行人稀少，翻窗不易发现。宵禁：周五六23:00/周日21:00，易偷溜。</p><div><span class="mp-tag safe">高端住宅</span><span class="mp-tag nsfw">隐秘派对</span></div><button class="mp-move-btn" data-act="move" data-a="海风丘">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="r-lin"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3D8}</span><div class="mp-card-info"><div class="mp-card-name">林登道</div><div class="mp-card-sub">中产与教职工家庭</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>联排别墅，邻居间距近隔音差。有社区公园和公共篮球场。后巷放置垃圾桶和回收箱，无监控。宵禁：周五六00:00/周日22:00。</p><div><span class="mp-tag safe">普通住宅</span><span class="mp-tag warn">易被目击</span></div><button class="mp-move-btn" data-act="move" data-a="林登道">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="r-palm"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3E2}</span><div class="mp-card-info"><div class="mp-card-name">棕榈庭公寓区</div><div class="mp-card-sub">低收入与蓝领家庭</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>3-5层公寓楼，外墙有涂鸦和褪色油漆。公共洗衣房24h开放、昏暗地下车库监控不全、楼顶天台门锁损坏、外侧金属消防梯可绕过正门。无宵禁，但治安差。</p><div><span class="mp-tag warn">治安较差</span><span class="mp-tag danger">夜间高危</span></div><button class="mp-move-btn" data-act="move" data-a="棕榈庭公寓区">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
  </div>

  <div class="mp-footer">
    "有些地方，摄像头看不到。" — 历届学生口口相传<br>
    \u{1F988} WCMH · Est.1985 · ~2500 Students · Ocean Blue & Silver
  </div>
</div>
        </div>`;
    root.appendChild(overlay);

    const mapRoot = overlay.querySelector('#wcmh-map-root');
    const mpOuter = mapRoot.querySelector('.mp-outer');
    const mpHeader = mapRoot.querySelector('.mp-header');
    const themeBtn = mapRoot.querySelector('.mp-theme-btn');
    const closeBtn = mapRoot.querySelector('.mp-close-btn');
    const mapBgImg = mapRoot.querySelector('#mp-bg-img');
    const mapTip = mapRoot.querySelector('#mp-map-tip');
    const legendEl = mapRoot.querySelector('#mp-legend');

    if (CONFIG.MAP_BG_DARK_URL) {
        mapRoot.classList.add('has-dark-bg');
    }
    [CONFIG.MAP_BG_URL, CONFIG.MAP_BG_DARK_URL].forEach((url) => {
        if (!url) return;
        const img = new targetWindow.Image();
        img.src = url;
    });

    // ==================== 日夜模式 ====================
    function applyTheme() {
        root.className = 'mf-root ' + (isDarkMode ? 'dark' : 'light');
        mapRoot.classList.toggle('dark-mode', isDarkMode);
        if (mapBgImg) {
            const bgUrl = (isDarkMode && CONFIG.MAP_BG_DARK_URL) ? CONFIG.MAP_BG_DARK_URL : CONFIG.MAP_BG_URL;
            if (bgUrl) mapBgImg.style.backgroundImage = `url("${bgUrl}")`;
        }
        if (themeBtn) themeBtn.textContent = isDarkMode ? '\u{1F319}' : '☀\uFE0F';
        try { localStorage.setItem('mf_theme', isDarkMode ? 'dark' : 'light'); } catch (e) {}
    }
    if (themeBtn) themeBtn.onclick = (e) => { e.stopPropagation(); isDarkMode = !isDarkMode; applyTheme(); };
    applyTheme();

    // ==================== 鸟瞰图悬停提示 & 图例筛选 ====================
    if (mapTip) {
        mapRoot.querySelectorAll('#p-overview .mp-b').forEach((blk) => {
            blk.addEventListener('mouseenter', () => {
                let text = blk.dataset.tip || '';
                if (!text && blk.dataset.b) {
                    const card = mapRoot.querySelector('#' + blk.dataset.b);
                    if (card) {
                        const name = card.querySelector('.mp-card-name')?.textContent || '';
                        const sub = card.querySelector('.mp-card-sub')?.textContent || '';
                        text = sub ? `${name} · ${sub}` : name;
                    }
                }
                if (text) {
                    mapTip.textContent = text;
                    mapTip.classList.add('visible');
                }
            });
            blk.addEventListener('mouseleave', () => {
                mapTip.classList.remove('visible');
            });
        });
    }

    let activeLegendFilter = null;
    if (legendEl) {
        legendEl.addEventListener('click', (e) => {
            const item = e.target.closest('.mp-legend-item[data-filter]');
            if (!item) return;
            e.stopPropagation();
            const filterKey = item.dataset.filter;
            const blocks = mapRoot.querySelectorAll('#p-overview .mp-b');
            const items = legendEl.querySelectorAll('.mp-legend-item');

            if (activeLegendFilter === filterKey) {
                activeLegendFilter = null;
                items.forEach(i => i.classList.remove('active'));
                blocks.forEach(b => b.classList.remove('dimmed', 'highlighted'));
                return;
            }

            activeLegendFilter = filterKey;
            const targets = filterKey.split(',');
            items.forEach(i => i.classList.toggle('active', i === item));
            blocks.forEach((b) => {
                const matched = targets.some(cls => b.classList.contains(cls));
                b.classList.toggle('highlighted', matched);
                b.classList.toggle('dimmed', !matched);
            });
        });
    }

    // ==================== 地图面板拖拽（无位置记忆，默认居中） ====================
    try {
        localStorage.removeItem('mf_panel_x');
        localStorage.removeItem('mf_panel_y');
    } catch (e) {}

    let resetPanelPos = null;

    function makePanelDraggable(panel, handle) {
        let startX, startY;
        let curX = 0, curY = 0;
        let initialX = 0, initialY = 0;
        let isDragging = false;
        let rafId;

        resetPanelPos = () => {
            curX = 0;
            curY = 0;
            panel.style.transform = '';
        };

        function clampToViewport() {
            const rect = panel.getBoundingClientRect();
            const panelW = rect.width || panel.offsetWidth || 0;
            const panelH = rect.height || panel.offsetHeight || 0;
            const baseLeft = rect.left - curX;
            const baseTop = rect.top - curY;
            const winW = targetWindow.innerWidth || targetDocument.documentElement?.clientWidth || 360;
            const winH = targetWindow.innerHeight || targetDocument.documentElement?.clientHeight || 640;

            const minX = -(baseLeft + panelW - 80);
            const maxX = winW - baseLeft - 80;
            const minY = -(baseTop + panelH - 80);
            const maxY = winH - baseTop - 80;

            if (curX < minX) curX = minX;
            if (curX > maxX) curX = maxX;
            if (curY < minY) curY = minY;
            if (curY > maxY) curY = maxY;
        }

        const onDown = (e) => {
            if (e.target.closest('.mp-theme-btn, .mp-close-btn, .mp-tab, button')) return;

            const evt = e.type.includes('touch') ? e.touches[0] : e;
            startX = evt.clientX;
            startY = evt.clientY;
            initialX = curX;
            initialY = curY;
            isDragging = false;

            targetDocument.addEventListener('mousemove', onMove, { passive: false });
            targetDocument.addEventListener('touchmove', onMove, { passive: false });
            targetDocument.addEventListener('mouseup', onUp);
            targetDocument.addEventListener('touchend', onUp);
        };

        const onMove = (e) => {
            const evt = e.type.includes('touch') ? e.touches[0] : e;
            const dx = evt.clientX - startX;
            const dy = evt.clientY - startY;

            if (!isDragging) {
                if (Math.sqrt(dx * dx + dy * dy) > CONFIG.CLICK_DIST_THRESHOLD) {
                    isDragging = true;
                    if (handle) handle.style.cursor = 'grabbing';
                } else return;
            }
            e.preventDefault();

            if (rafId) cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(() => {
                curX = initialX + dx;
                curY = initialY + dy;
                panel.style.transform = `translate(${curX}px, ${curY}px)`;
            });
        };

        const onUp = () => {
            targetDocument.removeEventListener('mousemove', onMove);
            targetDocument.removeEventListener('touchmove', onMove);
            targetDocument.removeEventListener('mouseup', onUp);
            targetDocument.removeEventListener('touchend', onUp);
            if (rafId) cancelAnimationFrame(rafId);
            if (handle) handle.style.cursor = '';

            if (isDragging) {
                clampToViewport();
                panel.style.transform = `translate(${curX}px, ${curY}px)`;
            }
            isDragging = false;
        };

        handle.addEventListener('mousedown', onDown);
        handle.addEventListener('touchstart', onDown, { passive: false });

        targetWindow.addEventListener('resize', () => {
            if (curX !== 0 || curY !== 0) {
                clampToViewport();
                panel.style.transform = `translate(${curX}px, ${curY}px)`;
            }
        });
    }

    if (mpOuter && mpHeader) {
        makePanelDraggable(mpOuter, mpHeader);
    }

    // ==================== 填入输入框（不发送） ====================
    let lastInserted = '';
    function fillInput(text) {
        const ta = targetDocument.getElementById('send_textarea');
        if (!ta) return false;
        let val = ta.value || '';
        if (lastInserted && val.includes(lastInserted)) {
            val = val.replace(lastInserted, () => text);
        } else if (CONFIG.APPEND_TO_INPUT && val.trim()) {
            val = val.replace(/\s+$/, '') + '\n' + text;
        } else {
            val = text;
        }
        ta.value = val;
        lastInserted = text;
        ta.dispatchEvent(new targetWindow.Event('input', { bubbles: true }));
        try {
            ta.focus({ preventScroll: true });
            ta.setSelectionRange(val.length, val.length);
            ta.scrollTop = ta.scrollHeight;
        } catch (e) {}
        return true;
    }

    function moveTo(locName) {
        const text = CONFIG.MOVE_TEMPLATE.replace('{loc}', locName);
        if (fillInput(text)) {
            if (CONFIG.AUTO_CLOSE_AFTER_FILL) hideMap();
        }
    }

    function playAt(locName, playName, timeTag) {
        const template = timeTag === 'night' ? CONFIG.PLAY_NIGHT_TEMPLATE : CONFIG.PLAY_TEMPLATE;
        const text = template.replace('{loc}', locName).replace('{play}', playName);
        if (fillInput(text)) {
            if (CONFIG.AUTO_CLOSE_AFTER_FILL) hideMap();
        }
    }

    // ==================== 成人确认弹窗 ====================
    function showAdultConfirm(locName) {
        const existing = root.querySelector('.mf-adult-overlay');
        if (existing) existing.remove();

        const adultOverlay = targetDocument.createElement('div');
        adultOverlay.className = 'mf-adult-overlay';
        adultOverlay.innerHTML = `
            <div class="mf-adult-box">
                <div class="mf-ab-icon">\u{1F37A}</div>
                <div class="mf-ab-title">年龄确认</div>
                <div class="mf-ab-desc">该场所仅限成年人进入。<br>你确定自己已年满 21 周岁吗？</div>
                <div class="mf-ab-btns">
                    <button class="mf-ab-btn mf-ab-btn-no">不是</button>
                    <button class="mf-ab-btn mf-ab-btn-yes">是的，让我进去</button>
                </div>
            </div>`;

        const closeOverlay = () => { if (adultOverlay.parentNode) adultOverlay.remove(); };
        adultOverlay.querySelector('.mf-ab-btn-no').onclick = closeOverlay;
        adultOverlay.querySelector('.mf-ab-btn-yes').onclick = () => { closeOverlay(); moveTo(locName); };
        adultOverlay.addEventListener('click', (e) => { if (e.target === adultOverlay) closeOverlay(); });

        root.appendChild(adultOverlay);
    }

    // ==================== 地图交互 ====================
    function goTab(id, resetScroll) {
        mapRoot.querySelectorAll('.mp-tab').forEach(t => t.classList.remove('active'));
        mapRoot.querySelectorAll('.mp-panel').forEach(p => p.classList.remove('active'));
        const tb = mapRoot.querySelector('.mp-tab[data-p="' + id + '"]');
        const pn = mapRoot.querySelector('#p-' + id);
        if (tb) tb.classList.add('active');
        if (pn) pn.classList.add('active');
        if (resetScroll) overlay.scrollTop = 0;
    }

    function clickBlock(panelId, cardId) {
        goTab(panelId, false);
        setTimeout(() => {
            const el = mapRoot.querySelector('#' + cardId);
            if (!el) return;
            const cat = el.closest('.mp-category');
            const needWait = cat && !cat.classList.contains('expanded');
            if (needWait) cat.classList.add('expanded');
            el.classList.add('expanded');
            el.classList.remove('flash');
            void el.offsetWidth;
            el.classList.add('flash');
            setTimeout(() => {
                try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
            }, needWait ? 420 : 60);
        }, 50);
    }

    mapRoot.addEventListener('click', (e) => {
        const t = e.target.closest('[data-act]');
        if (!t) return;
        e.stopPropagation();
        switch (t.dataset.act) {
            case 'tab': goTab(t.dataset.a, true); break;
            case 'block': clickBlock(t.dataset.a, t.dataset.b); break;
            case 'move': moveTo(t.dataset.a); break;
            case 'move-adult': showAdultConfirm(t.dataset.a); break;
            case 'play': playAt(t.dataset.a, t.dataset.b, t.dataset.time || ''); break;
            case 'toggle': t.parentElement.classList.toggle('expanded'); break;
        }
    });

    // ==================== 显隐控制 ====================
    let lastOpenTime = 0;
    function showMap() {
        lastOpenTime = Date.now();
        currentState = STATES.PANEL_OPEN;
        if (typeof resetPanelPos === 'function') resetPanelPos();

        overlay.classList.remove('force-hide');
        overlay.classList.add('show');
        overlay.scrollTop = 0;
    }

    function hideMap() {
        currentState = STATES.IDLE;
        overlay.classList.remove('show');
    }

    if (closeBtn) closeBtn.onclick = (e) => { e.stopPropagation(); hideMap(); };
    overlay.addEventListener('click', (e) => {
        if (Date.now() - lastOpenTime < 350) return;
        if (e.target === overlay) hideMap();
    });

    // ==================== 脚本按钮 ====================
    if (typeof replaceScriptButtons === 'function') {
        replaceScriptButtons([{ name: '🗺️地图', visible: true }]);
    } else if (typeof appendInexistentScriptButtons === 'function') {
        appendInexistentScriptButtons([{ name: '🗺️地图', visible: true }]);
    }

    if (typeof eventOn === 'function' && typeof getButtonEvent === 'function') {
        eventOn(getButtonEvent('🗺️地图'), () => {
            if (overlay.classList.contains('show')) {
                hideMap();
            } else {
                showMap();
            }
        });
    }

})();

// 自动卸载
$(window).on('pagehide', () => {
    let targetDoc = document;
    try { if (window.parent && window.parent.document) targetDoc = window.parent.document; } catch (e) {}
    const orphan = targetDoc.getElementById(WIDGET_ID);
    if (orphan) orphan.remove();
});
