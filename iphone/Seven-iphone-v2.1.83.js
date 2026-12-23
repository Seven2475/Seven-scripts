// ============================================================================
// iOS 全景智能终端系统 v2.1.83 (Tavern Helper Script)
// 包含：Instagram (正常流+匿名墙) / Snapchat (全功能) / Tinder / 电话 / Telegram / Spotify / 地图 / Campus / 备忘录 / 校园卡 / 设置 / 全局自定义头像
// ============================================================================

const PHONE_WIDGET_ID = 'st-ios18-smart-phone-root';
const STORAGE_KEY_STATE = 'st_ios18_phone_local_config_v1';

(function initSmartPhoneSystem() {
    // 1. 获取宿主环境 Document 与 Window
    let hostWin = window;
    let hostDoc = document;
    try {
        if (window.parent && window.parent.document) {
            hostWin = window.parent;
            hostDoc = window.parent.document;
        }
    } catch (e) {
        console.warn('[iOS Phone] 跨域受限，降级为当前 iframe 挂载');
    }

    // 清理可能残留的旧实例
    const existingRoot = hostDoc.getElementById(PHONE_WIDGET_ID);
    if (existingRoot) {
        if (typeof existingRoot._cleanup === 'function') existingRoot._cleanup();
        existingRoot.remove();
    }

    // 2. 转义工具函数（防止 STscript 管道符或括号截断）
    const escapeForST = (str) => {
        if (typeof str !== 'string') return str;
        return str.replace(/(\\+)?([|{}])/g, (match, slashes, char) => {
            const s = slashes || '';
            return s + s + '\\' + char;
        });
    };

    const DEFAULT_COT_TAGS = 'think, thinking, thought, reasoning, cot, 思考';

    const escapeRegexChars = (str) => String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    // 自动读取酒馆原生 Reasoning（推理/思维链）前缀与后缀
    const getTavernNativeReasoningDelimiters = () => {
        const pairs = [];
        const addPair = (rawPre, rawSuf) => {
            const prefix = String(rawPre || '').trim();
            const suffix = String(rawSuf || '').trim();
            if (!prefix && !suffix) return;
            if (!pairs.some(p => p.prefix === prefix && p.suffix === suffix)) {
                pairs.push({ prefix, suffix });
            }
        };
        try {
            const ctx = (hostWin.SillyTavern && typeof hostWin.SillyTavern.getContext === 'function')
                ? hostWin.SillyTavern.getContext()
                : null;
            const ps = (ctx && ctx.powerUserSettings) || hostWin.power_user;
            if (ps && ps.reasoning && typeof ps.reasoning === 'object') {
                addPair(ps.reasoning.prefix, ps.reasoning.suffix);
            }
            if (ctx && ctx.chatCompletionSettings && ctx.chatCompletionSettings.reasoning) {
                addPair(ctx.chatCompletionSettings.reasoning.prefix, ctx.chatCompletionSettings.reasoning.suffix);
            }
        } catch (e) {}
        try {
            const preEl = hostDoc.getElementById('reasoning_prefix');
            const sufEl = hostDoc.getElementById('reasoning_suffix');
            if (preEl || sufEl) {
                addPair(preEl ? preEl.value : '', sufEl ? sufEl.value : '');
            }
        } catch (e) {}
        return pairs;
    };

    const parseCustomCotTagNames = (raw) => {
        return String(raw === undefined || raw === null ? DEFAULT_COT_TAGS : raw)
            .split(/[,，\n;；]+/)
            .map(s => s.trim().replace(/^<\s*\/?\s*/, '').replace(/\s*\/?\s*>$/, '').trim())
            .filter(Boolean);
    };

    const sanitizeCoT = (text, customTagsOverride) => {
        if (!text) return '';
        let cleaned = String(text);
        const phoneOpenTagRe = /<(?:time_data|ig_data|snap_data|tinder_data|tg_data|phone_data)(?:\s[^>]*)?>/i;

        // 1) 自动同步并清除酒馆原生 Reasoning 前缀与后缀包裹的内容
        const nativePairs = getTavernNativeReasoningDelimiters();
        nativePairs.forEach(({ prefix, suffix }) => {
            if (prefix && suffix) {
                const pairRe = new RegExp(`${escapeRegexChars(prefix)}[\\s\\S]*?${escapeRegexChars(suffix)}`, 'gi');
                cleaned = cleaned.replace(pairRe, '');
                for (let step = 0; step < 5; step++) {
                    const orphanSufRe = new RegExp(`^([\\s\\S]*?)${escapeRegexChars(suffix)}`, 'i');
                    const m = cleaned.match(orphanSufRe);
                    if (m && !phoneOpenTagRe.test(m[1])) cleaned = cleaned.slice(m[0].length);
                    else break;
                }
            } else if (suffix && suffix.length >= 2) {
                const onlySufRe = new RegExp(`^([\\s\\S]*?)${escapeRegexChars(suffix)}`, 'i');
                const m = cleaned.match(onlySufRe);
                if (m && !phoneOpenTagRe.test(m[1])) cleaned = cleaned.slice(m[0].length);
            }
        });

        // 2) 按自定义思维链标签清除成对内容与前置孤立闭合标签
        let rawCustomTags = customTagsOverride;
        if (rawCustomTags === undefined) {
            try {
                if (typeof localConfig !== 'undefined' && localConfig && localConfig.subModelConfig && localConfig.subModelConfig.customCotTags !== undefined) {
                    rawCustomTags = localConfig.subModelConfig.customCotTags;
                } else {
                    rawCustomTags = DEFAULT_COT_TAGS;
                }
            } catch (e) {
                rawCustomTags = DEFAULT_COT_TAGS;
            }
        }
        const tagNames = parseCustomCotTagNames(rawCustomTags);
        tagNames.forEach(tag => {
            const safeTag = escapeRegexChars(tag);
            const pairRe = new RegExp(`<${safeTag}(?:\\s[^>]*)?>[\\s\\S]*?<\\/${safeTag}\\s*>`, 'gi');
            cleaned = cleaned.replace(pairRe, '');
        });
        if (tagNames.length > 0) {
            const unionTags = tagNames.map(escapeRegexChars).join('|');
            const orphanCloseRe = new RegExp(`^([\\s\\S]*?)<\\/(?:${unionTags})\\s*>`, 'i');
            for (let step = 0; step < 5; step++) {
                const m = cleaned.match(orphanCloseRe);
                if (m && !phoneOpenTagRe.test(m[1])) cleaned = cleaned.slice(m[0].length);
                else break;
            }
        }

        return cleaned.trim();
    };

    // 副模型输出净化：先清除自定义与原生思维链，再仅保留 <time_data> 与五个手机应用的数据块（支持尾部未闭合块容错补全）
    const extractPurePhoneDataBlocks = (text, customTagsOverride) => {
        const afterCoT = sanitizeCoT(text, customTagsOverride);
        if (!afterCoT) return '';
        const blockRe = /<(time_data|ig_data|snap_data|tinder_data|tg_data|phone_data)(?:\s[^>]*)?>[\s\S]*?<\/\1>/gi;
        const blocks = [];
        let lastEnd = 0;
        let m;
        while ((m = blockRe.exec(afterCoT)) !== null) {
            const chunk = (m[0] || '').trim();
            if (chunk) blocks.push(chunk);
            lastEnd = blockRe.lastIndex;
        }
        const tail = afterCoT.slice(lastEnd);
        const openTailMatch = tail.match(/<(time_data|ig_data|snap_data|tinder_data|tg_data|phone_data)(?:\s[^>]*)?>([\s\S]*)$/i);
        if (openTailMatch) {
            const tagName = openTailMatch[1].toLowerCase();
            let inner = (openTailMatch[2] || '').trim();
            const lastCloseBracket = inner.lastIndexOf(']');
            if (lastCloseBracket >= 0) {
                inner = inner.slice(0, lastCloseBracket + 1).trim();
                if (inner) blocks.push(`<${tagName}>\n${inner}\n</${tagName}>`);
            }
        }
        return blocks.join('\n\n').trim();
    };

    // 3. 本地持久化配置读取与保存（主题、壁纸、自定义头像、Snapchat撤回/删除/拉黑记录、本地点赞等）
    const DEFAULT_DAY_WALLPAPER = 'https://img.baibai.cv/f/Xeb2Ud/%E9%A3%9E%E9%B8%9F.jpg';
    const DEFAULT_NIGHT_WALLPAPER = 'https://img.baibai.cv/f/oYLQtO/%E9%9B%A8%E5%A4%9C%E9%9C%93%E8%99%B9.png';
    const CLOUD_AVATAR_URLS = [
        'https://raw.githubusercontent.com/Seven2475/Seven-scripts/main/iphone/avatars.json',
        'https://cdn.jsdelivr.net/gh/Seven2475/Seven-scripts@main/iphone/avatars.json'
    ];
    const EXTERNAL_APP_URLS = {
        spotify: [
            'https://raw.githubusercontent.com/Seven2475/Seven-scripts/main/iphone/apps/spotify.js',
            'https://cdn.jsdelivr.net/gh/Seven2475/Seven-scripts@main/iphone/apps/spotify.js'
        ],
        maps: [
            'https://raw.githubusercontent.com/Seven2475/Seven-scripts/main/iphone/apps/maps.js',
            'https://cdn.jsdelivr.net/gh/Seven2475/Seven-scripts@main/iphone/apps/maps.js'
        ],
        campus: [
            'https://raw.githubusercontent.com/Seven2475/Seven-scripts/main/iphone/apps/campus.js',
            'https://cdn.jsdelivr.net/gh/Seven2475/Seven-scripts@main/iphone/apps/campus.js'
        ],
        notes: [
            'https://raw.githubusercontent.com/Seven2475/Seven-scripts/main/iphone/apps/notes.js',
            'https://cdn.jsdelivr.net/gh/Seven2475/Seven-scripts@main/iphone/apps/notes.js'
        ],
        'campus-card': [
            'https://raw.githubusercontent.com/Seven2475/Seven-scripts/main/iphone/apps/campus-card.js',
            'https://cdn.jsdelivr.net/gh/Seven2475/Seven-scripts@main/iphone/apps/campus-card.js'
        ]
    };

    const defaultLocalConfig = {
        theme: 'light', // 'light' | 'dark'
        wallpaper: 'default-theme-wp', // 默认跟随日夜主题壁纸 或 预设名 或 自定义 URL
        customWallpaperUrl: '',
        snapChatBgGlobal: '', // Snapchat 统一聊天背景图 URL
        snapChatBgMap: {},    // { "好友名": "图片URL" } 单独设置优先于统一
        tgChatBgGlobal: '',   // Telegram 统一聊天背景图 URL
        tgChatBgMap: {},      // { "groupId": "图片URL" } 单独设置优先于统一
        chatBgToneOverrides: {}, // { "图片URL": "light" | "dark" } 留空则按壁纸顶部明暗自动判断
        customAvatars: {}, // { "角色名": { type: 'url'|'emoji', value: '...', bg: '...' } }
        snapDeletedFriends: [], // ["名字"]   
        snapBlockedFriends: [], // ["名字"]
        snapPermanentlyDeletedFriends: [], // ["彻底删除的名字"]
        snapClearedThreads: {}, // { "名字": timestamp_or_msg_count }
        snapRecalledMsgIds: [], // ["msg_hash"]
        snapDeletedMsgIds: [], // ["msg_hash"] 单独删除的消息   
        snapLocalSystemNotes: {}, // { "名字": [{ text, time }] }
        snapFriendNotes: {}, // { "名字": "自定义备注" }
        snapReadMsgCounts: {}, // { "名字": 已读消息总条数 }
        snapHandledFriendReqs: [], // ["已通过或已忽略的好友申请人名字"]
        snapListenedVoiceIds: [], // ["msg_id"] 已播放过的 Snapchat 语音
        igLikedIds: [], // ["post_101"]
        igViewedStoryIds: [], // ["story_101"] 已查看的 IG 快拍 ID
        igAnonAlias: '匿名夜猫子',
        igUserProfile: {
            name: 'Me',
            handle: '@my_daily_log',
            bio: '✨ 记录碎片的私人空间',
            followers: '0',
            following: '0'
        },
        tinderLikedNames: [],
        tinderPassedNames: [],
        tinderDeletedMatches: [],
        tinderLikedMsgs: [],
        phoneContacts: [], // [{ name, number, label }]  
        phoneReadMissedCount: 0, // 已读的未接来电总数
        phoneContactNotes: {}, // { "名字": "电话联系人自定义备注" }
        phoneDeletedLogIds: [], // ["log_key"] 已批量删除的通话记录/语音信箱签名
        phoneDeletedContacts: [], // ["名字"] 已批量删除的电话通讯录联系人
        tgLeftGroups: [], // ["groupId"] 已退出的 Telegram 群聊 ID
        tgClearedGroups: {}, // { "groupId": cleared_msg_count }
        tgDeletedMsgIds: [], // ["msg_id"] 已删除的群消息 ID
        tgRecalledMsgIds: [], // ["msg_id"] 已撤回的群消息 ID
        tgReadMsgCounts: {}, // { "groupId": read_msg_count }
        tgMutedGroups: [], // ["groupId"] 已开启免打扰的群聊 ID
        tgGroupNotes: {}, // { "groupId": "自定义群备注" }
        tgListenedVoiceIds: [], // ["msg_id"] 已听过的 Telegram 群语音
        homeAppOrder: ['phone', 'tinder', 'spotify', 'maps', 'campus', 'notes', 'campus-card'], // 主屏幕图标排列（与底栏互斥，全局记忆）
        homeAppSlots: ['phone', 'tinder', 'spotify', 'maps', 'campus', 'notes', 'campus-card'], // 主屏幕图标排列兼容字段
        dockApps: ['ig', 'snap', 'tg', 'settings'], // 底部 Dock 栏最多 4 个可自定义拖拽的应用（与主屏幕互斥，全局记忆）
        hiddenHomeApps: [], // 已从主屏幕/底栏删除隐藏的应用键列表（可在设置中随时加回，全局记忆）
        spotifyLikedKeys: [], // 全局保存的 Spotify 红/绿心收藏曲目键
        mapsStarredIds: [], // 全局保存的地图收藏地点 ID
        mapsBgMode: 'auto', // 'auto' | 'day' | 'night' 地图图层日夜模式
        homeLayoutV2Migrated: true,
        homeLayoutV3Migrated: true,
        homeLayoutV4Migrated: false,
        tgHomeOrderMigrated: true,
        orbPos: null,
        triggerMode: 'orb', // 'orb' (悬浮窗按钮) | 'button' (快捷按钮)
        orbStyle: {
            mode: 'icon',      // 'icon' (图标) | 'emoji' (文字) | 'image' (图片)
            color: 'auto',     // 'auto' | '#rrggbb' (仅图标模式生效)
            shape: 'none',     // 'none' (原图) | 'circle' (圆形) | 'squircle' (圆角) (仅图片模式生效)
            size: 52,          // 40 ~ 72 (px)
            opacity: 100,      // 35 ~ 100 (%)
            emoji: '📱',       // mode === 'emoji' 时显示的文字或表情
            imageUrl: ''       // mode === 'image' 时显示的图片 URL 或压缩后的 DataURL
        },
        subModelHistory: [], // 按聊天隔离：副模型独立产生的手机操作与回复记录
        subModelConfig: {
            enabled: false,
            apiUrl: '',
            apiKey: '',
            model: '',
            presetName: '__current__',
            includePresetPrompts: true,
            blockedWbKeywords: '[mvu_update]',
            fullContextFloors: 4,
            fullContentTag: '<content>',
            earlierSummaryTags: '<摘要>',
            customCotTags: 'think, thinking, thought, reasoning, cot, 思考',
            writeToChat: true,
            temperature: '',
            maxTokens: 4096
        },
        imageGenConfig: {
            enabled: false,
            protocol: 'openai_images', // 'openai_images' | 'openai_chat' | 'sd_webui' | 'novelai'
            apiUrl: '',
            apiKey: '',
            model: '',
            steps: 28,
            cfgScale: 6,
            sampler: '',
            seed: -1,
            stylePrompt: 'candid smartphone photo, natural lighting, authentic texture, slight film grain',
            negativePrompt: '',
            translateWithSubModel: false,
            autoApps: {
                ig: false,
                igStory: false,
                snap: false,
                tinder: false,
                tg: false
            },
            characterAppearances: {}
        }
    };

    const ORB_STYLE_PRESET_COLORS = ['auto', '#007aff', '#ff2d55', '#34c759', '#af52de', '#ff9500'];
    const ORB_STYLE_EMOJI_PRESETS = ['📱', '🐾', '🐱', '🐶', '🐖'];
    const normalizeOrbStyle = (raw) => {
        const base = defaultLocalConfig.orbStyle;
        const src = (raw && typeof raw === 'object') ? raw : {};
        const validModes = ['icon', 'emoji', 'image'];
        const mode = validModes.includes(src.mode) ? src.mode : base.mode;
        const rawColor = typeof src.color === 'string' ? src.color.trim().toLowerCase() : '';
        const color = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(rawColor) ? rawColor : 'auto';
        const validShapes = ['none', 'circle', 'squircle'];
        const shape = validShapes.includes(src.shape) ? src.shape : base.shape;
        const parsedSize = Math.round(Number(src.size));
        const size = Number.isFinite(parsedSize) ? Math.max(40, Math.min(72, parsedSize)) : base.size;
        const parsedOpacity = Math.round(Number(src.opacity));
        const opacity = Number.isFinite(parsedOpacity) ? Math.max(35, Math.min(100, parsedOpacity)) : base.opacity;
        const rawEmoji = typeof src.emoji === 'string' ? src.emoji.trim() : '';
        const emojiChars = Array.from(rawEmoji).slice(0, 4).join('');
        const emoji = emojiChars || base.emoji;
        const imageUrl = typeof src.imageUrl === 'string' ? src.imageUrl.trim() : '';
        return { mode, color, shape, size, opacity, emoji, imageUrl };
    };

    let localConfig = Object.assign({}, defaultLocalConfig, {
        orbStyle: normalizeOrbStyle(defaultLocalConfig.orbStyle)
    }); 
    try {
        const saved = localStorage.getItem(STORAGE_KEY_STATE); 
        if (saved) {   
            const parsed = JSON.parse(saved); 
            localConfig = Object.assign({}, defaultLocalConfig, parsed);
            localConfig.subModelConfig = Object.assign(
                {},
                defaultLocalConfig.subModelConfig,
                (parsed && parsed.subModelConfig && typeof parsed.subModelConfig === 'object') ? parsed.subModelConfig : {}
            );
            const rawImgCfg = (parsed && parsed.imageGenConfig && typeof parsed.imageGenConfig === 'object') ? parsed.imageGenConfig : {};
            localConfig.imageGenConfig = Object.assign(
                {},
                defaultLocalConfig.imageGenConfig,
                rawImgCfg,
                {
                    autoApps: Object.assign(
                        {},
                        defaultLocalConfig.imageGenConfig.autoApps,
                        (rawImgCfg.autoApps && typeof rawImgCfg.autoApps === 'object') ? rawImgCfg.autoApps : {}
                    ),
                    characterAppearances: (rawImgCfg.characterAppearances && typeof rawImgCfg.characterAppearances === 'object')
                        ? Object.assign({}, rawImgCfg.characterAppearances)
                        : {}
                }
            );
            if (localConfig.wallpaper !== 'custom' || !localConfig.customWallpaperUrl) {
                localConfig.wallpaper = 'default-theme-wp';
            }
            if (localConfig.triggerMode !== 'button') {
                localConfig.triggerMode = 'orb';
            }
            localConfig.orbStyle = normalizeOrbStyle(parsed && parsed.orbStyle);
            if (!localConfig.snapChatBgMap || typeof localConfig.snapChatBgMap !== 'object') localConfig.snapChatBgMap = {};
            if (!localConfig.tgChatBgMap || typeof localConfig.tgChatBgMap !== 'object') localConfig.tgChatBgMap = {};
            if (!localConfig.chatBgToneOverrides || typeof localConfig.chatBgToneOverrides !== 'object') localConfig.chatBgToneOverrides = {};
        }
    } catch (e) {    
        console.warn('[iOS Phone] 读取本地配置失败，使用默认值');
    }

    // IG 关注数与粉丝数初始值统一为 0（仅执行一次）
    if (localConfig.igUserProfile && !localConfig.igUserProfile.followingMigrated) {
        localConfig.igUserProfile = Object.assign({}, localConfig.igUserProfile, { following: '0', followingMigrated: true });
    }
    if (localConfig.igUserProfile && !localConfig.igUserProfile.followersMigrated) {
        localConfig.igUserProfile = Object.assign({}, localConfig.igUserProfile, { followers: '0', followersMigrated: true });
    }
    // 主屏幕与底栏应用常量及互斥规范化函数（保证 homeAppOrder / dockApps / hiddenHomeApps 三者严格互不重复）
    const ALL_HOME_APPS = ['ig', 'snap', 'tg', 'settings', 'phone', 'tinder', 'spotify', 'maps', 'campus', 'notes', 'campus-card'];
    const DEFAULT_DOCK_APPS = ['ig', 'snap', 'tg', 'settings'];
    const DEFAULT_HOME_APPS = ['phone', 'tinder', 'spotify', 'maps', 'campus', 'notes', 'campus-card'];

    const normalizeHomeAndDockLayout = () => {
        const rawHidden = Array.isArray(localConfig.hiddenHomeApps) ? localConfig.hiddenHomeApps : [];
        const hiddenApps = [];
        rawHidden.forEach(key => {
            if (key && key !== 'settings' && ALL_HOME_APPS.includes(key) && !hiddenApps.includes(key)) {
                hiddenApps.push(key);
            }
        });
        const hiddenSet = new Set(hiddenApps);

        const rawDock = Array.isArray(localConfig.dockApps) ? localConfig.dockApps : DEFAULT_DOCK_APPS;
        const dockApps = [];
        rawDock.forEach(key => {
            if (key && ALL_HOME_APPS.includes(key) && !hiddenSet.has(key) && !dockApps.includes(key) && dockApps.length < 4) {
                dockApps.push(key);
            }
        });
        const dockSet = new Set(dockApps);

        const rawOrder = Array.isArray(localConfig.homeAppOrder)
            ? localConfig.homeAppOrder
            : (Array.isArray(localConfig.homeAppSlots) ? localConfig.homeAppSlots.filter(Boolean) : DEFAULT_HOME_APPS);
        const homeApps = [];
        rawOrder.forEach(key => {
            if (key && ALL_HOME_APPS.includes(key) && !hiddenSet.has(key) && !dockSet.has(key) && !homeApps.includes(key)) {
                homeApps.push(key);
            }
        });
        ALL_HOME_APPS.forEach(key => {
            if (!hiddenSet.has(key) && !dockSet.has(key) && !homeApps.includes(key)) {
                homeApps.push(key);
            }
        });

        localConfig.hiddenHomeApps = hiddenApps;
        localConfig.dockApps = dockApps;
        localConfig.homeAppOrder = homeApps;
        localConfig.homeAppSlots = homeApps.slice();
        return { homeApps, dockApps, hiddenApps };
    };

    // 主屏幕与底栏布局 V4 迁移：彻底去除主屏幕与底栏的重复应用（仅执行一次）
    let needPersistHomeMigration = false;
    if (!localConfig.homeLayoutV4Migrated) {
        if (!Array.isArray(localConfig.dockApps) || localConfig.dockApps.length === 0) {
            localConfig.dockApps = DEFAULT_DOCK_APPS.slice();
        }
        if (!Array.isArray(localConfig.hiddenHomeApps)) {
            localConfig.hiddenHomeApps = [];
        }
        normalizeHomeAndDockLayout();
        localConfig.homeLayoutV2Migrated = true;
        localConfig.homeLayoutV3Migrated = true;
        localConfig.homeLayoutV4Migrated = true;
        localConfig.tgHomeOrderMigrated = true;
        needPersistHomeMigration = true;
    } else {
        normalizeHomeAndDockLayout();
    }
    if (localConfig.subModelConfig && !localConfig.subModelConfig.writeToChatDefaultMigrated) {
        localConfig.subModelConfig.writeToChat = true;
        localConfig.subModelConfig.writeToChatDefaultMigrated = true;
        needPersistHomeMigration = true;
    }

    // ===== 按聊天隔离的记录（换聊天 / 开新聊天后重新记录） =====
    const CHAT_SCOPED_KEYS = [    
        'snapDeletedFriends', 'snapBlockedFriends', 'snapPermanentlyDeletedFriends', 'snapClearedThreads',
        'snapRecalledMsgIds', 'snapDeletedMsgIds', 'snapLocalSystemNotes', 'snapFriendNotes', 'snapReadMsgCounts', 'snapHandledFriendReqs', 'snapListenedVoiceIds',
        'igLikedIds', 'igViewedStoryIds', 'igAnonAlias', 'tinderLikedNames', 'tinderPassedNames', 'tinderDeletedMatches', 'tinderLikedMsgs', 'phoneContacts', 'phoneReadMissedCount', 'phoneContactNotes', 'phoneDeletedLogIds', 'phoneDeletedContacts',
        'tgLeftGroups', 'tgClearedGroups', 'tgDeletedMsgIds', 'tgRecalledMsgIds', 'tgReadMsgCounts', 'tgMutedGroups', 'tgGroupNotes', 'tgListenedVoiceIds',
        'subModelHistory'
    ];
    const CHAT_RECORD_PREFIX = 'st_ios18_phone_chat_records_v1::';

    const getCurrentChatKey = () => {
        try {
            const ctx = (hostWin.SillyTavern && typeof hostWin.SillyTavern.getContext === 'function') ? hostWin.SillyTavern.getContext() : null;
            if (ctx) {
                const chatId = typeof ctx.getCurrentChatId === 'function' ? ctx.getCurrentChatId() : ctx.chatId;
                const owner = ctx.groupId ? ('g_' + ctx.groupId) : ('c_' + (ctx.characterId !== undefined ? ctx.characterId : ''));
                if (chatId) return owner + '::' + chatId;
            }
            if (typeof hostWin.getCurrentChatId === 'function') {
                const cid = hostWin.getCurrentChatId();
                if (cid) return 'w::' + cid;
            }
        } catch (e) {}
        return 'default_chat';
    };

    let currentChatKey = getCurrentChatKey();

    const reloadChatScopedRecords = () => {
        currentChatKey = getCurrentChatKey();
        let chatSaved = {};
        try {
            const raw = localStorage.getItem(CHAT_RECORD_PREFIX + currentChatKey);
            if (raw) chatSaved = JSON.parse(raw) || {};
        } catch (e) { chatSaved = {}; }
        CHAT_SCOPED_KEYS.forEach(k => {
            localConfig[k] = (chatSaved[k] !== undefined)
                ? chatSaved[k]
                : JSON.parse(JSON.stringify(defaultLocalConfig[k]));
        });
    };

    const persistSplitConfig = () => {
        const globalPart = {};
        const chatPart = {};
        Object.keys(localConfig).forEach(k => {
            if (CHAT_SCOPED_KEYS.includes(k)) chatPart[k] = localConfig[k];
            else globalPart[k] = localConfig[k];
        });
        localStorage.setItem(STORAGE_KEY_STATE, JSON.stringify(globalPart));
        localStorage.setItem(CHAT_RECORD_PREFIX + currentChatKey, JSON.stringify(chatPart));
    };

    // 启动时读取当前聊天的专属记录（覆盖旧版本残留在全局配置中的记录字段）
    reloadChatScopedRecords();

    const saveLocalConfig = () => {
        try {
            persistSplitConfig();
        } catch (e) {}
    };
    if (needPersistHomeMigration) saveLocalConfig();

    // 4. 内存态聚合数据库（从酒馆聊天记录中实时提取汇总）
    let runtimeDB = {
        storyDate: '',
        storyTime: '',
        igPosts: [],     // { id, author, location, imgDesc, caption, likes, time, comments: [{author, text}] }
        igStories: [],   // { id, author, imgDesc, caption, time, isMine, isLatest }
        igAnons: [],     // { id, alias, content, tag, upvotes, time, comments: [{alias, text}] }
        snapFriendReqs: [], // [{ name, source, note, time, isLatest }]
        snapThreads: {}, // { "名字": { name, status, streak, messages: [{ id, sender, type, content, time }] } }
        tinderCards: [], // { name, age, distance, job, bio, photos: [], tags: [] }
        tinderMatches: {}, // { "名字": { name, matchedTime, messages: [{ sender, text, time }] } }
        phoneContacts: {}, // { "名字": { name, number, label } }
        phoneLogs: [],     // [{ id, name, type, time, detail }]
        phoneActiveCall: null, // { name, status, duration, lines: [{ sender, tone, text, isMine }] }
        phoneCallByContact: {}, // { "名字": { name, status, duration, lines: [] } }
        tgGroups: {} // { "groupId": { id, name, members: [], announcement, messages: [{ id, sender, type, content, time, isMine, isLatest }] } }
    };

    // 界面运行状态
    let uiState = {
        isPhoneOpen: false,    
        currentApp: 'home', // 'home' | 'ig' | 'snap' | 'tinder' | 'phone' | 'settings'
        igMode: 'feed',     // 'feed' | 'anon' | 'profile'   
        igProfileEditOpen: false,   
        igComposeOpen: false,
        igStoryComposeOpen: false,
        igActiveStoryAuthor: null,   // 当前正在查看的 IG 快拍作者名
        igActiveStoryIdx: 0,         // 当前查看该作者的第几条快拍
        igActiveCommentTarget: null, // { type: 'post'|'anon', id, author }
        snapActiveThread: null,      // 当前打开的 Snapchat 好友名称   
        snapAddFriendOpen: false,    // Snapchat 添加好友抽屉开关  
        snapMoreMenuOpen: false,
        snapCameraComposeOpen: false, // Snapchat 快拍描述填写抽屉开关    
        snapVoiceComposeOpen: false, // Snapchat 语音录制抽屉开关
        snapSelectMode: false,       // Snapchat 多选删除模式
        snapSelectThread: null,      // 多选模式所属会话 
        snapSelectedKeys: [],        // 已勾选条目 key
        snapScrollTop: null,         // 多选时保留滚动位置
        tinderTab: 'swipe',          // 'swipe' | 'matches'
        tinderActiveChat: null,      // 当前打开的 Tinder 私聊对象    
        tinderCardPhotoIdx: 0,       // 当前浏览的卡片照片索引   
        phoneTab: 'recents',         // 'recents' | 'contacts' | 'keypad' | 'voicemail'
        phoneActiveTarget: null,     // 当前正在进行的语音通话对象名   
        phoneCallStartAt: null,      // 当前通话开始时间戳（用于计算通话时长）
        phoneMuted: false,
        phoneSpeaker: true,  
        phoneAddContactOpen: false,   
        phoneKeypadInput: '', 
        phoneSelectMode: false,      // 电话通话记录/语音信箱批量删除模式
        phoneSelectedLogIds: [],     // 已勾选的通话记录/语音信箱 key
        phoneLogDetailModalId: null, // 当前查看的某次历史通话记录 ID
        tgActiveGroupId: null,       // 当前打开的 Telegram 群聊 ID
        tgCreateOpen: false,         // Telegram 新建群聊抽屉
        tgMoreMenuOpen: false,       // Telegram 群聊右上角更多菜单
        tgMembersModalOpen: false,   // Telegram 群信息与成员弹窗
        tgPhotoComposeOpen: false,   // Telegram 发送群图片描述抽屉
        tgVoiceComposeOpen: false,   // Telegram 群语音录制抽屉
        tgReplyTarget: null,         // Telegram 引用回复目标 { sender, content }
        voiceTranscriptOpenIds: [],  // 已展开语音转文字的消息 ID
        voiceSpeedMap: {},           // { msgId: 1 | 1.5 | 2 }
        tgSelectMode: false,         // Telegram 多选删除消息模式
        tgSelectGroupId: null,       // Telegram 多选模式所属群 ID
        tgSelectedKeys: [],          // Telegram 已勾选消息 ID 列表
        tgScrollTop: null,           // Telegram 多选时保留滚动位置
        avatarModalTarget: null,     // 当前正在修改头像的角色名或群聊名
        avatarModalIsGroup: false,   // 当前头像编辑弹窗是否为 Telegram 群聊头像
        snapNoteModalTarget: null,   // 当前正在修改 Snapchat 备注的好友名
        phoneNoteModalTarget: null,  // 当前正在修改电话备注的联系人名
        chatBgModal: null,           // { app: 'snap'|'tg', targetId, targetLabel } 聊天背景设置弹窗
        confirmModalConfig: null,    // { title, desc, confirmText, isDanger, onConfirm }
        subModelPanelExpanded: false,
        subModelFetchedModels: [],
        subModelBusy: false,
        imgGenPanelExpanded: false,
        imgGenFetchedModels: [],
        imgShowTextKeys: [],
        imgPreviewModal: null,
        imgTweakModal: null,
        igPostPhotoIdxMap: {},
        spotifyTab: 'player',         // 'player' | 'search' | 'library'
        spotifyLibraryFilter: 'all',  // 'all' | 'liked'
        spotifySearchQuery: '',
        spotifySearchResults: [],
        spotifySearchLoading: false,
        spotifySearchError: '',
        spotifyLyricsExpanded: false,
        spotifyVolumeOpen: false,
        mapsCategory: 'all',          // 'all' | 'starred' | 'campus' | 'offcampus' | 'town' | 'residential' | 'alder'
        mapsSearchQuery: '',
        mapsSelectedPlaceId: null,
        mapsSheetState: 'half',       // 'collapsed' | 'half' | 'full'
        mapsZoom: 1,
        mapsPanX: 0,
        mapsPanY: 0,
        mapsHoveredTip: '',
        campusTab: 'schedule',        // 'schedule' | 'news' | 'ranking'
        campusSelectedKey: '',
        campusRoleFilter: 'auto',     // 'auto' | 'student' | 'faculty'
        campusPastExpanded: false,
        notesTab: 'npc',              // 'npc' | 'free'
        notesSelectedNpc: '',
        notesSelectedFreeId: ''
    };

    // 5. 创建宿主挂载容器与 Shadow DOM
    const rootContainer = hostDoc.createElement('div');
    rootContainer.id = PHONE_WIDGET_ID;
    rootContainer.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;overflow:visible;z-index:5500;pointer-events:none;';
    hostDoc.body.appendChild(rootContainer);

    const shadow = rootContainer.attachShadow({ mode: 'open' });

    // 引入 FontAwesome 图标库
    const faLink = hostDoc.createElement('link');
    faLink.rel = 'stylesheet';
    faLink.href = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css';
    shadow.appendChild(faLink);

    // 6. 注入完整 CSS 样式系统 (遵循 CSS 变量规范与流式布局)
    const styleEl = hostDoc.createElement('style');
    styleEl.textContent = `
        :host {
            /* 基础色板与深浅色主题变量 */
            --ios-bg-primary: #f2f2f7;
            --ios-bg-secondary: #ffffff;
            --ios-bg-elevated: rgba(255, 255, 255, 0.85);
            --ios-text-primary: #111827;
            --ios-text-secondary: #6b7280;
            --ios-text-muted: #9ca3af;
            --ios-border: rgba(0, 0, 0, 0.08);
            --ios-glass: rgba(255, 255, 255, 0.68);
            --ios-glass-border: rgba(255, 255, 255, 0.45);

            /* 品牌强调色 */
            --accent-blue: #007aff;
            --accent-green: #34c759;
            --accent-red: #ff3b30;
            --accent-yellow: #ffcc00;
            --ig-gradient: linear-gradient(45deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%);
            --anon-bg: #070d19;    
            --anon-card: #0f172a;  
            --anon-accent: #3b82f6; 
            --snap-yellow: #fffc00;
            --snap-red: #f23c57;
            --snap-blue: #0eadff;
            --snap-purple: #9b51e0;
            --tinder-gradient: linear-gradient(135deg, #fd297b 0%, #ff5864 50%, #ff655b 100%);
            --tinder-pink: #fe3c72;
            --tinder-chat-bg: #ffffff;
            --tinder-bubble-other-bg: #eef0f4;
            --tinder-bubble-other-text: #111827;
            --tinder-bubble-me-bg: linear-gradient(135deg, #1b93ff 0%, #0a74f5 100%);
            --tinder-bubble-me-text: #ffffff;
            --tinder-chip-bg: rgba(254, 60, 114, 0.08);
            --tinder-chip-border: rgba(254, 60, 114, 0.24);
            --tinder-composer-bg: #f6f7f9;
            --tg-blue: #2aabee;
            --tg-blue-dark: #229ed9;
            --tg-gradient: linear-gradient(180deg, #37aee2 0%, #1e96c8 100%);
            --tg-bar-bg: #f7f8fa;
            --tg-bar-glass: rgba(247, 248, 250, 0.88);
            --tg-bar-border: rgba(15, 23, 42, 0.09);
            --tg-list-bg: #ffffff;
            --tg-list-hover: #f2f4f7;
            --tg-chat-bg: linear-gradient(150deg, #d7e8c9 0%, #c8e1cc 48%, #d9e9c7 100%);
            --tg-chat-pattern-opacity: 0.22;
            --tg-bubble-me-bg: linear-gradient(180deg, #effdde 0%, #e1f8cb 100%);
            --tg-bubble-me-tail: #e1f8cb;
            --tg-bubble-me-border: rgba(79, 174, 78, 0.18);
            --tg-bubble-me-text: #111827;
            --tg-bubble-me-meta: #4fae4e;
            --tg-bubble-me-quote-bar: #4fae4e;
            --tg-bubble-me-quote-bg: rgba(79, 174, 78, 0.13);
            --tg-bubble-me-accent: #4fae4e;
            --tg-bubble-me-wave: rgba(79, 174, 78, 0.34);
            --tg-bubble-other-bg: #ffffff;
            --tg-bubble-other-border: rgba(15, 23, 42, 0.06);
            --tg-bubble-other-text: #111827;
            --tg-bubble-other-meta: #8e98a4;
            --tg-bubble-shadow: 0 1px 2px rgba(15, 35, 52, 0.12);
            --tg-sys-bg: rgba(54, 92, 74, 0.34);
            --tg-sys-text: #ffffff;
            --tg-input-pill-bg: #ffffff;
            --tg-input-pill-border: rgba(15, 23, 42, 0.14);
            --tg-icon-muted: #7b8794;

            /* 排版与尺寸阶梯 */
            --font-sans: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, sans-serif;
            --font-mono: "SF Mono", Consolas, monospace;
            --fs-xs: clamp(10px, 2.8cqw, 11px);
            --fs-sm: clamp(12px, 3.2cqw, 13px);
            --fs-md: clamp(13px, 3.6cqw, 15px);
            --fs-lg: clamp(16px, 4.4cqw, 18px);
            --fs-xl: clamp(20px, 5.5cqw, 24px);

            /* 圆角与阴影 */
            --radius-sm: 10px;
            --radius-md: 16px;
            --radius-lg: 24px;
            --radius-shell: 48px;
            --shadow-shell: 0 25px 65px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255,255,255,0.12) inset;
            --shadow-card: 0 4px 16px rgba(0, 0, 0, 0.06);
            --shadow-float: 0 12px 32px rgba(0, 0, 0, 0.28);
            --transition-base: all 0.28s cubic-bezier(0.22, 1, 0.36, 1);

            all: initial;
            font-family: var(--font-sans);
        }

        *, *::before, *::after {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
            -webkit-tap-highlight-color: transparent;
        }

        /* 深色主题覆写 */
        .phone-shell.theme-dark {
            --ios-bg-primary: #000000;
            --ios-bg-secondary: #1c1c1e;
            --ios-bg-elevated: rgba(28, 28, 30, 0.88);
            --ios-text-primary: #f9fafb;
            --ios-text-secondary: #9ca3af;
            --ios-text-muted: #6b7280;
            --ios-border: rgba(255, 255, 255, 0.12);
            --ios-glass: rgba(30, 30, 34, 0.72);
            --ios-glass-border: rgba(255, 255, 255, 0.14);
            --shadow-card: 0 4px 20px rgba(0, 0, 0, 0.35);
            --tinder-chat-bg: #111318;
            --tinder-bubble-other-bg: #24262d;
            --tinder-bubble-other-text: #f3f4f6;
            --tinder-bubble-me-bg: linear-gradient(135deg, #1b8cff 0%, #0b6be0 100%);
            --tinder-bubble-me-text: #ffffff;
            --tinder-chip-bg: rgba(254, 60, 114, 0.16);
            --tinder-chip-border: rgba(254, 60, 114, 0.34);
            --tinder-composer-bg: #1c1e24;
            --tg-bar-bg: #17212b;
            --tg-bar-glass: rgba(23, 33, 43, 0.9);
            --tg-bar-border: rgba(255, 255, 255, 0.07);
            --tg-list-bg: #17212b;
            --tg-list-hover: #202b36;
            --tg-chat-bg: linear-gradient(160deg, #0e1621 0%, #101b29 52%, #0c141f 100%);
            --tg-chat-pattern-opacity: 0.12;
            --tg-bubble-me-bg: linear-gradient(180deg, #2f5b87 0%, #2b5278 100%);
            --tg-bubble-me-tail: #2b5278;
            --tg-bubble-me-border: rgba(120, 185, 240, 0.16);
            --tg-bubble-me-text: #f8fafc;
            --tg-bubble-me-meta: #7db8ec;
            --tg-bubble-me-quote-bar: #6ab3f3;
            --tg-bubble-me-quote-bg: rgba(106, 179, 243, 0.16);
            --tg-bubble-me-accent: #6ab3f3;
            --tg-bubble-me-wave: rgba(255, 255, 255, 0.28);
            --tg-bubble-other-bg: #182533;
            --tg-bubble-other-border: rgba(255, 255, 255, 0.05);
            --tg-bubble-other-text: #f1f5f9;
            --tg-bubble-other-meta: #7e92a6;
            --tg-bubble-shadow: 0 1px 3px rgba(0, 0, 0, 0.34);
            --tg-sys-bg: rgba(24, 37, 51, 0.78);
            --tg-sys-text: #e2ecf5;
            --tg-input-pill-bg: #0e1621;
            --tg-input-pill-border: rgba(255, 255, 255, 0.1);
            --tg-icon-muted: #7f91a4;
        }

        /* 悬浮小手机按钮（图标 / 纯文字 / 纯图片，无边框，其余区域保持 100% 透明） */
        .floating-orb {
            --orb-fg: #1f2937;
            --orb-screen-fill: rgba(255, 255, 255, 0.72);
            --orb-icon-shadow: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.22));
            --orb-opacity: 1;
            position: fixed;
            width: 52px;
            height: 52px;
            background: transparent;
            border: none;
            box-shadow: none;
            display: flex;
            align-items: center;
            justify-content: center;
            color: var(--orb-fg);
            opacity: var(--orb-opacity, 1);
            cursor: grab;
            pointer-events: auto;
            user-select: none;
            touch-action: none;
            overflow: visible;
            transition: transform 0.22s cubic-bezier(0.25, 0.8, 0.25, 1), opacity 0.22s ease, color 0.22s ease;
            z-index: 5510;
        }
        .floating-orb.theme-dark.orb-mode-icon,
        .floating-orb.theme-dark.orb-mode-emoji,
        .phone-shell.theme-dark .orb-preview-node.orb-mode-icon,
        .phone-shell.theme-dark .orb-preview-node.orb-mode-emoji {
            --orb-fg: #f3f4f6;
            --orb-screen-fill: rgba(24, 24, 28, 0.55);
            --orb-icon-shadow: drop-shadow(0 2px 8px rgba(0, 0, 0, 0.55));
        }
        .floating-orb:hover {
            transform: translateY(-2px) scale(1.06);
        }
        .floating-orb.orb-mode-icon.orb-color-auto:hover {
            color: var(--accent-blue);
        }
        .floating-orb:active {
            cursor: grabbing;
            transform: scale(0.92);
        }
        .floating-orb.dragging {
            transition: none;
            cursor: grabbing;
            transform: scale(1.05);
        }
        .floating-orb.hidden {
            opacity: 0 !important;
            pointer-events: none;
            transform: scale(0.65);
        }
        .floating-orb.force-hidden {
            display: none !important;
            pointer-events: none !important;
        }
        .orb-visual {
            width: 100%;
            height: 100%;
            display: flex;
            align-items: center;
            justify-content: center;
            position: relative;
            background: transparent;
            border: none;
            box-shadow: none;
            pointer-events: none;
            user-select: none;
            box-sizing: border-box;
        }
        .orb-visual.mode-icon,
        .orb-visual.mode-emoji {
            background: transparent;
            border: none;
            box-shadow: none;
            border-radius: 0;
            overflow: visible;
        }
        .orb-visual.mode-image {
            background: transparent;
            border: none;
            box-shadow: none;
            border-radius: 0;
            overflow: visible;
        }
        .orb-visual.mode-image.shape-circle {
            border-radius: 50%;
            overflow: hidden;
        }
        .orb-visual.mode-image.shape-squircle {
            border-radius: 26%;
            overflow: hidden;
        }
        .orb-phone-svg {
            width: 77%;
            height: 77%;
            display: block;
            pointer-events: none;
            filter: var(--orb-icon-shadow);
            transition: var(--transition-base);
        }
        .floating-orb:hover .orb-phone-svg {
            transform: scale(1.04);
        }
        .orb-custom-emoji {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 100%;
            height: 100%;
            line-height: 1;
            font-weight: 700;
            white-space: nowrap;
            text-shadow: 0 1px 4px rgba(0, 0, 0, 0.22);
            background: transparent;
            border: none;
            box-shadow: none;
            filter: none;
            pointer-events: none;
            user-select: none;
        }
        .orb-custom-img {
            width: 100%;
            height: 100%;
            object-fit: contain;
            display: block;
            background: transparent;
            border: none;
            box-shadow: none;
            filter: none;
            pointer-events: none;
            user-select: none;
            -webkit-user-drag: none;
        }
        .orb-visual.mode-image.shape-circle .orb-custom-img,
        .orb-visual.mode-image.shape-squircle .orb-custom-img {
            object-fit: cover;
        }
        .orb-badge {
            position: absolute;
            top: 0;
            right: 0;
            min-width: 18px;
            height: 18px;
            padding: 0 5px;
            border-radius: 999px;
            background: var(--accent-red);
            color: #ffffff;
            font-size: 10px;
            font-weight: 700;
            display: none;
            align-items: center;
            justify-content: center;
            border: none;
            box-shadow: 0 2px 6px rgba(255, 59, 48, 0.45);
            pointer-events: none;
            z-index: 2;
        }
        .orb-badge.show {
            display: flex;
        }

        /* iOS 手机外壳主容器（随设备屏幕高度自适配，优先压缩主页留白） */
        .phone-shell {
            position: fixed;
            width: clamp(296px, 94vw, 386px);
            height: min(720px, calc(100vh - 20px));
            height: min(720px, calc(100dvh - 20px));
            max-height: calc(100vh - 12px);
            max-height: calc(100dvh - 12px);
            min-height: 0;
            background: #141417;
            border-radius: var(--radius-shell);
            padding: 12px;
            box-shadow: var(--shadow-shell);
            pointer-events: none;
            opacity: 0;
            transform: scale(0.88) translateY(30px);
            transition: opacity 0.32s cubic-bezier(0.22, 1, 0.36, 1), transform 0.32s cubic-bezier(0.22, 1, 0.36, 1);
            z-index: 5520;
            container-type: inline-size;
            display: flex;
            flex-direction: column;
        }

        /* 较矮屏幕紧凑适配：收缩外壳留白与主屏幕冗余间距 */
        .phone-shell.compact-height {
            padding: 8px;
            border-radius: 36px;
        }
        .phone-shell.compact-height::before {
            border-radius: 36px;
        }
        .phone-shell.compact-height .phone-screen {
            border-radius: 30px;
        }
        .phone-shell.compact-height .status-header {
            height: 38px;
            padding: 0 18px;
        }
        .phone-shell.compact-height .dynamic-island {
            top: 7px;
            height: 24px;
            min-width: 86px;
        }
        .phone-shell.compact-height .home-bar-wrap {
            height: 16px;
        }
        .phone-shell.compact-height .home-screen {
            padding: 10px 16px 10px;
            gap: 8px;
        }
        .phone-shell.compact-height .ios-widget-clock {
            padding: 11px 14px;
            border-radius: 18px;
        }
        .phone-shell.compact-height .widget-clock-big {
            font-size: 28px;
        }
        .phone-shell.compact-height .app-grid {
            margin-top: 12px;
            gap: 8px 8px;
            grid-auto-rows: minmax(66px, auto);
        }
        .phone-shell.compact-height .app-slot {
            min-height: 66px;
        }
        .phone-shell.compact-height .app-squircle {
            width: 50px;
            height: 50px;
            border-radius: 13px;
            font-size: 24px;
        }
        .phone-shell.compact-height .ios-dock {
            padding: 8px 10px;
            border-radius: 22px;
            min-height: 68px;
        }
        .phone-shell.compact-height .ios-dock .app-squircle {
            width: 46px;
            height: 46px;
            border-radius: 12px;
            font-size: 22px;
        }
        .phone-shell.compact-height .dock-empty-slot {
            width: 46px;
            height: 46px;
            border-radius: 12px;
        }
        .phone-shell.compact-height .home-trash-zone {
            bottom: calc(100% + 8px);
            padding: 8px 16px;
            font-size: 12px;
        }
        .phone-shell.compact-height .tinder-deck-stage {
            padding: 10px;
        }
        .phone-shell.compact-height .tinder-controls {
            padding-top: 10px;
            gap: 16px;
        }
        .phone-shell.compact-height .tinder-circle-btn {
            width: 46px;
            height: 46px;
            font-size: 20px;
        }
        .phone-shell.compact-height .keypad-grid {
            gap: 8px 14px;
            padding: 6px 24px;
        }
        .phone-shell.compact-height .keypad-btn {
            height: 44px;
        }

        /* 超矮视口兜底（如小屏手机、横屏或弹起输入法） */
        .phone-shell.ultra-compact {
            padding: 6px;
            border-radius: 28px;
        }
        .phone-shell.ultra-compact::before {
            border-radius: 28px;
        }
        .phone-shell.ultra-compact .phone-screen {
            border-radius: 23px;
        }
        .phone-shell.ultra-compact .home-screen {
            padding: 8px 14px 8px;
            gap: 6px;
        }
        .phone-shell.ultra-compact .ios-widget-clock {
            padding: 9px 12px;
        }
        .phone-shell.ultra-compact .widget-clock-big {
            font-size: 24px;
        }
        .phone-shell.ultra-compact .app-grid {
            margin-top: 8px;
            gap: 6px 6px;
            grid-auto-rows: minmax(58px, auto);
        }
        .phone-shell.ultra-compact .app-slot {
            min-height: 58px;
        }
        .phone-shell.ultra-compact .app-squircle {
            width: 44px;
            height: 44px;
            border-radius: 11px;
            font-size: 21px;
        }
        .phone-shell.ultra-compact .ios-dock {
            padding: 6px 8px;
            border-radius: 18px;
            min-height: 58px;
        }
        .phone-shell.ultra-compact .ios-dock .app-squircle {
            width: 40px;
            height: 40px;
            font-size: 19px;
        }
        .phone-shell.ultra-compact .dock-empty-slot {
            width: 40px;
            height: 40px;
            border-radius: 10px;
        }
        .phone-shell.ultra-compact .home-trash-zone {
            bottom: calc(100% + 6px);
            padding: 7px 14px;
            font-size: 11.5px;
        }
        .phone-shell.open {
            opacity: 1;
            pointer-events: auto;
            transform: scale(1) translateY(0);
        }
        .phone-shell.dragging {
            transition: none;
        }

        /* 钛金属外框高光装饰 */
        .phone-shell::before {
            content: '';
            position: absolute;
            inset: 0;
            border-radius: var(--radius-shell);
            padding: 2px;
            background: linear-gradient(145deg, rgba(255,255,255,0.35), rgba(255,255,255,0.05) 40%, rgba(0,0,0,0.4) 80%, rgba(255,255,255,0.2));
            -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
            -webkit-mask-composite: xor;
            mask-composite: exclude;
            pointer-events: none;
        }

        /* 手机内屏 */
        .phone-screen {
            position: relative;
            width: 100%;
            height: 100%;
            border-radius: 38px;
            overflow: hidden;
            background: var(--ios-bg-primary);
            color: var(--ios-text-primary);
            display: flex;
            flex-direction: column;
            transition: background 0.3s ease, color 0.3s ease;
        }

        /* 截屏闪光特效层 */
        .screenshot-flash {
            position: absolute;
            inset: 0;
            background: #ffffff;
            opacity: 0;
            pointer-events: none;
            z-index: 999;
            transition: opacity 0.4s ease;
        }
        .screenshot-flash.active {
            opacity: 0.92;
            transition: none;
        }

        /* 壁纸层（默认绑定日间与夜间壁纸） */
        .wallpaper-layer {
            position: absolute;
            inset: 0;
            background-image: url('https://img.baibai.cv/f/Xeb2Ud/%E9%A3%9E%E9%B8%9F.jpg');
            background-size: cover;    
            background-position: center;
            transition: transform 0.4s ease, filter 0.4s ease, opacity 0.25s ease;
            z-index: 0;
        }
        .phone-shell.theme-dark .wallpaper-layer {
            background-image: url('https://img.baibai.cv/f/oYLQtO/%E9%9B%A8%E5%A4%9C%E9%9C%93%E8%99%B9.png');
        }
        .phone-screen:not(.on-home) .wallpaper-layer {
            opacity: 0;
            pointer-events: none;
        }

        /* 全屏沉浸式聊天背景层（仅 Snapchat 与 Telegram 聊天内页激活） */
        .chat-bg-layer {
            position: absolute;
            inset: 0;
            background-size: cover;
            background-position: center;
            background-repeat: no-repeat;
            opacity: 0;
            pointer-events: none;
            transition: opacity 0.28s ease;
            z-index: 1;
        }
        .chat-bg-layer.active {
            opacity: 1;
        }
        .chat-bg-layer::after {
            content: '';
            position: absolute;
            inset: 0;
            background: linear-gradient(180deg, rgba(0, 0, 0, 0.24) 0%, rgba(0, 0, 0, 0.12) 26%, rgba(0, 0, 0, 0.12) 74%, rgba(0, 0, 0, 0.26) 100%);
            transition: background 0.28s ease;
        }
        .phone-screen.has-chat-bg.chat-bg-on-light .chat-bg-layer::after {
            background: linear-gradient(180deg, rgba(255, 255, 255, 0.28) 0%, rgba(255, 255, 255, 0.12) 26%, rgba(255, 255, 255, 0.10) 74%, rgba(255, 255, 255, 0.24) 100%);
        }

        /* 沉浸式聊天背景：顶部状态栏与底部 Home 横条均保持完全透明，文字随壁纸明暗自适应 */
        .phone-screen.has-chat-bg .status-header {
            background: transparent;
            backdrop-filter: none;
            -webkit-backdrop-filter: none;
        }
        .phone-screen.has-chat-bg.chat-bg-on-dark .status-header {
            background: transparent;
            color: #ffffff;
            text-shadow: 0 1px 4px rgba(0, 0, 0, 0.42);
        }
        .phone-screen.has-chat-bg.chat-bg-on-light .status-header {
            background: transparent;
            color: #111827;
            text-shadow: 0 1px 3px rgba(255, 255, 255, 0.6);
        }
        .phone-screen.has-chat-bg .home-bar-wrap {
            background: transparent;
            backdrop-filter: none;
            -webkit-backdrop-filter: none;
        }
        .phone-screen.has-chat-bg.chat-bg-on-dark .home-bar-wrap {
            background: transparent;
        }
        .phone-screen.has-chat-bg.chat-bg-on-dark .home-bar-pill {
            background: #ffffff;
            opacity: 0.72;
        }
        .phone-screen.has-chat-bg.chat-bg-on-light .home-bar-wrap {
            background: transparent;
        }
        .phone-screen.has-chat-bg.chat-bg-on-light .home-bar-pill {
            background: #111827;
            opacity: 0.42;
        }

        /* 沉浸式聊天背景：Snapchat 聊天内页顶部与底部保持一致的完全透明悬浮状态 */
        .phone-screen.has-chat-bg .snap-container {
            background: transparent;
        }
        .phone-screen.has-chat-bg .snap-header {
            background: transparent;
            border-bottom-color: transparent;
            backdrop-filter: none;
            -webkit-backdrop-filter: none;
        }
        .phone-screen.has-chat-bg.chat-bg-on-dark .snap-header {
            background: transparent;
            border-bottom-color: transparent;
            color: #ffffff;
            text-shadow: 0 1px 4px rgba(0, 0, 0, 0.42);
            --ios-text-primary: #ffffff;
            --ios-text-secondary: rgba(255, 255, 255, 0.86);
            --ios-text-muted: rgba(255, 255, 255, 0.76);
            --ios-border: rgba(255, 255, 255, 0.24);
            --ios-bg-primary: rgba(15, 23, 42, 0.36);
        }
        .phone-screen.has-chat-bg.chat-bg-on-light .snap-header {
            background: transparent;
            border-bottom-color: transparent;
            color: #111827;
            text-shadow: 0 1px 3px rgba(255, 255, 255, 0.6);
            --ios-text-primary: #111827;
            --ios-text-secondary: rgba(17, 24, 39, 0.78);
            --ios-text-muted: rgba(17, 24, 39, 0.62);
            --ios-border: rgba(17, 24, 39, 0.16);
            --ios-bg-primary: rgba(255, 255, 255, 0.56);
        }
        .phone-screen.has-chat-bg.chat-bg-on-dark .snap-container .snap-camera-btn {
            background: rgba(15, 23, 42, 0.42);
            color: #ffffff;
            border-color: rgba(255, 255, 255, 0.22);
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
        }
        .phone-screen.has-chat-bg.chat-bg-on-light .snap-container .snap-camera-btn {
            background: rgba(255, 255, 255, 0.62);
            color: #111827;
            border-color: rgba(17, 24, 39, 0.14);
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
        }
        .phone-screen.has-chat-bg .snap-msg-card {
            background: rgba(255, 255, 255, 0.72);
            backdrop-filter: blur(12px) saturate(145%);
            -webkit-backdrop-filter: blur(12px) saturate(145%);
            box-shadow: 0 2px 10px rgba(0, 0, 0, 0.12);
        }
        .phone-screen.has-chat-bg .snap-msg-card.is-me {
            background: linear-gradient(135deg, rgba(255, 242, 245, 0.76), rgba(246, 240, 255, 0.76));
        }
        .phone-shell.theme-dark .phone-screen.has-chat-bg .snap-msg-card {
            background: rgba(20, 22, 28, 0.70);
        }
        .phone-shell.theme-dark .phone-screen.has-chat-bg .snap-msg-card.is-me {
            background: linear-gradient(135deg, rgba(64, 24, 36, 0.74), rgba(45, 28, 66, 0.74));
        }
        .phone-screen.has-chat-bg .snap-sys-notice {
            background: rgba(15, 23, 42, 0.52);
            color: #ffffff;
            border-color: rgba(255, 255, 255, 0.16);
            backdrop-filter: blur(10px);
            -webkit-backdrop-filter: blur(10px);
        }
        .phone-screen.has-chat-bg .snap-container .bottom-composer {
            background: transparent;
            border-top-color: transparent;
            backdrop-filter: none;
            -webkit-backdrop-filter: none;
        }
        .phone-screen.has-chat-bg .snap-compose-sheet,
        .phone-screen.has-chat-bg .snap-select-bar {
            backdrop-filter: blur(18px) saturate(160%);
            -webkit-backdrop-filter: blur(18px) saturate(160%);
        }
        .phone-screen.has-chat-bg.chat-bg-on-dark .snap-compose-sheet,
        .phone-screen.has-chat-bg.chat-bg-on-dark .snap-select-bar {
            background: rgba(15, 23, 42, 0.32);
            border-top-color: rgba(255, 255, 255, 0.16);
            color: #ffffff;
            --ios-text-primary: #ffffff;
            --ios-text-secondary: rgba(255, 255, 255, 0.8);
            --ios-border: rgba(255, 255, 255, 0.22);
        }
        .phone-screen.has-chat-bg.chat-bg-on-light .snap-compose-sheet,
        .phone-screen.has-chat-bg.chat-bg-on-light .snap-select-bar {
            background: rgba(255, 255, 255, 0.42);
            border-top-color: rgba(17, 24, 39, 0.12);
            color: #111827;
            --ios-text-primary: #111827;
            --ios-text-secondary: rgba(17, 24, 39, 0.72);
            --ios-border: rgba(17, 24, 39, 0.15);
        }
        .phone-screen.has-chat-bg.chat-bg-on-dark .snap-container .composer-input,
        .phone-screen.has-chat-bg.chat-bg-on-dark .snap-compose-sheet .modal-input {
            background: rgba(15, 23, 42, 0.30);
            border-color: rgba(255, 255, 255, 0.24);
            color: #ffffff;
            backdrop-filter: blur(18px) saturate(160%);
            -webkit-backdrop-filter: blur(18px) saturate(160%);
            box-shadow: 0 2px 10px rgba(0, 0, 0, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.14);
        }
        .phone-screen.has-chat-bg.chat-bg-on-dark .snap-container .composer-input::placeholder,
        .phone-screen.has-chat-bg.chat-bg-on-dark .snap-compose-sheet .modal-input::placeholder {
            color: rgba(255, 255, 255, 0.72);
        }
        .phone-screen.has-chat-bg.chat-bg-on-light .snap-container .composer-input,
        .phone-screen.has-chat-bg.chat-bg-on-light .snap-compose-sheet .modal-input {
            background: rgba(255, 255, 255, 0.40);
            border-color: rgba(17, 24, 39, 0.16);
            color: #111827;
            backdrop-filter: blur(18px) saturate(160%);
            -webkit-backdrop-filter: blur(18px) saturate(160%);
            box-shadow: 0 2px 10px rgba(0, 0, 0, 0.06), inset 0 1px 0 rgba(255, 255, 255, 0.58);
        }
        .phone-screen.has-chat-bg.chat-bg-on-light .snap-container .composer-input::placeholder,
        .phone-screen.has-chat-bg.chat-bg-on-light .snap-compose-sheet .modal-input::placeholder {
            color: rgba(17, 24, 39, 0.56);
        }

        /* 沉浸式聊天背景：Telegram 群聊内页顶部与底部保持一致的完全透明悬浮状态 */
        .phone-screen.has-chat-bg .tg-container,
        .phone-screen.has-chat-bg .tg-chat-stage {
            background: transparent;
        }
        .phone-screen.has-chat-bg .tg-chat-stage::before {
            opacity: 0;
        }
        .phone-screen.has-chat-bg .tg-header {
            background: transparent;
            border-bottom-color: transparent;
            backdrop-filter: none;
            -webkit-backdrop-filter: none;
        }
        .phone-screen.has-chat-bg.chat-bg-on-dark .tg-header {
            background: transparent;
            border-bottom-color: transparent;
            color: #ffffff;
            text-shadow: 0 1px 4px rgba(0, 0, 0, 0.42);
            --ios-text-primary: #ffffff;
            --ios-text-secondary: rgba(255, 255, 255, 0.86);
            --ios-text-muted: rgba(255, 255, 255, 0.76);
            --tg-blue: #ffffff;
            --tg-icon-muted: rgba(255, 255, 255, 0.86);
            --tg-bar-border: transparent;
        }
        .phone-screen.has-chat-bg.chat-bg-on-light .tg-header {
            background: transparent;
            border-bottom-color: transparent;
            color: #111827;
            text-shadow: 0 1px 3px rgba(255, 255, 255, 0.6);
            --ios-text-primary: #111827;
            --ios-text-secondary: rgba(17, 24, 39, 0.78);
            --ios-text-muted: rgba(17, 24, 39, 0.62);
            --tg-blue: #007aff;
            --tg-icon-muted: rgba(17, 24, 39, 0.72);
            --tg-bar-border: transparent;
        }
        .phone-screen.has-chat-bg.chat-bg-on-dark .tg-announce-bar {
            background: rgba(15, 23, 42, 0.28);
            border-color: rgba(255, 255, 255, 0.2);
            color: #ffffff;
            --ios-text-primary: #ffffff;
            --ios-text-secondary: rgba(255, 255, 255, 0.84);
            --tg-blue: #7dd3fc;
            --tg-icon-muted: rgba(255, 255, 255, 0.8);
        }
        .phone-screen.has-chat-bg.chat-bg-on-light .tg-announce-bar {
            background: rgba(255, 255, 255, 0.42);
            border-color: rgba(17, 24, 39, 0.14);
            color: #111827;
            --ios-text-primary: #111827;
            --ios-text-secondary: rgba(17, 24, 39, 0.74);
            --tg-blue: #007aff;
            --tg-icon-muted: rgba(17, 24, 39, 0.68);
        }
        .phone-screen.has-chat-bg .tg-composer {
            background: transparent;
            border-top-color: transparent;
            backdrop-filter: none;
            -webkit-backdrop-filter: none;
        }
        .phone-screen.has-chat-bg.chat-bg-on-dark .tg-reply-preview-bar,
        .phone-screen.has-chat-bg.chat-bg-on-dark .tg-compose-drawer {
            background: rgba(15, 23, 42, 0.32);
            border-top-color: rgba(255, 255, 255, 0.16);
            color: #ffffff;
            --ios-text-primary: #ffffff;
            --ios-text-secondary: rgba(255, 255, 255, 0.8);
            --ios-text-muted: rgba(255, 255, 255, 0.72);
            --ios-border: rgba(255, 255, 255, 0.22);
            --tg-blue: #7dd3fc;
        }
        .phone-screen.has-chat-bg.chat-bg-on-light .tg-reply-preview-bar,
        .phone-screen.has-chat-bg.chat-bg-on-light .tg-compose-drawer {
            background: rgba(255, 255, 255, 0.42);
            border-top-color: rgba(17, 24, 39, 0.12);
            color: #111827;
            --ios-text-primary: #111827;
            --ios-text-secondary: rgba(17, 24, 39, 0.72);
            --ios-text-muted: rgba(17, 24, 39, 0.56);
            --ios-border: rgba(17, 24, 39, 0.15);
            --tg-blue: #007aff;
        }
        .phone-screen.has-chat-bg.chat-bg-on-dark .tg-input-pill,
        .phone-screen.has-chat-bg.chat-bg-on-dark .tg-compose-drawer .modal-input {
            background: rgba(15, 23, 42, 0.30);
            border-color: rgba(255, 255, 255, 0.24);
            color: #ffffff;
            backdrop-filter: blur(18px) saturate(160%);
            -webkit-backdrop-filter: blur(18px) saturate(160%);
            box-shadow: 0 2px 10px rgba(0, 0, 0, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.14);
        }
        .phone-screen.has-chat-bg.chat-bg-on-dark .tg-input-field {
            color: #ffffff;
        }
        .phone-screen.has-chat-bg.chat-bg-on-dark .tg-input-field::placeholder,
        .phone-screen.has-chat-bg.chat-bg-on-dark .tg-compose-drawer .modal-input::placeholder {
            color: rgba(255, 255, 255, 0.72);
        }
        .phone-screen.has-chat-bg.chat-bg-on-dark .tg-mic-inline-btn {
            color: rgba(255, 255, 255, 0.86);
        }
        .phone-screen.has-chat-bg.chat-bg-on-dark .tg-attach-btn {
            background: rgba(15, 23, 42, 0.48);
            color: #ffffff;
            border: 1px solid rgba(255, 255, 255, 0.2);
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
        }
        .phone-screen.has-chat-bg.chat-bg-on-light .tg-input-pill,
        .phone-screen.has-chat-bg.chat-bg-on-light .tg-compose-drawer .modal-input {
            background: rgba(255, 255, 255, 0.40);
            border-color: rgba(17, 24, 39, 0.16);
            color: #111827;
            backdrop-filter: blur(18px) saturate(160%);
            -webkit-backdrop-filter: blur(18px) saturate(160%);
            box-shadow: 0 2px 10px rgba(0, 0, 0, 0.06), inset 0 1px 0 rgba(255, 255, 255, 0.58);
        }
        .phone-screen.has-chat-bg.chat-bg-on-light .tg-input-field {
            color: #111827;
        }
        .phone-screen.has-chat-bg.chat-bg-on-light .tg-input-field::placeholder,
        .phone-screen.has-chat-bg.chat-bg-on-light .tg-compose-drawer .modal-input::placeholder {
            color: rgba(17, 24, 39, 0.56);
        }
        .phone-screen.has-chat-bg.chat-bg-on-light .tg-mic-inline-btn {
            color: rgba(17, 24, 39, 0.72);
        }
        .phone-screen.has-chat-bg.chat-bg-on-light .tg-attach-btn {
            background: rgba(255, 255, 255, 0.68);
            color: #111827;
            border: 1px solid rgba(17, 24, 39, 0.14);
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
        }
        .phone-screen.has-chat-bg .tg-bubble {
            backdrop-filter: blur(12px) saturate(140%);
            -webkit-backdrop-filter: blur(12px) saturate(140%);
            box-shadow: 0 2px 10px rgba(0, 0, 0, 0.16);
        }
        .phone-screen.has-chat-bg .tg-msg-row.is-other .tg-bubble {
            background: rgba(255, 255, 255, 0.76);
            border-color: rgba(255, 255, 255, 0.42);
            margin-left: 0;
        }
        .phone-screen.has-chat-bg .tg-msg-row.is-me .tg-bubble {
            background: linear-gradient(180deg, rgba(239, 253, 222, 0.80) 0%, rgba(225, 248, 203, 0.78) 100%);
            border-color: rgba(79, 174, 78, 0.24);
            margin-right: 0;
        }
        .phone-shell.theme-dark .phone-screen.has-chat-bg .tg-msg-row.is-other .tg-bubble {
            background: rgba(24, 37, 51, 0.74);
            border-color: rgba(255, 255, 255, 0.10);
        }
        .phone-shell.theme-dark .phone-screen.has-chat-bg .tg-msg-row.is-me .tg-bubble {
            background: linear-gradient(180deg, rgba(47, 91, 135, 0.78) 0%, rgba(43, 82, 120, 0.76) 100%);
            border-color: rgba(120, 185, 240, 0.22);
        }
        .phone-screen.has-chat-bg .tg-msg-row .tg-bubble::after {
            display: none;
        }

        /* 聊天背景设置弹窗预览卡片 */
        .chat-bg-preview {
            height: 82px;
            border-radius: var(--radius-md);
            border: 1px solid var(--ios-border);
            background: var(--ios-bg-primary);
            background-size: cover;
            background-position: center;
            position: relative;
            overflow: hidden;
            display: flex;
            align-items: flex-end;
            justify-content: space-between;
            padding: 8px 10px;
        }
        .chat-bg-preview::before {
            content: '';
            position: absolute;
            inset: 0;
            background: linear-gradient(180deg, rgba(0, 0, 0, 0.12), rgba(0, 0, 0, 0.42));
            pointer-events: none;
        }
        .chat-bg-preview.is-empty::before {
            display: none;
        }
        .chat-bg-preview-pill {
            position: relative;
            z-index: 2;
            padding: 3px 9px;
            border-radius: 999px;
            background: rgba(15, 23, 42, 0.62);
            color: #ffffff;
            font-size: var(--fs-xs);
            font-weight: 700;
            backdrop-filter: blur(8px);
            -webkit-backdrop-filter: blur(8px);
        }
        .chat-bg-input-row {
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .chat-bg-clear-btn {
            width: 30px;
            height: 30px;
            border-radius: var(--radius-sm);
            border: 1px solid var(--ios-border);
            background: var(--ios-bg-primary);
            color: var(--ios-text-secondary);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
            transition: var(--transition-base);
        }
        .chat-bg-clear-btn:hover {
            color: var(--accent-red);
            border-color: var(--accent-red);
        }
        .chat-bg-clear-btn:active {
            transform: scale(0.92);
        }
        .wallpaper-layer.preset-aurora {
            background: radial-gradient(circle at 20% 20%, #a855f7 0%, transparent 45%),
                        radial-gradient(circle at 80% 30%, #3b82f6 0%, transparent 50%),
                        radial-gradient(circle at 50% 80%, #ec4899 0%, transparent 55%),
                        linear-gradient(160deg, #0f172a 0%, #1e1b4b 50%, #311042 100%);
        }
        .wallpaper-layer.preset-sunset {
            background: linear-gradient(165deg, #ff6b6b 0%, #f06595 35%, #cc5de8 70%, #5c7cfa 100%);
        }
        .wallpaper-layer.preset-cyber {
            background: radial-gradient(circle at 75% 15%, #00f5d4 0%, transparent 40%),
                        radial-gradient(circle at 20% 85%, #f15bb5 0%, transparent 45%),
                        linear-gradient(180deg, #090d16 0%, #121829 100%);
        }
        .wallpaper-layer.preset-minimal {
            background: linear-gradient(145deg, #cbd5e1 0%, #94a3b8 50%, #475569 100%);
        }

        /* 顶部状态栏与灵动岛 (支持拖拽手机位置，进入软件后自适应软件顶栏配色) */
        .status-header {
            position: relative;
            height: 46px;
            padding: 0 22px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            z-index: 100;
            cursor: move;
            user-select: none;
            flex-shrink: 0;
            background: var(--ios-bg-secondary);
            color: var(--ios-text-primary);
            transition: background 0.3s ease, color 0.3s ease;
        }
        .phone-screen.on-home .status-header {
            background: transparent;
            color: #ffffff;
        }
        .phone-screen.in-anon .status-header {
            background: var(--ios-bg-secondary);    
            color: var(--ios-text-primary);
        }
        .phone-screen.in-call .status-header {
            background: #0f172a;
            color: #ffffff;
        }
        .phone-screen.in-tg .status-header {
            background: var(--tg-bar-bg);
            color: var(--ios-text-primary);
        }
        .phone-screen.in-spotify .status-header {
            background: #121212;
            color: #ffffff;
        }
        .phone-screen.in-maps .status-header,
        .phone-screen.in-campus .status-header,
        .phone-screen.in-notes .status-header,
        .phone-screen.in-campus-card .status-header {
            background: var(--ios-bg-secondary);
            color: var(--ios-text-primary);
        }
        /* Telegram 与 Snapchat 聊天内页：默认状态下顶部状态栏与底部 Home 条同样透明无断层 */
        .phone-screen.in-tg-chat {
            background: var(--tg-chat-bg);
        }
        .phone-screen.in-tg-chat::before {
            content: '';
            position: absolute;
            inset: 0;
            pointer-events: none;
            opacity: var(--tg-chat-pattern-opacity);
            background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 120 120' fill='none' stroke='%232e5b49' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M16 24l18-7-6 18-4-7-8-4z'/%3E%3Ccircle cx='86' cy='22' r='7'/%3E%3Cpath d='M82 22h8M86 18v8'/%3E%3Cpath d='M48 56c0-5 4-9 9-9s9 4 9 9-4 9-9 9h-9v-9z'/%3E%3Cpath d='M18 88c0-6 5-10 11-10 4 0 8 2 9 6 3 0 6 3 6 6s-3 6-6 6H23c-3 0-5-3-5-8z'/%3E%3Cpath d='M86 78l4 8 9 1-7 6 2 9-8-4-8 4 2-9-7-6 9-1 4-8z'/%3E%3Ccircle cx='56' cy='18' r='2.5'/%3E%3Ccircle cx='104' cy='54' r='2.5'/%3E%3Ccircle cx='62' cy='102' r='2.5'/%3E%3C/svg%3E");
            background-size: 120px 120px;
            z-index: 0;
        }
        .phone-shell.theme-dark .phone-screen.in-tg-chat::before {
            background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 120 120' fill='none' stroke='%236fa8dc' stroke-width='1.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M16 24l18-7-6 18-4-7-8-4z'/%3E%3Ccircle cx='86' cy='22' r='7'/%3E%3Cpath d='M82 22h8M86 18v8'/%3E%3Cpath d='M48 56c0-5 4-9 9-9s9 4 9 9-4 9-9 9h-9v-9z'/%3E%3Cpath d='M18 88c0-6 5-10 11-10 4 0 8 2 9 6 3 0 6 3 6 6s-3 6-6 6H23c-3 0-5-3-5-8z'/%3E%3Cpath d='M86 78l4 8 9 1-7 6 2 9-8-4-8 4 2-9-7-6 9-1 4-8z'/%3E%3Ccircle cx='56' cy='18' r='2.5'/%3E%3Ccircle cx='104' cy='54' r='2.5'/%3E%3Ccircle cx='62' cy='102' r='2.5'/%3E%3C/svg%3E");
        }
        .phone-screen.in-tg-chat.has-chat-bg::before {
            opacity: 0;
        }
        .phone-screen.in-snap-chat {
            background: var(--ios-bg-secondary);
        }
        .phone-screen.in-tg-chat .status-header,
        .phone-screen.in-snap-chat .status-header {
            background: transparent;
            backdrop-filter: none;
            -webkit-backdrop-filter: none;
        }
        .status-time {   
            font-size: 14px;
            font-weight: 600;
            letter-spacing: -0.3px;
            line-height: 1;
        }
        .status-icons {
            display: flex; 
            align-items: center;   
            gap: 6px;  
            color: currentColor;
            cursor: pointer;
            padding: 4px 2px;
            border-radius: 6px;
            transition: opacity 0.2s ease;
        }
        .status-icons:hover {
            opacity: 0.72;
        }
        .status-svg {
            display: block;
            overflow: visible;
            flex-shrink: 0;
        }

        /* 灵动岛 Dynamic Island */
        .dynamic-island {
            position: absolute;
            top: 9px;
            left: 50%;
            transform: translateX(-50%);
            min-width: 96px;
            max-width: 82%;
            height: 27px;
            background: #000000;
            border-radius: 999px;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            padding: 0 12px;
            color: #ffffff;
            font-size: 11px;
            font-weight: 600;
            box-shadow: 0 4px 12px rgba(0,0,0,0.35);
            transition: all 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
            z-index: 110;
            overflow: hidden;
            white-space: nowrap;
            cursor: pointer;
        }
        .dynamic-island.expanded {
            height: 40px;
            min-width: 220px;
            padding: 0 16px;
            background: #111115;
            border: 1px solid rgba(255,255,255,0.15);
        }
        .island-camera-dot {
            width: 8px;
            height: 8px;
            border-radius: 50%;
            background: radial-gradient(circle, #1e3a8a 30%, #090d16 70%);
            border: 1px solid #27272a;
            flex-shrink: 0;
        }
        .island-text {
            overflow: hidden;
            text-overflow: ellipsis;
        }

        /* 主视图区 */
        .app-viewport {
            position: relative;
            flex: 1;
            width: 100%;
            overflow: hidden;
            z-index: 10;
            display: flex;
            flex-direction: column;
        }

        /* 通用滚动容器 */
        .scroll-y {
            flex: 1;
            overflow-y: auto;
            overflow-x: hidden;
            scrollbar-width: none;
        }
        .scroll-y::-webkit-scrollbar {
            display: none;
        }

        /* 底部 Home Indicator 横条 */
        .home-bar-wrap {
            height: 22px;
            width: 100%;
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 100;
            cursor: pointer;
            flex-shrink: 0;
            background: var(--ios-bg-secondary);
            transition: background 0.3s ease;
        }
        .phone-screen.on-home .home-bar-wrap {
            background: transparent;
        }
        .phone-screen.in-anon .home-bar-wrap {
            background: var(--ios-bg-secondary);
        }
        .phone-screen.in-call .home-bar-wrap {
            background: #090d16;
        }
        .phone-screen.in-tg .home-bar-wrap {
            background: var(--tg-bar-bg);
        }
        .phone-screen.in-spotify .home-bar-wrap {
            background: #121212;
        }
        .phone-screen.in-spotify .home-bar-pill {
            background: #ffffff;
            opacity: 0.6;
        }
        .phone-screen.in-tg-chat .home-bar-wrap,
        .phone-screen.in-snap-chat .home-bar-wrap {
            background: transparent;
        }
        .home-bar-pill {    
            width: 120px;    
            height: 5px;    
            border-radius: 999px; 
            background: var(--ios-text-primary);
            opacity: 0.35;    
            transition: var(--transition-base);
        }
        .phone-screen.on-home .home-bar-pill,
        .phone-screen.in-call .home-bar-pill {  
            background: #ffffff;   
            opacity: 0.65;   
        }
        .home-bar-wrap:hover .home-bar-pill {
            opacity: 0.9;
            transform: scaleX(1.08);
        }

        /* ====================================================================
           1. 桌面主页 (Home Screen)
           ==================================================================== */
        .home-screen {
            flex: 1;
            min-height: 0;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            gap: 10px;
            padding: 16px 20px 14px;
            color: #ffffff;
            overflow-y: auto;
            overflow-x: hidden;
            scrollbar-width: none;
        }
        .home-screen::-webkit-scrollbar {
            display: none;
        }
        .ios-widget-clock {
            padding: 16px 18px;
            border-radius: var(--radius-lg);
            background: rgba(255, 255, 255, 0.16);
            backdrop-filter: blur(16px);
            -webkit-backdrop-filter: blur(16px);
            border: 1px solid rgba(255, 255, 255, 0.25);
            box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
            display: flex;
            justify-content: space-between;
            align-items: center;
        }
        .widget-clock-big {
            font-size: 34px;
            font-weight: 800;
            letter-spacing: -1px;
            line-height: 1;
        }
        .widget-clock-sub {
            font-size: 12px;
            opacity: 0.88;
            margin-top: 4px;
            font-weight: 500;
        }
        .widget-sync-btn {
            padding: 8px 12px;
            border-radius: 14px;
            background: rgba(255, 255, 255, 0.22);
            color: #fff;
            border: none;
            font-size: 12px;
            font-weight: 600;
            cursor: pointer;
            display: flex;
            align-items: center;
            gap: 5px;
            transition: var(--transition-base);
        }
        .widget-sync-btn:hover {
            background: rgba(255, 255, 255, 0.35);
            transform: translateY(-1px);
        }

        /* 桌面图标 4 列网格（仅展示已有应用，不预设空位） */
        .app-grid {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            grid-auto-rows: minmax(76px, auto);
            gap: 12px 10px;
            margin-top: 18px;
            margin-bottom: auto;
        }
        .app-slot {
            min-height: 76px;
            border-radius: 18px;
            display: flex;
            align-items: flex-start;
            justify-content: center;
            padding: 3px 0;
            border: 1.5px dashed transparent;
            transition: var(--transition-base);
            position: relative;
        }
        .app-slot.drag-over {
            background: rgba(0, 122, 255, 0.24);
            border-color: rgba(96, 165, 250, 0.9);
            transform: scale(1.04);
        }
        .home-grid-stage {
            flex: 1;
            display: flex;
            flex-direction: column;
            min-height: 0;
            border-radius: 22px;
            transition: background 0.2s ease, box-shadow 0.2s ease;
        }
        .home-grid-stage.drag-over {
            background: rgba(0, 122, 255, 0.14);
            box-shadow: inset 0 0 0 1.5px rgba(96, 165, 250, 0.75);
        }
        .home-empty-hint {
            grid-column: 1 / -1;
            margin-top: 26px;
            padding: 18px 14px;
            border-radius: 18px;
            background: rgba(255, 255, 255, 0.14);
            backdrop-filter: blur(14px);
            -webkit-backdrop-filter: blur(14px);
            border: 1px dashed rgba(255, 255, 255, 0.34);
            text-align: center;
            font-size: 12px;
            line-height: 1.55;
            color: rgba(255, 255, 255, 0.88);
        }
        .app-slot.home-append-slot {
            display: none;
            align-items: center;
            justify-content: center;
            flex-direction: column;
            gap: 4px;
            border: 1.5px dashed rgba(255, 255, 255, 0.55);
            background: rgba(255, 255, 255, 0.12);
            color: rgba(255, 255, 255, 0.92);
            font-size: 11px;
            font-weight: 600;
            padding: 6px 4px;
        }
        .home-screen.is-dragging-dock .app-slot.home-append-slot {
            display: flex;
        }
        .home-screen.is-dragging-dock .home-empty-hint {
            display: none;
        }
        .app-slot.home-append-slot i {
            font-size: 18px;
            opacity: 0.9;
        }
        .app-icon-item {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 6px;
            cursor: pointer;
            user-select: none;
            -webkit-user-select: none;
            -webkit-touch-callout: none;
            touch-action: none;
        }
        .home-screen.is-dragging .app-icon-item {
            cursor: grabbing;
        }
        .app-squircle {
            position: relative;
            width: 58px;
            height: 58px;
            border-radius: 15px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 28px;
            color: #ffffff;
            box-shadow: 0 6px 16px rgba(0, 0, 0, 0.25);
            transition: var(--transition-base);
        }
        .app-icon-item:hover .app-squircle {
            transform: translateY(-3px) scale(1.04);
        }
        .app-icon-item.is-pressing .app-squircle {
            transform: scale(0.92);
            filter: brightness(0.92);
        }
        .app-icon-item.is-drag-source {
            opacity: 0.26;
            transform: scale(0.88);
        }
        .home-screen.is-dragging .app-icon-item:not(.is-drag-source) .app-squircle {
            animation: iosIconWiggle 0.28s ease-in-out infinite alternate;
        }
        @keyframes iosIconWiggle {
            0% { transform: rotate(-1.6deg); }
            100% { transform: rotate(1.6deg); }
        }
        .app-label {
            font-size: 11px;
            font-weight: 500;
            color: #ffffff;
            text-shadow: 0 1px 4px rgba(0, 0, 0, 0.6);
            text-align: center;
        }
        .home-drag-ghost {
            position: fixed;
            left: 0;
            top: 0;
            z-index: 5600;
            pointer-events: none;
            transform: translate(-50%, -50%) scale(1.12);
            filter: drop-shadow(0 16px 26px rgba(0, 0, 0, 0.48));
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 6px;
            transition: transform 0.14s ease, opacity 0.14s ease;
        }
        .home-drag-ghost.over-trash {
            transform: translate(-50%, -50%) scale(0.86);
            opacity: 0.88;
        }
        .home-drag-ghost.over-trash .app-squircle {
            box-shadow: 0 0 0 3px rgba(255, 59, 48, 0.95), 0 12px 24px rgba(255, 59, 48, 0.45);
        }

        /* 各软件专属图标配色 */
        .icon-ig { background: var(--ig-gradient); }
        .icon-snap { background: var(--snap-yellow); color: #000000; text-shadow: 0 1px 0 rgba(255,255,255,0.5); }
        .icon-tinder { background: var(--tinder-gradient); }
        .icon-settings { background: linear-gradient(145deg, #64748b, #334155); }
        .icon-phone { background: linear-gradient(145deg, #4ade80, #16a34a); }
        .icon-tg { background: var(--tg-gradient); padding: 7px; }
        .tg-app-svg { width: 100%; height: 100%; display: block; }
        .tg-brand-badge {
            width: 22px;
            height: 22px;
            border-radius: 50%;
            background: var(--tg-gradient);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            padding: 3px;
            flex-shrink: 0;
        }
        .tg-status-readonly {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 5px 10px;
            border-radius: 999px;
            background: var(--ios-bg-primary);
            border: 1px solid var(--ios-border);
            font-size: var(--fs-xs);
            font-weight: 600;
            color: var(--ios-text-secondary);
        }
        .tg-status-readonly i { color: var(--tg-blue); }
        .icon-maps {
            background: linear-gradient(160deg, #ffffff 0%, #f1f5f9 100%);
            padding: 8px;
            border: 1px solid rgba(0, 0, 0, 0.08);
        }
        .icon-spotify {
            background: linear-gradient(145deg, #1ed760 0%, #1db954 55%, #169c46 100%);
            color: #0b0f0c;
        }
        .icon-campus {
            background: linear-gradient(145deg, #3b82f6 0%, #1d4ed8 55%, #1e3a8a 100%);
            color: #ffffff;
            padding: 9px;
        }
        .icon-notes {
            background: #ffffff;
            color: #1c1c1e;
            padding: 0;
            overflow: hidden;
        }
        .icon-campus-card {
            background: linear-gradient(145deg, #0f294a 0%, #1d4ed8 55%, #3b82f6 100%);
            color: #ffffff;
            padding: 8px;
        }
        .icon-badge.is-music-playing {
            background: #1db954;
            color: #08130b;
            box-shadow: 0 2px 8px rgba(29, 185, 84, 0.55);
            animation: spBadgePulse 1.6s ease-in-out infinite;
        }
        @keyframes spBadgePulse {
            0%, 100% { transform: scale(1); }
            50% { transform: scale(1.1); }
        }

        .icon-badge {
            position: absolute;
            top: -5px;
            right: -5px;
            min-width: 19px;
            height: 19px;
            padding: 0 5px;
            border-radius: 999px;
            background: var(--accent-red);
            color: #fff;
            font-size: 10px;
            font-weight: 700;
            display: flex;
            align-items: center;
            justify-content: center;
            box-shadow: 0 2px 6px rgba(255, 59, 48, 0.5);
        }

        /* 底部 Dock 锚点容器 + 长按拖拽时浮现于底栏上方的垃圾桶 */
        .home-dock-anchor {
            position: relative;
            flex-shrink: 0;
        }
        .home-trash-zone {
            position: absolute;
            left: 50%;
            bottom: calc(100% + 12px);
            transform: translateX(-50%) translateY(14px) scale(0.88);
            z-index: 30;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            padding: 10px 20px;
            min-width: 174px;
            border-radius: 999px;
            background: rgba(28, 28, 32, 0.68);
            backdrop-filter: blur(20px);
            -webkit-backdrop-filter: blur(20px);
            border: 1.5px solid rgba(255, 99, 92, 0.55);
            color: #ffdad8;
            font-size: 12.5px;
            font-weight: 700;
            letter-spacing: 0.2px;
            white-space: nowrap;
            box-shadow: 0 10px 28px rgba(0, 0, 0, 0.34);
            opacity: 0;
            pointer-events: none;
            transition: opacity 0.22s cubic-bezier(0.22, 1, 0.36, 1),
                        transform 0.24s cubic-bezier(0.22, 1, 0.36, 1),
                        background 0.18s ease,
                        border-color 0.18s ease,
                        box-shadow 0.18s ease;
        }
        .home-trash-zone i {
            font-size: 14px;
            color: #ff6961;
            transition: transform 0.18s ease, color 0.18s ease;
        }
        .home-screen.is-dragging .home-trash-zone {
            opacity: 1;
            transform: translateX(-50%) translateY(0) scale(1);
            pointer-events: auto;
        }
        .home-trash-zone.drag-over {
            background: rgba(255, 59, 48, 0.94);
            border-color: rgba(255, 255, 255, 0.92);
            color: #ffffff;
            transform: translateX(-50%) translateY(-3px) scale(1.08);
            box-shadow: 0 12px 30px rgba(255, 59, 48, 0.52);
        }
        .home-trash-zone.drag-over i {
            color: #ffffff;
            transform: scale(1.22) rotate(-10deg);
        }
        .home-screen.is-dragging-protected .home-trash-zone {
            background: rgba(38, 42, 52, 0.72);
            border-color: rgba(255, 255, 255, 0.26);
            color: rgba(255, 255, 255, 0.72);
        }
        .home-screen.is-dragging-protected .home-trash-zone i {
            color: rgba(255, 255, 255, 0.58);
        }
        .home-screen.is-dragging-protected .home-trash-zone.drag-over {
            background: rgba(71, 85, 105, 0.88);
            border-color: rgba(255, 255, 255, 0.52);
            color: #ffffff;
            box-shadow: 0 10px 24px rgba(0, 0, 0, 0.34);
        }

        /* 底部毛玻璃 Dock 栏（自适应 0~4 个应用，与主屏幕互斥） */
        .ios-dock {
            padding: 10px 12px;
            min-height: 78px;
            border-radius: 28px;
            background: rgba(255, 255, 255, 0.22);
            backdrop-filter: blur(22px);
            -webkit-backdrop-filter: blur(22px);
            border: 1px solid rgba(255, 255, 255, 0.25);
            display: flex;
            align-items: center;
            justify-content: space-evenly;
            gap: 8px;
            transition: var(--transition-base);
        }
        .home-screen.is-dragging .ios-dock {
            border-color: rgba(255, 255, 255, 0.52);
            box-shadow: 0 0 18px rgba(0, 122, 255, 0.22);
        }
        .ios-dock.drag-over {
            background: rgba(0, 122, 255, 0.26);
            border-color: rgba(96, 165, 250, 0.92);
            box-shadow: 0 0 0 2px rgba(96, 165, 250, 0.85);
        }
        .dock-slot {
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 3px;
            border-radius: 17px;
            transition: var(--transition-base);
            flex-shrink: 0;
        }
        .dock-slot.drag-over {
            background: rgba(0, 122, 255, 0.28);
            box-shadow: 0 0 0 2px var(--accent-blue);
            transform: scale(1.07);
        }
        .dock-empty-slot {
            display: none;
            width: 52px;
            height: 52px;
            border-radius: 14px;
            border: 1.5px dashed rgba(255, 255, 255, 0.62);
            background: rgba(255, 255, 255, 0.14);
            color: rgba(255, 255, 255, 0.9);
            font-size: 18px;
            align-items: center;
            justify-content: center;
            padding: 0;
        }
        .home-screen.is-dragging-home .dock-empty-slot {
            display: flex;
        }
        .dock-empty-hint {
            font-size: 11.5px;
            font-weight: 600;
            color: rgba(255, 255, 255, 0.78);
            text-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
            letter-spacing: 0.2px;
            pointer-events: none;
        }
        .home-screen.is-dragging-home .dock-empty-hint {
            display: none;
        }
        .ios-dock .app-squircle {
            width: 52px;
            height: 52px;
            border-radius: 14px;
            font-size: 25px;
        }

        /* 设置页：主屏幕应用管理（已删除应用恢复） */
        .settings-app-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            padding: 7px 0;
            border-bottom: 1px solid var(--ios-border);
        }
        .settings-app-row:last-child {
            border-bottom: none;
            padding-bottom: 2px;
        }
        .settings-app-info {
            display: flex;
            align-items: center;
            gap: 9px;
            min-width: 0;
        }
        .settings-app-mini-icon {
            width: 30px;
            height: 30px;
            border-radius: 8px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 15px;
            color: #ffffff;
            flex-shrink: 0;
            box-shadow: 0 2px 6px rgba(0, 0, 0, 0.18);
            overflow: hidden;
        }
        .settings-app-mini-icon.icon-tg { padding: 4px; }
        .settings-app-mini-icon.icon-maps { padding: 4px; }
        .settings-app-mini-icon.icon-campus { padding: 5px; }
        .settings-app-mini-icon.icon-notes { padding: 0; }
        .settings-app-mini-icon.icon-campus-card { padding: 4px; }
        .settings-app-name {
            font-size: 13px;
            font-weight: 600;
            color: var(--ios-text-primary);
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        /* ====================================================================
           通用组件：NPC 可点击头像 (支持自定义修改)
           ==================================================================== */
        .npc-avatar {
            position: relative;
            width: 38px;
            height: 38px;
            border-radius: 50%;
            background-size: cover;
            background-position: center;
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: 700;
            font-size: 14px;
            color: #ffffff;
            flex-shrink: 0;
            cursor: default;
            border: 1.5px solid var(--ios-border);
            transition: var(--transition-base);
        }
        .npc-avatar[data-npc-avatar] {
            cursor: pointer;
        }
        .npc-avatar[data-npc-avatar]:hover {
            transform: scale(1.08);
            box-shadow: 0 0 0 2px var(--accent-blue);
        }
        .npc-avatar[data-npc-avatar]::after {
            content: '✎';
            position: absolute;
            right: -2px;
            bottom: -2px;
            width: 14px;
            height: 14px;
            border-radius: 50%;
            background: var(--ios-bg-secondary);
            color: var(--ios-text-primary);
            font-size: 9px;
            display: flex;
            align-items: center;
            justify-content: center;
            opacity: 0;
            transition: opacity 0.2s;
            box-shadow: 0 1px 3px rgba(0,0,0,0.3);
        }
        .npc-avatar[data-npc-avatar]:hover::after {
            opacity: 1;
        }

        /* ====================================================================
           2. Instagram (正常页面 + 匿名墙双模式)
           ==================================================================== */
        .ig-container {
            flex: 1;
            display: flex;
            flex-direction: column;
            background: var(--ios-bg-secondary);
            color: var(--ios-text-primary);
            overflow: hidden;
            transition: background 0.3s ease, color 0.3s ease;
        }
        .ig-container.anon-mode { 
            background: var(--ios-bg-secondary); 
            color: var(--ios-text-primary);
        }
        .ig-navbar {
            position: relative; 
            height: 46px;   
            padding: 0 14px;
            border-bottom: 1px solid var(--ios-border);    
            display: flex;
            align-items: center; 
            justify-content: space-between;  
            flex-shrink: 0; 
        }
        .ig-nav-actions {  
            display: flex;   
            align-items: center;
            gap: 9px;
            color: var(--ios-text-primary);  
        }
        .ig-nav-icon-btn {
            width: 24px;
            height: 24px;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            color: var(--ios-text-primary);
            transition: transform 0.18s ease, opacity 0.18s ease, color 0.18s ease;
        }
        .ig-nav-icon-btn:hover {
            opacity: 0.7;
        }
        .ig-nav-icon-btn:active {
            transform: scale(0.9);
        }
        .ig-nav-icon-btn.active {
            color: var(--accent-blue);
        }
        .ig-nav-icon-btn svg {
            width: 21px;
            height: 21px;
            display: block;
        }
        .ig-brand {  
            position: absolute;
            left: 50%;
            transform: translateX(-50%);
            font-family: Georgia, "Times New Roman", serif;
            font-style: italic;
            font-size: 21px;
            font-weight: 700;  
            letter-spacing: -0.3px;
            display: flex;    
            align-items: center;   
            gap: 6px;
            pointer-events: none;
            white-space: nowrap;
        }
        .ig-bottom-tabbar {
            height: 46px;
            border-top: 1px solid var(--ios-border);
            background: var(--ios-bg-secondary);
            display: flex;
            align-items: center;
            justify-content: space-around;
            flex-shrink: 0;
        }
        .ig-container.anon-mode .ig-bottom-tabbar {
            background: var(--ios-bg-secondary); 
        }
        .ig-tab-icon-btn {  
            flex: 1; 
            height: 100%;  
            border: none;   
            background: transparent;   
            color: var(--ios-text-muted);
            font-size: 19px;  
            display: flex;
            flex-direction: column; 
            align-items: center; 
            justify-content: center;  
            gap: 3px; 
            cursor: pointer;  
            transition: var(--transition-base);    
            position: relative;
        }
        .ig-tab-icon-btn.active {  
            color: var(--ios-text-primary);    
        }
        .ig-container.anon-mode .ig-tab-icon-btn.active {  
            color: var(--ios-text-primary);
        }
        .ig-tab-dot {
            width: 4px;
            height: 4px;
            border-radius: 50%;
            background: currentColor;
            opacity: 0;
            transition: opacity 0.2s ease;
        }
        .ig-tab-icon-btn.active .ig-tab-dot {
            opacity: 1;
        }
        .ig-mode-pill {
            display: flex;
            background: var(--ios-bg-primary);
            padding: 3px;
            border-radius: 999px;
            border: 1px solid var(--ios-border);
        }
        .ig-container.anon-mode .ig-mode-pill {   
            background: var(--ios-bg-primary);   
        }
        .ig-mode-btn {   
            padding: 4px 10px;   
            border-radius: 999px; 
            font-size: 11px;   
            font-weight: 600;  
            border: none;   
            background: transparent;
            color: var(--ios-text-secondary);
            cursor: pointer; 
            transition: var(--transition-base);    
        }
        .ig-mode-btn.active {    
            background: var(--ios-bg-secondary); 
            color: var(--ios-text-primary);
            box-shadow: 0 2px 6px rgba(0,0,0,0.12);
        }
        .ig-container.anon-mode .ig-mode-btn.active {    
            background: var(--ios-bg-secondary);
            color: var(--ios-text-primary);    
        }

        /* IG 顶部快拍/人物头像栏 (点击可直接改头像) */
        .ig-stories-strip {
            display: flex;
            gap: 12px;
            padding: 10px 14px;
            border-bottom: 1px solid var(--ios-border);
            overflow-x: auto;
            scrollbar-width: none;
            flex-shrink: 0;
        }
        .ig-stories-strip::-webkit-scrollbar { display: none; }
        .ig-story-item {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 4px;
            width: 56px;
            flex-shrink: 0;
        }
        .ig-story-ring {
            padding: 2px;
            border-radius: 50%;
            background: var(--ig-gradient);
        }
        .ig-story-ring .npc-avatar {
            width: 46px;
            height: 46px;
            border: 2px solid var(--ios-bg-secondary);
        }
        .ig-story-name {
            font-size: 10px;
            max-width: 54px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .ig-story-item.clickable {
            cursor: pointer;
            transition: transform 0.2s ease;
        }
        .ig-story-item.clickable:hover {
            transform: translateY(-2px);
        }
        .ig-story-item.clickable:active {
            transform: scale(0.94);
        }
        .ig-story-ring {
            position: relative;
        }
        .ig-story-ring.viewed {
            background: var(--ios-text-muted);
            opacity: 0.72;
        }
        .ig-story-ring.no-story {
            background: transparent;
            border: 1.5px dashed var(--ios-border);
        }
        .ig-story-add-badge {
            position: absolute;
            right: -1px;
            bottom: -1px;
            width: 18px;
            height: 18px;
            border-radius: 50%;
            background: var(--accent-blue);
            color: #ffffff;
            border: 2px solid var(--ios-bg-secondary);
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 10px;
            cursor: pointer;
            z-index: 3;
            transition: var(--transition-base);
        }
        .ig-story-add-badge:hover {
            transform: scale(1.12);
        }
        .ig-post-avatar-trigger {
            border-radius: 50%;
            display: inline-flex;
            cursor: pointer;
            transition: transform 0.2s ease;
        }
        .ig-post-avatar-trigger:hover {
            transform: scale(1.06);
        }
        .ig-post-avatar-trigger:active {
            transform: scale(0.94);
        }
        .ig-post-avatar-trigger.has-unread {
            padding: 2px;
            background: var(--ig-gradient);
        }
        .ig-post-avatar-trigger.has-viewed {
            padding: 2px;
            background: var(--ios-text-muted);
        }
        .ig-post-avatar-trigger.has-unread .npc-avatar,
        .ig-post-avatar-trigger.has-viewed .npc-avatar {
            border: 2px solid var(--ios-bg-secondary);
        }

        /* IG 全屏限时快拍查看器 (Stories Viewer) */
        .ig-story-backdrop {
            position: absolute;
            inset: 0;
            background: linear-gradient(165deg, #0b1020 0%, #1b112c 52%, #090d16 100%);
            z-index: 520;
            display: flex;
            flex-direction: column;
            color: #ffffff;
            overflow: hidden;
        }
        .ig-story-progress-row {
            display: flex;
            gap: 4px;
            padding: 12px 12px 8px;
            flex-shrink: 0;
            z-index: 5;
        }
        .ig-story-progress-seg {
            flex: 1;
            height: 2.5px;
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.28);
            overflow: hidden;
        }
        .ig-story-progress-fill {
            height: 100%;
            width: 0%;
            background: #ffffff;
            border-radius: 999px;
        }
        .ig-story-progress-seg.done .ig-story-progress-fill {
            width: 100%;
        }
        .ig-story-progress-seg.active .ig-story-progress-fill {
            width: 100%;
            animation: igStoryProgress 10s linear forwards;
        }
        .ig-story-backdrop.paused .ig-story-progress-seg.active .ig-story-progress-fill {
            animation-play-state: paused;
        }
        @keyframes igStoryProgress {
            from { width: 0%; }
            to { width: 100%; }
        }
        .ig-story-viewer-header {
            padding: 4px 14px 10px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            flex-shrink: 0;
            z-index: 5;
        }
        .ig-story-viewer-author {
            display: flex;
            align-items: center;
            gap: 9px;
            min-width: 0;
        }
        .ig-story-viewer-author .npc-avatar {
            width: 34px;
            height: 34px;
            border: 1.5px solid rgba(255, 255, 255, 0.55);
            font-size: 13px;
        }
        .ig-story-viewer-name {
            font-size: var(--fs-md);
            font-weight: 700;
            color: #ffffff;
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .ig-story-viewer-time {
            font-size: 11px;
            color: rgba(255, 255, 255, 0.72);
            font-weight: 500;
        }
        .ig-story-header-btns {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-shrink: 0;
        }
        .ig-story-icon-btn {
            width: 30px;
            height: 30px;
            border-radius: 50%;
            border: 1px solid rgba(255, 255, 255, 0.22);
            background: rgba(255, 255, 255, 0.12);
            color: #ffffff;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 13px;
            cursor: pointer;
            transition: var(--transition-base);
        }
        .ig-story-icon-btn:hover {
            background: rgba(255, 255, 255, 0.24);
        }
        .ig-story-icon-btn:active {
            transform: scale(0.9);
        }
        .ig-story-viewer-stage {
            position: relative;
            flex: 1;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            padding: 16px 20px;
            gap: 14px;
            overflow: hidden;
        }
        .ig-story-nav-left,
        .ig-story-nav-right {
            position: absolute;
            top: 0;
            bottom: 0;
            z-index: 2;
            cursor: pointer;
        }
        .ig-story-nav-left { left: 0; width: 34%; }
        .ig-story-nav-right { right: 0; width: 66%; }
        .ig-story-scene-card {
            position: relative;
            z-index: 3;
            width: 100%;
            padding: 24px 18px;
            border-radius: var(--radius-lg);
            background: rgba(255, 255, 255, 0.1);
            backdrop-filter: blur(18px);
            -webkit-backdrop-filter: blur(18px);
            border: 1px solid rgba(255, 255, 255, 0.2);
            box-shadow: 0 18px 38px rgba(0, 0, 0, 0.36);
            text-align: center;
            pointer-events: none;
        }
        .ig-story-scene-tag {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            padding: 3px 10px;
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.16);
            font-size: 10px;
            font-weight: 700;
            letter-spacing: 0.6px;
            margin-bottom: 12px;
        }
        .ig-story-scene-text {
            font-size: var(--fs-md);
            line-height: 1.68;
            color: #ffffff;
            word-break: break-word;
            font-style: italic;
        }
        .ig-story-caption-pill {
            position: relative;
            z-index: 3;
            max-width: 92%;
            padding: 8px 14px;
            border-radius: 14px;
            background: rgba(0, 0, 0, 0.52);
            border: 1px solid rgba(255, 255, 255, 0.16);
            font-size: var(--fs-sm);
            font-weight: 600;
            color: #ffffff;
            text-align: center;
            line-height: 1.45;
            word-break: break-word;
            pointer-events: none;
        }
        .ig-story-viewer-footer {
            padding: 10px 12px 14px;
            display: flex;
            flex-direction: column;
            gap: 8px;
            flex-shrink: 0;
            z-index: 5;
            background: linear-gradient(180deg, transparent 0%, rgba(0, 0, 0, 0.55) 100%);
        }
        .ig-story-quick-reacts {
            display: flex;
            justify-content: center;
            gap: 10px;
        }
        .ig-story-react-btn {
            width: 34px;
            height: 34px;
            border-radius: 50%;
            border: 1px solid rgba(255, 255, 255, 0.2);
            background: rgba(255, 255, 255, 0.12);
            font-size: 16px;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: var(--transition-base);
        }
        .ig-story-react-btn:hover {
            transform: scale(1.16);
            background: rgba(255, 255, 255, 0.24);
        }
        .ig-story-react-btn:active {
            transform: scale(0.9);
        }
        .ig-story-reply-bar {
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .ig-story-reply-input {
            flex: 1;
            min-width: 0;
            padding: 9px 14px;
            border-radius: 999px;
            border: 1px solid rgba(255, 255, 255, 0.34);
            background: rgba(255, 255, 255, 0.1);
            color: #ffffff;
            font-size: 12.5px;
            outline: none;
        }
        .ig-story-reply-input::placeholder {
            color: rgba(255, 255, 255, 0.65);
        }
        .ig-story-reply-input:focus {
            border-color: #ffffff;
            background: rgba(255, 255, 255, 0.16);
        }

        /* IG 帖子卡片 */   
        .ig-post-card {    
            border-bottom: 1px solid var(--ios-border);  
            padding-bottom: 12px;
            margin-bottom: 4px;
        }
        .ig-post-card.is-mine {
            background: linear-gradient(180deg, rgba(0, 122, 255, 0.04) 0%, transparent 100%);
            border-left: 3px solid var(--accent-blue);
        }
        .me-role-pill {
            display: inline-flex;
            align-items: center;
            gap: 3px;
            padding: 1px 6px;
            border-radius: 999px;
            background: linear-gradient(135deg, #007aff, #6366f1);
            color: #ffffff;
            font-size: 9px;
            font-weight: 800;
            letter-spacing: 0.3px;
            vertical-align: middle;
            margin-left: 4px;
        }
        /* 新旧楼层消息分割线与 NEW 徽章 */
        .new-floor-pill {
            display: inline-flex;
            align-items: center;
            gap: 3px;
            padding: 1px 6px;
            border-radius: 999px;
            background: linear-gradient(135deg, #ff3b30, #ff9500);
            color: #ffffff;
            font-size: 9px;
            font-weight: 800;
            letter-spacing: 0.4px;
            vertical-align: middle;
            margin-left: 5px;
            box-shadow: 0 2px 6px rgba(255, 59, 48, 0.3);
        }
        .floor-divider {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 10px 14px;
            margin: 4px 0;
            user-select: none;
            width: 100%;
        }
        .floor-divider-line {
            flex: 1;
            height: 1px;
            background: linear-gradient(90deg, transparent, var(--ios-border) 30%, var(--ios-border) 70%, transparent);
        }
        .floor-divider.is-new .floor-divider-line {
            background: linear-gradient(90deg, transparent, rgba(0, 122, 255, 0.45), transparent);
        }
        .floor-divider-badge {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            padding: 3px 11px;
            border-radius: 999px;
            font-size: 10.5px;
            font-weight: 700;
            letter-spacing: 0.3px;
            background: var(--ios-bg-primary);
            color: var(--ios-text-secondary);
            border: 1px solid var(--ios-border);
            white-space: nowrap;
        }
        .floor-divider.is-new .floor-divider-badge {
            background: rgba(0, 122, 255, 0.12);
            color: var(--accent-blue);
            border-color: rgba(0, 122, 255, 0.32);
            box-shadow: 0 2px 8px rgba(0, 122, 255, 0.12);
        }
        .ig-comment-row.is-mine {
            background: rgba(0, 122, 255, 0.08);
            border-left: 2px solid var(--accent-blue);
            padding-left: 6px;
        }
        .anon-card.is-mine {    
            border-left: 3px solid var(--accent-blue);   
        }
        .ig-post-header {
            padding: 10px 14px;
            display: flex;
            align-items: center;
            justify-content: space-between;
        }
        .ig-post-author-wrap {
            display: flex;
            align-items: center;
            gap: 10px;
        }
        .ig-post-author {
            font-size: 13px;
            font-weight: 700;
        }
        .ig-post-loc {
            font-size: 11px;
            color: var(--ios-text-secondary);
        }

        /* 文字画面描述视窗 (代替真实图片) */
        .ig-text-photo-box {
            margin: 0 12px;
            border-radius: var(--radius-md);
            min-height: 170px;
            padding: 22px 18px;
            background: linear-gradient(135deg, rgba(99,102,241,0.08), rgba(236,72,153,0.08));
            border: 1px dashed var(--ios-border);
            position: relative;
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: center;
            text-align: center;
            gap: 10px;
        }
        .ig-photo-badge {
            position: absolute;
            top: 10px;
            left: 12px;
            font-size: 10px;
            font-weight: 700;
            padding: 2px 8px;
            border-radius: 6px;
            background: rgba(0, 0, 0, 0.55);
            color: #fff;
            letter-spacing: 0.5px;
        }
        .ig-photo-desc-text {
            font-size: var(--fs-md);
            line-height: 1.6;
            color: var(--ios-text-primary);
            font-style: italic;
            word-break: break-word;
        }

        .ig-post-actions {
            padding: 10px 14px 6px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            font-size: 20px;
        }
        .ig-action-left {
            display: flex;
            align-items: center;
            gap: 14px;
        }
        .ig-icon-btn {
            cursor: pointer;  
            transition: transform 0.18s ease;  
            color: #ffffff;
            -webkit-text-stroke: 2.4px #111827;
            paint-order: stroke fill;
        }
        .phone-shell.theme-dark .ig-icon-btn {
            color: #000000;
            -webkit-text-stroke: 2.4px #f9fafb;
        }
        .ig-icon-btn:active {
            transform: scale(1.25);  
        }
        .ig-icon-btn.liked {  
            color: #ef4444;
            -webkit-text-stroke: 2.4px #111827;
        }
        .phone-shell.theme-dark .ig-icon-btn.liked {
            color: #ef4444;
            -webkit-text-stroke: 2.4px #f9fafb;
        }
        .ig-icon-btn.ig-icon-static {
            cursor: default;
            pointer-events: none;
        }
        .ig-likes-count {   
            padding: 0 14px;    
            font-size: 12px;
            font-weight: 700; 
            margin-bottom: 4px;
        }
        .ig-caption-box {    
            padding: 0 14px;  
            font-size: 13px;
            line-height: 1.45;    
            word-break: break-word;  
        }
        .ig-comments-area { 
            padding: 6px 14px 0;   
            display: flex;   
            flex-direction: column;    
            gap: 4px;
        }
        .ig-comment-row { 
            font-size: 12px;  
            line-height: 1.45;    
            display: block; 
            position: relative;
            cursor: pointer; 
            padding: 2px 18px 2px 4px; 
            margin: 0 -4px;  
            border-radius: 6px;
            word-break: break-word;
            transition: background 0.15s ease;   
        }
        .ig-comment-row:hover {
            background: rgba(128, 128, 128, 0.12);  
        }
        .ig-comment-user {    
            font-weight: 700; 
            cursor: pointer;  
            margin-right: 6px;    
        }
        .ig-comment-reply-icon {
            position: absolute;
            right: 4px;
            top: 5px;
            font-size: 10px;
            opacity: 0.4;
        }
        .ig-time-label {
            padding: 4px 14px 0;
            font-size: 10px;
            color: var(--ios-text-muted);
            text-transform: uppercase;
        }

        /* IG 匿名墙专属卡片（与日常一致的正常配色） */
        .anon-card {
            margin: 10px 12px;    
            padding: 14px;  
            border-radius: var(--radius-md); 
            background: var(--ios-bg-primary);
            border: 1px solid var(--ios-border);    
            box-shadow: var(--shadow-card);  
        }
        .anon-header {    
            display: flex;
            align-items: center;  
            justify-content: space-between;  
            margin-bottom: 8px;
        }
        .anon-mask-badge {
            display: flex;
            align-items: center;
            gap: 6px; 
            font-size: 12px; 
            font-weight: 700;
            color: var(--ios-text-primary);  
        }
        .anon-tag-pill {    
            font-size: 10px;
            padding: 2px 8px;  
            border-radius: 999px;    
            background: rgba(0, 122, 255, 0.12);
            color: var(--accent-blue);    
        }
        .anon-body {   
            font-size: 13.5px;
            line-height: 1.55; 
            color: var(--ios-text-primary); 
            padding: 6px 0 10px;  
            word-break: break-word;  
        }
        .anon-footer { 
            display: flex;
            align-items: center;
            justify-content: space-between;   
            font-size: 11px;    
            color: var(--ios-text-secondary); 
            border-top: 1px solid var(--ios-border);    
            padding-top: 8px;
        }

        /* ====================================================================
           3. Snapchat (现代气泡 + 时间标签 + 撤回/截图/拉黑)
           ==================================================================== */
        .snap-container {
            flex: 1;
            display: flex;
            flex-direction: column;
            background: var(--ios-bg-secondary);
            overflow: hidden;
        }
        .snap-header {
            padding: 10px 14px;
            border-bottom: 1px solid var(--ios-border);
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-shrink: 0;
        }
        .snap-container.is-chat {
            background: transparent;
        }
        .snap-container.is-chat .snap-header {
            background: transparent;
            border-bottom-color: transparent;
            backdrop-filter: none;
            -webkit-backdrop-filter: none;
        }
        .snap-title-row {
            display: flex;
            align-items: center;
            gap: 8px;
            font-weight: 800;
            font-size: 17px;
        }
        .snap-thread-item {
            padding: 12px 14px;
            border-bottom: 1px solid var(--ios-border);
            display: flex;
            align-items: center;
            gap: 12px;
            cursor: pointer;
            transition: background 0.18s;
        }
        .snap-thread-item:hover {
            background: var(--ios-bg-primary);
        }
        .snap-thread-info {
            flex: 1;
            min-width: 0;
        }
        .snap-thread-name {
            font-size: 14px;
            font-weight: 700;
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .snap-status-line {
            display: flex;
            align-items: center;
            gap: 6px;
            font-size: 11px;
            color: var(--ios-text-secondary);
            margin-top: 3px;
        }
        .snap-sq-indicator {
            width: 10px;
            height: 10px;
            border-radius: 3px;
            flex-shrink: 0;
        }
        .snap-sq-indicator.red { background: var(--snap-red); }
        .snap-sq-indicator.blue { background: var(--snap-blue); }
        .snap-sq-indicator.purple { background: var(--snap-purple); }
        .snap-sq-indicator.opened-blue { background: transparent; border: 2px solid var(--snap-blue); }
        .snap-sq-indicator.opened-purple { background: transparent; border: 2px solid var(--snap-purple); }
        .snap-read-pill {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            padding: 3px 9px;
            border-radius: 999px;
            font-size: 11px;
            font-weight: 700;
            flex-shrink: 0;
            transition: var(--transition-base);
        }
        .snap-read-pill.unread {
            background: rgba(14, 173, 255, 0.14);
            color: var(--snap-blue);
            border: 1px solid rgba(14, 173, 255, 0.35);
        }
        .snap-read-pill.unread.is-snap {
            background: rgba(155, 81, 224, 0.15);
            color: var(--snap-purple);
            border: 1px solid rgba(155, 81, 224, 0.35);
        }
        .snap-read-pill.read {
            background: transparent;
            color: var(--ios-text-muted);
            font-weight: 600;
        }
        .snap-unread-dot {
            width: 6px;
            height: 6px;
            border-radius: 50%;
            background: currentColor;
            box-shadow: 0 0 6px currentColor;
        }

        /* Snapchat 聊天页右上角圆形图标按钮（截屏 / 刷新） */
        .snap-header-actions {
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .snap-header .snap-camera-btn {
            width: 30px;
            height: 30px;
            font-size: 13px;
        }
        .snap-camera-btn {
            width: 34px;
            height: 34px;
            border-radius: 50%;
            flex-shrink: 0;
            border: 1px solid var(--ios-border);
            background: var(--ios-bg-primary);
            color: var(--ios-text-primary);
            font-size: 15px;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: var(--transition-base);
        }
        .snap-camera-btn:hover {
            background: var(--snap-yellow);
            color: #000000;
            border-color: var(--snap-yellow);
            transform: translateY(-1px);
            box-shadow: var(--shadow-card);
        }
        .snap-camera-btn:active {   
            transform: scale(0.9);    
        }
        .snap-camera-btn.active {
            background: var(--snap-yellow);
            color: #000000;
            border-color: var(--snap-yellow);
            box-shadow: var(--shadow-card);
        }
        .snap-compose-sheet {
            padding: 10px 12px;
            background: var(--ios-bg-primary);
            border-top: 1px solid var(--ios-border);
            display: flex;
            flex-direction: column;
            gap: 6px;
            flex-shrink: 0;
        }
        .snap-compose-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            font-size: 11.5px;
            font-weight: 700;
            color: var(--snap-purple);
        }

        /* Snapchat 聊天内页 (现代左侧彩条风格) */
        .snap-chat-feed {
            padding: 8px 12px;
            display: flex;
            flex-direction: column;
            gap: 7px;
        }
        .snap-msg-card {
            padding: 5px 9px;
            border-left: 2.5px solid var(--snap-blue);
            background: var(--ios-bg-primary);
            border-radius: 0 10px 10px 0;
            position: relative;
            width: fit-content;
            min-width: 104px;
            max-width: 78%;
            align-self: flex-start;
        }
        .snap-msg-card.is-me {
            border-left: none;
            border-right: 2.5px solid var(--snap-red);
            border-radius: 10px 0 0 10px;
            background: linear-gradient(135deg, rgba(242, 60, 87, 0.1), rgba(155, 81, 224, 0.08));
            align-self: flex-end;
        }
        .snap-msg-top {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            margin-bottom: 2px;
        }
        .snap-sender-label {
            font-size: 10px;
            font-weight: 800;
            letter-spacing: 0.35px;
            text-transform: uppercase;
            color: var(--snap-blue);
        }
        .snap-msg-card.is-me .snap-sender-label {   
            color: var(--snap-red);
        }
        .snap-req-tag {
            display: inline-flex;
            align-items: center;
            padding: 1px 6px;
            border-radius: 999px;
            font-size: 9.5px;
            font-weight: 700;
            letter-spacing: 0.2px;
            text-transform: none;
            background: rgba(155, 81, 224, 0.14);
            color: var(--snap-purple);
            border: 1px solid rgba(155, 81, 224, 0.28);
            margin-left: 5px;
            vertical-align: middle;
        }
        .snap-msg-card.is-me .snap-req-tag {
            background: rgba(242, 60, 87, 0.12);
            color: var(--snap-red);
            border-color: rgba(242, 60, 87, 0.28);
        }
        .snap-time-badge {
            font-family: var(--font-mono);
            font-size: 10px;
            color: var(--ios-text-muted);
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .snap-recall-btn {
            font-size: 10px;
            color: var(--ios-text-secondary);
            background: transparent;
            border: 1px solid var(--ios-border);
            border-radius: 4px;
            padding: 1px 5px;
            cursor: pointer;
        }
        .snap-recall-btn:hover {
            color: var(--accent-red);
            border-color: var(--accent-red);
        }
        .snap-msg-body {
            font-size: 12.5px;
            line-height: 1.4;
            word-break: break-word;
        }
        .snap-photo-box {
            margin-top: 3px;
            padding: 9px 10px;
            border-radius: 10px;
            background: linear-gradient(135deg, rgba(155, 81, 224, 0.14), rgba(14, 173, 255, 0.14));
            border: 1px solid rgba(155, 81, 224, 0.3);
            font-size: 11.5px;
            line-height: 1.44;
        }
        /* Snapchat Voice Note 语音条样式 */
        .snap-voice-box {
            margin-top: 3px;
            padding: 6px 8px;
            border-radius: 10px;
            background: var(--ios-bg-secondary);
            border: 1px solid var(--ios-border);
            display: flex;
            flex-direction: column;
            gap: 5px;
            min-width: 176px;
        }
        .snap-msg-card.is-me .snap-voice-box {
            background: rgba(242, 60, 87, 0.08);
            border-color: rgba(242, 60, 87, 0.24);
        }
        .snap-voice-controls {
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .snap-voice-play-btn {
            width: 26px;
            height: 26px;
            border-radius: 50%;
            border: none;
            background: var(--snap-blue);
            color: #ffffff;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 10px;
            cursor: pointer;
            flex-shrink: 0;
            transition: var(--transition-base);
        }
        .snap-msg-card.is-me .snap-voice-play-btn {
            background: var(--snap-red);
        }
        .snap-voice-play-btn:hover {
            transform: scale(1.06);
            filter: brightness(1.06);
        }
        .snap-voice-play-btn:active {
            transform: scale(0.92);
        }
        .snap-voice-wave {
            flex: 1;
            min-width: 0;
            height: 20px;
            display: flex;
            align-items: center;
            gap: 2px;
            cursor: pointer;
        }
        .snap-voice-bar {
            flex: 1;
            min-height: 4px;
            border-radius: 99px;
            background: rgba(14, 173, 255, 0.28);
            transition: background 0.14s ease, transform 0.14s ease;
        }
        .snap-msg-card.is-me .snap-voice-bar {
            background: rgba(242, 60, 87, 0.28);
        }
        .snap-voice-bar.played {
            background: var(--snap-blue);
        }
        .snap-msg-card.is-me .snap-voice-bar.played {
            background: var(--snap-red);
        }
        .snap-voice-box.is-playing .snap-voice-bar.active-pulse {
            transform: scaleY(1.22);
        }
        .snap-voice-meta {
            display: flex;
            align-items: center;
            gap: 4px;
            flex-shrink: 0;
        }
        .snap-voice-dur {
            font-family: var(--font-mono);
            font-size: 10px;
            font-weight: 700;
            color: var(--ios-text-secondary);
        }
        .snap-voice-unread-dot {
            width: 6px;
            height: 6px;
            border-radius: 50%;
            background: var(--snap-blue);
            box-shadow: 0 0 6px var(--snap-blue);
            flex-shrink: 0;
        }
        .snap-voice-unread-dot.listened {
            display: none;
        }
        .snap-voice-pill-btn {
            border: 1px solid var(--ios-border);
            background: var(--ios-bg-primary);
            color: var(--ios-text-primary);
            border-radius: 999px;
            padding: 2px 6px;
            font-size: 9.5px;
            font-weight: 700;
            cursor: pointer;
            transition: var(--transition-base);
        }
        .snap-voice-pill-btn:hover {
            border-color: var(--snap-blue);
            color: var(--snap-blue);
        }
        .snap-voice-pill-btn:active {
            transform: scale(0.92);
        }
        .snap-voice-pill-btn.active {
            background: var(--snap-blue);
            border-color: var(--snap-blue);
            color: #ffffff;
        }
        .snap-msg-card.is-me .snap-voice-pill-btn.active {
            background: var(--snap-red);
            border-color: var(--snap-red);
            color: #ffffff;
        }
        .snap-voice-transcript {
            padding-top: 6px;
            border-top: 1px dashed var(--ios-border);
            display: flex;
            flex-direction: column;
            gap: 4px;
        }
        .snap-voice-transcript.collapsed {
            display: none;
        }
        .snap-voice-tone {
            font-size: 10.5px;
            font-weight: 600;
            color: var(--snap-blue);
            display: flex;
            align-items: center;
            gap: 5px;
        }
        .snap-msg-card.is-me .snap-voice-tone {
            color: var(--snap-red);
        }
        .snap-voice-text {
            font-size: 11.5px;
            line-height: 1.4;
            color: var(--ios-text-primary);
            word-break: break-word;
        }
        .voice-rec-dot {
            width: 8px;
            height: 8px;
            border-radius: 50%;
            background: var(--accent-red);
            display: inline-block;
            animation: voiceRecPulse 1.1s infinite ease-in-out;
        }
        @keyframes voiceRecPulse {
            0%, 100% { opacity: 1; transform: scale(1); }
            50% { opacity: 0.35; transform: scale(0.75); }
        }
        .snap-sys-notice {
            align-self: center;
            font-size: 10px;
            font-weight: 600;
            color: var(--ios-text-secondary);
            background: var(--ios-bg-primary);
            padding: 3px 10px;
            border-radius: 999px;
            border: 1px solid var(--ios-border);
        }

        /* Snapchat 右上角更多操作抽屉 (清空/删好友/拉黑) */
        .snap-dropdown-menu {
            position: absolute;
            top: 48px;
            right: 12px;
            width: 175px;
            background: var(--ios-bg-secondary);
            border: 1px solid var(--ios-border);
            border-radius: var(--radius-md);
            box-shadow: var(--shadow-float);
            z-index: 80;
            overflow: hidden;
        }
        .snap-menu-item {
            padding: 10px 14px;
            font-size: 12.5px;
            font-weight: 600;
            display: flex;
            align-items: center;
            gap: 8px;
            cursor: pointer;
            border-bottom: 1px solid var(--ios-border);
        }
        .snap-menu-item:last-child { border-bottom: none; }
        .snap-menu-item:hover { background: var(--ios-bg-primary); }
        .snap-menu-item.danger { color: var(--accent-red); }

        /* Snapchat 多选删除模式 */
        .snap-select-row {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 4px 6px;
            border-radius: var(--radius-sm);
            border: 1px solid transparent;
            cursor: pointer;
            transition: var(--transition-base);
        }
        .snap-select-row:hover { background: var(--ios-bg-primary); }
        .snap-select-row:active { transform: scale(0.99); }
        .snap-select-row.checked {
            border-color: var(--accent-red);
            background: rgba(255, 59, 48, 0.06);
        }
        .snap-select-check {
            width: 20px;
            height: 20px;
            border-radius: 50%;
            border: 2px solid var(--ios-text-muted);
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 10px;
            color: transparent;
            flex-shrink: 0;
            transition: var(--transition-base);
        }
        .snap-select-row.checked .snap-select-check {
            background: var(--accent-red);
            border-color: var(--accent-red);
            color: #ffffff;
        }
        .snap-select-body {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            pointer-events: none;
        }
        .snap-select-bar {
            padding: 8px 12px;
            background: var(--ios-bg-secondary);
            border-top: 1px solid var(--ios-border);
            display: flex;
            align-items: center;
            gap: 8px;
            flex-shrink: 0;
        }
        .snap-select-bar .modal-btn {
            padding: 8px 6px;
            font-size: 12px;
            transition: var(--transition-base);
        }
        .snap-select-bar .modal-btn:hover { filter: brightness(0.95); transform: translateY(-1px); }
        .snap-select-bar .modal-btn:active { transform: scale(0.96); }
        .snap-select-bar .modal-btn:disabled { opacity: 0.45; cursor: not-allowed; transform: none; }

        /* ====================================================================
           4. Tinder (流式划卡 + 多图描述切换 + 配对私聊)
           ==================================================================== */
        .tinder-container {
            flex: 1;
            display: flex;
            flex-direction: column;
            background: var(--ios-bg-primary);
            overflow: hidden;
        }
        .tinder-header {
            padding: 10px 16px;
            background: var(--ios-bg-secondary);
            border-bottom: 1px solid var(--ios-border);
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-shrink: 0;
        }
        .tinder-logo {
            font-size: 18px;
            font-weight: 800;
            background: var(--tinder-gradient);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .tinder-deck-stage {
            flex: 1;
            padding: 14px;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            overflow: hidden;
        }
        .tinder-card {
            flex: 1;
            min-height: 0;
            border-radius: var(--radius-lg);
            background: linear-gradient(165deg, #1e1b4b 0%, #311042 55%, #0f172a 100%);
            color: #ffffff;
            position: relative;
            overflow-y: auto;
            overflow-x: hidden;
            scrollbar-width: none;
            box-shadow: 0 14px 30px rgba(0, 0, 0, 0.28);
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            gap: 10px;
            padding: 16px;
        }
        .tinder-card::-webkit-scrollbar {
            display: none;
        }
        .tinder-photo-bars {
            display: flex;
            gap: 5px;
            z-index: 5;
        }
        .tinder-bar {
            flex: 1;
            height: 4px;
            border-radius: 99px;
            background: rgba(255, 255, 255, 0.3);
            cursor: pointer;
        }
        .tinder-bar.active {
            background: #ffffff;
        }
        .tinder-scene-box {
            my: auto;
            padding: 18px 14px;
            border-radius: var(--radius-md);
            background: rgba(0, 0, 0, 0.38);
            backdrop-filter: blur(8px);
            border: 1px solid rgba(255, 255, 255, 0.16);
            font-size: 13.5px;
            line-height: 1.6;
            text-align: center;
            cursor: pointer;
        }
        .tinder-bio-info {
            z-index: 5;
        }
        .tinder-name-line {
            display: flex;
            align-items: center;
            gap: 10px;
            font-size: 22px;
            font-weight: 800;
        }
        .tinder-job-line {
            font-size: 12px;
            opacity: 0.85;
            margin-top: 3px;
        }
        .tinder-bio-text {
            font-size: 12.5px;
            line-height: 1.45;
            margin-top: 8px;
            opacity: 0.95;
        }
        .tinder-tags-row {
            display: flex;
            flex-wrap: wrap;
            gap: 6px;
            margin-top: 8px;
        }
        .tinder-tag {
            font-size: 10px;
            padding: 3px 9px;
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.18);
            font-weight: 600;
        }
        .tinder-controls {
            padding-top: 14px;
            display: flex;
            justify-content: center;
            align-items: center;
            gap: 20px;
            flex-shrink: 0;
        }
        .tinder-circle-btn {
            width: 52px;
            height: 52px;
            border-radius: 50%;
            background: var(--ios-bg-secondary);
            border: 1px solid var(--ios-border);
            box-shadow: 0 6px 16px rgba(0,0,0,0.1);
            font-size: 22px;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: var(--transition-base);
        }
        .tinder-circle-btn:hover { transform: scale(1.1); }
        .tinder-circle-btn.nope { color: #f43f5e; }
        .tinder-circle-btn.super { color: #38bdf8; width: 44px; height: 44px; font-size: 18px; }
        .tinder-circle-btn.like { color: #10b981; }

        /* Tinder 专属私聊界面 */
        .tinder-chat-shell {
            flex: 1;
            display: flex;
            flex-direction: column;
            background: var(--tinder-chat-bg);
            color: var(--ios-text-primary);
            overflow: hidden;
        }
        .tinder-chat-header {
            padding: 8px 14px 10px;
            background: var(--ios-bg-secondary);
            border-bottom: 1px solid var(--ios-border);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            flex-shrink: 0;
        }
        .tinder-chat-nav-btn {
            width: 32px;
            height: 32px;
            border-radius: 50%;
            border: none;
            background: transparent;
            color: var(--ios-text-secondary);
            font-size: 15px;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: var(--transition-base);
            flex-shrink: 0;
        }
        .tinder-chat-nav-btn:hover {
            background: var(--ios-bg-primary);
            color: var(--tinder-pink);
        }
        .tinder-chat-nav-btn:active {
            transform: scale(0.9);
        }
        .tinder-chat-nav-btn.danger:hover {
            color: var(--accent-red);
        }
        .tinder-chat-peer {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 4px;
        }
        .tinder-chat-avatar-ring {
            padding: 2px;
            border-radius: 50%;
            background: var(--tinder-gradient);
            display: inline-flex;
        }
        .tinder-chat-avatar-ring .npc-avatar {
            width: 34px;
            height: 34px;
            border: 2px solid var(--ios-bg-secondary);
            font-size: 13px;
        }
        .tinder-chat-peer-name {
            font-size: var(--fs-md);
            font-weight: 800;
            color: var(--ios-text-primary);
            display: flex;
            align-items: center;
            gap: 4px;
            max-width: 100%;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .tinder-verified-badge {
            color: var(--accent-blue);
            font-size: 12px;
            flex-shrink: 0;
        }
        .tinder-chat-actions {
            display: flex;
            align-items: center;
            gap: 2px;
            flex-shrink: 0;
        }
        .tinder-chat-stream {
            flex: 1;
            padding: 14px 12px 16px;
            display: flex;
            flex-direction: column;
            gap: 10px;
        }
        .tinder-match-banner {
            display: flex;
            flex-direction: column;
            align-items: center;
            text-align: center;
            gap: 6px;
            padding: 10px 14px 14px;
            border-bottom: 1px solid var(--ios-border);
        }
        .tinder-match-pill {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            padding: 3px 10px;
            border-radius: 999px;
            background: var(--tinder-chip-bg);
            border: 1px solid var(--tinder-chip-border);
            color: var(--tinder-pink);
            font-size: var(--fs-xs);
            font-weight: 700;
            letter-spacing: 0.2px;
        }
        .tinder-match-meta {
            font-size: var(--fs-xs);
            color: var(--ios-text-secondary);
        }
        .tinder-empty-hero {
            flex: 1;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            text-align: center;
            gap: 10px;
            padding: 20px 12px;
        }
        .tinder-empty-hero .tinder-chat-avatar-ring {
            padding: 3px;
        }
        .tinder-empty-hero .npc-avatar {
            width: 72px;
            height: 72px;
            font-size: 26px;
        }
        .tinder-empty-title {
            font-size: var(--fs-md);
            font-weight: 800;
            color: var(--ios-text-primary);
        }
        .tinder-empty-sub {
            font-size: var(--fs-sm);
            color: var(--ios-text-secondary);
            line-height: 1.5;
        }
        .tinder-icebreaker-list {
            display: flex;
            flex-wrap: wrap;
            justify-content: center;
            gap: 8px;
            padding-top: 6px;
        }
        .tinder-icebreaker-chip {
            padding: 6px 12px;
            border-radius: 999px;
            background: var(--tinder-chip-bg);
            border: 1px solid var(--tinder-chip-border);
            color: var(--tinder-pink);
            font-size: var(--fs-xs);
            font-weight: 600;
            cursor: pointer;
            transition: var(--transition-base);
        }
        .tinder-icebreaker-chip:hover {
            background: var(--tinder-gradient);
            color: #ffffff;
            border-color: transparent;
            transform: translateY(-1px);
        }
        .tinder-icebreaker-chip:active {
            transform: scale(0.95);
        }
        .tinder-msg-row {
            display: flex;
            align-items: flex-end;
            gap: 8px;
            width: 100%;
        }
        .tinder-msg-row.is-me {
            justify-content: flex-end;
        }
        .tinder-msg-row .tinder-mini-ava {
            width: 28px;
            height: 28px;
            font-size: 11px;
            border: 1px solid var(--ios-border);
        }
        .tinder-msg-col {
            display: flex;
            flex-direction: column;
            gap: 4px;
            max-width: 76%;
            min-width: 0;
        }
        .tinder-msg-row.is-me .tinder-msg-col {
            align-items: flex-end;
            max-width: 80%;
        }
        .tinder-bubble-wrap {
            display: flex;
            align-items: center;
            gap: 6px;
            max-width: 100%;
        }
        .tinder-bubble {
            padding: 10px 14px;
            border-radius: 20px;
            font-size: var(--fs-md);
            line-height: 1.48;
            word-break: break-word;
            white-space: pre-wrap;
        }
        .tinder-msg-row.is-other .tinder-bubble {
            background: var(--tinder-bubble-other-bg);
            color: var(--tinder-bubble-other-text);
            border-bottom-left-radius: 6px;
        }
        .tinder-msg-row.is-me .tinder-bubble {
            background: var(--tinder-bubble-me-bg);
            color: var(--tinder-bubble-me-text);
            border-bottom-right-radius: 6px;
            box-shadow: 0 3px 10px rgba(10, 116, 245, 0.22);
        }
        .tinder-msg-like-btn {
            width: 26px;
            height: 26px;
            border-radius: 50%;
            border: none;
            background: transparent;
            color: var(--ios-text-muted);
            font-size: 13px;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
            transition: var(--transition-base);
        }
        .tinder-msg-like-btn:hover {
            color: var(--tinder-pink);
            transform: scale(1.15);
        }
        .tinder-msg-like-btn:active {
            transform: scale(0.88);
        }
        .tinder-msg-like-btn.liked {
            color: var(--tinder-pink);
        }
        .tinder-msg-time {
            font-size: 10px;
            color: var(--ios-text-muted);
            padding: 0 4px;
            display: flex;
            align-items: center;
            gap: 4px;
        }
        .tinder-chat-divider {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 6px 0;
            user-select: none;
        }
        .tinder-chat-divider-line {
            flex: 1;
            height: 1px;
            background: linear-gradient(90deg, transparent, var(--tinder-chip-border), transparent);
        }
        .tinder-chat-divider-badge {
            padding: 2px 10px;
            border-radius: 999px;
            background: var(--tinder-chip-bg);
            border: 1px solid var(--tinder-chip-border);
            color: var(--tinder-pink);
            font-size: 10px;
            font-weight: 700;
            white-space: nowrap;
        }
        .tinder-composer-bar {
            padding: 10px 12px;
            background: var(--ios-bg-secondary);
            border-top: 1px solid var(--ios-border);
            flex-shrink: 0;
        }
        .tinder-composer-pill {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 4px 5px 4px 14px;
            border-radius: 999px;
            background: var(--tinder-composer-bg);
            border: 1.5px solid var(--ios-border);
            transition: var(--transition-base);
        }
        .tinder-composer-pill:focus-within {
            border-color: var(--tinder-pink);
            box-shadow: 0 0 0 3px var(--tinder-chip-bg);
        }
        .tinder-composer-input {
            flex: 1;
            min-width: 0;
            border: none;
            background: transparent;
            color: var(--ios-text-primary);
            font-size: var(--fs-md);
            outline: none;
            padding: 6px 0;
        }
        .tinder-composer-input::placeholder {
            color: var(--ios-text-muted);
        }
        .tinder-send-pill-btn {
            padding: 7px 14px;
            border-radius: 999px;
            border: none;
            background: var(--tinder-gradient);
            color: #ffffff;
            font-size: var(--fs-sm);
            font-weight: 700;
            letter-spacing: 0.3px;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            gap: 5px;
            flex-shrink: 0;
            box-shadow: 0 4px 12px rgba(254, 60, 114, 0.3);
            transition: var(--transition-base);
        }
        .tinder-send-pill-btn:hover {
            transform: translateY(-1px);
            box-shadow: 0 6px 16px rgba(254, 60, 114, 0.42);
        }
        .tinder-send-pill-btn:active {
            transform: scale(0.94);
        }

        /* ====================================================================
           5. 通用底部输入栏 & 模态框 (头像自定义工作台 / 确认弹窗)
           ==================================================================== */
        .bottom-composer {
            padding: 8px 12px;
            background: var(--ios-bg-secondary);
            border-top: 1px solid var(--ios-border);
            display: flex;
            align-items: center;
            gap: 8px;
            flex-shrink: 0;
        }
        .snap-container .bottom-composer {
            background: transparent;
            border-top-color: transparent;
        }
        .composer-input {
            flex: 1;
            min-width: 0;
            padding: 8px 12px;
            border-radius: 999px;
            border: 1px solid var(--ios-border);
            background: var(--ios-bg-primary);
            color: var(--ios-text-primary);
            font-size: 13px;
            outline: none;
            transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
        }
        .snap-container .composer-input {
            background: rgba(242, 242, 247, 0.56);
            backdrop-filter: blur(16px) saturate(160%);
            -webkit-backdrop-filter: blur(16px) saturate(160%);
            border-color: rgba(17, 24, 39, 0.12);
            box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.65);
        }
        .phone-shell.theme-dark .snap-container .composer-input {
            background: rgba(255, 255, 255, 0.08);
            border-color: rgba(255, 255, 255, 0.16);
            box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
        }
        .snap-container .composer-input:focus {
            border-color: var(--snap-blue);
            box-shadow: 0 0 0 2px rgba(14, 173, 255, 0.16);
        }
        .composer-send-btn {
            padding: 7px 14px;
            border-radius: 999px;
            border: none;
            background: var(--accent-blue);
            color: #ffffff;
            font-size: 12px;
            font-weight: 700;
            cursor: pointer;
            transition: var(--transition-base);
        }
        .composer-send-btn:hover { opacity: 0.9; }
        /* 小飞机圆形发送按钮 */
        .composer-send-btn.send-plane {
            width: 34px;
            height: 34px;
            padding: 0;
            border-radius: 50%;
            flex-shrink: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 14px;
            box-shadow: 0 4px 10px rgba(0, 122, 255, 0.28);
        }
        .composer-send-btn.send-plane i {
            transform: translate(-1px, 1px);
            transition: var(--transition-base);
        }
        .composer-send-btn.send-plane:hover {
            opacity: 1;
            transform: translateY(-1px);
            box-shadow: 0 6px 14px rgba(0, 122, 255, 0.38);
        }
        .composer-send-btn.send-plane:hover i {
            transform: translate(1px, -1px) rotate(-8deg);
        }
        .composer-send-btn.send-plane:active {
            transform: scale(0.9);
        }
        .composer-send-btn.send-plane:active i {
            transform: translate(4px, -4px) scale(0.85);
        }

        /* 模态遮罩弹窗 */
        .modal-backdrop {
            position: absolute;
            inset: 0;
            background: rgba(0, 0, 0, 0.55);
            backdrop-filter: blur(6px);
            z-index: 500;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
        }
        .modal-sheet {
            width: 100%;
            background: var(--ios-bg-secondary);
            color: var(--ios-text-primary);
            border-radius: var(--radius-lg);
            padding: 18px;
            box-shadow: var(--shadow-float);
            border: 1px solid var(--ios-border);
            display: flex;
            flex-direction: column;
            gap: 12px;
        }
        .modal-title {
            font-size: 16px;
            font-weight: 800;
            text-align: center;
        }
        .modal-field-label {
            font-size: 11px;
            font-weight: 700;
            color: var(--ios-text-secondary);
            margin-bottom: 4px;
        }
        .modal-input {
            width: 100%;
            padding: 8px 12px;
            border-radius: 10px;
            border: 1px solid var(--ios-border);
            background: var(--ios-bg-primary);
            color: var(--ios-text-primary);
            font-size: 12.5px;
            outline: none;
        }
        .modal-btn-row {
            display: flex;
            gap: 10px;
            margin-top: 6px;
        }
        .modal-btn {
            flex: 1;
            padding: 9px;
            border-radius: 12px;
            border: none;
            font-size: 13px;
            font-weight: 700;
            cursor: pointer;
        }
        .modal-btn.cancel {
            background: var(--ios-bg-primary);
            color: var(--ios-text-primary);
        }
        .modal-btn.primary {
            background: var(--accent-blue);
            color: #ffffff;
        }
        .modal-btn.danger {
            background: var(--accent-red);
            color: #ffffff;
        }

        /* 待发送操作暂存条 */
        .pending-queue-bar {
            display: none;
            align-items: center;
            gap: 8px;
            margin: 0 10px 4px;
            padding: 6px 6px 6px 8px;
            border-radius: 999px;
            background: var(--ios-bg-elevated);
            backdrop-filter: blur(18px);
            -webkit-backdrop-filter: blur(18px);
            border: 1px solid var(--ios-border);
            box-shadow: var(--shadow-card);
            color: var(--ios-text-primary);
            flex-shrink: 0;
            z-index: 120;
            min-width: 0;
        }
        .pending-queue-bar.show {
            display: flex;
            animation: pendingPop 0.32s cubic-bezier(0.34, 1.56, 0.64, 1);
        }
        @keyframes pendingPop {
            from { opacity: 0; transform: translateY(8px) scale(0.96); }
            to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .phone-screen.on-home .pending-queue-bar {
            background: var(--ios-glass);
            border-color: var(--ios-glass-border);
        }
        .pending-queue-icon {
            width: 28px;
            height: 28px;
            border-radius: 50%;
            background: var(--accent-blue);
            color: #ffffff;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: var(--fs-xs);
            flex-shrink: 0;
        }
        .pending-queue-info {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            line-height: 1.25;
        }
        .pending-queue-title {
            font-size: var(--fs-xs);
            font-weight: 800;
        }
        .pending-queue-num {
            color: var(--accent-blue);
            padding: 0 2px;
        }
        .pending-queue-preview {
            font-size: 10px;
            color: var(--ios-text-secondary);
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .pending-queue-btn {
            border: none;
            border-radius: 999px;
            padding: 6px 12px;
            font-size: var(--fs-xs);
            font-weight: 700;
            cursor: pointer;
            display: flex;
            align-items: center;
            gap: 5px;
            flex-shrink: 0;
            transition: var(--transition-base);
        }
        .pending-queue-btn.ghost {
            background: var(--ios-bg-primary);
            color: var(--ios-text-secondary);
            padding: 6px 9px;
        }
        .pending-queue-btn.ghost:hover {
            color: var(--accent-red);
            transform: translateY(-1px);
        }
        .pending-queue-btn.primary {
            background: var(--accent-blue);
            color: #ffffff;
            box-shadow: 0 4px 10px rgba(0, 122, 255, 0.3);
        }
        .pending-queue-btn.primary:hover {
            transform: translateY(-1px);
            box-shadow: 0 6px 14px rgba(0, 122, 255, 0.4);
        }
        .pending-queue-btn:active {
            transform: scale(0.92);
        }

        /* ====================================================================
           电话 App (最近通话 / 通讯录 / 拨号盘 / 沉浸式语音通话页)
           ==================================================================== */
        .phone-app-container {
            flex: 1;
            display: flex;
            flex-direction: column;
            background: var(--ios-bg-secondary);
            color: var(--ios-text-primary);
            overflow: hidden;
        }
        .phone-call-screen {
            flex: 1;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            padding: 18px 16px 16px;
            background: radial-gradient(circle at 50% 20%, rgba(16, 185, 129, 0.24) 0%, transparent 55%),
                        linear-gradient(180deg, #0f172a 0%, #090d16 100%);
            color: #ffffff;
            overflow: hidden;
        }
        .call-transcript-box {
            flex: 1;
            margin: 12px 0;
            padding: 10px 12px;
            border-radius: var(--radius-md);
            background: rgba(255, 255, 255, 0.07);
            border: 1px solid rgba(255, 255, 255, 0.12);
            display: flex;
            flex-direction: column;
            gap: 8px;
        }
        .call-line-item {
            padding: 8px 10px;
            border-radius: 12px;
            background: rgba(255, 255, 255, 0.1);
            font-size: 12.5px;
            line-height: 1.45;
            align-self: flex-start;
            max-width: 92%;
        }
        .call-line-item.is-me {
            background: rgba(52, 199, 89, 0.25);
            border: 1px solid rgba(52, 199, 89, 0.45);
            align-self: flex-end;
        }
        .call-ctrl-row {
            display: flex;
            justify-content: center;
            align-items: center;
            gap: 22px;
            padding-top: 6px;
        }
        .call-ctrl-btn {
            width: 50px;
            height: 50px;
            border-radius: 50%;
            border: 1px solid rgba(255, 255, 255, 0.2);
            background: rgba(255, 255, 255, 0.14);
            color: #ffffff;
            font-size: 18px;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: var(--transition-base);
        }
        .call-ctrl-btn.active {
            background: #ffffff;
            color: #0f172a;
        }
        .call-ctrl-btn.hangup {
            width: 58px;
            height: 58px;
            background: var(--accent-red);
            border-color: var(--accent-red);
            font-size: 21px;
            box-shadow: 0 6px 20px rgba(255, 59, 48, 0.45);
        }
        .keypad-grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 12px 18px;
            padding: 10px 28px;
        }
        .keypad-btn {
            height: 54px;
            border-radius: 999px;
            border: 1px solid var(--ios-border);
            background: var(--ios-bg-primary);
            color: var(--ios-text-primary);
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            user-select: none;
            transition: var(--transition-base);
        }
        .keypad-btn:active {
            transform: scale(0.92);
            background: var(--accent-green);
            color: #ffffff;
        }

        /* 电话联系人名字（点击修改备注） */
        .snap-thread-item.phone-contact-row {
            cursor: default;
        }
        .phone-name-edit {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            padding: 1px 6px;
            margin-left: -6px;
            border-radius: 6px;
            cursor: pointer;
            transition: var(--transition-base);
        }
        .phone-name-edit:hover {
            background: rgba(52, 199, 89, 0.12);
            color: var(--accent-green);
        }
        .phone-name-edit:active {
            transform: scale(0.96);
        }
        .phone-name-edit-icon {
            font-size: 9px;
            color: var(--ios-text-muted);
        }
        .phone-name-origin {
            font-size: 11px;
            font-weight: 500;
            color: var(--ios-text-secondary);
        }
        .phone-log-transcript-chip {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            margin-top: 5px;
            padding: 3px 9px;
            border-radius: 999px;
            background: rgba(52, 199, 89, 0.12);
            border: 1px solid rgba(52, 199, 89, 0.28);
            color: var(--accent-green);
            font-size: 10.5px;
            font-weight: 700;
            cursor: pointer;
            transition: var(--transition-base);
        }
        .phone-log-transcript-chip:hover {
            background: rgba(52, 199, 89, 0.22);
            transform: translateY(-1px);
        }
        .phone-log-transcript-chip:active {
            transform: scale(0.95);
        }
        .phone-history-chat-box {
            max-height: 290px;
            overflow-y: auto;
            padding: 10px;
            border-radius: var(--radius-md);
            background: var(--ios-bg-primary);
            border: 1px solid var(--ios-border);
            display: flex;
            flex-direction: column;
            gap: 8px;
        }
        .phone-history-bubble {
            padding: 8px 10px;
            border-radius: 12px;
            background: var(--ios-bg-secondary);
            border: 1px solid var(--ios-border);
            font-size: 12px;
            line-height: 1.45;
            color: var(--ios-text-primary);
            align-self: flex-start;
            max-width: 92%;
            word-break: break-word;
        }
        .phone-history-bubble.is-me {
            background: rgba(52, 199, 89, 0.14);
            border-color: rgba(52, 199, 89, 0.35);
            align-self: flex-end;
        }

        /* ====================================================================
           Telegram 群聊 App (仿 iOS Telegram 原生视觉：三栏顶栏 / 经典底纹 / 气泡尾巴 / 胶囊底栏)
           ==================================================================== */
        .tg-container {
            flex: 1;
            display: flex;
            flex-direction: column;
            background: var(--tg-list-bg);
            color: var(--ios-text-primary);
            overflow: hidden;
            position: relative;
        }
        /* 列表页与群聊页顶栏 */
        .tg-header {
            position: relative;
            min-height: 46px;
            padding: 6px 12px;
            background: var(--tg-bar-glass);
            backdrop-filter: blur(20px) saturate(160%);
            -webkit-backdrop-filter: blur(20px) saturate(160%);
            border-bottom: 1px solid var(--tg-bar-border);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            flex-shrink: 0;
            z-index: 20;
        }
        .tg-header.is-chat-nav {
            display: grid;
            grid-template-columns: minmax(56px, 1fr) minmax(0, 2.2fr) minmax(56px, 1fr);
            align-items: center;
            gap: 6px;
            padding: 6px 10px;
        }
        .tg-header.is-list-nav {
            display: grid;
            grid-template-columns: 1fr auto 1fr;
            align-items: center;
        }
        .tg-back-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 30px;
            height: 30px;
            border-radius: 50%;
            border: none;
            background: transparent;
            color: var(--tg-blue);
            cursor: pointer;
            padding: 0;
            justify-self: start;
            transition: var(--transition-base);
        }
        .tg-back-btn i {
            font-size: 16px;
        }
        .tg-back-btn:hover {
            background: rgba(42, 171, 238, 0.12);
        }
        .tg-back-btn:active {
            transform: scale(0.94);
        }
        .tg-list-brand {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 7px;
            font-weight: 700;
            font-size: 16px;
            letter-spacing: -0.2px;
        }
        .tg-title-center {
            min-width: 0;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            text-align: center;
            cursor: pointer;
            padding: 2px 4px;
            border-radius: 8px;
            transition: var(--transition-base);
        }
        .tg-title-center:hover {
            background: rgba(42, 171, 238, 0.08);
        }
        .tg-group-title {
            max-width: 100%;
            font-size: 14.5px;
            font-weight: 700;
            line-height: 1.2;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 4px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .tg-group-sub {
            max-width: 100%;
            font-size: 11px;
            line-height: 1.25;
            color: var(--ios-text-secondary);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            margin-top: 1px;
        }
        .tg-header-actions {
            display: flex;
            align-items: center;
            justify-content: flex-end;
            gap: 8px;
            flex-shrink: 0;
        }
        .tg-nav-avatar {
            width: 32px;
            height: 32px;
            font-size: 12px;
            border-width: 1px;
        }
        .tg-icon-action {
            cursor: pointer;
            color: var(--tg-blue);
            font-size: 15px;
            width: 26px;
            height: 26px;
            border-radius: 50%;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            transition: var(--transition-base);
        }
        .tg-icon-action:hover {
            background: rgba(42, 171, 238, 0.12);
            transform: scale(1.06);
        }
        .tg-icon-action:active {
            transform: scale(0.9);
        }
        /* 仿 Telegram 群聊列表项 */
        .tg-list-item {
            padding: 9px 14px;
            display: flex;
            align-items: center;
            gap: 11px;
            cursor: pointer;
            background: var(--tg-list-bg);
            position: relative;
            transition: background 0.18s ease;
        }
        .tg-list-item::after {
            content: '';
            position: absolute;
            left: 73px;
            right: 0;
            bottom: 0;
            height: 1px;
            background: var(--tg-bar-border);
        }
        .tg-list-item:hover {
            background: var(--tg-list-hover);
        }
        .tg-list-ava {
            width: 48px;
            height: 48px;
            font-size: 17px;
            border: none;
        }
        .tg-list-body {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 4px;
        }
        .tg-list-top {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 6px;
        }
        .tg-list-name {
            font-size: 14.5px;
            font-weight: 700;
            color: var(--ios-text-primary);
            display: inline-flex;
            align-items: center;
            gap: 5px;
            min-width: 0;
        }
        .tg-list-time {
            font-size: 11.5px;
            color: var(--ios-text-muted);
            flex-shrink: 0;
        }
        .tg-list-bottom {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
        }
        .tg-list-preview {
            font-size: 12.5px;
            color: var(--ios-text-secondary);
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            flex: 1;
            min-width: 0;
        }
        .tg-list-sender-hi {
            color: var(--ios-text-primary);
            font-weight: 600;
        }
        .tg-unread-badge {
            min-width: 20px;
            height: 20px;
            padding: 0 6px;
            border-radius: 999px;
            background: var(--tg-blue);
            color: #ffffff;
            font-size: 11px;
            font-weight: 700;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
        }
        .tg-unread-badge.muted {
            background: var(--ios-text-muted);
            opacity: 0.72;
        }
        /* Telegram 群聊内页：容器、顶栏与聊天底纹融为一体，顶栏保持与底栏一致的完全透明 */
        .tg-container.is-chat {
            background: transparent;
        }
        .tg-container.is-chat .tg-header {
            background: transparent;
            border-bottom-color: transparent;
            backdrop-filter: none;
            -webkit-backdrop-filter: none;
        }
        .tg-container.is-chat .tg-chat-stage {
            background: transparent;
        }
        .tg-container.is-chat .tg-chat-stage::before {
            opacity: 0;
        }
        /* 仿 Telegram 置顶消息横幅（聊天内页以悬浮轻透毛玻璃胶囊呈现，与底部输入框呼应） */
        .tg-announce-bar {
            margin: 2px 10px 4px;
            padding: 6px 11px;
            border-radius: 12px;
            background: rgba(255, 255, 255, 0.46);
            backdrop-filter: blur(16px) saturate(160%);
            -webkit-backdrop-filter: blur(16px) saturate(160%);
            border: 1px solid rgba(255, 255, 255, 0.56);
            box-shadow: 0 2px 8px rgba(15, 35, 52, 0.06);
            display: flex;
            align-items: center;
            gap: 9px;
            cursor: pointer;
            flex-shrink: 0;
            z-index: 15;
            transition: background 0.18s ease, transform 0.18s ease;
        }
        .phone-shell.theme-dark .tg-announce-bar {
            background: rgba(23, 33, 43, 0.5);
            border-color: rgba(255, 255, 255, 0.12);
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.22);
        }
        .tg-announce-bar:hover {
            filter: brightness(1.03);
        }
        .tg-pin-indicator {
            width: 2.5px;
            height: 26px;
            border-radius: 99px;
            background: var(--tg-blue);
            flex-shrink: 0;
        }
        .tg-pin-content {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 1px;
        }
        .tg-pin-label {
            font-size: 11px;
            font-weight: 700;
            color: var(--tg-blue);
            line-height: 1.2;
        }
        .tg-announce-text {
            font-size: 12px;
            color: var(--ios-text-secondary);
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            line-height: 1.25;
        }
        .tg-pin-icon {
            color: var(--tg-icon-muted);
            font-size: 12px;
            flex-shrink: 0;
        }
        /* 仿 Telegram 经典涂鸦壁纸聊天视口 */
        .tg-chat-stage {
            position: relative;
            flex: 1;
            min-height: 0;
            display: flex;
            flex-direction: column;
            background: var(--tg-chat-bg);
            overflow: hidden;
        }
        .tg-chat-stage::before {
            content: '';
            position: absolute;
            inset: 0;
            pointer-events: none;
            opacity: var(--tg-chat-pattern-opacity);
            background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 120 120' fill='none' stroke='%232e5b49' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M16 24l18-7-6 18-4-7-8-4z'/%3E%3Ccircle cx='86' cy='22' r='7'/%3E%3Cpath d='M82 22h8M86 18v8'/%3E%3Cpath d='M48 56c0-5 4-9 9-9s9 4 9 9-4 9-9 9h-9v-9z'/%3E%3Cpath d='M18 88c0-6 5-10 11-10 4 0 8 2 9 6 3 0 6 3 6 6s-3 6-6 6H23c-3 0-5-3-5-8z'/%3E%3Cpath d='M86 78l4 8 9 1-7 6 2 9-8-4-8 4 2-9-7-6 9-1 4-8z'/%3E%3Ccircle cx='56' cy='18' r='2.5'/%3E%3Ccircle cx='104' cy='54' r='2.5'/%3E%3Ccircle cx='62' cy='102' r='2.5'/%3E%3C/svg%3E");
            background-size: 120px 120px;
            z-index: 0;
        }
        .phone-shell.theme-dark .tg-chat-stage::before {
            background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 120 120' fill='none' stroke='%236fa8dc' stroke-width='1.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M16 24l18-7-6 18-4-7-8-4z'/%3E%3Ccircle cx='86' cy='22' r='7'/%3E%3Cpath d='M82 22h8M86 18v8'/%3E%3Cpath d='M48 56c0-5 4-9 9-9s9 4 9 9-4 9-9 9h-9v-9z'/%3E%3Cpath d='M18 88c0-6 5-10 11-10 4 0 8 2 9 6 3 0 6 3 6 6s-3 6-6 6H23c-3 0-5-3-5-8z'/%3E%3Cpath d='M86 78l4 8 9 1-7 6 2 9-8-4-8 4 2-9-7-6 9-1 4-8z'/%3E%3Ccircle cx='56' cy='18' r='2.5'/%3E%3Ccircle cx='104' cy='54' r='2.5'/%3E%3Ccircle cx='62' cy='102' r='2.5'/%3E%3C/svg%3E");
        }
        .tg-chat-area {
            position: relative;
            z-index: 1;
            flex: 1;
            padding: 8px 9px 10px;
            display: flex;
            flex-direction: column;
            gap: 5px;
        }
        .tg-sys-pill {
            align-self: center;
            padding: 2px 9px;
            border-radius: 999px;
            background: var(--tg-sys-bg);
            backdrop-filter: blur(8px);
            -webkit-backdrop-filter: blur(8px);
            color: var(--tg-sys-text);
            font-size: 10px;
            font-weight: 600;
            text-align: center;
            max-width: 84%;
            word-break: break-word;
            margin: 2px 0;
        }
        .tg-new-divider {
            align-self: stretch;
            display: flex;
            align-items: center;
            justify-content: center;
            margin: 3px 0;
            user-select: none;
        }
        .tg-new-divider-pill {
            padding: 2px 10px;
            border-radius: 999px;
            background: var(--tg-sys-bg);
            backdrop-filter: blur(8px);
            -webkit-backdrop-filter: blur(8px);
            color: var(--tg-sys-text);
            font-size: 10px;
            font-weight: 700;
            letter-spacing: 0.2px;
        }
        .tg-msg-row {
            display: flex;
            align-items: flex-end;
            gap: 5px;
            width: 100%;
        }
        .tg-msg-row.is-me {
            justify-content: flex-end;
            padding-right: 4px;
        }
        .tg-msg-row.is-other {
            padding-left: 2px;
        }
        .tg-msg-row .tg-mini-ava {
            width: 24px;
            height: 24px;
            font-size: 9.5px;
            border: none;
            box-shadow: 0 1px 3px rgba(0, 0, 0, 0.16);
        }
        .tg-bubble {
            max-width: 74%;
            min-width: 60px;
            padding: 5px 9px 4px;
            border-radius: 14px;
            box-shadow: var(--tg-bubble-shadow);
            word-break: break-word;
            position: relative;
        }
        .tg-msg-row.is-other .tg-bubble {
            background: var(--tg-bubble-other-bg);
            color: var(--tg-bubble-other-text);
            border: 1px solid var(--tg-bubble-other-border);
            border-bottom-left-radius: 5px;
            margin-left: 3px;
        }
        .tg-msg-row.is-other .tg-bubble::after {
            content: '';
            position: absolute;
            left: -6px;
            bottom: -1px;
            width: 11px;
            height: 15px;
            background: var(--tg-bubble-other-bg);
            -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 11 15'%3E%3Cpath d='M11 0v15H0c4.8-1.4 7.5-5.6 7.8-15H11z'/%3E%3C/svg%3E") no-repeat center / contain;
            mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 11 15'%3E%3Cpath d='M11 0v15H0c4.8-1.4 7.5-5.6 7.8-15H11z'/%3E%3C/svg%3E") no-repeat center / contain;
            pointer-events: none;
        }
        .tg-msg-row.is-me .tg-bubble {
            background: var(--tg-bubble-me-bg);
            color: var(--tg-bubble-me-text);
            border: 1px solid var(--tg-bubble-me-border);
            border-bottom-right-radius: 5px;
            margin-right: 3px;
        }
        .tg-msg-row.is-me .tg-bubble::after {
            content: '';
            position: absolute;
            right: -6px;
            bottom: -1px;
            width: 11px;
            height: 15px;
            background: var(--tg-bubble-me-tail);
            -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 11 15'%3E%3Cpath d='M0 0v15h11c-4.8-1.4-7.5-5.6-7.8-15H0z'/%3E%3C/svg%3E") no-repeat center / contain;
            mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 11 15'%3E%3Cpath d='M0 0v15h11c-4.8-1.4-7.5-5.6-7.8-15H0z'/%3E%3C/svg%3E") no-repeat center / contain;
            pointer-events: none;
        }
        .tg-sender-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            margin-bottom: 2px;
        }
        .tg-sender-name {
            font-size: 11px;
            font-weight: 700;
            line-height: 1.2;
            cursor: pointer;
            transition: opacity 0.16s ease;
        }
        .tg-sender-name:hover {
            opacity: 0.78;
        }
        .tg-reply-quote {
            border-left: 2px solid var(--tg-blue);
            background: rgba(42, 171, 238, 0.11);
            border-radius: 6px;
            padding: 3px 7px;
            margin-bottom: 3px;
            font-size: 10.5px;
            line-height: 1.28;
            color: var(--ios-text-secondary);
        }
        .tg-msg-row.is-me .tg-reply-quote {
            border-left-color: var(--tg-bubble-me-quote-bar);
            background: var(--tg-bubble-me-quote-bg);
            color: var(--tg-bubble-me-text);
            opacity: 0.92;
        }
        .tg-reply-quote-author {
            font-weight: 700;
            color: var(--tg-blue);
        }
        .tg-msg-row.is-me .tg-reply-quote-author {
            color: var(--tg-bubble-me-accent);
        }
        .tg-msg-text {
            font-size: 12.5px;
            line-height: 1.38;
            white-space: pre-wrap;
        }
        .tg-photo-card {
            margin-top: 2px;
            padding: 8px 10px;
            border-radius: 10px;
            background: linear-gradient(135deg, rgba(42, 171, 238, 0.15), rgba(59, 130, 246, 0.12));
            border: 1px solid rgba(42, 171, 238, 0.28);
            font-size: 11.5px;
            line-height: 1.44;
            position: relative;
        }
        .tg-photo-badge {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            font-size: 9.5px;
            font-weight: 700;
            color: var(--tg-blue);
            margin-bottom: 3px;
        }
        /* Telegram 语音气泡组件（波形 + 未听点 + 倍速 + →A 语音转文字，区分己方绿/对方蓝） */
        .tg-voice-box {
            display: flex;
            flex-direction: column;
            gap: 4px;
            min-width: 170px;
            margin-top: 1px;
        }
        .tg-voice-top {
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .tg-voice-play-btn {
            width: 32px;
            height: 32px;
            border-radius: 50%;
            border: none;
            background: var(--tg-blue);
            color: #ffffff;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 11px;
            cursor: pointer;
            flex-shrink: 0;
            box-shadow: 0 2px 6px rgba(42, 171, 238, 0.28);
            transition: var(--transition-base);
        }
        .tg-msg-row.is-me .tg-voice-play-btn {
            background: var(--tg-bubble-me-accent);
            box-shadow: 0 2px 6px rgba(79, 174, 78, 0.25);
        }
        .tg-voice-play-btn:hover {
            transform: scale(1.06);
            filter: brightness(1.05);
        }
        .tg-voice-play-btn:active {
            transform: scale(0.92);
        }
        .tg-voice-mid {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 3px;
        }
        .tg-voice-wave {
            height: 18px;
            display: flex;
            align-items: center;
            gap: 2px;
            cursor: pointer;
        }
        .tg-voice-bar {
            flex: 1;
            min-height: 3px;
            border-radius: 99px;
            background: rgba(42, 171, 238, 0.3);
            transition: background 0.14s ease, transform 0.14s ease;
        }
        .tg-voice-bar.played {
            background: var(--tg-blue);
        }
        .tg-msg-row.is-me .tg-voice-bar {
            background: var(--tg-bubble-me-wave);
        }
        .tg-msg-row.is-me .tg-voice-bar.played {
            background: var(--tg-bubble-me-accent);
        }
        .tg-voice-box.is-playing .tg-voice-bar.active-pulse {
            transform: scaleY(1.22);
        }
        .tg-voice-subrow {
            display: flex;
            align-items: center;
            gap: 6px;
            font-size: 10.5px;
            color: var(--tg-bubble-other-meta);
        }
        .tg-msg-row.is-me .tg-voice-subrow {
            color: var(--tg-bubble-me-meta);
        }
        .tg-voice-unread-dot {
            width: 6px;
            height: 6px;
            border-radius: 50%;
            background: var(--tg-blue);
            flex-shrink: 0;
        }
        .tg-msg-row.is-me .tg-voice-unread-dot {
            background: var(--tg-bubble-me-accent);
        }
        .tg-voice-unread-dot.listened {
            display: none;
        }
        .tg-voice-speed-btn {
            border: none;
            background: rgba(42, 171, 238, 0.14);
            color: var(--tg-blue);
            border-radius: 999px;
            padding: 1px 6px;
            font-size: 9.5px;
            font-weight: 800;
            cursor: pointer;
            transition: var(--transition-base);
        }
        .tg-msg-row.is-me .tg-voice-speed-btn {
            background: var(--tg-bubble-me-quote-bg);
            color: var(--tg-bubble-me-accent);
        }
        .tg-voice-speed-btn:hover {
            filter: brightness(0.95);
        }
        .tg-voice-speed-btn:active {
            transform: scale(0.92);
        }
        .tg-voice-transcribe-btn {
            height: 25px;
            padding: 0 7px;
            border-radius: 7px;
            border: 1px solid rgba(42, 171, 238, 0.36);
            background: rgba(42, 171, 238, 0.1);
            color: var(--tg-blue);
            font-size: 10px;
            font-weight: 800;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            transition: var(--transition-base);
        }
        .tg-msg-row.is-me .tg-voice-transcribe-btn {
            border-color: var(--tg-bubble-me-border);
            background: var(--tg-bubble-me-quote-bg);
            color: var(--tg-bubble-me-accent);
        }
        .tg-voice-transcribe-btn:hover {
            transform: translateY(-1px);
        }
        .tg-voice-transcribe-btn:active {
            transform: scale(0.92);
        }
        .tg-voice-transcribe-btn.active {
            background: var(--tg-blue);
            border-color: var(--tg-blue);
            color: #ffffff;
        }
        .tg-msg-row.is-me .tg-voice-transcribe-btn.active {
            background: var(--tg-bubble-me-accent);
            border-color: var(--tg-bubble-me-accent);
            color: #ffffff;
        }
        .tg-voice-transcript {
            padding-top: 6px;
            border-top: 1px dashed var(--ios-border);
            display: flex;
            flex-direction: column;
            gap: 3px;
        }
        .tg-voice-transcript.collapsed {
            display: none;
        }
        .tg-voice-tone {
            font-size: 10.5px;
            font-weight: 600;
            color: var(--tg-blue);
            display: flex;
            align-items: center;
            gap: 5px;
        }
        .tg-msg-row.is-me .tg-voice-tone {
            color: var(--tg-bubble-me-accent);
        }
        .tg-voice-text {
            font-size: 11.5px;
            line-height: 1.4;
            word-break: break-word;
            white-space: pre-wrap;
        }
        .tg-bubble-meta {
            display: flex;
            align-items: center;
            justify-content: flex-end;
            gap: 5px;
            margin-top: 2px;
            font-size: 9.5px;
            line-height: 1;
            color: var(--tg-bubble-other-meta);
        }
        .tg-msg-row.is-me .tg-bubble-meta {
            color: var(--tg-bubble-me-meta);
        }
        .tg-check-icon {
            font-size: 10px;
            color: var(--tg-bubble-me-meta);
        }
        .tg-inline-reply-btn {
            border: none;
            background: transparent;
            color: inherit;
            opacity: 0.72;
            font-size: 10px;
            cursor: pointer;
            padding: 1px 4px;
            border-radius: 4px;
            transition: var(--transition-base);
        }
        .tg-inline-reply-btn:hover {
            opacity: 1;
            color: var(--tg-blue);
            background: rgba(42, 171, 238, 0.12);
        }
        .tg-inline-recall-btn:hover {
            opacity: 1;
            color: var(--accent-red);
            background: rgba(255, 59, 48, 0.12);
        }
        /* 仿 iOS Telegram 底部输入栏与回复条 */
        .tg-reply-preview-bar {
            position: relative;
            z-index: 2;
            padding: 7px 12px;
            background: rgba(255, 255, 255, 0.56);
            backdrop-filter: blur(18px) saturate(160%);
            -webkit-backdrop-filter: blur(18px) saturate(160%);
            border-top: 1px solid var(--tg-bar-border);
            display: flex;
            align-items: center;
            gap: 9px;
            font-size: 11.5px;
            flex-shrink: 0;
        }
        .phone-shell.theme-dark .tg-reply-preview-bar {
            background: rgba(23, 33, 43, 0.58);
        }
        .tg-reply-preview-icon {
            color: var(--tg-blue);
            font-size: 14px;
            flex-shrink: 0;
        }
        .tg-reply-preview-line {
            width: 2.5px;
            height: 26px;
            border-radius: 99px;
            background: var(--tg-blue);
            flex-shrink: 0;
        }
        .tg-composer {
            position: relative;
            z-index: 2;
            padding: 7px 10px;
            background: transparent;
            border-top: 1px solid transparent;
            display: flex;
            align-items: center;
            gap: 7px;
            flex-shrink: 0;
        }
        .tg-chat-stage .snap-select-bar {
            position: relative;
            z-index: 2;
        }
        .tg-attach-btn {
            width: 32px;
            height: 32px;
            border-radius: 50%;
            border: 1px solid var(--tg-input-pill-border);
            background: rgba(255, 255, 255, 0.72);
            color: var(--tg-icon-muted);
            font-size: 16px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
            transition: var(--transition-base);
        }
        .phone-shell.theme-dark .tg-attach-btn {
            background: rgba(23, 33, 43, 0.78);
        }
        .tg-attach-btn:hover,
        .tg-attach-btn.active {
            color: var(--tg-blue);
            border-color: var(--tg-blue);
            background: rgba(42, 171, 238, 0.16);
        }
        .tg-attach-btn:active {
            transform: scale(0.9);
        }
        .tg-input-pill {
            flex: 1;
            min-width: 0;
            display: flex;
            align-items: center;
            gap: 4px;
            padding: 3px 5px 3px 13px;
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.56);
            backdrop-filter: blur(18px) saturate(160%);
            -webkit-backdrop-filter: blur(18px) saturate(160%);
            border: 1px solid rgba(255, 255, 255, 0.62);
            box-shadow: 0 2px 10px rgba(15, 35, 52, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.68);
            transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
        }
        .phone-shell.theme-dark .tg-input-pill {
            background: rgba(23, 33, 43, 0.52);
            border-color: rgba(255, 255, 255, 0.16);
            box-shadow: 0 2px 10px rgba(0, 0, 0, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.08);
        }
        .tg-input-pill:focus-within {
            border-color: var(--tg-blue);
            box-shadow: 0 0 0 2px rgba(42, 171, 238, 0.14);
        }
        .tg-input-field {
            flex: 1;
            min-width: 0;
            border: none;
            background: transparent;
            color: var(--ios-text-primary);
            font-size: 13.5px;
            padding: 5px 0;
            outline: none;
        }
        .tg-input-field::placeholder {
            color: var(--ios-text-muted);
        }
        .tg-mic-inline-btn {
            width: 28px;
            height: 28px;
            border-radius: 50%;
            border: none;
            background: transparent;
            color: var(--tg-icon-muted);
            font-size: 15px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
            transition: var(--transition-base);
        }
        .tg-mic-inline-btn:hover,
        .tg-mic-inline-btn.active {
            color: var(--tg-blue);
            background: rgba(42, 171, 238, 0.12);
        }
        .tg-mic-inline-btn:active {
            transform: scale(0.9);
        }
        .tg-send-circle-btn {
            width: 34px;
            height: 34px;
            border-radius: 50%;
            border: none;
            background: var(--tg-gradient);
            color: #ffffff;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 14px;
            cursor: pointer;
            flex-shrink: 0;
            box-shadow: 0 2px 8px rgba(42, 171, 238, 0.35);
            transition: var(--transition-base);
        }
        .tg-send-circle-btn i {
            transform: translate(-1px, 1px);
        }
        .tg-send-circle-btn:hover {
            transform: translateY(-1px) scale(1.04);
            box-shadow: 0 4px 12px rgba(42, 171, 238, 0.45);
        }
        .tg-send-circle-btn:active {
            transform: scale(0.9);
        }
        .tg-compose-drawer {
            position: relative;
            z-index: 2;
            padding: 10px 12px;
            background: rgba(255, 255, 255, 0.58);
            backdrop-filter: blur(18px) saturate(160%);
            -webkit-backdrop-filter: blur(18px) saturate(160%);
            border-top: 1px solid var(--tg-bar-border);
            display: flex;
            flex-direction: column;
            gap: 7px;
            flex-shrink: 0;
        }
        .phone-shell.theme-dark .tg-compose-drawer {
            background: rgba(23, 33, 43, 0.62);
        }
        .tg-member-chips {
            display: flex;
            flex-wrap: wrap;
            gap: 6px;
            margin-top: 4px;
        }
        .tg-member-chip {
            padding: 3px 9px;
            border-radius: 999px;
            background: var(--ios-bg-secondary);
            border: 1px solid var(--ios-border);
            font-size: 11px;
            color: var(--ios-text-primary);
            cursor: pointer;
            transition: var(--transition-base);
        }
        .tg-member-chip:hover {
            border-color: var(--tg-blue);
            color: var(--tg-blue);
        }
        .tg-member-list-box {
            max-height: 230px;
            overflow-y: auto;
            display: flex;
            flex-direction: column;
            gap: 6px;
        }
        .tg-member-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            padding: 6px 8px;
            border-radius: var(--radius-sm);
            background: var(--ios-bg-primary);
        }

        /* 设置页卡片 */    
        .settings-group {  
            margin: 12px 14px;
            padding: 14px;
            border-radius: var(--radius-md);
            background: var(--ios-bg-secondary);
            border: 1px solid var(--ios-border);
            box-shadow: var(--shadow-card);
        }
        .settings-group-title {
            font-size: 12px;
            font-weight: 700;
            color: var(--ios-text-secondary);
            text-transform: uppercase;
            margin-bottom: 10px;
        }
        .settings-title-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 10px;
        }
        .settings-title-row .settings-group-title {
            margin-bottom: 0;
        }
        .settings-icon-btn {
            width: 28px;
            height: 28px;
            border-radius: 50%;
            border: 1px solid var(--ios-border);
            background: var(--ios-bg-primary);
            color: var(--accent-blue);
            font-size: 13px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
            transition: var(--transition-base);
        }
        .settings-icon-btn:hover:not(:disabled) {
            background: var(--accent-blue);
            color: #ffffff;
            border-color: var(--accent-blue);
            transform: translateY(-1px);
            box-shadow: var(--shadow-card);
        }
        .settings-icon-btn:active:not(:disabled) {
            transform: scale(0.92);
        }
        .settings-icon-btn:disabled {
            opacity: 0.6;
            cursor: default;
        }
        .wp-preset-grid {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 8px;
        }
        .wp-swatch {
            height: 48px;
            border-radius: 10px;
            cursor: pointer;
            border: 2px solid transparent;
            background-size: cover;
            background-position: center;
        }
        .wp-swatch.active {
            border-color: var(--accent-blue);
        }

        /* 悬浮窗自定义样式（简洁适配设置页） */
        .orb-style-header {
            display: flex;
            align-items: center;
            gap: 10px;
        }
        .orb-preview-stage {
            width: 52px;
            height: 52px;
            border-radius: 14px;
            background: var(--ios-bg-primary);
            border: 1px solid var(--ios-border);
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            overflow: hidden;
        }
        .orb-preview-node {
            --orb-fg: #1f2937;
            --orb-screen-fill: rgba(255, 255, 255, 0.72);
            --orb-icon-shadow: drop-shadow(0 2px 5px rgba(0, 0, 0, 0.18));
            display: flex;
            align-items: center;
            justify-content: center;
            background: transparent;
            border: none;
            box-shadow: none;
            color: var(--orb-fg);
            opacity: var(--orb-opacity, 1);
            transition: width 0.15s ease, height 0.15s ease, opacity 0.15s ease;
        }
        .orb-style-meta {
            flex: 1;
            min-width: 0;
        }
        .orb-style-title {
            font-size: 12px;
            font-weight: 700;
            color: var(--ios-text-primary);
        }
        .orb-style-sub {
            font-size: 10.5px;
            color: var(--ios-text-secondary);
            margin-top: 2px;
        }
        .orb-reset-btn {
            border: 1px solid var(--ios-border);
            background: var(--ios-bg-primary);
            color: var(--ios-text-secondary);
            border-radius: 999px;
            padding: 4px 9px;
            font-size: 11px;
            font-weight: 600;
            cursor: pointer;
            flex-shrink: 0;
            transition: var(--transition-base);
        }
        .orb-reset-btn:hover {
            color: var(--ios-text-primary);
            border-color: var(--accent-blue);
        }
        .orb-control-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
        }
        .orb-color-dots {
            display: flex;
            align-items: center;
            gap: 7px;
            flex-wrap: wrap;
        }
        .orb-color-dot {
            width: 20px;
            height: 20px;
            border-radius: 50%;
            border: 1px solid rgba(128, 128, 128, 0.28);
            padding: 0;
            cursor: pointer;
            position: relative;
            flex-shrink: 0;
            transition: transform 0.15s ease, box-shadow 0.15s ease;
        }
        .orb-color-dot:hover {
            transform: scale(1.1);
        }
        .orb-color-dot.active {
            box-shadow: 0 0 0 2px var(--ios-bg-secondary), 0 0 0 3.5px var(--accent-blue);
        }
        .orb-color-dot.is-auto {
            background: linear-gradient(135deg, #f3f4f6 50%, #1f2937 50%);
        }
        .orb-color-picker-wrap {
            width: 20px;
            height: 20px;
            border-radius: 50%;
            border: 1px solid rgba(128, 128, 128, 0.28);
            background: conic-gradient(#ff3b30, #ff9500, #ffcc00, #34c759, #007aff, #af52de, #ff2d55, #ff3b30);
            position: relative;
            overflow: hidden;
            cursor: pointer;
            flex-shrink: 0;
            transition: transform 0.15s ease, box-shadow 0.15s ease;
        }
        .orb-color-picker-wrap:hover {
            transform: scale(1.1);
        }
        .orb-color-picker-wrap.active {
            box-shadow: 0 0 0 2px var(--ios-bg-secondary), 0 0 0 3.5px var(--accent-blue);
        }
        .orb-color-picker-wrap input[type="color"] {
            position: absolute;
            inset: -4px;
            width: 28px;
            height: 28px;
            opacity: 0;
            cursor: pointer;
            border: none;
            padding: 0;
        }
        .orb-shape-pill {
            display: inline-flex;
            padding: 2px;
            border-radius: 8px;
            background: var(--ios-bg-primary);
            border: 1px solid var(--ios-border);
            flex-shrink: 0;
        }
        .orb-shape-btn {
            border: none;
            background: transparent;
            color: var(--ios-text-secondary);
            font-size: 11px;
            font-weight: 600;
            padding: 3px 8px;
            border-radius: 6px;
            cursor: pointer;
            transition: var(--transition-base);
        }
        .orb-shape-btn.active {
            background: var(--ios-bg-secondary);
            color: var(--ios-text-primary);
            box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
        }
        .orb-emoji-chips {
            display: flex;
            align-items: center;
            gap: 5px;
            flex-shrink: 0;
        }
        .orb-emoji-chip {
            width: 26px;
            height: 26px;
            border-radius: 8px;
            border: 1px solid var(--ios-border);
            background: var(--ios-bg-primary);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 13px;
            cursor: pointer;
            padding: 0;
            transition: var(--transition-base);
        }
        .orb-emoji-chip:hover {
            border-color: var(--accent-blue);
            transform: translateY(-1px);
        }
        .orb-emoji-chip.active {
            border-color: var(--accent-blue);
            background: rgba(0, 122, 255, 0.12);
        }
        .orb-slider-grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 10px;
        }
        .orb-slider-item {
            display: flex;
            flex-direction: column;
            gap: 4px;
        }
        .orb-slider-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            font-size: 11px;
            color: var(--ios-text-secondary);
        }
        .orb-slider-head strong {
            color: var(--ios-text-primary);
            font-weight: 600;
            font-variant-numeric: tabular-nums;
        }
        .orb-range-input {
            width: 100%;
            margin: 0;
            accent-color: var(--accent-blue);
            cursor: pointer;
            height: 16px;
        }

        /* 副模型独立引擎配置样式 */
        .submodel-badge {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            padding: 2px 8px;
            border-radius: 999px;
            font-size: 10px;
            font-weight: 700;
            background: var(--ios-bg-primary);
            color: var(--ios-text-secondary);
            border: 1px solid var(--ios-border);
        }
        .submodel-badge.active {
            background: rgba(52, 199, 89, 0.14);
            color: var(--accent-green);
            border-color: rgba(52, 199, 89, 0.35);
        }
        .submodel-section {
            margin-top: 10px;
            padding-top: 10px;
            border-top: 1px dashed var(--ios-border);
            display: flex;
            flex-direction: column;
            gap: 8px;
        }
        .submodel-row-2col {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 8px;
        }
        .submodel-select {
            width: 100%;
            padding: 8px 10px;
            border-radius: 10px;
            border: 1px solid var(--ios-border);
            background: var(--ios-bg-primary);
            color: var(--ios-text-primary);
            font-size: 12px;
            outline: none;
        }
        .submodel-check-row {
            display: flex;
            align-items: center;
            gap: 8px;
            font-size: 12px;
            color: var(--ios-text-primary);
            cursor: pointer;
            user-select: none;
        }
        .submodel-check-row input[type="checkbox"] {
            accent-color: var(--accent-blue);
            width: 14px;
            height: 14px;
            cursor: pointer;
        }
        .submodel-hint {
            font-size: 11px;
            color: var(--ios-text-secondary);
            line-height: 1.45;
        }
        .pending-queue-bar.is-submodel .pending-queue-icon {
            background: linear-gradient(135deg, #10b981, #0ea5e9);
        }
        .pending-queue-bar.is-submodel .pending-queue-btn.primary {
            background: linear-gradient(135deg, #10b981, #0ea5e9);
            box-shadow: 0 4px 10px rgba(16, 185, 129, 0.32);
        }
        .pending-queue-bar.is-submodel .pending-queue-num {
            color: var(--accent-green);
        }

        /* ====================================================================
           生图引擎画布槽位、悬浮工具栏与全屏预览弹窗
           ==================================================================== */
        .gen-img-slot {
            position: relative;
            width: 100%;
            border-radius: var(--radius-md);
            overflow: hidden;
            transition: var(--transition-base);
        }
        .gen-img-slot.is-ig-post {
            min-height: 170px;
            background: linear-gradient(135deg, rgba(99, 102, 241, 0.08), rgba(236, 72, 153, 0.08));
            border: 1px dashed var(--ios-border);
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: center;
        }
        .gen-img-slot.is-ig-post.has-img {
            border-style: solid;
            min-height: 120px;
            background: #0b0d14;
        }
        .gen-img-slot.is-snap {
            border-radius: 10px;
            background: linear-gradient(135deg, rgba(155, 81, 224, 0.14), rgba(14, 173, 255, 0.14));
            border: 1px solid rgba(155, 81, 224, 0.3);
        }
        .gen-img-slot.is-tg {
            border-radius: 12px;
            background: linear-gradient(135deg, rgba(42, 171, 238, 0.15), rgba(59, 130, 246, 0.12));
            border: 1px solid rgba(42, 171, 238, 0.28);
        }
        .gen-img-slot.is-tinder {
            border-radius: var(--radius-md);
            background: rgba(0, 0, 0, 0.38);
            backdrop-filter: blur(8px);
            -webkit-backdrop-filter: blur(8px);
            border: 1px solid rgba(255, 255, 255, 0.18);
        }
        .gen-img-slot.is-ig-story {
            border-radius: var(--radius-lg);
            background: rgba(255, 255, 255, 0.1);
            backdrop-filter: blur(18px);
            -webkit-backdrop-filter: blur(18px);
            border: 1px solid rgba(255, 255, 255, 0.2);
            box-shadow: 0 18px 38px rgba(0, 0, 0, 0.36);
            pointer-events: auto;
            z-index: 4;
        }
        .gen-img-text-wrap {
            padding: 20px 16px 16px;
            text-align: center;
            word-break: break-word;
            width: 100%;
        }
        .gen-img-slot.is-snap .gen-img-text-wrap,
        .gen-img-slot.is-tg .gen-img-text-wrap {
            padding: 8px 10px;
            text-align: left;
            font-size: 11.5px;
            line-height: 1.42;
        }
        .gen-img-slot.is-tinder .gen-img-text-wrap {
            padding: 22px 14px 16px;
            font-size: 13.5px;
            line-height: 1.6;
            color: #ffffff;
        }
        .gen-img-slot.is-ig-story .gen-img-text-wrap {
            padding: 24px 18px 20px;
            color: #ffffff;
        }
        .gen-img-picture-wrap {
            position: relative;
            width: 100%;
            background: #0a0c12;
            display: flex;
            align-items: center;
            justify-content: center;
            overflow: hidden;
        }
        .gen-img-picture {
            display: block;
            width: 100%;
            max-width: 100%;
            height: auto;
            max-height: 360px;
            object-fit: cover;
            cursor: zoom-in;
        }
        .gen-img-slot.is-tinder .gen-img-picture {
            max-height: 280px;
            cursor: pointer;
        }
        .gen-img-slot.is-ig-story .gen-img-picture {
            max-height: 390px;
            object-fit: contain;
        }
        .gen-img-slot.is-snap .gen-img-picture,
        .gen-img-slot.is-tg .gen-img-picture {
            max-height: 200px;
        }
        .gen-img-toolbar {
            position: absolute;
            top: 8px;
            right: 8px;
            z-index: 6;
            display: inline-flex;
            align-items: center;
            gap: 5px;
        }
        .gen-img-badge-left {
            position: absolute;
            top: 8px;
            left: 8px;
            z-index: 6;
            padding: 2px 8px;
            border-radius: 999px;
            background: rgba(15, 23, 42, 0.58);
            color: #ffffff;
            font-size: 10px;
            font-weight: 700;
            backdrop-filter: blur(8px);
            -webkit-backdrop-filter: blur(8px);
            pointer-events: none;
        }
        .gen-img-pill-btn {
            height: 26px;
            padding: 0 9px;
            border-radius: 999px;
            border: 1px solid rgba(255, 255, 255, 0.28);
            background: rgba(15, 23, 42, 0.62);
            color: #ffffff;
            font-size: 10.5px;
            font-weight: 700;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 4px;
            cursor: pointer;
            backdrop-filter: blur(10px);
            -webkit-backdrop-filter: blur(10px);
            transition: var(--transition-base);
        }
        .gen-img-pill-btn.icon-only {
            width: 26px;
            padding: 0;
        }
        .gen-img-pill-btn:hover:not(:disabled) {
            background: var(--accent-blue);
            border-color: var(--accent-blue);
            transform: translateY(-1px);
        }
        .gen-img-pill-btn:active:not(:disabled) {
            transform: scale(0.92);
        }
        .gen-img-pill-btn:disabled {
            opacity: 0.72;
            cursor: wait;
        }
        .gen-img-loading-overlay {
            position: absolute;
            inset: 0;
            z-index: 8;
            background: rgba(15, 23, 42, 0.68);
            backdrop-filter: blur(6px);
            -webkit-backdrop-filter: blur(6px);
            color: #ffffff;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 8px;
            font-size: 12px;
            font-weight: 700;
        }
        .gen-img-multi-stack {
            margin: 0 12px;
            display: flex;
            flex-direction: column;
            gap: 8px;
        }
        .ig-carousel-controls {
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 4px 2px 0;
            user-select: none;
        }
        .ig-carousel-dots {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 7px;
            flex-wrap: wrap;
        }
        .ig-carousel-dot {
            width: 7px;
            height: 7px;
            border-radius: 999px;
            border: none;
            padding: 0;
            background: var(--ios-text-muted);
            opacity: 0.42;
            cursor: pointer;
            transition: var(--transition-base);
        }
        .ig-carousel-dot:hover {
            opacity: 0.78;
        }
        .ig-carousel-dot:active {
            transform: scale(0.9);
        }
        .ig-carousel-dot.active {
            width: 20px;
            background: var(--accent-blue);
            opacity: 1;
        }
        .img-ratio-grid {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 6px;
        }
        .img-ratio-pill {
            padding: 6px 6px;
            border-radius: 10px;
            border: 1px solid var(--ios-border);
            background: var(--ios-bg-primary);
            color: var(--ios-text-secondary);
            font-size: 11px;
            font-weight: 700;
            text-align: center;
            cursor: pointer;
            transition: var(--transition-base);
        }
        .img-ratio-pill:hover {
            border-color: var(--accent-blue);
            color: var(--accent-blue);
        }
        .img-ratio-pill.active {
            background: var(--accent-blue);
            border-color: var(--accent-blue);
            color: #ffffff;
        }
        .gen-style-chips {
            display: flex;
            flex-wrap: wrap;
            gap: 6px;
            margin-top: 4px;
        }
        .gen-style-chip {
            padding: 3px 9px;
            border-radius: 999px;
            border: 1px solid var(--ios-border);
            background: var(--ios-bg-primary);
            color: var(--ios-text-secondary);
            font-size: 10.5px;
            font-weight: 600;
            cursor: pointer;
            transition: var(--transition-base);
        }
        .gen-style-chip:hover {
            border-color: var(--accent-blue);
            color: var(--accent-blue);
        }
        .gen-auto-grid {
            display: flex;
            flex-wrap: wrap;
            gap: 8px 12px;
            padding: 6px 8px;
            border-radius: 10px;
            background: var(--ios-bg-primary);
            border: 1px solid var(--ios-border);
        }
        .img-preview-sheet {
            width: 100%;
            max-height: 92%;
            background: var(--ios-bg-secondary);
            color: var(--ios-text-primary);
            border-radius: var(--radius-lg);
            padding: 14px;
            box-shadow: var(--shadow-float);
            border: 1px solid var(--ios-border);
            display: flex;
            flex-direction: column;
            gap: 10px;
            overflow-y: auto;
        }
        .img-preview-stage {
            width: 100%;
            border-radius: var(--radius-md);
            overflow: hidden;
            background: #0a0c12;
            display: flex;
            align-items: center;
            justify-content: center;
        }
        .img-preview-stage img {
            max-width: 100%;
            max-height: 380px;
            height: auto;
            display: block;
            object-fit: contain;
        }
        .img-preview-desc {
            font-size: 12px;
            line-height: 1.5;
            color: var(--ios-text-secondary);
            background: var(--ios-bg-primary);
            border: 1px solid var(--ios-border);
            border-radius: 10px;
            padding: 8px 10px;
            word-break: break-word;
            max-height: 92px;
            overflow-y: auto;
        }

        /* ====================================================================
           独立外置 App（Spotify / 地图）加载占位与重试视图样式
           （正式 App 样式已随 iphone/apps/spotify.js 与 iphone/apps/maps.js 独立挂载）
           ==================================================================== */
        .ext-app-state-wrap {
            flex: 1;
            min-height: 0;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            padding: 24px 20px;
            text-align: center;
            background: var(--ios-bg-primary);
            color: var(--ios-text-primary);
            gap: 12px;
        }
        .ext-app-state-wrap.is-spotify {
            background: linear-gradient(180deg, #1a241e 0%, #121212 45%, #0c0c0c 100%);
            color: #ffffff;
        }
        .ext-app-state-icon {
            width: 56px;
            height: 56px;
            border-radius: 16px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 26px;
            background: rgba(120, 120, 128, 0.14);
            color: var(--ios-accent);
        }
        .ext-app-state-wrap.is-spotify .ext-app-state-icon {
            background: rgba(29, 185, 84, 0.18);
            color: #1db954;
        }
        .ext-app-state-title {
            font-size: 16px;
            font-weight: 800;
            letter-spacing: -0.2px;
        }
        .ext-app-state-desc {
            font-size: 12px;
            line-height: 1.55;
            opacity: 0.72;
            max-width: 260px;
            word-break: break-word;
        }
        .ext-app-state-actions {
            display: flex;
            align-items: center;
            gap: 10px;
            margin-top: 6px;
        }
        .ext-app-state-btn {
            border: none;
            border-radius: 999px;
            padding: 8px 18px;
            font-size: 12.5px;
            font-weight: 700;
            cursor: pointer;
            transition: transform 0.15s ease, opacity 0.15s ease;
        }
        .ext-app-state-btn:active {
            transform: scale(0.95);
        }
        .ext-app-state-btn.primary {
            background: #1a73e8;
            color: #ffffff;
        }
        .ext-app-state-wrap.is-spotify .ext-app-state-btn.primary {
            background: #1db954;
            color: #0b0b0b;
        }
        .ext-app-state-btn.secondary {
            background: rgba(120, 120, 128, 0.18);
            color: inherit;
        }
    `;
    shadow.appendChild(styleEl);

    // 7. 构建基础 DOM 骨架（悬浮小手机按钮 + 手机外壳）
    const orbPhoneSvgMarkup = `
        <svg class="orb-phone-svg" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="6" y="2.2" width="12" height="19.6" rx="3.2" fill="var(--orb-screen-fill)" stroke="currentColor" stroke-width="1.7"/>
            <rect x="10.2" y="4.5" width="3.6" height="1.3" rx="0.65" fill="currentColor"/>
            <line x1="9.8" y1="19.1" x2="14.2" y2="19.1" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
        </svg>
    `;
    const escapeOrbHtml = (str) => String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    const renderOrbVisualInto = (hostNode, visualNode, rawStyle, isPreview = false) => {
        if (!hostNode || !visualNode) return;
        const cfg = normalizeOrbStyle(rawStyle);
        const pxSize = isPreview ? Math.max(30, Math.min(46, Math.round(cfg.size * 0.72))) : cfg.size;
        hostNode.style.width = pxSize + 'px';
        hostNode.style.height = pxSize + 'px';
        hostNode.style.setProperty('--orb-opacity', String((cfg.opacity / 100).toFixed(2)));
        hostNode.classList.toggle('orb-mode-icon', cfg.mode === 'icon');
        hostNode.classList.toggle('orb-mode-emoji', cfg.mode === 'emoji');
        hostNode.classList.toggle('orb-color-auto', cfg.mode === 'icon' && cfg.color === 'auto');

        if (cfg.mode === 'icon' && cfg.color !== 'auto') {
            hostNode.style.setProperty('--orb-fg', cfg.color);
        } else {
            hostNode.style.removeProperty('--orb-fg');
        }

        const shapeCls = (cfg.mode === 'image' && cfg.shape !== 'none') ? `shape-${cfg.shape}` : '';
        visualNode.className = `orb-visual mode-${cfg.mode} ${shapeCls}`.trim();

        if (cfg.mode === 'emoji') {
            const len = Array.from(cfg.emoji).length;
            const ratio = len <= 1 ? 0.72 : (len === 2 ? 0.46 : (len === 3 ? 0.33 : 0.26));
            const fontPx = Math.max(12, Math.round(pxSize * ratio));
            visualNode.innerHTML = `<span class="orb-custom-emoji" style="font-size:${fontPx}px;">${escapeOrbHtml(cfg.emoji)}</span>`;
        } else if (cfg.mode === 'image' && cfg.imageUrl) {
            visualNode.innerHTML = '';
            const img = hostDoc.createElement('img');
            img.className = 'orb-custom-img';
            img.alt = '';
            img.draggable = false;
            img.src = cfg.imageUrl;
            img.onerror = () => {
                visualNode.innerHTML = orbPhoneSvgMarkup;
            };
            visualNode.appendChild(img);
        } else {
            visualNode.innerHTML = orbPhoneSvgMarkup;
        }
    };

    const orbEl = hostDoc.createElement('div');
    orbEl.className = `floating-orb ${localConfig.theme === 'dark' ? 'theme-dark' : ''} ${localConfig.triggerMode === 'button' ? 'force-hidden' : ''}`;
    orbEl.title = '点击打开手机，按住可拖动位置';
    const initOrbStyle = normalizeOrbStyle(localConfig.orbStyle);
    const initOrbSize = initOrbStyle.size;
    const defaultOrbLeft = Math.max(12, hostWin.innerWidth - initOrbSize - 18);
    const defaultOrbTop = Math.max(12, Math.floor(hostWin.innerHeight * 0.68));
    const initOrbLeft = (localConfig.orbPos && typeof localConfig.orbPos.left === 'number')
        ? Math.max(10, Math.min(localConfig.orbPos.left, hostWin.innerWidth - initOrbSize - 10))
        : defaultOrbLeft;
    const initOrbTop = (localConfig.orbPos && typeof localConfig.orbPos.top === 'number')
        ? Math.max(10, Math.min(localConfig.orbPos.top, hostWin.innerHeight - initOrbSize - 10))
        : defaultOrbTop;
    orbEl.style.left = initOrbLeft + 'px';
    orbEl.style.top = initOrbTop + 'px';
    orbEl.innerHTML = `
        <span class="orb-visual" id="orb-visual"></span>
        <span class="orb-badge" id="orb-unread-badge"></span>
    `;
    shadow.appendChild(orbEl);

    const applyOrbStyle = (reclamp = false) => {
        localConfig.orbStyle = normalizeOrbStyle(localConfig.orbStyle);
        const visualEl = shadow.getElementById('orb-visual');
        renderOrbVisualInto(orbEl, visualEl, localConfig.orbStyle, false);
        const previewHost = shadow.getElementById('orb-style-preview');
        const previewVisual = shadow.getElementById('orb-style-preview-visual');
        if (previewHost && previewVisual) {
            renderOrbVisualInto(previewHost, previewVisual, localConfig.orbStyle, true);
        }
        if (reclamp && typeof enforceElementBounds === 'function') {
            enforceElementBounds(orbEl, true);
        }
    };
    applyOrbStyle(false);

    const shellEl = hostDoc.createElement('div');
    shellEl.className = `phone-shell ${localConfig.theme === 'dark' ? 'theme-dark' : ''}`;
    shellEl.style.left = Math.max(8, Math.floor((hostWin.innerWidth - Math.min(370, hostWin.innerWidth - 16)) / 2)) + 'px';
    shellEl.style.top = Math.max(8, Math.floor((hostWin.innerHeight - Math.min(720, hostWin.innerHeight - 16)) / 2)) + 'px';
    shellEl.innerHTML = `
        <div class="phone-screen on-home" id="phone-screen">
            <div class="screenshot-flash" id="screenshot-flash"></div>
            <div class="wallpaper-layer" id="wallpaper-layer"></div>
            <div class="chat-bg-layer" id="chat-bg-layer"></div>

            <!-- 顶部状态栏与灵动岛 -->
            <div class="status-header" id="status-drag-handle">
                <span class="status-time" id="status-clock">21:30</span>
                <div class="dynamic-island" id="dynamic-island" title="点击返回桌面">
                    <span class="island-camera-dot"></span>
                    <span class="island-text" id="island-text"></span>
                </div>
                <div class="status-icons" id="close-phone-btn" title="点击收起手机">
                    <!-- iOS 4格信号条 -->
                    <svg class="status-svg" width="17" height="11" viewBox="0 0 17 11" fill="none">
                        <rect x="0.5" y="7" width="2.8" height="3.5" rx="1" fill="currentColor"/>
                        <rect x="4.8" y="5" width="2.8" height="5.5" rx="1" fill="currentColor"/>
                        <rect x="9.1" y="2.8" width="2.8" height="7.7" rx="1" fill="currentColor"/>
                        <rect x="13.4" y="0.5" width="2.8" height="10" rx="1" fill="currentColor"/>
                    </svg>
                    <!-- iOS 5G 蜂窝网络标识 -->
                    <svg class="status-svg" width="17" height="11" viewBox="0 0 17 11" fill="none" aria-label="5G">
                        <text x="0" y="10.2" fill="currentColor" font-family="-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', Arial, sans-serif" font-size="12" font-weight="600" letter-spacing="-0.4">5G</text>
                    </svg>
                    <!-- iOS 圆角电池 -->
                    <svg class="status-svg" width="25" height="12" viewBox="0 0 25 12" fill="none">
                        <rect x="0.6" y="0.8" width="21" height="10.4" rx="3.2" stroke="currentColor" stroke-width="1.1" stroke-opacity="0.42"/>
                        <rect x="2.3" y="2.5" width="17.6" height="7" rx="1.8" fill="currentColor"/>
                        <path d="M23 4.2v3.6a1.6 1.6 0 0 0 0-3.6Z" fill="currentColor" fill-opacity="0.45"/>
                    </svg>
                </div>
            </div>

            <!-- 主应用视口 -->
            <div class="app-viewport" id="app-viewport"></div>

            <!-- 模态框挂载层 (头像编辑器 / 二次确认框) -->
            <div id="modal-container"></div>

            <!-- 底部上滑白条 -->
            <!-- 待发送操作暂存条 -->
            <div class="pending-queue-bar" id="pending-queue-bar">
                <span class="pending-queue-icon"><i class="fas fa-layer-group"></i></span>
                <div class="pending-queue-info">
                    <span class="pending-queue-title">待发送<span class="pending-queue-num" id="pending-queue-count">0</span>条操作</span>
                    <span class="pending-queue-preview" id="pending-queue-preview"></span>
                </div>
                <button class="pending-queue-btn ghost" id="pending-queue-clear" title="撤销暂存的手机操作"><i class="fas fa-rotate-left"></i></button>
                <button class="pending-queue-btn primary" id="pending-queue-send" title="一次性发送（等同点击酒馆发送键）"><i class="fas fa-paper-plane"></i> 发送</button>
            </div>

            <div class="home-bar-wrap" id="home-bar-btn" title="返回主屏幕">
                <div class="home-bar-pill"></div>
            </div>
        </div>
    `;
    shadow.appendChild(shellEl);

    // 阻止手机与悬浮按钮内部的键盘与点击事件冒泡到 SillyTavern 宿主环境
    ['keydown', 'keyup', 'keypress', 'mousedown', 'click'].forEach(evtName => {
        shellEl.addEventListener(evtName, (e) => e.stopPropagation());
        orbEl.addEventListener(evtName, (e) => e.stopPropagation());
    });

    // 8. 灵动岛流体通知函数
    let islandTimer = null;
    const notifyIsland = (text, duration = 3200) => {
        const island = shadow.getElementById('dynamic-island');
        const textEl = shadow.getElementById('island-text');
        if (!island || !textEl) return;
        textEl.textContent = text;
        island.classList.add('expanded');
        if (islandTimer) clearTimeout(islandTimer);
        islandTimer = setTimeout(() => {
            island.classList.remove('expanded');
            textEl.textContent = '';
        }, duration);
    };

    // 9. 向酒馆主聊天流发送消息的统一接口 (真实写入楼层，关联上下文)
    // 手机内所有操作统一走这里：不再立即发送，而是依次追加进酒馆输入框暂存
    const sendToTavernChat = async (messageText, islandTip = '', undoFn = null) => {
        queuePhoneAction(messageText, undoFn);
    };

    // ===== 操作暂存队列 =====
    let pendingQueue = [];
    let pendingUndoStack = []; // 与 pendingQueue 一一对应：每条暂存操作的本地显示回滚函数
    const getHostTextarea = () => hostDoc.getElementById('send_textarea');
    const writeHostTextarea = (ta, value) => {
        ta.value = value;
        try {
            const EvtCtor = hostWin.Event || Event;
            ta.dispatchEvent(new EvtCtor('input', { bubbles: true }));
        } catch (e) {
            ta.dispatchEvent(new Event('input', { bubbles: true }));
        }
    };

    const isSubModelEnabled = () => Boolean(localConfig.subModelConfig && localConfig.subModelConfig.enabled);

    const updatePendingBar = () => {
        const bar = shadow.getElementById('pending-queue-bar');
        if (!bar) return;
        const n = pendingQueue.length;
        const subOn = isSubModelEnabled();
        bar.classList.toggle('show', n > 0 || uiState.subModelBusy);
        bar.classList.toggle('is-submodel', subOn);
        const cnt = shadow.getElementById('pending-queue-count');
        if (cnt) cnt.textContent = String(n);
        const preview = shadow.getElementById('pending-queue-preview');
        if (preview) {
            if (uiState.subModelBusy) preview.textContent = '⚡ 副模型正在生成手机回复...';
            else preview.textContent = n > 0 ? ((subOn ? '[副模型] ' : '最近：') + pendingQueue[n - 1]) : '';
        }
        const sendBtn = shadow.getElementById('pending-queue-send');
        if (sendBtn) {
            sendBtn.disabled = Boolean(uiState.subModelBusy);
            if (uiState.subModelBusy) {
                sendBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 生成中';
            } else if (subOn) {
                sendBtn.innerHTML = '<i class="fas fa-bolt"></i> 副模型';
                sendBtn.title = '直接发送给副模型独立生成（不触发酒馆主模型）';
            } else {
                sendBtn.innerHTML = '<i class="fas fa-paper-plane"></i> 发送';
                sendBtn.title = '一次性发送（等同点击酒馆发送键）';
            }
        }
    };

    const resetPendingQueue = () => {
        pendingUndoStack = [];
        pendingQueue = [];
        updatePendingBar();
    };

    const queuePhoneAction = (messageText, undoFn = null) => {
        const text = String(messageText || '').trim();
        if (!text) return;
        const subOn = isSubModelEnabled();
        if (!subOn) {
            const ta = getHostTextarea();
            if (ta) {
                const cur = ta.value.replace(/\s+$/, '');
                writeHostTextarea(ta, cur ? cur + '\n' + text : text);
            } else if (typeof triggerSlash === 'function') {
                const combined = [...pendingQueue, text].join('\n');
                triggerSlash(`/setinput ${escapeForST(combined)}`);
            }
        }
        pendingQueue.push(text);
        pendingUndoStack.push(typeof undoFn === 'function' ? undoFn : null);
        updatePendingBar();
        notifyIsland(
            subOn
                ? `⚡ 已加入副模型队列 · 待发送 ${pendingQueue.length} 条`
                : `📝 已加入输入框 · 待发送 ${pendingQueue.length} 条`,
            2600
        );
    };

    const clearPendingFromInput = () => {
        if (pendingQueue.length === 0) return;
        const undoList = pendingUndoStack.slice();
        if (!isSubModelEnabled()) {
            const ta = getHostTextarea();
            if (ta) {
                let v = ta.value;
                pendingQueue.forEach(t => {
                    const i = v.lastIndexOf(t);
                    if (i >= 0) v = v.slice(0, i) + v.slice(i + t.length);
                });
                writeHostTextarea(ta, v.replace(/\n{2,}/g, '\n').trim());
            } else if (typeof triggerSlash === 'function') {
                triggerSlash('/setinput');
            }
        }
        resetPendingQueue();
        // 逆序回滚每条暂存操作在手机上产生的本地显示（截屏灰条、撤回标记、好友名单、右滑记录等）
        for (let i = undoList.length - 1; i >= 0; i--) {
            try {
                if (typeof undoList[i] === 'function') undoList[i]();
            } catch (err) {
                console.warn('[iOS Phone] 撤销本地操作失败:', err);
            }
        }
        // 从聊天楼层重建运行态数据：仅存在于本地的消息/帖子/评论/私信/通话记录会随之移除
        syncDatabaseFromChatHistory();
        // 修正 Snapchat 已读计数，避免本地消息被移除后已读基线超出真实消息数
        if (localConfig.snapReadMsgCounts && typeof localConfig.snapReadMsgCounts === 'object') {
            Object.keys(localConfig.snapReadMsgCounts).forEach(n => {
                const th = runtimeDB.snapThreads[n];
                const len = th && Array.isArray(th.messages) ? th.messages.length : 0;
                if (localConfig.snapReadMsgCounts[n] > len) localConfig.snapReadMsgCounts[n] = len;
            });
        }
        saveLocalConfig();
        renderCurrentApp();
        notifyIsland('↩️ 已撤销暂存的手机操作，相关显示已移除');
    };

    // ===== 副模型独立引擎（支持预设读取、世界书自定义屏蔽、酒馆正文分层标签读取） =====
    const getSubCfg = () => Object.assign({}, defaultLocalConfig.subModelConfig, localConfig.subModelConfig || {});

    const getSTContextSafe = () => {
        try {
            if (hostWin.SillyTavern && typeof hostWin.SillyTavern.getContext === 'function') {
                return hostWin.SillyTavern.getContext();
            }
        } catch (e) {}
        return null;
    };

    const resolveChatCompletionsUrl = (rawUrl) => {
        const u = String(rawUrl || '').trim().replace(/\/+$/, '');
        if (!u) return '';
        if (/\/chat\/completions$/i.test(u)) return u;
        if (/\/v\d+(?:beta\d*)?(?:\/openai)?$/i.test(u)) return u + '/chat/completions';
        return u + '/v1/chat/completions';
    };

    const resolveModelsUrl = (rawUrl) => {
        const u = String(rawUrl || '').trim().replace(/\/+$/, '');
        if (!u) return '';
        if (/\/chat\/completions$/i.test(u)) return u.replace(/\/chat\/completions$/i, '/models');
        if (/\/models$/i.test(u)) return u;
        if (/\/v\d+(?:beta\d*)?(?:\/openai)?$/i.test(u)) return u + '/models';
        return u + '/v1/models';
    };

    const parseListField = (raw) => {
        return String(raw || '')
            .split(/[,，\n;；]+/)
            .map(s => s.trim())
            .filter(Boolean);
    };

    const normalizeTagNames = (raw) => {
        return parseListField(raw)
            .map(s => s.replace(/^<\s*\/?\s*/, '').replace(/\s*>$/, '').trim())
            .filter(Boolean);
    };

    const escapeRegexLiteral = (str) => String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const extractTagContentsFromText = (text, tagNames) => {
        if (!text || !Array.isArray(tagNames) || tagNames.length === 0) return [];
        const matched = [];
        tagNames.forEach(tag => {
            const safeTag = escapeRegexLiteral(tag);
            const re = new RegExp(`<${safeTag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${safeTag}>`, 'gi');
            let m;
            while ((m = re.exec(text)) !== null) {
                const inner = (m[1] || '').trim();
                if (inner) matched.push({ tag, content: inner });
            }
        });
        return matched;
    };

    // 读取酒馆已有预设列表
    const getTavernPresetsInfo = () => {
        const names = [];
        let currentName = '';
        try {
            const sel = hostDoc.getElementById('settings_preset_openai');
            if (sel && sel.options && sel.options.length > 0) {
                Array.from(sel.options).forEach(opt => {
                    const txt = (opt.textContent || opt.label || '').trim();
                    if (txt && !names.includes(txt)) names.push(txt);
                });
                const curOpt = sel.options[sel.selectedIndex];
                if (curOpt) currentName = (curOpt.textContent || curOpt.label || '').trim();
            }
        } catch (e) {}
        try {
            const ctx = getSTContextSafe();
            const pm = ctx && typeof ctx.getPresetManager === 'function' ? ctx.getPresetManager('openai') : null;
            if (pm) {
                if (!currentName && typeof pm.getSelectedPresetName === 'function') {
                    currentName = pm.getSelectedPresetName() || '';
                }
                if (typeof pm.getPresetList === 'function') {
                    const res = pm.getPresetList();
                    const mapObj = res && res.preset_names ? res.preset_names : res;
                    if (Array.isArray(mapObj)) {
                        mapObj.forEach(n => {
                            const s = String(n || '').trim();
                            if (s && !names.includes(s)) names.push(s);
                        });
                    } else if (mapObj && typeof mapObj === 'object') {
                        Object.keys(mapObj).forEach(k => {
                            const s = String(k || '').trim();
                            if (s && !names.includes(s)) names.push(s);
                        });
                    }
                }
            }
        } catch (e) {}
        return { currentName, list: names };
    };

    // 读取选定酒馆预设的采样参数与启用的系统提示词（不改动酒馆当前激活预设）
    const loadTavernPresetData = async (presetName) => {
        const ctx = getSTContextSafe();
        let presetObj = null;
        try {
            const pm = ctx && typeof ctx.getPresetManager === 'function' ? ctx.getPresetManager('openai') : null;
            if (!presetName || presetName === '__current__') {
                presetObj = (ctx && ctx.chatCompletionSettings) || hostWin.oai_settings || null;
                if (!presetObj && pm && typeof pm.getSelectedPreset === 'function') {
                    presetObj = pm.getSelectedPreset();
                }
            } else {
                if (pm && typeof pm.getCompletionPresetByName === 'function') {
                    presetObj = pm.getCompletionPresetByName(presetName);
                }
                if (!presetObj && Array.isArray(hostWin.openai_settings) && hostWin.openai_setting_names) {
                    const idx = hostWin.openai_setting_names[presetName];
                    if (idx !== undefined && hostWin.openai_settings[idx]) {
                        presetObj = hostWin.openai_settings[idx];
                    }
                }
                if (!presetObj && ctx && typeof ctx.getRequestHeaders === 'function') {
                    const resp = await fetch('/api/presets/get', {
                        method: 'POST',
                        headers: ctx.getRequestHeaders(),
                        body: JSON.stringify({ apiId: 'openai', name: presetName })
                    });
                    if (resp.ok) presetObj = await resp.json();
                }
            }
        } catch (e) {
            console.warn('[iOS Phone] 读取预设失败，回退默认参数:', e);
        }

        const result = {
            temperature: undefined,
            top_p: undefined,
            frequency_penalty: undefined,
            presence_penalty: undefined,
            max_tokens: undefined,
            prompts: []
        };
        if (!presetObj || typeof presetObj !== 'object') return result;

        if (typeof presetObj.temp === 'number') result.temperature = presetObj.temp;
        else if (typeof presetObj.temperature === 'number') result.temperature = presetObj.temperature;
        if (typeof presetObj.top_p === 'number') result.top_p = presetObj.top_p;
        if (typeof presetObj.freq_pen === 'number') result.frequency_penalty = presetObj.freq_pen;
        else if (typeof presetObj.frequency_penalty === 'number') result.frequency_penalty = presetObj.frequency_penalty;
        if (typeof presetObj.pres_pen === 'number') result.presence_penalty = presetObj.pres_pen;
        else if (typeof presetObj.presence_penalty === 'number') result.presence_penalty = presetObj.presence_penalty;
        if (typeof presetObj.openai_max_tokens === 'number' && presetObj.openai_max_tokens > 0) {
            result.max_tokens = presetObj.openai_max_tokens;
        }

        // 提取预设中已启用的纯文本系统提示词（自动跳过占位 marker）
        const markerIds = new Set([
            'chatHistory', 'charDescription', 'charPersonality', 'scenario',
            'personaDescription', 'worldInfoBefore', 'worldInfoAfter', 'dialogueExamples'
        ]);
        const promptMap = {};
        if (Array.isArray(presetObj.prompts)) {
            presetObj.prompts.forEach(p => {
                if (p && p.identifier) promptMap[p.identifier] = p;
            });
        }
        let orderEntries = null;
        if (Array.isArray(presetObj.prompt_order)) {
            const targetBucket = presetObj.prompt_order.find(b => b && b.character_id === 100001) || presetObj.prompt_order[0];
            if (targetBucket && Array.isArray(targetBucket.order)) orderEntries = targetBucket.order;
        }
        if (orderEntries) {
            orderEntries.forEach(item => {
                if (!item || item.enabled === false) return;
                const p = promptMap[item.identifier];
                if (!p || p.marker || markerIds.has(p.identifier)) return;
                const content = String(p.content || '').trim();
                if (content) result.prompts.push({ role: p.role || 'system', content });
            });
        } else if (Array.isArray(presetObj.prompts)) {
            presetObj.prompts.forEach(p => {
                if (!p || p.enabled === false || p.marker || markerIds.has(p.identifier)) return;
                const content = String(p.content || '').trim();
                if (content) result.prompts.push({ role: p.role || 'system', content });
            });
        }
        return result;
    };

    // 读取角色描述、人设与宏观名称
    const getCharacterAndUserInfo = () => {
        const ctx = getSTContextSafe();
        const userName = (ctx && ctx.name1) || (typeof hostWin.name1 === 'string' && hostWin.name1) || (localConfig.igUserProfile && localConfig.igUserProfile.name) || 'User';
        let charName = (ctx && ctx.name2) || (typeof hostWin.name2 === 'string' && hostWin.name2) || 'Character';
        let charDesc = '';
        let charPersonality = '';
        let charScenario = '';
        let userPersona = '';

        try {
            const chars = (ctx && ctx.characters) || hostWin.characters;
            const chid = (ctx && ctx.characterId !== undefined) ? ctx.characterId : hostWin.this_chid;
            const ch = (Array.isArray(chars) && chid !== undefined && chars[chid]) ? chars[chid] : null;
            if (ch) {
                charName = ch.name || charName;
                charDesc = (ch.data && ch.data.description) || ch.description || '';
                charPersonality = (ch.data && ch.data.personality) || ch.personality || '';
                charScenario = (ch.data && ch.data.scenario) || ch.scenario || '';
            }
        } catch (e) {}

        try {
            const ps = (ctx && ctx.powerUserSettings) || hostWin.power_user;
            if (ps && typeof ps.persona_description === 'string') {
                userPersona = ps.persona_description;
            }
        } catch (e) {}

        const replaceBasicMacros = (txt) => String(txt || '')
            .replace(/\{\{user\}\}/gi, userName)
            .replace(/\{\{char\}\}/gi, charName);

        return {
            userName,
            charName,
            charDesc: replaceBasicMacros(charDesc).trim(),
            charPersonality: replaceBasicMacros(charPersonality).trim(),
            charScenario: replaceBasicMacros(charScenario).trim(),
            userPersona: replaceBasicMacros(userPersona).trim(),
            replaceBasicMacros
        };
    };

    // 读取并过滤世界书条目（支持屏蔽包含自定义名字标签的条目，默认屏蔽 [mvu_update]）
    const collectWorldbookContext = async (scanText, blockedRaw) => {
        const blockedList = parseListField(blockedRaw).map(k => k.toLowerCase());
        const wbNames = new Set();
        const collectedEntries = [];

        // 途径 1：优先使用酒馆助手世界书 API
        try {
            if (typeof getCharWorldbookNames === 'function') {
                const charWbs = await Promise.resolve(getCharWorldbookNames('current'));
                if (charWbs) {
                    if (charWbs.primary) wbNames.add(charWbs.primary);
                    if (Array.isArray(charWbs.additional)) charWbs.additional.forEach(n => { if (n) wbNames.add(n); });
                }
            }
            if (typeof getGlobalWorldbookNames === 'function') {
                const globalWbs = await Promise.resolve(getGlobalWorldbookNames());
                if (Array.isArray(globalWbs)) globalWbs.forEach(n => { if (n) wbNames.add(n); });
            }
        } catch (e) {
            console.warn('[iOS Phone] 通过酒馆助手获取世界书名称列表失败:', e);
        }

        // 途径 2：兜底从 SillyTavern 上下文补充绑定的世界书名
        const ctx = getSTContextSafe();
        try {
            const chars = (ctx && ctx.characters) || hostWin.characters;
            const chid = (ctx && ctx.characterId !== undefined) ? ctx.characterId : hostWin.this_chid;
            const ch = (Array.isArray(chars) && chid !== undefined && chars[chid]) ? chars[chid] : null;
            const primaryWorld = ch && ch.data && ch.data.extensions && ch.data.extensions.world;
            if (primaryWorld) wbNames.add(primaryWorld);
            if (Array.isArray(hostWin.selected_world_info)) {
                hostWin.selected_world_info.forEach(n => { if (n) wbNames.add(n); });
            }
            if (ctx && ctx.worldInfo && Array.isArray(ctx.worldInfo.globalSelect)) {
                ctx.worldInfo.globalSelect.forEach(n => { if (n) wbNames.add(n); });
            }
        } catch (e) {}

        const rawEntryList = [];
        for (const wbName of wbNames) {
            let entries = null;
            try {
                if (typeof getWorldbook === 'function') {
                    entries = await Promise.resolve(getWorldbook(wbName));
                }
            } catch (e) {
                entries = null;
            }
            if (!entries && ctx && typeof ctx.getRequestHeaders === 'function') {
                try {
                    const resp = await fetch('/api/worldinfo/get', {
                        method: 'POST',
                        headers: ctx.getRequestHeaders(),
                        body: JSON.stringify({ name: wbName })
                    });
                    if (resp.ok) {
                        const data = await resp.json();
                        if (data && data.entries) entries = Object.values(data.entries);
                    }
                } catch (e) {}
            }
            if (Array.isArray(entries)) {
                entries.forEach(en => { if (en) rawEntryList.push(en); });
            } else if (entries && typeof entries === 'object') {
                Object.values(entries).forEach(en => { if (en) rawEntryList.push(en); });
            }
        }

        const lowerScan = String(scanText || '').toLowerCase();
        const seenContent = new Set();

        const isKeyMatched = (rawKey) => {
            const k = String(rawKey || '').trim();
            if (!k) return false;
            const regMatch = k.match(/^\/(.+)\/([gimsuy]*)$/);
            if (regMatch) {
                try {
                    return new RegExp(regMatch[1], regMatch[2].replace('g', '')).test(scanText);
                } catch (e) {}
            }
            return lowerScan.includes(k.toLowerCase());
        };

        rawEntryList.forEach(entry => {
            // 仅处理启用的条目
            if (entry.enabled === false || entry.disable === true) return;
            const entryTitle = String(entry.name || entry.comment || '').trim();
            const lowerTitle = entryTitle.toLowerCase();
            // 检查是否命中用户屏蔽的世界书条目名称标签
            if (blockedList.length > 0 && blockedList.some(bk => lowerTitle.includes(bk))) {
                return;
            }
            const content = String(entry.content || '').trim();
            if (!content || seenContent.has(content)) return;

            const isConstant = Boolean(entry.constant === true || (entry.strategy && entry.strategy.type === 'constant'));
            let matched = isConstant;
            if (!matched) {
                const rawKeys = (entry.strategy && Array.isArray(entry.strategy.keys) && entry.strategy.keys)
                    || (Array.isArray(entry.keys) && entry.keys)
                    || (Array.isArray(entry.key) && entry.key)
                    || [];
                matched = rawKeys.some(isKeyMatched);
            }
            if (!matched) return;

            seenContent.add(content);
            const orderVal = Number((entry.position && entry.position.order !== undefined ? entry.position.order : entry.order) || 100);
            collectedEntries.push({ title: entryTitle, content, order: orderVal });
        });

        collectedEntries.sort((a, b) => a.order - b.order);
        return collectedEntries;
    };

    // 读取酒馆聊天历史，并按配置分层提取正文（最近 N 楼读指定正文标签，其余全文仅读特定摘要标签）
    const buildLayeredChatContext = (cfg) => {
        const rawFloors = [];
        const ctx = getSTContextSafe();
        if (ctx && Array.isArray(ctx.chat) && ctx.chat.length > 0) {
            ctx.chat.forEach(m => {
                if (!m || m.is_system) return;
                rawFloors.push({
                    role: m.is_user ? 'user' : 'assistant',
                    text: String(m.mes || m.message || '')
                });
            });
        } else if (typeof getChatMessages === 'function') {
            try {
                const lastId = (typeof getLastMessageId === 'function') ? getLastMessageId() : 0;
                const msgs = getChatMessages(`0-${Math.max(0, lastId)}`);
                if (Array.isArray(msgs)) {
                    msgs.forEach(m => {
                        if (!m) return;
                        const isU = Boolean(m.is_user || m.role === 'user');
                        rawFloors.push({
                            role: isU ? 'user' : 'assistant',
                            text: String(m.message || '')
                        });
                    });
                }
            } catch (e) {}
        }

        const parsedFloors = parseInt(cfg.fullContextFloors, 10);
        const fullCount = isNaN(parsedFloors) ? 4 : Math.max(0, parsedFloors);
        const fullTags = normalizeTagNames(cfg.fullContentTag);
        const earlierTags = normalizeTagNames(cfg.earlierSummaryTags);

        const total = rawFloors.length;
        const splitIdx = Math.max(0, total - fullCount);
        const earlierSnippets = [];
        const recentMessages = [];

        for (let i = 0; i < total; i++) {
            const item = rawFloors[i];
            const cleaned = sanitizeCoT(item.text);
            if (!cleaned) continue;

            if (i < splitIdx) {
                // 更早楼层：仅读取自定义加入的特定标签（如 <摘要>）
                if (earlierTags.length > 0) {
                    const hits = extractTagContentsFromText(cleaned, earlierTags);
                    if (hits.length > 0) {
                        const joined = hits.map(h => `<${h.tag}>\n${h.content}\n</${h.tag}>`).join('\n');
                        earlierSnippets.push(`[第 ${i + 1} 楼]\n${joined}`);
                    }
                }
            } else {
                // 最近 N 楼：读取指定正文标签（默认 <content>）；若不含该标签则回退保留去思维链后的正文
                let body = cleaned;
                if (fullTags.length > 0) {
                    const hits = extractTagContentsFromText(cleaned, fullTags);
                    if (hits.length > 0) {
                        body = hits.map(h => h.content).join('\n\n');
                    }
                }
                if (body.trim()) {
                    recentMessages.push({ role: item.role, content: body.trim() });
                }
            }
        }

        return { earlierSnippets, recentMessages };
    };

    // 拉取副模型 API 可用模型列表
    const fetchSubModelList = async (apiUrl, apiKey) => {
        const url = resolveModelsUrl(apiUrl);
        if (!url) throw new Error('请先填写副模型 API 地址');
        const headers = { 'Content-Type': 'application/json' };
        if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;
        const resp = await fetch(url, { method: 'GET', headers });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = await resp.json();
        const arr = Array.isArray(data) ? data : (Array.isArray(data && data.data) ? data.data : []);
        return arr
            .map(m => (typeof m === 'string' ? m : (m && (m.id || m.name))))
            .filter(Boolean)
            .sort((a, b) => a.localeCompare(b));
    };

    // 调用副模型 Chat Completions API
    const callSubModelChatApi = async (cfg, messages, presetData) => {
        const url = resolveChatCompletionsUrl(cfg.apiUrl);
        if (!url) throw new Error('请先在设置中填写副模型 API 地址');
        if (!String(cfg.model || '').trim()) throw new Error('请先在设置中填写或选择副模型名称');

        const headers = { 'Content-Type': 'application/json' };
        if (cfg.apiKey) headers['Authorization'] = `Bearer ${cfg.apiKey}`;

        const payload = {
            model: String(cfg.model).trim(),
            messages,
            stream: false
        };

        const customTemp = String(cfg.temperature !== undefined && cfg.temperature !== null ? cfg.temperature : '').trim();
        if (customTemp !== '' && !isNaN(Number(customTemp))) {
            payload.temperature = Number(customTemp);
        } else if (presetData && typeof presetData.temperature === 'number') {
            payload.temperature = presetData.temperature;
        }
        if (presetData && typeof presetData.top_p === 'number') payload.top_p = presetData.top_p;
        if (presetData && typeof presetData.frequency_penalty === 'number') payload.frequency_penalty = presetData.frequency_penalty;
        if (presetData && typeof presetData.presence_penalty === 'number') payload.presence_penalty = presetData.presence_penalty;

        const customMax = parseInt(cfg.maxTokens, 10);
        if (!isNaN(customMax) && customMax > 0) {
            payload.max_tokens = customMax;
        } else if (presetData && typeof presetData.max_tokens === 'number' && presetData.max_tokens > 0) {
            payload.max_tokens = presetData.max_tokens;
        }

        const resp = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify(payload)
        });
        const rawBody = await resp.text();
        if (!resp.ok) {
            let errMsg = `HTTP ${resp.status}`;
            try {
                const parsedErr = JSON.parse(rawBody);
                if (parsedErr && parsedErr.error && parsedErr.error.message) errMsg += `: ${parsedErr.error.message}`;
            } catch (e) {
                if (rawBody) errMsg += `: ${rawBody.slice(0, 120)}`;
            }
            throw new Error(errMsg);
        }

        let json;
        try {
            json = JSON.parse(rawBody);
        } catch (e) {
            throw new Error('副模型返回的响应不是有效的 JSON');
        }
        const choice = json && json.choices && json.choices[0];
        let content = '';
        if (choice && choice.message && typeof choice.message.content === 'string') {
            content = choice.message.content;
        } else if (choice && typeof choice.text === 'string') {
            content = choice.text;
        } else if (typeof json.content === 'string') {
            content = json.content;
        }
        return sanitizeCoT(content, cfg.customCotTags);
    };

    const PHONE_APP_SPECS = [
        { key: 'ig', label: 'Instagram', tag: 'ig_data', re: /【Instagram|<ig_data>|Instagram|查看IG|打开IG|发IG|匿名墙/i },
        { key: 'snap', label: 'Snapchat', tag: 'snap_data', re: /【Snapchat|<snap_data>|Snapchat|查看Snap|打开Snap|发Snap/i },
        { key: 'tinder', label: 'Tinder', tag: 'tinder_data', re: /【Tinder|<tinder_data>|Tinder|查看Tinder|打开Tinder|划卡/i },
        { key: 'tg', label: 'Telegram', tag: 'tg_data', re: /【Telegram|<tg_data>|Telegram|查看TG|打开TG|群聊|退群|建群/i },
        { key: 'phone', label: '电话', tag: 'phone_data', re: /【电话】|<phone_data>|语音通话|未接来电|通话记录|语音信箱|拨打|挂断/i }
    ];

    const detectRequestedPhoneApps = (text, actionItems = null) => {
        const found = [];
        const items = Array.isArray(actionItems) && actionItems.length > 0 ? actionItems : [String(text || '')];
        PHONE_APP_SPECS.forEach(spec => {
            const matchedItems = items.filter(it => spec.re.test(String(it || '')));
            if (matchedItems.length > 0) {
                found.push(Object.assign({}, spec, { items: matchedItems }));
            }
        });
        return found;
    };

    const extractSpecificTagBlocks = (text, tagNames) => {
        if (!text || !Array.isArray(tagNames) || tagNames.length === 0) return '';
        const union = tagNames.map(escapeRegexChars).join('|');
        const re = new RegExp(`<(${union})(?:\\s[^>]*)?>[\\s\\S]*?<\\/\\1>`, 'gi');
        const out = [];
        let m;
        while ((m = re.exec(text)) !== null) {
            if (m[0] && m[0].trim()) out.push(m[0].trim());
        }
        return out.join('\n\n').trim();
    };

    // 使用副模型独立执行手机交互（支持多 APP 同时生成与遗漏自动补全）
    const runSubModelGeneration = async (userActionText, actionItems = null) => {
        if (uiState.subModelBusy) return notifyIsland('⚡ 副模型正在处理中，请稍候...');
        const cfg = getSubCfg();
        if (!String(cfg.apiUrl || '').trim() || !String(cfg.model || '').trim()) {
            notifyIsland('⚠️ 请先在「设置 → 副模型配置」中填写 API 地址与模型名称', 4200);
            return false;
        }

        uiState.subModelBusy = true;
        updatePendingBar();
        const requestedApps = detectRequestedPhoneApps(userActionText, actionItems);
        const multiTip = requestedApps.length > 1
            ? `（共 ${requestedApps.length} 个应用：${requestedApps.map(a => a.label).join('、')}）`
            : '';
        notifyIsland(`⚡ 副模型 (${cfg.model}) 正在生成回复${multiTip}...`, 15000);

        try {
            const [presetData, roleInfo] = await Promise.all([
                loadTavernPresetData(cfg.presetName),
                Promise.resolve(getCharacterAndUserInfo())
            ]);
            const { earlierSnippets, recentMessages } = buildLayeredChatContext(cfg);

            // 拼接扫描文本以触发关联绿灯世界书条目（包含本次手机操作与最近楼层正文）
            const scanText = [
                userActionText,
                recentMessages.map(m => m.content).join('\n'),
                roleInfo.charName,
                roleInfo.userName
            ].join('\n');
            const wbEntries = await collectWorldbookContext(scanText, cfg.blockedWbKeywords);

            const messages = [];
            const systemParts = [];

            if (cfg.includePresetPrompts !== false && Array.isArray(presetData.prompts) && presetData.prompts.length > 0) {
                const presetText = presetData.prompts
                    .map(p => roleInfo.replaceBasicMacros(p.content))
                    .join('\n\n');
                if (presetText.trim()) systemParts.push(presetText.trim());
            }

            const charBlockLines = [];
            if (roleInfo.charDesc) charBlockLines.push(`角色设定 (${roleInfo.charName}):\n${roleInfo.charDesc}`);
            if (roleInfo.charPersonality) charBlockLines.push(`性格特征:\n${roleInfo.charPersonality}`);
            if (roleInfo.charScenario) charBlockLines.push(`当前场景:\n${roleInfo.charScenario}`);
            if (roleInfo.userPersona) charBlockLines.push(`用户人设 (${roleInfo.userName}):\n${roleInfo.userPersona}`);
            if (charBlockLines.length > 0) {
                systemParts.push(`<character_and_persona>\n${charBlockLines.join('\n\n')}\n</character_and_persona>`);
            }

            if (wbEntries.length > 0) {
                const wbText = wbEntries
                    .map(e => (e.title ? `[${e.title}]\n${e.content}` : e.content))
                    .join('\n\n');
                systemParts.push(`<world_info>\n${roleInfo.replaceBasicMacros(wbText)}\n</world_info>`);
            }

            if (earlierSnippets.length > 0) {
                systemParts.push(`<earlier_story_tags>\n以下为较早楼层中提取的剧情记忆标签内容：\n${earlierSnippets.join('\n\n')}\n</earlier_story_tags>`);
            }

            // 手机纯数据输出协议（若操作了多个应用，显式列出全部必须输出的标签清单）
            const requiredAppsNotice = requestedApps.length > 1
                ? `\n- 重要：本次用户同时操作了 ${requestedApps.length} 个手机应用：${requestedApps.map(a => `${a.label}(<${a.tag}>)`).join('、')}。你必须在同一条回复中依次回应全部 ${requestedApps.length} 个应用，完整输出 ${requestedApps.map(a => `<${a.tag}>...</${a.tag}>`).join('、')}，严禁只输出其中一个或遗漏任何一个应用！`
                : (requestedApps.length === 1
                    ? `\n- 本次操作对应应用为 ${requestedApps[0].label}，必须完整输出 <${requestedApps[0].tag}>...</${requestedApps[0].tag}>。`
                    : '');

            systemParts.push(
`<phone_submodel_protocol>
你正在独立驱动 ${roleInfo.userName} 的智能手机终端。请结合角色设定、世界书与上下文剧情，严格按照世界书中的手机软件数据块格式输出回复：
- 若世界书中启用了时间同步规则（<phone_time_sync>），请在回复开头输出一次 <time_data>（格式：[Time|YYYY年M月D日 周X|HH:MM]）；若未启用，则无需输出 <time_data>，直接输出对应应用数据块即可。
- 紧接着仅输出所有被操作软件的数据块标签（<ig_data>、<snap_data>、<tinder_data>、<tg_data>、<phone_data>），不要输出任何标签之外的解释文字或 Markdown 代码块围栏。${requiredAppsNotice}
</phone_submodel_protocol>`
            );

            messages.push({ role: 'system', content: systemParts.join('\n\n') });

            // 注入最近 N 楼完整正文，并建立规范化指纹集合以跳过已同步写入楼层的重复记录
            const recentFpSet = new Set();
            recentMessages.forEach(m => {
                messages.push({ role: m.role, content: m.content });
                const fp = normalizeFloorFingerprint(m.content);
                if (fp) recentFpSet.add(fp);
            });

            // 注入本聊天最近的副模型手机交互记录（已存在于酒馆楼层的自动跳过，避免喂给模型两份重复上下文）
            const subHist = Array.isArray(localConfig.subModelHistory) ? localConfig.subModelHistory : [];
            const recentSubHist = subHist.slice(-16);
            recentSubHist.forEach(item => {
                if (item && item.content) {
                    const fp = normalizeFloorFingerprint(item.content);
                    if (fp && recentFpSet.has(fp)) return;
                    messages.push({
                        role: item.role === 'user' ? 'user' : 'assistant',
                        content: String(item.content)
                    });
                }
            });

            // 追加本次手机操作指令
            messages.push({ role: 'user', content: userActionText });

            const rawReplyText = await callSubModelChatApi(cfg, messages, presetData);
            let replyText = extractPurePhoneDataBlocks(rawReplyText, cfg.customCotTags);
            if (!replyText) {
                throw new Error(rawReplyText ? '副模型回复未包含有效的手机数据块（已自动过滤思维链与杂乱文本）' : '副模型返回了空内容');
            }

            // 校验是否遗漏了本次操作的某些应用；若有遗漏则自动发起一次针对缺失应用的补全请求
            if (requestedApps.length > 1) {
                const missingApps = requestedApps.filter(app => !(new RegExp(`<${app.tag}(?:\\s[^>]*)?>`, 'i').test(replyText)));
                if (missingApps.length > 0) {
                    notifyIsland(`⚡ 正在补全遗漏的应用：${missingApps.map(a => a.label).join('、')}...`, 12000);
                    const missingUserPart = missingApps
                        .map(a => a.items.join('\n'))
                        .filter(Boolean)
                        .join('\n') || userActionText;
                    const supplementMessages = [
                        ...messages,
                        { role: 'assistant', content: replyText },
                        {
                            role: 'user',
                            content: `你刚才的回复遗漏了以下手机应用，请补充生成它们对应的数据块（只需输出缺失的应用标签块，不要重复已经生成过的应用，也不要输出任何标签之外的文字）：\n必须补全的标签：${missingApps.map(a => `${a.label}(<${a.tag}>...</${a.tag}>)`).join('、')}\n对应操作如下：\n${missingUserPart}`
                        }
                    ];
                    try {
                        const rawSup = await callSubModelChatApi(cfg, supplementMessages, presetData);
                        const cleanedSup = extractPurePhoneDataBlocks(rawSup, cfg.customCotTags);
                        const supBlocks = extractSpecificTagBlocks(cleanedSup, missingApps.map(a => a.tag));
                        if (supBlocks) {
                            replyText = `${replyText}\n\n${supBlocks}`.trim();
                        }
                    } catch (supErr) {
                        console.warn('[iOS Phone] 补全缺失应用失败，保留已生成内容:', supErr);
                    }
                }
            }

            let syncedToChat = false;
            // 若勾选同步写入酒馆楼层，则静默写入而不触发主模型
            if (cfg.writeToChat && typeof triggerSlash === 'function') {
                try {
                    await triggerSlash(`/send ${escapeForST(userActionText)}`);
                    await triggerSlash(`/sendas name=${escapeForST(roleInfo.charName)} ${escapeForST(replyText)}`);
                    syncedToChat = true;
                } catch (syncErr) {
                    console.warn('[iOS Phone] 副模型结果同步写入酒馆楼层失败:', syncErr);
                }
            }

            // 仅在未写入酒馆楼层（或写入失败）时才存入 subModelHistory，避免与酒馆楼层并存导致重复解析出两份记录
            if (!syncedToChat) {
                const nowStr = getDisplayTime();
                if (!Array.isArray(localConfig.subModelHistory)) localConfig.subModelHistory = [];
                localConfig.subModelHistory.push(
                    { id: 'sub_u_' + Date.now(), role: 'user', content: userActionText, time: nowStr },
                    { id: 'sub_a_' + (Date.now() + 1), role: 'assistant', content: replyText, time: nowStr }
                );
                saveLocalConfig();
            }

            const detectedApp = syncDatabaseFromChatHistory();
            if (detectedApp && uiState.currentApp === 'home') {
                uiState.currentApp = detectedApp;
            }
            renderCurrentApp();
            notifyIsland(`⚡ 副模型回复已同步 (${cfg.model})`, 3200);
            return true;
        } catch (err) {
            console.error('[iOS Phone] 副模型调用失败:', err);
            notifyIsland(`❌ 副模型请求失败：${err && err.message ? err.message : '请检查网络与 API 配置'}`, 5200);
            return false;
        } finally {
            uiState.subModelBusy = false;
            updatePendingBar();
        }
    };

    const flushPendingQueue = async () => {
        if (uiState.subModelBusy) return notifyIsland('⚡ 副模型正在生成中，请稍候...');
        const count = pendingQueue.length;
        if (count === 0) return notifyIsland('暂无待发送的操作');

        if (isSubModelEnabled()) {
            const snapshotQueue = pendingQueue.slice();
            const snapshotUndo = pendingUndoStack.slice();
            const combined = snapshotQueue.join('\n');
            resetPendingQueue();
            const ok = await runSubModelGeneration(combined, snapshotQueue);
            if (!ok) {
                // 请求失败时恢复待发送队列，方便用户重试或调整配置
                pendingQueue = snapshotQueue;
                pendingUndoStack = snapshotUndo;
                updatePendingBar();
            }
            return;
        }

        const sendBtn = hostDoc.getElementById('send_but');
        const ta = getHostTextarea();
        if (sendBtn && ta && ta.value.trim()) {
            // 等同于点击酒馆发送键
            sendBtn.click();
        } else {
            const combined = (ta && ta.value.trim()) ? ta.value : pendingQueue.join('\n');
            if (ta) writeHostTextarea(ta, '');
            await directSendToTavernChat(combined);
        }
        resetPendingQueue();
        notifyIsland(`🚀 已发送 ${count} 条手机操作`, 3000);
    };

    shadow.getElementById('pending-queue-send')?.addEventListener('click', flushPendingQueue);
    shadow.getElementById('pending-queue-clear')?.addEventListener('click', clearPendingFromInput);

    // 保留的直接发送接口（仅在找不到酒馆发送键时兜底使用）
    const directSendToTavernChat = async (messageText,islandTip = '已发送至酒馆聊天流...') => {
        notifyIsland(islandTip, 4000);
        if (typeof triggerSlash === 'function') {
            const safeMsg = escapeForST(messageText);
            await triggerSlash(`/send ${safeMsg} | /trigger`);
        } else {
            console.warn('[iOS Phone] triggerSlash 未就绪，模拟输出:', messageText);
        }
    };

    // 10. NPC 头像渲染与自定义工作台逻辑
    const presetColors = [
        'linear-gradient(135deg, #6366f1, #a855f7)',
        'linear-gradient(135deg, #ec4899, #f43f5e)',
        'linear-gradient(135deg, #0ea5e9, #10b981)',
        'linear-gradient(135deg, #f59e0b, #ef4444)',
        'linear-gradient(135deg, #3b82f6, #1d4ed8)'
    ];

    // 判断是否为当前 User 本人
    const isUserSelfName = (name) => {
        const n = (name || '').trim().toLowerCase();
        const profName = ((localConfig.igUserProfile && localConfig.igUserProfile.name) || 'Me').trim().toLowerCase();
        let stUserName = '';
        try {
            if (hostWin.SillyTavern && typeof hostWin.SillyTavern.getContext === 'function') {
                stUserName = (hostWin.SillyTavern.getContext().name1 || '').trim().toLowerCase();
            } else if (typeof hostWin.name1 === 'string') {
                stUserName = hostWin.name1.trim().toLowerCase();
            }
        } catch (e) {}
        return n === profName || n === 'me' || n === 'user' || n === '{{user}}' || n === '我' || (stUserName && n === stUserName);
    };

    // 自动从酒馆宿主环境获取当前 User 的默认头像链接
    const getDefaultUserAvatarUrl = () => {
        try {
            const userAvatarImg = hostDoc.querySelector('.mes[is_user="true"] .avatar img')
                || hostDoc.querySelector('#user_avatar_block .avatar.selected img')
                || hostDoc.querySelector('.user_avatar img');
            if (userAvatarImg && userAvatarImg.src) {
                return userAvatarImg.src;
            }
            if (typeof hostWin.user_avatar === 'string' && hostWin.user_avatar) {
                return `/User Avatars/${encodeURIComponent(hostWin.user_avatar)}`;
            }
        } catch (e) {}
        return '';
    };

    const getNpcAvatarStyleAndContent = (name) => {
        const cleanName = (name || '匿名').trim();
        const custom = localConfig.customAvatars[cleanName];
        if (custom) {
            if (custom.type === 'url' && custom.value) {
                return {
                    style: `background-image: url('${custom.value.replace(/'/g, "\\'")}'); background-color: #334155;`,
                    content: '',
                    isUserDefault: false
                };
            }
            if (custom.type === 'emoji' && custom.value) {
                return {
                    style: `background: ${custom.bg || presetColors[0]};`,
                    content: custom.value.substring(0, 2),
                    isUserDefault: false
                };
            }
        }
        // 如果是 User 本人（如 IG 个人主页或自己发的帖子/评论），默认采用 User 自己的头像
        if (isUserSelfName(cleanName)) {
            const userUrl = getDefaultUserAvatarUrl();
            if (userUrl) {
                return {
                    style: `background-image: url('${userUrl.replace(/'/g, "\\'")}');`,
                    content: '',
                    isUserDefault: true
                };
            }
            return {
                style: '',
                content: '',
                isUserDefault: true
            };
        }
        // 默认显示名字首字母结合渐变底色
        const firstChar = cleanName.charAt(0).toUpperCase();
        const colorIdx = cleanName.charCodeAt(0) % presetColors.length;
        return {
            style: `background: ${presetColors[colorIdx]};`,
            content: firstChar,
            isUserDefault: false
        };
    };

    const renderAvatarHtml = (name, extraClass = '', options = {}) => {
        const cleanName = (name || '未知').trim();
        const ava = getNpcAvatarStyleAndContent(cleanName);
        const userCls = ava.isUserDefault ? 'user-avatar' : '';
        const safeAttr = cleanName.replace(/"/g, '&quot;');
        const editable = Boolean(options && options.editable);
        const isGroup = Boolean(options && options.isGroup);
        if (!editable) {
            return `<div class="npc-avatar ${userCls} ${extraClass}" style="${ava.style}">${ava.content}</div>`;
        }
        const kindAttr = isGroup ? ' data-avatar-kind="group"' : '';
        const titleText = isGroup ? `点击修改群聊「${safeAttr}」的群聊头像` : `点击修改 ${safeAttr} 的头像`;
        return `<div class="npc-avatar ${userCls} ${extraClass}" data-npc-avatar="${safeAttr}"${kindAttr} style="${ava.style}" title="${titleText}">${ava.content}</div>`;
    };

    // 10-2. 云端头像拉取与同步（平时静默补充缺失头像；设置页点击支持全量覆盖更新）
    let isCloudAvatarSyncing = false;

    const parseCloudAvatarMap = (parsed) => {
        const result = {};
        const sourceMap = (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.customAvatars && typeof parsed.customAvatars === 'object')
            ? parsed.customAvatars
            : parsed;

        const addEntry = (rawName, rawVal, customType, customBg) => {
            const name = String(rawName || '').trim();
            const val = String(rawVal || '').trim();
            if (!name || !val) return;
            const isUrl = customType ? customType === 'url' : /^https?:\/\/|^data:image\/|^\//i.test(val);
            result[name] = isUrl
                ? { type: 'url', value: val }
                : { type: 'emoji', value: val, bg: customBg || presetColors[name.charCodeAt(0) % presetColors.length] };
        };

        if (Array.isArray(sourceMap)) {
            sourceMap.forEach(item => {
                if (!item || typeof item !== 'object') return;
                addEntry(item.name || item.role, item.url || item.value || item.avatar, item.type, item.bg);
            });
        } else if (sourceMap && typeof sourceMap === 'object') {
            Object.entries(sourceMap).forEach(([rawName, entry]) => {
                if (!entry) return;
                if (typeof entry === 'string') {
                    addEntry(rawName, entry);
                } else if (typeof entry === 'object' && entry.value) {
                    addEntry(rawName, entry.value, entry.type, entry.bg);
                } else if (typeof entry === 'object' && (entry.url || entry.avatar)) {
                    addEntry(rawName, entry.url || entry.avatar, entry.type, entry.bg);
                }
            });
        }
        return result;
    };

    const fetchCloudAvatarsJson = async (bustCache = false) => {
        let lastErr = null;
        for (const baseUrl of CLOUD_AVATAR_URLS) {
            const reqUrl = bustCache ? `${baseUrl}?t=${Date.now()}` : baseUrl;
            const controller = typeof AbortController === 'function' ? new AbortController() : null;
            const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;
            try {
                const resp = await fetch(reqUrl, {
                    method: 'GET',
                    cache: bustCache ? 'no-store' : 'no-cache',
                    signal: controller ? controller.signal : undefined
                });
                if (timer) clearTimeout(timer);
                if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
                return await resp.json();
            } catch (err) {
                if (timer) clearTimeout(timer);
                lastErr = err;
            }
        }
        throw lastErr || new Error('云端头像拉取失败');
    };

    const syncCloudAvatars = async ({ overwrite = false, silent = false } = {}) => {
        if (isCloudAvatarSyncing) {
            if (!silent) notifyIsland('☁️ 正在同步云端头像，请稍候...');
            return { ok: false, busy: true };
        }
        isCloudAvatarSyncing = true;
        if (!silent) notifyIsland('☁️ 正在拉取云端头像...');

        try {
            const rawJson = await fetchCloudAvatarsJson(overwrite);
            const cloudMap = parseCloudAvatarMap(rawJson);
            const cloudNames = Object.keys(cloudMap);

            if (cloudNames.length === 0) {
                if (!silent) notifyIsland('☁️ 云端头像文件为空或格式无法识别');
                return { ok: true, added: 0, updated: 0, total: 0 };
            }

            if (!localConfig.customAvatars || typeof localConfig.customAvatars !== 'object') {
                localConfig.customAvatars = {};
            }

            let added = 0;
            let updated = 0;
            cloudNames.forEach(name => {
                const existing = localConfig.customAvatars[name];
                const incoming = cloudMap[name];
                const hasLocal = Boolean(existing && existing.value);
                if (!hasLocal) {
                    localConfig.customAvatars[name] = incoming;
                    added++;
                } else if (overwrite) {
                    const isChanged = existing.type !== incoming.type || existing.value !== incoming.value || existing.bg !== incoming.bg;
                    localConfig.customAvatars[name] = incoming;
                    if (isChanged) updated++;
                }
            });

            if (added > 0 || updated > 0 || overwrite) {
                saveLocalConfig();
                if (uiState.isPhoneOpen) renderCurrentApp();
            }

            if (!silent) {
                const detail = (added > 0 || updated > 0)
                    ? `（新增 ${added}，更新 ${updated}）`
                    : '（均已是最新）';
                notifyIsland(`☁️ 已全量同步 ${cloudNames.length} 个云端头像${detail}`);
            }
            return { ok: true, added, updated, total: cloudNames.length };
        } catch (err) {
            console.warn('[iOS Phone] 拉取云端头像失败:', err);
            if (!silent) notifyIsland('⚠️ 云端头像同步失败，请检查网络连接');
            return { ok: false, error: err };
        } finally {
            isCloudAvatarSyncing = false;
        }
    };

    // 11-0. 聊天记录兜底读取：getChatMessages 返回值异常时，改用 SillyTavern 上下文直接读取原始楼层
    const readChatFallback = () => {
        try {
            const ctx = (hostWin.SillyTavern && typeof hostWin.SillyTavern.getContext === 'function') ? hostWin.SillyTavern.getContext() : null;
            if (ctx && Array.isArray(ctx.chat)) {
                return ctx.chat.map(m => ({ message: (m && (m.mes || m.message)) || '' }));
            }
        } catch (e) {
            console.warn('[iOS Phone] 兜底读取聊天记录失败:', e);
        }
        return [];
    };

    // 11. 解析全部聊天历史中的 `<ig_data>`, `<snap_data>`, `<tinder_data>`, `<phone_data>`
    // 还原 STscript 转义残留的 \| { }，防止字段末尾带反斜杠或分割错位
    const unescapeSTBlock = (str) => {
        if (typeof str !== 'string') return '';
        return str.replace(/\\+([|{}])/g, '$1');
    };

    // 用于楼层与 subModelHistory 交叉去重的规范化指纹（消除 \| 转义与换行空白差异）
    const normalizeFloorFingerprint = (raw) => {
        return unescapeSTBlock(sanitizeCoT(raw || '')).replace(/\s+/g, ' ').trim();
    };

    const extractPhoneBlockFingerprints = (raw) => {
        const cleaned = unescapeSTBlock(sanitizeCoT(raw || ''));
        const fps = [];
        const re = /<(ig_data|snap_data|tinder_data|tg_data|phone_data)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi;
        let m;
        while ((m = re.exec(cleaned)) !== null) {
            const body = (m[2] || '').replace(/\s+/g, ' ').trim();
            if (body) fps.push(`${m[1].toLowerCase()}::${body}`);
        }
        return fps;
    };

    // 校验联系人/好友名称是否有效（拦截空值、未知好友/未知联系人/未知来电、未替换的模板占位符及 User 本人名称）
    const isInvalidContactName = (rawName, disallowSelf = true) => {
        if (!rawName) return true;
        const n = String(rawName).replace(/\\+$/g, '').trim();
        if (!n) return true;
        if (/\{\{|\}\}/.test(n)) return true;
        const badKeywords = [
            '未知好友', '未知联系人', '未知来电', '未知用户', '未知', '通话对象', '配对好友', '神秘用户',
            '联系人全名', '申请人全名', '通话对象全名', '配对角色全名', '角色全名', '发送人全名', '说话人全名'
        ];
        if (badKeywords.includes(n)) return true;
        if (disallowSelf && isUserSelfName(n)) return true;
        return false;
    };

    const cleanField = (val) => String(val === undefined || val === null ? '' : val).replace(/\\+$/g, '').trim();

    const extractPipeBlocks = (rawSegment) => {
        const cleanedSegment = unescapeSTBlock(rawSegment);
        const blocks = [];
        let cur = '';
        let depth = 0;
        for (let i = 0; i < cleanedSegment.length; i++) {
            const ch = cleanedSegment[i];
            if (ch === '[') {
                if (depth > 0) cur += ch;
                depth++;
            } else if (ch === ']') {
                depth--;
                if (depth === 0) {
                    if (cur.trim()) blocks.push(cur.trim());
                    cur = '';
                } else if (depth > 0) {
                    cur += ch;
                } else {
                    depth = 0;
                }
            } else if (depth > 0) {
                cur += ch;
            }
        }
        return blocks;
    };

    // =========================================================================
    // 11.5 独立时间同步引擎（MVU 变量 + <time_data> 双源新鲜度融合 + 状态栏兜底）
    // =========================================================================
    const isInvalidPhoneTimeValue = (text) => {
        if (text === null || text === undefined) return true;
        const t = String(text).trim();
        if (!t) return true;
        if (/\{\{|\}\}/.test(t)) return true;
        if (/(?:剧情年份|剧情时间|剧情日期|YYYY|HH:MM)/i.test(t)) return true;
        if (/^(?:未知|暂无|无|none|null|undefined|n\/a|-+|—+)$/i.test(t)) return true;
        return false;
    };

    const unwrapMvuVal = (v) => {
        if (v === null || v === undefined) return '';
        if (Array.isArray(v)) {
            return v.length > 0 ? unwrapMvuVal(v[0]) : '';
        }
        if (typeof v === 'object') {
            if ('value' in v) return unwrapMvuVal(v.value);
            if ('val' in v) return unwrapMvuVal(v.val);
            if ('current' in v) return unwrapMvuVal(v.current);
            return '';
        }
        return String(v).trim();
    };

    const computeChineseWeekday = (y, m, d) => {
        const yi = parseInt(y, 10);
        const mi = parseInt(m, 10);
        const di = parseInt(d, 10);
        if (!yi || yi < 1000 || yi > 9999 || mi < 1 || mi > 12 || di < 1 || di > 31) return '';
        const dt = new Date(yi, mi - 1, di);
        if (dt.getFullYear() !== yi || dt.getMonth() !== mi - 1 || dt.getDate() !== di) return '';
        const names = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
        return names[dt.getDay()] || '';
    };

    const normalizeChineseWeekday = (raw) => {
        if (!raw) return '';
        const s = String(raw).trim();
        const zhMap = { '日': '周日', '天': '周日', '一': '周一', '二': '周二', '三': '周三', '四': '周四', '五': '周五', '六': '周六' };
        const zhMatch = s.match(/(?:星期|周|礼拜)([日天一二三四五六])/);
        if (zhMatch && zhMap[zhMatch[1]]) return zhMap[zhMatch[1]];
        const enMap = { sun: '周日', mon: '周一', tue: '周二', wed: '周三', thu: '周四', fri: '周五', sat: '周六' };
        const enMatch = s.match(/\b(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/i);
        if (enMatch && enMap[enMatch[1].toLowerCase()]) return enMap[enMatch[1].toLowerCase()];
        return '';
    };

    const normalize24HourTime = (hourRaw, minRaw, meridiemRaw) => {
        let h = parseInt(hourRaw, 10);
        const m = parseInt(minRaw, 10);
        if (Number.isNaN(h) || Number.isNaN(m) || m < 0 || m > 59 || h < 0 || h > 24) return '';
        const mer = String(meridiemRaw || '').trim().toLowerCase();
        if (mer) {
            if (/^(?:pm|p\.m\.|下午|傍晚|晚上|夜晚|夜间|夜里|黄昏)$/.test(mer)) {
                if (h >= 1 && h < 12) h += 12;
            } else if (/^(?:am|a\.m\.|上午|早上|清晨|凌晨|早晨)$/.test(mer)) {
                if (h === 12) h = 0;
            } else if (/^(?:午夜|半夜)$/.test(mer)) {
                if (h === 12) h = 0;
            }
        }
        if (h === 24 && m === 0) h = 0;
        if (h < 0 || h > 23) return '';
        return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    };

    const parseDateTimeString = (raw) => {
        const res = { date: '', time: '' };
        if (isInvalidPhoneTimeValue(raw)) return res;
        const text = String(raw).replace(/\s+/g, ' ').trim();
        if (!text) return res;

        // 1) 提取时间（支持 24 小时制、AM/PM、中文时段 + HH:MM / HH点MM分）
        const timePatterns = [
            /(上午|下午|凌晨|早上|清晨|早晨|中午|傍晚|晚上|夜晚|夜间|夜里|午夜|半夜)\s*(\d{1,2})\s*[:：点时]\s*(\d{1,2})(?:\s*分)?(?:\s*[:：]\s*\d{1,2})?/,
            /\b(\d{1,2})\s*[:：]\s*(\d{2})(?:\s*[:：]\s*\d{2})?\s*(a\.?m\.?|p\.?m\.?)\b/i,
            /(?:^|[^\d])(\d{1,2})\s*[:：]\s*(\d{2})(?:\s*[:：]\s*\d{2})?(?!\d)/,
            /(?:^|[^\d])(\d{1,2})\s*[点时]\s*(\d{1,2})\s*分?(?!\d)/,
            /(上午|下午|凌晨|早上|清晨|早晨|中午|傍晚|晚上|夜晚|夜间|夜里|午夜|半夜)\s*(\d{1,2})\s*[点时](?:整)?(?!\d)/
        ];
        for (let i = 0; i < timePatterns.length; i++) {
            const m = text.match(timePatterns[i]);
            if (!m) continue;
            let norm = '';
            if (i === 0) norm = normalize24HourTime(m[2], m[3], m[1]);
            else if (i === 1) norm = normalize24HourTime(m[1], m[2], m[3]);
            else if (i === 2 || i === 3) norm = normalize24HourTime(m[1], m[2], '');
            else if (i === 4) norm = normalize24HourTime(m[2], 0, m[1]);
            if (norm) {
                res.time = norm;
                break;
            }
        }

        // 2) 提取日期（支持 YYYY年M月D日、YYYY-MM-DD、YYYY/MM/DD、英文月日年、M月D日）
        const explicitWeek = normalizeChineseWeekday(text);
        let y = 0, mo = 0, d = 0;
        const zhFull = text.match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]?/);
        const isoFull = !zhFull && text.match(/(?:^|[^\d])(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/);
        const enMonthMap = {
            jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
            may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
            sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12
        };
        const enFull = (!zhFull && !isoFull) && text.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i);

        if (zhFull) {
            y = parseInt(zhFull[1], 10); mo = parseInt(zhFull[2], 10); d = parseInt(zhFull[3], 10);
        } else if (isoFull) {
            y = parseInt(isoFull[1], 10); mo = parseInt(isoFull[2], 10); d = parseInt(isoFull[3], 10);
        } else if (enFull) {
            mo = enMonthMap[enFull[1].toLowerCase()] || 0;
            d = parseInt(enFull[2], 10);
            y = parseInt(enFull[3], 10);
        }

        if (y >= 1000 && y <= 9999 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
            const wk = explicitWeek || computeChineseWeekday(y, mo, d);
            res.date = `${y}年${mo}月${d}日${wk ? ' ' + wk : ''}`;
        } else {
            const zhShort = text.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]/);
            if (zhShort) {
                const sm = parseInt(zhShort[1], 10);
                const sd = parseInt(zhShort[2], 10);
                if (sm >= 1 && sm <= 12 && sd >= 1 && sd <= 31) {
                    res.date = `${sm}月${sd}日${explicitWeek ? ' ' + explicitWeek : ''}`;
                }
            }
        }
        return res;
    };

    const getNestedObjVal = (obj, pathArr) => {
        let cur = obj;
        for (let i = 0; i < pathArr.length; i++) {
            if (!cur || typeof cur !== 'object') return undefined;
            cur = cur[pathArr[i]];
        }
        return cur;
    };

    const extractTimeFromMvuStatData = (statData) => {
        if (!statData || typeof statData !== 'object') return null;
        let date = '';
        let time = '';
        const absorbRaw = (raw) => {
            const unwrapped = unwrapMvuVal(raw);
            if (isInvalidPhoneTimeValue(unwrapped) || unwrapped.length > 90) return;
            const parsed = parseDateTimeString(unwrapped);
            if (!date && parsed.date) date = parsed.date;
            if (!time && parsed.time) time = parsed.time;
        };

        // 1) 高优先级显式路径（兼容主流中文/英文 MVU 模板）
        const explicitPaths = [
            ['世界', '当前日期'],
            ['世界', '当前时间'],
            ['世界', '日期时间'],
            ['世界', '日期'],
            ['世界', '时间'],
            ['状态', '当前日期'],
            ['状态', '当前时间'],
            ['状态', '日期时间'],
            ['状态', '日期'],
            ['状态', '时间'],
            ['时间', '当前日期'],
            ['时间', '当前时间'],
            ['时间', '日期时间'],
            ['时间', '当前'],
            ['时间', '日期'],
            ['时间', '时刻'],
            ['时间', '时间'],
            ['环境', '当前日期'],
            ['环境', '当前时间'],
            ['环境', '日期'],
            ['环境', '时间'],
            ['世界状态', '当前日期'],
            ['世界状态', '当前时间'],
            ['世界状态', '日期'],
            ['世界状态', '时间'],
            ['world', 'current_date'],
            ['world', 'current_time'],
            ['world', 'datetime'],
            ['world', 'date'],
            ['world', 'time'],
            ['time', 'current'],
            ['time', 'datetime'],
            ['time', 'date'],
            ['time', 'time'],
            ['当前日期'],
            ['当前时间'],
            ['日期时间'],
            ['日期'],
            ['时间'],
            ['current_date'],
            ['current_time'],
            ['datetime'],
            ['date'],
            ['time']
        ];

        for (let i = 0; i < explicitPaths.length; i++) {
            const val = getNestedObjVal(statData, explicitPaths[i]);
            if (val !== undefined) absorbRaw(val);
            if (date && time) return { date, time };
        }

        // 2) 若显式路径未齐备，进行受限深度的模糊键名扫描（排除生日/时长/历史记录等干扰键）
        const ignoreKeyRe = /(?:birth|生日|出生|age|年龄|duration|时长|持续|created|updated|last_?login|上次|历史|记忆|memory|cooldown|冷却|expire|到期|deadline|截止|schedule|日程|课表|countdown|倒计时|timestamp|elapsed)/i;
        const primaryKeyRe = /(?:当前|现在|目前|current|now).*(?:日期|时间|时刻|date|time)|^(?:日期时间|datetime|current_?date|current_?time)$/i;
        const secondaryKeyRe = /(?:日期|时间|时刻|钟|date|time|clock|calendar)/i;

        const primaryCandidates = [];
        const secondaryCandidates = [];
        let visitedNodes = 0;
        const scanObj = (obj, depth) => {
            if (!obj || typeof obj !== 'object' || depth > 4 || visitedNodes > 220) return;
            visitedNodes++;
            if (Array.isArray(obj)) return;
            const keys = Object.keys(obj);
            for (let i = 0; i < keys.length; i++) {
                const k = keys[i];
                if (!k || k.startsWith('$') || ignoreKeyRe.test(k)) continue;
                const val = obj[k];
                const isLeafOrTuple = (typeof val === 'string' || typeof val === 'number' || (Array.isArray(val) && (typeof val[0] === 'string' || typeof val[0] === 'number')));
                if (isLeafOrTuple) {
                    if (primaryKeyRe.test(k)) primaryCandidates.push(val);
                    else if (secondaryKeyRe.test(k)) secondaryCandidates.push(val);
                } else if (val && typeof val === 'object') {
                    scanObj(val, depth + 1);
                }
            }
        };
        scanObj(statData, 0);

        for (let i = 0; i < primaryCandidates.length && (!date || !time); i++) {
            absorbRaw(primaryCandidates[i]);
        }
        for (let i = 0; i < secondaryCandidates.length && (!date || !time); i++) {
            absorbRaw(secondaryCandidates[i]);
        }

        return (date || time) ? { date, time } : null;
    };

    const getMvuApiRef = () => {
        try {
            if (typeof Mvu !== 'undefined' && Mvu) return Mvu;
            if (typeof window !== 'undefined' && window.Mvu) return window.Mvu;
            if (typeof hostWin !== 'undefined' && hostWin && hostWin.Mvu) return hostWin.Mvu;
        } catch (e) {}
        return null;
    };

    const getTavernVariablesFn = () => {
        try {
            if (typeof getVariables === 'function') return getVariables;
            if (typeof hostWin !== 'undefined' && hostWin && typeof hostWin.getVariables === 'function') return hostWin.getVariables;
        } catch (e) {}
        return null;
    };

    const extractStatDataFromVarContainer = (container) => {
        if (!container || typeof container !== 'object') return null;
        if (container.stat_data && typeof container.stat_data === 'object') return container.stat_data;
        if (container.variables && container.variables.stat_data && typeof container.variables.stat_data === 'object') {
            return container.variables.stat_data;
        }
        return null;
    };

    const readMvuTimeAtFloor = (chatMsgIndex, rawChatList) => {
        const mvuApi = getMvuApiRef();
        if (mvuApi && typeof mvuApi.getMvuData === 'function') {
            try {
                const data = mvuApi.getMvuData({ type: 'message', message_id: chatMsgIndex });
                const sd = extractStatDataFromVarContainer(data);
                if (sd) {
                    const hit = extractTimeFromMvuStatData(sd);
                    if (hit) return hit;
                }
            } catch (e) {}
        }
        const getVarsFn = getTavernVariablesFn();
        if (getVarsFn) {
            try {
                const vars = getVarsFn({ type: 'message', message_id: chatMsgIndex });
                const sd = extractStatDataFromVarContainer(vars);
                if (sd) {
                    const hit = extractTimeFromMvuStatData(sd);
                    if (hit) return hit;
                }
            } catch (e) {}
        }
        if (Array.isArray(rawChatList) && rawChatList[chatMsgIndex]) {
            try {
                const msg = rawChatList[chatMsgIndex];
                const varsArr = msg && msg.variables;
                if (Array.isArray(varsArr) && varsArr.length > 0) {
                    const swipeIdx = typeof msg.swipe_id === 'number' ? msg.swipe_id : 0;
                    const slot = varsArr[swipeIdx] || varsArr[varsArr.length - 1];
                    const sd = extractStatDataFromVarContainer(slot);
                    if (sd) {
                        const hit = extractTimeFromMvuStatData(sd);
                        if (hit) return hit;
                    }
                } else if (varsArr && typeof varsArr === 'object') {
                    const sd = extractStatDataFromVarContainer(varsArr);
                    if (sd) {
                        const hit = extractTimeFromMvuStatData(sd);
                        if (hit) return hit;
                    }
                }
            } catch (e) {}
        }
        return null;
    };

    const readLatestLiveMvuTime = () => {
        const mvuApi = getMvuApiRef();
        if (mvuApi && typeof mvuApi.getMvuData === 'function') {
            try {
                const data = mvuApi.getMvuData({ type: 'message', message_id: 'latest' });
                const sd = extractStatDataFromVarContainer(data);
                if (sd) {
                    const hit = extractTimeFromMvuStatData(sd);
                    if (hit) return hit;
                }
            } catch (e) {}
        }
        const getVarsFn = getTavernVariablesFn();
        if (getVarsFn) {
            const scopes = [
                { type: 'message', message_id: 'latest' },
                { type: 'chat' }
            ];
            for (let i = 0; i < scopes.length; i++) {
                try {
                    const vars = getVarsFn(scopes[i]);
                    const sd = extractStatDataFromVarContainer(vars);
                    if (sd) {
                        const hit = extractTimeFromMvuStatData(sd);
                        if (hit) return hit;
                    }
                } catch (e) {}
            }
        }
        return null;
    };

    const extractTimeTagFromText = (text) => {
        if (!text) return null;
        const regex = /\[\s*Time\s*\|([^|\]\n]*)\|([^\]\n]*)\]/gi;
        let hit;
        let date = '';
        let time = '';
        while ((hit = regex.exec(text)) !== null) {
            const dVal = (hit[1] || '').trim();
            const tVal = (hit[2] || '').trim();
            if (!isInvalidPhoneTimeValue(tVal)) {
                time = tVal;
                if (!isInvalidPhoneTimeValue(dVal)) date = dVal;
            } else if (!isInvalidPhoneTimeValue(dVal)) {
                date = dVal;
            }
        }
        return (date || time) ? { date, time } : null;
    };

    const extractStoryStatusBarTimeFromText = (text) => {
        if (!text) return null;
        // 排除手机数据块与 time_data，避免重复解析或误抓聊天内容里的时间
        const cleaned = String(text)
            .replace(/<(?:time_data|ig_data|snap_data|tinder_data|tg_data|phone_data)>[\s\S]*?<\/(?:time_data|ig_data|snap_data|tinder_data|tg_data|phone_data)>/gi, '')
            .trim();
        if (!cleaned) return null;

        let date = '';
        let time = '';
        const absorbCandidate = (seg) => {
            const parsed = parseDateTimeString(seg);
            if (parsed.date) date = parsed.date;
            if (parsed.time) time = parsed.time;
        };

        // 1) 结构化状态栏 / 时间标签块
        const blockRe = /<(?:status|status_bar|statusbar|状态栏|time|clock|scene|header|meta|info)[^>]*>([\s\S]*?)<\/(?:status|status_bar|statusbar|状态栏|time|clock|scene|header|meta|info)>/gi;
        let bm;
        while ((bm = blockRe.exec(cleaned)) !== null) {
            absorbCandidate(bm[1]);
        }

        // 2) 带明确“日期/时间”字段标签或日历/时钟图标的状态行
        const lines = cleaned.split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].trim();
            if (!line || line.length > 140) continue;
            const labeled = line.match(/(?:^|[|•·\[\【\s])(?:当前)?(?:日期时间|日期|时间|时刻|Date|Time)\s*[：:]\s*([^\n|\]】]{3,55})/i);
            if (labeled) {
                absorbCandidate(labeled[1]);
                continue;
            }
            const iconLabeled = line.match(/[📅📆🗓️🕒⏰🕰️⏳]\s*([^\n|]{3,55})/);
            if (iconLabeled) {
                absorbCandidate(iconLabeled[1]);
                continue;
            }
            // 3) 短状态抬头行：同时包含完整年月日与 HH:MM 才视为状态栏时间，避免误抓正文对话里的零散时间
            if (line.length <= 65 && /(?:\d{4}\s*年\s*\d{1,2}\s*月\s*\d{1,2}|\d{4}[-/.]\d{1,2}[-/.]\d{1,2})/.test(line) && /\d{1,2}\s*[:：]\s*\d{2}/.test(line)) {
                absorbCandidate(line);
            }
        }
        return (date || time) ? { date, time } : null;
    };

    const resolveSyncedStoryDateTime = (floorEntries, chatFloorCount, rawChatList) => {
        let lastSeenMvuKey = '';
        let lastMvuChangeFloorIdx = -1;
        let lastMvuVal = { date: '', time: '' };

        let lastTagFloorIdx = -1;
        let lastTagVal = { date: '', time: '' };

        let lastStoryFloorIdx = -1;
        let lastStoryVal = { date: '', time: '' };

        const floorTimes = new Array(floorEntries.length).fill('');

        for (let idx = 0; idx < floorEntries.length; idx++) {
            const floorText = (floorEntries[idx] && floorEntries[idx].text) || '';
            const mvuHit = idx < chatFloorCount ? readMvuTimeAtFloor(idx, rawChatList) : null;
            let mvuChanged = false;
            if (mvuHit && (mvuHit.date || mvuHit.time)) {
                const key = `${mvuHit.date || ''}|${mvuHit.time || ''}`;
                if (key !== lastSeenMvuKey) {
                    lastSeenMvuKey = key;
                    lastMvuChangeFloorIdx = idx;
                    mvuChanged = true;
                    lastMvuVal = {
                        date: mvuHit.date || lastMvuVal.date,
                        time: mvuHit.time || lastMvuVal.time
                    };
                }
            }

            const tagHit = extractTimeTagFromText(floorText);
            if (tagHit && (tagHit.date || tagHit.time)) {
                lastTagFloorIdx = idx;
                lastTagVal = {
                    date: tagHit.date || lastTagVal.date,
                    time: tagHit.time || lastTagVal.time
                };
            }

            const storyHit = extractStoryStatusBarTimeFromText(floorText);
            if (storyHit && (storyHit.date || storyHit.time)) {
                lastStoryFloorIdx = idx;
                lastStoryVal = {
                    date: storyHit.date || lastStoryVal.date,
                    time: storyHit.time || lastStoryVal.time
                };
            }

            // 本楼层生效的时刻（供通话记录等 runningStoryTime 使用）
            if (mvuChanged && mvuHit && mvuHit.time) floorTimes[idx] = mvuHit.time;
            else if (tagHit && tagHit.time) floorTimes[idx] = tagHit.time;
            else if (storyHit && storyHit.time) floorTimes[idx] = storyHit.time;
            else if (mvuHit && mvuHit.time) floorTimes[idx] = mvuHit.time;
        }

        // 兜底检查实时 MVU（防止最新一轮 MVU 变量已更新但楼层快照尚未落盘）
        const liveMvu = readLatestLiveMvuTime();
        if (liveMvu && (liveMvu.date || liveMvu.time)) {
            const liveKey = `${liveMvu.date || ''}|${liveMvu.time || ''}`;
            if (liveKey !== lastSeenMvuKey) {
                lastSeenMvuKey = liveKey;
                lastMvuChangeFloorIdx = Math.max(0, chatFloorCount - 1);
                lastMvuVal = {
                    date: liveMvu.date || lastMvuVal.date,
                    time: liveMvu.time || lastMvuVal.time
                };
            }
        }

        // 双源新鲜度裁决：同楼层 MVU 优先；跨楼层谁更新（楼层更靠后）听谁；均无则回退状态栏兜底
        let storyDate = '';
        let storyTime = '';
        if (lastMvuChangeFloorIdx >= 0 && lastTagFloorIdx >= 0) {
            if (lastMvuChangeFloorIdx >= lastTagFloorIdx) {
                storyDate = lastMvuVal.date || lastTagVal.date || lastStoryVal.date || '';
                storyTime = lastMvuVal.time || lastTagVal.time || lastStoryVal.time || '';
            } else {
                storyDate = lastTagVal.date || lastMvuVal.date || lastStoryVal.date || '';
                storyTime = lastTagVal.time || lastMvuVal.time || lastStoryVal.time || '';
            }
        } else if (lastMvuChangeFloorIdx >= 0) {
            storyDate = lastMvuVal.date || lastStoryVal.date || '';
            storyTime = lastMvuVal.time || lastStoryVal.time || '';
        } else if (lastTagFloorIdx >= 0) {
            storyDate = lastTagVal.date || lastStoryVal.date || '';
            storyTime = lastTagVal.time || lastStoryVal.time || '';
        } else if (lastStoryFloorIdx >= 0) {
            storyDate = lastStoryVal.date || '';
            storyTime = lastStoryVal.time || '';
        }

        return { storyDate, storyTime, floorTimes };
    };

    let latestSanitizedFloorTexts = [];
    const syncDatabaseFromChatHistory = () => {
        // 重置运行时聚合库（带默认演示数据兜底，当聊天记录中还没有任何标签时展示丰富初始态）
        const nextDB = { 
            storyDate: runtimeDB.storyDate || '', 
            storyTime: runtimeDB.storyTime || '',
            igPosts: [],   
            igStories: [],
            igAnons: [],    
            snapFriendReqs: [],
            snapThreads: {},
            tinderCards: [],   
            tinderMatches: {},
            phoneContacts: {},
            phoneLogs: [],
            phoneActiveCall: null,
            phoneCallByContact: {},
            tgGroups: {}
        }; 

        let allMessagesText = '';
        let floorEntries = []; // [{ text, isLatest }]
        let detectedLatestApp = null;

        const combinedRawTexts = [];
        const chatFloorFpSet = new Set();
        const chatBlockFpSet = new Set();

        if (typeof getChatMessages === 'function') {
            try {
                const lastId = (typeof getLastMessageId === 'function') ? getLastMessageId() : 0;
                let msgs = null;
                try {
                    msgs = getChatMessages(`0-${Math.max(0, lastId)}`);
                } catch (err) {
                    msgs = null;
                }
                if (!Array.isArray(msgs) || msgs.length === 0) msgs = readChatFallback();
                if (Array.isArray(msgs) && msgs.length > 0) {
                    msgs.forEach(m => {
                        const txt = sanitizeCoT(m && m.message ? m.message : '');
                        combinedRawTexts.push(txt);
                        const fp = normalizeFloorFingerprint(txt);
                        if (fp) chatFloorFpSet.add(fp);
                        extractPhoneBlockFingerprints(txt).forEach(bfp => chatBlockFpSet.add(bfp));
                    });
                }
            } catch (e) {
                console.warn('[iOS Phone] 读取聊天历史异常:', e);
            }
        }

        const chatFloorCount = combinedRawTexts.length;
        let rawChatListForTime = null;
        try {
            const stCtx = hostWin && hostWin.SillyTavern && typeof hostWin.SillyTavern.getContext === 'function'
                ? hostWin.SillyTavern.getContext()
                : null;
            if (stCtx && Array.isArray(stCtx.chat)) rawChatListForTime = stCtx.chat;
        } catch (e) {}

        // 合并当前聊天的副模型独立记录（按规范化文本与数据块指纹交叉去重，防止与已写入的酒馆楼层重复解析）
        if (Array.isArray(localConfig.subModelHistory) && localConfig.subModelHistory.length > 0) {
            localConfig.subModelHistory.forEach(item => {
                const txt = sanitizeCoT(item && item.content ? item.content : '');
                if (!txt) return;
                const fp = normalizeFloorFingerprint(txt);
                if (fp && chatFloorFpSet.has(fp)) return;
                const blockFps = extractPhoneBlockFingerprints(txt);
                if (blockFps.length > 0 && blockFps.every(bfp => chatBlockFpSet.has(bfp))) return;
                combinedRawTexts.push(txt);
            });
        }

        if (combinedRawTexts.length > 0) {
            // 找到包含手机数据块的最后一个楼层索引（若最新一条有手机数据则以最新一条为准）
            let latestDataFloorIdx = combinedRawTexts.length - 1;
            for (let i = combinedRawTexts.length - 1; i >= 0; i--) {
                if (/<(?:ig_data|snap_data|tinder_data|tg_data|phone_data)>/i.test(combinedRawTexts[i])) {
                    latestDataFloorIdx = i;
                    break;
                }
            }
            combinedRawTexts.forEach((txt, idx) => {
                allMessagesText += '\n' + txt;
                floorEntries.push({ text: txt, isLatest: idx === latestDataFloorIdx });
                if (idx === combinedRawTexts.length - 1) {
                    if (/<ig_data>/i.test(txt)) detectedLatestApp = 'ig';
                    else if (/<snap_data>/i.test(txt)) detectedLatestApp = 'snap';
                    else if (/<tinder_data>/i.test(txt)) detectedLatestApp = 'tinder';
                    else if (/<tg_data>/i.test(txt)) detectedLatestApp = 'tg';
                    else if (/<phone_data>/i.test(txt)) detectedLatestApp = 'phone';
                }
            });
        }

        // 0) IG 粉丝变化累计（基于聊天记录中的 [FollowerChange]，删除楼层或切换分支后会自动回退）
        nextDB.igFollowerDelta = 0;
        nextDB.igFollowerEvents = [];

        // 按楼层逐层解析（标记每条数据是否来自最新数据楼层 isLatest）
        let currentPost = null;
        let currentAnon = null;
        let igCollisionSeq = 0;

        const normalizeIgCompareText = (str) => String(str || '')
            .replace(/^\s*(?:【(?:画面|配图|图片|照片|配字|配文|文案)】|\[(?:画面|配图|图片|照片|配字|配文|文案)\]|(?:画面|配图|照片|配文|配字)\s*\d*\s*[：:])\s*/gi, '')
            .replace(/[\s\p{P}\p{S}]+/gu, '')
            .toLowerCase()
            .trim();
        const isIgPlaceholderText = (str) => {
            const norm = normalizeIgCompareText(str);
            return !norm || norm.length <= 2 || /^(?:略|同上|原图|原帖|见上|如上|省略|same|sameasabove)$/.test(norm);
        };
        const isIgTextSimilar = (a, b) => {
            const na = normalizeIgCompareText(a);
            const nb = normalizeIgCompareText(b);
            if (!na || !nb) return false;
            if (na === nb) return true;
            const shorter = na.length <= nb.length ? na : nb;
            const longer = na.length <= nb.length ? nb : na;
            if (shorter.length >= 6 && longer.includes(shorter)) return true;
            if (shorter.length >= 10 && na.slice(0, 10) === nb.slice(0, 10)) return true;
            return false;
        };
        const isSameIgPostContent = (oldPost, incomingAuthor, incomingImg, incomingCap) => {
            if (!oldPost) return false;
            const sameAuthor = String(oldPost.author || '').trim().toLowerCase() === String(incomingAuthor || '').trim().toLowerCase();
            if (!sameAuthor) return false;
            if (isIgPlaceholderText(incomingImg) && isIgPlaceholderText(incomingCap)) return true;
            if (isIgTextSimilar(oldPost.imgDesc, incomingImg)) return true;
            if (isIgTextSimilar(oldPost.caption, incomingCap)) return true;
            return false;
        };
        const isSameIgAnonContent = (oldAnon, incomingAlias, incomingContent) => {
            if (!oldAnon) return false;
            const sameAlias = String(oldAnon.alias || '').trim().toLowerCase() === String(incomingAlias || '').trim().toLowerCase();
            if (sameAlias && isIgPlaceholderText(incomingContent)) return true;
            if (isIgTextSimilar(oldAnon.content, incomingContent)) return true;
            return false;
        };
        const isSameIgStoryContent = (oldStory, incomingAuthor, incomingImg, incomingCap) => {
            if (!oldStory) return false;
            const sameAuthor = String(oldStory.author || '').trim().toLowerCase() === String(incomingAuthor || '').trim().toLowerCase();
            if (!sameAuthor) return false;
            if (!isIgTextSimilar(oldStory.imgDesc, incomingImg)) return false;
            const oldCap = normalizeIgCompareText(oldStory.caption);
            const newCap = normalizeIgCompareText(incomingCap);
            return !oldCap || !newCap || oldCap === newCap || isIgTextSimilar(oldStory.caption, incomingCap);
        };
        let currentThread = null;
        let msgCounter = 1;
        let currentMatchChat = null;
        let currentTgGroup = null;
        let tgMsgCounter = 1;
        let currentCallSession = null;
        let logIdx = 1;
        const activeCallByContact = {};
        const lastEndedCallByContact = {};
        const callSeqByContact = {};
        let runningStoryTime = '';

        const isCallEndedStatus = (st) => ['ENDED', 'DECLINED', 'BUSY', 'MISSED'].includes(String(st || '').toUpperCase());
        const formatCallPeriod = (startT, endT) => {
            const s = (startT || '').trim();
            const e = (endT || '').trim();
            if (s && e && s !== e && !s.includes(' - ') && !s.includes('~')) return `${s} - ${e}`;
            return s || e || 'JUST NOW';
        };
        const createPhoneCallSession = (name, type, startTime, status, duration, detail, isLatest, floorIdx) => {
            callSeqByContact[name] = (callSeqByContact[name] || 0) + 1;
            const seq = callSeqByContact[name];
            const cleanType = (type || 'OUTGOING').toUpperCase();
            const cleanStart = (startTime || runningStoryTime || 'JUST NOW').trim();
            const cleanStatus = (status || 'CONNECTED').toUpperCase();
            const session = {
                id: 'call_log_' + (logIdx++),
                key: `${name}__CALL__${cleanStart}__#${seq}`,
                name,
                type: cleanType,
                startTime: cleanStart,
                endTime: '',
                time: cleanStart,
                status: cleanStatus,
                duration: duration || '00:01',
                detail: detail || '正在通话',
                lines: [],
                isLatest: Boolean(isLatest),
                startedAtFloorIdx: floorIdx,
                endedAtFloorIdx: -1
            };
            nextDB.phoneLogs.unshift(session);
            if (!nextDB.phoneContacts[name]) {
                nextDB.phoneContacts[name] = { name, number: '555-01' + String(10 + (name.charCodeAt(0) % 89)), label: '通讯录好友' };
            }
            return session;
        };
        const finalizePhoneCallSession = (session, statusVal, durVal, endTimeStr, customDetail, floorIdx, isLatest) => {
            if (!session) return;
            const upperStatus = (statusVal || 'ENDED').toUpperCase();
            session.status = upperStatus;
            if (durVal) session.duration = durVal;
            const rawEnd = (endTimeStr || runningStoryTime || '').trim();
            if (rawEnd && rawEnd !== 'JUST NOW') {
                if (rawEnd.includes(' - ')) {
                    const segs = rawEnd.split(' - ').map(x => x.trim()).filter(Boolean);
                    if (segs[0]) session.startTime = segs[0];
                    if (segs[1]) session.endTime = segs[1];
                } else {
                    session.endTime = rawEnd;
                }
            }
            session.time = formatCallPeriod(session.startTime, session.endTime);
            if (customDetail) {
                session.detail = customDetail;
            } else if (upperStatus === 'DECLINED') {
                session.detail = '对方已拒接';
            } else if (upperStatus === 'BUSY') {
                session.detail = '对方忙线中';
            } else if (upperStatus === 'MISSED') {
                session.type = 'MISSED';
                session.detail = '未接来电';
            } else {
                session.detail = `已完成通话 · ${session.duration || '00:15'}`;
            }
            if (isLatest) session.isLatest = true;
            session.endedAtFloorIdx = floorIdx;
            if (activeCallByContact[session.name] === session) {
                delete activeCallByContact[session.name];
            }
            lastEndedCallByContact[session.name] = session;
        };

        const syncedTimeResult = resolveSyncedStoryDateTime(floorEntries, chatFloorCount, rawChatListForTime);

        floorEntries.forEach(({ text: floorText, isLatest: isLatestFloor }, floorIdx) => {
            const syncedFloorTime = syncedTimeResult.floorTimes && syncedTimeResult.floorTimes[floorIdx];
            if (syncedFloorTime && !isInvalidStoryTimeText(syncedFloorTime)) {
                runningStoryTime = String(syncedFloorTime).trim();
            } else {
                const floorTimeMatch = floorText.match(/\[\s*Time\s*\|([^|\]\n]*)\|([^\]\n]*)\]/i);
                if (floorTimeMatch && !isInvalidStoryTimeText(floorTimeMatch[2])) {
                    runningStoryTime = String(floorTimeMatch[2]).trim();
                }
            }
            // 1) 解析当前楼层的 <ig_data>
            const igRegex = /<ig_data>([\s\S]*?)<\/ig_data>/gi;
            let igMatch;
            while ((igMatch = igRegex.exec(floorText)) !== null) {
                const blocks = extractPipeBlocks(igMatch[1]);
                blocks.forEach(b => {
                    const parts = b.split('|').map(s => s.trim());
                    const head = (parts[0] || '').toLowerCase();
                    if (head === 'time') {
                        if (parts[1]) nextDB.storyDate = parts[1];
                        if (parts[2]) nextDB.storyTime = parts[2];
                    } else if (head === 'post' || head === 'mypost') {
                        const isMine = head === 'mypost' || isUserSelfName(parts[2]);
                        const rawId = parts[1] || ('post_' + (nextDB.igPosts.length + 1));
                        const parsedAuthor = parts[2] || (isMine ? ((localConfig.igUserProfile && localConfig.igUserProfile.name) || 'Me') : '神秘好友');
                        const parsedLoc = parts[3] || (isMine ? 'My Space' : 'Downtown');
                        const parsedImgDesc = parts[4] || '';
                        const parsedCaption = parts[5] || '';
                        const parsedLikes = parseInt(parts[6]);
                        const parsedTime = parts[7] || 'JUST NOW';
                        const sameIdCandidates = nextDB.igPosts.filter(p => p.id === rawId || p.rawId === rawId);
                        let existing = sameIdCandidates.find(p => isSameIgPostContent(p, parsedAuthor, parsedImgDesc, parsedCaption));
                        if (!existing) {
                            const hasIdCollision = nextDB.igPosts.some(p => p.id === rawId);
                            const finalId = hasIdCollision ? `${rawId}#f${floorIdx}_${++igCollisionSeq}` : rawId;
                            existing = {
                                id: finalId,
                                rawId,
                                author: parsedAuthor,
                                location: parsedLoc,
                                imgDesc: parsedImgDesc || '一张构图讲究的日常随手拍，光影柔和。',
                                caption: parsedCaption,
                                likes: !isNaN(parsedLikes) ? parsedLikes : (isMine ? 1 : 64),
                                time: parsedTime,
                                isMine,
                                isLatest: isLatestFloor,
                                comments: []
                            };
                            nextDB.igPosts.unshift(existing);
                        } else {
                            if (isMine) existing.isMine = true;
                            if (!isNaN(parsedLikes) && parsedLikes > existing.likes) existing.likes = parsedLikes;
                        }
                        currentPost = existing;
                    } else if (head === 'comment' && currentPost) {
                        const authorName = parts[1] || '路人';
                        const textVal = parts.slice(2).join('|') || '';
                        const isDup = currentPost.comments.some(c => c.author === authorName && c.text === textVal);
                        if (!isDup) {
                            const primaryAuthor = String(authorName).split(/\s+(?:回复|replied\s+to|reply\s*to|to)\s+|\s*(?:->|→)\s*/i)[0].replace(/^@+/, '').trim();
                            currentPost.comments.push({
                                author: authorName,
                                text: textVal,
                                isMine: isUserSelfName(primaryAuthor),
                                isLatest: isLatestFloor
                            });
                        }
                    } else if (head === 'mycomment') {
                        const targetPostId = parts[1];
                        const authorName = parts[2] || ((localConfig.igUserProfile && localConfig.igUserProfile.name) || 'Me');
                        const textVal = parts.slice(3).join('|') || '';
                        const targetPost = nextDB.igPosts.find(p => p.id === targetPostId)
                            || nextDB.igPosts.find(p => p.rawId === targetPostId)
                            || currentPost
                            || nextDB.igPosts[0];
                        if (targetPost && textVal) {
                            const isDup = targetPost.comments.some(c => c.text === textVal && (c.isMine || c.author === authorName));
                            if (!isDup) {
                                targetPost.comments.push({
                                    author: authorName,
                                    text: textVal,
                                    isMine: true,
                                    isLatest: isLatestFloor
                                });
                            }
                        }
                    } else if (head === 'followerchange') {
                        const delta = toIgInt(parts[1]);
                        if (delta !== 0) {
                            nextDB.igFollowerDelta += delta;
                            nextDB.igFollowerEvents.push({ delta, reason: parts.slice(2).join('|') || '' });
                        }
                    } else if (head === 'story' || head === 'mystory') {
                        const isMine = head === 'mystory' || isUserSelfName(parts[2]);
                        const rawId = parts[1] || ('story_' + (nextDB.igStories.length + 1));
                        const authorName = cleanField(parts[2]) || (isMine ? ((localConfig.igUserProfile && localConfig.igUserProfile.name) || 'Me') : '神秘好友');
                        const imgDescVal = cleanField(parts[3]) || '一张随手拍下的限时快拍画面。';
                        const captionVal = cleanField(parts[4]) || '';
                        const timeVal = cleanField(parts[5]) || 'JUST NOW';
                        const isDup = nextDB.igStories.some(s => isSameIgStoryContent(s, authorName, imgDescVal, captionVal));
                        if (!isDup) {
                            const hasStoryCollision = nextDB.igStories.some(s => s.id === rawId);
                            const finalStoryId = hasStoryCollision ? `${rawId}#f${floorIdx}_${++igCollisionSeq}` : rawId;
                            nextDB.igStories.push({
                                id: finalStoryId,
                                rawId,
                                author: authorName,
                                imgDesc: imgDescVal,
                                caption: captionVal,
                                time: timeVal,
                                isMine,
                                isLatest: isLatestFloor
                            });
                        }
                    } else if (head === 'anon' || head === 'myanon') {
                        const isMine = head === 'myanon';
                        const rawId = parts[1] || ('anon_' + (nextDB.igAnons.length + 1));
                        const parsedAlias = parts[2] || '匿名夜猫子';
                        const parsedContent = parts[3] || '';
                        const parsedTag = parts[4] || '#匿名树洞';
                        const parsedUpvotes = parseInt(parts[5]);
                        const parsedTime = parts[6] || 'JUST NOW';
                        const sameAnonCandidates = nextDB.igAnons.filter(a => a.id === rawId || a.rawId === rawId);
                        let existingAnon = sameAnonCandidates.find(a => isSameIgAnonContent(a, parsedAlias, parsedContent));
                        if (!existingAnon) {
                            const hasAnonCollision = nextDB.igAnons.some(a => a.id === rawId);
                            const finalAnonId = hasAnonCollision ? `${rawId}#f${floorIdx}_${++igCollisionSeq}` : rawId;
                            existingAnon = {
                                id: finalAnonId,
                                rawId,
                                alias: parsedAlias,
                                content: parsedContent,
                                tag: parsedTag,
                                upvotes: !isNaN(parsedUpvotes) ? parsedUpvotes : (isMine ? 1 : 42),
                                time: parsedTime,
                                isMine,
                                isLatest: isLatestFloor,
                                comments: []
                            };
                            nextDB.igAnons.unshift(existingAnon);
                        } else {
                            if (isMine) existingAnon.isMine = true;
                            if (!isNaN(parsedUpvotes) && parsedUpvotes > existingAnon.upvotes) existingAnon.upvotes = parsedUpvotes;
                        }
                        currentAnon = existingAnon;
                    } else if (head === 'anoncomment' && currentAnon) {
                        const aliasName = parts[1] || '匿名吃瓜人';
                        const textVal = parts.slice(2).join('|') || '';
                        const isDup = currentAnon.comments.some(c => c.alias === aliasName && c.text === textVal);
                        if (!isDup) {
                            currentAnon.comments.push({
                                alias: aliasName,
                                text: textVal,
                                isMine: false,
                                isLatest: isLatestFloor
                            });
                        }
                    } else if (head === 'myanoncomment') {
                        const targetAnonId = parts[1];
                        const aliasName = parts[2] || localConfig.igAnonAlias || '匿名夜猫子';
                        const textVal = parts.slice(3).join('|') || '';
                        const targetAnon = nextDB.igAnons.find(a => a.id === targetAnonId)
                            || nextDB.igAnons.find(a => a.rawId === targetAnonId)
                            || currentAnon
                            || nextDB.igAnons[0];
                        if (targetAnon && textVal) {
                            const isDup = targetAnon.comments.some(c => c.text === textVal && c.alias === aliasName);
                            if (!isDup) {
                                targetAnon.comments.push({
                                    alias: aliasName,
                                    text: textVal,
                                    isMine: true,
                                    isLatest: isLatestFloor
                                });
                            }
                        }
                    }
                });
            }

            // 2) 解析当前楼层的 <snap_data>
            const snapRegex = /<snap_data>([\s\S]*?)<\/snap_data>/gi;
            let snapMatch;
            while ((snapMatch = snapRegex.exec(floorText)) !== null) {
                const blocks = extractPipeBlocks(snapMatch[1]);
                blocks.forEach(b => {
                    const parts = b.split('|').map(s => cleanField(s));
                    const head = (parts[0] || '').toLowerCase();
                    if (head === 'time') {
                        if (parts[1]) nextDB.storyDate = parts[1];
                        if (parts[2]) nextDB.storyTime = parts[2];
                    } else if (head === 'friendreq') {
                        const reqName = parts[1];
                        if (isInvalidContactName(reqName)) return;
                        const reqSource = parts[2] || 'ADDED BY USERNAME';
                        const reqNote = parts.length > 4 ? parts.slice(3, -1).join('|') : (parts[3] || '');
                        const reqTime = parts.length > 4 ? parts[parts.length - 1] : (parts[4] || 'JUST NOW');
                        const existIdx = nextDB.snapFriendReqs.findIndex(r => r.name === reqName);
                        const reqObj = { name: reqName, source: reqSource, note: reqNote, time: reqTime, isLatest: isLatestFloor };
                        if (existIdx >= 0) nextDB.snapFriendReqs[existIdx] = reqObj;
                        else nextDB.snapFriendReqs.unshift(reqObj);
                    } else if (head === 'thread') {
                        let name = parts[1];
                        // 若 AI 将 Thread 名字误写为空、未知好友或 User 自己，尝试回退到当前打开的会话
                        if (isInvalidContactName(name)) {
                            const fallback = currentThread ? currentThread.name : (uiState.snapActiveThread || '');
                            if (!isInvalidContactName(fallback)) name = fallback;
                            else return;
                        }
                        if (!nextDB.snapThreads[name]) {
                            nextDB.snapThreads[name] = {
                                name,
                                status: parts[2] || 'ACTIVE NOW',
                                streak: parseInt(parts[3]) || 3,
                                messages: []
                            };
                        } else {
                            if (parts[2]) nextDB.snapThreads[name].status = parts[2];
                            if (parts[3]) nextDB.snapThreads[name].streak = parseInt(parts[3]) || nextDB.snapThreads[name].streak;
                        }
                        currentThread = nextDB.snapThreads[name];
                    } else if (head === 'msg') {
                        const rawSender = parts[1];
                        // 如果没有前置 Thread，但发送人是有效的 NPC 名字，则自动以该发送人建立/定位会话
                        if (!currentThread && !isInvalidContactName(rawSender)) {
                            if (!nextDB.snapThreads[rawSender]) {
                                nextDB.snapThreads[rawSender] = { name: rawSender, status: 'ACTIVE NOW', streak: 1, messages: [] };
                            }
                            currentThread = nextDB.snapThreads[rawSender];
                        }
                        if (!currentThread) return;
                        const sender = (!rawSender || /{{|}}/.test(rawSender)) ? currentThread.name : rawSender;
                        const rawMType = (parts[2] || 'TEXT').toUpperCase();
                        const mType = ['VOICE NOTE', 'VOICENOTE', 'VOICE_NOTE', 'AUDIO'].includes(rawMType) ? 'VOICE' : rawMType;
                        const content = parts.length > 4 ? parts.slice(3, -1).join('|') : (parts[3] || '');
                        const time = parts.length > 4 ? parts[parts.length - 1] : (parts[4] || 'JUST NOW');
                        if (!content) return;
                        const isMine = isUserSelfName(sender);
                        const isDupMine = isMine && currentThread.messages.some(m => m.isMine && m.content === content && m.type === mType);
                        if (!isDupMine) {
                            const msgId = `${currentThread.name}_${msgCounter++}_${content.substring(0, 8)}`;
                            currentThread.messages.push({ id: msgId, sender, type: mType, content, time, isMine, isLatest: isLatestFloor });
                        }
                    } else if (head === 'mymsg') {
                        let contactName = parts[1];
                        if (isInvalidContactName(contactName)) {
                            const fallback = currentThread ? currentThread.name : (uiState.snapActiveThread || Object.keys(nextDB.snapThreads)[0] || '');
                            if (!isInvalidContactName(fallback)) contactName = fallback;
                            else return;
                        }
                        const sender = parts[2] || ((localConfig.igUserProfile && localConfig.igUserProfile.name) || 'Me');
                        const mType = (parts[3] || 'TEXT').toUpperCase();
                        const content = parts.length > 5 ? parts.slice(4, -1).join('|') : (parts[4] || '');
                        const time = parts.length > 5 ? parts[parts.length - 1] : (parts[5] || 'JUST NOW');
                        if (!content) return;
                        if (!nextDB.snapThreads[contactName]) {
                            nextDB.snapThreads[contactName] = {
                                name: contactName,
                                status: 'ACTIVE NOW',
                                streak: 1,
                                messages: []
                            };
                        }
                        const targetThread = nextDB.snapThreads[contactName];
                        currentThread = targetThread;
                        const isDup = targetThread.messages.some(m => m.isMine && m.content === content && m.type === mType);
                        if (!isDup) {
                            const msgId = `${contactName}_${msgCounter++}_${content.substring(0, 8)}`;
                            targetThread.messages.push({ id: msgId, sender, type: mType, content, time, isMine: true, isLatest: isLatestFloor });
                        }
                    }
                });
            }

            // 3) 解析当前楼层的 <tinder_data>
            const tinderRegex = /<tinder_data>([\s\S]*?)<\/tinder_data>/gi;
            let tinderMatch;
            while ((tinderMatch = tinderRegex.exec(floorText)) !== null) {
                const blocks = extractPipeBlocks(tinderMatch[1]);
                blocks.forEach(b => {
                    const parts = b.split('|').map(s => s.trim());
                    const head = (parts[0] || '').toLowerCase();
                    if (head === 'time') {
                        if (parts[1]) nextDB.storyDate = parts[1];
                        if (parts[2]) nextDB.storyTime = parts[2];
                    } else if (head === 'card') {
                        const name = parts[1] || '神秘嘉宾';
                        const photosRaw = parts[6] || '在霓虹街头回眸的抓拍，眼神带笑 / 周末在咖啡馆看书的侧影';
                        const tagsRaw = parts[7] || '微醺,音乐节,深夜电影';
                        const existingIdx = nextDB.tinderCards.findIndex(c => c.name === name);
                        const cardObj = {
                            name,
                            age: parts[2] || '21',
                            distance: parts[3] || '2 km away',
                            job: parts[4] || '自由摄影师',
                            bio: parts[5] || '正在寻找能一起逃离无聊夜晚的共犯。',
                            photos: photosRaw.split('/').map(p => p.trim()).filter(Boolean),
                            tags: tagsRaw.split(',').map(t => t.trim()).filter(Boolean),
                            isLatest: isLatestFloor
                        };
                        if (existingIdx >= 0) nextDB.tinderCards[existingIdx] = cardObj;
                        else nextDB.tinderCards.push(cardObj);
                    } else if (head === 'matchchat') {
                        let name = cleanField(parts[1]);
                        if (isInvalidContactName(name)) {
                            const fallback = currentMatchChat ? currentMatchChat.name : (uiState.tinderActiveChat || '');
                            if (!isInvalidContactName(fallback)) name = fallback;
                            else return;
                        }
                        if (!nextDB.tinderMatches[name]) {
                            nextDB.tinderMatches[name] = {
                                name,
                                matchedTime: parts[2] || 'TODAY',
                                messages: []
                            };
                        }
                        currentMatchChat = nextDB.tinderMatches[name];
                    } else if (head === 'matchmsg') {
                        const rawSender = cleanField(parts[1]);
                        if (!currentMatchChat && !isInvalidContactName(rawSender)) {
                            if (!nextDB.tinderMatches[rawSender]) {
                                nextDB.tinderMatches[rawSender] = { name: rawSender, matchedTime: 'TODAY', messages: [] };
                            }
                            currentMatchChat = nextDB.tinderMatches[rawSender];
                        }
                        if (!currentMatchChat) return;
                        const sender = (!rawSender || /\{\{|\}\}/.test(rawSender)) ? currentMatchChat.name : rawSender;
                        const textVal = parts.length > 3 ? parts.slice(2, -1).join('|') : (parts[2] || '');
                        const timeVal = parts.length > 3 ? parts[parts.length - 1] : 'JUST NOW';
                        if (!textVal) return;
                        const isMine = isUserSelfName(sender);
                        const isDupMine = isMine && currentMatchChat.messages.some(m => m.isMine && m.text === textVal);
                        if (!isDupMine) {
                            currentMatchChat.messages.push({
                                sender,
                                text: textVal,
                                time: timeVal,
                                isMine,
                                isLatest: isLatestFloor
                            });
                        }
                    } else if (head === 'mymatchmsg') {
                        let partnerName = cleanField(parts[1]);
                        if (isInvalidContactName(partnerName)) {
                            const fallback = currentMatchChat ? currentMatchChat.name : (uiState.tinderActiveChat || Object.keys(nextDB.tinderMatches)[0] || '');
                            if (!isInvalidContactName(fallback)) partnerName = fallback;
                            else return;
                        }
                        const sender = parts[2] || ((localConfig.igUserProfile && localConfig.igUserProfile.name) || 'Me');
                        const textVal = parts.length > 4 ? parts.slice(3, -1).join('|') : (parts[3] || '');
                        const timeVal = parts.length > 4 ? parts[parts.length - 1] : (parts[4] || 'JUST NOW');
                        if (!textVal) return;
                        if (!nextDB.tinderMatches[partnerName]) {
                            nextDB.tinderMatches[partnerName] = {
                                name: partnerName,
                                matchedTime: 'JUST NOW',
                                messages: []
                            };
                        }
                        currentMatchChat = nextDB.tinderMatches[partnerName];
                        const isDup = currentMatchChat.messages.some(m => m.isMine && m.text === textVal);
                        if (!isDup) {
                            currentMatchChat.messages.push({
                                sender,
                                text: textVal,
                                time: timeVal,
                                isMine: true,
                                isLatest: isLatestFloor
                            });
                        }
                    }
                });
            }

            // 4) 解析当前楼层的 <phone_data>
            const phoneRegex = /<phone_data>([\s\S]*?)<\/phone_data>/gi;
            let phoneMatch;
            while ((phoneMatch = phoneRegex.exec(floorText)) !== null) {
                const blocks = extractPipeBlocks(phoneMatch[1]);
                blocks.forEach(b => {
                    const parts = b.split('|').map(s => cleanField(s));
                    const head = (parts[0] || '').toLowerCase();
                    if (head === 'time') {
                        if (parts[1]) nextDB.storyDate = parts[1];
                        if (parts[2]) nextDB.storyTime = parts[2];
                    } else if (head === 'contact' || head === 'mycontact') {
                        const name = parts[1];
                        if (isInvalidContactName(name)) return;
                        nextDB.phoneContacts[name] = {
                            name,
                            number: parts[2] || '555-0199',
                            label: parts[3] || '联系人'
                        };
                    } else if (head === 'calllog' || head === 'mycalllog') {
                        let name = parts[1];
                        if (isInvalidContactName(name)) {
                            const fallback = currentCallSession ? currentCallSession.name : (uiState.phoneActiveTarget || '');
                            if (!isInvalidContactName(fallback)) name = fallback;
                            else return;
                        }
                        const cType = (parts[2] || 'INCOMING').toUpperCase();
                        const timeVal = parts[3] || 'JUST NOW';
                        const detailVal = parts.slice(4).join('|') || (cType === 'MISSED' ? '未接来电' : '01:20');
                        const logKey = `${name}__${cType}__${timeVal}__${detailVal}`;
                        // 若这是一条已完成通话记录，移除同一联系人此前残留的“正在通话”临时条目
                        if (/已完成通话/.test(detailVal) || (!/正在通话|呼叫中|通话中/.test(detailVal) && cType !== 'VOICEMAIL' && cType !== 'MISSED')) {
                            const pendingIdx = nextDB.phoneLogs.findIndex(l => l.name === name && /正在通话|呼叫中|通话中/.test(l.detail || ''));
                            if (pendingIdx >= 0) nextDB.phoneLogs.splice(pendingIdx, 1);
                        }
                        // 防止同一条通话记录重复入库
                        const existsSameKey = nextDB.phoneLogs.some(l => l.key === logKey);
                        if (!existsSameKey) {
                            nextDB.phoneLogs.unshift({
                                id: 'call_log_' + (logIdx++),
                                key: logKey,
                                name,
                                type: cType,
                                time: timeVal,
                                detail: detailVal,
                                isLatest: isLatestFloor
                            });
                        }
                        if (!nextDB.phoneContacts[name]) {
                            nextDB.phoneContacts[name] = { name, number: '555-01' + String(10 + (name.charCodeAt(0) % 89)), label: '通讯录好友' };
                        }
                    } else if (head === 'activecall') {
                        let name = parts[1];
                        if (isInvalidContactName(name)) {
                            const fallback = currentCallSession ? currentCallSession.name : (uiState.phoneActiveTarget || '');
                            if (!isInvalidContactName(fallback)) name = fallback;
                            else return;
                        }
                        const statusVal = (parts[2] || 'CONNECTED').toUpperCase();
                        const durVal = parts[3] || '00:15';
                        if (!nextDB.phoneCallByContact[name] || (nextDB.phoneCallByContact[name].status === 'ENDED' && statusVal !== 'ENDED')) {    
                            nextDB.phoneCallByContact[name] = { name, status: statusVal, duration: durVal, lines: [] };
                        } else {   
                            nextDB.phoneCallByContact[name].status = statusVal; 
                            nextDB.phoneCallByContact[name].duration = durVal;   
                        }
                        // 如果同一联系人有“正在通话”的记录：通话中实时同步计时，若状态为 ENDED 则转为“已完成通话 · 时长”
                        const ongoingLog = nextDB.phoneLogs.find(l => l.name === name && /正在通话|呼叫中|通话中/.test(l.detail || ''));
                        if (ongoingLog && statusVal === 'ENDED') {
                            ongoingLog.detail = `已完成通话 · ${durVal}`;
                            ongoingLog.key = `${ongoingLog.name}__${ongoingLog.type}__${ongoingLog.time}__${ongoingLog.detail}`;
                        } else if (ongoingLog && (statusVal === 'DECLINED' || statusVal === 'BUSY')) {
                            ongoingLog.detail = statusVal === 'DECLINED' ? '对方已拒接' : '对方忙线中';
                            ongoingLog.key = `${ongoingLog.name}__${ongoingLog.type}__${ongoingLog.time}__${ongoingLog.detail}`;
                        }
                        currentCallSession = nextDB.phoneCallByContact[name];
                        nextDB.phoneActiveCall = currentCallSession;
                        if (!nextDB.phoneContacts[name]) {
                            nextDB.phoneContacts[name] = { name, number: '555-01' + String(10 + (name.charCodeAt(0) % 89)), label: '通讯录好友' };
                        }
                    } else if (head === 'callline') {
                        const rawSender = parts[1];
                        if (!currentCallSession && !isInvalidContactName(rawSender)) {
                            if (!nextDB.phoneCallByContact[rawSender]) {
                                nextDB.phoneCallByContact[rawSender] = { name: rawSender, status: 'CONNECTED', duration: '00:15', lines: [] };
                            }
                            currentCallSession = nextDB.phoneCallByContact[rawSender];
                            nextDB.phoneActiveCall = currentCallSession;
                        }
                        if (!currentCallSession) return;
                        const sender = (!rawSender || /\{\{|\}\}/.test(rawSender)) ? currentCallSession.name : rawSender;
                        const tone = parts.length > 3 ? parts[2] : '';
                        const textVal = parts.length > 3 ? parts.slice(3).join('|') : (parts[2] || '');
                        const isMine = isUserSelfName(sender);
                        const isDup = isMine && currentCallSession.lines.some(l => l.isMine && l.text === textVal);
                        if (!isDup && textVal) {
                            currentCallSession.lines.push({ sender, tone, text: textVal, isMine, isLatest: isLatestFloor });
                        }
                    } else if (head === 'mycallline') {
                        let targetName = parts[1];
                        if (isInvalidContactName(targetName)) {
                            const fallback = currentCallSession ? currentCallSession.name : (uiState.phoneActiveTarget || Object.keys(nextDB.phoneContacts)[0] || '');
                            if (!isInvalidContactName(fallback)) targetName = fallback;
                            else return;
                        }
                        const sender = parts[2] || ((localConfig.igUserProfile && localConfig.igUserProfile.name) || 'Me');
                        const textVal = parts[3] || '';
                        if (!nextDB.phoneCallByContact[targetName]) {
                            nextDB.phoneCallByContact[targetName] = { name: targetName, status: 'CONNECTED', duration: '00:10', lines: [] };
                        }
                        currentCallSession = nextDB.phoneCallByContact[targetName];
                        nextDB.phoneActiveCall = currentCallSession;
                        if (textVal) {
                            const isDup = currentCallSession.lines.some(l => l.isMine && l.text === textVal);
                            if (!isDup) {
                                currentCallSession.lines.push({ sender, tone: '我方发言', text: textVal, isMine: true, isLatest: isLatestFloor });
                            }
                        }
                    }
                });
            }

            // 5) 解析当前楼层的 <tg_data>
            const tgRegex = /<tg_data>([\s\S]*?)<\/tg_data>/gi;
            let tgMatch;
            while ((tgMatch = tgRegex.exec(floorText)) !== null) {
                const blocks = extractPipeBlocks(tgMatch[1]);
                blocks.forEach(b => {
                    const parts = b.split('|').map(s => cleanField(s));
                    const head = (parts[0] || '').toLowerCase();
                    if (head === 'time') {
                        if (parts[1]) nextDB.storyDate = parts[1];
                        if (parts[2]) nextDB.storyTime = parts[2];
                    } else if (head === 'group' || head === 'mygroup') {
                        let gid = parts[1] || '';
                        const gName = parts[2] || '未命名群聊';
                        if (!gid || /{{|}}/.test(gid)) {
                            const matchedByName = Object.values(nextDB.tgGroups).find(g => g.name === gName);
                            gid = matchedByName ? matchedByName.id : ('tg_grp_' + (Object.keys(nextDB.tgGroups).length + 1));
                        }
                        const rawMembers = (parts[3] || '').split(/[,，、]/).map(m => cleanField(m)).filter(m => m && !/{{|}}/.test(m));
                        const gAnnounce = parts.slice(4).join('|') || '';
                        if (!nextDB.tgGroups[gid]) {
                            nextDB.tgGroups[gid] = {
                                id: gid,
                                name: gName,
                                members: Array.from(new Set(rawMembers)),
                                announcement: gAnnounce,
                                messages: []
                            };
                        } else {
                            if (gName && !/{{|}}/.test(gName)) nextDB.tgGroups[gid].name = gName;
                            if (rawMembers.length > 0) {
                                nextDB.tgGroups[gid].members = Array.from(new Set([...nextDB.tgGroups[gid].members, ...rawMembers]));
                            }
                            if (head === 'mygroup' && parts.length >= 5) {
                                nextDB.tgGroups[gid].announcement = gAnnounce;
                            } else if (gAnnounce) {
                                nextDB.tgGroups[gid].announcement = gAnnounce;
                            }
                        }
                        currentTgGroup = nextDB.tgGroups[gid];
                    } else if (head === 'gmsg') {
                        if (!currentTgGroup) {
                            const fallbackId = uiState.tgActiveGroupId || Object.keys(nextDB.tgGroups)[0];
                            if (fallbackId && nextDB.tgGroups[fallbackId]) currentTgGroup = nextDB.tgGroups[fallbackId];
                            else {
                                nextDB.tgGroups.tg_default = { id: 'tg_default', name: 'Telegram 群聊', members: [], announcement: '', messages: [] };
                                currentTgGroup = nextDB.tgGroups.tg_default;
                            }
                        }
                        const rawSender = parts[1] || '群成员';
                        const rawMType = (parts[2] || 'TEXT').toUpperCase();
                        const mType = ['VOICE NOTE', 'VOICENOTE', 'VOICE_NOTE', 'AUDIO'].includes(rawMType) ? 'VOICE' : rawMType;
                        const content = parts.length > 4 ? parts.slice(3, -1).join('|') : (parts[3] || '');
                        const time = parts.length > 4 ? parts[parts.length - 1] : (parts[4] || 'JUST NOW');
                        if (!content) return;
                        const isSys = mType === 'SYSTEM' || rawSender.toUpperCase() === 'SYSTEM';
                        const isMine = !isSys && isUserSelfName(rawSender);
                        if (!isSys && !isInvalidContactName(rawSender, false) && !currentTgGroup.members.includes(rawSender)) {
                            currentTgGroup.members.push(rawSender);
                        }
                        const isDupMine = isMine && currentTgGroup.messages.some(m => m.isMine && m.content === content && m.type === mType);
                        if (!isDupMine) {
                            const msgId = `${currentTgGroup.id}_m${tgMsgCounter++}_${content.substring(0, 8)}`;
                            currentTgGroup.messages.push({
                                id: msgId,
                                sender: rawSender,
                                type: isSys ? 'SYSTEM' : mType,
                                content,
                                time,
                                isMine,
                                isLatest: isLatestFloor
                            });
                        }
                    } else if (head === 'mygmsg') {
                        let gid = parts[1] || '';
                        if (!gid || !nextDB.tgGroups[gid]) {
                            const fallbackId = (gid && nextDB.tgGroups[gid]) ? gid : (currentTgGroup ? currentTgGroup.id : (uiState.tgActiveGroupId || Object.keys(nextDB.tgGroups)[0] || 'tg_default'));
                            if (!nextDB.tgGroups[fallbackId]) {
                                nextDB.tgGroups[fallbackId] = { id: fallbackId, name: 'Telegram 群聊', members: [], announcement: '', messages: [] };
                            }
                            gid = fallbackId;
                        }
                        const targetGroup = nextDB.tgGroups[gid];
                        currentTgGroup = targetGroup;
                        const sender = parts[2] || ((localConfig.igUserProfile && localConfig.igUserProfile.name) || 'Me');
                        const mType = (parts[3] || 'TEXT').toUpperCase();
                        const content = parts.length > 5 ? parts.slice(4, -1).join('|') : (parts[4] || '');
                        const time = parts.length > 5 ? parts[parts.length - 1] : (parts[5] || 'JUST NOW');
                        if (!content) return;
                        const isDup = targetGroup.messages.some(m => m.isMine && m.content === content && m.type === mType);
                        if (!isDup) {
                            const msgId = `${gid}_m${tgMsgCounter++}_${content.substring(0, 8)}`;
                            targetGroup.messages.push({
                                id: msgId,
                                sender,
                                type: mType,
                                content,
                                time,
                                isMine: true,
                                isLatest: isLatestFloor
                            });
                        }
                    }
                });
            }
        });

        // 清理可能残留在本地配置或聚合库中的无效联系人名（如旧缓存里的“未知好友”“未知联系人”“未知来电”）
        Object.keys(nextDB.snapThreads).forEach(n => {
            if (isInvalidContactName(n)) delete nextDB.snapThreads[n];
        });

        // 将已建立会话的 Snapchat 好友申请附言同步到对应聊天界面开头
        nextDB.snapFriendReqs.forEach(req => {
            if (!req || !req.name || !req.note) return;
            const targetTh = nextDB.snapThreads[req.name];
            if (!targetTh) return;
            const cleanNote = String(req.note).trim();
            if (!cleanNote) return;
            const reqMsgId = `${req.name}_friendreq_note`;
            const alreadyIn = targetTh.messages.some(
                m => m.id === reqMsgId || (!m.isMine && String(m.content || '').replace(/^【好友申请附言】\s*/, '').trim() === cleanNote)
            );
            if (!alreadyIn) {
                targetTh.messages.unshift({
                    id: reqMsgId,
                    sender: req.name,
                    type: 'TEXT',
                    content: cleanNote,
                    time: req.time || 'JUST NOW',
                    isMine: false,
                    isFriendReqNote: true,
                    isLatest: Boolean(req.isLatest)
                });
            }
        });
        Object.keys(nextDB.tinderMatches).forEach(n => {
            if (isInvalidContactName(n)) delete nextDB.tinderMatches[n];
        });

        // 汇总本地手动保存的联系人与其它社交软件中的熟人到电话通讯录（过滤已删除的通讯录联系人与无效名称）
        const deletedPhoneContactSet = new Set(localConfig.phoneDeletedContacts || []);
        Object.keys(nextDB.phoneContacts).forEach(n => {
            if (deletedPhoneContactSet.has(n) || isInvalidContactName(n)) delete nextDB.phoneContacts[n];
        });
        if (Array.isArray(localConfig.phoneContacts)) {
            localConfig.phoneContacts = localConfig.phoneContacts.filter(c => c && !isInvalidContactName(c.name));
        }
        (localConfig.phoneContacts || []).forEach(c => {
            if (c && c.name && !isInvalidContactName(c.name) && !deletedPhoneContactSet.has(c.name)) nextDB.phoneContacts[c.name] = c;
        });
        Object.keys(nextDB.snapThreads).forEach(n => {
            if (!deletedPhoneContactSet.has(n) && !nextDB.phoneContacts[n] && !localConfig.snapDeletedFriends.includes(n) && !localConfig.snapBlockedFriends.includes(n)) {
                nextDB.phoneContacts[n] = { name: n, number: '555-01' + String(10 + (n.charCodeAt(0) % 89)), label: 'Snapchat 好友' };
            }
        });
        Object.keys(nextDB.tinderMatches).forEach(n => {
            if (!deletedPhoneContactSet.has(n) && !nextDB.phoneContacts[n]) {
                nextDB.phoneContacts[n] = { name: n, number: '555-02' + String(10 + (n.charCodeAt(0) % 89)), label: 'Tinder 配对' };
            }
        });

        // 独立双源时间同步：按新鲜度融合 MVU 变量、<time_data> 与剧情状态栏兜底；均无有效时间时置空回退默认时间
        nextDB.storyDate = syncedTimeResult.storyDate || '';
        nextDB.storyTime = syncedTimeResult.storyTime || '';

        runtimeDB = nextDB;
        latestSanitizedFloorTexts = combinedRawTexts.slice();
        if (typeof notifyExternalAppsChatSync === 'function') {
            notifyExternalAppsChatSync(latestSanitizedFloorTexts);
        }
        return detectedLatestApp;
    };

    // 12. 视图渲染引擎
    // 真实系统时间（聊天中没有剧情时间时兜底显示）
    const getRealNow = () => {
        const d = new Date();
        const weekNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
        const pad = (n) => String(n).padStart(2, '0');
        return {
            time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
            date: `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${weekNames[d.getDay()]}`
        };
    };
    const DEFAULT_STORY_DATE = '2024年9月2日 周一';
    const DEFAULT_STORY_TIME = '21:30';
    const isInvalidStoryTimeText = (text) => {
        if (!text) return true;
        const t = String(text).trim();
        if (!t) return true;
        if (/\{\{|\}\}/.test(t)) return true;
        if (t.includes('剧情年份') || t.includes('剧情时间') || t.includes('剧情日期')) return true;
        return false;
    };
    const getDisplayTime = () => isInvalidStoryTimeText(runtimeDB.storyTime) ? DEFAULT_STORY_TIME : String(runtimeDB.storyTime).trim();
    const getDisplayDate = () => isInvalidStoryTimeText(runtimeDB.storyDate) ? DEFAULT_STORY_DATE : String(runtimeDB.storyDate).trim();
    const updateClockAndWallpaper = () => {
        const timeStr = getDisplayTime();
        const clockEl = shadow.getElementById('status-clock');
        if (clockEl) clockEl.textContent = timeStr;

        const wpEl = shadow.getElementById('wallpaper-layer');
        if (wpEl) {
            wpEl.className = 'wallpaper-layer';
            if (localConfig.wallpaper === 'custom' && localConfig.customWallpaperUrl) {  
                wpEl.style.backgroundImage = `url('${localConfig.customWallpaperUrl.replace(/'/g, "\\'")}')`; 
            } else { 
                const defaultUrl = localConfig.theme === 'dark' ? DEFAULT_NIGHT_WALLPAPER : DEFAULT_DAY_WALLPAPER;    
                wpEl.style.backgroundImage = `url('${defaultUrl}')`;
            }
        }

        shellEl.classList.toggle('theme-dark', localConfig.theme === 'dark');
        orbEl.classList.toggle('theme-dark', localConfig.theme === 'dark');
        applyOrbStyle(false);
        try {
            hostDoc.documentElement.setAttribute('data-st-ios-phone-theme', localConfig.theme === 'dark' ? 'dark' : 'light');
        } catch (e) {}
        const screenEl = shadow.getElementById('phone-screen');  
        if (screenEl) {
            const inSnapChat = uiState.currentApp === 'snap' && Boolean(uiState.snapActiveThread && runtimeDB.snapThreads[uiState.snapActiveThread]);
            const inTgChat = uiState.currentApp === 'tg' && Boolean(uiState.tgActiveGroupId && runtimeDB.tgGroups[uiState.tgActiveGroupId]);
            screenEl.classList.toggle('on-home', uiState.currentApp === 'home');  
            screenEl.classList.toggle('in-anon', uiState.currentApp === 'ig' && uiState.igMode === 'anon');
            screenEl.classList.toggle('in-call', uiState.currentApp === 'phone' && Boolean(uiState.phoneActiveTarget));
            screenEl.classList.toggle('in-tg', uiState.currentApp === 'tg');
            screenEl.classList.toggle('in-tg', uiState.currentApp === 'tg');
            screenEl.classList.toggle('in-spotify', uiState.currentApp === 'spotify');
            screenEl.classList.toggle('in-maps', uiState.currentApp === 'maps');
            screenEl.classList.toggle('in-campus', uiState.currentApp === 'campus');
            screenEl.classList.toggle('in-notes', uiState.currentApp === 'notes');
            screenEl.classList.toggle('in-campus-card', uiState.currentApp === 'campus-card');
            screenEl.classList.toggle('in-snap-chat', inSnapChat);
            screenEl.classList.toggle('in-tg-chat', inTgChat);
        }
        updateChatBackgroundLayer();
    };

    // 聊天背景图解析与壁纸顶部明暗自动检测（仅 Snapchat 与 Telegram 聊天内页生效，单独背景优先于统一背景）
    const chatBgAutoToneCache = {};
    const chatBgTonePending = new Set();

    const getEffectiveChatBgInfo = (app, targetId) => {
        if (app === 'snap') {
            const perUrl = (localConfig.snapChatBgMap && targetId) ? String(localConfig.snapChatBgMap[targetId] || '').trim() : '';
            const globalUrl = String(localConfig.snapChatBgGlobal || '').trim();
            if (perUrl) return { url: perUrl, source: 'single' };
            if (globalUrl) return { url: globalUrl, source: 'global' };
            return { url: '', source: 'default' };
        }
        if (app === 'tg') {
            const perUrl = (localConfig.tgChatBgMap && targetId) ? String(localConfig.tgChatBgMap[targetId] || '').trim() : '';
            const globalUrl = String(localConfig.tgChatBgGlobal || '').trim();
            if (perUrl) return { url: perUrl, source: 'single' };
            if (globalUrl) return { url: globalUrl, source: 'global' };
            return { url: '', source: 'default' };
        }
        return { url: '', source: 'default' };
    };

    const getActiveChatBgInfo = () => {
        if (uiState.currentApp === 'snap' && uiState.snapActiveThread && runtimeDB.snapThreads[uiState.snapActiveThread]) {
            return getEffectiveChatBgInfo('snap', uiState.snapActiveThread);
        }
        if (uiState.currentApp === 'tg' && uiState.tgActiveGroupId && runtimeDB.tgGroups[uiState.tgActiveGroupId]) {
            return getEffectiveChatBgInfo('tg', uiState.tgActiveGroupId);
        }
        return { url: '', source: 'default' };
    };

    const detectWallpaperTopTone = (url) => {
        if (!url || chatBgAutoToneCache[url] || chatBgTonePending.has(url)) return;
        chatBgTonePending.add(url);
        try {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            const done = (tone) => {
                chatBgTonePending.delete(url);
                if (tone) {
                    chatBgAutoToneCache[url] = tone;
                    updateChatBackgroundLayer();
                }
            };
            const timer = setTimeout(() => done(null), 6000);
            img.onload = () => {
                clearTimeout(timer);
                try {
                    const canvas = hostDoc.createElement('canvas');
                    const w = 32;
                    const h = 32;
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d', { willReadFrequently: true });
                    if (!ctx) return done(null);
                    // 按 cover 裁剪方式映射到顶部区域，采样顶部 30% 感知亮度决定顶栏文字黑白
                    const iw = img.naturalWidth || w;
                    const ih = img.naturalHeight || h;
                    const scale = Math.max(w / iw, h / ih);
                    const dw = iw * scale;
                    const dh = ih * scale;
                    const dx = (w - dw) / 2;
                    const dy = (h - dh) / 2;
                    ctx.drawImage(img, dx, dy, dw, dh);
                    const sampleRows = 10;
                    const data = ctx.getImageData(0, 0, w, sampleRows).data;
                    let lumSum = 0;
                    let count = 0;
                    for (let i = 0; i < data.length; i += 4) {
                        const a = data[i + 3] / 255;
                        if (a <= 0.05) continue;
                        lumSum += (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
                        count++;
                    }
                    const avgLum = count > 0 ? (lumSum / count) : 120;
                    done(avgLum >= 145 ? 'light' : 'dark');
                } catch (err) {
                    done(null);
                }
            };
            img.onerror = () => {
                clearTimeout(timer);
                done(null);
            };
            img.src = url;
        } catch (e) {
            chatBgTonePending.delete(url);
        }
    };

    const resolveChatBgHeaderTone = (url) => {
        if (!url) return null;
        const override = localConfig.chatBgToneOverrides && localConfig.chatBgToneOverrides[url];
        if (override === 'light' || override === 'dark') return override;
        if (chatBgAutoToneCache[url]) return chatBgAutoToneCache[url];
        detectWallpaperTopTone(url);
        return localConfig.theme === 'dark' ? 'dark' : 'light';
    };

    const updateChatBackgroundLayer = () => {
        const screenEl = shadow.getElementById('phone-screen');
        const bgLayer = shadow.getElementById('chat-bg-layer');
        if (!screenEl || !bgLayer) return;
        const { url } = getActiveChatBgInfo();
        if (!url) {
            bgLayer.classList.remove('active');
            bgLayer.style.backgroundImage = '';
            screenEl.classList.remove('has-chat-bg', 'chat-bg-on-dark', 'chat-bg-on-light');
            return;
        }
        const safeUrl = url.replace(/'/g, "\\'");
        bgLayer.style.backgroundImage = `url('${safeUrl}')`;
        bgLayer.classList.add('active');
        const tone = resolveChatBgHeaderTone(url);
        screenEl.classList.add('has-chat-bg');
        screenEl.classList.toggle('chat-bg-on-dark', tone === 'dark');
        screenEl.classList.toggle('chat-bg-on-light', tone === 'light');
    };

    // ===== 生图模型引擎 + IndexedDB 图片缓存系统 =====
    const IMG_IDB_NAME = 'st_ios18_phone_img_cache_v1';
    const IMG_IDB_STORE = 'images';
    const imgCacheMemory = new Map(); // key -> { dataUrl, size, updatedAt }
    const imgGenPendingSet = new Set(); // 正在生成的图片 key
    const imgAutoTriedKeys = new Set(); // 已触发过自动生图的 key（防循环重试）
    let imgAutoQueue = [];
    let imgAutoRunning = false;
    let imgIdbPromise = null;

    const getImgCfg = () => {
        const base = defaultLocalConfig.imageGenConfig;
        const cur = (localConfig && localConfig.imageGenConfig) || {};
        return Object.assign({}, base, cur, {
            autoApps: Object.assign({}, base.autoApps, cur.autoApps || {}),
            characterAppearances: Object.assign({}, cur.characterAppearances || {})
        });
    };

    const isImgGenReady = () => {
        const cfg = getImgCfg();
        if (!cfg.enabled || !String(cfg.apiUrl || '').trim()) return false;
        if (cfg.protocol === 'sd_webui') return true;
        return Boolean(String(cfg.model || '').trim());
    };

    const hashImgString = (str) => {
        const s = String(str || '');
        let h = 2166136261;
        for (let i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return (h >>> 0).toString(36);
    };

    const buildImgCacheKey = (appType, slotId, sceneText) => {
        return `${currentChatKey}::${appType}::${slotId}::${hashImgString(sceneText)}`;
    };

    const openImageCacheDB = () => {
        if (imgIdbPromise) return imgIdbPromise;
        if (typeof indexedDB === 'undefined') return Promise.resolve(null);
        imgIdbPromise = new Promise((resolve) => {
            try {
                const req = indexedDB.open(IMG_IDB_NAME, 1);
                req.onupgradeneeded = (evt) => {
                    const db = evt.target.result;
                    if (!db.objectStoreNames.contains(IMG_IDB_STORE)) {
                        const store = db.createObjectStore(IMG_IDB_STORE, { keyPath: 'key' });
                        store.createIndex('chatKey', 'chatKey', { unique: false });
                    }
                };
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => resolve(null);
            } catch (e) {
                resolve(null);
            }
        });
        return imgIdbPromise;
    };

    const loadChatImageCache = async () => {
        imgCacheMemory.clear();
        imgAutoTriedKeys.clear();
        const db = await openImageCacheDB();
        if (!db) return;
        await new Promise((resolve) => {
            try {
                const tx = db.transaction(IMG_IDB_STORE, 'readonly');
                const store = tx.objectStore(IMG_IDB_STORE);
                const idx = store.index('chatKey');
                const req = idx.getAll(currentChatKey);
                req.onsuccess = () => {
                    const list = Array.isArray(req.result) ? req.result : [];
                    list.forEach(item => {
                        if (item && item.key && item.dataUrl) {
                            imgCacheMemory.set(item.key, {
                                dataUrl: item.dataUrl,
                                size: item.size || item.dataUrl.length,
                                updatedAt: item.updatedAt || Date.now()
                            });
                        }
                    });
                    resolve();
                };
                req.onerror = () => resolve();
            } catch (e) {
                resolve();
            }
        });
        if (uiState.isPhoneOpen) renderCurrentApp();
    };

    const saveImageToCache = async (key, dataUrl) => {
        if (!key || !dataUrl) return;
        const record = {
            key,
            chatKey: currentChatKey,
            dataUrl,
            size: dataUrl.length,
            updatedAt: Date.now()
        };
        imgCacheMemory.set(key, { dataUrl: record.dataUrl, size: record.size, updatedAt: record.updatedAt });
        const db = await openImageCacheDB();
        if (!db) return;
        await new Promise((resolve) => {
            try {
                const tx = db.transaction(IMG_IDB_STORE, 'readwrite');
                tx.objectStore(IMG_IDB_STORE).put(record);
                tx.oncomplete = () => resolve();
                tx.onerror = () => resolve();
            } catch (e) {
                resolve();
            }
        });
    };

    const clearChatImageCache = async (currentOnly = true) => {
        if (currentOnly) {
            Array.from(imgCacheMemory.keys()).forEach(k => {
                if (k.startsWith(currentChatKey + '::')) imgCacheMemory.delete(k);
            });
        } else {
            imgCacheMemory.clear();
        }
        imgAutoTriedKeys.clear();
        const db = await openImageCacheDB();
        if (!db) return;
        await new Promise((resolve) => {
            try {
                const tx = db.transaction(IMG_IDB_STORE, 'readwrite');
                const store = tx.objectStore(IMG_IDB_STORE);
                if (!currentOnly) {
                    store.clear();
                } else {
                    const idx = store.index('chatKey');
                    const curReq = idx.openKeyCursor(currentChatKey);
                    curReq.onsuccess = (evt) => {
                        const cursor = evt.target.result;
                        if (cursor) {
                            store.delete(cursor.primaryKey);
                            cursor.continue();
                        }
                    };
                }
                tx.oncomplete = () => resolve();
                tx.onerror = () => resolve();
            } catch (e) {
                resolve();
            }
        });
    };

    const getChatImageCacheStats = () => {
        let count = 0;
        let bytes = 0;
        imgCacheMemory.forEach((v) => {
            count++;
            bytes += Number(v && v.size) || 0;
        });
        const kb = Math.round(bytes / 1024);
        const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
        return { count, sizeLabel };
    };

    // 将外链或大图压缩为适中分辨率 DataURL（防临时外链失效并节省缓存体积）
    const compressImageToDataUrl = (srcUrl, maxEdge = 1024, quality = 0.85) => {
        return new Promise((resolve) => {
            if (!srcUrl) return resolve('');
            try {
                const img = new Image();
                if (!srcUrl.startsWith('data:')) img.crossOrigin = 'anonymous';
                const timer = setTimeout(() => resolve(srcUrl), 8000);
                img.onload = () => {
                    clearTimeout(timer);
                    try {
                        const iw = img.naturalWidth || 512;
                        const ih = img.naturalHeight || 512;
                        const scale = Math.min(1, maxEdge / Math.max(iw, ih));
                        const w = Math.max(1, Math.round(iw * scale));
                        const h = Math.max(1, Math.round(ih * scale));
                        const canvas = hostDoc.createElement('canvas');
                        canvas.width = w;
                        canvas.height = h;
                        const ctx = canvas.getContext('2d');
                        if (!ctx) return resolve(srcUrl);
                        ctx.drawImage(img, 0, 0, w, h);
                        let out = '';
                        try { out = canvas.toDataURL('image/webp', quality); } catch (e) {}
                        if (!out || !out.startsWith('data:image/webp')) {
                            out = canvas.toDataURL('image/jpeg', quality);
                        }
                        resolve(out || srcUrl);
                    } catch (err) {
                        resolve(srcUrl);
                    }
                };
                img.onerror = () => {
                    clearTimeout(timer);
                    resolve(srcUrl);
                };
                img.src = srcUrl;
            } catch (e) {
                resolve(srcUrl);
            }
        });
    };

    const resolveImagesGenerationsUrl = (rawUrl) => {
        const u = String(rawUrl || '').trim().replace(/\/+$/, '');
        if (!u) return '';
        if (/\/images\/generations$/i.test(u)) return u;
        if (/\/chat\/completions$/i.test(u)) return u.replace(/\/chat\/completions$/i, '/images/generations');
        if (/\/v\d+(?:beta\d*)?(?:\/openai)?$/i.test(u)) return u + '/images/generations';
        return u + '/v1/images/generations';
    };

    const resolveSdWebuiUrl = (rawUrl) => {
        const u = String(rawUrl || '').trim().replace(/\/+$/, '');
        if (!u) return '';
        if (/\/sdapi\/v1\/txt2img$/i.test(u)) return u;
        if (/\/sdapi\/v1$/i.test(u)) return u + '/txt2img';
        return u + '/sdapi/v1/txt2img';
    };

    const resolveSdModelsUrl = (rawUrl) => {
        const u = String(rawUrl || '').trim().replace(/\/+$/, '');
        if (!u) return '';
        if (/\/sdapi\/v1\/txt2img$/i.test(u)) return u.replace(/\/txt2img$/i, '/sd-models');
        if (/\/sdapi\/v1\/sd-models$/i.test(u)) return u;
        if (/\/sdapi\/v1$/i.test(u)) return u + '/sd-models';
        return u + '/sdapi/v1/sd-models';
    };

    const resolveNovelAiUrl = (rawUrl) => {
        const u = String(rawUrl || '').trim().replace(/\/+$/, '');
        if (!u) return 'https://image.novelai.net/ai/generate-image';
        if (/\/ai\/generate-image$/i.test(u)) return u;
        if (/\/ai$/i.test(u)) return u + '/generate-image';
        return u + '/ai/generate-image';
    };

    const IMG_ASPECT_SPECS = {
        '1:1':  { label: '1:1 方形', openai: '1024x1024', sd: [1024, 1024], nai: [1024, 1024] },
        '3:4':  { label: '3:4 竖屏', openai: '1024x1536', sd: [832, 1216],  nai: [832, 1216]  },
        '9:16': { label: '9:16 竖屏', openai: '1024x1792', sd: [768, 1344],  nai: [768, 1344]  },
        '4:3':  { label: '4:3 横屏', openai: '1344x1024', sd: [1152, 896],  nai: [1152, 896]  },
        '16:9': { label: '16:9 宽屏', openai: '1792x1024', sd: [1216, 832],  nai: [1216, 832]  }
    };

    const getDefaultAspectForApp = (appType) => {
        if (appType === 'igStory' || appType === 'snap') return '9:16';
        if (appType === 'tinder') return '3:4';
        if (appType === 'tg') return '4:3';
        return '1:1';
    };

    const getImageSizeForApp = (appType, aspectOverride = '', protocol = 'openai_images') => {
        const aspectKey = (aspectOverride && IMG_ASPECT_SPECS[aspectOverride])
            ? aspectOverride
            : getDefaultAspectForApp(appType);
        const spec = IMG_ASPECT_SPECS[aspectKey] || IMG_ASPECT_SPECS['1:1'];
        const [w, h] = protocol === 'novelai' ? spec.nai : (protocol === 'sd_webui' ? spec.sd : spec.openai.split('x').map(Number));
        return {
            aspectKey,
            size: protocol === 'openai_images' ? spec.openai : `${w}x${h}`,
            width: w || 1024,
            height: h || 1024,
            ratio: spec.label
        };
    };

    const bytesToDataUrl = (bytes, mime = 'image/png') => {
        let binary = '';
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
            binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
        }
        return `data:${mime};base64,${btoa(binary)}`;
    };

    // 纯浏览器解析 NovelAI 返回的 ZIP 压缩流，提取其中的 PNG 图片字节
    const extractPngFromZipBytes = async (arrayBuffer) => {
        const bytes = new Uint8Array(arrayBuffer);
        // 若接口直接返回了原始 PNG
        if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) {
            return bytesToDataUrl(bytes, 'image/png');
        }
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        if (bytes.length > 30 && view.getUint32(0, true) === 0x04034b50) {
            const compression = view.getUint16(8, true);
            let compSize = view.getUint32(18, true);
            const nameLen = view.getUint16(26, true);
            const extraLen = view.getUint16(28, true);
            const dataStart = 30 + nameLen + extraLen;
            if (compSize === 0) {
                // 使用 data descriptor 时定位中央目录头 0x02014b50
                let endPos = bytes.length;
                for (let i = dataStart; i < bytes.length - 4; i++) {
                    if (view.getUint32(i, true) === 0x02014b50 || view.getUint32(i, true) === 0x08074b50) {
                        endPos = i;
                        break;
                    }
                }
                compSize = Math.max(0, endPos - dataStart);
            }
            const compressed = bytes.subarray(dataStart, dataStart + compSize);
            if (compression === 0) {
                return bytesToDataUrl(compressed, 'image/png');
            }
            if (compression === 8 && typeof DecompressionStream === 'function') {
                const ds = new DecompressionStream('deflate-raw');
                const writer = ds.writable.getWriter();
                writer.write(compressed);
                writer.close();
                const outBuf = await new Response(ds.readable).arrayBuffer();
                return bytesToDataUrl(new Uint8Array(outBuf), 'image/png');
            }
        }
        // 兜底：直接扫描未压缩的 PNG 文件头
        for (let i = 0; i < bytes.length - 8; i++) {
            if (bytes[i] === 0x89 && bytes[i + 1] === 0x50 && bytes[i + 2] === 0x4E && bytes[i + 3] === 0x47) {
                return bytesToDataUrl(bytes.subarray(i), 'image/png');
            }
        }
        throw new Error('无法解析 NovelAI 返回的图片压缩包，请升级浏览器或检查代理响应');
    };

    const fetchImgGenModelList = async (cfg) => {
        if (cfg.protocol === 'novelai') {
            return [
                'nai-diffusion-4-full',
                'nai-diffusion-4-curated-preview',
                'nai-diffusion-3',
                'nai-diffusion-furry-3'
            ];
        }
        if (cfg.protocol === 'sd_webui') {
            const url = resolveSdModelsUrl(cfg.apiUrl);
            if (!url) throw new Error('请先填写本地 SD WebUI 地址');
            const headers = { 'Content-Type': 'application/json' };
            if (cfg.apiKey) headers['Authorization'] = `Bearer ${cfg.apiKey}`;
            const resp = await fetch(url, { method: 'GET', headers });
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const arr = await resp.json();
            if (!Array.isArray(arr)) return [];
            return arr
                .map(m => (typeof m === 'string' ? m : (m && (m.title || m.model_name || m.name))))
                .filter(Boolean)
                .sort((a, b) => a.localeCompare(b));
        }
        return fetchSubModelList(cfg.apiUrl, cfg.apiKey);
    };

    // 根据发帖人与画面描述自动匹配角色外貌词典
    const matchCharacterAppearances = (author, sceneText, appMap) => {
        const matched = [];
        if (!appMap || typeof appMap !== 'object') return matched;
        const haystack = `${author || ''} ${sceneText || ''}`.toLowerCase();
        Object.entries(appMap).forEach(([rawName, rawDesc]) => {
            const name = String(rawName || '').trim();
            const desc = String(rawDesc || '').trim();
            if (!name || !desc) return;
            const lowerName = name.toLowerCase();
            const firstToken = lowerName.split(/\s+/)[0];
            if (haystack.includes(lowerName) || (firstToken && firstToken.length >= 3 && String(author || '').toLowerCase().includes(firstToken))) {
                matched.push(`${name}: ${desc}`);
            }
        });
        return matched;
    };

    // 拼装生图提示词（可选调用副模型将中文描述转译为英文绘图词；支持微调附加词）
    const composeImagePrompt = async (cfg, appType, author, sceneText, extraPrompt = '') => {
        const matchedChars = matchCharacterAppearances(author, sceneText, cfg.characterAppearances);
        const charLine = matchedChars.length > 0 ? `Character appearance: ${matchedChars.join('; ')}.` : '';
        const styleLine = String(cfg.stylePrompt || '').trim();
        const extraLine = String(extraPrompt || '').trim();
        const negLine = String(cfg.negativePrompt || '').trim();
        const separateNeg = cfg.protocol === 'sd_webui' || cfg.protocol === 'novelai';

        let scenePart = String(sceneText || '').trim();
        if (cfg.translateWithSubModel) {
            const subCfg = getSubCfg();
            if (String(subCfg.apiUrl || '').trim() && String(subCfg.model || '').trim()) {
                try {
                    const transMsgs = [
                        {
                            role: 'system',
                            content: 'You are a concise image prompt writer. Convert the Chinese scene description and character appearance into a single fluent English photography/image generation prompt (under 90 words). Output the English prompt only, with no explanation, no quotes, and no markdown.'
                        },
                        {
                            role: 'user',
                            content: `Scene: ${scenePart}\n${charLine ? charLine + '\n' : ''}${styleLine ? 'Style: ' + styleLine + '\n' : ''}${extraLine ? 'Extra details: ' + extraLine : ''}`
                        }
                    ];
                    const translated = await callSubModelChatApi(Object.assign({}, subCfg, { maxTokens: 220, temperature: 0.4 }), transMsgs, null);
                    const cleanTrans = String(translated || '').replace(/^["'`]+|["'`]+$/g, '').trim();
                    if (cleanTrans) {
                        return (!separateNeg && negLine) ? `${cleanTrans}. Avoid: ${negLine}` : cleanTrans;
                    }
                } catch (err) {
                    console.warn('[iOS Phone] 副模型转译绘图提示词失败，回退直接拼装:', err);
                }
            }
        }

        const parts = [];
        if (styleLine) parts.push(styleLine);
        if (charLine) parts.push(charLine);
        parts.push(scenePart);
        if (extraLine) parts.push(extraLine);
        if (!separateNeg && negLine) parts.push(`Avoid: ${negLine}`);
        return parts.join(', ');
    };

    // 从 OpenAI 对话生图返回体中提取图片（支持 base64、images 数组、Markdown 图片和直链）
    const extractImageFromChatResponse = (json) => {
        const choice = json && json.choices && json.choices[0];
        const msg = choice && choice.message;
        if (!msg) return '';

        const pickFromObj = (obj) => {
            if (!obj) return '';
            if (typeof obj === 'string') return obj;
            if (obj.b64_json) return `data:image/png;base64,${obj.b64_json}`;
            if (obj.url) return obj.url;
            if (obj.image_url && typeof obj.image_url === 'string') return obj.image_url;
            if (obj.image_url && obj.image_url.url) return obj.image_url.url;
            if (obj.inline_data && obj.inline_data.data) {
                return `data:${obj.inline_data.mime_type || 'image/png'};base64,${obj.inline_data.data}`;
            }
            return '';
        };

        if (Array.isArray(msg.images)) {
            for (const im of msg.images) {
                const got = pickFromObj(im);
                if (got) return got;
            }
        }
        if (Array.isArray(msg.content)) {
            for (const part of msg.content) {
                const got = pickFromObj(part);
                if (got) return got;
            }
        }
        const text = typeof msg.content === 'string'
            ? msg.content
            : (Array.isArray(msg.content) ? msg.content.map(p => (p && p.text) || '').join('\n') : '');
        if (!text) return '';

        const b64Match = text.match(/data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=\s]+/);
        if (b64Match) return b64Match[0].replace(/\s+/g, '');
        const mdImgMatch = text.match(/!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/i);
        if (mdImgMatch) return mdImgMatch[1];
        const rawUrlMatch = text.match(/https?:\/\/[^\s"'<>)]+\.(?:png|jpe?g|webp|gif)(?:\?[^\s"'<>)]*)?/i)
            || text.match(/https?:\/\/[^\s"'<>)]+/i);
        return rawUrlMatch ? rawUrlMatch[0] : '';
    };

    // 核心生图请求接口（兼容 OpenAI Images / OpenAI Chat / SD WebUI / NovelAI 四种协议）
    const callImageGenApi = async (cfg, prompt, appType, aspectOverride = '') => {
        const headers = { 'Content-Type': 'application/json' };
        if (cfg.apiKey) headers['Authorization'] = `Bearer ${cfg.apiKey}`;
        const { size, width, height, ratio } = getImageSizeForApp(appType, aspectOverride, cfg.protocol);
        const stepsVal = Math.max(1, Math.min(100, parseInt(cfg.steps, 10) || 28));
        const cfgVal = isNaN(parseFloat(cfg.cfgScale)) ? 6 : Math.max(1, Math.min(30, parseFloat(cfg.cfgScale)));
        const seedNum = parseInt(cfg.seed, 10);
        const negPrompt = String(cfg.negativePrompt || '').trim();

        if (cfg.protocol === 'sd_webui') {
            const url = resolveSdWebuiUrl(cfg.apiUrl);
            if (!url) throw new Error('请先填写本地 SD WebUI 地址（如 http://127.0.0.1:7860）');
            const payload = {
                prompt,
                negative_prompt: negPrompt,
                steps: stepsVal,
                cfg_scale: cfgVal,
                width,
                height,
                seed: isNaN(seedNum) ? -1 : seedNum,
                batch_size: 1,
                n_iter: 1
            };
            const samplerName = String(cfg.sampler || '').trim();
            if (samplerName) payload.sampler_name = samplerName;
            const sdModel = String(cfg.model || '').trim();
            if (sdModel) {
                payload.override_settings = { sd_model_checkpoint: sdModel };
                payload.override_settings_restore_afterwards = true;
            }
            const resp = await fetch(url, { method: 'POST', headers, body: JSON.stringify(payload) });
            const rawText = await resp.text();
            if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${rawText.slice(0, 140)}`);
            const json = JSON.parse(rawText);
            const b64 = json && Array.isArray(json.images) ? json.images[0] : '';
            if (!b64) throw new Error('SD WebUI 未返回有效图像数据');
            return b64.startsWith('data:') ? b64 : `data:image/png;base64,${b64}`;
        }

        if (cfg.protocol === 'novelai') {
            const url = resolveNovelAiUrl(cfg.apiUrl);
            const naiModel = String(cfg.model || '').trim() || 'nai-diffusion-3';
            const isV4 = /nai-diffusion-4/i.test(naiModel);
            const naiSeed = (!isNaN(seedNum) && seedNum >= 0) ? seedNum : Math.floor(Math.random() * 2147483647);
            const samplerName = String(cfg.sampler || '').trim() || 'k_euler_ancestral';
            const params = {
                params_version: isV4 ? 3 : 1,
                width,
                height,
                scale: cfgVal,
                sampler: samplerName,
                steps: Math.min(50, stepsVal),
                n_samples: 1,
                ucPreset: 0,
                qualityToggle: true,
                sm: !isV4,
                sm_dyn: false,
                seed: naiSeed,
                negative_prompt: negPrompt || 'lowres, bad anatomy, bad hands, text, error, missing fingers, blurry',
                noise_schedule: 'native'
            };
            if (isV4) {
                params.v4_prompt = {
                    caption: { base_caption: prompt, char_captions: [] },
                    use_coords: false,
                    use_order: true
                };
                params.v4_negative_prompt = {
                    caption: { base_caption: params.negative_prompt, char_captions: [] }
                };
            }
            const payload = {
                input: prompt,
                model: naiModel,
                action: 'generate',
                parameters: params
            };
            const resp = await fetch(url, { method: 'POST', headers, body: JSON.stringify(payload) });
            if (!resp.ok) {
                const errText = await resp.text().catch(() => '');
                throw new Error(`HTTP ${resp.status}${errText ? ': ' + errText.slice(0, 140) : ''}`);
            }
            const buf = await resp.arrayBuffer();
            return await extractPngFromZipBytes(buf);
        }

        if (cfg.protocol === 'openai_chat') {
            const url = resolveChatCompletionsUrl(cfg.apiUrl);
            if (!url) throw new Error('请先填写生图 API 地址');
            const payload = {
                model: String(cfg.model || '').trim(),
                messages: [
                    {
                        role: 'user',
                        content: `Generate a single high-quality image (${ratio}) based on the following description. Return the image directly:\n${prompt}`
                    }
                ],
                stream: false
            };
            const resp = await fetch(url, { method: 'POST', headers, body: JSON.stringify(payload) });
            const rawText = await resp.text();
            if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${rawText.slice(0, 140)}`);
            const json = JSON.parse(rawText);
            const imgSrc = extractImageFromChatResponse(json);
            if (!imgSrc) throw new Error('对话生图接口未返回可识别的图片数据或链接');
            return imgSrc;
        }

        // 默认：OpenAI Images (/v1/images/generations)
        const url = resolveImagesGenerationsUrl(cfg.apiUrl);
        if (!url) throw new Error('请先填写生图 API 地址');

        const doReq = async (reqSize) => {
            const payload = {
                model: String(cfg.model || '').trim(),
                prompt,
                n: 1,
                size: reqSize
            };
            const resp = await fetch(url, { method: 'POST', headers, body: JSON.stringify(payload) });
            const rawText = await resp.text();
            return { ok: resp.ok, status: resp.status, rawText };
        };

        let res = await doReq(size);
        // 若接口不支持非 1:1 尺寸，自动回退 1024x1024 重试一次
        if (!res.ok && size !== '1024x1024' && res.status === 400) {
            res = await doReq('1024x1024');
        }
        if (!res.ok) {
            let errMsg = `HTTP ${res.status}`;
            try {
                const parsedErr = JSON.parse(res.rawText);
                if (parsedErr && parsedErr.error && parsedErr.error.message) errMsg += `: ${parsedErr.error.message}`;
            } catch (e) {
                if (res.rawText) errMsg += `: ${res.rawText.slice(0, 120)}`;
            }
            throw new Error(errMsg);
        }

        const json = JSON.parse(res.rawText);
        const item = json && Array.isArray(json.data) ? json.data[0] : null;
        if (item && item.b64_json) return `data:image/png;base64,${item.b64_json}`;
        if (item && item.url) return item.url;
        if (json && json.url) return json.url;
        throw new Error('生图接口未返回有效图片');
    };

    const requestGenerateSceneImage = async ({ key, appType, author, sceneText, overrideSceneText = '', aspectOverride = '', extraPrompt = '', force = false, silent = false }) => {
        const effectiveScene = String(overrideSceneText || sceneText || '').trim();
        if (!key || !effectiveScene) return false;
        if (imgGenPendingSet.has(key)) return false;
        const cfg = getImgCfg();
        if (!cfg.enabled) {
            if (!silent) notifyIsland('🎨 请先在「设置 → 生图模型配置」中开启生图引擎', 3600);
            return false;
        }
        const needModelName = cfg.protocol !== 'sd_webui';
        if (!String(cfg.apiUrl || '').trim() || (needModelName && !String(cfg.model || '').trim())) {
            if (!silent) notifyIsland('⚠️ 请先在「设置 → 生图模型配置」中填写 API 地址与模型名', 4000);
            return false;
        }
        if (!force && imgCacheMemory.has(key)) return true;

        imgGenPendingSet.add(key);
        if (uiState.isPhoneOpen) renderCurrentApp();
        const modelLabel = String(cfg.model || '').trim() || (cfg.protocol === 'sd_webui' ? 'SD WebUI' : cfg.protocol);
        if (!silent) notifyIsland(`🎨 正在绘制画面 (${modelLabel})...`, 12000);

        try {
            const finalPrompt = await composeImagePrompt(cfg, appType, author, effectiveScene, extraPrompt);
            const rawImgSrc = await callImageGenApi(cfg, finalPrompt, appType, aspectOverride);
            const storedUrl = await compressImageToDataUrl(rawImgSrc, 1024, 0.85);
            await saveImageToCache(key, storedUrl);
            const cachedRec = imgCacheMemory.get(key);
            if (cachedRec) {
                cachedRec.lastSceneText = effectiveScene;
                cachedRec.lastAspect = aspectOverride || '';
                cachedRec.lastExtraPrompt = extraPrompt || '';
            }
            // 生图成功后默认展示图片而非文字
            uiState.imgShowTextKeys = (uiState.imgShowTextKeys || []).filter(k => k !== key);
            if (uiState.imgPreviewModal && uiState.imgPreviewModal.key === key) {
                uiState.imgPreviewModal.src = storedUrl;
                uiState.imgPreviewModal.sceneText = effectiveScene;
            }
            if (!silent) notifyIsland('🖼️ 画面生成完成并已缓存', 2600);
            return true;
        } catch (err) {
            console.error('[iOS Phone] 生图失败:', err);
            if (!silent) notifyIsland(`❌ 生图失败：${err && err.message ? err.message : '请检查生图 API 配置'}`, 4800);
            return false;
        } finally {
            imgGenPendingSet.delete(key);
            if (uiState.isPhoneOpen) renderCurrentApp();
        }
    };

    // 串行调度自动生图队列（防止并发触发接口限流）
    const drainAutoImageQueue = async () => {
        if (imgAutoRunning) return;
        imgAutoRunning = true;
        try {
            while (imgAutoQueue.length > 0) {
                const task = imgAutoQueue.shift();
                if (!task || imgCacheMemory.has(task.key) || imgGenPendingSet.has(task.key)) continue;
                await requestGenerateSceneImage(Object.assign({}, task, { silent: true }));
            }
        } finally {
            imgAutoRunning = false;
        }
    };

    const scheduleAutoImageGenFromDom = (containerEl) => {
        if (!containerEl || !isImgGenReady()) return;
        const cfg = getImgCfg();
        const autoMap = cfg.autoApps || {};
        const slots = containerEl.querySelectorAll('[data-gen-slot-key][data-gen-latest="1"]');
        let queued = 0;
        slots.forEach(slot => {
            if (queued >= 3) return;
            const appType = slot.getAttribute('data-gen-app') || 'ig';
            if (!autoMap[appType]) return;
            const key = slot.getAttribute('data-gen-slot-key');
            if (!key || imgCacheMemory.has(key) || imgGenPendingSet.has(key) || imgAutoTriedKeys.has(key)) return;
            imgAutoTriedKeys.add(key);
            imgAutoQueue.push({
                key,
                appType,
                author: slot.getAttribute('data-gen-author') || '',
                sceneText: slot.getAttribute('data-gen-scene') || ''
            });
            queued++;
        });
        if (queued > 0) drainAutoImageQueue();
    };

    // 统一渲染各软件图片槽位（未开启生图功能时隐藏全部生图按钮；开启后支持生图、ALT 切换、微调重绘、全屏预览）
    const renderGenImageSlot = ({ appType, slotId, author = '', sceneText = '', isLatest = false, badgeText = '', extraClass = '', innerClickAttr = '' }) => {
        const cleanScene = String(sceneText || '').trim();
        const key = buildImgCacheKey(appType, slotId, cleanScene);
        const imgEnabled = Boolean(getImgCfg().enabled);
        const cached = imgCacheMemory.get(key);
        const isPending = imgGenPendingSet.has(key);
        const forceText = (uiState.imgShowTextKeys || []).includes(key);
        const showImg = Boolean(imgEnabled && cached && cached.dataUrl && !forceText);

        const safeKey = key.replace(/"/g, '&quot;');
        const safeAuthor = String(author || '').replace(/"/g, '&quot;');
        const safeSceneAttr = cleanScene.replace(/"/g, '&quot;');
        const clsMap = {
            ig: 'is-ig-post',
            igStory: 'is-ig-story',
            snap: 'is-snap',
            tinder: 'is-tinder',
            tg: 'is-tg'
        };
        const variantCls = clsMap[appType] || 'is-ig-post';

        const toolbarHtml = !imgEnabled ? '' : (cached && cached.dataUrl ? `
            <div class="gen-img-toolbar">
                <button class="gen-img-pill-btn" data-gen-action="toggle-text" title="${showImg ? '切回画面文字描述' : '切回已生成图片'}">${showImg ? 'ALT' : '看图'}</button>
                <button class="gen-img-pill-btn icon-only" data-gen-action="redraw" title="微调提示词并重新生成" ${isPending ? 'disabled' : ''}><i class="fas fa-rotate-right"></i></button>
                ${showImg ? `<button class="gen-img-pill-btn icon-only" data-gen-action="preview" title="全屏查看大图 / 设为头像"><i class="fas fa-expand"></i></button>` : ''}
            </div>
        ` : `
            <div class="gen-img-toolbar">
                <button class="gen-img-pill-btn" data-gen-action="generate" title="调用生图模型绘制此画面" ${isPending ? 'disabled' : ''}>
                    <i class="fas ${isPending ? 'fa-spinner fa-spin' : 'fa-wand-magic-sparkles'}"></i>
                    <span>${isPending ? '绘制中' : '生图'}</span>
                </button>
            </div>
        `);

        const bodyHtml = showImg ? `
            <div class="gen-img-picture-wrap" ${innerClickAttr}>
                <img class="gen-img-picture" src="${cached.dataUrl.replace(/"/g, '&quot;')}" alt="AI 生成画面" ${appType !== 'tinder' ? 'data-gen-action="preview"' : ''}>
            </div>
        ` : `
            <div class="gen-img-text-wrap" ${innerClickAttr}>
                ${appType === 'igStory' ? `<div class="ig-story-scene-tag"><i class="fab fa-instagram"></i> STORY</div>` : ''}
                ${appType === 'tg' ? `<div class="tg-photo-badge"><i class="fas fa-image"></i> Photo</div>` : ''}
                <div class="${appType === 'ig' ? 'ig-photo-desc-text' : (appType === 'igStory' ? 'ig-story-scene-text' : '')}">${cleanScene}</div>
            </div>
        `;

        return `
            <div class="gen-img-slot ${variantCls} ${showImg ? 'has-img' : ''} ${extraClass}"
                 data-gen-slot-key="${safeKey}"
                 data-gen-app="${appType}"
                 data-gen-author="${safeAuthor}"
                 data-gen-scene="${safeSceneAttr}"
                 data-gen-latest="${isLatest ? '1' : '0'}">
                ${badgeText ? `<span class="gen-img-badge-left">${badgeText}</span>` : ''}
                ${toolbarHtml}
                ${bodyHtml}
                ${isPending ? `
                    <div class="gen-img-loading-overlay">
                        <i class="fas fa-spinner fa-spin" style="font-size:20px;"></i>
                        <span>正在绘制画面...</span>
                    </div>
                ` : ''}
            </div>
        `;
    };

    const bindGenImageActions = (containerEl, hooks = {}) => {
        if (!containerEl) return;
        containerEl.querySelectorAll('[data-gen-action]').forEach(el => {
            if (el.dataset.genBound) return;
            el.dataset.genBound = '1';
            el.addEventListener('click', (e) => {
                e.stopPropagation();
                const action = el.getAttribute('data-gen-action');
                const slot = el.closest('[data-gen-slot-key]');
                if (!slot) return;
                const key = slot.getAttribute('data-gen-slot-key');
                const appType = slot.getAttribute('data-gen-app') || 'ig';
                const author = slot.getAttribute('data-gen-author') || '';
                const sceneText = slot.getAttribute('data-gen-scene') || '';

                if (action === 'generate') {
                    if (typeof hooks.onStartGenerate === 'function') hooks.onStartGenerate();
                    requestGenerateSceneImage({ key, appType, author, sceneText, force: false, silent: false });
                } else if (action === 'redraw') {
                    if (typeof hooks.onStartGenerate === 'function') hooks.onStartGenerate();
                    const prevRec = imgCacheMemory.get(key);
                    uiState.imgTweakModal = {
                        key,
                        appType,
                        author,
                        origSceneText: sceneText,
                        sceneText: (prevRec && prevRec.lastSceneText) || sceneText,
                        aspectRatio: (prevRec && prevRec.lastAspect) || getDefaultAspectForApp(appType),
                        extraPrompt: (prevRec && prevRec.lastExtraPrompt) || ''
                    };
                    renderActiveModals();
                } else if (action === 'toggle-text') {
                    if (!Array.isArray(uiState.imgShowTextKeys)) uiState.imgShowTextKeys = [];
                    const idx = uiState.imgShowTextKeys.indexOf(key);
                    if (idx >= 0) uiState.imgShowTextKeys.splice(idx, 1);
                    else uiState.imgShowTextKeys.push(key);
                    renderCurrentApp();
                } else if (action === 'preview') {
                    const cached = imgCacheMemory.get(key);
                    if (!cached || !cached.dataUrl) return;
                    if (typeof hooks.onStartGenerate === 'function') hooks.onStartGenerate();
                    uiState.imgPreviewModal = {
                        key,
                        appType,
                        author,
                        sceneText,
                        src: cached.dataUrl
                    };
                    renderActiveModals();
                }
            });
        });
        scheduleAutoImageGenFromDom(containerEl);
    };

    const renderCurrentApp = () => {
        updateClockAndWallpaper();
        const viewport = shadow.getElementById('app-viewport');
        if (!viewport) return;

        const prevScrollEl = viewport.querySelector('.scroll-y');
        const prevScrollTop = prevScrollEl ? prevScrollEl.scrollTop : 0;
        const isSameApp = uiState._lastRenderedApp === uiState.currentApp && uiState._lastIgMode === uiState.igMode;
        uiState._lastRenderedApp = uiState.currentApp;
        uiState._lastIgMode = uiState.igMode;

        if (uiState.currentApp === 'home') { 
            renderHomeScreen(viewport);
        } else if (uiState.currentApp === 'ig') {   
            renderInstagramApp(viewport);
        } else if (uiState.currentApp === 'snap') {
            renderSnapchatApp(viewport);  
        } else if (uiState.currentApp === 'tinder') {   
            renderTinderApp(viewport);
        } else if (uiState.currentApp === 'tg') {
            renderTelegramApp(viewport);
        } else if (uiState.currentApp === 'phone') {
            renderPhoneApp(viewport);
        } else if (uiState.currentApp === 'spotify') {
            renderSpotifyApp(viewport);
        } else if (uiState.currentApp === 'maps') {
            renderMapsApp(viewport);
        } else if (uiState.currentApp === 'campus') {
            renderCampusApp(viewport);
        } else if (uiState.currentApp === 'notes') {
            renderNotesApp(viewport);
        } else if (uiState.currentApp === 'campus-card') {
            renderCampusCardApp(viewport);
        } else if (uiState.currentApp === 'settings') {
            renderSettingsApp(viewport);
        }

        if (isSameApp && prevScrollTop > 0 && uiState.currentApp !== 'snap' && uiState.currentApp !== 'tg') {
            const nextScrollEl = viewport.querySelector('.scroll-y');
            if (nextScrollEl) nextScrollEl.scrollTop = prevScrollTop;
        }

        bindAvatarClickListeners();
        bindGenImageActions(viewport);
        renderActiveModals();
        updateFloatingOrbBadge();
    };

    // 判断某个 Snapchat 会话是否有未读新消息
    const getSnapThreadUnreadCount = (name) => {
        const th = runtimeDB.snapThreads[name];
        if (!th || !Array.isArray(th.messages)) return 0;
        const clearCount = (localConfig.snapClearedThreads && localConfig.snapClearedThreads[name]) || 0;
        const readMap = localConfig.snapReadMsgCounts || {};
        const readBaseline = Math.max(clearCount, readMap[name] || 0);
        const deletedIds = localConfig.snapDeletedMsgIds || [];
        const newMsgs = th.messages.slice(readBaseline).filter(m => !deletedIds.includes(m.id));
        // 统计来自对方（非 User 本人发出）的未读消息数
        return newMsgs.filter(m => !m.isMine && !isUserSelfName(m.sender)).length;
    };

    const markSnapThreadAsRead = (name) => {
        const th = runtimeDB.snapThreads[name];
        if (!th || !Array.isArray(th.messages)) return;
        if (!localConfig.snapReadMsgCounts || typeof localConfig.snapReadMsgCounts !== 'object') {
            localConfig.snapReadMsgCounts = {};
        }
        if (localConfig.snapReadMsgCounts[name] !== th.messages.length) {
            localConfig.snapReadMsgCounts[name] = th.messages.length;
            saveLocalConfig();
        }
    };

    // 判断某个 Telegram 群聊的未读消息数
    const getTgGroupUnreadCount = (gid) => {
        const grp = runtimeDB.tgGroups[gid];
        if (!grp || !Array.isArray(grp.messages)) return 0;
        const clearCount = (localConfig.tgClearedGroups && localConfig.tgClearedGroups[gid]) || 0;
        const readBaseline = Math.max(clearCount, (localConfig.tgReadMsgCounts && localConfig.tgReadMsgCounts[gid]) || 0);
        const deletedIds = localConfig.tgDeletedMsgIds || [];
        return grp.messages
            .slice(readBaseline)
            .filter(m => !deletedIds.includes(m.id) && m.type !== 'SYSTEM' && !m.isMine && !isUserSelfName(m.sender))
            .length;
    };

    const markTgGroupAsRead = (gid) => {
        const grp = runtimeDB.tgGroups[gid];
        if (!grp || !Array.isArray(grp.messages)) return;
        if (!localConfig.tgReadMsgCounts || typeof localConfig.tgReadMsgCounts !== 'object') {
            localConfig.tgReadMsgCounts = {};
        }
        if (localConfig.tgReadMsgCounts[gid] !== grp.messages.length) {
            localConfig.tgReadMsgCounts[gid] = grp.messages.length;
            saveLocalConfig();
        }
    };

    // 共享应用元信息表（供主屏幕、底栏与设置页应用管理统一使用）
    const getHomeAppMetaMap = (badges = {}) => ({
        ig: {
            label: 'Instagram',
            iconClass: 'icon-ig',
            iconHtml: '<i class="fab fa-instagram"></i>',
            badge: badges.ig || 0
        },
        snap: {
            label: 'Snapchat',
            iconClass: 'icon-snap',
            iconHtml: '<i class="fab fa-snapchat"></i>',
            badge: badges.snap || 0
        },
        tg: {
            label: 'Telegram',
            iconClass: 'icon-tg',
            iconHtml: `<svg class="tg-app-svg" viewBox="0 0 240 240" aria-hidden="true">
                <path fill="#C8DAEA" d="M98 175c-3.888 0-3.227-1.468-4.568-5.17L82 132.207 170 80"/>
                <path fill="#A9C9DD" d="M98 175c3 0 4.325-1.372 6-3l16-15.558-19.958-12.035"/>
                <path fill="#FFFFFF" d="M100.04 144.41l48.36 35.729c5.519 3.045 9.501 1.468 10.876-5.123l19.685-92.763c2.015-8.08-3.08-11.746-8.36-9.349l-115.59 44.571c-7.89 3.165-7.843 7.567-1.438 9.528l29.663 9.259 68.673-43.325c3.242-1.966 6.218-.91 3.776 1.258"/>
            </svg>`,
            badge: badges.tg || 0
        },
        tinder: {
            label: 'Tinder',
            iconClass: 'icon-tinder',
            iconHtml: '<i class="fas fa-fire-flame-curved"></i>',
            badge: badges.tinder || 0
        },
        phone: {
            label: '电话',
            iconClass: 'icon-phone',
            iconHtml: '<i class="fas fa-phone"></i>',
            badge: badges.phone || 0
        },
        spotify: {
            label: 'Spotify',
            iconClass: 'icon-spotify',
            iconHtml: '<i class="fab fa-spotify"></i>',
            badge: badges.spotify || 0,
            badgeClass: badges.spotifyClass || ''
        },
        maps: {
            label: '地图',
            iconClass: 'icon-maps',
            iconHtml: `<svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true">
                <path fill="#1a73e8" d="M24 4c-4.7 0-9 2-12 5.2l7.2 6C20.4 13.8 22.1 13 24 13c3.9 0 7 3.1 7 7 0 1.7-.6 3.3-1.7 4.5l7.2 6C38.7 27.6 40 24 40 20c0-8.8-7.2-16-16-16z"/>
                <path fill="#ea4335" d="M12 9.2C9.5 12 8 15.8 8 20c0 3.3 1 6.4 2.8 9l8.3-6.9C17.8 21.1 17 19.6 17 18c0-1 .3-2 .8-2.8L12 9.2z"/>
                <path fill="#fbbc04" d="M10.8 29c1.9 2.9 4.6 5.9 7.2 9.2l11.3-13.7C28 26 26.1 27 24 27c-3.9 0-7-3.1-7-7 0-.7.1-1.3.3-1.9L10.8 29z"/>
                <path fill="#34a853" d="M18 38.2c2.1 2.7 4.2 5.4 5.2 6.9.4.6 1.2.6 1.6 0 2.5-3.7 8.4-11.2 11.7-14.6l-7.2-6L18 38.2z"/>
                <circle cx="24" cy="20" r="5.4" fill="#ffffff"/>
            </svg>`,
            badge: badges.maps || 0
        },
        campus: {
            label: 'Campus',
            iconClass: 'icon-campus',
            iconHtml: `<svg viewBox="0 0 48 48" width="100%" height="100%" fill="none" aria-hidden="true">
                <path d="M24 8L4 17.5L24 27L44 17.5L24 8Z" fill="#ffffff"/>
                <path d="M11 22.5V32.5C11 35.8 16.8 39 24 39C31.2 39 37 35.8 37 32.5V22.5L24 29L11 22.5Z" fill="rgba(255,255,255,0.88)"/>
                <path d="M41 19V31" stroke="#bfdbfe" stroke-width="2.6" stroke-linecap="round"/>
                <circle cx="41" cy="32.5" r="2.2" fill="#fde68a"/>
            </svg>`,
            badge: badges.campus || 0
        },
        notes: {
            label: '备忘录',
            iconClass: 'icon-notes',
            iconHtml: `<svg viewBox="0 0 60 60" width="100%" height="100%" fill="none" aria-hidden="true">
                <rect width="60" height="60" fill="#ffffff"/>
                <rect width="60" height="17" fill="url(#ntGoldGrad)"/>
                <defs>
                    <linearGradient id="ntGoldGrad" x1="0" y1="0" x2="0" y2="17" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stop-color="#ffd54f"/>
                        <stop offset="100%" stop-color="#f5a623"/>
                    </linearGradient>
                </defs>
                <line x1="0" y1="18.5" x2="60" y2="18.5" stroke="#d1d5db" stroke-width="1" stroke-dasharray="2.5 2"/>
                <line x1="8" y1="29" x2="52" y2="29" stroke="#e5e7eb" stroke-width="1.6" stroke-linecap="round"/>
                <line x1="8" y1="39" x2="52" y2="39" stroke="#e5e7eb" stroke-width="1.6" stroke-linecap="round"/>
                <line x1="8" y1="49" x2="40" y2="49" stroke="#e5e7eb" stroke-width="1.6" stroke-linecap="round"/>
            </svg>`,
            badge: badges.notes || 0
        },
        'campus-card': {
            label: '校园卡',
            iconClass: 'icon-campus-card',
            iconHtml: `<svg viewBox="0 0 48 48" width="100%" height="100%" fill="none" aria-hidden="true">
                <rect x="4" y="10" width="40" height="28" rx="6" fill="rgba(255,255,255,0.18)" stroke="#ffffff" stroke-width="2.4"/>
                <rect x="9" y="16" width="10" height="10" rx="3" fill="#ffffff"/>
                <line x1="23" y1="18.5" x2="38" y2="18.5" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"/>
                <line x1="23" y1="24.5" x2="34" y2="24.5" stroke="rgba(255,255,255,0.82)" stroke-width="2.2" stroke-linecap="round"/>
                <rect x="9" y="30" width="7" height="4" rx="1.2" fill="#fde68a"/>
                <line x1="23" y1="32" x2="38" y2="32" stroke="rgba(191,219,254,0.85)" stroke-width="2" stroke-linecap="round"/>
            </svg>`,
            badge: 0
        },
        settings: {
            label: '设置',
            iconClass: 'icon-settings',
            iconHtml: '<i class="fas fa-gear"></i>',
            badge: 0
        }
    });

    // 同步悬浮小手机按钮右上角未读角标（已删除隐藏的应用不再计入悬浮球未读）
    const updateFloatingOrbBadge = () => {
        const badgeEl = shadow.getElementById('orb-unread-badge');
        if (!badgeEl) return;
        const hiddenSet = new Set(Array.isArray(localConfig.hiddenHomeApps) ? localConfig.hiddenHomeApps : []);
        const pendingReqCount = hiddenSet.has('snap') ? 0 : (runtimeDB.snapFriendReqs || []).filter(
            r => r && r.name && !(localConfig.snapHandledFriendReqs || []).includes(r.name) && !localConfig.snapDeletedFriends.includes(r.name) && !localConfig.snapBlockedFriends.includes(r.name)
        ).length;
        const snapUnread = hiddenSet.has('snap') ? 0 : (Object.keys(runtimeDB.snapThreads || {})
            .filter(n => !localConfig.snapDeletedFriends.includes(n) && !localConfig.snapBlockedFriends.includes(n))
            .reduce((sum, n) => sum + getSnapThreadUnreadCount(n), 0) + pendingReqCount);
        const tgLeftSet = new Set(localConfig.tgLeftGroups || []);
        const tgMutedSet = new Set(localConfig.tgMutedGroups || []);
        const tgUnread = hiddenSet.has('tg') ? 0 : Object.keys(runtimeDB.tgGroups || {})
            .filter(gid => !tgLeftSet.has(gid) && !tgMutedSet.has(gid))
            .reduce((sum, gid) => sum + getTgGroupUnreadCount(gid), 0);
        const missedPhone = hiddenSet.has('phone') ? 0 : Math.max(
            0,
            (runtimeDB.phoneLogs || []).filter(l => l.type === 'MISSED').length - (localConfig.phoneReadMissedCount || 0)
        );
        const campusUnread = hiddenSet.has('campus') ? 0 : getCampusUnreadCount();
        const total = snapUnread + tgUnread + missedPhone + campusUnread;
        if (total > 0) {
            badgeEl.textContent = total > 99 ? '99+' : String(total);
            badgeEl.classList.add('show');
        } else {
            badgeEl.textContent = '';
            badgeEl.classList.remove('show');
        }
    };

    // --- 渲染主屏幕（主屏与底栏互斥不重复；支持长按拖拽排序、跨区移动、以及拖入垃圾桶二次确认删除） ---
    const renderHomeScreen = (viewport) => {
        const timeStr = getDisplayTime();
        const dateStr = getDisplayDate();
        const pendingReqCount = (runtimeDB.snapFriendReqs || []).filter(
            r => r && r.name && !(localConfig.snapHandledFriendReqs || []).includes(r.name) && !localConfig.snapDeletedFriends.includes(r.name) && !localConfig.snapBlockedFriends.includes(r.name)
        ).length;
        const snapCount = Object.keys(runtimeDB.snapThreads)
            .filter(n => !localConfig.snapDeletedFriends.includes(n) && !localConfig.snapBlockedFriends.includes(n))
            .reduce((sum, n) => sum + getSnapThreadUnreadCount(n), 0) + pendingReqCount;
        const tgLeftSet = new Set(localConfig.tgLeftGroups || []);
        const tgMutedSet = new Set(localConfig.tgMutedGroups || []);
        const tgUnreadCount = Object.keys(runtimeDB.tgGroups || {})
            .filter(gid => !tgLeftSet.has(gid) && !tgMutedSet.has(gid))
            .reduce((sum, gid) => sum + getTgGroupUnreadCount(gid), 0);
        const missedPhoneCount = Math.max(
            0,
            runtimeDB.phoneLogs.filter(l => l.type === 'MISSED').length - (localConfig.phoneReadMissedCount || 0)
        );

        const isSpPlayingNow = isSpotifyPlayingNow();
        const campusUnreadCount = getCampusUnreadCount();
        const appMetaMap = getHomeAppMetaMap({
            snap: snapCount,
            tg: tgUnreadCount,
            phone: missedPhoneCount,
            spotify: isSpPlayingNow ? '♪' : 0,
            spotifyClass: isSpPlayingNow ? 'is-music-playing' : '',
            campus: campusUnreadCount > 99 ? '99+' : campusUnreadCount
        });

        const { homeApps, dockApps } = normalizeHomeAndDockLayout();

        const renderAppIconHtml = (appKey, zone, slotIdx, showLabel) => {
            const meta = appMetaMap[appKey];
            if (!meta) return '';
            return `
                <div class="app-icon-item" data-drag-zone="${zone}" data-drag-slot="${slotIdx}" data-open-app="${appKey}" title="轻点打开，长按拖拽移动、移至底栏或拖入垃圾桶删除">
                    <div class="app-squircle ${meta.iconClass}">
                        ${meta.iconHtml}
                        ${(meta.badge && meta.badge !== 0) ? `<div class="icon-badge ${meta.badgeClass || ''}">${meta.badge}</div>` : ''}
                    </div>
                    ${showLabel ? `<span class="app-label">${meta.label}</span>` : ''}
                </div>
            `;
        };

        const homeGridHtml = homeApps.map((appKey, idx) => `
            <div class="app-slot has-app" data-drop-zone="home" data-drop-slot="${idx}">
                ${renderAppIconHtml(appKey, 'home', idx, true)}
            </div>
        `).join('');

        const homeEmptyHtml = homeApps.length === 0
            ? `<div class="home-empty-hint">桌面暂无应用<br>长按底栏图标可拖回，或在「设置」中加回已删除应用</div>`
            : '';

        const dockHtml = dockApps.map((appKey, idx) => `
            <div class="dock-slot" data-drop-zone="dock" data-drop-slot="${idx}">
                ${renderAppIconHtml(appKey, 'dock', idx, false)}
            </div>
        `).join('');

        const dockAppendSlotHtml = dockApps.length < 4
            ? `<div class="dock-slot dock-empty-slot" data-drop-zone="dock-empty" title="松手移至底栏"><i class="fas fa-plus"></i></div>`
            : '';

        const dockEmptyHintHtml = dockApps.length === 0
            ? `<div class="dock-empty-hint">长按桌面应用可拖入底栏</div>`
            : '';

        viewport.innerHTML = `
            <div class="home-screen" id="home-screen-root">
                <div class="home-grid-stage" id="home-grid-stage">
                    <div class="ios-widget-clock">
                        <div>
                            <div class="widget-clock-big">${timeStr}</div>
                            <div class="widget-clock-sub">${dateStr}</div>
                        </div>
                        <button class="widget-sync-btn" id="home-sync-btn">
                            <i class="fas fa-rotate"></i> 同步
                        </button>
                    </div>

                    <div class="app-grid" id="home-app-grid">
                        ${homeGridHtml}
                        ${homeEmptyHtml}
                        <div class="app-slot home-append-slot" data-drop-zone="home-empty" title="松手移回主屏幕">
                            <i class="fas fa-plus"></i>
                            <span>移回桌面</span>
                        </div>
                    </div>
                </div>

                <!-- 底部 Dock 区域 + 拖拽时出现在底栏上方的垃圾桶 -->
                <div class="home-dock-anchor">
                    <div class="home-trash-zone" id="home-trash-zone" data-drop-zone="trash">
                        <i class="fas fa-trash-can"></i>
                        <span id="home-trash-label">拖到此处删除</span>
                    </div>

                    <div class="ios-dock" id="home-ios-dock">
                        ${dockHtml}
                        ${dockAppendSlotHtml}
                        ${dockEmptyHintHtml}
                    </div>
                </div>
            </div>
        `;

        viewport.querySelector('#home-sync-btn')?.addEventListener('click', () => {
            syncDatabaseFromChatHistory();
            renderCurrentApp();
            notifyIsland('已从聊天楼层同步最新数据');
        });

        // 统一长按拖拽引擎（兼容鼠标与触屏；主屏↔底栏严格互斥，支持拖入垃圾桶二次确认删除）
        const LONG_PRESS_MS = 320;
        const MOVE_CANCEL_THRESHOLD = 10;
        const homeRoot = viewport.querySelector('#home-screen-root');
        const gridStageEl = viewport.querySelector('#home-grid-stage');
        const dockBarEl = viewport.querySelector('#home-ios-dock');
        const trashEl = viewport.querySelector('#home-trash-zone');
        const trashLabelEl = viewport.querySelector('#home-trash-label');
        let lastTouchEndAt = 0;

        const isPointInRect = (x, y, rect, pad = 0) => (
            rect && rect.width > 0 && rect.height > 0 &&
            x >= rect.left - pad && x <= rect.right + pad &&
            y >= rect.top - pad && y <= rect.bottom + pad
        );

        const findDropTarget = (clientX, clientY, srcZone) => {
            // 1) 优先命中底栏上方的垃圾桶
            if (trashEl && isPointInRect(clientX, clientY, trashEl.getBoundingClientRect(), 6)) {
                return trashEl;
            }
            // 2) 命中底栏已有槽位或底栏新增空位
            const dockSlots = Array.from(viewport.querySelectorAll('#home-ios-dock [data-drop-zone]'));
            for (let i = 0; i < dockSlots.length; i++) {
                if (isPointInRect(clientX, clientY, dockSlots[i].getBoundingClientRect(), 2)) {
                    return dockSlots[i];
                }
            }
            // 3) 命中整个底栏容器（空位或满槽兜底）
            if (dockBarEl && srcZone === 'home' && isPointInRect(clientX, clientY, dockBarEl.getBoundingClientRect(), 2)) {
                const emptySlot = dockBarEl.querySelector('[data-drop-zone="dock-empty"]');
                if (emptySlot) return emptySlot;
                // 底栏已满 4 个时，自动吸附至水平最近的底栏图标槽位
                const occupiedDockSlots = Array.from(dockBarEl.querySelectorAll('[data-drop-zone="dock"]'));
                let nearest = null;
                let minDist = Infinity;
                occupiedDockSlots.forEach(slotEl => {
                    const r = slotEl.getBoundingClientRect();
                    const cx = (r.left + r.right) / 2;
                    const dist = Math.abs(clientX - cx);
                    if (dist < minDist) {
                        minDist = dist;
                        nearest = slotEl;
                    }
                });
                if (nearest) return nearest;
                return dockBarEl;
            }
            // 4) 命中主屏幕应用槽位或移回桌面空位
            const homeSlots = Array.from(viewport.querySelectorAll('#home-app-grid [data-drop-zone]'));
            for (let i = 0; i < homeSlots.length; i++) {
                if (isPointInRect(clientX, clientY, homeSlots[i].getBoundingClientRect(), 2)) {
                    return homeSlots[i];
                }
            }
            // 5) 从底栏拖到主屏幕空白区域时，自动吸附到「移回桌面」
            if (srcZone === 'dock' && gridStageEl && isPointInRect(clientX, clientY, gridStageEl.getBoundingClientRect(), 0)) {
                return viewport.querySelector('[data-drop-zone="home-empty"]') || gridStageEl;
            }
            return null;
        };

        viewport.querySelectorAll('.app-icon-item[data-drag-zone]').forEach(iconEl => {
            const srcZone = iconEl.getAttribute('data-drag-zone');
            const srcSlot = parseInt(iconEl.getAttribute('data-drag-slot'), 10);
            const srcApp = iconEl.getAttribute('data-open-app');

            iconEl.addEventListener('contextmenu', (e) => e.preventDefault());

            const onPointerDown = (e) => {
                if (e.type === 'mousedown') {
                    if (e.button !== 0 || Date.now() - lastTouchEndAt < 500) return;
                }
                const pt = e.touches ? e.touches[0] : e;
                const startX = pt.clientX;
                const startY = pt.clientY;
                let curX = startX;
                let curY = startY;
                let isDragActive = false;
                let movedBeforeLongPress = false;
                let pressTimer = null;
                let rafId = null;
                let ghostEl = null;
                let activeHoverEl = null;

                const sourceSlotEl = iconEl.closest('[data-drop-zone]');
                iconEl.classList.add('is-pressing');

                const updateTrashLabel = (isOverTrash) => {
                    if (!trashLabelEl) return;
                    if (srcApp === 'settings') {
                        trashLabelEl.textContent = isOverTrash ? '系统设置不可删除' : '设置不可删除';
                    } else {
                        trashLabelEl.textContent = isOverTrash ? '松手删除应用' : '拖到此处删除';
                    }
                };

                const updateHoverHighlight = (targetEl) => {
                    const effectiveTarget = (targetEl && targetEl !== sourceSlotEl) ? targetEl : null;
                    const overTrash = Boolean(effectiveTarget && effectiveTarget === trashEl);
                    if (ghostEl) {
                        ghostEl.classList.toggle('over-trash', overTrash && srcApp !== 'settings');
                    }
                    updateTrashLabel(overTrash);
                    if (activeHoverEl === effectiveTarget) return;
                    if (activeHoverEl) activeHoverEl.classList.remove('drag-over');
                    activeHoverEl = effectiveTarget;
                    if (activeHoverEl) activeHoverEl.classList.add('drag-over');
                };

                const createGhost = (x, y) => {
                    const meta = appMetaMap[srcApp];
                    if (!meta) return null;
                    const g = hostDoc.createElement('div');
                    g.className = 'home-drag-ghost';
                    g.innerHTML = `
                        <div class="app-squircle ${meta.iconClass}">
                            ${meta.iconHtml}
                            ${(meta.badge && meta.badge !== 0) ? `<div class="icon-badge ${meta.badgeClass || ''}">${meta.badge}</div>` : ''}
                        </div>
                        ${srcZone === 'home' ? `<span class="app-label">${meta.label}</span>` : ''}
                    `;
                    g.style.left = x + 'px';
                    g.style.top = y + 'px';
                    shadow.appendChild(g);
                    return g;
                };

                const activateDragMode = () => {
                    pressTimer = null;
                    if (movedBeforeLongPress) return;
                    isDragActive = true;
                    iconEl.classList.remove('is-pressing');
                    homeRoot?.classList.add('is-dragging');
                    homeRoot?.classList.toggle('is-dragging-home', srcZone === 'home');
                    homeRoot?.classList.toggle('is-dragging-dock', srcZone === 'dock');
                    homeRoot?.classList.toggle('is-dragging-protected', srcApp === 'settings');
                    iconEl.classList.add('is-drag-source');
                    updateTrashLabel(false);
                    ghostEl = createGhost(curX, curY);
                    try {
                        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                            navigator.vibrate(18);
                        }
                    } catch (err) {}
                };

                pressTimer = setTimeout(activateDragMode, LONG_PRESS_MS);

                const onPointerMove = (moveEvt) => {
                    const movePt = moveEvt.touches ? moveEvt.touches[0] : moveEvt;
                    curX = movePt.clientX;
                    curY = movePt.clientY;

                    if (!isDragActive) {
                        if (Math.hypot(curX - startX, curY - startY) > MOVE_CANCEL_THRESHOLD) {
                            movedBeforeLongPress = true;
                            if (pressTimer) {
                                clearTimeout(pressTimer);
                                pressTimer = null;
                            }
                            iconEl.classList.remove('is-pressing');
                        }
                        return;
                    }

                    if (moveEvt.cancelable) moveEvt.preventDefault();
                    const x = curX;
                    const y = curY;
                    if (rafId) cancelAnimationFrame(rafId);
                    rafId = requestAnimationFrame(() => {
                        if (ghostEl) {
                            ghostEl.style.left = x + 'px';
                            ghostEl.style.top = y + 'px';
                        }
                        const hit = findDropTarget(x, y, srcZone);
                        updateHoverHighlight(hit);
                    });
                };

                const cleanup = () => {
                    if (pressTimer) {
                        clearTimeout(pressTimer);
                        pressTimer = null;
                    }
                    hostDoc.removeEventListener('mousemove', onPointerMove);
                    hostDoc.removeEventListener('touchmove', onPointerMove);
                    hostDoc.removeEventListener('mouseup', onPointerUp);
                    hostDoc.removeEventListener('touchend', onPointerUp);
                    hostDoc.removeEventListener('touchcancel', onPointerCancel);
                    if (rafId) cancelAnimationFrame(rafId);
                    if (ghostEl && ghostEl.parentNode) ghostEl.remove();
                    updateHoverHighlight(null);
                    homeRoot?.classList.remove('is-dragging', 'is-dragging-home', 'is-dragging-dock', 'is-dragging-protected');
                    iconEl.classList.remove('is-pressing', 'is-drag-source');
                    if (trashLabelEl) trashLabelEl.textContent = '拖到此处删除';
                };

                const onPointerCancel = () => {
                    cleanup();
                };

                const onPointerUp = (upEvt) => {
                    if (upEvt.type === 'touchend') lastTouchEndAt = Date.now();
                    const upPt = (upEvt.changedTouches && upEvt.changedTouches[0]) ? upEvt.changedTouches[0] : upEvt;
                    const wasDragging = isDragActive;
                    const hitEl = wasDragging ? findDropTarget(upPt.clientX, upPt.clientY, srcZone) : null;
                    cleanup();

                    if (!wasDragging) {
                        if (!movedBeforeLongPress && srcApp) {
                            uiState.currentApp = srcApp;
                            renderCurrentApp();
                        }
                        return;
                    }

                    if (!hitEl || hitEl === sourceSlotEl) return;
                    const targetZone = hitEl.getAttribute('data-drop-zone') || (hitEl === dockBarEl ? 'dock-empty' : (hitEl === gridStageEl ? 'home-empty' : ''));
                    const targetSlot = parseInt(hitEl.getAttribute('data-drop-slot'), 10);
                    const srcMeta = appMetaMap[srcApp];
                    const srcLabel = srcMeta ? srcMeta.label : srcApp;

                    // 1) 拖入垃圾桶：二次确认删除（保护「设置」不可删除）
                    if (targetZone === 'trash') {
                        if (srcApp === 'settings') {
                            notifyIsland('「设置」为系统核心应用，不可删除');
                            return;
                        }
                        uiState.confirmModalConfig = {
                            title: '删除桌面应用',
                            desc: `确定要将「${srcLabel}」从主屏幕移除吗？删除后不会在主页或底栏显示，可随时在「设置 → 主屏幕应用管理」中加回来。`,
                            confirmText: '确认删除',
                            isDanger: true,
                            onConfirm: () => {
                                if (!Array.isArray(localConfig.hiddenHomeApps)) localConfig.hiddenHomeApps = [];
                                if (!localConfig.hiddenHomeApps.includes(srcApp)) {
                                    localConfig.hiddenHomeApps.push(srcApp);
                                }
                                localConfig.homeAppOrder = (localConfig.homeAppOrder || []).filter(k => k !== srcApp);
                                localConfig.dockApps = (localConfig.dockApps || []).filter(k => k !== srcApp);
                                normalizeHomeAndDockLayout();
                                saveLocalConfig();
                                notifyIsland(`已删除「${srcLabel}」，可在设置中随时加回`);
                            }
                        };
                        renderActiveModals();
                        return;
                    }

                    // 2) 主屏幕内互换位置
                    if (srcZone === 'home' && targetZone === 'home') {
                        if (isNaN(targetSlot) || targetSlot === srcSlot) return;
                        const nextOrder = localConfig.homeAppOrder.slice();
                        const targetApp = nextOrder[targetSlot];
                        if (!targetApp) return;
                        nextOrder[targetSlot] = srcApp;
                        nextOrder[srcSlot] = targetApp;
                        localConfig.homeAppOrder = nextOrder;
                        normalizeHomeAndDockLayout();
                        saveLocalConfig();
                        renderCurrentApp();
                        notifyIsland('已互换主屏幕图标位置');
                        return;
                    }

                    // 3) 主屏幕 → 底栏已有槽位（与该底栏应用互换，保持严格不重复）
                    if (srcZone === 'home' && targetZone === 'dock') {
                        if (isNaN(targetSlot)) return;
                        const nextOrder = localConfig.homeAppOrder.slice();
                        const nextDock = localConfig.dockApps.slice();
                        const displacedDockApp = nextDock[targetSlot];
                        if (!displacedDockApp) return;
                        nextDock[targetSlot] = srcApp;
                        nextOrder[srcSlot] = displacedDockApp;
                        localConfig.homeAppOrder = nextOrder;
                        localConfig.dockApps = nextDock;
                        normalizeHomeAndDockLayout();
                        saveLocalConfig();
                        renderCurrentApp();
                        notifyIsland(`已将「${srcLabel}」移至底栏`);
                        return;
                    }

                    // 4) 主屏幕 → 底栏空位（底栏未满 4 个时直接移入底栏并从主屏幕移除）
                    if (srcZone === 'home' && targetZone === 'dock-empty') {
                        const nextDock = localConfig.dockApps.slice();
                        if (nextDock.length >= 4) return;
                        const nextOrder = localConfig.homeAppOrder.filter(k => k !== srcApp);
                        nextDock.push(srcApp);
                        localConfig.homeAppOrder = nextOrder;
                        localConfig.dockApps = nextDock;
                        normalizeHomeAndDockLayout();
                        saveLocalConfig();
                        renderCurrentApp();
                        notifyIsland(`已将「${srcLabel}」移至底栏`);
                        return;
                    }

                    // 5) 底栏内部调序
                    if (srcZone === 'dock' && targetZone === 'dock') {
                        if (isNaN(targetSlot) || targetSlot === srcSlot) return;
                        const nextDock = localConfig.dockApps.slice();
                        if (!nextDock[targetSlot] || !nextDock[srcSlot]) return;
                        const temp = nextDock[targetSlot];
                        nextDock[targetSlot] = nextDock[srcSlot];
                        nextDock[srcSlot] = temp;
                        localConfig.dockApps = nextDock;
                        normalizeHomeAndDockLayout();
                        saveLocalConfig();
                        renderCurrentApp();
                        notifyIsland('已调整底栏图标顺序');
                        return;
                    }

                    // 6) 底栏 → 主屏幕已有槽位（与该主屏应用互换，保持严格不重复）
                    if (srcZone === 'dock' && targetZone === 'home') {
                        if (isNaN(targetSlot)) return;
                        const nextOrder = localConfig.homeAppOrder.slice();
                        const nextDock = localConfig.dockApps.slice();
                        const displacedHomeApp = nextOrder[targetSlot];
                        if (!displacedHomeApp) return;
                        nextOrder[targetSlot] = srcApp;
                        nextDock[srcSlot] = displacedHomeApp;
                        localConfig.homeAppOrder = nextOrder;
                        localConfig.dockApps = nextDock;
                        normalizeHomeAndDockLayout();
                        saveLocalConfig();
                        renderCurrentApp();
                        notifyIsland(`已将「${srcLabel}」移至主屏幕`);
                        return;
                    }

                    // 7) 底栏 → 主屏幕空位/空白区域（直接移回主屏幕并从底栏移除）
                    if (srcZone === 'dock' && targetZone === 'home-empty') {
                        const nextDock = localConfig.dockApps.filter(k => k !== srcApp);
                        const nextOrder = localConfig.homeAppOrder.filter(k => k !== srcApp);
                        nextOrder.push(srcApp);
                        localConfig.dockApps = nextDock;
                        localConfig.homeAppOrder = nextOrder;
                        normalizeHomeAndDockLayout();
                        saveLocalConfig();
                        renderCurrentApp();
                        notifyIsland(`已将「${srcLabel}」移回主屏幕`);
                    }
                };

                hostDoc.addEventListener('mousemove', onPointerMove, { passive: false });
                hostDoc.addEventListener('touchmove', onPointerMove, { passive: false });
                hostDoc.addEventListener('mouseup', onPointerUp);
                hostDoc.addEventListener('touchend', onPointerUp);
                hostDoc.addEventListener('touchcancel', onPointerCancel);
            };

            iconEl.addEventListener('mousedown', onPointerDown);
            iconEl.addEventListener('touchstart', onPointerDown, { passive: true });
        });
    };

    // 基于当前剧情时间生成短格式 IG 代号（如 p10211132_1 / a10211132_1 / s10211132_1）
    const makeStoryTimeIgId = (prefix, existingList = []) => {
        const dStr = getDisplayDate();
        const tStr = getDisplayTime();
        const dm = dStr.match(/(\d{1,2})\s*(?:月|[-\/\.])\s*(\d{1,2})/);
        const tm = tStr.match(/(\d{1,2})\s*[:：]\s*(\d{1,2})/);
        const pad2 = (n) => String(n).padStart(2, '0');
        const mmdd = dm ? (pad2(dm[1]) + pad2(dm[2])) : '0000';
        const hhmm = tm ? (pad2(tm[1]) + pad2(tm[2])) : '0000';
        const base = `${prefix}${mmdd}${hhmm}_`;
        let seq = 1;
        while (existingList.some(item => item && (item.id === (base + seq) || item.rawId === (base + seq)))) {
            seq++;
        }
        return base + seq;
    };

    // IG 粉丝 / 关注数：实时粉丝 = 本地粉丝基数 + 聊天记录中 [FollowerChange] 的累计变化
    const toIgInt = (v) => {
        const n = parseInt(String(v === undefined || v === null ? '' : v).replace(/[^\d-]/g, ''), 10);
        return isNaN(n) ? 0 : n;
    };
    const getIgLiveFollowers = () => {
        const prof = localConfig.igUserProfile || {};
        return Math.max(0, toIgInt(prof.followers) + (runtimeDB.igFollowerDelta || 0));
    };
    const getIgFollowing = () => {
        const prof = localConfig.igUserProfile || {};
        return Math.max(0, toIgInt(prof.following));
    };

    // --- 渲染 Instagram (正常页面 + 匿名墙 + 右上角User个人主页) ---
    const renderInstagramApp = (viewport) => {
        const isAnon = uiState.igMode === 'anon';
        const isProfile = uiState.igMode === 'profile';
        const userProf = localConfig.igUserProfile || {
            name: 'Me',
            handle: '@my_daily_log',
            bio: '✨ 记录碎片的私人空间',
            followers: '0',
            following: '0'
        };

        // 统一剥离评论回复关系（如 "A 回复 B"、"A to B"、"A reply to B"、"A -> B"、"A @B"）
        const splitReplyActors = (rawName) => {
            if (!rawName) return [];
            const stripped = String(rawName)
                .replace(/[（(]\s*(?:回复|replied\s+to|reply\s*to|to)\s+[^）)]+[）)]/gi, ' ')
                .trim();
            return stripped
                .split(/\s+(?:回复|replied\s+to|reply\s*to|to)\s+|\s*(?:->|→)\s*|\s+@/i)
                .map(s => s.replace(/^@+/, '').trim())
                .filter(Boolean);
        };
        const getPrimaryAuthor = (rawName) => splitReplyActors(rawName)[0] || String(rawName || '').trim();

        // 收集所有出现过的 NPC 名字展示在顶部快拍栏，方便点击改头像（自动剥离“A 回复 B / A to B”中的复合名字）
        const npcSet = new Set();
        const addCleanStoryNpc = (rawName) => {
            splitReplyActors(rawName).forEach(clean => {
                if (clean && !isInvalidContactName(clean, false)) npcSet.add(clean);
            });
        };
        const viewedStoryIds = Array.isArray(localConfig.igViewedStoryIds) ? localConfig.igViewedStoryIds : [];
        const getAuthorStories = (authorName) => {
            const list = runtimeDB.igStories || [];
            if (isUserSelfName(authorName)) {
                return list.filter(s => s.isMine || isUserSelfName(s.author));
            }
            return list.filter(s => s.author === authorName);
        };
        const getStoryRingStatus = (authorName) => {
            const list = getAuthorStories(authorName);
            if (list.length === 0) return 'none';
            const hasUnviewed = list.some(s => !viewedStoryIds.includes(s.id));
            return hasUnviewed ? 'unread' : 'viewed';
        };

        (runtimeDB.igStories || []).forEach(s => {
            if (s.author && !s.isMine && !isUserSelfName(s.author)) addCleanStoryNpc(s.author);
        });
        runtimeDB.igPosts.forEach(p => {
            if (p.author && !p.isMine && !isUserSelfName(p.author)) addCleanStoryNpc(p.author);
            p.comments.forEach(c => { if (c.author) addCleanStoryNpc(c.author); });
        });
        Object.keys(runtimeDB.snapThreads).forEach(n => addCleanStoryNpc(n));
        const storyNpcs = Array.from(npcSet)
            .filter(n => !isUserSelfName(n))
            .sort((a, b) => {
                const rank = (name) => {
                    const st = getStoryRingStatus(name);
                    return st === 'unread' ? 0 : (st === 'viewed' ? 1 : 2);
                };
                return rank(a) - rank(b);
            })
            .slice(0, 12);
        const myStoryStatus = getStoryRingStatus(userProf.name);

        const renderFloorDivider = (label, isNew = false) => `
            <div class="floor-divider ${isNew ? 'is-new' : ''}">
                <span class="floor-divider-line"></span>
                <span class="floor-divider-badge">${label}</span>
                <span class="floor-divider-line"></span>
            </div>
        `;

        const renderPostCardsList = (postsArray) => {
            const hasLatest = postsArray.some(p => p.isLatest);
            const hasOlder = postsArray.some(p => !p.isLatest);
            let shownNewHeader = false;
            let shownOldDivider = false;

            return postsArray.map(post => {
                let dividerPrefix = '';
                if (hasLatest && hasOlder) {
                    if (post.isLatest && !shownNewHeader) {
                        shownNewHeader = true;
                        dividerPrefix = renderFloorDivider('最新动态 · NEW', true);
                    } else if (!post.isLatest && !shownOldDivider) {
                        shownOldDivider = true;
                        dividerPrefix = renderFloorDivider('历史动态 · EARLIER', false);
                    }
                }

                const isLiked = localConfig.igLikedIds.includes(post.id);
                const likeNum = post.likes + (isLiked ? 1 : 0);
                const isPostMine = Boolean(post.isMine || isUserSelfName(post.author));
                const cleanIgText = (str) => String(str || '').replace(/^\s*(?:【(?:画面|配图|图片|照片|配字|配文|文案)】|\[(?:画面|配图|图片|照片|配字|配文|文案)\]|(?:画面|配图|照片|配文|配字)\s*\d*\s*[：:])\s*/gi, '').trim();
                const photoSegments = post.imgDesc.split('/').map(s => cleanIgText(s)).filter(Boolean);
                const totalPhotos = Math.max(1, photoSegments.length);
                const rawPhotoIdx = (uiState.igPostPhotoIdxMap && uiState.igPostPhotoIdxMap[post.id]) || 0;
                const curPhotoIdx = ((rawPhotoIdx % totalPhotos) + totalPhotos) % totalPhotos;
                const safePostIdAttr = String(post.id).replace(/"/g, '&quot;');
                const activeSlotHtml = renderGenImageSlot({
                    appType: 'ig',
                    slotId: `${post.id}_${curPhotoIdx}`,
                    author: post.author,
                    sceneText: photoSegments[curPhotoIdx] || cleanIgText(post.imgDesc),
                    isLatest: Boolean(post.isLatest),
                    badgeText: totalPhotos > 1 ? `${curPhotoIdx + 1}/${totalPhotos}` : ''
                });
                const carouselBarHtml = totalPhotos > 1 ? `
                    <div class="ig-carousel-controls">
                        <div class="ig-carousel-dots">
                            ${photoSegments.map((_, idx) => `<button class="ig-carousel-dot ${idx === curPhotoIdx ? 'active' : ''}" data-ig-slide-post="${safePostIdAttr}" data-ig-slide-total="${totalPhotos}" data-ig-slide-to="${idx}" title="切换到第 ${idx + 1} 张" aria-label="切换到第 ${idx + 1} 张"></button>`).join('')}
                        </div>
                    </div>
                ` : '';
                const photoSlotsHtml = `
                    <div data-ig-carousel-touch="${safePostIdAttr}" data-ig-slide-total="${totalPhotos}">
                        ${activeSlotHtml}
                    </div>
                    ${carouselBarHtml}
                `;
                const cleanCaption = cleanIgText(post.caption);

                const commentsHtml = post.comments.map(c => {
                    const baseAuthor = getPrimaryAuthor(c.author);
                    const isCommentMine = Boolean(c.isMine || isUserSelfName(baseAuthor));
                    const showCommentNew = Boolean(c.isLatest && !post.isLatest);
                    return `
                    <div class="ig-comment-row ${isCommentMine ? 'is-mine' : ''}" data-reply-comment-type="post" data-post-id="${post.id}" data-post-author="${post.author.replace(/"/g, '&quot;')}" data-comment-author="${baseAuthor.replace(/"/g, '&quot;')}" data-comment-text="${c.text.replace(/"/g, '&quot;')}" title="点击回复这条评论">
                        <span class="ig-comment-user">${c.author}${isCommentMine ? `<span class="me-role-pill">ME</span>` : ''}${showCommentNew ? `<span class="new-floor-pill">NEW</span>` : ''}</span><span>${c.text}</span>
                        <i class="fas fa-reply ig-comment-reply-icon"></i>
                    </div>
                `;
                }).join('');

                return `
                    ${dividerPrefix}
                    <div class="ig-post-card ${isPostMine ? 'is-mine' : ''}">
                        <div class="ig-post-header">
                            <div class="ig-post-author-wrap">
                                ${(() => {
                                    const st = getStoryRingStatus(post.author);
                                    const ringCls = st === 'unread' ? 'has-unread' : (st === 'viewed' ? 'has-viewed' : '');
                                    const safeAuthor = post.author.replace(/"/g, '&quot;');
                                    return `<div class="ig-post-avatar-trigger ${ringCls}" data-open-ig-story="${safeAuthor}" title="${st !== 'none' ? `点击查看 ${safeAuthor} 的限时快拍` : `点击查看或刷新 ${safeAuthor} 的限时快拍`}">${renderAvatarHtml(post.author)}</div>`;
                                })()}
                                <div>
                                    <div class="ig-post-author">${post.author}${isPostMine ? `<span class="me-role-pill">我的动态</span>` : ''}${post.isLatest ? `<span class="new-floor-pill">NEW</span>` : ''}</div>
                                    <div class="ig-post-loc">${post.location}</div>
                                </div>
                            </div>
                            <i class="fas fa-ellipsis" style="color:var(--ios-text-secondary);"></i>
                        </div>

                    <div class="gen-img-multi-stack">
                        ${photoSlotsHtml}
                    </div>

                    <div class="ig-post-actions">
                        <div class="ig-action-left">
                            <i class="fas fa-heart ig-icon-btn ${isLiked ? 'liked' : ''}" data-like-id="${post.id}"></i>
                            <i class="fas fa-comment ig-icon-btn" data-reply-post="${post.id}" data-reply-author="${post.author.replace(/"/g, '&quot;')}"></i>
                            <i class="fas fa-paper-plane ig-icon-btn ig-icon-static"></i>
                        </div>
                        <i class="fas fa-bookmark ig-icon-btn"></i>
                    </div>

                    <div class="ig-likes-count">${likeNum} 次赞</div>
                    ${cleanCaption ? `
                    <div class="ig-caption-box">
                        <span style="font-weight:700;margin-right:6px;">${post.author}</span>${cleanCaption}
                    </div>
                    ` : ''}
                    <div class="ig-comments-area">${commentsHtml}</div>
                    <div class="ig-time-label">${post.time}</div>
                </div>
            `;
            }).join('');
        };

        let feedHtml = '';
        if (isProfile) {
            const isMyPost = (author) => {
                const a = (author || '').trim().toLowerCase();
                const customName = (userProf.name || 'Me').trim().toLowerCase();
                return a === customName || a === 'me' || a === 'user' || a === '{{user}}' || a === '我';
            };
            const myPosts = runtimeDB.igPosts.filter(p => isMyPost(p.author));
            const liveFollowers = getIgLiveFollowers();
            const followingVal = getIgFollowing();
            const followerEvts = runtimeDB.igFollowerEvents || [];
            const lastFollowerEvt = followerEvts.length > 0 ? followerEvts[followerEvts.length - 1] : null;

            const editProfileHtml = uiState.igProfileEditOpen ? `
                <div style="margin-top:12px;padding:12px;border-radius:var(--radius-sm);background:var(--ios-bg-primary);border:1px solid var(--ios-border);">
                    <div class="modal-field-label">我的 IG 昵称（发帖时将使用该名称）</div>
                    <input class="modal-input" id="ig-prof-name-inp" value="${userProf.name.replace(/"/g, '&quot;')}" style="margin-bottom:8px;">
                    <div class="modal-field-label">账号 Handle</div>
                    <input class="modal-input" id="ig-prof-handle-inp" value="${(userProf.handle || '@my_daily_log').replace(/"/g, '&quot;')}" style="margin-bottom:8px;">
                    <div class="modal-field-label">个人简介 Bio</div>
                    <input class="modal-input" id="ig-prof-bio-inp" value="${userProf.bio.replace(/"/g, '&quot;')}" style="margin-bottom:8px;">
                    <div class="modal-field-label">关注数</div>
                    <input class="modal-input" id="ig-prof-following-inp" type="number" min="0" value="${followingVal}" style="margin-bottom:10px;">
                    <div style="display:flex;justify-content:flex-end;gap:8px;">
                        <button class="modal-btn cancel" id="ig-prof-cancel-btn" style="flex:0 0 auto;padding:5px 12px;font-size:12px;">取消</button>
                        <button class="modal-btn primary" id="ig-prof-save-btn" style="flex:0 0 auto;padding:5px 14px;font-size:12px;">保存资料</button>
                    </div>
                </div>
            ` : '';

            feedHtml = `
                <div style="padding:16px 14px;border-bottom:1px solid var(--ios-border);">
                    <div style="display:flex;align-items:center;gap:18px;">
                        <div class="ig-story-ring" style="padding:3px;flex-shrink:0;">
                            ${renderAvatarHtml(userProf.name, '', { editable: true })}
                        </div>
                        <div style="flex:1;display:flex;justify-content:space-around;text-align:center;">
                            <div>
                                <div style="font-size:16px;font-weight:800;">${myPosts.length}</div>
                                <div style="font-size:11px;color:var(--ios-text-secondary);">帖子</div>
                            </div>
                            <div>
                                <div style="font-size:16px;font-weight:800;">${liveFollowers}</div>
                                ${lastFollowerEvt ? `<div style="font-size:10px;font-weight:700;color:${lastFollowerEvt.delta > 0 ? 'var(--accent-green)' : 'var(--accent-red)'};" title="${String(lastFollowerEvt.reason || '').replace(/"/g, '&quot;')}">${lastFollowerEvt.delta > 0 ? '▲ +' : '▼ '}${lastFollowerEvt.delta}</div>` : ''}
                                <div style="font-size:11px;color:var(--ios-text-secondary);">粉丝</div>
                            </div>
                            <div>
                                <div style="font-size:16px;font-weight:800;">${followingVal}</div>
                                <div style="font-size:11px;color:var(--ios-text-secondary);">关注</div>
                            </div>
                        </div>
                    </div>
                    <div style="margin-top:12px;">
                        <div style="font-size:14px;font-weight:800;display:flex;align-items:center;gap:6px;">
                            <span>${userProf.name}</span>
                            <span style="font-size:11px;font-weight:500;color:var(--ios-text-secondary);">${userProf.handle || '@my_daily_log'}</span>
                        </div>
                        <div style="font-size:12.5px;color:var(--ios-text-primary);margin-top:4px;line-height:1.45;word-break:break-word;">${userProf.bio}</div>
                    </div>
                    <div style="display:flex;gap:8px;margin-top:12px;">
                        <button class="modal-btn cancel" id="ig-prof-edit-toggle" style="padding:6px 10px;font-size:12px;border-radius:8px;">编辑个人资料</button>
                        <button class="modal-btn primary" id="ig-prof-new-post" style="padding:6px 10px;font-size:12px;border-radius:8px;">+ 发布新动态</button>
                    </div>
                    ${editProfileHtml}
                </div>
                <div style="padding:8px 14px;font-size:11px;font-weight:700;color:var(--ios-text-secondary);border-bottom:1px solid var(--ios-border);display:flex;align-items:center;gap:6px;">
                    <i class="fas fa-table-cells"></i> <span>我的动态归档 (${myPosts.length})</span>
                </div>
                ${myPosts.length > 0 ? renderPostCardsList(myPosts) : `
                    <div style="padding:42px 20px;text-align:center;color:var(--ios-text-muted);font-size:12.5px;line-height:1.6;">
                        <i class="fas fa-camera" style="font-size:26px;margin-bottom:8px;display:block;opacity:0.5;"></i>
                        你还没有发布过个人动态<br>点击上方「+ 发布新动态」分享你的第一张照片吧！
                    </div>
                `}
            `;
        } else if (!isAnon) {
            feedHtml = runtimeDB.igPosts.length === 0 ? `
                <div style="padding:48px 20px;text-align:center;color:var(--ios-text-secondary);font-size:13px;line-height:1.6;">
                    <i class="fab fa-instagram" style="font-size:28px;margin-bottom:8px;display:block;opacity:0.45;"></i>
                    暂无动态内容<br>点击右上角「+」发布新动态，或点击刷新按钮获取动态
                </div>
            ` : renderPostCardsList(runtimeDB.igPosts);
        } else {
            feedHtml = runtimeDB.igAnons.length === 0 ? `
                <div style="padding:48px 20px;text-align:center;color:var(--ios-text-secondary);font-size:13px;line-height:1.6;">
                    <i class="fas fa-masks-theater" style="font-size:28px;margin-bottom:8px;display:block;opacity:0.45;"></i>
                    暂无匿名墙内容<br>点击右上角「+」投递匿名贴，或点击刷新按钮获取最新八卦
                </div>
            ` : (() => {
                const hasLatestAnon = runtimeDB.igAnons.some(a => a.isLatest);
                const hasOlderAnon = runtimeDB.igAnons.some(a => !a.isLatest);
                let shownNewAnonHeader = false;
                let shownOldAnonDivider = false;

                return runtimeDB.igAnons.map(anon => {
                    let anonDivider = '';
                    if (hasLatestAnon && hasOlderAnon) {
                        if (anon.isLatest && !shownNewAnonHeader) {
                            shownNewAnonHeader = true;
                            anonDivider = renderFloorDivider('最新树洞 · NEW', true);
                        } else if (!anon.isLatest && !shownOldAnonDivider) {
                            shownOldAnonDivider = true;
                            anonDivider = renderFloorDivider('历史树洞 · EARLIER', false);
                        }
                    }

                    const isUpvoted = localConfig.igLikedIds.includes(anon.id);
                    const upNum = anon.upvotes + (isUpvoted ? 1 : 0);
                    const isAnonMine = Boolean(anon.isMine);
                    const commentsHtml = anon.comments.map(c => {
                        const baseAlias = getPrimaryAuthor(c.alias);
                        const isCommentMine = Boolean(c.isMine);
                        const showAnonCommentNew = Boolean(c.isLatest && !anon.isLatest);
                        return `
                        <div class="ig-comment-row ${isCommentMine ? 'is-mine' : ''}" data-reply-comment-type="anon" data-post-id="${anon.id}" data-post-author="${anon.alias.replace(/"/g, '&quot;')}" data-comment-author="${baseAlias.replace(/"/g, '&quot;')}" data-comment-text="${c.text.replace(/"/g, '&quot;')}" title="点击回复这条匿名跟帖">
                            <span class="ig-comment-user" style="color:${isCommentMine ? 'var(--accent-blue)' : 'var(--ios-text-primary)'};">[${c.alias}]${isCommentMine ? `<span class="me-role-pill">我</span>` : ''}${showAnonCommentNew ? `<span class="new-floor-pill">NEW</span>` : ''}:</span><span>${c.text}</span>
                            <i class="fas fa-reply ig-comment-reply-icon"></i>
                        </div>
                    `;
                    }).join('');

                    return `
                        ${anonDivider}
                        <div class="anon-card ${isAnonMine ? 'is-mine' : ''}">
                            <div class="anon-header">
                                <div class="anon-mask-badge">
                                    <i class="fas fa-user-secret"></i>
                                    <span>${anon.alias}${isAnonMine ? `<span class="me-role-pill">我的匿名</span>` : ''}${anon.isLatest ? `<span class="new-floor-pill">NEW</span>` : ''}</span>
                                </div>
                                <span class="anon-tag-pill">${anon.tag}</span>
                            </div>
                        <div class="anon-body">${anon.content}</div>
                        <div class="anon-footer">
                            <div style="display:flex;gap:14px;">
                                <span style="cursor:pointer;" data-like-id="${anon.id}">
                                    <i class="${isUpvoted ? 'fas' : 'far'} fa-thumbs-up"></i> ${upNum}
                                </span>
                                <span style="cursor:pointer;" data-reply-anon="${anon.id}" data-reply-author="${anon.alias.replace(/"/g, '&quot;')}">
                                    <i class="far fa-comment-dots"></i> 跟帖 (${anon.comments.length})
                                </span>
                            </div>
                            <span>${anon.time}</span>
                        </div>
                        ${commentsHtml ? `<div style="margin-top:8px;padding-top:8px;border-top:1px dashed var(--ios-border);display:flex;flex-direction:column;gap:4px;">${commentsHtml}</div>` : ''}
                        </div>
                    `;
                }).join('');
            })();
        }

        // 发帖抽屉表单    
        const composeHtml = uiState.igComposeOpen ? `
            <div style="padding:12px 14px;border-bottom:1px solid var(--ios-border);background:var(--ios-bg-primary);">
                <div style="font-size:12px;font-weight:700;margin-bottom:6px;display:flex;align-items:center;gap:6px;">
                    <i class="fas ${isAnon ? 'fa-user-secret' : 'fa-camera'}"></i>
                    <span>${isAnon ? '发布匿名墙动态（将发送至酒馆楼层）' : '发布 Instagram 新图文（将发送至酒馆楼层）'}</span>
                </div>
                ${!isAnon
                    ? `<input class="modal-input" id="ig-new-imgdesc" placeholder="输入图片画面文字描述（如：在天台拍下的晚霞）..." style="margin-bottom:6px;">`
                    : `<input class="modal-input" id="ig-new-anonalias" value="${(localConfig.igAnonAlias || '匿名夜猫子').replace(/"/g, '&quot;')}" placeholder="你的匿名代号（如：匿名夜猫子）..." style="margin-bottom:6px;">`
                }
                <input class="modal-input" id="ig-new-caption" placeholder="${isAnon ? '输入你想匿名吐露的秘密或八卦...' : '输入配文与 #话题标签...'}" style="margin-bottom:8px;">
                <div style="display:flex;justify-content:flex-end;gap:8px;">
                    <button class="modal-btn cancel" id="ig-cancel-compose" style="flex:0 0 auto;padding:5px 12px;">取消</button>
                    <button class="modal-btn primary" id="ig-submit-compose" style="flex:0 0 auto;padding:5px 14px;">发布并触发剧情</button>
                </div>
            </div>
        ` : '';

        viewport.innerHTML = `
            <div class="ig-container ${isAnon ? 'anon-mode' : ''}">
                <div class="ig-navbar">
                    <div class="ig-nav-actions">
                        <div class="ig-nav-icon-btn" id="ig-back-home" title="返回主屏幕">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M15 19l-7-7 7-7"/>
                            </svg>
                        </div>
                    </div>
                    <div class="ig-brand">
                        <span>Instagram</span>
                    </div>
                    <div class="ig-nav-actions">
                        <div class="ig-nav-icon-btn ${uiState.igComposeOpen ? 'active' : ''}" id="ig-toggle-compose" title="发动态">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                                <rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/>
                                <path d="M12 8v8M8 12h8"/>
                            </svg>
                        </div>
                        <div class="ig-nav-icon-btn" id="ig-ask-ai-feed" title="刷新动态">
                            <i class="fas fa-wand-magic-sparkles" style="font-size:17px;line-height:1;"></i>
                        </div>
                        <div class="ig-nav-icon-btn ${isProfile ? 'active' : ''}" id="ig-open-user-profile" title="我的个人主页">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                                <circle cx="12" cy="12" r="9"/>
                                <circle cx="12" cy="9.5" r="2.8"/>
                                <path d="M6.8 18.2c1.4-2.1 3.1-3.1 5.2-3.1s3.8 1 5.2 3.1"/>
                            </svg>
                        </div>
                    </div>
                </div>

                ${!isAnon && !isProfile ? `
                    <div class="ig-stories-strip">
                        <div class="ig-story-item clickable" id="ig-my-story-item" title="${myStoryStatus !== 'none' ? '点击查看我的快拍' : '点击发布我的 24 小时快拍'}">
                            <div class="ig-story-ring ${myStoryStatus === 'none' ? 'no-story' : (myStoryStatus === 'viewed' ? 'viewed' : '')}">
                                ${renderAvatarHtml(userProf.name)}
                                <span class="ig-story-add-badge" id="ig-open-story-compose" title="发布新的 24 小时快拍"><i class="fas fa-plus"></i></span>
                            </div>
                            <span class="ig-story-name">你的快拍</span>
                        </div>
                        ${storyNpcs.map(n => {
                            const st = getStoryRingStatus(n);
                            const ringCls = st === 'unread' ? '' : (st === 'viewed' ? 'viewed' : 'no-story');
                            const safeName = n.replace(/"/g, '&quot;');
                            return `
                            <div class="ig-story-item clickable" data-open-ig-story="${safeName}" title="${st !== 'none' ? `点击查看 ${safeName} 的限时快拍` : `${safeName} 暂无快拍，点击可查看或刷新`}">
                                <div class="ig-story-ring ${ringCls}">${renderAvatarHtml(n)}</div>
                                <span class="ig-story-name">${n}</span>
                            </div>
                            `;
                        }).join('')}
                    </div>
                ` : ''}

                ${uiState.igStoryComposeOpen && !isAnon && !isProfile ? `
                    <div style="padding:12px 14px;border-bottom:1px solid var(--ios-border);background:var(--ios-bg-primary);">
                        <div style="font-size:12px;font-weight:700;margin-bottom:6px;display:flex;align-items:center;justify-content:space-between;">
                            <span><i class="fas fa-circle-plus" style="color:#dc2743;"></i> 发布 24 小时限时快拍 (Story)</span>
                            <span id="ig-cancel-story-compose" style="cursor:pointer;color:var(--ios-text-secondary);font-weight:600;">收起 ✕</span>
                        </div>
                        <input class="modal-input" id="ig-story-imgdesc" placeholder="描述快拍画面（如：刚点的冰美式与窗外晚霞）..." style="margin-bottom:6px;">
                        <div style="display:flex;gap:6px;align-items:center;">
                            <input class="modal-input" id="ig-story-caption" placeholder="贴纸或短配文（选填，如：📍Downtown · 今日份续命）..." style="flex:1;">
                            <button class="composer-send-btn" id="ig-submit-story-compose" style="background:var(--ig-gradient);flex-shrink:0;padding:8px 14px;">发布快拍</button>
                        </div>
                    </div>
                ` : ''}

                ${composeHtml}

                <div class="scroll-y">${feedHtml}</div>

                ${uiState.igActiveCommentTarget ? `
                <div class="bottom-composer">
                    ${isAnon ? `<input class="composer-input" id="ig-anon-alias-bar" value="${(localConfig.igAnonAlias || '匿名夜猫子').replace(/"/g, '&quot;')}" placeholder="匿名马甲" title="你在匿名墙使用的匿名名字" style="flex:0 0 88px;padding:8px 10px;font-size:11.5px;text-align:center;">` : ''}
                    <input class="composer-input" id="ig-comment-input" placeholder="${
                        uiState.igActiveCommentTarget.commentAuthor
                            ? `回复 @${uiState.igActiveCommentTarget.commentAuthor}: “${uiState.igActiveCommentTarget.commentText.substring(0, 12)}...”`
                            : `评论 ${uiState.igActiveCommentTarget.author} 的动态 (${uiState.igActiveCommentTarget.id})...`
                    }">
                    <button class="modal-btn cancel" id="ig-cancel-reply-target" style="flex:0 0 auto;padding:6px 10px;font-size:11px;border-radius:999px;">取消</button>
                    <button class="composer-send-btn send-plane" id="ig-comment-send" title="发送" aria-label="发送"><i class="fas fa-paper-plane"></i></button>
                </div>
                ` : ''}

                <div class="ig-bottom-tabbar">
                    <button class="ig-tab-icon-btn ${!isAnon && !isProfile ? 'active' : ''}" data-ig-mode="feed" title="日常动态">
                        <i class="fas fa-house"></i>
                        <span class="ig-tab-dot"></span>
                    </button>
                    <button class="ig-tab-icon-btn ${isAnon ? 'active' : ''}" data-ig-mode="anon" title="匿名墙">
                        <i class="fas fa-masks-theater"></i>
                        <span class="ig-tab-dot"></span>
                    </button>
                </div>
            </div>
        `;  

        // 事件绑定
        viewport.querySelector('#ig-back-home')?.addEventListener('click', () => {
            uiState.currentApp = 'home';
            renderCurrentApp();
        });

        viewport.querySelectorAll('[data-ig-mode]').forEach(btn => {
            btn.addEventListener('click', () => {
                uiState.igMode = btn.getAttribute('data-ig-mode');
                uiState.igActiveCommentTarget = null;
                renderCurrentApp();
            });
        });

        viewport.querySelector('#ig-toggle-compose')?.addEventListener('click', () => {
            uiState.igComposeOpen = !uiState.igComposeOpen;
            renderCurrentApp();
        });

        viewport.querySelector('#ig-open-user-profile')?.addEventListener('click', () => {
            uiState.igMode = uiState.igMode === 'profile' ? 'feed' : 'profile';
            uiState.igActiveCommentTarget = null;
            renderCurrentApp();
        });

        viewport.querySelector('#ig-prof-edit-toggle')?.addEventListener('click', () => {
            uiState.igProfileEditOpen = !uiState.igProfileEditOpen;
            renderCurrentApp();
        });

        viewport.querySelector('#ig-prof-cancel-btn')?.addEventListener('click', () => {
            uiState.igProfileEditOpen = false;
            renderCurrentApp();
        });

        viewport.querySelector('#ig-prof-save-btn')?.addEventListener('click', () => {
            const newName = viewport.querySelector('#ig-prof-name-inp')?.value.trim() || 'Me';
            const newHandle = viewport.querySelector('#ig-prof-handle-inp')?.value.trim() || '@my_daily_log';
            const newBio = viewport.querySelector('#ig-prof-bio-inp')?.value.trim() || '';
            const newFollowing = String(Math.max(0, toIgInt(viewport.querySelector('#ig-prof-following-inp')?.value)));
            localConfig.igUserProfile = Object.assign({}, userProf, {
                name: newName,
                handle: newHandle,
                bio: newBio,
                following: newFollowing
            });
            saveLocalConfig();
            uiState.igProfileEditOpen = false;
            notifyIsland('已保存个人主页资料');
            renderCurrentApp();
        });

        viewport.querySelector('#ig-prof-new-post')?.addEventListener('click', () => {
            uiState.igComposeOpen = true;
            renderCurrentApp();
        });

        viewport.querySelector('#ig-cancel-compose')?.addEventListener('click', () => {
            uiState.igComposeOpen = false;
            renderCurrentApp();
        });

        viewport.querySelector('#ig-submit-compose')?.addEventListener('click', () => {
            const cap = viewport.querySelector('#ig-new-caption')?.value.trim();
            if (!cap) return notifyIsland('请输入内容后再发布');
            if (!isAnon) {
                const imgDesc = viewport.querySelector('#ig-new-imgdesc')?.value.trim() || '一张精心构图的日常照片';
                const myAuthorName = (localConfig.igUserProfile && localConfig.igUserProfile.name) ? localConfig.igUserProfile.name : 'Me';
                const newPostId = makeStoryTimeIgId('p', runtimeDB.igPosts);
                runtimeDB.igPosts.unshift({
                    id: newPostId,
                    rawId: newPostId,
                    author: myAuthorName,
                    location: 'My Space',
                    imgDesc: imgDesc,
                    caption: cap,
                    likes: 1,
                    time: 'JUST NOW',
                    isMine: true,
                    isLatest: true,
                    comments: []
                });
                uiState.igComposeOpen = false;
                renderCurrentApp();
                const userBlock = `<ig_data>\n[MyPost|${newPostId}|${myAuthorName}|My Space|${imgDesc}|${cap}|1|JUST NOW]\n[MyProfile|${myAuthorName}|${getIgLiveFollowers()}|${getIgFollowing()}]\n</ig_data>`;
                sendToTavernChat(`【Instagram】我（${myAuthorName}）发布了一条新的 Instagram 动态：\n${userBlock}`, '正在发布 IG 动态...');
            } else {
                const aliasVal = viewport.querySelector('#ig-new-anonalias')?.value.trim() || localConfig.igAnonAlias || '匿名夜猫子';
                localConfig.igAnonAlias = aliasVal;
                saveLocalConfig();
                const newAnonId = makeStoryTimeIgId('a', runtimeDB.igAnons);
                runtimeDB.igAnons.unshift({
                    id: newAnonId,
                    rawId: newAnonId,
                    alias: aliasVal,
                    content: cap,
                    tag: '#匿名树洞',
                    upvotes: 1,
                    time: 'JUST NOW',
                    isMine: true,
                    isLatest: true,
                    comments: []
                });
                uiState.igComposeOpen = false;
                renderCurrentApp();
                const userAnonBlock = `<ig_data>\n[MyAnon|${newAnonId}|${aliasVal}|${cap}|#匿名树洞|1|JUST NOW]\n</ig_data>`;
                sendToTavernChat(`【Instagram 匿名墙】我使用匿名代号「${aliasVal}」在匿名树洞发布了一条新帖子：\n${userAnonBlock}`, `正以「${aliasVal}」投递匿名树洞...`);
            }
        });

        viewport.querySelector('#ig-ask-ai-feed')?.addEventListener('click', () => {
            if (isAnon) {
                sendToTavernChat('【Instagram 匿名墙】我打开手机刷了刷最新的 Instagram 匿名墙八卦。', '正在刷新匿名墙...');
            } else {
                sendToTavernChat('【Instagram】我打开手机查看最新的 Instagram 动态、限时快拍（Stories）和匿名墙。', '正在刷新 IG 动态与快拍...');
            }
        });

        // 顶部快拍栏与帖子头像点击查看 Story
        viewport.querySelector('#ig-open-story-compose')?.addEventListener('click', (e) => {
            e.stopPropagation();
            uiState.igStoryComposeOpen = !uiState.igStoryComposeOpen;
            uiState.igComposeOpen = false;
            renderCurrentApp();
            if (uiState.igStoryComposeOpen) shadow.getElementById('ig-story-imgdesc')?.focus();
        });

        viewport.querySelector('#ig-my-story-item')?.addEventListener('click', (e) => {
            if (e.target.closest('#ig-open-story-compose')) return;
            const myStories = getAuthorStories(userProf.name);
            if (myStories.length > 0) {
                uiState.igActiveStoryAuthor = userProf.name;
                uiState.igActiveStoryIdx = 0;
                renderActiveModals();
            } else {
                uiState.igStoryComposeOpen = true;
                uiState.igComposeOpen = false;
                renderCurrentApp();
                shadow.getElementById('ig-story-imgdesc')?.focus();
            }
        });

        viewport.querySelector('#ig-cancel-story-compose')?.addEventListener('click', () => {
            uiState.igStoryComposeOpen = false;
            renderCurrentApp();
        });

        const handleSubmitMyStory = () => {
            const imgDesc = viewport.querySelector('#ig-story-imgdesc')?.value.trim();
            const cap = viewport.querySelector('#ig-story-caption')?.value.trim() || '';
            if (!imgDesc) return notifyIsland('请先输入快拍画面描述');
            const myAuthorName = (localConfig.igUserProfile && localConfig.igUserProfile.name) ? localConfig.igUserProfile.name : 'Me';
            if (!Array.isArray(runtimeDB.igStories)) runtimeDB.igStories = [];
            const newStoryId = makeStoryTimeIgId('s', runtimeDB.igStories);
            runtimeDB.igStories.push({
                id: newStoryId,
                rawId: newStoryId,
                author: myAuthorName,
                imgDesc,
                caption: cap,
                time: 'JUST NOW',
                isMine: true,
                isLatest: true
            });
            uiState.igStoryComposeOpen = false;
            renderCurrentApp();
            const storyBlock = `<ig_data>\n[MyStory|${newStoryId}|${myAuthorName}|${imgDesc}|${cap}|JUST NOW]\n</ig_data>`;
            sendToTavernChat(`【Instagram 快拍】我（${myAuthorName}）发布了一条 24 小时限时快拍（Story）：\n${storyBlock}`, '正在发布 IG 限时快拍...');
        };
        viewport.querySelector('#ig-submit-story-compose')?.addEventListener('click', handleSubmitMyStory);
        viewport.querySelector('#ig-story-imgdesc')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') handleSubmitMyStory();
        });
        viewport.querySelector('#ig-story-caption')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') handleSubmitMyStory();
        });

        viewport.querySelectorAll('[data-open-ig-story]').forEach(el => {
            el.addEventListener('click', (e) => {
                e.stopPropagation();
                const author = el.getAttribute('data-open-ig-story');
                if (!author) return;
                uiState.igActiveStoryAuthor = author;
                const list = getAuthorStories(author);
                const firstUnviewedIdx = list.findIndex(s => !viewedStoryIds.includes(s.id));
                uiState.igActiveStoryIdx = firstUnviewedIdx >= 0 ? firstUnviewedIdx : 0;
                renderActiveModals();
            });
        });

        // IG 多图帖子底部圆点指示器与触控左右轻扫切换
        const switchIgPostPhoto = (postId, totalCount, nextIdx) => {
            if (!postId || totalCount <= 1) return;
            if (!uiState.igPostPhotoIdxMap || typeof uiState.igPostPhotoIdxMap !== 'object') {
                uiState.igPostPhotoIdxMap = {};
            }
            uiState.igPostPhotoIdxMap[postId] = ((nextIdx % totalCount) + totalCount) % totalCount;
            renderCurrentApp();
        };

        viewport.querySelectorAll('[data-ig-slide-post][data-ig-slide-to]').forEach(dot => {
            dot.addEventListener('click', (e) => {
                e.stopPropagation();
                const pid = dot.getAttribute('data-ig-slide-post');
                const total = parseInt(dot.getAttribute('data-ig-slide-total'), 10) || 1;
                const toIdx = parseInt(dot.getAttribute('data-ig-slide-to'), 10) || 0;
                switchIgPostPhoto(pid, total, toIdx);
            });
        });

        viewport.querySelectorAll('[data-ig-carousel-touch]').forEach(box => {
            const total = parseInt(box.getAttribute('data-ig-slide-total'), 10) || 1;
            if (total <= 1) return;
            let swipeStartX = 0;
            let swipeStartY = 0;
            box.addEventListener('touchstart', (e) => {
                if (!e.touches || !e.touches[0]) return;
                swipeStartX = e.touches[0].clientX;
                swipeStartY = e.touches[0].clientY;
            }, { passive: true });
            box.addEventListener('touchend', (e) => {
                if (!e.changedTouches || !e.changedTouches[0]) return;
                const dx = e.changedTouches[0].clientX - swipeStartX;
                const dy = e.changedTouches[0].clientY - swipeStartY;
                if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.2) {
                    const pid = box.getAttribute('data-ig-carousel-touch');
                    const cur = (uiState.igPostPhotoIdxMap && uiState.igPostPhotoIdxMap[pid]) || 0;
                    switchIgPostPhoto(pid, total, cur + (dx < 0 ? 1 : -1));
                }
            }, { passive: true });
        });

        viewport.querySelectorAll('[data-like-id]').forEach(el => { 
            el.addEventListener('click', () => {   
                const id = el.getAttribute('data-like-id');   
                const idx = localConfig.igLikedIds.indexOf(id); 
                if (idx >= 0) localConfig.igLikedIds.splice(idx, 1);    
                else localConfig.igLikedIds.push(id);    
                saveLocalConfig();    
                renderCurrentApp();
            }); 
        });   

        viewport.querySelectorAll('[data-share-post]').forEach(el => {
            el.addEventListener('click', () => {
                const author = el.getAttribute('data-share-author') || '好友';
                // 转发按钮仅作图标展示，点击无效果
            });
        });

        viewport.querySelectorAll('[data-reply-post]').forEach(el => {
            el.addEventListener('click', () => {
                uiState.igActiveCommentTarget = {
                    type: 'post',
                    id: el.getAttribute('data-reply-post'),
                    author: el.getAttribute('data-reply-author')
                };
                renderCurrentApp();
                shadow.getElementById('ig-comment-input')?.focus();
            });
        });

        viewport.querySelectorAll('[data-reply-anon]').forEach(el => {
            el.addEventListener('click', () => {
                uiState.igActiveCommentTarget = {
                    type: 'anon',
                    id: el.getAttribute('data-reply-anon'),
                    author: el.getAttribute('data-reply-author')
                };
                renderCurrentApp();
                shadow.getElementById('ig-comment-input')?.focus();
            });
        });

        viewport.querySelectorAll('[data-reply-comment-type]').forEach(row => {
            row.addEventListener('click', (e) => {
                if (e.target.closest('[data-npc-avatar]')) return;
                uiState.igActiveCommentTarget = {
                    type: row.getAttribute('data-reply-comment-type') === 'anon' ? 'anon_comment' : 'post_comment',
                    id: row.getAttribute('data-post-id'),
                    author: row.getAttribute('data-post-author'),
                    commentAuthor: row.getAttribute('data-comment-author'),
                    commentText: row.getAttribute('data-comment-text') || ''
                };
                renderCurrentApp();
                shadow.getElementById('ig-comment-input')?.focus();
            });
        });

        viewport.querySelector('#ig-cancel-reply-target')?.addEventListener('click', () => {
            uiState.igActiveCommentTarget = null;
            renderCurrentApp();
        });

        const handleIgCommentSend = () => {  
            const input = viewport.querySelector('#ig-comment-input'); 
            const val = input?.value.trim();  
            if (!val) return;
            const aliasBar = viewport.querySelector('#ig-anon-alias-bar');
            const myAnonAlias = (aliasBar && aliasBar.value.trim()) ? aliasBar.value.trim() : (localConfig.igAnonAlias || '匿名夜猫子');    
            const myAuthorName = (localConfig.igUserProfile && localConfig.igUserProfile.name) ? localConfig.igUserProfile.name : 'Me';
            if (isAnon) {
                localConfig.igAnonAlias = myAnonAlias;    
                saveLocalConfig();   
            }
            input.value = '';    
            const target = uiState.igActiveCommentTarget;
            uiState.igActiveCommentTarget = null;

            const formatSnippet = (txt) => {
                const clean = String(txt || '').replace(/\s+/g, ' ').trim();
                return clean ? `，内容摘录：“${clean.slice(0, 22)}${clean.length > 22 ? '...' : ''}”` : '';
            };

            if (target && target.type === 'post_comment') {
                const replyAuthorLabel = `${myAuthorName} 回复 ${target.commentAuthor}`;
                const postObj = runtimeDB.igPosts.find(p => p.id === target.id);
                if (postObj) postObj.comments.push({ author: replyAuthorLabel, text: val, isMine: true });
                const postExcerpt = postObj ? formatSnippet(postObj.caption || postObj.imgDesc) : '';
                renderCurrentApp();
                const block = `<ig_data>\n[MyComment|${target.id}|${replyAuthorLabel}|${val}]\n</ig_data>`;
                sendToTavernChat(`【Instagram】我在 ${target.author} 的帖子（${target.id}${postExcerpt}）下回复了 ${target.commentAuthor} 的评论（原评论：“${target.commentText}”）：\n${block}`, `已回复 ${target.commentAuthor} 的评论...`);
            } else if (target && target.type === 'anon_comment') {
                const replyAliasLabel = `${myAnonAlias} 回复 ${target.commentAuthor}`;
                const anonObj = runtimeDB.igAnons.find(a => a.id === target.id);
                if (anonObj) anonObj.comments.push({ alias: replyAliasLabel, text: val, isMine: true });
                const anonExcerpt = anonObj ? formatSnippet(anonObj.content) : '';
                renderCurrentApp();
                const block = `<ig_data>\n[MyAnonComment|${target.id}|${replyAliasLabel}|${val}]\n</ig_data>`;
                sendToTavernChat(`【Instagram 匿名墙】我使用匿名代号「${myAnonAlias}」在「${target.author}」的匿名贴（${target.id}${anonExcerpt}）下匿名回复了「${target.commentAuthor}」的跟帖（原跟帖：“${target.commentText}”）：\n${block}`, `已以「${myAnonAlias}」匿名回复...`);
            } else if (target && target.type === 'post') {
                const postObj = runtimeDB.igPosts.find(p => p.id === target.id);
                if (postObj) postObj.comments.push({ author: myAuthorName, text: val, isMine: true });
                const postExcerpt = postObj ? formatSnippet(postObj.caption || postObj.imgDesc) : '';
                renderCurrentApp();
                const block = `<ig_data>\n[MyComment|${target.id}|${myAuthorName}|${val}]\n</ig_data>`;
                sendToTavernChat(`【Instagram】我在 ${target.author} 的帖子（${target.id}${postExcerpt}）下发表了评论：\n${block}`, '评论已发送至楼层...');
            } else if (target && target.type === 'anon') {
                const anonObj = runtimeDB.igAnons.find(a => a.id === target.id);
                if (anonObj) anonObj.comments.push({ alias: myAnonAlias, text: val, isMine: true });
                const anonExcerpt = anonObj ? formatSnippet(anonObj.content) : '';
                renderCurrentApp();
                const block = `<ig_data>\n[MyAnonComment|${target.id}|${myAnonAlias}|${val}]\n</ig_data>`;
                sendToTavernChat(`【Instagram 匿名墙】我使用匿名代号「${myAnonAlias}」在「${target.author}」的匿名贴（${target.id}${anonExcerpt}）下匿名跟帖：\n${block}`, `已以「${myAnonAlias}」匿名跟帖...`);
            } else if (isAnon) {
                const firstAnon = runtimeDB.igAnons[0];
                if (firstAnon) {
                    firstAnon.comments.push({ alias: myAnonAlias, text: val, isMine: true });
                    renderCurrentApp();
                    const block = `<ig_data>\n[MyAnonComment|${firstAnon.id}|${myAnonAlias}|${val}]\n</ig_data>`;
                    sendToTavernChat(`【Instagram 匿名墙】我使用匿名代号「${myAnonAlias}」在「${firstAnon.alias}」的匿名贴（${firstAnon.id}${formatSnippet(firstAnon.content)}）下匿名跟帖：\n${block}`, `已以「${myAnonAlias}」匿名跟帖...`);
                } else {
                    renderCurrentApp();
                    const newId = makeStoryTimeIgId('a', runtimeDB.igAnons);
                    const block = `<ig_data>\n[MyAnon|${newId}|${myAnonAlias}|${val}|#匿名树洞|1|JUST NOW]\n</ig_data>`;
                    sendToTavernChat(`【Instagram 匿名墙】我使用匿名代号「${myAnonAlias}」在匿名树洞发言：\n${block}`, `已以「${myAnonAlias}」发送...`);
                }
            } else {
                const firstPost = runtimeDB.igPosts[0];
                const postId = firstPost ? firstPost.id : makeStoryTimeIgId('p', runtimeDB.igPosts);
                if (firstPost) firstPost.comments.push({ author: myAuthorName, text: val, isMine: true });
                renderCurrentApp();
                const block = `<ig_data>\n[MyComment|${postId}|${myAuthorName}|${val}]\n</ig_data>`;
                sendToTavernChat(`【Instagram】我在 Instagram 上互动留言：\n${block}`, '已发送至楼层...');
            }
        };

        viewport.querySelector('#ig-comment-send')?.addEventListener('click', handleIgCommentSend);
        viewport.querySelector('#ig-comment-input')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') handleIgCommentSend();
        });
    };

    // 获取 Snapchat 好友备注名称 
    const getSnapNote = (name) => {    
        const notes = localConfig.snapFriendNotes || {}; 
        return (notes[name] || '').trim();  
    };
    // 获取电话联系人自定义备注（由 User 在电话 App 中点击名字设置）
    const getPhoneNote = (name) => {
        const notes = localConfig.phoneContactNotes || {};
        return (notes[name] || '').trim();
    };
    const getPhoneDisplayName = (name) => getPhoneNote(name) || name;

    const getSnapDisplayName = (name) => { 
        const note = getSnapNote(name);  
        return note || name;  
    };

    // 解析 Snapchat 快拍的画面与配文（去除【画面】【配图】【配字】【配文】等标签，配文直接显示在图片框下方）
    const parseSnapContent = (raw) => {
        const str = String(raw || '').trim();
        let scene = str;
        let caption = '';
        const tagMatch = str.match(/^(?:【(?:画面|配图|图片|照片)】|\[(?:画面|配图|图片|照片)\])?\s*([\s\S]*?)\s*(?:【(?:配字|配文|文案|文字)】|\[(?:配字|配文|文案|文字)\])\s*([\s\S]*)$/i);
        if (tagMatch) {
            scene = tagMatch[1].trim();
            caption = tagMatch[2].trim();
        } else if (str.includes(' / ')) {
            const parts = str.split(' / ').map(s => s.trim()).filter(Boolean);
            scene = parts[0] || '';
            caption = parts.slice(1).join(' / ');
        }
        scene = scene.replace(/^(?:【(?:画面|配图|图片|照片)】|\[(?:画面|配图|图片|照片)\]|(?:画面|配图|图片|照片)\s*[：:])\s*/i, '').trim();
        caption = caption.replace(/^(?:【(?:配字|配文|文案|文字)】|\[(?:配字|配文|文案|文字)\]|(?:配字|配文|文案|文字)\s*[：:])\s*/i, '').trim();
        return { scene, caption };
    };

    const renderSnapMediaHtml = (raw, meta = {}) => {
        const { scene, caption } = parseSnapContent(raw);
        const slotHtml = renderGenImageSlot({
            appType: 'snap',
            slotId: meta.id || ('snap_' + hashImgString(scene)),
            author: meta.author || '',
            sceneText: scene,
            isLatest: Boolean(meta.isLatest)
        });
        return `
            <div style="margin-top:4px;">${slotHtml}</div>
            ${caption ? `<div class="snap-msg-body" style="margin-top:6px;">${caption}</div>` : ''}
        `;
    };

    // 语音消息解析、波形生成与播放控制（适配 Snapchat Voice Note 与 Telegram 群语音）
    const estimateVoiceSeconds = (text) => {
        const clean = String(text || '').replace(/\s+/g, '').trim();
        if (!clean) return 3;
        return Math.max(2, Math.min(59, Math.ceil(clean.length / 4.5)));
    };
    const formatVoiceDuration = (sec) => {
        const s = Math.max(1, Math.min(599, Math.round(Number(sec) || 3)));
        const m = Math.floor(s / 60);
        const r = s % 60;
        return `${m}:${String(r).padStart(2, '0')}`;
    };
    const parseDurationToSec = (str) => {
        const s = String(str || '').trim();
        const mmss = s.match(/^(\d{1,2})\s*[:：]\s*(\d{1,2})$/);
        if (mmss) return Math.max(1, parseInt(mmss[1], 10) * 60 + parseInt(mmss[2], 10));
        const secOnly = s.match(/^(\d{1,3})\s*(?:["”'’s秒]|sec)$/i);
        if (secOnly) return Math.max(1, parseInt(secOnly[1], 10));
        return 0;
    };
    const stripVoiceTagPrefix = (s) => String(s || '')
        .replace(/^(?:【(?:语音|声音|语气|环境音|背景音|内容|转写|台词)】|\[(?:语音|声音|语气|环境音|背景音|内容|转写|台词)\]|(?:语音|声音|语气|环境音|背景音|内容)\s*[：:])\s*/i, '')
        .trim();

    const parseVoiceContent = (raw) => {
        const str = String(raw || '').trim();
        const parts = str.split(/\s*[\/／]\s*/).map(s => s.trim()).filter(Boolean);
        let durationSec = 0;
        let tone = '';
        let text = '';
        if (parts.length >= 3) {
            durationSec = parseDurationToSec(parts[0]);
            if (durationSec > 0) {
                tone = stripVoiceTagPrefix(parts[1]);
                text = stripVoiceTagPrefix(parts.slice(2).join(' / '));
            } else {
                tone = stripVoiceTagPrefix(parts[0]);
                text = stripVoiceTagPrefix(parts.slice(1).join(' / '));
            }
        } else if (parts.length === 2) {
            durationSec = parseDurationToSec(parts[0]);
            if (durationSec > 0) {
                text = stripVoiceTagPrefix(parts[1]);
            } else {
                tone = stripVoiceTagPrefix(parts[0]);
                text = stripVoiceTagPrefix(parts[1]);
            }
        } else {
            text = stripVoiceTagPrefix(str);
        }
        if (!durationSec) durationSec = estimateVoiceSeconds(text || str);
        return {
            duration: formatVoiceDuration(durationSec),
            durationSec,
            tone,
            text: text || str
        };
    };

    const getVoiceWaveHeights = (seedStr, count = 18) => {
        const s = String(seedStr || 'voice');
        let h = 2166136261;
        for (let i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        const heights = [];
        for (let i = 0; i < count; i++) {
            h ^= (i + 1) * 2654435761;
            h = Math.imul(h, 16777619);
            heights.push(26 + (Math.abs(h) % 72));
        }
        return heights;
    };

    let activeVoiceTimer = null;
    let activeVoicePlay = { id: null, progress: 0, durationSec: 5 };

    const updateVoiceWidgetDom = (msgId) => {
        shadow.querySelectorAll('[data-voice-box]').forEach(box => {
            if (box.getAttribute('data-voice-box') !== msgId) return;
            const isPlaying = activeVoicePlay.id === msgId;
            const progress = isPlaying ? activeVoicePlay.progress : 0;
            const speed = (uiState.voiceSpeedMap && uiState.voiceSpeedMap[msgId]) || 1;
            const isExpanded = (uiState.voiceTranscriptOpenIds || []).includes(msgId);
            const durSec = parseInt(box.getAttribute('data-voice-sec'), 10) || 5;
            const totalDurStr = formatVoiceDuration(durSec);

            box.classList.toggle('is-playing', isPlaying);
            const playIcon = box.querySelector('[data-voice-play] i');
            if (playIcon) playIcon.className = isPlaying ? 'fas fa-pause' : 'fas fa-play';

            const bars = box.querySelectorAll('[data-voice-bar-idx]');
            const litCount = isPlaying ? Math.max(1, Math.ceil(progress * bars.length)) : 0;
            bars.forEach((bar, idx) => {
                bar.classList.toggle('played', idx < litCount);
                bar.classList.toggle('active-pulse', isPlaying && idx === litCount - 1);
            });

            const durEl = box.querySelector('[data-voice-dur-label]');
            if (durEl) {
                durEl.textContent = isPlaying
                    ? `${formatVoiceDuration(Math.min(durSec, Math.floor(progress * durSec)))} / ${totalDurStr}`
                    : totalDurStr;
            }

            const speedEl = box.querySelector('[data-voice-speed]');
            if (speedEl) speedEl.textContent = `${speed}x`;

            const transBtn = box.querySelector('[data-voice-transcribe]');
            if (transBtn) transBtn.classList.toggle('active', isExpanded);

            const transBox = box.querySelector('[data-voice-transcript-body]');
            if (transBox) transBox.classList.toggle('collapsed', !isExpanded);

            const dotEl = box.querySelector('[data-voice-unread-dot]');
            if (dotEl) {
                const appKind = box.getAttribute('data-voice-app');
                const list = appKind === 'tg' ? (localConfig.tgListenedVoiceIds || []) : (localConfig.snapListenedVoiceIds || []);
                dotEl.classList.toggle('listened', list.includes(msgId));
            }
        });
    };

    const stopActiveVoicePlayback = (syncDom = true) => {
        if (activeVoiceTimer) {
            clearInterval(activeVoiceTimer);
            activeVoiceTimer = null;
        }
        const prevId = activeVoicePlay.id;
        activeVoicePlay = { id: null, progress: 0, durationSec: 5 };
        if (syncDom && prevId) updateVoiceWidgetDom(prevId);
    };

    const bindVoiceInteractions = (containerEl, appKind) => {
        if (!containerEl) return;
        containerEl.querySelectorAll('[data-voice-play]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const box = btn.closest('[data-voice-box]');
                if (!box) return;
                const msgId = box.getAttribute('data-voice-box');
                const durSec = parseInt(box.getAttribute('data-voice-sec'), 10) || 5;
                if (activeVoicePlay.id === msgId) {
                    stopActiveVoicePlayback(true);
                    return;
                }
                stopActiveVoicePlayback(true);
                const listKey = appKind === 'tg' ? 'tgListenedVoiceIds' : 'snapListenedVoiceIds';
                if (!Array.isArray(localConfig[listKey])) localConfig[listKey] = [];
                if (!localConfig[listKey].includes(msgId)) {
                    localConfig[listKey].push(msgId);
                    saveLocalConfig();
                }
                if (!Array.isArray(uiState.voiceTranscriptOpenIds)) uiState.voiceTranscriptOpenIds = [];
                if (!uiState.voiceTranscriptOpenIds.includes(msgId)) {
                    uiState.voiceTranscriptOpenIds.push(msgId);
                }
                activeVoicePlay = { id: msgId, progress: 0.04, durationSec: durSec };
                updateVoiceWidgetDom(msgId);

                const stepMs = 120;
                activeVoiceTimer = setInterval(() => {
                    if (activeVoicePlay.id !== msgId) {
                        clearInterval(activeVoiceTimer);
                        activeVoiceTimer = null;
                        return;
                    }
                    const spd = (uiState.voiceSpeedMap && uiState.voiceSpeedMap[msgId]) || 1;
                    const delta = (stepMs / 1000) * spd / Math.max(1.5, activeVoicePlay.durationSec);
                    activeVoicePlay.progress += delta;
                    if (activeVoicePlay.progress >= 1) {
                        stopActiveVoicePlayback(true);
                        return;
                    }
                    updateVoiceWidgetDom(msgId);
                }, stepMs);
            });
        });

        containerEl.querySelectorAll('[data-voice-wave]').forEach(wave => {
            wave.addEventListener('click', (e) => {
                e.stopPropagation();
                const playBtn = wave.closest('[data-voice-box]')?.querySelector('[data-voice-play]');
                if (playBtn) playBtn.click();
            });
        });

        containerEl.querySelectorAll('[data-voice-speed]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const box = btn.closest('[data-voice-box]');
                if (!box) return;
                const msgId = box.getAttribute('data-voice-box');
                if (!uiState.voiceSpeedMap) uiState.voiceSpeedMap = {};
                const cur = uiState.voiceSpeedMap[msgId] || 1;
                const cycle = appKind === 'tg' ? [1, 2] : [1, 1.5, 2];
                uiState.voiceSpeedMap[msgId] = cycle[(cycle.indexOf(cur) + 1) % cycle.length];
                updateVoiceWidgetDom(msgId);
            });
        });

        containerEl.querySelectorAll('[data-voice-transcribe]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const box = btn.closest('[data-voice-box]');
                if (!box) return;
                const msgId = box.getAttribute('data-voice-box');
                if (!Array.isArray(uiState.voiceTranscriptOpenIds)) uiState.voiceTranscriptOpenIds = [];
                const idx = uiState.voiceTranscriptOpenIds.indexOf(msgId);
                if (idx >= 0) uiState.voiceTranscriptOpenIds.splice(idx, 1);
                else uiState.voiceTranscriptOpenIds.push(msgId);
                updateVoiceWidgetDom(msgId);
            });
        });
    };

    const renderSnapVoiceHtml = (msg) => {
        const v = parseVoiceContent(msg.content);
        const safeId = String(msg.id || '').replace(/"/g, '&quot;');
        const isPlaying = activeVoicePlay.id === msg.id;
        const speed = (uiState.voiceSpeedMap && uiState.voiceSpeedMap[msg.id]) || 1;
        const isExpanded = (uiState.voiceTranscriptOpenIds || []).includes(msg.id);
        const listened = Boolean(msg.isMine || isUserSelfName(msg.sender) || (localConfig.snapListenedVoiceIds || []).includes(msg.id));
        const heights = getVoiceWaveHeights(msg.id + v.text, 16);
        const litCount = isPlaying ? Math.max(1, Math.ceil(activeVoicePlay.progress * heights.length)) : 0;
        const barsHtml = heights.map((h, i) => `<span class="snap-voice-bar ${i < litCount ? 'played' : ''}" data-voice-bar-idx="${i}" style="height:${h}%;"></span>`).join('');
        return `
            <div class="snap-voice-box ${isPlaying ? 'is-playing' : ''}" data-voice-box="${safeId}" data-voice-sec="${v.durationSec}" data-voice-app="snap">
                <div class="snap-voice-controls">
                    <button class="snap-voice-play-btn" data-voice-play title="播放/暂停 Voice Note"><i class="fas ${isPlaying ? 'fa-pause' : 'fa-play'}"></i></button>
                    <div class="snap-voice-wave" data-voice-wave title="点击播放语音消息">${barsHtml}</div>
                    <div class="snap-voice-meta">
                        <span class="snap-voice-unread-dot ${listened ? 'listened' : ''}" data-voice-unread-dot title="未播放语音"></span>
                        <span class="snap-voice-dur" data-voice-dur-label>${v.duration}</span>
                        <button class="snap-voice-pill-btn" data-voice-speed title="切换倍速">${speed}x</button>
                        <button class="snap-voice-pill-btn ${isExpanded ? 'active' : ''}" data-voice-transcribe title="查看/收起语音转文字">转文字</button>
                    </div>
                </div>
                <div class="snap-voice-transcript ${isExpanded ? '' : 'collapsed'}" data-voice-transcript-body>
                    ${v.tone ? `<div class="snap-voice-tone"><i class="fas fa-microphone-lines"></i> ${v.tone}</div>` : ''}
                    <div class="snap-voice-text">${v.text}</div>
                </div>
            </div>
        `;
    };

    const renderTgVoiceHtml = (msg, rawBody) => {
        const v = parseVoiceContent(rawBody);
        const safeId = String(msg.id || '').replace(/"/g, '&quot;');
        const isPlaying = activeVoicePlay.id === msg.id;
        const speed = (uiState.voiceSpeedMap && uiState.voiceSpeedMap[msg.id]) || 1;
        const isExpanded = (uiState.voiceTranscriptOpenIds || []).includes(msg.id);
        const listened = Boolean(msg.isMine || isUserSelfName(msg.sender) || (localConfig.tgListenedVoiceIds || []).includes(msg.id));
        const heights = getVoiceWaveHeights(msg.id + v.text, 20);
        const litCount = isPlaying ? Math.max(1, Math.ceil(activeVoicePlay.progress * heights.length)) : 0;
        const barsHtml = heights.map((h, i) => `<span class="tg-voice-bar ${i < litCount ? 'played' : ''}" data-voice-bar-idx="${i}" style="height:${h}%;"></span>`).join('');
        return `
            <div class="tg-voice-box ${isPlaying ? 'is-playing' : ''}" data-voice-box="${safeId}" data-voice-sec="${v.durationSec}" data-voice-app="tg">
                <div class="tg-voice-top">
                    <button class="tg-voice-play-btn" data-voice-play title="播放/暂停语音消息"><i class="fas ${isPlaying ? 'fa-pause' : 'fa-play'}"></i></button>
                    <div class="tg-voice-mid">
                        <div class="tg-voice-wave" data-voice-wave title="点击播放语音">${barsHtml}</div>
                        <div class="tg-voice-subrow">
                            <span data-voice-dur-label style="font-family:var(--font-mono);font-weight:700;">${v.duration}</span>
                            <span class="tg-voice-unread-dot ${listened ? 'listened' : ''}" data-voice-unread-dot></span>
                            <button class="tg-voice-speed-btn" data-voice-speed title="切换播放倍速">${speed}x</button>
                        </div>
                    </div>
                    <button class="tg-voice-transcribe-btn ${isExpanded ? 'active' : ''}" data-voice-transcribe title="Telegram 语音转文字 (Voice-to-Text)">→A</button>
                </div>
                <div class="tg-voice-transcript ${isExpanded ? '' : 'collapsed'}" data-voice-transcript-body>
                    ${v.tone ? `<div class="tg-voice-tone"><i class="fas fa-microphone-lines"></i> ${v.tone}</div>` : ''}
                    <div class="tg-voice-text">${v.text}</div>
                </div>
            </div>
        `;
    };

    const getSnapPreviewText = (msg) => {
        if (!msg) return '';
        if (msg.type === 'SNAP') {
            const { scene, caption } = parseSnapContent(msg.content);
            return caption ? `${scene} · ${caption}` : scene;
        }
        if (msg.type === 'VOICE') {
            const { duration, text } = parseVoiceContent(msg.content);
            return `[语音 ${duration}] ${text}`;
        }
        const raw = String(msg.content || '');
        if (msg.isFriendReqNote || raw.startsWith('【好友申请附言】')) {
            return '[好友申请] ' + raw.replace(/^【好友申请附言】\s*/, '');
        }
        return raw.replace(/^\s*(?:【(?:配文|配字|文案)】)\s*/i, '');
    };

    // --- 渲染 Snapchat (支持好友备注、撤回、截图、清空聊天记录、删除好友、拉黑) ---   
    const renderSnapchatApp = (viewport) => {
        // 过滤掉已删除、已拉黑或已彻底删除的好友
        const permDelSnap = localConfig.snapPermanentlyDeletedFriends || [];
        const allThreadNames = Object.keys(runtimeDB.snapThreads).filter(
            name => !localConfig.snapDeletedFriends.includes(name) && !localConfig.snapBlockedFriends.includes(name) && !permDelSnap.includes(name)
        );   

        // 如果未选中具体会话，渲染好友会话列表   
        if (!uiState.snapActiveThread || !runtimeDB.snapThreads[uiState.snapActiveThread]) { 
            const handledReqs = localConfig.snapHandledFriendReqs || [];
            const pendingReqs = (runtimeDB.snapFriendReqs || []).filter(
                r => r && r.name && !handledReqs.includes(r.name) && !localConfig.snapDeletedFriends.includes(r.name) && !localConfig.snapBlockedFriends.includes(r.name)
            );
            const friendReqSectionHtml = pendingReqs.length > 0 ? `
                <div style="padding:8px 14px 4px;font-size:11px;font-weight:800;color:var(--snap-purple);letter-spacing:0.4px;display:flex;align-items:center;justify-content:space-between;background:rgba(155,81,224,0.06);border-bottom:1px solid var(--ios-border);">
                    <span><i class="fas fa-user-check"></i> 收到好友申请 · ADDED ME (${pendingReqs.length})</span>
                </div>
                ${pendingReqs.map(req => `
                    <div class="snap-thread-item" style="cursor:default;background:linear-gradient(90deg, rgba(155,81,224,0.07) 0%, transparent 100%);align-items:flex-start;">
                        ${renderAvatarHtml(req.name)}
                        <div class="snap-thread-info">
                            <div class="snap-thread-name" style="flex-wrap:wrap;">
                                <span>${getSnapDisplayName(req.name)}</span>
                                ${req.isLatest ? `<span class="new-floor-pill">NEW</span>` : ''}
                                <span style="font-size:10px;font-weight:600;color:var(--ios-text-muted);margin-left:auto;">${req.time}</span>
                            </div>
                            <div style="font-size:10.5px;font-weight:700;color:var(--snap-purple);margin-top:2px;">${req.source}</div>
                            ${req.note ? `<div style="font-size:12px;color:var(--ios-text-primary);margin-top:4px;line-height:1.4;word-break:break-word;">“${req.note}”</div>` : ''}
                            <div style="display:flex;gap:8px;margin-top:8px;">
                                <button class="composer-send-btn" data-accept-friendreq="${req.name.replace(/"/g, '&quot;')}" data-req-note="${(req.note || '').replace(/"/g, '&quot;')}" data-req-time="${(req.time || 'JUST NOW').replace(/"/g, '&quot;')}" style="background:var(--snap-purple);padding:5px 12px;font-size:11px;"><i class="fas fa-check"></i> 通过申请</button>
                                <button class="modal-btn cancel" data-ignore-friendreq="${req.name.replace(/"/g, '&quot;')}" style="flex:0 0 auto;padding:5px 10px;font-size:11px;border-radius:999px;">忽略</button>
                            </div>
                        </div>
                    </div>
                `).join('')}
            ` : '';
            const listHtml = friendReqSectionHtml + (allThreadNames.length === 0 ? (pendingReqs.length === 0 ? `
                <div style="padding:40px 20px;text-align:center;color:var(--ios-text-secondary);font-size:13px;">
                    暂无会话记录，点击右上角魔法棒刷新 Snapchat 消息吧！
                </div>
            ` : '') : allThreadNames.map(name => { 
                const th = runtimeDB.snapThreads[name];
                const clearCount = localConfig.snapClearedThreads[name] || 0;
                const visibleMsgs = th.messages.slice(clearCount).filter(m => !(localConfig.snapDeletedMsgIds || []).includes(m.id));
                const lastMsg = visibleMsgs[visibleMsgs.length - 1];
                const isSnap = lastMsg && lastMsg.type === 'SNAP';
                const isVoice = lastMsg && lastMsg.type === 'VOICE';

                const noteName = getSnapNote(name);
                const unreadNum = getSnapThreadUnreadCount(name);
                const isUnread = unreadNum > 0;
                const sqClass = isSnap
                    ? (isUnread ? 'purple' : 'opened-purple')
                    : (isUnread ? 'blue' : 'opened-blue');
                const unreadLabel = isVoice ? '新语音' : (isSnap ? '新快拍' : '新消息');
                const statusBadgeHtml = isUnread
                    ? `<span class="snap-read-pill unread ${isSnap ? 'is-snap' : ''}"><span class="snap-unread-dot"></span>${unreadLabel}${unreadNum > 1 ? ` ${unreadNum}` : ''}</span>`
                    : `<span class="snap-read-pill read">${ visibleMsgs.length > 0 ? '已读' : '暂无消息' }</span>`;
                return `
                    <div class="snap-thread-item" data-open-thread="${name.replace(/"/g, '&quot;')}">
                        ${renderAvatarHtml(name)}
                        <div class="snap-thread-info">
                            <div class="snap-thread-name">
                                <span>${noteName || name}</span>
                                ${noteName ? `<span style="font-size:11px;font-weight:500;color:var(--ios-text-secondary);">(${name})</span>` : ''}
                                ${th.streak > 0 ? `<span style="font-size:12px;">🔥 ${th.streak}</span>` : ''}
                            </div>
                            <div class="snap-status-line" style="${isUnread ? 'color:var(--ios-text-primary);font-weight:600;' : ''}">
                                <span class="snap-sq-indicator ${sqClass}"></span>
                                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                    ${lastMsg ? `${lastMsg.time} · ${getSnapPreviewText(lastMsg)}` : th.status}
                                </span>
                            </div>
                        </div>
                        ${statusBadgeHtml}
                    </div>
                `;
            }).join(''));

            viewport.innerHTML = `
                <div class="snap-container">
                    <div class="snap-header">
                        <div class="snap-title-row">
                            <i class="fas fa-chevron-left" id="snap-back-home" style="cursor:pointer;font-size:15px;"></i>
                            <i class="fab fa-snapchat" style="color:#eab308;font-size:20px;"></i>
                            <span>Snapchat</span>
                        </div>
                        <div style="display:flex;align-items:center;gap:14px;font-size:15px;">
                            <i class="fas fa-user-plus" id="snap-add-friend-toggle" style="cursor:pointer;${uiState.snapAddFriendOpen ? 'color:var(--snap-blue);' : ''}" title="添加好友"></i>
                            <i class="fas fa-wand-magic-sparkles" id="snap-sync-ai" style="cursor:pointer;" title="刷新Snapchat消息"></i>
                        </div>
                    </div>

                    ${uiState.snapAddFriendOpen ? `
                    <div style="padding:10px 14px;border-bottom:1px solid var(--ios-border);background:var(--ios-bg-primary);display:flex;flex-direction:column;gap:6px;">
                        <div style="font-size:11.5px;font-weight:700;color:var(--snap-blue);display:flex;align-items:center;justify-content:space-between;">
                            <span><i class="fas fa-user-plus"></i> 添加 Snapchat 好友</span>
                            <span id="snap-add-friend-cancel" style="cursor:pointer;color:var(--ios-text-secondary);font-weight:600;">收起 ✕</span>
                        </div>
                        <input class="modal-input" id="snap-add-friend-name" placeholder="输入对方全名（如：Ethan Sterling）...">
                        <div style="display:flex;gap:6px;align-items:center;">
                            <input class="modal-input" id="snap-add-friend-note" placeholder="申请附言（选填，如：嗨，通过一下）..." style="flex:1;">
                            <button class="composer-send-btn" id="snap-add-friend-submit" style="background:var(--snap-blue);flex-shrink:0;padding:8px 14px;">发送申请</button>
                        </div>
                    </div>
                    ` : ''}

                    <div class="scroll-y">${listHtml}</div>


                </div>
            `;

            viewport.querySelector('#snap-back-home')?.addEventListener('click', () => {
                uiState.currentApp = 'home';
                renderCurrentApp();
            });

            viewport.querySelector('#snap-add-friend-toggle')?.addEventListener('click', () => {
                uiState.snapAddFriendOpen = !uiState.snapAddFriendOpen;
                renderCurrentApp();
                if (uiState.snapAddFriendOpen) {
                    shadow.getElementById('snap-add-friend-name')?.focus();
                }
            });

            viewport.querySelector('#snap-add-friend-cancel')?.addEventListener('click', () => {
                uiState.snapAddFriendOpen = false;
                renderCurrentApp();
            });

            const handleAddSnapFriend = () => {
                const nameInp = viewport.querySelector('#snap-add-friend-name');
                const noteInp = viewport.querySelector('#snap-add-friend-note');
                const targetName = nameInp?.value.trim();
                const noteText = noteInp?.value.trim();
                if (!targetName) return notifyIsland('请先输入要添加的好友姓名');

                // 记录申请前的名单状态，便于撤销时回滚
                const prevDeletedFriends = localConfig.snapDeletedFriends.slice();
                const prevBlockedFriends = localConfig.snapBlockedFriends.slice();
                // 若曾在删除或拉黑名单中，自动恢复
                localConfig.snapDeletedFriends = localConfig.snapDeletedFriends.filter(n => n !== targetName);
                localConfig.snapBlockedFriends = localConfig.snapBlockedFriends.filter(n => n !== targetName);

                if (!runtimeDB.snapThreads[targetName]) {
                    runtimeDB.snapThreads[targetName] = {
                        name: targetName,
                        status: 'PENDING · 已发送好友申请',
                        streak: 0,
                        messages: []
                    };
                }
                const myName = (localConfig.igUserProfile && localConfig.igUserProfile.name) ? localConfig.igUserProfile.name : 'Me';
                const nowTime = getDisplayTime();
                if (noteText) {
                    runtimeDB.snapThreads[targetName].messages.push({
                        id: `${targetName}_my_friendreq_${Date.now()}`,
                        sender: myName,
                        type: 'TEXT',
                        content: `【好友申请附言】${noteText}`,
                        time: nowTime,
                        isMine: true,
                        isFriendReqNote: true,
                        isLatest: true
                    });
                }
                if (!localConfig.snapLocalSystemNotes[targetName]) localConfig.snapLocalSystemNotes[targetName] = [];
                localConfig.snapLocalSystemNotes[targetName].push({
                    text: `👋 已向 ${targetName} 发送好友申请`,
                    time: nowTime,
                    hideAfterMsgCount: runtimeDB.snapThreads[targetName].messages.length
                });
                saveLocalConfig();

                uiState.snapAddFriendOpen = false;
                uiState.snapActiveThread = targetName;
                const friendReqNoteRef = localConfig.snapLocalSystemNotes[targetName][localConfig.snapLocalSystemNotes[targetName].length - 1];
                renderCurrentApp();

                const myReqBlock = noteText
                    ? `\n<snap_data>\n[MyMsg|${targetName}|${myName}|TEXT|【好友申请附言】${noteText}|${nowTime}]\n</snap_data>`
                    : '';
                sendToTavernChat(
                    `【Snapchat】我在 Snapchat 上搜索并向「${targetName}」发送了好友申请${noteText ? `，申请附言：「${noteText}」` : ''}。请在 <snap_data> 中输出 ${targetName} 的 [Thread] 会话块，并生成对方收到好友申请后的反应（通过申请打招呼、询问或回应）。${myReqBlock}`,
                    `已向 ${targetName} 发送好友申请...`,
                    () => {
                        localConfig.snapDeletedFriends = prevDeletedFriends;
                        localConfig.snapBlockedFriends = prevBlockedFriends;
                        const list = localConfig.snapLocalSystemNotes[targetName];
                        if (Array.isArray(list)) {
                            const i = list.indexOf(friendReqNoteRef);
                            if (i >= 0) list.splice(i, 1);
                            if (list.length === 0) delete localConfig.snapLocalSystemNotes[targetName];
                        }
                    }
                );
            };

            viewport.querySelector('#snap-add-friend-submit')?.addEventListener('click', handleAddSnapFriend);
            viewport.querySelector('#snap-add-friend-name')?.addEventListener('keydown', e => {
                if (e.key === 'Enter') handleAddSnapFriend();
            });
            viewport.querySelector('#snap-add-friend-note')?.addEventListener('keydown', e => {
                if (e.key === 'Enter') handleAddSnapFriend();
            });

            viewport.querySelector('#snap-sync-ai')?.addEventListener('click', () => {
                sendToTavernChat('【Snapchat】我打开手机查看最新的 Snapchat 文字消息、语音消息（VOICE）、快拍与好友申请。', '正在查看 Snapchat...');
            });

            // 处理角色主动发来的好友申请（通过 / 忽略）
            viewport.querySelectorAll('[data-accept-friendreq]').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const reqName = btn.getAttribute('data-accept-friendreq');
                    const reqNote = (btn.getAttribute('data-req-note') || '').trim();
                    const reqTime = btn.getAttribute('data-req-time') || 'JUST NOW';
                    if (!reqName) return;
                    if (!Array.isArray(localConfig.snapHandledFriendReqs)) localConfig.snapHandledFriendReqs = [];
                    if (!localConfig.snapHandledFriendReqs.includes(reqName)) {
                        localConfig.snapHandledFriendReqs.push(reqName);
                    }
                    localConfig.snapDeletedFriends = localConfig.snapDeletedFriends.filter(n => n !== reqName);
                    localConfig.snapBlockedFriends = localConfig.snapBlockedFriends.filter(n => n !== reqName);
                    const hadThreadBefore = Boolean(runtimeDB.snapThreads[reqName]);
                    if (!runtimeDB.snapThreads[reqName]) {
                        runtimeDB.snapThreads[reqName] = {
                            name: reqName,
                            status: 'NEW FRIEND · 已通过申请',
                            streak: 1,
                            messages: []
                        };
                    }
                    const reqMsgId = `${reqName}_friendreq_note`;
                    if (reqNote) {
                        const alreadyHasNote = runtimeDB.snapThreads[reqName].messages.some(
                            m => m.id === reqMsgId || (!m.isMine && String(m.content || '').trim() === reqNote)
                        );
                        if (!alreadyHasNote) {
                            runtimeDB.snapThreads[reqName].messages.unshift({
                                id: reqMsgId,
                                sender: reqName,
                                type: 'TEXT',
                                content: reqNote,
                                time: reqTime,
                                isMine: false,
                                isFriendReqNote: true,
                                isLatest: true
                            });
                        }
                    }
                    if (!localConfig.snapLocalSystemNotes[reqName]) localConfig.snapLocalSystemNotes[reqName] = [];
                    const acceptNoteObj = {
                        text: `🤝 你通过了 ${reqName} 的好友申请，现在可以开始聊天了`,
                        time: getDisplayTime(),
                        hideAfterMsgCount: runtimeDB.snapThreads[reqName].messages.length
                    };
                    localConfig.snapLocalSystemNotes[reqName].push(acceptNoteObj);
                    saveLocalConfig();
                    uiState.snapActiveThread = reqName;
                    renderCurrentApp();
                    sendToTavernChat(
                        `【Snapchat】我在 Snapchat 上通过了「${reqName}」主动发来的好友申请${reqNote ? `（对方的申请附言：“${reqNote}”）` : ''}。请在 <snap_data> 中输出 ${reqName} 的 [Thread] 会话块以及对方发现好友申请通过后的第一条 [Msg]（文字、VOICE 语音或快拍）。`,
                        `🤝 已通过 ${reqName} 的好友申请`,
                        () => {
                            localConfig.snapHandledFriendReqs = (localConfig.snapHandledFriendReqs || []).filter(n => n !== reqName);
                            const notes = localConfig.snapLocalSystemNotes[reqName];
                            if (Array.isArray(notes)) {
                                const idx = notes.indexOf(acceptNoteObj);
                                if (idx >= 0) notes.splice(idx, 1);
                                if (notes.length === 0) delete localConfig.snapLocalSystemNotes[reqName];
                            }
                            if (!hadThreadBefore) delete runtimeDB.snapThreads[reqName];
                            if (uiState.snapActiveThread === reqName) uiState.snapActiveThread = null;
                        }
                    );
                });
            });

            viewport.querySelectorAll('[data-ignore-friendreq]').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const reqName = btn.getAttribute('data-ignore-friendreq');
                    if (!reqName) return;
                    if (!Array.isArray(localConfig.snapHandledFriendReqs)) localConfig.snapHandledFriendReqs = [];
                    if (!localConfig.snapHandledFriendReqs.includes(reqName)) {
                        localConfig.snapHandledFriendReqs.push(reqName);
                    }
                    saveLocalConfig();
                    notifyIsland(`已忽略 ${reqName} 的好友申请`);
                    renderCurrentApp();
                });
            });

            viewport.querySelectorAll('[data-open-thread]').forEach(el => {
                el.addEventListener('click', (e) => { 
                    if (e.target.closest('[data-npc-avatar]')) return;  
                    const targetThread = el.getAttribute('data-open-thread');
                    markSnapThreadAsRead(targetThread);
                    uiState.snapActiveThread = targetThread;   
                    uiState.snapMoreMenuOpen = false;
                    renderCurrentApp();   
                });    
            });

            const sendQuickSnap = () => {
                const inp = viewport.querySelector('#snap-new-target-input');
                const val = inp?.value.trim();
                if (!val) return;
                inp.value = '';
                sendToTavernChat(`【Snapchat】我在 Snapchat 上发消息：「${val}」。`, '正在发送 Snapchat...');
            };
            viewport.querySelector('#snap-new-target-send')?.addEventListener('click', sendQuickSnap);
            viewport.querySelector('#snap-new-target-input')?.addEventListener('keydown', e => {
                if (e.key === 'Enter') sendQuickSnap();
            });
            return;
        }

        // 渲染单个联系人的 Snapchat 聊天内页（进入内页自动标记该会话为已读）    
        const contact = uiState.snapActiveThread;    
        markSnapThreadAsRead(contact);
        const threadObj = runtimeDB.snapThreads[contact];
        const clearOffset = localConfig.snapClearedThreads[contact] || 0;
        const activeMessages = threadObj.messages.slice(clearOffset).filter(m => !(localConfig.snapDeletedMsgIds || []).includes(m.id));
        if (activeMessages.length > 0 && Array.isArray(localConfig.snapLocalSystemNotes[contact])) {   
            const beforeLen = localConfig.snapLocalSystemNotes[contact].length;   
            const totalMsgCount = threadObj.messages.length;
            localConfig.snapLocalSystemNotes[contact] = localConfig.snapLocalSystemNotes[contact].filter( 
                n => {
                    if (!n) return false;
                    if (typeof n.hideAfterMsgCount === 'number') return totalMsgCount <= n.hideAfterMsgCount;
                    return !(n.hideOnFirstMsg || String(n.text || '').startsWith('🤝 你通过了'));
                }
            );
            if (localConfig.snapLocalSystemNotes[contact].length !== beforeLen) saveLocalConfig();
        }
        const localNotes = localConfig.snapLocalSystemNotes[contact] || []; 

        const messagesHtml = activeMessages.map(m => {
            if (localConfig.snapRecalledMsgIds.includes(m.id)) {
                return `<div class="snap-sys-notice">↩️ 一条消息已被撤回 (${m.time})</div>`;
            }
            if (m.type === 'SYSTEM') {
                return `<div class="snap-sys-notice">${m.content}</div>`;
            }
            const isMe = isUserSelfName(m.sender) || (m.sender || '').trim() !== contact;   
            return `
                <div class="snap-msg-card ${isMe ? 'is-me' : ''}">
                    <div class="snap-msg-top">
                        <span class="snap-sender-label">${isMe ? 'ME' : m.sender}</span>
                        <div class="snap-time-badge">
                            <span>${m.time}</span>
                            ${isMe ? `<button class="snap-recall-btn" data-recall-id="${m.id}" data-recall-text="${m.content.replace(/"/g, '&quot;')}">撤回</button>` : ''}
                        </div>
                    </div>
                    ${m.type === 'SNAP'   
                        ? renderSnapMediaHtml(m.content)
                        : `<div class="snap-msg-body">${m.content}</div>`
                    }
                </div>
            `;
        }).join('');

        const localNotesHtml = localNotes.map(n => `<div class="snap-sys-notice">${n.text} (${n.time})</div>`).join('');

        // 多选删除：切换会话后自动退出选择模式
        if (uiState.snapSelectMode && uiState.snapSelectThread !== contact) {
            uiState.snapSelectMode = false;
            uiState.snapSelectedKeys = [];
        }
        const inSelect = uiState.snapSelectMode;

        const renderSnapItemInner = (m) => {
            if (localConfig.snapRecalledMsgIds.includes(m.id)) { 
                return `<div class="snap-sys-notice">↩️ 一条消息已被撤回 (${m.time})</div>`; 
            }
            if (m.type === 'SYSTEM') {   
                return `<div class="snap-sys-notice">${m.content}</div>`; 
            }
            const isMe = Boolean(m.isMine || isUserSelfName(m.sender) || (m.sender || '').trim() !== contact);    
            const isReqNote = Boolean(m.isFriendReqNote || String(m.content || '').startsWith('【好友申请附言】'));
            const displayText = isReqNote ? String(m.content || '').replace(/^【好友申请附言】\s*/, '') : m.content;
            const recallLabel = m.type === 'VOICE'
                ? (() => { const v = parseVoiceContent(m.content); return `语音(${v.duration})：${v.text}`; })()
                : displayText;
            return `
                <div class="snap-msg-card ${isMe ? 'is-me' : ''}">
                    <div class="snap-msg-top">
                        <span class="snap-sender-label">${isMe ? `ME · ${(localConfig.igUserProfile && localConfig.igUserProfile.name) || '我'}` : getSnapDisplayName(m.sender)}${isReqNote ? `<span class="snap-req-tag">好友申请附言</span>` : ''}${m.type === 'VOICE' ? `<span class="snap-req-tag">VOICE NOTE</span>` : ''}</span>
                        <div class="snap-time-badge">
                            <span>${m.time}</span>
                            ${isMe && !inSelect && !isReqNote ? `<button class="snap-recall-btn" data-recall-id="${m.id}" data-recall-text="${recallLabel.replace(/"/g, '&quot;')}">撤回</button>` : ''}
                        </div>
                    </div>
                    ${m.type === 'SNAP'
                        ? renderSnapMediaHtml(m.content, { id: m.id, author: isMe ? ((localConfig.igUserProfile && localConfig.igUserProfile.name) || 'Me') : m.sender, isLatest: m.isLatest })
                        : (m.type === 'VOICE'
                            ? renderSnapVoiceHtml(m)
                            : `<div class="snap-msg-body">${displayText}</div>`)
                    }
                </div>
            `;   
        };

        const hasOlderSnapMsg = activeMessages.some(m => !m.isLatest);
        let snapNewDividerInserted = false;
        const feedItems = [
            ...activeMessages.map(m => {
                let prefixDivider = '';
                if (!inSelect && hasOlderSnapMsg && m.isLatest && !snapNewDividerInserted) {
                    snapNewDividerInserted = true;
                    prefixDivider = `
                        <div class="floor-divider is-new" style="padding:4px 0;">
                            <span class="floor-divider-line"></span>
                            <span class="floor-divider-badge">以下为最新消息 · NEW</span>
                            <span class="floor-divider-line"></span>
                        </div>
                    `;
                }
                return { key: 'msg::' + m.id, prefixDivider, html: renderSnapItemInner(m) };
            }),
            ...localNotes.map((n, idx) => ({ key: 'note::' + idx, prefixDivider: '', html: `<div class="snap-sys-notice">${n.text} (${n.time})</div>` }))
        ];
        const allFeedKeys = feedItems.map(it => it.key);
        uiState.snapSelectedKeys = uiState.snapSelectedKeys.filter(k => allFeedKeys.includes(k));
        const selectedCount = uiState.snapSelectedKeys.length;

        const feedItemsHtml = feedItems.length === 0
            ? `<div class="snap-sys-notice">聊天记录已清空或暂无消息</div>`
            : (inSelect ? `<div class="snap-sys-notice">点击消息即可勾选，支持多选</div>` : '') + feedItems.map(it => {
                if (!inSelect) return (it.prefixDivider || '') + it.html;
                const checked = uiState.snapSelectedKeys.includes(it.key);
                return `
                    <div class="snap-select-row ${checked ? 'checked' : ''}" data-select-key="${it.key.replace(/"/g, '&quot;')}">
                        <span class="snap-select-check"><i class="fas fa-check"></i></span>
                        <div class="snap-select-body">${it.html}</div>
                    </div>
                `;
            }).join('');

        const dropdownHtml = uiState.snapMoreMenuOpen ? `
            <div class="snap-dropdown-menu">
                <div class="snap-menu-item" id="snap-act-chatbg">
                    <i class="fas fa-image"></i> 设置聊天背景
                </div>
                <div class="snap-menu-item" id="snap-act-select">
                    <i class="fas fa-broom"></i> 删除聊天记录
                </div>
                <div class="snap-menu-item danger" id="snap-act-delfriend">
                    <i class="fas fa-user-minus"></i> 删除好友
                </div>
                <div class="snap-menu-item danger" id="snap-act-block">
                    <i class="fas fa-ban"></i> 拉黑该联系人
                </div>
            </div>
        ` : '';    

        viewport.innerHTML = `
            <div class="snap-container is-chat" style="position:relative;">
                <div class="snap-header">
                    <div class="snap-title-row">
                        <i class="fas fa-chevron-left" id="snap-back-list" style="cursor:pointer;font-size:15px;margin-right:4px;"></i>
                        ${renderAvatarHtml(contact, '', { editable: true })}
                        <div id="snap-header-edit-note" style="cursor:pointer;" title="点击修改好友备注">
                            <div style="font-size:14px;font-weight:800;display:flex;align-items:center;gap:5px;">
                                <span>${getSnapDisplayName(contact)}</span>
                                ${getSnapNote(contact) ? `<span style="font-size:11px;font-weight:500;color:var(--ios-text-secondary);">(${contact})</span>` : ''}
                                <i class="fas fa-pen" style="font-size:10px;color:var(--ios-text-muted);"></i>
                                ${threadObj.streak > 0 ? `<span>🔥${threadObj.streak}</span>` : ''}
                            </div>
                            <div style="font-size:10px;color:var(--ios-text-secondary);font-weight:600;">${threadObj.status}</div>
                        </div>
                    </div>
                    <div style="display:flex;align-items:center;gap:12px;">

                        <div class="snap-header-actions">
                            <button class="snap-camera-btn" id="snap-screenshot-btn" title="截屏并通知对方" aria-label="截屏"><i class="fas fa-camera"></i></button>
                            <i class="fas fa-ellipsis-vertical" id="snap-more-btn" style="cursor:pointer;padding:4px 6px;"></i>
                        </div>
                    </div>
                </div>

                ${dropdownHtml}

                <div class="scroll-y snap-chat-feed" id="snap-chat-scroll">
                    ${feedItemsHtml}
                </div>

                ${inSelect ? `
                <div class="snap-select-bar">
                    <button class="modal-btn cancel" id="snap-sel-cancel">取消</button>
                    <button class="modal-btn cancel" id="snap-sel-all">${selectedCount === feedItems.length && feedItems.length > 0 ? '取消全选' : '全选'}</button>
                    <button class="modal-btn danger" id="snap-sel-delete" ${selectedCount === 0 ? 'disabled' : ''}>删除选中 (${selectedCount})</button>
                </div>
                ` : `
                ${uiState.snapCameraComposeOpen ? `
                <div class="snap-compose-sheet">
                    <div class="snap-compose-header">
                        <span><i class="fas fa-camera-retro"></i> 拍摄快拍 (填写照片画面文字描述)</span>
                        <span id="snap-close-cam-sheet" style="cursor:pointer;color:var(--ios-text-secondary);font-weight:600;">收起 ✕</span>
                    </div>
                    <input class="modal-input" id="snap-cam-desc-input" placeholder="描述快拍画面（如：对着卧室镜子的自拍，刚吹干头发）...">
                    <div style="display:flex;gap:6px;align-items:center;">
                        <input class="modal-input" id="snap-cam-caption-input" placeholder="照片上的半透明配字（选填，如：今晚好无聊）..." style="flex:1;">
                        <button class="composer-send-btn" id="snap-cam-submit-btn" style="background:var(--snap-purple);flex-shrink:0;padding:8px 14px;">发送快拍</button>
                    </div>
                </div>
                ` : ''}
                ${uiState.snapVoiceComposeOpen ? `
                <div class="snap-compose-sheet">
                    <div class="snap-compose-header" style="color:var(--snap-blue);">
                        <span style="display:inline-flex;align-items:center;gap:6px;"><span class="voice-rec-dot"></span> 录制 Voice Note（语音消息）</span>
                        <span id="snap-close-voice-sheet" style="cursor:pointer;color:var(--ios-text-secondary);font-weight:600;">收起 ✕</span>
                    </div>
                    <input class="modal-input" id="snap-voice-text-input" placeholder="说出语音内容（如：喂，你现在在哪呢？）...">
                    <div style="display:flex;gap:6px;align-items:center;">
                        <input class="modal-input" id="snap-voice-tone-input" placeholder="语气/背景音（选填，如：带笑意，窗外在下雨）..." style="flex:1;">
                        <input class="modal-input" id="snap-voice-dur-input" placeholder="时长" title="选填，如 0:08，留空自动估算" style="width:58px;flex-shrink:0;text-align:center;padding:8px 4px;">
                        <button class="composer-send-btn" id="snap-voice-submit-btn" style="background:var(--snap-blue);flex-shrink:0;padding:8px 12px;">发送语音</button>
                    </div>
                </div>
                ` : ''}
                <div class="bottom-composer">
                    <button class="snap-camera-btn ${uiState.snapCameraComposeOpen ? 'active' : ''}" id="snap-toggle-cam-btn" title="点击填写并发送快拍图片描述" aria-label="发送快拍">
                        <i class="fas fa-camera"></i>
                    </button>
                    <input class="composer-input" id="snap-chat-input" placeholder="发送聊天消息...">
                    <button class="snap-camera-btn ${uiState.snapVoiceComposeOpen ? 'active' : ''}" id="snap-toggle-voice-btn" title="录制并发送 Snapchat Voice Note" aria-label="发送语音">
                        <i class="fas fa-microphone"></i>
                    </button>
                    <button class="composer-send-btn send-plane" id="snap-chat-send" title="发送" aria-label="发送"><i class="fas fa-paper-plane"></i></button>
                </div>
                `}
            </div>
        `;

        const scrollEl = viewport.querySelector('#snap-chat-scroll');
        if (scrollEl) {
            if (uiState.snapSelectMode && typeof uiState.snapScrollTop === 'number') {
                scrollEl.scrollTop = uiState.snapScrollTop;
            } else {
                scrollEl.scrollTop = scrollEl.scrollHeight;
            }
        }
        const rememberSnapScroll = () => {
            uiState.snapScrollTop = scrollEl ? scrollEl.scrollTop : null;
        };
        const exitSnapSelectMode = () => {
            uiState.snapSelectMode = false;
            uiState.snapSelectThread = null;
            uiState.snapSelectedKeys = [];
            uiState.snapScrollTop = null;
        };

        // 0-a) 修改好友备注（点击顶栏名字或更多菜单项）
        const openSnapNoteEditor = () => {
            uiState.snapMoreMenuOpen = false;
            uiState.snapNoteModalTarget = contact;
            renderCurrentApp();
            shadow.getElementById('snap-note-input')?.focus();
        };
        viewport.querySelector('#snap-header-edit-note')?.addEventListener('click', openSnapNoteEditor);
        viewport.querySelector('#snap-act-editnote')?.addEventListener('click', openSnapNoteEditor);

        // 0-b) 设置 Snapchat 聊天背景
        viewport.querySelector('#snap-act-chatbg')?.addEventListener('click', () => {
            uiState.snapMoreMenuOpen = false;
            uiState.chatBgModal = {
                app: 'snap',
                targetId: contact,
                targetLabel: getSnapDisplayName(contact)
            };
            renderCurrentApp();
        });

        // 0) 选择删除部分聊天记录（多选模式）
        viewport.querySelector('#snap-act-select')?.addEventListener('click', () => {   
            uiState.snapMoreMenuOpen = false;
            uiState.snapSelectMode = true;
            uiState.snapSelectThread = contact;
            uiState.snapSelectedKeys = [];
            uiState.snapScrollTop = null;
            renderCurrentApp();
        });

        viewport.querySelectorAll('[data-select-key]').forEach(row => {
            row.addEventListener('click', () => {
                const key = row.getAttribute('data-select-key');
                const idx = uiState.snapSelectedKeys.indexOf(key);
                if (idx >= 0) uiState.snapSelectedKeys.splice(idx, 1);
                else uiState.snapSelectedKeys.push(key);
                rememberSnapScroll();
                renderCurrentApp();
            });
        });

        viewport.querySelector('#snap-sel-cancel')?.addEventListener('click', () => {
            exitSnapSelectMode();
            renderCurrentApp();
        });

        viewport.querySelector('#snap-sel-all')?.addEventListener('click', () => {
            const allSelected = uiState.snapSelectedKeys.length === allFeedKeys.length && allFeedKeys.length > 0;
            uiState.snapSelectedKeys = allSelected ? [] : allFeedKeys.slice();
            rememberSnapScroll();
            renderCurrentApp();
        });

        viewport.querySelector('#snap-sel-delete')?.addEventListener('click', () => {
            const keys = uiState.snapSelectedKeys.slice();
            if (keys.length === 0) return notifyIsland('请先勾选要删除的消息');
            rememberSnapScroll();
            uiState.confirmModalConfig = {
                title: '删除选中记录',
                desc: `确定要删除与 ${contact} 的 ${keys.length} 条选中聊天记录吗？`,
                confirmText: '确认删除',
                isDanger: true,
                onConfirm: () => {
                    if (!Array.isArray(localConfig.snapDeletedMsgIds)) localConfig.snapDeletedMsgIds = [];
                    const noteIdxSet = new Set();
                    keys.forEach(k => {
                        if (k.startsWith('msg::')) {
                            const id = k.slice(5);
                            if (!localConfig.snapDeletedMsgIds.includes(id)) localConfig.snapDeletedMsgIds.push(id);
                        } else if (k.startsWith('note::')) {
                            noteIdxSet.add(parseInt(k.slice(6)));
                        }
                    });
                    if (noteIdxSet.size > 0 && Array.isArray(localConfig.snapLocalSystemNotes[contact])) {
                        localConfig.snapLocalSystemNotes[contact] = localConfig.snapLocalSystemNotes[contact].filter((_, i) => !noteIdxSet.has(i));
                    }
                    saveLocalConfig();
                    exitSnapSelectMode();
                    notifyIsland(`已删除 ${keys.length} 条聊天记录`);
                }
            };
            renderCurrentApp();
        });

        bindVoiceInteractions(viewport, 'snap');

        viewport.querySelector('#snap-back-list')?.addEventListener('click', () => {  
            stopActiveVoicePlayback(false);
            uiState.snapActiveThread = null;   
            uiState.snapMoreMenuOpen = false;
            uiState.snapCameraComposeOpen = false;
            uiState.snapVoiceComposeOpen = false;
            renderCurrentApp();
        });  

        viewport.querySelector('#snap-more-btn')?.addEventListener('click', () => {
            uiState.snapMoreMenuOpen = !uiState.snapMoreMenuOpen;
            renderCurrentApp();
        });

        // 0.5) 刷新当前会话（右上角刷新按钮）
        viewport.querySelector('#snap-chat-refresh')?.addEventListener('click', () => {
            sendToTavernChat(`【Snapchat】我打开和 ${contact} 的 Snapchat 聊天界面，查看最新的消息与快拍。`, `正在刷新与 ${contact} 的聊天...`);
        });

        // 1) 截屏功能 (白光闪烁 + 本地灰条 + 发送到酒馆楼层触发反应)
        viewport.querySelector('#snap-screenshot-btn')?.addEventListener('click', () => {
            const flash = shadow.getElementById('screenshot-flash');
            if (flash) {
                flash.classList.add('active');
                setTimeout(() => flash.classList.remove('active'), 120);
            }
            const nowStr = getDisplayTime();
            if (!localConfig.snapLocalSystemNotes[contact]) localConfig.snapLocalSystemNotes[contact] = [];
            localConfig.snapLocalSystemNotes[contact].push({ 
                text: '📸 你截屏了聊天记录',   
                time: nowStr,
                hideAfterMsgCount: threadObj.messages.length
            });
            saveLocalConfig();
            renderCurrentApp();
            const shotNoteRef = localConfig.snapLocalSystemNotes[contact][localConfig.snapLocalSystemNotes[contact].length - 1];
            sendToTavernChat(`【Snapchat】我在和 ${contact} 的 Snapchat 聊天界面中截屏了聊天记录（系统已提示对方“你截屏了聊天记录”）。`, '📸 已截屏并同步至楼层', () => {
                const list = localConfig.snapLocalSystemNotes[contact];
                if (Array.isArray(list)) {
                    const i = list.indexOf(shotNoteRef);
                    if (i >= 0) list.splice(i, 1);
                }
            });
        });

        // 2) 撤回消息功能
        viewport.querySelectorAll('[data-recall-id]').forEach(btn => {
            btn.addEventListener('click', () => {
                const msgId = btn.getAttribute('data-recall-id');
                const msgTxt = btn.getAttribute('data-recall-text');
                if (!localConfig.snapRecalledMsgIds.includes(msgId)) {
                    localConfig.snapRecalledMsgIds.push(msgId);
                    saveLocalConfig();
                }
                renderCurrentApp();
                sendToTavernChat(`【Snapchat】我在和 ${contact} 的 Snapchat 聊天中撤回了一条消息（原内容：“${msgTxt}”）。`, '↩️ 消息已撤回', () => {
                    localConfig.snapRecalledMsgIds = (localConfig.snapRecalledMsgIds || []).filter(id => id !== msgId);
                });
            });
        });

        // 3) 删除聊天记录
        viewport.querySelector('#snap-act-clear')?.addEventListener('click', () => {
            uiState.snapMoreMenuOpen = false;
            uiState.confirmModalConfig = {
                title: '清空聊天记录',
                desc: `确定要清空与 ${contact} 的所有当前 Snapchat 聊天记录吗？`,
                confirmText: '确认清空',
                isDanger: true,
                onConfirm: () => {
                    localConfig.snapClearedThreads[contact] = threadObj.messages.length;
                    localConfig.snapLocalSystemNotes[contact] = [];
                    saveLocalConfig();
                    notifyIsland(`已清空与 ${contact} 的聊天记录`);
                }
            };
            renderCurrentApp();
        });

        // 4) 删除好友
        viewport.querySelector('#snap-act-delfriend')?.addEventListener('click', () => {
            uiState.snapMoreMenuOpen = false;
            uiState.confirmModalConfig = {
                title: '删除好友',
                desc: `确定要将 ${contact} 从 Snapchat 好友列表中删除吗？（可在设置中恢复，并会通知酒馆上下文）`,
                confirmText: '删除好友',
                isDanger: true,
                onConfirm: () => {
                    if (!localConfig.snapDeletedFriends.includes(contact)) {
                        localConfig.snapDeletedFriends.push(contact);
                        saveLocalConfig();
                    }
                    uiState.snapActiveThread = null;
                    sendToTavernChat(`【Snapchat】我在 Snapchat 上删除了好友 ${contact}。`, `已删除好友 ${contact}`, () => {
                        localConfig.snapDeletedFriends = localConfig.snapDeletedFriends.filter(n => n !== contact);
                    });
                }
            };
            renderCurrentApp();
        });

        // 5) 拉黑联系人
        viewport.querySelector('#snap-act-block')?.addEventListener('click', () => {
            uiState.snapMoreMenuOpen = false;
            uiState.confirmModalConfig = {
                title: '拉黑联系人',
                desc: `确定要将 ${contact} 加入黑名单吗？拉黑后将屏蔽对方的会话（可在设置中解除）。`,
                confirmText: '确认拉黑',
                isDanger: true,
                onConfirm: () => {
                    if (!localConfig.snapBlockedFriends.includes(contact)) {
                        localConfig.snapBlockedFriends.push(contact);
                        saveLocalConfig();
                    }
                    uiState.snapActiveThread = null;
                    sendToTavernChat(`【Snapchat】我在 Snapchat 上将 ${contact} 拉入了黑名单。`, `已拉黑 ${contact}`, () => {
                        localConfig.snapBlockedFriends = localConfig.snapBlockedFriends.filter(n => n !== contact);
                    });
                }
            };
            renderCurrentApp();
        });

        // 6) 快拍抽屉开关与发送快拍 (SNAP)
        viewport.querySelector('#snap-toggle-cam-btn')?.addEventListener('click', () => {
            uiState.snapCameraComposeOpen = !uiState.snapCameraComposeOpen;
            if (uiState.snapCameraComposeOpen) uiState.snapVoiceComposeOpen = false;
            renderCurrentApp();
            if (uiState.snapCameraComposeOpen) {
                shadow.getElementById('snap-cam-desc-input')?.focus();
            }
        });

        // 6.5) 语音抽屉开关与发送 Snapchat Voice Note (VOICE)
        viewport.querySelector('#snap-toggle-voice-btn')?.addEventListener('click', () => {
            uiState.snapVoiceComposeOpen = !uiState.snapVoiceComposeOpen;
            if (uiState.snapVoiceComposeOpen) uiState.snapCameraComposeOpen = false;
            renderCurrentApp();
            if (uiState.snapVoiceComposeOpen) {
                shadow.getElementById('snap-voice-text-input')?.focus();
            }
        });

        viewport.querySelector('#snap-close-voice-sheet')?.addEventListener('click', () => {
            uiState.snapVoiceComposeOpen = false;
            renderCurrentApp();
        });

        const handleSnapVoiceSubmit = () => {
            const textVal = viewport.querySelector('#snap-voice-text-input')?.value.trim();
            const toneVal = viewport.querySelector('#snap-voice-tone-input')?.value.trim();
            const rawDur = viewport.querySelector('#snap-voice-dur-input')?.value.trim();
            if (!textVal) return notifyIsland('请先输入语音消息内容');

            const durSec = parseDurationToSec(rawDur) || estimateVoiceSeconds(textVal);
            const durStr = formatVoiceDuration(durSec);
            const voiceContent = toneVal
                ? `${durStr} / ${toneVal} / ${textVal}`
                : `${durStr} / ${textVal}`;
            const myName = (localConfig.igUserProfile && localConfig.igUserProfile.name) ? localConfig.igUserProfile.name : 'Me';
            const nowTime = getDisplayTime();
            const newMsgId = `${contact}_local_voice_${Date.now()}`;
            threadObj.messages.push({
                id: newMsgId,
                sender: myName,
                type: 'VOICE',
                content: voiceContent,
                time: nowTime,
                isMine: true,
                isLatest: true
            });
            if (!Array.isArray(uiState.voiceTranscriptOpenIds)) uiState.voiceTranscriptOpenIds = [];
            if (!uiState.voiceTranscriptOpenIds.includes(newMsgId)) uiState.voiceTranscriptOpenIds.push(newMsgId);
            uiState.snapVoiceComposeOpen = false;
            renderCurrentApp();
            const voiceBlock = `<snap_data>\n[MyMsg|${contact}|${myName}|VOICE|${voiceContent}|${nowTime}]\n</snap_data>`;
            sendToTavernChat(
                `【Snapchat】我在 Snapchat 上给 ${contact} 发送了一条语音消息（Voice Note，时长 ${durStr}）：\n${voiceBlock}`,
                `🎙️ 语音消息已发送给 ${contact}...`
            );
        };
        viewport.querySelector('#snap-voice-submit-btn')?.addEventListener('click', handleSnapVoiceSubmit);
        viewport.querySelector('#snap-voice-text-input')?.addEventListener('keydown', e => {
            if (e.key === 'Enter') handleSnapVoiceSubmit();
        });
        viewport.querySelector('#snap-voice-tone-input')?.addEventListener('keydown', e => {
            if (e.key === 'Enter') handleSnapVoiceSubmit();
        });
        viewport.querySelector('#snap-voice-dur-input')?.addEventListener('keydown', e => {
            if (e.key === 'Enter') handleSnapVoiceSubmit();
        });

        viewport.querySelector('#snap-close-cam-sheet')?.addEventListener('click', () => {
            uiState.snapCameraComposeOpen = false;
            renderCurrentApp();
        });

        const handleSnapCameraSubmit = () => {
            const descInp = viewport.querySelector('#snap-cam-desc-input');
            const capInp = viewport.querySelector('#snap-cam-caption-input');
            const descVal = descInp?.value.trim();
            const capVal = capInp?.value.trim();
            if (!descVal) return notifyIsland('请先填写快拍图片的文字描述');

            const snapContent = capVal   
                ? `${descVal} / ${capVal}`
                : `${descVal}`;   

            const myName = (localConfig.igUserProfile && localConfig.igUserProfile.name) ? localConfig.igUserProfile.name : 'Me';    
            const nowTime = getDisplayTime();
            threadObj.messages.push({
                id: `${contact}_local_snap_${Date.now()}`,
                sender: myName,
                type: 'SNAP',
                content: snapContent,
                time: nowTime,
                isMine: true,
                isLatest: true
            });

            uiState.snapCameraComposeOpen = false;   
            renderCurrentApp();   
            const snapBlock = `<snap_data>\n[MyMsg|${contact}|${myName}|SNAP|${snapContent}|${nowTime}]\n</snap_data>`;
            sendToTavernChat(
                `【Snapchat】我在 Snapchat 上给 ${contact} 发送了一张快拍照片（Snap）：\n${snapBlock}`,
                `📸 快拍已发送给 ${contact}...`
            );   
        }; 

        viewport.querySelector('#snap-cam-submit-btn')?.addEventListener('click', handleSnapCameraSubmit); 
        viewport.querySelector('#snap-cam-desc-input')?.addEventListener('keydown', e => {    
            if (e.key === 'Enter') handleSnapCameraSubmit();    
        });    
        viewport.querySelector('#snap-cam-caption-input')?.addEventListener('keydown', e => {  
            if (e.key === 'Enter') handleSnapCameraSubmit();
        });

        // 7) 发送 Snapchat 普通文字消息  
        const handleSnapSend = () => {    
            const inp = viewport.querySelector('#snap-chat-input');    
            const val = inp?.value.trim();
            if (!val) return;
            inp.value = '';  
            const myName = (localConfig.igUserProfile && localConfig.igUserProfile.name) ? localConfig.igUserProfile.name : 'Me';
            const nowTime = getDisplayTime();
            threadObj.messages.push({
                id: `${contact}_local_txt_${Date.now()}`,
                sender: myName,
                type: 'TEXT',
                content: val,
                time: nowTime,
                isMine: true,
                isLatest: true
            });
            renderCurrentApp();
            const txtBlock = `<snap_data>\n[MyMsg|${contact}|${myName}|TEXT|${val}|${nowTime}]\n</snap_data>`;
            sendToTavernChat(`【Snapchat】我在 Snapchat 上给 ${contact} 发送了消息：\n${txtBlock}`, `正在发送给 ${contact}...`); 
        };
        viewport.querySelector('#snap-chat-send')?.addEventListener('click', handleSnapSend);   
        viewport.querySelector('#snap-chat-input')?.addEventListener('keydown', e => {
            if (e.key === 'Enter') handleSnapSend();
        }); 
    };

    // --- 渲染 Tinder (划卡 + 多图描述切换 + 配对私聊) ---
    const renderTinderApp = (viewport) => {
        const deletedMatches = localConfig.tinderDeletedMatches || [];
        const availableCards = runtimeDB.tinderCards.filter(
            c => !localConfig.tinderPassedNames.includes(c.name) && !localConfig.tinderLikedNames.includes(c.name) && !deletedMatches.includes(c.name)
        );
        const matchNames = Object.keys(runtimeDB.tinderMatches).filter(n => !deletedMatches.includes(n));

        // 如果打开了某个配对私聊（Tinder 专属聊天界面）
        if (uiState.tinderTab === 'matches' && uiState.tinderActiveChat && runtimeDB.tinderMatches[uiState.tinderActiveChat]) {
            const mChat = runtimeDB.tinderMatches[uiState.tinderActiveChat];
            const cardProfile = runtimeDB.tinderCards.find(c => c.name === mChat.name);
            const likedMsgList = Array.isArray(localConfig.tinderLikedMsgs) ? localConfig.tinderLikedMsgs : [];
            const hasOlderTinderMsg = mChat.messages.some(m => !m.isLatest);
            let tinderNewDividerInserted = false;

            const matchMetaText = cardProfile
                ? `${cardProfile.age ? `${cardProfile.age}岁 · ` : ''}${cardProfile.job || ''}${cardProfile.distance ? ` · ${cardProfile.distance}` : ''}`
                : `你们在 ${mChat.matchedTime} 配对成功`;

            const msgsHtml = mChat.messages.map((m, idx) => {
                let dividerHtml = '';
                if (hasOlderTinderMsg && m.isLatest && !tinderNewDividerInserted) {
                    tinderNewDividerInserted = true;
                    dividerHtml = `
                        <div class="tinder-chat-divider">
                            <span class="tinder-chat-divider-line"></span>
                            <span class="tinder-chat-divider-badge">NEW MESSAGES</span>
                            <span class="tinder-chat-divider-line"></span>
                        </div>
                    `;
                }
                const isMe = Boolean(m.isMine || isUserSelfName(m.sender) || m.sender !== mChat.name);
                const msgKey = `${mChat.name}::${idx}::${String(m.text || '').slice(0, 16)}`;
                const isLikedMsg = likedMsgList.includes(msgKey);
                const safeKeyAttr = msgKey.replace(/"/g, '&quot;');

                if (isMe) {
                    return `
                        ${dividerHtml}
                        <div class="tinder-msg-row is-me">
                            <div class="tinder-msg-col">
                                <div class="tinder-bubble-wrap">
                                    <div class="tinder-bubble">${m.text}</div>
                                </div>
                                <div class="tinder-msg-time">
                                    <span>${m.time}</span>
                                    <span>· 已发送</span>
                                </div>
                            </div>
                        </div>
                    `;
                }

                return `
                    ${dividerHtml}
                    <div class="tinder-msg-row is-other">
                        ${renderAvatarHtml(mChat.name, 'tinder-mini-ava')}
                        <div class="tinder-msg-col">
                            <div class="tinder-bubble-wrap">
                                <div class="tinder-bubble">${m.text}</div>
                                <button class="tinder-msg-like-btn ${isLikedMsg ? 'liked' : ''}" data-tinder-like-msg="${safeKeyAttr}" title="点赞这条消息" aria-label="点赞消息">
                                    <i class="${isLikedMsg ? 'fas' : 'far'} fa-heart"></i>
                                </button>
                            </div>
                            <div class="tinder-msg-time">${m.time}</div>
                        </div>
                    </div>
                `;
            }).join('');

            const icebreakers = [
                'Hey! 很高兴和你配对 ✨',
                '你的 Bio 很有意思，今晚有空聊聊吗？',
                '真巧，居然在这里刷到你'
            ];

            const streamContentHtml = mChat.messages.length > 0
                ? `
                    <div class="tinder-match-banner">
                        <span class="tinder-match-pill"><i class="fas fa-fire-flame-curved"></i> YOU MATCHED · ${mChat.matchedTime}</span>
                        <div class="tinder-match-meta">${matchMetaText}</div>
                    </div>
                    ${msgsHtml}
                `
                : `
                    <div class="tinder-empty-hero">
                        <div class="tinder-chat-avatar-ring">${renderAvatarHtml(mChat.name)}</div>
                        <div class="tinder-empty-title">你与 ${mChat.name} 配对成功</div>
                        <div class="tinder-empty-sub">${matchMetaText}<br>发一句开场白开启你们的对话吧</div>
                        <div class="tinder-icebreaker-list">
                            ${icebreakers.map(txt => `<button class="tinder-icebreaker-chip" data-tinder-ice="${txt.replace(/"/g, '&quot;')}">${txt}</button>`).join('')}
                        </div>
                    </div>
                `;

            viewport.innerHTML = `
                <div class="tinder-chat-shell">
                    <div class="tinder-chat-header">
                        <button class="tinder-chat-nav-btn" id="tinder-back-matches" title="返回配对列表" aria-label="返回">
                            <i class="fas fa-chevron-left"></i>
                        </button>
                        <div class="tinder-chat-peer">
                            <div class="tinder-chat-avatar-ring">${renderAvatarHtml(mChat.name, '', { editable: true })}</div>
                            <div class="tinder-chat-peer-name">
                                <span>${mChat.name}</span>
                                <i class="fas fa-circle-check tinder-verified-badge" title="Tinder 配对对象"></i>
                            </div>
                        </div>
                        <div class="tinder-chat-actions">
                            <button class="tinder-chat-nav-btn" id="tinder-chat-sync-ai" title="刷新与该配对对象的私聊" aria-label="刷新私聊">
                                <i class="fas fa-wand-magic-sparkles"></i>
                            </button>
                            <button class="tinder-chat-nav-btn danger" id="tinder-unmatch-chat-btn" title="解除配对并删除好友" aria-label="解除配对">
                                <i class="fas fa-shield-halved"></i>
                            </button>
                        </div>
                    </div>

                    <div class="scroll-y tinder-chat-stream" id="tinder-chat-scroll">
                        ${streamContentHtml}
                    </div>

                    <div class="tinder-composer-bar">
                        <div class="tinder-composer-pill">
                            <input class="tinder-composer-input" id="tinder-msg-input" placeholder="输入消息...">
                            <button class="tinder-send-pill-btn" id="tinder-msg-send" title="发送消息" aria-label="发送">
                                <span>发送</span>
                                <i class="fas fa-paper-plane"></i>
                            </button>
                        </div>
                    </div>
                </div>
            `;

            const tinderScrollEl = viewport.querySelector('#tinder-chat-scroll');
            if (tinderScrollEl) tinderScrollEl.scrollTop = tinderScrollEl.scrollHeight;

            viewport.querySelector('#tinder-back-matches')?.addEventListener('click', () => {
                uiState.tinderActiveChat = null;
                renderCurrentApp();
            });

            viewport.querySelector('#tinder-chat-sync-ai')?.addEventListener('click', () => {
                sendToTavernChat(`【Tinder】我打开 Tinder 查看与 ${mChat.name} 的最新配对私聊消息。`, `正在刷新与 ${mChat.name} 的私聊...`);
            });

            viewport.querySelector('#tinder-unmatch-chat-btn')?.addEventListener('click', () => {
                const targetName = mChat.name;
                uiState.confirmModalConfig = {
                    title: '解除 Tinder 配对',
                    desc: `确定要解除与 ${targetName} 的 Tinder 配对并删除该好友吗？`,
                    confirmText: '解除配对',
                    isDanger: true,
                    onConfirm: () => {
                        if (!Array.isArray(localConfig.tinderDeletedMatches)) localConfig.tinderDeletedMatches = [];
                        if (!localConfig.tinderDeletedMatches.includes(targetName)) localConfig.tinderDeletedMatches.push(targetName);
                        localConfig.tinderLikedNames = (localConfig.tinderLikedNames || []).filter(n => n !== targetName);
                        delete runtimeDB.tinderMatches[targetName];
                        uiState.tinderActiveChat = null;
                        saveLocalConfig();
                        notifyIsland(`已解除与 ${targetName} 的配对`);
                    }
                };
                renderCurrentApp();
            });

            viewport.querySelectorAll('[data-tinder-like-msg]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const key = btn.getAttribute('data-tinder-like-msg');
                    if (!key) return;
                    if (!Array.isArray(localConfig.tinderLikedMsgs)) localConfig.tinderLikedMsgs = [];
                    const idx = localConfig.tinderLikedMsgs.indexOf(key);
                    if (idx >= 0) localConfig.tinderLikedMsgs.splice(idx, 1);
                    else localConfig.tinderLikedMsgs.push(key);
                    saveLocalConfig();
                    renderCurrentApp();
                });
            });

            viewport.querySelectorAll('[data-tinder-ice]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const text = btn.getAttribute('data-tinder-ice') || '';
                    const inp = viewport.querySelector('#tinder-msg-input');
                    if (inp) {
                        inp.value = text;
                        inp.focus();
                    }
                });
            });

            const sendTinderMsg = () => {
                const inp = viewport.querySelector('#tinder-msg-input');
                const val = inp?.value.trim();
                if (!val) return;
                inp.value = '';
                const myName = (localConfig.igUserProfile && localConfig.igUserProfile.name) ? localConfig.igUserProfile.name : 'Me';
                const nowTime = getDisplayTime();
                mChat.messages.push({
                    sender: myName,
                    text: val,
                    time: nowTime,
                    isMine: true,
                    isLatest: true
                });
                renderCurrentApp();
                const tinderBlock = `<tinder_data>\n[MyMatchMsg|${mChat.name}|${myName}|${val}|${nowTime}]\n</tinder_data>`;
                sendToTavernChat(`【Tinder】我在 Tinder 配对私聊中给 ${mChat.name} 发消息：\n${tinderBlock}`, '正在发送 Tinder 私信...');
            };
            viewport.querySelector('#tinder-msg-send')?.addEventListener('click', sendTinderMsg);
            viewport.querySelector('#tinder-msg-input')?.addEventListener('keydown', e => {
                if (e.key === 'Enter') sendTinderMsg();
            });
            return;
        }

        // 顶部导航栏
        let bodyHtml = '';
        if (uiState.tinderTab === 'swipe') {
            if (availableCards.length === 0) {
                bodyHtml = `
                    <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;gap:14px;">
                        <div style="width:72px;height:72px;border-radius:50%;background:var(--tinder-gradient);display:flex;align-items:center;justify-content:center;color:#fff;font-size:30px;box-shadow:0 8px 24px rgba(253,41,123,0.35);">
                            <i class="fas fa-satellite-dish"></i>
                        </div>
                        <div style="font-size:15px;font-weight:800;">暂无附近推荐卡片</div>
                        <div style="display:flex;gap:10px;">
                            <button class="composer-send-btn" id="tinder-fetch-more" style="background:var(--tinder-gradient);padding:9px 16px;">🔥 扫描附近新的人</button>
                            <button class="composer-send-btn" id="tinder-reset-local" style="background:var(--ios-text-secondary);padding:9px 14px;">重置已滑卡片</button>
                        </div>
                    </div>
                `;
            } else {
                const card = availableCards[0]; 
                const rawPhotos = card.photos.length > 0 ? card.photos : ['一张充满氛围感的个人照片'];
                const photos = rawPhotos.map(p => String(p || '').replace(/^\s*(?:【(?:画面|配图|照片)\d*】|(?:照片|配图|图|画面)\s*\d*\s*[：:])\s*/i, '').trim());
                const safeIdx = uiState.tinderCardPhotoIdx % photos.length;    
                const barsHtml = photos.map((_, i) => `<div class="tinder-bar ${i === safeIdx ? 'active' : ''}" data-photo-idx="${i}"></div>`).join('');
                const tagsHtml = card.tags.map(t => `<span class="tinder-tag">${t}</span>`).join('');  

                bodyHtml = `
                    <div class="tinder-deck-stage">
                        <div class="tinder-card">
                            <div class="tinder-photo-bars">${barsHtml}</div>

                            ${renderGenImageSlot({
                                appType: 'tinder',
                                slotId: `${card.name}_${safeIdx}`,
                                author: card.name,
                                sceneText: photos[safeIdx],
                                isLatest: Boolean(card.isLatest),
                                badgeText: photos.length > 1 ? `${safeIdx + 1}/${photos.length}` : '',
                                innerClickAttr: `id="tinder-cycle-photo" style="cursor:pointer;" title="点击切换下一张照片 (${safeIdx + 1}/${photos.length})"`
                            })}

                            <div class="tinder-bio-info">
                                <div class="tinder-name-line">
                                    ${renderAvatarHtml(card.name)}
                                    <span>${card.name}, ${card.age}</span>
                                </div>
                                <div class="tinder-job-line"><i class="fas fa-location-dot"></i> ${card.distance} · ${card.job}</div>
                                <div class="tinder-bio-text">“${card.bio}”</div>
                                <div class="tinder-tags-row">${tagsHtml}</div>
                            </div>
                        </div>

                        <div class="tinder-controls">
                            <button class="tinder-circle-btn nope" id="tinder-btn-nope" title="左滑无感"><i class="fas fa-xmark"></i></button>
                            <button class="tinder-circle-btn super" id="tinder-btn-super" title="Super Like"><i class="fas fa-star"></i></button>
                            <button class="tinder-circle-btn like" id="tinder-btn-like" title="右滑喜欢"><i class="fas fa-heart"></i></button>
                        </div>
                    </div>
                `;
            }
        } else {
            // 配对列表页
            const allMatched = Array.from(new Set([...matchNames, ...localConfig.tinderLikedNames])).filter(n => !deletedMatches.includes(n));
            bodyHtml = `
                <div class="scroll-y">
                    ${allMatched.length === 0 ? `
                        <div style="padding:40px 20px;text-align:center;color:var(--ios-text-secondary);font-size:13px;">
                            还没有配对记录，快去划卡页面右滑心仪的对象吧！
                        </div>
                    ` : allMatched.map(name => {
                        const mObj = runtimeDB.tinderMatches[name];
                        const lastM = mObj && mObj.messages.length > 0 ? mObj.messages[mObj.messages.length - 1].text : '已右滑喜欢，点击发起对话';
                        return `
                            <div class="snap-thread-item" data-open-match="${name.replace(/"/g, '&quot;')}">
                                ${renderAvatarHtml(name)}
                                <div class="snap-thread-info">
                                    <div class="snap-thread-name">${name} <span style="font-size:10px;color:#fd297b;">❤️ MATCH</span></div>
                                    <div class="snap-status-line">${lastM}</div>
                                </div>
                                <i class="fas fa-chevron-right" style="font-size:12px;color:var(--ios-text-muted);"></i>
                            </div>
                        `;
                    }).join('')}
                </div>
            `;
        }

        viewport.innerHTML = `
            <div class="tinder-container">
                <div class="tinder-header">
                    <div class="tinder-logo">
                        <i class="fas fa-chevron-left" id="tinder-back-home" style="cursor:pointer;color:var(--ios-text-primary);-webkit-text-fill-color:initial;font-size:15px;margin-right:4px;"></i>
                        <i class="fas fa-fire-flame-curved"></i>
                        <span>Tinder</span>
                    </div>
                    <div style="display:flex;align-items:center;gap:12px;">
                        <div class="ig-mode-pill">
                            <button class="ig-mode-btn ${uiState.tinderTab === 'swipe' ? 'active' : ''}" data-tinder-tab="swipe">划卡</button>
                            <button class="ig-mode-btn ${uiState.tinderTab === 'matches' ? 'active' : ''}" data-tinder-tab="matches">配对 (${matchNames.length})</button>
                        </div>
                        <i class="fas fa-wand-magic-sparkles" id="tinder-sync-ai" style="cursor:pointer;font-size:15px;color:#fd297b;" title="刷新Tinder推荐与配对消息"></i>
                    </div>
                </div>
                ${bodyHtml}
            </div>
        `;

        viewport.querySelector('#tinder-back-home')?.addEventListener('click', () => {
            uiState.currentApp = 'home';
            renderCurrentApp();   
        });

        viewport.querySelector('#tinder-sync-ai')?.addEventListener('click', () => {
            if (uiState.tinderTab === 'matches') {
                sendToTavernChat('【Tinder】我打开 Tinder 查看最新的配对列表与私信消息。', '正在刷新 Tinder 配对消息...');
            } else {
                sendToTavernChat('【Tinder】我打开 Tinder 刷新附近的人，请生成新的推荐资料卡。', '正在刷新 Tinder 推荐卡...');
            }
        });

        viewport.querySelectorAll('[data-tinder-tab]').forEach(btn => {
            btn.addEventListener('click', () => {
                uiState.tinderTab = btn.getAttribute('data-tinder-tab');
                uiState.tinderActiveChat = null;
                renderCurrentApp();
            });
        });

        viewport.querySelector('#tinder-cycle-photo')?.addEventListener('click', () => {
            uiState.tinderCardPhotoIdx++;
            renderCurrentApp();
        });

        viewport.querySelectorAll('[data-photo-idx]').forEach(bar => {
            bar.addEventListener('click', () => {
                uiState.tinderCardPhotoIdx = parseInt(bar.getAttribute('data-photo-idx')) || 0;
                renderCurrentApp();
            });
        });

        viewport.querySelector('#tinder-btn-nope')?.addEventListener('click', () => {
            const card = availableCards[0];
            if (!card) return;
            localConfig.tinderPassedNames.push(card.name);
            uiState.tinderCardPhotoIdx = 0;
            saveLocalConfig();
            notifyIsland(`已左滑跳过 ${card.name}`);
            renderCurrentApp();
        });

        const handleLikeCard = (isSuper = false) => {
            const card = availableCards[0];
            if (!card) return;
            localConfig.tinderLikedNames.push(card.name);
            uiState.tinderCardPhotoIdx = 0;
            if (!runtimeDB.tinderMatches[card.name]) {
                runtimeDB.tinderMatches[card.name] = { name: card.name, matchedTime: 'JUST NOW', messages: [] };
            }
            saveLocalConfig();
            renderCurrentApp();
            sendToTavernChat(
                `【Tinder】我在 Tinder 上对「${card.name}」（${card.job}）进行了${isSuper ? ' Super Like 超级喜欢' : '右滑喜欢'}，触发了配对！请生成对方配对成功后的反应与第一条私聊消息。`,
                `🔥 已右滑喜欢 ${card.name}！`,
                () => {
                    const i = localConfig.tinderLikedNames.lastIndexOf(card.name);
                    if (i >= 0) localConfig.tinderLikedNames.splice(i, 1);
                    uiState.tinderCardPhotoIdx = 0;
                }
            );
        };

        viewport.querySelector('#tinder-btn-like')?.addEventListener('click', () => handleLikeCard(false));
        viewport.querySelector('#tinder-btn-super')?.addEventListener('click', () => handleLikeCard(true));

        viewport.querySelector('#tinder-fetch-more')?.addEventListener('click', () => {
            sendToTavernChat('【Tinder】我打开 Tinder 继续刷附近的人，请生成新的推荐资料卡。', '正在扫描附近的人...');
        });

        viewport.querySelector('#tinder-reset-local')?.addEventListener('click', () => {
            localConfig.tinderPassedNames = [];
            localConfig.tinderLikedNames = [];
            localConfig.tinderDeletedMatches = [];
            saveLocalConfig();
            renderCurrentApp();
        });

        viewport.querySelectorAll('[data-open-match]').forEach(el => {
            el.addEventListener('click', (e) => {
                if (e.target.closest('[data-npc-avatar]')) return;   
                const name = el.getAttribute('data-open-match');    
                if (!runtimeDB.tinderMatches[name]) {   
                    runtimeDB.tinderMatches[name] = { name, matchedTime: 'RECENTLY', messages: [] };   
                }
                uiState.tinderActiveChat = name;
                renderCurrentApp();
            });    
        });  
    };

    // --- 渲染 Telegram 群聊 App (群列表 / 新建群聊 / 群消息 / 引用回复 / 成员弹窗 / 刷新 / 退群) ---
    const TG_PLANE_SVG = `
        <svg class="tg-app-svg" viewBox="0 0 240 240" aria-hidden="true">
            <path fill="#C8DAEA" d="M98 175c-3.888 0-3.227-1.468-4.568-5.17L82 132.207 170 80"/>
            <path fill="#A9C9DD" d="M98 175c3 0 4.325-1.372 6-3l16-15.558-19.958-12.035"/>
            <path fill="#FFFFFF" d="M100.04 144.41l48.36 35.729c5.519 3.045 9.501 1.468 10.876-5.123l19.685-92.763c2.015-8.08-3.08-11.746-8.36-9.349l-115.59 44.571c-7.89 3.165-7.843 7.567-1.438 9.528l29.663 9.259 68.673-43.325c3.242-1.966 6.218-.91 3.776 1.258"/>
        </svg>
    `;
    // 拆分群公告中的只读在线/成员人数前缀与可编辑公告正文
    const splitTgAnnouncement = (raw) => {
        const text = String(raw || '').trim();
        if (!text) return { statusPrefix: '', noticeBody: '' };
        const m = text.match(/^([^·｜|]+?(?:members?|online|人在线|成员|在线)[^·｜|]*?)(?:\s*[·｜|]\s*([\s\S]*))?$/i);
        if (m) {
            return {
                statusPrefix: m[1].trim(),
                noticeBody: (m[2] || '').trim()
            };
        }
        return { statusPrefix: '', noticeBody: text };
    };
    const joinTgAnnouncement = (statusPrefix, noticeBody) => {
        const prefix = String(statusPrefix || '').trim();
        const body = String(noticeBody || '').trim();
        if (prefix && body) return `${prefix} · ${body}`;
        return prefix || body;
    };

    const tgSenderColors = ['#2aabee', '#e17076', '#7bc862', '#e5a93c', '#a695e7', '#ee7aae', '#6ec9cb'];
    const getTgSenderColor = (name) => {
        const s = String(name || 'A');
        let h = 0;
        for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 997;
        return tgSenderColors[h % tgSenderColors.length];
    };

    const renderTelegramApp = (viewport) => {
        const leftSet = new Set(localConfig.tgLeftGroups || []);
        const mutedSet = new Set(localConfig.tgMutedGroups || []);
        const deletedIds = localConfig.tgDeletedMsgIds || [];
        const recalledIds = localConfig.tgRecalledMsgIds || [];
        const getTgLocalFp = (groupId, msg) => `fp::${groupId}::${msg.type || 'TEXT'}::${msg.content || ''}`;
        const isTgMsgRecalled = (groupId, msg) => Boolean(msg && (recalledIds.includes(msg.id) || recalledIds.includes(getTgLocalFp(groupId, msg))));
        const activeGroupIds = Object.keys(runtimeDB.tgGroups || {}).filter(gid => !leftSet.has(gid));

        // 汇总已有熟人名单，供新建群聊时快捷点选拉人
        const knownPeopleSet = new Set();
        Object.keys(runtimeDB.snapThreads || {}).forEach(n => { if (!isInvalidContactName(n)) knownPeopleSet.add(n); });
        Object.keys(runtimeDB.tinderMatches || {}).forEach(n => { if (!isInvalidContactName(n)) knownPeopleSet.add(n); });
        Object.keys(runtimeDB.phoneContacts || {}).forEach(n => { if (!isInvalidContactName(n)) knownPeopleSet.add(n); });
        (runtimeDB.igPosts || []).forEach(p => { if (p && p.author && !isInvalidContactName(p.author)) knownPeopleSet.add(p.author); });
        const quickInviteList = Array.from(knownPeopleSet).slice(0, 10);

        const parseTgQuote = (rawText) => {
            const text = String(rawText || '');
            const m = text.match(/^↩️\s*回复\s*([^:：\n]+)[：:]\s*([^\n|]+)\s*(?:\|\s*|\n)([\s\S]*)$/);
            if (m) {
                return { quoteAuthor: m[1].trim(), quoteText: m[2].trim(), body: m[3].trim() };
            }
            return { quoteAuthor: '', quoteText: '', body: text };
        };

        // 1) 未进入具体群聊时：渲染群聊列表页
        if (!uiState.tgActiveGroupId || !runtimeDB.tgGroups[uiState.tgActiveGroupId] || leftSet.has(uiState.tgActiveGroupId)) {
            uiState.tgActiveGroupId = null;
            uiState.tgMoreMenuOpen = false;
            uiState.tgSelectMode = false;

            const createDrawerHtml = uiState.tgCreateOpen ? `
                <div style="padding:10px 14px;border-bottom:1px solid var(--ios-border);background:var(--ios-bg-primary);display:flex;flex-direction:column;gap:6px;">
                    <div style="font-size:11.5px;font-weight:700;color:var(--tg-blue);display:flex;align-items:center;justify-content:space-between;">
                        <span><i class="fas fa-users"></i> 新建 Telegram 群聊</span>
                        <span id="tg-cancel-create" style="cursor:pointer;color:var(--ios-text-secondary);font-weight:600;">收起 ✕</span>
                    </div>
                    <input class="modal-input" id="tg-new-group-name" placeholder="输入群聊名称（如：周末天台小队）...">
                    <input class="modal-input" id="tg-new-group-members" placeholder="拉入的成员全名（英文逗号分隔，如：Chloe Miller, Julian Vance）...">
                    ${quickInviteList.length > 0 ? `
                        <div class="tg-member-chips">
                            ${quickInviteList.map(n => `<span class="tg-member-chip" data-tg-quick-add="${n.replace(/"/g, '&quot;')}">+ ${n}</span>`).join('')}
                        </div>
                    ` : ''}
                    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:2px;">
                        <button class="composer-send-btn" id="tg-submit-create" style="background:var(--tg-blue);padding:7px 14px;">建群并通知成员</button>
                    </div>
                </div>
            ` : '';

            const listHtml = activeGroupIds.length === 0 ? `
                <div style="padding:48px 20px;text-align:center;color:var(--ios-text-secondary);font-size:13px;line-height:1.6;">
                    <div class="tg-brand-badge" style="width:44px;height:44px;padding:7px;margin:0 auto 10px;">${TG_PLANE_SVG}</div>
                    暂无 Telegram 群聊<br>点击右上角魔法棒刷新群聊消息，或点击「+」拉好友新建群聊
                </div>
            ` : activeGroupIds.map(gid => {
                const grp = runtimeDB.tgGroups[gid];
                const clearOff = (localConfig.tgClearedGroups && localConfig.tgClearedGroups[gid]) || 0;
                const visibleMsgs = grp.messages.slice(clearOff).filter(m => !deletedIds.includes(m.id));
                const lastMsg = visibleMsgs[visibleMsgs.length - 1];
                const unread = getTgGroupUnreadCount(gid);
                const isMuted = mutedSet.has(gid);
                const displayName = (localConfig.tgGroupNotes && localConfig.tgGroupNotes[gid]) || grp.name;
                let previewHtml = grp.announcement || `${grp.members.length || 2} 位成员`;
                if (lastMsg) {
                    if (isTgMsgRecalled(gid, lastMsg)) {
                        previewHtml = '↩️ 你撤回了一条消息';
                    } else {
                        const parsedPreview = lastMsg.type === 'PHOTO'
                            ? ('📷 ' + parseSnapContent(lastMsg.content).scene)
                            : (lastMsg.type === 'VOICE'
                                ? (() => {
                                    const v = parseVoiceContent(parseTgQuote(lastMsg.content).body);
                                    return `🎙️ 语音 (${v.duration}) ${v.text}`;
                                })()
                                : parseTgQuote(lastMsg.content).body);
                        previewHtml = lastMsg.type === 'SYSTEM'
                            ? parsedPreview
                            : `<span class="tg-list-sender-hi">${lastMsg.isMine ? 'You' : lastMsg.sender}:</span> ${parsedPreview}`;
                    }
                }
                return `
                    <div class="tg-list-item" data-open-tg-group="${gid.replace(/"/g, '&quot;')}">
                        ${renderAvatarHtml(grp.name, 'tg-list-ava')}
                        <div class="tg-list-body">
                            <div class="tg-list-top">
                                <div class="tg-list-name">
                                    <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${displayName}</span>
                                    ${isMuted ? `<i class="fas fa-volume-xmark" style="font-size:11px;color:var(--ios-text-muted);flex-shrink:0;"></i>` : ''}
                                </div>
                                <span class="tg-list-time">${lastMsg ? lastMsg.time : ''}</span>
                            </div>
                            <div class="tg-list-bottom">
                                <div class="tg-list-preview">${previewHtml}</div>
                                ${unread > 0 ? `<span class="tg-unread-badge ${isMuted ? 'muted' : ''}">${unread}</span>` : ''}
                            </div>
                        </div>
                    </div>
                `;
            }).join('');

            viewport.innerHTML = `
                <div class="tg-container">
                    <div class="tg-header is-list-nav">
                        <button class="tg-back-btn" id="tg-back-home" title="返回桌面" aria-label="返回桌面">
                            <i class="fas fa-chevron-left"></i>
                        </button>
                        <div class="tg-list-brand">
                            <span class="tg-brand-badge">${TG_PLANE_SVG}</span>
                            <span>Telegram</span>
                        </div>
                        <div class="tg-header-actions">
                            <i class="fas fa-pen-to-square tg-icon-action" id="tg-toggle-create" title="新建群聊"></i>
                            <i class="fas fa-wand-magic-sparkles tg-icon-action" id="tg-sync-all" title="刷新全部群聊消息"></i>
                        </div>
                    </div>

                    ${createDrawerHtml}

                    <div class="scroll-y">${listHtml}</div>
                </div>
            `;

            viewport.querySelector('#tg-back-home')?.addEventListener('click', () => {
                uiState.currentApp = 'home';
                renderCurrentApp();
            });

            viewport.querySelector('#tg-toggle-create')?.addEventListener('click', () => {
                uiState.tgCreateOpen = !uiState.tgCreateOpen;
                renderCurrentApp();
                if (uiState.tgCreateOpen) shadow.getElementById('tg-new-group-name')?.focus();
            });

            viewport.querySelector('#tg-cancel-create')?.addEventListener('click', () => {
                uiState.tgCreateOpen = false;
                renderCurrentApp();
            });

            viewport.querySelectorAll('[data-tg-quick-add]').forEach(chip => {
                chip.addEventListener('click', () => {
                    const mInp = viewport.querySelector('#tg-new-group-members');
                    if (!mInp) return;
                    const name = chip.getAttribute('data-tg-quick-add');
                    const curList = mInp.value.split(/[,，、]/).map(s => s.trim()).filter(Boolean);
                    if (!curList.includes(name)) curList.push(name);
                    mInp.value = curList.join(', ');
                });
            });

            viewport.querySelector('#tg-submit-create')?.addEventListener('click', () => {
                const gName = viewport.querySelector('#tg-new-group-name')?.value.trim();
                const gMembersRaw = viewport.querySelector('#tg-new-group-members')?.value.trim() || '';
                if (!gName) return notifyIsland('请先输入群聊名称');
                const myName = (localConfig.igUserProfile && localConfig.igUserProfile.name) ? localConfig.igUserProfile.name : 'Me';
                const members = Array.from(new Set([
                    ...gMembersRaw.split(/[,，、]/).map(s => s.trim()).filter(Boolean),
                    myName
                ]));
                const newGid = 'tg_user_' + Date.now().toString().slice(-4);
                const nowTime = getDisplayTime();
                runtimeDB.tgGroups[newGid] = {
                    id: newGid,
                    name: gName,
                    members,
                    announcement: `${members.length} members · 刚刚创建`,
                    messages: [
                        { id: `${newGid}_init`, sender: 'SYSTEM', type: 'SYSTEM', content: `你创建了群聊「${gName}」`, time: nowTime, isMine: false, isLatest: true }
                    ]
                };
                uiState.tgCreateOpen = false;
                uiState.tgActiveGroupId = newGid;
                markTgGroupAsRead(newGid);
                renderCurrentApp();
                const grpBlock = `<tg_data>\n[MyGroup|${newGid}|${gName}|${members.join(', ')}|${members.length} members]\n</tg_data>`;
                sendToTavernChat(
                    `【Telegram】我在 Telegram 上新建了群聊「${gName}」，并拉入了成员：${members.join(', ')}。请在 <tg_data> 中输出该群的 [Group] 以及群成员被拉进群后的群聊发言：\n${grpBlock}`,
                    `已创建群聊「${gName}」`,
                    () => {
                        delete runtimeDB.tgGroups[newGid];
                        if (uiState.tgActiveGroupId === newGid) uiState.tgActiveGroupId = null;
                    }
                );
            });

            viewport.querySelector('#tg-sync-all')?.addEventListener('click', () => {
                sendToTavernChat('【Telegram】我打开手机刷新查看最新的 Telegram 群聊动态与消息（含群文字、图片与 VOICE 语音消息）。', '正在刷新 Telegram 群聊...');
            });

            viewport.querySelectorAll('[data-open-tg-group]').forEach(row => {
                row.addEventListener('click', (e) => {
                    if (e.target.closest('[data-npc-avatar]')) return;
                    const gid = row.getAttribute('data-open-tg-group');
                    markTgGroupAsRead(gid);
                    uiState.tgActiveGroupId = gid;
                    uiState.tgMoreMenuOpen = false;
                    uiState.tgReplyTarget = null;
                    uiState.tgPhotoComposeOpen = false;
                    renderCurrentApp();
                });
            });
            return;
        }

        // 2) 进入单个 Telegram 群聊内页
        const gid = uiState.tgActiveGroupId;
        const grp = runtimeDB.tgGroups[gid];
        markTgGroupAsRead(gid);
        const clearOffset = (localConfig.tgClearedGroups && localConfig.tgClearedGroups[gid]) || 0;
        const activeMessages = grp.messages.slice(clearOffset).filter(m => !deletedIds.includes(m.id));
        const isMuted = mutedSet.has(gid);

        if (uiState.tgSelectMode && uiState.tgSelectGroupId !== gid) {
            uiState.tgSelectMode = false;
            uiState.tgSelectedKeys = [];
        }
        const inSelect = uiState.tgSelectMode;
        const allMsgIds = activeMessages.map(m => m.id);
        uiState.tgSelectedKeys = (uiState.tgSelectedKeys || []).filter(k => allMsgIds.includes(k));
        const selectedCount = uiState.tgSelectedKeys.length;

        const hasOlderMsg = activeMessages.some(m => !m.isLatest);
        let newDividerInserted = false;

        const renderTgMsgBubble = (m) => {
            if (isTgMsgRecalled(gid, m)) {
                return `<div class="tg-sys-pill">↩️ 你撤回了一条消息 · ${m.time}</div>`;
            }
            if (m.type === 'SYSTEM') {
                return `<div class="tg-sys-pill">${m.content} · ${m.time}</div>`;
            }
            const isMe = Boolean(m.isMine || isUserSelfName(m.sender));
            const senderColor = getTgSenderColor(m.sender);
            const parsed = parseTgQuote(m.content);
            const quoteHtml = parsed.quoteAuthor ? `
                <div class="tg-reply-quote">
                    <div class="tg-reply-quote-author">${parsed.quoteAuthor}</div>
                    <div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${parsed.quoteText}</div>
                </div>
            ` : '';
            let bodyContentHtml = '';
            if (m.type === 'PHOTO') {
                const { scene, caption } = parseSnapContent(parsed.body);
                bodyContentHtml = `
                    <div style="margin-top:2px;">
                        ${renderGenImageSlot({
                            appType: 'tg',
                            slotId: m.id,
                            author: m.sender,
                            sceneText: scene,
                            isLatest: Boolean(m.isLatest)
                        })}
                    </div>
                    ${caption ? `<div class="tg-msg-text" style="margin-top:5px;">${caption}</div>` : ''}
                `;
            } else if (m.type === 'VOICE') {
                bodyContentHtml = renderTgVoiceHtml(m, parsed.body);
            } else {
                bodyContentHtml = `<div class="tg-msg-text">${parsed.body}</div>`;
            }
            const safeSender = String(m.sender || '').replace(/"/g, '&quot;');
            const rawSnippet = m.type === 'PHOTO'
                ? parseSnapContent(parsed.body).scene
                : (m.type === 'VOICE'
                    ? (() => { const v = parseVoiceContent(parsed.body); return `[语音 ${v.duration}] ${v.text}`; })()
                    : parsed.body);
            const safeSnippet = rawSnippet.slice(0, 36).replace(/"/g, '&quot;');
            const recallLabel = m.type === 'PHOTO'
                ? (() => {
                    const p = parseSnapContent(parsed.body);
                    return `图片（${p.scene}）${p.caption ? ' / ' + p.caption : ''}`;
                })()
                : (m.type === 'VOICE'
                    ? (() => {
                        const v = parseVoiceContent(parsed.body);
                        return `语音(${v.duration})：${v.text}`;
                    })()
                    : parsed.body);

            if (isMe) {
                return `
                    <div class="tg-msg-row is-me">
                        <div class="tg-bubble">
                            ${quoteHtml}
                            ${bodyContentHtml}
                            <div class="tg-bubble-meta">
                                ${!inSelect ? `<button class="tg-inline-reply-btn tg-inline-recall-btn" data-tg-recall-id="${String(m.id).replace(/"/g, '&quot;')}" data-tg-recall-type="${String(m.type || 'TEXT').replace(/"/g, '&quot;')}" data-tg-recall-raw="${String(m.content || '').replace(/"/g, '&quot;')}" data-tg-recall-text="${recallLabel.replace(/"/g, '&quot;')}" title="撤回这条消息">撤回</button><button class="tg-inline-reply-btn" data-tg-reply-sender="${safeSender}" data-tg-reply-text="${safeSnippet}" title="引用回复"><i class="fas fa-reply"></i></button>` : ''}
                                <span>${m.time}</span>
                                <i class="fas fa-check-double tg-check-icon"></i>
                            </div>
                        </div>
                    </div>
                `;
            }

            return `
                <div class="tg-msg-row is-other">
                    ${renderAvatarHtml(m.sender, 'tg-mini-ava')}
                    <div class="tg-bubble">
                        <div class="tg-sender-row">
                            <span class="tg-sender-name" style="color:${senderColor};" data-tg-mention="${safeSender}" title="点击 @${safeSender}">${m.sender}</span>
                        </div>
                        ${quoteHtml}
                        ${bodyContentHtml}
                        <div class="tg-bubble-meta">
                            ${!inSelect ? `<button class="tg-inline-reply-btn" data-tg-reply-sender="${safeSender}" data-tg-reply-text="${safeSnippet}" title="引用回复"><i class="fas fa-reply"></i> 回复</button>` : ''}
                            <span>${m.time}</span>
                        </div>
                    </div>
                </div>
            `;
        };

        const msgsHtml = activeMessages.length === 0
            ? `<div class="tg-sys-pill">群内暂无消息 · 点击右上角刷新或在下方发言</div>`
            : (inSelect ? `<div class="tg-sys-pill">点击气泡勾选要删除的群消息</div>` : '') + activeMessages.map(m => {
                let dividerHtml = '';
                if (!inSelect && hasOlderMsg && m.isLatest && !newDividerInserted) {
                    newDividerInserted = true;
                    dividerHtml = `
                        <div class="tg-new-divider">
                            <span class="tg-new-divider-pill">Unread Messages · 最新消息</span>
                        </div>
                    `;
                }
                const bubbleHtml = renderTgMsgBubble(m);
                if (!inSelect) return dividerHtml + bubbleHtml;
                const checked = uiState.tgSelectedKeys.includes(m.id);
                return `
                    <div class="snap-select-row ${checked ? 'checked' : ''}" data-tg-select-id="${m.id.replace(/"/g, '&quot;')}">
                        <span class="snap-select-check"><i class="fas fa-check"></i></span>
                        <div class="snap-select-body">${bubbleHtml}</div>
                    </div>
                `;
            }).join('');

        const dropdownHtml = uiState.tgMoreMenuOpen ? `
            <div class="snap-dropdown-menu">
                <div class="snap-menu-item" id="tg-menu-info">
                    <i class="fas fa-users"></i> 群资料与公告 (${grp.members.length})
                </div>
                <div class="snap-menu-item" id="tg-menu-chatbg">
                    <i class="fas fa-image"></i> 设置聊天背景
                </div>
                <div class="snap-menu-item" id="tg-menu-mute">
                    <i class="fas ${isMuted ? 'fa-bell' : 'fa-bell-slash'}"></i> ${isMuted ? '取消免打扰' : '开启免打扰'}
                </div>
                <div class="snap-menu-item" id="tg-menu-select">
                    <i class="fas fa-broom"></i> 多选删除记录
                </div>
                <div class="snap-menu-item danger" id="tg-menu-leave">
                    <i class="fas fa-right-from-bracket"></i> 退出群聊
                </div>
            </div>
        ` : '';

        const headerNoticeMeta = splitTgAnnouncement(grp.announcement);
        const headerSubtitle = headerNoticeMeta.statusPrefix || `${grp.members.length || 2} members`;
        const pinnedNoticeText = headerNoticeMeta.noticeBody || (headerNoticeMeta.statusPrefix ? '' : (grp.announcement || ''));

        viewport.innerHTML = `
            <div class="tg-container is-chat">
                <div class="tg-header is-chat-nav">
                    <button class="tg-back-btn" id="tg-back-list" title="返回群列表" aria-label="返回群列表">
                        <i class="fas fa-chevron-left"></i>
                    </button>
                    <div class="tg-title-center" id="tg-open-members-header" title="点击查看群成员与群公告">
                        <div class="tg-group-title">
                            <span style="overflow:hidden;text-overflow:ellipsis;">${grp.name}</span>
                            ${isMuted ? `<i class="fas fa-volume-xmark" style="font-size:10px;color:var(--ios-text-muted);flex-shrink:0;"></i>` : ''}
                        </div>
                        <div class="tg-group-sub">${headerSubtitle}</div>
                    </div>
                    <div class="tg-header-actions">
                        <i class="fas fa-wand-magic-sparkles tg-icon-action" id="tg-refresh-group" title="刷新本群新消息"></i>
                        <i class="fas fa-ellipsis-vertical tg-icon-action" id="tg-more-btn" style="color:var(--ios-text-secondary);" title="更多群操作"></i>
                        ${renderAvatarHtml(grp.name, 'tg-nav-avatar', { editable: true, isGroup: true })}
                    </div>
                </div>

                ${pinnedNoticeText ? `
                    <div class="tg-announce-bar" id="tg-announce-trigger" title="点击查看群资料与公告">
                        <span class="tg-pin-indicator"></span>
                        <div class="tg-pin-content">
                            <span class="tg-pin-label">Pinned Message</span>
                            <span class="tg-announce-text">${pinnedNoticeText}</span>
                        </div>
                        <i class="fas fa-thumbtack tg-pin-icon"></i>
                    </div>
                ` : ''}

                ${dropdownHtml}

                <div class="tg-chat-stage">
                    <div class="scroll-y tg-chat-area" id="tg-chat-scroll">
                        ${msgsHtml}
                    </div>

                    ${inSelect ? `
                        <div class="snap-select-bar">
                            <button class="modal-btn cancel" id="tg-sel-cancel">取消</button>
                            <button class="modal-btn cancel" id="tg-sel-all">${selectedCount === allMsgIds.length && allMsgIds.length > 0 ? '取消全选' : '全选'}</button>
                            <button class="modal-btn danger" id="tg-sel-delete" ${selectedCount === 0 ? 'disabled' : ''}>删除选中 (${selectedCount})</button>
                        </div>
                    ` : `
                        ${uiState.tgReplyTarget ? `
                            <div class="tg-reply-preview-bar">
                                <i class="fas fa-reply tg-reply-preview-icon"></i>
                                <span class="tg-reply-preview-line"></span>
                                <div style="flex:1;min-width:0;">
                                    <div style="font-weight:700;color:var(--tg-blue);font-size:11px;">Reply to ${uiState.tgReplyTarget.sender}</div>
                                    <div style="font-size:11px;color:var(--ios-text-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${uiState.tgReplyTarget.content}</div>
                                </div>
                                <i class="fas fa-xmark" id="tg-cancel-reply" style="cursor:pointer;color:var(--ios-text-muted);padding:4px;"></i>
                            </div>
                        ` : ''}
                        ${uiState.tgPhotoComposeOpen ? `
                            <div class="tg-compose-drawer">
                                <div class="snap-compose-header" style="color:var(--tg-blue);">
                                    <span><i class="fas fa-paperclip"></i> 发送群聊图片描述</span>
                                    <span id="tg-close-photo-sheet" style="cursor:pointer;color:var(--ios-text-secondary);font-weight:600;">收起 ✕</span>
                                </div>
                                <input class="modal-input" id="tg-photo-desc-input" placeholder="描述图片画面（如：刚点的冰美式与窗外雨景）...">
                                <div style="display:flex;gap:6px;align-items:center;">
                                    <input class="modal-input" id="tg-photo-caption-input" placeholder="附带配文（选填）..." style="flex:1;">
                                    <button class="composer-send-btn" id="tg-photo-submit-btn" style="background:var(--tg-blue);flex-shrink:0;padding:8px 14px;">发送图片</button>
                                </div>
                            </div>
                        ` : ''}
                        ${uiState.tgVoiceComposeOpen ? `
                            <div class="tg-compose-drawer">
                                <div class="snap-compose-header" style="color:var(--tg-blue);">
                                    <span style="display:inline-flex;align-items:center;gap:6px;"><span class="voice-rec-dot"></span> 录制 Telegram 群语音消息</span>
                                    <span id="tg-close-voice-sheet" style="cursor:pointer;color:var(--ios-text-secondary);font-weight:600;">收起 ✕</span>
                                </div>
                                <input class="modal-input" id="tg-voice-text-input" placeholder="说出群语音内容（如：我已经在楼下了，快出来！）...">
                                <div style="display:flex;gap:6px;align-items:center;">
                                    <input class="modal-input" id="tg-voice-tone-input" placeholder="声音状态/环境音（选填，如：边走边说，有车流声）..." style="flex:1;">
                                    <input class="modal-input" id="tg-voice-dur-input" placeholder="时长" title="选填，如 0:10，留空自动估算" style="width:58px;flex-shrink:0;text-align:center;padding:8px 4px;">
                                    <button class="composer-send-btn" id="tg-voice-submit-btn" style="background:var(--tg-blue);flex-shrink:0;padding:8px 12px;">发送语音</button>
                                </div>
                            </div>
                        ` : ''}
                        <div class="tg-composer">
                            <button class="tg-attach-btn ${uiState.tgPhotoComposeOpen ? 'active' : ''}" id="tg-toggle-photo-btn" title="发送群图片描述" aria-label="发送图片">
                                <i class="fas fa-paperclip"></i>
                            </button>
                            <div class="tg-input-pill">
                                <input class="tg-input-field" id="tg-chat-input" placeholder="Message">
                                <button class="tg-mic-inline-btn ${uiState.tgVoiceComposeOpen ? 'active' : ''}" id="tg-toggle-voice-btn" title="录制并发送 Telegram 群语音消息" aria-label="发送语音">
                                    <i class="fas fa-microphone"></i>
                                </button>
                            </div>
                            <button class="tg-send-circle-btn" id="tg-chat-send" title="发送" aria-label="发送">
                                <i class="fas fa-paper-plane"></i>
                            </button>
                        </div>
                    `}
                </div>
            </div>
        `;

        const scrollEl = viewport.querySelector('#tg-chat-scroll');
        if (scrollEl) {
            if (uiState.tgSelectMode && typeof uiState.tgScrollTop === 'number') {
                scrollEl.scrollTop = uiState.tgScrollTop;
            } else {
                scrollEl.scrollTop = scrollEl.scrollHeight;
            }
        }
        const rememberTgScroll = () => {
            uiState.tgScrollTop = scrollEl ? scrollEl.scrollTop : null;
        };
        const exitTgSelectMode = () => {
            uiState.tgSelectMode = false;
            uiState.tgSelectGroupId = null;
            uiState.tgSelectedKeys = [];
            uiState.tgScrollTop = null;
        };

        bindVoiceInteractions(viewport, 'tg');

        viewport.querySelector('#tg-back-list')?.addEventListener('click', () => {
            stopActiveVoicePlayback(false);
            uiState.tgActiveGroupId = null;
            uiState.tgMoreMenuOpen = false;
            uiState.tgReplyTarget = null;
            uiState.tgPhotoComposeOpen = false;
            uiState.tgVoiceComposeOpen = false;
            exitTgSelectMode();
            renderCurrentApp();
        });

        const openMembersModal = () => {
            uiState.tgMoreMenuOpen = false;
            uiState.tgMembersModalOpen = true;
            renderActiveModals();
        };
        viewport.querySelector('#tg-open-members-header')?.addEventListener('click', openMembersModal);
        viewport.querySelector('#tg-announce-trigger')?.addEventListener('click', openMembersModal);
        viewport.querySelector('#tg-menu-info')?.addEventListener('click', openMembersModal);

        const triggerGroupRefresh = () => {
            uiState.tgMoreMenuOpen = false;
            renderCurrentApp();
            sendToTavernChat(
                `【Telegram】我打开群聊「${grp.name}」（群聊ID：${grp.id}，成员：${grp.members.join(', ')}）刷新查看群里的最新讨论与消息。请在 <tg_data> 中保持群聊ID为 ${grp.id}，生成 2~5 条群成员的新发言（可根据情境穿插文字、图片或 VOICE 群语音消息）。`,
                `正在刷新「${grp.name}」群消息...`
            );
        };
        viewport.querySelector('#tg-refresh-group')?.addEventListener('click', triggerGroupRefresh);

        viewport.querySelector('#tg-more-btn')?.addEventListener('click', () => {
            uiState.tgMoreMenuOpen = !uiState.tgMoreMenuOpen;
            renderCurrentApp();
        });

        viewport.querySelector('#tg-menu-chatbg')?.addEventListener('click', () => {
            uiState.tgMoreMenuOpen = false;
            uiState.chatBgModal = {
                app: 'tg',
                targetId: gid,
                targetLabel: grp.name
            };
            renderCurrentApp();
        });

        viewport.querySelector('#tg-menu-mute')?.addEventListener('click', () => {
            uiState.tgMoreMenuOpen = false;
            if (!Array.isArray(localConfig.tgMutedGroups)) localConfig.tgMutedGroups = [];
            const idx = localConfig.tgMutedGroups.indexOf(gid);
            if (idx >= 0) {
                localConfig.tgMutedGroups.splice(idx, 1);
                notifyIsland(`已取消「${grp.name}」免打扰`);
            } else {
                localConfig.tgMutedGroups.push(gid);
                notifyIsland(`已开启「${grp.name}」免打扰`);
            }
            saveLocalConfig();
            renderCurrentApp();
        });

        viewport.querySelector('#tg-menu-select')?.addEventListener('click', () => {
            uiState.tgMoreMenuOpen = false;
            uiState.tgSelectMode = true;
            uiState.tgSelectGroupId = gid;
            uiState.tgSelectedKeys = [];
            uiState.tgScrollTop = null;
            renderCurrentApp();
        });

        viewport.querySelectorAll('[data-tg-select-id]').forEach(row => {
            row.addEventListener('click', () => {
                const mid = row.getAttribute('data-tg-select-id');
                const idx = uiState.tgSelectedKeys.indexOf(mid);
                if (idx >= 0) uiState.tgSelectedKeys.splice(idx, 1);
                else uiState.tgSelectedKeys.push(mid);
                rememberTgScroll();
                renderCurrentApp();
            });
        });

        viewport.querySelector('#tg-sel-cancel')?.addEventListener('click', () => {
            exitTgSelectMode();
            renderCurrentApp();
        });

        viewport.querySelector('#tg-sel-all')?.addEventListener('click', () => {
            const allSelected = uiState.tgSelectedKeys.length === allMsgIds.length && allMsgIds.length > 0;
            uiState.tgSelectedKeys = allSelected ? [] : allMsgIds.slice();
            rememberTgScroll();
            renderCurrentApp();
        });

        viewport.querySelector('#tg-sel-delete')?.addEventListener('click', () => {
            const picked = uiState.tgSelectedKeys.slice();
            if (picked.length === 0) return notifyIsland('请先勾选要删除的群消息');
            rememberTgScroll();
            uiState.confirmModalConfig = {
                title: '删除选中群消息',
                desc: `确定要删除「${grp.name}」中的 ${picked.length} 条选中消息吗？`,
                confirmText: '确认删除',
                isDanger: true,
                onConfirm: () => {
                    if (!Array.isArray(localConfig.tgDeletedMsgIds)) localConfig.tgDeletedMsgIds = [];
                    picked.forEach(id => {
                        if (!localConfig.tgDeletedMsgIds.includes(id)) localConfig.tgDeletedMsgIds.push(id);
                    });
                    saveLocalConfig();
                    exitTgSelectMode();
                    notifyIsland(`已删除 ${picked.length} 条群消息`);
                }
            };
            renderCurrentApp();
        });



        // 退出群聊（支持本地隐藏 + 暂存发给 AI 触发群友反应 + 撤销回滚 + 设置页恢复）
        viewport.querySelector('#tg-menu-leave')?.addEventListener('click', () => {
            uiState.tgMoreMenuOpen = false;
            uiState.confirmModalConfig = {
                title: '退出群聊',
                desc: `确定要退出群聊「${grp.name}」吗？退群动作将同步至酒馆上下文，后续可在设置中恢复该群。`,
                confirmText: '确认退群',
                isDanger: true,
                onConfirm: () => {
                    if (!Array.isArray(localConfig.tgLeftGroups)) localConfig.tgLeftGroups = [];
                    if (!localConfig.tgLeftGroups.includes(gid)) localConfig.tgLeftGroups.push(gid);
                    saveLocalConfig();
                    stopActiveVoicePlayback(false);
                    uiState.tgActiveGroupId = null;
                    uiState.tgReplyTarget = null;
                    uiState.tgPhotoComposeOpen = false;
                    uiState.tgVoiceComposeOpen = false;
                    exitTgSelectMode();
                    const leaveBlock = `<tg_data>\n[Group|${grp.id}|${grp.name}|${grp.members.join(', ')}|${grp.announcement || ''}]\n[GMsg|SYSTEM|SYSTEM|{{user}} left the group|${getDisplayTime()}]\n</tg_data>`;
                    sendToTavernChat(
                        `【Telegram】我退出了群聊「${grp.name}」（群聊ID：${grp.id}）。请生成群内成员发现我退群后的反应（可在群内议论或私聊联系我）：\n${leaveBlock}`,
                        `已退出群聊「${grp.name}」`,
                        () => {
                            localConfig.tgLeftGroups = (localConfig.tgLeftGroups || []).filter(id => id !== gid);
                            uiState.tgActiveGroupId = gid;
                        }
                    );
                }
            };
            renderCurrentApp();
        });

        // 撤回群聊消息（支持本地即时生效、同步酒馆上下文以及暂存撤销回滚）
        viewport.querySelectorAll('[data-tg-recall-id]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const msgId = btn.getAttribute('data-tg-recall-id');
                const msgType = btn.getAttribute('data-tg-recall-type') || 'TEXT';
                const rawContent = btn.getAttribute('data-tg-recall-raw') || '';
                const msgTxt = btn.getAttribute('data-tg-recall-text') || rawContent;
                if (!msgId) return;
                if (activeVoicePlay.id === msgId) stopActiveVoicePlayback(false);
                if (!Array.isArray(localConfig.tgRecalledMsgIds)) localConfig.tgRecalledMsgIds = [];
                const addedKeys = [];
                if (!localConfig.tgRecalledMsgIds.includes(msgId)) {
                    localConfig.tgRecalledMsgIds.push(msgId);
                    addedKeys.push(msgId);
                }
                if (msgId.includes('_local_')) {
                    const fpKey = `fp::${gid}::${msgType}::${rawContent}`;
                    if (!localConfig.tgRecalledMsgIds.includes(fpKey)) {
                        localConfig.tgRecalledMsgIds.push(fpKey);
                        addedKeys.push(fpKey);
                    }
                }
                saveLocalConfig();
                renderCurrentApp();
                sendToTavernChat(
                    `【Telegram】我在群聊「${grp.name}」（群聊ID：${grp.id}）中撤回了一条消息（原内容：“${msgTxt}”）。`,
                    '↩️ 已撤回群消息',
                    () => {
                        localConfig.tgRecalledMsgIds = (localConfig.tgRecalledMsgIds || []).filter(k => !addedKeys.includes(k));
                    }
                );
            });
        });

        // 点击消息中的回复按钮 / 点击发送人姓名 @ 提及
        viewport.querySelectorAll('[data-tg-reply-sender]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                uiState.tgReplyTarget = {
                    sender: btn.getAttribute('data-tg-reply-sender') || '',
                    content: btn.getAttribute('data-tg-reply-text') || ''
                };
                renderCurrentApp();
                shadow.getElementById('tg-chat-input')?.focus();
            });
        });

        viewport.querySelectorAll('[data-tg-mention]').forEach(el => {
            el.addEventListener('click', (e) => {
                e.stopPropagation();
                const name = el.getAttribute('data-tg-mention');
                const inp = viewport.querySelector('#tg-chat-input');
                if (inp && name) {
                    inp.value = (inp.value ? inp.value + ' ' : '') + `@${name} `;
                    inp.focus();
                }
            });
        });

        viewport.querySelector('#tg-cancel-reply')?.addEventListener('click', () => {
            uiState.tgReplyTarget = null;
            renderCurrentApp();
        });

        // 群图片描述抽屉
        viewport.querySelector('#tg-toggle-photo-btn')?.addEventListener('click', () => {
            uiState.tgPhotoComposeOpen = !uiState.tgPhotoComposeOpen;
            if (uiState.tgPhotoComposeOpen) uiState.tgVoiceComposeOpen = false;
            renderCurrentApp();
            if (uiState.tgPhotoComposeOpen) shadow.getElementById('tg-photo-desc-input')?.focus();
        });

        // 群语音录制抽屉
        viewport.querySelector('#tg-toggle-voice-btn')?.addEventListener('click', () => {
            uiState.tgVoiceComposeOpen = !uiState.tgVoiceComposeOpen;
            if (uiState.tgVoiceComposeOpen) uiState.tgPhotoComposeOpen = false;
            renderCurrentApp();
            if (uiState.tgVoiceComposeOpen) shadow.getElementById('tg-voice-text-input')?.focus();
        });

        viewport.querySelector('#tg-close-voice-sheet')?.addEventListener('click', () => {
            uiState.tgVoiceComposeOpen = false;
            renderCurrentApp();
        });

        const handleTgVoiceSend = () => {
            const textVal = viewport.querySelector('#tg-voice-text-input')?.value.trim();
            const toneVal = viewport.querySelector('#tg-voice-tone-input')?.value.trim();
            const rawDur = viewport.querySelector('#tg-voice-dur-input')?.value.trim();
            if (!textVal) return notifyIsland('请先输入群语音消息内容');
            const durSec = parseDurationToSec(rawDur) || estimateVoiceSeconds(textVal);
            const durStr = formatVoiceDuration(durSec);
            const coreVoice = toneVal
                ? `${durStr} / ${toneVal} / ${textVal}`
                : `${durStr} / ${textVal}`;
            const myName = (localConfig.igUserProfile && localConfig.igUserProfile.name) ? localConfig.igUserProfile.name : 'Me';
            const nowTime = getDisplayTime();
            const replyInfo = uiState.tgReplyTarget;
            uiState.tgReplyTarget = null;
            const finalVoiceContent = replyInfo
                ? `↩️ 回复 ${replyInfo.sender}: ${replyInfo.content} | ${coreVoice}`
                : coreVoice;
            const newMsgId = `${gid}_local_voice_${Date.now()}`;
            grp.messages.push({
                id: newMsgId,
                sender: myName,
                type: 'VOICE',
                content: finalVoiceContent,
                time: nowTime,
                isMine: true,
                isLatest: true
            });
            if (!Array.isArray(uiState.voiceTranscriptOpenIds)) uiState.voiceTranscriptOpenIds = [];
            if (!uiState.voiceTranscriptOpenIds.includes(newMsgId)) uiState.voiceTranscriptOpenIds.push(newMsgId);
            uiState.tgVoiceComposeOpen = false;
            markTgGroupAsRead(gid);
            renderCurrentApp();
            const voiceBlock = `<tg_data>\n[MyGMsg|${gid}|${myName}|VOICE|${finalVoiceContent}|${nowTime}]\n</tg_data>`;
            sendToTavernChat(
                `【Telegram】我在群聊「${grp.name}」（群聊ID：${gid}）发送了一条语音消息（时长 ${durStr}）：\n${voiceBlock}`,
                `🎙️ 群语音已发送至「${grp.name}」`
            );
        };
        viewport.querySelector('#tg-voice-submit-btn')?.addEventListener('click', handleTgVoiceSend);
        viewport.querySelector('#tg-voice-text-input')?.addEventListener('keydown', e => { if (e.key === 'Enter') handleTgVoiceSend(); });
        viewport.querySelector('#tg-voice-tone-input')?.addEventListener('keydown', e => { if (e.key === 'Enter') handleTgVoiceSend(); });
        viewport.querySelector('#tg-voice-dur-input')?.addEventListener('keydown', e => { if (e.key === 'Enter') handleTgVoiceSend(); });

        viewport.querySelector('#tg-close-photo-sheet')?.addEventListener('click', () => {
            uiState.tgPhotoComposeOpen = false;
            renderCurrentApp();
        });

        const handleTgPhotoSend = () => {
            const descVal = viewport.querySelector('#tg-photo-desc-input')?.value.trim();
            const capVal = viewport.querySelector('#tg-photo-caption-input')?.value.trim();
            if (!descVal) return notifyIsland('请先填写群图片画面描述');
            const photoContent = capVal ? `${descVal} / ${capVal}` : descVal;
            const myName = (localConfig.igUserProfile && localConfig.igUserProfile.name) ? localConfig.igUserProfile.name : 'Me';
            const nowTime = getDisplayTime();
            grp.messages.push({
                id: `${gid}_local_photo_${Date.now()}`,
                sender: myName,
                type: 'PHOTO',
                content: photoContent,
                time: nowTime,
                isMine: true,
                isLatest: true
            });
            uiState.tgPhotoComposeOpen = false;
            markTgGroupAsRead(gid);
            renderCurrentApp();
            const photoBlock = `<tg_data>\n[MyGMsg|${gid}|${myName}|PHOTO|${photoContent}|${nowTime}]\n</tg_data>`;
            sendToTavernChat(
                `【Telegram】我在群聊「${grp.name}」（群聊ID：${gid}）发送了一张图片：\n${photoBlock}`,
                `已发送图片至「${grp.name}」`
            );
        };
        viewport.querySelector('#tg-photo-submit-btn')?.addEventListener('click', handleTgPhotoSend);
        viewport.querySelector('#tg-photo-desc-input')?.addEventListener('keydown', e => { if (e.key === 'Enter') handleTgPhotoSend(); });
        viewport.querySelector('#tg-photo-caption-input')?.addEventListener('keydown', e => { if (e.key === 'Enter') handleTgPhotoSend(); });

        // 发送普通群聊消息
        const handleTgTextSend = () => {
            const inp = viewport.querySelector('#tg-chat-input');
            const val = inp?.value.trim();
            if (!val) return;
            inp.value = '';
            const myName = (localConfig.igUserProfile && localConfig.igUserProfile.name) ? localConfig.igUserProfile.name : 'Me';
            const nowTime = getDisplayTime();
            const replyInfo = uiState.tgReplyTarget;
            uiState.tgReplyTarget = null;
            const finalText = replyInfo
                ? `↩️ 回复 ${replyInfo.sender}: ${replyInfo.content} | ${val}`
                : val;
            grp.messages.push({
                id: `${gid}_local_txt_${Date.now()}`,
                sender: myName,
                type: 'TEXT',
                content: finalText,
                time: nowTime,
                isMine: true,
                isLatest: true
            });
            markTgGroupAsRead(gid);
            renderCurrentApp();
            const msgBlock = `<tg_data>\n[MyGMsg|${gid}|${myName}|TEXT|${finalText}|${nowTime}]\n</tg_data>`;
            sendToTavernChat(
                `【Telegram】我在群聊「${grp.name}」（群聊ID：${gid}）发言：\n${msgBlock}`,
                `已发送至群聊「${grp.name}」`
            );
        };
        viewport.querySelector('#tg-chat-send')?.addEventListener('click', handleTgTextSend);
        viewport.querySelector('#tg-chat-input')?.addEventListener('keydown', e => {
            if (e.key === 'Enter') handleTgTextSend();
        });
    };

    // --- 渲染电话 App (最近通话 / 通讯录 / 拨号键盘 / 语音信箱 / 实时语音通话界面) ---  
    const formatCallDuration = (sec) => {
        const s = Math.max(1, Math.floor(sec || 1));
        const m = Math.floor(s / 60);
        const r = s % 60;
        return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    };

    const renderPhoneApp = (viewport) => {
        const deletedLogSet = new Set(localConfig.phoneDeletedLogIds || []);
        const getLogKey = (log) => log.key || `${log.name}__${log.type}__${log.time}__${log.detail}`;

        const startVoiceCallWith = (targetName, isAnswer = false) => {    
            const cleanTarget = (targetName || '').trim();    
            if (!cleanTarget) return notifyIsland('请输入或选择要拨打的对象'); 
            const existingActive = runtimeDB.phoneCallByContact[cleanTarget];
            if (existingActive && !['ENDED', 'DECLINED', 'BUSY', 'MISSED'].includes(String(existingActive.status || '').toUpperCase())) {
                // 该联系人当前已有正在进行的通话，直接回到本次通话界面，避免产生重复记录
                uiState.phoneActiveTarget = cleanTarget;
                uiState.phoneSelectMode = false;
                uiState.phoneSelectedLogIds = [];
                renderCurrentApp();
                return;
            }
            const nowTime = getDisplayTime();
            const callType = isAnswer ? 'INCOMING' : 'OUTGOING';
            const sameNameSeq = runtimeDB.phoneLogs.filter(l => l.name === cleanTarget && l.type !== 'VOICEMAIL' && l.type !== 'MISSED').length + 1;
            // 开启全新的一次通话会话，聊天记录数组独立为空，不带入任何历史通话内容
            const freshSession = {
                id: 'local_call_' + Date.now(),
                key: `${cleanTarget}__CALL__${nowTime}__#${sameNameSeq}`,
                name: cleanTarget,
                type: callType,
                startTime: nowTime,
                endTime: '',
                time: nowTime,
                status: 'CALLING...',
                duration: '00:01',
                detail: '正在通话',
                lines: [],
                inProgress: true,
                isLatest: true
            };
            runtimeDB.phoneCallByContact[cleanTarget] = freshSession;
            runtimeDB.phoneActiveCall = freshSession;
            runtimeDB.phoneLogs.unshift(freshSession);
            uiState.phoneActiveTarget = cleanTarget; 
            uiState.phoneCallStartAt = Date.now();
            uiState.phoneSelectMode = false;
            uiState.phoneSelectedLogIds = [];
            renderCurrentApp();    
            const callBlock = `<phone_data>\n[MyCallLog|${cleanTarget}|${callType}|${nowTime}|正在通话]\n</phone_data>`;
            sendToTavernChat(
                isAnswer
                    ? `【电话】我接听了「${cleanTarget}」打来的电话。请在 <phone_data> 中输出 [ActiveCall|${cleanTarget}|CONNECTED|00:05] 以及对方在电话里的第一句 [CallLine] 语音回应。\n${callBlock}`
                    : `【电话】我用手机拨打了「${cleanTarget}」的语音电话。请在 <phone_data> 中输出 [ActiveCall|${cleanTarget}|CONNECTED|00:05]（或拒接/语音信箱状态）以及对方接起电话后的 [CallLine] 语音回应。\n${callBlock}`,
                `📞 正在呼叫 ${cleanTarget}...`,
                () => { 
                    if (uiState.phoneActiveTarget === cleanTarget) uiState.phoneActiveTarget = null;
                    uiState.phoneCallStartAt = null;
                }
            );
        };

        // 若当前处于实时语音通话界面
        const activeTarget = uiState.phoneActiveTarget;
        if (activeTarget) {
            const session = runtimeDB.phoneCallByContact[activeTarget] || {
                name: activeTarget,
                status: 'CONNECTED',
                duration: '00:12',
                lines: []
            };
            const linesHtml = session.lines.length === 0 ? `
                <div style="margin:auto;text-align:center;color:rgba(255,255,255,0.6);font-size:12px;line-height:1.6;">
                    <i class="fas fa-tower-broadcast" style="font-size:20px;margin-bottom:6px;display:block;color:#34c759;"></i>
                    语音信道已建立，可在下方直接对着听筒说话
                </div>
            ` : session.lines.map(l => `
                <div class="call-line-item ${l.isMine ? 'is-me' : ''}">
                    <div style="font-size:10px;font-weight:700;opacity:0.75;margin-bottom:2px;">
                        ${l.isMine ? '我' : l.sender} ${l.tone ? `<span style="font-weight:400;opacity:0.85;">(${l.tone})</span>` : ''}
                    </div>
                    <div>${l.text}</div>
                </div>
            `).join('');

            viewport.innerHTML = `
                <div class="phone-call-screen">
                    <div style="display:flex;align-items:center;justify-content:space-between;">
                        <span style="font-size:11px;color:#86efac;font-weight:700;display:flex;align-items:center;gap:5px;">
                            <i class="fas fa-lock"></i> 端到端语音通话
                        </span>
                        <span style="font-size:11px;opacity:0.75;cursor:pointer;" id="phone-minimize-call">返回列表 <i class="fas fa-chevron-down"></i></span>
                    </div>

                    <div style="display:flex;flex-direction:column;align-items:center;gap:6px;margin-top:6px;">
                        <div style="padding:3px;border-radius:50%;background:linear-gradient(135deg,#34c759,#3b82f6);">
                            ${renderAvatarHtml(activeTarget)}
                        </div>
                        <div style="font-size:18px;font-weight:800;">${getPhoneDisplayName(activeTarget)}</div>
                        <div style="font-size:11.5px;color:#a7f3d0;font-family:var(--font-mono);">${session.status} · ${session.duration || '00:15'}</div>
                    </div>

                    <div class="scroll-y call-transcript-box" id="phone-call-scroll">
                        ${linesHtml}
                    </div>

                    <div class="bottom-composer" style="background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.15);border-radius:999px;margin-bottom:10px;padding:5px 8px;">
                        <input class="composer-input" id="phone-call-say-input" style="background:transparent;border:none;color:#fff;" placeholder="在电话里对 ${activeTarget} 说...">
                        <button class="composer-send-btn send-plane" id="phone-call-say-send" style="background:#34c759;" title="说话"><i class="fas fa-microphone"></i></button>
                    </div>

                    <div class="call-ctrl-row">
                        <button class="call-ctrl-btn ${uiState.phoneMuted ? 'active' : ''}" id="phone-btn-mute" title="静音"><i class="fas ${uiState.phoneMuted ? 'fa-microphone-slash' : 'fa-microphone'}"></i></button>
                        <button class="call-ctrl-btn hangup" id="phone-btn-hangup" title="挂断电话"><i class="fas fa-phone-slash"></i></button>
                        <button class="call-ctrl-btn ${uiState.phoneSpeaker ? 'active' : ''}" id="phone-btn-speaker" title="免提扬声器"><i class="fas fa-volume-high"></i></button>
                    </div>
                </div>
            `;

            const callScroll = viewport.querySelector('#phone-call-scroll');
            if (callScroll) callScroll.scrollTop = callScroll.scrollHeight;

            viewport.querySelector('#phone-minimize-call')?.addEventListener('click', () => {
                uiState.phoneActiveTarget = null;
                renderCurrentApp();
            });

            viewport.querySelector('#phone-btn-mute')?.addEventListener('click', () => {
                uiState.phoneMuted = !uiState.phoneMuted;
                notifyIsland(uiState.phoneMuted ? '🎙️ 麦克风已静音' : '🎙️ 麦克风已恢复');
                renderCurrentApp();
            });

            viewport.querySelector('#phone-btn-speaker')?.addEventListener('click', () => {
                uiState.phoneSpeaker = !uiState.phoneSpeaker;
                notifyIsland(uiState.phoneSpeaker ? '🔊 已开启免提扬声器' : '🔈 已切换为听筒模式');
                renderCurrentApp();
            });

            viewport.querySelector('#phone-btn-hangup')?.addEventListener('click', () => {   
                const target = activeTarget;    
                const elapsedSec = uiState.phoneCallStartAt ? Math.max(3, Math.round((Date.now() - uiState.phoneCallStartAt) / 1000)) : 42;
                const aiDur = session && session.duration && session.duration !== '00:01' ? session.duration : formatCallDuration(elapsedSec);
                const finalDetail = `已完成通话 · ${aiDur}`;
                const endTime = getDisplayTime();
                // 直接定位当前进行中的这一通电话记录，原地替换为最终挂断状态与起止时期
                const ongoingLog = runtimeDB.phoneCallByContact[target]
                    || runtimeDB.phoneLogs.find(l => l.name === target && (l.inProgress || /正在通话|呼叫中|通话中/.test(l.detail || '')));
                const prevSnapshot = ongoingLog ? {
                    status: ongoingLog.status,
                    duration: ongoingLog.duration,
                    detail: ongoingLog.detail,
                    endTime: ongoingLog.endTime,
                    time: ongoingLog.time,
                    inProgress: ongoingLog.inProgress
                } : null;
                const logType = ongoingLog ? (ongoingLog.type || 'OUTGOING') : 'OUTGOING';
                const startTime = ongoingLog ? (ongoingLog.startTime || ongoingLog.time || endTime) : endTime;
                const periodStr = (startTime && endTime && startTime !== endTime && !startTime.includes(' - '))
                    ? `${startTime} - ${endTime}`
                    : (startTime || endTime);

                if (ongoingLog) {
                    ongoingLog.status = 'ENDED';
                    ongoingLog.duration = aiDur;
                    ongoingLog.startTime = startTime;
                    ongoingLog.endTime = endTime;
                    ongoingLog.time = periodStr;
                    ongoingLog.detail = finalDetail;
                    ongoingLog.inProgress = false;
                } else {
                    const sameNameSeq = runtimeDB.phoneLogs.filter(l => l.name === target && l.type !== 'VOICEMAIL' && l.type !== 'MISSED').length + 1;
                    runtimeDB.phoneLogs.unshift({
                        id: 'local_call_end_' + Date.now(),
                        key: `${target}__CALL__${startTime}__#${sameNameSeq}`,
                        name: target,
                        type: logType,
                        startTime,
                        endTime,
                        time: periodStr,
                        status: 'ENDED',
                        duration: aiDur,
                        detail: finalDetail,
                        lines: session ? (session.lines || []).slice() : [],
                        isLatest: true
                    });
                }

                // 挂断后移出活跃通话池，保证下次再拨打该角色时开启全新空白界面
                delete runtimeDB.phoneCallByContact[target];
                if (runtimeDB.phoneActiveCall && runtimeDB.phoneActiveCall.name === target) {
                    runtimeDB.phoneActiveCall = null;
                }

                // 若输入框暂存队列里还有该联系人未发出的“[MyCallLog|...|正在通话]”，同步替换为已完成通话时长
                const ta = getHostTextarea();
                const oldPendingTag = `|${target}|${logType}|${startTime}|正在通话]`;
                const newPendingTag = `|${target}|${logType}|${periodStr}|${finalDetail}]`;
                if (ta && ta.value.includes(oldPendingTag)) {
                    writeHostTextarea(ta, ta.value.split(oldPendingTag).join(newPendingTag));
                }
                pendingQueue = pendingQueue.map(item => item.includes(oldPendingTag) ? item.split(oldPendingTag).join(newPendingTag) : item);

                uiState.phoneActiveTarget = null;    
                uiState.phoneCallStartAt = null;
                renderCurrentApp();
                const endBlock = `<phone_data>\n[ActiveCall|${target}|ENDED|${aiDur}]\n[MyCallLog|${target}|${logType}|${periodStr}|${finalDetail}]\n</phone_data>`;
                sendToTavernChat(`【电话】我挂断了与「${target}」的语音通话（通话时期 ${periodStr}，通话时长 ${aiDur}）。\n${endBlock}`, `已挂断与 ${target} 的通话 (${aiDur})`, () => { 
                    if (ongoingLog && prevSnapshot) {
                        Object.assign(ongoingLog, prevSnapshot);
                        runtimeDB.phoneCallByContact[target] = ongoingLog;
                        runtimeDB.phoneActiveCall = ongoingLog;
                    }
                    uiState.phoneActiveTarget = target;  
                }); 
            });    

            const handleSayInCall = () => {
                const inp = viewport.querySelector('#phone-call-say-input');
                const val = inp?.value.trim();
                if (!val) return;
                inp.value = '';
                const myName = (localConfig.igUserProfile && localConfig.igUserProfile.name) ? localConfig.igUserProfile.name : 'Me';
                const nowTime = getDisplayTime();
                session.lines.push({ sender: myName, tone: '通话发言', text: val, isMine: true });
                renderCurrentApp();
                const lineBlock = `<phone_data>\n[MyCallLine|${activeTarget}|${myName}|${val}|${nowTime}]\n</phone_data>`; 
                sendToTavernChat(`【电话】我在和「${activeTarget}」的语音通话中说道：\n${lineBlock}`, `📞 已向 ${activeTarget} 发言`); 
            };  
            viewport.querySelector('#phone-call-say-send')?.addEventListener('click', handleSayInCall);
            viewport.querySelector('#phone-call-say-input')?.addEventListener('keydown', e => {
                if (e.key === 'Enter') handleSayInCall();
            });
            return;
        }

        // 常规电话四栏视图：recents (最近通话) / contacts (通讯录) / keypad (拨号键盘) / voicemail (语音信箱)
        const curTab = uiState.phoneTab || 'recents';
        const deletedContactSet = new Set(localConfig.phoneDeletedContacts || []);
        const contactsList = Object.values(runtimeDB.phoneContacts).filter(c => c && c.name && !deletedContactSet.has(c.name));
        let tabBodyHtml = '';

        // 过滤掉已被用户批量删除的记录，并将最近通话、通讯录、语音信箱拆分为独立可选数据源
        const visibleAllLogs = runtimeDB.phoneLogs.filter(l => !deletedLogSet.has(getLogKey(l)));
        const recentCallLogs = visibleAllLogs.filter(l => l.type !== 'VOICEMAIL');
        const voicemailLogs = visibleAllLogs.filter(l => l.type === 'VOICEMAIL');
        const currentSelectableKeys = curTab === 'contacts'
            ? contactsList.map(c => c.name)
            : (curTab === 'voicemail' ? voicemailLogs : recentCallLogs).map(l => getLogKey(l));
        if (curTab !== 'recents' && curTab !== 'voicemail' && curTab !== 'contacts' && uiState.phoneSelectMode) {
            uiState.phoneSelectMode = false;
            uiState.phoneSelectedLogIds = [];
        }
        const inPhoneSelect = Boolean(uiState.phoneSelectMode && (curTab === 'recents' || curTab === 'voicemail' || curTab === 'contacts'));
        uiState.phoneSelectedLogIds = (uiState.phoneSelectedLogIds || []).filter(k => currentSelectableKeys.includes(k));
        const selectedPhoneLogCount = uiState.phoneSelectedLogIds.length;

        const totalMissedLogs = recentCallLogs.filter(l => l.type === 'MISSED').length;   
        const unreadMissedCount = Math.max(0, totalMissedLogs - (localConfig.phoneReadMissedCount || 0));

        if (curTab === 'recents') {  
            let seenMissedIdx = 0;   
            const hasLatestLog = recentCallLogs.some(l => l.isLatest);
            const hasOlderLog = recentCallLogs.some(l => !l.isLatest);
            let shownLatestLogDivider = false;
            let shownOlderLogDivider = false;  
            tabBodyHtml = recentCallLogs.length === 0 ? `
                <div style="padding:48px 20px;text-align:center;color:var(--ios-text-secondary);font-size:13px;line-height:1.6;">
                    <i class="fas fa-phone-volume" style="font-size:26px;margin-bottom:8px;display:block;opacity:0.45;"></i>
                    暂无最近通话记录<br>可切换至「通讯录」或「拨号键盘」发起通话，或点击右上角魔法棒刷新来电    
                </div>
            ` : (inPhoneSelect ? `<div class="snap-sys-notice" style="margin:8px auto 2px;">点击通话记录即可勾选，支持全选删除</div>` : '') + recentCallLogs.map(log => {    
                const lKey = getLogKey(log);
                const isChecked = uiState.phoneSelectedLogIds.includes(lKey);
                let logDividerHtml = '';  
                if (!inPhoneSelect && hasLatestLog && hasOlderLog) {  
                    if (log.isLatest && !shownLatestLogDivider) {  
                        shownLatestLogDivider = true;
                        logDividerHtml = `
                            <div class="floor-divider is-new">
                                <span class="floor-divider-line"></span>
                                <span class="floor-divider-badge">最新通话记录 · NEW</span>
                                <span class="floor-divider-line"></span>
                            </div>
                        `;    
                    } else if (!log.isLatest && !shownOlderLogDivider) {
                        shownOlderLogDivider = true; 
                        logDividerHtml = `
                            <div class="floor-divider">
                                <span class="floor-divider-line"></span>
                                <span class="floor-divider-badge">历史通话记录 · EARLIER</span>
                                <span class="floor-divider-line"></span>
                            </div>
                        `;    
                    }
                }
                const isMissed = log.type === 'MISSED';   
                const isUnreadMissed = isMissed && (seenMissedIdx++ < unreadMissedCount);
                const isCompletedCall = /已完成通话/.test(log.detail || '') || log.status === 'ENDED';
                const isLiveCall = !isMissed && !isCompletedCall && /正在通话|呼叫中|通话中/.test(log.detail || '');
                const lineCount = Array.isArray(log.lines) ? log.lines.length : 0;
                const typeIcon = isMissed
                    ? '<i class="fas fa-phone-slash" style="color:var(--accent-red);"></i>'
                    : (log.type === 'OUTGOING'    
                        ? '<i class="fas fa-arrow-up-right-from-square" style="color:var(--accent-green);font-size:10px;"></i>'    
                        : '<i class="fas fa-phone-arrow-down-left" style="color:var(--accent-blue);"></i>');   
                const typeLabel = isMissed ? '未接来电' : (isLiveCall ? '通话中' : (isCompletedCall ? '已完成通话' : (log.type === 'OUTGOING' ? '呼出电话' : '已接来电')));  

                const detailBlockHtml = `
                    <div class="snap-status-line" style="white-space:normal;line-height:1.4;">
                        <span>${log.time} · ${log.detail}</span>
                    </div>
                    ${(!inPhoneSelect && lineCount > 0) ? `
                    <div>
                        <span class="phone-log-transcript-chip" data-phone-view-log="${log.id.replace(/"/g, '&quot;')}" title="查看本次通话期间的聊天记录">
                            <i class="fas fa-comments"></i> 本次通话记录 (${lineCount} 句)
                        </span>
                    </div>
                    ` : ''}
                `;

                const rowInnerHtml = `
                    <div class="snap-thread-item phone-contact-row" style="width:100%;">
                        ${renderAvatarHtml(log.name)}
                        <div class="snap-thread-info">
                            <div class="snap-thread-name" style="${isUnreadMissed ? 'color:var(--accent-red);' : ''}">
                                <span class="phone-name-edit" data-phone-edit-note="${log.name.replace(/"/g, '&quot;')}" title="点击修改备注">${getPhoneDisplayName(log.name)}<i class="fas fa-pen phone-name-edit-icon"></i></span>${getPhoneNote(log.name) ? `<span class="phone-name-origin">(${log.name})</span>` : ''}
                                <span style="font-size:10px;font-weight:600;opacity:0.75;">${typeIcon} ${typeLabel}</span>
                                ${log.isLatest ? `<span class="new-floor-pill">NEW</span>` : ''}
                            </div>
                            ${detailBlockHtml}
                        </div>
                        ${!inPhoneSelect ? `<button class="snap-camera-btn" data-phone-dial="${log.name.replace(/"/g, '&quot;')}" style="color:var(--accent-green);" title="${isLiveCall ? '回到当前通话' : '发起新通话'}"><i class="fas fa-phone"></i></button>` : ''}
                    </div>
                `;

                if (inPhoneSelect) {
                    return `
                        <div class="snap-select-row ${isChecked ? 'checked' : ''}" data-phone-select-key="${lKey.replace(/"/g, '&quot;')}" style="margin:2px 8px;">
                            <span class="snap-select-check"><i class="fas fa-check"></i></span>
                            <div class="snap-select-body">${rowInnerHtml}</div>
                        </div>
                    `;
                }
                return `${logDividerHtml}${rowInnerHtml}`;
            }).join(''); 
        } else if (curTab === 'voicemail') {
            const hasLatestVm = voicemailLogs.some(l => l.isLatest);
            const hasOlderVm = voicemailLogs.some(l => !l.isLatest);
            let shownLatestVmDivider = false;
            let shownOlderVmDivider = false;
            tabBodyHtml = voicemailLogs.length === 0 ? `
                <div style="padding:48px 20px;text-align:center;color:var(--ios-text-secondary);font-size:13px;line-height:1.6;">
                    <i class="fas fa-voicemail" style="font-size:26px;margin-bottom:8px;display:block;opacity:0.45;"></i>
                    暂无语音信箱留言<br>当有角色给你留下语音留言时将在此处单独归档展示，可点击右上角魔法棒刷新
                </div>
            ` : (inPhoneSelect ? `<div class="snap-sys-notice" style="margin:8px auto 2px;">点击语音留言即可勾选，支持全选删除</div>` : '') + voicemailLogs.map(log => {
                const lKey = getLogKey(log);
                const isChecked = uiState.phoneSelectedLogIds.includes(lKey);
                let vmDividerHtml = '';
                if (!inPhoneSelect && hasLatestVm && hasOlderVm) {
                    if (log.isLatest && !shownLatestVmDivider) {
                        shownLatestVmDivider = true;
                        vmDividerHtml = `
                            <div class="floor-divider is-new">
                                <span class="floor-divider-line"></span>
                                <span class="floor-divider-badge">最新语音留言 · NEW</span>
                                <span class="floor-divider-line"></span>
                            </div>
                        `;
                    } else if (!log.isLatest && !shownOlderVmDivider) {
                        shownOlderVmDivider = true;
                        vmDividerHtml = `
                            <div class="floor-divider">
                                <span class="floor-divider-line"></span>
                                <span class="floor-divider-badge">历史语音留言 · EARLIER</span>
                                <span class="floor-divider-line"></span>
                            </div>
                        `;
                    }
                }
                const rawDetail = String(log.detail || '').trim();
                const bgMatch = rawDetail.match(/^(【[^】]+】|\[[^\]]+\])\s*([\s\S]*)$/);
                const bgSound = bgMatch ? bgMatch[1].trim() : '';
                const voiceText = bgMatch ? bgMatch[2].trim() : rawDetail;
                const vmInnerHtml = `
                    <div class="snap-thread-item phone-contact-row" style="align-items:flex-start;width:100%;">
                        ${renderAvatarHtml(log.name)}
                        <div class="snap-thread-info">
                            <div class="snap-thread-name">
                                <span class="phone-name-edit" data-phone-edit-note="${log.name.replace(/"/g, '&quot;')}" title="点击修改备注">${getPhoneDisplayName(log.name)}<i class="fas fa-pen phone-name-edit-icon"></i></span>${getPhoneNote(log.name) ? `<span class="phone-name-origin">(${log.name})</span>` : ''}
                                <span style="font-size:10px;font-weight:600;color:var(--accent-blue);"><i class="fas fa-voicemail"></i> 语音留言</span>
                                ${log.isLatest ? `<span class="new-floor-pill">NEW</span>` : ''}
                            </div>
                            <div class="snap-status-line" style="flex-direction:column;align-items:flex-start;gap:4px;white-space:normal;line-height:1.45;margin-top:4px;">
                                <div style="font-size:10.5px;color:var(--ios-text-muted);font-family:var(--font-mono);">${log.time}</div>
                                ${bgSound ? `<div style="font-size:11px;color:var(--accent-blue);font-weight:600;">${bgSound}</div>` : ''}
                                ${voiceText ? `<div style="font-size:12.5px;color:var(--ios-text-primary);word-break:break-word;padding:6px 10px;border-radius:10px;background:var(--ios-bg-primary);border:1px solid var(--ios-border);width:100%;">${voiceText}</div>` : ''}
                            </div>
                        </div>
                        ${!inPhoneSelect ? `<button class="snap-camera-btn" data-phone-dial="${log.name.replace(/"/g, '&quot;')}" style="color:var(--accent-green);" title="回拨电话"><i class="fas fa-phone"></i></button>` : ''}
                    </div>
                `;
                if (inPhoneSelect) {
                    return `
                        <div class="snap-select-row ${isChecked ? 'checked' : ''}" data-phone-select-key="${lKey.replace(/"/g, '&quot;')}" style="margin:2px 8px;">
                            <span class="snap-select-check"><i class="fas fa-check"></i></span>
                            <div class="snap-select-body">${vmInnerHtml}</div>
                        </div>
                    `;
                }
                return `${vmDividerHtml}${vmInnerHtml}`;
            }).join('');
        } else if (curTab === 'contacts') {    
            const addDrawerHtml = uiState.phoneAddContactOpen ? `
                <div style="padding:10px 14px;border-bottom:1px solid var(--ios-border);background:var(--ios-bg-primary);display:flex;flex-direction:column;gap:6px;">
                    <div style="font-size:11.5px;font-weight:700;color:var(--accent-green);display:flex;justify-content:space-between;">
                        <span><i class="fas fa-user-plus"></i> 新建电话联系人</span>
                        <span id="phone-cancel-add-contact" style="cursor:pointer;color:var(--ios-text-secondary);">收起 ✕</span>
                    </div>
                    <input class="modal-input" id="phone-new-contact-name" placeholder="联系人全名（如：Mason Cole）...">
                    <div style="display:flex;gap:6px;">
                        <input class="modal-input" id="phone-new-contact-num" placeholder="号码（选填，如 555-0188）..." style="flex:1;">
                        <input class="modal-input" id="phone-new-contact-label" placeholder="备注名（选填，如：学长）..." style="flex:1;">
                        <button class="composer-send-btn" id="phone-save-contact-btn" style="background:var(--accent-green);flex-shrink:0;">保存</button>
                    </div>
                </div>
            ` : '';

            tabBodyHtml = addDrawerHtml + (contactsList.length === 0 ? `
                <div style="padding:44px 20px;text-align:center;color:var(--ios-text-secondary);font-size:13px;">
                    通讯录暂无联系人，点击右上角「+」添加联系人吧
                </div>
            ` : (inPhoneSelect ? `<div class="snap-sys-notice" style="margin:8px auto 2px;">点击联系人即可勾选，支持全选删除</div>` : '') + contactsList.map(c => {
                const isChecked = uiState.phoneSelectedLogIds.includes(c.name);
                const contactRowInner = `
                    <div class="snap-thread-item phone-contact-row" style="width:100%;">
                        ${renderAvatarHtml(c.name)}
                        <div class="snap-thread-info">
                            <div class="snap-thread-name">
                                <span class="phone-name-edit" data-phone-edit-note="${c.name.replace(/"/g, '&quot;')}" title="点击修改备注">${getPhoneDisplayName(c.name)}<i class="fas fa-pen phone-name-edit-icon"></i></span>
                                ${getPhoneNote(c.name) ? `<span class="phone-name-origin">(${c.name})</span>` : ''}
                            </div>
                            <div class="snap-status-line">${c.number || '555-0199'}</div>
                        </div>
                        ${!inPhoneSelect ? `<button class="snap-camera-btn" data-phone-dial="${c.name.replace(/"/g, '&quot;')}" style="color:var(--accent-green);" title="拨打语音电话"><i class="fas fa-phone"></i></button>` : ''}
                    </div>
                `;
                if (inPhoneSelect) {
                    return `
                        <div class="snap-select-row ${isChecked ? 'checked' : ''}" data-phone-select-key="${c.name.replace(/"/g, '&quot;')}" style="margin:2px 8px;">
                            <span class="snap-select-check"><i class="fas fa-check"></i></span>
                            <div class="snap-select-body">${contactRowInner}</div>
                        </div>
                    `;
                }
                return contactRowInner;
            }).join(''));
        } else {
            // 拨号键盘
            const keys = [
                { d: '1', s: 'OO' }, { d: '2', s: 'ABC' }, { d: '3', s: 'DEF' },
                { d: '4', s: 'GHI' }, { d: '5', s: 'JKL' }, { d: '6', s: 'MNO' },
                { d: '7', s: 'PQRS' }, { d: '8', s: 'TUV' }, { d: '9', s: 'WXYZ' },
                { d: '*', s: '' }, { d: '0', s: '+' }, { d: '#', s: '' }
            ];
            tabBodyHtml = `
                <div style="flex:1;display:flex;flex-direction:column;justify-content:space-between;padding:12px 14px 16px;">
                    <div style="text-align:center;padding:8px 10px;">
                        <input class="modal-input" id="phone-keypad-input" value="${(uiState.phoneKeypadInput || '').replace(/"/g, '&quot;')}" placeholder="输入角色全名或号码直接呼叫..." style="text-align:center;font-size:15px;font-weight:700;border-radius:999px;">
                    </div>
                    <div class="keypad-grid">
                        ${keys.map(k => `
                            <div class="keypad-btn" data-keypad-digit="${k.d}">
                                <span style="font-size:19px;font-weight:700;line-height:1;">${k.d}</span>
                                ${k.s ? `<span style="font-size:8px;letter-spacing:1px;color:var(--ios-text-secondary);margin-top:2px;">${k.s}</span>` : ''}
                            </div>
                        `).join('')}
                    </div>
                    <div style="display:flex;justify-content:center;align-items:center;gap:24px;padding-top:4px;">
                        <button class="call-ctrl-btn hangup" id="phone-keypad-dial" style="background:var(--accent-green);border-color:var(--accent-green);box-shadow:0 6px 18px rgba(52,199,89,0.4);" title="呼叫"><i class="fas fa-phone"></i></button>
                        <button class="snap-camera-btn" id="phone-keypad-del" title="退格"><i class="fas fa-delete-left"></i></button>
                    </div>
                </div>
            `;
        }

        viewport.innerHTML = `
            <div class="phone-app-container">
                <div class="snap-header">
                    <div class="snap-title-row">
                        <i class="fas fa-chevron-left" id="phone-back-home" style="cursor:pointer;font-size:15px;"></i>
                        <i class="fas fa-phone" style="color:var(--accent-green);font-size:16px;"></i>
                        <span>电话</span>
                    </div>
                    <div style="display:flex;align-items:center;gap:14px;font-size:15px;">
                        ${runtimeDB.phoneActiveCall && runtimeDB.phoneActiveCall.status !== 'ENDED' ? `
                            <span id="phone-resume-call" style="font-size:11px;padding:3px 8px;border-radius:999px;background:var(--accent-green);color:#fff;font-weight:700;cursor:pointer;">
                                通话中 · ${runtimeDB.phoneActiveCall.name}
                            </span>
                        ` : ''}
                        <i class="fas fa-check-double" id="phone-mark-all-read" style="cursor:pointer;${unreadMissedCount > 0 ? 'color:var(--accent-red);' : 'color:var(--ios-text-secondary);'}" title="一键已读（消除未接来电红点）"></i>
                        ${(curTab === 'recents' || curTab === 'voicemail' || curTab === 'contacts') ? `<i class="fas fa-trash-can" id="phone-batch-del-toggle" style="cursor:pointer;${inPhoneSelect ? 'color:var(--accent-red);' : ''}" title="批量选择删除"></i>` : ''}
                        <i class="fas fa-user-plus" id="phone-add-contact-toggle" style="cursor:pointer;${uiState.phoneAddContactOpen ? 'color:var(--accent-green);' : ''}" title="新建联系人"></i>
                        <i class="fas fa-wand-magic-sparkles" id="phone-sync-ai" style="cursor:pointer;color:var(--accent-green);" title="刷新来电与语音信箱"></i>
                    </div>
                </div>

                <div class="scroll-y" style="display:flex;flex-direction:column;">
                    ${tabBodyHtml}
                </div>

                ${inPhoneSelect ? `
                <div class="snap-select-bar">
                    <button class="modal-btn cancel" id="phone-sel-cancel">取消</button>
                    <button class="modal-btn cancel" id="phone-sel-all">${selectedPhoneLogCount === currentSelectableKeys.length && currentSelectableKeys.length > 0 ? '取消全选' : '全选'}</button>
                    <button class="modal-btn danger" id="phone-sel-delete" ${selectedPhoneLogCount === 0 ? 'disabled' : ''}>删除选中 (${selectedPhoneLogCount})</button>
                </div>
                ` : ''}

                <div class="ig-bottom-tabbar">
                    <button class="ig-tab-icon-btn ${curTab === 'recents' ? 'active' : ''}" data-phone-tab="recents" title="最近通话">
                        <i class="fas fa-clock"></i>
                        <span style="font-size:10px;font-weight:600;">最近通话</span>
                    </button>
                    <button class="ig-tab-icon-btn ${curTab === 'contacts' ? 'active' : ''}" data-phone-tab="contacts" title="通讯录">
                        <i class="fas fa-address-book"></i>
                        <span style="font-size:10px;font-weight:600;">通讯录</span>
                    </button>
                    <button class="ig-tab-icon-btn ${curTab === 'keypad' ? 'active' : ''}" data-phone-tab="keypad" title="拨号键盘">
                        <i class="fas fa-table-cells"></i>
                        <span style="font-size:10px;font-weight:600;">拨号键盘</span>
                    </button>
                    <button class="ig-tab-icon-btn ${curTab === 'voicemail' ? 'active' : ''}" data-phone-tab="voicemail" title="语音信箱留言">
                        <i class="fas fa-voicemail"></i>
                        <span style="font-size:10px;font-weight:600;">语音信箱${voicemailLogs.length > 0 ? ` (${voicemailLogs.length})` : ''}</span>
                    </button>
                </div>
            </div>
        `;   

        viewport.querySelector('#phone-back-home')?.addEventListener('click', () => {
            uiState.currentApp = 'home';
            renderCurrentApp();
        });

        viewport.querySelector('#phone-resume-call')?.addEventListener('click', () => {
            if (runtimeDB.phoneActiveCall) {
                uiState.phoneActiveTarget = runtimeDB.phoneActiveCall.name;
                renderCurrentApp();
            }
        });

        viewport.querySelector('#phone-mark-all-read')?.addEventListener('click', () => {
            const missedTotal = runtimeDB.phoneLogs.filter(l => l.type === 'MISSED').length;
            localConfig.phoneReadMissedCount = missedTotal;
            saveLocalConfig();
            notifyIsland('✓ 已将所有未接来电标记为已读');
            renderCurrentApp();
        });

        viewport.querySelector('#phone-add-contact-toggle')?.addEventListener('click', () => {
            uiState.phoneTab = 'contacts';
            uiState.phoneAddContactOpen = !uiState.phoneAddContactOpen;
            renderCurrentApp();
        });

        viewport.querySelector('#phone-cancel-add-contact')?.addEventListener('click', () => {
            uiState.phoneAddContactOpen = false;
            renderCurrentApp();
        });

        viewport.querySelector('#phone-save-contact-btn')?.addEventListener('click', () => {
            const nameVal = viewport.querySelector('#phone-new-contact-name')?.value.trim();
            const numVal = viewport.querySelector('#phone-new-contact-num')?.value.trim() || '555-0188';
            const noteVal = viewport.querySelector('#phone-new-contact-label')?.value.trim() || '';
            if (!nameVal) return notifyIsland('请输入联系人全名');
            if (!Array.isArray(localConfig.phoneContacts)) localConfig.phoneContacts = [];
            const existIdx = localConfig.phoneContacts.findIndex(c => c.name === nameVal);
            const newEntry = { name: nameVal, number: numVal };
            if (noteVal) {
                if (!localConfig.phoneContactNotes || typeof localConfig.phoneContactNotes !== 'object') localConfig.phoneContactNotes = {};
                localConfig.phoneContactNotes[nameVal] = noteVal;
            }
            if (Array.isArray(localConfig.phoneDeletedContacts)) {
                localConfig.phoneDeletedContacts = localConfig.phoneDeletedContacts.filter(n => n !== nameVal);
            }
            if (existIdx >= 0) localConfig.phoneContacts[existIdx] = newEntry;
            else localConfig.phoneContacts.push(newEntry);
            runtimeDB.phoneContacts[nameVal] = newEntry;
            saveLocalConfig();
            uiState.phoneAddContactOpen = false;
            notifyIsland(`已添加联系人 ${nameVal}`);
            renderCurrentApp();
        });

        viewport.querySelector('#phone-sync-ai')?.addEventListener('click', () => {
            sendToTavernChat('【电话】我打开手机查看最新的未接来电、通话记录和语音信箱留言。', '正在刷新通话记录与语音信箱...');
        });

        // 批量选择与全选删除通话记录 / 语音信箱留言
        viewport.querySelector('#phone-batch-del-toggle')?.addEventListener('click', () => {
            uiState.phoneSelectMode = !uiState.phoneSelectMode;
            uiState.phoneSelectedLogIds = [];
            renderCurrentApp();
        });

        viewport.querySelectorAll('[data-phone-select-key]').forEach(row => {
            row.addEventListener('click', () => {
                const k = row.getAttribute('data-phone-select-key');
                const idx = uiState.phoneSelectedLogIds.indexOf(k);
                if (idx >= 0) uiState.phoneSelectedLogIds.splice(idx, 1);
                else uiState.phoneSelectedLogIds.push(k);
                renderCurrentApp();
            });
        });

        viewport.querySelector('#phone-sel-cancel')?.addEventListener('click', () => {
            uiState.phoneSelectMode = false;
            uiState.phoneSelectedLogIds = [];
            renderCurrentApp();
        });

        viewport.querySelector('#phone-sel-all')?.addEventListener('click', () => {
            const allPicked = uiState.phoneSelectedLogIds.length === currentSelectableKeys.length && currentSelectableKeys.length > 0;
            uiState.phoneSelectedLogIds = allPicked ? [] : currentSelectableKeys.slice();
            renderCurrentApp();
        });

        viewport.querySelector('#phone-sel-delete')?.addEventListener('click', () => {
            const keysToDel = uiState.phoneSelectedLogIds.slice();
            if (keysToDel.length === 0) return notifyIsland(curTab === 'contacts' ? '请先勾选要删除的联系人' : '请先勾选要删除的记录');
            if (curTab === 'contacts') {
                uiState.confirmModalConfig = {
                    title: '删除通讯录联系人',
                    desc: `确定要从电话通讯录中删除选中的 ${keysToDel.length} 位联系人吗？`,
                    confirmText: '确认删除',
                    isDanger: true,
                    onConfirm: () => {
                        if (!Array.isArray(localConfig.phoneDeletedContacts)) localConfig.phoneDeletedContacts = [];
                        keysToDel.forEach(name => {
                            if (!localConfig.phoneDeletedContacts.includes(name)) localConfig.phoneDeletedContacts.push(name);
                            delete runtimeDB.phoneContacts[name];
                        });
                        if (Array.isArray(localConfig.phoneContacts)) {
                            localConfig.phoneContacts = localConfig.phoneContacts.filter(c => !c || !keysToDel.includes(c.name));
                        }
                        saveLocalConfig();
                        uiState.phoneSelectMode = false;
                        uiState.phoneSelectedLogIds = [];
                        notifyIsland(`已删除 ${keysToDel.length} 位联系人`);
                    }
                };
                renderCurrentApp();
                return;
            }
            const labelName = curTab === 'voicemail' ? '语音信箱留言' : '通话记录';
            uiState.confirmModalConfig = {
                title: `删除${labelName}`,
                desc: `确定要删除选中的 ${keysToDel.length} 条${labelName}吗？`,
                confirmText: '确认删除',
                isDanger: true,
                onConfirm: () => {
                    if (!Array.isArray(localConfig.phoneDeletedLogIds)) localConfig.phoneDeletedLogIds = [];
                    keysToDel.forEach(k => {
                        if (!localConfig.phoneDeletedLogIds.includes(k)) localConfig.phoneDeletedLogIds.push(k);
                    });
                    runtimeDB.phoneLogs = runtimeDB.phoneLogs.filter(l => !keysToDel.includes(getLogKey(l)));
                    saveLocalConfig();
                    uiState.phoneSelectMode = false;
                    uiState.phoneSelectedLogIds = [];
                    notifyIsland(`已删除 ${keysToDel.length} 条${labelName}`);
                }
            };
            renderCurrentApp();
        });

        viewport.querySelectorAll('[data-phone-tab]').forEach(btn => {   
            btn.addEventListener('click', () => {    
                uiState.phoneTab = btn.getAttribute('data-phone-tab');
                uiState.phoneSelectMode = false;
                uiState.phoneSelectedLogIds = [];
                renderCurrentApp(); 
            }); 
        });    

        // 点击联系人名字：修改电话备注
        viewport.querySelectorAll('[data-phone-edit-note]').forEach(el => {
            el.addEventListener('click', (e) => {
                e.stopPropagation();
                uiState.phoneNoteModalTarget = el.getAttribute('data-phone-edit-note');
                renderCurrentApp();
                shadow.getElementById('phone-note-input')?.focus();
            });
        });

        // 点击某次通话的聊天记录胶囊：查看该次通话从接通到挂断期间的完整对话
        viewport.querySelectorAll('[data-phone-view-log]').forEach(el => {
            el.addEventListener('click', (e) => {
                e.stopPropagation();
                uiState.phoneLogDetailModalId = el.getAttribute('data-phone-view-log');
                renderActiveModals();
            });
        });

        // 点击右侧电话按钮才发起语音通话
        viewport.querySelectorAll('[data-phone-dial]').forEach(row => {
            row.addEventListener('click', (e) => {
                if (e.target.closest('[data-npc-avatar]')) return;
                e.stopPropagation();
                const name = row.getAttribute('data-phone-dial');
                startVoiceCallWith(name, false);
            });
        });

        viewport.querySelector('#phone-keypad-input')?.addEventListener('input', (e) => {
            uiState.phoneKeypadInput = e.target.value;
        });

        viewport.querySelectorAll('[data-keypad-digit]').forEach(btn => {
            btn.addEventListener('click', () => {
                uiState.phoneKeypadInput = (uiState.phoneKeypadInput || '') + btn.getAttribute('data-keypad-digit');
                const inp = viewport.querySelector('#phone-keypad-input');
                if (inp) inp.value = uiState.phoneKeypadInput;
            });
        });

        viewport.querySelector('#phone-keypad-del')?.addEventListener('click', () => {
            uiState.phoneKeypadInput = (uiState.phoneKeypadInput || '').slice(0, -1);
            const inp = viewport.querySelector('#phone-keypad-input');
            if (inp) inp.value = uiState.phoneKeypadInput;
        });

        viewport.querySelector('#phone-keypad-dial')?.addEventListener('click', () => {
            const raw = (viewport.querySelector('#phone-keypad-input')?.value || uiState.phoneKeypadInput || '').trim();
            if (!raw) return notifyIsland('请先输入角色姓名或号码');
            // 如果输入的是号码，尝试匹配已知联系人姓名
            const matchedContact = Object.values(runtimeDB.phoneContacts).find(c => c.number === raw);
            const targetName = matchedContact ? matchedContact.name : raw;
            uiState.phoneKeypadInput = '';
            startVoiceCallWith(targetName, false);
        });
    };

    // =========================================================================
    // 独立外置 App 动态加载与通用桥接引擎（Spotify / 地图 / Campus / 备忘录 / 校园卡 等独立仓库模块）
    // 仓库结构：iphone/apps/spotify.js | iphone/apps/maps.js | iphone/apps/campus.js | iphone/apps/notes.js | iphone/apps/campus-card.js
    // =========================================================================
    const EXTERNAL_APP_META = {
        spotify: {
            name: 'Spotify',
            iconHtml: '<i class="fab fa-spotify"></i>',
            urls: EXTERNAL_APP_URLS.spotify
        },
        maps: {
            name: '地图',
            iconHtml: '<i class="fas fa-map-location-dot"></i>',
            urls: EXTERNAL_APP_URLS.maps
        },
        campus: {
            name: 'Campus',
            iconHtml: '<i class="fas fa-graduation-cap"></i>',
            urls: EXTERNAL_APP_URLS.campus
        },
        notes: {
            name: '备忘录',
            iconHtml: '<i class="fas fa-note-sticky"></i>',
            urls: EXTERNAL_APP_URLS.notes
        },
        'campus-card': {
            name: '校园卡',
            iconHtml: '<i class="fas fa-id-card"></i>',
            urls: EXTERNAL_APP_URLS['campus-card']
        }
    };

    const externalAppRegistry = {
        spotify: { status: 'idle', instance: null, error: '', promise: null },
        maps: { status: 'idle', instance: null, error: '', promise: null },
        campus: { status: 'idle', instance: null, error: '', promise: null },
        notes: { status: 'idle', instance: null, error: '', promise: null },
        'campus-card': { status: 'idle', instance: null, error: '', promise: null }
    };

    let pendingSpotifyBgmText = '';

    const getExternalAppContext = () => ({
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
        escapeForST,
        triggerSlash: typeof triggerSlash === 'function' ? triggerSlash : undefined,
        getCurrentChatKey,
        getChatFloorTexts: () => latestSanitizedFloorTexts.slice(),
        resyncChatHistory: () => syncDatabaseFromChatHistory(),
        renderAvatarHtml,
        getUserName: () => {
            const stCtx = getSTContextSafe();
            return (stCtx && stCtx.name1)
                || (typeof hostWin.name1 === 'string' && hostWin.name1)
                || (localConfig.igUserProfile && localConfig.igUserProfile.name)
                || 'Me';
        }
    });

    const getExternalAppCodeCache = () => {
        try {
            hostWin.__ST_IOS_PHONE_APP_CODE_CACHE__ = hostWin.__ST_IOS_PHONE_APP_CODE_CACHE__ || {};
            return hostWin.__ST_IOS_PHONE_APP_CODE_CACHE__;
        } catch (e) {
            window.__ST_IOS_PHONE_APP_CODE_CACHE__ = window.__ST_IOS_PHONE_APP_CODE_CACHE__ || {};
            return window.__ST_IOS_PHONE_APP_CODE_CACHE__;
        }
    };

    // 仅信任当前活跃执行上下文（window）中注册的模块定义，杜绝复用已销毁旧 iframe 的僵尸闭包
    const getRegisteredExternalAppDef = (appId) => {
        try {
            if (window.__ST_IOS_PHONE_APPS__ && window.__ST_IOS_PHONE_APPS__[appId]) {
                return window.__ST_IOS_PHONE_APPS__[appId];
            }
        } catch (e) {}
        if (hostWin === window) {
            try {
                if (hostWin.__ST_IOS_PHONE_APPS__ && hostWin.__ST_IOS_PHONE_APPS__[appId]) {
                    return hostWin.__ST_IOS_PHONE_APPS__[appId];
                }
            } catch (e) {}
        }
        return null;
    };

    const clearRegisteredExternalAppDef = (appId, clearCodeCache = false) => {
        let localDef = null;
        try {
            if (window.__ST_IOS_PHONE_APPS__) {
                localDef = window.__ST_IOS_PHONE_APPS__[appId] || null;
                delete window.__ST_IOS_PHONE_APPS__[appId];
            }
        } catch (e) {}
        try {
            if (hostWin.__ST_IOS_PHONE_APPS__) {
                if (clearCodeCache || !localDef || hostWin.__ST_IOS_PHONE_APPS__[appId] === localDef) {
                    delete hostWin.__ST_IOS_PHONE_APPS__[appId];
                }
            }
        } catch (e) {}
        if (clearCodeCache) {
            try {
                const cache = getExternalAppCodeCache();
                if (cache && cache[appId]) delete cache[appId];
            } catch (e) {}
        }
    };

    const fetchExternalAppCode = async (urls, bustCache = false) => {
        let lastErr = null;
        for (const baseUrl of urls) {
            const reqUrl = bustCache ? `${baseUrl}?t=${Date.now()}` : baseUrl;
            const controller = typeof AbortController === 'function' ? new AbortController() : null;
            const timer = controller ? setTimeout(() => controller.abort(), 10000) : null;
            try {
                const resp = await fetch(reqUrl, {
                    method: 'GET',
                    cache: bustCache ? 'no-store' : 'no-cache',
                    signal: controller ? controller.signal : undefined
                });
                if (timer) clearTimeout(timer);
                if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
                const code = await resp.text();
                const trimmed = (code || '').trim();
                if (!trimmed || /^<!doctype\s+html|^<html/i.test(trimmed)) {
                    throw new Error('返回的不是有效的 JS 模块内容');
                }
                return code;
            } catch (err) {
                if (timer) clearTimeout(timer);
                lastErr = err;
            }
        }
        throw lastErr || new Error('远端模块拉取失败');
    };

    const ensureExternalAppLoaded = (appId, { force = false, silent = false } = {}) => {
        const entry = externalAppRegistry[appId];
        const meta = EXTERNAL_APP_META[appId];
        if (!entry || !meta) return Promise.resolve(null);

        if (!force && entry.status === 'ready' && entry.instance) {
            return Promise.resolve(entry.instance);
        }
        if (!force && entry.promise) {
            return entry.promise;
        }

        if (force) {
            if (entry.instance && typeof entry.instance.cleanup === 'function') {
                try { entry.instance.cleanup(); } catch (e) {}
            }
            entry.instance = null;
            clearRegisteredExternalAppDef(appId, true);
        }

        entry.status = 'loading';
        entry.error = '';

        const runLoad = (async () => {
            try {
                let moduleDef = force ? null : getRegisteredExternalAppDef(appId);
                if (!moduleDef) {
                    const codeCache = getExternalAppCodeCache();
                    let code = (!force && codeCache && typeof codeCache[appId] === 'string' && codeCache[appId].trim())
                        ? codeCache[appId]
                        : '';
                    if (!code) {
                        code = await fetchExternalAppCode(meta.urls, force);
                        try {
                            if (codeCache) codeCache[appId] = code;
                        } catch (e) {}
                    }
                    if (appId === 'spotify' && typeof detectSpotifyKeyStrategy === 'function') {
                        try { detectSpotifyKeyStrategy(code); } catch (e) {}
                    }
                    const runner = new Function(code);
                    runner();
                    moduleDef = getRegisteredExternalAppDef(appId);
                }
                if (!moduleDef || typeof moduleDef.init !== 'function') {
                    throw new Error(`模块 ${meta.name} 未正确注册 init 入口`);
                }
                const instance = moduleDef.init(getExternalAppContext());
                entry.instance = instance;
                entry.status = 'ready';
                entry.error = '';

                if (typeof instance.onChatSync === 'function') {
                    try { instance.onChatSync(latestSanitizedFloorTexts.slice()); } catch (e) {}
                }

                if (appId === 'spotify' && pendingSpotifyBgmText && typeof instance.handleBgmFromText === 'function') {
                    const queuedBgm = pendingSpotifyBgmText;
                    pendingSpotifyBgmText = '';
                    try { instance.handleBgmFromText(queuedBgm); } catch (e) {}
                }

                if (uiState.isPhoneOpen && (uiState.currentApp === appId || ((appId === 'spotify' || appId === 'campus') && uiState.currentApp === 'home'))) {
                    renderCurrentApp();
                } else if (appId === 'campus') {
                    updateFloatingOrbBadge();
                }
                return instance;
            } catch (err) {
                entry.status = 'error';
                entry.error = (err && err.message) ? err.message : '网络异常或文件尚未上传';
                console.warn(`[iOS Phone] 加载独立模块 ${appId} 失败:`, err);
                if (!silent) notifyIsland(`⚠️ ${meta.name} 模块加载失败`);
                if (uiState.isPhoneOpen && uiState.currentApp === appId) {
                    renderCurrentApp();
                }
                return null;
            } finally {
                entry.promise = null;
            }
        })();

        entry.promise = runLoad;
        return runLoad;
    };

    const renderExternalAppState = (viewport, appId) => {
        const entry = externalAppRegistry[appId];
        const meta = EXTERNAL_APP_META[appId];
        if (!entry || !meta) return;
        const isLoading = entry.status === 'loading' || entry.status === 'idle';
        const isSpotify = appId === 'spotify';

        viewport.innerHTML = `
            <div class="ext-app-state-wrap ${isSpotify ? 'is-spotify' : ''}">
                <div class="ext-app-state-icon">
                    ${isLoading ? '<i class="fas fa-circle-notch fa-spin"></i>' : meta.iconHtml}
                </div>
                <div class="ext-app-state-title">
                    ${isLoading ? `正在加载 ${meta.name}...` : `${meta.name} 模块加载失败`}
                </div>
                <div class="ext-app-state-desc">
                    ${isLoading
                        ? `正在从 GitHub 仓库拉取独立应用模块（iphone/apps/${appId}.js），请稍候...`
                        : `无法加载 iphone/apps/${appId}.js（${String(entry.error || '请检查网络或确认文件已上传至仓库').replace(/</g, '&lt;')}）`}
                </div>
                <div class="ext-app-state-actions">
                    <button class="ext-app-state-btn ${isLoading ? 'secondary' : 'primary'}" id="ext-app-retry-btn"><i class="fas fa-rotate-right" style="margin-right:4px;"></i>${isLoading ? '强制重载' : '重新加载'}</button>
                    <button class="ext-app-state-btn secondary" id="ext-app-back-home">返回桌面</button>
                </div>
            </div>
        `;

        viewport.querySelector('#ext-app-retry-btn')?.addEventListener('click', () => {
            ensureExternalAppLoaded(appId, { force: true, silent: false });
            renderCurrentApp();
        });
        viewport.querySelector('#ext-app-back-home')?.addEventListener('click', () => {
            uiState.currentApp = 'home';
            renderCurrentApp();
        });
    };

    const isSpotifyPlayingNow = () => {
        const inst = externalAppRegistry.spotify && externalAppRegistry.spotify.instance;
        if (inst && typeof inst.isPlaying === 'function') return Boolean(inst.isPlaying());
        return Boolean(hostWin.ST_PHONE_SPOTIFY_STATE && hostWin.ST_PHONE_SPOTIFY_STATE.isPlaying);
    };

    const getCampusUnreadCount = () => {
        const inst = externalAppRegistry.campus && externalAppRegistry.campus.instance;
        if (inst && typeof inst.getUnreadCount === 'function') {
            try {
                const n = Number(inst.getUnreadCount()) || 0;
                return n > 0 ? n : 0;
            } catch (e) {}
        }
        return 0;
    };

    let lastKnownBgmTitle = '';
    let lastControlledBgmCard = null;
    let switchedBgmCard = null;

    const handleSpotifyBgmFromText = (text) => {
        if (!text) return;
        const bgmMatch = String(text).match(/<bgm>\s*(?:当前\s*bgm\s*[:：]\s*)?([\s\S]+?)\s*<\/bgm>/i);
        if (bgmMatch && bgmMatch[1]) {
            lastKnownBgmTitle = String(bgmMatch[1]).trim();
            switchedBgmCard = null;
            lastControlledBgmCard = null;
        }
        const inst = externalAppRegistry.spotify && externalAppRegistry.spotify.instance;
        if (inst && typeof inst.handleBgmFromText === 'function') {
            inst.handleBgmFromText(text);
            return;
        }
        if (bgmMatch) {
            pendingSpotifyBgmText = text;
            ensureExternalAppLoaded('spotify', { silent: true });
        }
    };

    const notifyExternalAppsChatSync = (floorTexts) => {
        Object.keys(externalAppRegistry).forEach((appId) => {
            const inst = externalAppRegistry[appId] && externalAppRegistry[appId].instance;
            if (inst && typeof inst.onChatSync === 'function') {
                try { inst.onChatSync(floorTexts); } catch (e) {}
            }
        });
    };

    const notifyExternalAppsMessageSent = () => {
        Object.keys(externalAppRegistry).forEach((appId) => {
            const inst = externalAppRegistry[appId] && externalAppRegistry[appId].instance;
            if (inst && typeof inst.onMessageSent === 'function') {
                try { inst.onMessageSent(); } catch (e) {}
            }
        });
    };

    const notifyExternalAppsChatChanged = () => {
        Object.keys(externalAppRegistry).forEach((appId) => {
            const inst = externalAppRegistry[appId] && externalAppRegistry[appId].instance;
            if (inst && typeof inst.onChatChanged === 'function') {
                try { inst.onChatChanged(); } catch (e) {}
            }
        });
    };

    const cleanupExternalApps = () => {
        Object.keys(externalAppRegistry).forEach((appId) => {
            const entry = externalAppRegistry[appId];
            const inst = entry && entry.instance;
            if (inst && typeof inst.cleanup === 'function') {
                try { inst.cleanup(); } catch (e) {}
            }
            if (entry) {
                entry.instance = null;
                entry.promise = null;
                entry.status = 'idle';
            }
            clearRegisteredExternalAppDef(appId, false);
        });
        if (hostWin.ST_PHONE_SPOTIFY_STATE && hostWin.ST_PHONE_SPOTIFY_STATE.audio) {
            try { hostWin.ST_PHONE_SPOTIFY_STATE.audio.pause(); } catch (e) {}
        }
    };

    const renderExternalApp = (appId, viewport) => {
        const entry = externalAppRegistry[appId];
        if (entry && entry.status === 'ready' && entry.instance && typeof entry.instance.render === 'function') {
            try {
                entry.instance.render(viewport);
                return;
            } catch (err) {
                console.warn(`[iOS Phone] 独立模块 ${appId} 渲染异常:`, err);
                entry.status = 'error';
                entry.error = (err && err.message) ? `渲染异常：${err.message}` : '模块渲染异常，请点击重新加载';
            }
        }
        if (entry && entry.status === 'idle') {
            ensureExternalAppLoaded(appId, { silent: true });
        }
        renderExternalAppState(viewport, appId);
    };

    const renderSpotifyApp = (viewport) => renderExternalApp('spotify', viewport);
    const renderMapsApp = (viewport) => renderExternalApp('maps', viewport);
    const renderCampusApp = (viewport) => renderExternalApp('campus', viewport);
    const renderNotesApp = (viewport) => renderExternalApp('notes', viewport);
    const renderCampusCardApp = (viewport) => renderExternalApp('campus-card', viewport);

    // --- 渲染设置 App (深浅主题 + 自定义壁纸 + 通讯录黑名单恢复) ---
    const renderSettingsApp = (viewport) => {   
        const permDeleted = localConfig.snapPermanentlyDeletedFriends || [];
        const removedList = [ 
            ...localConfig.snapDeletedFriends.filter(n => !permDeleted.includes(n)).map(n => ({ name: n, type: '已删除' })),
            ...localConfig.snapBlockedFriends.filter(n => !permDeleted.includes(n)).map(n => ({ name: n, type: '已拉黑' }))  
        ];  

        viewport.innerHTML = `
            <div class="tinder-container">
                <div class="snap-header" style="background:var(--ios-bg-secondary);">
                    <div class="snap-title-row">
                        <i class="fas fa-chevron-left" id="settings-back-home" style="cursor:pointer;font-size:15px;"></i>
                        <span>设置</span>
                    </div>
                </div>

                <div class="scroll-y">
                    <!-- 主题切换 -->
                    <div class="settings-group">
                        <div class="settings-group-title">当前外观</div>
                        <div class="ig-mode-pill" style="width:100%;">
                            <button class="ig-mode-btn ${localConfig.theme === 'light' ? 'active' : ''}" data-set-theme="light" style="flex:1;padding:7px;">浅色模式</button>
                            <button class="ig-mode-btn ${localConfig.theme === 'dark' ? 'active' : ''}" data-set-theme="dark" style="flex:1;padding:7px;">深色模式</button>
                        </div>
                    </div>

                    <!-- 召唤手机按钮显示状态（二选一） -->
                    ${(() => {
                        const isOrbMode = localConfig.triggerMode !== 'button';
                        const orbCfg = normalizeOrbStyle(localConfig.orbStyle);
                        const isCustomColor = orbCfg.color !== 'auto' && !ORB_STYLE_PRESET_COLORS.includes(orbCfg.color);
                        const pickerValue = orbCfg.color !== 'auto' ? orbCfg.color : '#007aff';
                        const imageInputVal = (orbCfg.imageUrl && !orbCfg.imageUrl.startsWith('data:')) ? escapeOrbHtml(orbCfg.imageUrl) : '';
                        const imagePlaceholder = (orbCfg.imageUrl && orbCfg.imageUrl.startsWith('data:'))
                            ? '已使用本地图片，可粘贴直链替换'
                            : '图片直链 https://...';
                        return `
                    <div class="settings-group">
                        <div class="settings-group-title">召唤手机按钮显示状态</div>
                        <div class="ig-mode-pill" style="width:100%;">
                            <button class="ig-mode-btn ${isOrbMode ? 'active' : ''}" data-set-trigger-mode="orb" style="flex:1;padding:7px;">悬浮窗按钮</button>
                            <button class="ig-mode-btn ${!isOrbMode ? 'active' : ''}" data-set-trigger-mode="button" style="flex:1;padding:7px;">快捷按钮</button>
                        </div>
                        <div style="font-size:11px;color:var(--ios-text-secondary);margin-top:8px;line-height:1.45;">
                            ${!isOrbMode
                                ? '当前已隐藏悬浮窗，仅在酒馆快捷按钮栏显示「📱手机」。'
                                : '当前在屏幕侧边显示可拖拽的悬浮手机按钮，快捷按钮已隐藏。'}
                        </div>
                        ${isOrbMode ? `
                        <div class="submodel-section" id="orb-style-panel">
                            <div class="orb-style-header">
                                <div class="orb-preview-stage">
                                    <div class="orb-preview-node" id="orb-style-preview">
                                        <span class="orb-visual" id="orb-style-preview-visual"></span>
                                    </div>
                                </div>
                                <div class="orb-style-meta">
                                    <div class="orb-style-title">悬浮窗样式</div>
                                    <div class="orb-style-sub">实时生效，支持自由拖动</div>
                                </div>
                                <button class="orb-reset-btn" id="orb-style-reset" type="button">恢复默认</button>
                            </div>

                            <div class="ig-mode-pill" style="width:100%;">
                                <button class="ig-mode-btn ${orbCfg.mode === 'icon' ? 'active' : ''}" data-orb-mode="icon" style="flex:1;padding:6px 4px;">图标</button>
                                <button class="ig-mode-btn ${orbCfg.mode === 'emoji' ? 'active' : ''}" data-orb-mode="emoji" style="flex:1;padding:6px 4px;">文字</button>
                                <button class="ig-mode-btn ${orbCfg.mode === 'image' ? 'active' : ''}" data-orb-mode="image" style="flex:1;padding:6px 4px;">图片</button>
                            </div>

                            ${orbCfg.mode === 'icon' ? `
                            <div class="orb-control-row">
                                <div class="orb-color-dots">
                                    ${ORB_STYLE_PRESET_COLORS.map(c => `
                                        <button type="button" class="orb-color-dot ${c === 'auto' ? 'is-auto' : ''} ${orbCfg.color === c ? 'active' : ''}" data-orb-color="${c}" ${c !== 'auto' ? `style="background:${c};"` : ''} title="${c === 'auto' ? '跟随主题' : c}"></button>
                                    `).join('')}
                                    <label class="orb-color-picker-wrap ${isCustomColor ? 'active' : ''}" title="自定义颜色" ${isCustomColor ? `style="background:${orbCfg.color};"` : ''}>
                                        <input type="color" id="orb-custom-color-input" value="${pickerValue}">
                                    </label>
                                </div>
                            </div>
                            ` : ''}

                            ${orbCfg.mode === 'emoji' ? `
                            <div style="display:flex;gap:6px;align-items:center;">
                                <input class="modal-input" id="orb-emoji-input" maxlength="8" value="${escapeOrbHtml(orbCfg.emoji)}" placeholder="输入文字" style="min-width:0;flex:1;padding:6px 9px;font-size:12px;">
                                <div class="orb-emoji-chips">
                                    ${ORB_STYLE_EMOJI_PRESETS.map(em => `<button class="orb-emoji-chip ${orbCfg.emoji === em ? 'active' : ''}" type="button" data-orb-emoji="${em}">${em}</button>`).join('')}
                                </div>
                            </div>
                            ` : ''}

                            ${orbCfg.mode === 'image' ? `
                            <div style="display:flex;gap:6px;align-items:center;">
                                <input class="modal-input" id="orb-img-url-input" value="${imageInputVal}" placeholder="${imagePlaceholder}" style="min-width:0;flex:1;padding:6px 9px;font-size:12px;">
                                <button class="composer-send-btn" id="orb-img-apply-btn" type="button" style="flex-shrink:0;padding:6px 10px;font-size:12px;">应用</button>
                                <button class="modal-btn cancel" id="orb-img-upload-btn" type="button" style="flex:0 0 auto;padding:6px 9px;font-size:12px;" title="上传本地图片">本地</button>
                                <input type="file" id="orb-img-file-input" accept="image/*" style="display:none;">
                            </div>
                            <div class="orb-control-row">
                                <span style="font-size:11px;color:var(--ios-text-secondary);">裁剪形状</span>
                                <div class="orb-shape-pill">
                                    <button type="button" class="orb-shape-btn ${orbCfg.shape === 'none' ? 'active' : ''}" data-orb-shape="none">原图</button>
                                    <button type="button" class="orb-shape-btn ${orbCfg.shape === 'circle' ? 'active' : ''}" data-orb-shape="circle">圆形</button>
                                    <button type="button" class="orb-shape-btn ${orbCfg.shape === 'squircle' ? 'active' : ''}" data-orb-shape="squircle">圆角</button>
                                </div>
                            </div>
                            ` : ''}

                            <div class="orb-slider-grid">
                                <div class="orb-slider-item">
                                    <div class="orb-slider-head"><span>大小</span><strong id="orb-size-val">${orbCfg.size}px</strong></div>
                                    <input class="orb-range-input" id="orb-size-slider" type="range" min="40" max="72" step="2" value="${orbCfg.size}">
                                </div>
                                <div class="orb-slider-item">
                                    <div class="orb-slider-head"><span>透明度</span><strong id="orb-opacity-val">${orbCfg.opacity}%</strong></div>
                                    <input class="orb-range-input" id="orb-opacity-slider" type="range" min="35" max="100" step="5" value="${orbCfg.opacity}">
                                </div>
                            </div>
                        </div>
                        ` : ''}
                    </div>
                        `;
                    })()}

                    <!-- 壁纸自定义 -->
                    <div class="settings-group">
                        <div class="modal-field-label">自定义图片壁纸 URL（留空或点击恢复将使用默认日/夜壁纸）</div>
                        <div style="display:flex;gap:6px;">
                            <input class="modal-input" id="custom-wp-input" value="${localConfig.customWallpaperUrl.replace(/"/g, '&quot;')}" placeholder="粘贴图片直链 https://...">
                            <button class="composer-send-btn" id="apply-custom-wp" style="flex-shrink:0;">应用</button>
                            <button class="modal-btn cancel" id="reset-default-wp" style="flex:0 0 auto;padding:7px 10px;font-size:12px;">恢复默认</button>
                        </div>
                    </div>

                    <!-- 主屏幕应用管理（恢复已删除的 APP / 重置默认桌面与底栏布局） -->
                    ${(() => {
                        const { hiddenApps } = normalizeHomeAndDockLayout();
                        const appMetaMap = getHomeAppMetaMap();
                        return `
                    <div class="settings-group">
                        <div class="settings-title-row">
                            <div class="settings-group-title" style="display:flex;align-items:center;gap:6px;">
                                <span>主屏幕应用管理</span>
                                <span class="submodel-badge ${hiddenApps.length > 0 ? 'active' : ''}">${hiddenApps.length > 0 ? `已删除 ${hiddenApps.length} 个` : '全部已显示'}</span>
                            </div>
                            ${hiddenApps.length > 1 ? `<button class="snap-recall-btn" id="restore-all-home-apps-btn">全部加回</button>` : ''}
                        </div>
                        <div style="font-size:11px;color:var(--ios-text-secondary);line-height:1.45;margin-bottom:8px;">
                            长按主屏幕或底栏应用即可拖拽排序、自由移入/移出底栏，或拖入底栏上方垃圾桶删除（底栏与应用区互不重复）。
                        </div>
                        ${hiddenApps.length === 0 ? `
                            <div style="font-size:12px;color:var(--ios-text-muted);padding:4px 0 8px;">当前没有已删除的应用</div>
                        ` : `
                            <div style="margin-bottom:8px;">
                                ${hiddenApps.map(appKey => {
                                    const meta = appMetaMap[appKey];
                                    if (!meta) return '';
                                    return `
                                        <div class="settings-app-row">
                                            <div class="settings-app-info">
                                                <div class="settings-app-mini-icon ${meta.iconClass}">${meta.iconHtml}</div>
                                                <span class="settings-app-name">${meta.label}</span>
                                            </div>
                                            <button class="snap-recall-btn" data-restore-home-app="${appKey}">+ 加回主页</button>
                                        </div>
                                    `;
                                }).join('')}
                            </div>
                        `}
                        <button class="modal-btn cancel" id="reset-home-layout-btn" style="width:100%;padding:7px 10px;font-size:12px;">
                            <i class="fas fa-rotate-left"></i> 重置默认桌面与底栏布局
                        </button>
                    </div>
                        `;
                    })()}

                    <!-- 副模型独立引擎配置 -->
                    ${(() => {
                        const subCfg = getSubCfg();
                        const presetInfo = getTavernPresetsInfo();
                        const subHistCount = Array.isArray(localConfig.subModelHistory) ? localConfig.subModelHistory.length : 0;
                        const expanded = Boolean(uiState.subModelPanelExpanded || subCfg.enabled);
                        const fetchedModels = Array.isArray(uiState.subModelFetchedModels) ? uiState.subModelFetchedModels : [];
                        const presetOptionsHtml = [
                            `<option value="__current__" ${(!subCfg.presetName || subCfg.presetName === '__current__') ? 'selected' : ''}>默认当前酒馆配置${presetInfo.currentName ? ` (${presetInfo.currentName})` : ''}</option>`,
                            ...presetInfo.list.map(pName => {
                                const safeP = pName.replace(/"/g, '&quot;');
                                return `<option value="${safeP}" ${subCfg.presetName === pName ? 'selected' : ''}>${pName}</option>`;
                            })
                        ].join('');
                        return `
                    <div class="settings-group">
                        <div class="settings-title-row">
                            <div class="settings-group-title" style="display:flex;align-items:center;gap:6px;">
                                <span>副模型独立引擎</span>
                                <span class="submodel-badge ${subCfg.enabled ? 'active' : ''}">${subCfg.enabled ? '⚡ 已启用' : '未启用'}</span>
                            </div>
                            <button class="settings-icon-btn" id="submodel-expand-btn" title="${expanded ? '收起配置' : '展开配置'}">
                                <i class="fas ${expanded ? 'fa-chevron-up' : 'fa-chevron-down'}"></i>
                            </button>
                        </div>

                        <div class="ig-mode-pill" style="width:100%;">
                            <button class="ig-mode-btn ${!subCfg.enabled ? 'active' : ''}" data-submodel-toggle="off" style="flex:1;padding:7px;">跟随主模型</button>
                            <button class="ig-mode-btn ${subCfg.enabled ? 'active' : ''}" data-submodel-toggle="on" style="flex:1;padding:7px;">⚡ 副模型独立手机</button>
                        </div>
                        <div class="submodel-hint" style="margin-top:6px;">
                            ${subCfg.enabled
                                ? '已开启副模型独立模式：手机内操作不会写入酒馆主输入框，点手机底部「⚡ 副模型」按钮即由副模型单独生成并同步到手机界面。'
                                : '开启后可使用独立 API 模型游玩小手机，并自定义酒馆预设、世界书屏蔽词与分层正文读取规则。'}
                        </div>

                        ${expanded ? `
                        <div class="submodel-section">
                            <div>
                                <div class="modal-field-label">副模型 API 地址（OpenAI 兼容反代或官方地址）</div>
                                <input class="modal-input" id="sub-api-url" value="${String(subCfg.apiUrl || '').replace(/"/g, '&quot;')}" placeholder="例如：https://api.openai.com/v1">
                            </div>
                            <div>
                                <div class="modal-field-label">API Key</div>
                                <input class="modal-input" id="sub-api-key" type="password" value="${String(subCfg.apiKey || '').replace(/"/g, '&quot;')}" placeholder="sk-...">
                            </div>
                            <div>
                                <div class="modal-field-label">模型名称（可直接填写，或点击拉取从列表选择）</div>
                                <div style="display:flex;gap:6px;">
                                    <input class="modal-input" id="sub-model-name" value="${String(subCfg.model || '').replace(/"/g, '&quot;')}" placeholder="例如：gemini-2.5-flash / deepseek-chat">
                                    <button class="composer-send-btn" id="sub-fetch-models-btn" style="flex-shrink:0;">拉取模型</button>
                                </div>
                                ${fetchedModels.length > 0 ? `
                                <select class="submodel-select" id="sub-model-picker" style="margin-top:6px;">
                                    <option value="">-- 从已拉取的 ${fetchedModels.length} 个模型中选择 --</option>
                                    ${fetchedModels.map(m => `<option value="${m.replace(/"/g, '&quot;')}" ${subCfg.model === m ? 'selected' : ''}>${m}</option>`).join('')}
                                </select>
                                ` : ''}
                            </div>
                            <div class="submodel-row-2col">
                                <div>
                                    <div class="modal-field-label">温度 Temp（留空跟随预设）</div>
                                    <input class="modal-input" id="sub-temp-inp" type="number" step="0.05" min="0" max="2" value="${String(subCfg.temperature !== undefined && subCfg.temperature !== null ? subCfg.temperature : '').replace(/"/g, '&quot;')}" placeholder="跟随预设">
                                </div>
                                <div>
                                    <div class="modal-field-label">最大回复 Tokens</div>
                                    <input class="modal-input" id="sub-maxtokens-inp" type="number" min="256" max="32768" value="${subCfg.maxTokens || 4096}">
                                </div>
                            </div>

                            <div>
                                <div class="modal-field-label">酒馆预设选择（默认当前配置）</div>
                                <div style="display:flex;gap:6px;">
                                    <select class="submodel-select" id="sub-preset-select" style="flex:1;">
                                        ${presetOptionsHtml}
                                    </select>
                                    <button class="modal-btn cancel" id="sub-refresh-presets-btn" style="flex:0 0 auto;padding:7px 10px;font-size:12px;" title="重新读取酒馆预设列表"><i class="fas fa-rotate"></i></button>
                                </div>
                            </div>
                            <label class="submodel-check-row">
                                <input type="checkbox" id="sub-include-preset-prompts" ${subCfg.includePresetPrompts !== false ? 'checked' : ''}>
                                <span>附带所选酒馆预设中的系统提示词</span>
                            </label>

                            <div>
                                <div class="modal-field-label">屏蔽世界书条目名称标签（逗号或换行分隔，默认屏蔽 [mvu_update]）</div>
                                <input class="modal-input" id="sub-blocked-wb" value="${String(subCfg.blockedWbKeywords !== undefined ? subCfg.blockedWbKeywords : '[mvu_update]').replace(/"/g, '&quot;')}" placeholder="[mvu_update]">
                            </div>

                            <div class="submodel-row-2col">
                                <div>
                                    <div class="modal-field-label">读取全部正文的最近楼层数</div>
                                    <input class="modal-input" id="sub-full-floors" type="number" min="0" max="50" value="${subCfg.fullContextFloors !== undefined ? subCfg.fullContextFloors : 4}">
                                </div>
                                <div>
                                    <div class="modal-field-label">最近楼层正文标签</div>
                                    <input class="modal-input" id="sub-full-tag" value="${String(subCfg.fullContentTag !== undefined ? subCfg.fullContentTag : '<content>').replace(/"/g, '&quot;')}" placeholder="<content>">
                                </div>
                            </div>
                            <div>
                                <div class="modal-field-label">其余更早全文仅读取的特定标签（逗号分隔，如 &lt;摘要&gt;）</div>
                                <input class="modal-input" id="sub-earlier-tags" value="${String(subCfg.earlierSummaryTags !== undefined ? subCfg.earlierSummaryTags : '<摘要>').replace(/"/g, '&quot;')}" placeholder="<摘要>">
                            </div>
                            <div>
                                <div class="modal-field-label">自定义思维链标签（逗号分隔，自动过滤成对内容）</div>
                                <input class="modal-input" id="sub-custom-cot-tags" value="${String(subCfg.customCotTags !== undefined ? subCfg.customCotTags : DEFAULT_COT_TAGS).replace(/"/g, '&quot;')}" placeholder="think, thinking, thought, reasoning, cot, 思考">
                                <div class="submodel-hint" id="sub-native-reasoning-hint" style="margin-top:4px;"></div>
                            </div>

                            <label class="submodel-check-row">
                                <input type="checkbox" id="sub-write-to-chat" ${subCfg.writeToChat ? 'checked' : ''}>
                                <span>副模型回复同步静默写入酒馆聊天楼层（不触发主模型）</span>
                            </label>

                            <div style="display:flex;gap:6px;margin-top:2px;">
                                <button class="modal-btn cancel" id="sub-test-conn-btn" style="padding:7px 8px;font-size:12px;">测试连接</button>
                                <button class="modal-btn primary" id="sub-save-cfg-btn" style="padding:7px 10px;font-size:12px;">保存副模型配置</button>
                            </div>
                            ${subHistCount > 0 ? `
                            <button class="modal-btn cancel" id="sub-clear-history-btn" style="width:100%;padding:7px;font-size:11.5px;color:var(--accent-red);">
                                清空当前聊天的副模型手机记录 (${Math.ceil(subHistCount / 2)} 轮)
                            </button>
                            ` : ''}
                        </div>
                        ` : ''}
                    </div>
                        `;
                    })()}

                    <!-- 生图模型引擎配置 -->
                    ${(() => {
                        const imgCfg = getImgCfg();
                        const imgExpanded = Boolean(uiState.imgGenPanelExpanded || imgCfg.enabled);
                        const fetchedImgModels = Array.isArray(uiState.imgGenFetchedModels) ? uiState.imgGenFetchedModels : [];
                        const cacheStats = getChatImageCacheStats();
                        const appEntriesText = Object.entries(imgCfg.characterAppearances || {})
                            .map(([k, v]) => `${k} | ${v}`)
                            .join('\n')
                            .replace(/</g, '&lt;');
                        return `
                    <div class="settings-group">
                        <div class="settings-title-row">
                            <div class="settings-group-title" style="display:flex;align-items:center;gap:6px;">
                                <span>生图模型引擎</span>
                                <span class="submodel-badge ${imgCfg.enabled ? 'active' : ''}">${imgCfg.enabled ? '🎨 已启用' : '未启用'}</span>
                            </div>
                            <button class="settings-icon-btn" id="imggen-expand-btn" title="${imgExpanded ? '收起配置' : '展开配置'}">
                                <i class="fas ${imgExpanded ? 'fa-chevron-up' : 'fa-chevron-down'}"></i>
                            </button>
                        </div>

                        <div class="ig-mode-pill" style="width:100%;">
                            <button class="ig-mode-btn ${!imgCfg.enabled ? 'active' : ''}" data-imggen-toggle="off" style="flex:1;padding:7px;">仅文字画面</button>
                            <button class="ig-mode-btn ${imgCfg.enabled ? 'active' : ''}" data-imggen-toggle="on" style="flex:1;padding:7px;">🎨 启用生图模型</button>
                        </div>
                        <div class="submodel-hint" style="margin-top:6px;">
                            ${imgCfg.enabled
                                ? '可在 IG 帖子/快拍、Snap 快拍、Tinder 划卡、TG 群图卡片右上角一键生图，生成结果保存在浏览器 IndexedDB 中。'
                                : '开启后可对接外部生图模型，将手机中的文字画面描述绘制为真实配图，并支持外貌词典与本地缓存。'}
                        </div>

                        ${imgExpanded ? (() => {
                            const proto = imgCfg.protocol || 'openai_images';
                            const isDiffusionProto = proto === 'sd_webui' || proto === 'novelai';
                            const apiPlaceholder = proto === 'sd_webui'
                                ? '例如：http://127.0.0.1:7860（需启动 WebUI 时加 --api --cors-allow-origins=*）'
                                : (proto === 'novelai'
                                    ? 'https://image.novelai.net/ai/generate-image（或反代地址）'
                                    : '例如：https://api.openai.com/v1');
                            const keyLabel = proto === 'novelai'
                                ? 'NovelAI Persistent API Token（Bearer Token）'
                                : (proto === 'sd_webui' ? 'API Key（本地无鉴权可留空）' : '生图 API Key');
                            const modelPlaceholder = proto === 'novelai'
                                ? 'nai-diffusion-4-full / nai-diffusion-3'
                                : (proto === 'sd_webui'
                                    ? '留空则直接使用 WebUI 当前加载的底模'
                                    : '例如：flux-schnell / gpt-image-1 / gemini-2.5-flash-image');
                            const samplerPlaceholder = proto === 'novelai'
                                ? 'k_euler_ancestral / k_dpmpp_2m'
                                : 'DPM++ 2M Karras / Euler a';
                            return `
                        <div class="submodel-section">
                            <div>
                                <div class="modal-field-label">生图接口协议</div>
                                <select class="submodel-select" id="img-protocol-select">
                                    <option value="openai_images" ${proto === 'openai_images' ? 'selected' : ''}>OpenAI 图像接口 (/v1/images/generations)</option>
                                    <option value="openai_chat" ${proto === 'openai_chat' ? 'selected' : ''}>OpenAI 对话生图 (/v1/chat/completions · 适配 Gemini 等)</option>
                                    <option value="sd_webui" ${proto === 'sd_webui' ? 'selected' : ''}>本地 SD WebUI / Forge (/sdapi/v1/txt2img)</option>
                                    <option value="novelai" ${proto === 'novelai' ? 'selected' : ''}>NovelAI (/ai/generate-image · 支持 V3 / V4)</option>
                                </select>
                            </div>
                            <div>
                                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
                                    <span class="modal-field-label" style="margin-bottom:0;">生图 API 地址</span>
                                    <button class="snap-recall-btn" id="img-copy-submodel-btn" style="color:var(--accent-blue);border-color:rgba(0,122,255,0.35);">复用副模型地址与 Key</button>
                                </div>
                                <input class="modal-input" id="img-api-url" value="${String(imgCfg.apiUrl || '').replace(/"/g, '&quot;')}" placeholder="${apiPlaceholder}">
                            </div>
                            <div>
                                <div class="modal-field-label">${keyLabel}</div>
                                <input class="modal-input" id="img-api-key" type="password" value="${String(imgCfg.apiKey || '').replace(/"/g, '&quot;')}" placeholder="${proto === 'sd_webui' ? '本地无需鉴权可留空' : 'sk-... / pst-...'}">
                            </div>
                            <div>
                                <div class="modal-field-label">生图模型名称</div>
                                <div style="display:flex;gap:6px;">
                                    <input class="modal-input" id="img-model-name" value="${String(imgCfg.model || '').replace(/"/g, '&quot;')}" placeholder="${modelPlaceholder}">
                                    <button class="composer-send-btn" id="img-fetch-models-btn" style="flex-shrink:0;">${proto === 'novelai' ? '内置模型' : '拉取模型'}</button>
                                </div>
                                ${fetchedImgModels.length > 0 ? `
                                <select class="submodel-select" id="img-model-picker" style="margin-top:6px;">
                                    <option value="">-- 从已拉取的 ${fetchedImgModels.length} 个模型中选择 --</option>
                                    ${fetchedImgModels.map(m => `<option value="${m.replace(/"/g, '&quot;')}" ${imgCfg.model === m ? 'selected' : ''}>${m}</option>`).join('')}
                                </select>
                                ` : ''}
                            </div>
                            ${isDiffusionProto ? `
                            <div class="submodel-row-2col">
                                <div>
                                    <div class="modal-field-label">采样步数 Steps</div>
                                    <input class="modal-input" id="img-steps-inp" type="number" min="1" max="${proto === 'novelai' ? 50 : 100}" value="${imgCfg.steps !== undefined ? imgCfg.steps : 28}">
                                </div>
                                <div>
                                    <div class="modal-field-label">引导系数 CFG Scale</div>
                                    <input class="modal-input" id="img-cfg-inp" type="number" step="0.5" min="1" max="30" value="${imgCfg.cfgScale !== undefined ? imgCfg.cfgScale : 6}">
                                </div>
                            </div>
                            <div class="submodel-row-2col">
                                <div>
                                    <div class="modal-field-label">采样器 Sampler（留空默认）</div>
                                    <input class="modal-input" id="img-sampler-inp" value="${String(imgCfg.sampler || '').replace(/"/g, '&quot;')}" placeholder="${samplerPlaceholder}">
                                </div>
                                <div>
                                    <div class="modal-field-label">随机种子 Seed（-1 为随机）</div>
                                    <input class="modal-input" id="img-seed-inp" type="number" value="${imgCfg.seed !== undefined ? imgCfg.seed : -1}">
                                </div>
                            </div>
                            ` : ''}
                        `;
                        })() : ''}

                            ${imgExpanded ? `
                            <div>
                                <div class="modal-field-label">全局画风提示词（自动拼接到每次绘图前）</div>
                                <input class="modal-input" id="img-style-prompt" value="${String(imgCfg.stylePrompt || '').replace(/"/g, '&quot;')}" placeholder="candid smartphone photo, natural lighting...">
                                <div class="gen-style-chips">
                                    <span class="gen-style-chip" data-img-style-preset="candid smartphone photo, natural lighting, authentic texture, slight film grain">📷 写实随手拍</span>
                                    <span class="gen-style-chip" data-img-style-preset="anime illustration, cel shading, soft pastel lighting, crisp lineart, aesthetic">✨ 日系插画</span>
                                    <span class="gen-style-chip" data-img-style-preset="35mm film photography, cinematic color grading, shallow depth of field, moody lighting">🎞️ 电影胶片</span>
                                </div>
                            </div>
                            <div>
                                <div class="modal-field-label">反向提示词（选填，不希望出现的元素）</div>
                                <input class="modal-input" id="img-neg-prompt" value="${String(imgCfg.negativePrompt || '').replace(/"/g, '&quot;')}" placeholder="watermark, blurry, extra fingers, text overlay">
                            </div>

                            <label class="submodel-check-row">
                                <input type="checkbox" id="img-translate-submodel" ${imgCfg.translateWithSubModel ? 'checked' : ''}>
                                <span>自动调用副模型将中文画面描述转译为英文绘图词</span>
                            </label>

                            <div>
                                <div class="modal-field-label">按软件开启自动生图（默认关闭，推荐按需手动点击生图）</div>
                                <div class="gen-auto-grid">
                                    <label class="submodel-check-row"><input type="checkbox" id="img-auto-ig" ${imgCfg.autoApps.ig ? 'checked' : ''}><span>IG 帖子</span></label>
                                    <label class="submodel-check-row"><input type="checkbox" id="img-auto-igStory" ${imgCfg.autoApps.igStory ? 'checked' : ''}><span>IG 快拍</span></label>
                                    <label class="submodel-check-row"><input type="checkbox" id="img-auto-snap" ${imgCfg.autoApps.snap ? 'checked' : ''}><span>Snap 快拍</span></label>
                                    <label class="submodel-check-row"><input type="checkbox" id="img-auto-tinder" ${imgCfg.autoApps.tinder ? 'checked' : ''}><span>Tinder 划卡</span></label>
                                    <label class="submodel-check-row"><input type="checkbox" id="img-auto-tg" ${imgCfg.autoApps.tg ? 'checked' : ''}><span>TG 群图</span></label>
                                </div>
                            </div>

                            <div>
                                <div class="modal-field-label">角色外貌词典（每行格式：角色名 | 外貌特征词，用于保持角色长相稳定）</div>
                                <textarea class="modal-input" id="img-appearances-textarea" rows="4" placeholder="Julian Vance | 22yo young man, messy black hair, sharp jawline, silver ear stud, leather jacket&#10;Chloe Miller | young woman, wavy chestnut hair, warm smile, sunglasses" style="resize:vertical;min-height:76px;font-family:var(--font-mono);font-size:11px;line-height:1.45;">${appEntriesText}</textarea>
                                <input type="file" id="img-appearances-file-input" accept=".json,.txt,application/json,text/plain" style="display:none;">
                                <div style="display:flex;gap:6px;margin-top:6px;">
                                    <button class="modal-btn cancel" id="img-app-import-btn" style="padding:6px 8px;font-size:11.5px;"><i class="fas fa-file-import"></i> 导入词典</button>
                                    <button class="modal-btn cancel" id="img-app-export-btn" style="padding:6px 8px;font-size:11.5px;"><i class="fas fa-file-export"></i> 导出词典</button>
                                </div>
                            </div>

                            <div style="display:flex;gap:6px;margin-top:2px;">
                                <button class="modal-btn cancel" id="img-test-gen-btn" style="padding:7px 8px;font-size:12px;">测试生图</button>
                                <button class="modal-btn primary" id="img-save-cfg-btn" style="padding:7px 10px;font-size:12px;">保存生图配置</button>
                            </div>

                            <div style="padding-top:8px;border-top:1px dashed var(--ios-border);display:flex;flex-direction:column;gap:6px;">
                                <div class="submodel-hint">当前聊天图片缓存：${cacheStats.count} 张（约 ${cacheStats.sizeLabel}，独立存储在 IndexedDB）</div>
                                <div style="display:flex;gap:6px;">
                                    <button class="modal-btn cancel" id="img-clear-chat-cache-btn" style="padding:6px 8px;font-size:11.5px;">清空本聊天图库</button>
                                    <button class="modal-btn cancel" id="img-clear-all-cache-btn" style="padding:6px 8px;font-size:11.5px;color:var(--accent-red);">清空全部图库</button>
                                </div>
                            </div>
                        </div>
                        ` : ''}
                    </div>
                        `;
                    })()}

                    <!-- 角色头像自定义 -->
                    <div class="settings-group">
                        <div class="settings-title-row">
                            <div class="settings-group-title">角色头像自定义</div>
                            <button class="settings-icon-btn" id="sync-cloud-avatars-btn" title="同步云端头像" aria-label="同步云端头像" ${isCloudAvatarSyncing ? 'disabled' : ''}>
                                <i class="fas ${isCloudAvatarSyncing ? 'fa-spinner fa-spin' : 'fa-cloud-arrow-down'}"></i>
                            </button>
                        </div>
                        <div style="font-size:12px;color:var(--ios-text-secondary);margin-bottom:8px;">
                            可在聊天顶部标题栏、IG 个人主页或 Telegram 群资料弹窗内点击头像修改，也可在此输入角色名称直接配置：
                        </div>
                        <div style="display:flex;gap:6px;margin-bottom:10px;">
                            <input class="modal-input" id="quick-avatar-name" placeholder="角色全名（如：Mason Cole）">
                            <button class="composer-send-btn" id="open-avatar-editor-btn" style="flex-shrink:0;">修改头像</button>
                        </div>
                        <div class="modal-field-label" style="margin-top:4px;">批量导入/导出头像（每行格式：角色名 | 图床链接，或直接粘贴 JSON）</div>
                        <textarea class="modal-input" id="batch-avatar-textarea" rows="5" placeholder="Mason Cole | https://example.com/a.jpg&#10;Chloe Miller | https://example.com/b.png&#10;（支持一次粘贴几十行，或粘贴导出的配置 JSON）" style="resize:vertical;min-height:92px;font-family:var(--font-mono);font-size:11.5px;line-height:1.45;margin-bottom:8px;">${Object.entries(localConfig.customAvatars || {}).map(([k, v]) => `${k} | ${(v && v.value) ? v.value : ''}`).join('\n').replace(/</g, '&lt;')}</textarea>
                        <input type="file" id="batch-avatar-file-input" accept=".json,.ison,.txt,application/json,text/plain" style="display:none;">
                        <div style="display:flex;gap:6px;">
                            <button class="modal-btn cancel" id="batch-avatar-import-btn" style="padding:7px 8px;font-size:12px;"><i class="fas fa-file-import"></i> 导入</button>
                            <button class="modal-btn cancel" id="batch-avatar-export-btn" style="padding:7px 8px;font-size:12px;"><i class="fas fa-file-export"></i> 导出</button>
                            <button class="modal-btn primary" id="batch-avatar-save-btn" style="padding:7px 10px;font-size:12px;"><i class="fas fa-floppy-disk"></i> 保存</button>
                        </div>
                    </div>

                    <!-- Snapchat 删除/拉黑名单恢复 -->
                    <div class="settings-group">
                        <div class="settings-group-title">Snapchat 社交管控名单</div>
                        ${removedList.length === 0 ? `
                            <div style="font-size:12px;color:var(--ios-text-muted);">当前没有已删除或拉黑的联系人</div>
                        ` : removedList.map(item => `
                            <div style="display:flex;align-items:center;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--ios-border);font-size:12.5px;">
                                <span>${item.name} <span style="color:var(--accent-red);font-size:11px;">(${item.type})</span></span>
                                <div style="display:flex;align-items:center;gap:6px;">
                                    <button class="snap-recall-btn" data-restore-friend="${item.name.replace(/"/g, '&quot;')}">恢复正常</button>
                                    <button class="snap-recall-btn" data-purge-friend="${item.name.replace(/"/g, '&quot;')}" style="color:var(--accent-red);border-color:rgba(255,59,48,0.35);">彻底删除</button>
                                </div>
                            </div>
                        `).join('')}
                    </div>

                    <!-- Telegram 已退出群聊恢复 -->
                    <div class="settings-group">
                        <div class="settings-group-title">Telegram 已退出群聊</div>
                        ${(localConfig.tgLeftGroups || []).length === 0 ? `
                            <div style="font-size:12px;color:var(--ios-text-muted);">当前没有已退出的群聊</div>
                        ` : (localConfig.tgLeftGroups || []).map(gid => {
                            const grpInfo = runtimeDB.tgGroups && runtimeDB.tgGroups[gid];
                            const gLabel = grpInfo ? grpInfo.name : gid;
                            return `
                                <div style="display:flex;align-items:center;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--ios-border);font-size:12.5px;">
                                    <span>${gLabel} <span style="color:var(--ios-text-muted);font-size:11px;">(已退群)</span></span>
                                    <button class="snap-recall-btn" data-restore-tg-group="${gid.replace(/"/g, '&quot;')}">重新加入</button>
                                </div>
                            `;
                        }).join('')}
                    </div>

                    <!-- 清除所有记录 -->
                    <div class="settings-group">
                        <div class="settings-group-title">数据与存储管理</div>
                        <button class="modal-btn danger" id="clear-all-records-btn" style="width:100%;">清除所有记录</button>
                    </div>
                </div>
            </div>
        `;

        viewport.querySelector('#settings-back-home')?.addEventListener('click', () => {
            uiState.currentApp = 'home';
            renderCurrentApp();
        });

        viewport.querySelectorAll('[data-set-theme]').forEach(btn => {
            btn.addEventListener('click', () => {
                localConfig.theme = btn.getAttribute('data-set-theme');
                saveLocalConfig();
                renderCurrentApp();
            });
        });

        viewport.querySelectorAll('[data-set-trigger-mode]').forEach(btn => {
            btn.addEventListener('click', () => {
                const nextMode = btn.getAttribute('data-set-trigger-mode') === 'button' ? 'button' : 'orb';
                if (localConfig.triggerMode === nextMode) return;
                localConfig.triggerMode = nextMode;
                saveLocalConfig();
                applyTriggerMode();
                notifyIsland(nextMode === 'button' ? '已切换为快捷按钮「📱手机」' : '已切换为悬浮窗按钮');
                renderCurrentApp();
            });
        });

        // 悬浮窗按钮自定义样式交互（仅在悬浮窗模式下渲染）
        if (localConfig.triggerMode !== 'button') {
            applyOrbStyle(false);

            const updateOrbStylePatch = (patch, options = {}) => {
                localConfig.orbStyle = normalizeOrbStyle(Object.assign({}, localConfig.orbStyle, patch));
                applyOrbStyle(Boolean(options.reclamp));
                if (options.save !== false) saveLocalConfig();
                if (options.rerender) {
                    const scroller = viewport.querySelector('.scroll-y');
                    const prevScroll = scroller ? scroller.scrollTop : 0;
                    renderCurrentApp();
                    const nextScroller = viewport.querySelector('.scroll-y');
                    if (nextScroller) nextScroller.scrollTop = prevScroll;
                }
            };

            viewport.querySelectorAll('[data-orb-mode]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const mode = btn.getAttribute('data-orb-mode');
                    if (!mode || localConfig.orbStyle.mode === mode) return;
                    updateOrbStylePatch({ mode }, { rerender: true });
                });
            });

            viewport.querySelectorAll('[data-orb-color]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const color = btn.getAttribute('data-orb-color') || 'auto';
                    updateOrbStylePatch({ color });
                    viewport.querySelectorAll('[data-orb-color]').forEach(d => d.classList.toggle('active', d.getAttribute('data-orb-color') === color));
                    const pickerWrap = viewport.querySelector('.orb-color-picker-wrap');
                    if (pickerWrap) {
                        pickerWrap.classList.remove('active');
                        pickerWrap.style.background = '';
                    }
                });
            });

            const customColorInput = viewport.querySelector('#orb-custom-color-input');
            customColorInput?.addEventListener('input', (e) => {
                const color = e.target.value;
                updateOrbStylePatch({ color }, { save: false });
                viewport.querySelectorAll('[data-orb-color]').forEach(d => d.classList.remove('active'));
                const pickerWrap = viewport.querySelector('.orb-color-picker-wrap');
                if (pickerWrap) {
                    pickerWrap.classList.add('active');
                    pickerWrap.style.background = color;
                }
            });
            customColorInput?.addEventListener('change', (e) => {
                updateOrbStylePatch({ color: e.target.value }, { save: true });
            });

            viewport.querySelectorAll('[data-orb-shape]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const rawShape = btn.getAttribute('data-orb-shape');
                    const shape = (rawShape === 'circle' || rawShape === 'squircle') ? rawShape : 'none';
                    updateOrbStylePatch({ shape });
                    viewport.querySelectorAll('[data-orb-shape]').forEach(b => b.classList.toggle('active', b.getAttribute('data-orb-shape') === shape));
                });
            });

            const emojiInput = viewport.querySelector('#orb-emoji-input');
            emojiInput?.addEventListener('input', (e) => {
                const raw = String(e.target.value || '').trim();
                const chars = Array.from(raw).slice(0, 4).join('');
                updateOrbStylePatch({ emoji: chars || defaultLocalConfig.orbStyle.emoji });
                viewport.querySelectorAll('[data-orb-emoji]').forEach(c => c.classList.toggle('active', c.getAttribute('data-orb-emoji') === chars));
            });

            viewport.querySelectorAll('[data-orb-emoji]').forEach(chip => {
                chip.addEventListener('click', () => {
                    const em = chip.getAttribute('data-orb-emoji') || '📱';
                    if (emojiInput) emojiInput.value = em;
                    updateOrbStylePatch({ emoji: em });
                    viewport.querySelectorAll('[data-orb-emoji]').forEach(c => c.classList.toggle('active', c.getAttribute('data-orb-emoji') === em));
                });
            });

            viewport.querySelector('#orb-img-apply-btn')?.addEventListener('click', () => {
                const url = viewport.querySelector('#orb-img-url-input')?.value.trim() || '';
                if (!url) {
                    notifyIsland('请先输入图片链接或上传本地图片');
                    return;
                }
                updateOrbStylePatch({ mode: 'image', imageUrl: url });
                notifyIsland('悬浮窗图片已应用');
            });

            const orbImgFileInput = viewport.querySelector('#orb-img-file-input');
            viewport.querySelector('#orb-img-upload-btn')?.addEventListener('click', () => {
                orbImgFileInput?.click();
            });
            orbImgFileInput?.addEventListener('change', (e) => {
                const file = e.target.files && e.target.files[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = (evt) => {
                    const rawDataUrl = String(evt.target?.result || '');
                    if (!rawDataUrl) return;
                    const img = new Image();
                    img.onload = () => {
                        let outUrl = rawDataUrl;
                        try {
                            const maxEdge = 192;
                            const iw = img.naturalWidth || 192;
                            const ih = img.naturalHeight || 192;
                            const scale = Math.min(1, maxEdge / Math.max(iw, ih));
                            const canvas = hostDoc.createElement('canvas');
                            canvas.width = Math.max(1, Math.round(iw * scale));
                            canvas.height = Math.max(1, Math.round(ih * scale));
                            const ctx = canvas.getContext('2d');
                            if (ctx) {
                                ctx.clearRect(0, 0, canvas.width, canvas.height);
                                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                                let webp = '';
                                try { webp = canvas.toDataURL('image/webp', 0.88); } catch (err) {}
                                outUrl = (webp && webp.startsWith('data:image/webp')) ? webp : canvas.toDataURL('image/png');
                            }
                        } catch (err) {}
                        updateOrbStylePatch({ mode: 'image', imageUrl: outUrl }, { rerender: true });
                        notifyIsland('已上传悬浮窗图片');
                    };
                    img.onerror = () => notifyIsland('图片读取失败，请更换图片');
                    img.src = rawDataUrl;
                };
                reader.readAsDataURL(file);
                e.target.value = '';
            });

            const sizeSlider = viewport.querySelector('#orb-size-slider');
            const sizeValEl = viewport.querySelector('#orb-size-val');
            sizeSlider?.addEventListener('input', (e) => {
                const size = Number(e.target.value);
                if (sizeValEl) sizeValEl.textContent = `${size}px`;
                updateOrbStylePatch({ size }, { save: false, reclamp: true });
            });
            sizeSlider?.addEventListener('change', (e) => {
                updateOrbStylePatch({ size: Number(e.target.value) }, { save: true, reclamp: true });
            });

            const opacitySlider = viewport.querySelector('#orb-opacity-slider');
            const opacityValEl = viewport.querySelector('#orb-opacity-val');
            opacitySlider?.addEventListener('input', (e) => {
                const opacity = Number(e.target.value);
                if (opacityValEl) opacityValEl.textContent = `${opacity}%`;
                updateOrbStylePatch({ opacity }, { save: false });
            });
            opacitySlider?.addEventListener('change', (e) => {
                updateOrbStylePatch({ opacity: Number(e.target.value) }, { save: true });
            });

            viewport.querySelector('#orb-style-reset')?.addEventListener('click', () => {
                updateOrbStylePatch(defaultLocalConfig.orbStyle, { save: true, reclamp: true, rerender: true });
                notifyIsland('已恢复悬浮窗默认样式');
            });
        }



        viewport.querySelector('#apply-custom-wp')?.addEventListener('click', () => {
            const url = viewport.querySelector('#custom-wp-input')?.value.trim();  
            if (!url) return;
            localConfig.customWallpaperUrl = url;
            localConfig.wallpaper = 'custom';
            saveLocalConfig();  
            notifyIsland('自定义壁纸已应用');    
            renderCurrentApp();  
        });  

        viewport.querySelector('#reset-default-wp')?.addEventListener('click', () => {
            localConfig.customWallpaperUrl = '';
            localConfig.wallpaper = 'default-theme-wp';
            saveLocalConfig();
            notifyIsland('已恢复默认日/夜壁纸');
            renderCurrentApp();
        });

        // 主屏幕应用管理事件绑定（单个恢复、全部恢复、重置布局）
        viewport.querySelectorAll('[data-restore-home-app]').forEach(btn => {
            btn.addEventListener('click', () => {
                const appKey = btn.getAttribute('data-restore-home-app');
                if (!appKey || !ALL_HOME_APPS.includes(appKey)) return;
                localConfig.hiddenHomeApps = (localConfig.hiddenHomeApps || []).filter(k => k !== appKey);
                if (!(localConfig.dockApps || []).includes(appKey) && !(localConfig.homeAppOrder || []).includes(appKey)) {
                    localConfig.homeAppOrder = [...(localConfig.homeAppOrder || []), appKey];
                }
                normalizeHomeAndDockLayout();
                saveLocalConfig();
                const meta = getHomeAppMetaMap()[appKey];
                notifyIsland(`已将「${meta ? meta.label : appKey}」加回主屏幕`);
                renderCurrentApp();
            });
        });

        viewport.querySelector('#restore-all-home-apps-btn')?.addEventListener('click', () => {
            const prevHidden = Array.isArray(localConfig.hiddenHomeApps) ? localConfig.hiddenHomeApps.slice() : [];
            if (prevHidden.length === 0) return;
            localConfig.hiddenHomeApps = [];
            prevHidden.forEach(appKey => {
                if (!(localConfig.dockApps || []).includes(appKey) && !(localConfig.homeAppOrder || []).includes(appKey)) {
                    localConfig.homeAppOrder = [...(localConfig.homeAppOrder || []), appKey];
                }
            });
            normalizeHomeAndDockLayout();
            saveLocalConfig();
            notifyIsland(`已将 ${prevHidden.length} 个应用全部加回主屏幕`);
            renderCurrentApp();
        });

        viewport.querySelector('#reset-home-layout-btn')?.addEventListener('click', () => {
            uiState.confirmModalConfig = {
                title: '重置默认桌面布局',
                desc: '确定要恢复默认主屏幕排列与底栏图标，并将所有已删除应用重新显示吗？',
                confirmText: '确认重置',
                isDanger: false,
                onConfirm: () => {
                    localConfig.hiddenHomeApps = [];
                    localConfig.dockApps = DEFAULT_DOCK_APPS.slice();
                    localConfig.homeAppOrder = DEFAULT_HOME_APPS.slice();
                    localConfig.homeAppSlots = DEFAULT_HOME_APPS.slice();
                    normalizeHomeAndDockLayout();
                    saveLocalConfig();
                    notifyIsland('已重置默认桌面与底栏布局');
                }
            };
            renderActiveModals();
        });

        // 副模型独立引擎事件绑定
        const collectSubModelFormValues = () => {
            const cur = getSubCfg();
            const urlInp = viewport.querySelector('#sub-api-url');
            if (!urlInp) return cur;
            const parsedFloors = parseInt(viewport.querySelector('#sub-full-floors')?.value, 10);
            const parsedMax = parseInt(viewport.querySelector('#sub-maxtokens-inp')?.value, 10);
            return Object.assign({}, cur, {
                apiUrl: urlInp.value.trim(),
                apiKey: (viewport.querySelector('#sub-api-key')?.value || '').trim(),
                model: (viewport.querySelector('#sub-model-name')?.value || '').trim(),
                temperature: (viewport.querySelector('#sub-temp-inp')?.value || '').trim(),
                maxTokens: isNaN(parsedMax) ? 4096 : Math.max(256, parsedMax),
                presetName: viewport.querySelector('#sub-preset-select')?.value || '__current__',
                includePresetPrompts: Boolean(viewport.querySelector('#sub-include-preset-prompts')?.checked),
                blockedWbKeywords: (viewport.querySelector('#sub-blocked-wb')?.value || '').trim(),
                fullContextFloors: isNaN(parsedFloors) ? 4 : Math.max(0, parsedFloors),
                fullContentTag: (viewport.querySelector('#sub-full-tag')?.value || '').trim(),
                earlierSummaryTags: (viewport.querySelector('#sub-earlier-tags')?.value || '').trim(),
                customCotTags: (viewport.querySelector('#sub-custom-cot-tags')?.value ?? DEFAULT_COT_TAGS).trim(),
                writeToChat: Boolean(viewport.querySelector('#sub-write-to-chat')?.checked)
            });
        };

        const nativeReasoningHintEl = viewport.querySelector('#sub-native-reasoning-hint');
        if (nativeReasoningHintEl) {
            const nativePairs = getTavernNativeReasoningDelimiters();
            if (nativePairs.length > 0) {
                const pairLabels = nativePairs.map(p => `${p.prefix || '(无前缀)'} ... ${p.suffix || '(无后缀)'}`).join(' / ');
                nativeReasoningHintEl.textContent = `已自动同步酒馆原生推理标签：${pairLabels}；解析与保存回复时将清除思维链并仅保留手机数据块。`;
            } else {
                nativeReasoningHintEl.textContent = '已自动监听酒馆原生 Reasoning 前后缀（当前酒馆未配置），保存回复时将按自定义标签清除思维链并仅保留手机数据块。';
            }
        }

        viewport.querySelector('#submodel-expand-btn')?.addEventListener('click', () => {
            const cur = getSubCfg();
            const isCurrentlyExpanded = Boolean(uiState.subModelPanelExpanded || cur.enabled);
            if (isCurrentlyExpanded && cur.enabled) {
                uiState.subModelPanelExpanded = false;
                localConfig.subModelConfig = collectSubModelFormValues();
                saveLocalConfig();
                return notifyIsland('副模型开启期间保持展开，关闭后可折叠');
            }
            uiState.subModelPanelExpanded = !uiState.subModelPanelExpanded;
            renderCurrentApp();
        });

        viewport.querySelectorAll('[data-submodel-toggle]').forEach(btn => {
            btn.addEventListener('click', () => {
                const wantOn = btn.getAttribute('data-submodel-toggle') === 'on';
                const nextCfg = collectSubModelFormValues();
                nextCfg.enabled = wantOn;
                localConfig.subModelConfig = nextCfg;
                if (wantOn) uiState.subModelPanelExpanded = true;
                saveLocalConfig();
                updatePendingBar();
                notifyIsland(wantOn ? '⚡ 已切换为副模型独立手机模式' : '已切回酒馆主模型模式');
                renderCurrentApp();
            });
        });

        viewport.querySelector('#sub-save-cfg-btn')?.addEventListener('click', () => {
            localConfig.subModelConfig = collectSubModelFormValues();
            saveLocalConfig();
            updatePendingBar();
            notifyIsland('✅ 已保存副模型配置');
            renderCurrentApp();
        });

        viewport.querySelector('#sub-refresh-presets-btn')?.addEventListener('click', () => {
            localConfig.subModelConfig = collectSubModelFormValues();
            saveLocalConfig();
            notifyIsland('已刷新酒馆预设列表');
            renderCurrentApp();
        });

        viewport.querySelector('#sub-model-picker')?.addEventListener('change', (e) => {
            const picked = e.target.value;
            if (!picked) return;
            const modelInp = viewport.querySelector('#sub-model-name');
            if (modelInp) modelInp.value = picked;
            localConfig.subModelConfig = collectSubModelFormValues();
            localConfig.subModelConfig.model = picked;
            saveLocalConfig();
            notifyIsland(`已选择模型：${picked}`);
        });

        viewport.querySelector('#sub-fetch-models-btn')?.addEventListener('click', async () => {
            const nextCfg = collectSubModelFormValues();
            localConfig.subModelConfig = nextCfg;
            saveLocalConfig();
            if (!nextCfg.apiUrl) return notifyIsland('请先填写副模型 API 地址');
            const btn = viewport.querySelector('#sub-fetch-models-btn');
            if (btn) { btn.disabled = true; btn.textContent = '拉取中...'; }
            try {
                const list = await fetchSubModelList(nextCfg.apiUrl, nextCfg.apiKey);
                uiState.subModelFetchedModels = list;
                notifyIsland(list.length > 0 ? `✅ 已拉取 ${list.length} 个可用模型` : '连接成功，但接口未返回模型列表，请手动填写模型名');
            } catch (err) {
                notifyIsland(`⚠️ 拉取模型失败：${err && err.message ? err.message : '请检查地址与密钥'}`, 4200);
            } finally {
                if (uiState.isPhoneOpen && uiState.currentApp === 'settings') renderCurrentApp();
            }
        });

        viewport.querySelector('#sub-test-conn-btn')?.addEventListener('click', async () => {
            const nextCfg = collectSubModelFormValues();
            localConfig.subModelConfig = nextCfg;
            saveLocalConfig();
            if (!nextCfg.apiUrl || !nextCfg.model) {
                return notifyIsland('请先填写 API 地址与模型名称后再测试');
            }
            const btn = viewport.querySelector('#sub-test-conn-btn');
            if (btn) { btn.disabled = true; btn.textContent = '测试中...'; }
            try {
                const presetData = await loadTavernPresetData(nextCfg.presetName);
                const reply = await callSubModelChatApi(
                    Object.assign({}, nextCfg, { maxTokens: 32 }),
                    [{ role: 'user', content: 'Reply OK only.' }],
                    presetData
                );
                notifyIsland(`✅ 副模型连接成功：${String(reply || 'OK').slice(0, 24)}`, 3600);
            } catch (err) {
                notifyIsland(`❌ 连接测试失败：${err && err.message ? err.message : '请检查配置'}`, 4800);
            } finally {
                if (btn) { btn.disabled = false; btn.textContent = '测试连接'; }
            }
        });

        viewport.querySelector('#sub-clear-history-btn')?.addEventListener('click', () => {
            uiState.confirmModalConfig = {
                title: '清空副模型手机记录',
                desc: '确定要清空当前聊天中由副模型产生的独立手机记录吗？（不影响酒馆主聊天流）',
                confirmText: '确认清空',
                isDanger: true,
                onConfirm: () => {
                    localConfig.subModelHistory = [];
                    saveLocalConfig();
                    syncDatabaseFromChatHistory();
                    notifyIsland('已清空当前聊天的副模型手机记录');
                }
            };
            renderCurrentApp();
        });

        // 生图模型引擎配置事件绑定
        const parseAppearancesMap = (rawText) => {
            const trimmed = String(rawText || '').trim();
            const map = {};
            if (!trimmed) return map;
            if (trimmed.startsWith('{')) {
                try {
                    const parsed = JSON.parse(trimmed);
                    const src = (parsed && parsed.characterAppearances && typeof parsed.characterAppearances === 'object')
                        ? parsed.characterAppearances
                        : parsed;
                    if (src && typeof src === 'object') {
                        Object.entries(src).forEach(([k, v]) => {
                            const name = String(k || '').trim();
                            const val = String(v || '').trim();
                            if (name && val) map[name] = val;
                        });
                        return map;
                    }
                } catch (e) {}
            }
            trimmed.split(/\r?\n/).forEach(line => {
                const clean = line.trim();
                if (!clean || clean.startsWith('#') || clean.startsWith('//')) return;
                const sep = clean.indexOf('|') >= 0 ? clean.indexOf('|') : clean.indexOf('｜');
                if (sep < 0) return;
                const name = clean.slice(0, sep).trim();
                const val = clean.slice(sep + 1).trim();
                if (name && val) map[name] = val;
            });
            return map;
        };

        const collectImgGenFormValues = () => {
            const cur = getImgCfg();
            const urlInp = viewport.querySelector('#img-api-url');
            if (!urlInp) return cur;
            const stepsInp = viewport.querySelector('#img-steps-inp');
            const cfgInp = viewport.querySelector('#img-cfg-inp');
            const samplerInp = viewport.querySelector('#img-sampler-inp');
            const seedInp = viewport.querySelector('#img-seed-inp');
            const parsedSteps = stepsInp ? parseInt(stepsInp.value, 10) : NaN;
            const parsedCfg = cfgInp ? parseFloat(cfgInp.value) : NaN;
            const parsedSeed = seedInp ? parseInt(seedInp.value, 10) : NaN;
            return Object.assign({}, cur, {
                protocol: viewport.querySelector('#img-protocol-select')?.value || 'openai_images',
                apiUrl: urlInp.value.trim(),
                apiKey: (viewport.querySelector('#img-api-key')?.value || '').trim(),
                model: (viewport.querySelector('#img-model-name')?.value || '').trim(),
                steps: !isNaN(parsedSteps) ? Math.max(1, Math.min(100, parsedSteps)) : (cur.steps || 28),
                cfgScale: !isNaN(parsedCfg) ? Math.max(1, Math.min(30, parsedCfg)) : (cur.cfgScale || 6),
                sampler: samplerInp ? samplerInp.value.trim() : (cur.sampler || ''),
                seed: !isNaN(parsedSeed) ? parsedSeed : (cur.seed !== undefined ? cur.seed : -1),
                stylePrompt: (viewport.querySelector('#img-style-prompt')?.value || '').trim(),
                negativePrompt: (viewport.querySelector('#img-neg-prompt')?.value || '').trim(),
                translateWithSubModel: Boolean(viewport.querySelector('#img-translate-submodel')?.checked),
                autoApps: {
                    ig: Boolean(viewport.querySelector('#img-auto-ig')?.checked),
                    igStory: Boolean(viewport.querySelector('#img-auto-igStory')?.checked),
                    snap: Boolean(viewport.querySelector('#img-auto-snap')?.checked),
                    tinder: Boolean(viewport.querySelector('#img-auto-tinder')?.checked),
                    tg: Boolean(viewport.querySelector('#img-auto-tg')?.checked)
                },
                characterAppearances: parseAppearancesMap(viewport.querySelector('#img-appearances-textarea')?.value || '')
            });
        };

        viewport.querySelector('#imggen-expand-btn')?.addEventListener('click', () => {
            const cur = getImgCfg();
            const isExp = Boolean(uiState.imgGenPanelExpanded || cur.enabled);
            if (isExp && cur.enabled) {
                localConfig.imageGenConfig = collectImgGenFormValues();
                saveLocalConfig();
                return notifyIsland('生图引擎开启期间保持展开，关闭后可折叠');
            }
            uiState.imgGenPanelExpanded = !uiState.imgGenPanelExpanded;
            renderCurrentApp();
        });

        viewport.querySelectorAll('[data-imggen-toggle]').forEach(btn => {
            btn.addEventListener('click', () => {
                const wantOn = btn.getAttribute('data-imggen-toggle') === 'on';
                const nextCfg = collectImgGenFormValues();
                nextCfg.enabled = wantOn;
                localConfig.imageGenConfig = nextCfg;
                if (wantOn) uiState.imgGenPanelExpanded = true;
                saveLocalConfig();
                notifyIsland(wantOn ? '🎨 已启用手机生图引擎' : '已切换为纯文字画面模式');
                renderCurrentApp();
            });
        });

        viewport.querySelector('#img-copy-submodel-btn')?.addEventListener('click', () => {
            const sub = getSubCfg();
            if (!sub.apiUrl && !sub.apiKey) return notifyIsland('副模型尚未填写 API 地址或 Key');
            const urlInp = viewport.querySelector('#img-api-url');
            const keyInp = viewport.querySelector('#img-api-key');
            if (urlInp && sub.apiUrl) urlInp.value = sub.apiUrl;
            if (keyInp && sub.apiKey) keyInp.value = sub.apiKey;
            localConfig.imageGenConfig = collectImgGenFormValues();
            saveLocalConfig();
            notifyIsland('已复用副模型的 API 地址与 Key');
        });

        viewport.querySelectorAll('[data-img-style-preset]').forEach(chip => {
            chip.addEventListener('click', () => {
                const inp = viewport.querySelector('#img-style-prompt');
                if (inp) inp.value = chip.getAttribute('data-img-style-preset') || '';
                notifyIsland('已套用画风预设，点击保存即可生效');
            });
        });

        viewport.querySelector('#img-protocol-select')?.addEventListener('change', () => {
            const nextCfg = collectImgGenFormValues();
            if (nextCfg.protocol === 'novelai' && !nextCfg.apiUrl) {
                nextCfg.apiUrl = 'https://image.novelai.net/ai/generate-image';
            }
            localConfig.imageGenConfig = nextCfg;
            uiState.imgGenFetchedModels = [];
            saveLocalConfig();
            renderCurrentApp();
        });

        viewport.querySelector('#img-fetch-models-btn')?.addEventListener('click', async () => {
            const nextCfg = collectImgGenFormValues();
            localConfig.imageGenConfig = nextCfg;
            saveLocalConfig();
            if (nextCfg.protocol !== 'novelai' && !nextCfg.apiUrl) return notifyIsland('请先填写生图 API 地址');
            const btn = viewport.querySelector('#img-fetch-models-btn');
            if (btn) { btn.disabled = true; btn.textContent = '拉取中...'; }
            try {
                const list = await fetchImgGenModelList(nextCfg);
                uiState.imgGenFetchedModels = list;
                notifyIsland(list.length > 0 ? `✅ 已获取 ${list.length} 个可用模型` : '接口未返回模型列表，请手动填写模型名');
            } catch (err) {
                notifyIsland(`⚠️ 拉取模型失败：${err && err.message ? err.message : '请检查地址与密钥'}`, 4200);
            } finally {
                if (uiState.isPhoneOpen && uiState.currentApp === 'settings') renderCurrentApp();
            }
        });

        viewport.querySelector('#img-model-picker')?.addEventListener('change', (e) => {
            const picked = e.target.value;
            if (!picked) return;
            const inp = viewport.querySelector('#img-model-name');
            if (inp) inp.value = picked;
            localConfig.imageGenConfig = collectImgGenFormValues();
            localConfig.imageGenConfig.model = picked;
            saveLocalConfig();
            notifyIsland(`已选择生图模型：${picked}`);
        });

        viewport.querySelector('#img-save-cfg-btn')?.addEventListener('click', () => {
            localConfig.imageGenConfig = collectImgGenFormValues();
            saveLocalConfig();
            notifyIsland('✅ 已保存生图模型配置与外貌词典');
            renderCurrentApp();
        });

        viewport.querySelector('#img-test-gen-btn')?.addEventListener('click', async () => {
            const nextCfg = collectImgGenFormValues();
            localConfig.imageGenConfig = nextCfg;
            saveLocalConfig();
            const needModel = nextCfg.protocol !== 'sd_webui';
            if (!nextCfg.apiUrl || (needModel && !nextCfg.model)) return notifyIsland('请先填写生图 API 地址与模型名');
            const btn = viewport.querySelector('#img-test-gen-btn');
            if (btn) { btn.disabled = true; btn.textContent = '生成中...'; }
            notifyIsland('🎨 正在发送测试生图请求...', 12000);
            try {
                const rawSrc = await callImageGenApi(nextCfg, 'A cozy cup of iced latte on a wooden cafe table in warm afternoon sunlight, candid smartphone photo', 'ig');
                const compactSrc = await compressImageToDataUrl(rawSrc, 1024, 0.85);
                uiState.imgPreviewModal = {
                    key: '__test_preview__',
                    appType: 'ig',
                    author: '',
                    sceneText: '生图接口连通测试成功：午后阳光下的咖啡桌冰拿铁。',
                    src: compactSrc
                };
                renderActiveModals();
                notifyIsland('✅ 生图测试成功！');
            } catch (err) {
                notifyIsland(`❌ 生图测试失败：${err && err.message ? err.message : '请检查接口与协议类型'}`, 5200);
            } finally {
                if (btn) { btn.disabled = false; btn.textContent = '测试生图'; }
            }
        });

        const imgAppFileInp = viewport.querySelector('#img-appearances-file-input');
        viewport.querySelector('#img-app-import-btn')?.addEventListener('click', () => {
            imgAppFileInp?.click();
        });
        imgAppFileInp?.addEventListener('change', (e) => {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (evt) => {
                const raw = String(evt.target?.result || '').trim();
                const parsedMap = parseAppearancesMap(raw);
                const ta = viewport.querySelector('#img-appearances-textarea');
                if (ta) {
                    ta.value = Object.keys(parsedMap).length > 0
                        ? Object.entries(parsedMap).map(([k, v]) => `${k} | ${v}`).join('\n')
                        : raw;
                }
                notifyIsland(`📂 已读取「${file.name}」，点击保存生图配置即可生效`);
            };
            reader.readAsText(file, 'utf-8');
            e.target.value = '';
        });

        viewport.querySelector('#img-app-export-btn')?.addEventListener('click', () => {
            const curMap = parseAppearancesMap(viewport.querySelector('#img-appearances-textarea')?.value || '');
            const jsonStr = JSON.stringify({ version: 1, characterAppearances: curMap }, null, 2);
            try {
                if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(jsonStr).catch(() => {});
            } catch (err) {}
            try {
                const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const a = hostDoc.createElement('a');
                a.href = url;
                a.download = `ios_phone_appearances_${new Date().toISOString().slice(0, 10)}.json`;
                hostDoc.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 1500);
            } catch (err) {}
            notifyIsland('📤 已导出角色外貌词典 JSON 并复制到剪贴板');
        });

        viewport.querySelector('#img-clear-chat-cache-btn')?.addEventListener('click', async () => {
            await clearChatImageCache(true);
            notifyIsland('已清空当前聊天的生图缓存');
            renderCurrentApp();
        });

        viewport.querySelector('#img-clear-all-cache-btn')?.addEventListener('click', () => {
            uiState.confirmModalConfig = {
                title: '清空全部生图缓存',
                desc: '确定要清空所有聊天中缓存在 IndexedDB 的已生成图片吗？（不会影响文字消息与配置）',
                confirmText: '确认清空',
                isDanger: true,
                onConfirm: async () => {
                    await clearChatImageCache(false);
                    notifyIsland('已清空全部生图缓存');
                    renderCurrentApp();
                }
            };
            renderCurrentApp();
        });

        viewport.querySelector('#open-avatar-editor-btn')?.addEventListener('click', () => {
            const name = viewport.querySelector('#quick-avatar-name')?.value.trim();
            if (!name) return notifyIsland('请先输入角色名字');
            uiState.avatarModalTarget = name;
            uiState.avatarModalIsGroup = false;
            renderCurrentApp();
        });

        viewport.querySelector('#sync-cloud-avatars-btn')?.addEventListener('click', async () => {
            if (isCloudAvatarSyncing) return;
            const btn = viewport.querySelector('#sync-cloud-avatars-btn');
            if (btn) {
                btn.disabled = true;
                btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
            }
            await syncCloudAvatars({ overwrite: true, silent: false });
            if (uiState.isPhoneOpen && uiState.currentApp === 'settings') {
                renderCurrentApp();
            }
        });

        // 批量解析并保存头像（支持「角色名 | 图床链接」多行格式 与 JSON 格式）
        const parseAndSaveBatchAvatars = (rawText) => {
            const trimmed = (rawText || '').trim();
            if (!trimmed) return notifyIsland('请先粘贴或导入头像配置内容');
            if (!localConfig.customAvatars || typeof localConfig.customAvatars !== 'object') {
                localConfig.customAvatars = {};
            }
            let count = 0;
            // 1) 优先尝试作为 JSON 解析
            if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
                try {
                    const parsed = JSON.parse(trimmed);
                    const sourceMap = (parsed && typeof parsed === 'object' && parsed.customAvatars && typeof parsed.customAvatars === 'object')
                        ? parsed.customAvatars
                        : parsed;
                    if (Array.isArray(sourceMap)) {
                        sourceMap.forEach(item => {
                            if (!item) return;
                            const name = String(item.name || item.role || '').trim();
                            const val = String(item.url || item.value || item.avatar || '').trim();
                            if (!name || !val) return;
                            const isUrl = /^https?:\/\/|^data:image\/|^\//i.test(val);
                            localConfig.customAvatars[name] = isUrl
                                ? { type: 'url', value: val }
                                : { type: 'emoji', value: val, bg: presetColors[name.charCodeAt(0) % presetColors.length] };
                            count++;
                        });
                    } else if (sourceMap && typeof sourceMap === 'object') {
                        Object.entries(sourceMap).forEach(([rawName, entry]) => {
                            const name = String(rawName || '').trim();
                            if (!name || !entry) return;
                            if (typeof entry === 'string') {
                                const val = entry.trim();
                                if (!val) return;
                                const isUrl = /^https?:\/\/|^data:image\/|^\//i.test(val);
                                localConfig.customAvatars[name] = isUrl
                                    ? { type: 'url', value: val }
                                    : { type: 'emoji', value: val, bg: presetColors[name.charCodeAt(0) % presetColors.length] };
                                count++;
                            } else if (typeof entry === 'object' && entry.value) {
                                const val = String(entry.value).trim();
                                if (!val) return;
                                const isUrl = entry.type ? entry.type === 'url' : /^https?:\/\/|^data:image\/|^\//i.test(val);
                                localConfig.customAvatars[name] = isUrl
                                    ? { type: 'url', value: val }
                                    : { type: 'emoji', value: val, bg: entry.bg || presetColors[name.charCodeAt(0) % presetColors.length] };
                                count++;
                            }
                        });
                    }
                    if (count > 0) {
                        saveLocalConfig();
                        notifyIsland(`✅ 已成功导入并保存 ${count} 个角色头像`);
                        renderCurrentApp();
                        return;
                    }
                } catch (e) {
                    return notifyIsland('JSON 格式解析失败，请检查内容');
                }
            }
            // 2) 按行解析「角色名 | 图床链接」
            const lines = trimmed.split(/\r?\n/);
            lines.forEach(line => {
                const cleanLine = line.trim();
                if (!cleanLine || cleanLine.startsWith('#') || cleanLine.startsWith('//')) return;
                const sepIdx = cleanLine.indexOf('|') >= 0 ? cleanLine.indexOf('|') : cleanLine.indexOf('｜');
                if (sepIdx < 0) return;
                const name = cleanLine.slice(0, sepIdx).trim();
                const val = cleanLine.slice(sepIdx + 1).trim();
                if (!name || !val) return;
                const isUrl = /^https?:\/\/|^data:image\/|^\//i.test(val);
                localConfig.customAvatars[name] = isUrl
                    ? { type: 'url', value: val }
                    : { type: 'emoji', value: val, bg: presetColors[name.charCodeAt(0) % presetColors.length] };
                count++;
            });
            if (count === 0) {
                return notifyIsland('未识别到有效行，请按「角色名 | 图床链接」格式填写');
            }
            saveLocalConfig();
            notifyIsland(`✅ 已批量保存 ${count} 个角色头像`);
            renderCurrentApp();
        };

        // 保存按钮：保存导入或粘贴在文本框中的内容
        viewport.querySelector('#batch-avatar-save-btn')?.addEventListener('click', () => {
            const raw = viewport.querySelector('#batch-avatar-textarea')?.value || '';
            parseAndSaveBatchAvatars(raw);
        });

        // 导入按钮：支持选择 .json / .ison / .txt 文件载入文本框并提示可点击保存或直接生效
        const fileInp = viewport.querySelector('#batch-avatar-file-input');
        viewport.querySelector('#batch-avatar-import-btn')?.addEventListener('click', () => {
            fileInp?.click();
        });
        fileInp?.addEventListener('change', (e) => {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (evt) => {
                const content = String(evt.target?.result || '').trim();
                const ta = viewport.querySelector('#batch-avatar-textarea');
                if (ta) ta.value = content;
                notifyIsland(`📂 已读取「${file.name}」，点击「保存」即可生效`);
            };
            reader.readAsText(file, 'utf-8');
            e.target.value = '';
        });

        // 导出按钮：一键导出配置 JSON（填入文本框 + 复制剪贴板 + 下载 .json 备份文件）
        viewport.querySelector('#batch-avatar-export-btn')?.addEventListener('click', () => {
            const exportPayload = {
                version: 1,
                exportedAt: new Date().toISOString(),
                customAvatars: localConfig.customAvatars || {}
            };
            const jsonStr = JSON.stringify(exportPayload, null, 2);
            const ta = viewport.querySelector('#batch-avatar-textarea');
            if (ta) ta.value = jsonStr;
            try {
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(jsonStr).catch(() => {});
                }
            } catch (err) {}
            try {
                const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const a = hostDoc.createElement('a');
                a.href = url;
                a.download = `ios_phone_avatars_${new Date().toISOString().slice(0, 10)}.json`;
                hostDoc.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 1500);
            } catch (err) {}
            notifyIsland('📤 已导出配置 JSON 并复制至剪贴板');
        });

        viewport.querySelectorAll('[data-restore-friend]').forEach(btn => { 
            btn.addEventListener('click', () => { 
                const name = btn.getAttribute('data-restore-friend');
                localConfig.snapDeletedFriends = localConfig.snapDeletedFriends.filter(n => n !== name); 
                localConfig.snapBlockedFriends = localConfig.snapBlockedFriends.filter(n => n !== name); 
                localConfig.snapPermanentlyDeletedFriends = (localConfig.snapPermanentlyDeletedFriends || []).filter(n => n !== name);
                saveLocalConfig();
                notifyIsland(`已将 ${name} 恢复至通讯录`);   
                renderCurrentApp();
            });   
        });

        viewport.querySelectorAll('[data-purge-friend]').forEach(btn => {
            btn.addEventListener('click', () => {
                const name = btn.getAttribute('data-purge-friend');
                if (!name) return;
                uiState.confirmModalConfig = {
                    title: '彻底删除联系人',
                    desc: `确定要将「${name}」从管控名单与 Snapchat 记录中彻底删除吗？删除后将不再显示在列表中。`,
                    confirmText: '彻底删除',
                    isDanger: true,
                    onConfirm: () => {
                        localConfig.snapDeletedFriends = localConfig.snapDeletedFriends.filter(n => n !== name);
                        localConfig.snapBlockedFriends = localConfig.snapBlockedFriends.filter(n => n !== name);
                        if (!Array.isArray(localConfig.snapPermanentlyDeletedFriends)) localConfig.snapPermanentlyDeletedFriends = [];
                        if (!localConfig.snapPermanentlyDeletedFriends.includes(name)) {
                            localConfig.snapPermanentlyDeletedFriends.push(name);
                        }
                        delete runtimeDB.snapThreads[name];
                        delete localConfig.snapLocalSystemNotes[name];
                        saveLocalConfig();
                        notifyIsland(`已彻底删除 ${name}`);
                    }
                };
                renderCurrentApp();
            });
        });

        viewport.querySelectorAll('[data-restore-tg-group]').forEach(btn => {
            btn.addEventListener('click', () => {
                const gid = btn.getAttribute('data-restore-tg-group');
                localConfig.tgLeftGroups = (localConfig.tgLeftGroups || []).filter(id => id !== gid);
                saveLocalConfig();
                const gName = (runtimeDB.tgGroups && runtimeDB.tgGroups[gid]) ? runtimeDB.tgGroups[gid].name : gid;
                notifyIsland(`已恢复群聊「${gName}」`);
                renderCurrentApp();
            });
        });

        viewport.querySelector('#clear-all-records-btn')?.addEventListener('click', () => {
            uiState.confirmModalConfig = {
                title: '清除所有记录',
                desc: '确定要清除手机内的所有聊天记录、动态缓存、自定义头像与配对状态吗？此操作将重置所有本地记录。',
                confirmText: '确认清除',
                isDanger: true,
                onConfirm: () => {
                    Object.keys(runtimeDB.snapThreads).forEach(name => {
                        localConfig.snapClearedThreads[name] = runtimeDB.snapThreads[name].messages.length;
                    });
                    localConfig.snapDeletedFriends = [];
                    localConfig.snapBlockedFriends = [];  
                    localConfig.snapPermanentlyDeletedFriends = [];
                    localConfig.snapRecalledMsgIds = [];    
                    localConfig.snapLocalSystemNotes = {};    
                    localConfig.snapFriendNotes = {};
                    stopActiveVoicePlayback(false);
                    localConfig.snapReadMsgCounts = {};
                    localConfig.snapHandledFriendReqs = [];
                    localConfig.snapListenedVoiceIds = [];
                    localConfig.snapDeletedMsgIds = [];
                    localConfig.igLikedIds = [];
                    localConfig.igViewedStoryIds = [];
                    localConfig.igUserProfile = Object.assign({}, defaultLocalConfig.igUserProfile);
                    localConfig.tinderLikedNames = [];
                    localConfig.tinderPassedNames = [];
                    localConfig.tinderDeletedMatches = [];
                    localConfig.tinderLikedMsgs = [];
                    localConfig.phoneContacts = [];   
                    localConfig.phoneReadMissedCount = 0;
                    localConfig.phoneContactNotes = {};
                    localConfig.phoneDeletedLogIds = [];
                    localConfig.phoneDeletedContacts = [];
                    localConfig.tgLeftGroups = [];
                    localConfig.tgClearedGroups = {};
                    localConfig.tgDeletedMsgIds = [];
                    localConfig.tgRecalledMsgIds = [];
                    localConfig.tgReadMsgCounts = {};
                    localConfig.tgMutedGroups = [];
                    localConfig.tgGroupNotes = {};
                    localConfig.tgListenedVoiceIds = [];
                    localConfig.subModelHistory = [];
                    uiState.voiceTranscriptOpenIds = [];
                    uiState.voiceSpeedMap = {};
                    localConfig.customAvatars = {};
                    runtimeDB.igPosts = [];
                    runtimeDB.igStories = [];
                    runtimeDB.igAnons = [];   
                    runtimeDB.tinderCards = [];
                    runtimeDB.tinderMatches = {};
                    runtimeDB.phoneContacts = {};
                    runtimeDB.phoneLogs = [];
                    runtimeDB.phoneActiveCall = null;
                    runtimeDB.phoneCallByContact = {};
                    runtimeDB.tgGroups = {};
                    saveLocalConfig();
                    clearChatImageCache(true);
                    notifyIsland('已清除手机内的所有记录');
                }
            };
            renderCurrentApp();
        });
    };

    // 13. 绑定可编辑头像点击与模态弹窗渲染
    const bindAvatarClickListeners = () => {
        shadow.querySelectorAll('[data-npc-avatar]').forEach(el => {
            if (el.dataset.avaBound) return;
            el.dataset.avaBound = '1';
            el.addEventListener('click', (e) => {
                e.stopPropagation();
                const npcName = el.getAttribute('data-npc-avatar');
                if (npcName) {
                    uiState.avatarModalTarget = npcName;
                    uiState.avatarModalIsGroup = el.getAttribute('data-avatar-kind') === 'group';
                    renderActiveModals();
                }
            });
        });
    };

    let igStoryTimer = null;
    const clearIgStoryTimer = () => {
        if (igStoryTimer) {
            clearTimeout(igStoryTimer);
            igStoryTimer = null;
        }
    };

    const renderActiveModals = () => {
        clearIgStoryTimer();
        const modalRoot = shadow.getElementById('modal-container');
        if (!modalRoot) return;

        // 0-a) 渲染生图提示词微调弹窗（支持临时编辑画面描述、切换画幅比例与附加风格词后重绘）
        if (uiState.imgTweakModal) {
            const tm = uiState.imgTweakModal;
            const curAspect = (tm.aspectRatio && IMG_ASPECT_SPECS[tm.aspectRatio])
                ? tm.aspectRatio
                : getDefaultAspectForApp(tm.appType);
            const aspectKeys = ['1:1', '3:4', '9:16', '4:3', '16:9'];
            const safeSceneVal = String(tm.sceneText || '').replace(/</g, '&lt;');
            const safeExtraVal = String(tm.extraPrompt || '').replace(/"/g, '&quot;');

            modalRoot.innerHTML = `
                <div class="modal-backdrop" id="img-tweak-backdrop">
                    <div class="modal-sheet">
                        <div class="modal-title">重绘微调${tm.author ? ` · ${tm.author}` : ''}</div>
                        <div>
                            <div class="modal-field-label">本次画面描述（临时编辑，不影响原聊天记录）</div>
                            <textarea class="modal-input" id="img-tweak-scene" rows="4" style="resize:vertical;min-height:82px;line-height:1.48;">${safeSceneVal}</textarea>
                        </div>
                        <div>
                            <div class="modal-field-label">画幅比例（当前：${IMG_ASPECT_SPECS[curAspect].label}）</div>
                            <div class="img-ratio-grid" id="img-tweak-ratio-grid">
                                ${aspectKeys.map(rk => `<button class="img-ratio-pill ${rk === curAspect ? 'active' : ''}" data-tweak-ratio="${rk}">${IMG_ASPECT_SPECS[rk].label}</button>`).join('')}
                            </div>
                        </div>
                        <div>
                            <div class="modal-field-label">临时附加光影 / 镜头 / 构图词（选填）</div>
                            <input class="modal-input" id="img-tweak-extra" value="${safeExtraVal}" placeholder="例如：warm golden hour, shallow depth of field, smiling">
                        </div>
                        <div class="modal-btn-row" style="margin-top:2px;">
                            <button class="modal-btn cancel" id="img-tweak-cancel" style="font-size:12px;">取消</button>
                            <button class="modal-btn cancel" id="img-tweak-orig" style="font-size:12px;">原样重绘</button>
                            <button class="modal-btn primary" id="img-tweak-confirm" style="font-size:12px;"><i class="fas fa-wand-magic-sparkles"></i> 微调重绘</button>
                        </div>
                    </div>
                </div>
            `;

            let chosenAspect = curAspect;
            const closeTweakModal = () => {
                uiState.imgTweakModal = null;
                renderActiveModals();
            };

            modalRoot.querySelector('#img-tweak-cancel')?.addEventListener('click', closeTweakModal);
            modalRoot.querySelector('#img-tweak-backdrop')?.addEventListener('click', (e) => {
                if (e.target && e.target.id === 'img-tweak-backdrop') closeTweakModal();
            });

            modalRoot.querySelectorAll('[data-tweak-ratio]').forEach(btn => {
                btn.addEventListener('click', () => {
                    chosenAspect = btn.getAttribute('data-tweak-ratio') || curAspect;
                    modalRoot.querySelectorAll('[data-tweak-ratio]').forEach(b => b.classList.toggle('active', b === btn));
                });
            });

            modalRoot.querySelector('#img-tweak-orig')?.addEventListener('click', () => {
                const payload = {
                    key: tm.key,
                    appType: tm.appType,
                    author: tm.author,
                    sceneText: tm.origSceneText || tm.sceneText,
                    aspectOverride: getDefaultAspectForApp(tm.appType),
                    force: true,
                    silent: false
                };
                uiState.imgTweakModal = null;
                renderActiveModals();
                requestGenerateSceneImage(payload);
            });

            modalRoot.querySelector('#img-tweak-confirm')?.addEventListener('click', () => {
                const editedScene = (modalRoot.querySelector('#img-tweak-scene')?.value || '').trim();
                const extraVal = (modalRoot.querySelector('#img-tweak-extra')?.value || '').trim();
                if (!editedScene) return notifyIsland('画面描述不能为空');
                const payload = {
                    key: tm.key,
                    appType: tm.appType,
                    author: tm.author,
                    sceneText: tm.origSceneText || editedScene,
                    overrideSceneText: editedScene,
                    aspectOverride: chosenAspect,
                    extraPrompt: extraVal,
                    force: true,
                    silent: false
                };
                uiState.imgTweakModal = null;
                renderActiveModals();
                requestGenerateSceneImage(payload);
            });
            return;
        }

        // 0) 渲染全屏高清图片预览弹窗（支持查看描述、下载、重绘、一键设为角色头像）
        if (uiState.imgPreviewModal && uiState.imgPreviewModal.src) {
            const pm = uiState.imgPreviewModal;
            const canSetAvatar = Boolean(pm.author && !isInvalidContactName(pm.author, false));
            const isTestPreview = pm.key === '__test_preview__';
            modalRoot.innerHTML = `
                <div class="modal-backdrop" id="img-preview-backdrop">
                    <div class="img-preview-sheet">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                            <div style="font-size:14px;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                ${pm.author ? `${pm.author} · 画面预览` : '画面预览'}
                            </div>
                            <i class="fas fa-xmark" id="img-preview-close" style="cursor:pointer;font-size:16px;padding:4px 6px;color:var(--ios-text-secondary);"></i>
                        </div>
                        <div class="img-preview-stage">
                            <img src="${pm.src.replace(/"/g, '&quot;')}" alt="高清预览">
                        </div>
                        ${pm.sceneText ? `<div class="img-preview-desc">${pm.sceneText}</div>` : ''}
                        <div class="modal-btn-row" style="margin-top:0;">
                            ${!isTestPreview ? `<button class="modal-btn cancel" id="img-preview-redraw" style="font-size:12px;"><i class="fas fa-rotate-right"></i> 重绘</button>` : ''}
                            <button class="modal-btn cancel" id="img-preview-download" style="font-size:12px;"><i class="fas fa-download"></i> 下载</button>
                            ${canSetAvatar ? `<button class="modal-btn primary" id="img-preview-set-ava" style="font-size:12px;"><i class="fas fa-user-circle"></i> 设为 TA 头像</button>` : ''}
                        </div>
                    </div>
                </div>
            `;

            const closeImgPreview = () => {
                uiState.imgPreviewModal = null;
                renderActiveModals();
            };
            modalRoot.querySelector('#img-preview-close')?.addEventListener('click', closeImgPreview);
            modalRoot.querySelector('#img-preview-backdrop')?.addEventListener('click', (e) => {
                if (e.target && e.target.id === 'img-preview-backdrop') closeImgPreview();
            });
            modalRoot.querySelector('#img-preview-redraw')?.addEventListener('click', () => {
                const target = Object.assign({}, pm);
                const prevRec = imgCacheMemory.get(target.key);
                uiState.imgPreviewModal = null;
                uiState.imgTweakModal = {
                    key: target.key,
                    appType: target.appType,
                    author: target.author,
                    origSceneText: target.sceneText,
                    sceneText: (prevRec && prevRec.lastSceneText) || target.sceneText,
                    aspectRatio: (prevRec && prevRec.lastAspect) || getDefaultAspectForApp(target.appType),
                    extraPrompt: (prevRec && prevRec.lastExtraPrompt) || ''
                };
                renderActiveModals();
            });
            modalRoot.querySelector('#img-preview-download')?.addEventListener('click', () => {
                try {
                    const a = hostDoc.createElement('a');
                    a.href = pm.src;
                    a.download = `phone_img_${Date.now()}.webp`;
                    hostDoc.body.appendChild(a);
                    a.click();
                    a.remove();
                    notifyIsland('📥 已开始下载图片');
                } catch (err) {
                    notifyIsland('当前环境不支持直接下载该图片');
                }
            });
            modalRoot.querySelector('#img-preview-set-ava')?.addEventListener('click', async () => {
                const targetName = pm.author;
                if (!targetName) return;
                // 压缩为轻量级头像（220px）存入 localStorage，防止占用过多配额
                const avaDataUrl = await compressImageToDataUrl(pm.src, 220, 0.8);
                if (!localConfig.customAvatars || typeof localConfig.customAvatars !== 'object') localConfig.customAvatars = {};
                localConfig.customAvatars[targetName] = { type: 'url', value: avaDataUrl };
                saveLocalConfig();
                uiState.imgPreviewModal = null;
                notifyIsland(`✅ 已将此图设为「${targetName}」的专属头像`);
                renderCurrentApp();
            });
            return;
        }

        // 1) 渲染头像 / 群聊头像修改弹窗
        if (uiState.avatarModalTarget) {
            const target = uiState.avatarModalTarget;
            const isGroupAvatar = Boolean(uiState.avatarModalIsGroup);
            const currentCustom = localConfig.customAvatars[target] || { type: 'url', value: '', bg: presetColors[0] };
            const modalTitleText = isGroupAvatar ? `自定义群聊「${target}」的群聊头像` : `自定义「${target}」的头像`;
            const urlFieldLabel = isGroupAvatar ? '方式一：群聊头像外部图片直链 URL' : '方式一：外部图片直链 URL';
            const emojiFieldLabel = isGroupAvatar ? '方式二：群聊头像 Emoji 或文字缩写（若填写此项将优先使用）' : '方式二：Emoji 或文字缩写（若填写此项将优先使用）';
            const emojiPlaceholder = isGroupAvatar ? '例如: 💬 或 群' : '例如: 🦊 或 AL';
            const saveBtnLabel = isGroupAvatar ? '保存群聊头像' : '保存头像';

            modalRoot.innerHTML = `
                <div class="modal-backdrop">
                    <div class="modal-sheet">
                        <div class="modal-title">${modalTitleText}</div>
                        <div style="display:flex;justify-content:center;margin:4px 0;">
                            ${renderAvatarHtml(target)}
                        </div>
                        <div>
                            <div class="modal-field-label">${urlFieldLabel}</div>
                            <input class="modal-input" id="ava-url-input" value="${currentCustom.type === 'url' ? currentCustom.value.replace(/"/g, '&quot;') : ''}" placeholder="https://example.com/avatar.jpg">
                        </div>
                        <div>
                            <div class="modal-field-label">${emojiFieldLabel}</div>
                            <input class="modal-input" id="ava-emoji-input" value="${currentCustom.type === 'emoji' ? currentCustom.value.replace(/"/g, '&quot;') : ''}" placeholder="${emojiPlaceholder}">
                        </div>
                        <div class="modal-btn-row">
                            <button class="modal-btn cancel" id="ava-modal-cancel">取消</button>
                            <button class="modal-btn cancel" id="ava-modal-reset">恢复默认</button>
                            <button class="modal-btn primary" id="ava-modal-save">${saveBtnLabel}</button>
                        </div>
                    </div>
                </div>
            `;

            modalRoot.querySelector('#ava-modal-cancel')?.addEventListener('click', () => {
                uiState.avatarModalTarget = null;
                uiState.avatarModalIsGroup = false;
                renderActiveModals();
            });

            modalRoot.querySelector('#ava-modal-reset')?.addEventListener('click', () => {
                delete localConfig.customAvatars[target];
                saveLocalConfig();
                uiState.avatarModalTarget = null;
                uiState.avatarModalIsGroup = false;
                notifyIsland(isGroupAvatar ? `已恢复群聊「${target}」的默认群聊头像` : `已恢复 ${target} 的默认头像`);
                renderCurrentApp();
            });

            modalRoot.querySelector('#ava-modal-save')?.addEventListener('click', () => {
                const urlVal = modalRoot.querySelector('#ava-url-input')?.value.trim();
                const emojiVal = modalRoot.querySelector('#ava-emoji-input')?.value.trim();
                if (emojiVal) {
                    localConfig.customAvatars[target] = {
                        type: 'emoji',
                        value: emojiVal,
                        bg: presetColors[target.charCodeAt(0) % presetColors.length]
                    };
                } else if (urlVal) {
                    localConfig.customAvatars[target] = {
                        type: 'url',
                        value: urlVal
                    };
                }
                saveLocalConfig();
                uiState.avatarModalTarget = null;
                uiState.avatarModalIsGroup = false;
                notifyIsland(isGroupAvatar ? `已更新群聊「${target}」的群聊头像` : `已更新 ${target} 的专属头像`);
                renderCurrentApp();
            });
            return;
        }

        // 1.5) 渲染 Snapchat 好友备注修改弹窗
        if (uiState.snapNoteModalTarget) {
            const target = uiState.snapNoteModalTarget;
            const currentNote = getSnapNote(target);
            modalRoot.innerHTML = `
                <div class="modal-backdrop">
                    <div class="modal-sheet">
                        <div class="modal-title">设置好友备注</div>
                        <div style="font-size:12px;color:var(--ios-text-secondary);text-align:center;">
                            原名：${target}
                        </div>
                        <div>
                            <div class="modal-field-label">备注名称（留空则恢复显示原名）</div>
                            <input class="modal-input" id="snap-note-input" value="${currentNote.replace(/"/g, '&quot;')}" placeholder="输入你想给 TA 设置的专属备注...">
                        </div>
                        <div class="modal-btn-row">
                            <button class="modal-btn cancel" id="snap-note-cancel">取消</button>
                            <button class="modal-btn cancel" id="snap-note-clear">清除备注</button>
                            <button class="modal-btn primary" id="snap-note-save">保存备注</button>
                        </div>
                    </div>
                </div>
            `;

            const saveSnapNoteValue = (val) => {
                if (!localConfig.snapFriendNotes || typeof localConfig.snapFriendNotes !== 'object') {
                    localConfig.snapFriendNotes = {};
                }
                const trimmed = (val || '').trim();
                if (trimmed) {
                    localConfig.snapFriendNotes[target] = trimmed;
                    notifyIsland(`已将 ${target} 备注为「${trimmed}」`);
                } else {
                    delete localConfig.snapFriendNotes[target];
                    notifyIsland(`已恢复 ${target} 的原名显示`);
                }
                saveLocalConfig();
                uiState.snapNoteModalTarget = null;
                renderCurrentApp();
            };

            modalRoot.querySelector('#snap-note-cancel')?.addEventListener('click', () => {
                uiState.snapNoteModalTarget = null;
                renderActiveModals();
            });
            modalRoot.querySelector('#snap-note-clear')?.addEventListener('click', () => {
                saveSnapNoteValue('');
            });
            modalRoot.querySelector('#snap-note-save')?.addEventListener('click', () => {
                const val = modalRoot.querySelector('#snap-note-input')?.value || '';
                saveSnapNoteValue(val);
            });
            modalRoot.querySelector('#snap-note-input')?.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    const val = modalRoot.querySelector('#snap-note-input')?.value || '';
                    saveSnapNoteValue(val);
                }
            });
            return;
        }

        // 1.6) 渲染电话联系人备注修改弹窗
        if (uiState.phoneNoteModalTarget) {
            const target = uiState.phoneNoteModalTarget;
            const currentNote = getPhoneNote(target);
            const contactInfo = runtimeDB.phoneContacts[target];
            modalRoot.innerHTML = `
                <div class="modal-backdrop">
                    <div class="modal-sheet">
                        <div class="modal-title">设置联系人备注</div>
                        <div style="display:flex;justify-content:center;margin:2px 0;">
                            ${renderAvatarHtml(target)}
                        </div>
                        <div style="font-size:12px;color:var(--ios-text-secondary);text-align:center;line-height:1.5;">
                            原名：${target}${contactInfo && contactInfo.number ? ` · ${contactInfo.number}` : ''}
                        </div>
                        <div>
                            <div class="modal-field-label">备注名称（留空则恢复显示原名）</div>
                            <input class="modal-input" id="phone-note-input" value="${currentNote.replace(/"/g, '&quot;')}" placeholder="如：学长、乐队主唱、房东...">
                        </div>
                        <div class="modal-btn-row">
                            <button class="modal-btn cancel" id="phone-note-cancel">取消</button>
                            <button class="modal-btn cancel" id="phone-note-clear">清除备注</button>
                            <button class="modal-btn primary" id="phone-note-save">保存备注</button>
                        </div>
                    </div>
                </div>
            `;

            const savePhoneNoteValue = (val) => {
                if (!localConfig.phoneContactNotes || typeof localConfig.phoneContactNotes !== 'object') {
                    localConfig.phoneContactNotes = {};
                }
                const trimmed = (val || '').trim();
                if (trimmed) {
                    localConfig.phoneContactNotes[target] = trimmed;
                    notifyIsland(`已将 ${target} 备注为「${trimmed}」`);
                } else {
                    delete localConfig.phoneContactNotes[target];
                    notifyIsland(`已恢复 ${target} 的原名显示`);
                }
                saveLocalConfig();
                uiState.phoneNoteModalTarget = null;
                renderCurrentApp();
            };

            modalRoot.querySelector('#phone-note-cancel')?.addEventListener('click', () => {
                uiState.phoneNoteModalTarget = null;
                renderActiveModals();
            });
            modalRoot.querySelector('#phone-note-clear')?.addEventListener('click', () => {
                savePhoneNoteValue('');
            });
            modalRoot.querySelector('#phone-note-save')?.addEventListener('click', () => {
                savePhoneNoteValue(modalRoot.querySelector('#phone-note-input')?.value || '');
            });
            modalRoot.querySelector('#phone-note-input')?.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') savePhoneNoteValue(modalRoot.querySelector('#phone-note-input')?.value || '');
            });
            return;
        }

        // 1.7) 渲染单次历史通话的专属聊天记录详情弹窗
        if (uiState.phoneLogDetailModalId) {
            const logItem = runtimeDB.phoneLogs.find(l => l.id === uiState.phoneLogDetailModalId);
            if (!logItem) {
                uiState.phoneLogDetailModalId = null;
            } else {
                const lines = Array.isArray(logItem.lines) ? logItem.lines : [];
                const linesHtml = lines.length === 0
                    ? `<div style="text-align:center;color:var(--ios-text-secondary);font-size:12px;padding:18px 8px;">本次通话暂无文字记录</div>`
                    : lines.map(l => `
                        <div class="phone-history-bubble ${l.isMine ? 'is-me' : ''}">
                            <div style="font-size:10px;font-weight:700;color:var(--ios-text-secondary);margin-bottom:2px;">
                                ${l.isMine ? '我' : getPhoneDisplayName(l.sender)}${l.tone ? ` <span style="font-weight:400;">(${l.tone})</span>` : ''}
                            </div>
                            <div>${l.text}</div>
                        </div>
                    `).join('');

                modalRoot.innerHTML = `
                    <div class="modal-backdrop">
                        <div class="modal-sheet">
                            <div style="display:flex;align-items:center;gap:10px;">
                                ${renderAvatarHtml(logItem.name)}
                                <div style="flex:1;min-width:0;">
                                    <div style="font-size:15px;font-weight:800;">${getPhoneDisplayName(logItem.name)}</div>
                                    <div style="font-size:11px;color:var(--ios-text-secondary);margin-top:2px;">
                                        通话时期：${logItem.time} · ${logItem.detail}
                                    </div>
                                </div>
                            </div>
                            <div class="phone-history-chat-box">
                                ${linesHtml}
                            </div>
                            <div class="modal-btn-row">
                                <button class="modal-btn cancel" id="phone-log-detail-close">关闭</button>
                            </div>
                        </div>
                    </div>
                `;

                modalRoot.querySelector('#phone-log-detail-close')?.addEventListener('click', () => {
                    uiState.phoneLogDetailModalId = null;
                    renderActiveModals();
                });
                return;
            }
        }

        // 1.8) 渲染 Telegram 群成员与群资料编辑弹窗（支持修改群名与群公告，锁定在线成员状态）
        if (uiState.tgMembersModalOpen && uiState.tgActiveGroupId && runtimeDB.tgGroups[uiState.tgActiveGroupId]) {
            const grp = runtimeDB.tgGroups[uiState.tgActiveGroupId];
            const members = grp.members || [];
            const parsedNotice = splitTgAnnouncement(grp.announcement);
            const lockedStatusText = parsedNotice.statusPrefix || `${members.length} members`;

            modalRoot.innerHTML = `
                <div class="modal-backdrop">
                    <div class="modal-sheet">
                        <div style="display:flex;align-items:center;gap:10px;">
                            ${renderAvatarHtml(grp.name, '', { editable: true, isGroup: true })}
                            <div style="flex:1;min-width:0;">
                                <div style="font-size:15px;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${grp.name}</div>
                                <div style="font-size:10.5px;color:var(--ios-text-secondary);margin-top:2px;">点击左侧图标可自定义群聊头像</div>
                                <div style="margin-top:4px;">
                                    <span class="tg-status-readonly" title="在线与成员人数状态不可修改">
                                        <i class="fas fa-lock"></i> ${lockedStatusText}
                                    </span>
                                </div>
                            </div>
                        </div>
                        <div>
                            <div class="modal-field-label">群聊名称（可修改，保存后将通知群内）</div>
                            <input class="modal-input" id="tg-edit-group-name" value="${String(grp.name || '').replace(/"/g, '&quot;')}" placeholder="输入新的群聊名称...">
                        </div>
                        <div>
                            <div class="modal-field-label">群公告内容（可编辑，在线人数状态保持锁定）</div>
                            <input class="modal-input" id="tg-edit-group-notice" value="${parsedNotice.noticeBody.replace(/"/g, '&quot;')}" placeholder="输入群公告内容（留空则清空公告）...">
                        </div>
                        <div class="modal-field-label">群成员列表（点击成员头像可改头像，点击 @ 可在群里提及）</div>
                        <div class="tg-member-list-box">
                            ${members.length === 0 ? `<div style="font-size:12px;color:var(--ios-text-muted);text-align:center;padding:12px;">暂无成员数据</div>` : members.map(m => `
                                <div class="tg-member-row">
                                    <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                                        ${renderAvatarHtml(m, 'tg-mini-ava', { editable: true })}
                                        <span style="font-size:12.5px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${m}${isUserSelfName(m) ? ' (我)' : ''}</span>
                                    </div>
                                    ${!isUserSelfName(m) ? `<button class="snap-recall-btn" data-tg-modal-mention="${m.replace(/"/g, '&quot;')}" style="color:var(--tg-blue);border-color:rgba(42,171,238,0.35);">@ 提及</button>` : ''}
                                </div>
                            `).join('')}
                        </div>
                        <div class="modal-btn-row">
                            <button class="modal-btn cancel" id="tg-members-modal-close">关闭</button>
                            <button class="modal-btn primary" id="tg-save-group-info" style="background:var(--tg-blue);">保存并通知群里</button>
                        </div>
                    </div>
                </div>
            `;

            bindAvatarClickListeners();
            modalRoot.querySelectorAll('[data-tg-modal-mention]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const name = btn.getAttribute('data-tg-modal-mention');
                    uiState.tgMembersModalOpen = false;
                    renderActiveModals();
                    const inp = shadow.getElementById('tg-chat-input');
                    if (inp && name) {
                        inp.value = (inp.value ? inp.value + ' ' : '') + `@${name} `;
                        inp.focus();
                    }
                });
            });
            modalRoot.querySelector('#tg-save-group-info')?.addEventListener('click', () => {
                const newName = (modalRoot.querySelector('#tg-edit-group-name')?.value || '').trim();
                const newNoticeBody = (modalRoot.querySelector('#tg-edit-group-notice')?.value || '').trim();
                if (!newName) return notifyIsland('群聊名称不能为空');

                const oldName = grp.name;
                const oldAnnouncement = grp.announcement;
                const oldNoticeBody = parsedNotice.noticeBody;
                const nameChanged = newName !== oldName;
                const noticeChanged = newNoticeBody !== oldNoticeBody;

                if (!nameChanged && !noticeChanged) {
                    uiState.tgMembersModalOpen = false;
                    renderActiveModals();
                    return notifyIsland('群名称与群公告未发生变化');
                }

                const prevNoteVal = localConfig.tgGroupNotes ? localConfig.tgGroupNotes[grp.id] : undefined;
                const nextAnnouncement = joinTgAnnouncement(parsedNotice.statusPrefix, newNoticeBody);
                const myName = (localConfig.igUserProfile && localConfig.igUserProfile.name) ? localConfig.igUserProfile.name : 'Me';
                const nowTime = getDisplayTime();

                if (nameChanged && localConfig.customAvatars && localConfig.customAvatars[oldName] && !localConfig.customAvatars[newName]) {
                    localConfig.customAvatars[newName] = localConfig.customAvatars[oldName];
                    saveLocalConfig();
                }
                grp.name = newName;
                grp.announcement = nextAnnouncement;
                if (localConfig.tgGroupNotes && localConfig.tgGroupNotes[grp.id]) {
                    delete localConfig.tgGroupNotes[grp.id];
                    saveLocalConfig();
                }

                const addedSysMsgs = [];
                const actionSummary = [];
                if (nameChanged) {
                    const sysMsg = {
                        id: `${grp.id}_sys_name_${Date.now()}`,
                        sender: 'SYSTEM',
                        type: 'SYSTEM',
                        content: `${myName} 将群名称修改为「${newName}」`,
                        time: nowTime,
                        isMine: false,
                        isLatest: true
                    };
                    grp.messages.push(sysMsg);
                    addedSysMsgs.push(sysMsg);
                    actionSummary.push(`将群名称修改为「${newName}」`);
                }
                if (noticeChanged) {
                    const noticeText = newNoticeBody
                        ? `${myName} 更新了群公告：「${newNoticeBody}」`
                        : `${myName} 清空了群公告`;
                    const sysMsg = {
                        id: `${grp.id}_sys_notice_${Date.now() + 1}`,
                        sender: 'SYSTEM',
                        type: 'SYSTEM',
                        content: noticeText,
                        time: nowTime,
                        isMine: false,
                        isLatest: true
                    };
                    grp.messages.push(sysMsg);
                    addedSysMsgs.push(sysMsg);
                    actionSummary.push(newNoticeBody ? `将群公告修改为「${newNoticeBody}」` : '清空了群公告');
                }

                markTgGroupAsRead(grp.id);
                uiState.tgMembersModalOpen = false;
                renderCurrentApp();

                const sysBlockLines = addedSysMsgs.map(sm => `[GMsg|SYSTEM|SYSTEM|${sm.content}|${sm.time}]`).join('\n');
                const tgEditBlock = `<tg_data>\n[MyGroup|${grp.id}|${grp.name}|${(grp.members || []).join(', ')}|${grp.announcement}]\n${sysBlockLines}\n</tg_data>`;
                sendToTavernChat(
                    `【Telegram】我在群聊（群聊ID：${grp.id}）中${actionSummary.join('，并')}，系统已向全群发出通知。请在 <tg_data> 中沿用最新群名与群公告并生成群成员看到通知后的反应：\n${tgEditBlock}`,
                    '已更新群信息并通知群内',
                    () => {
                        grp.name = oldName;
                        grp.announcement = oldAnnouncement;
                        if (prevNoteVal !== undefined) {
                            if (!localConfig.tgGroupNotes || typeof localConfig.tgGroupNotes !== 'object') localConfig.tgGroupNotes = {};
                            localConfig.tgGroupNotes[grp.id] = prevNoteVal;
                        }
                    }
                );
            });
            modalRoot.querySelector('#tg-members-modal-close')?.addEventListener('click', () => {
                uiState.tgMembersModalOpen = false;
                renderActiveModals();
            });
            return;
        }

        // 1.9) 渲染 Snapchat / Telegram 聊天背景设置弹窗
        if (uiState.chatBgModal) {
            const { app, targetId, targetLabel } = uiState.chatBgModal;
            const isTg = app === 'tg';
            const appName = isTg ? 'Telegram' : 'Snapchat';
            const perMap = isTg ? (localConfig.tgChatBgMap || {}) : (localConfig.snapChatBgMap || {});
            const curSingleUrl = String(perMap[targetId] || '').trim();
            const curGlobalUrl = String(isTg ? (localConfig.tgChatBgGlobal || '') : (localConfig.snapChatBgGlobal || '')).trim();
            const effective = getEffectiveChatBgInfo(app, targetId);
            const curToneMode = (effective.url && localConfig.chatBgToneOverrides && localConfig.chatBgToneOverrides[effective.url]) || 'auto';
            const sourceLabel = effective.source === 'single'
                ? '当前生效：专属背景'
                : (effective.source === 'global' ? `当前生效：${appName} 统一背景` : '当前生效：默认样式');

            modalRoot.innerHTML = `
                <div class="modal-backdrop">
                    <div class="modal-sheet">
                        <div class="modal-title">${appName} 聊天背景</div>
                        <div class="chat-bg-preview ${effective.url ? '' : 'is-empty'}" id="chat-bg-preview-box" style="${effective.url ? `background-image:url('${effective.url.replace(/'/g, "\\'")}');` : ''}">
                            <span class="chat-bg-preview-pill" id="chat-bg-preview-label">${sourceLabel}</span>
                        </div>
                        <div>
                            <div class="modal-field-label">${isTg ? `当前群聊「${targetLabel}」专属背景 URL（优先于统一背景）` : `当前好友「${targetLabel}」专属背景 URL（优先于统一背景）`}</div>
                            <div class="chat-bg-input-row">
                                <input class="modal-input" id="chat-bg-single-inp" value="${curSingleUrl.replace(/"/g, '&quot;')}" placeholder="粘贴图片直链 https://...（留空则使用统一或默认）">
                                <button class="chat-bg-clear-btn" id="chat-bg-clear-single" title="清空专属背景"><i class="fas fa-xmark"></i></button>
                            </div>
                        </div>
                        <div>
                            <div class="modal-field-label">${appName} 统一聊天背景 URL（作用于未单独设置的聊天）</div>
                            <div class="chat-bg-input-row">
                                <input class="modal-input" id="chat-bg-global-inp" value="${curGlobalUrl.replace(/"/g, '&quot;')}" placeholder="粘贴图片直链 https://...（留空即恢复默认）">
                                <button class="chat-bg-clear-btn" id="chat-bg-clear-global" title="清空统一背景"><i class="fas fa-xmark"></i></button>
                            </div>
                        </div>
                        <div>
                            <div class="modal-field-label">顶栏文字配色（默认根据壁纸顶部明暗自动切换）</div>
                            <div class="ig-mode-pill" style="width:100%;" id="chat-bg-tone-group">
                                <button class="ig-mode-btn ${curToneMode === 'auto' ? 'active' : ''}" data-bg-tone="auto" style="flex:1;padding:6px;">自动</button>
                                <button class="ig-mode-btn ${curToneMode === 'light' ? 'active' : ''}" data-bg-tone="light" style="flex:1;padding:6px;">黑字（亮图）</button>
                                <button class="ig-mode-btn ${curToneMode === 'dark' ? 'active' : ''}" data-bg-tone="dark" style="flex:1;padding:6px;">白字（暗图）</button>
                            </div>
                        </div>
                        <div style="font-size:11px;color:var(--ios-text-secondary);line-height:1.45;">
                            已内置柔和半透明遮罩保底可读性；将两项均留空保存，或点击「恢复默认」即可还原默认样式。
                        </div>
                        <div class="modal-btn-row">
                            <button class="modal-btn cancel" id="chat-bg-cancel">取消</button>
                            <button class="modal-btn cancel" id="chat-bg-reset">恢复默认</button>
                            <button class="modal-btn primary" id="chat-bg-save" style="${isTg ? 'background:var(--tg-blue);' : ''}">保存</button>
                        </div>
                    </div>
                </div>
            `;

            let selectedTone = curToneMode;
            const singleInp = modalRoot.querySelector('#chat-bg-single-inp');
            const globalInp = modalRoot.querySelector('#chat-bg-global-inp');
            const previewBox = modalRoot.querySelector('#chat-bg-preview-box');
            const previewLabel = modalRoot.querySelector('#chat-bg-preview-label');

            const syncPreview = () => {
                const sUrl = (singleInp?.value || '').trim();
                const gUrl = (globalInp?.value || '').trim();
                const activeUrl = sUrl || gUrl;
                if (previewBox) {
                    previewBox.classList.toggle('is-empty', !activeUrl);
                    previewBox.style.backgroundImage = activeUrl ? `url('${activeUrl.replace(/'/g, "\\'")}')` : '';
                }
                if (previewLabel) {
                    previewLabel.textContent = sUrl
                        ? '预览：专属背景（优先）'
                        : (gUrl ? `预览：${appName} 统一背景` : '预览：默认样式');
                }
            };

            singleInp?.addEventListener('input', syncPreview);
            globalInp?.addEventListener('input', syncPreview);

            modalRoot.querySelector('#chat-bg-clear-single')?.addEventListener('click', () => {
                if (singleInp) singleInp.value = '';
                syncPreview();
            });
            modalRoot.querySelector('#chat-bg-clear-global')?.addEventListener('click', () => {
                if (globalInp) globalInp.value = '';
                syncPreview();
            });

            modalRoot.querySelectorAll('[data-bg-tone]').forEach(btn => {
                btn.addEventListener('click', () => {
                    selectedTone = btn.getAttribute('data-bg-tone') || 'auto';
                    modalRoot.querySelectorAll('[data-bg-tone]').forEach(b => b.classList.toggle('active', b === btn));
                });
            });

            modalRoot.querySelector('#chat-bg-cancel')?.addEventListener('click', () => {
                uiState.chatBgModal = null;
                renderActiveModals();
            });

            const persistChatBg = (nextSingle, nextGlobal, toneChoice) => {
                const sVal = String(nextSingle || '').trim();
                const gVal = String(nextGlobal || '').trim();
                if (isTg) {
                    if (!localConfig.tgChatBgMap || typeof localConfig.tgChatBgMap !== 'object') localConfig.tgChatBgMap = {};
                    if (sVal) localConfig.tgChatBgMap[targetId] = sVal;
                    else delete localConfig.tgChatBgMap[targetId];
                    localConfig.tgChatBgGlobal = gVal;
                } else {
                    if (!localConfig.snapChatBgMap || typeof localConfig.snapChatBgMap !== 'object') localConfig.snapChatBgMap = {};
                    if (sVal) localConfig.snapChatBgMap[targetId] = sVal;
                    else delete localConfig.snapChatBgMap[targetId];
                    localConfig.snapChatBgGlobal = gVal;
                }
                const effUrl = sVal || gVal;
                if (effUrl) {
                    if (!localConfig.chatBgToneOverrides || typeof localConfig.chatBgToneOverrides !== 'object') localConfig.chatBgToneOverrides = {};
                    if (toneChoice === 'light' || toneChoice === 'dark') {
                        localConfig.chatBgToneOverrides[effUrl] = toneChoice;
                    } else {
                        delete localConfig.chatBgToneOverrides[effUrl];
                        delete chatBgAutoToneCache[effUrl];
                    }
                }
                saveLocalConfig();
                uiState.chatBgModal = null;
                notifyIsland(effUrl ? `已应用 ${appName} 沉浸式聊天背景` : `已恢复 ${appName} 默认聊天背景`);
                renderCurrentApp();
            };

            modalRoot.querySelector('#chat-bg-reset')?.addEventListener('click', () => {
                persistChatBg('', '', 'auto');
            });

            modalRoot.querySelector('#chat-bg-save')?.addEventListener('click', () => {
                persistChatBg(singleInp?.value || '', globalInp?.value || '', selectedTone);
            });
            return;
        }

        // 2) 渲染二次确认弹窗  
        if (uiState.confirmModalConfig) {  
            const cfg = uiState.confirmModalConfig;
            modalRoot.innerHTML = `
                <div class="modal-backdrop">
                    <div class="modal-sheet">
                        <div class="modal-title">${cfg.title}</div>
                        <div style="font-size:12.5px;color:var(--ios-text-secondary);text-align:center;line-height:1.5;">
                            ${cfg.desc}
                        </div>
                        <div class="modal-btn-row">
                            <button class="modal-btn cancel" id="confirm-modal-cancel">取消</button>
                            <button class="modal-btn ${cfg.isDanger ? 'danger' : 'primary'}" id="confirm-modal-ok">${cfg.confirmText || '确定'}</button>
                        </div>
                    </div>
                </div>
            `;

            modalRoot.querySelector('#confirm-modal-cancel')?.addEventListener('click', () => {
                uiState.confirmModalConfig = null;
                renderActiveModals();
            });

            modalRoot.querySelector('#confirm-modal-ok')?.addEventListener('click', () => {
                const fn = cfg.onConfirm;
                uiState.confirmModalConfig = null;
                if (typeof fn === 'function') fn();
                renderCurrentApp();
            });
            return;
        }

        // 3) 渲染 Instagram 24 小时限时快拍全屏查看器 (Stories Viewer)
        if (uiState.igActiveStoryAuthor) {
            const targetAuthor = uiState.igActiveStoryAuthor;
            const isViewingMine = isUserSelfName(targetAuthor);
            const allStories = runtimeDB.igStories || [];
            const authorStories = isViewingMine
                ? allStories.filter(s => s.isMine || isUserSelfName(s.author))
                : allStories.filter(s => s.author === targetAuthor);

            const closeStoryViewer = () => {
                clearIgStoryTimer();
                uiState.igActiveStoryAuthor = null;
                uiState.igActiveStoryIdx = 0;
                renderCurrentApp();
            };

            if (authorStories.length === 0) {
                modalRoot.innerHTML = `
                    <div class="ig-story-backdrop">
                        <div class="ig-story-progress-row">
                            <div class="ig-story-progress-seg done"><div class="ig-story-progress-fill"></div></div>
                        </div>
                        <div class="ig-story-viewer-header">
                            <div class="ig-story-viewer-author">
                                ${renderAvatarHtml(targetAuthor)}
                                <div>
                                    <div class="ig-story-viewer-name">${targetAuthor}</div>
                                    <div class="ig-story-viewer-time">Instagram Stories</div>
                                </div>
                            </div>
                            <div class="ig-story-header-btns">
                                <button class="ig-story-icon-btn" id="ig-story-close" title="关闭"><i class="fas fa-xmark"></i></button>
                            </div>
                        </div>
                        <div class="ig-story-viewer-stage">
                            <div class="ig-story-scene-card" style="pointer-events:auto;">
                                <div class="ig-story-scene-tag"><i class="fab fa-instagram"></i> 24H STORY</div>
                                <div class="ig-story-scene-text" style="font-style:normal;opacity:0.88;margin-bottom:16px;">
                                    ${targetAuthor} 暂时还没有发布新的 24 小时限时快拍
                                </div>
                                <div style="display:flex;gap:10px;justify-content:center;">
                                    <button class="modal-btn cancel" id="ig-story-empty-close" style="flex:0 0 auto;padding:8px 16px;background:rgba(255,255,255,0.16);color:#fff;">关闭</button>
                                    <button class="composer-send-btn" id="ig-story-fetch-author" style="background:var(--ig-gradient);padding:8px 16px;">✨ 刷一下 TA 的快拍</button>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
                modalRoot.querySelector('#ig-story-close')?.addEventListener('click', closeStoryViewer);
                modalRoot.querySelector('#ig-story-empty-close')?.addEventListener('click', closeStoryViewer);
                modalRoot.querySelector('#ig-story-fetch-author')?.addEventListener('click', () => {
                    closeStoryViewer();
                    sendToTavernChat(`【Instagram 快拍】我点开了 ${targetAuthor} 的头像，想看看 TA 有没有发布新的 Instagram 限时快拍（Story）。请在 <ig_data> 中为 ${targetAuthor} 生成 1~2 条 [Story]。`, `正在查看 ${targetAuthor} 的快拍...`);
                });
                return;
            }

            const safeIdx = Math.max(0, Math.min(uiState.igActiveStoryIdx || 0, authorStories.length - 1));
            uiState.igActiveStoryIdx = safeIdx;
            const curStory = authorStories[safeIdx];

            if (!Array.isArray(localConfig.igViewedStoryIds)) localConfig.igViewedStoryIds = [];
            if (!localConfig.igViewedStoryIds.includes(curStory.id)) {
                localConfig.igViewedStoryIds.push(curStory.id);
                saveLocalConfig();
            }

            // 收集所有拥有快拍的作者顺序，支持跨作者连播
            const authorsWithStories = [];
            allStories.forEach(s => {
                const keyName = (s.isMine || isUserSelfName(s.author))
                    ? ((localConfig.igUserProfile && localConfig.igUserProfile.name) || 'Me')
                    : s.author;
                if (!authorsWithStories.includes(keyName)) authorsWithStories.push(keyName);
            });
            const normalizedCurAuthor = isViewingMine
                ? ((localConfig.igUserProfile && localConfig.igUserProfile.name) || 'Me')
                : targetAuthor;
            const curAuthorPos = authorsWithStories.indexOf(normalizedCurAuthor);

            const stepStory = (delta) => {
                clearIgStoryTimer();
                const nextIdx = safeIdx + delta;
                if (nextIdx >= 0 && nextIdx < authorStories.length) {
                    uiState.igActiveStoryIdx = nextIdx;
                    renderActiveModals();
                    return;
                }
                if (delta > 0 && curAuthorPos >= 0 && curAuthorPos + 1 < authorsWithStories.length) {
                    const nextAuthor = authorsWithStories[curAuthorPos + 1];
                    uiState.igActiveStoryAuthor = nextAuthor;
                    uiState.igActiveStoryIdx = 0;
                    renderActiveModals();
                    return;
                }
                if (delta < 0 && curAuthorPos > 0) {
                    const prevAuthor = authorsWithStories[curAuthorPos - 1];
                    const prevList = isUserSelfName(prevAuthor)
                        ? allStories.filter(s => s.isMine || isUserSelfName(s.author))
                        : allStories.filter(s => s.author === prevAuthor);
                    uiState.igActiveStoryAuthor = prevAuthor;
                    uiState.igActiveStoryIdx = Math.max(0, prevList.length - 1);
                    renderActiveModals();
                    return;
                }
                closeStoryViewer();
            };

            const progressBarsHtml = authorStories.map((_, idx) => {
                const cls = idx < safeIdx ? 'done' : (idx === safeIdx ? 'active' : '');
                return `<div class="ig-story-progress-seg ${cls}"><div class="ig-story-progress-fill"></div></div>`;
            }).join('');

            const cleanStoryDesc = String(curStory.imgDesc || '').replace(/^\s*(?:【(?:画面|配图|图片|照片)】|\[(?:画面|配图|图片|照片)\]|(?:画面|配图|照片)\s*[：:])\s*/i, '').trim();
            const cleanStoryCap = String(curStory.caption || '').replace(/^\s*(?:【(?:配字|配文|文案|贴纸)】|\[(?:配字|配文|文案|贴纸)\]|(?:配字|配文|文案)\s*[：:])\s*/i, '').trim();

            modalRoot.innerHTML = `
                <div class="ig-story-backdrop" id="ig-story-backdrop">
                    <div class="ig-story-progress-row">${progressBarsHtml}</div>
                    <div class="ig-story-viewer-header">
                        <div class="ig-story-viewer-author">
                            ${renderAvatarHtml(curStory.author)}
                            <div>
                                <div class="ig-story-viewer-name">
                                    <span>${curStory.author}</span>
                                    ${isViewingMine ? `<span class="me-role-pill">我的快拍</span>` : ''}
                                </div>
                                <div class="ig-story-viewer-time">${curStory.time} · ${safeIdx + 1}/${authorStories.length}</div>
                            </div>
                        </div>
                        <div class="ig-story-header-btns">
                            ${isViewingMine
                                ? `<button class="ig-story-icon-btn" id="ig-story-add-more" title="再发一条快拍"><i class="fas fa-plus"></i></button>`
                                : `<button class="ig-story-icon-btn" id="ig-story-refresh-one" title="刷新 TA 的快拍"><i class="fas fa-wand-magic-sparkles"></i></button>`
                            }
                            <button class="ig-story-icon-btn" id="ig-story-close" title="关闭"><i class="fas fa-xmark"></i></button>
                        </div>
                    </div>

                    <div class="ig-story-viewer-stage">
                        <div class="ig-story-nav-left" id="ig-story-prev" title="上一条"></div>
                        <div class="ig-story-nav-right" id="ig-story-next" title="下一条"></div>

                        ${renderGenImageSlot({
                            appType: 'igStory',
                            slotId: curStory.id,
                            author: curStory.author,
                            sceneText: cleanStoryDesc,
                            isLatest: Boolean(curStory.isLatest)
                        })}
                        ${cleanStoryCap ? `<div class="ig-story-caption-pill">${cleanStoryCap}</div>` : ''}
                    </div>

                    <div class="ig-story-viewer-footer">
                        ${!isViewingMine ? `
                            <div class="ig-story-quick-reacts">
                                ${['❤️', '🔥', '😂', '😮', '😍'].map(em => `<button class="ig-story-react-btn" data-story-react="${em}" title="发送 ${em} 回应">${em}</button>`).join('')}
                            </div>
                            <div class="ig-story-reply-bar">
                                <input class="ig-story-reply-input" id="ig-story-reply-input" placeholder="回复 ${curStory.author} 的快拍...">
                                <button class="composer-send-btn send-plane" id="ig-story-reply-send" style="background:var(--ig-gradient);" title="发送回复"><i class="fas fa-paper-plane"></i></button>
                            </div>
                        ` : `
                            <div style="text-align:center;font-size:11.5px;color:rgba(255,255,255,0.72);padding:4px 0;">
                                点击画面左右两侧可切换快拍 · 点击右上角「+」可继续发布
                            </div>
                        `}
                    </div>
                </div>
            `;

            const backdropEl = modalRoot.querySelector('#ig-story-backdrop');
            const replyInp = modalRoot.querySelector('#ig-story-reply-input');

            igStoryTimer = setTimeout(() => {
                if (uiState.igActiveStoryAuthor === targetAuthor) {
                    stepStory(1);
                }
            }, 10000);

            replyInp?.addEventListener('focus', () => {
                clearIgStoryTimer();
                backdropEl?.classList.add('paused');
            });

            modalRoot.querySelector('#ig-story-close')?.addEventListener('click', closeStoryViewer);
            modalRoot.querySelector('#ig-story-prev')?.addEventListener('click', () => stepStory(-1));
            modalRoot.querySelector('#ig-story-next')?.addEventListener('click', () => stepStory(1));

            modalRoot.querySelector('#ig-story-add-more')?.addEventListener('click', () => {
                clearIgStoryTimer();
                uiState.igActiveStoryAuthor = null;
                uiState.igActiveStoryIdx = 0;
                uiState.igStoryComposeOpen = true;
                renderCurrentApp();
                shadow.getElementById('ig-story-imgdesc')?.focus();
            });

            modalRoot.querySelector('#ig-story-refresh-one')?.addEventListener('click', () => {
                closeStoryViewer();
                sendToTavernChat(`【Instagram 快拍】我点开了 ${curStory.author} 的头像，刷新查看 TA 是否发布了新的 Instagram 限时快拍（Story）。`, `正在刷新 ${curStory.author} 的快拍...`);
            });

            modalRoot.querySelectorAll('[data-story-react]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const em = btn.getAttribute('data-story-react');
                    closeStoryViewer();
                    sendToTavernChat(
                        `【Instagram 快拍】我看了 ${curStory.author} 发布的 Instagram Story（画面：「${cleanStoryDesc}」${cleanStoryCap ? `，配文：「${cleanStoryCap}」` : ''}），并给 TA 点了一个 ${em} 快捷表情回应。`,
                        `已向 ${curStory.author} 的快拍发送 ${em}`
                    );
                });
            });

            const sendStoryReply = () => {
                const val = replyInp?.value.trim();
                if (!val) return;
                closeStoryViewer();
                sendToTavernChat(
                    `【Instagram 快拍】我看了 ${curStory.author} 发布的 Instagram Story（画面：「${cleanStoryDesc}」${cleanStoryCap ? `，配文：「${cleanStoryCap}」` : ''}），并回复了 TA：「${val}」。`,
                    `已回复 ${curStory.author} 的快拍`
                );
            };
            modalRoot.querySelector('#ig-story-reply-send')?.addEventListener('click', sendStoryReply);
            replyInp?.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') sendStoryReply();
            });
            bindGenImageActions(modalRoot, {
                onStartGenerate: () => {
                    clearIgStoryTimer();
                    backdropEl?.classList.add('paused');
                }
            });
            return;
        }

        modalRoot.innerHTML = '';
    };

    // 14. 手机开关与拖拽交互引擎 (requestAnimationFrame 帧同步 + 自适配视口与边界保护)
    const getViewportSize = () => {
        const vv = hostWin.visualViewport;
        const vw = (vv && vv.width) ? Math.min(hostWin.innerWidth || vv.width, vv.width) : (hostWin.innerWidth || 390);
        const vh = (vv && vv.height) ? Math.min(hostWin.innerHeight || vv.height, vv.height) : (hostWin.innerHeight || 740);
        return { vw, vh };
    };

    const adaptPhoneLayout = (recenter = false) => {
        const { vw, vh } = getViewportSize();
        const safeMarginY = vh < 680 ? 6 : 12;
        const safeMarginX = vw < 420 ? 6 : 12;
        const maxAvailH = Math.max(300, Math.floor(vh - safeMarginY * 2));
        const maxAvailW = Math.max(280, Math.floor(vw - safeMarginX * 2));

        // 按可用屏幕高度自动压缩整机长度（优先压缩主页 App 与底部之间的空白）
        const targetH = Math.min(720, maxAvailH);
        const targetW = Math.min(386, maxAvailW);

        shellEl.style.height = targetH + 'px';
        shellEl.style.maxHeight = maxAvailH + 'px';
        shellEl.style.width = targetW + 'px';

        shellEl.classList.toggle('compact-height', targetH < 640);
        shellEl.classList.toggle('ultra-compact', targetH < 530);

        const actualW = shellEl.offsetWidth || targetW;
        const actualH = shellEl.offsetHeight || targetH;
        const maxLeft = Math.max(safeMarginX, vw - actualW - safeMarginX);
        const maxTop = Math.max(safeMarginY, vh - actualH - safeMarginY);

        if (recenter) {
            shellEl.style.left = Math.max(safeMarginX, Math.floor((vw - actualW) / 2)) + 'px';
            shellEl.style.top = Math.max(safeMarginY, Math.floor((vh - actualH) / 2)) + 'px';
        } else {
            const curL = parseFloat(shellEl.style.left);
            const curT = parseFloat(shellEl.style.top);
            const nextL = isNaN(curL) ? Math.floor((vw - actualW) / 2) : curL;
            const nextT = isNaN(curT) ? Math.floor((vh - actualH) / 2) : curT;
            shellEl.style.left = Math.max(safeMarginX, Math.min(nextL, maxLeft)) + 'px';
            shellEl.style.top = Math.max(safeMarginY, Math.min(nextT, maxTop)) + 'px';
        }
    };

    const enforceElementBounds = (element, isOrb) => {
        if (!element) return;
        if (!isOrb && element === shellEl) {
            adaptPhoneLayout(false);
            return;
        }
        const { vw, vh } = getViewportSize();
        const w = element.offsetWidth || 52;
        const h = element.offsetHeight || 52;
        const curL = parseFloat(element.style.left) || 12;
        const curT = parseFloat(element.style.top) || 12;
        const maxW = Math.max(10, vw - w - 10);
        const maxH = Math.max(10, vh - h - 10);
        element.style.left = Math.max(10, Math.min(curL, maxW)) + 'px';
        element.style.top = Math.max(10, Math.min(curT, maxH)) + 'px';
    };

    const QUICK_BTN_NAME = '📱手机';
    const applyTriggerMode = () => {
        const isQuickBtn = localConfig.triggerMode === 'button';
        if (isQuickBtn) {
            orbEl.classList.add('force-hidden');
        } else {
            orbEl.classList.remove('force-hidden');
            if (!uiState.isPhoneOpen) {
                orbEl.classList.remove('hidden');
                enforceElementBounds(orbEl, true);
            }
        }
        if (typeof replaceScriptButtons === 'function') {
            replaceScriptButtons(isQuickBtn ? [{ name: QUICK_BTN_NAME, visible: true }] : []);
        }
    };

    const openPhone = (targetApp = null) => {
        syncDatabaseFromChatHistory();
        if (targetApp) uiState.currentApp = targetApp;
        uiState.isPhoneOpen = true;
        orbEl.classList.add('hidden');
        shellEl.classList.add('open');
        const needCenter = !shellEl.dataset.positioned;
        adaptPhoneLayout(needCenter);
        shellEl.dataset.positioned = '1';
        renderCurrentApp();
    };

    const closePhone = () => {
        clearIgStoryTimer();
        stopActiveVoicePlayback(false);
        shadow.querySelectorAll('.home-drag-ghost').forEach(el => el.remove());
        uiState.igActiveStoryAuthor = null;
        uiState.igActiveStoryIdx = 0;
        uiState.isPhoneOpen = false;
        shellEl.classList.remove('open');
        if (localConfig.triggerMode !== 'button') {
            orbEl.classList.remove('hidden');
            enforceElementBounds(orbEl, true);
        }
        updateFloatingOrbBadge();
    };

    shadow.getElementById('close-phone-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        closePhone();
    });

    shadow.getElementById('home-bar-btn')?.addEventListener('click', () => {
        stopActiveVoicePlayback(false);
        uiState.currentApp = 'home';
        renderCurrentApp();
    });

    shadow.getElementById('dynamic-island')?.addEventListener('click', () => {
        stopActiveVoicePlayback(false);
        uiState.currentApp = 'home';
        renderCurrentApp();
    });

    const bindDraggableElement = (element, handleEl, isOrb) => {
        let startX = 0, startY = 0, initLeft = 0, initTop = 0;
        let moved = false;
        let rafId = null;
        let lastTouchTime = 0;

        const onPointerDown = (e) => {
            if (!isOrb && (e.target.closest('#close-phone-btn') || e.target.closest('#dynamic-island'))) return;
            if (e.type === 'mousedown' && Date.now() - lastTouchTime < 450) return;
            const pt = e.touches ? e.touches[0] : e;
            startX = pt.clientX;
            startY = pt.clientY;
            const rect = element.getBoundingClientRect();
            initLeft = rect.left;
            initTop = rect.top;
            moved = false;

            element.classList.add('dragging');
            hostDoc.addEventListener('mousemove', onPointerMove, { passive: false });
            hostDoc.addEventListener('touchmove', onPointerMove, { passive: false });
            hostDoc.addEventListener('mouseup', onPointerUp);
            hostDoc.addEventListener('touchend', onPointerUp);
        };

        const onPointerMove = (e) => {
            const pt = e.touches ? e.touches[0] : e;
            const dx = pt.clientX - startX;
            const dy = pt.clientY - startY;
            if (Math.hypot(dx, dy) > 4) moved = true;
            if (!moved) return;
            if (e.cancelable) e.preventDefault();

            if (rafId) cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(() => {
                const { vw, vh } = getViewportSize();
                const marginX = isOrb ? 10 : (vw < 420 ? 6 : 10);
                const marginY = isOrb ? 10 : (vh < 680 ? 6 : 10);
                const maxW = Math.max(marginX, vw - element.offsetWidth - marginX);
                const maxH = Math.max(marginY, vh - element.offsetHeight - marginY);
                const nextL = Math.max(marginX, Math.min(initLeft + dx, maxW));
                const nextT = Math.max(marginY, Math.min(initTop + dy, maxH));
                element.style.left = nextL + 'px';
                element.style.top = nextT + 'px';
            });
        };

        const onPointerUp = (e) => {
            if (e && e.type === 'touchend') lastTouchTime = Date.now();
            hostDoc.removeEventListener('mousemove', onPointerMove);
            hostDoc.removeEventListener('touchmove', onPointerMove);
            hostDoc.removeEventListener('mouseup', onPointerUp);
            hostDoc.removeEventListener('touchend', onPointerUp);
            if (rafId) cancelAnimationFrame(rafId);
            element.classList.remove('dragging');

            if (isOrb) {
                if (!moved) {
                    openPhone();
                } else {
                    enforceElementBounds(element, true);
                    localConfig.orbPos = {
                        left: parseFloat(element.style.left) || 12,
                        top: parseFloat(element.style.top) || 12
                    };
                    saveLocalConfig();
                }
            }
        };

        handleEl.addEventListener('mousedown', onPointerDown);
        handleEl.addEventListener('touchstart', onPointerDown, { passive: true });
    };

    const dragBar = shadow.getElementById('status-drag-handle');
    if (dragBar) bindDraggableElement(shellEl, dragBar, false);
    bindDraggableElement(orbEl, orbEl, true);

    const handleHostResize = () => {
        if (uiState.isPhoneOpen) adaptPhoneLayout(false);
        else if (localConfig.triggerMode !== 'button') enforceElementBounds(orbEl, true);
    };
    hostWin.addEventListener('resize', handleHostResize);
    if (hostWin.visualViewport) {
        hostWin.visualViewport.addEventListener('resize', handleHostResize);
    }
    // 14.5 聊天区正则提示卡片点击联动：点击任意非隐藏正则卡片直接打开对应手机 App
    const REGEX_CLICK_STYLE_ID = 'st-ios18-phone-regex-click-style';
    try {
        const oldRegexStyle = hostDoc.getElementById(REGEX_CLICK_STYLE_ID);
        if (oldRegexStyle) oldRegexStyle.remove();
        const regexClickStyle = hostDoc.createElement('style');
        regexClickStyle.id = REGEX_CLICK_STYLE_ID;
        regexClickStyle.textContent = `
            [data-st-phone-open] {
                cursor: pointer;
                transition: opacity 0.16s ease, transform 0.16s ease;
            }
            [data-st-phone-open]:hover {
                opacity: 0.82;
            }
            [data-st-phone-open]:active {
                transform: scale(0.985);
            }
            [data-st-bgm-ctrl] {
                cursor: pointer;
                transition: opacity 0.16s ease, transform 0.14s ease;
            }
            [data-st-bgm-ctrl]:hover {
                opacity: 0.72;
            }
            [data-st-bgm-ctrl]:active {
                transform: scale(0.86);
            }
        `;
        (hostDoc.head || hostDoc.documentElement).appendChild(regexClickStyle);
    } catch (e) {}

    const getFloorRawTextFromCard = (cardEl) => {
        try {
            const mesEl = cardEl && typeof cardEl.closest === 'function' ? cardEl.closest('.mes') : null;
            const rawMesId = mesEl ? mesEl.getAttribute('mesid') : null;
            if (rawMesId !== null && rawMesId !== '') {
                const mesId = Number(rawMesId);
                if (Number.isFinite(mesId)) {
                    if (typeof getChatMessages === 'function') {
                        const msgs = getChatMessages(mesId);
                        if (msgs && msgs[0] && typeof msgs[0].message === 'string') return msgs[0].message;
                    }
                    const ctx = (hostWin.SillyTavern && typeof hostWin.SillyTavern.getContext === 'function')
                        ? hostWin.SillyTavern.getContext()
                        : null;
                    if (ctx && Array.isArray(ctx.chat) && ctx.chat[mesId] && typeof ctx.chat[mesId].mes === 'string') {
                        return ctx.chat[mesId].mes;
                    }
                }
            }
        } catch (e) {}
        return '';
    };

    const detectAppFromFloorText = (txt) => {
        if (!txt) return 'home';
        const strictRules = [
            ['ig', /<ig_data(?:\s[^>]*)?>|【Instagram/i],
            ['snap', /<snap_data(?:\s[^>]*)?>|【Snapchat/i],
            ['tinder', /<tinder_data(?:\s[^>]*)?>|【Tinder/i],
            ['tg', /<tg_data(?:\s[^>]*)?>|【Telegram/i],
            ['phone', /<phone_data(?:\s[^>]*)?>|【电话/i],
            ['campus', /<日程面板>|<日程日期>|<wcmh_newspaper>|<gossip_poster>|<cute_poster>|【Campus/i],
            ['notes', /<NPC档案>|【备忘录/i]
        ];
        const strictMatched = strictRules.filter(([, re]) => re.test(txt)).map(([app]) => app);
        if (strictMatched.length === 1) return strictMatched[0];
        if (strictMatched.length > 1) return 'home';

        const fallbackRules = [
            ['ig', /Instagram|匿名墙/i],
            ['snap', /Snapchat/i],
            ['tinder', /Tinder/i],
            ['tg', /Telegram|群聊/i],
            ['phone', /语音通话|来电|语音信箱/i],
            ['campus', /Campus/i],
            ['notes', /备忘录|人物档案/i]
        ];
        const fallbackMatched = fallbackRules.filter(([, re]) => re.test(txt)).map(([app]) => app);
        return fallbackMatched.length === 1 ? fallbackMatched[0] : 'home';
    };

    const VALID_REGEX_APPS = new Set(['home', 'ig', 'snap', 'tinder', 'tg', 'phone', 'spotify', 'maps', 'campus', 'notes', 'campus-card', 'settings']);
    const handleRegexCardClick = (e) => {
        const target = (e.target && e.target.nodeType === 3) ? e.target.parentElement : e.target;
        if (!target || typeof target.closest !== 'function') return;
        const bgmCtrlEl = target.closest('[data-st-bgm-ctrl]');
        if (bgmCtrlEl) {
            if (target.closest('textarea, input, button, a, .mes_edit_buttons, .edit_textarea')) return;
            const action = String(bgmCtrlEl.getAttribute('data-st-bgm-ctrl') || '').trim().toLowerCase();
            if (action === 'prev' || action === 'toggle' || action === 'next' || action === 'like') {
                e.preventDefault();
                e.stopPropagation();
                triggerSpotifyBgmControl(action, bgmCtrlEl.closest('[data-st-bgm-card]'));
                return;
            }
        }
        const cardEl = target.closest('[data-st-phone-open]');
        if (!cardEl) return;
        if (target.closest('textarea, input, button, a, .mes_edit_buttons, .edit_textarea')) return;
        try {
            const sel = hostWin.getSelection && hostWin.getSelection();
            if (sel && String(sel).trim()) return;
        } catch (err) {}

        const rawApp = String(cardEl.getAttribute('data-st-phone-open') || '').trim().toLowerCase();
        const rawTab = String(cardEl.getAttribute('data-st-phone-tab') || '').trim().toLowerCase();
        const rawRole = String(cardEl.getAttribute('data-st-phone-role') || '').trim().toLowerCase();
        if (!rawApp) return;

        const floorText = (rawApp === 'user_action' || rawApp === 'ig') ? getFloorRawTextFromCard(cardEl) : '';
        let targetApp = rawApp === 'user_action' ? detectAppFromFloorText(floorText) : rawApp;
        if (!VALID_REGEX_APPS.has(targetApp)) targetApp = 'home';

        if (targetApp === 'campus') {
            if (rawTab === 'schedule' || rawTab === 'news' || rawTab === 'ranking') {
                uiState.campusTab = rawTab;
                uiState.campusSelectedKey = '';
            }
            if (rawRole === 'student' || rawRole === 'faculty' || rawRole === 'auto') {
                uiState.campusRoleFilter = rawRole;
            }
        } else if (targetApp === 'notes') {
            if (rawTab === 'npc' || rawTab === 'free') {
                uiState.notesTab = rawTab;
                uiState.notesSelectedNpc = '';
            }
        } else if (targetApp === 'ig') {
            uiState.igActiveStoryAuthor = null;
            uiState.igActiveStoryIdx = 0;
            if (floorText) {
                const hasAnon = /\[(?:My)?Anon\||匿名墙/i.test(floorText);
                const hasFeed = /\[(?:My)?(?:Post|Story)\|/i.test(floorText);
                if (hasAnon && !hasFeed) uiState.igMode = 'anon';
                else if (hasFeed) uiState.igMode = 'feed';
            }
        } else if (targetApp === 'spotify') {
            if (rawTab === 'player' || rawTab === 'search' || rawTab === 'library') {
                uiState.spotifyTab = rawTab;
                if (rawTab === 'library') {
                    uiState.spotifyLibraryFilter = 'all';
                }
            }
        }

        e.preventDefault();
        e.stopPropagation();
        openPhone(targetApp);
    };
    hostDoc.addEventListener('click', handleRegexCardClick);

    // 14.6 Spotify · BGM 正则播放条实时同步（单楼层独立控制 / 切歌跟随 / 红心收藏）
    const formatBgmClock = (sec) => {
        if (!Number.isFinite(sec) || sec < 0) return '00:00';
        const total = Math.floor(sec);
        const m = Math.floor(total / 60);
        const s = total % 60;
        return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };

    const normalizeBgmMatchText = (str) => String(str || '')
        .replace(/^当前\s*bgm\s*[:：]\s*/i, '')
        .replace(/[\s\-–—_·•()（）\[\]【】'"《》]+/g, '')
        .toLowerCase();

    const getBgmCardOrigTitle = (cardEl) => {
        if (!cardEl) return '';
        if (!cardEl.dataset.stBgmOrigTitle) {
            const titleEl = cardEl.querySelector('[data-st-bgm-title]');
            cardEl.dataset.stBgmOrigTitle = titleEl ? String(titleEl.textContent || '').trim() : '';
        }
        return cardEl.dataset.stBgmOrigTitle || '';
    };

    const isBgmTextMatched = (cardText, targetTitle, targetFull) => {
        const cardNorm = normalizeBgmMatchText(cardText);
        if (!cardNorm) return false;
        const normT = normalizeBgmMatchText(targetTitle);
        const normF = normalizeBgmMatchText(targetFull);
        if (normT && (cardNorm.includes(normT) || normT.includes(cardNorm))) return true;
        if (normF && (cardNorm.includes(normF) || normF.includes(cardNorm))) return true;
        return false;
    };

    const getSpotifyLivePlaybackInfo = () => {
        const spState = hostWin.ST_PHONE_SPOTIFY_STATE || null;
        const spInst = externalAppRegistry.spotify && externalAppRegistry.spotify.instance;
        const audio = (spState && spState.audio) || (spInst && spInst.audio) || null;
        const curSec = (audio && Number.isFinite(audio.currentTime)) ? audio.currentTime : 0;
        const durSec = (audio && Number.isFinite(audio.duration) && audio.duration > 0) ? audio.duration : 0;

        let trackObj = null;
        if (spInst && typeof spInst.getCurrentTrack === 'function') {
            try { trackObj = spInst.getCurrentTrack(); } catch (e) {}
        }
        if (!trackObj && spState) {
            trackObj = spState.currentTrack || spState.track || null;
            if (!trackObj && Array.isArray(spState.playlist) && typeof spState.currentIndex === 'number') {
                trackObj = spState.playlist[spState.currentIndex] || null;
            }
            if (!trackObj && Array.isArray(spState.tracks) && typeof spState.currentIndex === 'number') {
                trackObj = spState.tracks[spState.currentIndex] || null;
            }
            if (!trackObj && Array.isArray(spState.queue) && typeof spState.currentIndex === 'number') {
                trackObj = spState.queue[spState.currentIndex] || null;
            }
        }
        const trackTitle = trackObj ? String(trackObj.title || trackObj.name || trackObj.song || '').trim() : '';
        const trackArtist = trackObj ? String(trackObj.artist || trackObj.singer || trackObj.author || '').trim() : '';
        const trackDisplay = trackObj && typeof trackObj === 'string'
            ? trackObj.trim()
            : (trackTitle && trackArtist ? `${trackTitle} - ${trackArtist}` : (trackTitle || trackArtist));
        const trackRaw = trackObj && typeof trackObj === 'string'
            ? trackObj.trim()
            : [trackTitle, trackArtist].filter(Boolean).join(' ');

        return { audio, curSec, durSec, trackObj, trackTitle, trackArtist, trackDisplay, trackRaw };
    };

    let detectedSpotifyKeyStrategy = null;
    const detectSpotifyKeyStrategy = (code) => {
        if (!code || typeof code !== 'string') return;
        const snippetRe = /(?:getTrackKey|trackKey|makeTrackKey|getSongKey|songKey)[\s\S]{0,260}|spotifyLikedKeys[\s\S]{0,220}/gi;
        const snippets = [];
        let m;
        while ((m = snippetRe.exec(code)) !== null) {
            snippets.push(m[0]);
        }
        const joined = snippets.join('\n');
        if (!joined) return;
        const lower = /toLowerCase\s*\(\s*\)/i.test(joined);
        if (/\$\{[^}]*(?:title|name)[^}]*\}::\$\{[^}]*(?:artist|singer)/i.test(joined) || /['"]::['"]/.test(joined)) {
            detectedSpotifyKeyStrategy = { mode: 'pair', sep: '::', lower };
        } else if (/\$\{[^}]*(?:title|name)[^}]*\}__\$\{[^}]*(?:artist|singer)/i.test(joined) || /['"]__['"]/.test(joined)) {
            detectedSpotifyKeyStrategy = { mode: 'pair', sep: '__', lower };
        } else if (/\$\{[^}]*(?:title|name)[^}]*\}\|\$\{[^}]*(?:artist|singer)/i.test(joined) || /['"]\|['"]/.test(joined)) {
            detectedSpotifyKeyStrategy = { mode: 'pair', sep: '|', lower };
        } else if (/\$\{[^}]*(?:title|name)[^}]*\}\s+-\s+\$\{[^}]*(?:artist|singer)/i.test(joined)) {
            detectedSpotifyKeyStrategy = { mode: 'pair', sep: ' - ', lower };
        } else if (/\b(?:track|t|song|item)\.id\b/.test(joined) && !/(?:title|name)[\s\S]{0,40}(?:artist|singer)/.test(joined)) {
            detectedSpotifyKeyStrategy = { mode: 'id', lower };
        } else if (/\b(?:track|t|song|item)\.(?:url|src)\b/.test(joined)) {
            detectedSpotifyKeyStrategy = { mode: 'url', lower };
        }
    };

    const splitBgmSongText = (songText) => {
        const cleaned = String(songText || '').replace(/^当前\s*bgm\s*[:：]\s*/i, '').trim();
        if (!cleaned) return { title: '', artist: '' };
        const parts = cleaned.split(/\s*(?:—|–|-|·|•|\/|\||by)\s*/i).map(s => s.trim()).filter(Boolean);
        if (parts.length >= 2) {
            return { title: parts[0], artist: parts.slice(1).join(' - ') };
        }
        return { title: cleaned, artist: '' };
    };

    const collectAllSpotifyTracks = (spInst, spState) => {
        const tracks = [];
        const seen = new Set();
        const pushTrack = (item) => {
            if (!item || typeof item !== 'object' || seen.has(item)) return;
            const hasTitle = Boolean(item.title || item.name || item.song);
            if (!hasTitle) return;
            seen.add(item);
            tracks.push(item);
        };
        const scanObj = (obj) => {
            if (!obj || typeof obj !== 'object') return;
            pushTrack(obj.currentTrack);
            pushTrack(obj.track);
            const preferredKeys = ['playlist', 'tracks', 'library', 'allTracks', 'queue', 'songs', 'bgmTracks', 'history', 'searchResults', 'defaultTracks'];
            preferredKeys.forEach((k) => {
                if (Array.isArray(obj[k])) obj[k].forEach(pushTrack);
            });
            try {
                Object.keys(obj).forEach((k) => {
                    if (preferredKeys.includes(k)) return;
                    const val = obj[k];
                    if (Array.isArray(val) && val.length > 0 && val.length <= 500 && val[0] && typeof val[0] === 'object' && (val[0].title || val[0].name || val[0].song)) {
                        val.forEach(pushTrack);
                    }
                });
            } catch (e) {}
        };
        if (spInst) {
            ['getCurrentTrack', 'getPlaylist', 'getTracks', 'getAllTracks', 'getLibrary'].forEach((fn) => {
                if (typeof spInst[fn] === 'function') {
                    try {
                        const res = spInst[fn]();
                        if (Array.isArray(res)) res.forEach(pushTrack);
                        else pushTrack(res);
                    } catch (e) {}
                }
            });
            scanObj(spInst);
        }
        scanObj(spState);
        return tracks;
    };

    const findSpotifyTrackByText = (songText, spInst, spState) => {
        if (!songText) return null;
        const all = collectAllSpotifyTracks(spInst, spState);
        for (const item of all) {
            const t = String(item.title || item.name || item.song || '').trim();
            const a = String(item.artist || item.singer || item.author || '').trim();
            if (isBgmTextMatched(songText, t, [t, a].filter(Boolean).join(' '))) {
                return item;
            }
        }
        return null;
    };

    const resolveSpotifyCanonicalKey = (songText, trackObj, spInst, spState) => {
        if (trackObj && typeof trackObj === 'object') {
            for (const fn of ['getTrackKey', 'makeTrackKey', 'getSongKey']) {
                if (spInst && typeof spInst[fn] === 'function') {
                    try {
                        const k = spInst[fn](trackObj);
                        if (k !== undefined && k !== null && String(k).trim()) return String(k).trim();
                    } catch (e) {}
                }
                if (spState && typeof spState[fn] === 'function') {
                    try {
                        const k = spState[fn](trackObj);
                        if (k !== undefined && k !== null && String(k).trim()) return String(k).trim();
                    } catch (e) {}
                }
            }
            if (trackObj.key && String(trackObj.key).trim()) return String(trackObj.key).trim();
            if (trackObj.trackKey && String(trackObj.trackKey).trim()) return String(trackObj.trackKey).trim();
        }

        const parsed = splitBgmSongText(songText);
        const t = (trackObj && String(trackObj.title || trackObj.name || trackObj.song || '').trim()) || parsed.title;
        const a = (trackObj && String(trackObj.artist || trackObj.singer || trackObj.author || '').trim()) || parsed.artist;

        if (detectedSpotifyKeyStrategy) {
            const st = detectedSpotifyKeyStrategy;
            if (st.mode === 'id' && trackObj && trackObj.id !== undefined && trackObj.id !== null && String(trackObj.id).trim()) {
                const raw = String(trackObj.id).trim();
                return st.lower ? raw.toLowerCase() : raw;
            }
            if (st.mode === 'url' && trackObj && (trackObj.url || trackObj.src)) {
                const raw = String(trackObj.url || trackObj.src).trim();
                return st.lower ? raw.toLowerCase() : raw;
            }
            if (st.mode === 'pair' && t) {
                const raw = `${t}${st.sep}${a || ''}`;
                return st.lower ? raw.toLowerCase() : raw;
            }
        }

        // 若本地已有通过手机 Spotify 收藏的条目，自动复用其分隔符与大小写格式
        const existingList = Array.isArray(localConfig.spotifyLikedKeys) ? localConfig.spotifyLikedKeys : [];
        const sample = existingList.find(k => k && !/^bgm::/i.test(String(k)));
        if (sample) {
            const s = String(sample);
            const isSampleLower = s === s.toLowerCase() && /[a-z]/.test(s);
            if (s.includes('::') && t) return isSampleLower ? `${t}::${a}`.toLowerCase() : `${t}::${a}`;
            if (s.includes('__') && t) return isSampleLower ? `${t}__${a}`.toLowerCase() : `${t}__${a}`;
            if (s.includes('|') && t) return isSampleLower ? `${t}|${a}`.toLowerCase() : `${t}|${a}`;
            if (s.includes(' - ') && t) return isSampleLower ? `${t} - ${a}`.toLowerCase() : `${t} - ${a}`;
            if (/^\d+$/.test(s) && trackObj && trackObj.id !== undefined && trackObj.id !== null) return String(trackObj.id).trim();
        }

        if (trackObj && trackObj.id !== undefined && trackObj.id !== null && String(trackObj.id).trim()) {
            return String(trackObj.id).trim();
        }
        if (t && a) return `${t.toLowerCase()}::${a.toLowerCase()}`;
        return `bgm::${normalizeBgmMatchText(songText) || songText}`;
    };

    const getLikeKeysForSong = (songText, trackObj = null, spInst = null, spState = null) => {
        const keys = new Set();
        const add = (v) => {
            if (v !== undefined && v !== null && String(v).trim()) keys.add(String(v).trim());
        };
        const canonical = resolveSpotifyCanonicalKey(songText, trackObj, spInst, spState);
        add(canonical);
        const norm = normalizeBgmMatchText(songText);
        if (norm) add(`bgm::${norm}`);
        const parsed = splitBgmSongText(songText);
        const t = (trackObj && String(trackObj.title || trackObj.name || trackObj.song || '').trim()) || parsed.title;
        const a = (trackObj && String(trackObj.artist || trackObj.singer || trackObj.author || '').trim()) || parsed.artist;
        if (trackObj && typeof trackObj === 'object') {
            add(trackObj.key);
            add(trackObj.id);
            add(trackObj.trackKey);
            add(trackObj.url);
            add(trackObj.src);
        }
        if (t) {
            ['::', '__', '|', ' - '].forEach((sep) => {
                add(`${t}${sep}${a}`);
                add(`${t}${sep}${a}`.toLowerCase());
            });
            add(t);
            add(t.toLowerCase());
        }
        return Array.from(keys);
    };

    const isBgmSongLiked = (songText, trackObj = null, spInst = null, spState = null) => {
        const resolvedTrack = trackObj || findSpotifyTrackByText(songText, spInst, spState);
        if (spInst && typeof spInst.isTrackLiked === 'function') {
            try {
                if (spInst.isTrackLiked(resolvedTrack || songText)) return true;
            } catch (e) {}
        }
        if (spState && Array.isArray(spState.likedSongs) && spState.likedSongs.length > 0) {
            const matchedInLiked = spState.likedSongs.some((item) => {
                if (!item) return false;
                if (resolvedTrack && resolvedTrack.id && item.id && resolvedTrack.source && item.source) {
                    if (String(resolvedTrack.id) === String(item.id) && String(resolvedTrack.source) === String(item.source)) return true;
                }
                const t = String(item.title || item.name || item.song || '').trim();
                const a = String(item.artist || item.singer || item.author || '').trim();
                const kw = String(item.keyword || '').trim();
                return isBgmTextMatched(songText, t || kw, [t, a].filter(Boolean).join(' ') || kw);
            });
            if (matchedInLiked) return true;
        }
        const list = Array.isArray(localConfig.spotifyLikedKeys) ? localConfig.spotifyLikedKeys : [];
        if (list.length === 0) return false;
        const norm = normalizeBgmMatchText(songText);
        const candidates = getLikeKeysForSong(songText, resolvedTrack, spInst, spState);
        const candLower = new Set(candidates.map(c => c.toLowerCase()));
        for (const item of list) {
            const s = String(item || '').trim();
            if (!s) continue;
            if (candidates.includes(s) || candLower.has(s.toLowerCase())) return true;
            if (norm) {
                const itemNorm = normalizeBgmMatchText(s.replace(/^bgm::/i, ''));
                if (itemNorm && (itemNorm === norm || (itemNorm.length >= 3 && norm.length >= 3 && (itemNorm.includes(norm) || norm.includes(itemNorm))))) {
                    return true;
                }
            }
        }
        return false;
    };

    const resolveActiveBgmCard = (cards, info) => {
        if (!cards || cards.length === 0) return null;
        const { trackTitle, trackRaw } = info;
        const hasLiveTrackName = Boolean(normalizeBgmMatchText(trackTitle) || normalizeBgmMatchText(trackRaw));

        if (switchedBgmCard && hostDoc.contains(switchedBgmCard)) {
            return switchedBgmCard;
        }
        switchedBgmCard = null;

        const targetTitle = hasLiveTrackName ? trackTitle : lastKnownBgmTitle;
        const targetFull = hasLiveTrackName ? trackRaw : lastKnownBgmTitle;

        if (lastControlledBgmCard && hostDoc.contains(lastControlledBgmCard)) {
            const ctrlOrig = getBgmCardOrigTitle(lastControlledBgmCard);
            if (!targetTitle && !targetFull) return lastControlledBgmCard;
            if (isBgmTextMatched(ctrlOrig, targetTitle, targetFull)) return lastControlledBgmCard;
        }

        if (targetTitle || targetFull) {
            for (let i = cards.length - 1; i >= 0; i--) {
                const origTitle = getBgmCardOrigTitle(cards[i]);
                if (isBgmTextMatched(origTitle, targetTitle, targetFull)) {
                    return cards[i];
                }
            }
            return null;
        }

        return cards[cards.length - 1];
    };

    const syncBgmRegexCards = () => {
        const cards = hostDoc.querySelectorAll('[data-st-bgm-card]');
        if (!cards || cards.length === 0) return;

        const spInst = externalAppRegistry.spotify && externalAppRegistry.spotify.instance;
        const spState = hostWin.ST_PHONE_SPOTIFY_STATE || null;
        const info = getSpotifyLivePlaybackInfo();
        const { audio, curSec, durSec, trackObj, trackDisplay } = info;
        const activeCard = resolveActiveBgmCard(cards, info);
        const playing = Boolean((audio && !audio.paused && !audio.ended) || isSpotifyPlayingNow());
        const curStr = formatBgmClock(curSec);
        const durStr = durSec > 0 ? formatBgmClock(durSec) : '00:00';
        const pct = durSec > 0 ? Math.max(0, Math.min(100, (curSec / durSec) * 100)) : 0;

        cards.forEach((card) => {
            const origTitle = getBgmCardOrigTitle(card);
            const titleEl = card.querySelector('[data-st-bgm-title]');
            const curEl = card.querySelector('[data-st-bgm-cur]');
            const durEl = card.querySelector('[data-st-bgm-dur]');
            const thumbEl = card.querySelector('[data-st-bgm-thumb]');
            const pauseIcon = card.querySelector('[data-st-bgm-icon="pause"]');
            const playIcon = card.querySelector('[data-st-bgm-icon="play"]');
            const likeOutline = card.querySelector('[data-st-bgm-like="outline"]');
            const likeSolid = card.querySelector('[data-st-bgm-like="solid"]');

            const isSwitchedActive = Boolean(switchedBgmCard && card === switchedBgmCard);
            const displaySong = (isSwitchedActive && trackDisplay) ? trackDisplay : origTitle;
            if (titleEl && displaySong && titleEl.textContent !== displaySong) {
                titleEl.textContent = displaySong;
            }

            const matchedTrack = (card === activeCard && trackObj)
                ? trackObj
                : findSpotifyTrackByText(displaySong, spInst, spState);
            const liked = isBgmSongLiked(displaySong, matchedTrack, spInst, spState);
            if (likeOutline) likeOutline.style.display = liked ? 'none' : 'block';
            if (likeSolid) likeSolid.style.display = liked ? 'block' : 'none';

            if (card === activeCard) {
                if (curEl && curEl.textContent !== curStr) curEl.textContent = curStr;
                if (durEl && durEl.textContent !== durStr) durEl.textContent = durStr;
                if (thumbEl) thumbEl.style.left = `${pct.toFixed(2)}%`;
                if (pauseIcon) pauseIcon.style.display = playing ? 'block' : 'none';
                if (playIcon) playIcon.style.display = playing ? 'none' : 'block';
            } else {
                if (curEl && curEl.textContent !== '00:00') curEl.textContent = '00:00';
                if (durEl && durEl.textContent !== '00:00') durEl.textContent = '00:00';
                if (thumbEl && thumbEl.style.left !== '0%') thumbEl.style.left = '0%';
                if (pauseIcon) pauseIcon.style.display = 'none';
                if (playIcon) playIcon.style.display = 'block';
            }
        });
    };

    const callFirstAvailableMethod = (obj, names, args = []) => {
        if (!obj) return false;
        for (const fnName of names) {
            if (typeof obj[fnName] === 'function') {
                try {
                    obj[fnName](...args);
                    return true;
                } catch (err) {
                    console.warn(`[iOS Phone] Spotify 控制调用 ${fnName} 失败:`, err);
                }
            }
        }
        return false;
    };

    const playSpecificBgmTitle = (rawTitle, spInst, spState) => {
        if (!rawTitle) return false;
        if (spInst && typeof spInst.playByKeyword === 'function') {
            try {
                if (spInst.playByKeyword(rawTitle)) return true;
            } catch (e) {}
        }
        const spMethods = (spInst && spInst.methods) || (spState && spState._methods) || null;
        if (spState) {
            const list = Array.isArray(spState.playlist) ? spState.playlist
                : (Array.isArray(spState.tracks) ? spState.tracks
                    : (Array.isArray(spState.queue) ? spState.queue : null));
            if (list && list.length > 0) {
                const idx = list.findIndex((item) => {
                    if (!item) return false;
                    const t = typeof item === 'string' ? item : String(item.title || item.name || item.song || '').trim();
                    const a = typeof item === 'string' ? '' : String(item.artist || item.singer || item.author || '').trim();
                    return isBgmTextMatched(rawTitle, t, [t, a].filter(Boolean).join(' '));
                });
                if (idx >= 0) {
                    const ok = callFirstAvailableMethod(spInst, ['playAt', 'playIndex', 'playByIndex', 'selectTrack'], [idx])
                        || callFirstAvailableMethod(spMethods, ['play', 'playAt', 'playIndex'], [idx])
                        || callFirstAvailableMethod(spState, ['playAt', 'playIndex', 'playByIndex', 'selectTrack'], [idx]);
                    if (ok) return true;
                }
            }
        }
        if (spMethods && typeof spMethods.addSong === 'function') {
            try {
                const parsed = splitBgmSongText(rawTitle);
                spMethods.addSong({
                    name: parsed.title || rawTitle,
                    artist: parsed.artist || 'AI推荐',
                    keyword: rawTitle,
                    id: '',
                    pic_id: '',
                    lyric_id: '',
                    source: '',
                    url: null,
                    pic: '',
                    lyric: '',
                    tlyric: ''
                }, true);
                notifyIsland(`🎵 Spotify 正在播放：${rawTitle}`);
                return true;
            } catch (e) {}
        }
        if (spInst && typeof spInst.handleBgmFromText === 'function') {
            try {
                spInst.handleBgmFromText(`<bgm>${rawTitle}</bgm>`);
                return true;
            } catch (e) {}
        }
        return false;
    };

    const triggerSpotifyBgmControl = async (action, cardEl = null) => {
        const spEntry = externalAppRegistry.spotify;
        const spInst = (spEntry && spEntry.instance)
            || await ensureExternalAppLoaded('spotify', { force: Boolean(spEntry && spEntry.status === 'error'), silent: true });
        const spState = hostWin.ST_PHONE_SPOTIFY_STATE || null;
        const spMethods = (spInst && spInst.methods) || (spState && spState._methods) || null;
        const info = getSpotifyLivePlaybackInfo();
        const { audio, trackObj, trackTitle, trackRaw, trackDisplay } = info;
        const cardOrigTitle = getBgmCardOrigTitle(cardEl);
        const isThisSwitched = Boolean(cardEl && switchedBgmCard && cardEl === switchedBgmCard);
        const cards = hostDoc.querySelectorAll('[data-st-bgm-card]');
        const activeCard = resolveActiveBgmCard(cards, info);
        const isCardActive = Boolean(cardEl && cardEl === activeCard);

        if (action === 'like') {
            const songLabel = (isThisSwitched && trackDisplay) ? trackDisplay : cardOrigTitle;
            if (!songLabel) return;
            if (!Array.isArray(localConfig.spotifyLikedKeys)) localConfig.spotifyLikedKeys = [];

            const matchedTrack = (isCardActive && trackObj)
                ? trackObj
                : findSpotifyTrackByText(songLabel, spInst, spState);
            const parsedSong = splitBgmSongText(songLabel);
            const likeTarget = matchedTrack || {
                name: parsedSong.title || songLabel,
                artist: parsedSong.artist || 'AI推荐',
                keyword: songLabel,
                id: '',
                pic_id: '',
                lyric_id: '',
                source: '',
                url: null,
                pic: '',
                lyric: '',
                tlyric: ''
            };

            // 优先调用新版 Spotify 模块直接导出的收藏方法（同步 likedSongs + spotifyLikedKeys）
            if (spInst && typeof spInst.toggleTrackLike === 'function') {
                try {
                    spInst.toggleTrackLike(likeTarget);
                    saveLocalConfig();
                    syncBgmRegexCards();
                    if (uiState.isPhoneOpen && uiState.currentApp === 'spotify') renderCurrentApp();
                    return;
                } catch (e) {}
            }

            const currentlyLiked = isBgmSongLiked(songLabel, matchedTrack, spInst, spState);
            const norm = normalizeBgmMatchText(songLabel);
            const candidates = getLikeKeysForSong(songLabel, matchedTrack, spInst, spState);
            const candLower = new Set(candidates.map(c => c.toLowerCase()));

            // 兼容旧版 Spotify 模块：同时维护 spState.likedSongs 与 localConfig.spotifyLikedKeys
            const syncSpLikedStorage = () => {
                if (!spState || !Array.isArray(spState.likedSongs)) return;
                try {
                    const serialized = spState.likedSongs.map((s) => ({
                        name: s.name || s.title || '',
                        artist: s.artist || 'AI推荐',
                        keyword: s.keyword || '',
                        id: s.id || '',
                        pic_id: s.pic_id || '',
                        lyric_id: s.lyric_id || '',
                        source: s.source || '',
                        pic: s.pic || ''
                    }));
                    localStorage.setItem('st_phone_spotify_liked_v1', JSON.stringify(serialized));
                } catch (e) {}
            };

            if (currentlyLiked) {
                if (spState && Array.isArray(spState.likedSongs)) {
                    spState.likedSongs = spState.likedSongs.filter((item) => {
                        if (!item) return false;
                        if (matchedTrack && matchedTrack.id && item.id && matchedTrack.source && item.source) {
                            if (String(matchedTrack.id) === String(item.id) && String(matchedTrack.source) === String(item.source)) return false;
                        }
                        const t = String(item.title || item.name || item.song || '').trim();
                        const a = String(item.artist || item.singer || item.author || '').trim();
                        const kw = String(item.keyword || '').trim();
                        return !isBgmTextMatched(songLabel, t || kw, [t, a].filter(Boolean).join(' ') || kw);
                    });
                    syncSpLikedStorage();
                }
                localConfig.spotifyLikedKeys = localConfig.spotifyLikedKeys.filter((item) => {
                    const s = String(item || '').trim();
                    if (!s) return false;
                    if (candidates.includes(s) || candLower.has(s.toLowerCase())) return false;
                    if (norm) {
                        const itemNorm = normalizeBgmMatchText(s.replace(/^bgm::/i, ''));
                        if (itemNorm && (itemNorm === norm || (itemNorm.length >= 3 && norm.length >= 3 && (itemNorm.includes(norm) || norm.includes(itemNorm))))) {
                            return false;
                        }
                    }
                    return true;
                });
                notifyIsland(`🤍 已从「我喜欢」移除 · ${songLabel}`, 2200);
            } else {
                if (spState) {
                    if (!Array.isArray(spState.likedSongs)) spState.likedSongs = [];
                    spState.likedSongs.unshift(Object.assign({}, likeTarget));
                    syncSpLikedStorage();
                }
                const primaryKey = resolveSpotifyCanonicalKey(songLabel, matchedTrack, spInst, spState);
                if (primaryKey && !localConfig.spotifyLikedKeys.includes(primaryKey)) {
                    localConfig.spotifyLikedKeys.push(primaryKey);
                }
                notifyIsland(`❤️ 已收录至「我喜欢」· ${songLabel}`, 2200);
            }
            saveLocalConfig();
            syncBgmRegexCards();
            try { const EvtCtor = hostWin.Event || Event; hostWin.dispatchEvent(new EvtCtor('st-sp-update')); } catch (e) {}
            if (uiState.isPhoneOpen && uiState.currentApp === 'spotify') renderCurrentApp();
            return;
        }

        let handled = false;

        if (action === 'toggle') {
            const hasLiveTrack = Boolean(normalizeBgmMatchText(trackTitle) || normalizeBgmMatchText(trackRaw));
            const matchesCurrent = isThisSwitched
                || (hasLiveTrack && isBgmTextMatched(cardOrigTitle, trackTitle, trackRaw))
                || (!hasLiveTrack && isCardActive && Boolean(audio && audio.src));

            if (matchesCurrent) {
                lastControlledBgmCard = cardEl;
                handled = callFirstAvailableMethod(spInst, ['togglePlay', 'togglePlayPause', 'playPause', 'toggle'])
                    || callFirstAvailableMethod(spMethods, ['togglePlay', 'togglePlayPause', 'playPause', 'toggle'])
                    || callFirstAvailableMethod(spState, ['togglePlay', 'togglePlayPause', 'playPause', 'toggle']);
                if (!handled && spInst) {
                    const playingNow = Boolean((audio && !audio.paused && !audio.ended) || isSpotifyPlayingNow());
                    if (playingNow && typeof spInst.pause === 'function') {
                        try { spInst.pause(); handled = true; } catch (e) {}
                    } else if (!playingNow && typeof spInst.play === 'function') {
                        try { spInst.play(); handled = true; } catch (e) {}
                    }
                }
                if (!handled && audio && audio.src) {
                    try {
                        if (audio.paused || audio.ended) {
                            const p = audio.play();
                            if (p && typeof p.catch === 'function') p.catch(() => {});
                        } else {
                            audio.pause();
                        }
                        handled = true;
                    } catch (e) {}
                }
            } else if (cardOrigTitle) {
                switchedBgmCard = null;
                lastControlledBgmCard = cardEl;
                lastKnownBgmTitle = cardOrigTitle;
                handled = playSpecificBgmTitle(cardOrigTitle, spInst, spState);
            }
        } else if (action === 'prev' || action === 'next') {
            switchedBgmCard = cardEl;
            lastControlledBgmCard = cardEl;
            lastKnownBgmTitle = '';

            const methodNames = action === 'prev'
                ? ['prevTrack', 'previousTrack', 'playPrev', 'playPrevious', 'prev', 'previous']
                : ['nextTrack', 'playNext', 'next'];
            handled = callFirstAvailableMethod(spInst, methodNames)
                || callFirstAvailableMethod(spMethods, methodNames)
                || callFirstAvailableMethod(spState, methodNames);

            if (!handled && spInst && typeof spInst.stepTrack === 'function') {
                try { spInst.stepTrack(action === 'prev' ? -1 : 1); handled = true; } catch (e) {}
            }
            if (!handled && spState) {
                const list = Array.isArray(spState.playlist) ? spState.playlist
                    : (Array.isArray(spState.tracks) ? spState.tracks
                        : (Array.isArray(spState.queue) ? spState.queue : null));
                if (list && list.length > 0 && typeof spState.currentIndex === 'number') {
                    const targetIdx = (spState.currentIndex + (action === 'prev' ? -1 : 1) + list.length) % list.length;
                    handled = callFirstAvailableMethod(spInst, ['playAt', 'playIndex', 'playByIndex', 'selectTrack'], [targetIdx])
                        || callFirstAvailableMethod(spMethods, ['play', 'playAt', 'playIndex'], [targetIdx])
                        || callFirstAvailableMethod(spState, ['playAt', 'playIndex', 'playByIndex', 'selectTrack'], [targetIdx]);
                } else if (cardOrigTitle) {
                    handled = playSpecificBgmTitle(cardOrigTitle, spInst, spState);
                }
            }
            if (!handled) {
                const btnSel = action === 'prev'
                    ? '#sp-prev-btn, [data-sp-action="prev"], .sp-prev-btn'
                    : '#sp-next-btn, [data-sp-action="next"], .sp-next-btn';
                const domBtn = shadow.querySelector(btnSel);
                if (domBtn) {
                    domBtn.click();
                    handled = true;
                }
            }
        }

        bindSpotifyAudioSync();
        syncBgmRegexCards();
        setTimeout(() => {
            bindSpotifyAudioSync();
            syncBgmRegexCards();
            if (uiState.isPhoneOpen && (uiState.currentApp === 'spotify' || uiState.currentApp === 'home')) {
                renderCurrentApp();
            }
        }, 220);
    };

    const BGM_AUDIO_EVENTS = ['timeupdate', 'loadedmetadata', 'durationchange', 'play', 'pause', 'ended', 'seeked'];
    let boundSpotifyAudio = null;
    const unbindSpotifyAudioSync = () => {
        if (!boundSpotifyAudio) return;
        BGM_AUDIO_EVENTS.forEach((evt) => {
            try { boundSpotifyAudio.removeEventListener(evt, syncBgmRegexCards); } catch (e) {}
        });
        boundSpotifyAudio = null;
    };
    const bindSpotifyAudioSync = () => {
        const { audio } = getSpotifyLivePlaybackInfo();
        if (audio === boundSpotifyAudio) return;
        unbindSpotifyAudioSync();
        if (audio && typeof audio.addEventListener === 'function') {
            boundSpotifyAudio = audio;
            BGM_AUDIO_EVENTS.forEach((evt) => {
                try { boundSpotifyAudio.addEventListener(evt, syncBgmRegexCards); } catch (e) {}
            });
        }
    };

    const bgmSyncTimer = setInterval(() => {
        bindSpotifyAudioSync();
        syncBgmRegexCards();
    }, 500);
    let realClockTimer = null;

    rootContainer._cleanup = () => {
        clearInterval(bgmSyncTimer);
        if (realClockTimer) clearInterval(realClockTimer);
        unbindSpotifyAudioSync();
        hostWin.removeEventListener('resize', handleHostResize);
        hostDoc.removeEventListener('click', handleRegexCardClick);
        try {
            const st = hostDoc.getElementById(REGEX_CLICK_STYLE_ID);
            if (st) st.remove();
        } catch (e) {}
        cleanupExternalApps();
        if (hostWin.visualViewport) {
            hostWin.visualViewport.removeEventListener('resize', handleHostResize);
        }
    };

    // 15. 监听酒馆消息事件，自动唤起手机并跳转到对应 App
    if (typeof eventOn === 'function' && typeof tavern_events !== 'undefined') {
        // 流式输出完成、编辑楼层、切换分支、删除楼层后延迟补同步，确保读取到完整的最终文本
        let phoneResyncTimer = null;
        const schedulePhoneResync = () => {
            if (phoneResyncTimer) clearTimeout(phoneResyncTimer);
            phoneResyncTimer = setTimeout(() => {
                syncDatabaseFromChatHistory();
                if (uiState.isPhoneOpen) renderCurrentApp();
                else {
                    updateClockAndWallpaper();
                    updateFloatingOrbBadge();
                }
                bindSpotifyAudioSync();
                syncBgmRegexCards();
            }, 300);
        };
        ['CHARACTER_MESSAGE_RENDERED', 'MESSAGE_UPDATED', 'MESSAGE_EDITED', 'MESSAGE_SWIPED', 'MESSAGE_DELETED', 'GENERATION_ENDED'].forEach(evtKey => {
            if (tavern_events[evtKey]) eventOn(tavern_events[evtKey], schedulePhoneResync);
        });

        // 监听 MVU 变量更新完成事件，非手机剧情楼层推进 MVU 时间后同步刷新锁屏与状态栏时钟
        const bindMvuTimeSyncEvent = () => {
            try {
                const mvuApi = getMvuApiRef();
                const mvuEvt = mvuApi && mvuApi.events && mvuApi.events.VARIABLE_UPDATE_ENDED;
                if (mvuEvt && typeof eventOn === 'function') {
                    eventOn(mvuEvt, schedulePhoneResync);
                    return true;
                }
            } catch (e) {}
            return false;
        };
        if (!bindMvuTimeSyncEvent()) {
            setTimeout(bindMvuTimeSyncEvent, 2500);
        }

        eventOn(tavern_events.MESSAGE_RECEIVED, (msgId, type) => {
            // 检测 AI 回复中的 <bgm> 标签，自动联动 Spotify 切歌
            if (['normal', 'regenerate', 'swipe'].includes(type) && typeof getChatMessages === 'function') {
                try {
                    const bgmMsgs = getChatMessages(msgId);
                    if (bgmMsgs && bgmMsgs[0] && bgmMsgs[0].message) {
                        handleSpotifyBgmFromText(bgmMsgs[0].message);
                    }
                } catch (e) {}
            }
            const latestApp = syncDatabaseFromChatHistory();
            if (type === 'command' && uiState.isPhoneOpen) {
                renderCurrentApp();
                return;
            }
            if (latestApp) {
                openPhone(latestApp);
                notifyIsland(`收到新的 ${latestApp.toUpperCase()} 动态与消息`);
            } else if (uiState.isPhoneOpen) {
                renderCurrentApp();
            }
        });

        if (tavern_events.MESSAGE_UPDATED) {
            eventOn(tavern_events.MESSAGE_UPDATED, (msgId) => {
                if (typeof getChatMessages !== 'function') return;
                try {
                    const bgmMsgs = getChatMessages(msgId);
                    if (bgmMsgs && bgmMsgs[0] && bgmMsgs[0].message) {
                        handleSpotifyBgmFromText(bgmMsgs[0].message);
                    }
                } catch (e) {}
            });
        }

        eventOn(tavern_events.MESSAGE_SENT, (msgId) => {
            // 用户点击酒馆发送键或手机内一键发送后，暂存队列归零并立即解析用户楼层中的格式化数据块
            notifyExternalAppsMessageSent();
            resetPendingQueue();
            const latestFromUser = syncDatabaseFromChatHistory();
            if (typeof getChatMessages !== 'function') return;
            const msgs = getChatMessages(msgId); 
            const txt = (msgs && msgs[0] && msgs[0].message) ? msgs[0].message : ''; 
            if (/<ig_data>|Instagram|查看IG|打开IG|匿名墙/i.test(txt)) openPhone('ig');  
            else if (/<snap_data>|Snapchat|查看Snap|打开Snap/i.test(txt)) openPhone('snap');  
            else if (/<tinder_data>|Tinder|查看Tinder|打开Tinder|划卡/i.test(txt)) openPhone('tinder');    
            else if (/<tg_data>|Telegram|查看TG|打开TG|看群聊|群聊|退群|建群/i.test(txt)) openPhone('tg');
            else if (/<phone_data>|【电话】|拨打|语音通话|来电|语音信箱/i.test(txt)) openPhone('phone');
            else if (/打开\s*Campus|查看日程|打开日程|查看课表/i.test(txt)) openPhone('campus');
            else if (/打开\s*备忘录|查看备忘录|人物档案|打开档案/i.test(txt)) openPhone('notes');
            else if (latestFromUser) openPhone(latestFromUser);
            else if (uiState.isPhoneOpen) renderCurrentApp();
        });

        eventOn(tavern_events.CHAT_CHANGED, () => {
            const prevChatKey = currentChatKey;
            const prevApp = uiState.currentApp;
            lastKnownBgmTitle = '';
            lastControlledBgmCard = null;
            switchedBgmCard = null;
            stopActiveVoicePlayback(false);
            resetPendingQueue();
            uiState.phoneNoteModalTarget = null;
            // 切换 / 新建聊天：载入该聊天的专属记录，并清空界面临时状态
            reloadChatScopedRecords();
            const keepCampusCardOpen = prevApp === 'campus-card' && prevChatKey && prevChatKey === currentChatKey;
            Object.assign(uiState, {
                currentApp: keepCampusCardOpen ? 'campus-card' : 'home',
                igMode: 'feed',
                igProfileEditOpen: false,
                igComposeOpen: false,
                igStoryComposeOpen: false,
                igActiveStoryAuthor: null,
                igActiveStoryIdx: 0,
                igActiveCommentTarget: null,
                snapActiveThread: null,
                snapAddFriendOpen: false,
                snapMoreMenuOpen: false,
                snapCameraComposeOpen: false,
                snapVoiceComposeOpen: false,
                snapSelectMode: false,
                snapSelectThread: null,
                snapSelectedKeys: [],
                snapScrollTop: null,
                tinderTab: 'swipe',   
                tinderActiveChat: null,   
                tinderCardPhotoIdx: 0, 
                phoneTab: 'recents',
                phoneActiveTarget: null,
                phoneCallStartAt: null,
                phoneAddContactOpen: false,    
                phoneKeypadInput: '', 
                phoneSelectMode: false,
                phoneSelectedLogIds: [],
                phoneLogDetailModalId: null,
                tgActiveGroupId: null,
                tgCreateOpen: false,
                tgMoreMenuOpen: false,
                tgMembersModalOpen: false,
                tgPhotoComposeOpen: false,
                tgVoiceComposeOpen: false,
                tgReplyTarget: null,
                voiceTranscriptOpenIds: [],
                voiceSpeedMap: {},
                tgSelectMode: false,
                tgSelectGroupId: null,
                tgSelectedKeys: [],
                tgScrollTop: null,
                avatarModalTarget: null,
                avatarModalIsGroup: false,
                snapNoteModalTarget: null,    
                chatBgModal: null,
                confirmModalConfig: null,
                subModelBusy: false,
                imgShowTextKeys: [],
                imgPreviewModal: null,
                imgTweakModal: null,
                igPostPhotoIdxMap: {},
                spotifySearchResults: [],
                spotifySearchLoading: false,
                spotifySearchError: '',
                spotifyLyricsExpanded: false,
                spotifyVolumeOpen: false,
                mapsCategory: 'all',
                mapsSearchQuery: '',
                mapsSelectedPlaceId: null,
                mapsSheetState: 'half',
                mapsZoom: 1,
                mapsPanX: 0,
                mapsPanY: 0,
                campusTab: 'schedule',
                campusSelectedKey: '',
                campusRoleFilter: 'auto',
                campusPastExpanded: false,
                notesTab: 'npc',
                notesSelectedNpc: '',
                notesSelectedFreeId: ''
            });
            notifyExternalAppsChatChanged();  
            runtimeDB.igPosts = [];    
            runtimeDB.igStories = [];
            runtimeDB.igAnons = [];
            runtimeDB.snapFriendReqs = [];
            runtimeDB.snapThreads = {};   
            runtimeDB.tinderCards = []; 
            runtimeDB.tinderMatches = {}; 
            runtimeDB.phoneContacts = {};
            runtimeDB.phoneLogs = [];
            runtimeDB.phoneActiveCall = null;
            runtimeDB.phoneCallByContact = {};
            runtimeDB.tgGroups = {};
            syncDatabaseFromChatHistory();
            loadChatImageCache();
            if (uiState.isPhoneOpen) renderCurrentApp();
            else updateFloatingOrbBadge();
        });
    }

    // 16. 初始化召唤小手机按钮显示状态（悬浮窗按钮 / 快捷按钮「📱手机」二选一）
    if (typeof eventOn === 'function' && typeof getButtonEvent === 'function') {
        eventOn(getButtonEvent(QUICK_BTN_NAME), () => {
            if (uiState.isPhoneOpen) closePhone();
            else openPhone();
        });
    }
    applyTriggerMode();

    // 初始化首次同步与加载当前聊天的生图缓存
    syncDatabaseFromChatHistory();
    renderCurrentApp();
    loadChatImageCache();

    // 启动时静默拉取云端头像，仅补充本地缺失的新角色头像
    syncCloudAvatars({ overwrite: false, silent: true });

    // 启动时静默预加载独立外置 App 模块（Spotify / 地图 / Campus / 备忘录 / 校园卡），确保 <bgm> 自动切歌、日程与档案同步、MVU 线路自动同步及点击秒开
    ensureExternalAppLoaded('spotify', { silent: true });
    ensureExternalAppLoaded('maps', { silent: true });
    ensureExternalAppLoaded('campus', { silent: true });
    ensureExternalAppLoaded('notes', { silent: true });
    ensureExternalAppLoaded('campus-card', { silent: true });

    // 真实时间兜底刷新：聊天中没有剧情时间时，状态栏与桌面时钟跟随系统时间
    realClockTimer = setInterval(() => {
        if (runtimeDB.storyTime) return;
        const nowReal = { time: DEFAULT_STORY_TIME, date: DEFAULT_STORY_DATE };
        const clockEl = shadow.getElementById('status-clock');
        if (clockEl) clockEl.textContent = nowReal.time;
        const bigEl = shadow.querySelector('.widget-clock-big');
        if (bigEl) bigEl.textContent = nowReal.time;
        const subEl = shadow.querySelector('.widget-clock-sub');
        if (subEl) subEl.textContent = nowReal.date;
    }, 15000);
})();

// 自动卸载机制，防止切换角色卡后残留幽灵节点
$(window).on('pagehide', () => {
    let hostDoc = document;
    try {
        if (window.parent && window.parent.document) hostDoc = window.parent.document;
    } catch (e) {}
    const orphan = hostDoc.getElementById(PHONE_WIDGET_ID);
    if (orphan) {
        if (typeof orphan._cleanup === 'function') orphan._cleanup();
        orphan.remove();
    }
});
