const WIDGET_ID = 'st-mbp-float-widget';

(function initMBPWidget() {
    const CONFIG = {
        ID: WIDGET_ID,
        Z_INDEX: 5500,
        SAFE_MARGIN: 10,
        CLICK_DIST_THRESHOLD: 5,
        API_BASE: 'https://music-api.gdstudio.xyz/api.php',
        SOURCES: ['netease', 'joox', 'bilibili'],
        TITLE_SCROLL_GAP: 36,
        TITLE_SCROLL_SPEED: 28,
        TITLE_PAUSE_RATIO: 0.18
    };

    const STATES = {
        IDLE: 'IDLE',
        BALL_DRAGGING: 'BALL_DRAGGING',
        MINI_DRAGGING: 'MINI_DRAGGING',
        PANEL_OPEN: 'PANEL_OPEN',
        PANEL_DRAGGING: 'PANEL_DRAGGING'
    };

    let currentState = STATES.IDLE;
    let isWidgetVisible = true;
    let isMiniBarMode = false;

    // 日夜模式状态（默认浅色毛玻璃风格，仍支持持久化切换）
    let isDarkMode = false;
    try {
        const savedTheme = localStorage.getItem('mbp_theme');
        if (savedTheme === 'dark') isDarkMode = true;
        else if (savedTheme === 'light') isDarkMode = false;
    } catch (e) {}

    // 环境检测
    let targetWindow = window;
    let targetDocument = document;
    try {
        if (window.parent && window.parent.document) {
            targetWindow = window.parent;
            targetDocument = window.parent.document;
        }
    } catch (e) {
        console.warn("[MBP] 跨域限制，降级至当前环境。");
    }

    // 清理旧实例及事件监听
    if (typeof targetWindow.__MBP_CLEANUP__ === 'function') {
        try { targetWindow.__MBP_CLEANUP__(); } catch (e) {}
    }
    const oldContainer = targetDocument.getElementById(CONFIG.ID);
    if (oldContainer) oldContainer.remove();

    // 创建宿主容器
    const container = targetDocument.createElement('div');
    container.id = CONFIG.ID;
    container.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;overflow:visible;pointer-events:none;z-index:' + CONFIG.Z_INDEX;
    targetDocument.body.appendChild(container);

    const shadow = container.attachShadow({ mode: 'open' });

    // Font Awesome
    const faLink = targetDocument.createElement('link');
    faLink.rel = 'stylesheet';
    faLink.href = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css';
    shadow.appendChild(faLink);

    // 样式注入（半透明柔和毛玻璃主面板 + 全透明极简迷你浮条）
    const style = targetDocument.createElement('style');
    style.textContent = `
        :host {
            all: initial;
        }
        * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
            -webkit-tap-highlight-color: transparent;
            outline: none !important;
        }

        .force-hide { display: none !important; }

        /* === 主题变量（半透明毛玻璃） === */
        .mbp-root.light {
            --mbp-bg: rgba(255, 255, 255, 0.72);
            --mbp-ball-bg: rgba(255, 255, 255, 0.76);
            --mbp-ink: #161618;
            --mbp-ink-soft: rgba(22, 22, 24, 0.56);
            --mbp-ink-faint: rgba(22, 22, 24, 0.22);
            --mbp-border-outer: rgba(255, 255, 255, 0.65);
            --mbp-border-ring: rgba(22, 22, 24, 0.1);
            --mbp-border-line: rgba(22, 22, 24, 0.1);
            --mbp-cover-bg: rgba(255, 255, 255, 0.45);
            --mbp-cover-border: rgba(22, 22, 24, 0.28);
            --mbp-track-bg: rgba(22, 22, 24, 0.16);
            --mbp-input-bg: rgba(255, 255, 255, 0.55);
            --mbp-item-hover: rgba(22, 22, 24, 0.06);
            --mbp-item-active: rgba(22, 22, 24, 0.11);
            --mbp-shadow: 0 12px 34px rgba(15, 23, 42, 0.12), 0 1px 0 rgba(255, 255, 255, 0.6) inset;
            --mbp-ball-shadow: 0 4px 16px rgba(15, 23, 42, 0.14);
            --mbp-popover-bg: rgba(255, 255, 255, 0.86);
            --mbp-mini-glow: drop-shadow(0 1px 3px rgba(255, 255, 255, 0.65));
            --mbp-danger: #d9363e;
        }
        .mbp-root.dark {
            --mbp-bg: rgba(22, 22, 26, 0.72);
            --mbp-ball-bg: rgba(28, 28, 32, 0.78);
            --mbp-ink: #f3f3f5;
            --mbp-ink-soft: rgba(243, 243, 245, 0.58);
            --mbp-ink-faint: rgba(243, 243, 245, 0.24);
            --mbp-border-outer: rgba(255, 255, 255, 0.14);
            --mbp-border-ring: rgba(255, 255, 255, 0.12);
            --mbp-border-line: rgba(255, 255, 255, 0.12);
            --mbp-cover-bg: rgba(255, 255, 255, 0.04);
            --mbp-cover-border: rgba(243, 243, 245, 0.26);
            --mbp-track-bg: rgba(243, 243, 245, 0.2);
            --mbp-input-bg: rgba(255, 255, 255, 0.08);
            --mbp-item-hover: rgba(255, 255, 255, 0.08);
            --mbp-item-active: rgba(255, 255, 255, 0.14);
            --mbp-shadow: 0 14px 38px rgba(0, 0, 0, 0.45), 0 1px 0 rgba(255, 255, 255, 0.08) inset;
            --mbp-ball-shadow: 0 4px 18px rgba(0, 0, 0, 0.42);
            --mbp-popover-bg: rgba(30, 30, 36, 0.88);
            --mbp-mini-glow: drop-shadow(0 1px 4px rgba(0, 0, 0, 0.72));
            --mbp-danger: #ff6b6b;
        }

        /* === 悬浮球（未播放且面板收起时显示） === */
        .mbp-float-ball {
            position: absolute;
            width: 40px;
            height: 40px;
            border-radius: 50%;
            background: var(--mbp-ball-bg);
            backdrop-filter: blur(16px) saturate(160%);
            -webkit-backdrop-filter: blur(16px) saturate(160%);
            border: 1px solid var(--mbp-border-ring);
            color: var(--mbp-ink);
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: grab;
            pointer-events: auto;
            box-shadow: var(--mbp-ball-shadow);
            transition: transform 0.2s, box-shadow 0.2s, opacity 0.25s;
            user-select: none;
            font-size: 14px;
            z-index: 10;
        }
        .mbp-float-ball:hover {
            transform: scale(1.06);
        }
        .mbp-float-ball:active { cursor: grabbing; }
        .mbp-float-ball.dragging { transition: none; transform: scale(1.1); opacity: 0.88; }
        .mbp-float-ball.hidden { transform: scale(0); opacity: 0; pointer-events: none; }

        .mbp-mini-icon {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 100%;
            height: 100%;
            color: var(--mbp-ink);
        }
        .mbp-mini-icon.playing {
            animation: mbp-spin 4s linear infinite;
        }
        @keyframes mbp-spin { 100% { transform: rotate(360deg); } }

        /* === 播放中退出主界面后的全透明极简浮条（还原参考图） === */
        .mbp-mini-bar {
            position: absolute;
            width: 224px;
            max-width: calc(100vw - 24px);
            padding: 8px 6px;
            background: transparent;
            border: none;
            box-shadow: none;
            color: var(--mbp-ink);
            font-family: -apple-system, BlinkMacSystemFont, "Helvetica Neue", "Segoe UI", Roboto, Arial, sans-serif;
            display: flex;
            flex-direction: column;
            gap: 10px;
            cursor: grab;
            user-select: none;
            opacity: 0;
            transform: scale(0.92);
            pointer-events: none;
            transition: opacity 0.24s ease, transform 0.24s ease;
            z-index: 15;
            filter: var(--mbp-mini-glow);
        }
        .mbp-mini-bar.show {
            opacity: 1;
            transform: scale(1);
            pointer-events: auto;
        }
        .mbp-mini-bar:active { cursor: grabbing; }
        .mbp-mini-bar.dragging { transition: none; opacity: 0.85; }

        .mbp-mini-progress-row {
            display: flex;
            align-items: center;
            gap: 8px;
            width: 100%;
        }
        .mbp-mini-time {
            font-size: 10.5px;
            font-weight: 400;
            color: var(--mbp-ink);
            font-variant-numeric: tabular-nums;
            line-height: 1;
            flex-shrink: 0;
            user-select: none;
        }
        .mbp-mini-progress-bar {
            flex: 1;
            height: 14px;
            display: flex;
            align-items: center;
            cursor: pointer;
            position: relative;
        }
        .mbp-mini-progress-track {
            width: 100%;
            height: 1.5px;
            background: var(--mbp-ink);
            border-radius: 99px;
            position: relative;
        }
        .mbp-mini-progress-dot {
            position: absolute;
            left: 0%;
            top: 50%;
            transform: translate(-50%, -50%);
            width: 6.5px;
            height: 6.5px;
            border-radius: 50%;
            background: var(--mbp-ink);
            transition: left 0.1s linear, transform 0.15s ease;
        }
        .mbp-mini-progress-bar:hover .mbp-mini-progress-dot,
        .mbp-mini-progress-bar.dragging .mbp-mini-progress-dot {
            transform: translate(-50%, -50%) scale(1.3);
        }
        .mbp-mini-progress-bar.dragging .mbp-mini-progress-dot {
            transition: none;
        }

        .mbp-mini-controls-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            width: 100%;
            padding: 0 2px;
        }
        .mbp-mini-btn {
            background: transparent;
            border: none;
            color: var(--mbp-ink);
            cursor: pointer;
            padding: 2px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            transition: transform 0.16s ease, opacity 0.16s ease;
            position: relative;
        }
        .mbp-mini-btn:hover { transform: scale(1.12); }
        .mbp-mini-btn:active { transform: scale(0.92); }
        .mbp-mini-btn.sm { font-size: 12px; opacity: 0.88; }
        .mbp-mini-btn.lg { font-size: 15px; }
        .mbp-mini-btn.play { font-size: 17px; }

        /* === 播放器主面板（柔和圆角 + 毛玻璃） === */
        .mbp-panel-wrap {
            position: absolute;
            width: 236px;
            max-width: calc(100vw - 20px);
            background: var(--mbp-bg);
            backdrop-filter: blur(22px) saturate(165%);
            -webkit-backdrop-filter: blur(22px) saturate(165%);
            border: 1px solid var(--mbp-border-outer);
            box-shadow: var(--mbp-shadow), 0 0 0 1px var(--mbp-border-ring);
            border-radius: 18px;
            padding: 0;
            font-family: -apple-system, BlinkMacSystemFont, "Helvetica Neue", "Segoe UI", Roboto, Arial, sans-serif;
            color: var(--mbp-ink);
            opacity: 0;
            transform: scale(0.94) translateY(8px);
            pointer-events: none;
            transition: opacity 0.24s ease, transform 0.24s cubic-bezier(0.25, 0.8, 0.25, 1);
            z-index: 20;
            overflow: visible;
            display: flex;
            flex-direction: column;
        }
        .mbp-panel-wrap.show {
            opacity: 1;
            transform: scale(1) translateY(0);
            pointer-events: auto;
        }
        .mbp-panel-wrap.dragging { transition: none; }

        /* === 顶部极简拖拽栏 === */
        .mbp-panel-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 10px 14px 4px;
            cursor: move;
            user-select: none;
            flex-shrink: 0;
        }
        .mbp-drag-indicator {
            display: flex;
            align-items: center;
            gap: 6px;
            font-size: 9.5px;
            letter-spacing: 1.5px;
            color: var(--mbp-ink-soft);
            font-weight: 500;
        }
        .mbp-header-actions {
            display: flex;
            align-items: center;
            gap: 9px;
        }
        .mbp-icon-btn {
            background: transparent;
            border: none;
            color: var(--mbp-ink);
            cursor: pointer;
            font-size: 12px;
            opacity: 0.48;
            transition: opacity 0.18s, transform 0.18s, color 0.18s;
            padding: 2px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            position: relative;
        }
        .mbp-icon-btn:hover,
        .mbp-icon-btn.active {
            opacity: 1;
        }
        .mbp-panel-close:hover {
            color: var(--mbp-danger);
            transform: rotate(90deg);
        }

        /* === 主体区域 === */
        .mbp-body {
            padding: 4px 16px 14px;
        }

        /* === 柔和圆角方形封面区 === */
        .mbp-cover-frame {
            width: 144px;
            height: 144px;
            margin: 2px auto 0;
            border: 1px solid var(--mbp-cover-border);
            border-radius: 12px;
            background: var(--mbp-cover-bg);
            position: relative;
            overflow: hidden;
            display: flex;
            align-items: center;
            justify-content: center;
        }
        .mbp-cover-img {
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: block;
            opacity: 0;
            transition: opacity 0.3s ease;
        }
        .mbp-cover-img.loaded {
            opacity: 1;
        }
        .mbp-cover-placeholder {
            position: absolute;
            inset: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            pointer-events: none;
            color: var(--mbp-ink-faint);
            font-size: 26px;
            transition: opacity 0.25s ease;
        }
        .mbp-cover-placeholder.hidden {
            opacity: 0;
        }
        .mbp-icon-spin {
            animation: mbp-spin 6s linear infinite;
            animation-play-state: paused;
        }
        .mbp-icon-spin.playing {
            animation-play-state: running;
        }

        /* === 歌名与歌词信息区 === */
        .mbp-meta-zone {
            margin-top: 10px;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 3px;
        }
        .mbp-title-row {
            width: 100%;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 5px;
            min-width: 0;
        }

        .mbp-eq {
            display: none;
            align-items: flex-end;
            gap: 2px;
            height: 9px;
            flex-shrink: 0;
        }
        .mbp-eq.playing { display: flex; }
        .mbp-eq-bar {
            width: 2px;
            background: var(--mbp-ink);
            border-radius: 1px;
            animation: mbp-eq-anim 0.8s infinite ease-in-out alternate;
        }
        .mbp-eq-bar:nth-child(1) { animation-delay: 0s; }
        .mbp-eq-bar:nth-child(2) { animation-delay: 0.3s; }
        .mbp-eq-bar:nth-child(3) { animation-delay: 0.1s; }
        @keyframes mbp-eq-anim { 0% { height: 2px; } 100% { height: 9px; } }

        /* === 智能歌名滚动 === */
        .mbp-title-container {
            flex: 1 1 0;
            min-width: 0;
            overflow: hidden;
            position: relative;
            display: flex;
            align-items: center;
        }
        .mbp-song-title {
            flex: 1 1 0;
            min-width: 0;
            overflow: hidden;
            white-space: nowrap;
            position: relative;
            display: block;
            text-align: center;
            font-size: 12px;
            font-weight: 600;
            letter-spacing: 0.2px;
            color: var(--mbp-ink);
            padding: 0 2px;
        }
        .mbp-song-title.scrolling {
            text-align: left;
            -webkit-mask-image: linear-gradient(90deg, transparent 0px, #000 6px, #000 calc(100% - 10px), transparent 100%);
            mask-image: linear-gradient(90deg, transparent 0px, #000 6px, #000 calc(100% - 10px), transparent 100%);
        }
        .mbp-title-track {
            display: inline-flex;
            align-items: center;
            white-space: nowrap;
            will-change: transform;
        }
        .mbp-title-item {
            display: inline-block;
            white-space: nowrap;
            flex-shrink: 0;
        }
        .mbp-title-dup {
            display: none;
            white-space: nowrap;
            flex-shrink: 0;
            margin-left: 36px;
        }
        .mbp-song-title.scrolling .mbp-title-dup {
            display: inline-block;
        }
        .mbp-song-title.scrolling .mbp-title-track {
            animation: mbp-title-scroll var(--mbp-scroll-duration, 8s) linear infinite;
        }
        .mbp-song-title.scrolling:hover .mbp-title-track {
            animation-play-state: paused;
        }
        @keyframes mbp-title-scroll {
            0%, 18% { transform: translate3d(0, 0, 0); }
            100% { transform: translate3d(var(--mbp-scroll-offset, 0px), 0, 0); }
        }

        /* === 歌词 === */
        .mbp-lyrics-box {
            width: 100%;
            text-align: center;
            height: 32px;
            overflow: hidden;
            display: flex;
            flex-direction: column;
            justify-content: center;
            gap: 2px;
        }
        .mbp-lyrics-box.collapsed { display: none; }
        .mbp-lyric-line {
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            transition: opacity 0.25s ease;
        }
        .mbp-lyric-line.active {
            color: var(--mbp-ink);
            font-size: 11px;
            font-weight: 500;
            opacity: 0.92;
        }
        .mbp-lyric-line.next {
            color: var(--mbp-ink-soft);
            font-size: 10px;
            opacity: 0.65;
        }

        /* === 进度条（线在上、时间在左右下方） === */
        .mbp-progress-section {
            margin-top: 10px;
            display: flex;
            flex-direction: column;
            gap: 4px;
        }
        .mbp-progress-bar {
            width: 100%;
            height: 12px;
            display: flex;
            align-items: center;
            cursor: pointer;
            position: relative;
        }
        .mbp-progress-track {
            width: 100%;
            height: 2.5px;
            background: var(--mbp-track-bg);
            border-radius: 99px;
            position: relative;
            overflow: visible;
        }
        .mbp-progress-fill {
            height: 100%;
            background: var(--mbp-ink);
            border-radius: 99px;
            width: 0%;
            transition: width 0.1s linear;
            position: relative;
        }
        .mbp-progress-thumb {
            position: absolute;
            right: -4px;
            top: 50%;
            transform: translateY(-50%) scale(0);
            width: 9px;
            height: 9px;
            border-radius: 50%;
            background: var(--mbp-ink);
            transition: transform 0.15s ease;
        }
        .mbp-progress-bar:hover .mbp-progress-thumb,
        .mbp-progress-bar.dragging .mbp-progress-thumb {
            transform: translateY(-50%) scale(1);
        }
        .mbp-progress-bar.dragging .mbp-progress-fill {
            transition: none;
        }
        .mbp-time-row {
            display: flex;
            justify-content: space-between;
            align-items: center;
        }
        .mbp-time {
            font-size: 10px;
            color: var(--mbp-ink-soft);
            font-variant-numeric: tabular-nums;
            letter-spacing: 0.2px;
            user-select: none;
        }

        /* === 主控制行：左播放模式 | 中 上一首 + 圆框播放/暂停 + 下一首 | 右音量 === */
        .mbp-controls-main {
            margin-top: 8px;
            display: grid;
            grid-template-columns: 28px 1fr 28px;
            align-items: center;
        }
        .mbp-transport {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 18px;
        }
        .mbp-btn {
            background: transparent;
            border: none;
            color: var(--mbp-ink);
            cursor: pointer;
            padding: 0;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            transition: transform 0.16s ease, opacity 0.16s ease;
            position: relative;
        }
        .mbp-btn:hover {
            transform: scale(1.08);
        }
        .mbp-btn:active {
            transform: scale(0.95);
        }

        /* 左侧播放模式按钮（替换原爱心位置） */
        .mbp-mode-btn {
            font-size: 14px;
            justify-self: start;
            opacity: 0.78;
            padding: 2px;
        }
        .mbp-mode-btn:hover {
            opacity: 1;
        }
        .mbp-repeat-one {
            position: absolute;
            top: -4px;
            right: -5px;
            font-size: 8px;
            font-weight: 700;
            line-height: 1;
            color: var(--mbp-ink);
        }

        .mbp-prev-btn,
        .mbp-next-btn {
            font-size: 16px;
        }

        .mbp-play-btn {
            width: 42px;
            height: 42px;
            border-radius: 50%;
            border: 1.25px solid var(--mbp-ink);
            font-size: 16px;
            background: transparent;
            color: var(--mbp-ink);
        }
        .mbp-play-btn .fa-play {
            margin-left: 2px;
        }

        /* === 音量弹出滑块 === */
        .mbp-volume-wrap {
            position: relative;
            justify-self: end;
            display: flex;
            align-items: center;
            justify-content: center;
        }
        .mbp-vol-btn {
            font-size: 13.5px;
            opacity: 0.76;
        }
        .mbp-vol-btn:hover,
        .mbp-volume-wrap.expanded .mbp-vol-btn {
            opacity: 1;
        }
        .mbp-vol-popover {
            position: absolute;
            bottom: calc(100% + 8px);
            right: -4px;
            width: 28px;
            height: 88px;
            padding: 9px 0;
            background: var(--mbp-popover-bg);
            backdrop-filter: blur(18px) saturate(160%);
            -webkit-backdrop-filter: blur(18px) saturate(160%);
            border: 1px solid var(--mbp-border-ring);
            border-radius: 10px;
            box-shadow: var(--mbp-shadow);
            display: flex;
            align-items: center;
            justify-content: center;
            opacity: 0;
            pointer-events: none;
            transform: translateY(4px);
            transition: opacity 0.18s ease, transform 0.18s ease;
            z-index: 30;
        }
        .mbp-volume-wrap:hover .mbp-vol-popover,
        .mbp-volume-wrap.expanded .mbp-vol-popover {
            opacity: 1;
            pointer-events: auto;
            transform: translateY(0);
        }
        .mbp-volume-slider {
            width: 18px;
            height: 66px;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
        }
        .mbp-vol-track {
            width: 3px;
            height: 100%;
            background: var(--mbp-track-bg);
            border-radius: 99px;
            position: relative;
            display: flex;
            align-items: flex-end;
        }
        .mbp-vol-fill {
            width: 100%;
            height: 80%;
            background: var(--mbp-ink);
            border-radius: 99px;
            position: relative;
        }
        .mbp-vol-thumb {
            position: absolute;
            top: -4px;
            left: 50%;
            transform: translateX(-50%);
            width: 8px;
            height: 8px;
            border-radius: 50%;
            background: var(--mbp-ink);
        }

        /* === 内联提示（无提示时零占位） === */
        .mbp-inline-toast {
            text-align: center;
            font-size: 10.5px;
            color: var(--mbp-ink-soft);
            opacity: 0;
            height: 0;
            margin-top: 0;
            overflow: hidden;
            white-space: nowrap;
            text-overflow: ellipsis;
            transition: opacity 0.25s ease, height 0.25s ease, margin-top 0.25s ease;
            pointer-events: none;
            user-select: none;
        }
        .mbp-inline-toast.visible {
            opacity: 1;
            height: 16px;
            margin-top: 6px;
        }

        /* === 展开子面板（搜索 / 播放列表） === */
        .mbp-sub-panel {
            display: none;
            margin-top: 10px;
            padding-top: 10px;
            border-top: 1px solid var(--mbp-border-line);
            font-size: 11.5px;
            max-height: 175px;
            overflow-y: auto;
        }
        .mbp-sub-panel::-webkit-scrollbar { width: 3px; }
        .mbp-sub-panel::-webkit-scrollbar-thumb { background: var(--mbp-ink-faint); border-radius: 99px; }

        .mbp-sub-panel-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 6px;
            padding-bottom: 5px;
            border-bottom: 1px solid var(--mbp-border-line);
        }
        .mbp-sub-panel-title {
            font-size: 10.5px;
            letter-spacing: 0.6px;
            color: var(--mbp-ink-soft);
            font-weight: 500;
        }
        .mbp-clear-btn {
            background: transparent;
            border: none;
            color: var(--mbp-ink-soft);
            cursor: pointer;
            font-size: 11.5px;
            transition: color 0.18s;
            padding: 2px 4px;
        }
        .mbp-clear-btn:hover {
            color: var(--mbp-danger);
        }

        .mbp-search-box {
            display: flex;
            gap: 6px;
            margin-bottom: 8px;
        }
        .mbp-input {
            flex-grow: 1;
            min-width: 0;
            background: var(--mbp-input-bg);
            border: 1px solid var(--mbp-border-line);
            border-radius: 10px;
            padding: 5px 10px;
            color: var(--mbp-ink);
            font-size: 11.5px;
            box-shadow: none !important;
            font-family: inherit;
        }
        .mbp-input::placeholder { color: var(--mbp-ink-soft); }
        .mbp-input:focus { border-color: var(--mbp-ink); }

        .mbp-search-go {
            width: 28px;
            border: 1px solid var(--mbp-border-ring);
            border-radius: 10px;
            font-size: 11.5px;
            flex-shrink: 0;
        }
        .mbp-search-go:hover {
            background: var(--mbp-ink);
            color: var(--mbp-bg);
            transform: none;
        }

        .mbp-list-item {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 6px;
            padding: 5px 8px;
            border-radius: 8px;
            margin-bottom: 2px;
            cursor: pointer;
            transition: background 0.16s;
            font-size: 11.5px;
            color: var(--mbp-ink);
        }
        .mbp-list-item:hover { background: var(--mbp-item-hover); }
        .mbp-list-item.playing {
            font-weight: 600;
            background: var(--mbp-item-active);
        }

        .mbp-item-info {
            flex-grow: 1;
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .mbp-item-actions {
            display: flex;
            gap: 8px;
            opacity: 0.55;
            flex-shrink: 0;
        }
        .mbp-list-item:hover .mbp-item-actions { opacity: 1; }

        .mbp-loading {
            text-align: center;
            padding: 8px;
            color: var(--mbp-ink-soft);
            font-size: 11px;
        }
    `;
    shadow.appendChild(style);

    // 主题根容器
    const root = targetDocument.createElement('div');
    root.className = 'mbp-root ' + (isDarkMode ? 'dark' : 'light');
    shadow.appendChild(root);

    // 构建悬浮球（未播放时收起显示）
    const ball = targetDocument.createElement('div');
    ball.className = 'mbp-float-ball';
    ball.innerHTML = '<div class="mbp-mini-icon"><i class="fas fa-music"></i></div>';
    ball.style.left = (targetWindow.innerWidth - 50 - CONFIG.SAFE_MARGIN) + 'px';
    ball.style.top = (targetWindow.innerHeight * 0.45) + 'px';
    root.appendChild(ball);

    // 构建播放中收起后的全透明迷你浮条（完全对应参考图：时间+细线圆点进度条 / 5键控制行）
    const miniBar = targetDocument.createElement('div');
    miniBar.className = 'mbp-mini-bar';
    miniBar.style.left = Math.max(CONFIG.SAFE_MARGIN, targetWindow.innerWidth - 238 - CONFIG.SAFE_MARGIN) + 'px';
    miniBar.style.top = (targetWindow.innerHeight * 0.45) + 'px';
    miniBar.innerHTML = `
        <div class="mbp-mini-progress-row">
            <span class="mbp-mini-time mbp-mini-time-current">00:00</span>
            <div class="mbp-mini-progress-bar">
                <div class="mbp-mini-progress-track">
                    <div class="mbp-mini-progress-dot"></div>
                </div>
            </div>
            <span class="mbp-mini-time mbp-mini-time-total">00:00</span>
        </div>
        <div class="mbp-mini-controls-row">
            <button class="mbp-mini-btn sm mbp-mini-mode-btn" title="切换播放模式"><i class="fas fa-random"></i></button>
            <button class="mbp-mini-btn lg mbp-mini-prev-btn" title="上一首"><i class="fas fa-backward"></i></button>
            <button class="mbp-mini-btn play mbp-mini-play-btn" title="播放/暂停"><i class="fas fa-pause"></i></button>
            <button class="mbp-mini-btn lg mbp-mini-next-btn" title="下一首"><i class="fas fa-forward"></i></button>
            <button class="mbp-mini-btn sm mbp-mini-expand-btn" title="展开播放器"><i class="fas fa-list-ul"></i></button>
        </div>
    `;
    root.appendChild(miniBar);

    // 构建主面板
    const panel = targetDocument.createElement('div');
    panel.className = 'mbp-panel-wrap';
    panel.innerHTML = `
        <div class="mbp-panel-header">
            <span class="mbp-drag-indicator">PLAYER</span>
            <div class="mbp-header-actions">
                <button class="mbp-icon-btn mbp-lyric-toggle active" title="显示/隐藏歌词"><i class="fas fa-closed-captioning"></i></button>
                <button class="mbp-icon-btn mbp-list-toggle" title="播放列表"><i class="fas fa-list-ul"></i></button>
                <button class="mbp-icon-btn mbp-search-toggle" title="搜索歌曲"><i class="fas fa-search"></i></button>
                <button class="mbp-icon-btn mbp-theme-btn" title="切换日夜模式"><i class="fas fa-moon"></i></button>
                <button class="mbp-icon-btn mbp-panel-close" title="收起面板"><i class="fas fa-times"></i></button>
            </div>
        </div>
        <div class="mbp-body">
            <div class="mbp-cover-frame">
                <img class="mbp-cover-img" referrerpolicy="no-referrer" alt="">
                <div class="mbp-cover-placeholder">
                    <i class="fas fa-compact-disc mbp-icon-spin"></i>
                </div>
            </div>

            <div class="mbp-meta-zone">
                <div class="mbp-title-row">
                    <div class="mbp-title-container">
                        <span class="mbp-song-title">
                            <span class="mbp-title-track">
                                <span class="mbp-title-item">暂无歌曲</span>
                                <span class="mbp-title-dup" aria-hidden="true"></span>
                            </span>
                        </span>
                    </div>
                    <div class="mbp-eq">
                        <div class="mbp-eq-bar"></div>
                        <div class="mbp-eq-bar"></div>
                        <div class="mbp-eq-bar"></div>
                    </div>
                </div>
                <div class="mbp-lyrics-box">
                    <div class="mbp-lyric-line active" id="mbp-lyric-1">等待播放...</div>
                    <div class="mbp-lyric-line next" id="mbp-lyric-2"></div>
                </div>
            </div>

            <div class="mbp-progress-section">
                <div class="mbp-progress-bar">
                    <div class="mbp-progress-track">
                        <div class="mbp-progress-fill">
                            <div class="mbp-progress-thumb"></div>
                        </div>
                    </div>
                </div>
                <div class="mbp-time-row">
                    <span class="mbp-time mbp-time-current">0:00</span>
                    <span class="mbp-time mbp-time-total">0:00</span>
                </div>
            </div>

            <div class="mbp-controls-main">
                <button class="mbp-btn mbp-mode-btn" title="播放模式"><i class="fas fa-retweet"></i></button>
                <div class="mbp-transport">
                    <button class="mbp-btn mbp-prev-btn" title="上一首"><i class="fas fa-step-backward"></i></button>
                    <button class="mbp-btn mbp-play-btn" title="播放/暂停"><i class="fas fa-play"></i></button>
                    <button class="mbp-btn mbp-next-btn" title="下一首"><i class="fas fa-step-forward"></i></button>
                </div>
                <div class="mbp-volume-wrap">
                    <button class="mbp-btn mbp-vol-btn" title="静音/调节音量"><i class="fas fa-volume-up"></i></button>
                    <div class="mbp-vol-popover">
                        <div class="mbp-volume-slider" title="滑动调节音量">
                            <div class="mbp-vol-track">
                                <div class="mbp-vol-fill">
                                    <div class="mbp-vol-thumb"></div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div class="mbp-inline-toast"></div>

            <div class="mbp-sub-panel mbp-search-panel">
                <div class="mbp-search-box">
                    <input type="text" class="mbp-input mbp-search-input" placeholder="输入 歌名 - 歌手">
                    <button class="mbp-btn mbp-search-go"><i class="fas fa-arrow-right"></i></button>
                </div>
                <div class="mbp-search-results"></div>
            </div>

            <div class="mbp-sub-panel mbp-list-panel">
                <div class="mbp-sub-panel-header">
                    <span class="mbp-sub-panel-title">播放列表</span>
                    <button class="mbp-clear-btn" title="清空歌单"><i class="fas fa-trash-alt"></i></button>
                </div>
                <div class="mbp-playlist"></div>
            </div>
        </div>
    `;
    root.appendChild(panel);

    // 隔离面板、迷你浮条与悬浮球的事件冒泡
    ['keydown', 'keyup', 'keypress', 'click'].forEach(evtName => {
        panel.addEventListener(evtName, (e) => e.stopPropagation());
        miniBar.addEventListener(evtName, (e) => e.stopPropagation());
    });
    ball.addEventListener('click', (e) => e.stopPropagation());

    // DOM 引用
    const miniIcon = ball.querySelector('.mbp-mini-icon');
    const panelHeader = panel.querySelector('.mbp-panel-header');
    const panelClose = panel.querySelector('.mbp-panel-close');
    const themeBtn = panel.querySelector('.mbp-theme-btn');
    const lyricToggleBtn = panel.querySelector('.mbp-lyric-toggle');
    const listToggleBtn = panel.querySelector('.mbp-list-toggle');
    const searchToggleBtn = panel.querySelector('.mbp-search-toggle');
    const panelBody = panel.querySelector('.mbp-body');

    const coverImg = panelBody.querySelector('.mbp-cover-img');
    const coverPlaceholder = panelBody.querySelector('.mbp-cover-placeholder');
    const discIcon = panelBody.querySelector('.mbp-icon-spin');
    const titleEl = panelBody.querySelector('.mbp-song-title');
    const titleMainEl = panelBody.querySelector('.mbp-title-item');
    const titleDupEl = panelBody.querySelector('.mbp-title-dup');
    const eqAnim = panelBody.querySelector('.mbp-eq');
    const playBtn = panelBody.querySelector('.mbp-play-btn');
    const modeBtn = panelBody.querySelector('.mbp-mode-btn');
    const listPanel = panelBody.querySelector('.mbp-list-panel');
    const searchPanel = panelBody.querySelector('.mbp-search-panel');
    const playlistContainer = panelBody.querySelector('.mbp-playlist');
    const searchResultsContainer = panelBody.querySelector('.mbp-search-results');
    const searchInput = panelBody.querySelector('.mbp-search-input');
    const lyricBox = panelBody.querySelector('.mbp-lyrics-box');
    const lyricLine1 = panelBody.querySelector('#mbp-lyric-1');
    const lyricLine2 = panelBody.querySelector('#mbp-lyric-2');
    const inlineToast = panelBody.querySelector('.mbp-inline-toast');

    // 迷你浮条 DOM 引用
    const miniTimeCurrent = miniBar.querySelector('.mbp-mini-time-current');
    const miniTimeTotal = miniBar.querySelector('.mbp-mini-time-total');
    const miniProgressBar = miniBar.querySelector('.mbp-mini-progress-bar');
    const miniProgressDot = miniBar.querySelector('.mbp-mini-progress-dot');
    const miniModeBtn = miniBar.querySelector('.mbp-mini-mode-btn');
    const miniPrevBtn = miniBar.querySelector('.mbp-mini-prev-btn');
    const miniPlayBtn = miniBar.querySelector('.mbp-mini-play-btn');
    const miniNextBtn = miniBar.querySelector('.mbp-mini-next-btn');
    const miniExpandBtn = miniBar.querySelector('.mbp-mini-expand-btn');

    // 封面加载事件
    let lastRenderedCover = '';
    coverImg.addEventListener('load', () => {
        if (coverImg.getAttribute('src')) {
            coverImg.classList.add('loaded');
            coverPlaceholder.classList.add('hidden');
        }
    });
    coverImg.addEventListener('error', () => {
        coverImg.classList.remove('loaded');
        coverPlaceholder.classList.remove('hidden');
    });

    // 智能歌名滚动状态
    let lastRenderedTitle = '暂无歌曲';
    let lastScrollDistance = 0;

    function updateTitleScroll(forceReset = false) {
        if (!container.isConnected || !isWidgetVisible) return;
        const availableWidth = titleEl.clientWidth - 4;
        if (availableWidth <= 0) return;

        const textWidth = Math.ceil(titleMainEl.scrollWidth);
        const shouldScroll = textWidth > availableWidth + 1;

        if (!shouldScroll) {
            if (titleEl.classList.contains('scrolling')) {
                titleEl.classList.remove('scrolling');
                titleEl.style.removeProperty('--mbp-scroll-offset');
                titleEl.style.removeProperty('--mbp-scroll-duration');
                lastScrollDistance = 0;
            }
            return;
        }

        const distance = textWidth + CONFIG.TITLE_SCROLL_GAP;
        const moveDuration = distance / CONFIG.TITLE_SCROLL_SPEED;
        const totalDuration = Math.max(5, Number((moveDuration / (1 - CONFIG.TITLE_PAUSE_RATIO)).toFixed(2)));

        if (forceReset || !titleEl.classList.contains('scrolling') || Math.abs(lastScrollDistance - distance) > 2) {
            if (forceReset) {
                titleEl.classList.remove('scrolling');
                void titleEl.offsetWidth;
            }
            titleEl.style.setProperty('--mbp-scroll-offset', `-${distance}px`);
            titleEl.style.setProperty('--mbp-scroll-duration', `${totalDuration}s`);
            titleEl.classList.add('scrolling');
            lastScrollDistance = distance;
        }
    }

    let titleResizeObserver = null;
    if (typeof ResizeObserver === 'function') {
        titleResizeObserver = new ResizeObserver(() => {
            updateTitleScroll(false);
        });
        titleResizeObserver.observe(titleEl);
    }

    // 轻量内联提示
    let toastTimer = null;
    function showInlineToast(text) {
        if (!inlineToast) return;
        inlineToast.textContent = text;
        inlineToast.classList.add('visible');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            inlineToast.classList.remove('visible');
        }, 2500);
    }

    // 进度条引用
    const progressBar = panelBody.querySelector('.mbp-progress-bar');
    const progressFill = panelBody.querySelector('.mbp-progress-fill');
    const timeCurrent = panelBody.querySelector('.mbp-time-current');
    const timeTotal = panelBody.querySelector('.mbp-time-total');

    // 音量元素引用
    const volumeWrap = panelBody.querySelector('.mbp-volume-wrap');
    const volBtn = panelBody.querySelector('.mbp-vol-btn');
    const volSlider = panelBody.querySelector('.mbp-volume-slider');
    const volFill = panelBody.querySelector('.mbp-vol-fill');

    // --- 日夜模式切换 ---
    function applyTheme() {
        root.className = 'mbp-root ' + (isDarkMode ? 'dark' : 'light');
        themeBtn.innerHTML = isDarkMode ? '<i class="fas fa-sun"></i>' : '<i class="fas fa-moon"></i>';
        themeBtn.title = isDarkMode ? '切换到日间模式' : '切换到夜间模式';
        try { localStorage.setItem('mbp_theme', isDarkMode ? 'dark' : 'light'); } catch (e) {}
    }

    themeBtn.onclick = () => {
        isDarkMode = !isDarkMode;
        applyTheme();
    };
    applyTheme();

    // --- 边界约束 ---
    function enforceBounds(element, isCompact) {
        let curLeft = parseFloat(element.style.left) || 0;
        let curTop = parseFloat(element.style.top) || 0;
        const elW = element.offsetWidth;
        const elH = element.offsetHeight;
        const maxLeft = targetWindow.innerWidth - elW - CONFIG.SAFE_MARGIN;
        const maxTop = targetWindow.innerHeight - (isCompact ? elH : 60) - CONFIG.SAFE_MARGIN;
        element.style.left = Math.max(CONFIG.SAFE_MARGIN, Math.min(curLeft, maxLeft)) + 'px';
        element.style.top = Math.max(CONFIG.SAFE_MARGIN, Math.min(curTop, maxTop)) + 'px';
    }

    const onWindowResize = () => {
        if (!isWidgetVisible) return;
        if (currentState === STATES.PANEL_OPEN) enforceBounds(panel, false);
        if (currentState === STATES.IDLE) {
            if (isMiniBarMode) enforceBounds(miniBar, true);
            else enforceBounds(ball, true);
        }
        updateTitleScroll(false);
    };
    targetWindow.addEventListener('resize', onWindowResize);

    // --- 同步收起态展示（播放中退出界面 -> 悬浮球消失，只显示透明迷你浮条；未播放 -> 显示悬浮球） ---
    function syncCollapsedView() {
        if (currentState === STATES.PANEL_OPEN || currentState === STATES.PANEL_DRAGGING) return;
        if (state.isPlaying) {
            isMiniBarMode = true;
        }
        if (isMiniBarMode) {
            ball.classList.add('hidden');
            miniBar.classList.add('show');
            if (isWidgetVisible) enforceBounds(miniBar, true);
        } else {
            miniBar.classList.remove('show');
            ball.classList.remove('hidden');
            if (isWidgetVisible) enforceBounds(ball, true);
        }
    }

    // --- 拖拽引擎（支持悬浮球、透明迷你浮条、主面板） ---
    function makeDraggable(element, handle, modeType) {
        let startX, startY, initialLeft, initialTop;
        let isDragging = false;
        let rafId;

        const onDown = (e) => {
            if (modeType !== 'ball' && e.target.closest('button, .mbp-mini-progress-bar')) return;
            if (modeType === 'ball' && currentState !== STATES.IDLE) return;
            if (modeType === 'mini' && currentState !== STATES.IDLE) return;
            if (modeType === 'panel' && currentState !== STATES.PANEL_OPEN) return;

            const evt = e.type.includes('touch') ? e.touches[0] : e;
            startX = evt.clientX;
            startY = evt.clientY;
            const rect = element.getBoundingClientRect();
            initialLeft = rect.left;
            initialTop = rect.top;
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
                    element.classList.add('dragging');
                    currentState = modeType === 'ball'
                        ? STATES.BALL_DRAGGING
                        : (modeType === 'mini' ? STATES.MINI_DRAGGING : STATES.PANEL_DRAGGING);
                } else return;
            }
            e.preventDefault();

            if (rafId) cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(() => {
                let newLeft = initialLeft + dx;
                let newTop = initialTop + dy;
                const elW = element.offsetWidth;
                const elH = element.offsetHeight;
                const isCompact = modeType !== 'panel';
                const maxLeft = targetWindow.innerWidth - elW - CONFIG.SAFE_MARGIN;
                const maxTop = targetWindow.innerHeight - (isCompact ? elH : 60) - CONFIG.SAFE_MARGIN;
                element.style.left = Math.max(CONFIG.SAFE_MARGIN, Math.min(newLeft, maxLeft)) + 'px';
                element.style.top = Math.max(CONFIG.SAFE_MARGIN, Math.min(newTop, maxTop)) + 'px';
            });
        };

        const onUp = () => {
            targetDocument.removeEventListener('mousemove', onMove);
            targetDocument.removeEventListener('touchmove', onMove);
            targetDocument.removeEventListener('mouseup', onUp);
            targetDocument.removeEventListener('touchend', onUp);
            if (rafId) cancelAnimationFrame(rafId);

            if (!isDragging) {
                if (modeType === 'ball') openPanel(ball);
            } else {
                element.classList.remove('dragging');
                if (modeType === 'panel') {
                    currentState = STATES.PANEL_OPEN;
                    enforceBounds(element, false);
                } else {
                    currentState = STATES.IDLE;
                    enforceBounds(element, true);
                }
            }
            isDragging = false;
        };

        handle.addEventListener('mousedown', onDown);
        handle.addEventListener('touchstart', onDown, { passive: true });
    }

    function openPanel(anchorEl) {
        const sourceRect = (anchorEl || (isMiniBarMode ? miniBar : ball)).getBoundingClientRect();
        currentState = STATES.PANEL_OPEN;
        ball.classList.add('hidden');
        miniBar.classList.remove('show');
        panel.classList.add('show');

        const panelW = panel.offsetWidth || 236;
        const panelH = panel.offsetHeight || 340;
        let pLeft = Math.max(CONFIG.SAFE_MARGIN, Math.min(sourceRect.left + sourceRect.width - panelW, targetWindow.innerWidth - panelW - CONFIG.SAFE_MARGIN));
        let pTop = Math.max(CONFIG.SAFE_MARGIN, Math.min(sourceRect.top - 80, targetWindow.innerHeight - Math.min(panelH, targetWindow.innerHeight - 20) - CONFIG.SAFE_MARGIN));
        panel.style.left = pLeft + 'px';
        panel.style.top = pTop + 'px';

        requestAnimationFrame(() => updateTitleScroll(false));
    }

    function closePanel() {
        const panelRect = panel.getBoundingClientRect();
        currentState = STATES.IDLE;
        panel.classList.remove('show');

        // 播放音乐时退出界面：按钮（悬浮球）消失，只显示全透明迷你浮条；未播放时恢复悬浮球
        isMiniBarMode = Boolean(state.isPlaying);
        if (isMiniBarMode) {
            const miniW = miniBar.offsetWidth || 224;
            const miniH = miniBar.offsetHeight || 56;
            const targetLeft = Math.max(CONFIG.SAFE_MARGIN, Math.min(panelRect.left + (panelRect.width - miniW) / 2, targetWindow.innerWidth - miniW - CONFIG.SAFE_MARGIN));
            const targetTop = Math.max(CONFIG.SAFE_MARGIN, Math.min(panelRect.top + panelRect.height - miniH, targetWindow.innerHeight - miniH - CONFIG.SAFE_MARGIN));
            miniBar.style.left = targetLeft + 'px';
            miniBar.style.top = targetTop + 'px';
        }
        syncCollapsedView();
    }

    panelClose.onclick = closePanel;
    makeDraggable(ball, ball, 'ball');
    makeDraggable(miniBar, miniBar, 'mini');
    makeDraggable(panel, panelHeader, 'panel');

    // --- 工具函数 ---
    function escapeHtml(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function normalizeImageUrl(url) {
        if (!url || typeof url !== 'string') return '';
        const trimmed = url.trim();
        if (!trimmed) return '';
        if (trimmed.startsWith('//')) return 'https:' + trimmed;
        if (trimmed.startsWith('http://')) return 'https://' + trimmed.slice(7);
        return trimmed;
    }

    function parseLyric(lrc) {
        if (!lrc) return [];
        const lines = lrc.split('\n');
        const result = [];
        const timeReg = /\[(\d{2}):(\d{2})\.(\d{2,3})\]/;
        for (let line of lines) {
            const match = timeReg.exec(line);
            if (match) {
                const m = parseInt(match[1], 10);
                const s = parseInt(match[2], 10);
                const ms = parseInt(match[3], 10);
                const time = m * 60 + s + ms / (match[3].length === 2 ? 100 : 1000);
                const text = line.replace(timeReg, '').trim();
                if (text) result.push({ time, text });
            }
        }
        return result;
    }

    function getDisplayStr(name, artist) {
        let str = name || '未知歌曲';
        if (artist && artist !== '未知歌手' && !str.includes(artist)) {
            str += ` - ${artist}`;
        }
        return str;
    }

    function formatTime(seconds) {
        if (!seconds || isNaN(seconds) || !isFinite(seconds)) return '0:00';
        const m = Math.floor(seconds / 60);
        const s = Math.floor(seconds % 60);
        return `${m}:${s < 10 ? '0' : ''}${s}`;
    }

    function formatMiniTime(seconds) {
        if (!seconds || isNaN(seconds) || !isFinite(seconds)) return '00:00';
        const m = Math.floor(seconds / 60);
        const s = Math.floor(seconds % 60);
        return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
    }

    // --- GD音乐台 API 适配层 ---
    const GDMusicAPI = {
        async requestJson(params) {
            const url = `${CONFIG.API_BASE}?${new URLSearchParams(params).toString()}`;
            const resp = await fetch(url);
            if (!resp.ok) {
                throw new Error(`HTTP ${resp.status}`);
            }
            return resp.json();
        },

        normalizeArtist(artist) {
            if (Array.isArray(artist)) return artist.filter(Boolean).join(' / ') || '未知歌手';
            return artist || '未知歌手';
        },

        async search(keyword, source = 'netease', count = 15, pages = 1) {
            const data = await this.requestJson({
                types: 'search',
                source,
                name: keyword,
                count: String(count),
                pages: String(pages)
            });
            if (!Array.isArray(data)) return [];
            return data.map(item => ({
                id: String(item.id || ''),
                name: item.name || keyword,
                artist: this.normalizeArtist(item.artist),
                album: item.album || '',
                pic_id: item.pic_id ? String(item.pic_id) : '',
                lyric_id: String(item.lyric_id || item.id || ''),
                source: item.source || source
            })).filter(item => item.id);
        },

        async searchWithFallback(keyword, count = 15) {
            for (const source of CONFIG.SOURCES) {
                try {
                    const list = await this.search(keyword, source, count, 1);
                    if (list.length > 0) return list;
                } catch (e) {
                    console.warn(`[MBP] 音源 ${source} 搜索失败:`, e);
                }
            }
            return [];
        },

        async getUrl(id, source = 'netease') {
            const brList = ['320', '192', '128'];
            for (const br of brList) {
                try {
                    const data = await this.requestJson({
                        types: 'url',
                        source,
                        id: String(id),
                        br
                    });
                    if (data && data.url) {
                        return data.url;
                    }
                } catch (e) {
                    console.warn(`[MBP] 获取播放链接失败 (${source}/${id}/${br}):`, e);
                }
            }
            return null;
        },

        async getLyric(lyricId, source = 'netease') {
            if (!lyricId) return '';
            try {
                const data = await this.requestJson({
                    types: 'lyric',
                    source,
                    id: String(lyricId)
                });
                return (data && data.lyric) ? data.lyric : '';
            } catch (e) {
                return '';
            }
        },

        async getPic(picId, source = 'netease') {
            if (!picId) return '';
            const sizes = ['300', '500'];
            for (const size of sizes) {
                try {
                    const data = await this.requestJson({
                        types: 'pic',
                        source,
                        id: String(picId),
                        size
                    });
                    if (data && data.url) {
                        return normalizeImageUrl(data.url);
                    }
                } catch (e) {
                    console.warn(`[MBP] 获取封面失败 (${source}/${picId}/${size}):`, e);
                }
            }
            return '';
        },

        async findCoverForSong(song) {
            if (!song) return '';
            const source = song.source || 'netease';
            if (song.pic_id) {
                const directPic = await this.getPic(song.pic_id, source);
                if (directPic) return directPic;
            }
            const kw = (song.name && song.artist && song.artist !== '未知歌手' && song.artist !== 'AI推荐')
                ? `${song.name} ${song.artist}`
                : (song.keyword || song.name || '');
            if (!kw) return '';

            for (const src of CONFIG.SOURCES) {
                try {
                    const list = await this.search(kw, src, 5, 1);
                    const matched = list.find(item => item.pic_id && (
                        (song.id && item.id === String(song.id) && item.source === song.source) ||
                        item.name === song.name
                    )) || list.find(item => item.pic_id);
                    if (matched && matched.pic_id) {
                        song.pic_id = matched.pic_id;
                        const picUrl = await this.getPic(matched.pic_id, matched.source || src);
                        if (picUrl) return picUrl;
                    }
                } catch (e) {}
            }
            return '';
        },

        async resolveTrack(track) {
            const source = track.source || 'netease';
            const [url, lyric, pic] = await Promise.all([
                this.getUrl(track.id, source),
                this.getLyric(track.lyric_id || track.id, source),
                this.findCoverForSong(track)
            ]);
            if (!url) {
                throw new Error('VIP或版权限制，暂无可用音源');
            }
            return {
                Url: url,
                Name: track.name,
                Singer: track.artist,
                Lyric: lyric,
                Pic: pic,
                id: track.id,
                pic_id: track.pic_id || '',
                lyric_id: track.lyric_id || track.id,
                source
            };
        },

        async resolveByKeyword(keyword) {
            for (const source of CONFIG.SOURCES) {
                try {
                    const candidates = await this.search(keyword, source, 5, 1);
                    for (const cand of candidates) {
                        const url = await this.getUrl(cand.id, cand.source);
                        if (url) {
                            const [lyric, pic] = await Promise.all([
                                this.getLyric(cand.lyric_id || cand.id, cand.source),
                                this.getPic(cand.pic_id || '', cand.source)
                            ]);
                            return {
                                Url: url,
                                Name: cand.name,
                                Singer: cand.artist,
                                Lyric: lyric,
                                Pic: pic,
                                id: cand.id,
                                pic_id: cand.pic_id || '',
                                lyric_id: cand.lyric_id || cand.id,
                                source: cand.source
                            };
                        }
                    }
                } catch (e) {
                    console.warn(`[MBP] 音源 ${source} 解析失败:`, e);
                }
            }
            throw new Error('未找到可用音源');
        }
    };

    // 全局状态初始化
    if (!targetWindow.MBP_State) {
        let initialVol = 0.8;
        let initialMuted = false;
        let initialMode = 0;
        try {
            const savedVol = localStorage.getItem('mbp_volume');
            if (savedVol !== null) initialVol = Math.max(0, Math.min(1, parseFloat(savedVol)));
            const savedMuted = localStorage.getItem('mbp_muted');
            if (savedMuted === 'true') initialMuted = true;
            const savedMode = localStorage.getItem('mbp_mode');
            if (savedMode !== null) {
                const parsedMode = parseInt(savedMode, 10);
                if (!isNaN(parsedMode) && parsedMode >= 0 && parsedMode <= 2) initialMode = parsedMode;
            }
        } catch (e) {}

        const globalAudio = new Audio();
        globalAudio.volume = initialMuted ? 0 : initialVol;

        targetWindow.MBP_State = {
            audio: globalAudio,
            playlist: [],
            currentIndex: -1,
            mode: initialMode,
            isPlaying: false,
            isLoading: false,
            cache: {},
            parsedLyrics: [],
            currentLyricIdx: -1,
            volume: initialVol,
            isMuted: initialMuted
        };

        try {
            const saved = localStorage.getItem('mbp_playlist');
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    targetWindow.MBP_State.playlist = parsed.map(s => ({
                        name: s.name || '',
                        artist: s.artist || '',
                        keyword: s.keyword || '',
                        id: s.id || '',
                        pic_id: s.pic_id || '',
                        lyric_id: s.lyric_id || '',
                        source: s.source || '',
                        url: null,
                        pic: normalizeImageUrl(s.pic || ''),
                        lyric: ''
                    }));
                }
            }
        } catch (e) { console.error('恢复歌单失败:', e); }

        const initState = targetWindow.MBP_State;
        initState.audio.addEventListener('play', () => { initState.isPlaying = true; targetWindow.dispatchEvent(new Event('mbp-update')); });
        initState.audio.addEventListener('pause', () => { initState.isPlaying = false; targetWindow.dispatchEvent(new Event('mbp-update')); });
        initState.audio.addEventListener('ended', () => {
            if (initState.mode === 1) {
                initState.audio.currentTime = 0;
                initState.audio.play();
            } else {
                targetWindow.MBP_Methods.next();
            }
        });
        initState.audio.addEventListener('timeupdate', () => {
            if (!initState.parsedLyrics || initState.parsedLyrics.length === 0) return;
            const ct = initState.audio.currentTime;
            let activeIdx = -1;
            for (let i = 0; i < initState.parsedLyrics.length; i++) {
                if (ct >= initState.parsedLyrics[i].time) activeIdx = i;
                else break;
            }
            if (activeIdx !== initState.currentLyricIdx) {
                initState.currentLyricIdx = activeIdx;
                targetWindow.dispatchEvent(new Event('mbp-lyric-update'));
            }
        });
        initState.audio.addEventListener('volumechange', () => {
            targetWindow.dispatchEvent(new Event('mbp-volume-update'));
        });
    }

    const state = targetWindow.MBP_State;

    // 每次脚本加载都更新保存与播放方法，确保热更新后立即生效
    targetWindow.MBP_SavePlaylist = function() {
        try {
            const toSave = state.playlist.map(s => ({
                name: s.name,
                artist: s.artist,
                keyword: s.keyword,
                id: s.id || '',
                pic_id: s.pic_id || '',
                pic: s.pic || '',
                lyric_id: s.lyric_id || '',
                source: s.source || ''
            }));
            localStorage.setItem('mbp_playlist', JSON.stringify(toSave));
        } catch (e) {}
    };

    targetWindow.MBP_Methods = {
        checkAudioAvailability(url) {
            return new Promise(resolve => {
                const a = new Audio();
                let timer;
                const ok = () => { cleanup(); resolve(true); };
                const bad = () => { cleanup(); resolve(false); };
                const cleanup = () => {
                    a.removeEventListener('loadedmetadata', ok);
                    a.removeEventListener('error', bad);
                    clearTimeout(timer);
                    a.src = '';
                };
                a.preload = 'metadata';
                a.src = url;
                timer = setTimeout(bad, 3000);
                a.addEventListener('loadedmetadata', ok);
                a.addEventListener('error', bad);
            });
        },

        getCacheKey(song) {
            if (song.source && song.id) return `${song.source}:${song.id}`;
            return song.keyword || `${song.name}-${song.artist}`;
        },

        async fetchSongData(song) {
            if (song.id && song.source) {
                return GDMusicAPI.resolveTrack(song);
            }
            return GDMusicAPI.resolveByKeyword(song.keyword || `${song.name} ${song.artist}`);
        },

        async ensureCover(song) {
            if (!song || song.pic || song._picFetching || song._picTried) return;
            song._picFetching = true;
            try {
                const picUrl = await GDMusicAPI.findCoverForSong(song);
                if (picUrl) {
                    song.pic = picUrl;
                    const cacheKey = this.getCacheKey(song);
                    if (state.cache[cacheKey]) state.cache[cacheKey].Pic = picUrl;
                    targetWindow.MBP_SavePlaylist();
                    targetWindow.dispatchEvent(new Event('mbp-update'));
                }
            } catch (e) {
                console.warn('[MBP] 补拉封面失败:', e);
            } finally {
                song._picFetching = false;
                song._picTried = true;
            }
        },

        async play(index) {
            if (index < 0 || index >= state.playlist.length) return;
            const song = state.playlist[index];

            if (!song.url) {
                state.isLoading = true;
                targetWindow.dispatchEvent(new Event('mbp-update'));

                try {
                    const cacheKey = this.getCacheKey(song);
                    let cached = state.cache[cacheKey];

                    if (cached && cached.Url) {
                        const stillOk = await this.checkAudioAvailability(cached.Url);
                        if (!stillOk) cached = null;
                    }

                    if (!cached) {
                        const result = await this.fetchSongData(song);
                        cached = result;
                        state.cache[cacheKey] = result;
                    }

                    song.url = cached.Url;
                    song.name = cached.Name || song.name;
                    song.artist = cached.Singer || song.artist;
                    song.lyric = cached.Lyric || '';
                    if (cached.Pic) song.pic = normalizeImageUrl(cached.Pic);
                    if (cached.id) song.id = cached.id;
                    if (cached.pic_id) song.pic_id = cached.pic_id;
                    if (cached.lyric_id) song.lyric_id = cached.lyric_id;
                    if (cached.source) song.source = cached.source;
                } catch (e) {
                    console.error(e);
                    state.isLoading = false;
                    targetWindow.dispatchEvent(new Event('mbp-update'));
                    targetWindow.dispatchEvent(new CustomEvent('mbp-toast', { detail: e.message || '获取音源失败，请重试' }));
                    return;
                }
                state.isLoading = false;
            }

            state.currentIndex = index;
            state.parsedLyrics = parseLyric(song.lyric);
            state.currentLyricIdx = -2;
            state.audio.src = song.url;
            state.audio.volume = state.isMuted ? 0 : state.volume;
            state.audio.play().catch(e => {
                console.error('播放失败:', e);
                targetWindow.dispatchEvent(new CustomEvent('mbp-toast', { detail: '音频播放失败，链接可能已失效' }));
            });
            targetWindow.MBP_SavePlaylist();
            targetWindow.dispatchEvent(new Event('mbp-update'));

            if (!song.pic) {
                this.ensureCover(song);
            }
        },

        togglePlay() {
            if (state.isLoading) return;
            if (state.currentIndex === -1 && state.playlist.length > 0) {
                this.play(0);
            } else if (state.audio.src) {
                state.isPlaying ? state.audio.pause() : state.audio.play();
            }
        },

        next() {
            if (state.playlist.length === 0 || state.isLoading) return;
            let nextIdx;
            if (state.mode === 2) {
                nextIdx = Math.floor(Math.random() * state.playlist.length);
            } else {
                nextIdx = (state.currentIndex + 1) % state.playlist.length;
            }
            this.play(nextIdx);
        },

        prev() {
            if (state.playlist.length === 0 || state.isLoading) return;
            let prevIdx;
            if (state.mode === 2) {
                prevIdx = Math.floor(Math.random() * state.playlist.length);
            } else {
                prevIdx = (state.currentIndex - 1 + state.playlist.length) % state.playlist.length;
            }
            this.play(prevIdx);
        },

        toggleMode() {
            state.mode = (state.mode + 1) % 3;
            try {
                localStorage.setItem('mbp_mode', state.mode.toString());
            } catch (e) {}
            targetWindow.dispatchEvent(new Event('mbp-update'));
        },

        setVolume(val) {
            const targetVal = Math.max(0, Math.min(1, val));
            state.volume = targetVal;
            state.isMuted = targetVal === 0;
            state.audio.volume = targetVal;
            try {
                localStorage.setItem('mbp_volume', targetVal.toString());
                localStorage.setItem('mbp_muted', state.isMuted ? 'true' : 'false');
            } catch (e) {}
            targetWindow.dispatchEvent(new Event('mbp-volume-update'));
        },

        toggleMute() {
            if (state.isMuted || state.audio.volume === 0) {
                state.isMuted = false;
                const recoverVol = state.volume > 0 ? state.volume : 0.8;
                state.volume = recoverVol;
                state.audio.volume = recoverVol;
            } else {
                state.isMuted = true;
                state.audio.volume = 0;
            }
            try {
                localStorage.setItem('mbp_muted', state.isMuted ? 'true' : 'false');
                localStorage.setItem('mbp_volume', state.volume.toString());
            } catch (e) {}
            targetWindow.dispatchEvent(new Event('mbp-volume-update'));
        },

        isSameSong(a, b) {
            if (a.id && b.id && a.source && b.source) {
                return a.id === b.id && a.source === b.source;
            }
            return a.keyword && b.keyword && a.keyword === b.keyword;
        },

        playNext(songObj, fromIndex = -1) {
            let targetSong = songObj;
            if (fromIndex >= 0 && fromIndex < state.playlist.length) {
                const [removed] = state.playlist.splice(fromIndex, 1);
                targetSong = removed;
                if (fromIndex < state.currentIndex) {
                    state.currentIndex--;
                }
            } else {
                const existingIdx = state.playlist.findIndex(s => this.isSameSong(s, targetSong));
                if (existingIdx >= 0) {
                    const [removed] = state.playlist.splice(existingIdx, 1);
                    targetSong = removed;
                    if (existingIdx < state.currentIndex) {
                        state.currentIndex--;
                    }
                }
            }
            let insertIdx = state.currentIndex >= 0 ? state.currentIndex + 1 : 0;
            state.playlist.splice(insertIdx, 0, targetSong);
            targetWindow.MBP_SavePlaylist();
            targetWindow.dispatchEvent(new Event('mbp-update'));
        },

        addSong(songObj, autoPlay = false) {
            state.playlist.push(songObj);
            targetWindow.MBP_SavePlaylist();
            if (autoPlay) this.play(state.playlist.length - 1);
            else targetWindow.dispatchEvent(new Event('mbp-update'));
        },

        removeSong(index) {
            state.playlist.splice(index, 1);
            if (state.currentIndex === index) {
                state.audio.pause();
                state.currentIndex = -1;
                if (state.playlist.length > 0) this.play(0);
            } else if (state.currentIndex > index) {
                state.currentIndex--;
            }
            targetWindow.MBP_SavePlaylist();
            targetWindow.dispatchEvent(new Event('mbp-update'));
        },

        clearAll() {
            state.audio.pause();
            state.audio.src = '';
            state.playlist = [];
            state.currentIndex = -1;
            state.parsedLyrics = [];
            state.currentLyricIdx = -1;
            state.isPlaying = false;
            targetWindow.MBP_SavePlaylist();
            targetWindow.dispatchEvent(new Event('mbp-update'));
        }
    };

    const methods = targetWindow.MBP_Methods;

    // --- 竖向音量弹出滑块交互 ---
    let isVolDragging = false;

    function renderVolumeUI() {
        if (!container.isConnected) return;
        const currentVol = state.audio.volume;
        const isMute = state.isMuted || currentVol === 0;

        let iconClass = 'fa-volume-up';
        if (isMute) iconClass = 'fa-volume-mute';
        else if (currentVol < 0.5) iconClass = 'fa-volume-down';

        volBtn.innerHTML = `<i class="fas ${iconClass}"></i>`;
        volFill.style.height = (isMute ? 0 : currentVol * 100) + '%';
    }

    function calculateVolPct(e) {
        const rect = volSlider.getBoundingClientRect();
        const clientY = e.type.includes('touch') ? e.touches[0].clientY : e.clientY;
        const ratio = (rect.bottom - clientY) / rect.height;
        return Math.max(0, Math.min(1, ratio));
    }

    const volDown = (e) => {
        isVolDragging = true;
        volSlider.classList.add('dragging');
        volumeWrap.classList.add('expanded');
        const pct = calculateVolPct(e);
        methods.setVolume(pct);

        targetDocument.addEventListener('mousemove', volMove, { passive: false });
        targetDocument.addEventListener('touchmove', volMove, { passive: false });
        targetDocument.addEventListener('mouseup', volUp);
        targetDocument.addEventListener('touchend', volUp);
        e.preventDefault();
        e.stopPropagation();
    };

    const volMove = (e) => {
        if (!isVolDragging) return;
        e.preventDefault();
        const pct = calculateVolPct(e);
        methods.setVolume(pct);
    };

    const volUp = () => {
        if (!isVolDragging) return;
        isVolDragging = false;
        volSlider.classList.remove('dragging');
        volumeWrap.classList.remove('expanded');
        targetDocument.removeEventListener('mousemove', volMove);
        targetDocument.removeEventListener('touchmove', volMove);
        targetDocument.removeEventListener('mouseup', volUp);
        targetDocument.removeEventListener('touchend', volUp);
    };

    volSlider.addEventListener('mousedown', volDown);
    volSlider.addEventListener('touchstart', volDown, { passive: false });
    volBtn.onclick = (e) => {
        e.stopPropagation();
        methods.toggleMute();
    };

    targetWindow.addEventListener('mbp-volume-update', renderVolumeUI);
    renderVolumeUI();

    // --- 进度条逻辑（主面板 + 全透明迷你浮条同步） ---
    let isProgressDragging = false;

    function updateProgress() {
        if (isProgressDragging) return;
        if (!container.isConnected) return;
        const duration = state.audio.duration || 0;
        const current = state.audio.currentTime || 0;
        const pct = duration > 0 ? (current / duration) * 100 : 0;

        progressFill.style.width = pct + '%';
        timeCurrent.textContent = formatTime(current);
        timeTotal.textContent = formatTime(duration);

        miniProgressDot.style.left = pct + '%';
        miniTimeCurrent.textContent = formatMiniTime(current);
        miniTimeTotal.textContent = formatMiniTime(duration);
    }

    state.audio.addEventListener('timeupdate', updateProgress);
    state.audio.addEventListener('loadedmetadata', updateProgress);
    state.audio.addEventListener('durationchange', updateProgress);

    function bindProgressSeek(barEl, onPreview) {
        let dragPct = 0;

        const calcPct = (e) => {
            const rect = barEl.getBoundingClientRect();
            const x = (e.type.includes('touch') ? e.touches[0].clientX : e.clientX) - rect.left;
            return Math.max(0, Math.min(1, x / rect.width));
        };

        const onDown = (e) => {
            if (!state.audio.src || !state.audio.duration) return;
            isProgressDragging = true;
            barEl.classList.add('dragging');
            dragPct = calcPct(e);
            onPreview(dragPct);

            targetDocument.addEventListener('mousemove', onMove, { passive: false });
            targetDocument.addEventListener('touchmove', onMove, { passive: false });
            targetDocument.addEventListener('mouseup', onUp);
            targetDocument.addEventListener('touchend', onUp);
            e.preventDefault();
            e.stopPropagation();
        };

        const onMove = (e) => {
            if (!isProgressDragging) return;
            e.preventDefault();
            dragPct = calcPct(e);
            onPreview(dragPct);
        };

        const onUp = () => {
            if (!isProgressDragging) return;
            isProgressDragging = false;
            barEl.classList.remove('dragging');
            targetDocument.removeEventListener('mousemove', onMove);
            targetDocument.removeEventListener('touchmove', onMove);
            targetDocument.removeEventListener('mouseup', onUp);
            targetDocument.removeEventListener('touchend', onUp);

            const duration = state.audio.duration || 0;
            if (duration > 0) {
                state.audio.currentTime = dragPct * duration;
            }
        };

        barEl.addEventListener('mousedown', onDown);
        barEl.addEventListener('touchstart', onDown, { passive: false });
    }

    bindProgressSeek(progressBar, (pct) => {
        const duration = state.audio.duration || 0;
        progressFill.style.width = (pct * 100) + '%';
        timeCurrent.textContent = formatTime(pct * duration);
    });

    bindProgressSeek(miniProgressBar, (pct) => {
        const duration = state.audio.duration || 0;
        miniProgressDot.style.left = (pct * 100) + '%';
        miniTimeCurrent.textContent = formatMiniTime(pct * duration);
    });

    // --- 按钮绑定（主面板 + 透明迷你浮条） ---
    panelBody.querySelector('.mbp-prev-btn').onclick = () => methods.prev();
    panelBody.querySelector('.mbp-next-btn').onclick = () => methods.next();
    playBtn.onclick = () => methods.togglePlay();
    modeBtn.onclick = () => {
        methods.toggleMode();
        const modeNames = ['列表循环', '单曲循环', '随机播放'];
        showInlineToast(`播放模式：${modeNames[state.mode]}`);
    };
    panelBody.querySelector('.mbp-clear-btn').onclick = () => methods.clearAll();

    // 迷你浮条 5 键绑定
    miniModeBtn.onclick = () => methods.toggleMode();
    miniPrevBtn.onclick = () => methods.prev();
    miniPlayBtn.onclick = () => methods.togglePlay();
    miniNextBtn.onclick = () => methods.next();
    miniExpandBtn.onclick = () => openPanel(miniBar);

    lyricToggleBtn.onclick = function() {
        this.classList.toggle('active');
        lyricBox.classList.toggle('collapsed');
    };

    listToggleBtn.onclick = function() {
        this.classList.toggle('active');
        listPanel.style.display = listPanel.style.display === 'block' ? 'none' : 'block';
        searchPanel.style.display = 'none';
        searchToggleBtn.classList.remove('active');
    };

    searchToggleBtn.onclick = function() {
        this.classList.toggle('active');
        searchPanel.style.display = searchPanel.style.display === 'block' ? 'none' : 'block';
        listPanel.style.display = 'none';
        listToggleBtn.classList.remove('active');
    };

    const performSearch = async () => {
        const kw = searchInput.value.trim();
        if (!kw) return;
        searchResultsContainer.innerHTML = '<div class="mbp-loading"><i class="fas fa-spinner fa-spin"></i> 搜索中...</div>';
        try {
            const results = await GDMusicAPI.searchWithFallback(kw, 15);
            if (!results || results.length === 0) {
                searchResultsContainer.innerHTML = '<div class="mbp-loading">未找到相关歌曲</div>';
                return;
            }
            searchResultsContainer.innerHTML = '';
            results.forEach((track) => {
                const displayName = track.name || kw;
                const displayArtist = track.artist || '未知歌手';
                const item = targetDocument.createElement('div');
                item.className = 'mbp-list-item';
                item.innerHTML = `
                    <div class="mbp-item-info">${escapeHtml(getDisplayStr(displayName, displayArtist))}</div>
                    <div class="mbp-item-actions">
                        <i class="fas fa-level-down-alt mbp-action-next" title="下一首播放"></i>
                        <i class="fas fa-plus mbp-action-add" title="添加到歌单"></i>
                    </div>
                `;
                const makeSongObj = () => ({
                    name: displayName,
                    artist: displayArtist,
                    keyword: `${displayName} - ${displayArtist}`,
                    id: track.id,
                    pic_id: track.pic_id || '',
                    lyric_id: track.lyric_id,
                    source: track.source,
                    url: null,
                    pic: '',
                    lyric: ''
                });

                item.onclick = () => {
                    const songObj = makeSongObj();
                    const existingIdx = state.playlist.findIndex(s => methods.isSameSong(s, songObj));
                    if (existingIdx >= 0) {
                        if (!state.playlist[existingIdx].pic_id && songObj.pic_id) {
                            state.playlist[existingIdx].pic_id = songObj.pic_id;
                        }
                        methods.play(existingIdx);
                    } else {
                        methods.addSong(songObj, true);
                    }
                };
                item.querySelector('.mbp-action-add').onclick = (e) => {
                    e.stopPropagation();
                    const songObj = makeSongObj();
                    const existingIdx = state.playlist.findIndex(s => methods.isSameSong(s, songObj));
                    if (existingIdx >= 0) {
                        showInlineToast(`"${displayName}" 已在歌单中`);
                    } else {
                        methods.addSong(songObj, false);
                        showInlineToast(`已添加 "${displayName}" 到歌单`);
                    }
                };
                item.querySelector('.mbp-action-next').onclick = (e) => {
                    e.stopPropagation();
                    methods.playNext(makeSongObj());
                    showInlineToast(`"${displayName}" 将在下一首播放`);
                };
                searchResultsContainer.appendChild(item);
            });
        } catch (e) {
            console.error(e);
            searchResultsContainer.innerHTML = '<div class="mbp-loading" style="color:var(--mbp-danger);">搜索失败，请检查网络或稍后重试</div>';
        }
    };

    panelBody.querySelector('.mbp-search-go').onclick = performSearch;
    searchInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') performSearch(); });

    // --- UI 渲染 ---
    const renderUI = () => {
        if (!container.isConnected) return;

        if (state.isLoading) {
            playBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
            miniPlayBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
        } else {
            playBtn.innerHTML = state.isPlaying ? '<i class="fas fa-pause"></i>' : '<i class="fas fa-play"></i>';
            miniPlayBtn.innerHTML = state.isPlaying ? '<i class="fas fa-pause"></i>' : '<i class="fas fa-play"></i>';
        }

        if (state.isPlaying) {
            discIcon.classList.add('playing');
            eqAnim.classList.add('playing');
            miniIcon.classList.add('playing');
        } else {
            discIcon.classList.remove('playing');
            eqAnim.classList.remove('playing');
            miniIcon.classList.remove('playing');
        }

        // 左侧单按钮循环切换三种播放模式（主面板与迷你浮条同步）
        const modeIcons = [
            '<i class="fas fa-retweet"></i>',
            '<i class="fas fa-retweet"></i><span class="mbp-repeat-one">1</span>',
            '<i class="fas fa-random"></i>'
        ];
        const modeTitles = ['列表循环', '单曲循环', '随机播放'];
        const curModeIcon = modeIcons[state.mode] || modeIcons[0];
        const curModeTitle = modeTitles[state.mode] || modeTitles[0];
        modeBtn.innerHTML = curModeIcon;
        modeBtn.title = curModeTitle;
        miniModeBtn.innerHTML = curModeIcon;
        miniModeBtn.title = `播放模式：${curModeTitle}`;

        // 当前歌曲信息与封面
        let nextTitleText = '暂无歌曲';
        let nextCoverUrl = '';

        if (state.currentIndex >= 0 && state.playlist[state.currentIndex]) {
            const currentSong = state.playlist[state.currentIndex];
            nextTitleText = getDisplayStr(currentSong.name, currentSong.artist);
            nextCoverUrl = normalizeImageUrl(currentSong.pic || '');
            if (!nextCoverUrl && !currentSong._picFetching && !currentSong._picTried) {
                methods.ensureCover(currentSong);
            }
        }

        if (nextCoverUrl !== lastRenderedCover) {
            lastRenderedCover = nextCoverUrl;
            if (nextCoverUrl) {
                coverImg.classList.remove('loaded');
                coverImg.src = nextCoverUrl;
            } else {
                coverImg.removeAttribute('src');
                coverImg.classList.remove('loaded');
                coverPlaceholder.classList.remove('hidden');
            }
        }

        if (nextTitleText !== lastRenderedTitle) {
            lastRenderedTitle = nextTitleText;
            titleMainEl.textContent = nextTitleText;
            titleDupEl.textContent = nextTitleText;
            requestAnimationFrame(() => updateTitleScroll(true));
        } else {
            requestAnimationFrame(() => updateTitleScroll(false));
        }

        playlistContainer.innerHTML = '';
        if (state.playlist.length === 0) {
            playlistContainer.innerHTML = '<div class="mbp-loading">列表为空</div>';
        } else {
            state.playlist.forEach((song, idx) => {
                const item = targetDocument.createElement('div');
                item.className = `mbp-list-item ${idx === state.currentIndex ? 'playing' : ''}`;
                const displayStr = getDisplayStr(song.name, song.artist);
                const isCurrentPlaying = idx === state.currentIndex;
                item.innerHTML = `
                    <div class="mbp-item-info">${idx + 1}. ${escapeHtml(displayStr)}</div>
                    <div class="mbp-item-actions">
                        ${isCurrentPlaying ? '' : '<i class="fas fa-level-down-alt mbp-action-next" title="下一首播放"></i>'}
                        <i class="fas fa-times mbp-action-del" title="移除"></i>
                    </div>
                `;
                const nextBtn = item.querySelector('.mbp-action-next');
                if (nextBtn) {
                    nextBtn.onclick = (e) => {
                        e.stopPropagation();
                        methods.playNext(song, idx);
                        showInlineToast(`"${song.name}" 将在下一首播放`);
                    };
                }
                item.querySelector('.mbp-action-del').onclick = (e) => { e.stopPropagation(); methods.removeSong(idx); };
                item.onclick = () => methods.play(idx);
                playlistContainer.appendChild(item);
            });
        }

        syncCollapsedView();
        updateProgress();
    };

    const renderLyric = () => {
        if (!container.isConnected) return;
        if (!state.parsedLyrics || state.parsedLyrics.length === 0) {
            lyricLine1.innerText = state.currentIndex >= 0 ? '纯音乐，请欣赏' : '等待播放...';
            lyricLine2.innerText = '';
            return;
        }
        const idx = state.currentLyricIdx;
        if (idx >= 0) {
            lyricLine1.innerText = state.parsedLyrics[idx].text;
            lyricLine2.innerText = state.parsedLyrics[idx + 1] ? state.parsedLyrics[idx + 1].text : '';
        } else {
            lyricLine1.innerText = '...';
            lyricLine2.innerText = state.parsedLyrics[0] ? state.parsedLyrics[0].text : '';
        }
    };

    const toastHandler = (e) => {
        if (!container.isConnected) return;
        if (e && e.detail) showInlineToast(e.detail);
    };

    const updateHandler = () => {
        if (!container.isConnected) {
            cleanupWidget();
            return;
        }
        renderUI();
        renderLyric();
        renderVolumeUI();
    };

    targetWindow.addEventListener('mbp-update', updateHandler);
    targetWindow.addEventListener('mbp-lyric-update', renderLyric);
    targetWindow.addEventListener('mbp-toast', toastHandler);

    // 统一清理函数
    function cleanupWidget() {
        if (titleResizeObserver) {
            titleResizeObserver.disconnect();
            titleResizeObserver = null;
        }
        if (toastTimer) {
            clearTimeout(toastTimer);
            toastTimer = null;
        }
        targetWindow.removeEventListener('resize', onWindowResize);
        targetWindow.removeEventListener('mbp-update', updateHandler);
        targetWindow.removeEventListener('mbp-lyric-update', renderLyric);
        targetWindow.removeEventListener('mbp-volume-update', renderVolumeUI);
        targetWindow.removeEventListener('mbp-toast', toastHandler);
        state.audio.removeEventListener('timeupdate', updateProgress);
        state.audio.removeEventListener('loadedmetadata', updateProgress);
        state.audio.removeEventListener('durationchange', updateProgress);
        if (container.parentNode) container.remove();
    }
    targetWindow.__MBP_CLEANUP__ = cleanupWidget;

    renderUI();
    renderLyric();
    renderVolumeUI();

    // --- 监听AI消息中的 <bgm> 标签 ---
    function extractBgmFromText(text) {
        if (!text) return null;
        const match = text.match(/<bgm>\s*(?:当前\s*bgm\s*[:：]\s*)?([\s\S]+?)\s*<\/bgm>/i);
        if (match && match[1]) {
            const kw = match[1].replace(/\s+/g, ' ').trim();
            return kw || null;
        }
        return null;
    }

    function handleBgmDetected(keyword) {
        if (!keyword) return;
        const existsIdx = state.playlist.findIndex(s => s.keyword === keyword);
        if (existsIdx === -1) {
            methods.addSong({
                name: keyword.split('-')[0]?.trim() || keyword,
                artist: keyword.split('-')[1]?.trim() || 'AI推荐',
                keyword: keyword,
                id: '',
                pic_id: '',
                lyric_id: '',
                source: '',
                url: null,
                pic: '',
                lyric: ''
            }, true);
        } else {
            methods.play(existsIdx);
        }
    }

    if (typeof eventOn === 'function') {
        const MSG_RECEIVED = typeof tavern_events !== 'undefined' ? tavern_events.MESSAGE_RECEIVED : 'MESSAGE_RECEIVED';
        const MSG_UPDATED = typeof tavern_events !== 'undefined' ? tavern_events.MESSAGE_UPDATED : 'MESSAGE_UPDATED';

        eventOn(MSG_RECEIVED, (message_id, type) => {
            const validTypes = ['normal', 'regenerate', 'swipe'];
            if (!validTypes.includes(type)) return;
            if (typeof getChatMessages !== 'function') return;
            const msgs = getChatMessages(message_id);
            if (msgs && msgs.length > 0) {
                const bgm = extractBgmFromText(msgs[0].message || '');
                if (bgm) handleBgmDetected(bgm);
            }
        });

        eventOn(MSG_UPDATED, (message_id) => {
            if (typeof getChatMessages !== 'function') return;
            const msgs = getChatMessages(message_id);
            if (msgs && msgs.length > 0) {
                const bgm = extractBgmFromText(msgs[0].message || '');
                if (bgm) handleBgmDetected(bgm);
            }
        });
    }

    // --- 脚本按钮控制 ---
    if (typeof appendInexistentScriptButtons === 'function') {
        appendInexistentScriptButtons([{ name: '显隐播放器', visible: true }]);
    }

    if (typeof eventOn === 'function' && typeof getButtonEvent === 'function') {
        eventOn(getButtonEvent('显隐播放器'), () => {
            isWidgetVisible = !isWidgetVisible;
            if (isWidgetVisible) {
                ball.classList.remove('force-hide');
                miniBar.classList.remove('force-hide');
                panel.classList.remove('force-hide');
                requestAnimationFrame(() => updateTitleScroll(false));
            } else {
                ball.classList.add('force-hide');
                miniBar.classList.add('force-hide');
                panel.classList.add('force-hide');
            }
        });
    }

})();

// 自动卸载
$(window).on('pagehide', () => {
    let targetWin = window;
    let targetDoc = document;
    try {
        if (window.parent && window.parent.document) {
            targetWin = window.parent;
            targetDoc = window.parent.document;
        }
    } catch (e) {}
    if (typeof targetWin.__MBP_CLEANUP__ === 'function') {
        try { targetWin.__MBP_CLEANUP__(); } catch (e) {}
    }
    const orphan = targetDoc.getElementById(WIDGET_ID);
    if (orphan) orphan.remove();
});
