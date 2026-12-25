// 1. 全局标识配置
const STYLE_ID = 'st-wi-folder-style';
const TOOLBAR_ID = 'st-wi-folder-toolbar';
const HEADER_CLASS = 'st-wi-group-header';
const HIDDEN_CLASS = 'st-wi-entry-folded';
const CONFIG_ENTRY_NAME = '__WI_FOLDER_CONFIG__';
const CONFIG_HIDDEN_CLASS = 'st-wi-config-entry-hidden';
const BATCH_BAR_ID = 'st-wi-folder-batchbar';
const GROUP_CHECKBOX_CLASS = 'st-wi-group-checkbox';
const TRANSFER_MODAL_ID = 'st-wi-transfer-modal';
const DESC_CLASS = 'st-wi-group-desc';
const DELETE_MODAL_ID = 'st-wi-delete-modal';
const NEW_GROUP_BAR_ID = 'st-wi-folder-newbar';
const REPLACE_BAR_ID = 'st-wi-folder-replacebar';
const POPOVER_ID = 'st-wi-folder-popover';
const CHECKBOX_CLASS = 'st-wi-entry-checkbox';
const ENTRY_DRAG_BTN_CLASS = 'st-wi-entry-drag-btn';
const ENTRY_DRAG_GHOST_CLASS = 'st-wi-entry-drag-ghost';
const EXT_SETTING_KEY = 'wi_folder_configs';
const LOCAL_STORAGE_PREFIX = 'st_wi_folder_cfg_';
const DEFAULT_GROUP_NAME = '未分组（默认）';
const SEARCH_EMPTY_CLASS = 'st-wi-search-empty';
const HEADER_HIDDEN_CLASS = 'st-wi-header-hidden';
const HIDE_ENTRY_BTN_CLASS = 'st-wi-hide-entry-move-btn';
const PREF_SEARCH_ENTRIES_KEY = 'st_wi_folder_pref_search_entries';
const PREF_HIDE_ENTRY_BTN_KEY = 'st_wi_folder_pref_hide_entry_btn';
const PREF_UNDO_LIMIT_KEY = 'st_wi_folder_pref_undo_limit';
const DEFAULT_UNDO_LIMIT = 3;
const MAX_UNDO_LIMIT = 50;
const isDefaultCategory = (cat) => cat === DEFAULT_GROUP_NAME;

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
    let groupDescriptions = {};
    let editingDescCategory = null;
    let isTogglingGroup = false;
    let isBatchSwitchingEntries = false;
    let wbConfigCache = new Map();
    let activeBlockedEntries = [];
    let registeredEventHandlers = [];
    let groupOrder = [];
    let customGroups = [];
    let customGroupMap = {};
    let isNewGroupBarOpen = false;
    let isReplaceBarOpen = false;
    let replaceFindQuery = '';
    let isBatchMode = false;
    let activePopoverAnchor = null;
    let isRangeSelectMode = false;
    let rangeAnchorKey = null;
    let selectedEntryKeys = new Set();
    let selectedEmptyGroups = new Set();
    let isTransferringEntries = false;
    let isBatchDeletingEntries = false;
    let loadedWorldBookName = '';
    let legacyConfigEntryUid = null;
    let currentEntryFingerprint = null;
    let pendingRenameSnapshot = null;
    let selectObserver = null;
    let observedWorldSelect = null;
    let isSavingConfig = false;
    let autoSaveTimer = null;
    let purgedCharIds = new Set();
    let suppressRefreshUntil = 0;
    let fastRestoreUntil = 0;
    let switchGuardTimer = null;
    let heightLockTimer = null;
    let lockedHeightContainer = null;
    let lockedHeightPrevVal = '';
    let pendingNewEntryUntil = 0;
    let pendingNewEntryTargetGroup = null;
    let pendingNewEntryKnownKeys = null;
    let isProgrammaticNewEntryClick = false;
    let microtaskRenderQueued = false;
    let savedScrollState = null;
    let hasUnsavedChanges = false;
    function readBoolPref(key, fallback = false) {
        try {
            const raw = targetWindow.localStorage.getItem(key);
            if (raw === '1' || raw === 'true') return true;
            if (raw === '0' || raw === 'false') return false;
        } catch (e) {}
        return fallback;
    }

    function writeBoolPref(key, val) {
        try {
            targetWindow.localStorage.setItem(key, val ? '1' : '0');
        } catch (e) {}
    }

    function readIntPref(key, fallback, min, max) {
        try {
            const raw = targetWindow.localStorage.getItem(key);
            if (raw !== null && raw !== '') {
                const n = parseInt(raw, 10);
                if (!Number.isNaN(n)) {
                    return Math.max(min, Math.min(max, n));
                }
            }
        } catch (e) {}
        return fallback;
    }

    function writeIntPref(key, val) {
        try {
            targetWindow.localStorage.setItem(key, String(val));
        } catch (e) {}
    }

    let currentSearchQuery = '';
    let searchIncludeEntries = readBoolPref(PREF_SEARCH_ENTRIES_KEY, false);
    let hideEntryMoveBtn = readBoolPref(PREF_HIDE_ENTRY_BTN_KEY, false);
    let undoLimit = readIntPref(PREF_UNDO_LIMIT_KEY, DEFAULT_UNDO_LIMIT, 0, MAX_UNDO_LIMIT);
    let undoStack = [];
    let searchDebounceTimer = null;
    let isUpdating = false;
    let debounceTimer = null;
    let badgeRefreshTimer = null;
    let listObserver = null;
    let entriesObserver = null;
    let observedEntriesContainer = null;
    let isNativeSorting = false;
    let nativeSortingEntry = null;
    let nativeSortingOldCat = '';
    let nativeSortHighlightAt = 0;
    let lastDropHighlightHeader = null;
    let docClickHandler = null;
    let docChangeHandler = null;
    let docKeydownHandler = null;
    let docEntryDragStartHandler = null;
    let docEntryContextHandler = null;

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
        const oldNewBar = targetDoc.getElementById(NEW_GROUP_BAR_ID);
        if (oldNewBar) oldNewBar.remove();
        const oldReplaceBar = targetDoc.getElementById(REPLACE_BAR_ID);
        if (oldReplaceBar) oldReplaceBar.remove();
        const oldBatchBar = targetDoc.getElementById(BATCH_BAR_ID);
        if (oldBatchBar) oldBatchBar.remove();
        const oldPopover = targetDoc.getElementById(POPOVER_ID);
        if (oldPopover) oldPopover.remove();
        targetDoc.querySelectorAll('.' + HEADER_CLASS).forEach(el => el.remove());
        targetDoc.querySelectorAll('.' + DESC_CLASS).forEach(el => el.remove());
        targetDoc.querySelectorAll('.' + CHECKBOX_CLASS).forEach(el => el.remove());
        targetDoc.querySelectorAll('.' + ENTRY_DRAG_BTN_CLASS).forEach(el => el.remove());
        targetDoc.querySelectorAll('.' + ENTRY_DRAG_GHOST_CLASS).forEach(el => el.remove());
        targetDoc.querySelectorAll('.' + HIDDEN_CLASS).forEach(el => el.classList.remove(HIDDEN_CLASS));
        targetDoc.querySelectorAll('.' + CONFIG_HIDDEN_CLASS).forEach(el => el.classList.remove(CONFIG_HIDDEN_CLASS));
        targetDoc.querySelectorAll('.' + SEARCH_EMPTY_CLASS).forEach(el => el.remove());
        targetDoc.querySelectorAll('.' + HEADER_HIDDEN_CLASS).forEach(el => el.classList.remove(HEADER_HIDDEN_CLASS));
        targetDoc.querySelectorAll('.' + HIDE_ENTRY_BTN_CLASS).forEach(el => el.classList.remove(HIDE_ENTRY_BTN_CLASS));
        targetDoc.querySelectorAll('.st-wi-entry-group-muted, .st-wi-entry-grouped, .st-wi-entry-group-last, .st-wi-reloading, .st-wi-entry-dragging-source, .entry-drop-target').forEach(el => {
            el.classList.remove('st-wi-entry-group-muted', 'st-wi-entry-grouped', 'st-wi-entry-group-last', 'st-wi-reloading', 'st-wi-entry-dragging-source', 'entry-drop-target');
        });
        targetDoc.querySelectorAll('[data-wi-folder-host="true"]').forEach(el => {
            el.removeAttribute('data-wi-folder-host');
            if (el.dataset && el.dataset.wiSortableHooked) {
                try {
                    const $ = targetWindow.jQuery || targetWindow.$;
                    if ($) $(el).off('.wiFolder');
                } catch (e) {}
                delete el.dataset.wiSortableHooked;
            }
        });
    }
    cleanupOldElements();

    // 2. 注入深度适配酒馆原生及第三方美化的 CSS 样式（v0.4 极简直观布局）
    const styleEl = targetDoc.createElement('style');
    styleEl.id = STYLE_ID;
    styleEl.textContent = `
        /* 顶部常驻极简主工具栏（自动继承酒馆主题配色与毛玻璃） */
        #${TOOLBAR_ID} {
            --wi-bg: var(--SmartThemeBlurTintColor, rgba(24, 24, 28, 0.62));
            --wi-text: var(--SmartThemeBodyColor, inherit);
            --wi-muted: var(--SmartThemeEmColor, var(--SmartThemeBodyColor, inherit));
            --wi-accent: var(--SmartThemeQuoteColor, var(--SmartThemeBorderColor, currentColor));
            --wi-border: var(--SmartThemeBorderColor, color-mix(in srgb, var(--wi-text) 18%, transparent));
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 6px;
            padding: 6px 8px;
            margin-bottom: 8px;
            background: var(--wi-bg);
            backdrop-filter: blur(var(--SmartThemeBlurStrength, 6px));
            -webkit-backdrop-filter: blur(var(--SmartThemeBlurStrength, 6px));
            border: 1px solid var(--wi-border);
            border-radius: 8px;
            font-family: inherit;
            font-size: 12.5px;
            color: var(--wi-text);
            box-shadow: 0 2px 8px color-mix(in srgb, var(--SmartThemeShadowColor, #000) 16%, transparent);
        }
        #${TOOLBAR_ID} .wi-search-wrap {
            display: flex;
            align-items: center;
            gap: 4px;
            flex: 1 1 175px;
            min-width: 150px;
            height: 30px;
            padding: 0 4px 0 9px;
            border-radius: 6px;
            border: 1px solid var(--wi-border);
            background: color-mix(in srgb, var(--wi-bg) 72%, transparent);
            box-sizing: border-box;
            transition: border-color 0.2s ease, box-shadow 0.2s ease;
        }
        #${TOOLBAR_ID} .wi-search-wrap:focus-within {
            border-color: var(--wi-accent);
            box-shadow: 0 0 0 2px color-mix(in srgb, var(--wi-accent) 20%, transparent);
        }
        #${TOOLBAR_ID} .wi-search-icon {
            font-size: 11.5px;
            color: var(--wi-muted);
            opacity: 0.65;
            pointer-events: none;
            flex-shrink: 0;
        }
        #${TOOLBAR_ID} .wi-folder-search {
            flex: 1 1 60px;
            min-width: 0;
            height: 100%;
            padding: 0 2px;
            border: none;
            background: transparent;
            color: var(--wi-text);
            font-family: inherit;
            outline: none;
            font-size: 12px;
            box-sizing: border-box;
        }
        #${TOOLBAR_ID} .wi-folder-search::placeholder {
            color: var(--wi-muted);
            opacity: 0.65;
        }
        #${TOOLBAR_ID} .wi-search-count {
            display: none;
            font-size: 10.5px;
            font-variant-numeric: tabular-nums;
            color: var(--wi-muted);
            opacity: 0.85;
            white-space: nowrap;
            flex-shrink: 0;
            padding: 0 2px;
        }
        #${TOOLBAR_ID} .wi-search-count.visible {
            display: inline-block;
        }
        #${TOOLBAR_ID} .wi-search-clear {
            display: none;
            align-items: center;
            justify-content: center;
            width: 19px;
            height: 19px;
            border-radius: 50%;
            color: var(--wi-muted);
            opacity: 0.72;
            cursor: pointer;
            font-size: 11px;
            flex-shrink: 0;
            transition: background 0.15s ease, opacity 0.15s ease;
        }
        #${TOOLBAR_ID} .wi-search-clear.visible {
            display: inline-flex;
        }
        #${TOOLBAR_ID} .wi-search-clear:hover {
            opacity: 1;
            background: color-mix(in srgb, var(--wi-text) 12%, transparent);
        }
        #${TOOLBAR_ID} .wi-search-scope-btn {
            display: inline-flex;
            align-items: center;
            gap: 3px;
            height: 22px;
            padding: 0 7px;
            border-radius: 4px;
            border: 1px solid color-mix(in srgb, var(--wi-border) 85%, transparent);
            background: color-mix(in srgb, var(--wi-text) 5%, transparent);
            color: var(--wi-muted);
            font-size: 11px;
            line-height: 1;
            cursor: pointer;
            user-select: none;
            white-space: nowrap;
            flex-shrink: 0;
            transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
        }
        #${TOOLBAR_ID} .wi-search-scope-btn:hover {
            color: var(--wi-text);
            border-color: color-mix(in srgb, var(--wi-accent) 60%, var(--wi-border));
            background: color-mix(in srgb, var(--wi-accent) 12%, transparent);
        }
        #${TOOLBAR_ID} .wi-search-scope-btn.active {
            border-color: color-mix(in srgb, var(--wi-accent) 75%, var(--wi-border));
            background: color-mix(in srgb, var(--wi-accent) 22%, transparent);
            color: var(--wi-text);
            font-weight: 600;
        }
        #${TOOLBAR_ID} .wi-toolbar-actions {
            display: flex;
            align-items: center;
            gap: 5px;
            flex-shrink: 0;
        }
        #${TOOLBAR_ID} .wi-folder-btn {
            position: relative;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 5px;
            height: 30px;
            padding: 0 10px;
            border-radius: 6px;
            border: 1px solid var(--wi-border);
            background: color-mix(in srgb, var(--wi-text) 5%, transparent);
            color: var(--wi-text);
            font-family: inherit;
            cursor: pointer;
            user-select: none;
            transition: background 0.18s ease, border-color 0.18s ease, transform 0.12s ease;
            font-size: 12px;
            white-space: nowrap;
        }
        #${TOOLBAR_ID} .wi-folder-btn.icon-only {
            width: 30px;
            padding: 0;
        }
        #${TOOLBAR_ID} .wi-folder-btn:hover {
            background: color-mix(in srgb, var(--wi-accent) 15%, transparent);
            border-color: color-mix(in srgb, var(--wi-accent) 65%, var(--wi-border));
        }
        #${TOOLBAR_ID} .wi-folder-btn:active {
            transform: scale(0.96);
        }
        #${TOOLBAR_ID} .wi-folder-btn.primary {
            border-color: color-mix(in srgb, var(--wi-accent) 55%, var(--wi-border));
            background: color-mix(in srgb, var(--wi-accent) 14%, transparent);
        }
        #${TOOLBAR_ID} .wi-folder-btn.primary:hover {
            background: color-mix(in srgb, var(--wi-accent) 24%, transparent);
        }
        #${TOOLBAR_ID} .wi-folder-btn.active {
            border-color: var(--wi-accent);
            background: color-mix(in srgb, var(--wi-accent) 24%, transparent);
            font-weight: 600;
        }
        #${TOOLBAR_ID} .wi-folder-btn .wi-status-dot {
            display: none;
            position: absolute;
            top: 4px;
            right: 4px;
            width: 6px;
            height: 6px;
            border-radius: 50%;
            background: var(--wi-accent);
            box-shadow: 0 0 0 1.5px var(--wi-bg);
        }
        #${TOOLBAR_ID} .wi-folder-btn.has-dot .wi-status-dot {
            display: block;
        }
        #${TOOLBAR_ID} .wi-folder-btn.has-warn-dot .wi-status-dot {
            display: block;
            background: #e09f3e;
        }

        /* 独立行内新建分组条 */
        #${NEW_GROUP_BAR_ID} {
            --wi-bg: var(--SmartThemeBlurTintColor, rgba(24, 24, 28, 0.65));
            --wi-text: var(--SmartThemeBodyColor, inherit);
            --wi-muted: var(--SmartThemeEmColor, var(--SmartThemeBodyColor, inherit));
            --wi-accent: var(--SmartThemeQuoteColor, var(--SmartThemeBorderColor, currentColor));
            --wi-border: var(--SmartThemeBorderColor, color-mix(in srgb, var(--wi-text) 18%, transparent));
            display: none;
            align-items: center;
            gap: 6px;
            padding: 7px 9px;
            margin-bottom: 8px;
            background: color-mix(in srgb, var(--wi-bg) 82%, color-mix(in srgb, var(--wi-accent) 8%, transparent));
            backdrop-filter: blur(var(--SmartThemeBlurStrength, 5px));
            -webkit-backdrop-filter: blur(var(--SmartThemeBlurStrength, 5px));
            border: 1px solid color-mix(in srgb, var(--wi-accent) 50%, var(--wi-border));
            border-radius: 8px;
            font-family: inherit;
            font-size: 12px;
            color: var(--wi-text);
        }
        #${NEW_GROUP_BAR_ID}.show {
            display: flex;
        }
        #${NEW_GROUP_BAR_ID} .wi-new-group-input {
            flex: 1;
            min-width: 120px;
            height: 30px;
            padding: 0 10px;
            border-radius: 6px;
            border: 1px solid var(--wi-border);
            background: color-mix(in srgb, var(--wi-bg) 80%, transparent);
            color: var(--wi-text);
            font-family: inherit;
            font-size: 12.5px;
            outline: none;
        }
        #${NEW_GROUP_BAR_ID} .wi-new-group-input:focus {
            border-color: var(--wi-accent);
            box-shadow: 0 0 0 2px color-mix(in srgb, var(--wi-accent) 20%, transparent);
        }
        #${NEW_GROUP_BAR_ID} .wi-inline-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 4px;
            height: 30px;
            padding: 0 11px;
            border-radius: 6px;
            border: 1px solid var(--wi-border);
            background: color-mix(in srgb, var(--wi-text) 6%, transparent);
            color: var(--wi-text);
            font-family: inherit;
            font-size: 12px;
            cursor: pointer;
            user-select: none;
            white-space: nowrap;
            transition: background 0.18s ease, border-color 0.18s ease;
        }
        #${NEW_GROUP_BAR_ID} .wi-inline-btn.primary {
            border-color: color-mix(in srgb, var(--wi-accent) 65%, var(--wi-border));
            background: color-mix(in srgb, var(--wi-accent) 20%, transparent);
            font-weight: 600;
        }
        #${NEW_GROUP_BAR_ID} .wi-inline-btn:hover {
            background: color-mix(in srgb, var(--wi-accent) 22%, transparent);
            border-color: var(--wi-accent);
        }

        /* 独立行内分组名批量查找替换条 */
        #${REPLACE_BAR_ID} {
            --wi-bg: var(--SmartThemeBlurTintColor, rgba(24, 24, 28, 0.65));
            --wi-text: var(--SmartThemeBodyColor, inherit);
            --wi-muted: var(--SmartThemeEmColor, var(--SmartThemeBodyColor, inherit));
            --wi-accent: var(--SmartThemeQuoteColor, var(--SmartThemeBorderColor, currentColor));
            --wi-border: var(--SmartThemeBorderColor, color-mix(in srgb, var(--wi-text) 18%, transparent));
            display: none;
            flex-wrap: wrap;
            align-items: center;
            gap: 6px;
            padding: 7px 9px;
            margin-bottom: 8px;
            background: color-mix(in srgb, var(--wi-bg) 82%, color-mix(in srgb, var(--wi-accent) 8%, transparent));
            backdrop-filter: blur(var(--SmartThemeBlurStrength, 5px));
            -webkit-backdrop-filter: blur(var(--SmartThemeBlurStrength, 5px));
            border: 1px solid color-mix(in srgb, var(--wi-accent) 50%, var(--wi-border));
            border-radius: 8px;
            font-family: inherit;
            font-size: 12px;
            color: var(--wi-text);
        }
        #${REPLACE_BAR_ID}.show {
            display: flex;
        }
        #${REPLACE_BAR_ID} .wi-replace-input {
            flex: 1 1 115px;
            min-width: 95px;
            height: 30px;
            padding: 0 9px;
            border-radius: 6px;
            border: 1px solid var(--wi-border);
            background: color-mix(in srgb, var(--wi-bg) 80%, transparent);
            color: var(--wi-text);
            font-family: inherit;
            font-size: 12px;
            outline: none;
            box-sizing: border-box;
        }
        #${REPLACE_BAR_ID} .wi-replace-input:focus {
            border-color: var(--wi-accent);
            box-shadow: 0 0 0 2px color-mix(in srgb, var(--wi-accent) 20%, transparent);
        }
        #${REPLACE_BAR_ID} .wi-replace-arrow {
            color: var(--wi-muted);
            opacity: 0.72;
            font-size: 11px;
            flex-shrink: 0;
        }
        #${REPLACE_BAR_ID} .wi-replace-preview {
            font-size: 11px;
            font-variant-numeric: tabular-nums;
            padding: 2px 7px;
            border-radius: 999px;
            background: color-mix(in srgb, var(--wi-text) 7%, transparent);
            color: var(--wi-muted);
            white-space: nowrap;
            flex-shrink: 0;
        }
        #${REPLACE_BAR_ID} .wi-replace-preview.has-match {
            background: color-mix(in srgb, var(--wi-accent) 18%, transparent);
            color: var(--wi-text);
            font-weight: 600;
        }
        #${REPLACE_BAR_ID} .wi-replace-preview.has-warn {
            background: color-mix(in srgb, #e09f3e 20%, transparent);
            color: color-mix(in srgb, #e09f3e 82%, var(--wi-text));
            font-weight: 600;
        }
        #${REPLACE_BAR_ID} .wi-inline-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 4px;
            height: 30px;
            padding: 0 10px;
            border-radius: 6px;
            border: 1px solid var(--wi-border);
            background: color-mix(in srgb, var(--wi-text) 6%, transparent);
            color: var(--wi-text);
            font-family: inherit;
            font-size: 12px;
            cursor: pointer;
            user-select: none;
            white-space: nowrap;
            transition: background 0.18s ease, border-color 0.18s ease, opacity 0.18s ease;
        }
        #${REPLACE_BAR_ID} .wi-inline-btn.primary {
            border-color: color-mix(in srgb, var(--wi-accent) 65%, var(--wi-border));
            background: color-mix(in srgb, var(--wi-accent) 20%, transparent);
            font-weight: 600;
        }
        #${REPLACE_BAR_ID} .wi-inline-btn:hover {
            background: color-mix(in srgb, var(--wi-accent) 22%, transparent);
            border-color: var(--wi-accent);
        }
        #${REPLACE_BAR_ID} .wi-inline-btn.is-disabled {
            opacity: 0.45;
            pointer-events: none;
        }

        /* 吸顶批量管理操作栏 */
        #${BATCH_BAR_ID} {
            --wi-bg: var(--SmartThemeBlurTintColor, rgba(24, 24, 28, 0.85));
            --wi-text: var(--SmartThemeBodyColor, inherit);
            --wi-muted: var(--SmartThemeEmColor, var(--SmartThemeBodyColor, inherit));
            --wi-accent: var(--SmartThemeQuoteColor, var(--SmartThemeBorderColor, currentColor));
            --wi-border: var(--SmartThemeBorderColor, color-mix(in srgb, var(--wi-text) 18%, transparent));
            position: sticky;
            top: 4px;
            z-index: 90;
            display: none;
            flex-wrap: wrap;
            align-items: center;
            gap: 6px;
            padding: 7px 10px;
            margin-bottom: 8px;
            background: color-mix(in srgb, var(--wi-bg) 90%, color-mix(in srgb, var(--wi-accent) 10%, transparent));
            backdrop-filter: blur(var(--SmartThemeBlurStrength, 8px));
            -webkit-backdrop-filter: blur(var(--SmartThemeBlurStrength, 8px));
            border: 1px solid color-mix(in srgb, var(--wi-accent) 55%, var(--wi-border));
            border-radius: 8px;
            font-family: inherit;
            font-size: 12px;
            color: var(--wi-text);
            box-shadow: 0 4px 14px color-mix(in srgb, var(--SmartThemeShadowColor, #000) 24%, transparent);
        }
        #${BATCH_BAR_ID}.show {
            display: flex;
        }
        #${BATCH_BAR_ID} .wi-batch-count {
            font-weight: 600;
            font-variant-numeric: tabular-nums;
            padding: 2px 7px;
            border-radius: 999px;
            background: color-mix(in srgb, var(--wi-accent) 18%, transparent);
            color: var(--wi-text);
            white-space: nowrap;
        }
        #${BATCH_BAR_ID} .wi-batch-select {
            height: 28px;
            max-width: 165px;
            padding: 0 8px;
            border-radius: 6px;
            border: 1px solid var(--wi-border);
            background: color-mix(in srgb, var(--wi-bg) 82%, transparent);
            color: var(--wi-text);
            font-family: inherit;
            font-size: 12px;
            outline: none;
        }
        #${BATCH_BAR_ID} .wi-batch-select:focus {
            border-color: var(--wi-accent);
        }
        #${BATCH_BAR_ID} .wi-batch-btn {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            height: 28px;
            padding: 0 9px;
            border-radius: 6px;
            border: 1px solid var(--wi-border);
            background: color-mix(in srgb, var(--wi-text) 6%, transparent);
            color: var(--wi-text);
            font-family: inherit;
            cursor: pointer;
            user-select: none;
            font-size: 12px;
            white-space: nowrap;
            transition: background 0.18s ease, border-color 0.18s ease;
        }
        #${BATCH_BAR_ID} .wi-batch-btn:hover {
            background: color-mix(in srgb, var(--wi-accent) 16%, transparent);
            border-color: var(--wi-accent);
        }
        #${BATCH_BAR_ID} .wi-batch-btn.primary {
            border-color: color-mix(in srgb, var(--wi-accent) 65%, var(--wi-border));
            background: color-mix(in srgb, var(--wi-accent) 20%, transparent);
            font-weight: 600;
        }
        #${BATCH_BAR_ID} .wi-batch-btn.primary:hover {
            background: color-mix(in srgb, var(--wi-accent) 30%, transparent);
        }
        #${BATCH_BAR_ID} .wi-batch-btn.danger {
            border-color: color-mix(in srgb, #e05252 50%, var(--wi-border));
            background: color-mix(in srgb, #e05252 12%, transparent);
        }
        #${BATCH_BAR_ID} .wi-batch-btn.danger:hover {
            background: color-mix(in srgb, #e05252 24%, transparent);
        }
        #${BATCH_BAR_ID} .wi-batch-btn.success {
            border-color: color-mix(in srgb, #3fb97c 50%, var(--wi-border));
            background: color-mix(in srgb, #3fb97c 12%, transparent);
        }
        #${BATCH_BAR_ID} .wi-batch-btn.success:hover {
            background: color-mix(in srgb, #3fb97c 24%, transparent);
            border-color: color-mix(in srgb, #3fb97c 72%, var(--wi-border));
        }
        #${BATCH_BAR_ID} .wi-batch-sep {
            width: 1px;
            height: 16px;
            background: color-mix(in srgb, var(--wi-border) 80%, transparent);
            margin: 0 1px;
            flex-shrink: 0;
        }
        #${BATCH_BAR_ID} .wi-batch-btn.active {
            border-color: var(--wi-accent);
            background: color-mix(in srgb, var(--wi-accent) 26%, transparent);
            font-weight: 600;
        }
        #${BATCH_BAR_ID} .wi-batch-spacer {
            flex: 1 1 8px;
        }

        /* 统一浮层菜单（工具栏更多、分组菜单、条目快选分组共用） */
        #${POPOVER_ID} {
            --wi-bg: var(--SmartThemeBlurTintColor, rgba(24, 24, 28, 0.94));
            --wi-text: var(--SmartThemeBodyColor, #f2f2f2);
            --wi-muted: var(--SmartThemeEmColor, var(--SmartThemeBodyColor, #c8c8c8));
            --wi-accent: var(--SmartThemeQuoteColor, var(--SmartThemeBorderColor, #6ca6ff));
            --wi-border: var(--SmartThemeBorderColor, rgba(255, 255, 255, 0.18));
            position: fixed;
            z-index: 2147482500;
            min-width: 196px;
            max-width: min(290px, calc(100vw - 16px));
            max-height: min(360px, calc(100vh - 24px));
            overflow-y: auto;
            padding: 5px;
            border-radius: 9px;
            border: 1px solid var(--wi-border);
            background: color-mix(in srgb, var(--wi-bg) 95%, rgba(16, 16, 20, 0.85));
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
            color: var(--wi-text);
            font-family: inherit;
            font-size: 12.5px;
            box-shadow: 0 10px 28px rgba(0, 0, 0, 0.36);
            box-sizing: border-box;
        }
        #${POPOVER_ID} .wi-pop-header {
            padding: 5px 9px 6px 9px;
            font-size: 11px;
            font-weight: 600;
            color: var(--wi-muted);
            opacity: 0.8;
            border-bottom: 1px solid color-mix(in srgb, var(--wi-border) 70%, transparent);
            margin-bottom: 4px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        #${POPOVER_ID} .wi-pop-item {
            display: flex;
            align-items: center;
            gap: 9px;
            padding: 7px 9px;
            border-radius: 6px;
            cursor: pointer;
            user-select: none;
            color: var(--wi-text);
            transition: background 0.14s ease, color 0.14s ease;
        }
        #${POPOVER_ID} .wi-pop-item:hover {
            background: color-mix(in srgb, var(--wi-accent) 18%, transparent);
        }
        #${POPOVER_ID} .wi-pop-item.is-current {
            background: color-mix(in srgb, var(--wi-accent) 14%, transparent);
            font-weight: 600;
        }
        #${POPOVER_ID} .wi-pop-item.is-disabled {
            opacity: 0.42;
            cursor: not-allowed;
            pointer-events: none;
        }
        #${POPOVER_ID} .wi-pop-item.warn {
            color: color-mix(in srgb, #e09f3e 82%, var(--wi-text));
        }
        #${POPOVER_ID} .wi-pop-item.danger {
            color: color-mix(in srgb, #e05252 82%, var(--wi-text));
        }
        #${POPOVER_ID} .wi-pop-item.danger:hover {
            background: color-mix(in srgb, #e05252 18%, transparent);
        }
        #${POPOVER_ID} .wi-pop-item.confirming {
            background: color-mix(in srgb, #e05252 24%, transparent);
            color: #ff6b6b;
            font-weight: 600;
        }
        #${POPOVER_ID} .wi-pop-item-icon {
            width: 15px;
            text-align: center;
            flex-shrink: 0;
            opacity: 0.85;
            font-size: 12.5px;
        }
        #${POPOVER_ID} .wi-pop-item-body {
            display: flex;
            flex-direction: column;
            min-width: 0;
            flex: 1;
            gap: 1px;
        }
        #${POPOVER_ID} .wi-pop-item-label {
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            line-height: 1.3;
        }
        #${POPOVER_ID} .wi-pop-item-sub {
            font-size: 10.5px;
            color: var(--wi-muted);
            opacity: 0.72;
            font-weight: 400;
            line-height: 1.25;
        }
        #${POPOVER_ID} .wi-pop-check {
            font-size: 11px;
            color: var(--wi-accent);
            flex-shrink: 0;
        }
        #${POPOVER_ID} .wi-pop-divider {
            height: 1px;
            margin: 4px 6px;
            background: color-mix(in srgb, var(--wi-border) 75%, transparent);
        }
        #${POPOVER_ID} .wi-pop-quick-create {
            display: flex;
            align-items: center;
            gap: 5px;
            padding: 4px 4px 2px 4px;
            margin-top: 2px;
        }
        #${POPOVER_ID} .wi-pop-quick-input {
            flex: 1;
            min-width: 0;
            height: 28px;
            padding: 0 8px;
            border-radius: 6px;
            border: 1px solid var(--wi-border);
            background: color-mix(in srgb, var(--wi-bg) 75%, transparent);
            color: var(--wi-text);
            font-family: inherit;
            font-size: 12px;
            outline: none;
        }
        #${POPOVER_ID} .wi-pop-quick-input:focus {
            border-color: var(--wi-accent);
        }
        #${POPOVER_ID} .wi-pop-quick-submit {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 28px;
            height: 28px;
            border-radius: 6px;
            border: 1px solid color-mix(in srgb, var(--wi-accent) 60%, var(--wi-border));
            background: color-mix(in srgb, var(--wi-accent) 18%, transparent);
            color: var(--wi-text);
            cursor: pointer;
            flex-shrink: 0;
            font-size: 12px;
        }
        #${POPOVER_ID} .wi-pop-quick-submit:hover {
            background: color-mix(in srgb, var(--wi-accent) 30%, transparent);
        }
        #${POPOVER_ID} .wi-pop-undo-limit-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 6px;
            padding: 4px 9px 6px 9px;
            font-size: 11px;
            color: var(--wi-muted);
        }
        #${POPOVER_ID} .wi-pop-undo-label {
            white-space: nowrap;
            opacity: 0.85;
            flex-shrink: 0;
        }
        #${POPOVER_ID} .wi-pop-undo-controls {
            display: flex;
            align-items: center;
            gap: 3px;
            flex-wrap: wrap;
            justify-content: flex-end;
        }
        #${POPOVER_ID} .wi-pop-undo-chip {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-width: 22px;
            height: 20px;
            padding: 0 5px;
            border-radius: 4px;
            border: 1px solid color-mix(in srgb, var(--wi-border) 85%, transparent);
            background: color-mix(in srgb, var(--wi-text) 5%, transparent);
            color: var(--wi-muted);
            font-size: 10.5px;
            font-variant-numeric: tabular-nums;
            cursor: pointer;
            user-select: none;
            transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
        }
        #${POPOVER_ID} .wi-pop-undo-chip:hover {
            color: var(--wi-text);
            border-color: color-mix(in srgb, var(--wi-accent) 60%, var(--wi-border));
            background: color-mix(in srgb, var(--wi-accent) 14%, transparent);
        }
        #${POPOVER_ID} .wi-pop-undo-chip.active {
            border-color: var(--wi-accent);
            background: color-mix(in srgb, var(--wi-accent) 24%, transparent);
            color: var(--wi-text);
            font-weight: 600;
        }
        #${POPOVER_ID} .wi-pop-undo-num {
            width: 34px;
            height: 20px;
            padding: 0 3px;
            border-radius: 4px;
            border: 1px solid color-mix(in srgb, var(--wi-border) 85%, transparent);
            background: color-mix(in srgb, var(--wi-bg) 75%, transparent);
            color: var(--wi-text);
            font-family: inherit;
            font-size: 10.5px;
            font-variant-numeric: tabular-nums;
            text-align: center;
            outline: none;
            box-sizing: border-box;
        }
        #${POPOVER_ID} .wi-pop-undo-num:focus {
            border-color: var(--wi-accent);
        }

        /* 分类折叠标题栏（极简右侧：徽章 + 总开关 + 更多菜单） */
        .${HEADER_CLASS} {
            --wi-bg: var(--SmartThemeBlurTintColor, rgba(24, 24, 28, 0.55));
            --wi-text: var(--SmartThemeBodyColor, inherit);
            --wi-muted: var(--SmartThemeEmColor, var(--SmartThemeBodyColor, inherit));
            --wi-accent: var(--SmartThemeQuoteColor, var(--SmartThemeBorderColor, currentColor));
            --wi-border: var(--SmartThemeBorderColor, color-mix(in srgb, var(--wi-text) 16%, transparent));
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            padding: 8px 12px;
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
            opacity: 0.85;
            margin-bottom: 3px;
        }
        .${HEADER_CLASS} .group-left {
            display: flex;
            align-items: center;
            gap: 8px;
            min-width: 0;
            flex: 1;
        }
        .${HEADER_CLASS} .group-title {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .${HEADER_CLASS} .group-arrow {
            transition: transform 0.22s ease;
            font-size: 11px;
            width: 14px;
            text-align: center;
            color: var(--wi-muted);
            flex-shrink: 0;
        }
        .${HEADER_CLASS}.is-collapsed .group-arrow {
            transform: rotate(-90deg);
        }
        .${HEADER_CLASS} .group-icon {
            color: var(--wi-accent);
            flex-shrink: 0;
        }
        .${HEADER_CLASS}.is-collapsed .group-icon {
            color: var(--wi-muted);
        }
        .${HEADER_CLASS} .group-right {
            display: flex;
            align-items: center;
            gap: 6px;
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
            opacity: 0.65;
        }
        .${HEADER_CLASS} .group-toggle-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 28px;
            height: 24px;
            border-radius: 5px;
            color: var(--wi-accent);
            transition: background 0.18s ease, color 0.18s ease, opacity 0.18s ease;
            font-size: 15.5px;
            cursor: pointer;
        }
        .${HEADER_CLASS} .group-toggle-btn:hover {
            background: color-mix(in srgb, var(--wi-accent) 18%, transparent);
        }
        .${HEADER_CLASS} .group-more-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 26px;
            height: 24px;
            border-radius: 5px;
            color: var(--wi-muted);
            font-size: 13px;
            cursor: pointer;
            transition: background 0.18s ease, color 0.18s ease;
        }
        .${HEADER_CLASS} .group-more-btn:hover {
            background: color-mix(in srgb, var(--wi-text) 12%, transparent);
            color: var(--wi-text);
        }
        .${HEADER_CLASS}.is-group-disabled {
            border-left-color: var(--wi-muted);
            opacity: 0.74;
        }
        .${HEADER_CLASS}.is-group-disabled .group-title {
            text-decoration: line-through;
            opacity: 0.78;
        }
        .${HEADER_CLASS}.is-group-disabled .group-toggle-btn {
            color: var(--wi-muted);
            opacity: 0.75;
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
            opacity: 0.62;
            cursor: grab;
            touch-action: pan-y;
            user-select: none;
            -webkit-user-select: none;
            -webkit-touch-callout: none;
            transition: opacity 0.2s ease, background 0.2s ease;
            flex-shrink: 0;
        }
        .${HEADER_CLASS} .group-drag-handle:hover {
            opacity: 1;
            background: color-mix(in srgb, var(--wi-text) 10%, transparent);
        }
        .${HEADER_CLASS} .group-drag-handle:active {
            cursor: grabbing;
        }
        .${HEADER_CLASS}.is-dragging {
            opacity: 0.5;
            border-style: dashed;
            transform: scale(0.99);
        }
        .${HEADER_CLASS}.drag-over-before {
            box-shadow: 0 -3px 0 0 var(--wi-accent), 0 -4px 10px color-mix(in srgb, var(--wi-accent) 35%, transparent);
        }
        .${HEADER_CLASS}.drag-over-after {
            box-shadow: 0 3px 0 0 var(--wi-accent), 0 4px 10px color-mix(in srgb, var(--wi-accent) 35%, transparent);
        }

        /* 已归组条目与未分组条目保持齐宽，左缘附加细引导线 */
        .st-wi-entry-grouped {
            position: relative;
            margin-top: 2px !important;
            box-sizing: border-box;
        }
        .${HEADER_CLASS}:not(.is-collapsed) + .st-wi-entry-grouped {
            margin-top: 1px !important;
        }
        .st-wi-entry-grouped::before {
            content: '';
            position: absolute;
            left: 0;
            top: 2px;
            bottom: 2px;
            width: 2px;
            border-radius: 2px;
            background: color-mix(in srgb, var(--SmartThemeQuoteColor, var(--SmartThemeBorderColor, currentColor)) 42%, transparent);
            pointer-events: none;
        }
        .st-wi-entry-grouped.st-wi-entry-group-muted::before {
            display: none;
        }
        .st-wi-entry-group-last {
            margin-bottom: 6px !important;
        }

        /* 分组总开关关闭时，组内条目保留原开关状态，并附带柔和视觉提示 */
        .st-wi-entry-group-muted {
            opacity: 0.66;
            border-left: 2.5px dashed var(--SmartThemeBorderColor, currentColor) !important;
            transition: opacity 0.2s ease;
        }

        /* 极简分组描述条（无内容时零占位，有内容呈弱化只读便签，点击原地编辑） */
        .${DESC_CLASS} {
            margin: -2px 0 6px 10px;
            padding: 5px 10px 5px 11px;
            border-left: 2px solid color-mix(in srgb, var(--SmartThemeQuoteColor, #6ca0dc) 55%, transparent);
            border-radius: 0 6px 6px 0;
            background: rgba(255, 255, 255, 0.03);
            color: var(--SmartThemeBodyColor, #e8eaed);
            font-size: 12px;
            line-height: 1.5;
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 8px;
            cursor: pointer;
            transition: background 0.15s ease, border-color 0.15s ease;
            box-sizing: border-box;
        }
        .${DESC_CLASS}:hover {
            background: rgba(255, 255, 255, 0.06);
            border-left-color: var(--SmartThemeQuoteColor, #6ca0dc);
        }
        .${DESC_CLASS}.is-editing {
            cursor: default;
            flex-direction: column;
            gap: 6px;
            padding: 7px 10px;
            background: rgba(0, 0, 0, 0.22);
            border-left-color: var(--SmartThemeQuoteColor, #6ca0dc);
        }
        .${DESC_CLASS} .wi-desc-text {
            flex: 1;
            min-width: 0;
            opacity: 0.78;
            white-space: pre-wrap;
            word-break: break-word;
        }
        .${DESC_CLASS}:hover .wi-desc-text {
            opacity: 0.94;
        }
        .${DESC_CLASS} .wi-desc-edit-icon {
            flex-shrink: 0;
            font-size: 11px;
            opacity: 0.35;
            margin-top: 2px;
            transition: opacity 0.15s ease;
        }
        .${DESC_CLASS}:hover .wi-desc-edit-icon {
            opacity: 0.85;
        }
        .${DESC_CLASS} .wi-desc-textarea {
            width: 100%;
            min-height: 44px;
            max-height: 160px;
            resize: vertical;
            box-sizing: border-box;
            padding: 5px 8px;
            border-radius: 5px;
            border: 1px solid var(--SmartThemeBorderColor, rgba(255, 255, 255, 0.18));
            background: rgba(0, 0, 0, 0.18);
            color: inherit;
            font-family: inherit;
            font-size: 12px;
            line-height: 1.45;
            outline: none;
        }
        .${DESC_CLASS} .wi-desc-textarea:focus {
            border-color: var(--SmartThemeQuoteColor, #6ca0dc);
        }
        .${DESC_CLASS} .wi-desc-actions {
            width: 100%;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            font-size: 11px;
        }
        .${DESC_CLASS} .wi-desc-hint {
            opacity: 0.55;
        }
        .${DESC_CLASS} .wi-desc-btns {
            display: inline-flex;
            align-items: center;
            gap: 6px;
        }
        .${DESC_CLASS} .wi-desc-btn {
            padding: 2px 8px;
            border-radius: 4px;
            border: 1px solid var(--SmartThemeBorderColor, rgba(255, 255, 255, 0.16));
            background: rgba(255, 255, 255, 0.06);
            color: inherit;
            font-size: 11px;
            cursor: pointer;
        }
        .${DESC_CLASS} .wi-desc-btn.primary {
            border-color: var(--SmartThemeQuoteColor, #6ca0dc);
            background: var(--SmartThemeQuoteColor, #6ca0dc);
            color: #fff;
        }

        /* 分组级批量复选框（内嵌分组标题栏左侧） */
        .${GROUP_CHECKBOX_CLASS} {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            margin: 0 2px 0 0;
            padding: 2px;
            cursor: pointer;
            flex-shrink: 0;
        }
        .${GROUP_CHECKBOX_CLASS} input[type="checkbox"] {
            width: 15px;
            height: 15px;
            margin: 0;
            cursor: pointer;
            accent-color: var(--SmartThemeQuoteColor, #6ca0dc);
        }

        /* 跨世界书复制/移动 & 批量删除弹窗（全端强居中、防撑宽与原生按钮样式隔离） */
        #${TRANSFER_MODAL_ID},
        #${DELETE_MODAL_ID} {
            position: fixed !important;
            top: 0 !important;
            left: 0 !important;
            right: 0 !important;
            bottom: 0 !important;
            width: 100% !important;
            height: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 12px !important;
            z-index: 2147483000 !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            background: transparent !important;
            backdrop-filter: none !important;
            -webkit-backdrop-filter: none !important;
            box-sizing: border-box !important;
            overflow: hidden !important;
        }
        #${TRANSFER_MODAL_ID} .wi-tm-dialog,
        #${DELETE_MODAL_ID} .wi-tm-dialog {
            width: 100% !important;
            max-width: min(420px, calc(100vw - 24px)) !important;
            min-width: 0 !important;
            max-height: calc(100vh - 28px) !important;
            max-height: calc(100dvh - 28px) !important;
            margin: 0 auto !important;
            display: flex !important;
            flex-direction: column !important;
            border-radius: 12px !important;
            border: 1px solid var(--SmartThemeBorderColor, rgba(128, 128, 128, 0.35)) !important;
            background: var(--SmartThemeBlurTintColor, rgba(28, 30, 38, 0.97)) !important;
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
            color: var(--SmartThemeBodyColor, #e8eaed) !important;
            box-shadow: 0 12px 36px rgba(0, 0, 0, 0.28), 0 2px 10px rgba(0, 0, 0, 0.14) !important;
            overflow: hidden !important;
            box-sizing: border-box !important;
            font-size: 13px !important;
            text-align: left !important;
        }
        #${TRANSFER_MODAL_ID} .wi-tm-header,
        #${DELETE_MODAL_ID} .wi-tm-header {
            display: flex !important;
            align-items: center !important;
            justify-content: space-between !important;
            gap: 8px !important;
            padding: 12px 14px !important;
            border-bottom: 1px solid var(--SmartThemeBorderColor, rgba(255, 255, 255, 0.12)) !important;
            flex-shrink: 0 !important;
            box-sizing: border-box !important;
        }
        #${TRANSFER_MODAL_ID} .wi-tm-title,
        #${DELETE_MODAL_ID} .wi-tm-title {
            font-size: 14px !important;
            font-weight: 600 !important;
            display: flex !important;
            align-items: center !important;
            gap: 7px !important;
            min-width: 0 !important;
        }
        #${TRANSFER_MODAL_ID} .wi-tm-close,
        #${DELETE_MODAL_ID} .wi-tm-close {
            width: 28px !important;
            height: 28px !important;
            min-width: 28px !important;
            padding: 0 !important;
            margin: 0 !important;
            border-radius: 6px !important;
            border: none !important;
            background: transparent !important;
            color: inherit !important;
            opacity: 0.72;
            cursor: pointer !important;
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
            flex-shrink: 0 !important;
        }
        #${TRANSFER_MODAL_ID} .wi-tm-close:hover,
        #${DELETE_MODAL_ID} .wi-tm-close:hover {
            opacity: 1;
            background: rgba(255, 255, 255, 0.1) !important;
        }
        #${TRANSFER_MODAL_ID} .wi-tm-body,
        #${DELETE_MODAL_ID} .wi-tm-body {
            padding: 12px 14px !important;
            overflow-y: auto !important;
            overflow-x: hidden !important;
            -webkit-overflow-scrolling: touch;
            display: flex !important;
            flex-direction: column !important;
            gap: 11px !important;
            min-width: 0 !important;
            max-width: 100% !important;
            box-sizing: border-box !important;
        }
        #${TRANSFER_MODAL_ID} .wi-tm-summary,
        #${DELETE_MODAL_ID} .wi-tm-summary {
            padding: 8px 10px !important;
            border-radius: 8px !important;
            background: rgba(255, 255, 255, 0.05) !important;
            border: 1px solid var(--SmartThemeBorderColor, rgba(255, 255, 255, 0.1)) !important;
            line-height: 1.48 !important;
            font-size: 12px !important;
            word-break: break-word !important;
            box-sizing: border-box !important;
        }
        #${TRANSFER_MODAL_ID} .wi-tm-field,
        #${DELETE_MODAL_ID} .wi-tm-field {
            display: flex !important;
            flex-direction: column !important;
            gap: 6px !important;
            min-width: 0 !important;
            max-width: 100% !important;
            box-sizing: border-box !important;
        }
        #${TRANSFER_MODAL_ID} .wi-tm-label,
        #${DELETE_MODAL_ID} .wi-tm-label {
            font-size: 12px !important;
            font-weight: 600 !important;
            opacity: 0.85;
        }
        #${TRANSFER_MODAL_ID} .wi-tm-seg,
        #${DELETE_MODAL_ID} .wi-tm-seg {
            display: flex !important;
            flex-direction: row !important;
            flex-wrap: nowrap !important;
            gap: 8px !important;
            width: 100% !important;
            min-width: 0 !important;
            box-sizing: border-box !important;
        }
        #${TRANSFER_MODAL_ID} .wi-tm-seg-btn,
        #${DELETE_MODAL_ID} .wi-tm-seg-btn {
            flex: 1 1 0 !important;
            width: 0 !important;
            min-width: 0 !important;
            padding: 8px 6px !important;
            margin: 0 !important;
            border-radius: 8px !important;
            border: 1px solid var(--SmartThemeBorderColor, rgba(255, 255, 255, 0.16)) !important;
            background: rgba(255, 255, 255, 0.04) !important;
            color: inherit !important;
            cursor: pointer !important;
            font-size: 12.5px !important;
            font-weight: 500 !important;
            line-height: 1.25 !important;
            white-space: nowrap !important;
            overflow: hidden !important;
            text-overflow: ellipsis !important;
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
            gap: 5px !important;
            box-sizing: border-box !important;
            user-select: none !important;
            transition: all 0.15s ease;
        }
        #${TRANSFER_MODAL_ID} .wi-tm-seg-btn.is-disabled,
        #${DELETE_MODAL_ID} .wi-tm-seg-btn.is-disabled {
            opacity: 0.4 !important;
            pointer-events: none !important;
        }
        #${TRANSFER_MODAL_ID} .wi-tm-seg-btn.active,
        #${DELETE_MODAL_ID} .wi-tm-seg-btn.active {
            border-color: var(--SmartThemeQuoteColor, #6ca0dc) !important;
            background: rgba(108, 160, 220, 0.2) !important;
            font-weight: 600 !important;
        }
        #${TRANSFER_MODAL_ID} .wi-tm-seg-btn.is-move.active,
        #${DELETE_MODAL_ID} .wi-tm-seg-btn.is-move.active {
            border-color: #e06c75 !important;
            background: rgba(224, 108, 117, 0.2) !important;
        }
        #${TRANSFER_MODAL_ID} .wi-tm-input,
        #${TRANSFER_MODAL_ID} .wi-tm-select {
            width: 100% !important;
            max-width: 100% !important;
            min-width: 0 !important;
            box-sizing: border-box !important;
            margin: 0 !important;
            padding: 7px 10px !important;
            border-radius: 7px !important;
            border: 1px solid var(--SmartThemeBorderColor, rgba(255, 255, 255, 0.18)) !important;
            background: rgba(0, 0, 0, 0.24) !important;
            color: inherit !important;
            font-size: 12.5px !important;
            outline: none !important;
            overflow: hidden !important;
            text-overflow: ellipsis !important;
        }
        #${TRANSFER_MODAL_ID} .wi-tm-input:focus,
        #${TRANSFER_MODAL_ID} .wi-tm-select:focus {
            border-color: var(--SmartThemeQuoteColor, #6ca0dc) !important;
        }
        #${TRANSFER_MODAL_ID} .wi-tm-check {
            display: flex !important;
            align-items: flex-start !important;
            gap: 8px !important;
            font-size: 12px !important;
            line-height: 1.45 !important;
            cursor: pointer !important;
            user-select: none !important;
        }
        #${TRANSFER_MODAL_ID} .wi-tm-check input[type="checkbox"] {
            width: 15px !important;
            height: 15px !important;
            margin: 2px 0 0 0 !important;
            flex-shrink: 0 !important;
            accent-color: var(--SmartThemeQuoteColor, #6ca0dc);
        }
        #${TRANSFER_MODAL_ID} .wi-tm-warn,
        #${DELETE_MODAL_ID} .wi-tm-warn {
            padding: 8px 10px !important;
            border-radius: 7px !important;
            font-size: 12px !important;
            line-height: 1.45 !important;
            background: rgba(224, 108, 117, 0.12) !important;
            border: 1px solid rgba(224, 108, 117, 0.35) !important;
            color: #f3a6ad !important;
            word-break: break-word !important;
            box-sizing: border-box !important;
        }
        #${TRANSFER_MODAL_ID} .wi-tm-footer,
        #${DELETE_MODAL_ID} .wi-tm-footer {
            display: flex !important;
            align-items: center !important;
            justify-content: flex-end !important;
            gap: 8px !important;
            padding: 11px 14px !important;
            border-top: 1px solid var(--SmartThemeBorderColor, rgba(255, 255, 255, 0.12)) !important;
            flex-shrink: 0 !important;
            box-sizing: border-box !important;
        }
        #${TRANSFER_MODAL_ID} .wi-tm-btn,
        #${DELETE_MODAL_ID} .wi-tm-btn {
            padding: 7px 14px !important;
            margin: 0 !important;
            border-radius: 7px !important;
            border: 1px solid var(--SmartThemeBorderColor, rgba(255, 255, 255, 0.16)) !important;
            background: rgba(255, 255, 255, 0.06) !important;
            color: inherit !important;
            cursor: pointer !important;
            font-size: 12.5px !important;
            font-weight: 500 !important;
            line-height: 1.25 !important;
            white-space: nowrap !important;
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
            gap: 5px !important;
            box-sizing: border-box !important;
            user-select: none !important;
        }
        #${TRANSFER_MODAL_ID} .wi-tm-btn.is-disabled,
        #${DELETE_MODAL_ID} .wi-tm-btn.is-disabled {
            opacity: 0.45 !important;
            pointer-events: none !important;
        }
        #${TRANSFER_MODAL_ID} .wi-tm-btn.primary,
        #${DELETE_MODAL_ID} .wi-tm-btn.primary {
            border-color: var(--SmartThemeQuoteColor, #6ca0dc) !important;
            background: var(--SmartThemeQuoteColor, #6ca0dc) !important;
            color: #fff !important;
        }
        #${TRANSFER_MODAL_ID} .wi-tm-btn.danger,
        #${DELETE_MODAL_ID} .wi-tm-btn.danger {
            border-color: #d9534f !important;
            background: #d9534f !important;
            color: #fff !important;
        }

        /* 极简无字批量复选框（内嵌条目头部，不撑高条目列表） */
        .${CHECKBOX_CLASS} {
            --wi-accent: var(--SmartThemeQuoteColor, var(--SmartThemeBorderColor, currentColor));
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 22px;
            height: 22px;
            margin: 0 4px 0 2px;
            border-radius: 5px;
            border: 1px solid transparent;
            background: color-mix(in srgb, var(--wi-accent) 10%, transparent);
            cursor: pointer;
            user-select: none;
            flex-shrink: 0;
            vertical-align: middle;
            transition: background 0.16s ease, border-color 0.16s ease;
        }
        .${CHECKBOX_CLASS}:hover {
            background: color-mix(in srgb, var(--wi-accent) 20%, transparent);
        }
        .${CHECKBOX_CLASS}.is-anchor {
            border-color: var(--wi-accent);
            background: color-mix(in srgb, var(--wi-accent) 28%, transparent);
            box-shadow: 0 0 0 2px color-mix(in srgb, var(--wi-accent) 25%, transparent);
        }
        .${CHECKBOX_CLASS} input[type="checkbox"] {
            cursor: pointer;
            margin: 0;
            width: 14px;
            height: 14px;
            accent-color: var(--wi-accent);
        }

        /* 条目归组按钮（单击弹出分组快选，长按自由跨组拖拽） */
        .${ENTRY_DRAG_BTN_CLASS} {
            --wi-text: var(--SmartThemeBodyColor, inherit);
            --wi-muted: var(--SmartThemeEmColor, var(--SmartThemeBodyColor, inherit));
            --wi-accent: var(--SmartThemeQuoteColor, var(--SmartThemeBorderColor, currentColor));
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 23px;
            height: 23px;
            margin: 0 3px;
            border-radius: 5px;
            color: var(--wi-muted);
            opacity: 0.68;
            font-size: 12px;
            flex-shrink: 0;
            cursor: pointer;
            touch-action: pan-y;
            user-select: none;
            -webkit-user-select: none;
            -webkit-touch-callout: none;
            transition: opacity 0.16s ease, background 0.16s ease, color 0.16s ease;
        }
        .${ENTRY_DRAG_BTN_CLASS}.is-assigned {
            color: var(--wi-accent);
            opacity: 0.85;
        }
        .${ENTRY_DRAG_BTN_CLASS}:hover {
            opacity: 1;
            color: var(--wi-accent);
            background: color-mix(in srgb, var(--wi-accent) 16%, transparent);
        }
        .${ENTRY_DRAG_BTN_CLASS}:active {
            cursor: grabbing;
        }
        .st-wi-entry-dragging-source {
            opacity: 0.42 !important;
            outline: 1.5px dashed var(--SmartThemeQuoteColor, var(--SmartThemeBorderColor, currentColor));
            border-radius: 6px;
        }
        .${HEADER_CLASS}.entry-drop-target {
            border-color: var(--wi-accent) !important;
            background: color-mix(in srgb, var(--wi-bg) 55%, color-mix(in srgb, var(--wi-accent) 28%, transparent)) !important;
            box-shadow: 0 0 0 2px color-mix(in srgb, var(--wi-accent) 42%, transparent), 0 4px 12px color-mix(in srgb, var(--SmartThemeShadowColor, #000) 24%, transparent);
            opacity: 1 !important;
        }
        /* 跨组拖拽时的硬件加速悬浮幽灵标签 */
        .${ENTRY_DRAG_GHOST_CLASS} {
            --wi-bg: var(--SmartThemeBlurTintColor, rgba(24, 24, 28, 0.92));
            --wi-text: var(--SmartThemeBodyColor, #f2f2f2);
            --wi-muted: var(--SmartThemeEmColor, var(--SmartThemeBodyColor, #cccccc));
            --wi-accent: var(--SmartThemeQuoteColor, var(--SmartThemeBorderColor, #6ca6ff));
            --wi-border: var(--SmartThemeBorderColor, rgba(255, 255, 255, 0.22));
            position: fixed;
            top: 0;
            left: 0;
            z-index: 2147483000;
            pointer-events: none;
            display: flex;
            flex-direction: column;
            gap: 2px;
            max-width: 270px;
            padding: 7px 12px;
            border-radius: 8px;
            border: 1.5px solid var(--wi-accent);
            background: color-mix(in srgb, var(--wi-bg) 92%, #000);
            backdrop-filter: blur(8px);
            -webkit-backdrop-filter: blur(8px);
            color: var(--wi-text);
            font-family: inherit;
            font-size: 12.5px;
            box-shadow: 0 8px 22px rgba(0, 0, 0, 0.38);
            will-change: transform;
        }
        .${ENTRY_DRAG_GHOST_CLASS} .ghost-title {
            display: flex;
            align-items: center;
            gap: 6px;
            font-weight: 600;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .${ENTRY_DRAG_GHOST_CLASS} .ghost-target {
            font-size: 11px;
            color: var(--wi-muted);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        /* 兼容原生自定义排序模式占位符样式 */
        #world_popup_entries_list > .ui-sortable-placeholder,
        #world_info_entries_list > .ui-sortable-placeholder {
            visibility: visible !important;
            min-height: 36px;
            margin: 4px 0;
            border-radius: 6px;
            border: 1.5px dashed var(--SmartThemeQuoteColor, var(--SmartThemeBorderColor, currentColor)) !important;
            background: color-mix(in srgb, var(--SmartThemeQuoteColor, #6ca6ff) 12%, transparent) !important;
        }

        /* 分组标题搜索命中词条高亮 */
        .${HEADER_CLASS} .wi-search-hl {
            background: color-mix(in srgb, var(--wi-accent) 28%, transparent);
            color: var(--wi-accent);
            padding: 0 2px;
            border-radius: 3px;
            font-weight: 700;
            box-shadow: inset 0 -1.5px 0 color-mix(in srgb, var(--wi-accent) 72%, transparent);
        }

        /* 搜索无结果轻量空状态提示 */
        .${SEARCH_EMPTY_CLASS} {
            --wi-text: var(--SmartThemeBodyColor, inherit);
            --wi-muted: var(--SmartThemeEmColor, var(--SmartThemeBodyColor, inherit));
            --wi-accent: var(--SmartThemeQuoteColor, var(--SmartThemeBorderColor, currentColor));
            --wi-border: var(--SmartThemeBorderColor, color-mix(in srgb, var(--wi-text) 18%, transparent));
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            justify-content: center;
            gap: 8px;
            padding: 16px 12px;
            margin: 6px 0;
            border-radius: 8px;
            border: 1px dashed var(--wi-border);
            color: var(--wi-muted);
            font-size: 12.5px;
            text-align: center;
            opacity: 0.88;
        }
        .${SEARCH_EMPTY_CLASS} .wi-empty-action {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            padding: 3px 9px;
            border-radius: 5px;
            border: 1px solid color-mix(in srgb, var(--wi-accent) 55%, var(--wi-border));
            background: color-mix(in srgb, var(--wi-accent) 14%, transparent);
            color: var(--wi-text);
            font-size: 11.5px;
            cursor: pointer;
            user-select: none;
            transition: background 0.15s ease, border-color 0.15s ease;
        }
        .${SEARCH_EMPTY_CLASS} .wi-empty-action:hover {
            background: color-mix(in srgb, var(--wi-accent) 24%, transparent);
            border-color: var(--wi-accent);
        }

        /* 可选隐藏每条目左侧的快捷归组文件夹按钮 */
        .${HIDE_ENTRY_BTN_CLASS} .${ENTRY_DRAG_BTN_CLASS} {
            display: none !important;
        }

        /* 被折叠、搜索过滤或作为内部配置隐藏的条目与分组头；新生条目在归组前暂隐（排除原生拖拽占位符与辅助节点） */
        .${HIDDEN_CLASS},
        .${HEADER_HIDDEN_CLASS},
        .${CONFIG_HIDDEN_CLASS},
        #world_popup_entries_list > .world_entry:not([data-wi-category]):not(.ui-sortable-placeholder):not(.ui-sortable-helper),
        #world_info_entries_list > .world_entry:not([data-wi-category]):not(.ui-sortable-placeholder):not(.ui-sortable-helper),
        [data-wi-folder-host="true"] > .world_entry:not([data-wi-category]):not(.ui-sortable-placeholder):not(.ui-sortable-helper),
        .st-wi-reloading > .world_entry:not([data-wi-category]):not(.ui-sortable-placeholder):not(.ui-sortable-helper) {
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
            if (
                el.classList.contains(HEADER_CLASS)
                || el.classList.contains(SEARCH_EMPTY_CLASS)
                || el.id === TOOLBAR_ID
                || el.classList.contains('ui-sortable-placeholder')
            ) return false;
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
            _loaded: true,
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
        if (parsed.groupDescriptions && typeof parsed.groupDescriptions === 'object') {
            groupDescriptions = { ...parsed.groupDescriptions };
        } else {
            groupDescriptions = {};
        }
        syncCurrentWorldBookToCache();
        return true;
    }

    function normalizeFpTitle(raw) {
        return String(raw || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    }

    function buildFingerprintFromRawEntries(entries) {
        if (!Array.isArray(entries)) return null;
        const pairSet = new Set();
        const titleSet = new Set();
        let count = 0;
        entries.forEach(entry => {
            if (!entry || typeof entry !== 'object') return;
            const rawTitle = ((entry.name || entry.comment || '') + '').trim();
            if (rawTitle === CONFIG_ENTRY_NAME) return;
            count++;
            const normTitle = normalizeFpTitle(rawTitle);
            const uid = (entry.uid !== null && entry.uid !== undefined && entry.uid !== '') ? String(entry.uid) : '';
            if (uid !== '' || normTitle) {
                pairSet.add(`${uid}:${normTitle}`);
            }
            if (normTitle) {
                titleSet.add(normTitle);
            }
        });
        if (count === 0) return null;
        return {
            count,
            pairs: Array.from(pairSet).sort().slice(0, 80),
            titles: Array.from(titleSet).sort().slice(0, 80),
            isPartial: false
        };
    }

    function buildFingerprintFromDom(container) {
        if (!container) return null;
        const entries = getEntryElements(container);
        if (entries.length === 0) return null;
        const pairSet = new Set();
        const titleSet = new Set();
        entries.forEach(el => {
            const normTitle = normalizeFpTitle(getEntryTitle(el));
            const uid = getEntryUid(el) || '';
            if (uid !== '' || normTitle) {
                pairSet.add(`${uid}:${normTitle}`);
            }
            if (normTitle) {
                titleSet.add(normTitle);
            }
        });
        return {
            count: entries.length,
            pairs: Array.from(pairSet).sort().slice(0, 80),
            titles: Array.from(titleSet).sort().slice(0, 80),
            isPartial: true
        };
    }

    function scoreFingerprintMatch(curFp, storedFp) {
        if (!curFp || !storedFp || typeof curFp !== 'object' || typeof storedFp !== 'object') return 0;
        const curPairs = Array.isArray(curFp.pairs) ? curFp.pairs : [];
        const stoPairs = Array.isArray(storedFp.pairs) ? storedFp.pairs : [];
        const curTitles = Array.isArray(curFp.titles) ? curFp.titles : [];
        const stoTitles = Array.isArray(storedFp.titles) ? storedFp.titles : [];
        if (curPairs.length === 0 || stoPairs.length === 0) return 0;

        const stoPairSet = new Set(stoPairs);
        let pairMatches = 0;
        let namedPairMatches = 0;
        curPairs.forEach(p => {
            if (stoPairSet.has(p)) {
                pairMatches++;
                const colonIdx = p.indexOf(':');
                if (colonIdx !== -1 && p.slice(colonIdx + 1).trim().length > 0) {
                    namedPairMatches++;
                }
            }
        });

        const stoTitleSet = new Set(stoTitles);
        let titleMatches = 0;
        curTitles.forEach(t => {
            if (stoTitleSet.has(t)) titleMatches++;
        });

        const pairDenom = curFp.isPartial
            ? Math.max(1, Math.min(curPairs.length, stoPairs.length))
            : Math.max(1, Math.max(curPairs.length, stoPairs.length));
        const titleDenom = (curTitles.length > 0 && stoTitles.length > 0)
            ? (curFp.isPartial
                ? Math.max(1, Math.min(curTitles.length, stoTitles.length))
                : Math.max(1, Math.max(curTitles.length, stoTitles.length)))
            : 0;

        const pairRatio = pairMatches / pairDenom;
        const titleRatio = titleDenom > 0 ? (titleMatches / titleDenom) : 0;

        // 单条目世界书需标题与 UID 精确一致，避免误匹配
        if (Math.min(curPairs.length, stoPairs.length) === 1) {
            if (namedPairMatches === 1 && curFp.count === storedFp.count) {
                return 0.95;
            }
            return 0;
        }

        // 多条目世界书：优先要求至少 2 条具名条目一致，且重合率 >= 0.6
        if (namedPairMatches >= 2 && pairRatio >= 0.6) {
            return Math.min(1, 0.7 + pairRatio * 0.3);
        }
        if (titleMatches >= 2 && titleRatio >= 0.65) {
            return Math.min(0.95, 0.6 + titleRatio * 0.3);
        }
        // 纯无标题条目兜底：仅在完整匹配且数量一致时给予较低置信度
        if (curTitles.length === 0 && stoTitles.length === 0 && pairMatches >= 3 && pairRatio >= 0.85 && curFp.count === storedFp.count) {
            return 0.62;
        }
        return 0;
    }

    function getAllWorldBookNamesInSelect() {
        const names = new Set();
        const select = targetDoc.getElementById('world_editor_select');
        if (!select || !select.options) return names;
        for (let i = 0; i < select.options.length; i++) {
            const name = (select.options[i].textContent || '').trim();
            if (name && name !== '--- Pick to edit ---' && name !== '--- 选择以编辑 ---') {
                names.add(name);
            }
        }
        return names;
    }

    function worldBookExistsInSelect(wbName) {
        if (!wbName) return false;
        const all = getAllWorldBookNamesInSelect();
        if (all.size === 0) return true;
        return all.has(wbName);
    }

    function buildCurrentConfigPayload() {
        const payload = {
            magic: '__wi_folder_config__',
            version: 4,
            updatedAt: Date.now(),
            collapsed: { ...collapsedState },
            disabledGroups: { ...disabledGroups },
            groupDisabledSnapshots: { ...groupDisabledSnapshots },
            groupOrder: [...groupOrder],
            customGroups: [...customGroups],
            customGroupMap: { ...customGroupMap },
            groupDescriptions: { ...groupDescriptions }
        };
        if (currentEntryFingerprint && currentEntryFingerprint.count > 0) {
            payload.entryFingerprint = {
                count: currentEntryFingerprint.count,
                pairs: [...currentEntryFingerprint.pairs],
                titles: [...currentEntryFingerprint.titles]
            };
        }
        return payload;
    }

    function hasMeaningfulConfig(cfg) {
        if (!cfg || typeof cfg !== 'object') return false;
        return (
            (Array.isArray(cfg.customGroups) && cfg.customGroups.length > 0)
            || (cfg.customGroupMap && Object.keys(cfg.customGroupMap).length > 0)
            || (cfg.disabledGroups && Object.keys(cfg.disabledGroups).length > 0)
            || (cfg.collapsed && Object.keys(cfg.collapsed).some(k => cfg.collapsed[k]))
            || (cfg.groupDescriptions && Object.keys(cfg.groupDescriptions).some(k => String(cfg.groupDescriptions[k] || '').trim().length > 0))
            || (Array.isArray(cfg.groupOrder) && cfg.groupOrder.some(g => !isDefaultCategory(String(g))))
        );
    }

    function hasGroupingStructure(cfg) {
        if (!cfg || typeof cfg !== 'object') return false;
        return (
            (Array.isArray(cfg.customGroups) && cfg.customGroups.length > 0)
            || (cfg.customGroupMap && Object.keys(cfg.customGroupMap).length > 0)
            || (cfg.disabledGroups && Object.keys(cfg.disabledGroups).length > 0)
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

    async function writeToCharacterExtensions(wbName, payload, forceSync = false) {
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
                const charIdKey = String(charId);
                if (forceSync) {
                    purgedCharIds.delete(charIdKey);
                } else if (purgedCharIds.has(charIdKey)) {
                    continue;
                }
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

    function hasNonEmptyExtConfig(extVal) {
        if (!extVal || typeof extVal !== 'object') return false;
        return Object.keys(extVal).length > 0;
    }

    function getCharactersToPurge(wbName) {
        const result = [];
        const seenIds = new Set();
        try {
            const ctx = getSTContext();
            if (!ctx || !Array.isArray(ctx.characters)) return result;

            if (ctx.characterId !== undefined && ctx.characterId !== null && ctx.characters[ctx.characterId]) {
                const curChar = ctx.characters[ctx.characterId];
                const curExt = curChar?.data?.extensions?.[EXT_SETTING_KEY];
                if (hasNonEmptyExtConfig(curExt)) {
                    seenIds.add(String(ctx.characterId));
                    result.push({
                        charId: ctx.characterId,
                        charObj: curChar,
                        isCurrent: true
                    });
                }
            }

            if (wbName) {
                const related = findRelevantCharactersForWorldBook(wbName);
                related.forEach(item => {
                    const idStr = String(item.charId);
                    if (seenIds.has(idStr)) return;
                    const extVal = item.charObj?.data?.extensions?.[EXT_SETTING_KEY];
                    if (hasNonEmptyExtConfig(extVal)) {
                        seenIds.add(idStr);
                        result.push({
                            charId: item.charId,
                            charObj: item.charObj,
                            isCurrent: !!item.isCurrent
                        });
                    }
                });
            }
        } catch (e) {}
        return result;
    }

    async function purgeCharacterFolderConfig() {
        const wbName = getCurrentWorldBookName();
        const targets = getCharactersToPurge(wbName);
        if (targets.length === 0) {
            if (typeof triggerSlash === 'function') {
                triggerSlash('/echo severity=info 当前角色卡及关联角色卡中未检测到内置分组数据，已是纯净状态。');
            }
            return 0;
        }

        if (autoSaveTimer) {
            clearTimeout(autoSaveTimer);
            autoSaveTimer = null;
        }

        const ctx = getSTContext();
        const writer = (ctx && typeof ctx.writeExtensionField === 'function')
            ? ctx.writeExtensionField
            : (typeof targetWindow.writeExtensionField === 'function' ? targetWindow.writeExtensionField : null);

        let purgedCount = 0;
        const purgedNames = [];
        for (const target of targets) {
            const { charId, charObj, isCurrent } = target;
            try {
                const existingExt = charObj?.data?.extensions?.[EXT_SETTING_KEY];
                if (!hasNonEmptyExtConfig(existingExt)) continue;

                let nextPersistVal = null;
                if (!isCurrent && wbName && existingExt && typeof existingExt === 'object') {
                    const cloned = { ...existingExt };
                    delete cloned[wbName];
                    if (Object.keys(cloned).length > 0) {
                        charObj.data.extensions[EXT_SETTING_KEY] = cloned;
                        nextPersistVal = cloned;
                    } else {
                        delete charObj.data.extensions[EXT_SETTING_KEY];
                        nextPersistVal = null;
                    }
                } else {
                    if (charObj?.data?.extensions) {
                        delete charObj.data.extensions[EXT_SETTING_KEY];
                    }
                    nextPersistVal = null;
                }

                if (writer) {
                    await writer(charId, EXT_SETTING_KEY, nextPersistVal);
                }

                purgedCharIds.add(String(charId));
                purgedCount++;
                if (charObj?.name) purgedNames.push(charObj.name);
            } catch (e) {
                console.warn('[世界书折叠器] 清除角色卡内置分组配置失败：', charId, e);
            }
        }

        hasUnsavedChanges = false;
        updateSaveButtonUI(false);

        if (typeof triggerSlash === 'function') {
            if (purgedCount > 0) {
                const nameText = purgedNames.length > 0 ? `（${escapeForST(purgedNames.join('、'))}）` : '';
                triggerSlash(`/echo severity=success 已清除 ${purgedCount} 张角色卡${nameText}的内置分组内容！后续将暂停自动写回角色卡，您可直接导出角色卡或移除本脚本。`);
            } else {
                triggerSlash('/echo severity=warning 未能清除角色卡内置分组数据，请检查控制台日志。');
            }
        }
        return purgedCount;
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

    function removeFromExtensionSettings(wbName) {
        if (!wbName) return false;
        try {
            const ctx = getSTContext();
            const pool = ctx?.extensionSettings?.[EXT_SETTING_KEY];
            if (pool && typeof pool === 'object' && Object.prototype.hasOwnProperty.call(pool, wbName)) {
                delete pool[wbName];
                if (typeof ctx.saveSettingsDebounced === 'function') {
                    ctx.saveSettingsDebounced();
                } else if (typeof targetWindow.saveSettingsDebounced === 'function') {
                    targetWindow.saveSettingsDebounced();
                }
                return true;
            }
        } catch (e) {}
        return false;
    }

    function removeFromLocalStorage(wbName) {
        if (!wbName) return false;
        try {
            if (targetWindow.localStorage.getItem(LOCAL_STORAGE_PREFIX + wbName) !== null) {
                targetWindow.localStorage.removeItem(LOCAL_STORAGE_PREFIX + wbName);
                return true;
            }
        } catch (e) {}
        return false;
    }

    async function migrateCharacterExtensionsKey(oldWbName, newWbName, payload) {
        if (!oldWbName || !newWbName || oldWbName === newWbName || !payload) return false;
        try {
            const ctx = getSTContext();
            if (!ctx || !Array.isArray(ctx.characters)) return false;
            const writer = (typeof ctx.writeExtensionField === 'function')
                ? ctx.writeExtensionField
                : (typeof targetWindow.writeExtensionField === 'function' ? targetWindow.writeExtensionField : null);
            let migratedAny = false;
            for (let idx = 0; idx < ctx.characters.length; idx++) {
                const charObj = ctx.characters[idx];
                const existingExt = charObj?.data?.extensions?.[EXT_SETTING_KEY];
                if (!existingExt || typeof existingExt !== 'object') continue;
                if (!Object.prototype.hasOwnProperty.call(existingExt, oldWbName)) continue;
                if (purgedCharIds.has(String(idx))) continue;
                const nextMap = { ...existingExt, [newWbName]: payload };
                delete nextMap[oldWbName];
                charObj.data.extensions[EXT_SETTING_KEY] = nextMap;
                if (writer) {
                    try { await writer(idx, EXT_SETTING_KEY, nextMap); } catch (e) {}
                }
                migratedAny = true;
            }
            return migratedAny;
        } catch (e) {
            return false;
        }
    }

    // 汇总三层存储中已保存的世界书分组配置（供改名后自动指纹匹配使用）
    function collectAllStoredConfigs() {
        const merged = new Map();
        const existingBooks = getAllWorldBookNamesInSelect();

        const consider = (wbName, cfg) => {
            if (!wbName || !hasMeaningfulConfig(cfg)) return;
            const prev = merged.get(wbName);
            const curTime = typeof cfg.updatedAt === 'number' ? cfg.updatedAt : 0;
            const prevTime = prev && typeof prev.config.updatedAt === 'number' ? prev.config.updatedAt : -1;
            const curHasFp = !!(cfg.entryFingerprint && Array.isArray(cfg.entryFingerprint.pairs) && cfg.entryFingerprint.pairs.length > 0);
            const prevHasFp = !!(prev && prev.config.entryFingerprint && Array.isArray(prev.config.entryFingerprint.pairs) && prev.config.entryFingerprint.pairs.length > 0);
            const curGroups = hasGroupingStructure(cfg) ? 1 : 0;
            const prevGroups = prev ? (hasGroupingStructure(prev.config) ? 1 : 0) : -1;

            if (!prev) {
                merged.set(wbName, { wbName, config: cfg });
                return;
            }
            if (
                curGroups > prevGroups
                || (curGroups === prevGroups && (curTime > prevTime || (curTime === prevTime && curHasFp && !prevHasFp)))
            ) {
                prev.config = cfg;
            }
        };

        try {
            const ctx = getSTContext();
            const pool = ctx?.extensionSettings?.[EXT_SETTING_KEY];
            if (pool && typeof pool === 'object') {
                Object.keys(pool).forEach(k => consider(k, pool[k]));
            }
        } catch (e) {}

        try {
            const ls = targetWindow.localStorage;
            if (ls) {
                for (let i = 0; i < ls.length; i++) {
                    const key = ls.key(i);
                    if (!key || !key.startsWith(LOCAL_STORAGE_PREFIX)) continue;
                    const wbName = key.slice(LOCAL_STORAGE_PREFIX.length);
                    const parsed = parseConfigPayload(ls.getItem(key));
                    if (parsed) consider(wbName, parsed);
                }
            }
        } catch (e) {}

        try {
            const ctx = getSTContext();
            if (ctx && Array.isArray(ctx.characters)) {
                ctx.characters.forEach(charObj => {
                    const extPool = charObj?.data?.extensions?.[EXT_SETTING_KEY];
                    if (extPool && typeof extPool === 'object') {
                        Object.keys(extPool).forEach(k => consider(k, extPool[k]));
                    }
                });
            }
        } catch (e) {}

        const list = [];
        merged.forEach(({ wbName, config }) => {
            list.push({
                wbName,
                config,
                existsInSelect: existingBooks.size > 0 ? existingBooks.has(wbName) : true,
                updatedAt: typeof config.updatedAt === 'number' ? config.updatedAt : 0
            });
        });
        return list;
    }

    function findBestFingerprintMatch(targetWbName, curFp) {
        if (!curFp || !Array.isArray(curFp.pairs) || curFp.pairs.length === 0) return null;
        const candidates = collectAllStoredConfigs().filter(item => item.wbName !== targetWbName && hasGroupingStructure(item.config));
        let best = null;
        for (const item of candidates) {
            const storedFp = item.config?.entryFingerprint;
            if (!storedFp) continue;
            const score = scoreFingerprintMatch(curFp, storedFp);
            if (score < 0.6) continue;
            // 优先匹配旧名已不存在（已重命名）的世界书
            const weighted = score + (item.existsInSelect ? 0 : 0.15);
            if (!best || weighted > best.weighted || (weighted === best.weighted && (item.updatedAt || 0) > (best.item.updatedAt || 0))) {
                best = { item, score, weighted };
            }
        }
        return best;
    }

    function migrateWorldBookConfig(oldWbName, newWbName, sourceCfg, options = {}) {
        if (!newWbName || !sourceCfg || typeof sourceCfg !== 'object') return false;
        const { removeOldKey = false, notifyReason = '' } = options;

        if (!applyParsedConfig(sourceCfg)) return false;

        if (sourceCfg.entryFingerprint && !currentEntryFingerprint) {
            currentEntryFingerprint = {
                count: sourceCfg.entryFingerprint.count || 0,
                pairs: Array.isArray(sourceCfg.entryFingerprint.pairs) ? [...sourceCfg.entryFingerprint.pairs] : [],
                titles: Array.isArray(sourceCfg.entryFingerprint.titles) ? [...sourceCfg.entryFingerprint.titles] : [],
                isPartial: false
            };
        }

        const payload = buildCurrentConfigPayload();
        writeToLocalStorage(newWbName, payload);
        writeToExtensionSettings(newWbName, payload);
        syncCurrentWorldBookToCache();

        if (removeOldKey && oldWbName && oldWbName !== newWbName && !worldBookExistsInSelect(oldWbName)) {
            removeFromExtensionSettings(oldWbName);
            removeFromLocalStorage(oldWbName);
            wbConfigCache.delete(oldWbName);
            migrateCharacterExtensionsKey(oldWbName, newWbName, payload);
        } else {
            writeToCharacterExtensions(newWbName, payload, false);
        }

        hasUnsavedChanges = false;
        updateSaveButtonUI(false);

        if (notifyReason && typeof triggerSlash === 'function') {
            triggerSlash(`/echo severity=success ${notifyReason}`);
        }
        return true;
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

        // 在切换/重命名清空内存前，先捕获上一本世界书的快照以支持实时重命名无损迁移
        const prevLoadedName = loadedWorldBookName;
        const prevLoadedPayload = prevLoadedName ? buildCurrentConfigPayload() : null;
        const prevLoadedHasMeaningful = !!(prevLoadedPayload && hasMeaningfulConfig(prevLoadedPayload));
        const prevLoadedFp = currentEntryFingerprint || buildFingerprintFromDom(container);

        loadedWorldBookName = wbName;
        currentEntryFingerprint = buildFingerprintFromDom(container);
        legacyConfigEntryUid = legacyEntry
            ? String(legacyEntry.getAttribute('uid') || legacyEntry.dataset.uid || 'legacy')
            : null;

        hasUnsavedChanges = false;
        collapsedState = {};
        disabledGroups = {};
        groupDisabledSnapshots = {};
        groupDescriptions = {};
        editingDescCategory = null;
        groupOrder = [];
        customGroups = [];
        customGroupMap = {};
        selectedEntryKeys.clear(); selectedEmptyGroups.clear();
        rangeAnchorKey = null;
        pendingNewEntryTargetGroup = null;
        pendingNewEntryKnownKeys = null;
        pendingNewEntryUntil = 0;
        undoStack = [];

        // 1. 优先从三层零污染存储（extensionSettings / 角色卡 extensions / localStorage）读取
        const zeroCfg = readZeroPollutionConfig(wbName);
        if (hasMeaningfulConfig(zeroCfg) && applyParsedConfig(zeroCfg)) {
            pendingRenameSnapshot = null;
            updateSaveButtonUI();
            // 若已有配置尚未附带内容指纹，后台静默补写指纹以保障后续重命名防丢失
            if (!zeroCfg.entryFingerprint) {
                (async () => {
                    const fullEntries = await getFullWorldBookEntries(wbName);
                    if (wbName !== loadedWorldBookName || !Array.isArray(fullEntries)) return;
                    const fp = buildFingerprintFromRawEntries(fullEntries);
                    if (fp) {
                        currentEntryFingerprint = fp;
                        const enriched = { ...zeroCfg, entryFingerprint: { count: fp.count, pairs: fp.pairs, titles: fp.titles } };
                        writeToLocalStorage(wbName, enriched);
                        writeToExtensionSettings(wbName, enriched);
                    }
                })();
            }
            return;
        }

        // 2. 实时重命名拦截：旧世界书已从下拉列表中消失，说明用户刚刚对当前世界书进行了改名
        const activeSnap = (pendingRenameSnapshot && (Date.now() - pendingRenameSnapshot.createdAt < 120000))
            ? pendingRenameSnapshot
            : null;
        const liveRenameSource = (activeSnap && activeSnap.oldWbName && activeSnap.oldWbName !== wbName && !worldBookExistsInSelect(activeSnap.oldWbName))
            ? activeSnap
            : ((prevLoadedName && prevLoadedName !== wbName && prevLoadedHasMeaningful && !worldBookExistsInSelect(prevLoadedName))
                ? { oldWbName: prevLoadedName, config: prevLoadedPayload, fingerprint: prevLoadedFp }
                : null);

        if (liveRenameSource && hasMeaningfulConfig(liveRenameSource.config)) {
            const domFp = currentEntryFingerprint;
            const fpMatches = !domFp || !liveRenameSource.fingerprint
                || scoreFingerprintMatch(domFp, liveRenameSource.fingerprint) >= 0.6
                || !!activeSnap;
            if (fpMatches) {
                pendingRenameSnapshot = null;
                migrateWorldBookConfig(liveRenameSource.oldWbName, wbName, liveRenameSource.config, {
                    removeOldKey: true,
                    notifyReason: `检测到世界书已重命名（“${escapeForST(liveRenameSource.oldWbName)}” → “${escapeForST(wbName)}”），已自动无损迁移全部分组配置！`
                });
                return;
            }
        }

        // 3. 离线/跨会话改名自动识别：通过条目指纹匹配已存储的配置
        if (currentEntryFingerprint) {
            const fpMatch = findBestFingerprintMatch(wbName, currentEntryFingerprint);
            if (fpMatch && fpMatch.item) {
                pendingRenameSnapshot = null;
                migrateWorldBookConfig(fpMatch.item.wbName, wbName, fpMatch.item.config, {
                    removeOldKey: !fpMatch.item.existsInSelect,
                    notifyReason: `检测到世界书内容匹配原名“${escapeForST(fpMatch.item.wbName)}”，已自动保留全部分组配置！`
                });
                return;
            }
        }

        // 4. 向后兼容：若零污染存储尚无该世界书记录，但检测到旧版 __WI_FOLDER_CONFIG__ 条目，自动无损迁移到零污染存储
        if (legacyEntry) {
            const contentEl = getEntryContentTextarea(legacyEntry);
            if (contentEl && contentEl.value && applyParsedConfig(contentEl.value)) {
                saveConfigToWorldBook(true);
                updateSaveButtonUI();
                return;
            }
        }

        updateSaveButtonUI();

        // 5. 后台异步读取完整条目：补充完整指纹进行二次自动匹配或检查旧版隐藏条目
        (async () => {
            const fullEntries = await getFullWorldBookEntries(wbName);
            if (wbName !== loadedWorldBookName || !Array.isArray(fullEntries)) return;

            const fullFp = buildFingerprintFromRawEntries(fullEntries);
            if (fullFp) {
                currentEntryFingerprint = fullFp;
            }

            if (!hasMeaningfulConfig(buildCurrentConfigPayload())) {
                // 5a. 用完整条目指纹再次尝试自动识别（解决分页或首帧 DOM 尚未渲染完成的情况）
                if (fullFp) {
                    const asyncMatch = findBestFingerprintMatch(wbName, fullFp);
                    if (asyncMatch && asyncMatch.item) {
                        migrateWorldBookConfig(asyncMatch.item.wbName, wbName, asyncMatch.item.config, {
                            removeOldKey: !asyncMatch.item.existsInSelect,
                            notifyReason: `检测到世界书内容匹配原名“${escapeForST(asyncMatch.item.wbName)}”，已自动保留全部分组配置！`
                        });
                        clusterEntriesByCategory(true);
                        updateSaveButtonUI();
                        return;
                    }
                }

                // 5b. 检查旧版 __WI_FOLDER_CONFIG__ 隐藏条目
                const legacyRaw = fullEntries.find(e => ((e?.name || e?.comment || '') + '').trim() === CONFIG_ENTRY_NAME);
                if (legacyRaw) {
                    legacyConfigEntryUid = String(legacyRaw.uid ?? 'legacy');
                    if (legacyRaw.content && applyParsedConfig(legacyRaw.content)) {
                        await saveConfigToWorldBook(true);
                        clusterEntriesByCategory(true);
                    }
                    updateSaveButtonUI();
                }
            }
        })();
    }

    function updateSaveButtonUI(saving = false) {
        const toolbar = targetDoc.getElementById(TOOLBAR_ID);
        if (!toolbar) return;
        const moreBtn = toolbar.querySelector('[data-action="toolbar-more"]');
        if (moreBtn) {
            const hasLegacy = legacyConfigEntryUid !== null;
            const needsSync = hasUnsavedChanges || saving;
            moreBtn.classList.toggle('has-warn-dot', hasLegacy);
            moreBtn.classList.toggle('has-dot', !hasLegacy && needsSync);
            moreBtn.title = hasLegacy
                ? '更多操作（检测到旧版隐藏配置条目，点击可一键清理）'
                : (saving ? '正在同步分组配置到角色卡...' : '更多操作（导入/导出、同步、净化角色卡）');
        }
    }

    // 仅在本地静默记忆折叠状态，不弹出同步提示，也不触发角色卡元数据写回（绝不覆盖已有的有效分组配置）
    function saveCollapsedStateSilently() {
        const wbName = getCurrentWorldBookName();
        if (!wbName || wbName !== loadedWorldBookName) return;
        const existingExt = readFromExtensionSettings(wbName);
        const existingLocal = readFromLocalStorage(wbName);
        const base = (existingExt && typeof existingExt === 'object')
            ? existingExt
            : ((existingLocal && typeof existingLocal === 'object') ? existingLocal : null);
        const payload = buildCurrentConfigPayload();
        // 防御性保护：若磁盘上已有有效分组结构而当前内存为空，仅更新 collapsed，避免意外清空分组
        if (base && hasGroupingStructure(base) && !hasGroupingStructure(payload)) {
            const safePayload = {
                ...base,
                collapsed: { ...(base.collapsed || {}), ...collapsedState }
            };
            writeToLocalStorage(wbName, safePayload);
            writeToExtensionSettings(wbName, safePayload);
            return;
        }
        payload.updatedAt = (base && typeof base.updatedAt === 'number') ? base.updatedAt : 0;
        writeToLocalStorage(wbName, payload);
        writeToExtensionSettings(wbName, payload);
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

        if (wbName === loadedWorldBookName) {
            const fullFp = buildFingerprintFromRawEntries(allEntries);
            if (fullFp) currentEntryFingerprint = fullFp;
        }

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

    // 同步清空自身 DOM 修改产生的监听队列并立即解锁，消除定时器延迟带来的监听盲区
    function flushObserverAndUnlock() {
        if (listObserver) {
            try { listObserver.takeRecords(); } catch (e) {}
        }
        if (entriesObserver) {
            try { entriesObserver.takeRecords(); } catch (e) {}
        }
        isUpdating = false;
    }

    function releaseContainerHeight() {
        if (heightLockTimer) {
            clearTimeout(heightLockTimer);
            heightLockTimer = null;
        }
        if (lockedHeightContainer && lockedHeightContainer.isConnected) {
            lockedHeightContainer.style.minHeight = lockedHeightPrevVal;
        }
        lockedHeightContainer = null;
        lockedHeightPrevVal = '';
    }

    // 在原生清空并重绘列表的短暂空窗期内锁定容器高度，避免界面塌陷与滚动条跳动
    function lockContainerHeight(container, duration = 1200, captureScroll = true) {
        if (!container || !container.isConnected) return;
        if (captureScroll) {
            const scrollEl = getScrollParent(container);
            if (scrollEl) {
                savedScrollState = { el: scrollEl, top: scrollEl.scrollTop };
            }
        }
        const h = container.offsetHeight;
        if (h > 40) {
            if (lockedHeightContainer !== container) {
                releaseContainerHeight();
                lockedHeightContainer = container;
                lockedHeightPrevVal = container.style.minHeight || '';
            }
            container.style.minHeight = h + 'px';
        }
        if (heightLockTimer) clearTimeout(heightLockTimer);
        heightLockTimer = setTimeout(() => {
            releaseContainerHeight();
            savedScrollState = null;
        }, duration);
    }

    function clearSwitchReloadGuard() {
        if (switchGuardTimer) {
            clearTimeout(switchGuardTimer);
            switchGuardTimer = null;
        }
        const container = getEntriesContainer();
        if (container) {
            container.classList.remove('st-wi-reloading');
        }
    }

    function startSwitchReloadGuard(duration = 1800) {
        fastRestoreUntil = Math.max(fastRestoreUntil, Date.now() + duration);
        const container = getEntriesContainer();
        if (container) {
            container.classList.add('st-wi-reloading');
        }
        if (switchGuardTimer) clearTimeout(switchGuardTimer);
        switchGuardTimer = setTimeout(() => {
            switchGuardTimer = null;
            const cur = getEntriesContainer();
            if (cur) cur.classList.remove('st-wi-reloading');
        }, duration);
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
            const savedChar = await writeToCharacterExtensions(wbName, payload, !silent);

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
            pushUndoSnapshot('导入分组配置');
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

    // 提取条目触发关键词（兼容主/次关键词输入框与 select2 标签列表）
    function getEntryKeys(entryEl) {
        if (!entryEl) return '';
        const parts = [];
        const fields = entryEl.querySelectorAll('textarea[name="key"], input[name="key"], textarea[name="keysecondary"], input[name="keysecondary"]');
        fields.forEach(el => {
            if (typeof el.value === 'string' && el.value.trim()) {
                parts.push(el.value.trim());
            }
        });
        if (parts.length === 0) {
            entryEl.querySelectorAll('.select2-selection__choice').forEach(tag => {
                const txt = (tag.getAttribute('title') || tag.textContent || '').replace(/^[×✕]\s*/, '').trim();
                if (txt) parts.push(txt);
            });
        }
        return parts.join(' ').toLowerCase();
    }

    // 纯 DOM 安全渲染搜索命中词条高亮（仅用于分组标题）
    function renderHighlightedText(el, rawText, query) {
        if (!el) return;
        const text = String(rawText || '');
        if (!query) {
            if (el.dataset.hlKey !== '' || el.textContent !== text) {
                el.textContent = text;
                el.dataset.hlKey = '';
            }
            return;
        }
        const lowerText = text.toLowerCase();
        const lowerQuery = query.toLowerCase();
        const hlKey = `${text}\u0000${lowerQuery}`;
        if (el.dataset.hlKey === hlKey) return;

        let idx = lowerText.indexOf(lowerQuery);
        if (idx === -1) {
            el.textContent = text;
            el.dataset.hlKey = hlKey;
            return;
        }

        const frag = targetDoc.createDocumentFragment();
        let pos = 0;
        const qLen = lowerQuery.length;
        while (idx !== -1) {
            if (idx > pos) {
                frag.appendChild(targetDoc.createTextNode(text.slice(pos, idx)));
            }
            const mark = targetDoc.createElement('mark');
            mark.className = 'wi-search-hl';
            mark.textContent = text.slice(idx, idx + qLen);
            frag.appendChild(mark);
            pos = idx + qLen;
            idx = lowerText.indexOf(lowerQuery, pos);
        }
        if (pos < text.length) {
            frag.appendChild(targetDoc.createTextNode(text.slice(pos)));
        }
        el.textContent = '';
        el.appendChild(frag);
        el.dataset.hlKey = hlKey;
    }

    function syncEntryMoveBtnVisibility(container = null) {
        const target = container || getEntriesContainer();
        if (target) {
            target.classList.toggle(HIDE_ENTRY_BTN_CLASS, hideEntryMoveBtn);
        }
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

    // 5. 统一浮层菜单、常驻极简主工具栏、独立新建条与吸顶批量管理栏
    function closeActivePopover(immediate = false) {
        const old = targetDoc.getElementById(POPOVER_ID);
        activePopoverAnchor = null;
        if (!old) return;
        if (immediate) {
            old.remove();
            return;
        }
        // 先立即视觉隐藏并移除 ID，延迟到当前点击事件派发结束后再脱离 DOM，
        // 防止酒馆外层抽屉监听器因 e.target 脱离 DOM 而误判为“点击外部”关闭世界书面板
        old.removeAttribute('id');
        old.style.display = 'none';
        old.style.pointerEvents = 'none';
        setTimeout(() => {
            if (old.parentNode) old.remove();
        }, 0);
    }

    function openPopoverMenu(anchorEl, buildContentFn, forceKeepOpen = false) {
        if (!anchorEl) return;
        // 再次点击同一锚点按钮则收起（子菜单原地切换时跳过收起）
        if (!forceKeepOpen && activePopoverAnchor === anchorEl && targetDoc.getElementById(POPOVER_ID)) {
            closeActivePopover();
            return;
        }
        closeActivePopover(true);

        const pop = targetDoc.createElement('div');
        pop.id = POPOVER_ID;
        // 拦截浮层上的指针/鼠标/触摸事件冒泡，避免触发酒馆外层“点击外部关闭世界书抽屉”逻辑
        ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(evtName => {
            pop.addEventListener(evtName, (e) => e.stopPropagation());
        });
        buildContentFn(pop);

        // 优先挂载到世界书抽屉容器内部，使外层捕获/冒泡监听均识别为“世界书面板内部点击”
        const drawerHost = (typeof anchorEl.closest === 'function' && anchorEl.closest('.drawer-content, #WorldInfo, #world_popup'))
            || targetDoc.getElementById('WorldInfo')
            || targetDoc.getElementById('world_popup')
            || targetDoc.body;
        drawerHost.appendChild(pop);
        activePopoverAnchor = anchorEl;

        // 动态计算不越界浮层坐标，并自动补偿父容器 backdrop-filter/transform 产生的 fixed 偏移
        pop.style.left = '0px';
        pop.style.top = '0px';
        const baseRect = pop.getBoundingClientRect();
        const rect = anchorEl.getBoundingClientRect();
        const popRect = pop.getBoundingClientRect();
        const vw = targetWindow.innerWidth || 1000;
        const vh = targetWindow.innerHeight || 800;
        const margin = 8;

        let left = rect.right - popRect.width;
        if (left < margin) left = rect.left;
        if (left + popRect.width > vw - margin) left = Math.max(margin, vw - popRect.width - margin);

        let top = rect.bottom + 5;
        if (top + popRect.height > vh - margin) {
            const aboveTop = rect.top - popRect.height - 5;
            top = aboveTop >= margin ? aboveTop : Math.max(margin, vh - popRect.height - margin);
        }

        pop.style.left = Math.round(left - baseRect.left) + 'px';
        pop.style.top = Math.round(top - baseRect.top) + 'px';
    }

    function createPopoverItem({ icon = '', label = '', sub = '', className = '', isCurrent = false, isDisabled = false, onClick = null }) {
        const item = targetDoc.createElement('div');
        item.className = 'wi-pop-item'
            + (className ? ' ' + className : '')
            + (isCurrent ? ' is-current' : '')
            + (isDisabled ? ' is-disabled' : '');
        item.innerHTML = `
            <span class="wi-pop-item-icon">${icon ? `<i class="${icon}"></i>` : ''}</span>
            <span class="wi-pop-item-body">
                <span class="wi-pop-item-label"></span>
                ${sub ? '<span class="wi-pop-item-sub"></span>' : ''}
            </span>
            ${isCurrent ? '<i class="fa-solid fa-check wi-pop-check"></i>' : ''}
        `;
        item.querySelector('.wi-pop-item-label').textContent = label;
        if (sub) {
            const subEl = item.querySelector('.wi-pop-item-sub');
            if (subEl) subEl.textContent = sub;
        }
        if (typeof onClick === 'function' && !isDisabled) {
            item.addEventListener('mousedown', (e) => e.stopPropagation());
            item.addEventListener('pointerdown', (e) => e.stopPropagation());
            item.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                onClick(item, e);
            });
        }
        return item;
    }

    function createPopoverDivider() {
        const div = targetDoc.createElement('div');
        div.className = 'wi-pop-divider';
        return div;
    }

    // 轻量级内存撤销引擎（仅保存在当前会话内存，零存储污染，步数上限可自定义）
    function cloneSnapshotsDict(src) {
        const out = {};
        if (!src || typeof src !== 'object') return out;
        Object.keys(src).forEach(k => {
            out[k] = Array.isArray(src[k]) ? [...src[k]] : src[k];
        });
        return out;
    }

    function captureFolderSnapshot(label = '分组调整') {
        return {
            label: String(label || '分组调整'),
            collapsedState: { ...collapsedState },
            disabledGroups: { ...disabledGroups },
            groupDisabledSnapshots: cloneSnapshotsDict(groupDisabledSnapshots),
            groupOrder: [...groupOrder],
            customGroups: [...customGroups],
            customGroupMap: { ...customGroupMap },
            groupDescriptions: { ...groupDescriptions }
        };
    }

    function pushUndoSnapshot(label = '分组调整') {
        if (undoLimit <= 0) return;
        undoStack.push(captureFolderSnapshot(label));
        if (undoStack.length > undoLimit) {
            undoStack.splice(0, undoStack.length - undoLimit);
        }
    }

    function setUndoLimit(rawVal) {
        const parsed = parseInt(rawVal, 10);
        const next = Number.isNaN(parsed)
            ? DEFAULT_UNDO_LIMIT
            : Math.max(0, Math.min(MAX_UNDO_LIMIT, parsed));
        undoLimit = next;
        writeIntPref(PREF_UNDO_LIMIT_KEY, undoLimit);
        if (undoLimit === 0) {
            undoStack = [];
        } else if (undoStack.length > undoLimit) {
            undoStack.splice(0, undoStack.length - undoLimit);
        }
        return undoLimit;
    }

    function performUndo() {
        if (undoStack.length === 0) {
            if (typeof triggerSlash === 'function') {
                triggerSlash('/echo severity=info 当前没有可撤销的操作记录。');
            }
            return false;
        }
        const snap = undoStack.pop();
        collapsedState = { ...snap.collapsedState };
        disabledGroups = { ...snap.disabledGroups };
        groupDisabledSnapshots = cloneSnapshotsDict(snap.groupDisabledSnapshots);
        groupOrder = [...snap.groupOrder];
        customGroups = [...snap.customGroups];
        customGroupMap = { ...snap.customGroupMap };
        groupDescriptions = snap.groupDescriptions ? { ...snap.groupDescriptions } : {};
        editingDescCategory = null;

        syncCurrentWorldBookToCache();
        markUnsaved();
        clusterEntriesByCategory();

        if (typeof triggerSlash === 'function') {
            const leftHint = undoStack.length > 0 ? `（还可继续撤销 ${undoStack.length} 步）` : '（已回到最早快照）';
            triggerSlash(`/echo severity=success 已撤销“${escapeForST(snap.label)}”${leftHint}。`);
        }
        return true;
    }

    function getAllCustomGroupNames() {
        return Array.from(new Set([
            ...groupOrder.filter(g => !isDefaultCategory(g)),
            ...customGroups.filter(g => !isDefaultCategory(g)),
            ...Object.values(customGroupMap).filter(g => g && !isDefaultCategory(g))
        ]));
    }

    // 统一新建分组逻辑（顶栏新建与条目快选新建共用）
    function createGroupByName(rawName, silentEcho = false, undoLabel = null) {
        const name = (rawName || '').trim();
        if (!name) return null;
        if (isDefaultCategory(name)) {
            if (typeof triggerSlash === 'function') {
                triggerSlash('/echo severity=warning 不能使用系统保留的“未分组（默认）”名称，请换一个分组名。');
            }
            return null;
        }
        pushUndoSnapshot(undoLabel || `新建分组“${name}”`);
        if (!customGroups.includes(name)) {
            customGroups.push(name);
        }
        if (!groupOrder.includes(name)) {
            const defaultIdx = groupOrder.findIndex(g => isDefaultCategory(g));
            if (defaultIdx !== -1) {
                groupOrder.splice(defaultIdx + 1, 0, name);
            } else {
                groupOrder.unshift(name);
            }
        }
        collapsedState[name] = false;
        syncCurrentWorldBookToCache();
        markUnsaved();
        if (!silentEcho) {
            renderFolders();
            if (typeof triggerSlash === 'function') {
                triggerSlash(`/echo severity=success 已新建分组：${escapeForST(name)}（已自动保存）`);
            }
        }
        return name;
    }

    function areAllGroupsCollapsed() {
        const container = getEntriesContainer();
        if (!container) return false;
        const headers = Array.from(container.querySelectorAll('.' + HEADER_CLASS));
        if (headers.length === 0) return false;
        return headers.every(h => !!collapsedState[h.dataset.wiCategory]);
    }

    function updateExpandCollapseButtonUI() {
        const toolbar = targetDoc.getElementById(TOOLBAR_ID);
        if (!toolbar) return;
        const btn = toolbar.querySelector('[data-action="toggle-expand-all"]');
        if (!btn) return;
        const allCollapsed = areAllGroupsCollapsed();
        btn.title = allCollapsed ? '展开所有分组' : '折叠所有分组';
        btn.innerHTML = allCollapsed
            ? '<i class="fa-solid fa-angles-down"></i>'
            : '<i class="fa-solid fa-angles-up"></i>';
    }

    function openToolbarMoreMenu(anchorBtn) {
        openPopoverMenu(anchorBtn, (pop) => {
            const latestUndo = undoStack.length > 0 ? undoStack[undoStack.length - 1] : null;
            const undoItem = createPopoverItem({
                icon: 'fa-solid fa-rotate-left',
                label: latestUndo ? `撤销：${latestUndo.label}` : '撤销上一步',
                sub: undoLimit <= 0
                    ? '当前已关闭撤销记录（可在下方重新开启）'
                    : (latestUndo
                        ? `当前已存 ${undoStack.length}/${undoLimit} 步 · 点击回退分组结构`
                        : `暂无可撤销操作（最多保存 ${undoLimit} 步）`),
                isDisabled: !latestUndo,
                onClick: () => {
                    closeActivePopover();
                    performUndo();
                }
            });
            pop.appendChild(undoItem);

            // 紧凑撤销步数配置行（预设胶囊 + 0~50 自定义输入，即时生效）
            const limitRow = targetDoc.createElement('div');
            limitRow.className = 'wi-pop-undo-limit-row';
            limitRow.innerHTML = `
                <span class="wi-pop-undo-label">撤销步数</span>
                <div class="wi-pop-undo-controls">
                    <span class="wi-pop-undo-chip" data-undo-preset="0" title="关闭撤销记录">关</span>
                    <span class="wi-pop-undo-chip" data-undo-preset="3" title="默认保存 3 步">3</span>
                    <span class="wi-pop-undo-chip" data-undo-preset="5" title="保存 5 步">5</span>
                    <span class="wi-pop-undo-chip" data-undo-preset="10" title="保存 10 步">10</span>
                    <input type="number" class="wi-pop-undo-num" min="0" max="${MAX_UNDO_LIMIT}" title="自定义保存步数（0~${MAX_UNDO_LIMIT}）" />
                </div>
            `;
            const numInput = limitRow.querySelector('.wi-pop-undo-num');
            const chips = Array.from(limitRow.querySelectorAll('.wi-pop-undo-chip'));
            const refreshUndoRowUI = () => {
                chips.forEach(chip => {
                    chip.classList.toggle('active', Number(chip.dataset.undoPreset) === undoLimit);
                });
                if (numInput && targetDoc.activeElement !== numInput) {
                    numInput.value = String(undoLimit);
                }
                const curLatest = undoStack.length > 0 ? undoStack[undoStack.length - 1] : null;
                undoItem.classList.toggle('is-disabled', !curLatest);
                const lblEl = undoItem.querySelector('.wi-pop-item-label');
                const subEl = undoItem.querySelector('.wi-pop-item-sub');
                if (lblEl) lblEl.textContent = curLatest ? `撤销：${curLatest.label}` : '撤销上一步';
                if (subEl) {
                    subEl.textContent = undoLimit <= 0
                        ? '当前已关闭撤销记录（可在下方重新开启）'
                        : (curLatest
                            ? `当前已存 ${undoStack.length}/${undoLimit} 步 · 点击回退分组结构`
                            : `暂无可撤销操作（最多保存 ${undoLimit} 步）`);
                }
            };
            refreshUndoRowUI();

            chips.forEach(chip => {
                chip.addEventListener('click', (e) => {
                    e.stopPropagation();
                    setUndoLimit(chip.dataset.undoPreset);
                    if (numInput) numInput.value = String(undoLimit);
                    refreshUndoRowUI();
                });
            });
            numInput.addEventListener('keydown', (e) => {
                e.stopPropagation();
                if (e.key === 'Enter') {
                    e.preventDefault();
                    setUndoLimit(numInput.value);
                    numInput.value = String(undoLimit);
                    refreshUndoRowUI();
                    numInput.blur();
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    closeActivePopover();
                }
            });
            numInput.addEventListener('change', (e) => {
                e.stopPropagation();
                setUndoLimit(numInput.value);
                numInput.value = String(undoLimit);
                refreshUndoRowUI();
            });
            pop.appendChild(limitRow);
            pop.appendChild(createPopoverDivider());

            if (legacyConfigEntryUid !== null) {
                pop.appendChild(createPopoverItem({
                    icon: 'fa-solid fa-broom',
                    label: '清理旧版隐藏配置条目',
                    sub: '数据已安全迁移，清理后世界书更纯净',
                    className: 'warn',
                    onClick: () => {
                        closeActivePopover();
                        removeLegacyConfigEntryFromWorldBook();
                    }
                }));
                pop.appendChild(createPopoverDivider());
            }

            pop.appendChild(createPopoverItem({
                icon: isSavingConfig ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-cloud-arrow-up',
                label: isSavingConfig ? '正在同步到角色卡...' : '立即同步到角色卡',
                sub: hasUnsavedChanges ? '有新改动待同步（默认自动保存）' : '已自动保存 · 点击可强制同步并清理失效映射',
                onClick: () => {
                    closeActivePopover();
                    saveConfigToWorldBook(false);
                }
            }));

            pop.appendChild(createPopoverItem({
                icon: 'fa-solid fa-repeat',
                label: isReplaceBarOpen ? '收起分组名查找替换' : '批量替换分组名',
                sub: '按词条批量查找并替换（或删除）多个分组名称',
                onClick: () => {
                    closeActivePopover();
                    isReplaceBarOpen = !isReplaceBarOpen;
                    if (isReplaceBarOpen) {
                        isNewGroupBarOpen = false;
                        syncNewGroupBarUI(false);
                    }
                    syncReplaceBarUI(true);
                }
            }));

            pop.appendChild(createPopoverItem({
                icon: 'fa-solid fa-wand-magic-sparkles',
                label: '按前缀自动归组',
                sub: '仅整理未分组条目（识别 [分类]、【分类】、分类- 等）',
                onClick: () => {
                    closeActivePopover();
                    autoGroupByTitlePrefix();
                }
            }));

            pop.appendChild(createPopoverItem({
                icon: 'fa-solid fa-layer-group',
                label: '修复分组排序',
                sub: '将分散的同组条目重新聚拢对齐',
                onClick: () => {
                    closeActivePopover();
                    clusterEntriesByCategory();
                }
            }));

            pop.appendChild(createPopoverItem({
                icon: hideEntryMoveBtn ? 'fa-solid fa-eye' : 'fa-solid fa-eye-slash',
                label: hideEntryMoveBtn ? '显示条目归组按钮' : '隐藏条目归组按钮',
                sub: hideEntryMoveBtn
                    ? '当前已隐藏条目左侧快捷文件夹图标，点击恢复'
                    : '隐藏每条目左侧的快捷文件夹图标，仍可用批量归组',
                onClick: () => {
                    hideEntryMoveBtn = !hideEntryMoveBtn;
                    writeBoolPref(PREF_HIDE_ENTRY_BTN_KEY, hideEntryMoveBtn);
                    syncEntryMoveBtnVisibility();
                    closeActivePopover();
                }
            }));

            pop.appendChild(createPopoverDivider());

            pop.appendChild(createPopoverItem({
                icon: 'fa-solid fa-file-export',
                label: '导出分组配置 (JSON)',
                sub: '下载文件并复制到剪贴板',
                onClick: () => {
                    closeActivePopover();
                    exportFolderConfigJson();
                }
            }));

            pop.appendChild(createPopoverItem({
                icon: 'fa-solid fa-file-import',
                label: '导入分组配置 (JSON)',
                sub: '从 JSON 文件还原当前世界书分组',
                onClick: () => {
                    closeActivePopover();
                    importFolderConfigJson();
                }
            }));

            pop.appendChild(createPopoverDivider());

            pop.appendChild(createPopoverItem({
                icon: 'fa-solid fa-eraser',
                label: '净化角色卡内置数据',
                sub: '移除随卡存储的分组元数据，便于纯净导出',
                className: 'danger',
                onClick: async (itemEl) => {
                    if (itemEl.dataset.confirming === 'true') {
                        closeActivePopover();
                        await purgeCharacterFolderConfig();
                        return;
                    }
                    const targets = getCharactersToPurge(getCurrentWorldBookName());
                    if (targets.length === 0) {
                        closeActivePopover();
                        if (typeof triggerSlash === 'function') {
                            triggerSlash('/echo severity=info 当前角色卡及关联角色卡中未检测到内置分组数据，已是纯净状态。');
                        }
                        return;
                    }
                    itemEl.dataset.confirming = 'true';
                    itemEl.classList.add('confirming');
                    const labelEl = itemEl.querySelector('.wi-pop-item-label');
                    const subEl = itemEl.querySelector('.wi-pop-item-sub');
                    const iconEl = itemEl.querySelector('.wi-pop-item-icon i');
                    if (iconEl) iconEl.className = 'fa-solid fa-triangle-exclamation';
                    if (labelEl) labelEl.textContent = `再次点击确认净化（${targets.length} 张角色卡）`;
                    if (subEl) subEl.textContent = '仅清除内置分组元数据，不影响角色卡与条目本身';
                }
            }));
        });
    }

    function openGroupMoreMenu(anchorBtn, header, category) {
        const container = getEntriesContainer();
        const isDefaultGroup = isDefaultCategory(category);
        const domEntries = container
            ? getEntryElements(container).filter(el => (el.dataset.wiCategory || DEFAULT_GROUP_NAME) === category)
            : [];
        const totalCount = domEntries.length;
        let enabledCount = 0;
        for (let i = 0; i < totalCount; i++) {
            if (isEntryEnabled(domEntries[i])) enabledCount++;
        }

        openPopoverMenu(anchorBtn, (pop) => {
            const titleHeader = targetDoc.createElement('div');
            titleHeader.className = 'wi-pop-header';
            titleHeader.textContent = `分组：${category}`;
            pop.appendChild(titleHeader);

            pop.appendChild(createPopoverItem({
                icon: 'fa-solid fa-file-circle-plus',
                label: '在此分组新建条目',
                sub: '创建新世界书条目并直接归入当前分组',
                onClick: () => {
                    closeActivePopover();
                    createNewEntryInGroup(category);
                }
            }));

            const switchLabel = totalCount === 0
                ? '组内暂无条目'
                : (enabledCount > 0 ? '一键全关组内条目' : '一键全开组内条目');
            const switchSub = totalCount === 0
                ? '添加条目后可批量开关'
                : `直接修改各条目原生开关（当前 ${enabledCount}/${totalCount} 启用）`;

            pop.appendChild(createPopoverItem({
                icon: isBatchSwitchingEntries ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-power-off',
                label: switchLabel,
                sub: switchSub,
                isDisabled: totalCount === 0 || isBatchSwitchingEntries,
                onClick: () => {
                    closeActivePopover();
                    toggleAllEntriesInGroup(category);
                }
            }));

            const curDescText = String(groupDescriptions[category] || '').trim();
            const hasCurDesc = curDescText.length > 0;
            pop.appendChild(createPopoverItem({
                icon: 'fa-regular fa-note-sticky',
                label: hasCurDesc ? '编辑分组描述' : '添加分组描述',
                sub: hasCurDesc
                    ? (curDescText.length > 26 ? curDescText.slice(0, 26) + '…' : curDescText)
                    : '在分组顶部显示简短说明（清空即自动隐藏）',
                onClick: () => {
                    closeActivePopover();
                    startEditGroupDescription(category);
                }
            }));

            pop.appendChild(createPopoverItem({
                icon: 'fa-solid fa-file-export',
                label: '复制 / 移动到其他世界书',
                sub: totalCount === 0
                    ? (isDefaultGroup ? '组内暂无条目' : '将此空分组结构复制到其他世界书')
                    : `将组内全部 ${totalCount} 条复制或移动到其他世界书`,
                isDisabled: (totalCount === 0 && isDefaultGroup) || isTransferringEntries,
                onClick: () => {
                    closeActivePopover();
                    openCrossWorldBookTransferModal({
                        mode: 'group',
                        sourceCategory: category
                    });
                }
            }));

            if (!isDefaultGroup) {
                const otherGroups = getAllCustomGroupNames().filter(g => g !== category);
                pop.appendChild(createPopoverDivider());

                pop.appendChild(createPopoverItem({
                    icon: 'fa-solid fa-pen',
                    label: '重命名分组',
                    onClick: () => {
                        closeActivePopover();
                        setTimeout(() => startInlineRename(header, category), 0);
                    }
                }));

                pop.appendChild(createPopoverItem({
                    icon: 'fa-solid fa-code-merge',
                    label: '合并到其他分组',
                    sub: otherGroups.length > 0
                        ? '将组内条目并入目标分组并移除本组'
                        : '需要至少 2 个自定义分组才可合并',
                    isDisabled: otherGroups.length === 0,
                    onClick: () => {
                        openGroupMergeMenu(anchorBtn, header, category);
                    }
                }));

                pop.appendChild(createPopoverItem({
                    icon: 'fa-solid fa-trash-can',
                    label: '移除此分组',
                    sub: '组内条目会移回未分组，不会被删除',
                    className: 'danger',
                    onClick: (itemEl) => {
                        if (itemEl.dataset.confirming === 'true') {
                            closeActivePopover();
                            deleteGroup(category);
                            return;
                        }
                        itemEl.dataset.confirming = 'true';
                        itemEl.classList.add('confirming');
                        const iconEl = itemEl.querySelector('.wi-pop-item-icon i');
                        const labelEl = itemEl.querySelector('.wi-pop-item-label');
                        const subEl = itemEl.querySelector('.wi-pop-item-sub');
                        if (iconEl) iconEl.className = 'fa-solid fa-triangle-exclamation';
                        if (labelEl) labelEl.textContent = '再次点击确认移除';
                        if (subEl) subEl.textContent = '不会删除任何世界书条目';
                    }
                }));
            }
        });
    }

    // 打开“合并到其他分组”子菜单（原地切换浮层内容）
    function openGroupMergeMenu(anchorBtn, header, sourceCategory) {
        const otherGroups = getAllCustomGroupNames().filter(g => g !== sourceCategory);
        if (otherGroups.length === 0) return;

        openPopoverMenu(anchorBtn, (pop) => {
            const titleHeader = targetDoc.createElement('div');
            titleHeader.className = 'wi-pop-header';
            titleHeader.textContent = `将“${sourceCategory}”合并至：`;
            pop.appendChild(titleHeader);

            otherGroups.forEach(targetCat => {
                pop.appendChild(createPopoverItem({
                    icon: 'fa-regular fa-folder-open',
                    label: targetCat,
                    onClick: () => {
                        closeActivePopover();
                        mergeGroupInto(sourceCategory, targetCat);
                    }
                }));
            });

            pop.appendChild(createPopoverDivider());
            pop.appendChild(createPopoverItem({
                icon: 'fa-solid fa-arrow-left',
                label: '返回分组操作',
                onClick: () => {
                    closeActivePopover(true);
                    openGroupMoreMenu(anchorBtn, header, sourceCategory);
                }
            }));
        }, true);
    }

    // 在指定分组内直接新建条目（触发酒馆原生新建按钮，自动拦截新条目归入目标分组）
    function createNewEntryInGroup(category) {
        const newEntryBtn = targetDoc.querySelector('#world_popup_new, .world_popup_new, [data-i18n="New Entry"]');
        if (!newEntryBtn || typeof newEntryBtn.click !== 'function') {
            if (typeof triggerSlash === 'function') {
                triggerSlash('/echo severity=warning 未找到酒馆原生“新建条目”按钮，请先打开世界书编辑面板。');
            }
            return false;
        }

        const container = getEntriesContainer();
        const knownKeys = new Set();
        if (container) {
            getEntryElements(container).forEach(el => {
                const k = getEntryKey(el);
                if (k) knownKeys.add(k);
                const uid = getEntryUid(el);
                if (uid !== null) knownKeys.add('uid:' + uid);
            });
            lockContainerHeight(container, 1600, false);
            startSwitchReloadGuard(1800);
        }

        collapsedState[category] = false;
        pendingNewEntryTargetGroup = category;
        pendingNewEntryKnownKeys = knownKeys;
        pendingNewEntryUntil = Date.now() + 5000;

        isProgrammaticNewEntryClick = true;
        try {
            newEntryBtn.click();
        } finally {
            isProgrammaticNewEntryClick = false;
        }
        return true;
    }

    // 识别常见条目标题前缀（括号前缀或分隔符前缀，自动排除纯序号与协议前缀）
    function extractPrefixGroupName(rawTitle) {
        const title = String(rawTitle || '').trim();
        if (!title) return '';

        // 1. 成对括号包裹前缀：[分类]标题、【分类】标题、「分类」标题、《分类》标题、(分类)标题、（分类）标题、{分类}标题
        const bracketMatch = title.match(/^(?:\[([^\[\]\r\n]{1,18})\]|【([^【】\r\n]{1,18})】|「([^「」\r\n]{1,18})」|《([^《》\r\n]{1,18})》|\(([^()\r\n]{1,18})\)|（([^（）\r\n]{1,18})）|\{([^{}\r\n]{1,18})\})\s*(.+)$/);
        if (bracketMatch) {
            const candidate = (
                bracketMatch[1] || bracketMatch[2] || bracketMatch[3]
                || bracketMatch[4] || bracketMatch[5] || bracketMatch[6] || bracketMatch[7] || ''
            ).trim();
            const rest = (bracketMatch[8] || '').trim();
            if (candidate && rest && !isDefaultCategory(candidate) && !/^(?:https?|ftp|\d+(?:\.\d+)*|#\d+)$/i.test(candidate)) {
                return candidate;
            }
        }

        // 2. 分隔符前缀：分类-标题、分类：标题、分类:标题、分类_标题、分类/标题、分类|标题、分类｜标题
        const sepMatch = title.match(/^([^\s\-—–_:/：|｜\r\n][^\-—–_:/：|｜\r\n]{0,15}?)\s*[-—–_:/：|｜]\s*(.+)$/);
        if (sepMatch) {
            const candidate = (sepMatch[1] || '').trim();
            const rest = (sepMatch[2] || '').trim();
            if (candidate && rest && !isDefaultCategory(candidate) && !/^(?:https?|ftp|\d+(?:\.\d+)*|#\d+)$/i.test(candidate)) {
                return candidate;
            }
        }

        return '';
    }

    // 按标题前缀一键智能归组（仅整理当前处于“未分组（默认）”的条目，不影响已手动归组条目）
    async function autoGroupByTitlePrefix() {
        const container = getEntriesContainer();
        if (!container) return 0;
        const wbName = getCurrentWorldBookName();

        const candidates = [];
        const seenKeys = new Set();
        const cfgSnapshot = { customGroupMap };

        // 优先扫描完整世界书条目（兼容多分页），再补充当前 DOM 条目
        const fullEntries = wbName ? await getFullWorldBookEntries(wbName) : null;
        if (Array.isArray(fullEntries) && fullEntries.length > 0) {
            fullEntries.forEach(rawEntry => {
                if (!rawEntry || typeof rawEntry !== 'object') return;
                const title = ((rawEntry.name || rawEntry.comment || '') + '').trim();
                if (!title || title === CONFIG_ENTRY_NAME) return;
                const currentCat = resolveEntryCategoryInConfig(rawEntry, cfgSnapshot);
                if (!isDefaultCategory(currentCat)) return;

                const uid = (rawEntry.uid !== null && rawEntry.uid !== undefined && rawEntry.uid !== '')
                    ? String(rawEntry.uid)
                    : null;
                const key = uid !== null ? ('uid:' + uid) : ('title:' + title);
                if (seenKeys.has(key)) return;
                seenKeys.add(key);
                candidates.push({ key, title });
            });
        } else {
            getEntryElements(container).forEach(el => {
                const currentCat = el.dataset.wiCategory || DEFAULT_GROUP_NAME;
                if (!isDefaultCategory(currentCat)) return;
                const title = getEntryTitle(el);
                const key = getEntryKey(el);
                if (!title || !key || seenKeys.has(key)) return;
                seenKeys.add(key);
                candidates.push({ key, title });
            });
        }

        const matchedAssignments = [];
        candidates.forEach(({ key, title }) => {
            const prefix = extractPrefixGroupName(title);
            if (prefix) matchedAssignments.push({ key, prefix });
        });

        let movedCount = 0;
        const createdGroups = new Set();
        const touchedGroups = new Set();

        if (matchedAssignments.length > 0) {
            pushUndoSnapshot('按前缀自动归组');
        }

        matchedAssignments.forEach(({ key, prefix }) => {
            customGroupMap[key] = prefix;
            touchedGroups.add(prefix);
            if (!customGroups.includes(prefix)) {
                customGroups.push(prefix);
                createdGroups.add(prefix);
            }
            if (!groupOrder.includes(prefix)) {
                groupOrder.push(prefix);
            }
            if (typeof collapsedState[prefix] === 'undefined') {
                collapsedState[prefix] = false;
            }
            movedCount++;
        });

        if (movedCount === 0) {
            if (typeof triggerSlash === 'function') {
                triggerSlash('/echo severity=info 未分组条目中未识别到常见标题前缀（支持如 [分类]标题、【分类】标题、分类-标题、分类：标题）。');
            }
            return 0;
        }

        syncCurrentWorldBookToCache();
        markUnsaved();
        clusterEntriesByCategory();

        if (typeof triggerSlash === 'function') {
            const createHint = createdGroups.size > 0 ? `，新建 ${createdGroups.size} 个分组` : '';
            triggerSlash(`/echo severity=success 已按标题前缀自动归组 ${movedCount} 条未分组条目（归入 ${touchedGroups.size} 个分组${createHint}，已自动保存）。`);
        }
        return movedCount;
    }

    // 一键将源分组内全部条目合并至目标分组，并移除源分组
    function mergeGroupInto(sourceCat, targetCat) {
        if (!sourceCat || !targetCat || sourceCat === targetCat || isDefaultCategory(sourceCat)) return false;

        pushUndoSnapshot(`合并分组“${sourceCat}”`);
        const container = getEntriesContainer();
        let movedCount = 0;
        const movedKeys = new Set();

        // 1. 迁移 customGroupMap 中所有属于源分组的条目（覆盖跨分页条目）
        Object.keys(customGroupMap).forEach(key => {
            if (customGroupMap[key] === sourceCat) {
                customGroupMap[key] = targetCat;
                movedKeys.add(key);
                movedCount++;
            }
        });

        // 2. 补充当前 DOM 中归属源分组但尚未写入 map 的条目
        if (container) {
            getEntryElements(container).forEach(el => {
                if ((el.dataset.wiCategory || DEFAULT_GROUP_NAME) !== sourceCat) return;
                const key = getEntryKey(el);
                if (key && !movedKeys.has(key)) {
                    customGroupMap[key] = targetCat;
                    movedKeys.add(key);
                    movedCount++;
                }
            });
        }

        // 3. 兼容旧版物理禁用快照
        if (Array.isArray(groupDisabledSnapshots[sourceCat]) && groupDisabledSnapshots[sourceCat].length > 0) {
            if (disabledGroups[targetCat]) {
                const prev = Array.isArray(groupDisabledSnapshots[targetCat]) ? groupDisabledSnapshots[targetCat] : [];
                groupDisabledSnapshots[targetCat] = Array.from(new Set([...prev, ...groupDisabledSnapshots[sourceCat]]));
            } else {
                restoreLegacyDisabledSnapshot(getCurrentWorldBookName(), [...groupDisabledSnapshots[sourceCat]]);
            }
        }

        // 4. 确保目标分组存在并移除源分组元数据
        if (!isDefaultCategory(targetCat)) {
            if (!customGroups.includes(targetCat)) customGroups.push(targetCat);
            if (!groupOrder.includes(targetCat)) groupOrder.push(targetCat);
        }
        customGroups = customGroups.filter(g => g !== sourceCat);
        groupOrder = groupOrder.filter(g => g !== sourceCat);
        delete collapsedState[sourceCat];
        delete disabledGroups[sourceCat];
        delete groupDisabledSnapshots[sourceCat];

        syncCurrentWorldBookToCache();
        markUnsaved();
        clusterEntriesByCategory();

        if (typeof triggerSlash === 'function') {
            triggerSlash(`/echo severity=success 已将分组“${escapeForST(sourceCat)}”的 ${movedCount} 个条目合并至“${escapeForST(targetCat)}”并移除原分组（已自动保存）。`);
        }
        return true;
    }

    function openEntryMoveMenu(anchorBtn, entry) {
        const container = getEntriesContainer();
        if (!container || !entry) return;
        const entryKey = getEntryKey(entry);
        const isBatchSelection = isBatchMode && entryKey && selectedEntryKeys.has(entryKey) && selectedEntryKeys.size > 1;
        const targetEntries = isBatchSelection
            ? getEntryElements(container).filter(el => selectedEntryKeys.has(getEntryKey(el)))
            : [entry];
        const currentCat = entry.dataset.wiCategory || DEFAULT_GROUP_NAME;
        const allGroups = getAllCustomGroupNames();

        openPopoverMenu(anchorBtn, (pop) => {
            const headerEl = targetDoc.createElement('div');
            headerEl.className = 'wi-pop-header';
            headerEl.textContent = isBatchSelection
                ? `批量移动已选 ${targetEntries.length} 个条目`
                : `移入分组：${getEntryTitle(entry) || '未命名条目'}`;
            pop.appendChild(headerEl);

            if (allGroups.length > 0) {
                allGroups.forEach(groupName => {
                    const isHere = !isBatchSelection && currentCat === groupName;
                    pop.appendChild(createPopoverItem({
                        icon: isHere ? 'fa-solid fa-folder-open' : 'fa-regular fa-folder',
                        label: groupName,
                        isCurrent: isHere,
                        onClick: () => {
                            closeActivePopover();
                            if (!isHere) {
                                moveEntriesToGroup(targetEntries, groupName);
                            }
                        }
                    }));
                });
            } else {
                const emptyTip = targetDoc.createElement('div');
                emptyTip.style.cssText = 'padding: 6px 9px; font-size: 11.5px; opacity: 0.72;';
                emptyTip.textContent = '还没有自定义分组，可在下方直接新建';
                pop.appendChild(emptyTip);
            }

            if (isBatchSelection || !isDefaultCategory(currentCat)) {
                pop.appendChild(createPopoverDivider());
                pop.appendChild(createPopoverItem({
                    icon: 'fa-solid fa-right-from-bracket',
                    label: '移出分组（恢复未分组）',
                    className: 'danger',
                    onClick: () => {
                        closeActivePopover();
                        moveEntriesToGroup(targetEntries, DEFAULT_GROUP_NAME);
                    }
                }));
            }

            pop.appendChild(createPopoverDivider());

            const quickWrap = targetDoc.createElement('div');
            quickWrap.className = 'wi-pop-quick-create';
            quickWrap.innerHTML = `
                <input type="text" class="wi-pop-quick-input" placeholder="新建分组并移入..." />
                <span class="wi-pop-quick-submit" title="新建并移入"><i class="fa-solid fa-plus"></i></span>
            `;
            const quickInput = quickWrap.querySelector('.wi-pop-quick-input');
            const submitQuick = () => {
                const created = createGroupByName(quickInput.value, true, `新建并移入“${quickInput.value.trim()}”`);
                if (!created) return;
                closeActivePopover();
                moveEntriesToGroup(targetEntries, created, { skipUndo: true });
            };
            quickInput.addEventListener('keydown', (e) => {
                e.stopPropagation();
                if (e.key === 'Enter') {
                    e.preventDefault();
                    submitQuick();
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    closeActivePopover();
                }
            });
            quickWrap.querySelector('.wi-pop-quick-submit').addEventListener('click', (e) => {
                e.stopPropagation();
                submitQuick();
            });
            pop.appendChild(quickWrap);
        });
    }

    function ensureToolbar(container) {
        let toolbar = targetDoc.getElementById(TOOLBAR_ID);
        if (!toolbar) {
            toolbar = targetDoc.createElement('div');
            toolbar.id = TOOLBAR_ID;
            toolbar.innerHTML = `
                <div class="wi-search-wrap">
                    <i class="fa-solid fa-magnifying-glass wi-search-icon"></i>
                    <input type="text" class="wi-folder-search" placeholder="搜索分组名..." />
                    <span class="wi-search-count" data-role="search-count"></span>
                    <span class="wi-search-clear" data-action="clear-search" title="清空搜索 (Esc)">
                        <i class="fa-solid fa-xmark"></i>
                    </span>
                    <span class="wi-search-scope-btn" data-action="toggle-search-entries" title="开启后同时搜索条目标题与触发关键词">+条目</span>
                </div>
                <div class="wi-toolbar-actions">
                    <div class="wi-folder-btn primary" data-action="toggle-new-group" title="新建世界书分组">
                        <i class="fa-solid fa-folder-plus"></i> 新建
                    </div>
                    <div class="wi-folder-btn icon-only" data-action="toggle-expand-all" title="折叠所有分组">
                        <i class="fa-solid fa-angles-up"></i>
                    </div>
                    <div class="wi-folder-btn" data-action="toggle-batch" title="进入批量勾选与归组模式">
                        <i class="fa-solid fa-list-check"></i> 批量
                    </div>
                    <div class="wi-folder-btn icon-only" data-action="toolbar-more" title="更多操作（导入/导出、同步、净化角色卡）">
                        <i class="fa-solid fa-ellipsis"></i>
                        <span class="wi-status-dot"></span>
                    </div>
                </div>
            `;

            toolbar.addEventListener('click', (e) => e.stopPropagation());

            const searchInput = toolbar.querySelector('.wi-folder-search');
            const clearSearchBtn = toolbar.querySelector('[data-action="clear-search"]');
            const scopeToggleBtn = toolbar.querySelector('[data-action="toggle-search-entries"]');

            const updateSearchScopeUI = () => {
                if (scopeToggleBtn) {
                    scopeToggleBtn.classList.toggle('active', searchIncludeEntries);
                    scopeToggleBtn.title = searchIncludeEntries
                        ? '当前：搜索分组名 + 条目标题与关键词（点击切回仅搜分组）'
                        : '当前：优先仅搜索分组名（点击开启同时搜索条目标题与关键词）';
                }
                if (searchInput) {
                    searchInput.placeholder = searchIncludeEntries
                        ? '搜索分组、条目标题或关键词...'
                        : '搜索分组名...';
                }
            };
            updateSearchScopeUI();

            const runSearchNow = (val) => {
                if (searchDebounceTimer) {
                    clearTimeout(searchDebounceTimer);
                    searchDebounceTimer = null;
                }
                currentSearchQuery = String(val || '').trim().toLowerCase();
                if (clearSearchBtn) clearSearchBtn.classList.toggle('visible', currentSearchQuery.length > 0);
                applyVisibilityAndHeaders();
            };

            searchInput.addEventListener('input', (e) => {
                const val = e.target.value;
                const hasVal = val.trim().length > 0;
                if (clearSearchBtn) clearSearchBtn.classList.toggle('visible', hasVal);
                if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
                searchDebounceTimer = setTimeout(() => {
                    searchDebounceTimer = null;
                    currentSearchQuery = val.trim().toLowerCase();
                    applyVisibilityAndHeaders();
                }, 100);
            });

            searchInput.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    if (searchInput.value || currentSearchQuery) {
                        e.preventDefault();
                        e.stopPropagation();
                        searchInput.value = '';
                        runSearchNow('');
                    }
                }
            });

            clearSearchBtn.addEventListener('click', () => {
                searchInput.value = '';
                runSearchNow('');
                searchInput.focus();
            });

            scopeToggleBtn.addEventListener('click', () => {
                searchIncludeEntries = !searchIncludeEntries;
                writeBoolPref(PREF_SEARCH_ENTRIES_KEY, searchIncludeEntries);
                updateSearchScopeUI();
                if (currentSearchQuery || searchInput.value.trim()) {
                    runSearchNow(searchInput.value);
                }
            });

            toolbar.querySelector('[data-action="toggle-new-group"]').addEventListener('click', () => {
                closeActivePopover();
                isNewGroupBarOpen = !isNewGroupBarOpen;
                if (isNewGroupBarOpen && isReplaceBarOpen) {
                    isReplaceBarOpen = false;
                    syncReplaceBarUI(false);
                }
                syncNewGroupBarUI(true);
            });

            toolbar.querySelector('[data-action="toggle-expand-all"]').addEventListener('click', () => {
                closeActivePopover();
                const shouldExpand = areAllGroupsCollapsed();
                const containerNow = getEntriesContainer();
                if (containerNow) {
                    containerNow.querySelectorAll('.' + HEADER_CLASS).forEach(h => {
                        if (h.dataset.wiCategory) collapsedState[h.dataset.wiCategory] = !shouldExpand;
                    });
                }
                Object.keys(collapsedState).forEach(k => collapsedState[k] = !shouldExpand);
                applyVisibilityAndHeaders();
                updateExpandCollapseButtonUI();
                saveCollapsedStateSilently();
            });

            toolbar.querySelector('[data-action="toggle-batch"]').addEventListener('click', () => {
                closeActivePopover();
                isBatchMode = !isBatchMode;
                if (!isBatchMode) {
                    isRangeSelectMode = false;
                    rangeAnchorKey = null;
                    selectedEntryKeys.clear(); selectedEmptyGroups.clear();
                }
                syncBatchUI();
            });

            toolbar.querySelector('[data-action="toolbar-more"]').addEventListener('click', (e) => {
                e.stopPropagation();
                openToolbarMoreMenu(e.currentTarget);
            });
        }

        const newBtn = toolbar.querySelector('[data-action="toggle-new-group"]');
        if (newBtn) newBtn.classList.toggle('active', isNewGroupBarOpen);
        const batchBtn = toolbar.querySelector('[data-action="toggle-batch"]');
        if (batchBtn) batchBtn.classList.toggle('active', isBatchMode);
        updateSaveButtonUI();
        updateExpandCollapseButtonUI();

        // 将工具栏外置在列表容器前方，避免酒馆原生清空列表容器时连带销毁工具栏引起闪烁
        toolbar.style.display = '';
        const hostParent = container.parentElement;
        if (hostParent) {
            const firstAux = targetDoc.getElementById(NEW_GROUP_BAR_ID)
                || targetDoc.getElementById(REPLACE_BAR_ID)
                || targetDoc.getElementById(BATCH_BAR_ID);
            const anchorNode = (firstAux && firstAux.parentElement === hostParent) ? firstAux : container;
            if (toolbar.parentElement !== hostParent || toolbar.nextElementSibling !== anchorNode) {
                hostParent.insertBefore(toolbar, anchorNode);
            }
        } else if (container.firstElementChild !== toolbar) {
            container.insertBefore(toolbar, container.firstElementChild);
        }

        ensureNewGroupBar(container, toolbar);
        ensureReplaceBar(container, toolbar);
        ensureBatchBar(container, toolbar);
    }

    function ensureNewGroupBar(container, toolbar) {
        let newBar = targetDoc.getElementById(NEW_GROUP_BAR_ID);
        if (!newBar) {
            newBar = targetDoc.createElement('div');
            newBar.id = NEW_GROUP_BAR_ID;
            newBar.innerHTML = `
                <input type="text" class="wi-new-group-input" placeholder="输入新分组名称，按回车创建..." />
                <div class="wi-inline-btn primary" data-action="confirm-create-group">
                    <i class="fa-solid fa-check"></i> 创建
                </div>
                <div class="wi-inline-btn" data-action="cancel-create-group" title="取消">
                    <i class="fa-solid fa-xmark"></i>
                </div>
            `;
            newBar.addEventListener('click', (e) => e.stopPropagation());

            const input = newBar.querySelector('.wi-new-group-input');
            const doCreate = () => {
                const created = createGroupByName(input.value, false);
                if (!created) return;
                input.value = '';
                isNewGroupBarOpen = false;
                syncNewGroupBarUI(false);
            };
            input.addEventListener('keydown', (e) => {
                e.stopPropagation();
                if (e.key === 'Enter') {
                    e.preventDefault();
                    doCreate();
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    isNewGroupBarOpen = false;
                    syncNewGroupBarUI(false);
                }
            });
            newBar.querySelector('[data-action="confirm-create-group"]').addEventListener('click', doCreate);
            newBar.querySelector('[data-action="cancel-create-group"]').addEventListener('click', () => {
                isNewGroupBarOpen = false;
                syncNewGroupBarUI(false);
            });
        }

        newBar.classList.toggle('show', isNewGroupBarOpen);
        const hostParent = container.parentElement;
        if (hostParent && toolbar.parentElement === hostParent) {
            if (newBar.parentElement !== hostParent || toolbar.nextElementSibling !== newBar) {
                hostParent.insertBefore(newBar, toolbar.nextElementSibling);
            }
        } else if (toolbar.nextElementSibling !== newBar) {
            container.insertBefore(newBar, toolbar.nextElementSibling);
        }
    }

    function syncNewGroupBarUI(focusInput = false) {
        const toolbar = targetDoc.getElementById(TOOLBAR_ID);
        if (toolbar) {
            const newBtn = toolbar.querySelector('[data-action="toggle-new-group"]');
            if (newBtn) newBtn.classList.toggle('active', isNewGroupBarOpen);
        }
        const newBar = targetDoc.getElementById(NEW_GROUP_BAR_ID);
        if (newBar) {
            newBar.classList.toggle('show', isNewGroupBarOpen);
            if (isNewGroupBarOpen && focusInput) {
                const input = newBar.querySelector('.wi-new-group-input');
                if (input) setTimeout(() => input.focus(), 10);
            }
        }
    }

    // 计算分组名批量查找替换预览计划（不区分大小写全局匹配，自动避开系统默认名、空名与重名冲突）
    function computeGroupNameReplacePlan(rawFind, rawReplace) {
        const findStr = String(rawFind || '');
        const replaceStr = String(rawReplace || '');
        const allGroups = getAllCustomGroupNames();
        if (!findStr || allGroups.length === 0) {
            return { matchedCount: 0, renameList: [], skippedConflict: 0, skippedInvalid: 0 };
        }

        const regex = new RegExp(escapeRegExp(findStr), 'gi');
        const candidates = [];
        allGroups.forEach(oldName => {
            regex.lastIndex = 0;
            if (!regex.test(oldName)) return;
            regex.lastIndex = 0;
            const nextName = oldName.replace(regex, () => replaceStr).trim();
            if (nextName === oldName) return;
            candidates.push({ oldName, nextName });
        });

        if (candidates.length === 0) {
            return { matchedCount: 0, renameList: [], skippedConflict: 0, skippedInvalid: 0 };
        }

        const changingOldSet = new Set(candidates.map(c => c.oldName));
        const untouchedNames = new Set(allGroups.filter(g => !changingOldSet.has(g)));
        const nextNameFreq = new Map();
        candidates.forEach(c => {
            if (c.nextName && !isDefaultCategory(c.nextName)) {
                nextNameFreq.set(c.nextName, (nextNameFreq.get(c.nextName) || 0) + 1);
            }
        });

        const renameList = [];
        let skippedConflict = 0;
        let skippedInvalid = 0;
        candidates.forEach(c => {
            if (!c.nextName || isDefaultCategory(c.nextName)) {
                skippedInvalid++;
                return;
            }
            if (untouchedNames.has(c.nextName) || (nextNameFreq.get(c.nextName) || 0) > 1) {
                skippedConflict++;
                return;
            }
            renameList.push(c);
        });

        return {
            matchedCount: candidates.length,
            renameList,
            skippedConflict,
            skippedInvalid
        };
    }

    // 原子执行分组名批量查找替换（避免链式覆盖，单次落盘与重绘）
    function executeGroupNameReplace(rawFind, rawReplace) {
        const findStr = String(rawFind || '');
        const replaceStr = String(rawReplace || '');
        if (!findStr) {
            if (typeof triggerSlash === 'function') {
                triggerSlash('/echo severity=warning 请输入要查找的分组名词条。');
            }
            return false;
        }

        const plan = computeGroupNameReplacePlan(findStr, replaceStr);
        if (plan.matchedCount === 0) {
            if (typeof triggerSlash === 'function') {
                triggerSlash(`/echo severity=info 未找到包含“${escapeForST(findStr)}”的自定义分组。`);
            }
            return false;
        }
        if (plan.renameList.length === 0) {
            if (typeof triggerSlash === 'function') {
                const reason = plan.skippedConflict > 0 ? '替换后会产生重名冲突' : '替换后名称为空或为系统保留名';
                triggerSlash(`/echo severity=warning 命中 ${plan.matchedCount} 个分组，但因${reason}已全部跳过。`);
            }
            return false;
        }

        pushUndoSnapshot('批量替换分组名');
        const renameMap = new Map(plan.renameList.map(item => [item.oldName, item.nextName]));

        customGroups = Array.from(new Set(customGroups.map(g => renameMap.get(g) || g)));
        groupOrder = Array.from(new Set(groupOrder.map(g => renameMap.get(g) || g)));
        plan.renameList.forEach(({ nextName }) => {
            if (!customGroups.includes(nextName)) customGroups.push(nextName);
            if (!groupOrder.includes(nextName)) groupOrder.push(nextName);
        });

        Object.keys(customGroupMap).forEach(key => {
            const oldCat = customGroupMap[key];
            if (renameMap.has(oldCat)) {
                customGroupMap[key] = renameMap.get(oldCat);
            }
        });

        const remapDict = (dict) => {
            const next = {};
            Object.keys(dict).forEach(k => {
                const nk = renameMap.get(k) || k;
                next[nk] = dict[k];
            });
            return next;
        };
        collapsedState = remapDict(collapsedState);
        disabledGroups = remapDict(disabledGroups);
        groupDisabledSnapshots = remapDict(groupDisabledSnapshots);
        groupDescriptions = remapDict(groupDescriptions);

        // 若主搜索框当前正搜索被替换的旧词条，同步更新主搜索词以免结果瞬间变空
        if (currentSearchQuery && currentSearchQuery === findStr.trim().toLowerCase()) {
            const nextSearchVal = replaceStr.trim();
            currentSearchQuery = nextSearchVal.toLowerCase();
            const tb = targetDoc.getElementById(TOOLBAR_ID);
            if (tb) {
                const searchInput = tb.querySelector('.wi-folder-search');
                const clearBtn = tb.querySelector('[data-action="clear-search"]');
                if (searchInput) searchInput.value = nextSearchVal;
                if (clearBtn) clearBtn.classList.toggle('visible', currentSearchQuery.length > 0);
            }
        }

        syncCurrentWorldBookToCache();
        markUnsaved();
        renderFolders();

        const skippedTotal = plan.skippedConflict + plan.skippedInvalid;
        if (typeof triggerSlash === 'function') {
            const skipHint = skippedTotal > 0 ? `（跳过 ${skippedTotal} 个重名或空名分组）` : '';
            triggerSlash(`/echo severity=success 已批量替换 ${plan.renameList.length} 个分组名称${skipHint}（已自动保存）。`);
        }
        return true;
    }

    function updateReplaceBarPreview(replaceBar = null) {
        const bar = replaceBar || targetDoc.getElementById(REPLACE_BAR_ID);
        if (!bar) return;
        const findInput = bar.querySelector('[data-role="replace-find"]');
        const toInput = bar.querySelector('[data-role="replace-to"]');
        const previewEl = bar.querySelector('[data-role="replace-preview"]');
        const applyBtn = bar.querySelector('[data-action="confirm-replace-group"]');
        if (!findInput || !toInput || !previewEl || !applyBtn) return;

        const findVal = findInput.value;
        const toVal = toInput.value;
        const plan = computeGroupNameReplacePlan(findVal, toVal);
        const skipped = plan.skippedConflict + plan.skippedInvalid;

        previewEl.classList.remove('has-match', 'has-warn');
        if (!findVal) {
            previewEl.textContent = '输入查找词';
            applyBtn.classList.add('is-disabled');
        } else if (plan.matchedCount === 0) {
            previewEl.textContent = '命中 0 组';
            applyBtn.classList.add('is-disabled');
        } else if (plan.renameList.length === 0) {
            previewEl.textContent = `命中 ${plan.matchedCount} 组 · 均冲突/无效`;
            previewEl.classList.add('has-warn');
            applyBtn.classList.add('is-disabled');
        } else {
            previewEl.textContent = skipped > 0
                ? `可改 ${plan.renameList.length} 组 · 跳过 ${skipped}`
                : `可改 ${plan.renameList.length} 组`;
            previewEl.classList.add(skipped > 0 ? 'has-warn' : 'has-match');
            applyBtn.classList.remove('is-disabled');
        }
    }

    function ensureReplaceBar(container, toolbar) {
        let replaceBar = targetDoc.getElementById(REPLACE_BAR_ID);
        if (!replaceBar) {
            replaceBar = targetDoc.createElement('div');
            replaceBar.id = REPLACE_BAR_ID;
            replaceBar.innerHTML = `
                <input type="text" class="wi-replace-input" data-role="replace-find" placeholder="查找分组名中的词条..." />
                <i class="fa-solid fa-arrow-right wi-replace-arrow"></i>
                <input type="text" class="wi-replace-input" data-role="replace-to" placeholder="替换为（留空即删除）" />
                <span class="wi-replace-preview" data-role="replace-preview">输入查找词</span>
                <div class="wi-inline-btn primary is-disabled" data-action="confirm-replace-group" title="批量替换命中的分组名称">
                    <i class="fa-solid fa-check"></i> 替换
                </div>
                <div class="wi-inline-btn" data-action="cancel-replace-group" title="收起">
                    <i class="fa-solid fa-xmark"></i>
                </div>
            `;
            replaceBar.addEventListener('click', (e) => e.stopPropagation());

            const findInput = replaceBar.querySelector('[data-role="replace-find"]');
            const toInput = replaceBar.querySelector('[data-role="replace-to"]');

            const onInputChange = () => {
                replaceFindQuery = findInput.value.trim().toLowerCase();
                updateReplaceBarPreview(replaceBar);
                applyVisibilityAndHeaders();
            };
            findInput.addEventListener('input', onInputChange);
            toInput.addEventListener('input', () => updateReplaceBarPreview(replaceBar));

            const doReplace = () => {
                const ok = executeGroupNameReplace(findInput.value, toInput.value);
                if (ok) {
                    findInput.value = '';
                    toInput.value = '';
                    replaceFindQuery = '';
                    updateReplaceBarPreview(replaceBar);
                    applyVisibilityAndHeaders();
                }
            };

            const onKeydown = (e) => {
                e.stopPropagation();
                if (e.key === 'Enter') {
                    e.preventDefault();
                    doReplace();
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    isReplaceBarOpen = false;
                    replaceFindQuery = '';
                    syncReplaceBarUI(false);
                }
            };
            findInput.addEventListener('keydown', onKeydown);
            toInput.addEventListener('keydown', onKeydown);

            replaceBar.querySelector('[data-action="confirm-replace-group"]').addEventListener('click', doReplace);
            replaceBar.querySelector('[data-action="cancel-replace-group"]').addEventListener('click', () => {
                isReplaceBarOpen = false;
                replaceFindQuery = '';
                syncReplaceBarUI(false);
            });
        }

        replaceBar.classList.toggle('show', isReplaceBarOpen);
        const newBar = targetDoc.getElementById(NEW_GROUP_BAR_ID);
        const anchorPrev = (newBar && newBar.parentElement === toolbar.parentElement) ? newBar : toolbar;
        const hostParent = container.parentElement;
        if (hostParent && anchorPrev.parentElement === hostParent) {
            if (replaceBar.parentElement !== hostParent || anchorPrev.nextElementSibling !== replaceBar) {
                hostParent.insertBefore(replaceBar, anchorPrev.nextElementSibling);
            }
        } else if (anchorPrev.nextElementSibling !== replaceBar) {
            container.insertBefore(replaceBar, anchorPrev.nextElementSibling);
        }
        updateReplaceBarPreview(replaceBar);
    }

    function syncReplaceBarUI(focusInput = false) {
        const replaceBar = targetDoc.getElementById(REPLACE_BAR_ID);
        if (!replaceBar) return;
        replaceBar.classList.toggle('show', isReplaceBarOpen);
        const findInput = replaceBar.querySelector('[data-role="replace-find"]');
        const toInput = replaceBar.querySelector('[data-role="replace-to"]');

        if (isReplaceBarOpen) {
            // 若打开替换条时查找框为空且主搜索框有词，自动带入当前搜索词无缝衔接
            if (findInput && !findInput.value && currentSearchQuery) {
                const tb = targetDoc.getElementById(TOOLBAR_ID);
                const mainSearchVal = tb?.querySelector('.wi-folder-search')?.value?.trim() || currentSearchQuery;
                findInput.value = mainSearchVal;
            }
            replaceFindQuery = findInput ? findInput.value.trim().toLowerCase() : '';
            updateReplaceBarPreview(replaceBar);
            applyVisibilityAndHeaders();
            if (focusInput) {
                const targetFocus = (findInput && findInput.value && toInput) ? toInput : findInput;
                if (targetFocus) setTimeout(() => { targetFocus.focus(); targetFocus.select(); }, 10);
            }
        } else {
            replaceFindQuery = '';
            applyVisibilityAndHeaders();
        }
    }

    // 构建或更新吸顶批量管理操作栏
    function ensureBatchBar(container, toolbar) {
        let batchBar = targetDoc.getElementById(BATCH_BAR_ID);
        if (!batchBar) {
            batchBar = targetDoc.createElement('div');
            batchBar.id = BATCH_BAR_ID;
            batchBar.innerHTML = `
                <span class="wi-batch-count" data-role="selected-count">已选 0 项</span>
                <div class="wi-batch-btn" data-action="select-all" title="全选当前可见条目">全选</div>
                <div class="wi-batch-btn" data-action="clear-select" title="清空当前勾选">清空</div>
                <div class="wi-batch-btn" data-action="toggle-range-select" title="开启后，依次勾选首尾两个条目即可选中中间全部条目（电脑端也可按住 Shift 点击）">
                    <i class="fa-solid fa-arrows-left-right-to-line"></i> 连选
                </div>
                <select class="wi-batch-select" data-role="target-group-select"></select>
                <div class="wi-batch-btn primary" data-action="assign-group">
                    <i class="fa-solid fa-check"></i> 移入
                </div>
                <div class="wi-batch-btn danger" data-action="unassign-group" title="将已选条目移出自定义分组（恢复未分组）">
                    <i class="fa-solid fa-right-from-bracket"></i> 移出
                </div>
                <span class="wi-batch-sep"></span>
                <div class="wi-batch-btn success" data-action="batch-enable" title="批量开启已勾选条目的原生开关">
                    <i class="fa-solid fa-toggle-on"></i> 开启
                </div>
                <div class="wi-batch-btn" data-action="batch-disable" title="批量关闭已勾选条目的原生开关">
                    <i class="fa-solid fa-toggle-off"></i> 关闭
                </div>
                <span class="wi-batch-sep"></span>
                <div class="wi-batch-btn primary" data-action="batch-transfer" title="将已勾选的条目或分组复制/移动到其他世界书">
                    <i class="fa-solid fa-file-export"></i> 移至他书
                </div>
                <div class="wi-batch-btn danger" data-action="batch-delete" title="批量删除已勾选条目或解散已选分组">
                    <i class="fa-solid fa-trash-can"></i> 删除
                </div>
                <div class="wi-batch-spacer"></div>
                <div class="wi-batch-btn" data-action="exit-batch" title="退出批量模式">完成</div>
            `;
            batchBar.addEventListener('click', (e) => e.stopPropagation());

            batchBar.querySelector('[data-action="toggle-range-select"]').addEventListener('click', () => {
                isRangeSelectMode = !isRangeSelectMode;
                rangeAnchorKey = null;
                syncBatchUI();
                if (isRangeSelectMode && typeof triggerSlash === 'function') {
                    triggerSlash('/echo severity=info 已开启区间连选：依次勾选首尾两个条目，即可选中中间全部条目。');
                }
            });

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

            batchBar.querySelector('[data-action="clear-select"]').addEventListener('click', () => {
                selectedEntryKeys.clear();
                selectedEmptyGroups.clear();
                rangeAnchorKey = null;
                syncBatchUI();
            });

            batchBar.querySelector('[data-action="batch-transfer"]').addEventListener('click', () => {
                if (isTransferringEntries) return;
                if (selectedEntryKeys.size === 0 && selectedEmptyGroups.size === 0) {
                    if (typeof triggerSlash === 'function') {
                        triggerSlash('/echo severity=warning 请先勾选需要复制或移动的条目或分组。');
                    }
                    return;
                }
                openCrossWorldBookTransferModal({
                    mode: 'batch',
                    entryKeys: new Set(selectedEntryKeys),
                    emptyGroups: new Set(selectedEmptyGroups)
                });
            });

            batchBar.querySelector('[data-action="batch-delete"]').addEventListener('click', () => {
                if (isBatchDeletingEntries) return;
                if (selectedEntryKeys.size === 0 && selectedEmptyGroups.size === 0) {
                    if (typeof triggerSlash === 'function') {
                        triggerSlash('/echo severity=warning 请先勾选需要删除的条目或分组。');
                    }
                    return;
                }
                openBatchDeleteModal({
                    entryKeys: new Set(selectedEntryKeys),
                    emptyGroups: new Set(selectedEmptyGroups)
                });
            });

            batchBar.querySelector('[data-action="assign-group"]').addEventListener('click', () => {
                if (selectedEntryKeys.size === 0) return;
                const select = batchBar.querySelector('[data-role="target-group-select"]');
                const targetGroup = select.value;
                if (!targetGroup) return;

                pushUndoSnapshot(`批量移入“${targetGroup}”`);
                const movingKeys = Array.from(selectedEntryKeys);
                movingKeys.forEach(key => {
                    customGroupMap[key] = targetGroup;
                });
                if (!customGroups.includes(targetGroup)) {
                    customGroups.push(targetGroup);
                }

                selectedEntryKeys.clear(); selectedEmptyGroups.clear();
                rangeAnchorKey = null;
                syncCurrentWorldBookToCache();
                markUnsaved();
                clusterEntriesByCategory();
            });

            batchBar.querySelector('[data-action="unassign-group"]').addEventListener('click', () => {
                if (selectedEntryKeys.size === 0) return;
                pushUndoSnapshot('批量移出分组');
                selectedEntryKeys.forEach(key => {
                    delete customGroupMap[key];
                });
                selectedEntryKeys.clear(); selectedEmptyGroups.clear();
                rangeAnchorKey = null;
                syncCurrentWorldBookToCache();
                markUnsaved();
                clusterEntriesByCategory();
            });

            batchBar.querySelector('[data-action="batch-enable"]').addEventListener('click', () => {
                batchToggleSelectedEntries(false);
            });

            batchBar.querySelector('[data-action="batch-disable"]').addEventListener('click', () => {
                batchToggleSelectedEntries(true);
            });

            batchBar.querySelector('[data-action="exit-batch"]').addEventListener('click', () => {
                isBatchMode = false;
                isRangeSelectMode = false;
                rangeAnchorKey = null;
                selectedEntryKeys.clear(); selectedEmptyGroups.clear();
                syncBatchUI();
            });
        }

        batchBar.classList.toggle('show', isBatchMode);
        const replaceBar = targetDoc.getElementById(REPLACE_BAR_ID);
        const newBar = targetDoc.getElementById(NEW_GROUP_BAR_ID);
        const anchorPrev = (replaceBar && replaceBar.parentElement === toolbar.parentElement)
            ? replaceBar
            : ((newBar && newBar.parentElement === toolbar.parentElement) ? newBar : toolbar);
        const hostParent = container.parentElement;
        if (hostParent && anchorPrev.parentElement === hostParent) {
            if (batchBar.parentElement !== hostParent || anchorPrev.nextElementSibling !== batchBar) {
                hostParent.insertBefore(batchBar, anchorPrev.nextElementSibling);
            }
        } else if (anchorPrev.nextElementSibling !== batchBar) {
            container.insertBefore(batchBar, anchorPrev.nextElementSibling);
        }

        const countEl = batchBar.querySelector('[data-role="selected-count"]');
        if (countEl) {
            countEl.textContent = isRangeSelectMode && rangeAnchorKey
                ? `已选 ${selectedEntryKeys.size} 项（点终点）`
                : `已选 ${selectedEntryKeys.size} 项`;
        }

        const selectEl = batchBar.querySelector('[data-role="target-group-select"]');
        if (selectEl) {
            const prevVal = selectEl.value;
            const allGroups = getAllCustomGroupNames();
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

    // 创建或复用极简无字条目复选框（优先嵌入条目头部左侧，不撑高条目高度）
    function ensureEntryCheckbox(entry) {
        let cbWrap = entry.querySelector('.' + CHECKBOX_CLASS);
        if (!cbWrap) {
            cbWrap = targetDoc.createElement('label');
            cbWrap.className = CHECKBOX_CLASS;
            cbWrap.title = '勾选此条目（支持 Shift 区间连选）';
            cbWrap.innerHTML = '<input type="checkbox" />';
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

            const killSwitch = entry.querySelector('[name="entryKillSwitch"], .killSwitch');
            const drawerHeader = entry.querySelector('.inline-drawer-header');
            if (killSwitch && killSwitch.parentElement) {
                killSwitch.parentElement.insertBefore(cbWrap, killSwitch);
            } else if (drawerHeader) {
                drawerHeader.insertBefore(cbWrap, drawerHeader.firstChild);
            } else {
                entry.insertBefore(cbWrap, entry.firstChild);
            }
        }
        const entryKey = getEntryKey(entry);
        const isAnchor = isRangeSelectMode && rangeAnchorKey === entryKey;
        cbWrap.classList.toggle('is-anchor', isAnchor);
        cbWrap.title = isAnchor ? '连选起点（请再勾选终点条目）' : '勾选此条目（支持 Shift 区间连选）';
        const cb = cbWrap.querySelector('input');
        if (cb) cb.checked = selectedEntryKeys.has(entryKey);
    }

    // 创建或同步分组标题栏复选框（支持在批量模式下直接整组勾选，折叠状态同样生效）
    function ensureGroupCheckbox(header, category, groupEntries) {
        let cbWrap = header.querySelector('.' + GROUP_CHECKBOX_CLASS);
        if (!cbWrap) {
            cbWrap = targetDoc.createElement('label');
            cbWrap.className = GROUP_CHECKBOX_CLASS;
            cbWrap.title = '勾选/取消勾选此分组内全部条目';
            cbWrap.innerHTML = '<input type="checkbox" />';
            cbWrap.addEventListener('click', (e) => {
                e.stopPropagation();
            });
            const cb = cbWrap.querySelector('input');
            cb.addEventListener('change', (e) => {
                e.stopPropagation();
                const container = getEntriesContainer();
                const cat = header.dataset.wiCategory || category;
                const catEntries = container
                    ? getEntryElements(container).filter(el => (el.dataset.wiCategory || DEFAULT_GROUP_NAME) === cat)
                    : [];
                if (catEntries.length === 0) {
                    if (!isDefaultCategory(cat)) {
                        if (cb.checked) selectedEmptyGroups.add(cat);
                        else selectedEmptyGroups.delete(cat);
                    }
                } else {
                    catEntries.forEach(el => {
                        const k = getEntryKey(el);
                        if (!k) return;
                        if (cb.checked) selectedEntryKeys.add(k);
                        else selectedEntryKeys.delete(k);
                    });
                    selectedEmptyGroups.delete(cat);
                }
                rangeAnchorKey = null;
                syncBatchUI();
            });
            const leftBox = header.querySelector('.group-left');
            if (leftBox) {
                leftBox.insertBefore(cbWrap, leftBox.firstChild);
            } else {
                header.insertBefore(cbWrap, header.firstChild);
            }
        }
        const cb = cbWrap.querySelector('input');
        if (!cb) return;
        if (!groupEntries || groupEntries.length === 0) {
            cb.checked = selectedEmptyGroups.has(category);
            cb.indeterminate = false;
        } else {
            let selectedCount = 0;
            groupEntries.forEach(el => {
                const k = getEntryKey(el);
                if (k && selectedEntryKeys.has(k)) selectedCount++;
            });
            cb.checked = selectedCount > 0 && selectedCount === groupEntries.length;
            cb.indeterminate = selectedCount > 0 && selectedCount < groupEntries.length;
        }
    }

    // 局部同步工具栏、批量操作栏、分组复选框与条目复选框，避免触发全量列表重绘
    function syncBatchUI() {
        const container = getEntriesContainer();
        if (!container) return;

        isUpdating = true;
        try {
            const toolbar = targetDoc.getElementById(TOOLBAR_ID);
            if (toolbar) {
                const batchBtn = toolbar.querySelector('[data-action="toggle-batch"]');
                if (batchBtn) batchBtn.classList.toggle('active', isBatchMode);
            }

            const batchBar = targetDoc.getElementById(BATCH_BAR_ID);
            if (batchBar) {
                batchBar.classList.toggle('show', isBatchMode);
                const rangeBtn = batchBar.querySelector('[data-action="toggle-range-select"]');
                if (rangeBtn) rangeBtn.classList.toggle('active', isRangeSelectMode);
                const countEl = batchBar.querySelector('[data-role="selected-count"]');
                if (countEl) {
                    const emptySuffix = selectedEmptyGroups.size > 0 ? ` + ${selectedEmptyGroups.size} 空组` : '';
                    countEl.textContent = isRangeSelectMode && rangeAnchorKey
                        ? `已选 ${selectedEntryKeys.size} 项${emptySuffix}（点终点）`
                        : `已选 ${selectedEntryKeys.size} 项${emptySuffix}`;
                }
            }

            const entries = getEntryElements(container);
            const entriesByCategory = new Map();
            entries.forEach(entry => {
                const cat = entry.dataset.wiCategory || DEFAULT_GROUP_NAME;
                if (!entriesByCategory.has(cat)) entriesByCategory.set(cat, []);
                entriesByCategory.get(cat).push(entry);
                if (isBatchMode) {
                    ensureEntryCheckbox(entry);
                } else {
                    const cbWrap = entry.querySelector('.' + CHECKBOX_CLASS);
                    if (cbWrap) cbWrap.remove();
                }
            });

            const headers = container.querySelectorAll('.' + HEADER_CLASS);
            headers.forEach(header => {
                const cat = header.dataset.wiCategory || DEFAULT_GROUP_NAME;
                if (isBatchMode) {
                    ensureGroupCheckbox(header, cat, entriesByCategory.get(cat) || []);
                } else {
                    const gcb = header.querySelector('.' + GROUP_CHECKBOX_CLASS);
                    if (gcb) gcb.remove();
                }
            });
            if (!isBatchMode) {
                selectedEmptyGroups.clear();
            }
        } finally {
            flushObserverAndUnlock();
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
            pushUndoSnapshot(`${isCurrentlyDisabled ? '恢复发送' : '屏蔽'}分组“${category}”`);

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
                        flushObserverAndUnlock();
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
                    flushObserverAndUnlock();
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

    // 批量模式：一键开启或关闭当前已勾选的任意条目（优先原生开关点击防闪屏，跨分页自动原子写入）
    async function batchToggleSelectedEntries(shouldDisable) {
        if (isBatchSwitchingEntries) return;
        if (selectedEntryKeys.size === 0) {
            if (typeof triggerSlash === 'function') {
                triggerSlash('/echo severity=info 请先勾选需要开启或关闭的条目。');
            }
            return;
        }

        const container = getEntriesContainer();
        if (!container) return;
        const wbName = getCurrentWorldBookName();
        const actionLabel = shouldDisable ? '关闭' : '开启';

        const domEntries = getEntryElements(container);
        const domTargets = [];
        const domUidSet = new Set();
        const prevDomEnabledSnapshot = new Map();

        domEntries.forEach(el => {
            const key = getEntryKey(el);
            if (!key || !selectedEntryKeys.has(key)) return;
            const enabled = isEntryEnabled(el);
            prevDomEnabledSnapshot.set(el, enabled);
            const uid = getEntryUid(el);
            if (uid !== null) domUidSet.add(uid);
            domTargets.push({ el, uid, enabled });
        });

        const offPageUids = [];
        selectedEntryKeys.forEach(k => {
            if (typeof k === 'string' && k.startsWith('uid:')) {
                const uid = k.slice(4);
                if (uid && !domUidSet.has(uid)) {
                    offPageUids.push(uid);
                }
            }
        });

        const domToChange = domTargets.filter(item => item.enabled === shouldDisable);
        if (domToChange.length === 0 && offPageUids.length === 0) {
            if (typeof triggerSlash === 'function') {
                triggerSlash(`/echo severity=info 所选 ${domTargets.length} 个条目已全部处于${actionLabel}状态。`);
            }
            return;
        }

        const scrollEl = getScrollParent(container);
        let lockedMinHeight = false;
        const prevMinHeight = container.style.minHeight;
        let usedReloadGuard = false;
        let optimisticApplied = false;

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
        try {
            let handledNatively = false;

            // 优先通道：所有待改条目均在当前 DOM 时，直接触发原生开关，零重建零闪屏
            if (offPageUids.length === 0 && domToChange.length > 0) {
                suppressRefreshUntil = Date.now() + 2500;
                fastRestoreUntil = Date.now() + 2500;
                domToChange.forEach(item => syncEntryDomSwitchState(item.el, shouldDisable, true));
                if (domToChange.every(item => isEntryEnabled(item.el) === !shouldDisable)) {
                    handledNatively = true;
                }
            }

            // 降级通道：存在跨分页勾选条目或原生点击未完全生效时，执行原子批量写入
            if (!handledNatively) {
                const uidsToWrite = Array.from(new Set([
                    ...domToChange.map(item => item.uid).filter(Boolean),
                    ...offPageUids
                ]));
                if (wbName && uidsToWrite.length > 0) {
                    enableReloadGuard();
                    isUpdating = true;
                    try {
                        domToChange.forEach(item => syncEntryDomSwitchState(item.el, shouldDisable, false));
                        optimisticApplied = true;
                    } finally {
                        flushObserverAndUnlock();
                    }
                    const saved = await batchSetEntriesDisableState(wbName, uidsToWrite, shouldDisable);
                    if (!saved) {
                        domToChange.forEach(item => syncEntryDomSwitchState(item.el, shouldDisable, true));
                    }
                } else {
                    domToChange.forEach(item => syncEntryDomSwitchState(item.el, shouldDisable, true));
                }
            }

            const changedCount = domToChange.length + offPageUids.length;
            if (typeof triggerSlash === 'function') {
                triggerSlash(`/echo severity=success 已批量${actionLabel} ${changedCount} 个已选条目。`);
            }
        } catch (err) {
            if (optimisticApplied) {
                isUpdating = true;
                try {
                    prevDomEnabledSnapshot.forEach((wasEnabled, el) => {
                        if (el && el.isConnected) {
                            syncEntryDomSwitchState(el, !wasEnabled, false);
                        }
                    });
                } finally {
                    flushObserverAndUnlock();
                }
            }
            console.error('[世界书折叠器] 批量开关已选条目失败：', err);
            if (typeof triggerSlash === 'function') {
                triggerSlash('/echo severity=error 批量开关已选条目时出错，请检查控制台日志。');
            }
        } finally {
            isBatchSwitchingEntries = false;
            const latestContainer = getEntriesContainer();
            const hasHeader = latestContainer && latestContainer.querySelector('.' + HEADER_CLASS);
            const domStillConnected = domTargets.every(item => item.el && item.el.isConnected);
            if (!hasHeader || !domStillConnected) {
                if (debounceTimer) clearTimeout(debounceTimer);
                renderFolders();
                if (latestContainer) latestContainer.classList.remove('st-wi-reloading');
                restoreSavedScroll();
            } else {
                if (latestContainer) latestContainer.classList.remove('st-wi-reloading');
                applyVisibilityAndHeaders();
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

        if (isDefaultCategory(trimmed)) {
            if (typeof triggerSlash === 'function') {
                triggerSlash('/echo severity=warning 不能重命名为系统保留的“未分组（默认）”，请换一个名称。');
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

        pushUndoSnapshot(`重命名分组“${oldName}”`);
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
        if (Object.prototype.hasOwnProperty.call(groupDescriptions, oldName)) {
            groupDescriptions[trimmed] = groupDescriptions[oldName];
            delete groupDescriptions[oldName];
        }
        if (editingDescCategory === oldName) {
            editingDescCategory = trimmed;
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

        ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(evtName => {
            input.addEventListener(evtName, (e) => e.stopPropagation());
        });

        input.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Enter') {
                e.preventDefault();
                e.stopImmediatePropagation();
                commit();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                e.stopImmediatePropagation();
                cancel();
            }
        });

        const openedAt = Date.now();
        input.addEventListener('blur', () => {
            // 忽略刚打开输入框瞬间因浮层收起引发的瞬时失焦
            if (Date.now() - openedAt < 100) {
                setTimeout(() => {
                    if (!finished && input.isConnected) input.focus();
                }, 0);
                return;
            }
            commit();
        });

        input.focus();
        input.select();
    }

    // 删除指定分组（仅移除分组映射，不删除世界书条目本身）
    function deleteGroup(category) {
        pushUndoSnapshot(`移除分组“${category}”`);
        if (disabledGroups[category] && Array.isArray(groupDisabledSnapshots[category]) && groupDisabledSnapshots[category].length > 0) {
            restoreLegacyDisabledSnapshot(getCurrentWorldBookName(), [...groupDisabledSnapshots[category]]);
        }
        customGroups = customGroups.filter(g => g !== category);
        groupOrder = groupOrder.filter(g => g !== category);
        delete collapsedState[category];
        delete disabledGroups[category];
        delete groupDisabledSnapshots[category];
        delete groupDescriptions[category];
        if (editingDescCategory === category) editingDescCategory = null;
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
            // 先移除所有现有的分组头与分组描述条
            container.querySelectorAll('.' + HEADER_CLASS + ', .' + DESC_CLASS).forEach(el => el.remove());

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

            // 优先将默认分组固定在顶部，其余分组遵循已保存的 groupOrder，并保留所有空分组顺序
            categoryOrder.sort((a, b) => {
                const isADefault = isDefaultCategory(a);
                const isBDefault = isDefaultCategory(b);
                if (isADefault && !isBDefault) return -1;
                if (!isADefault && isBDefault) return 1;
                const idxA = groupOrder.indexOf(a);
                const idxB = groupOrder.indexOf(b);
                if (idxA !== -1 && idxB !== -1) return idxA - idxB;
                if (idxA !== -1) return -1;
                if (idxB !== -1) return 1;
                return 0;
            });
            groupOrder = Array.from(new Set([
                ...categoryOrder.filter(c => isDefaultCategory(c)),
                ...groupOrder.filter(c => isDefaultCategory(c)),
                ...groupOrder.filter(c => !isDefaultCategory(c)),
                ...categoryOrder.filter(c => !isDefaultCategory(c)),
                ...customGroups.filter(c => !isDefaultCategory(c))
            ]));

            // 重新依序追加 DOM 节点
            const fragment = targetDoc.createDocumentFragment();
            categoryOrder.forEach(cat => {
                const groupEntries = categoryMap.get(cat);
                groupEntries.forEach(entry => fragment.appendChild(entry));
            });
            container.appendChild(fragment);
        } finally {
            flushObserverAndUnlock();
            renderFolders();
        }
    }

    // 7. 核心渲染函数：原地生成分组折叠栏
    function renderFolders() {
        if (isUpdating || isNativeSorting) return;
        const container = getEntriesContainer();
        if (!container) return;
        if (hasActiveNativeDragNode(container)) return;

        container.setAttribute('data-wi-folder-host', 'true');
        syncEntryMoveBtnVisibility(container);
        ensureEntriesObserver(container);
        ensureWorldSelectObserver();
        patchNativeSortable(container);
        loadConfigFromWorldBook(container);

        const entries = getEntryElements(container);
        if (entries.length > 0 && (!currentEntryFingerprint || currentEntryFingerprint.isPartial)) {
            currentEntryFingerprint = buildFingerprintFromDom(container);
        }
        if (entries.length === 0) {
            const curWb = getCurrentWorldBookName();
            if (curWb && (isSavingConfig || isBatchSwitchingEntries || Date.now() < fastRestoreUntil)) {
                return;
            }
            if (!curWb) {
                loadedWorldBookName = '';
                clearSwitchReloadGuard();
                releaseContainerHeight();
                closeActivePopover();
                const oldToolbar = targetDoc.getElementById(TOOLBAR_ID);
                if (oldToolbar) oldToolbar.style.display = 'none';
                const oldNewBar = targetDoc.getElementById(NEW_GROUP_BAR_ID);
                if (oldNewBar) oldNewBar.classList.remove('show');
                const oldReplaceBar = targetDoc.getElementById(REPLACE_BAR_ID);
                if (oldReplaceBar) oldReplaceBar.classList.remove('show');
                const oldBatchBar = targetDoc.getElementById(BATCH_BAR_ID);
                if (oldBatchBar) oldBatchBar.classList.remove('show');
            } else {
                clearSwitchReloadGuard();
                releaseContainerHeight();
                ensureToolbar(container);
            }
            container.querySelectorAll('.' + HEADER_CLASS).forEach(el => el.remove());
            return;
        }

        isUpdating = true;
        try {
            ensureToolbar(container);

            // 若刚刚触发了新建条目：优先识别“在指定分组新建”的新条目并直接归入该分组，否则展开默认分组方便编辑
            if (Date.now() < pendingNewEntryUntil) {
                if (pendingNewEntryTargetGroup && pendingNewEntryKnownKeys) {
                    const newlyAdded = entries.filter(el => {
                        const k = getEntryKey(el);
                        const uid = getEntryUid(el);
                        const hasKey = k && pendingNewEntryKnownKeys.has(k);
                        const hasUid = uid !== null && pendingNewEntryKnownKeys.has('uid:' + uid);
                        return !hasKey && !hasUid;
                    });
                    if (newlyAdded.length > 0) {
                        const targetCat = pendingNewEntryTargetGroup;
                        let assigned = 0;
                        newlyAdded.forEach(el => {
                            const key = getEntryKey(el);
                            if (!key) return;
                            if (!isDefaultCategory(targetCat)) {
                                customGroupMap[key] = targetCat;
                            }
                            assigned++;
                        });
                        if (!isDefaultCategory(targetCat) && !customGroups.includes(targetCat)) {
                            customGroups.push(targetCat);
                        }
                        collapsedState[targetCat] = false;
                        pendingNewEntryTargetGroup = null;
                        pendingNewEntryKnownKeys = null;
                        pendingNewEntryUntil = 0;
                        if (assigned > 0) {
                            syncCurrentWorldBookToCache();
                            markUnsaved();
                            if (typeof triggerSlash === 'function') {
                                triggerSlash(`/echo severity=success 已在分组“${escapeForST(targetCat)}”内新建条目并自动归组！`);
                            }
                        }
                    }
                } else {
                    if (collapsedState['未分组（默认）']) {
                        collapsedState['未分组（默认）'] = false;
                    }
                    pendingNewEntryUntil = 0;
                }
            } else if (pendingNewEntryTargetGroup) {
                pendingNewEntryTargetGroup = null;
                pendingNewEntryKnownKeys = null;
            }

            // 统计每个分类的总条目数与启用条目数，并给每个条目打上分类属性
            const categoryCounts = {};
            const categoryEnabledCounts = {};
            const entryEnabledMap = new Map();
            const discoveredOrder = [];
            entries.forEach(entry => {
                const title = getEntryTitle(entry);
                const cat = extractCategory(title, entry);
                entry.dataset.wiCategory = cat;
                entry.dataset.wiTitle = title.toLowerCase();
                entry.dataset.wiKeys = getEntryKeys(entry);
                categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
                const enabled = isEntryEnabled(entry);
                entryEnabledMap.set(entry, enabled);
                if (enabled) {
                    categoryEnabledCounts[cat] = (categoryEnabledCounts[cat] || 0) + 1;
                }

                // 为每个条目确保轻量级跨组拖拽按钮存在
                ensureEntryDragButton(entry);

                // 批量模式下为每个条目注入或移除复选框
                if (isBatchMode) {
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

            // 检查同类条目是否连续、默认分组位于最顶部，且非默认分组顺序与已保存的 groupOrder 一致
            let needsReorder = false;
            const seenCats = new Set();
            let prevCat = null;
            let seenNonDefault = false;
            const actualGroupSeq = [];
            for (const entry of entries) {
                const cat = entry.dataset.wiCategory;
                if (isDefaultCategory(cat)) {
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
                    actualGroupSeq.push(cat);
                    prevCat = cat;
                }
            }
            if (!needsReorder && groupOrder.length > 0) {
                const expectedSeq = actualGroupSeq.slice().sort((a, b) => {
                    const isADefault = isDefaultCategory(a);
                    const isBDefault = isDefaultCategory(b);
                    if (isADefault && !isBDefault) return -1;
                    if (!isADefault && isBDefault) return 1;
                    const idxA = groupOrder.indexOf(a);
                    const idxB = groupOrder.indexOf(b);
                    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
                    if (idxA !== -1) return -1;
                    if (idxB !== -1) return 1;
                    return 0;
                });
                for (let i = 0; i < actualGroupSeq.length; i++) {
                    if (actualGroupSeq[i] !== expectedSeq[i]) {
                        needsReorder = true;
                        break;
                    }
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
                    const isADefault = isDefaultCategory(a);
                    const isBDefault = isDefaultCategory(b);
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

            // 计算期望分组顺序，若现有分组头结构与位置已完全一致则直接复用，减少重复销毁重建带来的开销
            const orderedEmptyGroups = customGroups.filter(cat => !categoryCounts[cat]);
            orderedEmptyGroups.sort((a, b) => {
                const idxA = groupOrder.indexOf(a);
                const idxB = groupOrder.indexOf(b);
                if (idxA !== -1 && idxB !== -1) return idxA - idxB;
                if (idxA !== -1) return -1;
                if (idxB !== -1) return 1;
                return 0;
            });
            const nonDefaultOrder = Array.from(new Set([...groupOrder, ...discoveredOrder, ...customGroups])).filter(c => !isDefaultCategory(c));

            const firstEntryByCat = new Map();
            orderedEntries.forEach(entry => {
                const cat = entry.dataset.wiCategory;
                if (!firstEntryByCat.has(cat)) firstEntryByCat.set(cat, entry);
            });
            const expectedHeaderCats = [];
            if (firstEntryByCat.has(DEFAULT_GROUP_NAME)) {
                expectedHeaderCats.push(DEFAULT_GROUP_NAME);
            }
            nonDefaultOrder.forEach(cat => {
                if (firstEntryByCat.has(cat) || orderedEmptyGroups.includes(cat)) {
                    expectedHeaderCats.push(cat);
                }
            });

            const existingHeaders = Array.from(container.children).filter(el => el.classList && el.classList.contains(HEADER_CLASS));
            let canReuseHeaders = !needsReorder && existingHeaders.length === expectedHeaderCats.length;
            if (canReuseHeaders) {
                for (let i = 0; i < expectedHeaderCats.length; i++) {
                    const cat = expectedHeaderCats[i];
                    const h = existingHeaders[i];
                    if (h.dataset.wiCategory !== cat) {
                        canReuseHeaders = false;
                        break;
                    }
                    const firstEntry = firstEntryByCat.get(cat);
                    if (firstEntry && firstEntry.previousElementSibling !== h) {
                        canReuseHeaders = false;
                        break;
                    }
                }
            }

            if (!canReuseHeaders) {
                existingHeaders.forEach(el => el.remove());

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
            }

            applyVisibilityAndHeaders(entryEnabledMap, true);
            if (!isBatchSwitchingEntries) {
                container.classList.remove('st-wi-reloading');
                if (savedScrollState) {
                    restoreSavedScroll();
                }
                if (lockedHeightContainer === container) {
                    setTimeout(() => {
                        releaseContainerHeight();
                        savedScrollState = null;
                    }, 60);
                }
            }
        } finally {
            flushObserverAndUnlock();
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

    // 创建单个分组折叠栏 DOM（v0.4 精简布局：徽章 + 总开关 + 更多菜单）
    function createGroupHeader(category, totalCount, enabledCount = 0) {
        const header = targetDoc.createElement('div');
        header.className = HEADER_CLASS;
        header.dataset.wiCategory = category;
        if (collapsedState[category]) {
            header.classList.add('is-collapsed');
        }

        const isDefaultGroup = isDefaultCategory(category);
        const isGroupDisabled = !!disabledGroups[category];
        if (isGroupDisabled) {
            header.classList.add('is-group-disabled');
        }
        header.innerHTML = `
            <div class="group-left">
                ${!isDefaultGroup ? '<span class="group-drag-handle" title="长按拖动调整分组顺序"><i class="fa-solid fa-grip-vertical"></i></span>' : ''}
                <i class="fa-solid fa-chevron-down group-arrow"></i>
                <i class="fa-regular fa-folder-open group-icon" style="opacity:0.85;"></i>
                <span class="group-title"></span>
            </div>
            <div class="group-right">
                <span class="group-badge"></span>
                <span class="group-toggle-btn" title="${isGroupDisabled ? '当前分组已屏蔽（组内条目保持原开关，但不会发送给 AI），点击恢复发送' : '点击屏蔽此分组（组内条目保持原开关，发送给 AI 时统一屏蔽）'}">
                    <i class="fa-solid ${isGroupDisabled ? 'fa-toggle-off' : 'fa-toggle-on'}"></i>
                </span>
                <span class="group-more-btn" title="分组操作（全开/全关条目、重命名、移除分组）">
                    <i class="fa-solid fa-ellipsis"></i>
                </span>
            </div>
        `;
        header.querySelector('.group-title').textContent = category;
        updateBadgeElement(header.querySelector('.group-badge'), enabledCount, totalCount, isGroupDisabled);

        const dragHandle = header.querySelector('.group-drag-handle');
        if (dragHandle) {
            bindGroupDragHandle(header, dragHandle, category);
        }

        const toggleBtn = header.querySelector('.group-toggle-btn');
        if (toggleBtn) {
            toggleBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                closeActivePopover();
                toggleGroupEnabled(category);
            });
        }

        const moreBtn = header.querySelector('.group-more-btn');
        if (moreBtn) {
            moreBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                openGroupMoreMenu(moreBtn, header, category);
            });
        }

        header.addEventListener('click', (e) => {
            e.stopPropagation();
            closeActivePopover();
            if (header.dataset.justDragged === 'true') {
                delete header.dataset.justDragged;
                return;
            }
            const isNowCollapsed = !collapsedState[category];
            collapsedState[category] = isNowCollapsed;
            applyVisibilityAndHeaders();
            updateExpandCollapseButtonUI();
            saveCollapsedStateSilently();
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
            .filter(c => c && !isDefaultCategory(c));

        const merged = Array.from(new Set([
            ...currentNonDefault,
            ...groupOrder.filter(c => !isDefaultCategory(c)),
            ...customGroups.filter(c => !isDefaultCategory(c))
        ]));

        const fromIdx = merged.indexOf(sourceCat);
        if (fromIdx === -1) return;
        pushUndoSnapshot('调整分组顺序');
        merged.splice(fromIdx, 1);

        let toIdx = merged.indexOf(targetCat);
        if (toIdx === -1) {
            merged.push(sourceCat);
        } else {
            merged.splice(insertAfter ? toIdx + 1 : toIdx, 0, sourceCat);
        }

        const defaultGroups = groupOrder.filter(c => isDefaultCategory(c));
        groupOrder = [...defaultGroups, ...merged];
        customGroups = merged.filter(c => customGroups.includes(c));

        markUnsaved();
        clusterEntriesByCategory();
    }

    // 为分组标题栏绑定跨端拖拽排序事件（兼容鼠标与手机触摸，同步计算落点避免后台 iframe 动画帧节流）
    function bindGroupDragHandle(header, handle, category) {
        let dragTargetHeader = null;
        let dragInsertAfter = false;
        let lastSoloHintAt = 0;

        const clearIndicators = () => {
            const container = getEntriesContainer();
            if (!container) return;
            container.querySelectorAll('.' + HEADER_CLASS).forEach(h => {
                h.classList.remove('drag-over-before', 'drag-over-after');
            });
        };

        const getSortableHeaders = () => {
            const container = getEntriesContainer();
            if (!container) return [];
            return Array.from(container.querySelectorAll('.' + HEADER_CLASS))
                .filter(h => h !== header && h.dataset.wiCategory && !isDefaultCategory(h.dataset.wiCategory));
        };

        const updateDropTarget = (clientY) => {
            const sortableHeaders = getSortableHeaders();
            clearIndicators();
            dragTargetHeader = null;
            if (sortableHeaders.length === 0) return false;

            const rects = sortableHeaders.map(h => ({
                header: h,
                rect: h.getBoundingClientRect()
            }));

            // 全垂直高度连续无死区判定：无论中间分组是否展开，均能准确落位
            const firstMid = rects[0].rect.top + rects[0].rect.height / 2;
            if (clientY < firstMid) {
                dragTargetHeader = rects[0].header;
                dragInsertAfter = false;
                dragTargetHeader.classList.add('drag-over-before');
                return true;
            }

            let chosen = rects[0];
            for (let i = 0; i < rects.length; i++) {
                const mid = rects[i].rect.top + rects[i].rect.height / 2;
                if (clientY >= mid) {
                    chosen = rects[i];
                } else {
                    break;
                }
            }
            dragTargetHeader = chosen.header;
            dragInsertAfter = true;
            dragTargetHeader.classList.add('drag-over-after');
            return true;
        };

        let lastTouchStartAt = 0;

        const startDragSession = (e) => {
            const isTouch = e.type === 'touchstart';
            if (isTouch) {
                lastTouchStartAt = Date.now();
            } else {
                if (e.button !== 0) return;
                if (Date.now() - lastTouchStartAt < 500) return;
            }

            const startPt = isTouch ? (e.touches && e.touches[0]) : e;
            if (!startPt) return;

            e.stopPropagation();

            const LONG_PRESS_MS = 350;
            const CANCEL_MOVE_TOLERANCE = 8;
            const startX = startPt.clientX;
            const startY = startPt.clientY;
            let currentY = startY;
            let dragActivated = false;
            let hasMovedEnough = false;
            let longPressTimer = null;
            const prevBodyUserSelect = targetDoc.body ? targetDoc.body.style.userSelect : '';

            const cleanupSession = () => {
                if (longPressTimer) {
                    clearTimeout(longPressTimer);
                    longPressTimer = null;
                }
                targetDoc.removeEventListener('mousemove', onMove);
                targetDoc.removeEventListener('touchmove', onMove);
                targetDoc.removeEventListener('mouseup', onEnd);
                targetDoc.removeEventListener('touchend', onEnd);
                targetDoc.removeEventListener('touchcancel', onEnd);
                targetWindow.removeEventListener('mouseup', onEnd);
                targetWindow.removeEventListener('blur', onEnd);
            };

            const activateVisual = () => {
                longPressTimer = null;
                dragActivated = true;
                header.classList.add('is-dragging');
                if (targetDoc.body) targetDoc.body.style.userSelect = 'none';
                try {
                    if (isTouch && targetWindow.navigator && typeof targetWindow.navigator.vibrate === 'function') {
                        targetWindow.navigator.vibrate(15);
                    }
                } catch (err) {}
                updateDropTarget(currentY);
            };

            longPressTimer = setTimeout(activateVisual, LONG_PRESS_MS);

            const onMove = (moveEvt) => {
                const pt = moveEvt.type.includes('touch')
                    ? (moveEvt.touches && moveEvt.touches[0])
                    : moveEvt;
                if (!pt) return;

                const dist = Math.hypot(pt.clientX - startX, pt.clientY - startY);
                if (!dragActivated) {
                    // 长按尚未触发前若发生滑动，立即取消拖拽等待，放行正常滚动
                    if (dist > CANCEL_MOVE_TOLERANCE) {
                        cleanupSession();
                        return;
                    }
                    currentY = pt.clientY;
                    return;
                }

                if (dist >= 4) hasMovedEnough = true;
                if (moveEvt.cancelable) moveEvt.preventDefault();
                updateDropTarget(pt.clientY);
            };

            const onEnd = () => {
                cleanupSession();

                if (dragActivated) {
                    if (targetDoc.body) targetDoc.body.style.userSelect = prevBodyUserSelect;
                    header.classList.remove('is-dragging');
                    clearIndicators();
                    header.dataset.justDragged = 'true';
                    setTimeout(() => { delete header.dataset.justDragged; }, 120);

                    if (dragTargetHeader && dragTargetHeader.dataset.wiCategory) {
                        reorderGroup(category, dragTargetHeader.dataset.wiCategory, dragInsertAfter);
                    } else if (hasMovedEnough && getSortableHeaders().length === 0) {
                        const now = Date.now();
                        if (now - lastSoloHintAt > 2500 && typeof triggerSlash === 'function') {
                            lastSoloHintAt = now;
                            triggerSlash('/echo severity=info 当前仅存在 1 个自定义分组，新建更多分组后即可自由拖动排序（未分组默认固定在顶部）。');
                        }
                    }
                }
                dragTargetHeader = null;
            };

            targetDoc.addEventListener('mousemove', onMove, { passive: false });
            targetDoc.addEventListener('touchmove', onMove, { passive: false });
            targetDoc.addEventListener('mouseup', onEnd);
            targetDoc.addEventListener('touchend', onEnd);
            targetDoc.addEventListener('touchcancel', onEnd);
            targetWindow.addEventListener('mouseup', onEnd);
            targetWindow.addEventListener('blur', onEnd);
        };

        handle.addEventListener('click', (e) => e.stopPropagation());
        handle.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            e.stopPropagation();
        });
        handle.addEventListener('mousedown', startDragSession);
        handle.addEventListener('touchstart', startDragSession, { passive: true });
    }

    // 更新工具栏搜索计数与列表区空状态提示
    function syncSearchFeedbackUI(container, hasQuery, visibleHeaderCount, matchedEntryCount) {
        const toolbar = targetDoc.getElementById(TOOLBAR_ID);
        if (toolbar) {
            const countEl = toolbar.querySelector('[data-role="search-count"]');
            if (countEl) {
                if (hasQuery) {
                    countEl.textContent = (searchIncludeEntries && matchedEntryCount > 0)
                        ? `${matchedEntryCount}条`
                        : `${visibleHeaderCount}组`;
                    countEl.classList.add('visible');
                } else {
                    countEl.textContent = '';
                    countEl.classList.remove('visible');
                }
            }
        }

        let emptyEl = container.querySelector('.' + SEARCH_EMPTY_CLASS);
        if (hasQuery && visibleHeaderCount === 0) {
            if (!emptyEl) {
                emptyEl = targetDoc.createElement('div');
                emptyEl.className = SEARCH_EMPTY_CLASS;
                container.appendChild(emptyEl);
            }
            const msgText = searchIncludeEntries
                ? '未找到匹配的分组、条目标题或关键词'
                : '未找到名称匹配的分组';
            emptyEl.innerHTML = '';
            const msgSpan = targetDoc.createElement('span');
            msgSpan.textContent = msgText;
            emptyEl.appendChild(msgSpan);

            if (!searchIncludeEntries) {
                const tryEntriesBtn = targetDoc.createElement('span');
                tryEntriesBtn.className = 'wi-empty-action';
                tryEntriesBtn.innerHTML = '<i class="fa-solid fa-magnifying-glass-plus"></i> 同时搜条目';
                tryEntriesBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    searchIncludeEntries = true;
                    writeBoolPref(PREF_SEARCH_ENTRIES_KEY, true);
                    const tb = targetDoc.getElementById(TOOLBAR_ID);
                    if (tb) {
                        const scopeBtn = tb.querySelector('[data-action="toggle-search-entries"]');
                        const inputEl = tb.querySelector('.wi-folder-search');
                        if (scopeBtn) {
                            scopeBtn.classList.add('active');
                            scopeBtn.title = '当前：搜索分组名 + 条目标题与关键词（点击切回仅搜分组）';
                        }
                        if (inputEl) inputEl.placeholder = '搜索分组、条目标题或关键词...';
                    }
                    applyVisibilityAndHeaders();
                });
                emptyEl.appendChild(tryEntriesBtn);
            }

            const clearBtn = targetDoc.createElement('span');
            clearBtn.className = 'wi-empty-action';
            clearBtn.textContent = '清空搜索';
            clearBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                currentSearchQuery = '';
                const tb = targetDoc.getElementById(TOOLBAR_ID);
                if (tb) {
                    const inputEl = tb.querySelector('.wi-folder-search');
                    const clearIcon = tb.querySelector('[data-action="clear-search"]');
                    if (inputEl) inputEl.value = '';
                    if (clearIcon) clearIcon.classList.remove('visible');
                }
                applyVisibilityAndHeaders();
            });
            emptyEl.appendChild(clearBtn);
        } else if (emptyEl) {
            emptyEl.remove();
        }
    }

    // 根据当前的折叠状态与搜索词，更新所有条目和标题栏的显隐、层级引导线、搜索高亮与状态徽章
    // 分组描述：有内容轻显、无内容隐身（点击原地编辑，清空即隐藏）
    function startEditGroupDescription(category) {
        if (!category) return;
        if (collapsedState[category]) {
            collapsedState[category] = false;
            saveCollapsedStateSilently();
        }
        editingDescCategory = category;
        applyVisibilityAndHeaders();
        const container = getEntriesContainer();
        if (!container) return;
        const descBar = Array.from(container.querySelectorAll('.' + DESC_CLASS))
            .find(el => el.dataset.wiCategory === category);
        const ta = descBar ? descBar.querySelector('.wi-desc-textarea') : null;
        if (ta) {
            setTimeout(() => {
                ta.focus();
                const len = ta.value.length;
                try { ta.setSelectionRange(len, len); } catch (e) {}
            }, 0);
        }
    }

    function commitGroupDescription(category, rawText) {
        const trimmed = String(rawText || '').trim();
        const prev = String(groupDescriptions[category] || '').trim();
        editingDescCategory = null;
        if (trimmed !== prev) {
            pushUndoSnapshot(trimmed ? `编辑分组描述“${category}”` : `清空分组描述“${category}”`);
            if (trimmed) {
                groupDescriptions[category] = trimmed;
            } else {
                delete groupDescriptions[category];
            }
            syncCurrentWorldBookToCache();
            markUnsaved();
        }
        applyVisibilityAndHeaders();
    }

    function syncGroupDescriptionBar(header, category, headerHidden, effectiveCollapsed) {
        const descText = String(groupDescriptions[category] || '').trim();
        const titleEl = header.querySelector('.group-title');
        if (titleEl) {
            titleEl.title = descText ? `${category}\n${descText}` : '';
        }

        let descBar = (header.nextElementSibling
            && header.nextElementSibling.classList.contains(DESC_CLASS)
            && header.nextElementSibling.dataset.wiCategory === category)
            ? header.nextElementSibling
            : null;

        const isEditing = (editingDescCategory === category);
        const shouldShow = !headerHidden && !effectiveCollapsed && (descText.length > 0 || isEditing);

        if (!shouldShow) {
            if (descBar) descBar.remove();
            if (isEditing && (headerHidden || effectiveCollapsed)) {
                editingDescCategory = null;
            }
            return;
        }

        if (!descBar) {
            descBar = targetDoc.createElement('div');
            descBar.className = DESC_CLASS;
            descBar.dataset.wiCategory = category;
            header.insertAdjacentElement('afterend', descBar);
        }

        if (isEditing) {
            if (descBar.classList.contains('is-editing') && descBar.querySelector('.wi-desc-textarea')) {
                return;
            }
            descBar.classList.add('is-editing');
            descBar.innerHTML = '';
            const ta = targetDoc.createElement('textarea');
            ta.className = 'wi-desc-textarea';
            ta.placeholder = '输入该分组的简短说明（清空内容后保存即可隐藏）…';
            ta.value = descText;
            ta.rows = 2;

            const actions = targetDoc.createElement('div');
            actions.className = 'wi-desc-actions';
            actions.innerHTML = `
                <span class="wi-desc-hint">回车换行 · 点保存或失焦保存（Ctrl+Enter）</span>
                <span class="wi-desc-btns">
                    <button type="button" class="wi-desc-btn" data-desc-clear>清空</button>
                    <button type="button" class="wi-desc-btn primary" data-desc-save>保存</button>
                </span>
            `;

            let settled = false;
            const finishSave = (val) => {
                if (settled) return;
                settled = true;
                commitGroupDescription(category, val);
            };
            const finishCancel = () => {
                if (settled) return;
                settled = true;
                editingDescCategory = null;
                applyVisibilityAndHeaders();
            };

            ta.addEventListener('click', (e) => e.stopPropagation());
            ta.addEventListener('keydown', (e) => {
                e.stopPropagation();
                if (e.key === 'Escape') {
                    e.preventDefault();
                    finishCancel();
                } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    finishSave(ta.value);
                }
            });
            ta.addEventListener('blur', () => {
                setTimeout(() => {
                    if (!settled) finishSave(ta.value);
                }, 120);
            });

            actions.querySelector('[data-desc-clear]').addEventListener('mousedown', (e) => {
                e.preventDefault();
                e.stopPropagation();
                finishSave('');
            });
            actions.querySelector('[data-desc-save]').addEventListener('mousedown', (e) => {
                e.preventDefault();
                e.stopPropagation();
                finishSave(ta.value);
            });

            descBar.appendChild(ta);
            descBar.appendChild(actions);
        } else {
            descBar.classList.remove('is-editing');
            descBar.innerHTML = '';
            const textSpan = targetDoc.createElement('span');
            textSpan.className = 'wi-desc-text';
            textSpan.textContent = descText;
            const icon = targetDoc.createElement('i');
            icon.className = 'fa-solid fa-pen wi-desc-edit-icon';
            icon.title = '点击编辑分组描述';
            descBar.appendChild(textSpan);
            descBar.appendChild(icon);
            descBar.onclick = (e) => {
                e.stopPropagation();
                closeActivePopover();
                startEditGroupDescription(category);
            };
        }
    }

    function applyVisibilityAndHeaders(precomputedEnabledMap = null, nestedCall = false) {
        const container = getEntriesContainer();
        if (!container) return;

        if (!nestedCall) isUpdating = true;
        try {
            const entries = getEntryElements(container);
            const headers = Array.from(container.querySelectorAll('.' + HEADER_CLASS));
            const statsByCat = {};
            const lastVisibleByCat = {};
            const hasQuery = currentSearchQuery.length > 0;
            const groupNameMatchedMap = {};
            const matchedEntriesCountByCat = {};
            let totalMatchedEntries = 0;

            // 先计算每个分组标题是否命中搜索词
            headers.forEach(header => {
                const cat = header.dataset.wiCategory || DEFAULT_GROUP_NAME;
                groupNameMatchedMap[cat] = hasQuery && cat.toLowerCase().includes(currentSearchQuery);
            });

            // 读写分离：先集中读取各条目状态并统计命中情况，再批量写入样式类以减少布局重排
            const entryPlans = new Array(entries.length);
            for (let i = 0; i < entries.length; i++) {
                const entry = entries[i];
                const cat = entry.dataset.wiCategory || DEFAULT_GROUP_NAME;
                const title = entry.dataset.wiTitle || '';
                const keys = entry.dataset.wiKeys || '';
                const isCollapsed = !!collapsedState[cat];
                const isGroupDisabled = !!disabledGroups[cat];
                const isDefaultGroup = isDefaultCategory(cat);

                if (typeof groupNameMatchedMap[cat] === 'undefined') {
                    groupNameMatchedMap[cat] = hasQuery && cat.toLowerCase().includes(currentSearchQuery);
                }
                if (!statsByCat[cat]) statsByCat[cat] = { total: 0, enabled: 0 };
                statsByCat[cat].total++;
                const enabled = precomputedEnabledMap ? !!precomputedEnabledMap.get(entry) : isEntryEnabled(entry);
                if (enabled) {
                    statsByCat[cat].enabled++;
                }

                let entryMatched = false;
                if (hasQuery && searchIncludeEntries) {
                    entryMatched = title.includes(currentSearchQuery) || keys.includes(currentSearchQuery);
                    if (entryMatched) {
                        matchedEntriesCountByCat[cat] = (matchedEntriesCountByCat[cat] || 0) + 1;
                        totalMatchedEntries++;
                    }
                }
                entryPlans[i] = { entry, cat, isCollapsed, isGroupDisabled, isDefaultGroup, entryMatched };
            }

            for (let i = 0; i < entryPlans.length; i++) {
                const { entry, cat, isCollapsed, isGroupDisabled, isDefaultGroup, entryMatched } = entryPlans[i];
                let shouldHide = isCollapsed;
                if (hasQuery) {
                    const groupHit = !!groupNameMatchedMap[cat];
                    const catEntryHits = matchedEntriesCountByCat[cat] || 0;
                    if (!searchIncludeEntries) {
                        // 优先仅搜分组：未命中分组直接隐藏，命中分组保持原本折叠/展开状态
                        shouldHide = !groupHit || isCollapsed;
                    } else {
                        // 搜索分组 + 条目：组内有命中条目时自动展开并只显示命中条目；仅分组名命中时按原折叠态展示
                        if (catEntryHits > 0) {
                            shouldHide = !entryMatched;
                        } else if (groupHit) {
                            shouldHide = isCollapsed;
                        } else {
                            shouldHide = true;
                        }
                    }
                }

                if (!shouldHide) {
                    lastVisibleByCat[cat] = entry;
                }

                // 分组关闭时统一标记柔和样式，同时保持条目自身客观开关不动
                entry.classList.toggle('st-wi-entry-group-muted', isGroupDisabled);
                // 已归组条目附加左缘细引导线，并同步归组按钮状态图标
                entry.classList.toggle('st-wi-entry-grouped', !isDefaultGroup);
                const moveBtn = entry.querySelector('.' + ENTRY_DRAG_BTN_CLASS);
                if (moveBtn) {
                    moveBtn.classList.toggle('is-assigned', !isDefaultGroup);
                    const moveIcon = moveBtn.querySelector('i');
                    if (moveIcon) {
                        moveIcon.className = isDefaultGroup ? 'fa-solid fa-folder-plus' : 'fa-regular fa-folder';
                    }
                }
                entry.classList.remove('st-wi-entry-group-last');
                entry.classList.toggle(HIDDEN_CLASS, shouldHide);
            }

            // 为每个分组当前可见的末尾条目增加底部留白，强化文件夹包裹边界
            Object.values(lastVisibleByCat).forEach(lastEntry => {
                if (lastEntry) lastEntry.classList.add('st-wi-entry-group-last');
            });

            // 更新标题栏显隐、命中词条高亮、折叠态、开关态与启用数/总数徽章
            let visibleHeaderCount = 0;
            headers.forEach(header => {
                const cat = header.dataset.wiCategory;
                const isCollapsed = !!collapsedState[cat];
                const isGroupDisabled = !!disabledGroups[cat];
                const stat = statsByCat[cat] || { total: 0, enabled: 0 };
                const groupHit = !!groupNameMatchedMap[cat];
                const catEntryHits = matchedEntriesCountByCat[cat] || 0;

                const headerHidden = hasQuery
                    ? (searchIncludeEntries ? (!groupHit && catEntryHits === 0) : !groupHit)
                    : false;
                header.classList.toggle(HEADER_HIDDEN_CLASS, headerHidden);
                if (!headerHidden) visibleHeaderCount++;

                // 仅对分组名进行命中词条高亮（优先高亮主搜索词，打开替换条时同步预览高亮待替换词；原地重命名时不覆盖）
                const titleEl = header.querySelector('.group-title');
                if (titleEl && !header.querySelector('.group-rename-input')) {
                    const replaceHl = (isReplaceBarOpen && replaceFindQuery && !isDefaultCategory(cat)) ? replaceFindQuery : '';
                    const activeHlQuery = (hasQuery && groupHit) ? currentSearchQuery : replaceHl;
                    renderHighlightedText(titleEl, cat, activeHlQuery);
                }

                // 搜条目模式下若组内有命中条目，视觉上展开该分组方便直接查看
                const effectiveCollapsed = (hasQuery && searchIncludeEntries && catEntryHits > 0)
                    ? false
                    : isCollapsed;

                header.classList.toggle('is-collapsed', effectiveCollapsed);
                header.classList.toggle('is-group-disabled', isGroupDisabled);
                const icon = header.querySelector('.group-icon');
                if (icon) {
                    icon.className = effectiveCollapsed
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
                syncGroupDescriptionBar(header, cat, headerHidden, effectiveCollapsed);
            });

            syncSearchFeedbackUI(container, hasQuery, visibleHeaderCount, totalMatchedEntries);
            updateExpandCollapseButtonUI();
        } finally {
            if (!nestedCall) flushObserverAndUnlock();
        }
    }

    // 防抖调度渲染（用于非紧急收尾检测）
    function scheduleRender(delay = 120) {
        if (isUpdating) return;
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            debounceTimer = null;
            renderFolders();
        }, delay);
    }

    // 微任务同帧渲染：在当前宏任务结束、浏览器绘制下一帧前完成分组，杜绝未分组闪烁
    function scheduleImmediateRender() {
        if (isUpdating || microtaskRenderQueued) return;
        microtaskRenderQueued = true;
        if (debounceTimer) {
            clearTimeout(debounceTimer);
            debounceTimer = null;
        }
        const run = () => {
            microtaskRenderQueued = false;
            if (isUpdating) return;
            renderFolders();
        };
        if (typeof queueMicrotask === 'function') {
            queueMicrotask(run);
        } else {
            Promise.resolve().then(run);
        }
    }

    // 7.5 条目跨组自由拖拽与酒馆原生自定义排序兼容模块
    function hasActiveNativeDragNode(container) {
        if (!container) return false;
        return !!container.querySelector('.ui-sortable-helper, .ui-sortable-placeholder, .sortable-ghost, .sortable-drag');
    }

    function setDropTargetHighlight(header) {
        if (lastDropHighlightHeader === header) return;
        if (lastDropHighlightHeader && lastDropHighlightHeader.isConnected) {
            lastDropHighlightHeader.classList.remove('entry-drop-target');
        }
        lastDropHighlightHeader = header || null;
        if (lastDropHighlightHeader) {
            lastDropHighlightHeader.classList.add('entry-drop-target');
        }
    }

    function clearDropTargetHighlight() {
        setDropTargetHighlight(null);
    }

    function findHeaderByCategory(container, category) {
        if (!container || !category) return null;
        const headers = container.querySelectorAll('.' + HEADER_CLASS);
        for (let i = 0; i < headers.length; i++) {
            if (headers[i].dataset.wiCategory === category) return headers[i];
        }
        return null;
    }

    function resolveCategoryAtNativePosition(node) {
        if (!node) return DEFAULT_GROUP_NAME;
        let prev = node.previousElementSibling;
        while (prev) {
            if (prev.classList && prev.classList.contains(HEADER_CLASS) && prev.dataset.wiCategory) {
                return prev.dataset.wiCategory;
            }
            if (
                prev.classList
                && prev.classList.contains('world_entry')
                && !prev.classList.contains('ui-sortable-placeholder')
                && !prev.classList.contains('ui-sortable-helper')
                && !prev.classList.contains(CONFIG_HIDDEN_CLASS)
                && prev.dataset.wiCategory
            ) {
                return prev.dataset.wiCategory;
            }
            prev = prev.previousElementSibling;
        }
        const container = getEntriesContainer();
        const firstHeader = container ? container.querySelector('.' + HEADER_CLASS) : null;
        return (firstHeader && firstHeader.dataset.wiCategory) || DEFAULT_GROUP_NAME;
    }

    function ensureEntryDragButton(entry) {
        if (!entry || entry.querySelector('.' + ENTRY_DRAG_BTN_CLASS)) return;
        const btn = targetDoc.createElement('span');
        const isAssigned = entry.dataset.wiCategory && !isDefaultCategory(entry.dataset.wiCategory);
        btn.className = ENTRY_DRAG_BTN_CLASS + (isAssigned ? ' is-assigned' : '');
        btn.title = '单击选择分组 · 长按自由拖拽';
        btn.innerHTML = isAssigned
            ? '<i class="fa-regular fa-folder"></i>'
            : '<i class="fa-solid fa-folder-plus"></i>';

        const killSwitch = entry.querySelector('[name="entryKillSwitch"], .killSwitch');
        if (killSwitch && killSwitch.parentElement) {
            killSwitch.insertAdjacentElement('afterend', btn);
            return;
        }
        const commentInput = entry.querySelector('input[name="comment"], textarea[name="comment"], .world_entry_form_control[name="comment"]');
        if (commentInput && commentInput.parentElement) {
            commentInput.parentElement.insertBefore(btn, commentInput);
            return;
        }
        const drawerHeader = entry.querySelector('.inline-drawer-header');
        if (drawerHeader) {
            drawerHeader.insertBefore(btn, drawerHeader.firstChild);
            return;
        }
        entry.insertBefore(btn, entry.firstChild);
    }

    function moveEntriesToGroup(entriesToMove, targetGroup, options = {}) {
        if (!Array.isArray(entriesToMove) || entriesToMove.length === 0 || !targetGroup) return false;
        const { skipUndo = false } = options || {};
        const isTargetDefault = isDefaultCategory(targetGroup);
        const validMoves = [];
        let firstTitle = '';

        entriesToMove.forEach(entry => {
            if (!entry || !entry.isConnected) return;
            const currentCat = entry.dataset.wiCategory || DEFAULT_GROUP_NAME;
            if (currentCat === targetGroup) return;
            const key = getEntryKey(entry);
            if (!key) return;
            if (!firstTitle) {
                firstTitle = getEntryTitle(entry) || '未命名条目';
            }
            validMoves.push(key);
        });

        if (validMoves.length === 0) return false;

        if (!skipUndo) {
            const label = isTargetDefault
                ? (validMoves.length === 1 ? `移出“${firstTitle}”` : `批量移出 ${validMoves.length} 项`)
                : (validMoves.length === 1 ? `移入“${targetGroup}”` : `批量移入“${targetGroup}”`);
            pushUndoSnapshot(label);
        }

        const movedCount = validMoves.length;
        validMoves.forEach(key => {
            if (isTargetDefault) {
                delete customGroupMap[key];
            } else {
                customGroupMap[key] = targetGroup;
            }
        });

        if (!isTargetDefault && !customGroups.includes(targetGroup)) {
            customGroups.push(targetGroup);
        }
        if (selectedEntryKeys.size > 0 && entriesToMove.length > 1) {
            selectedEntryKeys.clear(); selectedEmptyGroups.clear();
            rangeAnchorKey = null;
        }

        syncCurrentWorldBookToCache();
        markUnsaved();
        clusterEntriesByCategory();

        if (typeof triggerSlash === 'function') {
            const targetText = escapeForST(targetGroup);
            const msg = movedCount === 1
                ? `已将“${escapeForST(firstTitle)}”移入分组“${targetText}”`
                : `已将 ${movedCount} 个条目批量移入分组“${targetText}”`;
            triggerSlash(`/echo severity=success ${msg}`);
        }
        return true;
    }

    function handleNativeSortStart(container, ui) {
        isNativeSorting = true;
        nativeSortingEntry = (ui && ui.item && ui.item[0]) || null;
        nativeSortingOldCat = nativeSortingEntry ? (nativeSortingEntry.dataset.wiCategory || DEFAULT_GROUP_NAME) : '';
        if (debounceTimer) {
            clearTimeout(debounceTimer);
            debounceTimer = null;
        }
        if (badgeRefreshTimer) {
            clearTimeout(badgeRefreshTimer);
            badgeRefreshTimer = null;
        }
    }

    function handleNativeSortMove(container, ui) {
        const now = Date.now();
        if (now - nativeSortHighlightAt < 60) return;
        nativeSortHighlightAt = now;
        const placeholder = (ui && ui.placeholder && ui.placeholder[0]) || container.querySelector('.ui-sortable-placeholder');
        if (!placeholder) return;
        const targetCat = resolveCategoryAtNativePosition(placeholder);
        const header = findHeaderByCategory(container, targetCat);
        setDropTargetHighlight(header);
    }

    function handleNativeSortStop(container, ui) {
        clearDropTargetHighlight();
        const movedEntry = (ui && ui.item && ui.item[0]) || nativeSortingEntry;
        const oldCat = nativeSortingOldCat;
        isNativeSorting = false;
        nativeSortingEntry = null;
        nativeSortingOldCat = '';
        suppressRefreshUntil = Date.now() + 900;

        if (!movedEntry || !movedEntry.isConnected) {
            scheduleImmediateRender();
            return;
        }

        const targetCat = resolveCategoryAtNativePosition(movedEntry);
        const isCrossGroup = !!targetCat && targetCat !== oldCat;

        if (isCrossGroup) {
            const key = getEntryKey(movedEntry);
            if (key) {
                pushUndoSnapshot(isDefaultCategory(targetCat) ? '拖回未分组' : `拖入“${targetCat}”`);
                if (isDefaultCategory(targetCat)) {
                    delete customGroupMap[key];
                } else {
                    customGroupMap[key] = targetCat;
                    if (!customGroups.includes(targetCat)) {
                        customGroups.push(targetCat);
                    }
                }
            }
            movedEntry.dataset.wiCategory = targetCat;
            // 若被拖至第一个分组头之上，顺滑归位到该分组头下方首位
            const targetHeader = findHeaderByCategory(container, targetCat);
            if (targetHeader && movedEntry.compareDocumentPosition(targetHeader) & Node.DOCUMENT_POSITION_FOLLOWING) {
                isUpdating = true;
                try {
                    targetHeader.insertAdjacentElement('afterend', movedEntry);
                } finally {
                    flushObserverAndUnlock();
                }
            }
            syncCurrentWorldBookToCache();
            markUnsaved();
            applyVisibilityAndHeaders();

            if (typeof triggerSlash === 'function') {
                const title = getEntryTitle(movedEntry) || '未命名条目';
                triggerSlash(`/echo severity=success 已将“${escapeForST(title)}”移入分组“${escapeForST(targetCat)}”`);
            }
        } else {
            // 同分组内保持酒馆原生自定义顺序，仅轻量刷新引导线与末尾留白
            applyVisibilityAndHeaders();
        }
    }

    // 适配酒馆原生 jQuery UI Sortable，防止分组标题栏干扰拖动并接管排序生命周期
    function patchNativeSortable(container) {
        if (!container) return;
        try {
            const $ = targetWindow.jQuery || targetWindow.$;
            if (!$ || typeof $(container).sortable !== 'function') return;
            const $c = $(container);
            const inst = $c.data('ui-sortable') || $c.data('sortable');
            if (!inst) return;

            const currentItems = $c.sortable('option', 'items');
            if (typeof currentItems === 'string' && !currentItems.includes(HEADER_CLASS)) {
                const safeItems = currentItems
                    .split(',')
                    .map(part => {
                        const trimmed = part.trim();
                        if (!trimmed) return '';
                        return `${trimmed}:not(.${HEADER_CLASS}):not(.${CONFIG_HIDDEN_CLASS})`;
                    })
                    .filter(Boolean)
                    .join(', ');
                if (safeItems) {
                    $c.sortable('option', 'items', safeItems);
                }
            }

            if (container.dataset.wiSortableHooked !== 'true') {
                container.dataset.wiSortableHooked = 'true';
                $c.off('.wiFolder');
                $c.on('sortstart.wiFolder', (evt, ui) => handleNativeSortStart(container, ui));
                $c.on('sort.wiFolder', (evt, ui) => handleNativeSortMove(container, ui));
                $c.on('sortstop.wiFolder', (evt, ui) => handleNativeSortStop(container, ui));
            }
        } catch (e) {}
    }

    // 初始化事件委托式“自由拖动条目到其他分组”引擎（全排序模式通用，长按触发防误触）
    function initEntryCrossGroupDrag() {
        if (docEntryDragStartHandler) {
            targetDoc.removeEventListener('mousedown', docEntryDragStartHandler, true);
            targetDoc.removeEventListener('touchstart', docEntryDragStartHandler, true);
        }
        if (docEntryContextHandler) {
            targetDoc.removeEventListener('contextmenu', docEntryContextHandler, true);
        }

        let lastTouchStartAt = 0;

        docEntryContextHandler = (e) => {
            const target = e.target;
            if (target && typeof target.closest === 'function' && target.closest('.' + ENTRY_DRAG_BTN_CLASS)) {
                e.preventDefault();
                e.stopPropagation();
            }
        };

        docEntryDragStartHandler = (e) => {
            const target = e.target;
            if (!target || typeof target.closest !== 'function') return;

            // 若用户按下的是酒馆原生自定义排序拖拽手柄，即时确保 Sortable 兼容补丁已就绪
            const nativeHandle = target.closest('.drag-handle');
            if (nativeHandle && nativeHandle.closest('.world_entry')) {
                patchNativeSortable(getEntriesContainer());
                return;
            }

            const dragBtn = target.closest('.' + ENTRY_DRAG_BTN_CLASS);
            if (!dragBtn) return;

            const entry = dragBtn.closest('.world_entry');
            const container = getEntriesContainer();
            if (!entry || !container) return;

            const isTouch = e.type === 'touchstart';
            if (isTouch) {
                lastTouchStartAt = Date.now();
            } else {
                if (e.button !== 0) return;
                if (Date.now() - lastTouchStartAt < 500) return;
            }

            const startPt = isTouch ? (e.touches && e.touches[0]) : e;
            if (!startPt) return;

            e.stopPropagation();

            const LONG_PRESS_MS = 320;
            const CANCEL_MOVE_TOLERANCE = 8;
            const startX = startPt.clientX;
            const startY = startPt.clientY;
            let currentX = startX;
            let currentY = startY;
            let dragActivated = false;
            let longPressTimer = null;
            let ghostEl = null;
            let ghostTargetEl = null;
            let activeTargetCat = null;
            let dragEntries = [entry];
            let scrollRafId = null;
            let autoScrollSpeed = 0;
            const scrollParent = getScrollParent(container);
            const prevBodyUserSelect = targetDoc.body ? targetDoc.body.style.userSelect : '';

            const resolveDropCategoryAtPoint = (clientX, clientY) => {
                let hitEl = null;
                try {
                    hitEl = targetDoc.elementFromPoint(clientX, clientY);
                } catch (err) {}

                if (hitEl && typeof hitEl.closest === 'function') {
                    const hitHeader = hitEl.closest('.' + HEADER_CLASS);
                    if (hitHeader && container.contains(hitHeader) && hitHeader.dataset.wiCategory) {
                        return { category: hitHeader.dataset.wiCategory, header: hitHeader };
                    }
                    const hitEntry = hitEl.closest('.world_entry');
                    if (hitEntry && container.contains(hitEntry) && hitEntry.dataset.wiCategory) {
                        const cat = hitEntry.dataset.wiCategory;
                        return { category: cat, header: findHeaderByCategory(container, cat) };
                    }
                }

                // 若落在条目缝隙处，按垂直位置兜底匹配最近分组头
                const containerRect = container.getBoundingClientRect();
                if (clientY < containerRect.top - 30 || clientY > containerRect.bottom + 30) {
                    return { category: null, header: null };
                }
                const headers = Array.from(container.querySelectorAll('.' + HEADER_CLASS));
                if (headers.length === 0) return { category: null, header: null };

                let chosen = headers[0];
                for (let i = 0; i < headers.length; i++) {
                    const rect = headers[i].getBoundingClientRect();
                    if (clientY >= rect.top) {
                        chosen = headers[i];
                    } else {
                        break;
                    }
                }
                return { category: chosen.dataset.wiCategory || null, header: chosen };
            };

            const updateAutoScroll = (clientY) => {
                if (!scrollParent) {
                    autoScrollSpeed = 0;
                    return;
                }
                const EDGE = 55;
                let topEdge = 0;
                let bottomEdge = targetWindow.innerHeight || 800;
                if (scrollParent !== targetDoc.documentElement && scrollParent !== targetDoc.body) {
                    const r = scrollParent.getBoundingClientRect();
                    topEdge = r.top;
                    bottomEdge = r.bottom;
                }
                if (clientY < topEdge + EDGE) {
                    autoScrollSpeed = -Math.max(4, Math.round((topEdge + EDGE - clientY) * 0.35));
                } else if (clientY > bottomEdge - EDGE) {
                    autoScrollSpeed = Math.max(4, Math.round((clientY - (bottomEdge - EDGE)) * 0.35));
                } else {
                    autoScrollSpeed = 0;
                }

                if (autoScrollSpeed !== 0 && !scrollRafId) {
                    const step = () => {
                        if (!dragActivated || autoScrollSpeed === 0) {
                            scrollRafId = null;
                            return;
                        }
                        scrollParent.scrollTop += autoScrollSpeed;
                        updateDropFeedback(currentX, currentY);
                        scrollRafId = targetWindow.requestAnimationFrame(step);
                    };
                    scrollRafId = targetWindow.requestAnimationFrame(step);
                }
            };

            const updateDropFeedback = (clientX, clientY) => {
                if (ghostEl) {
                    const offsetX = Math.min((targetWindow.innerWidth || 1000) - 200, Math.max(12, clientX + 14));
                    const offsetY = Math.max(12, clientY - 26);
                    ghostEl.style.transform = `translate3d(${offsetX}px, ${offsetY}px, 0)`;
                }
                const { category, header } = resolveDropCategoryAtPoint(clientX, clientY);
                activeTargetCat = category;
                setDropTargetHighlight(header);

                if (ghostTargetEl) {
                    if (!category) {
                        ghostTargetEl.textContent = '拖到目标分组标题栏或分组区域内松手';
                    } else if (dragEntries.length === 1 && (dragEntries[0].dataset.wiCategory || DEFAULT_GROUP_NAME) === category) {
                        ghostTargetEl.textContent = `当前分组：${category}`;
                    } else {
                        ghostTargetEl.textContent = `松手移入：${category}`;
                    }
                }
            };

            const cleanupSession = () => {
                if (longPressTimer) {
                    clearTimeout(longPressTimer);
                    longPressTimer = null;
                }
                if (scrollRafId) {
                    targetWindow.cancelAnimationFrame(scrollRafId);
                    scrollRafId = null;
                }
                autoScrollSpeed = 0;
                targetDoc.removeEventListener('mousemove', onMove);
                targetDoc.removeEventListener('touchmove', onMove);
                targetDoc.removeEventListener('mouseup', onEnd);
                targetDoc.removeEventListener('touchend', onEnd);
                targetDoc.removeEventListener('touchcancel', onEnd);
                targetWindow.removeEventListener('mouseup', onEnd);
                targetWindow.removeEventListener('blur', onEnd);
            };

            const activateDrag = () => {
                longPressTimer = null;
                dragActivated = true;
                const entryKey = getEntryKey(entry);
                if (isBatchMode && entryKey && selectedEntryKeys.has(entryKey) && selectedEntryKeys.size > 1) {
                    dragEntries = getEntryElements(container).filter(el => selectedEntryKeys.has(getEntryKey(el)));
                    if (dragEntries.length === 0) dragEntries = [entry];
                } else {
                    dragEntries = [entry];
                }

                dragEntries.forEach(el => el.classList.add('st-wi-entry-dragging-source'));
                if (targetDoc.body) targetDoc.body.style.userSelect = 'none';
                try {
                    if (isTouch && targetWindow.navigator && typeof targetWindow.navigator.vibrate === 'function') {
                        targetWindow.navigator.vibrate(15);
                    }
                } catch (err) {}

                ghostEl = targetDoc.createElement('div');
                ghostEl.className = ENTRY_DRAG_GHOST_CLASS;
                const titleSpan = targetDoc.createElement('div');
                titleSpan.className = 'ghost-title';
                const labelText = dragEntries.length > 1
                    ? `批量移动 ${dragEntries.length} 个条目`
                    : (getEntryTitle(entry) || '未命名条目');
                titleSpan.innerHTML = '<i class="fa-solid fa-folder-open"></i> <span></span>';
                titleSpan.querySelector('span').textContent = labelText;

                ghostTargetEl = targetDoc.createElement('div');
                ghostTargetEl.className = 'ghost-target';
                ghostEl.appendChild(titleSpan);
                ghostEl.appendChild(ghostTargetEl);
                targetDoc.body.appendChild(ghostEl);

                updateDropFeedback(currentX, currentY);
            };

            longPressTimer = setTimeout(activateDrag, LONG_PRESS_MS);

            let movedBeyondTap = false;

            const onMove = (moveEvt) => {
                const pt = moveEvt.type.includes('touch')
                    ? (moveEvt.touches && moveEvt.touches[0])
                    : moveEvt;
                if (!pt) return;

                currentX = pt.clientX;
                currentY = pt.clientY;
                const dist = Math.hypot(currentX - startX, currentY - startY);

                if (!dragActivated) {
                    if (dist > CANCEL_MOVE_TOLERANCE) {
                        movedBeyondTap = true;
                        cleanupSession();
                    }
                    return;
                }

                if (moveEvt.cancelable) moveEvt.preventDefault();
                updateAutoScroll(currentY);
                updateDropFeedback(currentX, currentY);
            };

            const onEnd = (endEvt) => {
                cleanupSession();
                if (!dragActivated) {
                    // 短按轻触（非滑动取消、非窗口失焦）：弹出分组快选菜单
                    const isNormalRelease = endEvt && (endEvt.type === 'mouseup' || endEvt.type === 'touchend');
                    if (isNormalRelease && !movedBeyondTap) {
                        openEntryMoveMenu(dragBtn, entry);
                    }
                    return;
                }

                if (targetDoc.body) targetDoc.body.style.userSelect = prevBodyUserSelect;
                dragEntries.forEach(el => el.classList.remove('st-wi-entry-dragging-source'));
                if (ghostEl && ghostEl.parentNode) ghostEl.remove();
                ghostEl = null;
                ghostTargetEl = null;
                clearDropTargetHighlight();

                if (activeTargetCat) {
                    moveEntriesToGroup(dragEntries, activeTargetCat);
                }
                activeTargetCat = null;
            };

            targetDoc.addEventListener('mousemove', onMove, { passive: false });
            targetDoc.addEventListener('touchmove', onMove, { passive: false });
            targetDoc.addEventListener('mouseup', onEnd);
            targetDoc.addEventListener('touchend', onEnd);
            targetDoc.addEventListener('touchcancel', onEnd);
            targetWindow.addEventListener('mouseup', onEnd);
            targetWindow.addEventListener('blur', onEnd);
        };

        targetDoc.addEventListener('mousedown', docEntryDragStartHandler, true);
        targetDoc.addEventListener('touchstart', docEntryDragStartHandler, { capture: true, passive: true });
        targetDoc.addEventListener('contextmenu', docEntryContextHandler, true);
    }

    // 8. 启动双层精准 DOM 监听器：容器已挂载时仅监听直接子节点，降低页面与拖拽时的 CPU 开销
    function ensureEntriesObserver(container) {
        if (!container) return;
        if (entriesObserver && observedEntriesContainer === container) return;

        if (entriesObserver) {
            entriesObserver.disconnect();
            entriesObserver = null;
        }
        observedEntriesContainer = container;

        entriesObserver = new MutationObserver((mutations) => {
            if (isUpdating || isNativeSorting) return;
            if (hasActiveNativeDragNode(container)) return;

            let hasUntaggedAdded = false;
            let hasEntryRemoved = false;
            let hasHeaderRemoved = false;

            for (let mIdx = 0; mIdx < mutations.length; mIdx++) {
                const m = mutations[mIdx];
                const added = m.addedNodes;
                const removed = m.removedNodes;

                for (let i = 0; i < added.length; i++) {
                    const node = added[i];
                    if (node.nodeType !== 1) continue;
                    if (
                        node.classList.contains(HEADER_CLASS)
                        || node.classList.contains(SEARCH_EMPTY_CLASS)
                        || node.classList.contains('ui-sortable-placeholder')
                        || node.classList.contains('ui-sortable-helper')
                        || node.id === TOOLBAR_ID
                        || node.id === BATCH_BAR_ID
                    ) continue;

                    if (node.classList.contains('world_entry') && !node.dataset.wiCategory) {
                        hasUntaggedAdded = true;
                        break;
                    }
                }

                for (let i = 0; i < removed.length; i++) {
                    const node = removed[i];
                    if (node.nodeType !== 1) continue;
                    if (
                        node.id === TOOLBAR_ID
                        || node.id === BATCH_BAR_ID
                        || node.classList.contains(SEARCH_EMPTY_CLASS)
                        || node.classList.contains('ui-sortable-placeholder')
                        || node.classList.contains('ui-sortable-helper')
                    ) continue;

                    if (node.classList.contains(HEADER_CLASS)) {
                        hasHeaderRemoved = true;
                    } else if (node.classList.contains('world_entry')) {
                        hasEntryRemoved = true;
                    }
                }

                if (hasUntaggedAdded) break;
            }

            if (!hasUntaggedAdded && !hasEntryRemoved && !hasHeaderRemoved) return;

            const curEntries = getEntryElements(container);

            // 有未打标新条目进入，或原生刷新清除了分组头但列表中已有条目：同帧微任务直接重绘
            if (hasUntaggedAdded || (hasHeaderRemoved && curEntries.length > 0)) {
                if (isBatchSwitchingEntries) {
                    if (curEntries.length > 0 && !container.querySelector('.' + HEADER_CLASS)) {
                        scheduleImmediateRender();
                    }
                    return;
                }
                scheduleImmediateRender();
                return;
            }

            // 列表被原生瞬间清空（新建条目、翻页或切换世界书的中间态）：保持短暂保护避免空窗期闪烁
            if ((hasEntryRemoved || hasHeaderRemoved) && curEntries.length === 0) {
                const curWb = getCurrentWorldBookName();
                if (curWb) {
                    fastRestoreUntil = Math.max(fastRestoreUntil, Date.now() + 900);
                    scheduleRender(450);
                } else {
                    scheduleImmediateRender();
                }
                return;
            }

            if (hasEntryRemoved) {
                scheduleImmediateRender();
            }
        });

        entriesObserver.observe(container, {
            childList: true,
            subtree: false
        });
    }

    function ensureWorldSelectObserver() {
        const select = targetDoc.getElementById('world_editor_select');
        if (!select) return;
        if (selectObserver && observedWorldSelect === select) return;

        if (selectObserver) {
            selectObserver.disconnect();
            selectObserver = null;
        }
        observedWorldSelect = select;

        selectObserver = new MutationObserver(() => {
            if (isUpdating || isNativeSorting) return;
            const curWb = getCurrentWorldBookName();
            if (curWb && curWb !== loadedWorldBookName) {
                scheduleImmediateRender();
            }
        });
        selectObserver.observe(select, {
            childList: true,
            subtree: true,
            characterData: true
        });
    }

    function startObserver() {
        if (listObserver) listObserver.disconnect();

        const existingContainer = getEntriesContainer();
        if (existingContainer) {
            ensureEntriesObserver(existingContainer);
        }
        ensureWorldSelectObserver();

        // 外层守护监听：当世界书列表容器已挂载并存活时直接短路返回，零遍历开销
        listObserver = new MutationObserver(() => {
            if (isUpdating || isNativeSorting) return;
            if (observedEntriesContainer && observedEntriesContainer.isConnected) return;

            const container = getEntriesContainer();
            if (container) {
                ensureEntriesObserver(container);
                scheduleImmediateRender();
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
        // 先去除酒馆注释宏与 trim 宏，再把其余任意宏占位符转为通配段
        const normalized = rawText
            .replace(/\r\n/g, '\n')
            .replace(/\{\{\/\/[\s\S]*?\}\}/g, '')
            .replace(/\{\{trim\}\}/gi, '')
            .trim();
        const macroPattern = /\{\{[\s\S]*?\}\}/g;
        if (!macroPattern.test(normalized)) return null;

        const parts = normalized.split(macroPattern);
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

    function getConfigForWorldBookSync(wbName) {
        if (!wbName) return null;
        // 若正是当前编辑器打开的世界书，直接返回实时内存状态
        if (wbName === loadedWorldBookName) {
            const liveCfg = {
                disabledGroups: { ...disabledGroups },
                customGroupMap: { ...customGroupMap }
            };
            wbConfigCache.set(wbName, liveCfg);
            return liveCfg;
        }
        // 其次命中缓存（仅当缓存中确实包含分组/关闭状态，或已明确加载过）
        const cached = wbConfigCache.get(wbName);
        if (cached && cached._loaded) {
            return cached;
        }
        // 缓存未命中时同步直读三层零污染存储，杜绝未预加载/刷新页面后漏拦截
        const zeroCfg = readZeroPollutionConfig(wbName);
        const resolved = {
            _loaded: true,
            disabledGroups: (zeroCfg && zeroCfg.disabledGroups) ? { ...zeroCfg.disabledGroups } : {},
            customGroupMap: (zeroCfg && zeroCfg.customGroupMap) ? { ...zeroCfg.customGroupMap } : {}
        };
        wbConfigCache.set(wbName, resolved);
        return resolved;
    }

    function isActivatedEntryBlocked(entry) {
        if (!entry || typeof entry !== 'object') return false;
        const comment = ((entry.comment || entry.name || '') + '').trim();
        if (comment === CONFIG_ENTRY_NAME) return true;

        const worldName = (entry.world || '').trim();
        if (worldName) {
            const cfg = getConfigForWorldBookSync(worldName);
            if (!cfg || !cfg.disabledGroups) return false;
            const cat = resolveEntryCategoryInConfig(entry, cfg);
            return !!cfg.disabledGroups[cat];
        }

        // 若旧版事件未携带 entry.world，检查当前编辑器世界书及所有活跃绑定世界书
        const fallbackNames = getActiveWorldBookNames();
        for (const name of fallbackNames) {
            const cfg = getConfigForWorldBookSync(name);
            if (!cfg || !cfg.disabledGroups) continue;
            const cat = resolveEntryCategoryInConfig(entry, cfg);
            if (cfg.disabledGroups[cat]) return true;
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

            // 第二轮：若因提示词预设合并改变了 role，对其他角色消息做全消息回退
            if (!hit && desc.maxLen >= 2) {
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

    function resolveSTEventType(key, fallback) {
        const ctx = getSTContext();
        const stTypes = ctx?.eventTypes || ctx?.event_types || targetWindow?.event_types;
        if (stTypes && stTypes[key]) return stTypes[key];
        if (typeof tavern_events !== 'undefined' && tavern_events[key]) return tavern_events[key];
        return fallback;
    }

    function registerEvent(eventType, handler, preferFirst = false) {
        if (!eventType || typeof handler !== 'function') return;
        // 优先直接挂载到酒馆主窗口原生 eventSource，确保能同步原地修改事件对象（避免 iframe 桥接拷贝或时序滞后）
        const ctx = getSTContext();
        const es = ctx?.eventSource || targetWindow?.eventSource;
        if (es && typeof es.on === 'function') {
            if (preferFirst && typeof es.makeFirst === 'function') {
                es.makeFirst(eventType, handler);
            } else {
                es.on(eventType, handler);
            }
            registeredEventHandlers.push({ source: 'st', eventType, handler });
            return;
        }
        if (typeof eventOn === 'function') {
            eventOn(eventType, handler);
            registeredEventHandlers.push({ source: 'helper', eventType, handler });
        }
    }

    function filterEntriesArrayInPlace(arr) {
        if (!Array.isArray(arr) || arr.length === 0) return 0;
        let removed = 0;
        for (let i = arr.length - 1; i >= 0; i--) {
            if (isActivatedEntryBlocked(arr[i])) {
                arr.splice(i, 1);
                removed++;
            }
        }
        return removed;
    }

    // 注册生成与世界书拦截事件
    const EVT_GEN_STARTED = resolveSTEventType('GENERATION_STARTED', 'generation_started');
    const EVT_WI_ENTRIES_LOADED = resolveSTEventType('WORLDINFO_ENTRIES_LOADED', 'worldinfo_entries_loaded');
    const EVT_WI_ACTIVATED = resolveSTEventType('WORLD_INFO_ACTIVATED', 'world_info_activated');
    const EVT_CHAT_PROMPT_READY = resolveSTEventType('CHAT_COMPLETION_PROMPT_READY', 'chat_completion_prompt_ready');
    const EVT_TEXT_PROMPT_READY = resolveSTEventType('GENERATE_AFTER_COMBINE_PROMPTS', 'generate_after_combine_prompts');
    const EVT_WI_UPDATED = resolveSTEventType('WORLDINFO_UPDATED', 'worldinfo_updated');
    const EVT_CHAT_CHANGED = resolveSTEventType('CHAT_CHANGED', 'chat_id_changed');

    registerEvent(EVT_GEN_STARTED, () => {
        activeBlockedEntries = [];
        syncCurrentWorldBookToCache();
    });

    // 主拦截通道：在酒馆扫描、触发递归与拼装提示词之前，直接从本次加载的候选世界书条目池中剔除已关闭分组的条目
    // 既不修改世界书原文件与条目自身开关，也不占用 Token 预算，且不受宏替换/正则脚本影响
    registerEvent(EVT_WI_ENTRIES_LOADED, (data) => {
        syncCurrentWorldBookToCache();
        if (!data) return;
        if (Array.isArray(data)) {
            filterEntriesArrayInPlace(data);
            return;
        }
        if (typeof data === 'object') {
            Object.keys(data).forEach(key => {
                if (Array.isArray(data[key])) {
                    filterEntriesArrayInPlace(data[key]);
                }
            });
        }
    }, true);

    // 兜底拦截通道（兼容无 WORLDINFO_ENTRIES_LOADED 的旧版酒馆或后续动态注入的条目）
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
        const container = getEntriesContainer();
        if (!container) return;
        const entries = getEntryElements(container);
        const hasUntagged = entries.some(el => !el.dataset.wiCategory);
        const hasHeaders = !!container.querySelector('.' + HEADER_CLASS);
        // 若 DOM 未发生结构重建，仅轻量刷新标题缓存与启用数徽章，减少保存时的卡顿
        if (entries.length > 0 && !hasUntagged && hasHeaders) {
            entries.forEach(el => {
                el.dataset.wiTitle = getEntryTitle(el).toLowerCase();
                el.dataset.wiKeys = getEntryKeys(el);
            });
            scheduleBadgeRefresh();
            return;
        }
        scheduleImmediateRender();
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
        if (target.closest('.' + ENTRY_DRAG_BTN_CLASS)) {
            e.stopPropagation();
            e.preventDefault();
            return;
        }
        if (!target.closest('#' + POPOVER_ID) && !target.closest('[data-action="toolbar-more"]') && !target.closest('.group-more-btn')) {
            closeActivePopover();
        }
        // 提前捕获世界书重命名按钮点击，快照当前分组配置以便改名后瞬间无损迁移
        const isRenameWbBtn = !!target.closest(
            '#world_popup_name_button, .world_popup_name_button, #world_info_rename, #world_popup [data-i18n="Rename"], #WorldInfo [data-i18n="Rename"]'
        );
        if (isRenameWbBtn && loadedWorldBookName) {
            const snapCfg = buildCurrentConfigPayload();
            if (hasMeaningfulConfig(snapCfg)) {
                pendingRenameSnapshot = {
                    oldWbName: loadedWorldBookName,
                    config: snapCfg,
                    fingerprint: currentEntryFingerprint || buildFingerprintFromDom(getEntriesContainer()),
                    createdAt: Date.now()
                };
            }
        }

        // 提前捕获新建、删除、复制、翻页等会触发原生列表重绘的按钮，锁定容器高度防塌陷与闪屏
        const isNewEntryBtn = !!target.closest('#world_popup_new, .world_popup_new, [data-i18n="New Entry"]');
        const isListMutateBtn = isNewEntryBtn || !!target.closest(
            '.delete_entry_button, .duplicate_entry_button, .paginationjs-page, .paginationjs-prev, .paginationjs-next'
        );
        if (isListMutateBtn) {
            const container = getEntriesContainer();
            if (container) {
                if (isNewEntryBtn) {
                    if (!isProgrammaticNewEntryClick) {
                        pendingNewEntryTargetGroup = null;
                        pendingNewEntryKnownKeys = null;
                        pendingNewEntryUntil = Date.now() + 2500;
                    }
                    lockContainerHeight(container, 1400, false);
                } else {
                    lockContainerHeight(container, 1200, true);
                }
                startSwitchReloadGuard(1500);
            }
        }
        if (
            target.closest('.world_entry')
            && target.closest('[name="entryKillSwitch"], .killSwitch, input[name="disable"], .fa-toggle-on, .fa-toggle-off')
        ) {
            scheduleBadgeRefresh();
        }
    };

    docChangeHandler = (e) => {
        const target = e.target;
        if (!target) return;
        if (target.id === 'world_editor_select') {
            releaseContainerHeight();
            savedScrollState = null;
            if (getCurrentWorldBookName()) {
                startSwitchReloadGuard(1800);
            } else {
                clearSwitchReloadGuard();
            }
            return;
        }
        if (target.id === 'world_info_sort_order' || target.id === 'world_info_pagination') {
            const container = getEntriesContainer();
            if (container) {
                lockContainerHeight(container, 1200, false);
                startSwitchReloadGuard(1500);
            }
            if (target.id === 'world_info_sort_order') {
                setTimeout(() => patchNativeSortable(getEntriesContainer()), 120);
                setTimeout(() => patchNativeSortable(getEntriesContainer()), 400);
            }
            return;
        }
        if (isBatchSwitchingEntries) return;
        if (typeof target.closest !== 'function') return;
        if (
            target.closest('.world_entry')
            && (target.matches?.('input[name="disable"], [name="entryKillSwitch"]'))
        ) {
            scheduleBadgeRefresh();
        }
    };

    docKeydownHandler = (e) => {
        if (e.key === 'Escape') {
            closeActivePopover();
        }
    };

    targetDoc.addEventListener('click', docClickHandler, true);
    targetDoc.addEventListener('change', docChangeHandler, true);
    targetDoc.addEventListener('keydown', docKeydownHandler, true);

    // 初始化执行
    initEntryCrossGroupDrag();
    startObserver();
    scheduleRender(100);
    setTimeout(() => preloadActiveWorldBookConfigs(false), 400);

    // 9. 移除可能残留的旧版脚本按钮
    if (typeof updateScriptButtonsWith === 'function') {
        updateScriptButtonsWith(buttons => buttons.filter(btn => btn.name !== '刷新世界书折叠'));
    }

    // 9.4 跨世界书复制/移动引擎与确认弹窗（支持批量勾选条目/分组及单组快捷转移）
    function getModalDrawerHost() {
        const container = getEntriesContainer();
        const host = (container && typeof container.closest === 'function' && container.closest('#WorldInfo, #world_popup, .drawer-content'))
            || targetDoc.getElementById('WorldInfo')
            || targetDoc.getElementById('world_popup')
            || targetDoc.body;
        return host || targetDoc.body;
    }

    function shieldModalFromDrawerClose(overlay) {
        if (!overlay) return;
        ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(evtName => {
            overlay.addEventListener(evtName, (e) => e.stopPropagation());
        });
    }

    function detachModalSafely(id, immediate = false) {
        const old = targetDoc.getElementById(id);
        if (!old) return;
        if (immediate) {
            old.remove();
            return;
        }
        // 延迟到当前点击事件派发结束后再脱离 DOM，防止酒馆外层抽屉监听器误判为“点击外部”关闭世界书面板
        old.removeAttribute('id');
        old.style.display = 'none';
        old.style.pointerEvents = 'none';
        setTimeout(() => {
            if (old.parentNode) old.remove();
        }, 0);
    }

    function closeCrossWorldBookTransferModal(immediate = false) {
        detachModalSafely(TRANSFER_MODAL_ID, immediate);
    }

    async function readWorldBookEntriesForTransfer(wbName) {
        if (!wbName) return null;
        try {
            if (typeof getWorldbook === 'function') {
                const list = await getWorldbook(wbName);
                if (Array.isArray(list)) return list;
            }
        } catch (e) {
            console.warn('[世界书折叠器] getWorldbook 读取失败，尝试原生通道：', wbName, e);
        }
        try {
            const ctx = getSTContext();
            const loader = (ctx && typeof ctx.loadWorldInfo === 'function')
                ? ctx.loadWorldInfo
                : (typeof targetWindow.loadWorldInfo === 'function' ? targetWindow.loadWorldInfo : null);
            if (loader) {
                const wbData = await loader(wbName);
                if (wbData && wbData.entries && typeof wbData.entries === 'object') {
                    return Array.isArray(wbData.entries) ? wbData.entries : Object.values(wbData.entries);
                }
            }
        } catch (e) {
            console.warn('[世界书折叠器] loadWorldInfo 读取失败：', wbName, e);
        }
        return null;
    }

    async function appendEntriesToWorldBook(wbName, newEntries) {
        if (!wbName || !Array.isArray(newEntries) || newEntries.length === 0) return true;

        // 通道 1：updateWorldbookWith
        try {
            if (typeof updateWorldbookWith === 'function') {
                suppressRefreshUntil = Date.now() + 2500;
                await updateWorldbookWith(wbName, (entries) => {
                    const list = Array.isArray(entries) ? entries : [];
                    return [...list, ...newEntries];
                });
                suppressRefreshUntil = Date.now() + 600;
                return true;
            }
        } catch (e) {
            console.warn('[世界书折叠器] updateWorldbookWith 跨书写入失败，尝试备选通道：', e);
        }

        // 通道 2：getWorldbook + replaceWorldbook
        try {
            if (typeof getWorldbook === 'function' && typeof replaceWorldbook === 'function') {
                suppressRefreshUntil = Date.now() + 2500;
                const existing = await getWorldbook(wbName);
                const list = Array.isArray(existing) ? existing : [];
                await replaceWorldbook(wbName, [...list, ...newEntries]);
                suppressRefreshUntil = Date.now() + 600;
                return true;
            }
        } catch (e) {
            console.warn('[世界书折叠器] replaceWorldbook 跨书写入失败，尝试备选通道：', e);
        }

        // 通道 3：SillyTavern 原生 loadWorldInfo + saveWorldInfo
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
                    if (Array.isArray(wbData.entries)) {
                        wbData.entries.push(...newEntries);
                    } else {
                        newEntries.forEach(entry => {
                            const key = String(entry.uid);
                            wbData.entries[key] = entry;
                        });
                    }
                    await saver(wbName, wbData, true);
                    suppressRefreshUntil = Date.now() + 600;
                    return true;
                }
            }
        } catch (e) {
            console.warn('[世界书折叠器] 原生 saveWorldInfo 跨书写入失败：', e);
        }

        return false;
    }

    async function removeEntriesFromWorldBook(wbName, uidSet) {
        if (!wbName || !uidSet || uidSet.size === 0) return true;

        // 通道 1：updateWorldbookWith
        try {
            if (typeof updateWorldbookWith === 'function') {
                suppressRefreshUntil = Date.now() + 2500;
                await updateWorldbookWith(wbName, (entries) => {
                    if (!Array.isArray(entries)) return entries;
                    return entries.filter(e => !(e && e.uid !== null && e.uid !== undefined && uidSet.has(String(e.uid))));
                });
                suppressRefreshUntil = Date.now() + 600;
                return true;
            }
        } catch (e) {
            console.warn('[世界书折叠器] updateWorldbookWith 跨书移除失败，尝试备选通道：', e);
        }

        // 通道 2：getWorldbook + replaceWorldbook
        try {
            if (typeof getWorldbook === 'function' && typeof replaceWorldbook === 'function') {
                suppressRefreshUntil = Date.now() + 2500;
                const existing = await getWorldbook(wbName);
                if (Array.isArray(existing)) {
                    const filtered = existing.filter(e => !(e && e.uid !== null && e.uid !== undefined && uidSet.has(String(e.uid))));
                    await replaceWorldbook(wbName, filtered);
                    suppressRefreshUntil = Date.now() + 600;
                    return true;
                }
            }
        } catch (e) {
            console.warn('[世界书折叠器] replaceWorldbook 跨书移除失败，尝试备选通道：', e);
        }

        // 通道 3：SillyTavern 原生 loadWorldInfo + saveWorldInfo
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
                    if (Array.isArray(wbData.entries)) {
                        wbData.entries = wbData.entries.filter(e => !(e && e.uid !== null && e.uid !== undefined && uidSet.has(String(e.uid))));
                    } else {
                        Object.keys(wbData.entries).forEach(k => {
                            const entry = wbData.entries[k];
                            if (entry && entry.uid !== null && entry.uid !== undefined && uidSet.has(String(entry.uid))) {
                                delete wbData.entries[k];
                            }
                        });
                    }
                    await saver(wbName, wbData, true);
                    suppressRefreshUntil = Date.now() + 600;
                    return true;
                }
            }
        } catch (e) {
            console.warn('[世界书折叠器] 原生 saveWorldInfo 跨书移除失败：', e);
        }

        return false;
    }

    async function executeCrossWorldBookTransfer({
        sourceWb,
        targetWb,
        action,           // 'copy' | 'move'
        mode,             // 'batch' | 'group'
        sourceCategory,   // when mode === 'group'
        entryKeys,        // Set when mode === 'batch'
        emptyGroups,      // Set when mode === 'batch'
        groupStrategy,    // 'keep' | 'default' | 'specific'
        targetGroupName,  // when groupStrategy === 'specific'
        carryShieldState  // boolean
    }) {
        if (!sourceWb || !targetWb || sourceWb === targetWb) {
            return { ok: false, error: '来源与目标世界书无效或相同。' };
        }

        const sourceEntries = await readWorldBookEntriesForTransfer(sourceWb);
        if (!Array.isArray(sourceEntries)) {
            return { ok: false, error: '无法读取当前世界书条目（请确认酒馆助手已启用）。' };
        }
        const targetEntries = await readWorldBookEntriesForTransfer(targetWb);
        if (!Array.isArray(targetEntries)) {
            return { ok: false, error: `无法读取目标世界书“${targetWb}”。` };
        }

        const cfgSnapshot = { customGroupMap: { ...customGroupMap } };
        const matchedEntries = [];
        const involvedSourceGroups = new Set();

        for (const rawEntry of sourceEntries) {
            if (!rawEntry || typeof rawEntry !== 'object') continue;
            const title = String(rawEntry.name || rawEntry.comment || '').trim();
            if (title === CONFIG_ENTRY_NAME) continue;
            const uidStr = (rawEntry.uid !== null && rawEntry.uid !== undefined && rawEntry.uid !== '')
                ? String(rawEntry.uid)
                : '';
            const cat = resolveEntryCategoryInConfig(rawEntry, cfgSnapshot);

            let isSelected = false;
            if (mode === 'group') {
                isSelected = (cat === sourceCategory);
            } else if (entryKeys instanceof Set) {
                if (uidStr && entryKeys.has('uid:' + uidStr)) isSelected = true;
                else if (title && entryKeys.has('title:' + title)) isSelected = true;
            }

            if (isSelected) {
                matchedEntries.push({ rawEntry, uidStr, title, sourceCat: cat });
                if (!isDefaultCategory(cat)) involvedSourceGroups.add(cat);
            }
        }

        if (mode === 'group' && sourceCategory && !isDefaultCategory(sourceCategory)) {
            involvedSourceGroups.add(sourceCategory);
        }
        if (mode === 'batch' && emptyGroups instanceof Set) {
            emptyGroups.forEach(g => {
                if (g && !isDefaultCategory(g)) involvedSourceGroups.add(g);
            });
        }

        if (matchedEntries.length === 0 && involvedSourceGroups.size === 0) {
            return { ok: false, error: '未匹配到可转移的条目或分组。' };
        }

        // 计算目标世界书可用新 UID（严格递增防冲突）
        let maxUid = -1;
        targetEntries.forEach(e => {
            if (e && e.uid !== null && e.uid !== undefined && e.uid !== '') {
                const n = Number(e.uid);
                if (Number.isFinite(n) && n > maxUid) maxUid = n;
            }
        });

        const clonedEntries = [];
        const transferMeta = [];
        for (const item of matchedEntries) {
            const cloned = JSON.parse(JSON.stringify(item.rawEntry));
            maxUid += 1;
            cloned.uid = maxUid;
            clonedEntries.push(cloned);
            transferMeta.push({
                oldUid: item.uidStr,
                newUid: String(maxUid),
                title: item.title,
                sourceCat: item.sourceCat
            });
        }

        // 第一步：先安全写入目标世界书（若失败绝不删原世界书）
        if (clonedEntries.length > 0) {
            const appended = await appendEntriesToWorldBook(targetWb, clonedEntries);
            if (!appended) {
                return { ok: false, error: `写入目标世界书“${targetWb}”失败，原世界书未被修改。` };
            }
        }

        // 第二步：增量合并更新目标世界书的分组配置（保留原分组归属与屏蔽态）
        const existingTargetCfg = readZeroPollutionConfig(targetWb) || {};
        const nextTargetCollapsed = { ...(existingTargetCfg.collapsed || {}) };
        const nextTargetDisabled = { ...(existingTargetCfg.disabledGroups || {}) };
        const nextTargetSnapshots = { ...(existingTargetCfg.groupDisabledSnapshots || {}) };
        const nextTargetOrder = Array.isArray(existingTargetCfg.groupOrder) ? [...existingTargetCfg.groupOrder] : [];
        const nextTargetCustomGroups = Array.isArray(existingTargetCfg.customGroups) ? [...existingTargetCfg.customGroups] : [];
        const nextTargetMap = { ...(existingTargetCfg.customGroupMap || {}) };
        const nextTargetDescriptions = { ...(existingTargetCfg.groupDescriptions || {}) };

        const ensureTargetGroup = (gName) => {
            if (!gName || isDefaultCategory(gName)) return;
            if (!nextTargetCustomGroups.includes(gName)) nextTargetCustomGroups.push(gName);
            if (!nextTargetOrder.includes(gName)) nextTargetOrder.push(gName);
        };

        let targetCfgTouched = false;
        if (groupStrategy === 'keep') {
            involvedSourceGroups.forEach(gName => {
                ensureTargetGroup(gName);
                targetCfgTouched = true;
                if (carryShieldState && disabledGroups[gName]) {
                    nextTargetDisabled[gName] = true;
                }
                const srcDesc = String(groupDescriptions[gName] || '').trim();
                if (srcDesc && !String(nextTargetDescriptions[gName] || '').trim()) {
                    nextTargetDescriptions[gName] = srcDesc;
                }
            });
            transferMeta.forEach(meta => {
                if (!isDefaultCategory(meta.sourceCat)) {
                    ensureTargetGroup(meta.sourceCat);
                    nextTargetMap['uid:' + meta.newUid] = meta.sourceCat;
                    targetCfgTouched = true;
                }
            });
        } else if (groupStrategy === 'specific' && targetGroupName && !isDefaultCategory(targetGroupName)) {
            ensureTargetGroup(targetGroupName);
            transferMeta.forEach(meta => {
                nextTargetMap['uid:' + meta.newUid] = targetGroupName;
                targetCfgTouched = true;
            });
        }

        if (targetCfgTouched) {
            const nextTargetPayload = {
                ...existingTargetCfg,
                magic: '__wi_folder_config__',
                version: existingTargetCfg.version || 4,
                updatedAt: Date.now(),
                collapsed: nextTargetCollapsed,
                disabledGroups: nextTargetDisabled,
                groupDisabledSnapshots: nextTargetSnapshots,
                groupOrder: nextTargetOrder,
                customGroups: nextTargetCustomGroups,
                customGroupMap: nextTargetMap,
                groupDescriptions: nextTargetDescriptions
            };
            wbConfigCache.set(targetWb, {
                _loaded: true,
                disabledGroups: { ...nextTargetDisabled },
                customGroupMap: { ...nextTargetMap }
            });
            writeToExtensionSettings(targetWb, nextTargetPayload);
            writeToLocalStorage(targetWb, nextTargetPayload);
            try {
                await writeToCharacterExtensions(targetWb, nextTargetPayload, false);
            } catch (e) {}
        }

        // 第三步：若是「移动」模式，目标书确认写入后再从原书删除并自动清理移空的分组
        let removedEmptyGroupsCount = 0;
        if (action === 'move') {
            const movedUidSet = new Set(transferMeta.map(m => m.oldUid).filter(Boolean));
            if (movedUidSet.size > 0) {
                const removed = await removeEntriesFromWorldBook(sourceWb, movedUidSet);
                if (!removed) {
                    return {
                        ok: false,
                        error: `条目已复制到“${targetWb}”，但从当前世界书移除原条目失败，请手动检查。`
                    };
                }
            }

            // 清理原书已移走条目的 customGroupMap 映射
            const remainingTitles = new Set();
            const remainingCountsByCat = new Map();
            sourceEntries.forEach(rawEntry => {
                if (!rawEntry || typeof rawEntry !== 'object') return;
                const uidStr = (rawEntry.uid !== null && rawEntry.uid !== undefined && rawEntry.uid !== '')
                    ? String(rawEntry.uid)
                    : '';
                if (uidStr && movedUidSet.has(uidStr)) return;
                const title = String(rawEntry.name || rawEntry.comment || '').trim();
                if (title === CONFIG_ENTRY_NAME) return;
                if (title) remainingTitles.add(title);
                const cat = resolveEntryCategoryInConfig(rawEntry, cfgSnapshot);
                remainingCountsByCat.set(cat, (remainingCountsByCat.get(cat) || 0) + 1);
            });

            transferMeta.forEach(meta => {
                if (meta.oldUid) delete customGroupMap['uid:' + meta.oldUid];
                if (meta.title && !remainingTitles.has(meta.title)) {
                    delete customGroupMap['title:' + meta.title];
                    delete customGroupMap[meta.title];
                }
            });

            // 整组移动后自动移除原世界书中已被移空的分组
            involvedSourceGroups.forEach(gName => {
                if (isDefaultCategory(gName)) return;
                if ((remainingCountsByCat.get(gName) || 0) === 0) {
                    customGroups = customGroups.filter(g => g !== gName);
                    groupOrder = groupOrder.filter(g => g !== gName);
                    delete collapsedState[gName];
                    delete disabledGroups[gName];
                    delete groupDisabledSnapshots[gName];
                    delete groupDescriptions[gName];
                    removedEmptyGroupsCount += 1;
                }
            });

            selectedEntryKeys.clear();
            selectedEmptyGroups.clear();
            rangeAnchorKey = null;

            syncCurrentWorldBookToCache();
            await saveConfigToWorldBook(true);
            scheduleRender(120);
        }

        return {
            ok: true,
            action,
            entryCount: clonedEntries.length,
            groupCount: involvedSourceGroups.size,
            removedEmptyGroupsCount,
            targetWb
        };
    }

    function openCrossWorldBookTransferModal({ mode, sourceCategory = '', entryKeys = null, emptyGroups = null }) {
        closeCrossWorldBookTransferModal();
        const sourceWb = getCurrentWorldBookName();
        if (!sourceWb) {
            if (typeof triggerSlash === 'function') {
                triggerSlash('/echo severity=warning 未检测到当前打开的世界书。');
            }
            return;
        }

        const otherBooks = Array.from(getAllWorldBookNamesInSelect())
            .filter(name => name && name !== sourceWb)
            .sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));

        const container = getEntriesContainer();
        const domEntries = container ? getEntryElements(container) : [];
        let previewEntryCount = 0;
        const previewGroups = new Set();
        if (mode === 'group') {
            domEntries.forEach(el => {
                if ((el.dataset.wiCategory || DEFAULT_GROUP_NAME) === sourceCategory) {
                    previewEntryCount += 1;
                }
            });
            if (!isDefaultCategory(sourceCategory)) previewGroups.add(sourceCategory);
        } else {
            previewEntryCount = entryKeys ? entryKeys.size : 0;
            domEntries.forEach(el => {
                const k = getEntryKey(el);
                if (k && entryKeys && entryKeys.has(k)) {
                    const c = el.dataset.wiCategory || DEFAULT_GROUP_NAME;
                    if (!isDefaultCategory(c)) previewGroups.add(c);
                }
            });
            if (emptyGroups) emptyGroups.forEach(g => !isDefaultCategory(g) && previewGroups.add(g));
        }

        const overlay = targetDoc.createElement('div');
        overlay.id = TRANSFER_MODAL_ID;
        overlay.innerHTML = `
            <div class="wi-tm-dialog" role="dialog" aria-modal="true">
                <div class="wi-tm-header">
                    <div class="wi-tm-title">
                        <i class="fa-solid fa-file-export"></i>
                        <span>跨世界书复制 / 移动</span>
                    </div>
                    <div role="button" tabindex="0" class="wi-tm-close" data-tm-close title="关闭">
                        <i class="fa-solid fa-xmark"></i>
                    </div>
                </div>
                <div class="wi-tm-body">
                    <div class="wi-tm-summary"></div>
                    <div class="wi-tm-field">
                        <div class="wi-tm-label">操作方式</div>
                        <div class="wi-tm-seg">
                            <div role="button" tabindex="0" class="wi-tm-seg-btn active" data-tm-action="copy">
                                <i class="fa-regular fa-copy"></i> 复制
                            </div>
                            <div role="button" tabindex="0" class="wi-tm-seg-btn is-move" data-tm-action="move">
                                <i class="fa-solid fa-right-left"></i> 移动
                            </div>
                        </div>
                    </div>
                    <div class="wi-tm-field">
                        <div class="wi-tm-label">目标世界书</div>
                        <input type="text" class="wi-tm-input" data-tm-filter placeholder="输入关键词筛选世界书..." />
                        <select class="wi-tm-select" data-tm-target-wb></select>
                    </div>
                    <div class="wi-tm-field">
                        <div class="wi-tm-label">目标分组归属</div>
                        <select class="wi-tm-select" data-tm-group-strategy>
                            <option value="keep">保留原分组归属（推荐）</option>
                            <option value="default">归入目标书「未分组」</option>
                            <option value="specific">归入目标书指定分组</option>
                        </select>
                        <select class="wi-tm-select" data-tm-target-group style="display:none;"></select>
                    </div>
                    <label class="wi-tm-check" data-tm-shield-wrap>
                        <input type="checkbox" data-tm-carry-shield checked />
                        <span>同步带过分组屏蔽状态（已屏蔽的分组在目标书保持屏蔽）</span>
                    </label>
                    <div class="wi-tm-warn" data-tm-move-warn style="display:none;">
                        移动模式将在目标世界书确认写入后，删除当前世界书的对应条目并自动移除移空的分组；不支持一键撤销。
                    </div>
                </div>
                <div class="wi-tm-footer">
                    <div role="button" tabindex="0" class="wi-tm-btn" data-tm-close>取消</div>
                    <div role="button" tabindex="0" class="wi-tm-btn primary" data-tm-confirm>
                        <i class="fa-solid fa-check"></i> <span>确认复制</span>
                    </div>
                </div>
            </div>
        `;

        const summaryEl = overlay.querySelector('.wi-tm-summary');
        const filterInput = overlay.querySelector('[data-tm-filter]');
        const targetWbSelect = overlay.querySelector('[data-tm-target-wb]');
        const strategySelect = overlay.querySelector('[data-tm-group-strategy]');
        const targetGroupSelect = overlay.querySelector('[data-tm-target-group]');
        const shieldWrap = overlay.querySelector('[data-tm-shield-wrap]');
        const carryShieldCb = overlay.querySelector('[data-tm-carry-shield]');
        const moveWarnEl = overlay.querySelector('[data-tm-move-warn]');
        const confirmBtn = overlay.querySelector('[data-tm-confirm]');
        const confirmBtnText = confirmBtn.querySelector('span');
        const segBtns = Array.from(overlay.querySelectorAll('[data-tm-action]'));

        const summaryDesc = mode === 'group'
            ? `来源：${sourceWb}
对象：分组「${sourceCategory}」（当前页可见 ${previewEntryCount} 条，执行时自动包含多分页全部条目）`
            : `来源：${sourceWb}
对象：已选 ${previewEntryCount} 个条目` + (previewGroups.size > 0 ? `（涉及 ${previewGroups.size} 个自定义分组）` : '');
        summaryEl.style.whiteSpace = 'pre-line';
        summaryEl.textContent = summaryDesc;

        let currentAction = 'copy';

        const populateTargetGroupOptions = () => {
            const wb = targetWbSelect.value;
            targetGroupSelect.innerHTML = '';
            if (!wb) return;
            const cfg = readZeroPollutionConfig(wb);
            const groups = collectGroupNamesFromCfgObj(cfg);
            if (groups.length === 0) {
                const opt = targetDoc.createElement('option');
                opt.value = '';
                opt.textContent = '（目标世界书暂无自定义分组，将归入未分组）';
                targetGroupSelect.appendChild(opt);
            } else {
                groups.forEach(g => {
                    const opt = targetDoc.createElement('option');
                    opt.value = g;
                    opt.textContent = g;
                    targetGroupSelect.appendChild(opt);
                });
            }
        };

        const populateBookOptions = (keyword = '') => {
            const kw = String(keyword || '').trim().toLowerCase();
            const prev = targetWbSelect.value;
            const filtered = kw ? otherBooks.filter(n => n.toLowerCase().includes(kw)) : otherBooks;
            targetWbSelect.innerHTML = '';
            if (filtered.length === 0) {
                const opt = targetDoc.createElement('option');
                opt.value = '';
                opt.textContent = otherBooks.length === 0 ? '（暂无其他可用世界书）' : '（无匹配的世界书）';
                targetWbSelect.appendChild(opt);
                confirmBtn.classList.add('is-disabled');
            } else {
                filtered.forEach(name => {
                    const opt = targetDoc.createElement('option');
                    opt.value = name;
                    opt.textContent = name;
                    targetWbSelect.appendChild(opt);
                });
                if (prev && filtered.includes(prev)) targetWbSelect.value = prev;
                confirmBtn.classList.remove('is-disabled');
            }
            populateTargetGroupOptions();
        };

        const syncModalUI = () => {
            segBtns.forEach(btn => btn.classList.toggle('active', btn.dataset.tmAction === currentAction));
            const isMove = currentAction === 'move';
            moveWarnEl.style.display = isMove ? 'block' : 'none';
            confirmBtn.classList.toggle('danger', isMove);
            confirmBtn.classList.toggle('primary', !isMove);
            confirmBtnText.textContent = isMove ? '确认移动' : '确认复制';

            const strat = strategySelect.value;
            targetGroupSelect.style.display = strat === 'specific' ? 'block' : 'none';
            shieldWrap.style.display = strat === 'keep' ? 'flex' : 'none';
        };

        segBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                currentAction = btn.dataset.tmAction === 'move' ? 'move' : 'copy';
                syncModalUI();
            });
        });
        filterInput.addEventListener('input', () => populateBookOptions(filterInput.value));
        targetWbSelect.addEventListener('change', populateTargetGroupOptions);
        strategySelect.addEventListener('change', syncModalUI);

        overlay.addEventListener('click', (e) => {
            if (e.target === overlay || e.target.closest('[data-tm-close]')) {
                if (!isTransferringEntries) closeCrossWorldBookTransferModal();
            }
        });

        confirmBtn.addEventListener('click', async () => {
            if (isTransferringEntries || confirmBtn.classList.contains('is-disabled')) return;
            const targetWb = targetWbSelect.value;
            if (!targetWb) return;

            isTransferringEntries = true;
            confirmBtn.classList.add('is-disabled');
            confirmBtnText.textContent = currentAction === 'move' ? '正在移动...' : '正在复制...';

            try {
                const res = await executeCrossWorldBookTransfer({
                    sourceWb,
                    targetWb,
                    action: currentAction,
                    mode,
                    sourceCategory,
                    entryKeys,
                    emptyGroups,
                    groupStrategy: strategySelect.value,
                    targetGroupName: targetGroupSelect.value,
                    carryShieldState: Boolean(carryShieldCb.checked)
                });
                if (res && res.ok) {
                    closeCrossWorldBookTransferModal();
                    const verb = res.action === 'move' ? '移动' : '复制';
                    const emptyNote = res.removedEmptyGroupsCount > 0
                        ? `，并已自动移除 ${res.removedEmptyGroupsCount} 个空分组`
                        : '';
                    if (typeof triggerSlash === 'function') {
                        triggerSlash(`/echo severity=success 已${verb} ${res.entryCount} 个条目到「${res.targetWb}」${emptyNote}。`);
                    }
                } else {
                    if (typeof triggerSlash === 'function') {
                        triggerSlash(`/echo severity=error ${(res && res.error) || '跨世界书操作失败。'}`);
                    }
                    confirmBtn.classList.remove('is-disabled');
                    syncModalUI();
                }
            } catch (err) {
                console.error('[世界书折叠器] 跨世界书转移异常：', err);
                if (typeof triggerSlash === 'function') {
                    triggerSlash(`/echo severity=error 跨世界书操作异常：${err?.message || err}`);
                }
                confirmBtn.classList.remove('is-disabled');
                syncModalUI();
            } finally {
                isTransferringEntries = false;
            }
        });

        shieldModalFromDrawerClose(overlay);
        populateBookOptions();
        syncModalUI();
        getModalDrawerHost().appendChild(overlay);
    }

    // 9.4.5 批量删除条目 / 批量解散分组引擎与确认弹窗
    function closeBatchDeleteModal(immediate = false) {
        detachModalSafely(DELETE_MODAL_ID, immediate);
    }

    function detectFullySelectedCustomGroups(entryKeys, emptyGroups) {
        const container = getEntriesContainer();
        const entries = container ? getEntryElements(container) : [];
        const totalByCat = new Map();
        const selByCat = new Map();

        entries.forEach(el => {
            const cat = el.dataset.wiCategory || DEFAULT_GROUP_NAME;
            if (isDefaultCategory(cat)) return;
            totalByCat.set(cat, (totalByCat.get(cat) || 0) + 1);
            const k = getEntryKey(el);
            if (k && entryKeys && entryKeys.has(k)) {
                selByCat.set(cat, (selByCat.get(cat) || 0) + 1);
            }
        });

        const fullGroups = new Set();
        totalByCat.forEach((total, cat) => {
            if (total > 0 && (selByCat.get(cat) || 0) === total) {
                fullGroups.add(cat);
            }
        });
        if (emptyGroups instanceof Set) {
            emptyGroups.forEach(g => {
                if (g && !isDefaultCategory(g)) fullGroups.add(g);
            });
        }
        return Array.from(fullGroups);
    }

    async function executeBatchDissolveGroups(groupNames) {
        const targets = Array.isArray(groupNames)
            ? groupNames.filter(g => g && !isDefaultCategory(g))
            : [];
        if (targets.length === 0) {
            return { ok: false, error: '没有可解散的自定义分组。' };
        }
        const targetSet = new Set(targets);
        pushUndoSnapshot(`批量解散 ${targets.length} 个分组`);

        for (const cat of targets) {
            if (disabledGroups[cat] && Array.isArray(groupDisabledSnapshots[cat]) && groupDisabledSnapshots[cat].length > 0) {
                try {
                    await restoreLegacyDisabledSnapshot(getCurrentWorldBookName(), [...groupDisabledSnapshots[cat]]);
                } catch (e) {}
            }
            delete collapsedState[cat];
            delete disabledGroups[cat];
            delete groupDisabledSnapshots[cat];
            delete groupDescriptions[cat];
            if (editingDescCategory === cat) editingDescCategory = null;
        }
        customGroups = customGroups.filter(g => !targetSet.has(g));
        groupOrder = groupOrder.filter(g => !targetSet.has(g));
        Object.keys(customGroupMap).forEach(key => {
            if (targetSet.has(customGroupMap[key])) {
                delete customGroupMap[key];
            }
        });

        selectedEntryKeys.clear();
        selectedEmptyGroups.clear();
        rangeAnchorKey = null;

        syncCurrentWorldBookToCache();
        markUnsaved();
        clusterEntriesByCategory();

        return { ok: true, mode: 'dissolve', groupCount: targets.length };
    }

    async function executeBatchDeleteEntries(entryKeys, emptyGroups) {
        const sourceWb = getCurrentWorldBookName();
        if (!sourceWb) {
            return { ok: false, error: '未检测到当前打开的世界书。' };
        }
        const sourceEntries = await readWorldBookEntriesForTransfer(sourceWb);
        if (!Array.isArray(sourceEntries)) {
            return { ok: false, error: '无法读取当前世界书条目（请确认酒馆助手已启用）。' };
        }

        const cfgSnapshot = { customGroupMap: { ...customGroupMap } };
        const matched = [];
        const involvedGroups = new Set();

        for (const rawEntry of sourceEntries) {
            if (!rawEntry || typeof rawEntry !== 'object') continue;
            const title = String(rawEntry.name || rawEntry.comment || '').trim();
            if (title === CONFIG_ENTRY_NAME) continue;
            const uidStr = (rawEntry.uid !== null && rawEntry.uid !== undefined && rawEntry.uid !== '')
                ? String(rawEntry.uid)
                : '';
            let isSel = false;
            if (entryKeys instanceof Set) {
                if (uidStr && entryKeys.has('uid:' + uidStr)) isSel = true;
                else if (title && entryKeys.has('title:' + title)) isSel = true;
            }
            if (isSel) {
                const cat = resolveEntryCategoryInConfig(rawEntry, cfgSnapshot);
                matched.push({ uidStr, title, cat });
                if (!isDefaultCategory(cat)) involvedGroups.add(cat);
            }
        }
        if (emptyGroups instanceof Set) {
            emptyGroups.forEach(g => {
                if (g && !isDefaultCategory(g)) involvedGroups.add(g);
            });
        }

        const deleteUidSet = new Set(matched.map(m => m.uidStr).filter(Boolean));
        if (deleteUidSet.size === 0 && involvedGroups.size === 0) {
            return { ok: false, error: '未匹配到可删除的条目或空分组。' };
        }

        if (deleteUidSet.size > 0) {
            const removed = await removeEntriesFromWorldBook(sourceWb, deleteUidSet);
            if (!removed) {
                return { ok: false, error: '从世界书删除条目失败，请检查酒馆助手状态后重试。' };
            }
        }

        // 清理已删除条目的映射，并自动移除已删空的分组
        const remainingTitles = new Set();
        const remainingCountsByCat = new Map();
        sourceEntries.forEach(rawEntry => {
            if (!rawEntry || typeof rawEntry !== 'object') return;
            const uidStr = (rawEntry.uid !== null && rawEntry.uid !== undefined && rawEntry.uid !== '')
                ? String(rawEntry.uid)
                : '';
            if (uidStr && deleteUidSet.has(uidStr)) return;
            const title = String(rawEntry.name || rawEntry.comment || '').trim();
            if (title === CONFIG_ENTRY_NAME) return;
            if (title) remainingTitles.add(title);
            const cat = resolveEntryCategoryInConfig(rawEntry, cfgSnapshot);
            remainingCountsByCat.set(cat, (remainingCountsByCat.get(cat) || 0) + 1);
        });

        matched.forEach(m => {
            if (m.uidStr) delete customGroupMap['uid:' + m.uidStr];
            if (m.title && !remainingTitles.has(m.title)) {
                delete customGroupMap['title:' + m.title];
                delete customGroupMap[m.title];
            }
        });

        let removedEmptyGroupsCount = 0;
        involvedGroups.forEach(gName => {
            if (isDefaultCategory(gName)) return;
            if ((remainingCountsByCat.get(gName) || 0) === 0) {
                customGroups = customGroups.filter(g => g !== gName);
                groupOrder = groupOrder.filter(g => g !== gName);
                delete collapsedState[gName];
                delete disabledGroups[gName];
                delete groupDisabledSnapshots[gName];
                delete groupDescriptions[gName];
                if (editingDescCategory === gName) editingDescCategory = null;
                removedEmptyGroupsCount += 1;
            }
        });

        selectedEntryKeys.clear();
        selectedEmptyGroups.clear();
        rangeAnchorKey = null;

        syncCurrentWorldBookToCache();
        await saveConfigToWorldBook(true);
        scheduleRender(120);

        return {
            ok: true,
            mode: 'delete-entries',
            entryCount: deleteUidSet.size,
            removedEmptyGroupsCount
        };
    }

    function openBatchDeleteModal({ entryKeys, emptyGroups }) {
        closeBatchDeleteModal();
        const fullGroups = detectFullySelectedCustomGroups(entryKeys, emptyGroups);
        const entryCount = entryKeys ? entryKeys.size : 0;
        const canDissolve = fullGroups.length > 0;
        const canDeleteEntries = entryCount > 0 || (emptyGroups && emptyGroups.size > 0);

        const overlay = targetDoc.createElement('div');
        overlay.id = DELETE_MODAL_ID;
        overlay.innerHTML = `
            <div class="wi-tm-dialog" role="dialog" aria-modal="true">
                <div class="wi-tm-header">
                    <div class="wi-tm-title">
                        <i class="fa-solid fa-trash-can"></i>
                        <span>批量删除 / 解散分组</span>
                    </div>
                    <div role="button" tabindex="0" class="wi-tm-close" data-dm-close title="关闭">
                        <i class="fa-solid fa-xmark"></i>
                    </div>
                </div>
                <div class="wi-tm-body">
                    <div class="wi-tm-summary"></div>
                    <div class="wi-tm-field">
                        <div class="wi-tm-label">请选择操作类型</div>
                        <div class="wi-tm-seg">
                            <div role="button" tabindex="0" class="wi-tm-seg-btn ${canDissolve ? '' : 'is-disabled'}" data-dm-mode="dissolve">
                                <i class="fa-solid fa-folder-minus"></i> 仅解散分组
                            </div>
                            <div role="button" tabindex="0" class="wi-tm-seg-btn is-move ${canDeleteEntries ? '' : 'is-disabled'}" data-dm-mode="delete-entries">
                                <i class="fa-solid fa-trash-can"></i> 永久删除条目
                            </div>
                        </div>
                    </div>
                    <div class="wi-tm-warn" data-dm-desc></div>
                </div>
                <div class="wi-tm-footer">
                    <div role="button" tabindex="0" class="wi-tm-btn" data-dm-close>取消</div>
                    <div role="button" tabindex="0" class="wi-tm-btn danger" data-dm-confirm>
                        <i class="fa-solid fa-check"></i> <span>确认</span>
                    </div>
                </div>
            </div>
        `;

        const summaryEl = overlay.querySelector('.wi-tm-summary');
        const descEl = overlay.querySelector('[data-dm-desc]');
        const confirmBtn = overlay.querySelector('[data-dm-confirm]');
        const confirmText = confirmBtn.querySelector('span');
        const segBtns = Array.from(overlay.querySelectorAll('[data-dm-mode]'));

        const summaryLines = [`已勾选：${entryCount} 个条目`];
        if (fullGroups.length > 0) {
            summaryLines.push(`其中包含 ${fullGroups.length} 个完整勾选的自定义分组：${fullGroups.slice(0, 4).join('、')}${fullGroups.length > 4 ? ' 等' : ''}`);
        }
        summaryEl.style.whiteSpace = 'pre-line';
        summaryEl.textContent = summaryLines.join('\n');

        let currentMode = canDissolve ? 'dissolve' : 'delete-entries';

        const syncUI = () => {
            segBtns.forEach(btn => btn.classList.toggle('active', btn.dataset.dmMode === currentMode));
            if (currentMode === 'dissolve') {
                descEl.style.background = 'rgba(108, 160, 220, 0.12)';
                descEl.style.borderColor = 'rgba(108, 160, 220, 0.35)';
                descEl.style.color = 'inherit';
                descEl.textContent = `安全操作：将移除这 ${fullGroups.length} 个自定义分组，组内所有条目会退回「未分组（默认）」，不会删除任何世界书条目（支持撤销）。`;
                confirmBtn.classList.remove('danger');
                confirmBtn.classList.add('primary');
                confirmText.textContent = `确认解散 ${fullGroups.length} 个分组`;
            } else {
                descEl.style.background = '';
                descEl.style.borderColor = '';
                descEl.style.color = '';
                descEl.textContent = `高危操作：将从当前世界书永久删除已勾选的 ${entryCount} 个条目（不可撤销），被删空的分组会自动移除。`;
                confirmBtn.classList.remove('primary');
                confirmBtn.classList.add('danger');
                confirmText.textContent = entryCount > 0 ? `确认永久删除 ${entryCount} 条` : '确认移除空分组';
            }
        };

        segBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                if (btn.classList.contains('is-disabled')) return;
                currentMode = btn.dataset.dmMode;
                syncUI();
            });
        });

        overlay.addEventListener('click', (e) => {
            if (e.target === overlay || e.target.closest('[data-dm-close]')) {
                if (!isBatchDeletingEntries) closeBatchDeleteModal();
            }
        });

        confirmBtn.addEventListener('click', async () => {
            if (isBatchDeletingEntries || confirmBtn.classList.contains('is-disabled')) return;
            isBatchDeletingEntries = true;
            confirmBtn.classList.add('is-disabled');
            confirmText.textContent = '处理中...';
            try {
                const res = currentMode === 'dissolve'
                    ? await executeBatchDissolveGroups(fullGroups)
                    : await executeBatchDeleteEntries(entryKeys, emptyGroups);
                if (res && res.ok) {
                    closeBatchDeleteModal();
                    if (typeof triggerSlash === 'function') {
                        if (res.mode === 'dissolve') {
                            triggerSlash(`/echo severity=success 已批量解散 ${res.groupCount} 个分组，组内条目已退回未分组。`);
                        } else {
                            const emptyNote = res.removedEmptyGroupsCount > 0
                                ? `，并已自动移除 ${res.removedEmptyGroupsCount} 个空分组`
                                : '';
                            triggerSlash(`/echo severity=success 已永久删除 ${res.entryCount} 个条目${emptyNote}。`);
                        }
                    }
                } else {
                    if (typeof triggerSlash === 'function') {
                        triggerSlash(`/echo severity=error ${(res && res.error) || '批量删除失败。'}`);
                    }
                    confirmBtn.classList.remove('is-disabled');
                    syncUI();
                }
            } catch (err) {
                console.error('[世界书折叠器] 批量删除异常：', err);
                if (typeof triggerSlash === 'function') {
                    triggerSlash(`/echo severity=error 批量删除异常：${err?.message || err}`);
                }
                confirmBtn.classList.remove('is-disabled');
                syncUI();
            } finally {
                isBatchDeletingEntries = false;
            }
        });

        shieldModalFromDrawerClose(overlay);
        syncUI();
        getModalDrawerHost().appendChild(overlay);
    }

    // 9.5 开放外部联动桥接接口（供校园卡等扩展按分组名标签自动开关屏蔽按钮，不改动组内条目原开关）
    function collectGroupNamesFromCfgObj(cfg) {
        const ordered = [];
        const seen = new Set();
        const pushName = (name) => {
            if (typeof name !== 'string') return;
            const trimmed = name.trim();
            if (!trimmed || isDefaultCategory(trimmed) || seen.has(trimmed)) return;
            seen.add(trimmed);
            ordered.push(trimmed);
        };
        if (cfg && typeof cfg === 'object') {
            if (Array.isArray(cfg.groupOrder)) cfg.groupOrder.forEach(pushName);
            if (Array.isArray(cfg.customGroups)) cfg.customGroups.forEach(pushName);
            if (cfg.customGroupMap && typeof cfg.customGroupMap === 'object') {
                Object.values(cfg.customGroupMap).forEach(pushName);
            }
            if (cfg.disabledGroups && typeof cfg.disabledGroups === 'object') {
                Object.keys(cfg.disabledGroups).forEach(pushName);
            }
        }
        return ordered;
    }

    function getWorldBookGroupsForBridge(wbName) {
        if (!wbName || typeof wbName !== 'string') {
            return { wbName: '', groups: [], disabledGroups: {}, hasConfig: false };
        }
        if (wbName === loadedWorldBookName) {
            const liveCfg = {
                groupOrder,
                customGroups,
                customGroupMap,
                disabledGroups,
                collapsed: collapsedState
            };
            const groups = collectGroupNamesFromCfgObj(liveCfg);
            return {
                wbName,
                groups,
                disabledGroups: { ...disabledGroups },
                hasConfig: groups.length > 0 || hasMeaningfulConfig(liveCfg)
            };
        }
        const cfg = readZeroPollutionConfig(wbName);
        if (!cfg) {
            return { wbName, groups: [], disabledGroups: {}, hasConfig: false };
        }
        const groups = collectGroupNamesFromCfgObj(cfg);
        return {
            wbName,
            groups,
            disabledGroups: { ...(cfg.disabledGroups || {}) },
            hasConfig: groups.length > 0 || hasMeaningfulConfig(cfg)
        };
    }

    async function setGroupsDisabledForBridge(wbName, updates) {
        if (!wbName || typeof wbName !== 'string' || !updates || typeof updates !== 'object') {
            return { changed: false, changedGroups: [], disabledGroups: {} };
        }
        const changedGroups = [];

        if (wbName === loadedWorldBookName) {
            for (const [groupName, wantDisabledRaw] of Object.entries(updates)) {
                if (!groupName || isDefaultCategory(groupName)) continue;
                const wantDisabled = Boolean(wantDisabledRaw);
                const curDisabled = Boolean(disabledGroups[groupName]);
                if (wantDisabled === curDisabled) continue;

                if (wantDisabled) {
                    disabledGroups[groupName] = true;
                } else {
                    delete disabledGroups[groupName];
                    const legacySnap = groupDisabledSnapshots[groupName];
                    if (Array.isArray(legacySnap) && legacySnap.length > 0) {
                        delete groupDisabledSnapshots[groupName];
                        try {
                            await restoreLegacyDisabledSnapshot(wbName, [...legacySnap]);
                        } catch (e) {}
                    }
                }
                changedGroups.push(groupName);
            }

            if (changedGroups.length > 0) {
                syncCurrentWorldBookToCache();
                const payload = buildCurrentConfigPayload();
                writeToExtensionSettings(wbName, payload);
                writeToLocalStorage(wbName, payload);
                try {
                    await writeToCharacterExtensions(wbName, payload, false);
                } catch (e) {}
                try {
                    applyVisibilityAndHeaders();
                } catch (e) {}
            }

            return {
                changed: changedGroups.length > 0,
                changedGroups,
                disabledGroups: { ...disabledGroups }
            };
        }

        const existing = readZeroPollutionConfig(wbName);
        if (!existing || typeof existing !== 'object') {
            return { changed: false, changedGroups: [], disabledGroups: {} };
        }

        const nextDisabled = { ...(existing.disabledGroups || {}) };
        const nextSnapshots = { ...(existing.groupDisabledSnapshots || {}) };

        for (const [groupName, wantDisabledRaw] of Object.entries(updates)) {
            if (!groupName || isDefaultCategory(groupName)) continue;
            const wantDisabled = Boolean(wantDisabledRaw);
            const curDisabled = Boolean(nextDisabled[groupName]);
            if (wantDisabled === curDisabled) continue;

            if (wantDisabled) {
                nextDisabled[groupName] = true;
            } else {
                delete nextDisabled[groupName];
                const legacySnap = nextSnapshots[groupName];
                if (Array.isArray(legacySnap) && legacySnap.length > 0) {
                    delete nextSnapshots[groupName];
                    try {
                        await restoreLegacyDisabledSnapshot(wbName, [...legacySnap]);
                    } catch (e) {}
                }
            }
            changedGroups.push(groupName);
        }

        if (changedGroups.length > 0) {
            const payload = {
                ...existing,
                magic: '__wi_folder_config__',
                version: existing.version || 4,
                updatedAt: Date.now(),
                disabledGroups: nextDisabled,
                groupDisabledSnapshots: nextSnapshots
            };
            wbConfigCache.set(wbName, {
                _loaded: true,
                disabledGroups: { ...nextDisabled },
                customGroupMap: { ...(existing.customGroupMap || {}) }
            });
            writeToExtensionSettings(wbName, payload);
            writeToLocalStorage(wbName, payload);
            try {
                await writeToCharacterExtensions(wbName, payload, false);
            } catch (e) {}
        }

        return {
            changed: changedGroups.length > 0,
            changedGroups,
            disabledGroups: { ...nextDisabled }
        };
    }

    const wiFolderBridge = {
        version: 1,
        getWorldBookGroups: getWorldBookGroupsForBridge,
        setGroupsDisabled: setGroupsDisabledForBridge
    };
    try {
        targetWindow.__ST_WI_FOLDER_BRIDGE__ = wiFolderBridge;
    } catch (e) {}

    // 将清理句柄挂载到 window，供 pagehide 卸载使用
    window.__cleanupWiFolder = () => {
        if (listObserver) listObserver.disconnect();
        if (entriesObserver) entriesObserver.disconnect();
        if (selectObserver) selectObserver.disconnect();
        observedEntriesContainer = null;
        observedWorldSelect = null;
        if (debounceTimer) clearTimeout(debounceTimer);
        if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
        if (badgeRefreshTimer) clearTimeout(badgeRefreshTimer);
        if (autoSaveTimer) clearTimeout(autoSaveTimer);
        if (switchGuardTimer) clearTimeout(switchGuardTimer);
        clearDropTargetHighlight();
        releaseContainerHeight();
        clearSwitchReloadGuard();
        closeActivePopover(true);
        closeCrossWorldBookTransferModal(true);
        closeBatchDeleteModal(true);
        if (docClickHandler) targetDoc.removeEventListener('click', docClickHandler, true);
        if (docChangeHandler) targetDoc.removeEventListener('change', docChangeHandler, true);
        if (docKeydownHandler) targetDoc.removeEventListener('keydown', docKeydownHandler, true);
        if (docEntryDragStartHandler) {
            targetDoc.removeEventListener('mousedown', docEntryDragStartHandler, true);
            targetDoc.removeEventListener('touchstart', docEntryDragStartHandler, true);
        }
        if (docEntryContextHandler) {
            targetDoc.removeEventListener('contextmenu', docEntryContextHandler, true);
        }
        registeredEventHandlers.forEach(({ source, eventType, handler }) => {
            try {
                if (source === 'helper' && typeof eventRemoveListener === 'function') {
                    eventRemoveListener(eventType, handler);
                } else if (source === 'st') {
                    const ctx = getSTContext();
                    const es = ctx?.eventSource || targetWindow?.eventSource;
                    if (es?.removeListener) es.removeListener(eventType, handler);
                    else if (es?.off) es.off(eventType, handler);
                }
            } catch (e) {}
        });
        registeredEventHandlers = [];
        activeBlockedEntries = [];
        undoStack = [];
        try {
            if (targetWindow.__ST_WI_FOLDER_BRIDGE__ === wiFolderBridge) {
                delete targetWindow.__ST_WI_FOLDER_BRIDGE__;
            }
        } catch (e) {}
        cleanupOldElements();
    };
})();

// 10. 安全卸载机制
$(window).on('pagehide', () => {
    if (typeof window.__cleanupWiFolder === 'function') {
        window.__cleanupWiFolder();
    }
});
