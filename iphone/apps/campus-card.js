// ============================================================================
// iOS 全景智能终端系统 — 独立应用模块：校园卡 (Campus Card)
// 仓库路径：https://github.com/Seven2475/Seven-scripts/blob/main/iphone/apps/campus-card.js
// 适用角色卡：美高生活
// 功能说明：
//   - 一键切换 学生线 ([Stu]) / 教职工线 ([Fas]) 四项核心角色资源：
//     1. 角色酒馆助手脚本 (type: 'character') [Stu] / [Fas] 前缀脚本/文件夹批量开关
//     2. 世界书唯一 [InitVar] 初始变量正文替换与在线编辑保存（不改开关状态，默认模板原文一字不动）
//     3. 角色绑定世界书 [Stu] / [Fas] 前缀条目批量开关
//     4. 角色局部正则 (scope: 'character') [Stu] / [Fas] 前缀批量开关
//   - 内置「MVU 变量系统」总开关：可一键完全关闭/恢复 [mvu_update]、【属性】、[MVU] 相关世界书条目、角色 MVU 助手脚本及对应正则（纯剧情模式）
//   - 严格脏检查（无变更不写世界书/正则/脚本）+ 自触发冷却保护，杜绝开场白反复刷新与弹窗回退
//   - 切换前后原生风格弹窗强提醒（切换路线必须重开新存档才能生效）
//   - 非对应角色卡自动锁定防误改
//   - 启动预加载与 CHAT_CHANGED 多存档防串线自动同步（不改旧存档 stat_data，不覆盖同线路自定义 [InitVar]）
// ============================================================================

(function registerCampusCardPhoneApp(globalScope) {
    'use strict';

    const APP_ID = 'campus-card';

    // ================= 基础配置 =================
    const CONFIG = {
        prefixStu: '[Stu]',      // 学生线前缀（世界书 & 角色局部正则 & 角色助手脚本）
        prefixFas: '[Fas]',      // 教职工线前缀（世界书 & 角色局部正则 & 角色助手脚本）
        initVarTag: '[InitVar]', // 世界书中唯一初始变量条目的名称关键词
        mvuTags: ['[mvu_update]', '【属性】', '[mvu]'], // MVU 相关条目/脚本识别关键词（英文不区分大小写，中文精确匹配）
    };

    // ================= 1. 学生线初始变量（格式与内容一字不可动） =================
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

    // ================= 2. 教职工线初始变量（格式与内容一字不可动） =================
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

    // ================= 3. 专属样式（极简 iOS 电子校园卡，自动适配深浅色主题） =================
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
            transition: background 0.3s ease, transform 0.2s ease;
            flex-shrink: 0;
        }
        .cc-pass.is-stu {
            background: linear-gradient(140deg, #0d213f 0%, #173d7a 52%, #2563eb 100%);
        }
        .cc-pass.is-fas {
            background: linear-gradient(140deg, #2d0c19 0%, #6b1430 52%, #a61c45 100%);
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
            backdrop-filter: blur(6px);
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
            letter-spacing: 0.7px;
            color: rgba(255, 255, 255, 0.72);
            text-transform: uppercase;
            line-height: 1.2;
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
            color: rgba(255, 255, 255, 0.7);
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

        /* 双线路切换卡片 */
        .cc-route-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 10px;
            flex-shrink: 0;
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

    // ================= 4. 工具与环境兼容层 =================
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
            return undefined;
        };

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

        // 判断名称是否包含路线标签 [Stu] / [Fas]（不限位置且不区分大小写，兼容 [MVU][Stu]、[Stu][MVU]、【属性】[Fas] 等任意标签顺序）
        const hasStuTag = (name) => Boolean(name && String(name).toLowerCase().includes(CONFIG.prefixStu.toLowerCase()));
        const hasFasTag = (name) => Boolean(name && String(name).toLowerCase().includes(CONFIG.prefixFas.toLowerCase()));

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

        // ================= 5. 运行时状态 =================
        let isSwitching = false;
        let isSavingInitVar = false;
        let isSyncing = false;
        let isDestroyed = false;
        let lastSyncedChatKey = '';
        let selfWriteGuardUntil = 0;

        const state = {
            checked: false,
            supported: false,
            unsupportedReason: '',
            activeRoute: 'stu',          // 当前世界书/资源所处线路 ('stu' | 'fas')
            mvuEnabled: true,            // MVU 变量系统总开关状态（true=开启，false=完全关闭纯剧情模式）
            saveRoute: null,             // 当前存档已绑定的线路 ('stu' | 'fas' | null)
            saveMvuEnabled: null,        // 当前存档记录的 MVU 开关状态 (true | false | null)
            saveHasStatData: false,      // 当前存档是否已初始化 MVU stat_data
            saveRoleDetail: '',          // 从当前存档 stat_data 读取到的具体职务/社交阶层
            wbNames: [],
            stuWbTotal: 0,
            stuWbEnabled: 0,
            fasWbTotal: 0,
            fasWbEnabled: 0,
            mvuWbTotal: 0,
            mvuWbEnabled: 0,
            initVarFound: false,
            initVarEnabled: false,
            initVarRoute: 'unknown',     // 'stu' | 'fas' | 'unknown'
            initVarContent: '',          // 世界书 [InitVar] 条目的当前实时正文
            initVarCustomized: false,    // 当前 [InitVar] 是否经过玩家手动编辑
            stuRegexTotal: 0,
            stuRegexEnabled: 0,
            fasRegexTotal: 0,
            fasRegexEnabled: 0,
            mvuRegexTotal: 0,
            mvuRegexEnabled: 0,
            scriptApiAvailable: false,
            stuScriptTotal: 0,
            stuScriptEnabled: 0,
            fasScriptTotal: 0,
            fasScriptEnabled: 0,
            mvuScriptTotal: 0,
            mvuScriptEnabled: 0,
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

        const detectRouteFromInitVarText = (text) => {
            const content = String(text || '');
            if (!content.trim()) return 'unknown';
            if (content.includes('教师手册') || content.includes('越界度') || content.includes('职位层级') || content.includes('指导职务')) {
                return 'fas';
            }
            if (content.includes('学生手册') || content.includes('放纵度') || content.includes('社交阶层') || content.includes('社团:')) {
                return 'stu';
            }
            return 'unknown';
        };

        const detectRouteFromStatData = (statData) => {
            if (!statData || typeof statData !== 'object') return { route: null, detail: '' };
            const protag = statData.主角;
            if (!protag || typeof protag !== 'object') return { route: null, detail: '' };
            const base = protag.基础属性 || {};
            const campus = protag.校园状态 || {};
            if (
                Object.prototype.hasOwnProperty.call(base, '越界度') ||
                Object.prototype.hasOwnProperty.call(campus, '职位层级') ||
                Object.prototype.hasOwnProperty.call(campus, '职业声誉') ||
                Object.prototype.hasOwnProperty.call(protag, '指导职务')
            ) {
                const job = [campus.职位层级, campus.具体职务].filter(Boolean).join(' · ');
                return { route: 'fas', detail: job };
            }
            if (
                Object.prototype.hasOwnProperty.call(base, '放纵度') ||
                Object.prototype.hasOwnProperty.call(base, '力量') ||
                Object.prototype.hasOwnProperty.call(campus, '社交阶层') ||
                Object.prototype.hasOwnProperty.call(protag, '社团')
            ) {
                const tier = campus.社交阶层 ? `社交阶层：${campus.社交阶层}` : '';
                return { route: 'stu', detail: tier };
            }
            return { route: null, detail: '' };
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
            const getVarsFn = resolveApi('getVariables');
            let explicitRoute = null;
            let explicitMvuOff = null;
            let statRoute = null;
            let roleDetail = '';
            let hasStatData = false;

            if (typeof getVarsFn === 'function') {
                try {
                    const chatVars = getVarsFn({ type: 'chat' }) || {};
                    if (chatVars._card_route === 'stu' || chatVars._card_route === 'fas') {
                        explicitRoute = chatVars._card_route;
                    }
                    if (typeof chatVars._card_mvu_off === 'boolean') {
                        explicitMvuOff = chatVars._card_mvu_off;
                    }
                    if (chatVars.stat_data && typeof chatVars.stat_data === 'object') {
                        const detected = detectRouteFromStatData(chatVars.stat_data);
                        if (detected.route) {
                            statRoute = detected.route;
                            roleDetail = detected.detail;
                            hasStatData = true;
                        }
                    }
                } catch (e) {}

                if (!statRoute) {
                    try {
                        const msg0Vars = getVarsFn({ type: 'message', message_id: 0 }) || {};
                        if (msg0Vars.stat_data && typeof msg0Vars.stat_data === 'object') {
                            const detected = detectRouteFromStatData(msg0Vars.stat_data);
                            if (detected.route) {
                                statRoute = detected.route;
                                roleDetail = detected.detail;
                                hasStatData = true;
                            }
                        }
                    } catch (e) {}
                }
            }

            const saveMvuEnabled = explicitMvuOff !== null
                ? !explicitMvuOff
                : (hasStatData ? true : null);

            return {
                explicitRoute,
                explicitMvuOff,
                statRoute,
                saveRoute: statRoute || explicitRoute || null,
                saveMvuEnabled,
                roleDetail,
                hasStatData,
            };
        };

        // 计算某条目在目标 (route, mvuEnabled) 下的期望开关状态（返回 true/false，不相关条目返回 null）
        // 关键：无论 [Stu]/[Fas] 在 [MVU]/[mvu_update]/【属性】 前面还是后面，都优先按所属路线严格隔离，绝不把另一条线的 MVU 条目一起打开
        const desiredWorldbookEnabled = (entryName, route, mvuEnabled) => {
            if (!entryName) return null;
            const isStu = hasStuTag(entryName);
            const isFas = hasFasTag(entryName);
            const isMvu = hasMvuTag(entryName);

            if (!mvuEnabled && isMvu) {
                return false;
            }
            if (isStu && !isFas) return route === 'stu';
            if (isFas && !isStu) return route === 'fas';
            if (isMvu) return Boolean(mvuEnabled);
            return null;
        };

        const desiredScriptEnabled = (scriptName, route, mvuEnabled) => {
            if (!scriptName) return null;
            const isStu = hasStuTag(scriptName);
            const isFas = hasFasTag(scriptName);
            const isMvu = hasMvuTag(scriptName);

            if (!mvuEnabled && (isStu || isFas || isMvu)) {
                return false;
            }
            if (isStu && !isFas) return route === 'stu';
            if (isFas && !isStu) return route === 'fas';
            if (isMvu) return Boolean(mvuEnabled);
            return null;
        };

        const desiredRegexEnabled = (regexName, route, mvuEnabled) => {
            if (!regexName) return null;
            const isStu = hasStuTag(regexName);
            const isFas = hasFasTag(regexName);
            const isMvu = hasMvuTag(regexName);

            if (!mvuEnabled && isMvu) {
                return false;
            }
            if (isStu && !isFas) return route === 'stu';
            if (isFas && !isStu) return route === 'fas';
            if (isMvu) return Boolean(mvuEnabled);
            return null;
        };

        // 检视当前角色卡的世界书、[InitVar]、角色局部正则、角色助手脚本、MVU 状态与存档状态（纯只读）
        const inspectEnvironment = async () => {
            const allWbs = getCharBoundWorldbooks();
            state.wbNames = allWbs;

            let stuWbTotal = 0;
            let stuWbEnabled = 0;
            let fasWbTotal = 0;
            let fasWbEnabled = 0;
            let mvuWbTotal = 0;
            let mvuWbEnabled = 0;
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
                            if (hasMvuTag(entry.name)) {
                                mvuWbTotal++;
                                if (entry.enabled) mvuWbEnabled++;
                            }
                            if (hasStuTag(entry.name) && !hasFasTag(entry.name)) {
                                stuWbTotal++;
                                if (entry.enabled) stuWbEnabled++;
                            } else if (hasFasTag(entry.name) && !hasStuTag(entry.name)) {
                                fasWbTotal++;
                                if (entry.enabled) fasWbEnabled++;
                            }
                        }
                    } catch (e) {
                        console.warn('[校园卡] 读取世界书失败:', wbName, e);
                    }
                }
            }

            // 读取角色局部正则统计
            let stuRegexTotal = 0;
            let stuRegexEnabled = 0;
            let fasRegexTotal = 0;
            let fasRegexEnabled = 0;
            let mvuRegexTotal = 0;
            let mvuRegexEnabled = 0;
            const getRegexFn = resolveApi('getTavernRegexes') || resolveApi('getRegexes');
            if (typeof getRegexFn === 'function') {
                try {
                    const regexes = await getRegexFn({ scope: 'character' });
                    if (Array.isArray(regexes)) {
                        for (const r of regexes) {
                            if (!r || !r.script_name) continue;
                            if (hasMvuTag(r.script_name)) {
                                mvuRegexTotal++;
                                if (r.enabled) mvuRegexEnabled++;
                            }
                            if (hasStuTag(r.script_name) && !hasFasTag(r.script_name)) {
                                stuRegexTotal++;
                                if (r.enabled) stuRegexEnabled++;
                            } else if (hasFasTag(r.script_name) && !hasStuTag(r.script_name)) {
                                fasRegexTotal++;
                                if (r.enabled) fasRegexEnabled++;
                            }
                        }
                    }
                } catch (e) {
                    console.warn('[校园卡] 读取角色局部正则失败:', e);
                }
            }

            // 读取角色酒馆助手脚本统计 (getScriptTrees({ type: 'character' }))
            let stuScriptTotal = 0;
            let stuScriptEnabled = 0;
            let fasScriptTotal = 0;
            let fasScriptEnabled = 0;
            let mvuScriptTotal = 0;
            let mvuScriptEnabled = 0;
            const getScriptTreesFn = resolveApi('getScriptTrees');
            const updateScriptTreesFn = resolveApi('updateScriptTreesWith');
            state.scriptApiAvailable = typeof getScriptTreesFn === 'function' && typeof updateScriptTreesFn === 'function';

            if (typeof getScriptTreesFn === 'function') {
                try {
                    const scriptTrees = await getScriptTreesFn({ type: 'character' });
                    walkScriptTrees(scriptTrees, (item) => {
                        if (!item.name) return;
                        const isStu = hasStuTag(item.name) && !hasFasTag(item.name);
                        const isFas = hasFasTag(item.name) && !hasStuTag(item.name);
                        const isMvu = hasMvuTag(item.name);
                        if (isStu || isFas || isMvu) {
                            mvuScriptTotal++;
                            if (item.enabled) mvuScriptEnabled++;
                        }
                        if (isStu) {
                            stuScriptTotal++;
                            if (item.enabled) stuScriptEnabled++;
                        } else if (isFas) {
                            fasScriptTotal++;
                            if (item.enabled) fasScriptEnabled++;
                        }
                    });
                } catch (e) {
                    console.warn('[校园卡] 读取角色助手脚本失败:', e);
                }
            }

            state.stuWbTotal = stuWbTotal;
            state.stuWbEnabled = stuWbEnabled;
            state.fasWbTotal = fasWbTotal;
            state.fasWbEnabled = fasWbEnabled;
            state.mvuWbTotal = mvuWbTotal;
            state.mvuWbEnabled = mvuWbEnabled;
            state.initVarFound = initVarFound;
            state.initVarEnabled = initVarEnabled;
            state.initVarRoute = initVarRoute;
            state.initVarContent = initVarContent;
            state.initVarCustomized = initVarFound && initVarContent !== INIT_VAR_STU && initVarContent !== INIT_VAR_FAS;
            state.stuRegexTotal = stuRegexTotal;
            state.stuRegexEnabled = stuRegexEnabled;
            state.fasRegexTotal = fasRegexTotal;
            state.fasRegexEnabled = fasRegexEnabled;
            state.mvuRegexTotal = mvuRegexTotal;
            state.mvuRegexEnabled = mvuRegexEnabled;
            state.stuScriptTotal = stuScriptTotal;
            state.stuScriptEnabled = stuScriptEnabled;
            state.fasScriptTotal = fasScriptTotal;
            state.fasScriptEnabled = fasScriptEnabled;
            state.mvuScriptTotal = mvuScriptTotal;
            state.mvuScriptEnabled = mvuScriptEnabled;

            // 防误伤判定：当前角色绑定世界书中必须包含 [Stu] 或 [Fas] 条目
            const isSupported = (stuWbTotal + fasWbTotal) > 0;
            state.supported = isSupported;
            state.checked = true;

            if (!isSupported) {
                state.unsupportedReason = allWbs.length === 0
                    ? '当前角色卡未绑定世界书，已自动锁定防误改。'
                    : '当前角色卡的世界书中未检测到 [Stu] 或 [Fas] 双线条目，校园卡仅支持「美高生活」角色卡。';
                return state;
            }

            state.unsupportedReason = '';

            // 推断当前世界书实际启用的线路
            let resourceRoute = 'stu';
            if (initVarRoute === 'fas' || (initVarRoute === 'unknown' && fasWbEnabled > stuWbEnabled)) {
                resourceRoute = 'fas';
            } else if (initVarRoute === 'stu' || stuWbEnabled >= fasWbEnabled) {
                resourceRoute = 'stu';
            }
            state.activeRoute = resourceRoute;

            // 推断当前 MVU 是否开启（只要 MVU 世界书条目或 MVU 角色脚本存在且全部处于关闭状态，则视为已关闭）
            const totalMvuItems = mvuWbTotal + mvuScriptTotal;
            const enabledMvuItems = mvuWbEnabled + mvuScriptEnabled;
            state.mvuEnabled = totalMvuItems > 0 ? enabledMvuItems > 0 : true;

            const saveInfo = readSaveRouteInfo();
            state.saveRoute = saveInfo.saveRoute;
            state.saveMvuEnabled = saveInfo.saveMvuEnabled;
            state.saveHasStatData = saveInfo.hasStatData;
            state.saveRoleDetail = saveInfo.roleDetail || '';

            return state;
        };

        // 同步角色资源：角色助手脚本开关、世界书 [InitVar] 正文、世界书条目开关、角色局部正则开关
        const syncResources = async (route, { forceReplaceInitVar = true, mvuEnabled = true } = {}) => {
            const initVarContent = route === 'fas' ? INIT_VAR_FAS : INIT_VAR_STU;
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
                            const desired = desiredScriptEnabled(item.name, route, mvuEnabled);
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
                            const desired = desiredScriptEnabled(item.name, route, mvuEnabled);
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
                if (detected === route) return false;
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
                                    const desired = desiredWorldbookEnabled(entry.name, route, mvuEnabled);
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

                            const desired = desiredWorldbookEnabled(entry.name, route, mvuEnabled);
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
                                const desired = desiredRegexEnabled(r.script_name, route, mvuEnabled);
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
                            const desired = desiredRegexEnabled(r.script_name, route, mvuEnabled);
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
                await inspectEnvironment();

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
                await inspectEnvironment();

                if (!silent && typeof notifyIsland === 'function') {
                    const mvuText = targetMvu ? '' : '（MVU 已关闭）';
                    notifyIsland(`🪪 已同步至${targetRoute === 'fas' ? '教职工线' : '学生线'}${mvuText}`);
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
            if (isSwitching || !state.supported) return;
            isSwitching = true;
            state.modal = null;
            selfWriteGuardUntil = Date.now() + 5000;
            safeRerender();

            const targetLabel = targetRoute === 'fas' ? '教职工线' : '学生线';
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
                await inspectEnvironment();
                state.activeRoute = targetRoute;
                state.pendingNewChatNotice = true;

                state.modal = {
                    type: 'done',
                    targetRoute,
                    title: `已切换为${targetLabel}`,
                    desc: keepMvu
                        ? `角色酒馆助手脚本、世界书条目、[InitVar] 初始变量正文与角色局部正则已全部切换完成。`
                        : `世界书设定、[InitVar] 初始变量正文与角色局部正则已切换完成（当前保持 MVU 关闭的纯剧情模式）。`,
                    highlight: '必须重开新存档才能生效！请在酒馆中点击「开始新聊天」开启新存档，当前存档不会生效且不会被修改。',
                };

                if (typeof notifyIsland === 'function') {
                    notifyIsland(`🪪 已切换为${targetLabel}，请重开新存档`);
                }
            } catch (err) {
                console.error('[校园卡] 切换路线失败:', err);
                state.modal = {
                    type: 'error',
                    title: '切换未能完成',
                    desc: `切换${targetLabel}时发生错误：${(err && err.message) ? err.message : '请检查酒馆助手与世界书权限后重试。'}`,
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

            const route = state.activeRoute === 'fas' ? 'fas' : 'stu';
            const routeLabel = route === 'fas' ? '教职工线' : '学生线';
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
            if (!state.supported || isSwitching) return;
            const targetLabel = targetRoute === 'fas' ? '教职工线' : '学生线';
            const onTag = targetRoute === 'fas' ? CONFIG.prefixFas : CONFIG.prefixStu;
            const offTag = targetRoute === 'fas' ? CONFIG.prefixStu : CONFIG.prefixFas;
            state.modal = {
                type: 'confirm-route',
                targetRoute,
                title: `确认切换至${targetLabel}？`,
                desc: `即将为「美高生活」切换以下四项配置：`,
                items: [
                    state.mvuEnabled
                        ? `角色助手脚本 → 开启 ${onTag} / 关闭 ${offTag}`
                        : `角色助手脚本 → 保持 MVU 关闭状态`,
                    `[InitVar] 初始变量正文 → ${targetLabel}原文（保持关闭）`,
                    `绑定世界书 → 开启 ${onTag} / 关闭 ${offTag}${state.mvuEnabled ? '' : '（MVU 条目保持关闭）'}`,
                    `角色局部正则 → 开启 ${onTag} / 关闭 ${offTag}`,
                ],
                highlight: '重要提醒：切换路线必须重开新存档才能生效，在当前存档中不会生效（当前存档的已有变量不会被改动）。',
            };
            safeRerender();
        };

        const openMvuConfirmModal = (targetMvuEnabled) => {
            if (!state.supported || isSwitching) return;
            const routeLabel = state.activeRoute === 'fas' ? '教职工线' : '学生线';
            if (!targetMvuEnabled) {
                state.modal = {
                    type: 'confirm-mvu',
                    targetMvu: false,
                    title: '确认完全关闭 MVU？',
                    desc: '关闭后将进入「纯剧情模式」，同时停用以下 MVU 资源：',
                    items: [
                        '关闭全部角色 MVU 助手脚本（[Stu] / [Fas] / [mvu_update] / 【属性】）',
                        '关闭世界书中含 [mvu_update]、【属性】 的全部条目',
                        '关闭角色局部正则中含 [mvu_update]、【属性】 的条目',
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

        // ================= 6. 界面渲染 =================
        const renderCrestSvg = () => `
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

            let actionsHtml = `<button type="button" class="cc-modal-btn is-primary" data-cc-action="modal-close">我知道了</button>`;
            if (m.type === 'confirm-route') {
                actionsHtml = `
                    <button type="button" class="cc-modal-btn is-cancel" data-cc-action="modal-cancel">取消</button>
                    <button type="button" class="cc-modal-btn ${m.targetRoute === 'fas' ? 'is-fas' : 'is-primary'}" data-cc-action="modal-confirm-route" data-cc-route="${m.targetRoute}">确认切换</button>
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
            const routeLabel = state.activeRoute === 'fas' ? '教职工线' : '学生线';
            return `
                <div class="cc-editor-sheet" role="dialog" aria-modal="true">
                    <div class="cc-editor-bar">
                        <button type="button" class="cc-editor-bar-btn" data-cc-action="editor-cancel" ${isSavingInitVar ? 'disabled' : ''}>取消</button>
                        <div class="cc-editor-title">编辑 ${CONFIG.initVarTag}</div>
                        <button type="button" class="cc-editor-bar-btn is-save" data-cc-action="editor-save" ${isSavingInitVar ? 'disabled' : ''}>${isSavingInitVar ? '保存中…' : '保存'}</button>
                    </div>
                    <div class="cc-editor-toolbar">
                        <div class="cc-editor-hint">直接保存到世界书 ${CONFIG.initVarTag} 条目（保持原开关状态）</div>
                        <button type="button" class="cc-editor-reset" data-cc-action="editor-reset" ${isSavingInitVar ? 'disabled' : ''}>恢复${routeLabel}默认</button>
                    </div>
                    <div class="cc-editor-wrap">
                        <textarea class="cc-editor-textarea" id="cc-initvar-textarea" spellcheck="false">${escapeHtml(state.editorDraft)}</textarea>
                    </div>
                </div>
            `;
        };

        const render = (viewport) => {
            if (!viewport) return;

            const userName = (typeof getUserName === 'function' && getUserName()) || '校园成员';
            const isSupported = state.supported;
            const activeRoute = state.activeRoute === 'fas' ? 'fas' : 'stu';
            const isFas = activeRoute === 'fas';
            const mvuOn = state.mvuEnabled;

            const passClass = !isSupported ? 'is-locked' : (isFas ? 'is-fas' : 'is-stu');
            const badgeText = !isSupported
                ? '已锁定'
                : (isFas ? '教职工证' : '学生证');

            let holderRole = '当前角色卡未匹配校园双线';
            if (isSupported) {
                const baseRole = isFas ? '教职员工（教职工线）' : '全日制在校生（学生线）';
                holderRole = (state.saveRoleDetail && state.saveRoute === activeRoute)
                    ? `${baseRole} · ${state.saveRoleDetail}`
                    : baseRole;
            }

            const cardNo = !isSupported
                ? 'NO. ---- ---- ----'
                : (isFas ? 'ID. WCMH-FAS-2024' : 'ID. WCMH-STU-2024');

            let passStatusText = '正在检测角色环境…';
            if (state.checked) {
                if (!isSupported) {
                    passStatusText = '已自动锁定 · 防止误改其他角色卡';
                } else if (isSwitching) {
                    passStatusText = '正在同步脚本、世界书与正则…';
                } else if (state.pendingNewChatNotice || (state.saveRoute && state.saveRoute !== activeRoute)) {
                    passStatusText = `${isFas ? '教职工线' : '学生线'}已就绪 · 请重开新存档生效`;
                } else if (!mvuOn) {
                    passStatusText = `${isFas ? '教职工线' : '学生线'} · 纯剧情模式（MVU 已关闭）`;
                } else {
                    passStatusText = `${isFas ? '教职工线' : '学生线'}运行中 · 多存档自动保护`;
                }
            }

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
                const saveLabel = state.saveRoute === 'fas' ? '教职工线' : '学生线';
                const targetLabel = isFas ? '教职工线' : '学生线';
                bannerHtml = `
                    <div class="cc-banner is-warn">
                        <span class="cc-banner-icon">⚠️</span>
                        <div class="cc-banner-text">
                            <strong>请重开新存档使「${targetLabel}」生效</strong><br>
                            ${state.saveRoute ? `当前存档仍保持「${saveLabel}」变量不变，切换路线不会影响当前存档。` : '切换路线必须重开新存档才能生效，在当前存档中不会生效。'}
                        </div>
                    </div>
                `;
            }

            // 资源状态检视数据
            const scriptTotal = state.mvuScriptTotal;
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
                    scriptSub = `未在角色脚本中检测到 ${CONFIG.prefixStu} / ${CONFIG.prefixFas} 或 MVU 脚本`;
                } else if (!mvuOn) {
                    scriptPillClass = 'is-muted';
                    scriptPillText = `已全关 0/${scriptTotal}`;
                    scriptSub = `MVU 已关闭（学生 0/${state.stuScriptTotal} · 教职工 0/${state.fasScriptTotal}）`;
                } else {
                    scriptPillClass = isFas ? 'is-fas' : 'is-stu';
                    scriptPillText = isFas
                        ? `[Fas] ${state.fasScriptEnabled}/${state.fasScriptTotal} 开`
                        : `[Stu] ${state.stuScriptEnabled}/${state.stuScriptTotal} 开`;
                    scriptSub = `角色助手脚本：学生 ${state.stuScriptEnabled}/${state.stuScriptTotal} · 教职工 ${state.fasScriptEnabled}/${state.fasScriptTotal}`;
                }
            }

            const initVarPillClass = !state.initVarFound
                ? 'is-warn'
                : (state.initVarRoute === 'fas' ? 'is-fas' : (state.initVarRoute === 'stu' ? 'is-stu' : 'is-muted'));
            const initVarPillText = !state.initVarFound
                ? '未找到条目'
                : (state.initVarCustomized
                    ? `${state.initVarRoute === 'fas' ? '教职工' : (state.initVarRoute === 'stu' ? '学生' : '已')}自定义`
                    : (state.initVarRoute === 'fas' ? '教职工线原文' : (state.initVarRoute === 'stu' ? '学生线原文' : '待同步')));
            const initVarSub = !state.initVarFound
                ? `世界书中未检测到含 ${CONFIG.initVarTag} 的条目`
                : `保存于世界书正文，保持原有${state.initVarEnabled ? '开启' : '关闭'}状态`;

            const wbPillClass = !isSupported ? 'is-muted' : (isFas ? 'is-fas' : 'is-stu');
            const wbPillText = !isSupported
                ? '未匹配'
                : (isFas ? `[Fas] ${state.fasWbEnabled}/${state.fasWbTotal} 开` : `[Stu] ${state.stuWbEnabled}/${state.stuWbTotal} 开`);
            const wbSub = !isSupported
                ? '无 [Stu] / [Fas] 前缀条目'
                : `学生 ${state.stuWbEnabled}/${state.stuWbTotal} · 教职工 ${state.fasWbEnabled}/${state.fasWbTotal} · MVU条目 ${state.mvuWbEnabled}/${state.mvuWbTotal}`;

            const regexTotal = state.stuRegexTotal + state.fasRegexTotal;
            const regexPillClass = (!isSupported || regexTotal === 0) ? 'is-muted' : (isFas ? 'is-fas' : 'is-stu');
            const regexPillText = !isSupported
                ? '未匹配'
                : (regexTotal === 0 ? '无前缀正则' : (isFas ? `[Fas] ${state.fasRegexEnabled}/${state.fasRegexTotal} 开` : `[Stu] ${state.stuRegexEnabled}/${state.stuRegexTotal} 开`));
            const regexSub = !isSupported
                ? '仅作用于角色局部正则'
                : `角色局部正则：学生 ${state.stuRegexEnabled}/${state.stuRegexTotal} · 教职工 ${state.fasRegexEnabled}/${state.fasRegexTotal}`;

            viewport.innerHTML = `
                <div class="cc-container">
                    <div class="cc-header">
                        <div class="cc-header-left">
                            <div class="cc-title">校园卡</div>
                            <div class="cc-subtitle">WCMH Digital Pass</div>
                        </div>
                        <button type="button" class="cc-icon-btn ${isSyncing ? 'is-spinning' : ''}" data-cc-action="refresh" title="重新检测并同步当前存档线路">
                            ${renderRefreshSvg()}
                        </button>
                    </div>

                    <div class="cc-body scroll-y">
                        <div class="cc-pass ${passClass}">
                            <div class="cc-pass-top">
                                <div class="cc-school-brand">
                                    <div class="cc-crest">${renderCrestSvg()}</div>
                                    <div class="cc-school-text">
                                        <div class="cc-school-cn">西海岸纪念高中</div>
                                        <div class="cc-school-en">West Coast Memorial High</div>
                                    </div>
                                </div>
                                <div class="cc-pass-badge">${badgeText}</div>
                            </div>

                            <div class="cc-pass-middle">
                                <div class="cc-avatar-wrap">${renderAvatarBlock(userName)}</div>
                                <div class="cc-holder-info">
                                    <div class="cc-holder-name">${escapeHtml(userName)}</div>
                                    <div class="cc-holder-role">${escapeHtml(holderRole)}</div>
                                    <div class="cc-holder-meta">
                                        <span class="cc-holder-id">${cardNo}</span>
                                        ${isSupported && !mvuOn ? '<span class="cc-holder-mvu-tag">MVU OFF</span>' : ''}
                                    </div>
                                </div>
                            </div>

                            <div class="cc-pass-footer">
                                <div class="cc-chip-group">
                                    <span class="cc-ic-chip" aria-hidden="true"></span>
                                    <span class="cc-pass-status-text">${escapeHtml(passStatusText)}</span>
                                </div>
                                <span class="cc-pass-term">2024 FALL</span>
                            </div>
                        </div>

                        ${bannerHtml}

                        <div class="cc-section-head">
                            <span class="cc-section-title">身份路线切换</span>
                            <span class="cc-section-hint">切换后需重开新存档</span>
                        </div>

                        <div class="cc-route-grid">
                            <button type="button"
                                class="cc-route-card is-stu ${isSupported && !isFas ? 'is-active' : ''}"
                                data-cc-action="select-route"
                                data-cc-route="stu"
                                ${(!isSupported || isSwitching) ? 'disabled' : ''}>
                                <div class="cc-route-top">
                                    <span class="cc-route-icon is-stu">🎓</span>
                                    ${isSupported && !isFas ? '<span class="cc-route-check is-stu">当前配置</span>' : ''}
                                </div>
                                <div class="cc-route-name">学生线</div>
                                <div class="cc-route-desc">校园正门开局 · 社交阶层、社团、放纵度与 SNS 粉丝</div>
                                <div class="cc-route-cta">${!isSupported ? '已锁定' : (!isFas ? '已选定 [Stu]' : '点击切换 →')}</div>
                            </button>

                            <button type="button"
                                class="cc-route-card is-fas ${isSupported && isFas ? 'is-active' : ''}"
                                data-cc-action="select-route"
                                data-cc-route="fas"
                                ${(!isSupported || isSwitching) ? 'disabled' : ''}>
                                <div class="cc-route-top">
                                    <span class="cc-route-icon is-fas">🏛️</span>
                                    ${isSupported && isFas ? '<span class="cc-route-check is-fas">当前配置</span>' : ''}
                                </div>
                                <div class="cc-route-name">教职工线</div>
                                <div class="cc-route-desc">教职工停车场开局 · 职位层级、声誉、风险、口碑与越界度</div>
                                <div class="cc-route-cta">${!isSupported ? '已锁定' : (isFas ? '已选定 [Fas]' : '点击切换 →')}</div>
                            </button>
                        </div>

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
                            切换历史存档时会自动静默同步对应线路的助手脚本、世界书、正则与 MVU 状态，不会改动已有存档的变量数据。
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
                if (action === 'toggle-mvu') {
                    if (!state.supported || isSwitching) return;
                    openMvuConfirmModal(!state.mvuEnabled);
                    return;
                }
                if (action === 'edit-initvar') {
                    if (!state.supported || !state.initVarFound || isSwitching) return;
                    state.editorDraft = state.initVarContent || (state.activeRoute === 'fas' ? INIT_VAR_FAS : INIT_VAR_STU);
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
                    state.editorDraft = state.activeRoute === 'fas' ? INIT_VAR_FAS : INIT_VAR_STU;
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
                    if (!route || !state.supported || isSwitching) return;
                    if (route === state.activeRoute && !state.pendingNewChatNotice) {
                        if (typeof notifyIsland === 'function') {
                            notifyIsland(`🪪 当前已是${route === 'fas' ? '教职工线' : '学生线'}配置`);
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
                    if (route === 'stu' || route === 'fas') {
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

        // 启动预加载完成后，立刻针对当前存档执行一次静默同步
        setTimeout(() => {
            syncForCurrentChat({ silent: true });
        }, 0);

        return {
            id: APP_ID,
            render,
            onChatSync: () => {
                if (!state.checked && !isSyncing) {
                    inspectEnvironment().then(() => safeRerender()).catch(() => {});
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