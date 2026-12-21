// ============================================================================
// iOS 全景智能终端系统 — 独立应用模块：校园卡 (Campus Card)
// 仓库路径：https://github.com/Seven2475/Seven-scripts/blob/main/iphone/apps/campus-card.js
// 适用角色卡：美高生活 / 霍格沃茨（支持三线自由切换与多校区扩展）
// 功能说明：
//   - 一键切换 美高学生线 ([Stu]) / 美高教职工线 ([Fas]) / 霍格沃茨线 ([HP]) 四项核心角色资源：
//     1. 角色酒馆助手脚本 (type: 'character') 按路线标签批量开关
//     2. 世界书唯一 [InitVar] 初始变量正文替换与在线编辑保存（不改开关状态，默认模板原文一字不动）
//     3. 角色绑定世界书按组合标签批量开关：
//        - [Stu]：仅美高学生线
//        - [Fas]：仅美高教职工线
//        - [US]（或 [Stu][Fas]）：美高两线共通，与霍格沃茨互斥
//        - [HP]：仅霍格沃茨线
//        - [Stu][HP]：美高学生与霍格沃茨共通，与教职工互斥
//        - 无路线标签：跨世界观全局通用
//     4. 角色局部正则 (scope: 'character') 按相同组合标签规则批量开关
//   - 霍格沃茨四大学院动态卡面：实时读取最新楼层 MVU 学院字段并订阅 VARIABLE_UPDATE_ENDED，
//     分院后自动切换对应学院配色、院徽及半透明水印；关闭 MVU 或未分院时支持点击右上角徽章手动切换学院
//   - 内置「MVU 变量系统」总开关：可一键完全关闭/恢复 [mvu_update]、【属性】、[MVU] 相关世界书条目、角色 MVU 助手脚本及对应正则（纯剧情模式）
//   - 严格脏检查（无变更不写世界书/正则/脚本）+ 自触发冷却保护，杜绝开场白反复刷新与弹窗回退
//   - 切换前后原生风格弹窗强提醒（切换路线必须重开新存档才能生效）
//   - 非对应角色卡自动锁定防误改，并按角色卡实际含有的校区动态展示入口
//   - 启动预加载与 CHAT_CHANGED 多存档防串线自动同步（不改旧存档 stat_data，不覆盖同线路自定义 [InitVar]）
// ============================================================================

(function registerCampusCardPhoneApp(globalScope) {
    'use strict';

    const APP_ID = 'campus-card';
    const ROUTE_IDS = ['stu', 'fas', 'hp'];
    const HP_HOUSE_ORDER = ['未分院', '格兰芬多', '斯莱特林', '拉文克劳', '赫奇帕奇'];
    const HP_SORTED_HOUSES = new Set(['格兰芬多', '斯莱特林', '拉文克劳', '赫奇帕奇']);

    // ================= 基础配置 =================
    const CONFIG = {
        tagStu: '[Stu]',         // 美高学生线标签
        tagFas: '[Fas]',         // 美高教职工线标签
        tagUs: '[US]',           // 美高两线共通标签（等价于 [Stu][Fas]，与霍格沃茨互斥）
        tagHp: '[HP]',           // 霍格沃茨线标签
        initVarTag: '[InitVar]', // 世界书中唯一初始变量条目的名称关键词
        mvuTags: ['[mvu_update]', '【属性】', '[mvu]'], // MVU 相关条目/脚本识别关键词（英文不区分大小写，中文精确匹配）
    };

    // ================= 1. 美高学生线初始变量（格式与内容一字不可动） =================
    const INIT_VAR_STU = `世界:
  当前日期: 2024年9月2日（周一）
  当前时间: 07:30
  当前地点: 西海岸纪念高中·校园正门

主角:
  基础属性:
    智力: 50
    魅力: 50
    力量: 40
    金钱: 100
    放纵度: 0
  校园状态:
    社交阶层: 未定
    名声值: 0
    违纪记录: 0
    SNS粉丝数: 0
  物品栏:
    学生手册:
      描述: 教务处分发的学生手册，里面夹着校园地图。
      数量: 1
    智能手机:
      描述: 可以用来查看SNS和接收邮件的手机。
      数量: 1
  社团: {}

社交网络: {}`;

    // ================= 2. 美高教职工线初始变量（格式与内容一字不可动） =================
    const INIT_VAR_FAS = `世界:
  当前日期: 2024年9月2日（周一）
  当前时间: 07:00
  当前地点: 西海岸纪念高中·教职工停车场

主角:
  基础属性:
    智力: 50
    魅力: 50
    金钱: 50
    越界度: 0
  校园状态:
    职位层级: 支持教员
    具体职务: 实习美术教师
    职业声誉: 0
    职位风险: 0
    学生口碑: 50
  物品栏:
    教师手册:
      描述: 学区发放的教职工行为守则与校园规章手册。
      数量: 1
    智能手机:
      描述: 个人手机，用于查看邮件、接收通知和私人联络。
      数量: 1
    教室钥匙:
      描述: 分配教室或办公区域的钥匙。
      数量: 1
  指导职务: {}

社交网络: {}`;

    // ================= 3. 霍格沃茨线初始变量（格式与内容一字不可动） =================
    const INIT_VAR_HP = `世界:
  当前日期: 1991年09月01日（周日）
  当前时间: 19:00
  当前地点: 霍格沃茨礼堂
  学院杯总分:
    格兰芬多: 0
    斯莱特林: 0
    拉文克劳: 0
    赫奇帕奇: 0
主角:
  校园档案:
    学院: 未分院
    年级: 五年级
    血统: 混血
    职务: 无
    名声值: 0
  基础属性:
    智力: 50
    魅力: 50
    体能: 40
    放纵度: 0
    金加隆: 30
  物品栏:
    魔杖:
      描述: 巫师施法必备的魔杖
      数量: 1
社交网络: {}`;

    // ================= 4. 霍格沃茨学院视觉配置（与 HP 状态栏同源院徽与主色） =================
    const HP_HOUSES = {
        '格兰芬多': {
            en: 'Gryffindor',
            themeClass: 'is-hp-gryffindor',
            icon: 'data:image/webp;base64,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',
        },
        '斯莱特林': {
            en: 'Slytherin',
            themeClass: 'is-hp-slytherin',
            icon: 'data:image/webp;base64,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',
        },
        '拉文克劳': {
            en: 'Ravenclaw',
            themeClass: 'is-hp-ravenclaw',
            icon: 'data:image/webp;base64,UklGRuQHAABXRUJQVlA4INgHAAAQIgCdASpgAGAAPmEskEakIqGhKBOdCIAMCWMAs7Nj06N+NLIJe/v6RtvjzzHn1b8z0VvrGf8vGON72R45y8mWpwV3jOefepD/cP976fv0/6GPpj9l/gS/Xf0ifYp+2HtK/sQddl1OkZFLYNyNo+pJ0I/LP/GrhvPaYem/gj8P0wKzXz6gy+707R1t42d+Ffnd4Xvzz/Smr5UZc1IY6jUHGySddywVlu870qrUFkNbaDmx2Mm3bTZYQeSft8MCZZ8FQgN+y0O8AqmDbf9EKWbP8T3tCInWNCwKeq7eW89GX/3Gngqv3ISyHKXZfl7eAf+BUeYzBv0BR0MMNVDzqeJQnjWENt9pKKnHzVw//VKxVA4mjGFFsTvxwAD++HepMpTodDXvfX5VxOuyP4a5//EOe5T7yuZrl/jfZHmvcGhJVRsonRH1v+1Fnr8sT0IUlcW67wf3NDHcUSIFn2wRDPrqIP6crzpnmzkpghWp78dF1R8VRiSGv8rmjK28FisxgbcrhSW1XvGAL5A5PI2cYyYL9Hk4tmgxkuxDOeea5rr9fv75zqbd2Z7XZuEWI2c3IRrwmrOZ2tpnEj/lPDIvq19nkgsXH2ObjGt7o+/QFV2WkIIRbgKAAXGmnHiP5TjAj7pj7gP0sx0W+Cc4lsxusH/hVxJZCuuNvt2oR2jhw917Nr3vdajiirMX6joeyAscLFlaCUyszxDghxd/HP1UqD/xnf3c8NJ4z0fKYner36ktwhssgyWlHmNdYrbpbnoOWndgwwpuS4cttCngxsJOdRhcwFAR8lrg83K/Bo3mXxXBDEsWPHn1HJxB/Y8C29lA7ViLNzWjHsV51wE0OAuaUCA97v/V9UVbOJdEaeztVy1e0HCeXxl9lqZnl8k/2V/YJ6PANA/NXKwF7PX+KOx9x8FFxzRkYv9h6wjiCtLsjjGjPGSD3VcOevtkRRl85SqNUVhuquF/+cJHhR3pTpLD1gQrkLmpAsroMfM1AgUBRWUunXDWdVmcR7aS50RjtFaHrG0RZOVUPXC8a19irT/P1dSI3r87ppYEcBSF/QT1WclIPgiwBndIq+ug+zNj/YOQh6K5CHwW3RViNoGGyQfYhjcKUZYP7+h7aScXyoSYX3y/Zkjv2z/T9EpXnpVWESO6xS6mYzmdu2mORBqRqlqrHhY52GUkD2wJxsh9Hx8PJig9g27Q3jSgujCA72gbETWPnaqWaoV8sNGi2WWswZWLsXyioNfhyle+2oiCbUMQLLVyM4xnUmBBBby/O/e1QmGV5TPK/izt1PuPkS1V5bxdnwBczsK9g3Hw4znVZf4ADxFfrWI7V7IsAqEwxKFMp5KbW9fdoZNDEvQIMSaD9lBKeK0VDm0Tee88ruzFbqRvOGJUYDM/0fgSVoNxbJ5WHTMaTjTsquHAnBAphHu5XaryYS6lkcDz0/qCvm7xzx8qWMjf/GX0z/gsqztUalvB1rcRB4nm1VxEh58FVHTTn1s5MzY//vGIsl/hF8eVugjMvhOpcLYGIGuEvV5CqKt7cI4FK/0viqA0ZEll4MCxwog79y23W3M+a7b4BHvVTz+bCO+35FWm3z/0R6XduylPOg2Vn9/FUUjmrzass1a/8nNt3u74RStrL4eg/4YiSc2PvXz5+0Y8nXkCDoJA4xiK/d7EeMtE3q/W7t7AJPzgwtrMSfKvgt7qeHnSvxDvLG7DUu2OZhCGnU86Aau8DdLJsETYG/TzvZFnFhN+CV4EqyTUq6+IfAjxJfiRA4urMdj43TCD6SV8s6+Pf8GvTgz/g9omzpQb63R1Lnzntn4bSVmuNOVYn5055nIbRABZuy1TJPG7C8ZwOJWvSHF+o1izrEmALTXfClcb0h353Bw/2TaVr9QxExGjSuqPyxV3/BfMWbZHeKLtal2F8aTtGINBRV6//qPuR7vu2J/WaXYqg8DXlaoz9fHBFxYKDnlIu48AwoGzh6qmpRnL63suhWZFzj41B7iOIspFQqJlx/jBgdvVpQu+FJFTT8wxt67JkqXeQgeUsAGtMsR45euZ1dmX9wG187+LGq3Y3qu4fCEC6gpuGz6xBYhf/IX84YfedGPXu+IQhmbwXAo1n/8jKUdNGG5e+ILIXzlxhs++no9+fJkZ95cEKbb1xUcbCe8Ta97ZLDEjH8V/frNTZfozyiFEhpfe/fAqHdFL2TZzJ45cxGsSLqSVcNxRwTgv884T7Rad+66JPN+p9wVx2p+1cF1WOzOpLloAP4XK3jdvVM6sHTdGFeqzAgwfw0MbhZF58Pco/l0NqAgAom4Gb9GsZXCZZ7ExkVvmz9e09IwGvtPRHU09aMUrTZluqb1a2bG63j8247gHhAFC0HZJwqkdtxIpBPAzC0MeYGNWVwYyto+NbKP6BWngJuhHGhZGG4GUuc8FKR+rrfRpPcsnrbOMo4kXne5Ax4p+SQ8cdPqMKuF0r9bLymoMpZwzyzUQSIJWsN9juR8vvdBWYALfry2BN/E7gJ18Kljq1sIuM9LpWL6mLFD+Df4MgTazAOavmt/7E33H5MJu8BZXBbY5S4NOQm9LZjxqdTZoKcR+0bmRi5i0MjUTlzcPLKCs2GSaIbHN0d5rmOp6mdsbLGK/YJdTeKWyH0/Fg2y9bZCOtkZIFiddQQb1vHmYUDZJ7d7DKkTnyA7p5aeutEJk3uGwAAAA',
        },
        '赫奇帕奇': {
            en: 'Hufflepuff',
            themeClass: 'is-hp-hufflepuff',
            icon: 'data:image/webp;base64,UklGRpgFAABXRUJQVlA4IIwFAAAwHQCdASpgAGAAPl0mjUUjoiEZW86oOAXEsoBg4gvfIXdA8f7HeJ88ppwG9H4jdJYbPfemxvVCtRcGmuxGhsDpa9B1X75cOB0ZApnKydboltRLz5IviLBIv0u57n3zFe3iDssN7xmv0KSbY3tXTrX/x155HabeOHnjoHSsuPZoz3Q8YYFE/UUX8tVJVo5g+Ui7dKVmwUDxT0a/D/QGmn1bz36hmvl5XhwE0fTRhjKaq1F33pkJsZWuXtDXnsSXo200TaSFb25Y1HcV8Kq1u47/DDGQt3ATJokGdg69q7pl9unooxjPKGQ652wehinQG35OAAD97Al+rBHGd0lgt02Zfop+zSD17vmTXVf/52D/wR/+B+DL/9wfUH8QU8sG3cia5si7H2ssRIoiKnGC5sdo7lihBsRVu5N9zigIdOGdN+yG9iRnSap698bS3MXI+713oPxPpMhRUK1EiCwm1inBzXFKQa2BqF5CReubF3VpHchr59ZX6q9GXk6aaB2ioKyWQZzwN4hJfdAwlp5xiKz6IrdYifAEgYYvyJck4vCYmKI5Hxb8LH+3V6lYz4O6uzzbXC1UKvOkI/BUT8/s5y6GTGG/TkwbT9uLbPxJjuu/0jo1EVsW4FsnbXUxi9VGNMlI/yGAMw20R5ji6VH74qPtJo1XKkKQ1OziGx69n9de3RnK+cmZchbXJBX2e/kuFTdfUXOpIQQrACSxXmZOgZE/Fg1iIihEwy8/++AgLedRdy3k2DjZZr6JiD7aleEN4B2fUS+Y2tT/cK/JmU2LtFs4dvQklGEOBjSu9fe/CFv6KpdXHfVcnqAXucpGCQkVteaQnG9Drqg89fD8XauvKjHSWsbGM854g42avVKE9CiX0ujRPdLHeeE9zu6BZfyslT1levk3qTadJyu6bCvTBrLJRtjI7DzkCeua/R5ImvUNu1ZDtknikO0Xf9y7xGk1RRVTQJeaT9cz7vr2TR5k81NqVJjr2KHdtMSqyf7emTC8HPKTnW8E+RgVRFjeZf35gZLhWwdjqqVscuIeMaEPutwq3PM60x2dQibGGZZfQBM4k7M8xk+bnNIZT7E9wYEXMGEFarcs7gLOOdj6OxYEYSlQHf7Audmaxe66Wcq/jIDFXPZrMoRwkUyWmkpGjYEwcPvo0aanzTPKaZtTq1uN90d7T3tuIgQ8c6VzOEWN7qxVAQDI0nX2zqWFesDFB7zKd6RBuRzVfYontxFSBH+XcmC8N5CV8YlbqZJcI/EA3r/nfwuJFiLoxXQm4mx/jAA5VZBZGLOjXFCecjTPvVanXYnRR14170kDf28j38gyxAGmBb347NgUUNXKcq3DpRvyUh9lVKIH9hr302N3aXxy+m5U1e8IEyjvb+71qG8hucMgj0bYxRyCKZQDI8LEb3FLnzdzJ3U6eEk8RUGYsGakqK+SqdMckMeG0DusLtmSeWOQb0UHnCjZE30EmjUfyTf1Hzctkba75Cr1F4w7bs59hOFs16y65VN4U1Ll1UoNyLEssl768UnQ2adBIC87T9WJkcgq5M6CsjzciU4UzH5u5RgAaZTP9XLpHfVPaH3HtHUWAsdOY2c+TQt5Uu04v+uc35GoWBNuR8XID/FRJ/goue8w7ubnh2CqIO7/HpeW/9RC1F+dIZ78OhSO84XpU8z0h9ihHcGyEeOu7lwjpVP6i+dzkbhh7XLuTeLIN/pTkdoIQYI88SAHoWCAcnaTPRTQWD+4+9cYj1NxWAs4miaMtDOOVglCD3qXFysFi9IwVXIX/SwW1S0bf6caUymS4mcq2SiJV1M2F7B0pxpzqegcAtXpMcF2KfK3nf1gfw1JPQrjKDTQKa8EpKOgklWOOi2x00mrFEJMVb+nAXF+ainsZ07HXsp7DfjXnqxn9QAA',
        },
        '未分院': {
            en: 'Hogwarts',
            themeClass: 'is-hp',
            icon: 'data:image/webp;base64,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',
        },
    };

    // ================= 5. 校区与路线配置表 =================
    const CAMPUSES = {
        us: {
            id: 'us',
            name: '西海岸纪念高中',
            subtitle: 'WCMH Digital Pass',
            routes: ['stu', 'fas'],
        },
        hp: {
            id: 'hp',
            name: '霍格沃茨',
            subtitle: 'Hogwarts Digital Pass',
            routes: ['hp'],
        },
    };

    const ROUTES = {
        stu: {
            id: 'stu',
            campus: 'us',
            name: '学生线',
            fullName: '美高学生线',
            shortName: '美高学生',
            tag: CONFIG.tagStu,
            tagHint: '[Stu] / [US]',
            schoolCn: '西海岸纪念高中',
            schoolEn: 'West Coast Memorial High',
            badge: '学生证',
            baseRole: '全日制在校生（学生线）',
            cardNo: 'ID. WCMH-STU-2024',
            term: '2024 FALL',
            icon: '🎓',
            desc: '校园正门开局 · 社交阶层、社团、放纵度与 SNS 粉丝',
            themeClass: 'is-stu',
            initVar: INIT_VAR_STU,
        },
        fas: {
            id: 'fas',
            campus: 'us',
            name: '教职工线',
            fullName: '美高教职工线',
            shortName: '美高教职工',
            tag: CONFIG.tagFas,
            tagHint: '[Fas] / [US]',
            schoolCn: '西海岸纪念高中',
            schoolEn: 'West Coast Memorial High',
            badge: '教职工证',
            baseRole: '教职员工（教职工线）',
            cardNo: 'ID. WCMH-FAS-2024',
            term: '2024 FALL',
            icon: '🏛️',
            desc: '教职工停车场开局 · 职位层级、声誉、风险、口碑与越界度',
            themeClass: 'is-fas',
            initVar: INIT_VAR_FAS,
        },
        hp: {
            id: 'hp',
            campus: 'hp',
            name: '霍格沃茨学生线',
            fullName: '霍格沃茨线',
            shortName: '霍格沃茨',
            tag: CONFIG.tagHp,
            tagHint: '[HP]',
            schoolCn: '霍格沃茨魔法学校',
            schoolEn: 'Hogwarts School of Witchcraft & Wizardry',
            badge: '入学证',
            baseRole: '魔法学校在校生（霍格沃茨）',
            cardNo: 'ID. HOG-STU-1991',
            term: '1991 TERM',
            icon: '🪄',
            desc: '霍格沃茨礼堂开局 · 学院杯、血统、金加隆、魔杖与校园档案',
            themeClass: 'is-hp',
            initVar: INIT_VAR_HP,
        },
    };

    const isValidRoute = (r) => Object.prototype.hasOwnProperty.call(ROUTES, r);
    const isValidHpHouse = (h) => Object.prototype.hasOwnProperty.call(HP_HOUSES, h);

    // ================= 6. 专属样式（极简 iOS 电子校园卡，自动适配深浅色主题） =================
    const STYLE_TEXT = `
        /* ====================================================================
           校园卡 (Campus Card) 专属样式 — iOS Apple Wallet 电子证件风格
           ==================================================================== */
        .cc-container {
            --cc-bg: #f2f2f7;
            --cc-surface: #ffffff;
            --cc-surface-soft: rgba(118, 118, 128, 0.09);
            --cc-border: rgba(60, 60, 67, 0.12);
            --cc-text: #111827;
            --cc-sub: #6b7280;
            --cc-muted: #8e8e93;
            --cc-accent: #007aff;
            --cc-accent-soft: rgba(0, 122, 255, 0.12);
            --cc-stu-accent: #2563eb;
            --cc-stu-soft: rgba(37, 99, 235, 0.12);
            --cc-fas-accent: #be123c;
            --cc-fas-soft: rgba(190, 18, 60, 0.12);
            --cc-hp-accent: #9a6b26;
            --cc-hp-soft: rgba(154, 107, 38, 0.14);
            --cc-green: #34c759;
            --cc-green-soft: rgba(52, 199, 89, 0.14);
            --cc-amber: #d97706;
            --cc-amber-soft: rgba(245, 158, 11, 0.14);
            --cc-red: #ff3b30;
            --cc-red-soft: rgba(255, 59, 48, 0.12);
            --cc-shadow: 0 2px 12px rgba(15, 23, 42, 0.06);
            --cc-modal-bg: rgba(248, 248, 250, 0.96);
            --cc-input-bg: #f9fafb;
            --cc-switch-off: rgba(120, 120, 128, 0.28);
            --cc-seg-bg: rgba(118, 118, 128, 0.12);

            position: relative;
            width: 100%;
            height: 100%;
            display: flex;
            flex-direction: column;
            background: var(--cc-bg);
            color: var(--cc-text);
            font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", sans-serif;
            overflow: hidden;
            user-select: none;
            -webkit-user-select: none;
        }
        .phone-shell.theme-dark .cc-container {
            --cc-bg: #000000;
            --cc-surface: #1c1c1e;
            --cc-surface-soft: rgba(255, 255, 255, 0.08);
            --cc-border: rgba(255, 255, 255, 0.11);
            --cc-text: #f5f5f7;
            --cc-sub: #a1a1aa;
            --cc-muted: #71717a;
            --cc-accent: #0a84ff;
            --cc-accent-soft: rgba(10, 132, 255, 0.2);
            --cc-stu-accent: #60a5fa;
            --cc-stu-soft: rgba(59, 130, 246, 0.2);
            --cc-fas-accent: #fb7185;
            --cc-fas-soft: rgba(244, 63, 94, 0.2);
            --cc-hp-accent: #e5b869;
            --cc-hp-soft: rgba(229, 184, 105, 0.2);
            --cc-green: #30d158;
            --cc-green-soft: rgba(48, 209, 88, 0.18);
            --cc-amber: #fbbf24;
            --cc-amber-soft: rgba(251, 191, 36, 0.18);
            --cc-red: #ff453a;
            --cc-red-soft: rgba(255, 69, 58, 0.18);
            --cc-shadow: 0 4px 18px rgba(0, 0, 0, 0.38);
            --cc-modal-bg: rgba(34, 34, 38, 0.96);
            --cc-input-bg: #111113;
            --cc-switch-off: rgba(120, 120, 128, 0.42);
            --cc-seg-bg: rgba(255, 255, 255, 0.1);
        }

        /* 顶部导航栏 */
        .cc-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 10px 16px 10px;
            background: var(--cc-bg);
            flex-shrink: 0;
        }
        .cc-header-left {
            display: flex;
            flex-direction: column;
            gap: 1px;
        }
        .cc-title {
            font-size: 20px;
            font-weight: 700;
            letter-spacing: -0.3px;
            color: var(--cc-text);
            line-height: 1.2;
        }
        .cc-subtitle {
            font-size: 10.5px;
            font-weight: 600;
            letter-spacing: 0.6px;
            text-transform: uppercase;
            color: var(--cc-muted);
        }
        .cc-icon-btn {
            width: 32px;
            height: 32px;
            border-radius: 50%;
            border: 1px solid var(--cc-border);
            background: var(--cc-surface);
            color: var(--cc-text);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 13px;
            cursor: pointer;
            transition: transform 0.16s ease, opacity 0.16s ease;
        }
        .cc-icon-btn:active {
            transform: scale(0.92);
        }
        .cc-icon-btn.is-spinning svg {
            animation: ccSpin 0.8s linear infinite;
        }
        @keyframes ccSpin {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
        }

        /* 滚动主体 */
        .cc-body {
            flex: 1;
            overflow-y: auto;
            padding: 4px 14px 28px;
            display: flex;
            flex-direction: column;
            gap: 14px;
            -webkit-overflow-scrolling: touch;
        }
        .cc-body::-webkit-scrollbar {
            width: 0;
            height: 0;
        }

        /* 电子校园卡主卡面（Apple Wallet ID 风格） */
        .cc-pass {
            position: relative;
            border-radius: 20px;
            padding: 15px 15px 14px;
            color: #ffffff;
            overflow: hidden;
            box-shadow: 0 12px 28px rgba(15, 23, 42, 0.22);
            transition: background 0.32s ease, transform 0.2s ease;
            flex-shrink: 0;
        }
        .cc-pass.is-stu {
            background: linear-gradient(140deg, #0d213f 0%, #173d7a 52%, #2563eb 100%);
        }
        .cc-pass.is-fas {
            background: linear-gradient(140deg, #2d0c19 0%, #6b1430 52%, #a61c45 100%);
        }
        /* 霍格沃茨五套学院主题配色（对齐 HP 状态栏主色系） */
        .cc-pass.is-hp {
            background: linear-gradient(140deg, #211f1d 0%, #44403c 54%, #6e665e 100%);
        }
        .cc-pass.is-hp-gryffindor {
            background: linear-gradient(140deg, #3c090e 0%, #7d151d 52%, #b0222c 100%);
        }
        .cc-pass.is-hp-slytherin {
            background: linear-gradient(140deg, #071f15 0%, #134732 52%, #1f6e4d 100%);
        }
        .cc-pass.is-hp-ravenclaw {
            background: linear-gradient(140deg, #091a33 0%, #163a6b 52%, #245799 100%);
        }
        .cc-pass.is-hp-hufflepuff {
            background: linear-gradient(140deg, #241904 0%, #664606 52%, #a67208 100%);
        }
        .cc-pass.is-locked {
            background: linear-gradient(140deg, #1f2937 0%, #334155 60%, #475569 100%);
        }
        .cc-pass::before {
            content: '';
            position: absolute;
            inset: 0;
            background:
                radial-gradient(circle at 88% 12%, rgba(255, 255, 255, 0.22) 0%, rgba(255, 255, 255, 0) 48%),
                repeating-linear-gradient(
                    -45deg,
                    rgba(255, 255, 255, 0.03) 0px,
                    rgba(255, 255, 255, 0.03) 2px,
                    transparent 2px,
                    transparent 9px
                );
            pointer-events: none;
            z-index: 0;
        }
        /* 霍格沃茨卡面右侧半透明院徽大水印 */
        .cc-pass-watermark {
            position: absolute;
            right: -10px;
            bottom: -14px;
            width: 118px;
            height: 118px;
            object-fit: cover;
            border-radius: 22px;
            opacity: 0.14;
            mix-blend-mode: luminosity;
            filter: contrast(1.08) brightness(1.15);
            pointer-events: none;
            z-index: 0;
            -webkit-mask-image: radial-gradient(circle at 60% 60%, rgba(0, 0, 0, 1) 42%, rgba(0, 0, 0, 0) 92%);
            mask-image: radial-gradient(circle at 60% 60%, rgba(0, 0, 0, 1) 42%, rgba(0, 0, 0, 0) 92%);
        }
        .cc-pass-top {
            position: relative;
            z-index: 1;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            margin-bottom: 14px;
        }
        .cc-school-brand {
            display: flex;
            align-items: center;
            gap: 9px;
            min-width: 0;
            flex: 1;
        }
        .cc-crest {
            width: 32px;
            height: 32px;
            border-radius: 9px;
            background: rgba(255, 255, 255, 0.16);
            border: 1px solid rgba(255, 255, 255, 0.24);
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            overflow: hidden;
            backdrop-filter: blur(6px);
        }
        .cc-crest.is-img {
            padding: 2px;
            background: rgba(255, 255, 255, 0.14);
        }
        .cc-crest-img {
            width: 100%;
            height: 100%;
            object-fit: cover;
            border-radius: 6px;
            display: block;
        }
        .cc-school-text {
            display: flex;
            flex-direction: column;
            min-width: 0;
            gap: 1px;
        }
        .cc-school-cn {
            font-size: 13px;
            font-weight: 700;
            letter-spacing: 0.2px;
            color: #ffffff;
            line-height: 1.2;
        }
        .cc-school-en {
            font-size: 8.5px;
            font-weight: 600;
            letter-spacing: 0.65px;
            color: rgba(255, 255, 255, 0.74);
            text-transform: uppercase;
            line-height: 1.2;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .cc-pass-badge {
            font-size: 10.5px;
            font-weight: 700;
            letter-spacing: 0.3px;
            padding: 4px 9px;
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.18);
            border: 1px solid rgba(255, 255, 255, 0.28);
            color: #ffffff;
            white-space: nowrap;
            flex-shrink: 0;
            display: inline-flex;
            align-items: center;
            gap: 4px;
            line-height: 1.2;
        }
        button.cc-pass-badge {
            cursor: pointer;
            font-family: inherit;
            transition: background 0.16s ease, transform 0.14s ease;
        }
        button.cc-pass-badge:hover {
            background: rgba(255, 255, 255, 0.26);
        }
        button.cc-pass-badge:active {
            transform: scale(0.95);
        }
        .cc-badge-swap {
            font-size: 9.5px;
            opacity: 0.85;
        }

        .cc-pass-middle {
            position: relative;
            z-index: 1;
            display: flex;
            align-items: center;
            gap: 12px;
            margin-bottom: 13px;
        }
        .cc-avatar-wrap {
            width: 56px;
            height: 56px;
            border-radius: 14px;
            overflow: hidden;
            background: rgba(255, 255, 255, 0.18);
            border: 1.5px solid rgba(255, 255, 255, 0.42);
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.22);
            flex-shrink: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 21px;
            font-weight: 700;
            color: #ffffff;
        }
        .cc-avatar-wrap .npc-avatar {
            width: 100% !important;
            height: 100% !important;
            border-radius: 0 !important;
            border: none !important;
            margin: 0 !important;
            background-size: cover !important;
            background-position: center center !important;
            font-size: 21px !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
        }
        .cc-avatar-wrap img,
        .cc-avatar-wrap .npc-avatar img {
            width: 100% !important;
            height: 100% !important;
            object-fit: cover !important;
            object-position: center top !important;
            display: block !important;
            border-radius: 0 !important;
        }
        .cc-holder-info {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 4px;
        }
        .cc-holder-name {
            font-size: 16.5px;
            font-weight: 700;
            letter-spacing: -0.2px;
            color: #ffffff;
            line-height: 1.25;
            white-space: normal;
            word-break: break-word;
        }
        .cc-holder-role {
            font-size: 12px;
            font-weight: 500;
            color: rgba(255, 255, 255, 0.92);
            line-height: 1.35;
            white-space: normal;
            word-break: break-word;
        }
        .cc-holder-meta {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 6px;
            margin-top: 1px;
        }
        .cc-holder-id {
            font-size: 10px;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
            letter-spacing: 0.6px;
            color: rgba(255, 255, 255, 0.72);
        }
        .cc-holder-mvu-tag {
            font-size: 9.5px;
            font-weight: 700;
            padding: 1.5px 6px;
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.18);
            color: #fde68a;
            letter-spacing: 0.2px;
        }

        .cc-pass-footer {
            position: relative;
            z-index: 1;
            padding-top: 10px;
            border-top: 1px solid rgba(255, 255, 255, 0.16);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
        }
        .cc-chip-group {
            display: flex;
            align-items: center;
            gap: 8px;
            min-width: 0;
            flex: 1;
        }
        .cc-ic-chip {
            width: 22px;
            height: 16px;
            border-radius: 4px;
            background: linear-gradient(135deg, #fde68a 0%, #d4af37 55%, #b48a28 100%);
            border: 1px solid rgba(255, 255, 255, 0.35);
            position: relative;
            flex-shrink: 0;
        }
        .cc-ic-chip::after {
            content: '';
            position: absolute;
            inset: 3px;
            border: 1px solid rgba(92, 64, 12, 0.45);
            border-radius: 2px;
        }
        .cc-pass-status-text {
            font-size: 11px;
            font-weight: 600;
            color: rgba(255, 255, 255, 0.92);
            line-height: 1.35;
            white-space: normal;
        }
        .cc-pass-term {
            font-size: 9.5px;
            font-weight: 600;
            color: rgba(255, 255, 255, 0.72);
            white-space: nowrap;
            flex-shrink: 0;
        }

        /* 提示条 */
        .cc-banner {
            display: flex;
            align-items: flex-start;
            gap: 9px;
            padding: 10px 12px;
            border-radius: 13px;
            font-size: 12px;
            line-height: 1.48;
            border: 1px solid transparent;
            flex-shrink: 0;
        }
        .cc-banner.is-warn {
            background: var(--cc-amber-soft);
            border-color: rgba(245, 158, 11, 0.28);
            color: var(--cc-text);
        }
        .cc-banner.is-lock {
            background: var(--cc-surface);
            border-color: var(--cc-border);
            color: var(--cc-sub);
            box-shadow: var(--cc-shadow);
        }
        .cc-banner-icon {
            font-size: 14px;
            line-height: 1.3;
            flex-shrink: 0;
            margin-top: 1px;
        }
        .cc-banner-text strong {
            color: var(--cc-text);
            font-weight: 650;
        }

        /* 分组标题 */
        .cc-section-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 0 4px;
            margin-bottom: -6px;
        }
        .cc-section-title {
            font-size: 12px;
            font-weight: 650;
            color: var(--cc-muted);
            letter-spacing: 0.3px;
        }
        .cc-section-hint {
            font-size: 11px;
            color: var(--cc-muted);
        }

        /* iOS 分段控件：校区选项卡 */
        .cc-campus-seg {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 3px;
            padding: 3px;
            border-radius: 12px;
            background: var(--cc-seg-bg);
            flex-shrink: 0;
        }
        .cc-campus-tab {
            position: relative;
            height: 32px;
            border: none;
            border-radius: 9px;
            background: transparent;
            color: var(--cc-sub);
            font-size: 12px;
            font-weight: 600;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 5px;
            white-space: nowrap;
            padding: 0 6px;
            transition: background 0.18s ease, color 0.18s ease, box-shadow 0.18s ease;
        }
        .cc-campus-tab.is-selected {
            background: var(--cc-surface);
            color: var(--cc-text);
            font-weight: 700;
            box-shadow: 0 1px 4px rgba(15, 23, 42, 0.1);
        }
        .cc-campus-tab:disabled {
            opacity: 0.5;
            cursor: not-allowed;
        }
        .cc-campus-dot {
            width: 6px;
            height: 6px;
            border-radius: 50%;
            flex-shrink: 0;
        }
        .cc-campus-dot.is-us {
            background: var(--cc-stu-accent);
        }
        .cc-campus-dot.is-fas {
            background: var(--cc-fas-accent);
        }
        .cc-campus-dot.is-hp {
            background: var(--cc-hp-accent);
        }

        /* 路线切换卡片 */
        .cc-route-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 10px;
            flex-shrink: 0;
        }
        .cc-route-grid.is-single {
            grid-template-columns: 1fr;
        }
        .cc-route-card {
            position: relative;
            background: var(--cc-surface);
            border: 1.5px solid var(--cc-border);
            border-radius: 16px;
            padding: 13px 12px 12px;
            text-align: left;
            cursor: pointer;
            display: flex;
            flex-direction: column;
            gap: 7px;
            box-shadow: var(--cc-shadow);
            transition: border-color 0.18s ease, transform 0.15s ease, background 0.18s ease, opacity 0.18s ease;
            color: var(--cc-text);
        }
        .cc-route-card:active:not(:disabled) {
            transform: scale(0.97);
        }
        .cc-route-card:disabled {
            opacity: 0.55;
            cursor: not-allowed;
        }
        .cc-route-card.is-active.is-stu {
            border-color: var(--cc-stu-accent);
            background: linear-gradient(180deg, var(--cc-stu-soft) 0%, var(--cc-surface) 70%);
        }
        .cc-route-card.is-active.is-fas {
            border-color: var(--cc-fas-accent);
            background: linear-gradient(180deg, var(--cc-fas-soft) 0%, var(--cc-surface) 70%);
        }
        .cc-route-card.is-active.is-hp {
            border-color: var(--cc-hp-accent);
            background: linear-gradient(180deg, var(--cc-hp-soft) 0%, var(--cc-surface) 72%);
        }
        .cc-route-top {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 6px;
        }
        .cc-route-icon {
            width: 30px;
            height: 30px;
            border-radius: 9px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 14px;
            flex-shrink: 0;
        }
        .cc-route-icon.is-stu {
            background: var(--cc-stu-soft);
            color: var(--cc-stu-accent);
        }
        .cc-route-icon.is-fas {
            background: var(--cc-fas-soft);
            color: var(--cc-fas-accent);
        }
        .cc-route-icon.is-hp {
            background: var(--cc-hp-soft);
            color: var(--cc-hp-accent);
        }
        .cc-route-check {
            font-size: 10.5px;
            font-weight: 700;
            padding: 2px 7px;
            border-radius: 999px;
        }
        .cc-route-check.is-stu {
            background: var(--cc-stu-soft);
            color: var(--cc-stu-accent);
        }
        .cc-route-check.is-fas {
            background: var(--cc-fas-soft);
            color: var(--cc-fas-accent);
        }
        .cc-route-check.is-hp {
            background: var(--cc-hp-soft);
            color: var(--cc-hp-accent);
        }
        .cc-route-name {
            font-size: 14.5px;
            font-weight: 700;
            color: var(--cc-text);
            line-height: 1.25;
        }
        .cc-route-desc {
            font-size: 11px;
            color: var(--cc-sub);
            line-height: 1.4;
        }
        .cc-route-cta {
            margin-top: 2px;
            font-size: 11px;
            font-weight: 650;
            color: var(--cc-accent);
        }
        .cc-route-card.is-hp:not(.is-active) .cc-route-cta {
            color: var(--cc-hp-accent);
        }
        .cc-route-card.is-active .cc-route-cta {
            color: var(--cc-muted);
        }

        /* MVU 总开关卡片（iOS Settings Switch 风格） */
        .cc-mvu-card {
            background: var(--cc-surface);
            border: 1px solid var(--cc-border);
            border-radius: 16px;
            padding: 12px 13px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            box-shadow: var(--cc-shadow);
            flex-shrink: 0;
        }
        .cc-mvu-info {
            display: flex;
            flex-direction: column;
            gap: 3px;
            min-width: 0;
            flex: 1;
        }
        .cc-mvu-title-row {
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .cc-mvu-title {
            font-size: 13.5px;
            font-weight: 700;
            color: var(--cc-text);
        }
        .cc-mvu-desc {
            font-size: 11px;
            color: var(--cc-sub);
            line-height: 1.4;
        }
        .cc-ios-switch {
            position: relative;
            width: 48px;
            height: 28px;
            border-radius: 999px;
            border: none;
            background: var(--cc-switch-off);
            cursor: pointer;
            padding: 0;
            flex-shrink: 0;
            transition: background 0.22s ease, opacity 0.18s ease;
        }
        .cc-ios-switch.is-on {
            background: var(--cc-green);
        }
        .cc-ios-switch:disabled {
            opacity: 0.45;
            cursor: not-allowed;
        }
        .cc-ios-switch-knob {
            position: absolute;
            top: 2px;
            left: 2px;
            width: 24px;
            height: 24px;
            border-radius: 50%;
            background: #ffffff;
            box-shadow: 0 2px 6px rgba(0, 0, 0, 0.22);
            transition: transform 0.22s cubic-bezier(0.2, 0.9, 0.3, 1.05);
            pointer-events: none;
        }
        .cc-ios-switch.is-on .cc-ios-switch-knob {
            transform: translateX(20px);
        }

        /* iOS 设置列表风格：资源状态检视 */
        .cc-list-card {
            background: var(--cc-surface);
            border-radius: 16px;
            border: 1px solid var(--cc-border);
            box-shadow: var(--cc-shadow);
            overflow: hidden;
            flex-shrink: 0;
        }
        .cc-list-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            padding: 11px 13px;
            border-bottom: 1px solid var(--cc-border);
        }
        .cc-list-row:last-child {
            border-bottom: none;
        }
        .cc-row-left {
            display: flex;
            flex-direction: column;
            gap: 2px;
            min-width: 0;
            flex: 1;
        }
        .cc-row-label {
            font-size: 13px;
            font-weight: 600;
            color: var(--cc-text);
        }
        .cc-row-sub {
            font-size: 11px;
            color: var(--cc-sub);
            line-height: 1.35;
        }
        .cc-row-right {
            display: flex;
            align-items: center;
            gap: 6px;
            flex-shrink: 0;
        }
        .cc-pill {
            font-size: 11px;
            font-weight: 650;
            padding: 3px 8px;
            border-radius: 999px;
            white-space: nowrap;
            flex-shrink: 0;
        }
        .cc-pill.is-ok {
            background: var(--cc-green-soft);
            color: var(--cc-green);
        }
        .cc-pill.is-stu {
            background: var(--cc-stu-soft);
            color: var(--cc-stu-accent);
        }
        .cc-pill.is-fas {
            background: var(--cc-fas-soft);
            color: var(--cc-fas-accent);
        }
        .cc-pill.is-hp {
            background: var(--cc-hp-soft);
            color: var(--cc-hp-accent);
        }
        .cc-pill.is-warn {
            background: var(--cc-amber-soft);
            color: var(--cc-amber);
        }
        .cc-pill.is-muted {
            background: var(--cc-surface-soft);
            color: var(--cc-muted);
        }
        .cc-mini-btn {
            border: 1px solid var(--cc-border);
            background: var(--cc-accent-soft);
            color: var(--cc-accent);
            font-size: 11px;
            font-weight: 650;
            padding: 4px 9px;
            border-radius: 999px;
            cursor: pointer;
            white-space: nowrap;
            transition: transform 0.14s ease, opacity 0.14s ease;
        }
        .cc-mini-btn:active:not(:disabled) {
            transform: scale(0.94);
        }
        .cc-mini-btn:disabled {
            opacity: 0.45;
            cursor: not-allowed;
        }

        /* 底部说明 */
        .cc-footnote {
            font-size: 11px;
            line-height: 1.5;
            color: var(--cc-muted);
            padding: 0 4px;
            text-align: center;
            flex-shrink: 0;
        }

        /* 手机内原生 iOS 风格弹窗（二次确认 & 切换完成强提醒） */
        .cc-modal-backdrop {
            position: absolute;
            inset: 0;
            z-index: 40;
            background: rgba(0, 0, 0, 0.42);
            backdrop-filter: blur(4px);
            -webkit-backdrop-filter: blur(4px);
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
            animation: ccFadeIn 0.16s ease;
        }
        @keyframes ccFadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
        }
        .cc-modal-dialog {
            width: 100%;
            max-width: 286px;
            background: var(--cc-modal-bg);
            border: 1px solid var(--cc-border);
            border-radius: 16px;
            overflow: hidden;
            box-shadow: 0 18px 44px rgba(0, 0, 0, 0.34);
            animation: ccPopIn 0.18s cubic-bezier(0.2, 0.9, 0.3, 1.1);
        }
        @keyframes ccPopIn {
            from { opacity: 0; transform: scale(0.92); }
            to { opacity: 1; transform: scale(1); }
        }
        .cc-modal-body {
            padding: 18px 16px 15px;
            text-align: center;
        }
        .cc-modal-icon {
            width: 38px;
            height: 38px;
            border-radius: 12px;
            margin: 0 auto 10px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 18px;
        }
        .cc-modal-icon.is-warn {
            background: var(--cc-amber-soft);
            color: var(--cc-amber);
        }
        .cc-modal-icon.is-ok {
            background: var(--cc-green-soft);
            color: var(--cc-green);
        }
        .cc-modal-icon.is-err {
            background: var(--cc-red-soft);
            color: var(--cc-red);
        }
        .cc-modal-title {
            font-size: 15.5px;
            font-weight: 700;
            color: var(--cc-text);
            margin-bottom: 7px;
            line-height: 1.3;
        }
        .cc-modal-desc {
            font-size: 12.5px;
            line-height: 1.55;
            color: var(--cc-sub);
            text-align: left;
        }
        .cc-modal-highlight {
            margin-top: 9px;
            padding: 9px 10px;
            border-radius: 10px;
            background: var(--cc-amber-soft);
            border: 1px solid rgba(245, 158, 11, 0.3);
            color: var(--cc-text);
            font-size: 12px;
            font-weight: 650;
            line-height: 1.48;
            text-align: left;
        }
        .cc-modal-checklist {
            margin: 9px 0 0;
            padding: 0 0 0 15px;
            font-size: 11.5px;
            line-height: 1.5;
            color: var(--cc-sub);
            text-align: left;
        }
        .cc-modal-actions {
            display: flex;
            border-top: 1px solid var(--cc-border);
        }
        .cc-modal-btn {
            flex: 1;
            height: 44px;
            border: none;
            background: transparent;
            font-size: 15px;
            font-weight: 500;
            color: var(--cc-accent);
            cursor: pointer;
            transition: background 0.14s ease;
        }
        .cc-modal-btn:active {
            background: var(--cc-surface-soft);
        }
        .cc-modal-btn + .cc-modal-btn {
            border-left: 1px solid var(--cc-border);
        }
        .cc-modal-btn.is-cancel {
            color: var(--cc-sub);
        }
        .cc-modal-btn.is-primary {
            font-weight: 700;
            color: var(--cc-accent);
        }
        .cc-modal-btn.is-fas {
            font-weight: 700;
            color: var(--cc-fas-accent);
        }
        .cc-modal-btn.is-hp {
            font-weight: 700;
            color: var(--cc-hp-accent);
        }
        .cc-modal-btn.is-danger {
            font-weight: 700;
            color: var(--cc-red);
        }

        /* [InitVar] 初始变量编辑器抽屉（全屏 iOS Sheet 风格） */
        .cc-editor-sheet {
            position: absolute;
            inset: 0;
            z-index: 45;
            background: var(--cc-bg);
            display: flex;
            flex-direction: column;
            animation: ccSlideUp 0.2s cubic-bezier(0.2, 0.9, 0.3, 1);
        }
        @keyframes ccSlideUp {
            from { opacity: 0; transform: translateY(16px); }
            to { opacity: 1; transform: translateY(0); }
        }
        .cc-editor-bar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 10px 14px;
            background: var(--cc-surface);
            border-bottom: 1px solid var(--cc-border);
            flex-shrink: 0;
        }
        .cc-editor-bar-btn {
            border: none;
            background: transparent;
            font-size: 14px;
            font-weight: 600;
            color: var(--cc-sub);
            cursor: pointer;
            padding: 4px 2px;
        }
        .cc-editor-bar-btn.is-save {
            color: var(--cc-accent);
            font-weight: 700;
        }
        .cc-editor-bar-btn:disabled {
            opacity: 0.45;
            cursor: not-allowed;
        }
        .cc-editor-title {
            font-size: 14.5px;
            font-weight: 700;
            color: var(--cc-text);
        }
        .cc-editor-toolbar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            padding: 8px 14px;
            background: var(--cc-bg);
            flex-shrink: 0;
        }
        .cc-editor-hint {
            font-size: 11px;
            color: var(--cc-sub);
            line-height: 1.35;
        }
        .cc-editor-reset {
            border: 1px solid var(--cc-border);
            background: var(--cc-surface);
            color: var(--cc-text);
            font-size: 11px;
            font-weight: 600;
            padding: 4px 9px;
            border-radius: 999px;
            cursor: pointer;
            white-space: nowrap;
            flex-shrink: 0;
        }
        .cc-editor-reset:active {
            transform: scale(0.95);
        }
        .cc-editor-wrap {
            flex: 1;
            padding: 0 12px 14px;
            display: flex;
            flex-direction: column;
            min-height: 0;
        }
        .cc-editor-textarea {
            flex: 1;
            width: 100%;
            box-sizing: border-box;
            resize: none;
            border: 1px solid var(--cc-border);
            border-radius: 14px;
            background: var(--cc-input-bg);
            color: var(--cc-text);
            padding: 12px;
            font-size: 12px;
            line-height: 1.55;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "PingFang SC", monospace;
            outline: none;
            user-select: text;
            -webkit-user-select: text;
            white-space: pre;
            overflow: auto;
        }
        .cc-editor-textarea:focus {
            border-color: var(--cc-accent);
        }
    `;

    // ================= 7. 工具与环境兼容层 =================
    const createCampusCardApp = (ctx) => {
        const {
            hostWin,
            shadow,
            uiState,
            notifyIsland,
            renderCurrentApp,
            renderAvatarHtml,
            getUserName,
            getCurrentChatKey,
        } = ctx || {};

        // 注入模块样式到 Shadow DOM（若已有旧版本样式则覆盖更新）
        if (shadow) {
            let styleEl = shadow.getElementById('st-phone-app-style-campus-card');
            if (!styleEl) {
                styleEl = document.createElement('style');
                styleEl.id = 'st-phone-app-style-campus-card';
                shadow.appendChild(styleEl);
            }
            styleEl.textContent = STYLE_TEXT;
        }

        const resolveApi = (name) => {
            try { if (typeof globalThis !== 'undefined' && globalThis[name] !== undefined) return globalThis[name]; } catch (e) {}
            try { if (typeof window !== 'undefined' && window[name] !== undefined) return window[name]; } catch (e) {}
            try { if (hostWin && hostWin[name] !== undefined) return hostWin[name]; } catch (e) {}
            try { if (window.parent && window.parent !== window && window.parent[name] !== undefined) return window.parent[name]; } catch (e) {}
            return undefined;
        };

        const unwrapVal = (x) => (Array.isArray(x) ? x[0] : x);

        const escapeHtml = (str) => String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');

        const safeGetChatKey = () => {
            try {
                if (typeof getCurrentChatKey === 'function') return String(getCurrentChatKey() || '');
            } catch (e) {}
            return '';
        };

        const createEmptyStats = () => ({
            stu: { total: 0, enabled: 0 },
            fas: { total: 0, enabled: 0 },
            hp: { total: 0, enabled: 0 },
            mvu: { total: 0, enabled: 0 },
            controlledTotal: 0,
            controlledEnabled: 0,
        });

        // 大小写不敏感匹配单个标签
        const hasTag = (name, tag) => Boolean(name && tag && String(name).toLowerCase().includes(tag.toLowerCase()));

        // 解析路线组合标签（方案 A：白名单并集 + [US] 等价于 [Stu][Fas]）
        // 兼容任意标签顺序与组合，例如 [Stu][HP]、[US]、[MVU][HP]、【属性】[Stu][HP] 等
        const parseRouteTags = (name) => {
            const hasStu = hasTag(name, CONFIG.tagStu);
            const hasFas = hasTag(name, CONFIG.tagFas);
            const hasUs = hasTag(name, CONFIG.tagUs);
            const hasHp = hasTag(name, CONFIG.tagHp);
            const routes = new Set();
            if (hasStu || hasUs) routes.add('stu');
            if (hasFas || hasUs) routes.add('fas');
            if (hasHp) routes.add('hp');
            return {
                controlled: routes.size > 0,
                routes,
                hasStu,
                hasFas,
                hasUs,
                hasHp,
            };
        };

        // 判断名称是否属于 MVU 专属条目/脚本/正则（支持 [mvu_update]、【属性】、[mvu]，英文不区分大小写，中文精确匹配）
        const hasMvuTag = (name) => {
            if (!name) return false;
            const raw = String(name);
            const lower = raw.toLowerCase();
            return CONFIG.mvuTags.some((tag) => {
                if (!tag) return false;
                return /[a-z]/i.test(tag) ? lower.includes(tag.toLowerCase()) : raw.includes(tag);
            });
        };

        // 递归遍历酒馆助手脚本树（同时支持顶层脚本、顶层文件夹及文件夹内的子脚本）
        const walkScriptTrees = (trees, visitor) => {
            if (!Array.isArray(trees)) return;
            for (const item of trees) {
                if (!item || typeof item !== 'object') continue;
                visitor(item);
                if (item.type === 'folder' && Array.isArray(item.scripts)) {
                    for (const sub of item.scripts) {
                        if (sub && typeof sub === 'object') visitor(sub);
                    }
                }
            }
        };

        // ================= 8. 运行时状态 =================
        let isSwitching = false;
        let isSavingInitVar = false;
        let isSyncing = false;
        let isDestroyed = false;
        let lastSyncedChatKey = '';
        let selfWriteGuardUntil = 0;
        const mvuCleanups = [];

        const state = {
            checked: false,
            supported: false,
            unsupportedReason: '',
            activeRoute: 'stu',          // 当前世界书/资源所处线路 ('stu' | 'fas' | 'hp')
            selectedCampus: 'us',        // 校区选项卡当前选中的标签 ('us' | 'hp')
            hasUsCampus: false,          // 当前角色卡是否包含美高路线资源
            hasHpCampus: false,          // 当前角色卡是否包含霍格沃茨路线资源
            mvuEnabled: true,            // MVU 变量系统总开关状态（true=开启，false=完全关闭纯剧情模式）
            saveRoute: null,             // 当前存档已绑定的线路 ('stu' | 'fas' | 'hp' | null)
            saveMvuEnabled: null,        // 当前存档记录的 MVU 开关状态 (true | false | null)
            saveHasStatData: false,      // 当前存档是否已初始化 MVU stat_data
            saveRoleDetail: '',          // 从当前存档 stat_data 读取到的具体职务/社交阶层/学院档案
            saveHouse: '未分院',          // 当前生效的霍格沃茨学院（MVU 实时值优先，未分院/纯剧情时回退手动值）
            saveHouseSource: 'default',  // 'mvu' | 'manual' | 'default'
            manualHpHouse: '',           // 玩家手动选择的霍格沃茨学院（存入 chatVars._card_hp_house）
            wbNames: [],
            wbStats: createEmptyStats(),
            regexStats: createEmptyStats(),
            scriptStats: createEmptyStats(),
            initVarFound: false,
            initVarEnabled: false,
            initVarRoute: 'unknown',     // 'stu' | 'fas' | 'hp' | 'unknown'
            initVarContent: '',          // 世界书 [InitVar] 条目的当前实时正文
            initVarCustomized: false,    // 当前 [InitVar] 是否经过玩家手动编辑
            scriptApiAvailable: false,
            pendingNewChatNotice: false, // 刚切换完，等待玩家重开新存档
            modal: null,                 // { type: 'confirm-route' | 'confirm-mvu' | 'done' | 'error', targetRoute?, targetMvu?, title, desc, highlight?, items? }
            editorOpen: false,           // [InitVar] 初始变量编辑页是否打开
            editorDraft: '',             // 编辑器草稿文本
        };

        const safeRerender = () => {
            if (isDestroyed) return;
            if (uiState && uiState.isPhoneOpen && uiState.currentApp === APP_ID && typeof renderCurrentApp === 'function') {
                renderCurrentApp();
            }
        };

        // 从 [InitVar] 文本特征识别路线（必须优先检测 HP，避免与美高学生线的「放纵度」冲突）
        const detectRouteFromInitVarText = (text) => {
            const content = String(text || '');
            if (!content.trim()) return 'unknown';
            if (
                content.includes('学院杯总分') ||
                content.includes('校园档案') ||
                content.includes('金加隆') ||
                content.includes('霍格沃茨') ||
                content.includes('格兰芬多')
            ) {
                return 'hp';
            }
            if (
                content.includes('教师手册') ||
                content.includes('越界度') ||
                content.includes('职位层级') ||
                content.includes('指导职务')
            ) {
                return 'fas';
            }
            if (
                content.includes('学生手册') ||
                content.includes('社交阶层') ||
                content.includes('社团:') ||
                content.includes('放纵度')
            ) {
                return 'stu';
            }
            return 'unknown';
        };

        // 从存档 stat_data 识别路线与身份明细（兼容 MVU unwrapVal 数组封装，优先检测 HP）
        const detectRouteFromStatData = (statData) => {
            if (!statData || typeof statData !== 'object') return { route: null, detail: '', house: '' };
            const world = (statData.世界 && typeof statData.世界 === 'object') ? statData.世界 : {};
            const protag = statData.主角;
            if (!protag || typeof protag !== 'object') return { route: null, detail: '', house: '' };
            const base = protag.基础属性 || {};
            const campus = protag.校园状态 || {};
            const profile = protag.校园档案 || {};

            if (
                Object.prototype.hasOwnProperty.call(world, '学院杯总分') ||
                Object.prototype.hasOwnProperty.call(protag, '校园档案') ||
                Object.prototype.hasOwnProperty.call(base, '金加隆')
            ) {
                const rawHouse = String(unwrapVal(profile.学院) ?? '').trim();
                const house = isValidHpHouse(rawHouse) ? rawHouse : '';
                const grade = String(unwrapVal(profile.年级) ?? '').trim();
                const rawDuty = String(unwrapVal(profile.职务) ?? '').trim();
                const duty = (rawDuty && rawDuty !== '无') ? rawDuty : '';
                const detail = [house, grade, duty].filter(Boolean).join(' · ');
                return { route: 'hp', detail, house };
            }

            if (
                Object.prototype.hasOwnProperty.call(base, '越界度') ||
                Object.prototype.hasOwnProperty.call(campus, '职位层级') ||
                Object.prototype.hasOwnProperty.call(campus, '职业声誉') ||
                Object.prototype.hasOwnProperty.call(protag, '指导职务')
            ) {
                const tier = String(unwrapVal(campus.职位层级) ?? '').trim();
                const role = String(unwrapVal(campus.具体职务) ?? '').trim();
                const job = [tier, role].filter(Boolean).join(' · ');
                return { route: 'fas', detail: job, house: '' };
            }

            if (
                Object.prototype.hasOwnProperty.call(base, '放纵度') ||
                Object.prototype.hasOwnProperty.call(base, '力量') ||
                Object.prototype.hasOwnProperty.call(campus, '社交阶层') ||
                Object.prototype.hasOwnProperty.call(protag, '社团')
            ) {
                const tier = String(unwrapVal(campus.社交阶层) ?? '').trim();
                return { route: 'stu', detail: tier ? `社交阶层：${tier}` : '', house: '' };
            }

            return { route: null, detail: '', house: '' };
        };

        // 获取当前聊天最新楼层的 message_id（用于读取分院后的实时 MVU stat_data）
        const getLatestMessageId = () => {
            const th = resolveApi('TavernHelper');
            const getLastFn = resolveApi('getLastMessageId') || (th && th.getLastMessageId);
            if (typeof getLastFn === 'function') {
                try {
                    const id = Number(getLastFn());
                    if (Number.isInteger(id) && id >= 0) return id;
                } catch (e) {}
            }
            const st = resolveApi('SillyTavern');
            try {
                if (st && typeof st.getContext === 'function') {
                    const ctxObj = st.getContext();
                    if (ctxObj && Array.isArray(ctxObj.chat) && ctxObj.chat.length > 0) {
                        return ctxObj.chat.length - 1;
                    }
                }
            } catch (e) {}
            try {
                const chatArr = resolveApi('chat');
                if (Array.isArray(chatArr) && chatArr.length > 0) {
                    return chatArr.length - 1;
                }
            } catch (e) {}
            return null;
        };

        // 对齐 HP 状态栏的 stat_data 读取链：优先最新楼层 Mvu/message 变量，再回退 chat / all / msg0
        const getLatestStatData = () => {
            const th = resolveApi('TavernHelper');
            const mvu = resolveApi('Mvu');
            const getVarsFn = resolveApi('getVariables') || (th && th.getVariables);
            const getAllVarsFn = resolveApi('getAllVariables') || (th && th.getAllVariables);

            const lastMsgId = getLatestMessageId();
            if (lastMsgId !== null && lastMsgId >= 0) {
                const minScan = Math.max(0, lastMsgId - 6);
                for (let mid = lastMsgId; mid >= minScan; mid--) {
                    if (mvu && typeof mvu.getMvuData === 'function') {
                        try {
                            const md = mvu.getMvuData({ type: 'message', message_id: mid });
                            if (md && md.stat_data && typeof md.stat_data === 'object') {
                                return md.stat_data;
                            }
                        } catch (e) {}
                    }
                    if (typeof getVarsFn === 'function') {
                        try {
                            const mv = getVarsFn({ type: 'message', message_id: mid });
                            if (mv && mv.stat_data && typeof mv.stat_data === 'object') {
                                return mv.stat_data;
                            }
                        } catch (e) {}
                    }
                }
            }

            if (typeof getVarsFn === 'function') {
                try {
                    const chatVars = getVarsFn({ type: 'chat' });
                    if (chatVars && chatVars.stat_data && typeof chatVars.stat_data === 'object') {
                        return chatVars.stat_data;
                    }
                } catch (e) {}
            }

            if (typeof getAllVarsFn === 'function') {
                try {
                    const allVars = getAllVarsFn();
                    if (allVars && allVars.stat_data && typeof allVars.stat_data === 'object') {
                        return allVars.stat_data;
                    }
                } catch (e) {}
            }

            if (typeof getVarsFn === 'function') {
                try {
                    const msg0Vars = getVarsFn({ type: 'message', message_id: 0 });
                    if (msg0Vars && msg0Vars.stat_data && typeof msg0Vars.stat_data === 'object') {
                        return msg0Vars.stat_data;
                    }
                } catch (e) {}
            }

            return null;
        };

        const getCharBoundWorldbooks = () => {
            const getWbNamesFn = resolveApi('getCharWorldbookNames');
            if (typeof getWbNamesFn !== 'function') return [];
            try {
                const wbNames = getWbNamesFn('current');
                if (!wbNames) return [];
                return [wbNames.primary, ...(Array.isArray(wbNames.additional) ? wbNames.additional : [])].filter(Boolean);
            } catch (e) {
                return [];
            }
        };

        const readSaveRouteInfo = () => {
            const th = resolveApi('TavernHelper');
            const getVarsFn = resolveApi('getVariables') || (th && th.getVariables);
            let explicitRoute = null;
            let explicitMvuOff = null;
            let manualHpHouse = '';
            let statRoute = null;
            let roleDetail = '';
            let statHouse = '';
            let hasStatData = false;

            if (typeof getVarsFn === 'function') {
                try {
                    const chatVars = getVarsFn({ type: 'chat' }) || {};
                    if (isValidRoute(chatVars._card_route)) {
                        explicitRoute = chatVars._card_route;
                    }
                    if (typeof chatVars._card_mvu_off === 'boolean') {
                        explicitMvuOff = chatVars._card_mvu_off;
                    }
                    if (typeof chatVars._card_hp_house === 'string' && isValidHpHouse(chatVars._card_hp_house)) {
                        manualHpHouse = chatVars._card_hp_house;
                    }
                } catch (e) {}
            }

            const latestStatData = getLatestStatData();
            if (latestStatData && typeof latestStatData === 'object') {
                const detected = detectRouteFromStatData(latestStatData);
                if (detected.route) {
                    statRoute = detected.route;
                    roleDetail = detected.detail;
                    statHouse = detected.house;
                    hasStatData = true;
                }
            }

            const saveMvuEnabled = explicitMvuOff !== null
                ? !explicitMvuOff
                : (hasStatData ? true : null);

            // 学院判定优先级：MVU 已分院结果 > 玩家手动选择的学院 > 默认「未分院」
            let effectiveHouse = '未分院';
            let houseSource = 'default';
            if (statRoute === 'hp' && HP_SORTED_HOUSES.has(statHouse) && saveMvuEnabled !== false) {
                effectiveHouse = statHouse;
                houseSource = 'mvu';
            } else if (manualHpHouse && isValidHpHouse(manualHpHouse)) {
                effectiveHouse = manualHpHouse;
                houseSource = 'manual';
            }

            return {
                explicitRoute,
                explicitMvuOff,
                manualHpHouse,
                statRoute,
                saveRoute: statRoute || explicitRoute || null,
                saveMvuEnabled,
                roleDetail,
                house: effectiveHouse,
                houseSource,
                hasStatData,
            };
        };

        const refreshSaveStateOnly = () => {
            if (!state.supported || isDestroyed) return;
            const saveInfo = readSaveRouteInfo();
            const changed = (
                state.saveRoute !== saveInfo.saveRoute ||
                state.saveMvuEnabled !== saveInfo.saveMvuEnabled ||
                state.saveHasStatData !== saveInfo.hasStatData ||
                state.saveRoleDetail !== (saveInfo.roleDetail || '') ||
                state.saveHouse !== saveInfo.house ||
                state.saveHouseSource !== saveInfo.houseSource ||
                state.manualHpHouse !== saveInfo.manualHpHouse
            );
            state.saveRoute = saveInfo.saveRoute;
            state.saveMvuEnabled = saveInfo.saveMvuEnabled;
            state.saveHasStatData = saveInfo.hasStatData;
            state.saveRoleDetail = saveInfo.roleDetail || '';
            state.saveHouse = saveInfo.house;
            state.saveHouseSource = saveInfo.houseSource;
            state.manualHpHouse = saveInfo.manualHpHouse;
            if (changed) safeRerender();
        };

        // 霍格沃茨卡面右上角手动切换学院（MVU 已分院时提示自动同步；纯剧情或未分院时可自由轮换并持久化到当前存档）
        const cycleManualHpHouse = async () => {
            if (!state.supported || state.activeRoute !== 'hp' || isSwitching) return;
            if (state.saveHouseSource === 'mvu' && state.mvuEnabled && HP_SORTED_HOUSES.has(state.saveHouse)) {
                if (typeof notifyIsland === 'function') {
                    notifyIsland(`🪪 当前学院已由 MVU 自动同步（${state.saveHouse}）`);
                }
                return;
            }
            const curHouse = isValidHpHouse(state.saveHouse) ? state.saveHouse : '未分院';
            const idx = HP_HOUSE_ORDER.indexOf(curHouse);
            const nextHouse = HP_HOUSE_ORDER[(idx + 1) % HP_HOUSE_ORDER.length];

            state.manualHpHouse = nextHouse;
            state.saveHouse = nextHouse;
            state.saveHouseSource = nextHouse === '未分院' ? 'default' : 'manual';
            safeRerender();

            const assignVarsFn = resolveApi('insertOrAssignVariables');
            if (typeof assignVarsFn === 'function') {
                try {
                    await assignVarsFn({ _card_hp_house: nextHouse }, { type: 'chat' });
                } catch (e) {}
            }
            if (typeof notifyIsland === 'function') {
                notifyIsland(`🪪 霍格沃茨卡面已切换为「${nextHouse}」`);
            }
        };

        // 计算某条目在目标 (route, mvuEnabled) 下的期望开关状态（返回 true/false，不相关条目返回 null）
        // 规则：组合标签白名单并集 × MVU 正交开关
        const desiredWorldbookEnabled = (entryName, route, mvuEnabled) => {
            if (!entryName) return null;
            const tagInfo = parseRouteTags(entryName);
            const isMvu = hasMvuTag(entryName);

            if (!mvuEnabled && isMvu) {
                return false;
            }
            if (tagInfo.controlled) {
                return tagInfo.routes.has(route);
            }
            if (isMvu) {
                return Boolean(mvuEnabled);
            }
            return null;
        };

        const desiredScriptEnabled = (scriptName, route, mvuEnabled) => {
            if (!scriptName) return null;
            const tagInfo = parseRouteTags(scriptName);
            const isMvu = hasMvuTag(scriptName);

            if (!mvuEnabled && (tagInfo.controlled || isMvu)) {
                return false;
            }
            if (tagInfo.controlled) {
                return tagInfo.routes.has(route);
            }
            if (isMvu) {
                return Boolean(mvuEnabled);
            }
            return null;
        };

        const desiredRegexEnabled = (regexName, route, mvuEnabled) => {
            if (!regexName) return null;
            const tagInfo = parseRouteTags(regexName);
            const isMvu = hasMvuTag(regexName);

            if (!mvuEnabled && isMvu) {
                return false;
            }
            if (tagInfo.controlled) {
                return tagInfo.routes.has(route);
            }
            if (isMvu) {
                return Boolean(mvuEnabled);
            }
            return null;
        };

        const recordItemStat = (stats, itemName, enabled, { treatControlledAsMvu = false } = {}) => {
            const tagInfo = parseRouteTags(itemName);
            const isMvu = hasMvuTag(itemName);
            if (isMvu || (treatControlledAsMvu && tagInfo.controlled)) {
                stats.mvu.total++;
                if (enabled) stats.mvu.enabled++;
            }
            if (tagInfo.controlled) {
                stats.controlledTotal++;
                if (enabled) stats.controlledEnabled++;
                for (const r of tagInfo.routes) {
                    if (stats[r]) {
                        stats[r].total++;
                        if (enabled) stats[r].enabled++;
                    }
                }
            }
        };

        // 检视当前角色卡的世界书、[InitVar]、角色局部正则、角色助手脚本、MVU 状态与存档状态（纯只读）
        const inspectEnvironment = async ({ syncCampusTab = false } = {}) => {
            const allWbs = getCharBoundWorldbooks();
            state.wbNames = allWbs;

            const wbStats = createEmptyStats();
            const regexStats = createEmptyStats();
            const scriptStats = createEmptyStats();

            let initVarFound = false;
            let initVarEnabled = false;
            let initVarRoute = 'unknown';
            let initVarContent = '';

            const initVarKey = CONFIG.initVarTag.toLowerCase();
            const getWbFn = resolveApi('getWorldbook');

            if (typeof getWbFn === 'function') {
                for (const wbName of allWbs) {
                    try {
                        const entries = await getWbFn(wbName);
                        if (!Array.isArray(entries)) continue;
                        for (const entry of entries) {
                            if (!entry || !entry.name) continue;
                            if (entry.name.toLowerCase().includes(initVarKey)) {
                                initVarFound = true;
                                initVarEnabled = Boolean(entry.enabled);
                                initVarContent = typeof entry.content === 'string' ? entry.content : '';
                                initVarRoute = detectRouteFromInitVarText(initVarContent);
                                continue;
                            }
                            recordItemStat(wbStats, entry.name, Boolean(entry.enabled));
                        }
                    } catch (e) {
                        console.warn('[校园卡] 读取世界书失败:', wbName, e);
                    }
                }
            }

            // 读取角色局部正则统计
            const getRegexFn = resolveApi('getTavernRegexes') || resolveApi('getRegexes');
            if (typeof getRegexFn === 'function') {
                try {
                    const regexes = await getRegexFn({ scope: 'character' });
                    if (Array.isArray(regexes)) {
                        for (const r of regexes) {
                            if (!r || !r.script_name) continue;
                            recordItemStat(regexStats, r.script_name, Boolean(r.enabled));
                        }
                    }
                } catch (e) {
                    console.warn('[校园卡] 读取角色局部正则失败:', e);
                }
            }

            // 读取角色酒馆助手脚本统计 (getScriptTrees({ type: 'character' }))
            const getScriptTreesFn = resolveApi('getScriptTrees');
            const updateScriptTreesFn = resolveApi('updateScriptTreesWith');
            state.scriptApiAvailable = typeof getScriptTreesFn === 'function' && typeof updateScriptTreesFn === 'function';

            if (typeof getScriptTreesFn === 'function') {
                try {
                    const scriptTrees = await getScriptTreesFn({ type: 'character' });
                    walkScriptTrees(scriptTrees, (item) => {
                        if (!item.name) return;
                        recordItemStat(scriptStats, item.name, Boolean(item.enabled), { treatControlledAsMvu: true });
                    });
                } catch (e) {
                    console.warn('[校园卡] 读取角色助手脚本失败:', e);
                }
            }

            state.wbStats = wbStats;
            state.regexStats = regexStats;
            state.scriptStats = scriptStats;
            state.initVarFound = initVarFound;
            state.initVarEnabled = initVarEnabled;
            state.initVarRoute = initVarRoute;
            state.initVarContent = initVarContent;
            state.initVarCustomized = initVarFound
                && initVarContent !== INIT_VAR_STU
                && initVarContent !== INIT_VAR_FAS
                && initVarContent !== INIT_VAR_HP;

            // 防误伤判定：当前角色绑定世界书中必须包含 [Stu] / [Fas] / [US] / [HP] 任意路线条目
            const isSupported = wbStats.controlledTotal > 0;
            state.supported = isSupported;
            state.checked = true;

            const hasUsCampus = (
                wbStats.stu.total + wbStats.fas.total +
                scriptStats.stu.total + scriptStats.fas.total +
                regexStats.stu.total + regexStats.fas.total
            ) > 0;
            const hasHpCampus = (
                wbStats.hp.total + scriptStats.hp.total + regexStats.hp.total
            ) > 0;
            state.hasUsCampus = hasUsCampus;
            state.hasHpCampus = hasHpCampus;

            if (!isSupported) {
                state.unsupportedReason = allWbs.length === 0
                    ? '当前角色卡未绑定世界书，已自动锁定防误改。'
                    : '当前角色卡的世界书中未检测到 [Stu] / [Fas] / [US] / [HP] 路线条目，已自动锁定防误改。';
                return state;
            }

            state.unsupportedReason = '';

            // 推断当前世界书实际启用的线路
            let resourceRoute = hasUsCampus ? 'stu' : 'hp';
            if (isValidRoute(initVarRoute)) {
                resourceRoute = initVarRoute;
            } else {
                let bestRoute = resourceRoute;
                let bestScore = -1;
                for (const rId of ROUTE_IDS) {
                    const st = wbStats[rId];
                    if (st.total === 0) continue;
                    const ratio = st.enabled / st.total;
                    const score = ratio * 1000 + st.enabled;
                    if (score > bestScore) {
                        bestScore = score;
                        bestRoute = rId;
                    }
                }
                resourceRoute = bestRoute;
            }
            state.activeRoute = resourceRoute;

            // 校正校区选项卡状态
            const activeCampus = ROUTES[resourceRoute].campus;
            if (syncCampusTab) {
                state.selectedCampus = activeCampus;
            } else if (state.selectedCampus === 'us' && !hasUsCampus && hasHpCampus) {
                state.selectedCampus = 'hp';
            } else if (state.selectedCampus === 'hp' && !hasHpCampus && hasUsCampus) {
                state.selectedCampus = 'us';
            }

            // 推断当前 MVU 是否开启（只要 MVU 世界书条目或 MVU 角色脚本存在且全部处于关闭状态，则视为已关闭）
            const totalMvuItems = wbStats.mvu.total + scriptStats.mvu.total;
            const enabledMvuItems = wbStats.mvu.enabled + scriptStats.mvu.enabled;
            state.mvuEnabled = totalMvuItems > 0 ? enabledMvuItems > 0 : true;

            const saveInfo = readSaveRouteInfo();
            state.saveRoute = saveInfo.saveRoute;
            state.saveMvuEnabled = saveInfo.saveMvuEnabled;
            state.saveHasStatData = saveInfo.hasStatData;
            state.saveRoleDetail = saveInfo.roleDetail || '';
            state.saveHouse = saveInfo.house;
            state.saveHouseSource = saveInfo.houseSource;
            state.manualHpHouse = saveInfo.manualHpHouse;

            return state;
        };

        // 同步角色资源：角色助手脚本开关、世界书 [InitVar] 正文、世界书条目开关、角色局部正则开关
        const syncResources = async (route, { forceReplaceInitVar = true, mvuEnabled = true } = {}) => {
            const safeRoute = isValidRoute(route) ? route : 'stu';
            const initVarContent = ROUTES[safeRoute].initVar;
            const initVarKey = CONFIG.initVarTag.toLowerCase();

            let didMutate = false;

            // 1. 仅在有差异时批量开关角色酒馆助手脚本 (type: 'character')
            const getScriptTreesFn = resolveApi('getScriptTrees');
            const updateScriptTreesFn = resolveApi('updateScriptTreesWith');
            if (typeof updateScriptTreesFn === 'function') {
                let scriptsNeedUpdate = true;
                if (typeof getScriptTreesFn === 'function') {
                    try {
                        const currentTrees = await getScriptTreesFn({ type: 'character' });
                        scriptsNeedUpdate = false;
                        walkScriptTrees(currentTrees, (item) => {
                            const desired = desiredScriptEnabled(item.name, safeRoute, mvuEnabled);
                            if (desired !== null && Boolean(item.enabled) !== desired) {
                                scriptsNeedUpdate = true;
                            }
                        });
                    } catch (e) {
                        scriptsNeedUpdate = true;
                    }
                }

                if (scriptsNeedUpdate) {
                    selfWriteGuardUntil = Date.now() + 4500;
                    didMutate = true;
                    await updateScriptTreesFn((trees) => {
                        walkScriptTrees(trees, (item) => {
                            const desired = desiredScriptEnabled(item.name, safeRoute, mvuEnabled);
                            if (desired !== null) {
                                item.enabled = desired;
                            }
                        });
                        return trees;
                    }, { type: 'character' });
                }
            }

            // 2. 仅在有差异时替换 [InitVar] 正文（不改开关状态）+ 批量开关世界书条目
            const getWbFn = resolveApi('getWorldbook');
            const updateWbFn = resolveApi('updateWorldbookWith');
            const allWbs = getCharBoundWorldbooks();

            const shouldUpdateInitVarEntry = (entryContent) => {
                if (forceReplaceInitVar) return entryContent !== initVarContent;
                const detected = detectRouteFromInitVarText(entryContent);
                if (detected === safeRoute) return false;
                return entryContent !== initVarContent;
            };

            if (typeof updateWbFn === 'function') {
                for (const wbName of allWbs) {
                    let wbNeedsUpdate = true;
                    if (typeof getWbFn === 'function') {
                        try {
                            const currentEntries = await getWbFn(wbName);
                            if (Array.isArray(currentEntries)) {
                                wbNeedsUpdate = currentEntries.some((entry) => {
                                    if (!entry || !entry.name) return false;
                                    if (entry.name.toLowerCase().includes(initVarKey)) {
                                        return shouldUpdateInitVarEntry(entry.content);
                                    }
                                    const desired = desiredWorldbookEnabled(entry.name, safeRoute, mvuEnabled);
                                    return desired !== null && Boolean(entry.enabled) !== desired;
                                });
                            }
                        } catch (e) {
                            wbNeedsUpdate = true;
                        }
                    }

                    if (!wbNeedsUpdate) continue;

                    selfWriteGuardUntil = Date.now() + 4500;
                    didMutate = true;
                    await updateWbFn(wbName, (entries) => {
                        if (!Array.isArray(entries)) return entries;
                        for (const entry of entries) {
                            if (!entry || !entry.name) continue;

                            if (entry.name.toLowerCase().includes(initVarKey)) {
                                if (shouldUpdateInitVarEntry(entry.content)) {
                                    entry.content = initVarContent;
                                }
                                continue;
                            }

                            const desired = desiredWorldbookEnabled(entry.name, safeRoute, mvuEnabled);
                            if (desired !== null) {
                                entry.enabled = desired;
                            }
                        }
                        return entries;
                    });
                }
            }

            // 3. 仅在有差异时批量开关角色局部正则 (scope: 'character')
            const getRegexFn = resolveApi('getTavernRegexes') || resolveApi('getRegexes');
            const updateRegexFn = resolveApi('updateTavernRegexesWith');
            if (typeof updateRegexFn === 'function') {
                let regexNeedsUpdate = true;
                if (typeof getRegexFn === 'function') {
                    try {
                        const currentRegexes = await getRegexFn({ scope: 'character' });
                        if (Array.isArray(currentRegexes)) {
                            regexNeedsUpdate = currentRegexes.some((r) => {
                                if (!r || !r.script_name) return false;
                                const desired = desiredRegexEnabled(r.script_name, safeRoute, mvuEnabled);
                                return desired !== null && Boolean(r.enabled) !== desired;
                            });
                        }
                    } catch (e) {
                        regexNeedsUpdate = true;
                    }
                }

                if (regexNeedsUpdate) {
                    selfWriteGuardUntil = Date.now() + 4500;
                    didMutate = true;
                    await updateRegexFn((regexes) => {
                        if (!Array.isArray(regexes)) return regexes;
                        for (const r of regexes) {
                            if (!r || !r.script_name) continue;
                            const desired = desiredRegexEnabled(r.script_name, safeRoute, mvuEnabled);
                            if (desired !== null) {
                                r.enabled = desired;
                            }
                        }
                        return regexes;
                    }, { scope: 'character' });
                }
            }

            return didMutate;
        };

        // 保存玩家手动编辑的 [InitVar] 正文到世界书条目（不改开关状态）
        const saveCustomInitVar = async (newContent) => {
            if (isSavingInitVar || !state.supported || !state.initVarFound) return;
            const updateWbFn = resolveApi('updateWorldbookWith');
            if (typeof updateWbFn !== 'function') {
                state.modal = {
                    type: 'error',
                    title: '无法保存初始变量',
                    desc: '未检测到世界书写入接口 (updateWorldbookWith)，请确认酒馆助手已启用。',
                };
                safeRerender();
                return;
            }

            isSavingInitVar = true;
            selfWriteGuardUntil = Date.now() + 4500;
            safeRerender();

            const initVarKey = CONFIG.initVarTag.toLowerCase();
            let savedAny = false;
            try {
                const allWbs = getCharBoundWorldbooks();
                for (const wbName of allWbs) {
                    let foundInWb = false;
                    await updateWbFn(wbName, (entries) => {
                        if (!Array.isArray(entries)) return entries;
                        for (const entry of entries) {
                            if (entry && entry.name && entry.name.toLowerCase().includes(initVarKey)) {
                                entry.content = newContent;
                                foundInWb = true;
                            }
                        }
                        return entries;
                    });
                    if (foundInWb) savedAny = true;
                }

                await inspectEnvironment();
                state.editorOpen = false;
                state.editorDraft = '';

                if (savedAny) {
                    if (typeof notifyIsland === 'function') {
                        notifyIsland('🪪 已保存 [InitVar] 到世界书（重开新存档生效）');
                    }
                    state.modal = {
                        type: 'done',
                        title: '初始变量已保存到世界书',
                        desc: `已将自定义内容写入世界书的 ${CONFIG.initVarTag} 条目正文，并保持其原有开关状态不变。`,
                        highlight: '新修改的初始变量同样需要重开新存档才能生效，不会改变当前存档已有的变量。',
                    };
                } else {
                    state.modal = {
                        type: 'error',
                        title: '未找到 [InitVar] 条目',
                        desc: `在当前角色绑定的世界书中未找到名称包含 ${CONFIG.initVarTag} 的条目，保存未执行。`,
                    };
                }
            } catch (err) {
                console.error('[校园卡] 保存 [InitVar] 失败:', err);
                state.modal = {
                    type: 'error',
                    title: '保存失败',
                    desc: `写入世界书时发生错误：${(err && err.message) ? err.message : '请稍后重试。'}`,
                };
            } finally {
                isSavingInitVar = false;
                safeRerender();
            }
        };

        // 打开/切换存档时的静默自动同步（多存档防串线）
        const syncForCurrentChat = async ({ silent = true, force = false } = {}) => {
            if (isSyncing || isSwitching || isSavingInitVar || isDestroyed) return;

            const chatKey = safeGetChatKey();
            if (!force && Date.now() < selfWriteGuardUntil && chatKey && chatKey === lastSyncedChatKey) {
                return;
            }
            if (!force && chatKey && chatKey === lastSyncedChatKey && state.checked) {
                await inspectEnvironment();
                safeRerender();
                return;
            }

            isSyncing = true;
            try {
                await inspectEnvironment({ syncCampusTab: true });

                if (!state.supported) {
                    state.pendingNewChatNotice = false;
                    lastSyncedChatKey = chatKey;
                    safeRerender();
                    return;
                }

                const saveInfo = readSaveRouteInfo();
                const targetRoute = saveInfo.saveRoute || state.activeRoute || 'stu';
                const targetMvu = saveInfo.saveMvuEnabled !== null ? saveInfo.saveMvuEnabled : state.mvuEnabled;

                if (!saveInfo.explicitRoute && saveInfo.statRoute) {
                    const assignVarsFn = resolveApi('insertOrAssignVariables');
                    if (typeof assignVarsFn === 'function') {
                        try {
                            await assignVarsFn({ _card_route: saveInfo.statRoute }, { type: 'chat' });
                        } catch (e) {}
                    }
                }

                await syncResources(targetRoute, { forceReplaceInitVar: false, mvuEnabled: targetMvu });

                lastSyncedChatKey = chatKey;
                state.pendingNewChatNotice = false;
                await inspectEnvironment({ syncCampusTab: true });

                if (!silent && typeof notifyIsland === 'function') {
                    const routeName = ROUTES[targetRoute].fullName;
                    const mvuText = targetMvu ? '' : '（MVU 已关闭）';
                    notifyIsland(`🪪 已同步至${routeName}${mvuText}`);
                }
            } catch (err) {
                console.warn('[校园卡] 自动同步存档线路失败:', err);
            } finally {
                isSyncing = false;
                safeRerender();
            }
        };

        // 玩家在校园卡中确认切换路线
        const executeRouteSwitch = async (targetRoute) => {
            if (isSwitching || !state.supported || !isValidRoute(targetRoute)) return;
            isSwitching = true;
            state.modal = null;
            selfWriteGuardUntil = Date.now() + 5000;
            safeRerender();

            const targetCfg = ROUTES[targetRoute];
            const keepMvu = state.mvuEnabled;
            try {
                await syncResources(targetRoute, { forceReplaceInitVar: true, mvuEnabled: keepMvu });
                const saveInfo = readSaveRouteInfo();
                if (!saveInfo.hasStatData) {
                    const assignVarsFn = resolveApi('insertOrAssignVariables');
                    if (typeof assignVarsFn === 'function') {
                        try {
                            await assignVarsFn({ _card_route: targetRoute, _card_mvu_off: !keepMvu }, { type: 'chat' });
                        } catch (e) {}
                    }
                }

                lastSyncedChatKey = safeGetChatKey();
                await inspectEnvironment({ syncCampusTab: true });
                state.activeRoute = targetRoute;
                state.selectedCampus = targetCfg.campus;
                state.pendingNewChatNotice = true;

                state.modal = {
                    type: 'done',
                    targetRoute,
                    title: `已切换为${targetCfg.fullName}`,
                    desc: keepMvu
                        ? '角色酒馆助手脚本、世界书条目、[InitVar] 初始变量正文与角色局部正则已全部切换完成。'
                        : '世界书设定、[InitVar] 初始变量正文与角色局部正则已切换完成（当前保持 MVU 关闭的纯剧情模式）。',
                    highlight: '必须重开新存档才能生效！请在酒馆中点击「开始新聊天」开启新存档，当前存档不会生效且不会被修改。',
                };

                if (typeof notifyIsland === 'function') {
                    notifyIsland(`🪪 已切换为${targetCfg.fullName}，请重开新存档`);
                }
            } catch (err) {
                console.error('[校园卡] 切换路线失败:', err);
                state.modal = {
                    type: 'error',
                    title: '切换未能完成',
                    desc: `切换${targetCfg.fullName}时发生错误：${(err && err.message) ? err.message : '请检查酒馆助手与世界书权限后重试。'}`,
                };
            } finally {
                isSwitching = false;
                safeRerender();
            }
        };

        // 玩家在校园卡中确认开启/完全关闭 MVU 变量系统
        const executeMvuToggle = async (targetMvuEnabled) => {
            if (isSwitching || !state.supported) return;
            isSwitching = true;
            state.modal = null;
            selfWriteGuardUntil = Date.now() + 5000;
            safeRerender();

            const route = isValidRoute(state.activeRoute) ? state.activeRoute : 'stu';
            const routeLabel = ROUTES[route].fullName;
            try {
                await syncResources(route, { forceReplaceInitVar: false, mvuEnabled: targetMvuEnabled });

                const assignVarsFn = resolveApi('insertOrAssignVariables');
                if (typeof assignVarsFn === 'function') {
                    try {
                        await assignVarsFn({ _card_mvu_off: !targetMvuEnabled }, { type: 'chat' });
                    } catch (e) {}
                }

                lastSyncedChatKey = safeGetChatKey();
                await inspectEnvironment();
                state.mvuEnabled = targetMvuEnabled;

                state.modal = {
                    type: 'done',
                    title: targetMvuEnabled ? '已开启 MVU 变量系统' : '已完全关闭 MVU 变量系统',
                    desc: targetMvuEnabled
                        ? `已按当前「${routeLabel}」重新开启 [mvu_update]、【属性】世界书条目、角色 MVU 助手脚本及对应正则。`
                        : `已关闭全部 [mvu_update]、【属性】世界书条目、角色 MVU 助手脚本及对应正则，当前保留「${routeLabel}」纯剧情设定。`,
                    highlight: targetMvuEnabled
                        ? '建议点击「开始新聊天」开启新存档，确保初始变量完整生效。'
                        : '后续对话将不再更新或输出 MVU 变量；如需彻底干净的纯剧情体验，建议重开新存档。',
                };

                if (typeof notifyIsland === 'function') {
                    notifyIsland(targetMvuEnabled ? `🪪 已开启 MVU（${routeLabel}）` : '🪪 已关闭 MVU（纯剧情模式）');
                }
            } catch (err) {
                console.error('[校园卡] 切换 MVU 开关失败:', err);
                state.modal = {
                    type: 'error',
                    title: 'MVU 开关操作失败',
                    desc: `操作时发生错误：${(err && err.message) ? err.message : '请检查酒馆助手与世界书权限后重试。'}`,
                };
            } finally {
                isSwitching = false;
                safeRerender();
            }
        };

        const openSwitchConfirmModal = (targetRoute) => {
            if (!state.supported || isSwitching || !isValidRoute(targetRoute)) return;
            const targetCfg = ROUTES[targetRoute];
            state.modal = {
                type: 'confirm-route',
                targetRoute,
                title: `确认切换至${targetCfg.fullName}？`,
                desc: `即将为「${targetCfg.schoolCn}」切换以下四项配置：`,
                items: [
                    state.mvuEnabled
                        ? `角色助手脚本 → 启用 ${targetCfg.tagHint}，关闭其余路线脚本`
                        : '角色助手脚本 → 保持 MVU 关闭状态',
                    `[InitVar] 初始变量正文 → ${targetCfg.fullName}原文（保持原开关状态）`,
                    `绑定世界书 → 启用含 ${targetCfg.tagHint} 的条目（含共通项）并关闭互斥路线${state.mvuEnabled ? '' : '（MVU 保持关闭）'}`,
                    `角色局部正则 → 启用含 ${targetCfg.tagHint} 的条目并关闭互斥路线`,
                ],
                highlight: '重要提醒：切换路线必须重开新存档才能生效，在当前存档中不会生效（当前存档的已有变量不会被改动）。',
            };
            safeRerender();
        };

        const openMvuConfirmModal = (targetMvuEnabled) => {
            if (!state.supported || isSwitching) return;
            const route = isValidRoute(state.activeRoute) ? state.activeRoute : 'stu';
            const routeLabel = ROUTES[route].fullName;
            if (!targetMvuEnabled) {
                state.modal = {
                    type: 'confirm-mvu',
                    targetMvu: false,
                    title: '确认完全关闭 MVU？',
                    desc: '关闭后将进入「纯剧情模式」，同时停用以下 MVU 资源：',
                    items: [
                        '关闭全部角色 MVU 助手脚本（[Stu] / [Fas] / [US] / [HP] / [mvu_update] / 【属性】）',
                        '关闭世界书中含 [mvu_update]、【属性】、[MVU] 的全部条目',
                        '关闭角色局部正则中含 [mvu_update]、【属性】、[MVU] 的条目',
                        `保留「${routeLabel}」纯剧情世界书与小手机功能正常运行`,
                    ],
                    highlight: '提示：如需随时恢复变量玩法，再次打开此开关即可按当前路线自动恢复。',
                };
            } else {
                state.modal = {
                    type: 'confirm-mvu',
                    targetMvu: true,
                    title: '确认重新开启 MVU？',
                    desc: `即将按当前「${routeLabel}」恢复启用 MVU 变量系统：`,
                    items: [
                        `重新开启「${routeLabel}」对应的角色 MVU 助手脚本`,
                        `重新开启「${routeLabel}」及共用的 [mvu_update]、【属性】 世界书条目`,
                        '重新开启对应的 MVU 角色局部正则',
                    ],
                    highlight: '提示：如果当前存档未初始化变量，建议开启后重开新存档以获得完整的初始变量。',
                };
            }
            safeRerender();
        };

        // 订阅 MVU 变量更新事件：分院完成后实时刷新霍格沃茨学院配色与院徽
        const bindMvuHouseListener = () => {
            try {
                const mvu = resolveApi('Mvu');
                const eventOnFn = resolveApi('eventOn');
                const eventOffFn = resolveApi('eventRemoveListener');
                const eventName = mvu && mvu.events && mvu.events.VARIABLE_UPDATE_ENDED;
                if (typeof eventOnFn === 'function' && eventName) {
                    const handler = () => {
                        if (isDestroyed) return;
                        refreshSaveStateOnly();
                    };
                    eventOnFn(eventName, handler);
                    if (typeof eventOffFn === 'function') {
                        mvuCleanups.push(() => {
                            try { eventOffFn(eventName, handler); } catch (e) {}
                        });
                    }
                }
            } catch (e) {}
        };

        // ================= 9. 界面渲染 =================
        const renderUsCrestSvg = () => `
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
                <path d="M12 2.5L4 6V11.8C4 16.9 7.4 20.9 12 22C16.6 20.9 20 16.9 20 11.8V6L12 2.5Z" stroke="rgba(255,255,255,0.92)" stroke-width="1.7" fill="rgba(255,255,255,0.12)"/>
                <path d="M12 7L7.5 9.2L12 11.4L16.5 9.2L12 7Z" fill="#ffffff"/>
                <path d="M9.2 11.1V14C9.2 15.1 10.5 16 12 16C13.5 16 14.8 15.1 14.8 14V11.1L12 12.5L9.2 11.1Z" fill="rgba(255,255,255,0.85)"/>
            </svg>
        `;

        const renderRefreshSvg = () => `
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" aria-hidden="true">
                <path d="M20 12A8 8 0 1 1 17.66 6.34" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                <path d="M20 4V9H15" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
        `;

        const renderAvatarBlock = (userName) => {
            try {
                if (typeof renderAvatarHtml === 'function') {
                    const html = renderAvatarHtml(userName, 'cc-user-avatar');
                    if (html && html.trim()) return html;
                }
            } catch (e) {}
            const initial = (userName || 'W').trim().charAt(0).toUpperCase() || 'W';
            return `<span>${escapeHtml(initial)}</span>`;
        };

        const renderModalHtml = () => {
            const m = state.modal;
            if (!m) return '';

            const iconClass = m.type === 'done' ? 'is-ok' : (m.type === 'error' ? 'is-err' : 'is-warn');
            const iconText = m.type === 'done' ? '✓' : '!';

            const listHtml = Array.isArray(m.items) && m.items.length > 0
                ? `<ul class="cc-modal-checklist">${m.items.map((it) => `<li>${escapeHtml(it)}</li>`).join('')}</ul>`
                : '';

            const highlightHtml = m.highlight
                ? `<div class="cc-modal-highlight">${escapeHtml(m.highlight)}</div>`
                : '';

            let actionsHtml = '<button type="button" class="cc-modal-btn is-primary" data-cc-action="modal-close">我知道了</button>';
            if (m.type === 'confirm-route') {
                const confirmCls = m.targetRoute === 'fas'
                    ? 'is-fas'
                    : (m.targetRoute === 'hp' ? 'is-hp' : 'is-primary');
                actionsHtml = `
                    <button type="button" class="cc-modal-btn is-cancel" data-cc-action="modal-cancel">取消</button>
                    <button type="button" class="cc-modal-btn ${confirmCls}" data-cc-action="modal-confirm-route" data-cc-route="${m.targetRoute}">确认切换</button>
                `;
            } else if (m.type === 'confirm-mvu') {
                const btnCls = m.targetMvu ? 'is-primary' : 'is-danger';
                const btnText = m.targetMvu ? '确认开启' : '确认关闭';
                actionsHtml = `
                    <button type="button" class="cc-modal-btn is-cancel" data-cc-action="modal-cancel">取消</button>
                    <button type="button" class="cc-modal-btn ${btnCls}" data-cc-action="modal-confirm-mvu" data-cc-mvu="${m.targetMvu ? '1' : '0'}">${btnText}</button>
                `;
            }

            return `
                <div class="cc-modal-backdrop" data-cc-action="modal-backdrop">
                    <div class="cc-modal-dialog" role="dialog" aria-modal="true">
                        <div class="cc-modal-body">
                            <div class="cc-modal-icon ${iconClass}">${iconText}</div>
                            <div class="cc-modal-title">${escapeHtml(m.title)}</div>
                            <div class="cc-modal-desc">${escapeHtml(m.desc)}</div>
                            ${listHtml}
                            ${highlightHtml}
                        </div>
                        <div class="cc-modal-actions">
                            ${actionsHtml}
                        </div>
                    </div>
                </div>
            `;
        };

        const renderEditorSheetHtml = () => {
            if (!state.editorOpen) return '';
            const activeCfg = ROUTES[isValidRoute(state.activeRoute) ? state.activeRoute : 'stu'];
            return `
                <div class="cc-editor-sheet" role="dialog" aria-modal="true">
                    <div class="cc-editor-bar">
                        <button type="button" class="cc-editor-bar-btn" data-cc-action="editor-cancel" ${isSavingInitVar ? 'disabled' : ''}>取消</button>
                        <div class="cc-editor-title">编辑 ${CONFIG.initVarTag}</div>
                        <button type="button" class="cc-editor-bar-btn is-save" data-cc-action="editor-save" ${isSavingInitVar ? 'disabled' : ''}>${isSavingInitVar ? '保存中…' : '保存'}</button>
                    </div>
                    <div class="cc-editor-toolbar">
                        <div class="cc-editor-hint">直接保存到世界书 ${CONFIG.initVarTag} 条目（保持原开关状态）</div>
                        <button type="button" class="cc-editor-reset" data-cc-action="editor-reset" ${isSavingInitVar ? 'disabled' : ''}>恢复${activeCfg.shortName}默认</button>
                    </div>
                    <div class="cc-editor-wrap">
                        <textarea class="cc-editor-textarea" id="cc-initvar-textarea" spellcheck="false">${escapeHtml(state.editorDraft)}</textarea>
                    </div>
                </div>
            `;
        };

        const renderRouteCardHtml = (routeId, isSupported, activeRoute) => {
            const cfg = ROUTES[routeId];
            const isActive = isSupported && activeRoute === routeId;
            return `
                <button type="button"
                    class="cc-route-card ${cfg.themeClass} ${isActive ? 'is-active' : ''}"
                    data-cc-action="select-route"
                    data-cc-route="${cfg.id}"
                    ${(!isSupported || isSwitching) ? 'disabled' : ''}>
                    <div class="cc-route-top">
                        <span class="cc-route-icon ${cfg.themeClass}">${cfg.icon}</span>
                        ${isActive ? `<span class="cc-route-check ${cfg.themeClass}">当前配置</span>` : ''}
                    </div>
                    <div class="cc-route-name">${escapeHtml(cfg.name)}</div>
                    <div class="cc-route-desc">${escapeHtml(cfg.desc)}</div>
                    <div class="cc-route-cta">${!isSupported ? '已锁定' : (isActive ? `已选定 ${cfg.tag}` : '点击切换 →')}</div>
                </button>
            `;
        };

        const formatStatsSummary = (stats) => {
            const parts = [];
            if (state.hasUsCampus) {
                parts.push(`学生 ${stats.stu.enabled}/${stats.stu.total}`);
                parts.push(`教职工 ${stats.fas.enabled}/${stats.fas.total}`);
            }
            if (state.hasHpCampus) {
                parts.push(`HP ${stats.hp.enabled}/${stats.hp.total}`);
            }
            return parts.join(' · ');
        };

        const render = (viewport) => {
            if (!viewport) return;

            const userName = (typeof getUserName === 'function' && getUserName()) || '校园成员';
            const isSupported = state.supported;
            const activeRoute = isValidRoute(state.activeRoute) ? state.activeRoute : 'stu';
            const activeCfg = ROUTES[activeRoute];
            const activeCampus = CAMPUSES[activeCfg.campus];
            const mvuOn = state.mvuEnabled;

            // 霍格沃茨学院动态信息（颜色、院徽、英文副标、手动切换能力）
            const isHpActive = isSupported && activeRoute === 'hp';
            const effectiveHouse = (isHpActive && isValidHpHouse(state.saveHouse)) ? state.saveHouse : '未分院';
            const hpHouseInfo = HP_HOUSES[effectiveHouse] || HP_HOUSES['未分院'];
            const isHpSorted = HP_SORTED_HOUSES.has(effectiveHouse);
            const canManualCycleHouse = isHpActive && !(state.saveHouseSource === 'mvu' && mvuOn && isHpSorted);

            let passClass = 'is-locked';
            if (isSupported) {
                passClass = isHpActive ? hpHouseInfo.themeClass : activeCfg.themeClass;
            }

            let badgeText = '已锁定';
            if (isSupported) {
                badgeText = isHpActive ? (isHpSorted ? effectiveHouse : activeCfg.badge) : activeCfg.badge;
            }

            const schoolEnText = (isHpActive && isHpSorted)
                ? `${hpHouseInfo.en} · Hogwarts`
                : activeCfg.schoolEn;

            let holderRole = '当前角色卡未匹配校园路线';
            if (isSupported) {
                if (state.saveRoleDetail && state.saveRoute === activeRoute) {
                    holderRole = `${activeCfg.baseRole} · ${state.saveRoleDetail}`;
                } else if (isHpActive && isHpSorted) {
                    holderRole = `${activeCfg.baseRole} · ${effectiveHouse}`;
                } else {
                    holderRole = activeCfg.baseRole;
                }
            }

            const cardNo = !isSupported ? 'NO. ---- ---- ----' : activeCfg.cardNo;
            const headerSubtitle = !isSupported ? 'Campus Digital Pass' : activeCampus.subtitle;

            let passStatusText = '正在检测角色环境…';
            if (state.checked) {
                if (!isSupported) {
                    passStatusText = '已自动锁定 · 防止误改其他角色卡';
                } else if (isSwitching) {
                    passStatusText = '正在同步脚本、世界书与正则…';
                } else if (state.pendingNewChatNotice || (state.saveRoute && state.saveRoute !== activeRoute)) {
                    passStatusText = `${activeCfg.fullName}已就绪 · 请重开新存档生效`;
                } else if (!mvuOn) {
                    passStatusText = `${activeCfg.fullName} · 纯剧情模式（MVU 已关闭）`;
                } else {
                    passStatusText = `${activeCfg.fullName}运行中 · 多存档自动保护`;
                }
            }

            const crestHtml = isHpActive
                ? `<div class="cc-crest is-img"><img class="cc-crest-img" src="${hpHouseInfo.icon}" alt="${escapeHtml(effectiveHouse)}" /></div>`
                : `<div class="cc-crest">${renderUsCrestSvg()}</div>`;

            const watermarkHtml = isHpActive
                ? `<img class="cc-pass-watermark" src="${hpHouseInfo.icon}" alt="" aria-hidden="true" />`
                : '';

            const badgeHtml = isHpActive
                ? `<button type="button" class="cc-pass-badge" data-cc-action="cycle-hp-house" title="${canManualCycleHouse ? '点击手动切换学院配色' : '当前由 MVU 自动同步学院'}">${escapeHtml(badgeText)}${canManualCycleHouse ? '<span class="cc-badge-swap" aria-hidden="true">⇄</span>' : ''}</button>`
                : `<div class="cc-pass-badge">${escapeHtml(badgeText)}</div>`;

            // 顶部提示条
            let bannerHtml = '';
            if (state.checked && !isSupported) {
                bannerHtml = `
                    <div class="cc-banner is-lock">
                        <span class="cc-banner-icon">🔒</span>
                        <div class="cc-banner-text">
                            <strong>已锁定切换功能</strong><br>
                            ${escapeHtml(state.unsupportedReason)}
                        </div>
                    </div>
                `;
            } else if (isSupported && (state.pendingNewChatNotice || (state.saveRoute && state.saveRoute !== activeRoute))) {
                const saveLabel = isValidRoute(state.saveRoute) ? ROUTES[state.saveRoute].fullName : '';
                bannerHtml = `
                    <div class="cc-banner is-warn">
                        <span class="cc-banner-icon">⚠️</span>
                        <div class="cc-banner-text">
                            <strong>请重开新存档使「${escapeHtml(activeCfg.fullName)}」生效</strong><br>
                            ${saveLabel ? `当前存档仍保持「${escapeHtml(saveLabel)}」变量不变，切换路线不会影响当前存档。` : '切换路线必须重开新存档才能生效，在当前存档中不会生效。'}
                        </div>
                    </div>
                `;
            }

            // 校区选项卡与路线卡片区
            const showCampusTabs = !isSupported || (state.hasUsCampus && state.hasHpCampus);
            const displayCampusId = (!isSupported || showCampusTabs)
                ? (state.selectedCampus === 'hp' ? 'hp' : 'us')
                : (state.hasHpCampus ? 'hp' : 'us');
            const displayRoutes = CAMPUSES[displayCampusId].routes;

            const usDotClass = activeRoute === 'fas' ? 'is-fas' : 'is-us';
            const campusTabsHtml = showCampusTabs ? `
                <div class="cc-campus-seg" role="tablist" aria-label="校区切换">
                    <button type="button"
                        class="cc-campus-tab ${displayCampusId === 'us' ? 'is-selected' : ''}"
                        role="tab"
                        aria-selected="${displayCampusId === 'us' ? 'true' : 'false'}"
                        data-cc-action="select-campus"
                        data-cc-campus="us"
                        ${!isSupported ? 'disabled' : ''}>
                        ${isSupported && activeCfg.campus === 'us' ? `<span class="cc-campus-dot ${usDotClass}"></span>` : ''}
                        <span>${escapeHtml(CAMPUSES.us.name)}</span>
                    </button>
                    <button type="button"
                        class="cc-campus-tab ${displayCampusId === 'hp' ? 'is-selected' : ''}"
                        role="tab"
                        aria-selected="${displayCampusId === 'hp' ? 'true' : 'false'}"
                        data-cc-action="select-campus"
                        data-cc-campus="hp"
                        ${!isSupported ? 'disabled' : ''}>
                        ${isSupported && activeCfg.campus === 'hp' ? '<span class="cc-campus-dot is-hp"></span>' : ''}
                        <span>${escapeHtml(CAMPUSES.hp.name)}</span>
                    </button>
                </div>
            ` : '';

            const routeCardsHtml = `
                <div class="cc-route-grid ${displayRoutes.length === 1 ? 'is-single' : ''}">
                    ${displayRoutes.map((rId) => renderRouteCardHtml(rId, isSupported, activeRoute)).join('')}
                </div>
            `;

            // 资源状态检视数据
            const activeScriptStat = state.scriptStats[activeRoute];
            const scriptTotal = state.scriptStats.mvu.total;
            let scriptPillClass = 'is-muted';
            let scriptPillText = '未匹配';
            let scriptSub = '仅作用于角色局部酒馆助手脚本';
            if (isSupported) {
                if (!state.scriptApiAvailable) {
                    scriptPillClass = 'is-warn';
                    scriptPillText = '版本不支持';
                    scriptSub = '请更新酒馆助手以支持 getScriptTrees / updateScriptTreesWith';
                } else if (scriptTotal === 0) {
                    scriptPillClass = 'is-muted';
                    scriptPillText = '无前缀脚本';
                    scriptSub = '未在角色脚本中检测到路线或 MVU 脚本';
                } else if (!mvuOn) {
                    scriptPillClass = 'is-muted';
                    scriptPillText = `已全关 0/${scriptTotal}`;
                    scriptSub = `MVU 已关闭（${formatStatsSummary(state.scriptStats)}）`;
                } else {
                    scriptPillClass = activeCfg.themeClass;
                    scriptPillText = `${activeCfg.tag} ${activeScriptStat.enabled}/${activeScriptStat.total} 开`;
                    scriptSub = `角色助手脚本：${formatStatsSummary(state.scriptStats)}`;
                }
            }

            const initVarRouteCfg = isValidRoute(state.initVarRoute) ? ROUTES[state.initVarRoute] : null;
            const initVarPillClass = !state.initVarFound
                ? 'is-warn'
                : (initVarRouteCfg ? initVarRouteCfg.themeClass : 'is-muted');
            const initVarPillText = !state.initVarFound
                ? '未找到条目'
                : (state.initVarCustomized
                    ? `${initVarRouteCfg ? initVarRouteCfg.shortName : '已'}自定义`
                    : (initVarRouteCfg ? `${initVarRouteCfg.shortName}原文` : '待同步'));
            const initVarSub = !state.initVarFound
                ? `世界书中未检测到含 ${CONFIG.initVarTag} 的条目`
                : `保存于世界书正文，保持原有${state.initVarEnabled ? '开启' : '关闭'}状态`;

            const activeWbStat = state.wbStats[activeRoute];
            const wbPillClass = !isSupported ? 'is-muted' : activeCfg.themeClass;
            const wbPillText = !isSupported
                ? '未匹配'
                : `${activeCfg.tag} ${activeWbStat.enabled}/${activeWbStat.total} 开`;
            const wbSub = !isSupported
                ? '无 [Stu] / [Fas] / [US] / [HP] 路线条目'
                : `${formatStatsSummary(state.wbStats)} · MVU ${state.wbStats.mvu.enabled}/${state.wbStats.mvu.total}`;

            const activeRegexStat = state.regexStats[activeRoute];
            const regexTotal = state.regexStats.controlledTotal;
            const regexPillClass = (!isSupported || regexTotal === 0) ? 'is-muted' : activeCfg.themeClass;
            const regexPillText = !isSupported
                ? '未匹配'
                : (regexTotal === 0 ? '无前缀正则' : `${activeCfg.tag} ${activeRegexStat.enabled}/${activeRegexStat.total} 开`);
            const regexSub = !isSupported
                ? '仅作用于角色局部正则'
                : `角色局部正则：${formatStatsSummary(state.regexStats)}`;

            viewport.innerHTML = `
                <div class="cc-container">
                    <div class="cc-header">
                        <div class="cc-header-left">
                            <div class="cc-title">校园卡</div>
                            <div class="cc-subtitle">${escapeHtml(headerSubtitle)}</div>
                        </div>
                        <button type="button" class="cc-icon-btn ${isSyncing ? 'is-spinning' : ''}" data-cc-action="refresh" title="重新检测并同步当前存档线路">
                            ${renderRefreshSvg()}
                        </button>
                    </div>

                    <div class="cc-body scroll-y">
                        <div class="cc-pass ${passClass}">
                            ${watermarkHtml}
                            <div class="cc-pass-top">
                                <div class="cc-school-brand">
                                    ${crestHtml}
                                    <div class="cc-school-text">
                                        <div class="cc-school-cn">${escapeHtml(activeCfg.schoolCn)}</div>
                                        <div class="cc-school-en">${escapeHtml(schoolEnText)}</div>
                                    </div>
                                </div>
                                ${badgeHtml}
                            </div>

                            <div class="cc-pass-middle">
                                <div class="cc-avatar-wrap">${renderAvatarBlock(userName)}</div>
                                <div class="cc-holder-info">
                                    <div class="cc-holder-name">${escapeHtml(userName)}</div>
                                    <div class="cc-holder-role">${escapeHtml(holderRole)}</div>
                                    <div class="cc-holder-meta">
                                        <span class="cc-holder-id">${escapeHtml(cardNo)}</span>
                                        ${isSupported && !mvuOn ? '<span class="cc-holder-mvu-tag">MVU OFF</span>' : ''}
                                    </div>
                                </div>
                            </div>

                            <div class="cc-pass-footer">
                                <div class="cc-chip-group">
                                    <span class="cc-ic-chip" aria-hidden="true"></span>
                                    <span class="cc-pass-status-text">${escapeHtml(passStatusText)}</span>
                                </div>
                                <span class="cc-pass-term">${escapeHtml(activeCfg.term)}</span>
                            </div>
                        </div>

                        ${bannerHtml}

                        <div class="cc-section-head">
                            <span class="cc-section-title">校区与路线切换</span>
                            <span class="cc-section-hint">切换后需重开新存档</span>
                        </div>

                        ${campusTabsHtml}
                        ${routeCardsHtml}

                        <div class="cc-mvu-card">
                            <div class="cc-mvu-info">
                                <div class="cc-mvu-title-row">
                                    <span class="cc-mvu-title">MVU 变量系统</span>
                                    <span class="cc-pill ${!isSupported ? 'is-muted' : (mvuOn ? 'is-ok' : 'is-warn')}">${!isSupported ? '已锁定' : (mvuOn ? '已开启' : '纯剧情模式')}</span>
                                </div>
                                <div class="cc-mvu-desc">关闭后将停用 [mvu_update]、【属性】世界书条目、角色 MVU 脚本及对应正则</div>
                            </div>
                            <button type="button"
                                class="cc-ios-switch ${mvuOn ? 'is-on' : ''}"
                                role="switch"
                                aria-checked="${mvuOn ? 'true' : 'false'}"
                                data-cc-action="toggle-mvu"
                                ${(!isSupported || isSwitching) ? 'disabled' : ''}>
                                <span class="cc-ios-switch-knob"></span>
                            </button>
                        </div>

                        <div class="cc-section-head">
                            <span class="cc-section-title">角色资源同步状态</span>
                            <span class="cc-section-hint">${isSupported ? '4 项联动' : '未激活'}</span>
                        </div>

                        <div class="cc-list-card">
                            <div class="cc-list-row">
                                <div class="cc-row-left">
                                    <div class="cc-row-label">角色助手脚本</div>
                                    <div class="cc-row-sub">${escapeHtml(scriptSub)}</div>
                                </div>
                                <span class="cc-pill ${scriptPillClass}">${escapeHtml(scriptPillText)}</span>
                            </div>
                            <div class="cc-list-row">
                                <div class="cc-row-left">
                                    <div class="cc-row-label">初始变量 (${CONFIG.initVarTag})</div>
                                    <div class="cc-row-sub">${escapeHtml(initVarSub)}</div>
                                </div>
                                <div class="cc-row-right">
                                    <span class="cc-pill ${initVarPillClass}">${escapeHtml(initVarPillText)}</span>
                                    <button type="button"
                                        class="cc-mini-btn"
                                        data-cc-action="edit-initvar"
                                        ${(!isSupported || !state.initVarFound || isSwitching) ? 'disabled' : ''}>编辑</button>
                                </div>
                            </div>
                            <div class="cc-list-row">
                                <div class="cc-row-left">
                                    <div class="cc-row-label">绑定世界书条目</div>
                                    <div class="cc-row-sub">${escapeHtml(wbSub)}</div>
                                </div>
                                <span class="cc-pill ${wbPillClass}">${escapeHtml(wbPillText)}</span>
                            </div>
                            <div class="cc-list-row">
                                <div class="cc-row-left">
                                    <div class="cc-row-label">角色局部正则</div>
                                    <div class="cc-row-sub">${escapeHtml(regexSub)}</div>
                                </div>
                                <span class="cc-pill ${regexPillClass}">${escapeHtml(regexPillText)}</span>
                            </div>
                        </div>

                        <div class="cc-footnote">
                            支持 [Stu] / [Fas] / [US] / [HP] 组合标签（如 [Stu][HP] 共通）。切换历史存档时会自动静默同步对应线路资源，不会改动已有存档的变量数据。
                        </div>
                    </div>

                    ${renderEditorSheetHtml()}
                    ${renderModalHtml()}
                </div>
            `;

            // 绑定交互事件
            const container = viewport.querySelector('.cc-container');
            if (!container) return;

            const textareaEl = container.querySelector('#cc-initvar-textarea');
            if (textareaEl) {
                textareaEl.addEventListener('input', () => {
                    state.editorDraft = textareaEl.value;
                });
            }

            container.addEventListener('click', (e) => {
                const target = e.target.closest('[data-cc-action]');
                if (!target) return;
                const action = target.getAttribute('data-cc-action');

                if (action === 'refresh') {
                    syncForCurrentChat({ silent: false, force: true });
                    return;
                }
                if (action === 'cycle-hp-house') {
                    cycleManualHpHouse();
                    return;
                }
                if (action === 'select-campus') {
                    const campus = target.getAttribute('data-cc-campus');
                    if ((campus === 'us' || campus === 'hp') && campus !== state.selectedCampus) {
                        state.selectedCampus = campus;
                        safeRerender();
                    }
                    return;
                }
                if (action === 'toggle-mvu') {
                    if (!state.supported || isSwitching) return;
                    openMvuConfirmModal(!state.mvuEnabled);
                    return;
                }
                if (action === 'edit-initvar') {
                    if (!state.supported || !state.initVarFound || isSwitching) return;
                    const curCfg = ROUTES[isValidRoute(state.activeRoute) ? state.activeRoute : 'stu'];
                    state.editorDraft = state.initVarContent || curCfg.initVar;
                    state.editorOpen = true;
                    safeRerender();
                    return;
                }
                if (action === 'editor-cancel') {
                    if (isSavingInitVar) return;
                    state.editorOpen = false;
                    state.editorDraft = '';
                    safeRerender();
                    return;
                }
                if (action === 'editor-reset') {
                    if (isSavingInitVar) return;
                    const curCfg = ROUTES[isValidRoute(state.activeRoute) ? state.activeRoute : 'stu'];
                    state.editorDraft = curCfg.initVar;
                    const ta = container.querySelector('#cc-initvar-textarea');
                    if (ta) ta.value = state.editorDraft;
                    return;
                }
                if (action === 'editor-save') {
                    if (isSavingInitVar) return;
                    const ta = container.querySelector('#cc-initvar-textarea');
                    const contentToSave = ta ? ta.value : state.editorDraft;
                    saveCustomInitVar(contentToSave);
                    return;
                }
                if (action === 'select-route') {
                    const route = target.getAttribute('data-cc-route');
                    if (!isValidRoute(route) || !state.supported || isSwitching) return;
                    if (route === state.activeRoute && !state.pendingNewChatNotice) {
                        if (typeof notifyIsland === 'function') {
                            notifyIsland(`🪪 当前已是${ROUTES[route].fullName}配置`);
                        }
                        return;
                    }
                    openSwitchConfirmModal(route);
                    return;
                }
                if (action === 'modal-cancel' || action === 'modal-close') {
                    state.modal = null;
                    safeRerender();
                    return;
                }
                if (action === 'modal-backdrop') {
                    if (e.target === target && state.modal && mTypeIsDismissible(state.modal.type)) {
                        state.modal = null;
                        safeRerender();
                    }
                    return;
                }
                if (action === 'modal-confirm-route') {
                    const route = target.getAttribute('data-cc-route');
                    if (isValidRoute(route)) {
                        executeRouteSwitch(route);
                    }
                    return;
                }
                if (action === 'modal-confirm-mvu') {
                    const nextMvu = target.getAttribute('data-cc-mvu') === '1';
                    executeMvuToggle(nextMvu);
                }
            });
        };

        const mTypeIsDismissible = (t) => t !== 'confirm-route' && t !== 'confirm-mvu';

        // 订阅 MVU 变量更新并在预加载完成后针对当前存档执行一次静默同步
        bindMvuHouseListener();
        setTimeout(() => {
            syncForCurrentChat({ silent: true });
        }, 0);

        return {
            id: APP_ID,
            render,
            onChatSync: () => {
                if (!state.checked && !isSyncing) {
                    inspectEnvironment().then(() => safeRerender()).catch(() => {});
                } else {
                    refreshSaveStateOnly();
                }
            },
            onChatChanged: () => {
                const nextKey = safeGetChatKey();
                if (Date.now() < selfWriteGuardUntil && nextKey && nextKey === lastSyncedChatKey) {
                    return;
                }
                state.modal = null;
                state.editorOpen = false;
                state.pendingNewChatNotice = false;
                syncForCurrentChat({ silent: true });
            },
            cleanup: () => {
                isDestroyed = true;
                while (mvuCleanups.length > 0) {
                    const fn = mvuCleanups.pop();
                    try { fn(); } catch (e) {}
                }
            },
        };
    };

    const moduleDef = {
        id: APP_ID,
        name: '校园卡',
        styleText: STYLE_TEXT,
        init: createCampusCardApp,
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