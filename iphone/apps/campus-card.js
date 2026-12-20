// ============================================================================
// iOS 全景智能终端系统 — 独立应用模块：校园卡 (Campus Card)
// 仓库路径：https://github.com/Seven2475/Seven-scripts/blob/main/iphone/apps/campus-card.js
// 适用角色卡：西海岸纪念高中 (West Coast Memorial High)
// 功能说明：
//   - 一键切换 学生线 ([Stu]) / 教职工线 ([Fas]) 四项核心 MVU 资源：
//     1. MVU 变量结构 (StudentSchema / FacultySchema 动态注册)
//     2. 世界书唯一 [InitVar] 初始变量正文替换（不改开关状态，原文一字不动）
//     3. 角色绑定世界书 [Stu] / [Fas] 前缀条目批量开关
//     4. 角色局部正则 (scope: 'character') [Stu] / [Fas] 前缀批量开关
//   - 严格脏检查（无变更不写世界书/正则）+ 自触发冷却保护，杜绝开场白反复刷新与弹窗回退
//   - 切换前后原生风格弹窗强提醒（切换路线必须重开新存档才能生效）
//   - 非西海岸纪念高中角色卡自动锁定防误改
//   - 启动预加载与 CHAT_CHANGED 多存档防串线自动同步（不改旧存档 stat_data）
// ============================================================================

(function registerCampusCardPhoneApp(globalScope) {
    'use strict';

    const APP_ID = 'campus-card';

    // ================= 基础配置 =================
    const CONFIG = {
        prefixStu: '[Stu]',      // 学生线前缀（世界书 & 角色局部正则）
        prefixFas: '[Fas]',      // 教职工线前缀（世界书 & 角色局部正则）
        initVarTag: '[InitVar]', // 世界书中唯一初始变量条目的名称关键词
    };

    const MVU_ZOD_URLS = [
        'https://testingcf.jsdelivr.net/gh/StageDog/tavern_resource/dist/util/mvu_zod.js',
        'https://cdn.jsdelivr.net/gh/StageDog/tavern_resource/dist/util/mvu_zod.js',
        'https://fastly.jsdelivr.net/gh/StageDog/tavern_resource/dist/util/mvu_zod.js',
    ];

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
        /* 证件照容器：强制撑满主手机 .npc-avatar，避免 38px 圆形截断或缩水 */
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

        /* iOS 设置列表风格：四项状态检视 */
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

        const clampVal = (v, min, max) => {
            const lodash = resolveApi('_');
            if (lodash && typeof lodash.clamp === 'function') {
                return lodash.clamp(v, min, max);
            }
            const num = Number(v);
            if (Number.isNaN(num)) return min;
            return Math.min(max, Math.max(min, num));
        };

        const pickPositiveItems = (data) => {
            const lodash = resolveApi('_');
            if (lodash && typeof lodash.pickBy === 'function') {
                return lodash.pickBy(data, (item) => item && item.数量 > 0);
            }
            const out = {};
            if (data && typeof data === 'object') {
                Object.keys(data).forEach((k) => {
                    if (data[k] && data[k].数量 > 0) out[k] = data[k];
                });
            }
            return out;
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

        // 动态加载 mvu_zod.js（兼容外置 App 的 new Function 执行环境）
        let cachedRegisterMvuSchema = null;
        let cachedZodFromModule = null;
        let mvuLoadPromise = null;

        const loadMvuZodModule = async () => {
            if (typeof cachedRegisterMvuSchema === 'function') {
                return cachedRegisterMvuSchema;
            }
            const directFn = resolveApi('registerMvuSchema');
            if (typeof directFn === 'function') {
                cachedRegisterMvuSchema = directFn;
                return cachedRegisterMvuSchema;
            }
            if (mvuLoadPromise) return mvuLoadPromise;

            mvuLoadPromise = (async () => {
                let lastErr = null;
                for (const url of MVU_ZOD_URLS) {
                    try {
                        const mod = await import(/* @vite-ignore */ url);
                        const fn = (mod && typeof mod.registerMvuSchema === 'function')
                            ? mod.registerMvuSchema
                            : (mod && mod.default && typeof mod.default.registerMvuSchema === 'function' ? mod.default.registerMvuSchema : null);
                        if (mod && mod.z) cachedZodFromModule = mod.z;
                        if (typeof fn === 'function') {
                            cachedRegisterMvuSchema = fn;
                            return fn;
                        }
                    } catch (err) {
                        lastErr = err;
                    }
                }
                throw lastErr || new Error('无法加载 mvu_zod.js');
            })();

            try {
                return await mvuLoadPromise;
            } finally {
                mvuLoadPromise = null;
            }
        };

        // 惰性构建两套 Zod Schema（保留原学生线/教职工线全部字段与约束，修正学生口碑为 0..100）
        let cachedSchemas = null;
        const getSchemas = () => {
            if (cachedSchemas) return cachedSchemas;
            const z = resolveApi('z') || cachedZodFromModule;
            if (!z || typeof z.object !== 'function') {
                throw new Error('未检测到全局 Zod (z) 对象，请确认酒馆助手已启用');
            }

            const StudentSchema = z.object({
                世界: z.object({
                    当前日期: z.string(),
                    当前时间: z.string(),
                    当前地点: z.string(),
                }),

                主角: z.object({
                    基础属性: z.object({
                        智力: z.coerce.number().transform((v) => clampVal(v, 0, 100)),
                        魅力: z.coerce.number().transform((v) => clampVal(v, 0, 100)),
                        力量: z.coerce.number().transform((v) => clampVal(v, 0, 100)),
                        金钱: z.coerce.number().transform((v) => Math.max(0, v)),
                        放纵度: z.coerce.number().transform((v) => clampVal(v, 0, 100)),
                    }),
                    校园状态: z.object({
                        社交阶层: z.enum(['顶层精英', '中层骨干', '边缘群体', '游离群体', '未定']).or(z.string()),
                        名声值: z.coerce.number().transform((v) => clampVal(v, 0, 100)),
                        违纪记录: z.coerce.number().transform((v) => Math.max(0, v)),
                        SNS粉丝数: z.coerce.number().transform((v) => Math.max(0, v)),
                    }),
                    物品栏: z
                        .record(
                            z.string().describe('物品名'),
                            z.object({
                                描述: z.string(),
                                数量: z.coerce.number(),
                            })
                        )
                        .transform((data) => pickPositiveItems(data))
                        .default({}),
                    社团: z
                        .record(
                            z.string().describe('社团名'),
                            z.object({
                                职位: z.string(),
                                活跃度: z.coerce.number(),
                            })
                        )
                        .default({}),
                }),

                社交网络: z
                    .record(
                        z.string().describe('NPC名字'),
                        z.object({
                            好感度: z.coerce.number().transform((v) => clampVal(v, -100, 100)),
                            关系状态: z.string(),
                        })
                    )
                    .default({}),
            });

            const FacultySchema = z.object({
                世界: z.object({
                    当前日期: z.string(),
                    当前时间: z.string(),
                    当前地点: z.string(),
                }),

                主角: z.object({
                    基础属性: z.object({
                        智力: z.coerce.number().transform((v) => clampVal(v, 0, 100)),
                        魅力: z.coerce.number().transform((v) => clampVal(v, 0, 100)),
                        金钱: z.coerce.number().transform((v) => Math.max(0, v)),
                        越界度: z.coerce.number().transform((v) => clampVal(v, 0, 100)),
                    }),
                    校园状态: z.object({
                        职位层级: z.enum(['管理层', '高级教职', '普通教职', '初级教职', '非教学岗']).or(z.string()),
                        具体职务: z.string(),
                        职业声誉: z.coerce.number().transform((v) => clampVal(v, -100, 100)),
                        职位风险: z.coerce.number().transform((v) => clampVal(v, 0, 100)),
                        学生口碑: z.coerce.number().transform((v) => clampVal(v, 0, 100)),
                    }),
                    物品栏: z
                        .record(
                            z.string().describe('物品名'),
                            z.object({
                                描述: z.string(),
                                数量: z.coerce.number(),
                            })
                        )
                        .transform((data) => pickPositiveItems(data))
                        .default({}),
                    指导职务: z
                        .record(
                            z.string().describe('社团或运动队名'),
                            z.object({
                                职务: z.string(),
                                掌控度: z.coerce.number().transform((v) => clampVal(v, 0, 100)),
                            })
                        )
                        .default({}),
                }),

                社交网络: z
                    .record(
                        z.string().describe('NPC名字'),
                        z.object({
                            好感度: z.coerce.number().transform((v) => clampVal(v, -100, 100)),
                            关系状态: z.string(),
                        })
                    )
                    .default({}),
            });

            cachedSchemas = { StudentSchema, FacultySchema };
            return cachedSchemas;
        };

        // ================= 5. 运行时状态 =================
        let currentSchemaRoute = null;
        let schemaDisposer = null;
        let isSwitching = false;
        let isSyncing = false;
        let isDestroyed = false;
        let lastSyncedChatKey = '';
        let selfWriteGuardUntil = 0; // 写入角色正则/世界书后的冷却时间戳，防止酒馆触发 CHAT_CHANGED 导致死循环

        const state = {
            checked: false,
            supported: false,
            unsupportedReason: '',
            activeRoute: 'stu',          // 当前世界书/资源所处线路 ('stu' | 'fas')
            saveRoute: null,             // 当前存档已绑定的线路 ('stu' | 'fas' | null)
            saveHasStatData: false,      // 当前存档是否已初始化 MVU stat_data
            saveRoleDetail: '',          // 从当前存档 stat_data 读取到的具体职务/社交阶层
            schemaRoute: null,           // 当前已注册的 MVU Schema ('stu' | 'fas' | null)
            schemaError: '',
            wbNames: [],
            stuWbTotal: 0,
            stuWbEnabled: 0,
            fasWbTotal: 0,
            fasWbEnabled: 0,
            initVarFound: false,
            initVarEnabled: false,
            initVarRoute: 'unknown',     // 'stu' | 'fas' | 'unknown'
            stuRegexTotal: 0,
            stuRegexEnabled: 0,
            fasRegexTotal: 0,
            fasRegexEnabled: 0,
            pendingNewChatNotice: false, // 刚切换完，等待玩家重开新存档
            modal: null,                 // { type: 'confirm' | 'done' | 'error', targetRoute?, title, desc, highlight?, items? }
        };

        const safeRerender = () => {
            if (isDestroyed) return;
            if (uiState && uiState.isPhoneOpen && uiState.currentApp === APP_ID && typeof renderCurrentApp === 'function') {
                renderCurrentApp();
            }
        };

        const disposeSchema = () => {
            try {
                if (typeof schemaDisposer === 'function') {
                    schemaDisposer();
                } else if (schemaDisposer && typeof schemaDisposer.stop === 'function') {
                    schemaDisposer.stop();
                }
            } catch (e) {
                console.warn('[校园卡] 释放旧 Schema 时出错:', e);
            }
            schemaDisposer = null;
            currentSchemaRoute = null;
            state.schemaRoute = null;
        };

        const applySchema = async (route) => {
            if (route !== 'stu' && route !== 'fas') return;
            if (currentSchemaRoute === route && schemaDisposer) {
                state.schemaRoute = route;
                state.schemaError = '';
                return;
            }
            try {
                const registerFn = await loadMvuZodModule();
                const { StudentSchema, FacultySchema } = getSchemas();
                disposeSchema();
                const targetSchema = route === 'fas' ? FacultySchema : StudentSchema;
                schemaDisposer = registerFn(targetSchema);
                currentSchemaRoute = route;
                state.schemaRoute = route;
                state.schemaError = '';
            } catch (err) {
                state.schemaError = (err && err.message) ? err.message : 'Schema 注册失败';
                console.warn('[校园卡] 动态注册 MVU Schema 失败:', err);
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
            let statRoute = null;
            let roleDetail = '';
            let hasStatData = false;

            if (typeof getVarsFn === 'function') {
                try {
                    const chatVars = getVarsFn({ type: 'chat' }) || {};
                    if (chatVars._card_route === 'stu' || chatVars._card_route === 'fas') {
                        explicitRoute = chatVars._card_route;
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

            return {
                explicitRoute,
                statRoute,
                saveRoute: statRoute || explicitRoute || null,
                roleDetail,
                hasStatData,
            };
        };

        // 检视当前角色卡的世界书、[InitVar]、角色局部正则与存档状态（纯只读，不会触发酒馆刷新）
        const inspectEnvironment = async () => {
            const allWbs = getCharBoundWorldbooks();
            state.wbNames = allWbs;

            let stuWbTotal = 0;
            let stuWbEnabled = 0;
            let fasWbTotal = 0;
            let fasWbEnabled = 0;
            let initVarFound = false;
            let initVarEnabled = false;
            let initVarRoute = 'unknown';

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
                                initVarRoute = detectRouteFromInitVarText(entry.content);
                                continue;
                            }
                            if (entry.name.startsWith(CONFIG.prefixStu)) {
                                stuWbTotal++;
                                if (entry.enabled) stuWbEnabled++;
                            } else if (entry.name.startsWith(CONFIG.prefixFas)) {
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
            const getRegexFn = resolveApi('getTavernRegexes') || resolveApi('getRegexes');
            if (typeof getRegexFn === 'function') {
                try {
                    const regexes = await getRegexFn({ scope: 'character' });
                    if (Array.isArray(regexes)) {
                        for (const r of regexes) {
                            if (!r || !r.script_name) continue;
                            if (r.script_name.startsWith(CONFIG.prefixStu)) {
                                stuRegexTotal++;
                                if (r.enabled) stuRegexEnabled++;
                            } else if (r.script_name.startsWith(CONFIG.prefixFas)) {
                                fasRegexTotal++;
                                if (r.enabled) fasRegexEnabled++;
                            }
                        }
                    }
                } catch (e) {
                    console.warn('[校园卡] 读取角色局部正则失败:', e);
                }
            }

            state.stuWbTotal = stuWbTotal;
            state.stuWbEnabled = stuWbEnabled;
            state.fasWbTotal = fasWbTotal;
            state.fasWbEnabled = fasWbEnabled;
            state.initVarFound = initVarFound;
            state.initVarEnabled = initVarEnabled;
            state.initVarRoute = initVarRoute;
            state.stuRegexTotal = stuRegexTotal;
            state.stuRegexEnabled = stuRegexEnabled;
            state.fasRegexTotal = fasRegexTotal;
            state.fasRegexEnabled = fasRegexEnabled;

            // 防误伤判定：当前角色绑定世界书中必须包含 [Stu] 或 [Fas] 条目
            const isSupported = (stuWbTotal + fasWbTotal) > 0;
            state.supported = isSupported;
            state.checked = true;

            if (!isSupported) {
                state.unsupportedReason = allWbs.length === 0
                    ? '当前角色卡未绑定世界书，已自动锁定防误改。'
                    : '当前角色卡的世界书中未检测到 [Stu] 或 [Fas] 双线条目，校园卡仅支持「西海岸纪念高中」角色卡。';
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

            const saveInfo = readSaveRouteInfo();
            state.saveRoute = saveInfo.saveRoute;
            state.saveHasStatData = saveInfo.hasStatData;
            state.saveRoleDetail = saveInfo.roleDetail || '';

            return state;
        };

        // 同步世界书 [InitVar] 正文、世界书 [Stu]/[Fas] 开关、角色局部正则开关
        // 关键修复：先严格比对差异（脏检查），只有实际需要修改时才调用写入 API，避免无意义写入触发酒馆反复重载开场白
        const syncResources = async (route) => {
            const onPrefix = route === 'fas' ? CONFIG.prefixFas : CONFIG.prefixStu;
            const offPrefix = route === 'fas' ? CONFIG.prefixStu : CONFIG.prefixFas;
            const initVarContent = route === 'fas' ? INIT_VAR_FAS : INIT_VAR_STU;
            const initVarKey = CONFIG.initVarTag.toLowerCase();

            let didMutate = false;

            // 1. 仅在有差异时替换 [InitVar] 正文（不改开关状态）+ 批量开关世界书条目
            const getWbFn = resolveApi('getWorldbook');
            const updateWbFn = resolveApi('updateWorldbookWith');
            const allWbs = getCharBoundWorldbooks();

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
                                        return entry.content !== initVarContent;
                                    }
                                    if (entry.name.startsWith(onPrefix)) return !entry.enabled;
                                    if (entry.name.startsWith(offPrefix)) return Boolean(entry.enabled);
                                    return false;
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
                                entry.content = initVarContent;
                                continue;
                            }

                            if (entry.name.startsWith(onPrefix)) {
                                entry.enabled = true;
                            } else if (entry.name.startsWith(offPrefix)) {
                                entry.enabled = false;
                            }
                        }
                        return entries;
                    });
                }
            }

            // 2. 仅在有差异时批量开关角色局部正则（写入角色正则会触发酒馆刷新消息，因此无差异时严禁调用）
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
                                if (r.script_name.startsWith(onPrefix)) return !r.enabled;
                                if (r.script_name.startsWith(offPrefix)) return Boolean(r.enabled);
                                return false;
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
                            if (r.script_name.startsWith(onPrefix)) {
                                r.enabled = true;
                            } else if (r.script_name.startsWith(offPrefix)) {
                                r.enabled = false;
                            }
                        }
                        return regexes;
                    }, { scope: 'character' });
                }
            }

            return didMutate;
        };

        // 打开/切换存档时的静默自动同步（多存档防串线 + 自动注册 Schema）
        const syncForCurrentChat = async ({ silent = true, force = false } = {}) => {
            if (isSyncing || isSwitching || isDestroyed) return;

            const chatKey = safeGetChatKey();
            // 冷却期内忽略自身写入触发的重复事件
            if (!force && Date.now() < selfWriteGuardUntil && chatKey && chatKey === lastSyncedChatKey) {
                return;
            }
            // 同一个存档已经同步过且非手动强制刷新时，仅做只读检查，不再重复写入
            if (!force && chatKey && chatKey === lastSyncedChatKey && state.checked) {
                await inspectEnvironment();
                safeRerender();
                return;
            }

            isSyncing = true;
            try {
                await inspectEnvironment();

                // 非目标角色卡：自动释放已注册的 WCMH Schema，防止污染其他角色卡
                if (!state.supported) {
                    disposeSchema();
                    state.pendingNewChatNotice = false;
                    lastSyncedChatKey = chatKey;
                    safeRerender();
                    return;
                }

                // 确定本存档对应的线路：优先存档既有 stat_data / _card_route，否则跟随当前世界书资源
                const saveInfo = readSaveRouteInfo();
                const targetRoute = saveInfo.saveRoute || state.activeRoute || 'stu';

                // 若该存档已有 stat_data 但尚未写入 _card_route，静默补记（绝不修改 stat_data）
                if (!saveInfo.explicitRoute && saveInfo.statRoute) {
                    const assignVarsFn = resolveApi('insertOrAssignVariables');
                    if (typeof assignVarsFn === 'function') {
                        try {
                            await assignVarsFn({ _card_route: saveInfo.statRoute }, { type: 'chat' });
                        } catch (e) {}
                    }
                }

                // 静默注册对应线路 Schema，并仅在资源与存档线路不一致时同步回该存档线路
                await applySchema(targetRoute);
                await syncResources(targetRoute);

                lastSyncedChatKey = chatKey;
                state.pendingNewChatNotice = false;
                await inspectEnvironment();

                if (!silent && typeof notifyIsland === 'function') {
                    notifyIsland(`🪪 已同步至${targetRoute === 'fas' ? '教职工线' : '学生线'}`);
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
            try {
                // 1. 切换世界书条目开关、[InitVar] 原文、角色局部正则开关
                await syncResources(targetRoute);
                // 2. 动态注册对应 MVU Schema
                await applySchema(targetRoute);
                // 3. 若当前存档尚无 stat_data（全新空白存档未开始），才记录 _card_route；已有旧存档绝不覆盖，防止旧存档串线
                const saveInfo = readSaveRouteInfo();
                if (!saveInfo.hasStatData) {
                    const assignVarsFn = resolveApi('insertOrAssignVariables');
                    if (typeof assignVarsFn === 'function') {
                        try {
                            await assignVarsFn({ _card_route: targetRoute }, { type: 'chat' });
                        } catch (e) {}
                    }
                }

                lastSyncedChatKey = safeGetChatKey();
                await inspectEnvironment();
                state.activeRoute = targetRoute;
                state.pendingNewChatNotice = true;

                // 4. 弹出切换完成强提醒弹窗
                state.modal = {
                    type: 'done',
                    targetRoute,
                    title: `已切换为${targetLabel}`,
                    desc: `世界书条目、[InitVar] 初始变量正文、角色局部正则与 MVU 变量结构 (${targetRoute === 'fas' ? 'FacultySchema' : 'StudentSchema'}) 已全部就绪。`,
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

        const openSwitchConfirmModal = (targetRoute) => {
            if (!state.supported || isSwitching) return;
            const targetLabel = targetRoute === 'fas' ? '教职工线' : '学生线';
            state.modal = {
                type: 'confirm',
                targetRoute,
                title: `确认切换至${targetLabel}？`,
                desc: `即将为「西海岸纪念高中」切换以下四项配置：`,
                items: [
                    `MVU 变量结构 → ${targetRoute === 'fas' ? 'FacultySchema' : 'StudentSchema'}`,
                    `[InitVar] 初始变量正文 → ${targetLabel}原文（保持关闭）`,
                    `绑定世界书 → 开启 ${targetRoute === 'fas' ? '[Fas]' : '[Stu]'} / 关闭 ${targetRoute === 'fas' ? '[Stu]' : '[Fas]'}`,
                    `角色局部正则 → 开启 ${targetRoute === 'fas' ? '[Fas]' : '[Stu]'} / 关闭 ${targetRoute === 'fas' ? '[Stu]' : '[Fas]'}`,
                ],
                highlight: '重要提醒：切换路线必须重开新存档才能生效，在当前存档中不会生效（当前存档的已有变量不会被改动）。',
            };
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

            const actionsHtml = m.type === 'confirm'
                ? `
                    <button type="button" class="cc-modal-btn is-cancel" data-cc-action="modal-cancel">取消</button>
                    <button type="button" class="cc-modal-btn ${m.targetRoute === 'fas' ? 'is-fas' : 'is-primary'}" data-cc-action="modal-confirm" data-cc-route="${m.targetRoute}">确认切换</button>
                `
                : `
                    <button type="button" class="cc-modal-btn is-primary" data-cc-action="modal-close">我知道了</button>
                `;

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

        const render = (viewport) => {
            if (!viewport) return;

            const userName = (typeof getUserName === 'function' && getUserName()) || '校园成员';
            const isSupported = state.supported;
            const activeRoute = state.activeRoute === 'fas' ? 'fas' : 'stu';
            const isFas = activeRoute === 'fas';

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
                    passStatusText = '正在切换世界书、正则与变量结构…';
                } else if (state.pendingNewChatNotice || (state.saveRoute && state.saveRoute !== activeRoute)) {
                    passStatusText = `${isFas ? '教职工线' : '学生线'}已就绪 · 请重开新存档生效`;
                } else {
                    passStatusText = `${isFas ? '教职工线' : '学生线'}运行中 · 多存档自动保护`;
                }
            }

            // 顶部提示条（仅在未匹配角色卡、或刚切换待重开新存档时展示）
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

            // 四项状态检视数据
            const schemaPillClass = state.schemaError
                ? 'is-warn'
                : (state.schemaRoute === 'fas' ? 'is-fas' : (state.schemaRoute === 'stu' ? 'is-stu' : 'is-muted'));
            const schemaPillText = state.schemaError
                ? '加载异常'
                : (state.schemaRoute === 'fas' ? 'FacultySchema' : (state.schemaRoute === 'stu' ? 'StudentSchema' : '未注册'));
            const schemaSub = state.schemaError
                ? state.schemaError
                : (state.schemaRoute ? '已通过 registerMvuSchema 动态注册' : '将在匹配角色卡时自动注册');

            const initVarPillClass = !state.initVarFound
                ? 'is-warn'
                : (state.initVarRoute === 'fas' ? 'is-fas' : (state.initVarRoute === 'stu' ? 'is-stu' : 'is-muted'));
            const initVarPillText = !state.initVarFound
                ? '未找到条目'
                : (state.initVarRoute === 'fas' ? '教职工线原文' : (state.initVarRoute === 'stu' ? '学生线原文' : '待同步'));
            const initVarSub = !state.initVarFound
                ? `世界书中未检测到含 ${CONFIG.initVarTag} 的条目`
                : `仅替换正文，保持原有${state.initVarEnabled ? '开启' : '关闭'}状态`;

            const wbPillClass = !isSupported ? 'is-muted' : (isFas ? 'is-fas' : 'is-stu');
            const wbPillText = !isSupported
                ? '未匹配'
                : (isFas ? `[Fas] ${state.fasWbEnabled}/${state.fasWbTotal} 开` : `[Stu] ${state.stuWbEnabled}/${state.stuWbTotal} 开`);
            const wbSub = !isSupported
                ? '无 [Stu] / [Fas] 前缀条目'
                : `学生 ${state.stuWbEnabled}/${state.stuWbTotal} · 教职工 ${state.fasWbEnabled}/${state.fasWbTotal}（共用条目不变）`;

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

                        <div class="cc-section-head">
                            <span class="cc-section-title">MVU 资源同步状态</span>
                            <span class="cc-section-hint">${isSupported ? '4 项联动' : '未激活'}</span>
                        </div>

                        <div class="cc-list-card">
                            <div class="cc-list-row">
                                <div class="cc-row-left">
                                    <div class="cc-row-label">MVU 变量结构 (Schema)</div>
                                    <div class="cc-row-sub">${escapeHtml(schemaSub)}</div>
                                </div>
                                <span class="cc-pill ${schemaPillClass}">${escapeHtml(schemaPillText)}</span>
                            </div>
                            <div class="cc-list-row">
                                <div class="cc-row-left">
                                    <div class="cc-row-label">初始变量 (${CONFIG.initVarTag})</div>
                                    <div class="cc-row-sub">${escapeHtml(initVarSub)}</div>
                                </div>
                                <span class="cc-pill ${initVarPillClass}">${escapeHtml(initVarPillText)}</span>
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
                            切换历史存档时会自动静默同步对应线路的世界书、正则与变量结构，不会改动已有存档的变量数据。
                        </div>
                    </div>

                    ${renderModalHtml()}
                </div>
            `;

            // 绑定交互事件
            const container = viewport.querySelector('.cc-container');
            if (!container) return;

            container.addEventListener('click', (e) => {
                const target = e.target.closest('[data-cc-action]');
                if (!target) return;
                const action = target.getAttribute('data-cc-action');

                if (action === 'refresh') {
                    syncForCurrentChat({ silent: false, force: true });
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
                    if (e.target === target && state.modal && state.modal.type !== 'confirm') {
                        state.modal = null;
                        safeRerender();
                    }
                    return;
                }
                if (action === 'modal-confirm') {
                    const route = target.getAttribute('data-cc-route');
                    if (route === 'stu' || route === 'fas') {
                        executeRouteSwitch(route);
                    }
                }
            });
        };

        // 启动预加载完成后，立刻针对当前存档执行一次静默同步与 Schema 自动注册
        setTimeout(() => {
            syncForCurrentChat({ silent: true });
        }, 0);

        return {
            id: APP_ID,
            render,
            onChatSync: () => {
                // 只读补检，避免反复写入触发刷新
                if (!state.checked && !isSyncing) {
                    inspectEnvironment().then(() => safeRerender()).catch(() => {});
                }
            },
            onChatChanged: () => {
                const nextKey = safeGetChatKey();
                // 如果是自身切换世界书/正则引起的同存档重载，直接忽略，避免弹窗被清空或陷入循环
                if (Date.now() < selfWriteGuardUntil && nextKey && nextKey === lastSyncedChatKey) {
                    return;
                }
                state.modal = null;
                state.pendingNewChatNotice = false;
                syncForCurrentChat({ silent: true });
            },
            cleanup: () => {
                isDestroyed = true;
                disposeSchema();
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