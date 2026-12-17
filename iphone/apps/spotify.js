// ============================================================================
// iOS 全景智能终端系统 — 独立应用模块：Spotify 音乐 App
// 仓库路径：https://github.com/Seven2475/Seven-scripts/blob/main/iphone/apps/spotify.js
// 说明：由主手机脚本动态加载，保留全部 GD 音乐台多音源搜索、全局后台播放、实时歌词与 <bgm> 联动功能
// ============================================================================

(function registerSpotifyPhoneApp(globalScope) {
    'use strict';

    const APP_ID = 'spotify';

    const STYLE_TEXT = `
        /* ====================================================================
           Spotify 手机音乐 App 专属样式 (深邃炭黑 + 品牌绿 + 沉浸歌词卡)
           ==================================================================== */
        .sp-container {
            --sp-green: #1db954;
            --sp-green-bright: #1ed760;
            --sp-bg: #121212;
            --sp-surface: #1d1f21;
            --sp-surface-soft: rgba(255, 255, 255, 0.06);
            --sp-surface-hover: rgba(255, 255, 255, 0.11);
            --sp-border: rgba(255, 255, 255, 0.09);
            --sp-text: #ffffff;
            --sp-subtext: #b3b3b3;
            --sp-muted: #7a7f86;
            --sp-danger: #ff5c5c;
            flex: 1;
            min-height: 0;
            display: flex;
            flex-direction: column;
            background: radial-gradient(circle at 50% 0%, rgba(29, 185, 84, 0.22) 0%, rgba(18, 18, 18, 0.96) 44%, #121212 100%);
            color: var(--sp-text);
            overflow: hidden;
            position: relative;
        }
        .sp-header {
            padding: 8px 14px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            flex-shrink: 0;
            border-bottom: 1px solid var(--sp-border);
            background: rgba(18, 18, 18, 0.65);
            backdrop-filter: blur(14px);
            -webkit-backdrop-filter: blur(14px);
            z-index: 5;
        }
        .sp-header-left {
            display: flex;
            align-items: center;
            gap: 10px;
            min-width: 0;
        }
        .sp-header-icon-btn {
            width: 30px;
            height: 30px;
            border-radius: 50%;
            border: none;
            background: var(--sp-surface-soft);
            color: var(--sp-text);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 13px;
            cursor: pointer;
            flex-shrink: 0;
            transition: var(--transition-base);
        }
        .sp-header-icon-btn:hover {
            background: var(--sp-surface-hover);
            color: var(--sp-green-bright);
        }
        .sp-header-icon-btn:active {
            transform: scale(0.92);
        }
        .sp-header-title-wrap {
            min-width: 0;
            display: flex;
            flex-direction: column;
        }
        .sp-header-kicker {
            font-size: 9px;
            font-weight: 700;
            letter-spacing: 1px;
            text-transform: uppercase;
            color: var(--sp-subtext);
        }
        .sp-header-title {
            font-size: 14px;
            font-weight: 800;
            color: var(--sp-text);
            display: flex;
            align-items: center;
            gap: 6px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .sp-header-brand-dot {
            color: var(--sp-green-bright);
            font-size: 16px;
        }

        /* 正在播放视图 */
        .sp-player-stage {
            flex: 1;
            min-height: 0;
            padding: 12px 18px 10px;
            display: flex;
            flex-direction: column;
            gap: 10px;
            overflow-y: auto;
            overflow-x: hidden;
            scrollbar-width: none;
        }
        .sp-player-stage::-webkit-scrollbar {
            display: none;
        }
        .sp-cover-wrap {
            width: min(214px, 68%);
            aspect-ratio: 1 / 1;
            margin: 2px auto 0;
            border-radius: 14px;
            background: linear-gradient(145deg, #23272b 0%, #151719 100%);
            border: 1px solid rgba(255, 255, 255, 0.12);
            box-shadow: 0 18px 36px rgba(0, 0, 0, 0.55);
            position: relative;
            overflow: hidden;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
        }
        .phone-shell.compact-height .sp-cover-wrap {
            width: min(168px, 56%);
        }
        .phone-shell.ultra-compact .sp-cover-wrap {
            width: min(132px, 48%);
        }
        .sp-cover-img {
            width: 100%;
            height: 100%;
            max-width: 100%;
            object-fit: cover;
            display: block;
            opacity: 0;
            transition: opacity 0.3s ease;
        }
        .sp-cover-img.loaded {
            opacity: 1;
        }
        .sp-cover-placeholder {
            position: absolute;
            inset: 0;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 8px;
            color: rgba(255, 255, 255, 0.32);
            font-size: 46px;
            pointer-events: none;
            transition: opacity 0.25s ease;
        }
        .sp-cover-placeholder.hidden {
            opacity: 0;
        }
        .sp-disc-spin {
            animation: spSpin 7s linear infinite;
            animation-play-state: paused;
        }
        .sp-disc-spin.playing {
            animation-play-state: running;
        }
        @keyframes spSpin {
            100% { transform: rotate(360deg); }
        }
        .sp-source-pill {
            position: absolute;
            right: 8px;
            bottom: 8px;
            padding: 2px 7px;
            border-radius: 999px;
            background: rgba(0, 0, 0, 0.62);
            border: 1px solid rgba(255, 255, 255, 0.16);
            color: rgba(255, 255, 255, 0.85);
            font-size: 9px;
            font-weight: 700;
            letter-spacing: 0.5px;
            text-transform: uppercase;
            backdrop-filter: blur(8px);
            -webkit-backdrop-filter: blur(8px);
        }

        /* 歌曲标题、歌手与收藏 */
        .sp-track-meta {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            margin-top: 2px;
        }
        .sp-track-titles {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 2px;
        }
        .sp-marquee-box {
            width: 100%;
            overflow: hidden;
            white-space: nowrap;
            position: relative;
        }
        .sp-marquee-box.scrolling {
            -webkit-mask-image: linear-gradient(90deg, transparent 0px, #000 8px, #000 calc(100% - 14px), transparent 100%);
            mask-image: linear-gradient(90deg, transparent 0px, #000 8px, #000 calc(100% - 14px), transparent 100%);
        }
        .sp-marquee-track {
            display: inline-flex;
            align-items: center;
            white-space: nowrap;
            will-change: transform;
        }
        .sp-marquee-box.scrolling .sp-marquee-track {
            animation: spTitleScroll var(--sp-scroll-duration, 9s) linear infinite;
        }
        .sp-marquee-box.scrolling:hover .sp-marquee-track {
            animation-play-state: paused;
        }
        @keyframes spTitleScroll {
            0%, 16% { transform: translate3d(0, 0, 0); }
            100% { transform: translate3d(var(--sp-scroll-offset, 0px), 0, 0); }
        }
        .sp-song-name {
            font-size: clamp(16px, 4.6cqw, 19px);
            font-weight: 800;
            letter-spacing: -0.2px;
            color: var(--sp-text);
            display: inline-block;
        }
        .sp-song-dup {
            display: none;
            margin-left: 38px;
        }
        .sp-marquee-box.scrolling .sp-song-dup {
            display: inline-block;
        }
        .sp-song-artist {
            font-size: 12.5px;
            font-weight: 500;
            color: var(--sp-subtext);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .sp-like-btn {
            width: 34px;
            height: 34px;
            border-radius: 50%;
            border: none;
            background: transparent;
            color: var(--sp-subtext);
            font-size: 18px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
            transition: var(--transition-base);
        }
        .sp-like-btn:hover {
            color: var(--sp-text);
            transform: scale(1.1);
        }
        .sp-like-btn:active {
            transform: scale(0.88);
        }
        .sp-like-btn.liked {
            color: var(--sp-green-bright);
        }

        /* 进度条 */
        .sp-progress-wrap {
            display: flex;
            flex-direction: column;
            gap: 4px;
        }
        .sp-progress-bar {
            width: 100%;
            height: 16px;
            display: flex;
            align-items: center;
            cursor: pointer;
            touch-action: none;
        }
        .sp-progress-track {
            width: 100%;
            height: 4px;
            border-radius: 99px;
            background: rgba(255, 255, 255, 0.2);
            position: relative;
        }
        .sp-progress-fill {
            height: 100%;
            width: 0%;
            border-radius: 99px;
            background: var(--sp-text);
            position: relative;
            transition: width 0.1s linear;
        }
        .sp-progress-bar:hover .sp-progress-fill,
        .sp-progress-bar.dragging .sp-progress-fill {
            background: var(--sp-green-bright);
        }
        .sp-progress-bar.dragging .sp-progress-fill {
            transition: none;
        }
        .sp-progress-thumb {
            position: absolute;
            right: -6px;
            top: 50%;
            transform: translateY(-50%) scale(0.85);
            width: 12px;
            height: 12px;
            border-radius: 50%;
            background: #ffffff;
            box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
            transition: transform 0.16s ease;
        }
        .sp-progress-bar:hover .sp-progress-thumb,
        .sp-progress-bar.dragging .sp-progress-thumb {
            transform: translateY(-50%) scale(1.15);
        }
        .sp-time-row {
            display: flex;
            justify-content: space-between;
            font-size: 10.5px;
            font-family: var(--font-mono);
            color: var(--sp-subtext);
            user-select: none;
        }

        /* 主播放控制行 */
        .sp-controls-row {
            display: grid;
            grid-template-columns: 36px 1fr 36px;
            align-items: center;
            gap: 6px;
            margin-top: 2px;
        }
        .sp-transport {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 22px;
        }
        .sp-ctrl-btn {
            border: none;
            background: transparent;
            color: var(--sp-text);
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            position: relative;
            transition: var(--transition-base);
        }
        .sp-ctrl-btn:hover {
            transform: scale(1.1);
        }
        .sp-ctrl-btn:active {
            transform: scale(0.92);
        }
        .sp-ctrl-btn.is-secondary {
            width: 34px;
            height: 34px;
            font-size: 15px;
            color: var(--sp-subtext);
        }
        .sp-ctrl-btn.is-secondary.active {
            color: var(--sp-green-bright);
        }
        .sp-ctrl-btn.is-skip {
            width: 36px;
            height: 36px;
            font-size: 20px;
        }
        .sp-play-circle {
            width: 56px;
            height: 56px;
            border-radius: 50%;
            border: none;
            background: #ffffff;
            color: #121212;
            font-size: 21px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            box-shadow: 0 8px 22px rgba(0, 0, 0, 0.42);
            transition: var(--transition-base);
        }
        .sp-play-circle:hover {
            transform: scale(1.06);
            background: var(--sp-green-bright);
            color: #06140b;
        }
        .sp-play-circle:active {
            transform: scale(0.94);
        }
        .sp-repeat-badge {
            position: absolute;
            top: 4px;
            right: 4px;
            font-size: 8px;
            font-weight: 800;
            color: var(--sp-green-bright);
            line-height: 1;
        }

        /* 紧凑音量调节条 */
        .sp-volume-bar {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 7px 12px;
            border-radius: 12px;
            background: var(--sp-surface-soft);
            border: 1px solid var(--sp-border);
        }
        .sp-vol-slider {
            flex: 1;
            height: 16px;
            display: flex;
            align-items: center;
            cursor: pointer;
            touch-action: none;
        }
        .sp-vol-track {
            width: 100%;
            height: 4px;
            border-radius: 99px;
            background: rgba(255, 255, 255, 0.2);
            position: relative;
        }
        .sp-vol-fill {
            height: 100%;
            width: 80%;
            border-radius: 99px;
            background: var(--sp-green-bright);
            position: relative;
        }
        .sp-vol-thumb {
            position: absolute;
            right: -5px;
            top: 50%;
            transform: translateY(-50%);
            width: 10px;
            height: 10px;
            border-radius: 50%;
            background: #ffffff;
            box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
        }

        /* Spotify 特色实时歌词卡片 */
        .sp-lyrics-card {
            border-radius: 16px;
            padding: 12px 14px;
            background: linear-gradient(155deg, rgba(29, 185, 84, 0.24) 0%, rgba(22, 110, 62, 0.34) 100%);
            border: 1px solid rgba(30, 215, 96, 0.24);
            display: flex;
            flex-direction: column;
            gap: 8px;
            flex-shrink: 0;
        }
        .sp-lyrics-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            font-size: 11px;
            font-weight: 800;
            letter-spacing: 0.4px;
            color: rgba(255, 255, 255, 0.88);
        }
        .sp-lyrics-toggle-btn {
            border: none;
            border-radius: 999px;
            padding: 3px 10px;
            background: rgba(0, 0, 0, 0.32);
            color: #ffffff;
            font-size: 10.5px;
            font-weight: 700;
            cursor: pointer;
            transition: var(--transition-base);
        }
        .sp-lyrics-toggle-btn:hover {
            background: rgba(0, 0, 0, 0.52);
        }
        .sp-lyrics-mini {
            display: flex;
            flex-direction: column;
            gap: 4px;
            min-height: 40px;
            justify-content: center;
        }
        .sp-lyric-cur {
            font-size: 13.5px;
            font-weight: 700;
            color: #ffffff;
            line-height: 1.4;
            word-break: break-word;
        }
        .sp-lyric-next {
            font-size: 11.5px;
            color: rgba(255, 255, 255, 0.66);
            line-height: 1.35;
            word-break: break-word;
        }
        .sp-lyrics-full-list {
            max-height: 170px;
            overflow-y: auto;
            display: flex;
            flex-direction: column;
            gap: 6px;
            padding-right: 4px;
            scrollbar-width: thin;
        }
        .sp-lyric-row {
            font-size: 12.5px;
            line-height: 1.45;
            color: rgba(255, 255, 255, 0.56);
            cursor: pointer;
            padding: 3px 6px;
            border-radius: 8px;
            transition: var(--transition-base);
            word-break: break-word;
        }
        .sp-lyric-row:hover {
            color: rgba(255, 255, 255, 0.9);
            background: rgba(0, 0, 0, 0.2);
        }
        .sp-lyric-row.active {
            color: #ffffff;
            font-size: 13.5px;
            font-weight: 800;
            background: rgba(0, 0, 0, 0.28);
        }

        /* 搜索页与歌单队列页 */
        .sp-page-body {
            flex: 1;
            min-height: 0;
            display: flex;
            flex-direction: column;
            overflow: hidden;
        }
        .sp-search-bar-wrap {
            padding: 10px 14px 8px;
            display: flex;
            flex-direction: column;
            gap: 8px;
            flex-shrink: 0;
        }
        .sp-search-box {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 7px 10px 7px 12px;
            border-radius: 12px;
            background: #ffffff;
            color: #121212;
        }
        .sp-search-input {
            flex: 1;
            min-width: 0;
            border: none;
            background: transparent;
            color: #121212;
            font-size: 13px;
            font-weight: 600;
            outline: none;
        }
        .sp-search-input::placeholder {
            color: #6b7280;
            font-weight: 500;
        }
        .sp-search-submit {
            border: none;
            border-radius: 999px;
            padding: 5px 12px;
            background: var(--sp-green);
            color: #06140b;
            font-size: 11.5px;
            font-weight: 800;
            cursor: pointer;
            flex-shrink: 0;
            transition: var(--transition-base);
        }
        .sp-search-submit:hover {
            background: var(--sp-green-bright);
        }
        .sp-search-submit:active {
            transform: scale(0.94);
        }
        .sp-quick-chips {
            display: flex;
            flex-wrap: wrap;
            gap: 6px;
        }
        .sp-chip {
            padding: 4px 10px;
            border-radius: 999px;
            border: 1px solid var(--sp-border);
            background: var(--sp-surface-soft);
            color: var(--sp-subtext);
            font-size: 11px;
            font-weight: 600;
            cursor: pointer;
            transition: var(--transition-base);
        }
        .sp-chip:hover {
            border-color: var(--sp-green);
            color: var(--sp-text);
            background: rgba(29, 185, 84, 0.16);
        }
        .sp-track-list {
            flex: 1;
            overflow-y: auto;
            padding: 4px 10px 10px;
            display: flex;
            flex-direction: column;
            gap: 4px;
            scrollbar-width: none;
        }
        .sp-track-list::-webkit-scrollbar {
            display: none;
        }
        .sp-track-row {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 8px 10px;
            border-radius: 10px;
            cursor: pointer;
            transition: background 0.18s ease;
        }
        .sp-track-row:hover {
            background: var(--sp-surface-hover);
        }
        .sp-track-row.playing {
            background: rgba(29, 185, 84, 0.14);
        }
        .sp-track-thumb {
            width: 40px;
            height: 40px;
            border-radius: 8px;
            background: var(--sp-surface);
            border: 1px solid var(--sp-border);
            display: flex;
            align-items: center;
            justify-content: center;
            color: var(--sp-subtext);
            font-size: 14px;
            overflow: hidden;
            flex-shrink: 0;
            background-size: cover;
            background-position: center;
        }
        .sp-track-info {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 2px;
        }
        .sp-track-row-title {
            font-size: 13px;
            font-weight: 700;
            color: var(--sp-text);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .sp-track-row.playing .sp-track-row-title {
            color: var(--sp-green-bright);
        }
        .sp-track-row-sub {
            font-size: 11px;
            color: var(--sp-subtext);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .sp-src-tag {
            padding: 1px 5px;
            border-radius: 4px;
            background: var(--sp-surface-soft);
            color: var(--sp-subtext);
            font-size: 9px;
            font-weight: 700;
            text-transform: uppercase;
            flex-shrink: 0;
        }
        .sp-track-actions {
            display: flex;
            align-items: center;
            gap: 6px;
            flex-shrink: 0;
        }
        .sp-row-action-btn {
            width: 28px;
            height: 28px;
            border-radius: 50%;
            border: none;
            background: var(--sp-surface-soft);
            color: var(--sp-subtext);
            font-size: 11px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: var(--transition-base);
        }
        .sp-row-action-btn:hover {
            background: var(--sp-green);
            color: #06140b;
        }
        .sp-row-action-btn.danger:hover {
            background: var(--sp-danger);
            color: #ffffff;
        }
        .sp-row-action-btn.liked {
            color: var(--sp-green-bright);
        }
        .sp-row-action-btn:active {
            transform: scale(0.9);
        }

        /* 歌单头部操作条 */
        .sp-lib-toolbar {
            padding: 10px 14px 8px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            flex-shrink: 0;
        }
        .sp-lib-pills {
            display: flex;
            gap: 6px;
        }
        .sp-lib-pill {
            padding: 5px 11px;
            border-radius: 999px;
            border: 1px solid var(--sp-border);
            background: var(--sp-surface-soft);
            color: var(--sp-subtext);
            font-size: 11.5px;
            font-weight: 700;
            cursor: pointer;
            transition: var(--transition-base);
        }
        .sp-lib-pill.active {
            background: var(--sp-green);
            border-color: var(--sp-green);
            color: #06140b;
        }
        .sp-eq-bars {
            display: inline-flex;
            align-items: flex-end;
            gap: 2px;
            height: 11px;
            flex-shrink: 0;
        }
        .sp-eq-bar {
            width: 2.5px;
            border-radius: 2px;
            background: var(--sp-green-bright);
            animation: spEqAnim 0.75s infinite ease-in-out alternate;
        }
        .sp-eq-bar:nth-child(1) { animation-delay: 0s; }
        .sp-eq-bar:nth-child(2) { animation-delay: 0.25s; }
        .sp-eq-bar:nth-child(3) { animation-delay: 0.12s; }
        @keyframes spEqAnim {
            0% { height: 3px; }
            100% { height: 11px; }
        }

        /* 搜索/歌单页底部悬浮 Mini Player */
        .sp-mini-bar {
            margin: 4px 10px 6px;
            padding: 7px 10px;
            border-radius: 12px;
            background: linear-gradient(135deg, #24362a 0%, #1b2220 100%);
            border: 1px solid rgba(30, 215, 96, 0.25);
            display: flex;
            align-items: center;
            gap: 10px;
            cursor: pointer;
            flex-shrink: 0;
            box-shadow: 0 6px 18px rgba(0, 0, 0, 0.42);
            transition: var(--transition-base);
        }
        .sp-mini-bar:hover {
            filter: brightness(1.08);
        }
        .sp-mini-play-btn {
            width: 32px;
            height: 32px;
            border-radius: 50%;
            border: none;
            background: var(--sp-green-bright);
            color: #06140b;
            font-size: 13px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
            transition: var(--transition-base);
        }
        .sp-mini-play-btn:active {
            transform: scale(0.9);
        }

        /* Spotify 底部三栏 TabBar */
        .sp-tabbar {
            height: 48px;
            border-top: 1px solid var(--sp-border);
            background: rgba(18, 18, 18, 0.94);
            display: flex;
            align-items: center;
            justify-content: space-around;
            flex-shrink: 0;
        }
        .sp-tab-btn {
            flex: 1;
            height: 100%;
            border: none;
            background: transparent;
            color: var(--sp-subtext);
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 3px;
            cursor: pointer;
            font-size: 16px;
            transition: var(--transition-base);
        }
        .sp-tab-btn span {
            font-size: 10px;
            font-weight: 700;
        }
        .sp-tab-btn.active {
            color: var(--sp-green-bright);
        }
        .sp-tab-btn:hover {
            color: var(--sp-text);
        }
        .sp-empty-box {
            padding: 38px 18px;
            text-align: center;
            color: var(--sp-subtext);
            font-size: 12.5px;
            line-height: 1.6;
        }
    `;

    const createSpotifyApp = (ctx) => {
        const {
            hostWin,
            hostDoc,
            shadow,
            rootContainer,
            localConfig,
            saveLocalConfig,
            uiState,
            notifyIsland,
            renderCurrentApp
        } = ctx;

        // 注入 Spotify 专属样式到手机 Shadow DOM（自动去重）
        const styleId = 'st-phone-app-style-spotify';
        if (shadow && !shadow.getElementById(styleId)) {
            const spStyleEl = hostDoc.createElement('style');
            spStyleEl.id = styleId;
            spStyleEl.textContent = STYLE_TEXT;
            shadow.appendChild(spStyleEl);
        }

        // =========================================================================
        // Spotify 音乐引擎 (基于 GD 音乐台多音源 API + 全局后台播放 + <bgm> 联动)
        // =========================================================================
        const SP_CONFIG = {
            API_BASE: 'https://music-api.gdstudio.xyz/api.php',
            SOURCES: ['netease', 'joox', 'bilibili', 'kuwo', 'tencent'],
            AUDIO_CHECK_TIMEOUT: 6500,
            STORAGE_PLAYLIST: 'st_phone_spotify_playlist_v1',
            STORAGE_VOL: 'st_phone_spotify_vol_v1',
            STORAGE_MUTED: 'st_phone_spotify_muted_v1',
            STORAGE_MODE: 'st_phone_spotify_mode_v1'
        };

        const spEscapeHtml = (str) => {
            if (!str) return '';
            return String(str)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        };

        const spNormalizeUrl = (url) => {
            if (!url || typeof url !== 'string') return '';
            const t = url.trim();
            if (!t) return '';
            if (t.startsWith('//')) return 'https:' + t;
            if (t.startsWith('http://')) return 'https://' + t.slice(7);
            return t;
        };

        const spParseLyric = (lrc) => {
            if (!lrc) return [];
            const lines = String(lrc).split('\n');
            const result = [];
            const timeReg = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
            for (const line of lines) {
                const matches = [...line.matchAll(timeReg)];
                if (matches.length === 0) continue;
                const text = line.replace(timeReg, '').trim();
                if (!text) continue;
                for (const m of matches) {
                    const min = parseInt(m[1], 10);
                    const sec = parseInt(m[2], 10);
                    const msRaw = m[3] || '0';
                    const ms = parseInt(msRaw, 10);
                    const divisor = msRaw.length === 1 ? 10 : (msRaw.length === 2 ? 100 : 1000);
                    result.push({ time: min * 60 + sec + ms / divisor, text });
                }
            }
            return result.sort((a, b) => a.time - b.time);
        };

        const spFormatTime = (seconds) => {
            if (!seconds || isNaN(seconds) || !isFinite(seconds)) return '0:00';
            const m = Math.floor(seconds / 60);
            const s = Math.floor(seconds % 60);
            return `${m}:${s < 10 ? '0' : ''}${s}`;
        };

        const GDMusicAPI = {
            async requestJson(params) {
                const url = `${SP_CONFIG.API_BASE}?${new URLSearchParams(params).toString()}`;
                const resp = await fetch(url, { referrerPolicy: 'no-referrer' });
                if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
                const json = await resp.json();
                if (json && typeof json === 'object' && !Array.isArray(json) && json.code && Number(json.code) >= 400) {
                    throw new Error(json.msg || `API ${json.code}`);
                }
                return json;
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
                const list = Array.isArray(data) ? data : (Array.isArray(data && data.data) ? data.data : []);
                return list.map(item => ({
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
                for (const source of SP_CONFIG.SOURCES) {
                    try {
                        const list = await this.search(keyword, source, count, 1);
                        if (list.length > 0) return list;
                    } catch (e) {
                        console.warn(`[Spotify] 音源 ${source} 搜索失败:`, e);
                    }
                }
                return [];
            },

            async getUrl(id, source = 'netease') {
                const brList = ['320', '192', '128', '999'];
                for (const br of brList) {
                    try {
                        const data = await this.requestJson({
                            types: 'url',
                            source,
                            id: String(id),
                            br
                        });
                        const rawUrl = (data && (data.url || (data.data && data.data.url))) || '';
                        const normUrl = spNormalizeUrl(rawUrl);
                        if (normUrl) return normUrl;
                    } catch (e) {}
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
                    return (data && (data.lyric || (data.data && data.data.lyric))) || '';
                } catch (e) {
                    return '';
                }
            },

            async getPic(picId, source = 'netease') {
                if (!picId) return '';
                for (const size of ['300', '500']) {
                    try {
                        const data = await this.requestJson({
                            types: 'pic',
                            source,
                            id: String(picId),
                            size
                        });
                        const rawPic = (data && (data.url || (data.data && data.data.url))) || '';
                        if (rawPic) return spNormalizeUrl(rawPic);
                    } catch (e) {}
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
                for (const src of SP_CONFIG.SOURCES) {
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
                if (!url) throw new Error('当前音源暂无可用直链');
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
                const cleanKw = String(keyword || '').replace(/\s*-\s*AI推荐$/i, '').trim();
                if (!cleanKw) throw new Error('缺少搜索关键词');
                for (const source of SP_CONFIG.SOURCES) {
                    try {
                        const candidates = await this.search(cleanKw, source, 5, 1);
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
                    } catch (e) {}
                }
                throw new Error('未找到可用音源');
            }
        };

        // 初始化宿主级全局播放状态（支持手机切换页面或收起后后台持续播放）
        if (!hostWin.ST_PHONE_SPOTIFY_STATE) {
            let initVol = 0.8;
            let initMuted = false;
            let initMode = 0;
            try {
                const sv = localStorage.getItem(SP_CONFIG.STORAGE_VOL) ?? localStorage.getItem('mbp_volume');
                if (sv !== null && !isNaN(parseFloat(sv))) initVol = Math.max(0, Math.min(1, parseFloat(sv)));
                const sm = localStorage.getItem(SP_CONFIG.STORAGE_MUTED) ?? localStorage.getItem('mbp_muted');
                if (sm === 'true') initMuted = true;
                const smode = localStorage.getItem(SP_CONFIG.STORAGE_MODE) ?? localStorage.getItem('mbp_mode');
                if (smode !== null) {
                    const pm = parseInt(smode, 10);
                    if (!isNaN(pm) && pm >= 0 && pm <= 2) initMode = pm;
                }
            } catch (e) {}

            const spAudio = new Audio();
            spAudio.referrerPolicy = 'no-referrer';
            spAudio.volume = initMuted ? 0 : initVol;

            let initList = [];
            try {
                const savedList = localStorage.getItem(SP_CONFIG.STORAGE_PLAYLIST) || localStorage.getItem('mbp_playlist');
                if (savedList) {
                    const parsed = JSON.parse(savedList);
                    if (Array.isArray(parsed)) {
                        initList = parsed.map(s => ({
                            name: s.name || '',
                            artist: s.artist || '',
                            keyword: s.keyword || '',
                            id: s.id || '',
                            pic_id: s.pic_id || '',
                            lyric_id: s.lyric_id || '',
                            source: s.source || '',
                            url: null,
                            pic: spNormalizeUrl(s.pic || ''),
                            lyric: ''
                        })).filter(s => s.name || s.keyword);
                    }
                }
            } catch (e) {}

            hostWin.ST_PHONE_SPOTIFY_STATE = {
                audio: spAudio,
                playlist: initList,
                currentIndex: -1,
                mode: initMode,
                isPlaying: false,
                isLoading: false,
                cache: {},
                parsedLyrics: [],
                currentLyricIdx: -1,
                volume: initVol,
                isMuted: initMuted,
                failStreak: 0,
                audioBound: false
            };
        }

        const spotifyState = hostWin.ST_PHONE_SPOTIFY_STATE;

        const saveSpotifyPlaylist = () => {
            try {
                const toSave = spotifyState.playlist.map(s => ({
                    name: s.name,
                    artist: s.artist,
                    keyword: s.keyword,
                    id: s.id || '',
                    pic_id: s.pic_id || '',
                    pic: s.pic || '',
                    lyric_id: s.lyric_id || '',
                    source: s.source || ''
                }));
                localStorage.setItem(SP_CONFIG.STORAGE_PLAYLIST, JSON.stringify(toSave));
            } catch (e) {}
        };

        const getSpotifySongKey = (song) => {
            if (!song) return '';
            if (song.source && song.id) return `${song.source}:${song.id}`;
            return song.keyword || `${song.name || ''}-${song.artist || ''}`;
        };

        const isSpotifySongLiked = (song) => {
            const key = getSpotifySongKey(song);
            if (!key) return false;
            return Array.isArray(localConfig.spotifyLikedKeys) && localConfig.spotifyLikedKeys.includes(key);
        };

        const toggleSpotifySongLike = (song) => {
            const key = getSpotifySongKey(song);
            if (!key) return false;
            if (!Array.isArray(localConfig.spotifyLikedKeys)) localConfig.spotifyLikedKeys = [];
            const idx = localConfig.spotifyLikedKeys.indexOf(key);
            if (idx >= 0) {
                localConfig.spotifyLikedKeys.splice(idx, 1);
                saveLocalConfig();
                notifyIsland(`已取消收藏「${song.name}」`);
                return false;
            }
            localConfig.spotifyLikedKeys.push(key);
            saveLocalConfig();
            notifyIsland(`💚 已收藏「${song.name}」`);
            return true;
        };

        const emitSpotifyEvent = (evtName, detail = null) => {
            try {
                const Evt = detail !== null ? new CustomEvent(evtName, { detail }) : new Event(evtName);
                hostWin.dispatchEvent(Evt);
            } catch (e) {
                hostWin.dispatchEvent(new Event(evtName));
            }
        };

        const SpotifyMethods = {
            checkAudioAvailability(url) {
                return new Promise(resolve => {
                    if (!url) return resolve(false);
                    const a = new Audio();
                    a.referrerPolicy = 'no-referrer';
                    let settled = false;
                    const done = (okFlag) => {
                        if (settled) return;
                        settled = true;
                        clearTimeout(timer);
                        a.removeAttribute('src');
                        a.load();
                        resolve(okFlag);
                    };
                    a.preload = 'metadata';
                    a.src = url;
                    const timer = setTimeout(() => done(false), SP_CONFIG.AUDIO_CHECK_TIMEOUT);
                    a.addEventListener('loadedmetadata', () => done(true), { once: true });
                    a.addEventListener('canplay', () => done(true), { once: true });
                    a.addEventListener('error', () => done(false), { once: true });
                });
            },

            async fetchSongData(song) {
                if (song.id && song.source) {
                    try {
                        return await GDMusicAPI.resolveTrack(song);
                    } catch (e) {
                        const fallbackKw = song.keyword || `${song.name || ''} ${song.artist || ''}`.trim();
                        if (fallbackKw) return GDMusicAPI.resolveByKeyword(fallbackKw);
                        throw e;
                    }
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
                        const key = getSpotifySongKey(song);
                        if (spotifyState.cache[key]) spotifyState.cache[key].Pic = picUrl;
                        saveSpotifyPlaylist();
                        emitSpotifyEvent('st-sp-update');
                    }
                } catch (e) {} finally {
                    song._picFetching = false;
                    song._picTried = true;
                }
            },

            async play(index, _fromAutoSkip = false) {
                if (index < 0 || index >= spotifyState.playlist.length) return;
                const song = spotifyState.playlist[index];
                if (!_fromAutoSkip) spotifyState.failStreak = 0;

                const handleFailure = (msg) => {
                    spotifyState.isLoading = false;
                    spotifyState.isPlaying = false;
                    emitSpotifyEvent('st-sp-update');
                    spotifyState.failStreak = (spotifyState.failStreak || 0) + 1;
                    if (spotifyState.playlist.length > 1 && spotifyState.failStreak < spotifyState.playlist.length && spotifyState.mode !== 1) {
                        notifyIsland(`⚠️ ${msg}，尝试下一首`);
                        setTimeout(() => this.next(true), 360);
                    } else {
                        spotifyState.failStreak = 0;
                        notifyIsland(`⚠️ ${msg}`);
                    }
                };

                if (!song.url) {
                    spotifyState.isLoading = true;
                    spotifyState.currentIndex = index;
                    emitSpotifyEvent('st-sp-update');
                    try {
                        const cacheKey = getSpotifySongKey(song);
                        let cached = spotifyState.cache[cacheKey];
                        if (cached && cached.Url) {
                            const ok = await this.checkAudioAvailability(cached.Url);
                            if (!ok) cached = null;
                        }
                        if (!cached) {
                            const res = await this.fetchSongData(song);
                            cached = res;
                            spotifyState.cache[cacheKey] = res;
                            const newKey = getSpotifySongKey({ ...song, id: res.id || song.id, source: res.source || song.source });
                            if (newKey) spotifyState.cache[newKey] = res;
                        }
                        song.url = cached.Url;
                        song.name = cached.Name || song.name;
                        song.artist = cached.Singer || song.artist;
                        song.lyric = cached.Lyric || '';
                        if (cached.Pic) song.pic = spNormalizeUrl(cached.Pic);
                        if (cached.id) song.id = cached.id;
                        if (cached.pic_id) song.pic_id = cached.pic_id;
                        if (cached.lyric_id) song.lyric_id = cached.lyric_id;
                        if (cached.source) song.source = cached.source;
                    } catch (e) {
                        handleFailure((e && e.message) || '获取音源失败');
                        return;
                    }
                    spotifyState.isLoading = false;
                }

                spotifyState.currentIndex = index;
                spotifyState.parsedLyrics = spParseLyric(song.lyric);
                spotifyState.currentLyricIdx = -1;
                spotifyState.audio.referrerPolicy = 'no-referrer';
                spotifyState.audio.src = song.url;
                spotifyState.audio.volume = spotifyState.isMuted ? 0 : spotifyState.volume;
                spotifyState.audio.play().catch(() => {
                    song.url = null;
                    const cacheKey = getSpotifySongKey(song);
                    if (cacheKey && spotifyState.cache[cacheKey]) delete spotifyState.cache[cacheKey];
                    handleFailure('音频播放失败，链接可能已失效');
                });
                saveSpotifyPlaylist();
                emitSpotifyEvent('st-sp-update');
                if (!song.pic) this.ensureCover(song);
            },

            togglePlay() {
                if (spotifyState.isLoading) return;
                if (spotifyState.currentIndex === -1 && spotifyState.playlist.length > 0) {
                    this.play(0);
                } else if (spotifyState.audio.src) {
                    if (spotifyState.isPlaying) {
                        spotifyState.audio.pause();
                    } else {
                        spotifyState.audio.play().catch(() => {
                            if (spotifyState.currentIndex >= 0) {
                                spotifyState.playlist[spotifyState.currentIndex].url = null;
                                this.play(spotifyState.currentIndex);
                            }
                        });
                    }
                } else if (spotifyState.playlist.length === 0) {
                    notifyIsland('🎵 歌单为空，去「搜索」找一首歌吧');
                }
            },

            next(_fromAutoSkip = false) {
                if (spotifyState.playlist.length === 0 || spotifyState.isLoading) return;
                const nextIdx = spotifyState.mode === 2
                    ? Math.floor(Math.random() * spotifyState.playlist.length)
                    : (spotifyState.currentIndex + 1) % spotifyState.playlist.length;
                this.play(nextIdx, _fromAutoSkip);
            },

            prev() {
                if (spotifyState.playlist.length === 0 || spotifyState.isLoading) return;
                const prevIdx = spotifyState.mode === 2
                    ? Math.floor(Math.random() * spotifyState.playlist.length)
                    : (spotifyState.currentIndex - 1 + spotifyState.playlist.length) % spotifyState.playlist.length;
                this.play(prevIdx, false);
            },

            toggleMode() {
                spotifyState.mode = (spotifyState.mode + 1) % 3;
                try { localStorage.setItem(SP_CONFIG.STORAGE_MODE, String(spotifyState.mode)); } catch (e) {}
                const names = ['列表循环', '单曲循环', '随机播放'];
                notifyIsland(`🎵 播放模式：${names[spotifyState.mode]}`);
                emitSpotifyEvent('st-sp-update');
            },

            setVolume(val) {
                const target = Math.max(0, Math.min(1, val));
                spotifyState.volume = target;
                spotifyState.isMuted = target === 0;
                spotifyState.audio.volume = target;
                try {
                    localStorage.setItem(SP_CONFIG.STORAGE_VOL, String(target));
                    localStorage.setItem(SP_CONFIG.STORAGE_MUTED, spotifyState.isMuted ? 'true' : 'false');
                } catch (e) {}
                emitSpotifyEvent('st-sp-volume');
            },

            toggleMute() {
                if (spotifyState.isMuted || spotifyState.audio.volume === 0) {
                    spotifyState.isMuted = false;
                    const recover = spotifyState.volume > 0 ? spotifyState.volume : 0.8;
                    spotifyState.volume = recover;
                    spotifyState.audio.volume = recover;
                } else {
                    spotifyState.isMuted = true;
                    spotifyState.audio.volume = 0;
                }
                try {
                    localStorage.setItem(SP_CONFIG.STORAGE_MUTED, spotifyState.isMuted ? 'true' : 'false');
                    localStorage.setItem(SP_CONFIG.STORAGE_VOL, String(spotifyState.volume));
                } catch (e) {}
                emitSpotifyEvent('st-sp-volume');
            },

            isSameSong(a, b) {
                if (a.id && b.id && a.source && b.source) return a.id === b.id && a.source === b.source;
                return Boolean(a.keyword && b.keyword && a.keyword === b.keyword);
            },

            playNext(songObj, fromIndex = -1) {
                let targetSong = songObj;
                if (fromIndex >= 0 && fromIndex < spotifyState.playlist.length) {
                    const [removed] = spotifyState.playlist.splice(fromIndex, 1);
                    targetSong = removed;
                    if (fromIndex < spotifyState.currentIndex) spotifyState.currentIndex--;
                } else {
                    const existIdx = spotifyState.playlist.findIndex(s => this.isSameSong(s, targetSong));
                    if (existIdx >= 0) {
                        const [removed] = spotifyState.playlist.splice(existIdx, 1);
                        targetSong = removed;
                        if (existIdx < spotifyState.currentIndex) spotifyState.currentIndex--;
                    }
                }
                const insertIdx = spotifyState.currentIndex >= 0 ? spotifyState.currentIndex + 1 : 0;
                spotifyState.playlist.splice(insertIdx, 0, targetSong);
                saveSpotifyPlaylist();
                emitSpotifyEvent('st-sp-update');
            },

            addSong(songObj, autoPlay = false) {
                spotifyState.playlist.push(songObj);
                saveSpotifyPlaylist();
                if (autoPlay) this.play(spotifyState.playlist.length - 1);
                else emitSpotifyEvent('st-sp-update');
            },

            removeSong(index) {
                if (index < 0 || index >= spotifyState.playlist.length) return;
                spotifyState.playlist.splice(index, 1);
                if (spotifyState.currentIndex === index) {
                    spotifyState.audio.pause();
                    spotifyState.currentIndex = -1;
                    if (spotifyState.playlist.length > 0) this.play(Math.min(index, spotifyState.playlist.length - 1));
                } else if (spotifyState.currentIndex > index) {
                    spotifyState.currentIndex--;
                }
                saveSpotifyPlaylist();
                emitSpotifyEvent('st-sp-update');
            },

            clearAll() {
                spotifyState.audio.pause();
                spotifyState.audio.removeAttribute('src');
                spotifyState.playlist = [];
                spotifyState.currentIndex = -1;
                spotifyState.parsedLyrics = [];
                spotifyState.currentLyricIdx = -1;
                spotifyState.isPlaying = false;
                spotifyState.isLoading = false;
                spotifyState.failStreak = 0;
                saveSpotifyPlaylist();
                emitSpotifyEvent('st-sp-update');
            }
        };

        // 仅绑定一次底层 Audio 事件，防止重复注册
        if (!spotifyState.audioBound) {
            spotifyState.audioBound = true;
            spotifyState.audio.addEventListener('play', () => {
                spotifyState.isPlaying = true;
                spotifyState.failStreak = 0;
                emitSpotifyEvent('st-sp-update');
            });
            spotifyState.audio.addEventListener('pause', () => {
                spotifyState.isPlaying = false;
                emitSpotifyEvent('st-sp-update');
            });
            spotifyState.audio.addEventListener('ended', () => {
                if (spotifyState.mode === 1) {
                    spotifyState.audio.currentTime = 0;
                    spotifyState.audio.play().catch(() => {});
                } else {
                    SpotifyMethods.next();
                }
            });
            spotifyState.audio.addEventListener('error', () => {
                if (!spotifyState.audio.src || spotifyState.audio.src === hostWin.location.href) return;
                spotifyState.isPlaying = false;
                spotifyState.isLoading = false;
                emitSpotifyEvent('st-sp-update');
            });
            spotifyState.audio.addEventListener('timeupdate', () => {
                emitSpotifyEvent('st-sp-progress');
                if (!spotifyState.parsedLyrics || spotifyState.parsedLyrics.length === 0) return;
                const ct = spotifyState.audio.currentTime;
                let activeIdx = -1;
                for (let i = 0; i < spotifyState.parsedLyrics.length; i++) {
                    if (ct >= spotifyState.parsedLyrics[i].time) activeIdx = i;
                    else break;
                }
                if (activeIdx !== spotifyState.currentLyricIdx) {
                    spotifyState.currentLyricIdx = activeIdx;
                    emitSpotifyEvent('st-sp-lyric');
                }
            });
            spotifyState.audio.addEventListener('loadedmetadata', () => emitSpotifyEvent('st-sp-progress'));
            spotifyState.audio.addEventListener('durationchange', () => emitSpotifyEvent('st-sp-progress'));
            spotifyState.audio.addEventListener('volumechange', () => emitSpotifyEvent('st-sp-volume'));
        }

        // 监听 AI 消息中的 <bgm> 标签自动切歌
        let lastAutoBgmKeyword = '';
        const handleSpotifyBgmFromText = (text) => {
            if (!text) return;
            const match = String(text).match(/<bgm>\s*(?:当前\s*bgm\s*[:：]\s*)?([\s\S]+?)\s*<\/bgm>/i);
            if (!match || !match[1]) return;
            const keyword = match[1].replace(/\s+/g, ' ').trim();
            if (!keyword || keyword === lastAutoBgmKeyword) return;
            lastAutoBgmKeyword = keyword;
            const existIdx = spotifyState.playlist.findIndex(s => s.keyword === keyword);
            if (existIdx >= 0) {
                SpotifyMethods.play(existIdx);
            } else {
                const parts = keyword.split(/\s*-\s*/);
                SpotifyMethods.addSong({
                    name: (parts[0] || keyword).trim(),
                    artist: (parts[1] || 'AI推荐').trim(),
                    keyword,
                    id: '',
                    pic_id: '',
                    lyric_id: '',
                    source: '',
                    url: null,
                    pic: '',
                    lyric: ''
                }, true);
            }
            notifyIsland(`🎵 Spotify 正在播放：${keyword}`);
        };

        // Spotify 实时 DOM 局部更新器（进度条、歌词、音量与跑马灯，避免整页重绘抖动）
        let spProgressDragging = false;
        let spVolumeDragging = false;

        const updateSpotifyMarquee = () => {
            const box = shadow.getElementById('sp-marquee-box');
            const mainEl = shadow.getElementById('sp-song-name-main');
            if (!box || !mainEl) return;
            const avail = box.clientWidth - 4;
            if (avail <= 0) return;
            const textW = Math.ceil(mainEl.scrollWidth);
            if (textW > avail + 2) {
                const dist = textW + 38;
                const dur = Math.max(6, Number((dist / 26 / 0.84).toFixed(2)));
                box.style.setProperty('--sp-scroll-offset', `-${dist}px`);
                box.style.setProperty('--sp-scroll-duration', `${dur}s`);
                box.classList.add('scrolling');
            } else {
                box.classList.remove('scrolling');
                box.style.removeProperty('--sp-scroll-offset');
                box.style.removeProperty('--sp-scroll-duration');
            }
        };

        const syncSpotifyProgressDOM = () => {
            if (!uiState.isPhoneOpen || uiState.currentApp !== 'spotify' || spProgressDragging) return;
            const fill = shadow.getElementById('sp-progress-fill');
            const curEl = shadow.getElementById('sp-time-cur');
            const totEl = shadow.getElementById('sp-time-total');
            if (!fill || !curEl || !totEl) return;
            const dur = spotifyState.audio.duration || 0;
            const cur = spotifyState.audio.currentTime || 0;
            const pct = dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;
            fill.style.width = pct + '%';
            curEl.textContent = spFormatTime(cur);
            totEl.textContent = spFormatTime(dur);
        };

        const syncSpotifyVolumeDOM = () => {
            if (!uiState.isPhoneOpen || uiState.currentApp !== 'spotify') return;
            const volFill = shadow.getElementById('sp-vol-fill');
            const volIcon = shadow.getElementById('sp-vol-icon');
            const volPct = shadow.getElementById('sp-vol-pct');
            const curVol = spotifyState.audio.volume;
            const muted = spotifyState.isMuted || curVol === 0;
            if (volFill) volFill.style.width = (muted ? 0 : curVol * 100) + '%';
            if (volPct) volPct.textContent = Math.round(muted ? 0 : curVol * 100) + '%';
            if (volIcon) {
                volIcon.className = 'fas ' + (muted ? 'fa-volume-xmark' : (curVol < 0.5 ? 'fa-volume-low' : 'fa-volume-high'));
            }
        };

        const syncSpotifyLyricDOM = () => {
            if (!uiState.isPhoneOpen || uiState.currentApp !== 'spotify') return;
            const curLineEl = shadow.getElementById('sp-lyric-cur');
            const nextLineEl = shadow.getElementById('sp-lyric-next');
            const lyrics = spotifyState.parsedLyrics || [];
            const idx = spotifyState.currentLyricIdx;

            if (curLineEl && nextLineEl) {
                if (lyrics.length === 0) {
                    curLineEl.textContent = spotifyState.currentIndex >= 0 ? '纯音乐或暂无滚动歌词，请欣赏' : '搜索歌曲或选择歌单开始播放';
                    nextLineEl.textContent = '';
                } else if (idx >= 0 && lyrics[idx]) {
                    curLineEl.textContent = lyrics[idx].text;
                    nextLineEl.textContent = lyrics[idx + 1] ? lyrics[idx + 1].text : '';
                } else {
                    curLineEl.textContent = '♪ 前奏中...';
                    nextLineEl.textContent = lyrics[0] ? lyrics[0].text : '';
                }
            }

            const fullList = shadow.getElementById('sp-lyrics-full-list');
            if (fullList) {
                fullList.querySelectorAll('.sp-lyric-row').forEach((row, i) => {
                    const isAct = i === idx;
                    row.classList.toggle('active', isAct);
                    if (isAct) {
                        const top = row.offsetTop - fullList.clientHeight * 0.38;
                        fullList.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
                    }
                });
            }
        };

        const onSpotifyStateChanged = () => {
            if (!rootContainer.isConnected) return;
            if (uiState.isPhoneOpen && (uiState.currentApp === 'spotify' || uiState.currentApp === 'home')) {
                if (uiState.currentApp === 'spotify' && uiState.spotifyTab === 'search') {
                    // 搜索页正在输入时不整体重绘输入框，仅局部刷新 Mini Player
                    const miniTitle = shadow.getElementById('sp-mini-title');
                    const miniArtist = shadow.getElementById('sp-mini-artist');
                    const miniBtn = shadow.getElementById('sp-mini-play-btn');
                    const curSong = spotifyState.currentIndex >= 0 ? spotifyState.playlist[spotifyState.currentIndex] : null;
                    if (miniTitle && curSong) miniTitle.textContent = curSong.name || '未知歌曲';
                    if (miniArtist && curSong) miniArtist.textContent = curSong.artist || '未知歌手';
                    if (miniBtn) {
                        miniBtn.innerHTML = spotifyState.isLoading
                            ? '<i class="fas fa-spinner fa-spin"></i>'
                            : (spotifyState.isPlaying ? '<i class="fas fa-pause"></i>' : '<i class="fas fa-play" style="margin-left:1px;"></i>');
                    }
                    return;
                }
                renderCurrentApp();
            }
        };

        hostWin.addEventListener('st-sp-update', onSpotifyStateChanged);
        hostWin.addEventListener('st-sp-progress', syncSpotifyProgressDOM);
        hostWin.addEventListener('st-sp-lyric', syncSpotifyLyricDOM);
        hostWin.addEventListener('st-sp-volume', syncSpotifyVolumeDOM);

        // --- 渲染 Spotify 手机音乐 App (正在播放 / 搜索 / 歌单队列) ---
        const renderSpotifyApp = (viewport) => {
            const curTab = uiState.spotifyTab || 'player';
            const curSong = (spotifyState.currentIndex >= 0 && spotifyState.playlist[spotifyState.currentIndex])
                ? spotifyState.playlist[spotifyState.currentIndex]
                : null;
            if (curSong && !curSong.pic && !curSong._picFetching && !curSong._picTried) {
                SpotifyMethods.ensureCover(curSong);
            }

            const curLiked = curSong ? isSpotifySongLiked(curSong) : false;
            const curPic = curSong ? spNormalizeUrl(curSong.pic || '') : '';
            const modeIcon = spotifyState.mode === 2 ? 'fa-shuffle' : 'fa-repeat';
            const modeActive = spotifyState.mode !== 0;
            const modeTitle = spotifyState.mode === 1 ? '单曲循环' : (spotifyState.mode === 2 ? '随机播放' : '列表循环');
            const curVol = spotifyState.audio.volume;
            const isMuted = spotifyState.isMuted || curVol === 0;
            const volIconCls = isMuted ? 'fa-volume-xmark' : (curVol < 0.5 ? 'fa-volume-low' : 'fa-volume-high');

            const renderMiniPlayerHtml = () => {
                if (!curSong) return '';
                const miniThumbStyle = curPic ? `background-image:url('${curPic.replace(/'/g, "\\'")}');` : '';
                return `
                    <div class="sp-mini-bar" id="sp-mini-bar" title="点击打开正在播放页">
                        <div class="sp-track-thumb" style="width:36px;height:36px;${miniThumbStyle}">
                            ${curPic ? '' : '<i class="fas fa-compact-disc"></i>'}
                        </div>
                        <div class="sp-track-info">
                            <div class="sp-track-row-title" id="sp-mini-title">${spEscapeHtml(curSong.name || '未知歌曲')}</div>
                            <div class="sp-track-row-sub" id="sp-mini-artist">${spEscapeHtml(curSong.artist || '未知歌手')}</div>
                        </div>
                        <button class="sp-mini-play-btn" id="sp-mini-play-btn" title="播放/暂停">
                            ${spotifyState.isLoading
                                ? '<i class="fas fa-spinner fa-spin"></i>'
                                : (spotifyState.isPlaying ? '<i class="fas fa-pause"></i>' : '<i class="fas fa-play" style="margin-left:1px;"></i>')}
                        </button>
                    </div>
                `;
            };

            let bodyHtml = '';

            if (curTab === 'player') {
                const lyrics = spotifyState.parsedLyrics || [];
                const lIdx = spotifyState.currentLyricIdx;
                const curLyricText = lyrics.length === 0
                    ? (curSong ? '纯音乐或暂无滚动歌词，请欣赏' : '搜索歌曲或从歌单点播一首歌吧')
                    : (lIdx >= 0 && lyrics[lIdx] ? lyrics[lIdx].text : '♪ 前奏中...');
                const nextLyricText = lyrics.length > 0
                    ? (lIdx >= 0 ? (lyrics[lIdx + 1] ? lyrics[lIdx + 1].text : '') : (lyrics[0] ? lyrics[0].text : ''))
                    : '';

                const lyricsContentHtml = uiState.spotifyLyricsExpanded && lyrics.length > 0
                    ? `
                        <div class="sp-lyrics-full-list" id="sp-lyrics-full-list">
                            ${lyrics.map((l, i) => `<div class="sp-lyric-row ${i === lIdx ? 'active' : ''}" data-sp-seek-time="${l.time}">${spEscapeHtml(l.text)}</div>`).join('')}
                        </div>
                    `
                    : `
                        <div class="sp-lyrics-mini">
                            <div class="sp-lyric-cur" id="sp-lyric-cur">${spEscapeHtml(curLyricText)}</div>
                            <div class="sp-lyric-next" id="sp-lyric-next">${spEscapeHtml(nextLyricText)}</div>
                        </div>
                    `;

                const dur = spotifyState.audio.duration || 0;
                const cur = spotifyState.audio.currentTime || 0;
                const pct = dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;

                bodyHtml = `
                    <div class="sp-player-stage">
                        <div class="sp-cover-wrap">
                            ${curPic ? `<img class="sp-cover-img loaded" id="sp-cover-img" src="${curPic.replace(/"/g, '&quot;')}" referrerpolicy="no-referrer" alt="专辑封面">` : ''}
                            <div class="sp-cover-placeholder ${curPic ? 'hidden' : ''}" id="sp-cover-placeholder">
                                <i class="fas fa-compact-disc sp-disc-spin ${spotifyState.isPlaying ? 'playing' : ''}"></i>
                            </div>
                            ${curSong && curSong.source ? `<span class="sp-source-pill">${spEscapeHtml(curSong.source)}</span>` : ''}
                        </div>

                        <div class="sp-track-meta">
                            <div class="sp-track-titles">
                                <div class="sp-marquee-box" id="sp-marquee-box">
                                    <div class="sp-marquee-track">
                                        <span class="sp-song-name" id="sp-song-name-main">${spEscapeHtml(curSong ? (curSong.name || '未知歌曲') : '暂无播放曲目')}</span>
                                        <span class="sp-song-name sp-song-dup" aria-hidden="true">${spEscapeHtml(curSong ? (curSong.name || '未知歌曲') : '暂无播放曲目')}</span>
                                    </div>
                                </div>
                                <div class="sp-song-artist">${spEscapeHtml(curSong ? (curSong.artist || '未知歌手') : '点击底部「搜索」寻找喜欢的音乐')}</div>
                            </div>
                            <button class="sp-like-btn ${curLiked ? 'liked' : ''}" id="sp-like-current" title="${curLiked ? '取消收藏' : '收藏歌曲'}">
                                <i class="${curLiked ? 'fas' : 'far'} fa-heart"></i>
                            </button>
                        </div>

                        <div class="sp-progress-wrap">
                            <div class="sp-progress-bar" id="sp-progress-bar">
                                <div class="sp-progress-track">
                                    <div class="sp-progress-fill" id="sp-progress-fill" style="width:${pct}%;">
                                        <div class="sp-progress-thumb"></div>
                                    </div>
                                </div>
                            </div>
                            <div class="sp-time-row">
                                <span id="sp-time-cur">${spFormatTime(cur)}</span>
                                <span id="sp-time-total">${spFormatTime(dur)}</span>
                            </div>
                        </div>

                        <div class="sp-controls-row">
                            <button class="sp-ctrl-btn is-secondary ${modeActive ? 'active' : ''}" id="sp-mode-btn" title="${modeTitle}">
                                <i class="fas ${modeIcon}"></i>
                                ${spotifyState.mode === 1 ? '<span class="sp-repeat-badge">1</span>' : ''}
                            </button>
                            <div class="sp-transport">
                                <button class="sp-ctrl-btn is-skip" id="sp-prev-btn" title="上一首"><i class="fas fa-backward-step"></i></button>
                                <button class="sp-play-circle" id="sp-play-btn" title="播放/暂停">
                                    ${spotifyState.isLoading
                                        ? '<i class="fas fa-spinner fa-spin"></i>'
                                        : (spotifyState.isPlaying ? '<i class="fas fa-pause"></i>' : '<i class="fas fa-play" style="margin-left:2px;"></i>')}
                                </button>
                                <button class="sp-ctrl-btn is-skip" id="sp-next-btn" title="下一首"><i class="fas fa-forward-step"></i></button>
                            </div>
                            <button class="sp-ctrl-btn is-secondary ${uiState.spotifyVolumeOpen ? 'active' : ''}" id="sp-vol-toggle-btn" title="音量调节">
                                <i class="fas ${volIconCls}" id="sp-vol-icon"></i>
                            </button>
                        </div>

                        ${uiState.spotifyVolumeOpen ? `
                            <div class="sp-volume-bar">
                                <button class="sp-ctrl-btn is-secondary" id="sp-mute-btn" style="width:24px;height:24px;font-size:13px;" title="静音/取消静音">
                                    <i class="fas ${volIconCls}"></i>
                                </button>
                                <div class="sp-vol-slider" id="sp-vol-slider">
                                    <div class="sp-vol-track">
                                        <div class="sp-vol-fill" id="sp-vol-fill" style="width:${isMuted ? 0 : curVol * 100}%;">
                                            <div class="sp-vol-thumb"></div>
                                        </div>
                                    </div>
                                </div>
                                <span id="sp-vol-pct" style="font-size:10.5px;font-family:var(--font-mono);color:var(--sp-subtext);min-width:30px;text-align:right;">${Math.round(isMuted ? 0 : curVol * 100)}%</span>
                            </div>
                        ` : ''}

                        <div class="sp-lyrics-card">
                            <div class="sp-lyrics-header">
                                <span><i class="fas fa-align-left" style="margin-right:5px;"></i>实时歌词 · LYRICS</span>
                                ${lyrics.length > 0 ? `<button class="sp-lyrics-toggle-btn" id="sp-toggle-lyrics">${uiState.spotifyLyricsExpanded ? '收起' : '展开全部'}</button>` : ''}
                            </div>
                            ${lyricsContentHtml}
                        </div>
                    </div>
                `;
            } else if (curTab === 'search') {
                const quickTags = ['周杰伦', 'Taylor Swift', 'The Weeknd', 'City Pop', 'Lofi', '林俊杰'];
                const results = Array.isArray(uiState.spotifySearchResults) ? uiState.spotifySearchResults : [];
                let listHtml = '';
                if (uiState.spotifySearchLoading) {
                    listHtml = `<div class="sp-empty-box"><i class="fas fa-spinner fa-spin" style="font-size:20px;color:var(--sp-green-bright);margin-bottom:8px;display:block;"></i>正在多音源检索歌曲...</div>`;
                } else if (uiState.spotifySearchError) {
                    listHtml = `<div class="sp-empty-box" style="color:var(--sp-danger);">${spEscapeHtml(uiState.spotifySearchError)}</div>`;
                } else if (results.length === 0) {
                    listHtml = `<div class="sp-empty-box"><i class="fab fa-spotify" style="font-size:28px;color:var(--sp-green);margin-bottom:8px;display:block;opacity:0.7;"></i>输入歌名或歌手搜索全网曲库<br>点击单曲立即播放，或加入待播歌单</div>`;
                } else {
                    listHtml = results.map((track, idx) => {
                        const isPlayingThis = Boolean(curSong && SpotifyMethods.isSameSong(curSong, track));
                        return `
                            <div class="sp-track-row ${isPlayingThis ? 'playing' : ''}" data-sp-search-play="${idx}">
                                <div class="sp-track-thumb">
                                    ${isPlayingThis && spotifyState.isPlaying
                                        ? '<div class="sp-eq-bars"><span class="sp-eq-bar"></span><span class="sp-eq-bar"></span><span class="sp-eq-bar"></span></div>'
                                        : '<i class="fas fa-music"></i>'}
                                </div>
                                <div class="sp-track-info">
                                    <div class="sp-track-row-title">${spEscapeHtml(track.name || '未知歌曲')}</div>
                                    <div class="sp-track-row-sub">
                                        <span style="overflow:hidden;text-overflow:ellipsis;">${spEscapeHtml(track.artist || '未知歌手')}${track.album ? ` · ${spEscapeHtml(track.album)}` : ''}</span>
                                        <span class="sp-src-tag">${spEscapeHtml(track.source || 'netease')}</span>
                                    </div>
                                </div>
                                <div class="sp-track-actions">
                                    <button class="sp-row-action-btn" data-sp-search-next="${idx}" title="下一首插队播放"><i class="fas fa-level-down-alt"></i></button>
                                    <button class="sp-row-action-btn" data-sp-search-add="${idx}" title="加入歌单"><i class="fas fa-plus"></i></button>
                                </div>
                            </div>
                        `;
                    }).join('');
                }

                bodyHtml = `
                    <div class="sp-page-body">
                        <div class="sp-search-bar-wrap">
                            <div class="sp-search-box">
                                <i class="fas fa-magnifying-glass" style="color:#4b5563;font-size:13px;"></i>
                                <input class="sp-search-input" id="sp-search-input" value="${spEscapeHtml(uiState.spotifySearchQuery || '')}" placeholder="想听什么歌？输入 歌名 / 歌手...">
                                <button class="sp-search-submit" id="sp-search-go">搜索</button>
                            </div>
                            <div class="sp-quick-chips">
                                ${quickTags.map(t => `<span class="sp-chip" data-sp-quick-tag="${spEscapeHtml(t)}">${spEscapeHtml(t)}</span>`).join('')}
                            </div>
                        </div>
                        <div class="sp-track-list">${listHtml}</div>
                        ${renderMiniPlayerHtml()}
                    </div>
                `;
            } else {
                // 歌单队列页 (library)
                const filterMode = uiState.spotifyLibraryFilter || 'all';
                const indexedList = spotifyState.playlist.map((song, idx) => ({ song, idx }));
                const filtered = filterMode === 'liked'
                    ? indexedList.filter(item => isSpotifySongLiked(item.song))
                    : indexedList;

                const listHtml = filtered.length === 0 ? `
                    <div class="sp-empty-box">
                        <i class="fas ${filterMode === 'liked' ? 'fa-heart' : 'fa-compact-disc'}" style="font-size:26px;color:var(--sp-green);margin-bottom:8px;display:block;opacity:0.65;"></i>
                        ${filterMode === 'liked' ? '还没有收藏过喜欢的歌曲' : '播放列表为空'}<br>点击底部「搜索」添加你想听的歌曲吧
                    </div>
                ` : filtered.map(({ song, idx }) => {
                    const isCur = idx === spotifyState.currentIndex;
                    const liked = isSpotifySongLiked(song);
                    const picUrl = spNormalizeUrl(song.pic || '');
                    const thumbStyle = picUrl ? `background-image:url('${picUrl.replace(/'/g, "\\'")}');` : '';
                    return `
                        <div class="sp-track-row ${isCur ? 'playing' : ''}" data-sp-lib-play="${idx}">
                            <div class="sp-track-thumb" style="${thumbStyle}">
                                ${picUrl ? '' : (isCur && spotifyState.isPlaying
                                    ? '<div class="sp-eq-bars"><span class="sp-eq-bar"></span><span class="sp-eq-bar"></span><span class="sp-eq-bar"></span></div>'
                                    : `<span style="font-size:11px;font-weight:700;">${idx + 1}</span>`)}
                            </div>
                            <div class="sp-track-info">
                                <div class="sp-track-row-title">
                                    ${isCur && spotifyState.isPlaying ? '<div class="sp-eq-bars"><span class="sp-eq-bar"></span><span class="sp-eq-bar"></span><span class="sp-eq-bar"></span></div>' : ''}
                                    <span style="overflow:hidden;text-overflow:ellipsis;">${spEscapeHtml(song.name || '未知歌曲')}</span>
                                </div>
                                <div class="sp-track-row-sub">
                                    <span style="overflow:hidden;text-overflow:ellipsis;">${spEscapeHtml(song.artist || '未知歌手')}</span>
                                    ${song.source ? `<span class="sp-src-tag">${spEscapeHtml(song.source)}</span>` : ''}
                                </div>
                            </div>
                            <div class="sp-track-actions">
                                <button class="sp-row-action-btn ${liked ? 'liked' : ''}" data-sp-lib-like="${idx}" title="${liked ? '取消收藏' : '收藏'}"><i class="${liked ? 'fas' : 'far'} fa-heart"></i></button>
                                ${!isCur ? `<button class="sp-row-action-btn" data-sp-lib-next="${idx}" title="下一首播放"><i class="fas fa-level-down-alt"></i></button>` : ''}
                                <button class="sp-row-action-btn danger" data-sp-lib-del="${idx}" title="从歌单移除"><i class="fas fa-xmark"></i></button>
                            </div>
                        </div>
                    `;
                }).join('');

                bodyHtml = `
                    <div class="sp-page-body">
                        <div class="sp-lib-toolbar">
                            <div class="sp-lib-pills">
                                <button class="sp-lib-pill ${filterMode === 'all' ? 'active' : ''}" data-sp-lib-filter="all">全部 (${spotifyState.playlist.length})</button>
                                <button class="sp-lib-pill ${filterMode === 'liked' ? 'active' : ''}" data-sp-lib-filter="liked">我喜欢</button>
                            </div>
                            <div style="display:flex;align-items:center;gap:6px;">
                                ${spotifyState.playlist.length > 0 ? `<button class="sp-header-icon-btn" id="sp-lib-shuffle-play" title="随机播放歌单" style="background:var(--sp-green);color:#06140b;"><i class="fas fa-shuffle"></i></button>` : ''}
                                ${spotifyState.playlist.length > 0 ? `<button class="sp-header-icon-btn" id="sp-lib-clear-all" title="清空播放列表"><i class="fas fa-trash-can"></i></button>` : ''}
                            </div>
                        </div>
                        <div class="sp-track-list">${listHtml}</div>
                        ${renderMiniPlayerHtml()}
                    </div>
                `;
            }

            viewport.innerHTML = `
                <div class="sp-container">
                    <div class="sp-header">
                        <div class="sp-header-left">
                            <button class="sp-header-icon-btn" id="sp-back-home" title="返回桌面"><i class="fas fa-chevron-left"></i></button>
                            <div class="sp-header-title-wrap">
                                <span class="sp-header-kicker">${curTab === 'player' ? 'NOW PLAYING' : (curTab === 'search' ? 'DISCOVER MUSIC' : 'YOUR LIBRARY')}</span>
                                <div class="sp-header-title">
                                    <i class="fab fa-spotify sp-header-brand-dot"></i>
                                    <span>Spotify</span>
                                </div>
                            </div>
                        </div>
                        <div style="display:flex;align-items:center;gap:8px;">
                            ${spotifyState.isPlaying ? '<div class="sp-eq-bars" title="正在播放"><span class="sp-eq-bar"></span><span class="sp-eq-bar"></span><span class="sp-eq-bar"></span></div>' : ''}
                        </div>
                    </div>

                    ${bodyHtml}

                    <div class="sp-tabbar">
                        <button class="sp-tab-btn ${curTab === 'player' ? 'active' : ''}" data-sp-tab="player">
                            <i class="fas fa-compact-disc"></i>
                            <span>正在播放</span>
                        </button>
                        <button class="sp-tab-btn ${curTab === 'search' ? 'active' : ''}" data-sp-tab="search">
                            <i class="fas fa-magnifying-glass"></i>
                            <span>搜索</span>
                        </button>
                        <button class="sp-tab-btn ${curTab === 'library' ? 'active' : ''}" data-sp-tab="library">
                            <i class="fas fa-list-ul"></i>
                            <span>歌单</span>
                        </button>
                    </div>
                </div>
            `;

            // 通用事件绑定
            viewport.querySelector('#sp-back-home')?.addEventListener('click', () => {
                uiState.currentApp = 'home';
                renderCurrentApp();
            });

            viewport.querySelectorAll('[data-sp-tab]').forEach(btn => {
                btn.addEventListener('click', () => {
                    uiState.spotifyTab = btn.getAttribute('data-sp-tab') || 'player';
                    renderCurrentApp();
                });
            });

            // Mini Player 交互
            viewport.querySelector('#sp-mini-bar')?.addEventListener('click', (e) => {
                if (e.target.closest('#sp-mini-play-btn')) return;
                uiState.spotifyTab = 'player';
                renderCurrentApp();
            });
            viewport.querySelector('#sp-mini-play-btn')?.addEventListener('click', (e) => {
                e.stopPropagation();
                SpotifyMethods.togglePlay();
            });

            // 正在播放页专属绑定
            if (curTab === 'player') {
                requestAnimationFrame(updateSpotifyMarquee);

                const coverImgEl = viewport.querySelector('#sp-cover-img');
                const coverPhEl = viewport.querySelector('#sp-cover-placeholder');
                if (coverImgEl) {
                    coverImgEl.addEventListener('error', () => {
                        coverImgEl.classList.remove('loaded');
                        coverPhEl?.classList.remove('hidden');
                    });
                }

                viewport.querySelector('#sp-play-btn')?.addEventListener('click', () => SpotifyMethods.togglePlay());
                viewport.querySelector('#sp-prev-btn')?.addEventListener('click', () => SpotifyMethods.prev());
                viewport.querySelector('#sp-next-btn')?.addEventListener('click', () => SpotifyMethods.next());
                viewport.querySelector('#sp-mode-btn')?.addEventListener('click', () => SpotifyMethods.toggleMode());
                viewport.querySelector('#sp-like-current')?.addEventListener('click', () => {
                    if (!curSong) return notifyIsland('当前暂无播放歌曲');
                    toggleSpotifySongLike(curSong);
                    renderCurrentApp();
                });
                viewport.querySelector('#sp-vol-toggle-btn')?.addEventListener('click', () => {
                    uiState.spotifyVolumeOpen = !uiState.spotifyVolumeOpen;
                    renderCurrentApp();
                });
                viewport.querySelector('#sp-mute-btn')?.addEventListener('click', () => SpotifyMethods.toggleMute());
                viewport.querySelector('#sp-toggle-lyrics')?.addEventListener('click', () => {
                    uiState.spotifyLyricsExpanded = !uiState.spotifyLyricsExpanded;
                    renderCurrentApp();
                    if (uiState.spotifyLyricsExpanded) requestAnimationFrame(syncSpotifyLyricDOM);
                });
                viewport.querySelectorAll('[data-sp-seek-time]').forEach(row => {
                    row.addEventListener('click', () => {
                        const t = parseFloat(row.getAttribute('data-sp-seek-time'));
                        if (!isNaN(t) && spotifyState.audio.src) {
                            spotifyState.audio.currentTime = t;
                            if (!spotifyState.isPlaying) spotifyState.audio.play().catch(() => {});
                        }
                    });
                });

                // 进度条点击与拖拽定位
                const pBar = viewport.querySelector('#sp-progress-bar');
                const pFill = viewport.querySelector('#sp-progress-fill');
                const pCurEl = viewport.querySelector('#sp-time-cur');
                if (pBar && pFill) {
                    let targetPct = 0;
                    const calcPct = (e) => {
                        const rect = pBar.getBoundingClientRect();
                        const cx = e.touches ? e.touches[0].clientX : e.clientX;
                        return Math.max(0, Math.min(1, (cx - rect.left) / Math.max(1, rect.width)));
                    };
                    const onPDown = (e) => {
                        if (!spotifyState.audio.src || !spotifyState.audio.duration) return;
                        spProgressDragging = true;
                        pBar.classList.add('dragging');
                        targetPct = calcPct(e);
                        pFill.style.width = (targetPct * 100) + '%';
                        if (pCurEl) pCurEl.textContent = spFormatTime(targetPct * spotifyState.audio.duration);
                        hostDoc.addEventListener('mousemove', onPMove, { passive: false });
                        hostDoc.addEventListener('touchmove', onPMove, { passive: false });
                        hostDoc.addEventListener('mouseup', onPUp);
                        hostDoc.addEventListener('touchend', onPUp);
                        if (e.cancelable) e.preventDefault();
                    };
                    const onPMove = (e) => {
                        if (!spProgressDragging) return;
                        if (e.cancelable) e.preventDefault();
                        targetPct = calcPct(e);
                        pFill.style.width = (targetPct * 100) + '%';
                        if (pCurEl && spotifyState.audio.duration) {
                            pCurEl.textContent = spFormatTime(targetPct * spotifyState.audio.duration);
                        }
                    };
                    const onPUp = () => {
                        if (!spProgressDragging) return;
                        spProgressDragging = false;
                        pBar.classList.remove('dragging');
                        hostDoc.removeEventListener('mousemove', onPMove);
                        hostDoc.removeEventListener('touchmove', onPMove);
                        hostDoc.removeEventListener('mouseup', onPUp);
                        hostDoc.removeEventListener('touchend', onPUp);
                        if (spotifyState.audio.duration) {
                            spotifyState.audio.currentTime = targetPct * spotifyState.audio.duration;
                        }
                    };
                    pBar.addEventListener('mousedown', onPDown);
                    pBar.addEventListener('touchstart', onPDown, { passive: false });
                }

                // 音量滑条拖拽
                const vSlider = viewport.querySelector('#sp-vol-slider');
                if (vSlider) {
                    const calcVol = (e) => {
                        const rect = vSlider.getBoundingClientRect();
                        const cx = e.touches ? e.touches[0].clientX : e.clientX;
                        return Math.max(0, Math.min(1, (cx - rect.left) / Math.max(1, rect.width)));
                    };
                    const onVDown = (e) => {
                        spVolumeDragging = true;
                        SpotifyMethods.setVolume(calcVol(e));
                        hostDoc.addEventListener('mousemove', onVMove, { passive: false });
                        hostDoc.addEventListener('touchmove', onVMove, { passive: false });
                        hostDoc.addEventListener('mouseup', onVUp);
                        hostDoc.addEventListener('touchend', onVUp);
                        if (e.cancelable) e.preventDefault();
                    };
                    const onVMove = (e) => {
                        if (!spVolumeDragging) return;
                        if (e.cancelable) e.preventDefault();
                        SpotifyMethods.setVolume(calcVol(e));
                    };
                    const onVUp = () => {
                        spVolumeDragging = false;
                        hostDoc.removeEventListener('mousemove', onVMove);
                        hostDoc.removeEventListener('touchmove', onVMove);
                        hostDoc.removeEventListener('mouseup', onVUp);
                        hostDoc.removeEventListener('touchend', onVUp);
                    };
                    vSlider.addEventListener('mousedown', onVDown);
                    vSlider.addEventListener('touchstart', onVDown, { passive: false });
                }
            }

            // 搜索页专属绑定
            if (curTab === 'search') {
                const searchInp = viewport.querySelector('#sp-search-input');
                const executeSearch = async (rawKw) => {
                    const kw = String(rawKw !== undefined ? rawKw : (searchInp ? searchInp.value : '')).trim();
                    if (!kw) return notifyIsland('请输入歌名或歌手关键词');
                    uiState.spotifySearchQuery = kw;
                    uiState.spotifySearchLoading = true;
                    uiState.spotifySearchError = '';
                    renderCurrentApp();
                    try {
                        const list = await GDMusicAPI.searchWithFallback(kw, 15);
                        uiState.spotifySearchResults = list;
                        if (list.length === 0) uiState.spotifySearchError = '未找到相关歌曲，试试更换关键词';
                    } catch (e) {
                        uiState.spotifySearchResults = [];
                        uiState.spotifySearchError = '搜索失败，请检查网络连接或稍后重试';
                    } finally {
                        uiState.spotifySearchLoading = false;
                        if (uiState.isPhoneOpen && uiState.currentApp === 'spotify') renderCurrentApp();
                    }
                };

                viewport.querySelector('#sp-search-go')?.addEventListener('click', () => executeSearch());
                searchInp?.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') executeSearch();
                });
                viewport.querySelectorAll('[data-sp-quick-tag]').forEach(chip => {
                    chip.addEventListener('click', () => executeSearch(chip.getAttribute('data-sp-quick-tag')));
                });

                const buildSongFromTrack = (track) => ({
                    name: track.name || uiState.spotifySearchQuery,
                    artist: track.artist || '未知歌手',
                    keyword: `${track.name} - ${track.artist}`,
                    id: track.id,
                    pic_id: track.pic_id || '',
                    lyric_id: track.lyric_id || track.id,
                    source: track.source || 'netease',
                    url: null,
                    pic: '',
                    lyric: ''
                });

                viewport.querySelectorAll('[data-sp-search-play]').forEach(row => {
                    row.addEventListener('click', (e) => {
                        if (e.target.closest('button')) return;
                        const idx = parseInt(row.getAttribute('data-sp-search-play'), 10);
                        const track = uiState.spotifySearchResults[idx];
                        if (!track) return;
                        const songObj = buildSongFromTrack(track);
                        const existIdx = spotifyState.playlist.findIndex(s => SpotifyMethods.isSameSong(s, songObj));
                        uiState.spotifyTab = 'player';
                        if (existIdx >= 0) {
                            if (!spotifyState.playlist[existIdx].pic_id && songObj.pic_id) {
                                spotifyState.playlist[existIdx].pic_id = songObj.pic_id;
                            }
                            SpotifyMethods.play(existIdx);
                        } else {
                            SpotifyMethods.addSong(songObj, true);
                        }
                        renderCurrentApp();
                    });
                });

                viewport.querySelectorAll('[data-sp-search-add]').forEach(btn => {
                    btn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const idx = parseInt(btn.getAttribute('data-sp-search-add'), 10);
                        const track = uiState.spotifySearchResults[idx];
                        if (!track) return;
                        const songObj = buildSongFromTrack(track);
                        if (spotifyState.playlist.some(s => SpotifyMethods.isSameSong(s, songObj))) {
                            notifyIsland(`「${songObj.name}」已在歌单中`);
                        } else {
                            SpotifyMethods.addSong(songObj, false);
                            notifyIsland(`➕ 已将「${songObj.name}」加入歌单`);
                        }
                    });
                });

                viewport.querySelectorAll('[data-sp-search-next]').forEach(btn => {
                    btn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const idx = parseInt(btn.getAttribute('data-sp-search-next'), 10);
                        const track = uiState.spotifySearchResults[idx];
                        if (!track) return;
                        const songObj = buildSongFromTrack(track);
                        SpotifyMethods.playNext(songObj);
                        notifyIsland(`⏭️「${songObj.name}」将在下一首播放`);
                    });
                });
            }

            // 歌单队列页专属绑定
            if (curTab === 'library') {
                viewport.querySelectorAll('[data-sp-lib-filter]').forEach(btn => {
                    btn.addEventListener('click', () => {
                        uiState.spotifyLibraryFilter = btn.getAttribute('data-sp-lib-filter') || 'all';
                        renderCurrentApp();
                    });
                });

                viewport.querySelector('#sp-lib-shuffle-play')?.addEventListener('click', () => {
                    if (spotifyState.playlist.length === 0) return;
                    spotifyState.mode = 2;
                    try { localStorage.setItem(SP_CONFIG.STORAGE_MODE, '2'); } catch (e) {}
                    const randIdx = Math.floor(Math.random() * spotifyState.playlist.length);
                    uiState.spotifyTab = 'player';
                    SpotifyMethods.play(randIdx);
                    renderCurrentApp();
                });

                viewport.querySelector('#sp-lib-clear-all')?.addEventListener('click', () => {
                    uiState.confirmModalConfig = {
                        title: '清空 Spotify 歌单',
                        desc: '确定要清空当前播放列表中的全部歌曲吗？',
                        confirmText: '确认清空',
                        isDanger: true,
                        onConfirm: () => {
                            SpotifyMethods.clearAll();
                            notifyIsland('已清空 Spotify 播放列表');
                        }
                    };
                    renderCurrentApp();
                });

                viewport.querySelectorAll('[data-sp-lib-play]').forEach(row => {
                    row.addEventListener('click', (e) => {
                        if (e.target.closest('button')) return;
                        const idx = parseInt(row.getAttribute('data-sp-lib-play'), 10);
                        uiState.spotifyTab = 'player';
                        SpotifyMethods.play(idx);
                        renderCurrentApp();
                    });
                });

                viewport.querySelectorAll('[data-sp-lib-like]').forEach(btn => {
                    btn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const idx = parseInt(btn.getAttribute('data-sp-lib-like'), 10);
                        const song = spotifyState.playlist[idx];
                        if (song) {
                            toggleSpotifySongLike(song);
                            renderCurrentApp();
                        }
                    });
                });

                viewport.querySelectorAll('[data-sp-lib-next]').forEach(btn => {
                    btn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const idx = parseInt(btn.getAttribute('data-sp-lib-next'), 10);
                        const song = spotifyState.playlist[idx];
                        if (song) {
                            SpotifyMethods.playNext(song, idx);
                            notifyIsland(`⏭️「${song.name}」将在下一首播放`);
                        }
                    });
                });

                viewport.querySelectorAll('[data-sp-lib-del]').forEach(btn => {
                    btn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const idx = parseInt(btn.getAttribute('data-sp-lib-del'), 10);
                        SpotifyMethods.removeSong(idx);
                    });
                });
            }
        };

        return {
            id: APP_ID,
            render: renderSpotifyApp,
            handleBgmFromText: handleSpotifyBgmFromText,
            isPlaying: () => Boolean(spotifyState && spotifyState.isPlaying),
            getState: () => spotifyState,
            methods: SpotifyMethods,
            cleanup: () => {
                hostWin.removeEventListener('st-sp-update', onSpotifyStateChanged);
                hostWin.removeEventListener('st-sp-progress', syncSpotifyProgressDOM);
                hostWin.removeEventListener('st-sp-lyric', syncSpotifyLyricDOM);
                hostWin.removeEventListener('st-sp-volume', syncSpotifyVolumeDOM);
                if (spotifyState && spotifyState.audio) {
                    try { spotifyState.audio.pause(); } catch (e) {}
                }
            }
        };
    };

    const moduleDef = {
        id: APP_ID,
        name: 'Spotify',
        styleText: STYLE_TEXT,
        init: createSpotifyApp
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