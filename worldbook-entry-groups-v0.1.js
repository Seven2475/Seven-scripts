// 1. 全局标识配置
const STYLE_ID = 'st-wi-folder-style';
const TOOLBAR_ID = 'st-wi-folder-toolbar';
const HEADER_CLASS = 'st-wi-group-header';
const HIDDEN_CLASS = 'st-wi-entry-folded';
const CONFIG_ENTRY_NAME = '__WI_FOLDER_CONFIG__';
const CONFIG_HIDDEN_CLASS = 'st-wi-config-entry-hidden';
const BATCH_BAR_ID = 'st-wi-folder-batchbar';
const CHECKBOX_CLASS = 'st-wi-entry-checkbox';
const EXT_SETTING_KEY = 'wi_folder_configs';
const LOCAL_STORAGE_PREFIX = 'st_wi_folder_cfg_';

(function initWorldInfoFolder() {
    // 环境检测
    let targetWindow = window;
    let targetDoc = document;
    try {
        if (window.parent && window.parent.document) {
            targetWindow = window.parent;
            targetDoc = window.parent.document;
        }
    } catch (e) {
        console.warn('[世界书折叠器] 无法访问父窗口，降级在当前文档运行。');
    }

    // 状态存储：记录各分类的折叠状态 { "分类名": true(折叠) / false(展开) }
    let collapsedState = {};
    let disabledGroups = {};
    let groupDisabledSnapshots = {};
    let isTogglingGroup = false;
    let isBatchSwitchingEntries = false;
    let wbConfigCache = new Map();
    let activeBlockedEntries = [];
    let registeredEventHandlers = [];
    let groupOrder = [];
    let customGroups = [];
    let customGroupMap = {};
    let isToolbarExpanded = false;
    let isBatchMode = false;
    let isRangeSelectMode = false;
    let rangeAnchorKey = null;
    let selectedEntryKeys = new Set();
    let loadedWorldBookName = '';
    let legacyConfigEntryUid = null;
    let isSavingConfig = false;
    let autoSaveTimer = null;
    let suppressRefreshUntil = 0;
    let fastRestoreUntil = 0;
    let savedScrollState = null;
    let hasUnsavedChanges = false;
    let currentSearchQuery = '';
    let isUpdating = false;
    let debounceTimer = null;
    let badgeRefreshTimer = null;
    let listObserver = null;
    let docClickHandler = null;
    let docChangeHandler = null;

    // STscript 专用转义函数
    const escapeForST = (str) => {
        if (typeof str !== 'string') return str;
        return str.replace(/(\\+)?([|{}])/g, (match, slashes, char) => {
            const s = slashes || '';
            return s + s + '\\' + char;
        });
    };

    const escapeJsonForST = (str) => {
        if (typeof str !== 'string') return str;
        return str.replace(/(\\+)?\|/g, (match, slashes) => {
            const s = slashes || '';
            return s + s + '\\|';
        });
    };

    // 清理可能存在的旧实例元素
    function cleanupOldElements() {
        const oldStyle = targetDoc.getElementById(STYLE_ID);
        if (oldStyle) oldStyle.remove();
        const oldToolbar = targetDoc.getElementById(TOOLBAR_ID);
        if (oldToolbar) oldToolbar.remove();
        const oldBatchBar = targetDoc.getElementById(BATCH_BAR_ID);
        if (oldBatchBar) oldBatchBar.remove();
        targetDoc.querySelectorAll('.' + HEADER_CLASS).forEach(el => el.remove());
        targetDoc.querySelectorAll('.' + CHECKBOX_CLASS).forEach(el => el.remove());
        targetDoc.querySelectorAll('.' + HIDDEN_CLASS).forEach(el => el.classList.remove(HIDDEN_CLASS));
        targetDoc.querySelectorAll('.' + CONFIG_HIDDEN_CLASS).forEach(el => el.classList.remove(CONFIG_HIDDEN_CLASS));
        targetDoc.querySelectorAll('.st-wi-entry-group-muted, .st-wi-entry-grouped, .st-wi-entry-group-last, .st-wi-reloading').forEach(el => {
            el.classList.remove('st-wi-entry-group-muted', 'st-wi-entry-grouped', 'st-wi-entry-group-last', 'st-wi-reloading');
        });
    }
    cleanupOldElements();

    // 2. 注入深度适配酒馆原生及第三方美化的 CSS 样式
    const styleEl = targetDoc.createElement('style');
    styleEl.id = STYLE_ID;
    styleEl.textContent = `
        /* 快捷工具栏（支持折叠，自动继承酒馆主题配色与毛玻璃） */
        #${TOOLBAR_ID} {
            --wi-bg: var(--SmartThemeBlurTintColor, rgba(24, 24, 28, 0.65));
            --wi-text: var(--SmartThemeBodyColor, inherit);
            --wi-muted: var(--SmartThemeEmColor, var(--SmartThemeBodyColor, inherit));
            --wi-accent: var(--SmartThemeQuoteColor, var(--SmartThemeBorderColor, currentColor));
            --wi-border: var(--SmartThemeBorderColor, color-mix(in srgb, var(--wi-text) 18%, transparent));
            display: flex;
            flex-direction: column;
            margin-bottom: 10px;
            background: var(--wi-bg);
            backdrop-filter: blur(var(--SmartThemeBlurStrength, 6px));
            -webkit-backdrop-filter: blur(var(--SmartThemeBlurStrength, 6px));
            border: 1px solid var(--wi-border);
            border-radius: 8px;
            font-family: inherit;
            font-size: 13px;
            color: var(--wi-text);
            box-shadow: 0 2px 8px color-mix(in srgb, var(--SmartThemeShadowColor, #000) 20%, transparent);
            overflow: hidden;
        }
        #${TOOLBAR_ID} .wi-toolbar-toggle {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 7px 12px;
            cursor: pointer;
            user-select: none;
            background: color-mix(in srgb, var(--wi-accent) 6%, transparent);
            transition: background 0.2s ease;
        }
        #${TOOLBAR_ID} .wi-toolbar-toggle:hover {
            background: color-mix(in srgb, var(--wi-accent) 14%, transparent);
        }
        #${TOOLBAR_ID} .wi-toolbar-toggle-left {
            display: flex;
            align-items: center;
            gap: 8px;
            font-size: 12.5px;
            font-weight: 600;
            color: var(--wi-text);
        }
        #${TOOLBAR_ID} .wi-toolbar-toggle-right {
            display: flex;
            align-items: center;
            gap: 8px;
        }
        #${TOOLBAR_ID} .wi-quick-save-btn,
        #${TOOLBAR_ID} .wi-clean-legacy-btn {
            display: none;
            align-items: center;
            gap: 4px;
            padding: 2px 9px;
            border-radius: 5px;
            border: 1px solid var(--wi-accent);
            background: color-mix(in srgb, var(--wi-accent) 20%, transparent);
            color: var(--wi-text);
            font-size: 11.5px;
            font-weight: 600;
            cursor: pointer;
            transition: background 0.2s ease, opacity 0.2s ease;
        }
        #${TOOLBAR_ID} .wi-clean-legacy-btn {
            border-color: color-mix(in srgb, #e09f3e 75%, var(--wi-border));
            background: color-mix(in srgb, #e09f3e 22%, transparent);
        }
        #${TOOLBAR_ID} .wi-clean-legacy-btn:hover {
            background: color-mix(in srgb, #e09f3e 36%, transparent);
        }
        #${TOOLBAR_ID} .wi-quick-save-btn.visible,
        #${TOOLBAR_ID} .wi-clean-legacy-btn.visible {
            display: inline-flex;
        }
        #${TOOLBAR_ID} .wi-quick-save-btn:hover {
            background: color-mix(in srgb, var(--wi-accent) 34%, transparent);
        }
        #${TOOLBAR_ID} .wi-toolbar-arrow {
            transition: transform 0.2s ease;
            font-size: 11px;
            color: var(--wi-muted);
            opacity: 0.85;
        }
        #${TOOLBAR_ID}:not(.expanded) .wi-toolbar-arrow {
            transform: rotate(-90deg);
        }
        #${TOOLBAR_ID} .wi-toolbar-body {
            display: none;
            flex-wrap: wrap;
            align-items: center;
            gap: 6px;
            padding: 8px 10px;
            border-top: 1px solid var(--wi-border);
        }
        #${TOOLBAR_ID}.expanded .wi-toolbar-body {
            display: flex;
        }
        #${TOOLBAR_ID} .wi-folder-search {
            flex: 1;
            min-width: 140px;
            height: 29px;
            padding: 0 10px;
            border-radius: 6px;
            border: 1px solid var(--wi-border);
            background: color-mix(in srgb, var(--wi-bg) 75%, transparent);
            color: var(--wi-text);
            font-family: inherit;
            outline: none;
            font-size: 12px;
            transition: border-color 0.2s ease, box-shadow 0.2s ease;
        }
        #${TOOLBAR_ID} .wi-folder-search::placeholder {
            color: var(--wi-muted);
            opacity: 0.65;
        }
        #${TOOLBAR_ID} .wi-folder-search:focus {
            border-color: var(--wi-accent);
            box-shadow: 0 0 0 2px color-mix(in srgb, var(--wi-accent) 20%, transparent);
        }
        #${TOOLBAR_ID} .wi-folder-btn {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            height: 29px;
            padding: 0 10px;
            border-radius: 6px;
            border: 1px solid var(--wi-border);
            background: color-mix(in srgb, var(--wi-text) 6%, transparent);
            color: var(--wi-text);
            font-family: inherit;
            cursor: pointer;
            user-select: none;
            transition: background 0.2s ease, border-color 0.2s ease, transform 0.15s ease;
            font-size: 12px;
            white-space: nowrap;
        }
        #${TOOLBAR_ID} .wi-folder-btn:hover {
            background: color-mix(in srgb, var(--wi-accent) 16%, transparent);
            border-color: var(--wi-accent);
        }
        #${TOOLBAR_ID} .wi-folder-btn:active {
            transform: scale(0.97);
        }
        #${TOOLBAR_ID} .wi-folder-btn.active {
            border-color: var(--wi-accent);
            background: color-mix(in srgb, var(--wi-accent) 24%, transparent);
            font-weight: 600;
        }

        /* 分类折叠标题栏 */
        .${HEADER_CLASS} {
            --wi-bg: var(--SmartThemeBlurTintColor, rgba(24, 24, 28, 0.55));
            --wi-text: var(--SmartThemeBodyColor, inherit);
            --wi-muted: var(--SmartThemeEmColor, var(--SmartThemeBodyColor, inherit));
            --wi-accent: var(--SmartThemeQuoteColor, var(--SmartThemeBorderColor, currentColor));
            --wi-border: var(--SmartThemeBorderColor, color-mix(in srgb, var(--wi-text) 16%, transparent));
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 8px 14px;
            margin: 6px 0 2px 0;
            background: color-mix(in srgb, var(--wi-bg) 85%, color-mix(in srgb, var(--wi-accent) 10%, transparent));
            backdrop-filter: blur(var(--SmartThemeBlurStrength, 4px));
            -webkit-backdrop-filter: blur(var(--SmartThemeBlurStrength, 4px));
            border: 1px solid var(--wi-border);
            border-left: 3.5px solid var(--wi-accent);
            border-radius: 7px;
            cursor: pointer;
            user-select: none;
            color: var(--wi-text);
            font-family: inherit;
            font-weight: 600;
            font-size: 13.5px;
            transition: background 0.2s ease, border-color 0.2s ease, opacity 0.2s ease;
        }
        .${HEADER_CLASS}:hover {
            background: color-mix(in srgb, var(--wi-bg) 75%, color-mix(in srgb, var(--wi-accent) 18%, transparent));
            border-color: color-mix(in srgb, var(--wi-accent) 55%, var(--wi-border));
        }
        .${HEADER_CLASS}.is-collapsed {
            border-left-color: var(--wi-muted);
            opacity: 0.84;
            margin-bottom: 3px;
        }
        .${HEADER_CLASS} .group-left {
            display: flex;
            align-items: center;
            gap: 9px;
            min-width: 0;
        }
        .${HEADER_CLASS} .group-title {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .${HEADER_CLASS} .group-arrow {
            transition: transform 0.22s ease;
            font-size: 11.5px;
            width: 14px;
            text-align: center;
            color: var(--wi-muted);
        }
        .${HEADER_CLASS}.is-collapsed .group-arrow {
            transform: rotate(-90deg);
        }
        .${HEADER_CLASS} .group-icon {
            color: var(--wi-accent);
        }
        .${HEADER_CLASS}.is-collapsed .group-icon {
            color: var(--wi-muted);
        }
        .${HEADER_CLASS} .group-right {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-shrink: 0;
        }
        .${HEADER_CLASS} .group-badge {
            font-size: 11px;
            font-weight: 600;
            font-variant-numeric: tabular-nums;
            letter-spacing: 0.3px;
            padding: 2px 8px;
            border-radius: 999px;
            background: color-mix(in srgb, var(--wi-text) 8%, transparent);
            color: var(--wi-muted);
            border: 1px solid var(--wi-border);
            transition: background 0.2s ease, border-color 0.2s ease, color 0.2s ease;
        }
        .${HEADER_CLASS} .group-badge.badge-all-on {
            background: color-mix(in srgb, #3fb97c 18%, transparent);
            border-color: color-mix(in srgb, #3fb97c 52%, var(--wi-border));
            color: color-mix(in srgb, #3fb97c 78%, var(--wi-text));
        }
        .${HEADER_CLASS} .group-badge.badge-partial {
            background: color-mix(in srgb, var(--wi-accent) 18%, transparent);
            border-color: color-mix(in srgb, var(--wi-accent) 52%, var(--wi-border));
            color: var(--wi-text);
        }
        .${HEADER_CLASS} .group-badge.badge-all-off {
            background: color-mix(in srgb, var(--wi-text) 6%, transparent);
            border-color: var(--wi-border);
            color: var(--wi-muted);
            opacity: 0.78;
        }
        .${HEADER_CLASS}.is-group-disabled .group-badge {
            opacity: 0.68;
        }

        /* 批量归组与新建分组操作栏 */
        #${BATCH_BAR_ID} {
            --wi-bg: var(--SmartThemeBlurTintColor, rgba(24, 24, 28, 0.55));
            --wi-text: var(--SmartThemeBodyColor, inherit);
            --wi-muted: var(--SmartThemeEmColor, var(--SmartThemeBodyColor, inherit));
            --wi-accent: var(--SmartThemeQuoteColor, var(--SmartThemeBorderColor, currentColor));
            --wi-border: var(--SmartThemeBorderColor, color-mix(in srgb, var(--wi-text) 18%, transparent));
            display: none;
            flex-wrap: wrap;
            align-items: center;
            gap: 6px;
            padding: 8px 10px;
            margin-bottom: 10px;
            background: color-mix(in srgb, var(--wi-bg) 82%, color-mix(in srgb, var(--wi-accent) 8%, transparent));
            backdrop-filter: blur(var(--SmartThemeBlurStrength, 5px));
            -webkit-backdrop-filter: blur(var(--SmartThemeBlurStrength, 5px));
            border: 1px dashed color-mix(in srgb, var(--wi-accent) 55%, var(--wi-border));
            border-radius: 8px;
            font-family: inherit;
            font-size: 12px;
            color: var(--wi-text);
        }
        #${BATCH_BAR_ID}.show {
            display: flex;
        }
        #${BATCH_BAR_ID} .wi-batch-input,
        #${BATCH_BAR_ID} .wi-batch-select {
            height: 29px;
            padding: 0 8px;
            border-radius: 6px;
            border: 1px solid var(--wi-border);
            background: color-mix(in srgb, var(--wi-bg) 80%, transparent);
            color: var(--wi-text);
            font-family: inherit;
            font-size: 12px;
            outline: none;
        }
        #${BATCH_BAR_ID} .wi-batch-input:focus,
        #${BATCH_BAR_ID} .wi-batch-select:focus {
            border-color: var(--wi-accent);
        }
        #${BATCH_BAR_ID} .wi-batch-btn {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            height: 29px;
            padding: 0 10px;
            border-radius: 6px;
            border: 1px solid var(--wi-border);
            background: color-mix(in srgb, var(--wi-text) 6%, transparent);
            color: var(--wi-text);
            font-family: inherit;
            cursor: pointer;
            user-select: none;
            font-size: 12px;
            white-space: nowrap;
            transition: background 0.2s ease, border-color 0.2s ease;
        }
        #${BATCH_BAR_ID} .wi-batch-btn:hover {
            background: color-mix(in srgb, var(--wi-accent) 16%, transparent);
            border-color: var(--wi-accent);
        }
        #${BATCH_BAR_ID} .wi-batch-btn.primary {
            border-color: color-mix(in srgb, var(--wi-accent) 65%, var(--wi-border));
            background: color-mix(in srgb, var(--wi-accent) 18%, transparent);
        }
        #${BATCH_BAR_ID} .wi-batch-btn.primary:hover {
            background: color-mix(in srgb, var(--wi-accent) 28%, transparent);
        }
        #${BATCH_BAR_ID} .wi-batch-btn.danger {
            border-color: color-mix(in srgb, #e05252 55%, var(--wi-border));
            background: color-mix(in srgb, #e05252 14%, transparent);
        }
        #${BATCH_BAR_ID} .wi-batch-btn.danger:hover {
            background: color-mix(in srgb, #e05252 24%, transparent);
        }
        #${BATCH_BAR_ID} .wi-batch-btn.active {
            border-color: var(--wi-accent);
            background: color-mix(in srgb, var(--wi-accent) 26%, transparent);
            font-weight: 600;
        }
        #${BATCH_BAR_ID} .wi-batch-divider {
            width: 1px;
            height: 18px;
            background: var(--wi-border);
            margin: 0 2px;
        }

        /* 分组标题栏右侧总开关与移除按钮 */
        .${HEADER_CLASS} .group-toggle-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 26px;
            height: 24px;
            border-radius: 5px;
            color: var(--wi-accent);
            transition: background 0.2s ease, color 0.2s ease, opacity 0.2s ease;
            font-size: 15px;
            cursor: pointer;
        }
        .${HEADER_CLASS} .group-toggle-btn:hover {
            background: color-mix(in srgb, var(--wi-accent) 18%, transparent);
        }
        .${HEADER_CLASS} .group-entries-switch-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 24px;
            height: 24px;
            border-radius: 5px;
            color: var(--wi-muted);
            transition: background 0.2s ease, color 0.2s ease, opacity 0.2s ease;
            font-size: 12.5px;
            cursor: pointer;
        }
        .${HEADER_CLASS} .group-entries-switch-btn.state-has-enabled {
            color: color-mix(in srgb, #3fb97c 82%, var(--wi-text));
        }
        .${HEADER_CLASS} .group-entries-switch-btn.state-has-enabled:hover {
            background: color-mix(in srgb, #e05252 20%, transparent);
            color: #e05252;
        }
        .${HEADER_CLASS} .group-entries-switch-btn.state-all-disabled {
            color: var(--wi-muted);
            opacity: 0.72;
        }
        .${HEADER_CLASS} .group-entries-switch-btn.state-all-disabled:hover {
            background: color-mix(in srgb, #3fb97c 22%, transparent);
            color: color-mix(in srgb, #3fb97c 85%, var(--wi-text));
            opacity: 1;
        }
        .${HEADER_CLASS} .group-entries-switch-btn.state-empty {
            opacity: 0.32;
            cursor: not-allowed;
        }
        .${HEADER_CLASS} .group-entries-switch-btn.is-busy {
            opacity: 0.85;
            cursor: wait;
        }
        .${HEADER_CLASS}.is-group-disabled {
            border-left-color: var(--wi-muted);
            opacity: 0.72;
        }
        .${HEADER_CLASS}.is-group-disabled .group-title {
            text-decoration: line-through;
            opacity: 0.8;
        }
        .${HEADER_CLASS}.is-group-disabled .group-toggle-btn {
            color: var(--wi-muted);
            opacity: 0.75;
        }
        /* 已归组条目的视觉缩进与树形引导线 */
        .st-wi-entry-grouped {
            position: relative;
            margin-top: 2px !important;
            margin-left: 8px !important;
            padding-left: 4px !important;
            width: calc(100% - 8px) !important;
            box-sizing: border-box;
        }
        .${HEADER_CLASS}:not(.is-collapsed) + .st-wi-entry-grouped {
            margin-top: 1px !important;
        }
        .st-wi-entry-grouped::before {
            content: '';
            position: absolute;
            left: -6px;
            top: -2px;
            bottom: -2px;
            width: 2px;
            border-radius: 2px;
            background: color-mix(in srgb, var(--SmartThemeQuoteColor, var(--SmartThemeBorderColor, currentColor)) 42%, transparent);
            pointer-events: none;
        }
        .${HEADER_CLASS}:not(.is-collapsed) + .st-wi-entry-grouped::before {
            top: 0;
        }
        .st-wi-entry-grouped.st-wi-entry-group-muted::before {
            background: color-mix(in srgb, var(--SmartThemeBorderColor, currentColor) 32%, transparent);
        }
        .st-wi-entry-group-last {
            margin-bottom: 8px !important;
        }
        .st-wi-entry-grouped.st-wi-entry-group-last::before {
            bottom: 2px;
        }

        /* 分组总开关关闭时，组内条目保留原开关状态，并附带不发送给 AI 的柔和视觉提示 */
        .st-wi-entry-group-muted {
            opacity: 0.68;
            border-left: 2.5px dashed var(--SmartThemeBorderColor, currentColor) !important;
            transition: opacity 0.2s ease;
        }
        .${HEADER_CLASS} .group-delete-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 4px;
            min-width: 24px;
            height: 24px;
            padding: 0 4px;
            border-radius: 5px;
            color: var(--wi-muted);
            transition: background 0.2s ease, color 0.2s ease, border-color 0.2s ease, padding 0.2s ease;
            font-size: 12px;
            white-space: nowrap;
            border: 1px solid transparent;
        }
        .${HEADER_CLASS} .group-delete-btn:hover {
            background: color-mix(in srgb, #e05252 22%, transparent);
            color: #e05252;
        }
        .${HEADER_CLASS} .group-delete-btn.confirming {
            padding: 0 8px;
            background: color-mix(in srgb, #e05252 24%, transparent);
            border-color: color-mix(in srgb, #e05252 68%, transparent);
            color: #ff6b6b;
            font-size: 11px;
            font-weight: 600;
        }
        .${HEADER_CLASS} .group-delete-btn.confirming:hover {
            background: color-mix(in srgb, #e05252 36%, transparent);
        }
        .${HEADER_CLASS} .group-rename-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 24px;
            height: 24px;
            border-radius: 5px;
            color: var(--wi-muted);
            transition: background 0.2s ease, color 0.2s ease;
            font-size: 12px;
        }
        .${HEADER_CLASS} .group-rename-btn:hover {
            background: color-mix(in srgb, var(--wi-accent) 18%, transparent);
            color: var(--wi-accent);
        }
        .${HEADER_CLASS} .group-rename-input {
            height: 24px;
            min-width: 90px;
            max-width: 220px;
            padding: 0 7px;
            border-radius: 5px;
            border: 1px solid var(--wi-accent);
            background: color-mix(in srgb, var(--wi-bg) 85%, transparent);
            color: var(--wi-text);
            font-family: inherit;
            font-size: 13px;
            font-weight: 600;
            outline: none;
            box-shadow: 0 0 0 2px color-mix(in srgb, var(--wi-accent) 22%, transparent);
        }
        .${HEADER_CLASS} .group-drag-handle {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 20px;
            height: 22px;
            margin-left: -4px;
            border-radius: 4px;
            color: var(--wi-muted);
            opacity: 0.65;
            cursor: grab;
            touch-action: none;
            transition: opacity 0.2s ease, background 0.2s ease;
        }
        .${HEADER_CLASS} .group-drag-handle:hover {
            opacity: 1;
            background: color-mix(in srgb, var(--wi-text) 10%, transparent);
        }
        .${HEADER_CLASS} .group-drag-handle:active {
            cursor: grabbing;
        }
        .${HEADER_CLASS}.is-dragging {
            opacity: 0.45;
            border-style: dashed;
        }
        .${HEADER_CLASS}.drag-over-before {
            box-shadow: 0 -2px 0 0 var(--wi-accent);
        }
        .${HEADER_CLASS}.drag-over-after {
            box-shadow: 0 2px 0 0 var(--wi-accent);
        }

        /* 批量勾选复选框 */
        .${CHECKBOX_CLASS} {
            --wi-text: var(--SmartThemeBodyColor, inherit);
            --wi-accent: var(--SmartThemeQuoteColor, var(--SmartThemeBorderColor, currentColor));
            --wi-border: var(--SmartThemeBorderColor, color-mix(in srgb, var(--wi-text) 18%, transparent));
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 3px 9px;
            margin: 2px 0 4px 0;
            border-radius: 6px;
            background: color-mix(in srgb, var(--wi-accent) 10%, transparent);
            border: 1px solid color-mix(in srgb, var(--wi-accent) 35%, var(--wi-border));
            font-family: inherit;
            font-size: 12px;
            color: var(--wi-text);
            cursor: pointer;
            user-select: none;
        }
        .${CHECKBOX_CLASS}.is-anchor {
            border-color: var(--wi-accent);
            background: color-mix(in srgb, var(--wi-accent) 24%, transparent);
            font-weight: 600;
        }
        .${CHECKBOX_CLASS} input[type="checkbox"] {
            cursor: pointer;
            margin: 0;
            accent-color: var(--wi-accent);
        }

        /* 被折叠、搜索过滤或作为内部配置隐藏的条目；重载期间暂隐未完成分组打标的新生条目防止闪屏 */
        .${HIDDEN_CLASS},
        .${CONFIG_HIDDEN_CLASS},
        .st-wi-reloading > .world_entry:not([data-wi-category]) {
            display: none !important;
        }
    `;
    targetDoc.head.appendChild(styleEl);

    // 3. 定位世界书条目列表容器与条目节点
    function getEntriesContainer() {
        return targetDoc.getElementById('world_popup_entries_list')
            || targetDoc.getElementById('world_info_entries_list')
            || targetDoc.querySelector('#world_popup .world_entry')?.parentElement
            || targetDoc.querySelector('.world_entry')?.parentElement;
    }

    function getAllRawEntries(container) {
        if (!container) return [];
        return Array.from(container.children).filter(el => {
            if (el.classList.contains(HEADER_CLASS) || el.id === TOOLBAR_ID) return false;
            return el.classList.contains('world_entry') || el.hasAttribute('uid') || el.querySelector('[name="comment"]');
        });
    }

    function getEntryElements(container) {
        // 排除内部配置条目，仅返回普通业务条目
        return getAllRawEntries(container).filter(el => getEntryTitle(el) !== CONFIG_ENTRY_NAME);
    }

    function getCurrentWorldBookName() {
        const select = targetDoc.getElementById('world_editor_select');
        if (select && select.selectedOptions && select.selectedOptions.length > 0) {
            const name = select.selectedOptions[0].textContent.trim();
            if (name && name !== '--- Pick to edit ---' && name !== '--- 选择以编辑 ---') {
                return name;
            }
        }
        return '';
    }

    function findConfigEntry(container) {
        const allEntries = getAllRawEntries(container);
        return allEntries.find(el => getEntryTitle(el) === CONFIG_ENTRY_NAME) || null;
    }

    function getEntryContentTextarea(entryEl) {
        return entryEl.querySelector('textarea[name="content"], textarea.world_entry_form_control[name="content"]');
    }

    function parseConfigPayload(rawText) {
        if (!rawText || typeof rawText !== 'string') return null;
        try {
            const parsed = JSON.parse(rawText.trim());
            if (parsed && typeof parsed === 'object') {
                return parsed;
            }
        } catch (err) {
            console.warn('[世界书折叠器] 解析配置条目失败，已使用默认分组状态：', err);
        }
        return null;
    }

    function syncCurrentWorldBookToCache() {
        if (!loadedWorldBookName) return;
        wbConfigCache.set(loadedWorldBookName, {
            disabledGroups: { ...disabledGroups },
            customGroupMap: { ...customGroupMap }
        });
    }

    function applyParsedConfig(rawOrObj) {
        const parsed = typeof rawOrObj === 'string' ? parseConfigPayload(rawOrObj) : rawOrObj;
        if (!parsed || typeof parsed !== 'object') return false;
        if (parsed.collapsed && typeof parsed.collapsed === 'object') {
            collapsedState = { ...parsed.collapsed };
        }
        if (parsed.disabledGroups && typeof parsed.disabledGroups === 'object') {
            disabledGroups = { ...parsed.disabledGroups };
        }
        if (parsed.groupDisabledSnapshots && typeof parsed.groupDisabledSnapshots === 'object') {
            groupDisabledSnapshots = { ...parsed.groupDisabledSnapshots };
        }
        if (Array.isArray(parsed.groupOrder)) {
            groupOrder = [...parsed.groupOrder];
        }
        if (Array.isArray(parsed.customGroups)) {
            customGroups = [...parsed.customGroups];
        }
        if (parsed.customGroupMap && typeof parsed.customGroupMap === 'object') {
            customGroupMap = { ...parsed.customGroupMap };
        }
        syncCurrentWorldBookToCache();
        return true;
    }

    function buildCurrentConfigPayload() {
        return {
            magic: '__wi_folder_config__',
            version: 4,
             updatedAt: Date.now(),
            collapsed: { ...collapsedState },
            disabledGroups: { ...disabledGroups },
            groupDisabledSnapshots: { ...groupDisabledSnapshots },
            groupOrder: [...groupOrder],
            customGroups: [...customGroups],
            customGroupMap: { ...customGroupMap }
        };
    }

    function hasMeaningfulConfig(cfg) {
        if (!cfg || typeof cfg !== 'object') return false;
        return (
            (Array.isArray(cfg.customGroups) && cfg.customGroups.length > 0)
            || (cfg.customGroupMap && Object.keys(cfg.customGroupMap).length > 0)
            || (cfg.disabledGroups && Object.keys(cfg.disabledGroups).length > 0)
            || (cfg.collapsed && Object.keys(cfg.collapsed).some(k => cfg.collapsed[k]))
            || (Array.isArray(cfg.groupOrder) && cfg.groupOrder.some(g => !String(g).includes('默认')))
        );
    }

    // 方案一：从 SillyTavern extensionSettings 读取/写入
    function readFromExtensionSettings(wbName) {
        if (!wbName) return null;
        try {
            const ctx = getSTContext();
            const pool = ctx?.extensionSettings?.[EXT_SETTING_KEY];
            if (pool && typeof pool === 'object' && pool[wbName]) {
                return pool[wbName];
            }
        } catch (e) {}
        return null;
    }

    function writeToExtensionSettings(wbName, payload) {
        if (!wbName || !payload) return false;
        try {
            const ctx = getSTContext();
            if (ctx && ctx.extensionSettings) {
                if (!ctx.extensionSettings[EXT_SETTING_KEY] || typeof ctx.extensionSettings[EXT_SETTING_KEY] !== 'object') {
                    ctx.extensionSettings[EXT_SETTING_KEY] = {};
                }
                ctx.extensionSettings[EXT_SETTING_KEY][wbName] = payload;
                if (typeof ctx.saveSettingsDebounced === 'function') {
                    ctx.saveSettingsDebounced();
                } else if (typeof targetWindow.saveSettingsDebounced === 'function') {
                    targetWindow.saveSettingsDebounced();
                }
                return true;
            }
        } catch (e) {
            console.warn('[世界书折叠器] 写入 extensionSettings 失败：', e);
        }
        return false;
    }

    // 方案二：从浏览器 localStorage 读取/写入
    function readFromLocalStorage(wbName) {
        if (!wbName) return null;
        try {
            const raw = targetWindow.localStorage.getItem(LOCAL_STORAGE_PREFIX + wbName);
            return raw ? parseConfigPayload(raw) : null;
        } catch (e) {
            return null;
        }
    }

    function writeToLocalStorage(wbName, payload) {
        if (!wbName || !payload) return false;
        try {
            targetWindow.localStorage.setItem(LOCAL_STORAGE_PREFIX + wbName, JSON.stringify(payload));
            return true;
        } catch (e) {
            return false;
        }
    }

    // 方案三：从角色卡 data.extensions.wi_folder_configs 读取/写入（随角色卡 PNG/JSON 同步导出分享）
    function findRelevantCharactersForWorldBook(wbName) {
        const matches = [];
        if (!wbName) return matches;
        try {
            const ctx = getSTContext();
            if (!ctx || !Array.isArray(ctx.characters)) return matches;

            // 检查当前激活角色关联的世界书（主世界书与附加世界书）
            let currentCharLinkedBooks = new Set();
            try {
                if (typeof getCharWorldbookNames === 'function') {
                    const cb = getCharWorldbookNames('current');
                    if (cb) {
                        if (cb.primary) currentCharLinkedBooks.add(String(cb.primary));
                        if (Array.isArray(cb.additional)) cb.additional.forEach(n => n && currentCharLinkedBooks.add(String(n)));
                    }
                }
            } catch (e) {}

            ctx.characters.forEach((charObj, idx) => {
                if (!charObj || typeof charObj !== 'object') return;
                const primaryWorld = charObj?.data?.extensions?.world || charObj?.world;
                const existingExt = charObj?.data?.extensions?.[EXT_SETTING_KEY];
                const isCurrentChar = (String(idx) === String(ctx.characterId));
                if (
                    primaryWorld === wbName
                    || (isCurrentChar && currentCharLinkedBooks.has(wbName))
                    || (existingExt && typeof existingExt === 'object' && existingExt[wbName])
                ) {
                    matches.push({ charId: idx, charObj, isPrimary: primaryWorld === wbName, isCurrent: isCurrentChar });
                }
            });
        } catch (e) {}
        return matches;
    }

    function readFromCharacterExtensions(wbName) {
        if (!wbName) return null;
        try {
            const candidates = findRelevantCharactersForWorldBook(wbName);
            // 优先从当前激活角色或主绑定角色的 extensions 中读取
            candidates.sort((a, b) => (b.isCurrent - a.isCurrent) || (b.isPrimary - a.isPrimary));
            for (const item of candidates) {
                const cfg = item.charObj?.data?.extensions?.[EXT_SETTING_KEY]?.[wbName];
                if (cfg && typeof cfg === 'object') {
                    return cfg;
                }
            }
        } catch (e) {}
        return null;
    }

    async function writeToCharacterExtensions(wbName, payload) {
        if (!wbName || !payload) return false;
        try {
            const ctx = getSTContext();
            if (!ctx || !Array.isArray(ctx.characters)) return false;

            const targets = findRelevantCharactersForWorldBook(wbName);
            // 若当前正在与某角色对话且该世界书尚未显式匹配到其他角色，也同步写入当前角色卡方便打包分享
            if (targets.length === 0 && ctx.characterId !== undefined && ctx.characterId !== null && ctx.characters[ctx.characterId]) {
                targets.push({
                    charId: ctx.characterId,
                    charObj: ctx.characters[ctx.characterId],
                    isPrimary: false,
                    isCurrent: true
                });
            }
            if (targets.length === 0) return false;

            const writer = (typeof ctx.writeExtensionField === 'function')
                ? ctx.writeExtensionField
                : (typeof targetWindow.writeExtensionField === 'function' ? targetWindow.writeExtensionField : null);

            let wroteAny = false;
            for (const target of targets) {
                const { charId, charObj } = target;
                if (!charObj.data) charObj.data = {};
                if (!charObj.data.extensions) charObj.data.extensions = {};
                const nextMap = {
                    ...(charObj.data.extensions[EXT_SETTING_KEY] || {}),
                    [wbName]: payload
                };
                charObj.data.extensions[EXT_SETTING_KEY] = nextMap;

                // 优先针对当前角色或主绑定角色调用官方 writeExtensionField 持久化到角色卡文件
                if (writer && (target.isCurrent || target.isPrimary)) {
                    await writer(charId, EXT_SETTING_KEY, nextMap);
                }
                wroteAny = true;
            }
            return wroteAny;
        } catch (e) {
            console.warn('[世界书折叠器] 同步分组配置到角色卡 extensions 失败：', e);
            return false;
        }
    }

    // 综合读取某世界书的零污染配置（优先级：extensionSettings / 角色卡 extensions 较新者 -> localStorage）
    function readZeroPollutionConfig(wbName) {
        if (!wbName) return null;
        const extCfg = readFromExtensionSettings(wbName);
        const charCfg = readFromCharacterExtensions(wbName);
        const localCfg = readFromLocalStorage(wbName);

        // 若别人导入的角色卡携带了分组配置，而本地 extensionSettings 尚无有效配置（或角色卡配置更新），自动采纳角色卡配置并同步落盘
        if (hasMeaningfulConfig(charCfg)) {
            if (!hasMeaningfulConfig(extCfg)) {
                writeToExtensionSettings(wbName, charCfg);
                writeToLocalStorage(wbName, charCfg);
                return charCfg;
            }
            if ((charCfg.updatedAt || 0) > (extCfg.updatedAt || 0)) {
                writeToExtensionSettings(wbName, charCfg);
                writeToLocalStorage(wbName, charCfg);
                return charCfg;
            }
        }
        if (hasMeaningfulConfig(extCfg)) {
            return extCfg;
        }
        if (hasMeaningfulConfig(localCfg)) {
            writeToExtensionSettings(wbName, localCfg);
            return localCfg;
        }
        return extCfg || charCfg || localCfg || null;
    }

    async function verifyConfigEntryUid(wbName, uid) {
        if (!wbName || uid === null || uid === undefined || uid === '' || typeof triggerSlash !== 'function') return false;
        try {
            const safeWb = escapeForST(wbName).replace(/"/g, '\\"');
            const comment = await triggerSlash(`/getentryfield file="${safeWb}" field=comment ${uid}`);
            return (comment || '').trim() === CONFIG_ENTRY_NAME;
        } catch (e) {
            return false;
        }
    }

    async function findConfigUidViaSlash(wbName) {
        if (!wbName || typeof triggerSlash !== 'function') return null;
        try {
            const safeWb = escapeForST(wbName).replace(/"/g, '\\"');
            const res = await triggerSlash(`/findentry file="${safeWb}" field=comment ${CONFIG_ENTRY_NAME}`);
            const uidStr = (res || '').trim();
            if (uidStr !== '' && !isNaN(Number(uidStr)) && Number(uidStr) >= 0) {
                const isExactMatch = await verifyConfigEntryUid(wbName, uidStr);
                if (isExactMatch) {
                    return uidStr;
                }
            }
        } catch (e) {}
        return null;
    }

    // 一键清理旧版遗留在世界书中的 __WI_FOLDER_CONFIG__ 隐藏条目
    async function removeLegacyConfigEntryFromWorldBook() {
        const wbName = getCurrentWorldBookName();
        const container = getEntriesContainer();
        if (!wbName) return;

        try {
            // 先确保当前内存中的配置已完整保存到零污染存储
            await saveConfigToWorldBook(true);

            let removed = false;
            // 通道 1：使用酒馆助手 updateWorldbookWith 过滤移除
            if (typeof updateWorldbookWith === 'function') {
                try {
                    suppressRefreshUntil = Date.now() + 2500;
                    await updateWorldbookWith(wbName, (entries) => {
                        if (!Array.isArray(entries)) return entries;
                        return entries.filter(e => ((e?.name || e?.comment || '') + '').trim() !== CONFIG_ENTRY_NAME);
                    });
                    removed = true;
                } catch (e) {}
            }

            // 通道 2：使用 SillyTavern 原生 loadWorldInfo + saveWorldInfo 删除该条目
            if (!removed) {
                const ctx = getSTContext();
                const loader = (ctx && typeof ctx.loadWorldInfo === 'function')
                    ? ctx.loadWorldInfo
                    : (typeof targetWindow.loadWorldInfo === 'function' ? targetWindow.loadWorldInfo : null);
                const saver = (ctx && typeof ctx.saveWorldInfo === 'function')
                    ? ctx.saveWorldInfo
                    : (typeof targetWindow.saveWorldInfo === 'function' ? targetWindow.saveWorldInfo : null);

                if (loader && saver) {
                    suppressRefreshUntil = Date.now() + 2500;
                    const wbData = await loader(wbName);
                    if (wbData && wbData.entries && typeof wbData.entries === 'object') {
                        Object.keys(wbData.entries).forEach(k => {
                            const entry = wbData.entries[k];
                            if (entry && ((entry.comment || entry.name || '') + '').trim() === CONFIG_ENTRY_NAME) {
                                delete wbData.entries[k];
                                removed = true;
                            }
                        });
                        if (removed) {
                            await saver(wbName, wbData, true);
                        }
                    }
                }
            }

            const domLegacy = findConfigEntry(container);
            if (domLegacy) {
                domLegacy.remove();
                removed = true;
            }

            legacyConfigEntryUid = null;
            updateSaveButtonUI();
            if (typeof triggerSlash === 'function') {
                triggerSlash(removed
                    ? '/echo severity=success 已将分组配置无损迁移至零污染存储，并彻底清理了旧版 __WI_FOLDER_CONFIG__ 隐藏条目！'
                    : '/echo severity=info 当前世界书中未发现旧版隐藏配置条目。');
            }
        } catch (err) {
            console.error('[世界书折叠器] 清理旧版配置条目失败：', err);
        } finally {
            suppressRefreshUntil = Date.now() + 600;
        }
    }

    function loadConfigFromWorldBook(container) {
        const wbName = getCurrentWorldBookName();
        const legacyEntry = findConfigEntry(container);

        // 若旧版世界书中仍存在遗留的 __WI_FOLDER_CONFIG__ 条目，先在视图中隐藏并记录 UID 以便用户一键清理
        if (legacyEntry) {
            legacyEntry.classList.add(CONFIG_HIDDEN_CLASS);
            const domUid = legacyEntry.getAttribute('uid') || legacyEntry.dataset.uid;
            if (domUid !== null && domUid !== undefined && domUid !== '') {
                legacyConfigEntryUid = String(domUid);
            }
        }

        if (!wbName || wbName === loadedWorldBookName) {
            updateSaveButtonUI();
            return;
        }
        loadedWorldBookName = wbName;
        legacyConfigEntryUid = legacyEntry
            ? String(legacyEntry.getAttribute('uid') || legacyEntry.dataset.uid || 'legacy')
            : null;

        hasUnsavedChanges = false;
        collapsedState = {};
        disabledGroups = {};
        groupDisabledSnapshots = {};
        groupOrder = [];
        customGroups = [];
        customGroupMap = {};
        selectedEntryKeys.clear();
        rangeAnchorKey = null;

        // 1. 优先从三层零污染存储（extensionSettings / 角色卡 extensions / localStorage）读取
        const zeroCfg = readZeroPollutionConfig(wbName);
        if (hasMeaningfulConfig(zeroCfg) && applyParsedConfig(zeroCfg)) {
            updateSaveButtonUI();
            setTimeout(() => clusterEntriesByCategory(true), 60);
            return;
        }

        // 2. 向后兼容：若零污染存储尚无该世界书记录，但检测到旧版 __WI_FOLDER_CONFIG__ 条目，自动无损迁移到零污染存储
        if (legacyEntry) {
            const contentEl = getEntryContentTextarea(legacyEntry);
            if (contentEl && contentEl.value && applyParsedConfig(contentEl.value)) {
                saveConfigToWorldBook(true);
                updateSaveButtonUI();
                setTimeout(() => clusterEntriesByCategory(true), 60);
                return;
            }
        }

        updateSaveButtonUI();

        // 3. 后台异步检查完整世界书列表中是否藏有旧版 __WI_FOLDER_CONFIG__（应对分页未渲染到 DOM 的情况）
        (async () => {
            const fullEntries = await getFullWorldBookEntries(wbName);
            if (wbName !== loadedWorldBookName || !Array.isArray(fullEntries)) return;
            const legacyRaw = fullEntries.find(e => ((e?.name || e?.comment || '') + '').trim() === CONFIG_ENTRY_NAME);
            if (legacyRaw) {
                legacyConfigEntryUid = String(legacyRaw.uid ?? 'legacy');
                if (!hasMeaningfulConfig(zeroCfg) && legacyRaw.content && applyParsedConfig(legacyRaw.content)) {
                    await saveConfigToWorldBook(true);
                    clusterEntriesByCategory(true);
                }
                updateSaveButtonUI();
            }
        })();
    }

    function updateSaveButtonUI(saving = false) {
        const toolbar = targetDoc.getElementById(TOOLBAR_ID);
        if (!toolbar) return;
        const quickSaveBtn = toolbar.querySelector('[data-action="quick-save"]');
        if (quickSaveBtn) {
            quickSaveBtn.classList.toggle('visible', hasUnsavedChanges || saving);
            quickSaveBtn.innerHTML = saving
                ? '<i class="fa-solid fa-spinner fa-spin"></i> 同步中...'
                : '<i class="fa-solid fa-cloud-arrow-up"></i> 已自动保存 · 同步角色卡';
        }
        const cleanBtn = toolbar.querySelector('[data-action="clean-legacy"]');
        if (cleanBtn) {
            cleanBtn.classList.toggle('visible', legacyConfigEntryUid !== null);
        }
    }

    function markUnsaved() {
        hasUnsavedChanges = true;
        syncCurrentWorldBookToCache();
        // 立即写入 localStorage 与 extensionSettings，并在防抖后自动同步到角色卡 extensions
        const wbName = getCurrentWorldBookName();
        if (wbName) {
            const payload = buildCurrentConfigPayload();
            writeToLocalStorage(wbName, payload);
            writeToExtensionSettings(wbName, payload);
        }
        updateSaveButtonUI();
        if (autoSaveTimer) clearTimeout(autoSaveTimer);
        autoSaveTimer = setTimeout(() => {
            saveConfigToWorldBook(true);
        }, 650);
    }

    async function getFullWorldBookEntries(wbName) {
        if (!wbName) return null;
        // 优先使用酒馆助手 API 获取完整条目列表（不受界面分页限制）
        try {
            if (typeof getWorldbook === 'function') {
                const entries = await getWorldbook(wbName);
                if (Array.isArray(entries)) {
                    return entries;
                }
            }
        } catch (e) {}

        // 备选：通过 SillyTavern 上下文读取完整世界书数据
        try {
            const ctx = getSTContext();
            const loader = (ctx && typeof ctx.loadWorldInfo === 'function')
                ? ctx.loadWorldInfo
                : (typeof targetWindow.loadWorldInfo === 'function' ? targetWindow.loadWorldInfo : null);
            if (loader) {
                const wbData = await loader(wbName);
                if (wbData && wbData.entries) {
                    return Array.isArray(wbData.entries)
                        ? wbData.entries
                        : Object.values(wbData.entries);
                }
            }
        } catch (e) {}

        return null;
    }

    // 核对当前世界书完整现存条目，清理已删除条目遗留的孤儿映射键
    async function pruneOrphanMappings(wbName) {
        const allEntries = await getFullWorldBookEntries(wbName);
        if (!Array.isArray(allEntries)) return 0;

        const validUids = new Set();
        const validTitles = new Set();
        allEntries.forEach(entry => {
            if (!entry || typeof entry !== 'object') return;
            const title = ((entry.name || entry.comment || '') + '').trim();
            if (title === CONFIG_ENTRY_NAME) return;
            if (entry.uid !== null && entry.uid !== undefined && entry.uid !== '') {
                validUids.add(String(entry.uid));
            }
            if (title) {
                validTitles.add(title);
            }
        });

        let prunedCount = 0;
        Object.keys(customGroupMap).forEach(key => {
            let exists = false;
            if (key.startsWith('uid:')) {
                exists = validUids.has(key.slice(4));
            } else if (key.startsWith('title:')) {
                exists = validTitles.has(key.slice(6));
            } else {
                exists = validTitles.has(key);
            }
            if (!exists) {
                delete customGroupMap[key];
                prunedCount++;
            }
        });

        // 同步清理旧版禁用快照中的失效键
        Object.keys(groupDisabledSnapshots).forEach(cat => {
            const list = groupDisabledSnapshots[cat];
            if (!Array.isArray(list)) return;
            const filtered = list.filter(key => {
                if (typeof key !== 'string') return false;
                if (key.startsWith('uid:')) return validUids.has(key.slice(4));
                if (key.startsWith('title:')) return validTitles.has(key.slice(6));
                return validTitles.has(key);
            });
            if (filtered.length > 0) {
                groupDisabledSnapshots[cat] = filtered;
            } else {
                delete groupDisabledSnapshots[cat];
            }
        });

        return prunedCount;
    }

    function getScrollParent(el) {
        let cur = el ? el.parentElement : null;
        while (cur && cur !== targetDoc.body && cur !== targetDoc.documentElement) {
            try {
                const style = targetWindow.getComputedStyle(cur);
                const overflowY = style ? style.overflowY : '';
                if ((overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') && cur.scrollHeight > cur.clientHeight) {
                    return cur;
                }
            } catch (e) {}
            cur = cur.parentElement;
        }
        return targetDoc.scrollingElement || targetDoc.documentElement;
    }

    function restoreSavedScroll() {
        if (!savedScrollState || !savedScrollState.el) return;
        try {
            savedScrollState.el.scrollTop = savedScrollState.top;
        } catch (e) {}
    }

    // 零污染三重持久化保存（方案一 extensionSettings + 方案二 localStorage + 方案三 角色卡 data.extensions，绝不向世界书写入隐藏条目）
    async function saveConfigToWorldBook(silent = false) {
        if (isSavingConfig) return;
        const wbName = getCurrentWorldBookName();
        if (!wbName) {
            if (!silent && typeof triggerSlash === 'function') {
                triggerSlash('/echo severity=warning 请先在世界书下拉框中选择一个世界书后再保存。');
            }
            return;
        }

        if (autoSaveTimer) {
            clearTimeout(autoSaveTimer);
            autoSaveTimer = null;
        }

        isSavingConfig = true;
        updateSaveButtonUI(true);
        try {
            const prunedCount = await pruneOrphanMappings(wbName);
            const payload = buildCurrentConfigPayload();

            const savedExt = writeToExtensionSettings(wbName, payload);
            const savedLocal = writeToLocalStorage(wbName, payload);
            const savedChar = await writeToCharacterExtensions(wbName, payload);

            hasUnsavedChanges = false;
            syncCurrentWorldBookToCache();

            if (!silent && typeof triggerSlash === 'function') {
                const channels = [];
                if (savedExt) channels.push('酒馆设置');
                if (savedChar) channels.push('角色卡元数据(随卡导出)');
                if (savedLocal && !savedExt) channels.push('本地缓存');
                const pruneHint = prunedCount > 0 ? `，已清理 ${prunedCount} 条失效条目映射` : '';
                triggerSlash(`/echo severity=success 分组配置已零污染同步至：${channels.join(' + ') || '本地存储'}${pruneHint}！`);
            }
        } catch (err) {
            console.error('[世界书折叠器] 保存分组配置失败：', err);
            if (!silent && typeof triggerSlash === 'function') {
                triggerSlash('/echo severity=error 保存分组配置时出错，请检查控制台日志。');
            }
        } finally {
            isSavingConfig = false;
            updateSaveButtonUI(false);
        }
    }

    // 方案四：导出当前世界书分组配置（复制到剪贴板并下载 JSON 文件）
    async function exportFolderConfigJson() {
        const wbName = getCurrentWorldBookName();
        if (!wbName) {
            if (typeof triggerSlash === 'function') {
                triggerSlash('/echo severity=warning 请先选择一个世界书后再导出分组配置。');
            }
            return;
        }
        await pruneOrphanMappings(wbName);
        const payload = {
            worldBookName: wbName,
            ...buildCurrentConfigPayload()
        };
        const jsonStr = JSON.stringify(payload, null, 2);

        let copied = false;
        try {
            if (targetWindow.navigator?.clipboard?.writeText) {
                await targetWindow.navigator.clipboard.writeText(jsonStr);
                copied = true;
            }
        } catch (e) {}

        try {
            const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = targetDoc.createElement('a');
            a.href = url;
            a.download = `wi-folders-${wbName.replace(/[\\/:*?"<>|]/g, '_')}.json`;
            targetDoc.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1500);
        } catch (e) {}

        if (typeof triggerSlash === 'function') {
            triggerSlash(`/echo severity=success 已导出“${escapeForST(wbName)}”的分组配置 JSON${copied ? '（同时已复制到剪贴板）' : ''}！`);
        }
    }

    // 方案四：导入世界书分组配置（支持选择 JSON 文件或直接粘贴 JSON）
    function importFolderConfigJson() {
        const wbName = getCurrentWorldBookName();
        if (!wbName) {
            if (typeof triggerSlash === 'function') {
                triggerSlash('/echo severity=warning 请先选择一个世界书后再导入分组配置。');
            }
            return;
        }

        const applyImportedText = async (rawText) => {
            const parsed = parseConfigPayload(rawText);
            if (!parsed || (!parsed.customGroupMap && !parsed.customGroups && !parsed.groupOrder)) {
                if (typeof triggerSlash === 'function') {
                    triggerSlash('/echo severity=error 导入失败：无效的分组配置 JSON 格式。');
                }
                return;
            }
            applyParsedConfig(parsed);
            await saveConfigToWorldBook(false);
            clusterEntriesByCategory(true);
        };

        const fileInput = targetDoc.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = '.json,application/json';
        fileInput.style.display = 'none';
        fileInput.addEventListener('change', (e) => {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (evt) => {
                applyImportedText(String(evt.target?.result || ''));
            };
            reader.readAsText(file, 'utf-8');
            fileInput.remove();
        });
        targetDoc.body.appendChild(fileInput);
        fileInput.click();
    }

    // 4. 提取条目标题与智能解析分类前缀
    function getEntryTitle(entryEl) {
        // 兼容不同版本酒馆的世界书标题输入框选择器
        const input = entryEl.querySelector('input[name="comment"], textarea[name="comment"], .world_entry_form_control[name="comment"], input.text_pole[title*="Memo"], input.text_pole[placeholder*="Memo"], input.text_pole[placeholder*="标题"], input.text_pole[placeholder*="注释"]');
        if (input && typeof input.value === 'string') {
            return input.value.trim();
        }
        // 备选：查找第一个非数字、非关键字的文本输入框
        const fallbackInput = entryEl.querySelector('input[type="text"]:not([name="key"]):not([name="keysecondary"])');
        if (fallbackInput && fallbackInput.value) {
            return fallbackInput.value.trim();
        }
        return '';
    }

    function getEntryKey(entryEl) {
        const uid = entryEl.getAttribute('uid') || entryEl.dataset.uid;
        if (uid !== null && uid !== undefined && uid !== '') {
            return 'uid:' + uid;
        }
        const title = getEntryTitle(entryEl);
        return title ? 'title:' + title : '';
    }

    // 读取单条目客观启用状态（兼容多版本酒馆原生开关控件）
    function isEntryEnabled(entryEl) {
        if (!entryEl) return false;
        const killSwitch = entryEl.querySelector('[name="entryKillSwitch"], .killSwitch');
        if (killSwitch) {
            if (killSwitch.tagName === 'INPUT' && killSwitch.type === 'checkbox') {
                return !killSwitch.checked;
            }
            if (killSwitch.classList.contains('fa-toggle-off')) return false;
            if (killSwitch.classList.contains('fa-toggle-on')) return true;
        }
        const disableCb = entryEl.querySelector('input[name="disable"]');
        if (disableCb && disableCb.type === 'checkbox') {
            return !disableCb.checked;
        }
        const toggleIcon = entryEl.querySelector('.fa-toggle-on, .fa-toggle-off');
        if (toggleIcon) {
            return toggleIcon.classList.contains('fa-toggle-on');
        }
        return true;
    }

    function extractCategory(title, entryEl) {
        if (entryEl) {
            const key = getEntryKey(entryEl);
            if (key && customGroupMap[key]) return customGroupMap[key];
        }
        if (title && customGroupMap['title:' + title]) return customGroupMap['title:' + title];
        if (title && customGroupMap[title]) return customGroupMap[title];

        // 初始不进行自动前缀分组，未手动归组的条目统一归入默认未分组
        return '未分组（默认）';
    }

    // 5. 构建或获取顶部快捷工具栏
    function ensureToolbar(container) {
        let toolbar = targetDoc.getElementById(TOOLBAR_ID);
        if (!toolbar) {
            toolbar = targetDoc.createElement('div');
            toolbar.id = TOOLBAR_ID;
            toolbar.innerHTML = `
                <div class="wi-toolbar-toggle" title="点击展开或折叠世界书分组工具栏">
                    <div class="wi-toolbar-toggle-left">
                        <i class="fa-solid fa-folder-tree" style="opacity:0.8;"></i>
                        <span>世界书分组工具</span>
                    </div>
                    <div class="wi-toolbar-toggle-right">
                        <span class="wi-clean-legacy-btn" data-action="clean-legacy" title="检测到旧版遗留的 __WI_FOLDER_CONFIG__ 隐藏条目，点击一键清理（分组数据已迁移至零污染存储，不会丢失）">
                            <i class="fa-solid fa-broom"></i> 清理旧隐藏条目
                        </span>
                        <span class="wi-quick-save-btn" data-action="quick-save" title="所有改动均会自动保存至酒馆设置与角色卡扩展元数据；点击可立即强制同步并清理失效映射">
                            <i class="fa-solid fa-cloud-arrow-up"></i> 已自动保存 · 同步角色卡
                        </span>
                        <i class="fa-solid fa-chevron-down wi-toolbar-arrow"></i>
                    </div>
                </div>
                <div class="wi-toolbar-body">
                    <input type="text" class="wi-folder-search" placeholder="搜索条目标题或分组名称..." />
                    <div class="wi-folder-btn" data-action="expand-all" title="展开所有分类">
                        <i class="fa-solid fa-angles-down"></i> 全部展开
                    </div>
                    <div class="wi-folder-btn" data-action="collapse-all" title="折叠所有分类">
                        <i class="fa-solid fa-angles-up"></i> 全部折叠
                    </div>
                    <div class="wi-folder-btn" data-action="Cluster-groups" title="将相同分类的条目在列表中聚拢到一起">
                        <i class="fa-solid fa-layer-group"></i> 聚拢同组
                    </div>
                    <div class="wi-folder-btn" data-action="toggle-batch" title="自由新建分组、单选或批量选取条目归组与移出">
                        <i class="fa-solid fa-list-check"></i> 分组与批量管理
                    </div>
                    <div class="wi-folder-btn" data-action="export-config" title="导出当前世界书的分组配置 JSON（同时复制到剪贴板）">
                        <i class="fa-solid fa-file-export"></i> 导出配置
                    </div>
                    <div class="wi-folder-btn" data-action="import-config" title="从 JSON 文件导入并还原当前世界书的分组配置">
                        <i class="fa-solid fa-file-import"></i> 导入配置
                    </div>
                </div>
            `;

            // 阻止工具栏事件冒泡干扰宿主
            toolbar.addEventListener('click', (e) => e.stopPropagation());

            // 一键清理旧版遗留的 __WI_FOLDER_CONFIG__ 隐藏条目
            toolbar.querySelector('[data-action="clean-legacy"]').addEventListener('click', (e) => {
                e.stopPropagation();
                removeLegacyConfigEntryFromWorldBook();
            });

            // 顶部栏右侧同步按钮（立即强制同步到酒馆设置与角色卡 extensions）
            toolbar.querySelector('[data-action="quick-save"]').addEventListener('click', (e) => {
                e.stopPropagation();
                saveConfigToWorldBook(false);
            });

            // 绑定顶部折叠切换事件（仅局部切换显隐，不重绘列表）
            toolbar.querySelector('.wi-toolbar-toggle').addEventListener('click', () => {
                isToolbarExpanded = !isToolbarExpanded;
                if (!isToolbarExpanded) {
                    isBatchMode = false;
                    isRangeSelectMode = false;
                    rangeAnchorKey = null;
                    selectedEntryKeys.clear();
                }
                syncBatchUI();
            });

            // 绑定搜索框输入事件
            const searchInput = toolbar.querySelector('.wi-folder-search');
            searchInput.addEventListener('input', (e) => {
                currentSearchQuery = e.target.value.trim().toLowerCase();
                applyVisibilityAndHeaders();
            });

            // 绑定按钮事件
            toolbar.querySelector('[data-action="expand-all"]').addEventListener('click', () => {
                Object.keys(collapsedState).forEach(k => collapsedState[k] = false);
                applyVisibilityAndHeaders();
                markUnsaved();
            });

            toolbar.querySelector('[data-action="collapse-all"]').addEventListener('click', () => {
                Object.keys(collapsedState).forEach(k => collapsedState[k] = true);
                applyVisibilityAndHeaders();
                markUnsaved();
            });

            toolbar.querySelector('[data-action="Cluster-groups"]').addEventListener('click', () => {
                clusterEntriesByCategory();
            });

            toolbar.querySelector('[data-action="toggle-batch"]').addEventListener('click', () => {
                isBatchMode = !isBatchMode;
                if (!isBatchMode) {
                    isRangeSelectMode = false;
                    rangeAnchorKey = null;
                    selectedEntryKeys.clear();
                }
                syncBatchUI();
            });

            toolbar.querySelector('[data-action="export-config"]').addEventListener('click', () => {
                exportFolderConfigJson();
            });

            toolbar.querySelector('[data-action="import-config"]').addEventListener('click', () => {
                importFolderConfigJson();
            });
        }

        toolbar.classList.toggle('expanded', isToolbarExpanded);
        const batchBtn = toolbar.querySelector('[data-action="toggle-batch"]');
        if (batchBtn) batchBtn.classList.toggle('active', isBatchMode);
        updateSaveButtonUI();

        // 确保工具栏位于容器顶部第一个位置
        if (container.firstElementChild !== toolbar) {
            container.insertBefore(toolbar, container.firstElementChild);
        }

        ensureBatchBar(container, toolbar);
    }

    // 构建或更新分组管理与批量选取操作栏
    function ensureBatchBar(container, toolbar) {
        let batchBar = targetDoc.getElementById(BATCH_BAR_ID);
        if (!batchBar) {
            batchBar = targetDoc.createElement('div');
            batchBar.id = BATCH_BAR_ID;
            batchBar.innerHTML = `
                <input type="text" class="wi-batch-input" data-role="new-group-input" placeholder="输入新分组名称..." />
                <div class="wi-batch-btn primary" data-action="create-group">
                    <i class="fa-solid fa-folder-plus"></i> 新建分组
                </div>
                <div class="wi-batch-divider"></div>
                <div class="wi-batch-btn" data-action="toggle-range-select" title="开启后，依次勾选首尾两个条目即可自动选中中间全部可见条目（电脑端也可按住 Shift 点击）">
                    <i class="fa-solid fa-arrows-left-right-to-line"></i> 区间连选
                </div>
                <div class="wi-batch-btn" data-action="select-all">全选可见</div>
                <div class="wi-batch-btn" data-action="clear-select">清空已选</div>
                <span data-role="selected-count" style="opacity:0.85;">已选 0 项</span>
                <select class="wi-batch-select" data-role="target-group-select"></select>
                <div class="wi-batch-btn primary" data-action="assign-group">
                    <i class="fa-solid fa-check"></i> 归入分组
                </div>
                <div class="wi-batch-btn danger" data-action="unassign-group">
                    <i class="fa-solid fa-right-from-bracket"></i> 移出分组
                </div>
            `;
            batchBar.addEventListener('click', (e) => e.stopPropagation());

            // 新建分组
            batchBar.querySelector('[data-action="create-group"]').addEventListener('click', () => {
                const input = batchBar.querySelector('[data-role="new-group-input"]');
                const name = (input.value || '').trim();
                if (!name) return;
                if (!customGroups.includes(name)) {
                    customGroups.push(name);
                }
                if (!groupOrder.includes(name)) {
                    groupOrder.unshift(name);
                }
                collapsedState[name] = false;
                input.value = '';
                syncCurrentWorldBookToCache();
                markUnsaved();
                renderFolders();
                if (typeof triggerSlash === 'function') {
                    triggerSlash(`/echo severity=success 已新建分组：${name}（已自动保存）`);
                }
            });

            // 切换区间连选模式
            batchBar.querySelector('[data-action="toggle-range-select"]').addEventListener('click', () => {
                isRangeSelectMode = !isRangeSelectMode;
                rangeAnchorKey = null;
                syncBatchUI();
                if (isRangeSelectMode && typeof triggerSlash === 'function') {
                    triggerSlash('/echo severity=info 已开启区间连选：依次勾选首尾两个条目，即可选中中间全部条目。');
                }
            });

            // 全选当前可见条目（仅局部同步勾选状态，不重绘列表）
            batchBar.querySelector('[data-action="select-all"]').addEventListener('click', () => {
                const entries = getEntryElements(getEntriesContainer());
                entries.forEach(entry => {
                    if (!entry.classList.contains(HIDDEN_CLASS)) {
                        const key = getEntryKey(entry);
                        if (key) selectedEntryKeys.add(key);
                    }
                });
                syncBatchUI();
            });

            // 清空已选（仅局部同步勾选状态，不重绘列表）
            batchBar.querySelector('[data-action="clear-select"]').addEventListener('click', () => {
                selectedEntryKeys.clear();
                rangeAnchorKey = null;
                syncBatchUI();
            });

            // 批量归入目标分组
            batchBar.querySelector('[data-action="assign-group"]').addEventListener('click', () => {
                if (selectedEntryKeys.size === 0) return;
                const select = batchBar.querySelector('[data-role="target-group-select"]');
                const targetGroup = select.value;
                if (!targetGroup) return;

                const movingKeys = Array.from(selectedEntryKeys);
                movingKeys.forEach(key => {
                    customGroupMap[key] = targetGroup;
                });
                if (!customGroups.includes(targetGroup)) {
                    customGroups.push(targetGroup);
                }

                selectedEntryKeys.clear();
                rangeAnchorKey = null;
                syncCurrentWorldBookToCache();
                markUnsaved();
                clusterEntriesByCategory();
            });

            // 批量移出自定义分组（恢复默认未分组）
            batchBar.querySelector('[data-action="unassign-group"]').addEventListener('click', () => {
                if (selectedEntryKeys.size === 0) return;
                selectedEntryKeys.forEach(key => {
                    delete customGroupMap[key];
                });
                selectedEntryKeys.clear();
                rangeAnchorKey = null;
                syncCurrentWorldBookToCache();
                markUnsaved();
                clusterEntriesByCategory();
            });
        }

        batchBar.classList.toggle('show', isToolbarExpanded && isBatchMode);
        if (toolbar.nextElementSibling !== batchBar) {
            container.insertBefore(batchBar, toolbar.nextElementSibling);
        }

        // 刷新已选计数与目标分组下拉项
        const countEl = batchBar.querySelector('[data-role="selected-count"]');
        if (countEl) countEl.textContent = `已选 ${selectedEntryKeys.size} 项`;

        const selectEl = batchBar.querySelector('[data-role="target-group-select"]');
        if (selectEl) {
            const prevVal = selectEl.value;
            const allGroups = Array.from(new Set([
                ...customGroups,
                ...groupOrder.filter(g => !g.includes('默认'))
            ]));
            selectEl.innerHTML = allGroups.length > 0
                ? allGroups.map(g => `<option value="${g.replace(/"/g, '&quot;')}">${g}</option>`).join('')
                : '<option value="">请先新建分组</option>';
            if (prevVal && allGroups.includes(prevVal)) {
                selectEl.value = prevVal;
            }
        }
    }

    // 处理条目勾选逻辑（支持单选、区间连选模式及 Shift 连选）
    function handleEntrySelect(entry, isChecked, isShiftKey) {
        const key = getEntryKey(entry);
        if (!key) return;

        const container = getEntriesContainer();
        if (isChecked && (isRangeSelectMode || isShiftKey) && rangeAnchorKey && rangeAnchorKey !== key && container) {
            const visibleEntries = getEntryElements(container).filter(el => !el.classList.contains(HIDDEN_CLASS));
            const startIdx = visibleEntries.findIndex(el => getEntryKey(el) === rangeAnchorKey);
            const endIdx = visibleEntries.findIndex(el => getEntryKey(el) === key);

            if (startIdx !== -1 && endIdx !== -1) {
                const from = Math.min(startIdx, endIdx);
                const to = Math.max(startIdx, endIdx);
                for (let i = from; i <= to; i++) {
                    const k = getEntryKey(visibleEntries[i]);
                    if (k) selectedEntryKeys.add(k);
                }
                rangeAnchorKey = null;
                syncBatchUI();
                return;
            }
        }

        if (isChecked) {
            selectedEntryKeys.add(key);
            rangeAnchorKey = key;
        } else {
            selectedEntryKeys.delete(key);
            if (rangeAnchorKey === key) rangeAnchorKey = null;
        }
        syncBatchUI();
    }

    // 创建或复用条目的勾选复选框
    function ensureEntryCheckbox(entry) {
        let cbWrap = entry.querySelector('.' + CHECKBOX_CLASS);
        if (!cbWrap) {
            cbWrap = targetDoc.createElement('label');
            cbWrap.className = CHECKBOX_CLASS;
            cbWrap.innerHTML = `<input type="checkbox" /> <span>选取此条目</span>`;
            let lastShift = false;
            cbWrap.addEventListener('click', (e) => {
                e.stopPropagation();
                lastShift = !!e.shiftKey;
            });
            const cb = cbWrap.querySelector('input');
            cb.addEventListener('change', (e) => {
                e.stopPropagation();
                handleEntrySelect(entry, cb.checked, lastShift);
                lastShift = false;
            });
            entry.insertBefore(cbWrap, entry.firstChild);
        }
        const entryKey = getEntryKey(entry);
        const isAnchor = isRangeSelectMode && rangeAnchorKey === entryKey;
        cbWrap.classList.toggle('is-anchor', isAnchor);
        const labelSpan = cbWrap.querySelector('span');
        if (labelSpan) {
            labelSpan.textContent = isAnchor ? '连选起点（请再选终点）' : '选取此条目';
        }
        const cb = cbWrap.querySelector('input');
        if (cb) cb.checked = selectedEntryKeys.has(entryKey);
    }

    // 局部同步工具栏、批量操作栏与条目复选框，避免触发全量列表重绘
    function syncBatchUI() {
        const container = getEntriesContainer();
        if (!container) return;

        isUpdating = true;
        try {
            const toolbar = targetDoc.getElementById(TOOLBAR_ID);
            if (toolbar) {
                toolbar.classList.toggle('expanded', isToolbarExpanded);
                const batchBtn = toolbar.querySelector('[data-action="toggle-batch"]');
                if (batchBtn) batchBtn.classList.toggle('active', isBatchMode);
            }

            const batchBar = targetDoc.getElementById(BATCH_BAR_ID);
            if (batchBar) {
                batchBar.classList.toggle('show', isToolbarExpanded && isBatchMode);
                const rangeBtn = batchBar.querySelector('[data-action="toggle-range-select"]');
                if (rangeBtn) rangeBtn.classList.toggle('active', isRangeSelectMode);
                const countEl = batchBar.querySelector('[data-role="selected-count"]');
                if (countEl) {
                    countEl.textContent = isRangeSelectMode && rangeAnchorKey
                        ? `已选 ${selectedEntryKeys.size} 项（请点终点）`
                        : `已选 ${selectedEntryKeys.size} 项`;
                }
            }

            const entries = getEntryElements(container);
            entries.forEach(entry => {
                if (isToolbarExpanded && isBatchMode) {
                    ensureEntryCheckbox(entry);
                } else {
                    const cbWrap = entry.querySelector('.' + CHECKBOX_CLASS);
                    if (cbWrap) cbWrap.remove();
                }
            });
        } finally {
            setTimeout(() => { isUpdating = false; }, 30);
        }
    }

    // 获取条目 UID
    function getEntryUid(entryEl) {
        const uid = entryEl.getAttribute('uid') || entryEl.dataset.uid;
        return (uid !== null && uid !== undefined && uid !== '') ? String(uid) : null;
    }

    // 批量修改世界书条目的客观禁用状态（优先单次原子写入，减少多次持久化带来的卡顿）
    async function batchSetEntriesDisableState(wbName, uidList, shouldDisable) {
        if (!wbName || !Array.isArray(uidList) || uidList.length === 0) return false;
        const uidSet = new Set(uidList.map(u => String(u)));
        const targetEnabled = !shouldDisable;

        // 通道 1：优先使用酒馆助手原子更新接口（单次读写保存）
        try {
            if (typeof updateWorldbookWith === 'function') {
                suppressRefreshUntil = Date.now() + 2500;
                await updateWorldbookWith(wbName, (entries) => {
                    if (!Array.isArray(entries)) return entries;
                    entries.forEach(entry => {
                        if (entry && entry.uid !== null && entry.uid !== undefined && uidSet.has(String(entry.uid))) {
                            if (typeof entry.enabled === 'boolean' || !('disable' in entry)) {
                                entry.enabled = targetEnabled;
                            }
                            if ('disable' in entry) {
                                entry.disable = shouldDisable;
                            }
                        }
                    });
                    return entries;
                });
                suppressRefreshUntil = Date.now() + 600;
                return true;
            }
        } catch (e) {
            console.warn('[世界书折叠器] updateWorldbookWith 批量写入失败，尝试备选通道：', e);
        }

        // 通道 2：酒馆助手 getWorldbook + replaceWorldbook（单次覆盖保存）
        try {
            if (typeof getWorldbook === 'function' && typeof replaceWorldbook === 'function') {
                suppressRefreshUntil = Date.now() + 2500;
                const entries = await getWorldbook(wbName);
                if (Array.isArray(entries)) {
                    entries.forEach(entry => {
                        if (entry && entry.uid !== null && entry.uid !== undefined && uidSet.has(String(entry.uid))) {
                            if (typeof entry.enabled === 'boolean' || !('disable' in entry)) {
                                entry.enabled = targetEnabled;
                            }
                            if ('disable' in entry) {
                                entry.disable = shouldDisable;
                            }
                        }
                    });
                    await replaceWorldbook(wbName, entries);
                    suppressRefreshUntil = Date.now() + 600;
                    return true;
                }
            }
        } catch (e) {
            console.warn('[世界书折叠器] replaceWorldbook 批量写入失败，尝试备选通道：', e);
        }

        // 通道 3：SillyTavern 原生上下文一次性读取并保存（单次后端 I/O）
        try {
            const ctx = getSTContext();
            const loader = (ctx && typeof ctx.loadWorldInfo === 'function')
                ? ctx.loadWorldInfo
                : (typeof targetWindow.loadWorldInfo === 'function' ? targetWindow.loadWorldInfo : null);
            const saver = (ctx && typeof ctx.saveWorldInfo === 'function')
                ? ctx.saveWorldInfo
                : (typeof targetWindow.saveWorldInfo === 'function' ? targetWindow.saveWorldInfo : null);

            if (loader && saver) {
                suppressRefreshUntil = Date.now() + 2500;
                const wbData = await loader(wbName);
                if (wbData && wbData.entries && typeof wbData.entries === 'object') {
                    const entryList = Array.isArray(wbData.entries)
                        ? wbData.entries
                        : Object.values(wbData.entries);
                    let touched = false;
                    entryList.forEach(entry => {
                        if (entry && entry.uid !== null && entry.uid !== undefined && uidSet.has(String(entry.uid))) {
                            entry.disable = shouldDisable;
                            touched = true;
                        }
                    });
                    if (touched) {
                        await saver(wbName, wbData, true);
                    }
                    suppressRefreshUntil = Date.now() + 600;
                    return true;
                }
            }
        } catch (e) {
            console.warn('[世界书折叠器] 原生 saveWorldInfo 批量写入失败，降级使用 STscript：', e);
        }

        // 通道 4：兜底降级方案（分批执行 STscript，并在每批间让出主线程保持流畅）
        if (typeof triggerSlash === 'function') {
            const safeWb = escapeForST(wbName).replace(/"/g, '\\"');
            const uids = Array.from(uidSet);
            const BATCH_SIZE = 10;
            for (let i = 0; i < uids.length; i += BATCH_SIZE) {
                suppressRefreshUntil = Date.now() + 3000;
                const chunk = uids.slice(i, i + BATCH_SIZE);
                const cmd = chunk
                    .map(uid => `/setentryfield file="${safeWb}" uid=${uid} field=disable ${shouldDisable ? 'true' : 'false'}`)
                    .join(' || ');
                await triggerSlash(cmd);
                await new Promise(resolve => setTimeout(resolve, 16));
            }
            suppressRefreshUntil = Date.now() + 600;
            return true;
        }

        return false;
    }

    // 兼容旧版快照：若存在旧版脚本曾物理禁用过的条目，一次性恢复其开启状态
    async function restoreLegacyDisabledSnapshot(wbName, snapshotKeys) {
        if (!wbName || !Array.isArray(snapshotKeys) || snapshotKeys.length === 0) return;
        const uids = snapshotKeys
            .filter(k => typeof k === 'string' && k.startsWith('uid:'))
            .map(k => k.slice(4));
        if (uids.length === 0) return;

        try {
            await batchSetEntriesDisableState(wbName, uids, false);
        } catch (e) {
            console.warn('[世界书折叠器] 恢复旧版快照条目状态失败：', e);
        }
    }

    // 局部刷新单个分组标题栏及组内条目的视觉状态（不改动条目的原生开关）
    function updateGroupHeaderAndEntriesVisual(container, category, entries) {
        const headers = Array.from(container.querySelectorAll('.' + HEADER_CLASS));
        const isGroupDisabled = !!disabledGroups[category];

        headers.forEach(header => {
            if (header.dataset.wiCategory !== category) return;
            header.classList.toggle('is-group-disabled', isGroupDisabled);
            const toggleBtn = header.querySelector('.group-toggle-btn');
            if (toggleBtn) {
                toggleBtn.title = isGroupDisabled
                    ? '当前分组已关闭（组内条目保持原开关，但不会发送给 AI），点击恢复发送'
                    : '点击关闭此分组（组内条目保持原开关，发送给 AI 时统一屏蔽）';
                const toggleIcon = toggleBtn.querySelector('i');
                if (toggleIcon) {
                    toggleIcon.className = isGroupDisabled
                        ? 'fa-solid fa-toggle-off'
                        : 'fa-solid fa-toggle-on';
                }
            }
        });

        entries.forEach(entry => {
            entry.classList.toggle('st-wi-entry-group-muted', isGroupDisabled);
        });
    }

    // 切换分组总开关（不改动任何条目的客观启用/禁用状态，发送给 AI 时自动屏蔽）
    function toggleGroupEnabled(category) {
        if (isTogglingGroup) return;
        const container = getEntriesContainer();
        if (!container) return;

        isTogglingGroup = true;
        try {
            const entries = getEntryElements(container).filter(el => (el.dataset.wiCategory || '未分组（默认）') === category);
            const isCurrentlyDisabled = !!disabledGroups[category];

            if (!isCurrentlyDisabled) {
                disabledGroups[category] = true;
            } else {
                delete disabledGroups[category];
                // 若存在旧版脚本遗留的物理禁用快照，后台静默恢复并清理
                const legacySnap = groupDisabledSnapshots[category];
                if (Array.isArray(legacySnap) && legacySnap.length > 0) {
                    const wbName = getCurrentWorldBookName();
                    delete groupDisabledSnapshots[category];
                    restoreLegacyDisabledSnapshot(wbName, legacySnap);
                }
            }

            syncCurrentWorldBookToCache();
            markUnsaved();
            updateGroupHeaderAndEntriesVisual(container, category, entries);
        } finally {
            isTogglingGroup = false;
        }
    }

    // 读取原始世界书条目数据的客观启用状态（兼容酒馆助手 enabled 与原生 disable 字段）
    function isRawEntryEnabled(entry) {
        if (!entry || typeof entry !== 'object') return false;
        if (typeof entry.enabled === 'boolean') return entry.enabled;
        if (typeof entry.disable === 'boolean') return !entry.disable;
        return true;
    }

    // 同步单个条目在当前 DOM 中的原生开关展示状态
    function syncEntryDomSwitchState(entryEl, shouldDisable, triggerNativeClick = false) {
        if (!entryEl) return;
        const killSwitch = entryEl.querySelector('[name="entryKillSwitch"], .killSwitch');
        const disableCb = entryEl.querySelector('input[name="disable"]');

        if (triggerNativeClick) {
            const currentlyEnabled = isEntryEnabled(entryEl);
            if (currentlyEnabled === shouldDisable) {
                if (killSwitch && typeof killSwitch.click === 'function') {
                    killSwitch.click();
                    return;
                }
                if (disableCb && typeof disableCb.click === 'function') {
                    disableCb.click();
                    return;
                }
                const toggleIcon = entryEl.querySelector('.fa-toggle-on, .fa-toggle-off');
                if (toggleIcon && typeof toggleIcon.click === 'function') {
                    toggleIcon.click();
                    return;
                }
            }
            return;
        }

        if (killSwitch) {
            if (killSwitch.tagName === 'INPUT' && killSwitch.type === 'checkbox') {
                killSwitch.checked = shouldDisable;
            } else {
                killSwitch.classList.toggle('fa-toggle-off', shouldDisable);
                killSwitch.classList.toggle('fa-toggle-on', !shouldDisable);
            }
        }
        if (disableCb && disableCb.type === 'checkbox') {
            disableCb.checked = shouldDisable;
        }
        if (!killSwitch) {
            const toggleIcon = entryEl.querySelector('.fa-toggle-on, .fa-toggle-off');
            if (toggleIcon) {
                toggleIcon.classList.toggle('fa-toggle-off', shouldDisable);
                toggleIcon.classList.toggle('fa-toggle-on', !shouldDisable);
            }
        }
    }

    // 更新“一键物理开关组内全部条目”按钮的图标、样式与提示文案
    function updateGroupEntriesSwitchButton(btn, enabledCount, totalCount, isBusy = false) {
        if (!btn) return;
        btn.classList.remove('state-has-enabled', 'state-all-disabled', 'state-empty', 'is-busy');
        const icon = btn.querySelector('i');

        if (isBusy) {
            btn.classList.add('is-busy');
            btn.title = '正在批量切换组内条目开关状态...';
            if (icon) icon.className = 'fa-solid fa-spinner fa-spin';
            return;
        }

        if (icon) icon.className = 'fa-solid fa-power-off';
        if (totalCount === 0) {
            btn.classList.add('state-empty');
            btn.title = '当前分组暂无条目';
        } else if (enabledCount > 0) {
            btn.classList.add('state-has-enabled');
            btn.title = `一键关闭组内全部条目（当前已启用 ${enabledCount}/${totalCount} 条，会直接修改每个条目的开关）`;
        } else {
            btn.classList.add('state-all-disabled');
            btn.title = `一键开启组内全部条目（当前共 ${totalCount} 条已全部关闭，会直接修改每个条目的开关）`;
        }
    }

    // 局部刷新单个分组标题栏的启用数徽章与电源按钮，避免全量扫描其他分组
    function refreshSingleGroupSwitchAndBadge(container, category, domEntries, isBusy = false) {
        if (!container) return;
        const headers = Array.from(container.querySelectorAll('.' + HEADER_CLASS))
            .filter(h => h.dataset.wiCategory === category);
        if (headers.length === 0) return;

        let enabledCount = 0;
        const totalCount = domEntries.length;
        for (let i = 0; i < totalCount; i++) {
            if (isEntryEnabled(domEntries[i])) enabledCount++;
        }
        const isGroupDisabled = !!disabledGroups[category];

        headers.forEach(header => {
            updateBadgeElement(header.querySelector('.group-badge'), enabledCount, totalCount, isGroupDisabled);
            updateGroupEntriesSwitchButton(header.querySelector('.group-entries-switch-btn'), enabledCount, totalCount, isBusy);
        });
    }

    // 一键物理开启或关闭指定分组内的全部条目（单次批量写入 + 乐观 UI 更新）
    async function toggleAllEntriesInGroup(category, triggerBtn = null) {
        if (isBatchSwitchingEntries) return;
        const container = getEntriesContainer();
        if (!container) return;

        const wbName = getCurrentWorldBookName();
        const domEntries = getEntryElements(container).filter(
            el => (el.dataset.wiCategory || '未分组（默认）') === category
        );

        // 先集中读取当前 DOM 状态，避免后续读写交替引发布局抖动
        const domEntryByUid = new Map();
        const domEntriesWithoutUid = [];
        const prevDomEnabledSnapshot = new Map();
        domEntries.forEach(el => {
            const enabled = isEntryEnabled(el);
            prevDomEnabledSnapshot.set(el, enabled);
            const uid = getEntryUid(el);
            if (uid !== null) {
                domEntryByUid.set(uid, { el, enabled });
            } else {
                domEntriesWithoutUid.push({ el, enabled });
            }
        });

        const scrollEl = getScrollParent(container);
        let lockedMinHeight = false;
        const prevMinHeight = container.style.minHeight;
        let usedReloadGuard = false;

        const enableReloadGuard = () => {
            if (usedReloadGuard) return;
            usedReloadGuard = true;
            savedScrollState = scrollEl ? { el: scrollEl, top: scrollEl.scrollTop } : null;
            const currentHeight = container.offsetHeight;
            if (currentHeight > 0) {
                container.style.minHeight = currentHeight + 'px';
                lockedMinHeight = true;
            }
            container.classList.add('st-wi-reloading');
            fastRestoreUntil = Date.now() + 3000;
        };

        isBatchSwitchingEntries = true;
        if (triggerBtn) updateGroupEntriesSwitchButton(triggerBtn, 0, 1, true);

        let optimisticApplied = false;
        try {
            const targetEntries = [];
            const seenUids = new Set();

            // 结合完整世界书条目列表，兼顾多分页未渲染在当前 DOM 的同分组条目
            const fullEntries = wbName ? await getFullWorldBookEntries(wbName) : null;
            if (Array.isArray(fullEntries)) {
                const cfgSnapshot = { customGroupMap };
                fullEntries.forEach(rawEntry => {
                    if (!rawEntry || typeof rawEntry !== 'object') return;
                    const title = ((rawEntry.name || rawEntry.comment || '') + '').trim();
                    if (title === CONFIG_ENTRY_NAME) return;
                    const cat = resolveEntryCategoryInConfig(rawEntry, cfgSnapshot);
                    if (cat !== category) return;

                    const uid = (rawEntry.uid !== null && rawEntry.uid !== undefined && rawEntry.uid !== '')
                        ? String(rawEntry.uid)
                        : null;
                    if (uid === null) return;
                    seenUids.add(uid);
                    const domInfo = domEntryByUid.get(uid) || null;
                    const enabled = domInfo ? domInfo.enabled : isRawEntryEnabled(rawEntry);
                    targetEntries.push({ uid, domEl: domInfo ? domInfo.el : null, enabled });
                });
            }

            // 补充仅存在于当前 DOM 中的归属条目
            domEntryByUid.forEach((domInfo, uid) => {
                if (!seenUids.has(uid)) {
                    seenUids.add(uid);
                    targetEntries.push({ uid, domEl: domInfo.el, enabled: domInfo.enabled });
                }
            });

            const totalCount = targetEntries.length + domEntriesWithoutUid.length;
            if (totalCount === 0) {
                if (typeof triggerSlash === 'function') {
                    triggerSlash('/echo severity=info 当前分组暂无可开关的条目。');
                }
                return;
            }

            const enabledCount = targetEntries.filter(item => item.enabled).length
                + domEntriesWithoutUid.filter(item => item.enabled).length;

            // 只要组内存在开启的条目，就一键全部关闭；全部已关闭时，一键全部开启
            const shouldDisable = enabledCount > 0;
            const actionLabel = shouldDisable ? '关闭' : '开启';

            const entriesToChange = targetEntries.filter(item => item.enabled === shouldDisable);
            const domNoUidToChange = domEntriesWithoutUid.filter(item => item.enabled === shouldDisable);

            // 优先通道：若待切换条目全部位于当前页面 DOM 中，直接触发原生开关，不引发整表重建与闪屏
            const allChangesInDom = entriesToChange.every(item => item.domEl);
            let handledNatively = false;

            if (allChangesInDom && (entriesToChange.length > 0 || domNoUidToChange.length > 0)) {
                suppressRefreshUntil = Date.now() + 2500;
                fastRestoreUntil = Date.now() + 2500;
                const domTargets = [
                    ...entriesToChange.map(item => item.domEl),
                    ...domNoUidToChange.map(item => item.el)
                ];
                domTargets.forEach(el => syncEntryDomSwitchState(el, shouldDisable, true));
                if (domTargets.every(el => isEntryEnabled(el) === !shouldDisable)) {
                    handledNatively = true;
                }
            }

            // 降级通道：存在跨分页条目或原生点击未完全生效时，执行原子批量写入并启用防闪烁保护
            if (!handledNatively) {
                if (wbName && entriesToChange.length > 0) {
                    enableReloadGuard();
                    isUpdating = true;
                    try {
                        domEntries.forEach(el => syncEntryDomSwitchState(el, shouldDisable, false));
                        refreshSingleGroupSwitchAndBadge(container, category, domEntries, true);
                        optimisticApplied = true;
                    } finally {
                        isUpdating = false;
                    }

                    const uidsToChange = entriesToChange.map(item => item.uid);
                    const saved = await batchSetEntriesDisableState(wbName, uidsToChange, shouldDisable);
                    if (!saved) {
                        domEntries.forEach(el => syncEntryDomSwitchState(el, shouldDisable, true));
                    }
                } else if (!wbName && domEntries.length > 0) {
                    domEntries.forEach(el => syncEntryDomSwitchState(el, shouldDisable, true));
                }

                if (domNoUidToChange.length > 0) {
                    domNoUidToChange.forEach(item => syncEntryDomSwitchState(item.el, shouldDisable, true));
                }
            }

            if (typeof triggerSlash === 'function') {
                const changedCount = entriesToChange.length + domNoUidToChange.length;
                triggerSlash(`/echo severity=success 已一键${actionLabel}分组“${escapeForST(category)}”内的全部条目（共更新 ${changedCount || totalCount} 条）。`);
            }
        } catch (err) {
            // 写入异常时回滚乐观更新的 DOM 开关样式
            if (optimisticApplied) {
                isUpdating = true;
                try {
                    prevDomEnabledSnapshot.forEach((wasEnabled, el) => {
                        if (el && el.isConnected) {
                            syncEntryDomSwitchState(el, !wasEnabled, false);
                        }
                    });
                } finally {
                    isUpdating = false;
                }
            }
            console.error('[世界书折叠器] 一键开关组内条目失败：', err);
            if (typeof triggerSlash === 'function') {
                triggerSlash('/echo severity=error 批量切换组内条目开关时出错，请检查控制台日志。');
            }
        } finally {
            isBatchSwitchingEntries = false;
            const latestContainer = getEntriesContainer();
            const hasHeader = latestContainer && latestContainer.querySelector('.' + HEADER_CLASS);
            const domStillConnected = domEntries.every(el => el.isConnected);
            if (!hasHeader || !domStillConnected) {
                if (debounceTimer) clearTimeout(debounceTimer);
                renderFolders();
                if (latestContainer) latestContainer.classList.remove('st-wi-reloading');
                restoreSavedScroll();
            } else {
                if (latestContainer) latestContainer.classList.remove('st-wi-reloading');
                refreshSingleGroupSwitchAndBadge(latestContainer, category, domEntries, false);
            }
            if (container && container.isConnected) {
                container.classList.remove('st-wi-reloading');
            }
            if (lockedMinHeight) {
                setTimeout(() => {
                    if (container && container.isConnected) {
                        container.style.minHeight = prevMinHeight;
                    }
                    savedScrollState = null;
                }, 180);
            } else if (usedReloadGuard) {
                savedScrollState = null;
            }
        }
    }

    // 重命名指定分组（同步迁移组内条目映射、顺序、折叠与开关快照）
    function renameGroup(oldName, newName) {
        const trimmed = (newName || '').trim();
        if (!trimmed || trimmed === oldName) return false;

        if (trimmed.includes('默认')) {
            if (typeof triggerSlash === 'function') {
                triggerSlash('/echo severity=warning 分组名称不能包含“默认”字样，请换一个名称。');
            }
            return false;
        }

        const existingGroups = new Set([
            ...customGroups,
            ...groupOrder,
            ...Object.values(customGroupMap)
        ]);
        if (existingGroups.has(trimmed)) {
            if (typeof triggerSlash === 'function') {
                triggerSlash(`/echo severity=warning 分组“${escapeForST(trimmed)}”已存在，请使用其他名称。`);
            }
            return false;
        }

        if (customGroups.includes(oldName)) {
            customGroups = customGroups.map(g => g === oldName ? trimmed : g);
        } else {
            customGroups.push(trimmed);
        }

        if (groupOrder.includes(oldName)) {
            groupOrder = groupOrder.map(g => g === oldName ? trimmed : g);
        } else {
            groupOrder.unshift(trimmed);
        }

        Object.keys(customGroupMap).forEach(key => {
            if (customGroupMap[key] === oldName) {
                customGroupMap[key] = trimmed;
            }
        });

        if (Object.prototype.hasOwnProperty.call(collapsedState, oldName)) {
            collapsedState[trimmed] = collapsedState[oldName];
            delete collapsedState[oldName];
        }
        if (Object.prototype.hasOwnProperty.call(disabledGroups, oldName)) {
            disabledGroups[trimmed] = disabledGroups[oldName];
            delete disabledGroups[oldName];
        }
        if (Object.prototype.hasOwnProperty.call(groupDisabledSnapshots, oldName)) {
            groupDisabledSnapshots[trimmed] = groupDisabledSnapshots[oldName];
            delete groupDisabledSnapshots[oldName];
        }
        syncCurrentWorldBookToCache();
        markUnsaved();
        renderFolders();

        if (typeof triggerSlash === 'function') {
            triggerSlash(`/echo severity=success 已将分组“${escapeForST(oldName)}”重命名为“${escapeForST(trimmed)}”（已自动保存）。`);
        }
        return true;
    }

    // 在分组标题栏上原地开启重命名输入框
    function startInlineRename(header, category) {
        const titleEl = header.querySelector('.group-title');
        if (!titleEl || header.querySelector('.group-rename-input')) return;

        const input = targetDoc.createElement('input');
        input.type = 'text';
        input.className = 'group-rename-input';
        input.value = category;
        input.setAttribute('aria-label', '重命名分组');

        titleEl.style.display = 'none';
        titleEl.parentElement.insertBefore(input, titleEl.nextSibling);

        let finished = false;
        const cleanup = () => {
            if (input.parentNode) input.remove();
            titleEl.style.display = '';
        };

        const commit = () => {
            if (finished) return;
            finished = true;
            const nextName = input.value.trim();
            cleanup();
            if (nextName && nextName !== category) {
                renameGroup(category, nextName);
            }
        };

        const cancel = () => {
            if (finished) return;
            finished = true;
            cleanup();
        };

        ['click', 'mousedown', 'touchstart'].forEach(evtName => {
            input.addEventListener(evtName, (e) => e.stopPropagation());
        });

        input.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Enter') {
                e.preventDefault();
                commit();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                cancel();
            }
        });

        input.addEventListener('blur', () => {
            commit();
        });

        input.focus();
        input.select();
    }

    // 删除指定分组（仅移除分组映射，不删除世界书条目本身）
    function deleteGroup(category) {
        if (disabledGroups[category] && Array.isArray(groupDisabledSnapshots[category]) && groupDisabledSnapshots[category].length > 0) {
            restoreLegacyDisabledSnapshot(getCurrentWorldBookName(), [...groupDisabledSnapshots[category]]);
        }
        customGroups = customGroups.filter(g => g !== category);
        groupOrder = groupOrder.filter(g => g !== category);
        delete collapsedState[category];
        delete disabledGroups[category];
        delete groupDisabledSnapshots[category];
        Object.keys(customGroupMap).forEach(key => {
            if (customGroupMap[key] === category) {
                delete customGroupMap[key];
            }
        });
        syncCurrentWorldBookToCache();
        markUnsaved();
        clusterEntriesByCategory();
        if (typeof triggerSlash === 'function') {
            triggerSlash(`/echo severity=info 已移除分组“${category}”，组内条目已移回未分组（已自动保存）。`);
        }
    }

    // 6. 按分类聚拢条目（当同类条目在列表中分散时一键归拢）
    function clusterEntriesByCategory(silent = false) {
        const container = getEntriesContainer();
        if (!container) return;

        isUpdating = true;
        try {
            // 先移除所有现有的分组头
            container.querySelectorAll('.' + HEADER_CLASS).forEach(el => el.remove());

            const entries = getEntryElements(container);
            if (entries.length === 0) return;

            // 按照分类首次出现的顺序进行分组聚拢，保持组内原有相对顺序
            const categoryOrder = [];
            const categoryMap = new Map();

            entries.forEach(entry => {
                const title = getEntryTitle(entry);
                const cat = extractCategory(title, entry);
                if (!categoryMap.has(cat)) {
                    categoryMap.set(cat, []);
                    categoryOrder.push(cat);
                }
                categoryMap.get(cat).push(entry);
            });

            // 优先将默认分组固定在顶部，其余分组遵循已保存的 groupOrder
            categoryOrder.sort((a, b) => {
                const isADefault = a.includes('默认');
                const isBDefault = b.includes('默认');
                if (isADefault && !isBDefault) return -1;
                if (!isADefault && isBDefault) return 1;
                const idxA = groupOrder.indexOf(a);
                const idxB = groupOrder.indexOf(b);
                if (idxA !== -1 && idxB !== -1) return idxA - idxB;
                if (idxA !== -1) return -1;
                if (idxB !== -1) return 1;
                return 0;
            });
            groupOrder = [...categoryOrder];

            // 重新依序追加 DOM 节点
            const fragment = targetDoc.createDocumentFragment();
            categoryOrder.forEach(cat => {
                const groupEntries = categoryMap.get(cat);
                groupEntries.forEach(entry => fragment.appendChild(entry));
            });
            container.appendChild(fragment);
        } finally {
            isUpdating = false;
            renderFolders();
        }
    }

    // 7. 核心渲染函数：原地生成分组折叠栏
    function renderFolders() {
        if (isUpdating) return;
        const container = getEntriesContainer();
        if (!container) return;

        loadConfigFromWorldBook(container);

        const entries = getEntryElements(container);
        if (entries.length === 0) {
            if (isSavingConfig || Date.now() < fastRestoreUntil) return;
            const oldToolbar = targetDoc.getElementById(TOOLBAR_ID);
            if (oldToolbar) oldToolbar.remove();
            container.querySelectorAll('.' + HEADER_CLASS).forEach(el => el.remove());
            return;
        }

        isUpdating = true;
        try {
            ensureToolbar(container);

            // 移除旧的分组头
            container.querySelectorAll('.' + HEADER_CLASS).forEach(el => el.remove());

            // 统计每个分类的总条目数与启用条目数，并给每个条目打上分类属性
            const categoryCounts = {};
            const categoryEnabledCounts = {};
            const discoveredOrder = [];
            entries.forEach(entry => {
                const title = getEntryTitle(entry);
                const cat = extractCategory(title, entry);
                entry.dataset.wiCategory = cat;
                entry.dataset.wiTitle = title.toLowerCase();
                categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
                if (isEntryEnabled(entry)) {
                    categoryEnabledCounts[cat] = (categoryEnabledCounts[cat] || 0) + 1;
                }

                // 批量模式下为每个条目注入或移除复选框
                if (isToolbarExpanded && isBatchMode) {
                    ensureEntryCheckbox(entry);
                } else {
                    const cbWrap = entry.querySelector('.' + CHECKBOX_CLASS);
                    if (cbWrap) cbWrap.remove();
                }
                if (!discoveredOrder.includes(cat)) {
                    discoveredOrder.push(cat);
                }
                if (typeof collapsedState[cat] === 'undefined') {
                    collapsedState[cat] = false; // 默认展开
                }
            });

            if (groupOrder.length === 0) {
                groupOrder = discoveredOrder;
            }

            // 检查同类条目是否连续，且默认分组位于最顶部，若不满足则自动聚拢排序
            let needsReorder = false;
            const seenCats = new Set();
            let prevCat = null;
            let seenNonDefault = false;
            for (const entry of entries) {
                const cat = entry.dataset.wiCategory;
                if (cat.includes('默认')) {
                    if (seenNonDefault) {
                        needsReorder = true;
                        break;
                    }
                } else {
                    seenNonDefault = true;
                }
                if (cat !== prevCat) {
                    if (seenCats.has(cat)) {
                        needsReorder = true;
                        break;
                    }
                    seenCats.add(cat);
                    prevCat = cat;
                }
            }

            let orderedEntries = entries;
            if (needsReorder) {
                const categoryMap = new Map();
                const categoryOrder = [];
                entries.forEach(entry => {
                    const cat = entry.dataset.wiCategory;
                    if (!categoryMap.has(cat)) {
                        categoryMap.set(cat, []);
                        categoryOrder.push(cat);
                    }
                    categoryMap.get(cat).push(entry);
                });
                categoryOrder.sort((a, b) => {
                    const isADefault = a.includes('默认');
                    const isBDefault = b.includes('默认');
                    if (isADefault && !isBDefault) return -1;
                    if (!isADefault && isBDefault) return 1;
                    const idxA = groupOrder.indexOf(a);
                    const idxB = groupOrder.indexOf(b);
                    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
                    if (idxA !== -1) return -1;
                    if (idxB !== -1) return 1;
                    return 0;
                });
                const fragment = targetDoc.createDocumentFragment();
                orderedEntries = [];
                categoryOrder.forEach(cat => {
                    categoryMap.get(cat).forEach(entry => {
                        fragment.appendChild(entry);
                        orderedEntries.push(entry);
                    });
                });
                container.appendChild(fragment);
            }

            // 记录已插入的分组头，严格避免重复分组
            const insertedHeaders = new Set();
            const headerMap = new Map();

            // 先遍历已聚拢的条目：每个分类只插入一次标题栏（默认分组位于最顶部）
            orderedEntries.forEach(entry => {
                const cat = entry.dataset.wiCategory;
                if (!insertedHeaders.has(cat)) {
                    insertedHeaders.add(cat);
                    const header = createGroupHeader(cat, categoryCounts[cat], categoryEnabledCounts[cat] || 0);
                    container.insertBefore(header, entry);
                    headerMap.set(cat, header);
                }
            });

            // 再按顺序渲染暂无条目的自定义空分组，确保始终位于默认分组之后
            const orderedEmptyGroups = customGroups.filter(cat => !categoryCounts[cat]);
            orderedEmptyGroups.sort((a, b) => {
                const idxA = groupOrder.indexOf(a);
                const idxB = groupOrder.indexOf(b);
                if (idxA !== -1 && idxB !== -1) return idxA - idxB;
                if (idxA !== -1) return -1;
                if (idxB !== -1) return 1;
                return 0;
            });
            const nonDefaultOrder = Array.from(new Set([...groupOrder, ...discoveredOrder])).filter(c => !c.includes('默认'));
            orderedEmptyGroups.forEach(cat => {
                if (!insertedHeaders.has(cat)) {
                    insertedHeaders.add(cat);
                    const emptyHeader = createGroupHeader(cat, 0, 0);
                    const myIdx = nonDefaultOrder.indexOf(cat);
                    let nextHeader = null;
                    if (myIdx !== -1) {
                        for (let i = myIdx + 1; i < nonDefaultOrder.length; i++) {
                            const candidate = headerMap.get(nonDefaultOrder[i]);
                            if (candidate && candidate.parentNode === container) {
                                nextHeader = candidate;
                                break;
                            }
                        }
                    } else {
                        for (const c of nonDefaultOrder) {
                            const candidate = headerMap.get(c);
                            if (candidate && candidate.parentNode === container) {
                                nextHeader = candidate;
                                break;
                            }
                        }
                    }
                    if (nextHeader) {
                        container.insertBefore(emptyHeader, nextHeader);
                    } else {
                        container.appendChild(emptyHeader);
                    }
                    headerMap.set(cat, emptyHeader);
                }
            });

            applyVisibilityAndHeaders();
        } finally {
            // 延迟释放锁，避免自身 DOM 操作立即触发 MutationObserver 死循环
            setTimeout(() => { isUpdating = false; }, 50);
        }
    }

    // 统一更新分组徽章文案（启用数/总数）与色标状态
    function updateBadgeElement(badgeEl, enabledCount, totalCount, isGroupDisabled) {
        if (!badgeEl) return;
        badgeEl.textContent = `${enabledCount}/${totalCount}`;
        badgeEl.classList.remove('badge-all-on', 'badge-partial', 'badge-all-off');
        if (totalCount > 0 && enabledCount === totalCount) {
            badgeEl.classList.add('badge-all-on');
        } else if (enabledCount > 0) {
            badgeEl.classList.add('badge-partial');
        } else {
            badgeEl.classList.add('badge-all-off');
        }
        const mutedNote = isGroupDisabled ? '（当前分组总开关已关闭，暂不发送给 AI）' : '';
        badgeEl.title = totalCount === 0
            ? '当前分组暂无条目'
            : `已启用 ${enabledCount} / 共 ${totalCount} 条${mutedNote}`;
    }

    // 复位单个或全部删除按钮的二次确认状态
    function resetDeleteConfirm(btn) {
        if (!btn) return;
        if (btn._confirmTimer) {
            clearTimeout(btn._confirmTimer);
            btn._confirmTimer = null;
        }
        btn.classList.remove('confirming');
        btn.dataset.confirming = 'false';
        btn.title = '移除此分组（组内条目将恢复默认归类，不会被删除）';
        btn.innerHTML = '<i class="fa-solid fa-trash-can"></i>';
    }

    function resetAllDeleteConfirms(exceptBtn = null) {
        targetDoc.querySelectorAll('.' + HEADER_CLASS + ' .group-delete-btn.confirming').forEach(btn => {
            if (btn !== exceptBtn) resetDeleteConfirm(btn);
        });
    }

    // 创建单个分组折叠栏 DOM
    function createGroupHeader(category, totalCount, enabledCount = 0) {
        const header = targetDoc.createElement('div');
        header.className = HEADER_CLASS;
        header.dataset.wiCategory = category;
        if (collapsedState[category]) {
            header.classList.add('is-collapsed');
        }

        const isDefaultGroup = category.includes('默认');
        const isGroupDisabled = !!disabledGroups[category];
        if (isGroupDisabled) {
            header.classList.add('is-group-disabled');
        }
        header.innerHTML = `
            <div class="group-left">
                ${!isDefaultGroup ? '<span class="group-drag-handle" title="按住拖动以调整分组顺序"><i class="fa-solid fa-grip-vertical"></i></span>' : ''}
                <i class="fa-solid fa-chevron-down group-arrow"></i>
                <i class="fa-regular fa-folder-open group-icon" style="opacity:0.85;"></i>
                <span class="group-title"></span>
            </div>
            <div class="group-right">
                <span class="group-badge"></span>
                <span class="group-entries-switch-btn" title="一键开启或关闭此分组内的全部条目">
                    <i class="fa-solid fa-power-off"></i>
                </span>
                <span class="group-toggle-btn" title="${isGroupDisabled ? '当前分组已关闭（组内条目保持原开关，但不会发送给 AI），点击恢复发送' : '点击关闭此分组（组内条目保持原开关，发送给 AI 时统一屏蔽）'}">
                    <i class="fa-solid ${isGroupDisabled ? 'fa-toggle-off' : 'fa-toggle-on'}"></i>
                </span>
                ${!isDefaultGroup ? '<span class="group-rename-btn" title="重命名此分组"><i class="fa-solid fa-pen"></i></span>' : ''}
                ${!isDefaultGroup ? '<span class="group-delete-btn" title="移除此分组（组内条目将恢复默认归类，不会被删除）"><i class="fa-solid fa-trash-can"></i></span>' : ''}
            </div>
        `;
        header.querySelector('.group-title').textContent = category;
        updateBadgeElement(header.querySelector('.group-badge'), enabledCount, totalCount, isGroupDisabled);
        updateGroupEntriesSwitchButton(header.querySelector('.group-entries-switch-btn'), enabledCount, totalCount);

        const dragHandle = header.querySelector('.group-drag-handle');
        if (dragHandle) {
            bindGroupDragHandle(header, dragHandle, category);
        }

        const entriesSwitchBtn = header.querySelector('.group-entries-switch-btn');
        if (entriesSwitchBtn) {
            entriesSwitchBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                resetAllDeleteConfirms();
                toggleAllEntriesInGroup(category, entriesSwitchBtn);
            });
        }

        const toggleBtn = header.querySelector('.group-toggle-btn');
        if (toggleBtn) {
            toggleBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                resetAllDeleteConfirms();
                toggleGroupEnabled(category);
            });
        }

        const renameBtn = header.querySelector('.group-rename-btn');
        if (renameBtn) {
            renameBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                resetAllDeleteConfirms();
                startInlineRename(header, category);
            });
        }

        const delBtn = header.querySelector('.group-delete-btn');
        if (delBtn) {
            delBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (delBtn.dataset.confirming === 'true') {
                    resetDeleteConfirm(delBtn);
                    deleteGroup(category);
                    return;
                }
                resetAllDeleteConfirms(delBtn);
                delBtn.dataset.confirming = 'true';
                delBtn.classList.add('confirming');
                delBtn.title = '再次点击确认移除此分组（不删除条目），4秒后自动取消';
                delBtn.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> 确认移除?';
                delBtn._confirmTimer = setTimeout(() => {
                    resetDeleteConfirm(delBtn);
                }, 4000);
            });
        }

        header.addEventListener('click', (e) => {
            e.stopPropagation();
            if (delBtn && delBtn.dataset.confirming === 'true') {
                resetDeleteConfirm(delBtn);
                return;
            }
            resetAllDeleteConfirms();
            const isNowCollapsed = !collapsedState[category];
            collapsedState[category] = isNowCollapsed;
            applyVisibilityAndHeaders();
            markUnsaved();
        });

        return header;
    }

    // 调整分组顺序并刷新列表
    function reorderGroup(sourceCat, targetCat, insertAfter) {
        if (!sourceCat || !targetCat || sourceCat === targetCat) return;
        const container = getEntriesContainer();
        if (!container) return;

        // 基于当前界面上所有非默认分组头的顺序构建基准列表
        const currentNonDefault = Array.from(container.querySelectorAll('.' + HEADER_CLASS))
            .map(h => h.dataset.wiCategory)
            .filter(c => c && !c.includes('默认'));

        const merged = Array.from(new Set([
            ...currentNonDefault,
            ...groupOrder.filter(c => !c.includes('默认')),
            ...customGroups.filter(c => !c.includes('默认'))
        ]));

        const fromIdx = merged.indexOf(sourceCat);
        if (fromIdx === -1) return;
        merged.splice(fromIdx, 1);

        let toIdx = merged.indexOf(targetCat);
        if (toIdx === -1) {
            merged.push(sourceCat);
        } else {
            merged.splice(insertAfter ? toIdx + 1 : toIdx, 0, sourceCat);
        }

        const defaultGroups = groupOrder.filter(c => c.includes('默认'));
        groupOrder = [...defaultGroups, ...merged];
        customGroups = merged.filter(c => customGroups.includes(c));

        markUnsaved();
        clusterEntriesByCategory();
    }

    // 为分组标题栏绑定跨端拖拽排序事件（兼容鼠标与手机触摸）
    function bindGroupDragHandle(header, handle, category) {
        let dragTargetHeader = null;
        let dragInsertAfter = false;
        let rafId = null;

        const clearIndicators = () => {
            const container = getEntriesContainer();
            if (!container) return;
            container.querySelectorAll('.' + HEADER_CLASS).forEach(h => {
                h.classList.remove('drag-over-before', 'drag-over-after');
            });
        };

        const updateDropTarget = (clientY) => {
            const container = getEntriesContainer();
            if (!container) return;

            const sortableHeaders = Array.from(container.querySelectorAll('.' + HEADER_CLASS))
                .filter(h => h !== header && h.dataset.wiCategory && !h.dataset.wiCategory.includes('默认'));

            clearIndicators();
            dragTargetHeader = null;

            for (const h of sortableHeaders) {
                const rect = h.getBoundingClientRect();
                if (clientY >= rect.top - 12 && clientY <= rect.bottom + 12) {
                    dragTargetHeader = h;
                    dragInsertAfter = clientY > rect.top + rect.height / 2;
                    h.classList.add(dragInsertAfter ? 'drag-over-after' : 'drag-over-before');
                    return;
                }
            }

            if (sortableHeaders.length > 0) {
                const firstRect = sortableHeaders[0].getBoundingClientRect();
                const lastHeader = sortableHeaders[sortableHeaders.length - 1];
                const lastRect = lastHeader.getBoundingClientRect();
                if (clientY < firstRect.top) {
                    dragTargetHeader = sortableHeaders[0];
                    dragInsertAfter = false;
                    dragTargetHeader.classList.add('drag-over-before');
                } else if (clientY > lastRect.bottom) {
                    dragTargetHeader = lastHeader;
                    dragInsertAfter = true;
                    dragTargetHeader.classList.add('drag-over-after');
                }
            }
        };

        const onStart = (e) => {
            e.stopPropagation();
            e.preventDefault();
            header.classList.add('is-dragging');
            dragTargetHeader = null;

            const onMove = (moveEvt) => {
                moveEvt.preventDefault();
                const pt = moveEvt.type.includes('touch') ? moveEvt.touches[0] : moveEvt;
                if (!pt) return;
                if (rafId) cancelAnimationFrame(rafId);
                rafId = requestAnimationFrame(() => updateDropTarget(pt.clientY));
            };

            const onEnd = () => {
                targetDoc.removeEventListener('mousemove', onMove);
                targetDoc.removeEventListener('touchmove', onMove);
                targetDoc.removeEventListener('mouseup', onEnd);
                targetDoc.removeEventListener('touchend', onEnd);
                if (rafId) cancelAnimationFrame(rafId);

                header.classList.remove('is-dragging');
                clearIndicators();

                if (dragTargetHeader && dragTargetHeader.dataset.wiCategory) {
                    reorderGroup(category, dragTargetHeader.dataset.wiCategory, dragInsertAfter);
                }
                dragTargetHeader = null;
            };

            targetDoc.addEventListener('mousemove', onMove, { passive: false });
            targetDoc.addEventListener('touchmove', onMove, { passive: false });
            targetDoc.addEventListener('mouseup', onEnd);
            targetDoc.addEventListener('touchend', onEnd);
        };

        handle.addEventListener('click', (e) => e.stopPropagation());
        handle.addEventListener('mousedown', onStart);
        handle.addEventListener('touchstart', onStart, { passive: false });
    }

    // 根据当前的折叠状态与搜索词，更新所有条目和标题栏的显隐、层级引导线与状态徽章
    function applyVisibilityAndHeaders() {
        const container = getEntriesContainer();
        if (!container) return;

        isUpdating = true;
        try {
            const entries = getEntryElements(container);
            const headers = Array.from(container.querySelectorAll('.' + HEADER_CLASS));
            const statsByCat = {};
            const lastVisibleByCat = {};

            // 更新条目显隐、视觉缩进引导线与分组关闭状态标识，并实时统计启用数
            entries.forEach(entry => {
                const cat = entry.dataset.wiCategory || '未分组（默认）';
                const title = entry.dataset.wiTitle || '';
                const isCollapsed = !!collapsedState[cat];
                const isGroupDisabled = !!disabledGroups[cat];
                const isDefaultGroup = cat.includes('默认');

                if (!statsByCat[cat]) statsByCat[cat] = { total: 0, enabled: 0 };
                statsByCat[cat].total++;
                if (isEntryEnabled(entry)) {
                    statsByCat[cat].enabled++;
                }

                // 分组关闭时统一标记柔和样式，同时保持条目自身客观开关不动
                entry.classList.toggle('st-wi-entry-group-muted', isGroupDisabled);
                // 已归组条目附加树形缩进与左侧细竖引导线
                entry.classList.toggle('st-wi-entry-grouped', !isDefaultGroup);
                entry.classList.remove('st-wi-entry-group-last');

                // 搜索过滤判断
                let matchesSearch = true;
                if (currentSearchQuery) {
                    matchesSearch = title.includes(currentSearchQuery) || cat.toLowerCase().includes(currentSearchQuery);
                }

                // 如果正在搜索，只要匹配搜索词就强制显示；如果未搜索，则遵循分类折叠状态
                const shouldHide = currentSearchQuery ? !matchesSearch : isCollapsed;
                entry.classList.toggle(HIDDEN_CLASS, shouldHide);

                if (!shouldHide) {
                    lastVisibleByCat[cat] = entry;
                }
            });

            // 为每个分组当前可见的末尾条目增加底部留白，强化文件夹包裹边界
            Object.values(lastVisibleByCat).forEach(lastEntry => {
                if (lastEntry) lastEntry.classList.add('st-wi-entry-group-last');
            });

            // 更新标题栏折叠态、开关态与启用数/总数徽章
            headers.forEach(header => {
                const cat = header.dataset.wiCategory;
                const isCollapsed = !!collapsedState[cat];
                const isGroupDisabled = !!disabledGroups[cat];
                const stat = statsByCat[cat] || { total: 0, enabled: 0 };

                header.classList.toggle('is-collapsed', isCollapsed);
                header.classList.toggle('is-group-disabled', isGroupDisabled);
                const icon = header.querySelector('.group-icon');
                if (icon) {
                    icon.className = isCollapsed
                        ? 'fa-solid fa-folder group-icon'
                        : 'fa-regular fa-folder-open group-icon';
                }
                const toggleBtn = header.querySelector('.group-toggle-btn');
                if (toggleBtn) {
                    toggleBtn.title = isGroupDisabled
                        ? '当前分组已关闭（组内条目保持原开关，但不会发送给 AI），点击恢复发送'
                        : '点击关闭此分组（组内条目保持原开关，发送给 AI 时统一屏蔽）';
                    const toggleIcon = toggleBtn.querySelector('i');
                    if (toggleIcon) {
                        toggleIcon.className = isGroupDisabled
                            ? 'fa-solid fa-toggle-off'
                            : 'fa-solid fa-toggle-on';
                    }
                }
                updateBadgeElement(header.querySelector('.group-badge'), stat.enabled, stat.total, isGroupDisabled);
                if (!isBatchSwitchingEntries) {
                    updateGroupEntriesSwitchButton(header.querySelector('.group-entries-switch-btn'), stat.enabled, stat.total);
                }
            });
        } finally {
            setTimeout(() => { isUpdating = false; }, 30);
        }
    }

    // 防抖调度渲染
    function scheduleRender(delay = 120) {
        if (isUpdating) return;
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            renderFolders();
        }, delay);
    }

    // 8. 启动 DOM 监听器，自动感应世界书切换与条目加载
    function startObserver() {
        if (listObserver) listObserver.disconnect();

        listObserver = new MutationObserver((mutations) => {
            if (isUpdating) return;
            const inFastRestore = isSavingConfig || isBatchSwitchingEntries || Date.now() < fastRestoreUntil;
            let shouldUpdate = false;

            for (const m of mutations) {
                // 忽略我们自己插入的节点变动
                const added = Array.from(m.addedNodes);
                const removed = Array.from(m.removedNodes);
                const hasWorldEntryChange = [...added, ...removed].some(node => {
                    if (node.nodeType !== 1) return false;
                    if (
                        node.classList.contains(HEADER_CLASS)
                        || node.classList.contains(CHECKBOX_CLASS)
                        || node.id === TOOLBAR_ID
                        || node.id === BATCH_BAR_ID
                    ) return false;
                    return node.classList.contains('world_entry')
                        || node.id === 'world_popup_entries_list'
                        || (node.querySelector && node.querySelector('.world_entry'));
                });

                if (hasWorldEntryChange) {
                    shouldUpdate = true;
                    break;
                }
            }

            if (shouldUpdate) {
                if (inFastRestore) {
                    const container = getEntriesContainer();
                    if (container && getEntryElements(container).length > 0 && !container.querySelector('.' + HEADER_CLASS)) {
                        if (debounceTimer) clearTimeout(debounceTimer);
                        renderFolders();
                        container.classList.remove('st-wi-reloading');
                        restoreSavedScroll();
                        return;
                    }
                    if (isBatchSwitchingEntries) return;
                }
                scheduleRender(180);
            }
        });

        listObserver.observe(targetDoc.body, {
            childList: true,
            subtree: true
        });
    }

    // 8.5 非侵入式发送拦截引擎（不改动条目客观开启状态，发送给 AI 前统一屏蔽关闭分组内的条目）
    function getSTContext() {
        try {
            return targetWindow.SillyTavern?.getContext?.() || null;
        } catch (e) {
            return null;
        }
    }

    function escapeRegExp(str) {
        return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function substituteTextMacros(rawText) {
        if (!rawText || typeof rawText !== 'string') return '';
        const ctx = getSTContext();
        if (ctx && typeof ctx.substituteParams === 'function') {
            try {
                return ctx.substituteParams(rawText);
            } catch (e) {}
        }
        // 降级替换常见基础宏
        let res = rawText;
        if (ctx) {
            if (typeof ctx.name1 === 'string') {
                res = res.replace(/\{\{user\}\}/gi, ctx.name1);
            }
            if (typeof ctx.name2 === 'string') {
                res = res.replace(/\{\{char\}\}/gi, ctx.name2);
            }
        }
        return res;
    }

    function buildDynamicMacroRegex(rawText) {
        if (!rawText || !/\{\{[^}]+\}\}/.test(rawText)) return null;
        const normalized = rawText.replace(/\r\n/g, '\n').trim();
        // 拆出宏占位符，保留静态片段（对静态片段先替换稳定的 {{user}}/{{char}}）
        const dynamicMacroPattern = /\{\{(?:random|pick|roll|getvar|get_global_variable|get_character_variable|get_chat_variable|get_message_variable|format_[^}]+|time|date|weekday|idle_duration|lastMessageId|currentSwipeId)[^}]*\}\}/gi;
        if (!dynamicMacroPattern.test(normalized)) return null;

        const parts = normalized.split(dynamicMacroPattern);
        const staticLen = parts.reduce((sum, p) => sum + p.trim().length, 0);
        // 静态锚点过短时不使用模糊正则，避免误伤其他文本
        if (staticLen < 6) return null;

        const pattern = parts
            .map(p => escapeRegExp(substituteTextMacros(p)))
            .join('[\\s\\S]*?');
        try {
            return new RegExp(pattern);
        } catch (e) {
            return null;
        }
    }

    function getActiveWorldBookNames() {
        const names = new Set();
        const editorWb = getCurrentWorldBookName();
        if (editorWb) names.add(editorWb);

        // 全局选中的世界书
        const globalSelect = targetDoc.getElementById('world_info');
        if (globalSelect && globalSelect.selectedOptions) {
            Array.from(globalSelect.selectedOptions).forEach(opt => {
                const n = (opt.textContent || '').trim();
                if (n) names.add(n);
            });
        }

        // 酒馆助手世界书 API（特性检测）
        try {
            if (typeof getGlobalWorldbookNames === 'function') {
                const gList = getGlobalWorldbookNames();
                if (Array.isArray(gList)) gList.forEach(n => n && names.add(String(n)));
            }
        } catch (e) {}
        try {
            if (typeof getCharWorldbookNames === 'function') {
                const charBooks = getCharWorldbookNames('current');
                if (charBooks && typeof charBooks === 'object') {
                    if (charBooks.primary) names.add(String(charBooks.primary));
                    if (Array.isArray(charBooks.additional)) {
                        charBooks.additional.forEach(n => n && names.add(String(n)));
                    }
                }
            }
        } catch (e) {}

        // SillyTavern 上下文（角色绑定世界书与聊天绑定世界书）
        const ctx = getSTContext();
        if (ctx) {
            const charObj = Array.isArray(ctx.characters) ? ctx.characters[ctx.characterId] : null;
            const primaryWorld = charObj?.data?.extensions?.world;
            if (primaryWorld) names.add(String(primaryWorld));
            const chatWorld = ctx.chatMetadata?.world_info;
            if (chatWorld) names.add(String(chatWorld));
        }

        return Array.from(names);
    }

    async function loadWorldBookConfigToCache(wbName, force = false) {
        if (!wbName) return;
        if (wbName === loadedWorldBookName && hasUnsavedChanges && !force) {
            syncCurrentWorldBookToCache();
            return;
        }
        if (!force && wbConfigCache.has(wbName)) return;

        // 1. 优先从三层零污染存储（extensionSettings / 角色卡 extensions / localStorage）同步读取
        const zeroCfg = readZeroPollutionConfig(wbName);
        if (hasMeaningfulConfig(zeroCfg)) {
            wbConfigCache.set(wbName, {
                disabledGroups: (zeroCfg && zeroCfg.disabledGroups) ? { ...zeroCfg.disabledGroups } : {},
                customGroupMap: (zeroCfg && zeroCfg.customGroupMap) ? { ...zeroCfg.customGroupMap } : {}
            });
            return;
        }

        // 2. 向后兼容：若尚未迁移过，检查旧版 __WI_FOLDER_CONFIG__ 并自动迁移到零污染存储
        try {
            if (typeof getWorldbook === 'function') {
                const entries = await getWorldbook(wbName);
                if (Array.isArray(entries)) {
                    const cfgEntry = entries.find(e => ((e.name || e.comment || '') + '').trim() === CONFIG_ENTRY_NAME);
                    const parsed = cfgEntry && cfgEntry.content ? parseConfigPayload(cfgEntry.content) : null;
                    if (parsed) {
                        writeToExtensionSettings(wbName, parsed);
                        writeToLocalStorage(wbName, parsed);
                    }
                    wbConfigCache.set(wbName, {
                        disabledGroups: (parsed && parsed.disabledGroups) ? { ...parsed.disabledGroups } : {},
                        customGroupMap: (parsed && parsed.customGroupMap) ? { ...parsed.customGroupMap } : {}
                    });
                    return;
                }
            }
        } catch (e) {}

        wbConfigCache.set(wbName, { disabledGroups: {}, customGroupMap: {} });
    }

    async function preloadActiveWorldBookConfigs(force = false) {
        syncCurrentWorldBookToCache();
        const names = getActiveWorldBookNames();
        for (const name of names) {
            await loadWorldBookConfigToCache(name, force);
        }
    }

    function resolveEntryCategoryInConfig(entry, cfg) {
        const uid = entry.uid;
        const comment = ((entry.comment || entry.name || '') + '').trim();
        const map = cfg.customGroupMap || {};
        if (uid !== null && uid !== undefined && uid !== '' && map['uid:' + uid]) {
            return map['uid:' + uid];
        }
        if (comment && map['title:' + comment]) {
            return map['title:' + comment];
        }
        if (comment && map[comment]) {
            return map[comment];
        }
        return '未分组（默认）';
    }

    function isActivatedEntryBlocked(entry) {
        if (!entry || typeof entry !== 'object') return false;
        const comment = ((entry.comment || entry.name || '') + '').trim();
        if (comment === CONFIG_ENTRY_NAME) return true;

        const worldName = (entry.world || '').trim();
        if (worldName) {
            const cfg = wbConfigCache.get(worldName);
            if (!cfg || !cfg.disabledGroups) return false;
            const cat = resolveEntryCategoryInConfig(entry, cfg);
            return !!cfg.disabledGroups[cat];
        }

        // 若旧版事件未携带 entry.world，保守检查当前已缓存的活跃配置
        if (loadedWorldBookName && wbConfigCache.has(loadedWorldBookName)) {
            const cfg = wbConfigCache.get(loadedWorldBookName);
            if (cfg && cfg.disabledGroups) {
                const cat = resolveEntryCategoryInConfig(entry, cfg);
                if (cfg.disabledGroups[cat]) return true;
            }
        }
        return false;
    }

    function buildBlockedDescriptor(entry) {
        const raw = ((entry.content || '') + '').replace(/\r\n/g, '\n').trim();
        if (!raw) return null;

        const sub = substituteTextMacros(raw).replace(/\r\n/g, '\n').trim();
        const variants = [];
        if (sub) variants.push(sub);
        if (raw && raw !== sub) variants.push(raw);

        // 根据世界书插入位置与 role 推断对应聊天消息角色（position 4 为指定深度）
        let targetRole = 'system';
        if (Number(entry.position) === 4) {
            if (Number(entry.role) === 1) targetRole = 'user';
            else if (Number(entry.role) === 2) targetRole = 'assistant';
        }

        return {
            variants,
            dynamicRegex: buildDynamicMacroRegex(raw),
            targetRole,
            maxLen: Math.max(...variants.map(v => v.length))
        };
    }

    function removeBlockWithBoundaries(sourceText, blockText) {
        let text = sourceText;
        let changed = false;

        if (text.trim() === blockText) {
            return { text: '', changed: true };
        }

        let idx = text.indexOf(blockText);
        while (idx !== -1) {
            const beforeChar = idx > 0 ? text[idx - 1] : '';
            const afterPos = idx + blockText.length;
            const afterChar = afterPos < text.length ? text[afterPos] : '';

            if (beforeChar === '\n' && afterChar === '\n') {
                text = text.slice(0, idx - 1) + '\n' + text.slice(afterPos + 1);
            } else if (beforeChar === '\n' && afterPos === text.length) {
                text = text.slice(0, idx - 1);
            } else if (idx === 0 && afterChar === '\n') {
                text = text.slice(afterPos + 1);
            } else {
                text = text.slice(0, idx) + text.slice(afterPos);
            }
            changed = true;
            idx = text.indexOf(blockText);
        }

        return { text, changed };
    }

    function stripBlockedDescriptorFromString(sourceText, descriptor) {
        if (!sourceText || typeof sourceText !== 'string') return { text: sourceText, changed: false };
        let text = sourceText.replace(/\r\n/g, '\n');
        let changed = false;

        for (const variant of descriptor.variants) {
            if (!variant) continue;
            const res = removeBlockWithBoundaries(text, variant);
            if (res.changed) {
                text = res.text;
                changed = true;
                break;
            }
        }

        if (!changed && descriptor.dynamicRegex) {
            const match = text.match(descriptor.dynamicRegex);
            if (match && match[0]) {
                const res = removeBlockWithBoundaries(text, match[0]);
                if (res.changed) {
                    text = res.text;
                    changed = true;
                }
            }
        }

        if (changed) {
            text = text.replace(/\n{3,}/g, '\n\n').trim();
        }
        return { text, changed };
    }

    function stripBlockedEntriesFromChat(chatMessages) {
        if (!Array.isArray(chatMessages) || activeBlockedEntries.length === 0) return;

        // 按内容长度降序处理，避免短条目干扰长条目边界
        const sorted = [...activeBlockedEntries].sort((a, b) => b.maxLen - a.maxLen);
        const emptiedIndexes = new Set();

        for (const desc of sorted) {
            let hit = false;

            const processMessageAt = (index) => {
                const msg = chatMessages[index];
                if (!msg) return false;

                if (typeof msg.content === 'string') {
                    const res = stripBlockedDescriptorFromString(msg.content, desc);
                    if (res.changed) {
                        msg.content = res.text;
                        if (!msg.content.trim()) emptiedIndexes.add(index);
                        return true;
                    }
                } else if (Array.isArray(msg.content)) {
                    let partChanged = false;
                    for (let p = msg.content.length - 1; p >= 0; p--) {
                        const part = msg.content[p];
                        if (part && part.type === 'text' && typeof part.text === 'string') {
                            const res = stripBlockedDescriptorFromString(part.text, desc);
                            if (res.changed) {
                                part.text = res.text;
                                partChanged = true;
                                if (!part.text.trim()) {
                                    msg.content.splice(p, 1);
                                }
                            }
                        }
                    }
                    if (partChanged) {
                        if (msg.content.length === 0) emptiedIndexes.add(index);
                        return true;
                    }
                }
                return false;
            };

            // 第一轮：优先在对应 role 的消息中精准剔除
            for (let i = 0; i < chatMessages.length; i++) {
                const msg = chatMessages[i];
                if (msg && msg.role === desc.targetRole) {
                    if (processMessageAt(i)) hit = true;
                }
            }

            // 第二轮：若因提示词预设合并改变了 role，仅对足够特征长度的条目做全消息回退
            if (!hit && desc.maxLen >= 8) {
                for (let i = 0; i < chatMessages.length; i++) {
                    const msg = chatMessages[i];
                    if (msg && msg.role !== desc.targetRole) {
                        if (processMessageAt(i)) hit = true;
                    }
                }
            }
        }

        // 从后往前移除被完全清空的消息，防止向 AI 发送空消息
        if (emptiedIndexes.size > 0) {
            Array.from(emptiedIndexes)
                .sort((a, b) => b - a)
                .forEach(idx => {
                    const msg = chatMessages[idx];
                    const isEmptyStr = typeof msg?.content === 'string' && !msg.content.trim();
                    const isEmptyArr = Array.isArray(msg?.content) && msg.content.length === 0;
                    if (isEmptyStr || isEmptyArr) {
                        chatMessages.splice(idx, 1);
                    }
                });
        }
    }

    function registerEvent(eventType, handler) {
        if (!eventType || typeof handler !== 'function') return;
        if (typeof eventOn === 'function') {
            eventOn(eventType, handler);
            registeredEventHandlers.push({ source: 'helper', eventType, handler });
            return;
        }
        const ctx = getSTContext();
        if (ctx && ctx.eventSource && typeof ctx.eventSource.on === 'function') {
            ctx.eventSource.on(eventType, handler);
            registeredEventHandlers.push({ source: 'st', eventType, handler });
        }
    }

    // 注册生成与世界书拦截事件
    const EVT_GEN_STARTED = (typeof tavern_events !== 'undefined' && tavern_events.GENERATION_STARTED) || 'generation_started';
    const EVT_WI_ACTIVATED = (typeof tavern_events !== 'undefined' && tavern_events.WORLD_INFO_ACTIVATED) || 'world_info_activated';
    const EVT_CHAT_PROMPT_READY = (typeof tavern_events !== 'undefined' && tavern_events.CHAT_COMPLETION_PROMPT_READY) || 'chat_completion_prompt_ready';
    const EVT_TEXT_PROMPT_READY = (typeof tavern_events !== 'undefined' && tavern_events.GENERATE_AFTER_COMBINE_PROMPTS) || 'generate_after_combine_prompts';
    const EVT_WI_UPDATED = (typeof tavern_events !== 'undefined' && tavern_events.WORLDINFO_UPDATED) || 'worldinfo_updated';
    const EVT_CHAT_CHANGED = (typeof tavern_events !== 'undefined' && tavern_events.CHAT_CHANGED) || 'chat_id_changed';

    registerEvent(EVT_GEN_STARTED, () => {
        activeBlockedEntries = [];
        syncCurrentWorldBookToCache();
    });

    registerEvent(EVT_WI_ACTIVATED, (entryList) => {
        syncCurrentWorldBookToCache();
        activeBlockedEntries = [];
        if (!Array.isArray(entryList) || entryList.length === 0) return;

        for (let i = entryList.length - 1; i >= 0; i--) {
            const entry = entryList[i];
            if (isActivatedEntryBlocked(entry)) {
                const desc = buildBlockedDescriptor(entry);
                if (desc) {
                    activeBlockedEntries.push(desc);
                }
                entryList.splice(i, 1);
            }
        }
    });

    registerEvent(EVT_CHAT_PROMPT_READY, (eventData) => {
        if (!eventData || !Array.isArray(eventData.chat) || activeBlockedEntries.length === 0) return;
        stripBlockedEntriesFromChat(eventData.chat);
    });

    registerEvent(EVT_TEXT_PROMPT_READY, (eventData) => {
        if (!eventData || typeof eventData.prompt !== 'string' || activeBlockedEntries.length === 0) return;
        const sorted = [...activeBlockedEntries].sort((a, b) => b.maxLen - a.maxLen);
        let promptText = eventData.prompt;
        for (const desc of sorted) {
            const res = stripBlockedDescriptorFromString(promptText, desc);
            if (res.changed) promptText = res.text;
        }
        eventData.prompt = promptText;
    });

    // 监听酒馆世界书更新事件（自身保存配置或批量开关条目期间自动忽略，避免连锁刷新）
    registerEvent(EVT_WI_UPDATED, (wbName) => {
        if (isSavingConfig || isBatchSwitchingEntries || Date.now() < suppressRefreshUntil) return;
        if (typeof wbName === 'string' && wbName) {
            loadWorldBookConfigToCache(wbName, true);
        }
        scheduleRender(200);
    });

    // 切换聊天时重新预加载新角色与新聊天的世界书分组配置
    registerEvent(EVT_CHAT_CHANGED, () => {
        activeBlockedEntries = [];
        setTimeout(() => preloadActiveWorldBookConfigs(false), 300);
    });

    // 监听条目原生开关点击与变更以实时刷新分组启用数徽章，并在点击别处时自动取消删除确认态
    const scheduleBadgeRefresh = () => {
        if (badgeRefreshTimer) clearTimeout(badgeRefreshTimer);
        badgeRefreshTimer = setTimeout(() => {
            applyVisibilityAndHeaders();
        }, 80);
    };

    docClickHandler = (e) => {
        if (isBatchSwitchingEntries) return;
        const target = e.target;
        if (!target || typeof target.closest !== 'function') return;
        if (!target.closest('.group-delete-btn')) {
            resetAllDeleteConfirms();
        }
        if (
            target.closest('.world_entry')
            && target.closest('[name="entryKillSwitch"], .killSwitch, input[name="disable"], .fa-toggle-on, .fa-toggle-off')
        ) {
            scheduleBadgeRefresh();
        }
    };

    docChangeHandler = (e) => {
        if (isBatchSwitchingEntries) return;
        const target = e.target;
        if (!target || typeof target.closest !== 'function') return;
        if (
            target.closest('.world_entry')
            && (target.matches?.('input[name="disable"], [name="entryKillSwitch"]'))
        ) {
            scheduleBadgeRefresh();
        }
    };

    targetDoc.addEventListener('click', docClickHandler, true);
    targetDoc.addEventListener('change', docChangeHandler, true);

    // 初始化执行
    startObserver();
    scheduleRender(100);
    setTimeout(() => preloadActiveWorldBookConfigs(false), 400);

    // 9. 移除可能残留的旧版脚本按钮
    if (typeof updateScriptButtonsWith === 'function') {
        updateScriptButtonsWith(buttons => buttons.filter(btn => btn.name !== '刷新世界书折叠'));
    }

    // 将清理句柄挂载到 window，供 pagehide 卸载使用
    window.__cleanupWiFolder = () => {
        if (listObserver) listObserver.disconnect();
        if (debounceTimer) clearTimeout(debounceTimer);
        if (badgeRefreshTimer) clearTimeout(badgeRefreshTimer);
        if (autoSaveTimer) clearTimeout(autoSaveTimer);
        if (docClickHandler) targetDoc.removeEventListener('click', docClickHandler, true);
        if (docChangeHandler) targetDoc.removeEventListener('change', docChangeHandler, true);
        resetAllDeleteConfirms();
        registeredEventHandlers.forEach(({ source, eventType, handler }) => {
            try {
                if (source === 'helper' && typeof eventRemoveListener === 'function') {
                    eventRemoveListener(eventType, handler);
                } else if (source === 'st') {
                    const ctx = getSTContext();
                    ctx?.eventSource?.removeListener?.(eventType, handler);
                }
            } catch (e) {}
        });
        registeredEventHandlers = [];
        activeBlockedEntries = [];
        cleanupOldElements();
    };
})();

// 10. 安全卸载机制
$(window).on('pagehide', () => {
    if (typeof window.__cleanupWiFolder === 'function') {
        window.__cleanupWiFolder();
    }
});
