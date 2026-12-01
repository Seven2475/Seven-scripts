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
        PANEL_OPEN: 'PANEL_OPEN',
        PANEL_DRAGGING: 'PANEL_DRAGGING'
    };

    let currentState = STATES.IDLE;
    let isWidgetVisible = true;

    // 日夜模式状态
    let isDarkMode = true;
    try {
        const savedTheme = localStorage.getItem('mbp_theme');
        if (savedTheme === 'light') isDarkMode = false;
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

    // 样式注入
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

        /* === 主题变量 === */
        .mbp-root {
            --mbp-accent: rgba(96, 180, 255, 0.9);
            --mbp-accent-soft: rgba(120, 195, 255, 0.4);
        }
        .mbp-root.dark {
            --mbp-accent: rgba(120, 195, 255, 0.9);
            --mbp-accent-soft: rgba(120, 195, 255, 0.4);
            --mbp-ball-icon: rgba(160, 210, 255, 0.9);
            --mbp-bg: rgba(18, 32, 52, 0.72);
            --mbp-border: rgba(120, 190, 255, 0.22);
            --mbp-text: #e0f0ff;
            --mbp-text-muted: rgba(190, 220, 255, 0.55);
            --mbp-hover: #ffffff;
            --mbp-ball-bg: rgba(96, 170, 255, 0.16);
            --mbp-ball-border: rgba(130, 195, 255, 0.4);
            --mbp-input-bg: rgba(10, 22, 40, 0.4);
            --mbp-item-hover: rgba(120, 190, 255, 0.14);
            --mbp-item-active: rgba(120, 190, 255, 0.24);
            --mbp-progress-bg: rgba(200, 225, 255, 0.14);
            --mbp-progress-fill: rgba(110, 190, 255, 0.85);
            --mbp-shadow: 0 8px 32px rgba(4, 12, 28, 0.4), 0 0 16px rgba(110, 190, 255, 0.12);
        }
        .mbp-root.light {
            --mbp-accent: rgba(80, 165, 240, 0.9);
            --mbp-accent-soft: rgba(110, 185, 245, 0.45);
            --mbp-ball-icon: rgba(95, 170, 235, 0.95);
            --mbp-bg: rgba(232, 244, 255, 0.78);
            --mbp-border: rgba(120, 180, 235, 0.28);
            --mbp-text: #234b6e;
            --mbp-text-muted: rgba(70, 120, 170, 0.6);
            --mbp-hover: #0d5a99;
            --mbp-ball-bg: rgba(215, 235, 255, 0.7);
            --mbp-ball-border: rgba(130, 190, 240, 0.5);
            --mbp-input-bg: rgba(255, 255, 255, 0.65);
            --mbp-item-hover: rgba(120, 185, 240, 0.14);
            --mbp-item-active: rgba(110, 180, 240, 0.24);
            --mbp-progress-bg: rgba(120, 175, 225, 0.18);
            --mbp-progress-fill: rgba(80, 165, 240, 0.75);
            --mbp-shadow: 0 8px 32px rgba(70, 130, 200, 0.14), 0 0 12px rgba(110, 180, 240, 0.1);
        }

        .mbp-float-ball {
            position: absolute;
            width: 42px;
            height: 42px;
            border-radius: 50%;
            background: var(--mbp-ball-bg);
            border: 1px solid var(--mbp-ball-border);
            color: var(--mbp-text);
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: grab;
            pointer-events: auto;
            box-shadow: 0 2px 12px rgba(0, 0, 0, 0.12);
            transition: transform 0.2s, box-shadow 0.2s, opacity 0.3s;
            user-select: none;
            font-size: 16px;
            z-index: 10;
            backdrop-filter: blur(10px);
            -webkit-backdrop-filter: blur(10px);
        }
        .mbp-float-ball:hover {
            box-shadow: 0 0 15px var(--mbp-accent-soft);
            transform: scale(1.05);
        }
        .mbp-float-ball:active { cursor: grabbing; }
        .mbp-float-ball.dragging { transition: none; transform: scale(1.1); opacity: 0.85; }
        .mbp-float-ball.hidden { transform: scale(0); opacity: 0; pointer-events: none; }

        .mbp-mini-icon {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 100%;
            height: 100%;
            color: var(--mbp-ball-icon);
            transition: color 0.3s, text-shadow 0.3s;
        }
        .mbp-mini-icon.playing {
            animation: mbp-spin 4s linear infinite;
            color: var(--mbp-accent);
            text-shadow: 0 0 6px var(--mbp-accent-soft);
        }

        .mbp-panel-wrap {
            position: absolute;
            width: 380px;
            max-width: calc(100vw - 20px);
            background: var(--mbp-bg);
            backdrop-filter: blur(20px);
            -webkit-backdrop-filter: blur(20px);
            border: 1px solid var(--mbp-border);
            border-radius: 16px;
            padding: 0;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            color: var(--mbp-text);
            box-shadow: var(--mbp-shadow);
            opacity: 0;
            transform: scale(0.9) translateY(10px);
            pointer-events: none;
            transition: all 0.3s cubic-bezier(0.25, 0.8, 0.25, 1);
            z-index: 20;
            overflow: hidden;
            display: flex;
            flex-direction: column;
        }
        .mbp-panel-wrap.show {
            opacity: 1;
            transform: scale(1) translateY(0);
            pointer-events: auto;
        }
        .mbp-panel-wrap.dragging { transition: none; }

        .mbp-panel-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 10px 15px;
            cursor: move;
            user-select: none;
            border-bottom: 1px solid var(--mbp-border);
            flex-shrink: 0;
        }
        .mbp-panel-header-title {
            font-size: 12px;
            color: var(--mbp-accent);
            letter-spacing: 1px;
            font-weight: 600;
            opacity: 0.8;
        }
        .mbp-header-actions { display: flex; align-items: center; gap: 10px; }
        .mbp-panel-close, .mbp-theme-btn {
            background: transparent;
            border: none;
            color: var(--mbp-text);
            cursor: pointer;
            font-size: 14px;
            opacity: 0.6;
            transition: all 0.2s;
            padding: 4px;
        }
        .mbp-panel-close:hover { opacity: 1; color: #ff6b6b; transform: rotate(90deg); }
        .mbp-theme-btn:hover { opacity: 1; color: var(--mbp-accent); transform: scale(1.15); }

        .mbp-body { padding: 10px 15px 12px; }

        .mbp-main-bar {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 10px;
        }

        .mbp-info {
            flex: 1 1 0;
            min-width: 0;
            overflow: hidden;
            white-space: nowrap;
            font-size: 13px;
            display: flex;
            align-items: center;
            gap: 8px;
        }

        .mbp-icon-spin {
            color: var(--mbp-accent);
            animation: mbp-spin 4s linear infinite;
            animation-play-state: paused;
            flex-shrink: 0;
        }
        .mbp-icon-spin.playing { animation-play-state: running; }
        @keyframes mbp-spin { 100% { transform: rotate(360deg); } }

        .mbp-eq {
            display: none;
            align-items: flex-end;
            gap: 2px;
            height: 12px;
            margin-left: 6px;
            flex-shrink: 0;
        }
        .mbp-eq.playing { display: flex; }
        .mbp-eq-bar {
            width: 3px;
            background: var(--mbp-accent);
            border-radius: 2px;
            animation: mbp-eq-anim 0.8s infinite ease-in-out alternate;
        }
        .mbp-eq-bar:nth-child(1) { animation-delay: 0s; }
        .mbp-eq-bar:nth-child(2) { animation-delay: 0.3s; }
        .mbp-eq-bar:nth-child(3) { animation-delay: 0.1s; }
        @keyframes mbp-eq-anim { 0% { height: 3px; } 100% { height: 12px; } }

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
            padding: 0 4px;
        }
        .mbp-song-title.scrolling {
            -webkit-mask-image: linear-gradient(90deg, transparent 0px, #000 4px, #000 calc(100% - 10px), transparent 100%);
            mask-image: linear-gradient(90deg, transparent 0px, #000 4px, #000 calc(100% - 10px), transparent 100%);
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
            0%, 18% {
                transform: translate3d(0, 0, 0);
            }
            100% {
                transform: translate3d(var(--mbp-scroll-offset, 0px), 0, 0);
            }
        }

        .mbp-controls {
            display: flex;
            gap: 10px;
            align-items: center;
            flex-shrink: 0;
        }

        .mbp-btn {
            background: transparent;
            border: none;
            color: var(--mbp-text);
            cursor: pointer;
            font-size: 14px;
            padding: 0;
            transition: all 0.2s;
            display: flex;
            align-items: center;
            justify-content: center;
        }
        .mbp-btn:hover, .mbp-btn.active {
            color: var(--mbp-hover);
            text-shadow: 0 0 8px var(--mbp-accent-soft);
            transform: scale(1.1);
        }

        /* === 音量交互区域 === */
        .mbp-volume-wrap {
            display: flex;
            align-items: center;
            gap: 6px;
            position: relative;
        }
        .mbp-volume-slider {
            width: 0;
            opacity: 0;
            overflow: hidden;
            height: 20px;
            display: flex;
            align-items: center;
            cursor: pointer;
            transition: width 0.25s ease, opacity 0.25s ease;
        }
        .mbp-volume-wrap:hover .mbp-volume-slider,
        .mbp-volume-wrap.expanded .mbp-volume-slider,
        .mbp-volume-slider.dragging {
            width: 54px;
            opacity: 1;
        }
        .mbp-vol-track {
            width: 100%;
            height: 4px;
            background: var(--mbp-progress-bg);
            border-radius: 2px;
            position: relative;
        }
        .mbp-vol-fill {
            height: 100%;
            background: var(--mbp-progress-fill);
            border-radius: 2px;
            width: 80%;
            position: relative;
        }
        .mbp-vol-thumb {
            position: absolute;
            right: -4px;
            top: 50%;
            transform: translateY(-50%) scale(0);
            width: 9px;
            height: 9px;
            border-radius: 50%;
            background: var(--mbp-accent);
            box-shadow: 0 0 5px var(--mbp-accent-soft);
            transition: transform 0.15s;
        }
        .mbp-volume-slider:hover .mbp-vol-thumb,
        .mbp-volume-slider.dragging .mbp-vol-thumb {
            transform: translateY(-50%) scale(1);
        }

        /* === 进度条 === */
        .mbp-progress-section {
            margin-top: 10px;
            padding: 0 2px;
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .mbp-time {
            font-size: 10px;
            color: var(--mbp-text-muted);
            font-family: 'Consolas', monospace;
            min-width: 34px;
            text-align: center;
            user-select: none;
        }
        .mbp-progress-bar {
            flex: 1;
            height: 20px;
            display: flex;
            align-items: center;
            cursor: pointer;
            position: relative;
        }
        .mbp-progress-track {
            width: 100%;
            height: 4px;
            background: var(--mbp-progress-bg);
            border-radius: 2px;
            position: relative;
            overflow: visible;
        }
        .mbp-progress-fill {
            height: 100%;
            background: var(--mbp-progress-fill);
            border-radius: 2px;
            width: 0%;
            transition: width 0.1s linear;
            position: relative;
        }
        .mbp-progress-thumb {
            position: absolute;
            right: -6px;
            top: 50%;
            transform: translateY(-50%) scale(0);
            width: 12px;
            height: 12px;
            border-radius: 50%;
            background: var(--mbp-accent);
            box-shadow: 0 0 6px var(--mbp-accent-soft);
            transition: transform 0.15s;
        }
        .mbp-progress-bar:hover .mbp-progress-thumb,
        .mbp-progress-bar.dragging .mbp-progress-thumb {
            transform: translateY(-50%) scale(1);
        }
        .mbp-progress-bar.dragging .mbp-progress-fill {
            transition: none;
        }

        /* === 歌词 === */
        .mbp-lyrics-box {
            margin-top: 10px;
            padding-top: 8px;
            border-top: 1px solid var(--mbp-border);
            text-align: center;
            height: 50px;
            overflow: hidden;
            transition: all 0.3s ease;
            display: flex;
            flex-direction: column;
            justify-content: center;
            gap: 4px;
        }
        .mbp-lyrics-box.collapsed { display: none; }
        .mbp-lyric-line {
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            transition: all 0.3s ease;
        }
        .mbp-lyric-line.active {
            color: var(--mbp-hover);
            font-size: 14px;
            font-weight: bold;
            text-shadow: 0 0 6px var(--mbp-accent-soft);
            opacity: 1;
        }
        .mbp-lyric-line.next {
            color: var(--mbp-text);
            font-size: 12px;
            opacity: 0.6;
        }

        .mbp-sub-panel {
            display: none;
            margin-top: 12px;
            padding-top: 12px;
            border-top: 1px solid var(--mbp-border);
            font-size: 12px;
            max-height: 200px;
            overflow-y: auto;
        }
        .mbp-sub-panel::-webkit-scrollbar { width: 4px; }
        .mbp-sub-panel::-webkit-scrollbar-thumb { background: var(--mbp-border); border-radius: 2px; }

        .mbp-sub-panel-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 8px;
            padding-bottom: 6px;
            border-bottom: 1px solid var(--mbp-border);
        }
        .mbp-sub-panel-title {
            font-size: 12px;
            opacity: 0.7;
        }
        .mbp-clear-btn {
            background: transparent;
            border: none;
            color: var(--mbp-text);
            cursor: pointer;
            font-size: 14px;
            opacity: 0.6;
            transition: all 0.2s;
            padding: 2px 6px;
            border-radius: 4px;
        }
        .mbp-clear-btn:hover {
            opacity: 1;
            color: #ff6b6b;
            background: rgba(255, 107, 107, 0.1);
        }

        .mbp-search-box { display: flex; gap: 8px; margin-bottom: 10px; }
        .mbp-input {
            flex-grow: 1;
            background: var(--mbp-input-bg);
            border: 1px solid var(--mbp-border);
            border-radius: 12px;
            padding: 6px 10px;
            color: var(--mbp-text);
            font-size: 12px;
            box-shadow: none !important;
            font-family: inherit;
        }
        .mbp-input::placeholder { color: var(--mbp-text-muted); }
        .mbp-input:focus { border-color: var(--mbp-accent); }

        .mbp-list-item {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 6px 8px;
            border-radius: 8px;
            margin-bottom: 4px;
            cursor: pointer;
            transition: background 0.2s;
            font-size: 12px;
        }
        .mbp-list-item:hover { background: var(--mbp-item-hover); }
        .mbp-list-item.playing { color: var(--mbp-hover); font-weight: bold; background: var(--mbp-item-active); }

        .mbp-item-info { flex-grow: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .mbp-item-actions { display: flex; gap: 10px; opacity: 0.7; }
        .mbp-list-item:hover .mbp-item-actions { opacity: 1; }

        .mbp-loading { text-align: center; padding: 10px; opacity: 0.6; font-size: 12px; }

        /* === 内联提示 === */
        .mbp-inline-toast {
            text-align: center;
            font-size: 11px;
            color: var(--mbp-accent);
            opacity: 0;
            height: 0;
            overflow: hidden;
            transition: opacity 0.3s ease, height 0.3s ease;
            pointer-events: none;
            user-select: none;
        }
        .mbp-inline-toast.visible {
            opacity: 1;
            height: 20px;
        }
    `;
    shadow.appendChild(style);

    // 主题根容器
    const root = targetDocument.createElement('div');
    root.className = 'mbp-root ' + (isDarkMode ? 'dark' : 'light');
    shadow.appendChild(root);

    // 构建悬浮球
    const ball = targetDocument.createElement('div');
    ball.className = 'mbp-float-ball';
    ball.innerHTML = '<div class="mbp-mini-icon"><i class="fas fa-music"></i></div>';
    ball.style.left = (targetWindow.innerWidth - 52 - CONFIG.SAFE_MARGIN) + 'px';
    ball.style.top = (targetWindow.innerHeight * 0.45) + 'px';
    root.appendChild(ball);

    // 构建面板
    const panel = targetDocument.createElement('div');
    panel.className = 'mbp-panel-wrap';
    panel.innerHTML = `
        <div class="mbp-panel-header">
            <span class="mbp-panel-header-title">MUSIC PLAYER</span>
            <div class="mbp-header-actions">
                <button class="mbp-theme-btn" title="切换日夜模式"><i class="fas fa-moon"></i></button>
                <button class="mbp-panel-close" title="收起面板"><i class="fas fa-times"></i></button>
            </div>
        </div>
        <div class="mbp-body">
            <div class="mbp-main-bar">
                <div class="mbp-info">
                    <i class="fas fa-compact-disc mbp-icon-spin"></i>
                    <div class="mbp-title-container">
                        <span class="mbp-song-title">
                            <span class="mbp-title-track">
                                <span class="mbp-title-item">暂无歌曲</span>
                                <span class="mbp-title-dup" aria-hidden="true"></span>
                            </span>
                        </span>
                        <div class="mbp-eq">
                            <div class="mbp-eq-bar"></div>
                            <div class="mbp-eq-bar"></div>
                            <div class="mbp-eq-bar"></div>
                        </div>
                    </div>
                </div>
                <div class="mbp-controls">
                    <button class="mbp-btn mbp-prev-btn" title="上一首"><i class="fas fa-step-backward"></i></button>
                    <button class="mbp-btn mbp-play-btn" title="播放/暂停"><i class="fas fa-play"></i></button>
                    <button class="mbp-btn mbp-next-btn" title="下一首"><i class="fas fa-step-forward"></i></button>
                    <button class="mbp-btn mbp-mode-btn" title="播放模式"><i class="fas fa-retweet"></i></button>
                    <div class="mbp-volume-wrap">
                        <button class="mbp-btn mbp-vol-btn" title="静音/调节音量"><i class="fas fa-volume-up"></i></button>
                        <div class="mbp-volume-slider" title="滑动调节音量">
                            <div class="mbp-vol-track">
                                <div class="mbp-vol-fill">
                                    <div class="mbp-vol-thumb"></div>
                                </div>
                            </div>
                        </div>
                    </div>
                    <button class="mbp-btn mbp-lyric-toggle active" title="显示/隐藏歌词"><i class="fas fa-closed-captioning"></i></button>
                    <button class="mbp-btn mbp-list-toggle" title="播放列表"><i class="fas fa-list-ul"></i></button>
                    <button class="mbp-btn mbp-search-toggle" title="搜索"><i class="fas fa-search"></i></button>
                </div>
            </div>

            <div class="mbp-progress-section">
                <span class="mbp-time mbp-time-current">0:00</span>
                <div class="mbp-progress-bar">
                    <div class="mbp-progress-track">
                        <div class="mbp-progress-fill">
                            <div class="mbp-progress-thumb"></div>
                        </div>
                    </div>
                </div>
                <span class="mbp-time mbp-time-total">0:00</span>
            </div>

            <div class="mbp-lyrics-box">
                <div class="mbp-lyric-line active" id="mbp-lyric-1">等待播放...</div>
                <div class="mbp-lyric-line next" id="mbp-lyric-2"></div>
            </div>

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
            <div class="mbp-inline-toast"></div>
        </div>
    `;
    root.appendChild(panel);

    // 隔离面板与悬浮球的事件冒泡，避免误触宿主快捷键或页面点击
    ['keydown', 'keyup', 'keypress', 'click'].forEach(evtName => {
        panel.addEventListener(evtName, (e) => e.stopPropagation());
    });
    ball.addEventListener('click', (e) => e.stopPropagation());

    // DOM 引用
    const miniIcon = ball.querySelector('.mbp-mini-icon');
    const panelHeader = panel.querySelector('.mbp-panel-header');
    const panelClose = panel.querySelector('.mbp-panel-close');
    const themeBtn = panel.querySelector('.mbp-theme-btn');
    const panelBody = panel.querySelector('.mbp-body');

    const titleEl = panelBody.querySelector('.mbp-song-title');
    const titleMainEl = panelBody.querySelector('.mbp-title-item');
    const titleDupEl = panelBody.querySelector('.mbp-title-dup');
    const discIcon = panelBody.querySelector('.mbp-icon-spin');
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

    // 智能歌名滚动状态
    let lastRenderedTitle = '暂无歌曲';
    let lastScrollDistance = 0;

    function updateTitleScroll(forceReset = false) {
        if (!container.isConnected || !isWidgetVisible) return;
        const availableWidth = titleEl.clientWidth - 8;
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
        themeBtn.innerHTML = isDarkMode ? '<i class="fas fa-moon"></i>' : '<i class="fas fa-sun"></i>';
        themeBtn.title = isDarkMode ? '切换到日间模式' : '切换到夜间模式';
        try { localStorage.setItem('mbp_theme', isDarkMode ? 'dark' : 'light'); } catch (e) {}
    }

    themeBtn.onclick = () => {
        isDarkMode = !isDarkMode;
        applyTheme();
    };
    applyTheme();

    // --- 边界约束 ---
    function enforceBounds(element, isBall) {
        let curLeft = parseFloat(element.style.left) || 0;
        let curTop = parseFloat(element.style.top) || 0;
        const elW = element.offsetWidth;
        const elH = element.offsetHeight;
        const maxLeft = targetWindow.innerWidth - elW - CONFIG.SAFE_MARGIN;
        const maxTop = targetWindow.innerHeight - (isBall ? elH : 50) - CONFIG.SAFE_MARGIN;
        element.style.left = Math.max(CONFIG.SAFE_MARGIN, Math.min(curLeft, maxLeft)) + 'px';
        element.style.top = Math.max(CONFIG.SAFE_MARGIN, Math.min(curTop, maxTop)) + 'px';
    }

    const onWindowResize = () => {
        if (!isWidgetVisible) return;
        if (currentState === STATES.PANEL_OPEN) enforceBounds(panel, false);
        if (currentState === STATES.IDLE) enforceBounds(ball, true);
        updateTitleScroll(false);
    };
    targetWindow.addEventListener('resize', onWindowResize);

    // --- 拖拽引擎 ---
    function makeDraggable(element, handle, isBall) {
        let startX, startY, initialLeft, initialTop;
        let isDragging = false;
        let rafId;

        const onDown = (e) => {
            if (!isBall && e.target.closest('button')) return;
            if (isBall && currentState !== STATES.IDLE) return;
            if (!isBall && currentState !== STATES.PANEL_OPEN) return;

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
                    currentState = isBall ? STATES.BALL_DRAGGING : STATES.PANEL_DRAGGING;
                } else return;
            }
            e.preventDefault();

            if (rafId) cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(() => {
                let newLeft = initialLeft + dx;
                let newTop = initialTop + dy;
                const elW = element.offsetWidth;
                const elH = element.offsetHeight;
                const maxLeft = targetWindow.innerWidth - elW - CONFIG.SAFE_MARGIN;
                const maxTop = targetWindow.innerHeight - (isBall ? elH : 50) - CONFIG.SAFE_MARGIN;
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
                if (isBall) openPanel();
            } else {
                element.classList.remove('dragging');
                if (isBall) currentState = STATES.IDLE;
                else { currentState = STATES.PANEL_OPEN; enforceBounds(element, false); }
            }
            isDragging = false;
        };

        handle.addEventListener('mousedown', onDown);
        handle.addEventListener('touchstart', onDown, { passive: true });
    }

    function openPanel() {
        currentState = STATES.PANEL_OPEN;
        ball.classList.add('hidden');
        panel.classList.add('show');

        const ballRect = ball.getBoundingClientRect();
        let pLeft = Math.max(CONFIG.SAFE_MARGIN, Math.min(ballRect.left - 170, targetWindow.innerWidth - 390 - CONFIG.SAFE_MARGIN));
        let pTop = Math.max(CONFIG.SAFE_MARGIN, Math.min(ballRect.top - 100, targetWindow.innerHeight - 300 - CONFIG.SAFE_MARGIN));
        panel.style.left = pLeft + 'px';
        panel.style.top = pTop + 'px';

        requestAnimationFrame(() => updateTitleScroll(false));
    }

    function closePanel() {
        currentState = STATES.IDLE;
        panel.classList.remove('show');
        ball.classList.remove('hidden');
        if (isWidgetVisible) enforceBounds(ball, true);
    }

    panelClose.onclick = closePanel;
    makeDraggable(ball, ball, true);
    makeDraggable(panel, panelHeader, false);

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

        async resolveTrack(track) {
            const source = track.source || 'netease';
            const [url, lyric] = await Promise.all([
                this.getUrl(track.id, source),
                this.getLyric(track.lyric_id || track.id, source)
            ]);
            if (!url) {
                throw new Error('VIP或版权限制，暂无可用音源');
            }
            return {
                Url: url,
                Name: track.name,
                Singer: track.artist,
                Lyric: lyric,
                id: track.id,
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
                            const lyric = await this.getLyric(cand.lyric_id || cand.id, cand.source);
                            return {
                                Url: url,
                                Name: cand.name,
                                Singer: cand.artist,
                                Lyric: lyric,
                                id: cand.id,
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
                        lyric_id: s.lyric_id || '',
                        source: s.source || '',
                        url: null,
                        lyric: ''
                    }));
                }
            }
        } catch (e) { console.error('恢复歌单失败:', e); }

        const state = targetWindow.MBP_State;

        targetWindow.MBP_SavePlaylist = function() {
            try {
                const toSave = state.playlist.map(s => ({
                    name: s.name,
                    artist: s.artist,
                    keyword: s.keyword,
                    id: s.id || '',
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
                        if (cached.id) song.id = cached.id;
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

        state.audio.addEventListener('play', () => { state.isPlaying = true; targetWindow.dispatchEvent(new Event('mbp-update')); });
        state.audio.addEventListener('pause', () => { state.isPlaying = false; targetWindow.dispatchEvent(new Event('mbp-update')); });
        state.audio.addEventListener('ended', () => {
            if (state.mode === 1) {
                state.audio.currentTime = 0;
                state.audio.play();
            } else {
                targetWindow.MBP_Methods.next();
            }
        });
        state.audio.addEventListener('timeupdate', () => {
            if (!state.parsedLyrics || state.parsedLyrics.length === 0) return;
            const ct = state.audio.currentTime;
            let activeIdx = -1;
            for (let i = 0; i < state.parsedLyrics.length; i++) {
                if (ct >= state.parsedLyrics[i].time) activeIdx = i;
                else break;
            }
            if (activeIdx !== state.currentLyricIdx) {
                state.currentLyricIdx = activeIdx;
                targetWindow.dispatchEvent(new Event('mbp-lyric-update'));
            }
        });
        state.audio.addEventListener('volumechange', () => {
            targetWindow.dispatchEvent(new Event('mbp-volume-update'));
        });
    }

    const state = targetWindow.MBP_State;
    const methods = targetWindow.MBP_Methods;

    // --- 音量滑块交互 ---
    let isVolDragging = false;

    function renderVolumeUI() {
        if (!container.isConnected) return;
        const currentVol = state.audio.volume;
        const isMute = state.isMuted || currentVol === 0;

        let iconClass = 'fa-volume-up';
        if (isMute) iconClass = 'fa-volume-mute';
        else if (currentVol < 0.5) iconClass = 'fa-volume-down';

        volBtn.innerHTML = `<i class="fas ${iconClass}"></i>`;
        volFill.style.width = (isMute ? 0 : currentVol * 100) + '%';
    }

    function calculateVolPct(e) {
        const rect = volSlider.getBoundingClientRect();
        const clientX = e.type.includes('touch') ? e.touches[0].clientX : e.clientX;
        const x = clientX - rect.left;
        return Math.max(0, Math.min(1, x / rect.width));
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

    // --- 进度条逻辑 ---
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
    }

    state.audio.addEventListener('timeupdate', updateProgress);
    state.audio.addEventListener('loadedmetadata', updateProgress);
    state.audio.addEventListener('durationchange', updateProgress);

    function seekToPosition(e) {
        const rect = progressBar.getBoundingClientRect();
        const x = (e.type.includes('touch') ? e.touches[0].clientX : e.clientX) - rect.left;
        const pct = Math.max(0, Math.min(1, x / rect.width));
        const duration = state.audio.duration || 0;
        if (duration > 0) {
            progressFill.style.width = (pct * 100) + '%';
            timeCurrent.textContent = formatTime(pct * duration);
        }
        return pct;
    }

    let progressPct = 0;

    const progressDown = (e) => {
        if (!state.audio.src || !state.audio.duration) return;
        isProgressDragging = true;
        progressBar.classList.add('dragging');
        progressPct = seekToPosition(e);

        targetDocument.addEventListener('mousemove', progressMove, { passive: false });
        targetDocument.addEventListener('touchmove', progressMove, { passive: false });
        targetDocument.addEventListener('mouseup', progressUp);
        targetDocument.addEventListener('touchend', progressUp);
        e.preventDefault();
        e.stopPropagation();
    };

    const progressMove = (e) => {
        if (!isProgressDragging) return;
        e.preventDefault();
        progressPct = seekToPosition(e);
    };

    const progressUp = () => {
        if (!isProgressDragging) return;
        isProgressDragging = false;
        progressBar.classList.remove('dragging');
        targetDocument.removeEventListener('mousemove', progressMove);
        targetDocument.removeEventListener('touchmove', progressMove);
        targetDocument.removeEventListener('mouseup', progressUp);
        targetDocument.removeEventListener('touchend', progressUp);

        const duration = state.audio.duration || 0;
        if (duration > 0) {
            state.audio.currentTime = progressPct * duration;
        }
    };

    progressBar.addEventListener('mousedown', progressDown);
    progressBar.addEventListener('touchstart', progressDown, { passive: false });

    // --- 按钮绑定 ---
    panelBody.querySelector('.mbp-prev-btn').onclick = () => methods.prev();
    panelBody.querySelector('.mbp-next-btn').onclick = () => methods.next();
    playBtn.onclick = () => methods.togglePlay();
    modeBtn.onclick = () => methods.toggleMode();
    panelBody.querySelector('.mbp-clear-btn').onclick = () => methods.clearAll();

    panelBody.querySelector('.mbp-lyric-toggle').onclick = function() {
        this.classList.toggle('active');
        lyricBox.classList.toggle('collapsed');
    };

    panelBody.querySelector('.mbp-list-toggle').onclick = function() {
        this.classList.toggle('active');
        listPanel.style.display = listPanel.style.display === 'block' ? 'none' : 'block';
        searchPanel.style.display = 'none';
        panelBody.querySelector('.mbp-search-toggle').classList.remove('active');
    };

    panelBody.querySelector('.mbp-search-toggle').onclick = function() {
        this.classList.toggle('active');
        searchPanel.style.display = searchPanel.style.display === 'block' ? 'none' : 'block';
        listPanel.style.display = 'none';
        panelBody.querySelector('.mbp-list-toggle').classList.remove('active');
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
                    lyric_id: track.lyric_id,
                    source: track.source,
                    url: null,
                    lyric: ''
                });

                item.onclick = () => {
                    const songObj = makeSongObj();
                    const existingIdx = state.playlist.findIndex(s => methods.isSameSong(s, songObj));
                    if (existingIdx >= 0) {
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
            searchResultsContainer.innerHTML = '<div class="mbp-loading" style="color:#ff6b6b;">搜索失败，请检查网络或稍后重试</div>';
        }
    };

    panelBody.querySelector('.mbp-search-go').onclick = performSearch;
    searchInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') performSearch(); });

    // --- UI 渲染 ---
    const renderUI = () => {
        if (!container.isConnected) return;

        if (state.isLoading) {
            playBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
        } else {
            playBtn.innerHTML = state.isPlaying ? '<i class="fas fa-pause"></i>' : '<i class="fas fa-play"></i>';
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

        const modeIcons = ['<i class="fas fa-retweet"></i>', '<i class="fas fa-sync-alt"></i><span style="font-size:8px;position:absolute;margin-top:2px;">1</span>', '<i class="fas fa-random"></i>'];
        const modeTitles = ['列表循环', '单曲循环', '随机播放'];
        modeBtn.innerHTML = modeIcons[state.mode];
        modeBtn.title = modeTitles[state.mode];

        let nextTitleText = '暂无歌曲';
        if (state.currentIndex >= 0 && state.playlist[state.currentIndex]) {
            const currentSong = state.playlist[state.currentIndex];
            nextTitleText = getDisplayStr(currentSong.name, currentSong.artist);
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
                lyric_id: '',
                source: '',
                url: null,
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
                panel.classList.remove('force-hide');
                requestAnimationFrame(() => updateTitleScroll(false));
            } else {
                ball.classList.add('force-hide');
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
