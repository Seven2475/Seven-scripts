// ========================================
// 美高世界书管理器v2.6
// ========================================

const WIDGET_ID = 'st-wb-manager-widget';
let WB_NAME = localStorage.getItem('st_wbmgr_wbname') || '-美高生活V2.6';

// ── 初始变量预设文本 ────────────────────────
const PRESET_VARIABLES = {
    student: `世界:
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

社交网络: {}`,
    staff: `世界:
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

社交网络: {}`
};

// ── 条目配置 ──────────────────────────────
const CONFIG_DATA = {
    routes: {
        student: [1, 37, 36, 17, 48],
        staff: [62, 65, 60, 59, 11]
    },
    mvuControl: [12, 9, 10, 27, 19],
    mvuProps: {
        student: { name: '学生配套属性', uids: [37, 36, 17, 8], desc: '37, 36, 17, 8' },
        staff: { name: '教职工配套属性', uids: [60, 59, 66], desc: '60, 59, 66' }
    },
    special: [
        { name: '自动点歌', uids: [53], desc: '每次输出正文时自动点首歌' },
        { name: '校园推送', uids: [24], desc: '每次输出正文附带一个小道消息与系统锐评' },
        { name: '净化', uids: [25, 68, 123, 133], desc: '一键关闭IF线或DLC条目，不论开关作用都是关闭这些条目' }
    ],
    atmosphere: [
        { name: '🚫💊🚬', uids: [50], desc: '限制违禁品' },
        { name: '校园环境更宽松', uids: [119], desc: '' }
    ],
    gameplay: [
        { name: '🔞天体海滩', uids: [132], desc: '搞瑟瑟的，需要再开！' },
        { name: 'SE青春版', uids: [43], desc: '性爱自修室主角体验版' },
        { name: '穿越系统', uids: [136], desc: '穿遇到美高，做任务攒够积分才可以回去' },
        { name: '恶霸线', uids: [126, 130, 131], desc: '未上线，勿开' }
    ],
    characters: {
        male: [
            { name: '梅森', uid: 30, desc: '橄榄球队长，热情金毛' },
            { name: '艾略特', uid: 31, desc: '游泳队主力，英国小伙比较慢热' },
            { name: '莱奥', uid: 32, desc: 'AP学霸，闷骚工科男' },
            { name: '达里奥', uid: 29, desc: '混混王，掌握全校违禁品渠道，不好招惹' },
            { name: '里克', uid: 18, desc: '校修理工，普通老男人' },
            { name: '格雷格', uid: 22, desc: '校长但不负责版' },
            { name: '布兰登', uid: 45, desc: '校长儿子，礼貌新生' },
            { name: '伊利亚', uid: 51, desc: '冰球队长，暴躁北极熊，生人勿近' },
            { name: '普雷斯', uid: 58, desc: '网球队ACE，老钱少爷，懒懒猫男，高岭之花' },
            { name: '罗曼', uid: 111, desc: '老钱恶少，一点就炸' },
            { name: '阿德里安', uid: 120, desc: '棒球队捕手，温和好接近。当然也可能是他对你比较熟悉' },
            { name: '瑞德', uid: 125, desc: '不务正业的暴发户少爷，坏狗会咬人' },
            { name: '希拉斯', uid: 134, desc: '暂无' },
            { name: '柯尼希', uid: 52, desc: 'COD但美高' }
        ],
        female: [
            { name: '哈珀', uid: 33, desc: '啦啦队长，天生高傲' },
            { name: '日菜', uid: 34, desc: '日裔新生，黑长直，热爱画画' },
            { name: '薇拉', uid: 35, desc: '哥特少女，混日子，得过且过' },
            { name: '玛歌', uid: 38, desc: '戏剧社女主演，浑身散发魅力' },
            { name: '伊芙琳', uid: 39, desc: '学生会主席，社交的手腕' },
            { name: '维多利亚', uid: 44, desc: '新生才女，但对运动队很感兴趣' },
            { name: '娜塔莉', uid: 23, desc: '年轻美女老师，长期饱受男生搭讪的困扰' },
            { name: '玛雅', uid: 67, desc: '女排队长，脾气好，但换不来校队资源' },
            { name: '塞西莉亚', uid: 114, desc: '无所事事的老钱大小姐，热衷于各种找乐子' },
            { name: '海泽尔', uid: 122, desc: '在暗处默默嫉妒你的无名氏' },
            { name: '哈莉', uid: 127, desc: '已经毕业的学姐，但偶尔会回校看看' },
            { name: '瑞秋', uid: 135, desc: '中国留学生，最近人气很高' }
        ]
    }
};

// ── 注入主逻辑 ──────────────────────────────
(function initWBManager() {
    const CONF = {
        ID: WIDGET_ID,
        Z_INDEX: 5010,
        SAFE_MARGIN: 10,
        CLICK_DIST_THRESHOLD: 4,
        RESIZE: { MIN_WIDTH: 320, MIN_HEIGHT: 420 }
    };

    const STATES = { IDLE: 0, BALL_DRAG: 1, PANEL_OPEN: 2, PANEL_DRAG: 3 };
    let state = STATES.IDLE;
    let isVisible = true;

    // 环境
    let tWin = window, tDoc = document;
    try { if (window.parent && window.parent.document) { tWin = window.parent; tDoc = window.parent.document; } } catch (e) {}

    // ── 拦截并隐藏 "Valid UID is required" 弹窗 ──
    try {
        const filterStyleId = 'st-wbmgr-toast-filter';
        if (!tDoc.getElementById(filterStyleId)) {
            const fStyle = tDoc.createElement('style');
            fStyle.id = filterStyleId;
            fStyle.textContent = `
                #toast-container > div:has(.toast-message:contains("Valid UID")),
                #toast-container > div[style*="Valid UID"] {
                    display: none !important; opacity: 0 !important; pointer-events: none !important;
                }
            `;
            tDoc.head.appendChild(fStyle);
        }

        const hookToastr = (target) => {
            if (target && target.toastr && !target.toastr._stWbMgrHooked) {
                const origError = target.toastr.error;
                target.toastr._stWbMgrOrigError = origError;
                target.toastr.error = function(message, title, options) {
                    const msgStr = String(message || '') + ' ' + String(title || '');
                    if (msgStr.includes('Valid UID') || msgStr.includes('UID is required')) {
                        return;
                    }
                    return origError.apply(this, arguments);
                };
                target.toastr._stWbMgrHooked = true;
            }
        };
        hookToastr(tWin);
        hookToastr(window);

        const checkAndPurgeToast = (node) => {
            if (!node || node.nodeType !== 1) return;
            const txt = node.textContent || '';
            if (txt.includes('Valid UID') || txt.includes('UID is required')) {
                node.style.setProperty('display', 'none', 'important');
                node.remove();
                return;
            }
            if (node.id === 'toast-container' || node.classList?.contains('toast-container')) {
                Array.from(node.children).forEach(checkAndPurgeToast);
            }
        };

        const toastObserver = new MutationObserver((mutations) => {
            hookToastr(tWin);
            mutations.forEach((m) => {
                m.addedNodes.forEach(checkAndPurgeToast);
            });
        });

        toastObserver.observe(tDoc.body || tDoc.documentElement, { childList: true, subtree: true });
        tWin._stWbMgrToastObserver = toastObserver;
    } catch (e) {}

    // 清理旧实例
    const old = tDoc.getElementById(CONF.ID);
    if (old) old.remove();

    // 宿主容器
    const host = tDoc.createElement('div');
    host.id = CONF.ID;
    Object.assign(host.style, { position: 'fixed', top: '0', left: '0', width: '0', height: '0', overflow: 'visible', pointerEvents: 'none', zIndex: CONF.Z_INDEX });
    tDoc.body.appendChild(host);

    const shadow = host.attachShadow({ mode: 'open' });

    // Font Awesome
    const fa = tDoc.createElement('link');
    fa.rel = 'stylesheet';
    fa.href = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css';
    shadow.appendChild(fa);

    // ── 样式 ──────────────────────────────
    const style = tDoc.createElement('style');
    style.textContent = `
        :host {
            --bg-primary: #ffffff;
            --bg-secondary: #f5f5f5;
            --bg-hover: #ebebeb;
            --bg-active: #e0e0e0;
            --text-primary: #1a1a1a;
            --text-secondary: #666666;
            --text-muted: #999999;
            --border-color: #d4d4d4;
            --border-light: #e8e8e8;
            --accent: #2a2a2a;
            --accent-hover: #444444;
            --toggle-on: #1a1a1a;
            --toggle-off: #cccccc;
            --toggle-knob: #ffffff;
            --ball-bg: rgba(215, 235, 255, 0.7);
            --ball-border: rgba(130, 190, 240, 0.5);
            --ball-color: rgba(95, 170, 235, 0.95);
            --ball-glow: rgba(110, 185, 245, 0.45);
            --shadow-sm: 0 1px 3px rgba(0,0,0,0.08);
            --shadow-md: 0 4px 16px rgba(0,0,0,0.12);
            --shadow-lg: 0 8px 32px rgba(0,0,0,0.16);
            --radius-sm: 6px;
            --radius-md: 10px;
            --radius-lg: 14px;
            --transition-base: all 0.2s ease;
            --font-main: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', sans-serif;
            all: initial;
        }
        :host(.theme-dark), .panel.theme-dark {
            --bg-primary: #1a1a1a;
            --bg-secondary: #242424;
            --bg-hover: #2e2e2e;
            --bg-active: #383838;
            --text-primary: #e8e8e8;
            --text-secondary: #a0a0a0;
            --text-muted: #666666;
            --border-color: #333333;
            --border-light: #2a2a2a;
            --accent: #e0e0e0;
            --accent-hover: #ffffff;
            --toggle-on: #e0e0e0;
            --toggle-off: #444444;
            --toggle-knob: #1a1a1a;
            --ball-bg: rgba(96, 170, 255, 0.16);
            --ball-border: rgba(130, 195, 255, 0.4);
            --ball-color: rgba(160, 210, 255, 0.9);
            --ball-glow: rgba(120, 195, 255, 0.4);
            --shadow-sm: 0 1px 3px rgba(0,0,0,0.3);
            --shadow-md: 0 4px 16px rgba(0,0,0,0.4);
            --shadow-lg: 0 8px 32px rgba(0,0,0,0.5);
        }
        @media (prefers-color-scheme: dark) {
            :host(:not(.theme-light)) {
                --bg-primary: #1a1a1a;
                --bg-secondary: #242424;
                --bg-hover: #2e2e2e;
                --bg-active: #383838;
                --text-primary: #e8e8e8;
                --text-secondary: #a0a0a0;
                --text-muted: #666666;
                --border-color: #333333;
                --border-light: #2a2a2a;
                --accent: #e0e0e0;
                --accent-hover: #ffffff;
                --toggle-on: #e0e0e0;
                --toggle-off: #444444;
                --toggle-knob: #1a1a1a;
                --ball-bg: rgba(96, 170, 255, 0.16);
                --ball-border: rgba(130, 195, 255, 0.5);
                --ball-color: rgba(160, 210, 255, 0.95);
                --ball-glow: rgba(120, 195, 255, 0.5);
                --shadow-sm: 0 1px 3px rgba(0,0,0,0.3);
                --shadow-md: 0 4px 16px rgba(0,0,0,0.4);
                --shadow-lg: 0 8px 32px rgba(0,0,0,0.5);
            }
        }
        * { box-sizing: border-box; margin: 0; padding: 0; font-family: var(--font-main); }

        .force-hide { display: none !important; }

        /* ── 悬浮球 ── */
        .fab {
            position: absolute;
            width: 42px;
            height: 42px;
            border-radius: 50%;
            background: var(--ball-bg);
            border: 1px solid var(--ball-border);
            color: var(--ball-color);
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
        .fab:hover {
            box-shadow: 0 0 15px var(--ball-glow);
            transform: scale(1.05);
        }
        .fab:active { cursor: grabbing; }
        .fab.dragging { transition: none; transform: scale(1.1); opacity: 0.85; }
        .fab.hidden { transform: scale(0); opacity: 0; pointer-events: none; }
        .fab-icon {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 100%;
            height: 100%;
            color: var(--ball-color);
            transition: color 0.3s, text-shadow 0.3s;
        }

        /* ── 面板 ── */
        .panel {
            position: absolute; width: 380px; height: 520px; max-height: calc(100vh - 20px);
            background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: var(--radius-lg);
            box-shadow: var(--shadow-lg);
            display: flex; flex-direction: column;
            opacity: 0; transform: scale(0.95) translateY(8px);
            pointer-events: none; transition: opacity 0.2s ease, transform 0.2s ease;
            overflow: hidden; z-index: 20;
        }
        .panel.show { opacity: 1; transform: scale(1) translateY(0); pointer-events: auto; }
        .panel.dragging { transition: none; }

        /* 缩放手柄 */
        .rh { position: absolute; z-index: 30; touch-action: none; }
        .rh.r { right: -4px; top: 0; bottom: 14px; width: 8px; cursor: ew-resize; }
        .rh.b { left: 0; bottom: -4px; right: 14px; height: 8px; cursor: ns-resize; }
        .rh.br { right: -4px; bottom: -4px; width: 18px; height: 18px; cursor: nwse-resize; }

        /* 面板头 */
        .panel-hd {
            height: 48px; display: flex; align-items: center; justify-content: space-between;
            padding: 0 16px; border-bottom: 1px solid var(--border-light);
            cursor: move; user-select: none; flex-shrink: 0;
        }
        .panel-hd-left { display: flex; align-items: center; gap: 8px; }
        .panel-hd-left i { font-size: 16px; color: var(--text-secondary); }
        .panel-hd-title { font-size: 14px; font-weight: 600; color: var(--text-primary); letter-spacing: 0.3px; }
        .panel-hd-right { display: flex; align-items: center; gap: 4px; }
        .panel-tool-btn, .panel-close {
            width: 28px; height: 28px; border-radius: var(--radius-sm); border: none; background: transparent;
            color: var(--text-muted); font-size: 14px; cursor: pointer; display: flex; align-items: center; justify-content: center;
            transition: var(--transition-base);
        }
        .panel-tool-btn:hover, .panel-close:hover { background: var(--bg-hover); color: var(--text-primary); }
        .collapse-toggle { cursor: pointer; display: flex; align-items: center; gap: 6px; }
        .collapse-arrow { font-size: 11px; transition: transform 0.2s ease; }
        .section.collapsed .collapse-arrow { transform: rotate(-90deg); }
        .section-content { display: block; }
        .section.collapsed .section-content { display: none; }
        .profile-box {
            display: flex; flex-direction: column; gap: 8px; padding: 12px;
            background: var(--bg-secondary); border-radius: var(--radius-sm); border: 1px solid var(--border-light);
        }
        .profile-textarea {
            width: 100%; min-height: 90px; max-height: 220px; resize: vertical;
            background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: var(--radius-sm);
            color: var(--text-primary); font-size: 12px; line-height: 1.5; padding: 8px 10px; outline: none;
            transition: var(--transition-base); font-family: var(--font-main);
        }
        .profile-textarea:focus { border-color: var(--accent); }
        .profile-actions { display: flex; justify-content: flex-end; gap: 8px; }
        .profile-clear-btn {
            font-size: 12px; font-weight: 500; color: var(--text-secondary); background: transparent;
            border: 1px solid var(--border-color); border-radius: var(--radius-sm); padding: 5px 12px; cursor: pointer;
            transition: var(--transition-base); display: flex; align-items: center; gap: 4px;
        }
        .profile-clear-btn:hover { background: var(--bg-hover); color: var(--text-primary); }
        .profile-clear-btn:active { transform: scale(0.97); }
        .profile-save-btn {
            font-size: 12px; font-weight: 500; color: var(--toggle-knob); background: var(--accent);
            border: none; border-radius: var(--radius-sm); padding: 5px 14px; cursor: pointer;
            transition: var(--transition-base); display: flex; align-items: center; gap: 4px;
        }
        .profile-save-btn:hover { background: var(--accent-hover); }
        .profile-save-btn:active { transform: scale(0.97); }

        /* Tab栏 */
        .tab-bar {
            display: flex; border-bottom: 1px solid var(--border-light); flex-shrink: 0; padding: 0 12px;
        }
        .tab-item {
            padding: 10px 14px; font-size: 13px; color: var(--text-secondary); cursor: pointer;
            border-bottom: 2px solid transparent; transition: var(--transition-base); user-select: none;
            white-space: nowrap;
        }
        .tab-item:hover { color: var(--text-primary); }
        .tab-item.active { color: var(--text-primary); font-weight: 600; border-bottom-color: var(--accent); }

        /* 内容区 */
        .tab-body { flex: 1; overflow-y: auto; overflow-x: hidden; }
        .tab-body::-webkit-scrollbar { width: 4px; }
        .tab-body::-webkit-scrollbar-track { background: transparent; }
        .tab-body::-webkit-scrollbar-thumb { background: var(--border-color); border-radius: 2px; }

        .tab-pane { display: none; padding: 16px; }
        .tab-pane.active { display: block; }

        /* ── MVU 路线选择 ── */
        .radio-group { display: flex; flex-direction: column; gap: 8px; }
        .radio-card {
            display: flex; align-items: center; gap: 12px; padding: 14px 16px;
            background: var(--bg-secondary); border: 1.5px solid var(--border-light); border-radius: var(--radius-md);
            cursor: pointer; transition: var(--transition-base); user-select: none;
        }
        .radio-card:hover { border-color: var(--border-color); background: var(--bg-hover); }
        .radio-card.selected { border-color: var(--accent); background: var(--bg-hover); }
        .radio-dot {
            width: 18px; height: 18px; border-radius: 50%; border: 2px solid var(--toggle-off);
            display: flex; align-items: center; justify-content: center; flex-shrink: 0;
            transition: var(--transition-base);
        }
        .radio-card.selected .radio-dot { border-color: var(--accent); }
        .radio-dot::after {
            content: ''; width: 8px; height: 8px; border-radius: 50%;
            background: var(--accent); transform: scale(0); transition: transform 0.15s ease;
        }
        .radio-card.selected .radio-dot::after { transform: scale(1); }
        .radio-label { font-size: 14px; color: var(--text-primary); }
        .radio-desc { font-size: 12px; color: var(--text-secondary); margin-top: 2px; }

        /* ── 角色 / 玩法区块 ── */
        .section { margin-bottom: 20px; }
        .section:last-child { margin-bottom: 0; }
        .section-hd {
            display: flex; align-items: center; justify-content: space-between;
            margin-bottom: 10px; padding-bottom: 8px; border-bottom: 1px solid var(--border-light);
        }
        .section-title {
            font-size: 13px; font-weight: 600; color: var(--text-primary);
            display: flex; align-items: center; gap: 6px;
        }
        .section-title i { font-size: 12px; color: var(--text-secondary); }
        .section-badge {
            font-size: 11px; color: var(--text-muted); background: var(--bg-secondary);
            padding: 2px 8px; border-radius: 10px;
        }
        .section-actions { display: flex; gap: 6px; }
        .section-btn {
            font-size: 11px; color: var(--text-secondary); background: var(--bg-secondary);
            border: 1px solid var(--border-light); border-radius: var(--radius-sm);
            padding: 3px 10px; cursor: pointer; transition: var(--transition-base); white-space: nowrap;
        }
        .section-btn:hover { background: var(--bg-hover); color: var(--text-primary); border-color: var(--border-color); }
        .section-btn:active { background: var(--bg-active); }

        /* 条目行 */
        .entry-row {
            display: flex; align-items: center; justify-content: space-between;
            padding: 8px 12px; border-radius: var(--radius-sm);
            transition: background 0.15s ease; gap: 12px;
        }
        .entry-row:hover { background: var(--bg-secondary); }
        .entry-info { display: flex; flex-direction: column; gap: 2px; overflow: hidden; }
        .entry-name { font-size: 13px; color: var(--text-primary); font-weight: 500; }
        .entry-desc { font-size: 11px; color: var(--text-muted); }

        /* Toggle开关 */
        .toggle {
            position: relative; width: 36px; height: 20px; border-radius: 10px;
            background: var(--toggle-off); cursor: pointer; transition: background 0.2s ease;
            flex-shrink: 0;
        }
        .toggle.on { background: var(--toggle-on); }
        .toggle::after {
            content: ''; position: absolute; top: 2px; left: 2px;
            width: 16px; height: 16px; border-radius: 50%;
            background: var(--toggle-knob); box-shadow: 0 1px 3px rgba(0,0,0,0.2);
            transition: transform 0.2s ease;
        }
        .toggle.on::after { transform: translateX(16px); }

        /* 内嵌提示条 */
        .toast-bar {
            position: absolute; bottom: 12px; left: 50%; transform: translateX(-50%) translateY(40px);
            padding: 8px 18px; border-radius: var(--radius-sm);
            background: var(--accent); color: var(--toggle-knob);
            font-size: 12px; white-space: nowrap; pointer-events: none;
            opacity: 0; transition: opacity 0.25s ease, transform 0.25s ease; z-index: 50;
        }
        .toast-bar.visible { opacity: 1; transform: translateX(-50%) translateY(0); }

        /* 加载占位 */
        .loading-mask {
            position: absolute; inset: 48px 0 0 0; background: var(--bg-primary);
            display: flex; align-items: center; justify-content: center;
            font-size: 13px; color: var(--text-muted); z-index: 40; transition: opacity 0.3s;
        }
        .loading-mask.hidden { opacity: 0; pointer-events: none; }
        .spinner {
            width: 20px; height: 20px; border: 2px solid var(--border-color);
            border-top-color: var(--accent); border-radius: 50%;
            animation: spin 0.6s linear infinite; margin-right: 8px;
        }
        @keyframes spin { to { transform: rotate(360deg); } }

        /* 提示与警告卡片 */
        .notice-card {
            padding: 10px 12px; border-radius: var(--radius-sm); font-size: 12px; line-height: 1.5;
            margin-bottom: 14px; display: flex; flex-direction: column; gap: 4px;
        }
        .notice-card.danger {
            background: rgba(239, 68, 68, 0.08); border: 1px solid rgba(239, 68, 68, 0.3); color: #ef4444;
        }
        .notice-card.info {
            background: var(--bg-secondary); border: 1px solid var(--border-light); color: var(--text-secondary);
        }
        .guide-btn {
            font-size: 11px; font-weight: 600; color: #ef4444; background: rgba(239, 68, 68, 0.1);
            border: 1px solid rgba(239, 68, 68, 0.4); border-radius: var(--radius-sm);
            padding: 3px 8px; cursor: pointer; display: flex; align-items: center; gap: 4px;
            transition: var(--transition-base); white-space: nowrap;
        }
        .guide-btn:hover { background: rgba(239, 68, 68, 0.2); border-color: #ef4444; }
        .guide-btn:active { transform: scale(0.96); }
        .notice-title { font-weight: 600; display: flex; align-items: center; gap: 6px; }
        .notice-step { padding-left: 6px; font-size: 11px; }

        .feature-item {
            display: flex; align-items: center; justify-content: space-between;
            padding: 10px 12px; border-radius: var(--radius-sm);
            background: var(--bg-secondary); margin-bottom: 8px; border: 1px solid var(--border-light);
            transition: var(--transition-base);
        }
        .feature-item:hover { border-color: var(--border-color); }
        .feature-info { display: flex; flex-direction: column; gap: 2px; }
        .feature-name { font-size: 13px; color: var(--text-primary); font-weight: 500; }
        .feature-desc { font-size: 11px; color: var(--text-muted); }

        /* 空状态提示 */
        .empty-hint {
            text-align: center; padding: 32px 16px; color: var(--text-muted); font-size: 13px;
        }
        .empty-hint i { display: block; font-size: 28px; margin-bottom: 10px; opacity: 0.4; }

        /* ── 条目自由滑动与编辑 ── */
        .entries-toolbar {
            display: flex; gap: 8px; margin-bottom: 12px; align-items: center;
        }
        .entries-search {
            flex: 1; background: var(--bg-secondary); border: 1px solid var(--border-light);
            border-radius: var(--radius-sm); color: var(--text-primary); font-size: 12px;
            padding: 6px 10px; outline: none; transition: var(--transition-base);
        }
        .entries-search:focus { border-color: var(--accent); background: var(--bg-primary); }
        .entries-refresh-btn {
            background: var(--bg-secondary); border: 1px solid var(--border-light);
            border-radius: var(--radius-sm); color: var(--text-secondary); padding: 6px 10px;
            cursor: pointer; font-size: 12px; display: flex; align-items: center; gap: 4px;
            transition: var(--transition-base); white-space: nowrap;
        }
        .entries-refresh-btn:hover { background: var(--bg-hover); color: var(--text-primary); }

        .entry-card {
            background: var(--bg-secondary); border: 1px solid var(--border-light);
            border-radius: var(--radius-sm); margin-bottom: 8px; overflow: hidden;
            transition: var(--transition-base);
        }
        .entry-card:hover { border-color: var(--border-color); }
        .entry-card-header {
            display: flex; align-items: center; justify-content: space-between;
            padding: 8px 12px; cursor: pointer; user-select: none; gap: 8px;
        }
        .entry-card-header-left {
            display: flex; align-items: center; gap: 8px; overflow: hidden; flex: 1;
        }
        .entry-title-text {
            font-size: 13px; font-weight: 500; color: var(--text-primary);
            white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
            transition: color 0.2s ease;
        }
        .entry-card.is-disabled {
            background: #e9e9e9;
            border-color: #d8d8d8;
            opacity: 0.65;
            transition: var(--transition-base);
        }
        .entry-card.is-disabled:hover {
            opacity: 0.85;
        }
        .entry-card.is-disabled .entry-title-text {
            color: var(--text-muted);
        }
        :host(.theme-dark) .entry-card.is-disabled,
        .panel.theme-dark .entry-card.is-disabled {
            background: #191919;
            border-color: #262626;
            opacity: 0.55;
        }
        @media (prefers-color-scheme: dark) {
            :host(:not(.theme-light)) .entry-card.is-disabled {
                background: #191919;
                border-color: #262626;
                opacity: 0.55;
            }
        }
        .entry-card-header-right {
            display: flex; align-items: center; gap: 8px; flex-shrink: 0;
        }
        /* 条目展开指示箭头动效 */
        .entry-card .collapse-arrow {
            transition: transform 0.2s ease;
        }
        .entry-card.expanded .collapse-arrow {
            transform: rotate(180deg);
        }

        .lamp-btn {
            font-size: 10px; font-weight: 600; padding: 3px 6px; border-radius: 10px;
            border: 1px solid transparent; cursor: pointer; transition: var(--transition-base);
            display: flex; align-items: center; justify-content: center;
        }
        .lamp-btn.blue {
            background: rgba(59, 130, 246, 0.12); color: #3b82f6; border-color: rgba(59, 130, 246, 0.35);
        }
        .lamp-btn.green {
            background: rgba(16, 185, 129, 0.12); color: #10b981; border-color: rgba(16, 185, 129, 0.35);
        }
        .entry-card-body {
            display: none; padding: 10px 12px 12px; border-top: 1px solid var(--border-light);
            background: var(--bg-primary); flex-direction: column; gap: 8px;
        }
        .entry-card.expanded .entry-card-body { display: flex; }
        .entry-field-label {
            font-size: 11px; font-weight: 600; color: var(--text-secondary);
        }
        .entry-name-input {
            width: 100%; background: var(--bg-secondary); border: 1px solid var(--border-light);
            border-radius: var(--radius-sm); color: var(--text-primary); font-size: 12px;
            padding: 5px 8px; outline: none; transition: var(--transition-base);
        }
        .entry-name-input:focus { border-color: var(--accent); background: var(--bg-primary); }
        .entry-content-area {
            width: 100%; min-height: 100px; max-height: 260px; resize: vertical;
            background: var(--bg-secondary); border: 1px solid var(--border-light);
            border-radius: var(--radius-sm); color: var(--text-primary); font-size: 12px;
            line-height: 1.5; padding: 8px; outline: none; font-family: var(--font-main);
            transition: var(--transition-base);
        }
        .entry-content-area:focus { border-color: var(--accent); background: var(--bg-primary); }
        .entry-content-header {
            display: flex; align-items: center; justify-content: space-between; margin-top: 2px;
        }
        .entry-fullscreen-btn {
            background: transparent; border: none; color: var(--text-muted); cursor: pointer;
            font-size: 12px; padding: 2px 6px; border-radius: var(--radius-sm); transition: var(--transition-base);
            display: flex; align-items: center; gap: 4px;
        }
        .entry-fullscreen-btn:hover { background: var(--bg-hover); color: var(--text-primary); }

        /* 全屏内容编辑器遮罩层 */
        .editor-modal-mask {
            position: absolute; inset: 0; background: var(--bg-primary); z-index: 60;
            display: flex; flex-direction: column; opacity: 0; pointer-events: none;
            transition: opacity 0.2s ease;
        }
        .editor-modal-mask.show { opacity: 1; pointer-events: auto; }
        .editor-modal-header {
            height: 48px; display: flex; align-items: center; justify-content: space-between;
            padding: 0 16px; border-bottom: 1px solid var(--border-light); flex-shrink: 0;
        }
        .editor-modal-title {
            font-size: 13px; font-weight: 600; color: var(--text-primary);
            white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 240px;
        }
        .editor-modal-body {
            flex: 1; padding: 14px 16px; display: flex; flex-direction: column; gap: 10px; overflow: hidden;
        }
        .editor-modal-textarea {
            flex: 1; width: 100%; resize: none; background: var(--bg-secondary); border: 1px solid var(--border-light);
            border-radius: var(--radius-sm); color: var(--text-primary); font-size: 13px; line-height: 1.6;
            padding: 12px; outline: none; font-family: var(--font-main); transition: var(--transition-base);
        }
        .editor-modal-textarea:focus { border-color: var(--accent); background: var(--bg-primary); }
        .editor-modal-footer {
            height: 52px; display: flex; align-items: center; justify-content: flex-end; gap: 10px;
            padding: 0 16px; border-top: 1px solid var(--border-light); flex-shrink: 0;
        }
        .entry-save-btn {
            align-self: flex-end; font-size: 12px; font-weight: 500; color: var(--toggle-knob);
            background: var(--accent); border: none; border-radius: var(--radius-sm);
            padding: 5px 14px; cursor: pointer; transition: var(--transition-base);
            display: flex; align-items: center; gap: 4px;
        }
        .entry-save-btn:hover { background: var(--accent-hover); }
        .entry-save-btn:active { transform: scale(0.97); }
    `;
    shadow.appendChild(style);

    // ── 构建DOM ──────────────────────────────
    // 已移除悬浮球，改由脚本按钮「世界书管理器」开关面板
    
    
    
    
    

    const panel = tDoc.createElement('div');
    panel.className = 'panel';
    panel.innerHTML = `
        <div class="rh r"></div><div class="rh b"></div><div class="rh br"></div>
        <div class="panel-hd">
            <div class="panel-hd-left">
                <i class="fas fa-graduation-cap"></i>
                <span class="panel-hd-title">美高世界书管理器</span>
            </div>
            <div class="panel-hd-right">
                <button class="panel-tool-btn" id="btn-theme-toggle" title="切换日夜模式"><i class="fas fa-moon"></i></button>
                <button class="panel-close"><i class="fas fa-xmark"></i></button>
            </div>
        </div>
        <div class="tab-bar">
            <div class="tab-item active" data-tab="features">功能板块</div>
            <div class="tab-item" data-tab="gameplay">玩法板块</div>
            <div class="tab-item" data-tab="chars">角色管理</div>
            <div class="tab-item" data-tab="entries">条目管理</div>
        </div>
        <div class="tab-body">
            <div class="tab-pane active" id="pane-features"></div>
            <div class="tab-pane" id="pane-gameplay"></div>
            <div class="tab-pane" id="pane-chars"></div>
            <div class="tab-pane" id="pane-entries"></div>
        </div>
        <div class="loading-mask"><div class="spinner"></div>读取条目状态…</div>
        <div class="toast-bar"></div>
        <div class="editor-modal-mask" id="fullscreen-editor-modal">
            <div class="editor-modal-header">
                <span class="editor-modal-title" id="fs-modal-title">全屏编辑内容</span>
                <button class="panel-close" id="fs-modal-close" title="退出全屏"><i class="fas fa-compress"></i></button>
            </div>
            <div class="editor-modal-body">
                <textarea class="editor-modal-textarea" id="fs-modal-textarea" placeholder="输入条目内容..."></textarea>
            </div>
            <div class="editor-modal-footer">
                <button class="profile-clear-btn" id="fs-modal-cancel">取消</button>
                <button class="entry-save-btn" id="fs-modal-save"><i class="fas fa-check"></i> 保存修改</button>
            </div>
        </div>
    `;
    shadow.appendChild(panel);

    // DOM 引用
    const header = panel.querySelector('.panel-hd');
    const closeBtn = panel.querySelector('.panel-close');
    const themeBtn = panel.querySelector('#btn-theme-toggle');
    const tabBar = panel.querySelector('.tab-bar');

    // ── 日夜模式管理 ──────────────────────────
    let isDarkMode = localStorage.getItem('st_wbmgr_theme') === 'dark';
    function applyTheme() {
        if (isDarkMode) {
            host.classList.add('theme-dark');
            host.classList.remove('theme-light');
            panel.classList.add('theme-dark');
            themeBtn.innerHTML = '<i class="fas fa-sun"></i>';
        } else {
            host.classList.remove('theme-dark');
            host.classList.add('theme-light');
            panel.classList.remove('theme-dark');
            themeBtn.innerHTML = '<i class="fas fa-moon"></i>';
        }
    }
    applyTheme();
    themeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        isDarkMode = !isDarkMode;
        localStorage.setItem('st_wbmgr_theme', isDarkMode ? 'dark' : 'light');
        applyTheme();
        showToast(isDarkMode ? '已切换至深色模式' : '已切换至浅色模式');
    });
    const tabBody = panel.querySelector('.tab-body');
    const paneFeatures = panel.querySelector('#pane-features');
    const paneGameplay = panel.querySelector('#pane-gameplay');
    const paneChars = panel.querySelector('#pane-chars');
    const paneEntries = panel.querySelector('#pane-entries');
    const loadingMask = panel.querySelector('.loading-mask');
    const toastEl = panel.querySelector('.toast-bar');

    // ── 工具函数 ──────────────────────────────
    const escapeForST = (str) => {
        if (typeof str !== 'string') return str;
        return str.replace(/(\\+)?([|{}])/g, (m, s, c) => (s || '') + (s || '') + '\\' + c);
    };

    let toastTimer = null;
    function showToast(msg) {
        toastEl.textContent = msg;
        toastEl.classList.add('visible');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 1800);
    }

    async function getEntryDisable(uid) {
        if (uid < 0 || typeof triggerSlash !== 'function') return null;
        try {
            const val = await triggerSlash(`/getentryfield file="${escapeForST(WB_NAME)}" field=disable ${uid}`);
            if (!val) return null;
            const trimmed = val.trim().toLowerCase();
            if (trimmed === 'null' || trimmed.includes('valid uid') || trimmed.includes('error')) return null;
            if (trimmed === 'true') return true;
            if (trimmed === 'false') return false;
            return null;
        } catch (e) { return null; }
    }

    async function setEntryDisable(uid, disabled) {
        if (uid < 0 || typeof triggerSlash !== 'function') return;
        try {
            await triggerSlash(`/setentryfield file="${escapeForST(WB_NAME)}" uid=${uid} field=disable ${disabled}`);
        } catch (e) { console.error('[WB管理器] 写入失败 uid=' + uid, e); }
    }

    async function batchSetEntryDisable(operations) {
        if (!operations || operations.length === 0 || typeof triggerSlash !== 'function') return;
        const validOps = operations.filter(op => op.uid >= 0);
        if (validOps.length === 0) return;

        const safeFileName = escapeForST(WB_NAME);
        const commandChain = validOps
            .map(op => `/setentryfield file="${safeFileName}" uid=${op.uid} field=disable ${op.disabled}`)
            .join(' || ');

        try {
            await triggerSlash(commandChain);
        } catch (e) {
            console.error('[WB管理器] 批量写入失败:', e);
        }
    }

    // ── Tab 切换 ──────────────────────────────
    tabBar.addEventListener('click', (e) => {
        const item = e.target.closest('.tab-item');
        if (!item) return;
        e.stopPropagation();
        shadow.querySelectorAll('.tab-item').forEach(t => t.classList.remove('active'));
        shadow.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
        item.classList.add('active');
        const pane = panel.querySelector('#pane-' + item.dataset.tab);
        if (pane) pane.classList.add('active');
    });

    // ── 渲染：功能板块与玩法板块 ──────────────────
    let currentRoute = null;
    let isMvuEnabled = true;
    const mvuPropStates = { student: false, staff: false };
    const specialStates = {};
    const atmosphereStates = {};
    const gameplayStates = {};
    let initVarContent = '';

    function renderFeaturesPane() {
        const isInitVarFolded = localStorage.getItem('st_wbmgr_fold_initvar') === 'true';
        paneFeatures.innerHTML = `
            <div class="notice-card danger">
                <div class="notice-title"><i class="fas fa-triangle-exclamation"></i> 注意事项</div>
                <div>1. 此管理器仅供开关美高世界书条目使用，不带开关酒馆助手脚本和正则等功能</div>
                <div>2. 使用时绝对不要打开美高世界书，也不要修改世界书名字</div>
            </div>

            <div class="section">
                <div class="section-hd">
                    <div>
                        <div class="section-title"><i class="fas fa-route"></i> 路线切换</div>
                        <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">默认开启学生线，无切换路线需求不用改</div>
                    </div>
                    <button class="guide-btn" id="btn-toggle-guide"><i class="fas fa-circle-exclamation"></i> 必看指引！</button>
                </div>
                <div class="notice-card info" id="route-guide-card" style="display:none;margin-bottom:10px;">
                    <div class="notice-title"><i class="fas fa-circle-info"></i> 切换线路操作指引</div>
                    <div>此管理器可以自动切换对应条目和初始变量，但切换路线还需要额外手动操作以下三步</div>
                    <div class="notice-step">1. 酒馆助手 → 脚本 → 角色脚本 → 切换对应线路的变量结构脚本</div>
                    <div class="notice-step">2. 正则 → 局部正则里切换对应线路的状态栏</div>
                    <div class="notice-step">3. 重开新的聊天</div>
                </div>
                <div class="radio-group">
                    <div class="radio-card${currentRoute === 'student' ? ' selected' : ''}" data-route="student">
                        <div class="radio-dot"></div>
                        <div>
                            <div class="radio-label"><i class="fas fa-user-graduate" style="margin-right:4px;font-size:12px;color:var(--text-secondary)"></i>学生线</div>
                        </div>
                    </div>
                    <div class="radio-card${currentRoute === 'staff' ? ' selected' : ''}" data-route="staff">
                        <div class="radio-dot"></div>
                        <div>
                            <div class="radio-label"><i class="fas fa-chalkboard-user" style="margin-right:4px;font-size:12px;color:var(--text-secondary)"></i>教职工线</div>
                        </div>
                    </div>
                </div>
            </div>

            <div class="section${isInitVarFolded ? ' collapsed' : ''}" id="section-initvar">
                <div class="section-hd">
                    <div>
                        <div class="section-title collapse-toggle" id="initvar-toggle">
                            <i class="fas fa-chevron-down collapse-arrow"></i>
                            <i class="fas fa-code"></i>初始变量
                        </div>
                        <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">仅MVU开启时切换路线才有替换需求</div>
                    </div>
                    <div class="section-actions">
                        <button class="section-btn" id="btn-load-student-var">学生变量</button>
                        <button class="section-btn" id="btn-load-staff-var">教职工变量</button>
                    </div>
                </div>
                <div class="section-content">
                    <div class="profile-box">
                        <textarea class="profile-textarea" id="initvar-text" style="min-height:140px;font-family:monospace;" placeholder="暂无变量内容，可点击上方载入预设或直接编辑…">${initVarContent}</textarea>
                        <div class="profile-actions">
                            <button class="profile-clear-btn" id="btn-clear-initvar"><i class="fas fa-trash-can"></i>清除</button>
                            <button class="profile-save-btn" id="btn-save-initvar"><i class="fas fa-check"></i>保存</button>
                        </div>
                    </div>
                </div>
            </div>

            <div class="section">
                <div class="section-hd">
                    <div>
                        <div class="section-title"><i class="fas fa-cube"></i> MVU开关</div>
                        <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">默认开启，关闭MVU时要全关。还必须去酒馆助手关闭 MVUbeta 脚本</div>
                    </div>
                </div>
                <div class="entry-row" style="background:var(--bg-secondary);padding:10px 12px;margin-bottom:8px;">
                    <div>
                        <div class="entry-name">通用条目</div>
                    </div>
                    <div class="toggle${isMvuEnabled ? ' on' : ''}" id="toggle-mvu"></div>
                </div>
                <div style="font-size:12px;font-weight:600;color:var(--text-secondary);margin:8px 0 6px 4px;">配套属性（则一开关）</div>
                <div class="feature-item">
                    <div class="feature-info">
                        <div class="feature-name">学生</div>
                    </div>
                    <div class="toggle${mvuPropStates.student ? ' on' : ''}" data-prop="student"></div>
                </div>
                <div class="feature-item">
                    <div class="feature-info">
                        <div class="feature-name">教职工</div>
                    </div>
                    <div class="toggle${mvuPropStates.staff ? ' on' : ''}" data-prop="staff"></div>
                </div>
            </div>

            <div class="section">
                <div class="section-hd">
                    <div class="section-title"><i class="fas fa-wand-magic-sparkles"></i> 特殊功能</div>
                </div>
                <div id="special-list">
                    ${CONFIG_DATA.special.map(f => `
                        <div class="feature-item">
                            <div class="feature-info">
                                <div class="feature-name">${f.name}</div>
                                <div class="feature-desc">${f.desc}</div>
                            </div>
                            <div class="toggle${specialStates[f.name] ? ' on' : ''}" data-feature="${f.name}"></div>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;

        const guideBtn = paneFeatures.querySelector('#btn-toggle-guide');
        const guideCard = paneFeatures.querySelector('#route-guide-card');
        if (guideBtn && guideCard) {
            guideBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                const isShowing = guideCard.style.display !== 'none';
                guideCard.style.display = isShowing ? 'none' : 'block';
            });
        }

        paneFeatures.querySelectorAll('.radio-card').forEach(card => {
            card.addEventListener('click', async (e) => {
                e.stopPropagation();
                const route = card.dataset.route;
                if (route === currentRoute) return;
                currentRoute = route;
                renderFeaturesPane();
                await applyRoute(route);
                showToast(`已切换至${route === 'student' ? '学生' : '教职工'}线`);
            });
        });

        const initvarSec = paneFeatures.querySelector('#section-initvar');
        if (initvarSec) {
            initvarSec.querySelector('#initvar-toggle').addEventListener('click', (e) => {
                e.stopPropagation();
                const nowFolded = initvarSec.classList.toggle('collapsed');
                localStorage.setItem('st_wbmgr_fold_initvar', nowFolded);
            });

            initvarSec.querySelector('#btn-load-student-var').addEventListener('click', (e) => {
                e.stopPropagation();
                const textarea = initvarSec.querySelector('#initvar-text');
                textarea.value = PRESET_VARIABLES.student;
                textarea.focus();
                showToast('已替换成学生线初始变量');
            });

            initvarSec.querySelector('#btn-load-staff-var').addEventListener('click', (e) => {
                e.stopPropagation();
                const textarea = initvarSec.querySelector('#initvar-text');
                textarea.value = PRESET_VARIABLES.staff;
                textarea.focus();
                showToast('已替换成教职工线初始变量');
            });

            initvarSec.querySelector('#btn-clear-initvar').addEventListener('click', (e) => {
                e.stopPropagation();
                const textarea = initvarSec.querySelector('#initvar-text');
                textarea.value = '';
                textarea.focus();
                showToast('已清空变量输入框');
            });

            initvarSec.querySelector('#btn-save-initvar').addEventListener('click', async (e) => {
                e.stopPropagation();
                const newText = initvarSec.querySelector('#initvar-text').value;
                initVarContent = newText;
                if (typeof triggerSlash === 'function') {
                    try {
                        const safeContent = escapeJsonForST(newText);
                        await triggerSlash(`/setentryfield file="${escapeForST(WB_NAME)}" uid=20 field=content ${safeContent}`);
                        showToast('初始变量保存成功！');
                    } catch (err) {
                        console.error('[WB管理器] 初始变量保存失败:', err);
                        showToast('初始变量保存失败');
                    }
                }
            });
        }

        const mvuTog = paneFeatures.querySelector('#toggle-mvu');
        if (mvuTog) {
            mvuTog.addEventListener('click', async (e) => {
                e.stopPropagation();
                isMvuEnabled = !isMvuEnabled;
                mvuTog.classList.toggle('on', isMvuEnabled);
                await applyMvuToggle(isMvuEnabled);
                showToast(isMvuEnabled ? '通用条目已开启' : '通用条目已关闭');
            });
        }

        paneFeatures.querySelectorAll('.toggle[data-prop]').forEach(tog => {
            tog.addEventListener('click', async (e) => {
                e.stopPropagation();
                const propKey = tog.dataset.prop;
                const propObj = CONFIG_DATA.mvuProps[propKey];
                if (!propObj) return;
                const newState = !mvuPropStates[propKey];
                mvuPropStates[propKey] = newState;
                tog.classList.toggle('on', newState);

                const ops = propObj.uids.map(u => ({ uid: u, disabled: !newState }));

                if (newState) {
                    const otherKey = propKey === 'student' ? 'staff' : 'student';
                    if (mvuPropStates[otherKey]) {
                        mvuPropStates[otherKey] = false;
                        const otherTog = paneFeatures.querySelector(`.toggle[data-prop="${otherKey}"]`);
                        if (otherTog) otherTog.classList.remove('on');
                        const otherPropObj = CONFIG_DATA.mvuProps[otherKey];
                        if (otherPropObj) {
                            otherPropObj.uids.forEach(u => ops.push({ uid: u, disabled: true }));
                        }
                    }
                }

                await batchSetEntryDisable(ops);
                showToast(`${propObj.name}已${newState ? '开启' : '关闭'}`);
            });
        });

        paneFeatures.querySelectorAll('#special-list .toggle').forEach(tog => {
            tog.addEventListener('click', async (e) => {
                e.stopPropagation();
                const featName = tog.dataset.feature;
                const featObj = CONFIG_DATA.special.find(f => f.name === featName);
                if (!featObj) return;

                if (featName === '净化') {
                    const newState = !specialStates[featName];
                    specialStates[featName] = newState;
                    tog.classList.toggle('on', newState);
                    await batchSetEntryDisable(featObj.uids.map(u => ({ uid: u, disabled: true })));
                    showToast('已执行净化：相关条目已全部关闭');
                    return;
                }

                const newState = !specialStates[featName];
                specialStates[featName] = newState;
                tog.classList.toggle('on', newState);
                await Promise.all(featObj.uids.map(u => setEntryDisable(u, !newState)));
                showToast(`${featName}已${newState ? '开启' : '关闭'}`);
            });
        });
    }

    function renderGameplayPane() {
        paneGameplay.innerHTML = `
            <div class="section">
                <div class="section-hd">
                    <div class="section-title"><i class="fas fa-school"></i> 校园氛围</div>
                </div>
                <div id="atmosphere-list">
                    ${CONFIG_DATA.atmosphere.map(a => `
                        <div class="feature-item">
                            <div class="feature-info">
                                <div class="feature-name">${a.name}</div>
                                ${a.desc ? `<div class="feature-desc">${a.desc}</div>` : ''}
                            </div>
                            <div class="toggle${atmosphereStates[a.name] ? ' on' : ''}" data-atmosphere="${a.name}"></div>
                        </div>
                    `).join('')}
                </div>
            </div>

            <div class="section">
                <div class="section-hd">
                    <div class="section-title"><i class="fas fa-gamepad"></i> 玩法</div>
                </div>
                <div id="gameplay-list">
                    ${CONFIG_DATA.gameplay.map(g => `
                        <div class="feature-item">
                            <div class="feature-info">
                                <div class="feature-name">${g.name}</div>
                                ${g.desc ? `<div class="feature-desc">${g.desc}</div>` : ''}
                            </div>
                            <div class="toggle${gameplayStates[g.name] ? ' on' : ''}" data-gameplay="${g.name}"></div>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;

        paneGameplay.querySelectorAll('#atmosphere-list .toggle').forEach(tog => {
            tog.addEventListener('click', async (e) => {
                e.stopPropagation();
                const aName = tog.dataset.atmosphere;
                const aObj = CONFIG_DATA.atmosphere.find(a => a.name === aName);
                if (!aObj) return;
                const newState = !atmosphereStates[aName];
                atmosphereStates[aName] = newState;
                tog.classList.toggle('on', newState);
                await Promise.all(aObj.uids.map(u => setEntryDisable(u, !newState)));
                showToast(`${aName}已${newState ? '开启' : '关闭'}`);
            });
        });

        paneGameplay.querySelectorAll('#gameplay-list .toggle').forEach(tog => {
            tog.addEventListener('click', async (e) => {
                e.stopPropagation();
                const gName = tog.dataset.gameplay;
                const gObj = CONFIG_DATA.gameplay.find(g => g.name === gName);
                if (!gObj) return;
                const newState = !gameplayStates[gName];
                gameplayStates[gName] = newState;
                tog.classList.toggle('on', newState);
                await Promise.all(gObj.uids.map(u => setEntryDisable(u, !newState)));
                showToast(`${gName}已${newState ? '开启' : '关闭'}`);
            });
        });
    }

    async function applyRoute(route) {
        const { student, staff } = CONFIG_DATA.routes;
        const ops = [];
        if (route === 'student') {
            student.forEach(u => ops.push({ uid: u, disabled: false }));
            staff.forEach(u => ops.push({ uid: u, disabled: true }));
        } else if (route === 'staff') {
            staff.forEach(u => ops.push({ uid: u, disabled: false }));
            student.forEach(u => ops.push({ uid: u, disabled: true }));
        }
        await batchSetEntryDisable(ops);
    }

    async function applyMvuToggle(enabled) {
        const ops = CONFIG_DATA.mvuControl.map(u => ({ uid: u, disabled: !enabled }));
        await batchSetEntryDisable(ops);
    }

    // ── 渲染：角色管理 ──────────────────────────
    const charStates = {};
    let userProfileContent = '';

    const escapeJsonForST = (str) => {
        if (typeof str !== 'string') return str;
        return str.replace(/(\\+)?\|/g, (m, slashes) => (slashes || '') + (slashes || '') + '\\|');
    };

    function renderCharsPane() {
        const { male, female } = CONFIG_DATA.characters;
        paneChars.innerHTML = '';

        const isProfileFolded = localStorage.getItem('st_wbmgr_fold_profile') === 'true';
        const profileSec = tDoc.createElement('div');
        profileSec.className = `section${isProfileFolded ? ' collapsed' : ''}`;
        profileSec.innerHTML = `
            <div class="section-hd">
                <div class="section-title collapse-toggle" id="profile-toggle">
                    <i class="fas fa-chevron-down collapse-arrow"></i>
                    <i class="fas fa-id-card"></i>你的档案
                </div>
            </div>
            <div class="section-content">
                <div class="profile-box">
                    <textarea class="profile-textarea" id="profile-text" placeholder="暂无档案内容，可在此直接输入修改…">${userProfileContent}</textarea>
                    <div class="profile-actions">
                        <button class="profile-clear-btn" id="btn-clear-profile"><i class="fas fa-trash-can"></i>清除</button>
                        <button class="profile-save-btn" id="btn-save-profile"><i class="fas fa-check"></i>保存</button>
                    </div>
                </div>
            </div>
        `;

        profileSec.querySelector('#profile-toggle').addEventListener('click', (e) => {
            e.stopPropagation();
            const nowFolded = profileSec.classList.toggle('collapsed');
            localStorage.setItem('st_wbmgr_fold_profile', nowFolded);
        });

        profileSec.querySelector('#btn-clear-profile').addEventListener('click', (e) => {
            e.stopPropagation();
            const textarea = profileSec.querySelector('#profile-text');
            textarea.value = '';
            textarea.focus();
            showToast('已清空输入内容');
        });

        profileSec.querySelector('#btn-save-profile').addEventListener('click', async (e) => {
            e.stopPropagation();
            const newText = profileSec.querySelector('#profile-text').value;
            userProfileContent = newText;
            if (typeof triggerSlash === 'function') {
                try {
                    const safeContent = escapeJsonForST(newText);
                    await triggerSlash(`/setentryfield file="${escapeForST(WB_NAME)}" uid=7 field=content ${safeContent}`);
                    showToast('档案保存成功！');
                } catch (err) {
                    console.error('[WB管理器] 档案保存失败:', err);
                    showToast('档案保存失败');
                }
            }
        });

        paneChars.appendChild(profileSec);

        [{ key: 'male', label: '男生', icon: 'fa-mars', list: male }, { key: 'female', label: '女生', icon: 'fa-venus', list: female }].forEach(group => {
            const isFolded = localStorage.getItem(`st_wbmgr_fold_${group.key}`) === 'true';
            const sec = tDoc.createElement('div');
            sec.className = `section${isFolded ? ' collapsed' : ''}`;
            sec.dataset.group = group.key;

            const enabledCount = group.list.filter(c => charStates[c.uid]).length;

            sec.innerHTML = `
                <div class="section-hd">
                    <div class="section-title collapse-toggle" data-group="${group.key}">
                        <i class="fas fa-chevron-down collapse-arrow"></i>
                        <i class="fas ${group.icon}"></i>${group.label}
                        <span class="section-badge">${enabledCount}/${group.list.length}</span>
                    </div>
                    <div class="section-actions">
                        <button class="section-btn" data-action="all-on" data-group="${group.key}">全部开启</button>
                        <button class="section-btn" data-action="all-off" data-group="${group.key}">全部关闭</button>
                    </div>
                </div>
                <div class="section-content"></div>
            `;

            const contentBox = sec.querySelector('.section-content');
            group.list.forEach(ch => {
                const row = tDoc.createElement('div');
                row.className = 'entry-row';
                const isOn = !!charStates[ch.uid];
                row.innerHTML = `
                    <div class="entry-info">
                        <span class="entry-name">${ch.name}</span>
                        <span class="entry-desc">${ch.desc || '预留说明文本'}</span>
                    </div>
                    <div class="toggle${isOn ? ' on' : ''}" data-uid="${ch.uid}"></div>
                `;
                contentBox.appendChild(row);
            });

            sec.querySelector('.collapse-toggle').addEventListener('click', (e) => {
                e.stopPropagation();
                const nowFolded = sec.classList.toggle('collapsed');
                localStorage.setItem(`st_wbmgr_fold_${group.key}`, nowFolded);
            });

            paneChars.appendChild(sec);
        });

        const allPlaceholder = [...male, ...female].every(c => c.uid < 0);
        if (allPlaceholder) {
            paneChars.innerHTML = `<div class="empty-hint"><i class="fas fa-user-plus"></i>请在脚本顶部的 CONFIG_DATA.characters 中<br>填入角色名称和对应的世界书条目UID</div>`;
            return;
        }

        paneChars.querySelectorAll('.toggle').forEach(tog => {
            tog.addEventListener('click', async (e) => {
                e.stopPropagation();
                const uid = parseInt(tog.dataset.uid);
                if (uid < 0) return;
                const newState = !charStates[uid];
                charStates[uid] = newState;
                tog.classList.toggle('on', newState);
                await setEntryDisable(uid, !newState);
                updateCharBadges();
                showToast(newState ? '已开启' : '已关闭');
            });
        });

        paneChars.querySelectorAll('.section-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const action = btn.dataset.action;
                const groupKey = btn.dataset.group;
                const list = CONFIG_DATA.characters[groupKey] || [];
                const targetState = action === 'all-on';

                const validList = list.filter(c => c.uid >= 0);
                validList.forEach(c => { charStates[c.uid] = targetState; });
                const ops = validList.map(c => ({ uid: c.uid, disabled: !targetState }));
                await batchSetEntryDisable(ops);
                renderCharsPane();
                showToast(targetState ? `${groupKey === 'male' ? '男生' : '女生'}已全部开启` : `${groupKey === 'male' ? '男生' : '女生'}已全部关闭`);
            });
        });
    }

    function updateCharBadges() {
        const badges = paneChars.querySelectorAll('.section-badge');
        const groups = [CONFIG_DATA.characters.male, CONFIG_DATA.characters.female];
        badges.forEach((badge, i) => {
            if (!groups[i]) return;
            const count = groups[i].filter(c => charStates[c.uid]).length;
            badge.textContent = `${count}/${groups[i].length}`;
        });
    }

    // ── 渲染：自由条目编辑板块 ──────────────────
    let rawWorldInfoEntries = [];
    let entriesFilterKeyword = '';

    const sortEntries = (a, b) => {
        if (a.uid === 115) return -1;
        if (b.uid === 115) return 1;
        return (a.order - b.order) || (a.uid - b.uid);
    };

    function getLocalWorldInfo() {
        try {
            const winList = [tWin, window, window.parent, window.top].filter(Boolean);
            const cleanTarget = WB_NAME.replace(/^[-_\s]+/, '').replace(/\.json$/i, '').trim().toLowerCase();

            for (const w of winList) {
                const candidates = [
                    w.world_info,
                    w.world_info_data,
                    w.SillyTavern?.getContext?.()?.worldInfo,
                    w.SillyTavern?.getContext?.()?.worldInfoData
                ].filter(Boolean);

                for (const wi of candidates) {
                    const dataObj = (wi && typeof wi === 'object' && (wi.data || wi.world_info)) ? (wi.data || wi.world_info) : wi;
                    if (!dataObj || typeof dataObj !== 'object') continue;

                    for (const k of Object.keys(dataObj)) {
                        const cleanK = k.replace(/^[-_\s]+/, '').replace(/\.json$/i, '').trim().toLowerCase();
                        if (cleanK === cleanTarget || cleanK.includes(cleanTarget) || cleanTarget.includes(cleanK)) {
                            const book = dataObj[k];
                            if (book && book.entries && Object.keys(book.entries).length > 0) {
                                return book.entries;
                            }
                        }
                    }

                    if (dataObj.entries && Object.keys(dataObj.entries).length > 0) {
                        return dataObj.entries;
                    }
                }
            }
        } catch (e) {
            console.warn('[WB管理器] 内存条目提取异常:', e);
        }
        return null;
    }

    async function loadAllWorldInfoEntries() {
        const localData = getLocalWorldInfo();
        if (localData && Object.keys(localData).length > 0) {
            rawWorldInfoEntries = Object.keys(localData).map(k => {
                const item = localData[k];
                const orderNum = typeof item.order === 'number' ? item.order : (parseInt(item.order) || 100);
                return {
                    uid: parseInt(item.uid !== undefined ? item.uid : k),
                    comment: item.comment || item.name || `未命名条目 #${k}`,
                    disable: !!item.disable,
                    constant: !!item.constant,
                    order: orderNum,
                    content: item.content || ''
                };
            }).filter(item => !isNaN(item.uid) && item.uid >= 0).sort(sortEntries);
            return;
        }

        const probeUids = new Set();  
        for (let i = 0; i <= 162; i++) probeUids.add(i);

        [...CONFIG_DATA.routes.student, ...CONFIG_DATA.routes.staff].forEach(u => probeUids.add(u));
        CONFIG_DATA.mvuControl.forEach(u => probeUids.add(u));
        Object.values(CONFIG_DATA.mvuProps).forEach(p => p.uids.forEach(u => probeUids.add(u)));
        CONFIG_DATA.special.forEach(f => f.uids.forEach(u => probeUids.add(u)));
        CONFIG_DATA.atmosphere.forEach(a => a.uids.forEach(u => probeUids.add(u)));
        CONFIG_DATA.gameplay.forEach(g => g.uids.forEach(u => probeUids.add(u)));
        [...CONFIG_DATA.characters.male, ...CONFIG_DATA.characters.female].forEach(c => probeUids.add(c.uid));
        probeUids.add(7);
        probeUids.add(20);
        probeUids.add(115);

        const list = [...probeUids].filter(u => typeof u === 'number' && !isNaN(u) && u >= 0).sort((a, b) => a - b);
        const results = [];
        for (const uid of list) {
            try {
                let comment = '';
                const charMatch = [...CONFIG_DATA.characters.male, ...CONFIG_DATA.characters.female].find(c => c.uid === uid);
                if (charMatch) comment = charMatch.name;

                const cVal = await triggerSlash(`/getentryfield file="${escapeForST(WB_NAME)}" field=comment ${uid}`);
                const hasComment = cVal && cVal.trim() && cVal.trim() !== 'null' && !cVal.includes('Valid UID is required');
                if (hasComment) comment = cVal.trim();

                const disVal = await getEntryDisable(uid);
                if (disVal === null) continue;
                if (!charMatch && !hasComment) {
                    const testKey = await triggerSlash(`/getentryfield file="${escapeForST(WB_NAME)}" field=key ${uid}`);
                    const hasKey = testKey && testKey.trim() && testKey.trim() !== 'null' && !testKey.includes('Valid UID');
                    if (!hasKey) continue;
                }

                if (!comment) comment = `条目 #${uid}`;

                let isConstant = false;
                try {
                    const constVal = await triggerSlash(`/getentryfield file="${escapeForST(WB_NAME)}" field=constant ${uid}`);
                    isConstant = (constVal || '').trim().toLowerCase() === 'true';
                } catch (e) {}

                let orderNum = 100;
                try {
                    const orderVal = await triggerSlash(`/getentryfield file="${escapeForST(WB_NAME)}" field=order ${uid}`);
                    if (orderVal && !isNaN(parseInt(orderVal))) orderNum = parseInt(orderVal);
                } catch (e) {}

                results.push({
                    uid,
                    comment,
                    disable: disVal === true,
                    constant: isConstant,
                    order: orderNum,
                    content: ''
                });
            } catch (err) {}
        }
        rawWorldInfoEntries = results.sort(sortEntries);
    }

    function renderEntriesPane() {
        paneEntries.innerHTML = `
            <div class="entries-toolbar">
                <input type="text" class="entries-search" id="entries-search-input" placeholder="搜索条目名称或 UID..." value="${entriesFilterKeyword}">
                <button class="entries-refresh-btn" id="entries-refresh-btn" title="刷新条目列表"><i class="fas fa-rotate"></i></button>
            </div>
            <div id="entries-list-scroll"></div>
        `;

        const listContainer = paneEntries.querySelector('#entries-list-scroll');
        const searchInput = paneEntries.querySelector('#entries-search-input');
        const refreshBtn = paneEntries.querySelector('#entries-refresh-btn');

        searchInput.addEventListener('input', (e) => {
            entriesFilterKeyword = e.target.value.trim().toLowerCase();
            renderEntriesList(listContainer);
        });

        refreshBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            refreshBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
            await loadAllWorldInfoEntries();
            renderEntriesList(listContainer);
            refreshBtn.innerHTML = '<i class="fas fa-rotate"></i>';
            showToast('条目列表已更新');
        });

        renderEntriesList(listContainer);
    }

    function renderEntriesList(container) {
        container.innerHTML = '';
        const filtered = rawWorldInfoEntries.filter(item => {
            if (!entriesFilterKeyword) return true;
            return item.comment.toLowerCase().includes(entriesFilterKeyword) || String(item.uid).includes(entriesFilterKeyword);
        });

        if (filtered.length === 0) {
            container.innerHTML = `<div class="empty-hint"><i class="fas fa-folder-open"></i>没有匹配的世界书条目</div>`;
            return;
        }

        filtered.forEach(entry => {
            const card = tDoc.createElement('div');
            card.className = `entry-card${entry.disable ? ' is-disabled' : ''}`;
            card.dataset.uid = entry.uid;

            card.innerHTML = `
                <div class="entry-card-header">
                    <div class="entry-card-header-left">
                        <span class="entry-title-text">${entry.comment}</span>
                    </div>
                    <div class="entry-card-header-right">
                        <button class="lamp-btn ${entry.constant ? 'blue' : 'green'}" title="${entry.constant ? '蓝灯（常驻），点击切换' : '绿灯（条件触发），点击切换'}" data-uid="${entry.uid}">
                            <i class="fas fa-circle" style="font-size:8px;"></i>
                        </button>
                        <div class="toggle ${!entry.disable ? 'on' : ''}" data-uid="${entry.uid}" title="条目开关"></div>
                        <i class="fas fa-chevron-down collapse-arrow" style="font-size:11px;color:var(--text-muted);margin-left:2px;"></i>
                    </div>
                </div>
                <div class="entry-card-body">
                    <div style="display:flex;gap:8px;">
                        <div style="flex:1;">
                            <label class="entry-field-label">条目名称</label>
                            <input type="text" class="entry-name-input" value="${entry.comment}">
                        </div>
                        <div style="width:90px;">
                            <label class="entry-field-label">顺序</label>
                            <input type="number" class="entry-name-input entry-order-input" value="${entry.order ?? 100}">
                        </div>
                    </div>
                    <div class="entry-content-header">
                        <label class="entry-field-label">内容</label>
                        <button class="entry-fullscreen-btn" title="全屏展开编辑"><i class="fas fa-expand"></i></button>
                    </div>
                    <textarea class="entry-content-area" placeholder="点击加载中...">${entry.content || ''}</textarea>
                    <button class="entry-save-btn"><i class="fas fa-check"></i> 保存</button>
                </div>
            `;

            const headerEl = card.querySelector('.entry-card-header');
            const lampBtn = card.querySelector('.lamp-btn');
            const toggleEl = card.querySelector('.toggle');
            const bodyEl = card.querySelector('.entry-card-body');
            const contentTextarea = card.querySelector('.entry-content-area');
            const fullscreenBtn = card.querySelector('.entry-fullscreen-btn');
            const nameInput = card.querySelector('.entry-name-input');
            const orderInput = card.querySelector('.entry-order-input');
            const saveBtn = card.querySelector('.entry-save-btn');

            const fsModal = panel.querySelector('#fullscreen-editor-modal');
            const fsTitle = panel.querySelector('#fs-modal-title');
            const fsTextarea = panel.querySelector('#fs-modal-textarea');
            const fsCloseBtn = panel.querySelector('#fs-modal-close');
            const fsCancelBtn = panel.querySelector('#fs-modal-cancel');
            const fsSaveBtn = panel.querySelector('#fs-modal-save');

            fullscreenBtn.addEventListener('click', async (e) => {
                e.stopPropagation();
                if (!entry.contentLoaded && typeof triggerSlash === 'function') {
                    try {
                        const fetched = await triggerSlash(`/getentryfield file="${escapeForST(WB_NAME)}" field=content ${entry.uid}`);
                        entry.content = fetched && fetched.trim() !== 'null' ? fetched.trim() : '';
                        contentTextarea.value = entry.content;
                        entry.contentLoaded = true;
                    } catch (err) {}
                }

                fsTitle.textContent = `全屏编辑：${entry.comment}`;
                fsTextarea.value = contentTextarea.value;
                fsModal.classList.add('show');
                fsTextarea.focus();

                const closeFsModal = () => {
                    fsModal.classList.remove('show');
                    fsCloseBtn.removeEventListener('click', onCloseClick);
                    fsCancelBtn.removeEventListener('click', onCloseClick);
                    fsSaveBtn.removeEventListener('click', onSaveClick);
                };

                const onCloseClick = (evt) => {
                    evt.stopPropagation();
                    closeFsModal();
                };

                const onSaveClick = async (evt) => {
                    evt.stopPropagation();
                    const newContent = fsTextarea.value;
                    contentTextarea.value = newContent;
                    entry.content = newContent;
                    closeFsModal();
                    saveBtn.click();
                };

                fsCloseBtn.addEventListener('click', onCloseClick);
                fsCancelBtn.addEventListener('click', onCloseClick);
                fsSaveBtn.addEventListener('click', onSaveClick);
            });

            headerEl.addEventListener('click', async (e) => {
                if (e.target.closest('.lamp-btn') || e.target.closest('.toggle')) return;
                const isNowExpanded = card.classList.toggle('expanded');
                if (isNowExpanded && !entry.contentLoaded) {
                    if (typeof triggerSlash === 'function') {
                        try {
                            const fetched = await triggerSlash(`/getentryfield file="${escapeForST(WB_NAME)}" field=content ${entry.uid}`);
                            entry.content = fetched && fetched.trim() !== 'null' ? fetched.trim() : '';
                            contentTextarea.value = entry.content;
                            entry.contentLoaded = true;
                        } catch (err) {}
                    }
                }
            });

            lampBtn.addEventListener('click', async (e) => {
                e.stopPropagation();
                entry.constant = !entry.constant;
                lampBtn.className = `lamp-btn ${entry.constant ? 'blue' : 'green'}`;
                lampBtn.title = entry.constant ? '蓝灯（常驻），点击切换' : '绿灯（条件触发），点击切换';
                lampBtn.innerHTML = `<i class="fas fa-circle" style="font-size:8px;"></i>`;
                if (typeof triggerSlash === 'function') {
                    await triggerSlash(`/setentryfield file="${escapeForST(WB_NAME)}" uid=${entry.uid} field=constant ${entry.constant}`);
                    showToast(`条目 #${entry.uid} 已切换为${entry.constant ? '蓝灯' : '绿灯'}`);
                }
            });

            toggleEl.addEventListener('click', async (e) => {
                e.stopPropagation();
                entry.disable = !entry.disable;
                toggleEl.classList.toggle('on', !entry.disable);
                card.classList.toggle('is-disabled', entry.disable);
                await setEntryDisable(entry.uid, entry.disable);
                showToast(`条目 #${entry.uid} 已${!entry.disable ? '开启' : '关闭'}`);
            });

            saveBtn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const newTitle = nameInput.value.trim();
                const newContent = contentTextarea.value;
                const newOrder = parseInt(orderInput.value) || 100;
                entry.comment = newTitle || `条目 #${entry.uid}`;
                entry.content = newContent;
                entry.order = newOrder;
                card.querySelector('.entry-title-text').textContent = entry.comment;

                if (typeof triggerSlash === 'function') {
                    try {
                        const safeTitle = escapeJsonForST(entry.comment);
                        const safeContent = escapeJsonForST(newContent);
                        await triggerSlash(`/setentryfield file="${escapeForST(WB_NAME)}" uid=${entry.uid} field=comment ${safeTitle} || /setentryfield file="${escapeForST(WB_NAME)}" uid=${entry.uid} field=order ${newOrder} || /setentryfield file="${escapeForST(WB_NAME)}" uid=${entry.uid} field=content ${safeContent}`);
                        showToast(`条目 #${entry.uid} 保存成功！`);
                        rawWorldInfoEntries.sort(sortEntries);
                        renderEntriesList(container);
                    } catch (err) {
                        showToast('保存失败，请检查连接');
                    }
                }
            });

            container.appendChild(card);
        });
    }

    // ── 初始化：读取所有条目状态 ──────────────────
    async function loadAllStates() {
        loadingMask.classList.remove('hidden');

        const allUids = new Set();
        [...CONFIG_DATA.routes.student, ...CONFIG_DATA.routes.staff].forEach(u => allUids.add(u));
        CONFIG_DATA.mvuControl.forEach(u => allUids.add(u));
        Object.values(CONFIG_DATA.mvuProps).forEach(p => p.uids.forEach(u => allUids.add(u)));
        CONFIG_DATA.special.forEach(f => f.uids.forEach(u => allUids.add(u)));
        CONFIG_DATA.atmosphere.forEach(a => a.uids.forEach(u => allUids.add(u)));
        CONFIG_DATA.gameplay.forEach(g => g.uids.forEach(u => allUids.add(u)));
        [...CONFIG_DATA.characters.male, ...CONFIG_DATA.characters.female].forEach(c => allUids.add(c.uid));

        const entries = [...allUids];
        const stateMap = {};

        const BATCH_SIZE = 4;
        for (let i = 0; i < entries.length; i += BATCH_SIZE) {
            const chunk = entries.slice(i, i + BATCH_SIZE);
            const res = await Promise.all(chunk.map(uid => getEntryDisable(uid)));
            chunk.forEach((uid, idx) => { stateMap[uid] = res[idx]; });
        }

        const studentOnCount = CONFIG_DATA.routes.student.filter(u => stateMap[u] === false).length;
        const staffOnCount = CONFIG_DATA.routes.staff.filter(u => stateMap[u] === false).length;
        if (studentOnCount > staffOnCount) currentRoute = 'student';
        else if (staffOnCount > studentOnCount) currentRoute = 'staff';
        else currentRoute = null;

        const mvuOnCount = CONFIG_DATA.mvuControl.filter(u => stateMap[u] === false).length;
        isMvuEnabled = mvuOnCount >= Math.ceil(CONFIG_DATA.mvuControl.length / 2);

        Object.keys(CONFIG_DATA.mvuProps).forEach(key => {
            const p = CONFIG_DATA.mvuProps[key];
            const onCount = p.uids.filter(u => stateMap[u] === false).length;
            mvuPropStates[key] = onCount === p.uids.length;
        });

        CONFIG_DATA.special.forEach(f => {
            const onCount = f.uids.filter(u => stateMap[u] === false).length;
            specialStates[f.name] = onCount === f.uids.length;
        });

        CONFIG_DATA.atmosphere.forEach(a => {
            const onCount = a.uids.filter(u => stateMap[u] === false).length;
            atmosphereStates[a.name] = onCount === a.uids.length;
        });

        CONFIG_DATA.gameplay.forEach(g => {
            const onCount = g.uids.filter(u => stateMap[u] === false).length;
            gameplayStates[g.name] = onCount === g.uids.length;
        });

        [...CONFIG_DATA.characters.male, ...CONFIG_DATA.characters.female].forEach(c => {
            charStates[c.uid] = stateMap[c.uid] === false;
        });

        if (typeof triggerSlash === 'function') {
            try {
                const profileVal = await triggerSlash(`/getentryfield file="${escapeForST(WB_NAME)}" field=content 7`);
                if (profileVal && profileVal.trim() !== 'null') {
                    userProfileContent = profileVal.trim();
                } else {
                    userProfileContent = '';
                }
            } catch (err) {
                userProfileContent = '';
            }
        }

        if (typeof triggerSlash === 'function') {
            try {
                const initVarVal = await triggerSlash(`/getentryfield file="${escapeForST(WB_NAME)}" field=content 20`);
                if (initVarVal && initVarVal.trim() !== 'null') {
                    initVarContent = initVarVal.trim();
                } else {
                    initVarContent = '';
                }
            } catch (err) {
                initVarContent = '';
            }
        }

        await loadAllWorldInfoEntries();

        renderFeaturesPane();
        renderGameplayPane();
        renderCharsPane();
        renderEntriesPane();

        loadingMask.classList.add('hidden');
    }

    // ── 边界约束 ──────────────────────────────
    function clampBounds(el, isBall) {
        const w = el.offsetWidth, h = el.offsetHeight;
        let l = parseFloat(el.style.left) || 0;
        let t = parseFloat(el.style.top) || 0;
        const maxL = tWin.innerWidth - w - CONF.SAFE_MARGIN;
        const maxT = isBall ? tWin.innerHeight - h - CONF.SAFE_MARGIN : tWin.innerHeight - 50;
        el.style.left = Math.max(CONF.SAFE_MARGIN, Math.min(l, maxL)) + 'px';
        el.style.top = Math.max(CONF.SAFE_MARGIN, Math.min(t, maxT)) + 'px';
    }

    tWin.addEventListener('resize', () => {
        if (!isVisible) return;
        if (state === STATES.PANEL_OPEN) clampBounds(panel, false);
        
    });

    // ── 拖拽引擎 ──────────────────────────────
    function makeDraggable(el, handle, isBall) {
        let sx, sy, il, it, dragging, raf;

        const down = (e) => {
            if (isBall && state !== STATES.IDLE) return;
            if (!isBall && state !== STATES.PANEL_OPEN) return;
            const ev = e.touches ? e.touches[0] : e;
            sx = ev.clientX; sy = ev.clientY;
            const r = el.getBoundingClientRect();
            il = r.left; it = r.top;
            dragging = false;
            tDoc.addEventListener('mousemove', move, { passive: false });
            tDoc.addEventListener('touchmove', move, { passive: false });
            tDoc.addEventListener('mouseup', up);
            tDoc.addEventListener('touchend', up);
        };

        const move = (e) => {
            const ev = e.touches ? e.touches[0] : e;
            const dx = ev.clientX - sx, dy = ev.clientY - sy;
            if (!dragging) {
                if (Math.sqrt(dx * dx + dy * dy) > CONF.CLICK_DIST_THRESHOLD) {
                    dragging = true;
                    el.classList.add('dragging');
                    state = isBall ? STATES.BALL_DRAG : STATES.PANEL_DRAG;
                } else return;
            }
            e.preventDefault();
            if (raf) cancelAnimationFrame(raf);
            raf = requestAnimationFrame(() => {
                let nl = il + dx, nt = it + dy;
                const w = el.offsetWidth, h = el.offsetHeight;
                const maxL = tWin.innerWidth - w - CONF.SAFE_MARGIN;
                const maxT = isBall ? tWin.innerHeight - h - CONF.SAFE_MARGIN : tWin.innerHeight - 50;
                el.style.left = Math.max(CONF.SAFE_MARGIN, Math.min(nl, maxL)) + 'px';
                el.style.top = Math.max(CONF.SAFE_MARGIN, Math.min(nt, maxT)) + 'px';
            });
        };

        const up = () => {
            tDoc.removeEventListener('mousemove', move);
            tDoc.removeEventListener('touchmove', move);
            tDoc.removeEventListener('mouseup', up);
            tDoc.removeEventListener('touchend', up);
            if (raf) cancelAnimationFrame(raf);
            if (!dragging) {
                if (isBall) openPanel();
            } else {
                el.classList.remove('dragging');
                if (isBall) {
                    state = STATES.IDLE;
                    clampBounds(el, true);
                } else {
                    state = STATES.PANEL_OPEN;
                    clampBounds(el, false);
                }
            }
            dragging = false;
        };

        handle.addEventListener('mousedown', down);
        handle.addEventListener('touchstart', down, { passive: true });
    }

    // ── 缩放引擎 ──────────────────────────────
    function makeResizable() {
        const handles = panel.querySelectorAll('.rh');
        let sx, sy, sw, sh, curH;

        const down = (e) => {
            const ev = e.touches ? e.touches[0] : e;
            sx = ev.clientX; sy = ev.clientY;
            sw = panel.offsetWidth; sh = panel.offsetHeight;
            curH = e.target;
            panel.style.transition = 'none';
            tDoc.addEventListener('mousemove', move, { passive: false });
            tDoc.addEventListener('touchmove', move, { passive: false });
            tDoc.addEventListener('mouseup', up);
            tDoc.addEventListener('touchend', up);
            e.stopPropagation(); e.preventDefault();
        };

        const move = (e) => {
            const ev = e.touches ? e.touches[0] : e;
            const dx = ev.clientX - sx, dy = ev.clientY - sy;
            requestAnimationFrame(() => {
                const pl = parseFloat(panel.style.left) || 0;
                const pt = parseFloat(panel.style.top) || 0;
                if (curH.classList.contains('r') || curH.classList.contains('br')) {
                    let nw = Math.max(CONF.RESIZE.MIN_WIDTH, sw + dx);
                    nw = Math.min(nw, tWin.innerWidth - pl - CONF.SAFE_MARGIN);
                    panel.style.width = nw + 'px';
                }
                if (curH.classList.contains('b') || curH.classList.contains('br')) {
                    let nh = Math.max(CONF.RESIZE.MIN_HEIGHT, sh + dy);
                    nh = Math.min(nh, tWin.innerHeight - pt - CONF.SAFE_MARGIN);
                    panel.style.height = nh + 'px';
                }
            });
        };

        const up = () => {
            tDoc.removeEventListener('mousemove', move);
            tDoc.removeEventListener('touchmove', move);
            tDoc.removeEventListener('mouseup', up);
            tDoc.removeEventListener('touchend', up);
            panel.style.transition = '';
            clampBounds(panel, false);
        };

        handles.forEach(h => {
            h.addEventListener('mousedown', down);
            h.addEventListener('touchstart', down, { passive: false });
        });
    }

    // ── 面板开关 ──────────────────────────────
    function openPanel() {
        state = STATES.PANEL_OPEN;
        
        panel.classList.add('show');

        const pw = panel.offsetWidth, ph = panel.offsetHeight;
        let pl = Math.max(CONF.SAFE_MARGIN, Math.min((tWin.innerWidth - pw) / 2, tWin.innerWidth - panel.offsetWidth - CONF.SAFE_MARGIN));
        let pt = Math.max(CONF.SAFE_MARGIN, Math.min((tWin.innerHeight - ph) / 2, tWin.innerHeight - panel.offsetHeight - CONF.SAFE_MARGIN));
        panel.style.left = pl + 'px';
        panel.style.top = pt + 'px';

        loadAllStates();
    }

    function closePanel() {
        state = STATES.IDLE;
        panel.classList.remove('show');
        
        
    }

    closeBtn.addEventListener('click', (e) => { e.stopPropagation(); closePanel(); });

    panel.addEventListener('mousedown', (e) => e.stopPropagation());
    panel.addEventListener('touchstart', (e) => e.stopPropagation());
    panel.addEventListener('click', (e) => e.stopPropagation());

    
    makeDraggable(panel, header, false);
    makeResizable();

    // ── 脚本按钮：世界书管理器 ──────────────────────
    if (typeof appendInexistentScriptButtons === 'function') {
        if (typeof updateScriptButtonsWith === 'function') {
            updateScriptButtonsWith(buttons => (buttons || []).filter(b => b.name !== '显隐管理器'));
        }
        appendInexistentScriptButtons([{ name: '世界书管理器', visible: true }]);
    }
    if (typeof eventOn === 'function' && typeof getButtonEvent === 'function') {
        eventOn(getButtonEvent('世界书管理器'), () => {
            const willOpen = state === STATES.IDLE;
            if (willOpen) {
                openPanel();
                
            } else {
                
                
                closePanel();
            }
        });
    }

})();

// ── 自动卸载 ──────────────────────────────
$(window).on('pagehide', () => {
    let doc = document, win = window;
    try {
        if (window.parent && window.parent.document) {
            doc = window.parent.document;
            win = window.parent;
        }
    } catch (e) {}
    const el = doc.getElementById(WIDGET_ID);
    if (el) el.remove();

    try {
        if (win.toastr && win.toastr._stWbMgrHooked && win.toastr._stWbMgrOrigError) {
            win.toastr.error = win.toastr._stWbMgrOrigError;
            delete win.toastr._stWbMgrHooked;
            delete win.toastr._stWbMgrOrigError;
        }
        if (win._stWbMgrToastObserver) {
            win._stWbMgrToastObserver.disconnect();
            delete win._stWbMgrToastObserver;
        }
    } catch (e) {}
});
