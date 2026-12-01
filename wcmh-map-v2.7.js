const WIDGET_ID = 'st-map-float-widget';

(function initMapWidget() {
    const CONFIG = {
        ID: WIDGET_ID,
        Z_INDEX: 2147483646,
        SAFE_MARGIN: 10,
        CLICK_DIST_THRESHOLD: 5,

        // ===== 可自行修改的设置 =====
        MOVE_TEMPLATE: '*我动身前往了 {loc}。*',
        PLAY_TEMPLATE: '*我动身前往了 {loc}，并参与了「{play}」。*',
        PLAY_NIGHT_TEMPLATE: '*夜幕降临。我前往了 {loc}，并参与了「{play}」。*',
        AUTO_CLOSE_AFTER_FILL: true,
        APPEND_TO_INPUT: true
    };

    const STATES = {
        IDLE: 'IDLE',
        BALL_DRAGGING: 'BALL_DRAGGING',
        PANEL_OPEN: 'PANEL_OPEN',
        PANEL_DRAGGING: 'PANEL_DRAGGING'
    };

    let currentState = STATES.IDLE;

    let isDarkMode = true;
    try {
        const saved = localStorage.getItem('mf_theme') || localStorage.getItem('mbp_theme');
        if (saved === 'light') isDarkMode = false;
    } catch (e) {}

    let targetWindow = window;
    let targetDocument = document;
    try {
        if (window.parent && window.parent.document) {
            targetWindow = window.parent;
            targetDocument = window.parent.document;
        }
    } catch (e) {
        console.warn('[MapFloat] 跨域限制，降级至当前环境。');
    }

    const oldContainer = targetDocument.getElementById(CONFIG.ID);
    if (oldContainer) oldContainer.remove();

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

    // ==================== 样式 ====================
    const style = targetDocument.createElement('style');
    style.textContent = `
        :host { all: initial; }
        * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
            -webkit-tap-highlight-color: transparent;
            outline: none !important;
        }

        .force-hide { display: none !important; }

        /* === 主题变量 === */
        .mf-root {
            --mf-accent: rgba(96, 180, 255, 0.9);
            --mf-accent-soft: rgba(120, 195, 255, 0.4);
        }
        .mf-root.dark {
            --mf-accent: rgba(120, 195, 255, 0.9);
            --mf-accent-soft: rgba(120, 195, 255, 0.4);
            --mf-ball-icon: rgba(160, 210, 255, 0.9);
            --mf-ball-bg: rgba(96, 170, 255, 0.16);
            --mf-ball-border: rgba(130, 195, 255, 0.4);
        }
        .mf-root.light {
            --mf-accent: rgba(80, 165, 240, 0.9);
            --mf-accent-soft: rgba(110, 185, 245, 0.45);
            --mf-ball-icon: rgba(95, 170, 235, 0.95);
            --mf-ball-bg: rgba(215, 235, 255, 0.7);
            --mf-ball-border: rgba(130, 190, 240, 0.5);
        }

        /* === 悬浮球 === */
        .mf-float-ball {
            position: absolute;
            width: 42px;
            height: 42px;
            border-radius: 50%;
            background: var(--mf-ball-bg);
            border: 1px solid var(--mf-ball-border);
            color: var(--mf-ball-icon);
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
        .mf-float-ball:hover {
            box-shadow: 0 0 15px var(--mf-accent-soft);
            transform: scale(1.05);
        }
        .mf-float-ball:active { cursor: grabbing; }
        .mf-float-ball.dragging { transition: none; transform: scale(1.1); opacity: 0.85; }
        .mf-float-ball.hidden { transform: scale(0); opacity: 0; pointer-events: none; }

        .mf-mini-icon {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 100%;
            height: 100%;
            color: var(--mf-ball-icon);
            transition: color 0.3s, text-shadow 0.3s;
        }

        .mf-overlay {
            position: fixed; top: 0; left: 0; width: 100vw; height: 100vh;
            background: rgba(0,0,0,0.45);
            z-index: 5500; display: none;
            overflow-y: auto; overflow-x: hidden;
            overscroll-behavior: contain; -webkit-overflow-scrolling: touch;
            pointer-events: auto;
            padding: 20px 10px;
        }
        .mf-overlay.show {
            display: flex;
            justify-content: center;
            align-items: center;
        }
        .mf-overlay::-webkit-scrollbar { width: 5px; }
        .mf-overlay::-webkit-scrollbar-thumb { background: rgba(150,150,150,0.4); border-radius: 3px; }

        .mf-close-float { display: none; }

        /* 成人确认弹窗 */
        .mf-adult-overlay {
            position: fixed; top: 0; left: 0; width: 100vw; height: 100vh;
            background: rgba(0,0,0,0.5); z-index: 5550;
            display: flex; align-items: center; justify-content: center;
            pointer-events: auto;
        }
        .mf-adult-box {
            background: var(--mp-paper, #fdfbf7); border: 2px solid var(--mp-black, #333);
            padding: 20px 24px; max-width: 280px; text-align: center;
            font-family: var(--mp-font, 'Comic Sans MS', cursive, sans-serif);
            color: var(--mp-black, #333); box-shadow: 3px 5px 0 rgba(0,0,0,0.2); border-radius: 4px;
        }
        .mf-adult-box .mf-ab-icon { font-size: 1.2rem; margin-bottom: 8px; }
        .mf-adult-box .mf-ab-title { font-size: 0.85rem; font-weight: 800; margin-bottom: 6px; }
        .mf-adult-box .mf-ab-desc { font-size: 0.7rem; line-height: 1.5; margin-bottom: 14px; }
        .mf-adult-box .mf-ab-btns { display: flex; gap: 10px; justify-content: center; }
        .mf-adult-box .mf-ab-btn {
            display: inline-block; padding: 6px 12px; font-size: 0.7rem; font-weight: 800;
            color: #fff; border: none; border-radius: 4px; cursor: pointer;
            box-shadow: 1px 2px 0 rgba(0,0,0,0.2); transition: all 0.2s;
            font-family: var(--mp-font, 'Comic Sans MS', cursive, sans-serif);
        }
        .mf-adult-box .mf-ab-btn:hover { transform: translateY(-1px); }
        .mf-adult-box .mf-ab-btn:active { transform: translateY(1px); box-shadow: none; }
        .mf-ab-btn-no { background: var(--mp-black, #333); }
        .mf-ab-btn-yes { background: var(--mp-red, #d84315); }

        /* ==================== 地图样式 ==================== */
#wcmh-map-root {
  font-size: 16px;
  --mp-blue: #003399; --mp-red: #d84315; --mp-black: #333; --mp-paper: #fdfbf7;
  --mp-line: #94b8b8; --mp-tape: rgba(220,220,220,0.8); --mp-border: #e0dcd3;
  --mp-green: #2e7d32; --mp-purple: #6a1b9a; --mp-orange: #e65100; --mp-teal: #00695c;
  --mp-brown: #5c4033; --mp-danger: #c62828;
  --mp-font: 'Comic Sans MS','Caveat','Segoe UI',cursive,sans-serif;
  --mp-map-bg-1: rgba(74,124,89,0.06); --mp-map-bg-2: rgba(74,124,89,0.04);
  --mp-map-grad: linear-gradient(180deg,#d4e8f7 0%,#b8d8ea 12%,#a3c9a8 13%,#8db88a 30%,#7aad76 60%,#6a9d66 100%);
  --mp-ocean-grad: linear-gradient(180deg,#5b9bd5 0%,#7ec8e3 100%);
  --mp-road-bg: rgba(224,220,212,0.5); --mp-road-border: rgba(51,51,51,0.3);
  --mp-compass-bg: rgba(253,251,247,0.85); --mp-legend-bg: rgba(253,251,247,0.5);
}
#wcmh-map-root.dark-mode {
  --mp-blue: #4d88ff; --mp-red: #ff7043; --mp-black: #e0e0e0; --mp-paper: #1e1e1e;
  --mp-line: #3a4a4a; --mp-tape: rgba(80,80,80,0.8); --mp-border: #444;
  --mp-green: #66bb6a; --mp-purple: #ab47bc; --mp-orange: #ffa726; --mp-teal: #26a69a;
  --mp-brown: #8d6e63; --mp-danger: #ef5350;
  --mp-map-bg-1: rgba(0,0,0,0.2); --mp-map-bg-2: rgba(0,0,0,0.1);
  --mp-map-grad: linear-gradient(180deg,#1c2b36 0%,#15222b 12%,#1b2d20 13%,#162515 30%,#111c10 60%,#0c140b 100%);
  --mp-ocean-grad: linear-gradient(180deg,#0d1b2a 0%,#1b263b 100%);
  --mp-road-bg: rgba(60,60,60,0.5); --mp-road-border: rgba(200,200,200,0.2);
  --mp-compass-bg: rgba(40,40,40,0.85); --mp-legend-bg: rgba(30,30,30,0.5);
}
#wcmh-map-root * {margin:0;padding:0;box-sizing:border-box;user-select:none;-webkit-user-select:none;font-family:var(--mp-font);}
@keyframes mpSlideUp {from{opacity:0;transform:translateY(20px) rotate(-1deg)}to{opacity:1;transform:translateY(0) rotate(-1deg)}}
@keyframes mpCardFlash {0%{box-shadow:0 0 0 0 rgba(0,51,153,0.5)}40%{box-shadow:0 0 0 6px rgba(0,51,153,0.2)}100%{box-shadow:2px 3px 0 rgba(0,0,0,0.1)}}

#wcmh-map-root .mp-outer {
  position:relative; max-width:520px; margin:24px auto;
  background: var(--mp-paper);
  background-image: repeating-linear-gradient(transparent,transparent 27px,var(--mp-line) 28px);
  background-position: 0 10px;
  border: 1px solid var(--mp-border); box-shadow: 2px 6px 15px rgba(0,0,0,0.15);
  transform: rotate(-0.8deg); animation: mpSlideUp 0.5s ease-out;
  border-radius: 2px; padding-bottom: 16px;
  color: var(--mp-black);
  transition: background-color 0.3s, color 0.3s, border-color 0.3s;
}
#wcmh-map-root .mp-tape {position:absolute;top:-12px;left:50%;transform:translateX(-50%) rotate(-3deg);width:100px;height:24px;background:var(--mp-tape);box-shadow:0 1px 3px rgba(0,0,0,0.1);z-index:10;transition:background 0.3s;}
#wcmh-map-root .mp-tape-r {position:absolute;top:40px;right:-14px;transform:rotate(85deg);width:70px;height:20px;background:var(--mp-tape);box-shadow:0 1px 2px rgba(0,0,0,0.1);z-index:10;transition:background 0.3s;}
#wcmh-map-root .mp-theme-btn {
  position: absolute; top: 15px; left: 15px;
  background: var(--mp-paper); border: 2px solid var(--mp-black); color: var(--mp-black);
  width: 32px; height: 32px; border-radius: 50%; cursor: pointer;
  display: flex; align-items: center; justify-content: center; font-size: 16px;
  box-shadow: 1px 2px 0 rgba(0,0,0,0.15); transition: all 0.2s; z-index: 20;
}
#wcmh-map-root .mp-theme-btn:hover { transform: scale(1.1) rotate(15deg); }
#wcmh-map-root .mp-theme-btn:active { transform: scale(0.95); }
#wcmh-map-root .mp-close-btn {
  position: absolute; top: 15px; right: 15px;
  background: var(--mp-paper); border: 2px solid var(--mp-black); color: var(--mp-black);
  width: 32px; height: 32px; border-radius: 50%; cursor: pointer;
  display: flex; align-items: center; justify-content: center; font-size: 16px;
  box-shadow: 1px 2px 0 rgba(0,0,0,0.15); transition: all 0.2s; z-index: 20;
}
#wcmh-map-root .mp-close-btn:hover { transform: scale(1.1) rotate(90deg); color: var(--mp-red); }
#wcmh-map-root .mp-close-btn:active { transform: scale(0.95); }
#wcmh-map-root .mp-header {text-align:center;padding:22px 16px 8px;position:relative;cursor:grab;}
#wcmh-map-root .mp-header:active {cursor:grabbing;}
#wcmh-map-root .mp-title {color:var(--mp-black);font-size:1.2rem;font-weight:900;letter-spacing:2px;text-transform:uppercase;border-bottom:2px dashed var(--mp-black);padding-bottom:4px;display:inline-block;transition:color 0.3s, border-color 0.3s;}
#wcmh-map-root .mp-subtitle {color:var(--mp-red);font-size:0.7rem;font-weight:bold;letter-spacing:1px;transform:rotate(-2deg);margin-top:4px;display:block;}
#wcmh-map-root .mp-tabs {display:flex;flex-wrap:wrap;gap:6px;justify-content:center;padding:8px 16px 4px;}
#wcmh-map-root .mp-tab {padding:4px 10px;font-size:0.7rem;font-weight:bold;border:2px solid var(--mp-blue);color:var(--mp-blue);background:transparent;cursor:pointer;transition:all 0.2s;letter-spacing:0.5px;}
#wcmh-map-root .mp-tab:hover {transform:translateY(-2px) rotate(-1deg);}
#wcmh-map-root .mp-tab.active {background:var(--mp-blue);color:#fff;box-shadow:2px 2px 0 rgba(0,0,0,0.15);}
#wcmh-map-root .mp-tab-hidden {border-style:dashed;opacity:0.45;font-size:0.6rem;letter-spacing:2px;transition:opacity 0.3s,border-color 0.3s;}
#wcmh-map-root .mp-tab-hidden:hover {opacity:0.85;border-color:var(--mp-danger);}
#wcmh-map-root .mp-tab-hidden.active {opacity:1;background:var(--mp-danger);border-color:var(--mp-danger);color:#fff;}
#wcmh-map-root .mp-panel {display:none;padding:8px 14px;}
#wcmh-map-root .mp-panel.active {display:block;}
#wcmh-map-root .mp-map-wrap {
  position:relative; width:100%; padding-top:68%;
  border:2px solid var(--mp-black); border-radius:2px; overflow:hidden; margin-bottom:10px;
  background:
    repeating-linear-gradient(45deg,transparent,transparent 4px,var(--mp-map-bg-1) 4px,var(--mp-map-bg-1) 5px),
    repeating-linear-gradient(-45deg,transparent,transparent 4px,var(--mp-map-bg-2) 4px,var(--mp-map-bg-2) 5px),
    var(--mp-map-grad);
  transition: border-color 0.3s, background 0.3s;
}
#wcmh-map-root .mp-map-inner {position:absolute;top:0;left:0;right:0;bottom:0;}
#wcmh-map-root .mp-ocean {position:absolute;top:0;left:0;right:0;height:13%;background:repeating-linear-gradient(0deg,transparent 0px,transparent 3px,rgba(255,255,255,0.15) 3px,rgba(255,255,255,0.15) 4px),var(--mp-ocean-grad);z-index:0;transition:background 0.3s;}
#wcmh-map-root .mp-ocean-label {position:absolute;top:4%;left:34%;color:rgba(255,255,255,0.7);font-size:0.7rem;font-style:italic;letter-spacing:5px;z-index:1;}
#wcmh-map-root .mp-shoreline {position:absolute;top:12.5%;left:0;right:0;height:2%;background:repeating-linear-gradient(90deg,var(--mp-paper) 0px,var(--mp-paper) 6px,transparent 6px,transparent 10px);opacity:0.5;z-index:1;transition:background 0.3s;}
#wcmh-map-root .mp-road {position:absolute;z-index:1;background:var(--mp-road-bg);transition:background 0.3s, border-color 0.3s;}
#wcmh-map-root .mp-road-h {height:2.5%;border-top:2px dashed var(--mp-road-border);border-bottom:2px dashed var(--mp-road-border);}
#wcmh-map-root .mp-road-v {width:2.2%;border-left:2px dashed var(--mp-road-border);border-right:2px dashed var(--mp-road-border);}
#wcmh-map-root .mp-b {
  position:absolute;z-index:3;display:flex;align-items:center;justify-content:center;flex-direction:column;
  font-size:0.55rem;font-weight:800;text-align:center;line-height:1.15;padding:2px 3px;cursor:pointer;
  transition:all 0.2s;border:2.5px solid var(--mp-black);box-shadow:2px 3px 0 rgba(0,0,0,0.15);border-radius:1px;
  color:#fff;text-shadow:0 1px 2px rgba(0,0,0,0.5),0 0 1px rgba(0,0,0,0.3);letter-spacing:0.3px;
}
#wcmh-map-root .mp-b:hover {transform:scale(1.1) rotate(-2deg);z-index:20;box-shadow:3px 5px 0 rgba(0,0,0,0.25);}
#wcmh-map-root .mp-b:active {transform:scale(0.95);}
#wcmh-map-root .mp-b .mp-b-sub {display:block;font-size:0.75em;font-weight:600;opacity:0.85;line-height:1.1;margin-top:1px;}
#wcmh-map-root .mp-b.t-campus {background:rgba(0,51,153,0.65);}
#wcmh-map-root .mp-b.t-sports {background:rgba(46,125,50,0.65);}
#wcmh-map-root .mp-b.t-admin {background:rgba(92,64,51,0.65);}
#wcmh-map-root .mp-b.t-arts {background:rgba(106,27,154,0.6);}
#wcmh-map-root .mp-b.t-outdoor {background:rgba(230,130,0,0.6);}
#wcmh-map-root .mp-b.t-fringe {background:rgba(198,40,40,0.55);border-style:dashed;}
#wcmh-map-root .mp-b.t-off {background:rgba(0,105,92,0.6);}
#wcmh-map-root .mp-b.t-res {background:rgba(21,101,192,0.65);}
#wcmh-map-root .mp-b.t-danger {background:rgba(180,30,30,0.65);border-style:dashed;border-color:#ff5252;}
#wcmh-map-root .mp-b.t-beach {background:rgba(2,119,189,0.65);}
#wcmh-map-root .mp-b.t-town {background:rgba(120,85,50,0.6);}
#wcmh-map-root .mp-note {position:absolute;z-index:2;font-size:0.5rem;font-weight:700;color:rgba(51,51,51,0.4);letter-spacing:1px;pointer-events:none;transform:rotate(-3deg);}
#wcmh-map-root.dark-mode .mp-note {color: rgba(200,200,200,0.4);}
#wcmh-map-root .mp-compass {position:absolute;top:5px;right:5px;width:30px;height:30px;border:2.5px solid var(--mp-black);border-radius:50%;background:var(--mp-compass-bg);display:flex;align-items:center;justify-content:center;font-size:0.65rem;font-weight:900;color:var(--mp-red);z-index:5;box-shadow:1px 2px 0 rgba(0,0,0,0.1);transition:background 0.3s, border-color 0.3s;}
#wcmh-map-root .mp-legend {display:flex;flex-wrap:wrap;gap:6px 10px;padding:8px 10px;border:2px solid var(--mp-border);margin-bottom:12px;justify-content:center;background:var(--mp-legend-bg);transition:background 0.3s, border-color 0.3s;}
#wcmh-map-root .mp-legend-item {display:flex;align-items:center;gap:4px;font-size:0.65rem;font-weight:700;color:var(--mp-black);}
#wcmh-map-root .mp-legend-dot {width:10px;height:10px;border:2px solid var(--mp-black);border-radius:1px;flex-shrink:0;}
#wcmh-map-root .mp-category { margin-bottom: 14px; }
#wcmh-map-root .mp-category-hd {
  display: flex; align-items: center; justify-content: space-between;
  cursor: pointer; padding: 4px 8px; border-radius: 4px;
  background: rgba(0,0,0,0.03); border-left: 4px solid var(--mp-red);
  margin-bottom: 8px; transition: background 0.2s;
}
#wcmh-map-root.dark-mode .mp-category-hd { background: rgba(255,255,255,0.05); }
#wcmh-map-root .mp-category-hd:hover { background: rgba(0,0,0,0.06); }
#wcmh-map-root.dark-mode .mp-category-hd:hover { background: rgba(255,255,255,0.08); }
#wcmh-map-root .mp-sec-title { margin: 0; font-size: 0.9rem; font-weight: 900; color: var(--mp-black); letter-spacing: 1px; }
#wcmh-map-root .mp-category-arrow { font-size: 0.75rem; color: var(--mp-red); font-weight: 900; transition: transform 0.3s; }
#wcmh-map-root .mp-category.expanded .mp-category-arrow { transform: rotate(180deg); }
#wcmh-map-root .mp-category-body { max-height: 0; overflow: hidden; transition: max-height 0.4s ease; }
#wcmh-map-root .mp-category.expanded .mp-category-body { max-height: 5000px; }
#wcmh-map-root .mp-cards {display:flex;flex-direction:column;gap:8px;}
#wcmh-map-root .mp-card {border:2px solid var(--mp-black);background:var(--mp-paper);box-shadow:2px 3px 0 rgba(0,0,0,0.1);transition:all 0.2s;}
#wcmh-map-root .mp-card:hover {transform:translateY(-1px) rotate(-0.5deg);box-shadow:3px 5px 0 rgba(0,0,0,0.15);}
#wcmh-map-root .mp-card.expanded {border-color:var(--mp-blue);}
#wcmh-map-root .mp-card.flash {animation:mpCardFlash 0.8s ease;}
#wcmh-map-root .mp-card-hd {padding:8px 10px;display:flex;align-items:center;gap:8px;border-bottom:1px dashed var(--mp-line);cursor:pointer;transition:background 0.2s;}
#wcmh-map-root .mp-card-hd:hover {background:rgba(0,0,0,0.03);}
#wcmh-map-root.dark-mode .mp-card-hd:hover {background:rgba(255,255,255,0.03);}
#wcmh-map-root .mp-card-icon {font-size:1.3rem;flex-shrink:0;}
#wcmh-map-root .mp-card-info {flex:1;}
#wcmh-map-root .mp-card-name {font-size:0.85rem;font-weight:800;color:var(--mp-black);}
#wcmh-map-root .mp-card-sub {font-size:0.65rem;color:var(--mp-blue);font-weight:600;}
#wcmh-map-root .mp-card-arrow {font-size:0.65rem;color:var(--mp-red);transition:transform 0.3s;font-weight:900;}
#wcmh-map-root .mp-card.expanded .mp-card-arrow {transform:rotate(180deg);}
#wcmh-map-root .mp-card-body {max-height:0;overflow:hidden;transition:max-height 0.35s ease,padding 0.25s ease;padding:0 10px;font-size:0.75rem;line-height:1.7;color:var(--mp-black);}
#wcmh-map-root .mp-card.expanded .mp-card-body {max-height:800px;padding:8px 10px;}
#wcmh-map-root .mp-card-body p {margin-bottom:4px;}
#wcmh-map-root .mp-card-body strong {color:var(--mp-red);}
#wcmh-map-root .mp-tag {display:inline-block;padding:1px 6px;font-size:0.6rem;font-weight:800;border:1.5px solid;margin:2px 2px 2px 0;}
#wcmh-map-root .mp-tag.safe {color:var(--mp-green);border-color:var(--mp-green);}
#wcmh-map-root .mp-tag.warn {color:var(--mp-orange);border-color:var(--mp-orange);}
#wcmh-map-root .mp-tag.danger {color:var(--mp-danger);border-color:var(--mp-danger);}
#wcmh-map-root .mp-tag.social {color:var(--mp-blue);border-color:var(--mp-blue);}
#wcmh-map-root .mp-tag.nsfw {color:var(--mp-purple);border-color:var(--mp-purple);}
#wcmh-map-root .mp-footer {text-align:center;padding:8px 10px;font-size:0.6rem;color:rgba(51,51,51,0.4);font-weight:700;font-style:italic;border-top:1px dashed var(--mp-line);margin-top:8px;}
#wcmh-map-root.dark-mode .mp-footer {color:rgba(200,200,200,0.4);}
.mp-move-btn {
  display:inline-block; margin-top:8px; padding:6px 12px; font-size:0.7rem; font-weight:800;
  color:#fff; background:var(--mp-blue); border:none; border-radius:4px; cursor:pointer;
  box-shadow:1px 2px 0 rgba(0,0,0,0.2); transition:all 0.2s; float:right;
}
.mp-move-btn:hover { background:var(--mp-red); transform:translateY(-1px); }
.mp-move-btn:active { transform:translateY(1px); box-shadow:none; }
.mp-move-btn.adult-btn { background: var(--mp-danger); }
.mp-move-btn.adult-btn:hover { background: var(--mp-purple); }
.mp-play-list { display:flex; flex-wrap:wrap; gap:5px; margin-top:6px; }
.mp-play-btn {
  display:inline-block; padding:4px 9px; font-size:0.65rem; font-weight:700;
  color:var(--mp-purple); background:transparent; border:1.5px solid var(--mp-purple);
  border-radius:3px; cursor:pointer; transition:all 0.2s; font-family:var(--mp-font);
}
.mp-play-btn:hover { background:var(--mp-purple); color:#fff; transform:translateY(-1px); }
.mp-play-btn:active { transform:translateY(1px); }
.mp-play-btn.night { color:var(--mp-orange); border-color:var(--mp-orange); }
.mp-play-btn.night:hover { background:var(--mp-orange); color:#fff; }
@media(max-width:500px){
  #wcmh-map-root .mp-b {font-size:0.45rem;}
  #wcmh-map-root .mp-tab {font-size:0.65rem;padding:3px 7px;}
}

        /* ==================== overlay 内适配覆盖 ==================== */
        #wcmh-map-root { background: transparent; width: 100%; max-width: 520px; margin: auto; }
        #wcmh-map-root .mp-outer {
            margin: 0 auto; max-width: 520px;
            animation: none;
        }
    `;
    shadow.appendChild(style);

    let isWidgetVisible = true;

    // ==================== DOM ====================
    const root = targetDocument.createElement('div');
    root.className = 'mf-root ' + (isDarkMode ? 'dark' : 'light');
    shadow.appendChild(root);



    const overlay = targetDocument.createElement('div');
    overlay.className = 'mf-overlay';
    overlay.innerHTML = `
        <div id="wcmh-map-root" class="${isDarkMode ? 'dark-mode' : ''}">
<div class="mp-outer" id="mp-outer-scroll">
  <div class="mp-tape"></div>
  <div class="mp-tape-r"></div>
  <button class="mp-theme-btn" title="切换日夜模式"></button>
  <button class="mp-close-btn" title="关闭地图">✕</button>

  <div class="mp-header">
    <span class="mp-title">\u{1F988} WCMH Campus Map</span>
    <span class="mp-subtitle">— 如果你迷路了，看这里准没错 —</span>
  </div>

  <div class="mp-tabs" id="mp-tabs">
    <button class="mp-tab active" data-p="overview" data-act="tab" data-a="overview">\u{1F5FA}\uFE0F 鸟瞰图</button>
    <button class="mp-tab" data-p="campus" data-act="tab" data-a="campus">\u{1F3EB} 校内</button>
    <button class="mp-tab" data-p="offcampus" data-act="tab" data-a="offcampus">\u{1F334} 校外</button>
    <button class="mp-tab" data-p="town" data-act="tab" data-a="town">\u{1F3D8}\uFE0F 小镇</button>
    <button class="mp-tab" data-p="residential" data-act="tab" data-a="residential">\u{1F3E0} 住宅</button>
    <button class="mp-tab mp-tab-hidden" data-p="alder" data-act="tab" data-a="alder" title="你确定要去那里吗？">\u{1F51E} · · ·</button>
  </div>

  <!-- ======== 鸟瞰图 ======== -->
  <div class="mp-panel active" id="p-overview">
    <div class="mp-map-wrap">
      <div class="mp-map-inner">
        <div class="mp-ocean"></div>
        <div class="mp-ocean-label">～ 太 平 洋 ～</div>
        <div class="mp-shoreline"></div>
        <div class="mp-compass">N</div>

        <div class="mp-note" style="top:20%;left:1%;">← 海风丘</div>
        <div class="mp-note" style="top:88%;left:1%;transform:rotate(-1deg);">↓ 商业街</div>
        <div class="mp-note" style="top:88%;right:1%;transform:rotate(2deg);">棕榈庭 ↓</div>
        <div class="mp-note" style="top:18%;left:58%;transform:rotate(1deg);opacity:0.6;">[ 校 园 ]</div>
        <div class="mp-note" style="top:75%;left:42%;transform:rotate(-1deg);opacity:0.5;">[ 小 镇 ]</div>

        <div class="mp-road mp-road-h" style="top:48%;left:4%;width:92%;"></div>
        <div class="mp-road mp-road-v" style="top:14%;left:40%;height:82%;"></div>
        <div class="mp-road mp-road-v" style="top:1%;left:24%;height:18%;"></div>
        <div class="mp-road mp-road-v" style="top:48%;left:17%;height:48%;"></div>
        <div class="mp-road mp-road-h" style="top:75%;left:40%;width:52%;"></div>
        <div class="mp-road mp-road-h" style="top:62%;left:4%;width:36%;"></div>

        <div class="mp-b t-beach" data-act="block" data-a="offcampus" data-b="o-beach" style="top:3%;left:11%;width:16%;height:9%;">\u{1F3D6} 盐溪海滩</div>
        <div class="mp-b t-off" data-act="block" data-a="offcampus" data-b="o-dock" style="top:3%;left:44%;width:14%;height:8%;">⚓ 码头</div>
        <div class="mp-b t-danger" data-act="block" data-a="offcampus" data-b="o-lighthouse" style="top:3%;left:60%;width:14%;height:8%;">\u{1F3DA} 废弃灯塔</div>
        <div class="mp-b t-danger" data-act="tab" data-a="alder" style="top:3%;left:76%;width:14%;height:8%;">\u{1F51E} 奥尔德海滩</div>

        <div class="mp-b t-off" data-act="block" data-a="offcampus" data-b="o-club" style="top:7%;left:26%;width:16%;height:6%;">⛳ 乡村俱乐部</div>
        <div class="mp-b t-res" data-act="block" data-a="residential" data-b="r-sea" style="top:17%;left:4%;width:16%;height:10%;">\u{1F3E1} 海风丘</div>
        <div class="mp-b t-off" data-act="block" data-a="offcampus" data-b="o-lounge" style="top:14%;left:4%;width:12%;height:4%;font-size:0.45rem;">\u{1F942} 深蓝酒廊</div>
        <div class="mp-b t-off" data-act="block" data-a="town" data-b="t-church-h" style="top:14%;left:17%;width:10%;height:4%;font-size:0.45rem;">⛪ 教堂</div>

        <div class="mp-b t-campus" data-act="block" data-a="campus" data-b="c-hall" style="top:25%;left:29%;width:23%;height:13%;">\u{1F4DA} 主教学楼</div>
        <div class="mp-b t-arts" data-act="block" data-a="campus" data-b="c-art" style="top:30%;left:20%;width:8%;height:8%;">\u{1F3A8} 美术</div>
        <div class="mp-b t-admin" data-act="block" data-a="campus" data-b="c-admin-office" style="top:25%;left:53%;width:12%;height:7%;">\u{1F3DB} 行政楼</div>
        <div class="mp-b t-admin" data-act="block" data-a="campus" data-b="c-council" style="top:32.5%;left:53%;width:12%;height:5.5%;">\u{1F4CB} 学生会</div>
        <div class="mp-b t-sports" data-act="block" data-a="campus" data-b="c-archery" style="top:13%;left:67%;width:14%;height:5%;">\u{1F3F9} 射箭场</div>
        <div class="mp-b t-sports" data-act="block" data-a="campus" data-b="c-field" style="top:19%;left:66%;width:16%;height:10%;">⚽ 运动场</div>
        <div class="mp-b t-sports" data-act="block" data-a="campus" data-b="c-tennis" style="top:30%;left:66%;width:11%;height:7%;">\u{1F3BE} 网球场</div>
        <div class="mp-b t-sports" data-act="block" data-a="campus" data-b="c-baseball" style="top:30%;left:78%;width:12%;height:7%;">⚾ 棒球场</div>
        <div class="mp-b t-sports" data-act="block" data-a="campus" data-b="c-gym" style="top:39%;left:53%;width:14%;height:9%;">\u{1F3DF} 体育馆</div>
        <div class="mp-b t-sports" data-act="block" data-a="campus" data-b="c-swim" style="top:39%;left:68%;width:14%;height:9%;">\u{1F3CA} 游泳中心</div>
        <div class="mp-b t-arts" data-act="block" data-a="campus" data-b="c-audi-stage" style="top:39%;left:29%;width:12%;height:9%;">\u{1F3AD} 礼堂</div>
        <div class="mp-b t-outdoor" data-act="block" data-a="campus" data-b="c-quad" style="top:39%;left:42%;width:10%;height:9%;">\u{1F33F} 中庭广场</div>
        <div class="mp-b t-campus" data-act="block" data-a="campus" data-b="c-cafe" style="top:52%;left:29%;width:12%;height:7%;">\u{1F37D} 食堂</div>
        <div class="mp-b t-outdoor" data-act="block" data-a="campus" data-b="c-roof" style="top:19%;left:42%;width:10%;height:5%;">☁ 天台</div>
        <div class="mp-b t-outdoor" data-act="block" data-a="campus" data-b="c-park" style="top:52%;left:55%;width:13%;height:7%;">\u{1F17F} 停车场</div>
        <div class="mp-b t-fringe" data-act="block" data-a="campus" data-b="c-boiler" style="top:52%;left:42%;width:12%;height:7%;">⚠ 锅炉房</div>
        <div class="mp-b t-fringe" data-act="block" data-a="campus" data-b="c-wc" style="top:61%;left:29%;width:12%;height:6%;">\u{1F6AB} 废弃厕所</div>
        <div class="mp-b t-fringe" data-act="block" data-a="campus" data-b="c-pool" style="top:61%;left:42%;width:13%;height:6%;">\u{1F3CA} 废弃泳池</div>

        <div class="mp-b t-off" data-act="block" data-a="offcampus" data-b="o-skate" style="top:68%;left:25%;width:14%;height:8%;">\u{1F3D2} 冰场</div>
        <div class="mp-b t-off" data-act="block" data-a="offcampus" data-b="o-st" style="top:78%;left:7%;width:14%;height:7%;">\u{1F6CD} 商业街</div>
        <div class="mp-b t-off" data-act="block" data-a="offcampus" data-b="o-mall" style="top:86%;left:21%;width:14%;height:7%;">\u{1F3EC} 购物中心</div>
        <div class="mp-b t-town" data-act="block" data-a="town" data-b="t-diner" style="top:68%;left:7%;width:12%;height:6%;font-size:0.45rem;">\u{1F35F} 复古餐厅</div>
        <div class="mp-b t-town" data-act="block" data-a="town" data-b="t-lib" style="top:78%;left:25%;width:14%;height:6%;font-size:0.45rem;">\u{1F4DA} 镇立图书馆</div>
        <div class="mp-b t-town" data-act="block" data-a="town" data-b="t-church" style="top:85%;left:37%;width:12%;height:6%;font-size:0.45rem;">⛪ 镇中心教堂</div>
        <div class="mp-b t-town" data-act="block" data-a="town" data-b="t-market" style="top:78%;left:42%;width:12%;height:6%;font-size:0.45rem;">\u{1F955} 农贸市场</div>
        <div class="mp-b t-town" data-act="block" data-a="town" data-b="t-shelter" style="top:68%;left:56%;width:12%;height:6%;font-size:0.45rem;">\u{1F43E} 救助站</div>

        <div class="mp-b t-res" data-act="block" data-a="residential" data-b="r-lin" style="top:62%;left:4%;width:12%;height:9%;">\u{1F3D8} 林登道</div>
        <div class="mp-b t-res" data-act="block" data-a="residential" data-b="r-palm" style="top:72%;left:68%;width:15%;height:9%;">\u{1F3E2} 棕榈庭</div>

        <div class="mp-b t-danger" data-act="block" data-a="offcampus" data-b="o-motel" style="top:82%;left:70%;width:14%;height:6%;">\u{1F3E8} 旅馆带</div>
        <div class="mp-b t-danger" data-act="block" data-a="offcampus" data-b="o-lot" style="top:88%;left:50%;width:14%;height:6%;">\u{1F480} 废弃停车场</div>
        <div class="mp-b t-off" data-act="block" data-a="offcampus" data-b="o-pub" style="top:90%;left:7%;width:13%;height:6%;font-size:0.45rem;">\u{1F37A} 酒吧</div>
      </div>
    </div>
    <div class="mp-legend">
      <div class="mp-legend-item"><div class="mp-legend-dot" style="background:rgba(0,51,153,0.65);"></div>教学</div>
      <div class="mp-legend-item"><div class="mp-legend-dot" style="background:rgba(46,125,50,0.65);"></div>体育</div>
      <div class="mp-legend-item"><div class="mp-legend-dot" style="background:rgba(92,64,51,0.65);"></div>行政</div>
      <div class="mp-legend-item"><div class="mp-legend-dot" style="background:rgba(106,27,154,0.6);"></div>文艺</div>
      <div class="mp-legend-item"><div class="mp-legend-dot" style="background:rgba(230,130,0,0.6);"></div>户外</div>
      <div class="mp-legend-item"><div class="mp-legend-dot" style="background:rgba(198,40,40,0.55);border-style:dashed;"></div>危险</div>
      <div class="mp-legend-item"><div class="mp-legend-dot" style="background:rgba(0,105,92,0.6);"></div>校外</div>
      <div class="mp-legend-item"><div class="mp-legend-dot" style="background:rgba(120,85,50,0.6);"></div>小镇</div>
      <div class="mp-legend-item"><div class="mp-legend-dot" style="background:rgba(21,101,192,0.65);"></div>住宅</div>
    </div>
  </div>

  <!-- ======== 校内 ======== -->
  <div class="mp-panel" id="p-campus">
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F4DA} 主教学楼</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="c-hall"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F6B6}</span><div class="mp-card-info"><div class="mp-card-name">教室走廊</div><div class="mp-card-sub">两侧靠墙金属储物柜</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>课间聚集地，视线开阔。</p><div><span class="mp-tag safe">无死角监控</span><span class="mp-tag social">社交热区</span></div><button class="mp-move-btn" data-act="move" data-a="教室走廊">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-class"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3EB}</span><div class="mp-card-info"><div class="mp-card-name">普通教室</div><div class="mp-card-sub">阶梯座位·单人课桌</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>阶梯式座位或单人课桌组合，配有黑板与投影设备。课间门通常开着，备课时间偶有教师独处。</p><div><span class="mp-tag safe">正常区域</span></div><button class="mp-move-btn" data-act="move" data-a="普通教室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-lab"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F9EA}</span><div class="mp-card-info"><div class="mp-card-name">科学实验室</div><div class="mp-card-sub">二、三层西侧·物化生专用</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>分为物理、化学、生物专用教室，配备实验台、水槽、通风橱与器材柜。课余时间由对应学科教师上锁管理。</p><div><span class="mp-tag safe">课余上锁</span><span class="mp-tag warn">教师管辖</span></div><button class="mp-move-btn" data-act="move" data-a="科学实验室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-restroom"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F6BB}</span><div class="mp-card-info"><div class="mp-card-name">卫生间</div><div class="mp-card-sub">各层走廊拐角·高频使用</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>全校日常高频使用，内部无监控。女厕为课间补妆、交换八卦与争吵冲突高发地；男厕上课期间常有逃课学生聚集（尤其是橄榄球队核心成员）。</p><div><span class="mp-tag warn">内部无监控</span><span class="mp-tag social">八卦冲突</span></div><button class="mp-move-btn" data-act="move" data-a="卫生间">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-lib"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F4D6}</span><div class="mp-card-info"><div class="mp-card-name">图书馆</div><div class="mp-card-sub">一层东侧走廊尽头</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>分为借阅区、自习桌区与高耸书架区。书架深处光线较暗，历史文献区等边缘书架后方存在监控死角。</p><div><span class="mp-tag warn">边缘书架死角</span><span class="mp-tag nsfw">隐秘越界</span></div><button class="mp-move-btn" data-act="move" data-a="图书馆">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-seminar"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F5E3}</span><div class="mp-card-info"><div class="mp-card-name">旧研讨室</div><div class="mp-card-sub">图书馆边缘独立隔间</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>辩论队专属据点，关门后隔音出色，常用于队内闭门会议或私密谈判。</p><div><span class="mp-tag safe">隔音出色</span><span class="mp-tag warn">闭门谈判</span></div><button class="mp-move-btn" data-act="move" data-a="旧研讨室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F3DF} 体育设施区</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="c-gym"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3C0}</span><div class="mp-card-info"><div class="mp-card-name">室内体育馆</div><div class="mp-card-sub">标准木地板球场·折叠看台</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>篮球队与女子排球队主要训练场地，常因场地排期发生摩擦。附带器材室，并连接男女更衣室与淋浴间。</p><div><span class="mp-tag safe">开阔</span><span class="mp-tag social">排期摩擦</span></div><button class="mp-move-btn" data-act="move" data-a="室内体育馆">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-equip"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3C8}</span><div class="mp-card-info"><div class="mp-card-name">器材室</div><div class="mp-card-sub">体育馆附带</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>空间狭窄，堆满器材与软垫。门内锁外不开，充斥沉闷橡胶味。</p><div><span class="mp-tag danger">内部反锁</span><span class="mp-tag nsfw">闭嘴交易区</span></div><button class="mp-move-btn" data-act="move" data-a="器材室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-locker"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F6BF}</span><div class="mp-card-info"><div class="mp-card-name">更衣室与淋浴间</div><div class="mp-card-sub">连接体育馆</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>水雾弥漫，无监控覆盖，霸凌与秘密交易等事件频发。</p><div><span class="mp-tag danger">无监控</span><span class="mp-tag nsfw">高危事件</span></div><button class="mp-move-btn" data-act="move" data-a="更衣室与淋浴间">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-swim"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3CA}\u200D\u2642\uFE0F</span><div class="mp-card-info"><div class="mp-card-name">室内游泳中心</div><div class="mp-card-sub">紧邻体育馆·八泳道恒温池</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>独立玻璃幕墙建筑，游泳队专属领地。附设无监控更衣室与独立泳装试穿隔间；看台下方器材存放区及独立淋浴间存在监控死角。</p><div><span class="mp-tag warn">试穿隔间无监控</span><span class="mp-tag nsfw">看台下死角</span></div><button class="mp-move-btn" data-act="move" data-a="室内游泳中心">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-field"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">⚽</span><div class="mp-card-info"><div class="mp-card-name">室外运动场</div><div class="mp-card-sub">田径跑道·橄榄球草坪·看台</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>环形田径跑道与橄榄球草坪（啦啦队常在边缘排练）。大型露天金属看台下方结构交错、光线昏暗，常有学生在此藏匿物品或逃课。</p><div><span class="mp-tag safe">开阔区域</span><span class="mp-tag warn">看台下方藏匿</span></div><button class="mp-move-btn" data-act="move" data-a="室外运动场">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-archery"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3F9}</span><div class="mp-card-info"><div class="mp-card-name">室外射箭场</div><div class="mp-card-sub">运动场北侧外缘·近旧校舍</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>由老校友出资建成，设有防护网与简易箭靶区，弓箭社专属训练场地。位置偏僻、人迹罕至，非社团训练时间几乎无人经过。</p><div><span class="mp-tag safe">弓箭社领地</span><span class="mp-tag warn">偏僻少人</span></div><button class="mp-move-btn" data-act="move" data-a="室外射箭场">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-baseball"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">⚾</span><div class="mp-card-info"><div class="mp-card-name">棒球场</div><div class="mp-card-sub">运动场西侧·含击球笼</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>红土内野、草坪外野与铁丝网击球笼，棒球队专属领地。两侧半下沉式球员休息区(Dugout)视线低于地平面，外部难以观察内部情况。</p><div><span class="mp-tag safe">专属领地</span><span class="mp-tag warn">半下沉死角</span></div><button class="mp-move-btn" data-act="move" data-a="棒球场">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-tennis"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3BE}</span><div class="mp-card-info"><div class="mp-card-name">网球中心</div><div class="mp-card-sub">六块标准硬地·绿色防风网</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>网球队活动区，场边设有带遮阳棚的长椅与单独储物柜。视野开阔，但高耸的绿色防风网能有效阻挡校道视线。</p><div><span class="mp-tag safe">视野开阔</span><span class="mp-tag warn">防风网遮挡</span></div><button class="mp-move-btn" data-act="move" data-a="网球中心">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F3DB} 生活与行政区</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="c-cafe"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F37D}</span><div class="mp-card-info"><div class="mp-card-name">食堂</div><div class="mp-card-sub">独立建筑·容纳约600人</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>中心长桌(顶层)→靠窗(中层)→角落(边缘)，阶级分化清晰可见。监控覆盖全面，但噪音很大，适合掩盖私密对话。</p><div><span class="mp-tag safe">全面监控</span><span class="mp-tag social">阶级领地</span></div><button class="mp-move-btn" data-act="move" data-a="食堂">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-clinic"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3E5}</span><div class="mp-card-info"><div class="mp-card-name">医务室</div><div class="mp-card-sub">行政区一楼靠后门</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>磨砂玻璃木门，内有隔帘且可从内部反锁。等候区有监控，诊疗区无监控；后门通向行政楼外侧草坪，可绕过主走廊离开。</p><div><span class="mp-tag warn">内部无监控</span><span class="mp-tag nsfw">隔帘后私密</span></div><button class="mp-move-btn" data-act="move" data-a="医务室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-psy"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F6CB}</span><div class="mp-card-info"><div class="mp-card-name">心理咨询室</div><div class="mp-card-sub">医务室左侧小房·仅一三五开放</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>门挂Counseling小牌，内设软椅与白噪音发生器。门可反锁、无监控，正常说话传不出去，但哭喊声能被诊疗区听到。</p><div><span class="mp-tag warn">无监控</span><span class="mp-tag nsfw">越界信任</span></div><button class="mp-move-btn" data-act="move" data-a="心理咨询室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-council"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F4CB}</span><div class="mp-card-info"><div class="mp-card-name">学生会办公室</div><div class="mp-card-sub">主教学楼二层·紧邻行政区连廊</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>有独立门禁，配打印机与小型会议桌，顶层精英行政据点，社团预算审批与权力交易处。</p><div><span class="mp-tag safe">门禁管控</span><span class="mp-tag social">权力中心</span></div><button class="mp-move-btn" data-act="move" data-a="学生会办公室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-admin-office"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">☕</span><div class="mp-card-info"><div class="mp-card-name">教职工休息室</div><div class="mp-card-sub">行政区一楼</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>内设沙发、咖啡机与茶水台，午休或课间偶有教职工独处。室内无监控，但随时可能有人推门进入；18:00后基本清空。</p><div><span class="mp-tag warn">室内无监控</span><span class="mp-tag nsfw">随时有人推门</span></div><button class="mp-move-btn" data-act="move" data-a="教职工休息室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-guard"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F511}</span><div class="mp-card-info"><div class="mp-card-name">门卫值班室</div><div class="mp-card-sub">行政区一楼</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>监控调取处，掌握全校钥匙。</p><div><span class="mp-tag safe">正常区域</span></div><button class="mp-move-btn" data-act="move" data-a="门卫值班室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-principal"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F454}</span><div class="mp-card-info"><div class="mp-card-name">校长室</div><div class="mp-card-sub">行政区二楼</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>压丑闻、见权贵的终极决策地。</p><div><span class="mp-tag safe">高层领地</span><span class="mp-tag warn">室内无监控</span></div><button class="mp-move-btn" data-act="move" data-a="校长室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-vp"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F5C2}</span><div class="mp-card-info"><div class="mp-card-name">副校长办公室</div><div class="mp-card-sub">行政区二楼</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>实际掌控校园日常运转，享受权力和奉承。</p><div><span class="mp-tag safe">高层领地</span><span class="mp-tag warn">室内无监控</span></div><button class="mp-move-btn" data-act="move" data-a="副校长办公室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-dean"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">⚖</span><div class="mp-card-info"><div class="mp-card-name">教导主任办公室</div><div class="mp-card-sub">行政区二楼</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>纪律处分、警告谈话地点。</p><div><span class="mp-tag safe">高压区域</span></div><button class="mp-move-btn" data-act="move" data-a="教导主任办公室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-counselor"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F393}</span><div class="mp-card-info"><div class="mp-card-name">升学顾问办公室</div><div class="mp-card-sub">行政区二楼</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>掌握推荐信撰写权。</p><div><span class="mp-tag warn">室内无监控</span></div><button class="mp-move-btn" data-act="move" data-a="升学顾问办公室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-sro"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F693}</span><div class="mp-card-info"><div class="mp-card-name">SRO驻点办公室</div><div class="mp-card-sub">行政区二楼</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>驻校警察办公室，执法与违禁品没收处。</p><div><span class="mp-tag safe">警力驻扎</span></div><button class="mp-move-btn" data-act="move" data-a="SRO驻点办公室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-archive"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F4E6}</span><div class="mp-card-info"><div class="mp-card-name">没收品仓库</div><div class="mp-card-sub">行政区二楼走廊尽头</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>原为旧杂物储藏室，被教导主任征用并更换新锁。存放所有被没收的违禁品，仅教导主任和纪律协调员持有钥匙。</p><div><span class="mp-tag danger">专属门禁</span><span class="mp-tag warn">违禁品集中地</span><span class="mp-tag nsfw">密闭独处</span></div><button class="mp-move-btn" data-act="move" data-a="没收品仓库">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-old-archive"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F5C4}\uFE0F</span><div class="mp-card-info"><div class="mp-card-name">旧档案室</div><div class="mp-card-sub">行政区地下一层</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>空间狭窄闷热、通风差、无监控，堆满历年纸质档案与废弃文件箱，常用于罚学生留堂整理或教职工私下调档。</p><div><span class="mp-tag danger">地下无监控</span><span class="mp-tag nsfw">留堂密闭</span></div><button class="mp-move-btn" data-act="move" data-a="旧档案室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F3A8} 文艺与专用教室区</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="c-audi-stage"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3AD}</span><div class="mp-card-info"><div class="mp-card-name">大礼堂舞台与观众区</div><div class="mp-card-sub">独立建筑·阶梯座椅</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>戏剧社排练、舞会与动员大会场地。</p><div><span class="mp-tag safe">活动场地</span></div><button class="mp-move-btn" data-act="move" data-a="大礼堂舞台">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-audi-back"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1FA9E}</span><div class="mp-card-info"><div class="mp-card-name">大礼堂后台</div><div class="mp-card-sub">化妆间·储物间</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>光线昏暗，非演出无人管。戏剧社自由进出换装。</p><div><span class="mp-tag danger">无人管理</span><span class="mp-tag nsfw">戏服换装区</span></div><button class="mp-move-btn" data-act="move" data-a="大礼堂后台">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-art"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3A8}</span><div class="mp-card-info"><div class="mp-card-name">美术教室</div><div class="mp-card-sub">一层西侧走廊尽头</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>带厚窗帘，位置偏僻。美术社和边缘群体放学后常驻。</p><div><span class="mp-tag social">边缘据点</span><span class="mp-tag nsfw">画室隐秘</span></div><button class="mp-move-btn" data-act="move" data-a="美术教室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-music"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3B9}</span><div class="mp-card-info"><div class="mp-card-name">音乐教室</div><div class="mp-card-sub">一层文艺走廊中段</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>墙壁覆有隔音海绵，门带双层玻璃。包含乐器储藏室，空间局促且隔音出色。</p><div><span class="mp-tag safe">乐队排练</span><span class="mp-tag nsfw">储藏室隔音</span></div><button class="mp-move-btn" data-act="move" data-a="音乐教室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-media"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F4F0}</span><div class="mp-card-info"><div class="mp-card-name">校园媒体与年鉴编辑室</div><div class="mp-card-sub">主教学楼三层</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>与摄影社共享部分资料与人手，室内摆放排版电脑、样刊架、采访录音设备与投稿箱。年鉴主编及校园媒体整理全校影像的据点。</p><div><span class="mp-tag safe">社团据点</span><span class="mp-tag social">影像情报</span></div><button class="mp-move-btn" data-act="move" data-a="校园媒体与年鉴编辑室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-darkroom"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F4F8}</span><div class="mp-card-info"><div class="mp-card-name">摄影暗房</div><div class="mp-card-sub">旧校舍地下一层·无窗隔间</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>摄影社洗底片专属区域，钥匙由社内保管。工作时只亮红灯，弥漫显影液气味；门须从内部反锁防漏光，无监控，高度隐蔽的合法独处空间。</p><div><span class="mp-tag danger">内部反锁</span><span class="mp-tag nsfw">无监控隐蔽</span></div><button class="mp-move-btn" data-act="move" data-a="摄影暗房">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-radio"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F4FB}</span><div class="mp-card-info"><div class="mp-card-name">广播室 (STS)</div><div class="mp-card-sub">主教学楼二楼东侧走廊尽头</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>门常年上锁，隔音处理粗糙。午休匿名点歌是表白、公开羞辱与传暗号的核心渠道；放学后走廊清空，反锁即成私密空间。</p><div><span class="mp-tag warn">内部反锁</span><span class="mp-tag nsfw">放学后私密</span></div><button class="mp-move-btn" data-act="move" data-a="广播室">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-pc"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F4BB}</span><div class="mp-card-info"><div class="mp-card-name">计算机机房</div><div class="mp-card-sub">主教学楼三层·极客领地</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>配备三排高配台式机与大型打印机。上课时间由教师刷卡开门，非上课时间极客可全天候自由进出；教职工也可借处理课件或打印刷卡进入。</p><div><span class="mp-tag safe">极客据点</span><span class="mp-tag warn">刷卡进出</span></div><button class="mp-move-btn" data-act="move" data-a="计算机机房">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F333} 校园户外区</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="c-quad"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F33F}</span><div class="mp-card-info"><div class="mp-card-name">中庭广场与中央草坪 (The Quad)</div><div class="mp-card-sub">教学楼·食堂·体育区中心地带</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>连接全校主要人流通道，分布大片草坪、露天长桌椅、食堂外侧零食窗口(Snack Bar)与成排自动贩卖机。短课间与午休的核心社交及用餐分流区，也是社团招新、公开告白与舞会吹风的常见地点。</p><div><span class="mp-tag safe">视线开阔</span><span class="mp-tag social">核心社交区</span></div><button class="mp-move-btn" data-act="move" data-a="中庭广场与中央草坪">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-roof"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">☁</span><div class="mp-card-info"><div class="mp-card-name">天台</div><div class="mp-card-sub">主教学楼顶层</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>独行侠独处与混混午休抽烟据点。无监控，铁门常年虚掩，被风吹关后有概率自动锁死。</p><div><span class="mp-tag danger">无监控</span><span class="mp-tag nsfw">意外反锁</span></div><button class="mp-move-btn" data-act="move" data-a="天台">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-park"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F17F}</span><div class="mp-card-info"><div class="mp-card-name">露天停车场</div><div class="mp-card-sub">校园东侧·紧邻体育区</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>师生混停，入口单监控、内部无覆盖，放学后混混聚集。体育馆后墙与停车场之间有一条无监控窄巷。</p><div><span class="mp-tag warn">内部盲区</span></div><button class="mp-move-btn" data-act="move" data-a="露天停车场">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-boiler"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">⚠</span><div class="mp-card-info"><div class="mp-card-name">旧锅炉房后巷</div><div class="mp-card-sub">旧校舍背面·紧邻校园围栏</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>锅炉房早已停用上锁，但围栏有缺口可绕入后巷。狭窄无光无监控，违禁品交易与边缘群体聚集地。</p><div><span class="mp-tag danger">无光无监控</span></div><button class="mp-move-btn" data-act="move" data-a="旧锅炉房后巷">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F6AB} 校园边缘区</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="c-wc"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F6BD}</span><div class="mp-card-info"><div class="mp-card-name">废弃厕所</div><div class="mp-card-sub">旧校舍一楼走廊尽头</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>暂停使用，光线昏暗无监控。男女厕所共用一面隔墙，最后一个隔间靠墙处、腰部高度的隔墙被凿出一个拳头大小的洞，两侧互通，洞口使用痕迹明显。霸凌、私下交易或隐秘亲密行为发生地。</p><div><span class="mp-tag danger">监控死角</span><span class="mp-tag nsfw">越界高发</span></div><div class="mp-play-list"><button class="mp-play-btn" data-act="move" data-a="废弃厕所，并走进最后一个隔间" title="男女共用隔墙，靠墙处腰部高度被凿出一个洞，使用痕迹明显">\u{1F573}\uFE0F 最后一个隔间</button></div><button class="mp-move-btn" data-act="move" data-a="废弃厕所">\u{1F4CD} 仅前往此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="c-pool"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3DA}</span><div class="mp-card-info"><div class="mp-card-name">废弃室内泳池</div><div class="mp-card-sub">旧校舍</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>干涸，底部积有死水和落叶，回音严重，弥漫漂白粉霉味。少有人踏足的高危越界事件发生地。</p><div><span class="mp-tag danger">完全废弃</span><span class="mp-tag nsfw">高危越界</span></div><button class="mp-move-btn" data-act="move" data-a="废弃室内泳池">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
  </div>

  <!-- ======== 校外 ======== -->
  <div class="mp-panel" id="p-offcampus">
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F6CD} 商业与休闲</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="o-st"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F6CD}</span><div class="mp-card-info"><div class="mp-card-name">商业街</div><div class="mp-card-sub">步行10min·快餐/咖啡/唱片</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>放学后闲逛默认路线。分布有快餐厅、咖啡馆、便利店、手机维修店等。</p><div><span class="mp-tag safe">公共区域</span><span class="mp-tag social">放学聚集</span></div><button class="mp-move-btn" data-act="move" data-a="商业街">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="o-mall"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3EC}</span><div class="mp-card-info"><div class="mp-card-name">波因特购物中心</div><div class="mp-card-sub">车程15min</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>服装店、美食广场、电影院。阵营壁垒比校内松散。试衣间、电影院后排、停车场为半隐蔽空间。</p><div><span class="mp-tag social">周末聚会</span><span class="mp-tag nsfw">试衣间半隐蔽</span></div><button class="mp-move-btn" data-act="move" data-a="波因特购物中心">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="o-briny"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F354}</span><div class="mp-card-info"><div class="mp-card-name">Briny's汉堡店</div><div class="mp-card-sub">商业街·打工地点</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>连锁快餐厅，时薪接近最低工资。后厨和后巷无顾客监控，校内阶级在围裙后面不成立。</p><div><span class="mp-tag warn">后巷无监控</span><span class="mp-tag social">打工偶遇</span></div><button class="mp-move-btn" data-act="move" data-a="Briny&#x27;s汉堡店">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="o-super"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F6D2}</span><div class="mp-card-info"><div class="mp-card-name">海景超市</div><div class="mp-card-sub">商业街尽头</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>收银台和仓库搬货为常见兼职岗位。仓库区域封闭，仅员工进出。</p><div><span class="mp-tag safe">收银台</span><span class="mp-tag warn">封闭仓库</span></div><button class="mp-move-btn" data-act="move" data-a="海景超市">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="o-cafe"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">☕</span><div class="mp-card-info"><div class="mp-card-name">咖啡馆</div><div class="mp-card-sub">商业街</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>放学后常见的社交场所，角落卡座适合私密交谈。</p><div><span class="mp-tag safe">公共区域</span><span class="mp-tag social">约见碰面</span></div><button class="mp-move-btn" data-act="move" data-a="咖啡馆">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F3D6} 运动与户外</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="o-beach"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3D6}</span><div class="mp-card-info"><div class="mp-card-name">盐溪海滩</div><div class="mp-card-sub">车程20min</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>篝火派对、春假聚会固定地点。夜间无照明，岩石区和防波堤后方隐蔽。手机和篝火是唯一光源。</p><div><span class="mp-tag social">派对热区</span><span class="mp-tag danger">夜间岩石区</span></div><button class="mp-move-btn" data-act="move" data-a="盐溪海滩">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="o-skate"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">⛸\uFE0F</span><div class="mp-card-info"><div class="mp-card-name">圣安地列斯社区滑冰场</div><div class="mp-card-sub">常年湿冷·Ilya领地</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>冬季赛季的"法外之地"，由冰球队长Ilya绝对掌控。看台死角、后巷为监控盲区。</p><div><span class="mp-tag warn">无校方监管</span><span class="mp-tag danger">盲区隐秘</span></div><button class="mp-move-btn" data-act="move" data-a="圣安地列斯社区滑冰场">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="o-club"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">⛳</span><div class="mp-card-info"><div class="mp-card-name">私人乡村俱乐部</div><div class="mp-card-sub">会员制·老钱领地</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>18洞高尔夫、室内外网球场、无边泳池与高级餐厅。安保严格，非会员禁入。VIP包厢与高级更衣室隐秘性高。</p><div><span class="mp-tag safe">安保严格</span><span class="mp-tag nsfw">VIP私密区</span></div><button class="mp-move-btn" data-act="move" data-a="私人乡村俱乐部">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F30A} 边缘与海岸</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="o-dock"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">⚓</span><div class="mp-card-info"><div class="mp-card-name">码头</div><div class="mp-card-sub">普通区·私人游艇区</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>普通区停靠渔船与小型客船，人员混杂。私人游艇区设有金属闸门和安保人员，木质栈道定期维护。</p><div><span class="mp-tag safe">普通区公开</span><span class="mp-tag warn">游艇区受限</span></div><button class="mp-move-btn" data-act="move" data-a="码头">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="o-lighthouse"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3DA}</span><div class="mp-card-info"><div class="mp-card-name">废弃灯塔</div><div class="mp-card-sub">海岸线边缘礁石上</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>白色外墙涂料大面积剥落，内部螺旋楼梯生锈。远离常规生活区，无监控无照明。学生的秘密聚会地点及违禁品交易死角。</p><div><span class="mp-tag danger">无监控无照明</span><span class="mp-tag nsfw">秘密聚会</span></div><button class="mp-move-btn" data-act="move" data-a="废弃灯塔">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="o-lot"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F480}</span><div class="mp-card-info"><div class="mp-card-name">废弃停车场</div><div class="mp-card-sub">校园南侧旧商业区</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>原属倒闭超市。水泥地面开裂，杂草丛生。混混和校外青年夜间聚集地。无监控、无照明、无巡逻。</p><div><span class="mp-tag danger">极度危险</span></div><button class="mp-move-btn" data-act="move" data-a="废弃停车场">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F378} 成年人与隐秘社交</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="o-pub"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F37A}</span><div class="mp-card-info"><div class="mp-card-name">O'Reilly爱尔兰酒吧</div><div class="mp-card-sub">教职工安全区</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>离学校几公里外，学区外的成年人安全区。昏暗嘈杂，周五晚教职工常驻，卡座隐蔽。</p><div><span class="mp-tag social">职场八卦</span><span class="mp-tag nsfw">办公室恋情</span></div><button class="mp-move-btn adult-btn" data-act="move-adult" data-a="O&#x27;Reilly爱尔兰酒吧">\u{1F51E} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="o-lounge"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F942}</span><div class="mp-card-info"><div class="mp-card-name">深蓝酒廊</div><div class="mp-card-sub">海风丘边缘高档场所</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>消费门槛高，私密性强。管理层、校董、富裕家长及政客的社交场所。利益交换、大额赞助谈判与权力交易。</p><div><span class="mp-tag warn">利益交换</span></div><button class="mp-move-btn adult-btn" data-act="move-adult" data-a="深蓝酒廊">\u{1F51E} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="o-motel"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3E8}</span><div class="mp-card-info"><div class="mp-card-name">汽车旅馆带</div><div class="mp-card-sub">商业街延伸方向</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>不查身份证，现金入住。春假出行或需要私密空间时的备选地点。</p><div><span class="mp-tag danger">治安较差</span><span class="mp-tag nsfw">盲盒邀约</span></div><button class="mp-move-btn" data-act="move" data-a="汽车旅馆带">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
  </div>

  <!-- ======== 小镇 ======== -->
  <div class="mp-panel" id="p-town">
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F35F} 小镇商业与餐饮</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="t-diner"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F35F}</span><div class="mp-card-info"><div class="mp-card-name">复古餐厅</div><div class="mp-card-sub">50年代风格·投币点唱机</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>红白相间皮质卡座，角落摆放投币点唱机。提供汉堡、薯条和奶昔。店面不大但总是很热闹。学生放学后或周末的常见聚会点。</p><div><span class="mp-tag safe">公共区域</span><span class="mp-tag social">放学聚会</span></div><button class="mp-move-btn" data-act="move" data-a="复古餐厅">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="t-laundry"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F9FA}</span><div class="mp-card-info"><div class="mp-card-name">自助洗衣店</div><div class="mp-card-sub">24小时营业</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>投币式洗衣机和烘干机靠墙排列，中间摆放连排座椅。提供旧杂志和自动贩卖机。夜间无店员值守，属于半隐蔽公共空间。</p><div><span class="mp-tag warn">夜间无人值守</span><span class="mp-tag nsfw">深夜半隐蔽</span></div><button class="mp-move-btn" data-act="move" data-a="自助洗衣店">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="t-bookstore"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F4D5}</span><div class="mp-card-info"><div class="mp-card-name">二手书店</div><div class="mp-card-sub">门面狭窄·常驻橘猫</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>木质书架从地面延伸至天花板，通道狭窄。充斥旧纸张气味。常驻一只橘猫趴在收银台。书架深处形成视觉死角。</p><div><span class="mp-tag safe">安静角落</span><span class="mp-tag warn">书架深处死角</span></div><button class="mp-move-btn" data-act="move" data-a="二手书店">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="t-record"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3B5}</span><div class="mp-card-info"><div class="mp-card-name">唱片行</div><div class="mp-card-sub">黑胶·CD·试听台</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>玻璃橱窗展示最新发行专辑。靠墙设有带耳机的试听机。墙面贴满乐队海报。音乐社成员及亚文化群体的常驻地。</p><div><span class="mp-tag safe">公共区域</span><span class="mp-tag social">亚文化据点</span></div><button class="mp-move-btn" data-act="move" data-a="唱片行">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F3DB} 公共与社区设施</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="t-lib"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F4DA}</span><div class="mp-card-info"><div class="mp-card-name">镇立公共图书馆</div><div class="mp-card-sub">红砖双层建筑</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>一楼设借阅区和报刊阅览室，二楼设自习区和电脑检索区。保持绝对安静。书架间和二楼角落适合隐秘交谈。</p><div><span class="mp-tag safe">公共设施</span><span class="mp-tag warn">角落私密</span></div><button class="mp-move-btn" data-act="move" data-a="镇立公共图书馆">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="t-shelter"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F43E}</span><div class="mp-card-info"><div class="mp-card-name">动物救助站</div><div class="mp-card-sub">镇子边缘·铁丝网围栏</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>分为室内猫舍和室外狗舍。气味混杂消毒水和动物毛发。提供学生志愿者岗位，适合积累履历或刷取好感。</p><div><span class="mp-tag safe">志愿服务</span><span class="mp-tag social">好感加分</span></div><button class="mp-move-btn" data-act="move" data-a="动物救助站">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="t-market"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F955}</span><div class="mp-card-info"><div class="mp-card-name">露天农贸市场</div><div class="mp-card-sub">仅周末上午·社区广场</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>新鲜蔬果、手工艺品、鲜花等摊位。有街头艺人表演。视野开阔，极易发生熟人偶遇。</p><div><span class="mp-tag safe">开放空间</span><span class="mp-tag social">偶遇热区</span></div><button class="mp-move-btn" data-act="move" data-a="露天农贸市场">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="t-church"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">⛪</span><div class="mp-card-info"><div class="mp-card-name">镇中心传统教堂</div><div class="mp-card-sub">传统尖顶·彩绘玻璃</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>内部摆放长条木椅，有彩绘玻璃窗。面向所有人开放，举办常规礼拜。</p><div><span class="mp-tag safe">公共开放</span></div><button class="mp-move-btn" data-act="move" data-a="镇中心传统教堂">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="t-church-h"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F492}</span><div class="mp-card-info"><div class="mp-card-name">海风丘高级教堂</div><div class="mp-card-sub">悬崖边·现代极简设计</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>三面全透明落地玻璃面朝大海。不定期对外开放，主要用于高端婚礼和私人仪式。</p><div><span class="mp-tag warn">受限开放</span><span class="mp-tag social">高端仪式</span></div><button class="mp-move-btn" data-act="move" data-a="海风丘高级教堂">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
  </div>

  <!-- ======== 奥尔德海滩 ======== -->
  <div class="mp-panel" id="p-alder">
    <div style="text-align:center;padding:4px 10px 10px;font-size:0.7rem;color:var(--mp-danger);font-weight:700;font-style:italic;border-bottom:1px dashed var(--mp-danger);margin-bottom:10px;">
      ⚠ Clothing-Optional · 废弃灯塔以南2km · 碎石小路步行15min · 两侧礁石遮挡，外部无法目视
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle" style="border-left-color:var(--mp-danger);"><div class="mp-sec-title">\u{1F6B6} 入口区</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="a-entrance"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1FAB5}</span><div class="mp-card-info"><div class="mp-card-name">木栈道与更衣长凳</div><div class="mp-card-sub">海滩唯一入口</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>踏上栈道即进入规则区域。长凳供换装，路人可能直接帮你"脱掉多余的衣物"。有人脱光充当人体躺椅，路过即可跨坐。</p><div><span class="mp-tag danger">无监控</span><span class="mp-tag nsfw">扒衣高发</span></div><div class="mp-play-list"><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·入口区" data-b="人体躺椅" title="脱光充当人体躺椅，任意路过的NPC都可跨坐上来让对方口交或直接性爱">\u{1FA91} 人体躺椅</button></div><button class="mp-move-btn" data-act="move" data-a="奥尔德海滩·入口区">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle" style="border-left-color:var(--mp-danger);"><div class="mp-sec-title">\u{1F3D6} 主沙滩区</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="a-sunbath"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">☀\uFE0F</span><div class="mp-card-info"><div class="mp-card-name">日光浴与沙滩区</div><div class="mp-card-sub">沙滩巾·折叠椅·遮阳伞</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>裸晒是默认状态。独自躺下可能被路人"偷袭"。折叠椅遮阳伞只挡住上半身，下半身暴露。入夜后燃起篝火，围火跳舞时可随意亲吻。</p><div><span class="mp-tag nsfw">日光浴偷袭</span><span class="mp-tag nsfw">折叠椅半遮半露</span></div><div class="mp-play-list"><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·主沙滩" data-b="日光浴" title="躺下裸晒，可能被路人偷袭或邀人同晒">☀ 日光浴</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·主沙滩" data-b="折叠椅" title="双腿搁在折叠椅扶手上，遮阳伞只挡上半身，下半身暴露在外供路人围观抽插">\u{1F3D6}\uFE0F 折叠椅</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·主沙滩" data-b="防晒霜互涂" title="让人帮你涂防晒霜，手指会去到不该去的地方">\u{1F9F4} 防晒霜互涂</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·主沙滩" data-b="身体美食" title="平躺，身上洒满盐粒和饮料，挑战者用嘴吮吸干净">\u{1F379} 身体美食</button><button class="mp-play-btn night" data-act="play" data-a="奥尔德海滩·主沙滩" data-b="篝火晚会" data-time="night" title="围火跳舞，随意亲吻，可能误亲到不想亲的人">\u{1F525} 篝火晚会</button></div><button class="mp-move-btn" data-act="move" data-a="奥尔德海滩·主沙滩">\u{1F4CD} 仅前往此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle" style="border-left-color:var(--mp-danger);"><div class="mp-sec-title">\u{1FAA8} 岩石区</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="a-rocks"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1FAA8}</span><div class="mp-card-info"><div class="mp-card-name">岩石群</div><div class="mp-card-sub">天然遮挡·调情热区</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>背靠岩石调情或被按在岩石上。旁边常有人遮挡放风。熟人撞见时可能强行加入或抢人。</p><div><span class="mp-tag nsfw">调情·后入·撞见</span></div><button class="mp-move-btn" data-act="move" data-a="奥尔德海滩·岩石区">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle" style="border-left-color:var(--mp-danger);"><div class="mp-sec-title">\u{1F30A} 水域区</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="a-water"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F30A}</span><div class="mp-card-info"><div class="mp-card-name">浅水区与水上项目</div><div class="mp-card-sub">海水·皮划艇·水上摩托</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>水面下发生的事只有当事人知道。双人皮划艇后座负责干扰前座。水上摩托高速颠簸中身体紧贴。</p><div><span class="mp-tag nsfw">水下遮掩</span></div><div class="mp-play-list"><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·水域区" data-b="浅水嬉戏" title="半没入海水中，水下的事只有当事人知道">\u{1F3CA} 浅水嬉戏</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·水域区" data-b="双人皮划艇竞速" title="前座划桨，后座从背后伸手干扰">\u{1F6F6} 皮划艇竞速</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·水域区" data-b="水上摩托" title="一手操控摩托一手搂腰，结合与否看默契">\u{1F6A4} 水上摩托</button></div><button class="mp-move-btn" data-act="move" data-a="奥尔德海滩·水域区">\u{1F4CD} 仅前往此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle" style="border-left-color:var(--mp-danger);"><div class="mp-sec-title">\u{1F6BF} 设施区</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="a-facilities"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F6BF}</span><div class="mp-card-info"><div class="mp-card-name">公共设施</div><div class="mp-card-sub">淋浴·告解室·隔板·泡泡池·帐篷</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>露天淋浴无遮挡，洗澡即围观。告解室双隔间中间开洞，不知对面是谁。泡泡池泡沫天然润滑，易演变多人。帐篷侧面拉链口可偷窥或伸手参与。</p><div><span class="mp-tag nsfw">匿名·围观·多人</span></div><div class="mp-play-list"><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·设施区" data-b="露天淋浴" title="全开放淋浴，洗澡时被围观点评是常态">\u{1F6BF} 露天淋浴</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·设施区" data-b="告解室" title="双隔间，隔板底部有洞，不知对面是谁">\u{1F573}\uFE0F 告解室</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·设施区" data-b="沙滩隔板" title="隔断底部开孔，自愿者跪伏露出身体，路人随用随走">\u{1F9F1} 沙滩隔板</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·设施区" data-b="公共泡泡池" title="充气浅水池倒满肥皂泡，踏入即被揽，易多人混战">\u{1FAE7} 泡泡池</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·设施区" data-b="偷窥帐篷" title="拉链口偷看或伸手参与，里面的人不知道是谁">⛺ 偷窥帐篷</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·设施区" data-b="天堂七分钟" title="帐篷内共处七分钟，外面可看帐篷抖不抖">⏱ 天堂七分钟</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·设施区" data-b="救生员高台" title="在高台上做爱会被周围人注视，能看清抽插动作和体液滴落">\u{1F6DF} 救生员高台</button></div><button class="mp-move-btn" data-act="move" data-a="奥尔德海滩·设施区">\u{1F4CD} 仅前往此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle" style="border-left-color:var(--mp-danger);"><div class="mp-sec-title">\u{1F3B6} 活动区</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="a-dj"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3A7}</span><div class="mp-card-info"><div class="mp-card-name">DJ台与舞台</div><div class="mp-card-sub">大型活动·LED大屏直播</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>DJ实况解说，大屏高清直播被围住的人的状态。沙滩巡游、乱舞圈、竞标均在此发起。</p><div><span class="mp-tag nsfw">现场直播·解说</span></div><div class="mp-play-list"><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·活动区" data-b="沙滩巡游" title="被众人抬举在头顶传递，下方无数双手触碰全身">\u{1F3C4} 沙滩巡游</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·活动区" data-b="乱舞圈" title="围成圆圈贴身磨蹭，音乐停时定格姿势">\u{1F483} 乱舞圈</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·活动区" data-b="潮吹竞标" title="多人同时挑逗，比赛谁能最快让你起反应">\u{1F30A} 潮吹/硬度竞标</button></div><button class="mp-move-btn" data-act="move" data-a="奥尔德海滩·活动区">\u{1F4CD} 仅前往此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="a-games"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3B2}</span><div class="mp-card-info"><div class="mp-card-name">多人游戏区</div><div class="mp-card-sub">骰子·纸牌·轮盘·扭扭乐</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>各类多人游戏，落败者接受通用惩罚：被马克笔在身上写满侮辱标记。标记越多，路人越放肆。</p><div><span class="mp-tag nsfw">多人游戏·落败惩罚</span></div><div class="mp-play-list"><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·游戏区" data-b="群亲" title="蒙眼随机被NPC亲吻，或往嘴里传递唾液与酒水；亲吻部位不局限于嘴唇，还有乳头、性器官">\u{1F48B} 群亲</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·游戏区" data-b="性爱骰子" title="大型发光骰子，掷出的动作必须立刻执行">\u{1F3B2} 性爱骰子</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·游戏区" data-b="双王游戏" title="国王可下令指定人，小丑可下令但必须包含自己">\u{1F451} 双王游戏</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·游戏区" data-b="沙滩轮盘" title="坐中间转轮盘，转到谁就由谁出题，拒绝则被两人轮上">\u{1F3A1} 沙滩轮盘</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·游戏区" data-b="湿身扭扭乐" title="润滑油地毯，频繁滑倒摔向彼此，倒下任人摆布">\u{1F938} 湿身扭扭乐</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·游戏区" data-b="脱衣乒乓" title="投进一球脱一件，脱光后惩罚升级">\u{1F3D3} 脱衣乒乓</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·游戏区" data-b="纸牌接力" title="用嘴吸住扑克牌传递，掉落则深吻三十秒">\u{1F0CF} 纸牌接力</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·游戏区" data-b="盲眼防晒" title="蒙眼平躺，他人用身体部位涂抹椰子油，猜错任由处置">\u{1F648} 盲眼防晒</button><button class="mp-play-btn" data-act="play" data-a="奥尔德海滩·游戏区" data-b="翻转杯盲盒" title="喝完翻杯，输了从赢家泳装内抽惩罚签">\u{1F964} 翻转杯盲盒</button><button class="mp-play-btn night" data-act="play" data-a="奥尔德海滩·游戏区" data-b="猫捉老鼠" data-time="night" title="你是猫，抓到谁就和谁当场进行，鼠之间互相下绊子">\u{1F431} 猫捉老鼠</button></div><button class="mp-move-btn" data-act="move" data-a="奥尔德海滩·游戏区">\u{1F4CD} 仅前往此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="a-stakes"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1FAB5}</span><div class="mp-card-info"><div class="mp-card-name">沙滩木桩</div><div class="mp-card-sub">固定·展示·惩罚用</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>四肢固定在四角木桩上，多人轮流使用。通常作为游戏落败惩罚或事后展示。</p><div><span class="mp-tag nsfw">固定·轮流·涂鸦</span></div><button class="mp-move-btn" data-act="move" data-a="奥尔德海滩·沙滩木桩">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle" style="border-left-color:var(--mp-danger);"><div class="mp-sec-title">\u{1F3B3} 斜坡区</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="a-bowling"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3B3}</span><div class="mp-card-info"><div class="mp-card-name">人体保龄斜坡</div><div class="mp-card-sub">塑料薄膜·婴儿油·温水</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>全裸从坡顶飞速滑下撞进坡底人堆，离谁最近就和谁当场进行，其余人可围观参与。</p><div><span class="mp-tag nsfw">人体保龄</span></div><button class="mp-move-btn" data-act="move" data-a="奥尔德海滩·人体保龄斜坡">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
  </div>

  <!-- ======== 住宅 ======== -->
  <div class="mp-panel" id="p-residential">
    <div class="mp-category expanded">
      <div class="mp-category-hd" data-act="toggle"><div class="mp-sec-title">\u{1F3E0} 住宅区</div><span class="mp-category-arrow">▼</span></div>
      <div class="mp-category-body"><div class="mp-cards">
        <div class="mp-card" id="r-sea"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3E1}</span><div class="mp-card-info"><div class="mp-card-name">海风丘</div><div class="mp-card-sub">顶层精英与富裕家庭</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>独栋别墅、后院私人泳池、隔音车库与地下室。街道宽阔，棕榈树和三角梅。夜间路灯覆盖但行人稀少，翻窗不易发现。宵禁：周五六23:00/周日21:00，易偷溜。</p><div><span class="mp-tag safe">高端住宅</span><span class="mp-tag nsfw">隐秘派对</span></div><button class="mp-move-btn" data-act="move" data-a="海风丘">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="r-lin"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3D8}</span><div class="mp-card-info"><div class="mp-card-name">林登道</div><div class="mp-card-sub">中产与教职工家庭</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>联排别墅，邻居间距近隔音差。有社区公园和公共篮球场。后巷放置垃圾桶和回收箱，无监控。宵禁：周五六00:00/周日22:00。</p><div><span class="mp-tag safe">普通住宅</span><span class="mp-tag warn">易被目击</span></div><button class="mp-move-btn" data-act="move" data-a="林登道">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
        <div class="mp-card" id="r-palm"><div class="mp-card-hd" data-act="toggle"><span class="mp-card-icon">\u{1F3E2}</span><div class="mp-card-info"><div class="mp-card-name">棕榈庭公寓区</div><div class="mp-card-sub">低收入与蓝领家庭</div></div><span class="mp-card-arrow">▼</span></div><div class="mp-card-body"><p>3-5层公寓楼，外墙有涂鸦和褪色油漆。公共洗衣房24h开放、昏暗地下车库监控不全、楼顶天台门锁损坏、外侧金属消防梯可绕过正门。无宵禁，但治安差。</p><div><span class="mp-tag warn">治安较差</span><span class="mp-tag danger">夜间高危</span></div><button class="mp-move-btn" data-act="move" data-a="棕榈庭公寓区">\u{1F4CD} 移动到此地</button><div style="clear:both;"></div></div></div>
      </div></div>
    </div>
  </div>

  <div class="mp-footer">
    "有些地方，摄像头看不到。" — 历届学生口口相传<br>
    \u{1F988} WCMH · Est.1985 · ~2500 Students · Ocean Blue & Silver
  </div>
</div>
        </div>`;
    root.appendChild(overlay);

    const mapRoot = overlay.querySelector('#wcmh-map-root');
    const mpOuter = mapRoot.querySelector('.mp-outer');
    const mpHeader = mapRoot.querySelector('.mp-header');
    const themeBtn = mapRoot.querySelector('.mp-theme-btn');
    const closeBtn = mapRoot.querySelector('.mp-close-btn');

    // ==================== 日夜模式 ====================
    function applyTheme() {
        root.className = 'mf-root ' + (isDarkMode ? 'dark' : 'light');
        mapRoot.classList.toggle('dark-mode', isDarkMode);
        if (themeBtn) themeBtn.textContent = isDarkMode ? '\u{1F319}' : '☀\uFE0F';
        try { localStorage.setItem('mf_theme', isDarkMode ? 'dark' : 'light'); } catch (e) {}
    }
    if (themeBtn) themeBtn.onclick = (e) => { e.stopPropagation(); isDarkMode = !isDarkMode; applyTheme(); };
    applyTheme();



































    // ==================== 地图面板拖拽（无位置记忆，默认居中） ====================
    try {
        localStorage.removeItem('mf_panel_x');
        localStorage.removeItem('mf_panel_y');
    } catch (e) {}

    let resetPanelPos = null;

    function makePanelDraggable(panel, handle) {
        let startX, startY;
        let curX = 0, curY = 0;
        let initialX = 0, initialY = 0;
        let isDragging = false;
        let rafId;

        resetPanelPos = () => {
            curX = 0;
            curY = 0;
            panel.style.transform = '';
        };

        function clampToViewport() {
            const rect = panel.getBoundingClientRect();
            const panelW = rect.width || panel.offsetWidth || 0;
            const panelH = rect.height || panel.offsetHeight || 0;
            const baseLeft = rect.left - curX;
            const baseTop = rect.top - curY;
            const winW = targetWindow.innerWidth || targetDocument.documentElement?.clientWidth || 360;
            const winH = targetWindow.innerHeight || targetDocument.documentElement?.clientHeight || 640;

            // 计算允许的偏移范围：让面板主体保留至少 80px 在屏幕可视区内
            const minX = -(baseLeft + panelW - 80);
            const maxX = winW - baseLeft - 80;
            const minY = -(baseTop + panelH - 80);
            const maxY = winH - baseTop - 80;

            if (curX < minX) curX = minX;
            if (curX > maxX) curX = maxX;
            if (curY < minY) curY = minY;
            if (curY > maxY) curY = maxY;
        }

        const onDown = (e) => {
            if (e.target.closest('.mp-theme-btn, .mp-close-btn, .mp-tab, button')) return;

            const evt = e.type.includes('touch') ? e.touches[0] : e;
            startX = evt.clientX;
            startY = evt.clientY;
            initialX = curX;
            initialY = curY;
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
                    if (handle) handle.style.cursor = 'grabbing';
                } else return;
            }
            e.preventDefault();

            if (rafId) cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(() => {
                curX = initialX + dx;
                curY = initialY + dy;
                panel.style.transform = `translate(${curX}px, ${curY}px)`;
            });
        };

        const onUp = () => {
            targetDocument.removeEventListener('mousemove', onMove);
            targetDocument.removeEventListener('touchmove', onMove);
            targetDocument.removeEventListener('mouseup', onUp);
            targetDocument.removeEventListener('touchend', onUp);
            if (rafId) cancelAnimationFrame(rafId);
            if (handle) handle.style.cursor = '';

            if (isDragging) {
                clampToViewport();
                panel.style.transform = `translate(${curX}px, ${curY}px)`;
            }
            isDragging = false;
        };

        handle.addEventListener('mousedown', onDown);
        handle.addEventListener('touchstart', onDown, { passive: false });

        // 窗口尺寸变化时重新钳制位置，避免面板丢失在视口外
        targetWindow.addEventListener('resize', () => {
            if (curX !== 0 || curY !== 0) {
                clampToViewport();
                panel.style.transform = `translate(${curX}px, ${curY}px)`;
            }
        });
    }

    if (mpOuter && mpHeader) {
        makePanelDraggable(mpOuter, mpHeader);
    }

    // ==================== 填入输入框（不发送） ====================
    let lastInserted = '';
    function fillInput(text) {
        const ta = targetDocument.getElementById('send_textarea');
        if (!ta) return false;
        let val = ta.value || '';
        if (lastInserted && val.includes(lastInserted)) {
            val = val.replace(lastInserted, () => text);
        } else if (CONFIG.APPEND_TO_INPUT && val.trim()) {
            val = val.replace(/\s+$/, '') + '\n' + text;
        } else {
            val = text;
        }
        ta.value = val;
        lastInserted = text;
        ta.dispatchEvent(new targetWindow.Event('input', { bubbles: true }));
        try {
            ta.focus({ preventScroll: true });
            ta.setSelectionRange(val.length, val.length);
            ta.scrollTop = ta.scrollHeight;
        } catch (e) {}
        return true;
    }

    function moveTo(locName) {
        const text = CONFIG.MOVE_TEMPLATE.replace('{loc}', locName);
        if (fillInput(text)) {
            if (CONFIG.AUTO_CLOSE_AFTER_FILL) hideMap();
        }
    }

    function playAt(locName, playName, timeTag) {
        const template = timeTag === 'night' ? CONFIG.PLAY_NIGHT_TEMPLATE : CONFIG.PLAY_TEMPLATE;
        const text = template.replace('{loc}', locName).replace('{play}', playName);
        if (fillInput(text)) {
            if (CONFIG.AUTO_CLOSE_AFTER_FILL) hideMap();
        }
    }

    // ==================== 成人确认弹窗 ====================
    function showAdultConfirm(locName) {
        const existing = root.querySelector('.mf-adult-overlay');
        if (existing) existing.remove();

        const overlay = targetDocument.createElement('div');
        overlay.className = 'mf-adult-overlay';
        overlay.innerHTML = `
            <div class="mf-adult-box">
                <div class="mf-ab-icon">\u{1F37A}</div>
                <div class="mf-ab-title">年龄确认</div>
                <div class="mf-ab-desc">该场所仅限成年人进入。<br>你确定自己已年满 21 周岁吗？</div>
                <div class="mf-ab-btns">
                    <button class="mf-ab-btn mf-ab-btn-no">不是</button>
                    <button class="mf-ab-btn mf-ab-btn-yes">是的，让我进去</button>
                </div>
            </div>`;

        const closeOverlay = () => { if (overlay.parentNode) overlay.remove(); };
        overlay.querySelector('.mf-ab-btn-no').onclick = closeOverlay;
        overlay.querySelector('.mf-ab-btn-yes').onclick = () => { closeOverlay(); moveTo(locName); };
        overlay.addEventListener('click', (e) => { if (e.target === overlay) closeOverlay(); });

        root.appendChild(overlay);
    }

    // ==================== 地图交互 ====================
    function goTab(id, resetScroll) {
        mapRoot.querySelectorAll('.mp-tab').forEach(t => t.classList.remove('active'));
        mapRoot.querySelectorAll('.mp-panel').forEach(p => p.classList.remove('active'));
        const tb = mapRoot.querySelector('.mp-tab[data-p="' + id + '"]');
        const pn = mapRoot.querySelector('#p-' + id);
        if (tb) tb.classList.add('active');
        if (pn) pn.classList.add('active');
        if (resetScroll) overlay.scrollTop = 0;
    }

    function clickBlock(panelId, cardId) {
        goTab(panelId, false);
        setTimeout(() => {
            const el = mapRoot.querySelector('#' + cardId);
            if (!el) return;
            const cat = el.closest('.mp-category');
            const needWait = cat && !cat.classList.contains('expanded');
            if (needWait) cat.classList.add('expanded');
            el.classList.add('expanded');
            el.classList.remove('flash');
            void el.offsetWidth;
            el.classList.add('flash');
            setTimeout(() => {
                try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
            }, needWait ? 420 : 60);
        }, 50);
    }

    mapRoot.addEventListener('click', (e) => {
        const t = e.target.closest('[data-act]');
        if (!t) return;
        e.stopPropagation();
        switch (t.dataset.act) {
            case 'tab': goTab(t.dataset.a, true); break;
            case 'block': clickBlock(t.dataset.a, t.dataset.b); break;
            case 'move': moveTo(t.dataset.a); break;
            case 'move-adult': showAdultConfirm(t.dataset.a); break;
            case 'play': playAt(t.dataset.a, t.dataset.b, t.dataset.time || ''); break;
            case 'toggle': t.parentElement.classList.toggle('expanded'); break;
        }
    });

    // ==================== 显隐控制 ====================
    let lastOpenTime = 0;
    function showMap() {
        lastOpenTime = Date.now();
        currentState = STATES.PANEL_OPEN;
        if (typeof resetPanelPos === 'function') resetPanelPos();

        overlay.classList.remove('force-hide');
        overlay.classList.add('show');
        overlay.scrollTop = 0;
    }

    function hideMap() {
        currentState = STATES.IDLE;
        overlay.classList.remove('show');

    }

    if (closeBtn) closeBtn.onclick = (e) => { e.stopPropagation(); hideMap(); };
    overlay.addEventListener('click', (e) => {
        if (Date.now() - lastOpenTime < 350) return;
        if (e.target === overlay) hideMap();
    });

    // ==================== 脚本按钮 ====================
    if (typeof replaceScriptButtons === 'function') {
        // 完全替换按钮列表，顺带清除旧的「显隐地图」按钮
        replaceScriptButtons([{ name: '🗺️地图', visible: true }]);
    } else if (typeof appendInexistentScriptButtons === 'function') {
        appendInexistentScriptButtons([{ name: '🗺️地图', visible: true }]);
    }

    if (typeof eventOn === 'function' && typeof getButtonEvent === 'function') {
        // 🗺️地图 按钮：面板已打开则关闭，未打开则打开
        eventOn(getButtonEvent('🗺️地图'), () => {
            if (overlay.classList.contains('show')) {
                hideMap();
            } else {
                showMap();
            }
        });
    }

})();

// 自动卸载
$(window).on('pagehide', () => {
    let targetDoc = document;
    try { if (window.parent && window.parent.document) targetDoc = window.parent.document; } catch (e) {}
    const orphan = targetDoc.getElementById(WIDGET_ID);
    if (orphan) orphan.remove();
});
