(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }

  // Xiaohongshu MiniTool container capability & version helpers
  function getClientVersion(buildVersion) {
    return Math.floor((Number(buildVersion) || 0) / 1000);
  }
  function isClientVersionAtLeast(buildVersion, minVer) {
    return getClientVersion(buildVersion) >= minVer;
  }
  function readBuildVersion(launchOptions) {
    var env = launchOptions && launchOptions.miniToolEnv;
    return Number(env && env.buildVersion) || 0;
  }
  async function getBuildVersion() {
    var xhs = window.xhs;
    var syncVer = readBuildVersion(xhs && xhs.launchOptions);
    if (syncVer) return syncVer;
    var mt = xhs && xhs.miniTool;
    if (!mt || typeof mt.getLaunchOptions !== 'function') return 0;
    try {
      return readBuildVersion(await mt.getLaunchOptions());
    } catch (err) {
      return 0;
    }
  }
  function isVisibleRect(rect) {
    return rect && Number.isFinite(rect.left) && Number.isFinite(rect.right) &&
      Number.isFinite(rect.top) && Number.isFinite(rect.bottom) &&
      rect.width > 0 && rect.height > 0 && rect.right > rect.left && rect.bottom > rect.top;
  }
  function applyWindowInfo(info, version) {
    if (!info || !Number.isFinite(info.windowWidth) || info.windowWidth <= 0) return;
    var root = document.documentElement;
    var safe = info.safeArea || {};
    var safeTop = Number.isFinite(safe.top) ? Math.max(0, safe.top) : 0;
    if (Number.isFinite(safe.top)) {
      root.style.setProperty('--safe-area-inset-top', safeTop + 'px');
    }
    if (Number.isFinite(info.windowHeight) && Number.isFinite(safe.bottom) && safe.bottom > 0) {
      root.style.setProperty('--safe-area-inset-bottom', Math.max(0, info.windowHeight - safe.bottom) + 'px');
    }
    var menu = info.menuButtons || {};
    var buttons = (version >= 9550 && isVisibleRect(menu.capsule))
      ? [menu.capsule]
      : [menu.capsule, menu.share, menu.me, menu.back].filter(isVisibleRect);
    if (buttons.length) {
      var top = buttons.reduce(function (min, r) { return Math.min(min, r.top); }, buttons[0].top);
      var bottom = buttons.reduce(function (max, r) { return Math.max(max, r.bottom); }, safeTop);
      var capTop = Math.max(safeTop, Math.floor(top));
      var capHeight = Math.max(32, Math.ceil(bottom - capTop));
      var center = info.windowWidth / 2;
      var rightReserve = buttons.reduce(function (max, r) {
        return r.left >= center ? Math.max(max, Math.ceil(info.windowWidth - r.left) + 12) : max;
      }, 0);
      root.style.setProperty('--xhs-cap-top', capTop + 'px');
      root.style.setProperty('--xhs-cap-height', capHeight + 'px');
      if (rightReserve > 0) root.style.setProperty('--xhs-cap-right', rightReserve + 'px');
      root.style.setProperty('--xhs-top-inset', (Math.ceil(bottom) + 6) + 'px');
    } else if (safeTop > 0) {
      root.style.setProperty('--xhs-cap-top', safeTop + 'px');
    }
  }
  async function applyCapsuleSafeArea() {
    var xhs = window.xhs;
    var mt = xhs && xhs.miniTool;
    if (!mt) return;
    document.documentElement.classList.add('mini-tool-host');
    var syncVer = readBuildVersion(xhs.launchOptions);
    if (syncVer >= 9490 && xhs.launchOptions && xhs.launchOptions.miniToolEnv && xhs.launchOptions.miniToolEnv.windowInfo) {
      applyWindowInfo(xhs.launchOptions.miniToolEnv.windowInfo, syncVer);
    }
    if (typeof mt.getWindowInfo !== 'function') return;
    try {
      var ver = await getBuildVersion();
      if (ver && !isClientVersionAtLeast(ver, 9490)) return;
      var info = await mt.getWindowInfo();
      if (info) applyWindowInfo(info, ver || syncVer || 9550);
    } catch (err) {
      // Safe fallback to CSS defaults
    }
  }
  window.addEventListener('pageshow', applyCapsuleSafeArea);
  window.addEventListener('resize', applyCapsuleSafeArea);

  var stageEl = $('stage');
  function updateStageAspect() {
    if (!stageEl) return;
    var isPortrait = !!(photo && photoHeight(photo) > photoWidth(photo));
    stageEl.classList.toggle('is-portrait', isPortrait);
  }

  // Bottom mobile tool dock switching (文字 / 图片)
  var dockBtns = document.querySelectorAll('.tool-dock [data-mobile-tool]');
  function setActiveTool(tool) {
    if (['text','stickers','animation','photo'].indexOf(tool) < 0) tool = 'text';
    if (document.body.getAttribute('data-tool') === tool) return;
    drag = null;
    pinch = null;
    document.body.setAttribute('data-tool', tool);
    for (var di = 0; di < dockBtns.length; di++) {
      var on = dockBtns[di].getAttribute('data-mobile-tool') === tool;
      dockBtns[di].classList.toggle('on', on);
      dockBtns[di].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    if (stickers) draw(false);
  }
  for (var db = 0; db < dockBtns.length; db++) {
    dockBtns[db].addEventListener('click', function () {
      var tool = this.getAttribute('data-mobile-tool');
      var enteringAnimation = tool === 'animation' && document.body.getAttribute('data-tool') !== tool;
      setActiveTool(tool);
      if (tool === 'animation') previewAnimation(enteringAnimation);
    });
  }

  var canvas = $('preview');
  var ctx = canvas.getContext('2d');
  var status = $('status');
  var fileStatus = $('fileStatus');
  var saveBtn = $('save');
  var strokeGlyphs = window.TBS_STROKES || {};

  var supportedOldLondon = new Set([26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126, 161, 162, 163, 164, 165, 166, 167, 168, 169, 170, 171, 172, 174, 175, 176, 177, 178, 179, 180, 181, 182, 183, 184, 185, 186, 187, 188, 189, 190, 191, 192, 193, 194, 195, 196, 197, 198, 199, 200, 201, 202, 203, 204, 205, 206, 207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 220, 221, 222, 223, 224, 225, 226, 227, 228, 229, 230, 231, 232, 233, 234, 235, 236, 237, 238, 239, 240, 241, 242, 243, 244, 245, 246, 247, 248, 249, 250, 251, 252, 253, 254, 255, 338, 339, 352, 353, 376, 402, 710, 732, 8211, 8212, 8216, 8217, 8218, 8220, 8221, 8222, 8224, 8225, 8226, 8230, 8240, 8249, 8250, 8482, 8729, 9769, 10010, 10013, 10014, 10021, 57344, 57345, 57346, 57347, 57348, 57349, 57350, 57351, 57352, 57353, 57354, 57355, 57356]);
  var supportedPirataOne = new Set([0, 13, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126, 160, 161, 162, 163, 164, 165, 166, 167, 168, 169, 170, 171, 172, 173, 174, 175, 176, 177, 178, 179, 180, 181, 182, 183, 184, 185, 186, 187, 189, 191, 192, 193, 194, 195, 196, 197, 198, 199, 200, 201, 202, 203, 204, 205, 206, 207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 220, 221, 222, 223, 224, 225, 226, 227, 228, 229, 230, 231, 232, 233, 234, 235, 236, 237, 238, 239, 240, 241, 242, 243, 244, 245, 246, 247, 248, 249, 250, 251, 252, 253, 254, 255, 256, 257, 258, 259, 260, 261, 262, 263, 264, 265, 266, 267, 268, 269, 270, 271, 272, 273, 274, 275, 276, 277, 278, 279, 280, 281, 282, 283, 284, 285, 286, 287, 288, 289, 290, 291, 292, 293, 294, 295, 296, 297, 298, 299, 300, 301, 302, 303, 304, 305, 306, 307, 308, 309, 310, 311, 312, 313, 314, 315, 316, 317, 318, 319, 320, 321, 322, 323, 324, 325, 326, 327, 328, 329, 330, 331, 332, 333, 334, 335, 336, 337, 338, 339, 340, 341, 342, 343, 344, 345, 346, 347, 348, 349, 350, 351, 352, 353, 354, 355, 356, 357, 358, 359, 360, 361, 362, 363, 364, 365, 366, 367, 368, 369, 370, 371, 372, 373, 374, 375, 376, 377, 378, 379, 380, 381, 382, 402, 490, 491, 508, 509, 510, 511, 536, 537, 538, 539, 567, 601, 700, 710, 711, 728, 729, 730, 731, 732, 733, 956, 7748, 7749, 7808, 7809, 7810, 7811, 7812, 7813, 7868, 7869, 7922, 7923, 7928, 7929, 8211, 8212, 8216, 8217, 8218, 8220, 8221, 8222, 8224, 8225, 8226, 8230, 8240, 8249, 8250, 8260, 8364, 8482, 8531, 8532, 8722, 8725, 8729, 9769, 10010, 10013, 10014, 10021, 64256, 64257, 64258, 64259]);
  var fontConfigs = {
    OldLondon: {
      label: 'Old London',
      family: 'OldLondon',
      css: '220px OldLondon',
      leading: 211,
      track: 14,
      useStrokeTable: true,
      supported: supportedOldLondon
    },
    VintageGothicInline: {
      label: 'Vintage Gothic Inline',
      family: 'VintageGothicInline',
      css: '220px VintageGothicInline',
      leading: 220,
      track: 8,
      useStrokeTable: false,
      supported: new Set(Array.from(' .0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', function (c) { return c.charCodeAt(0); }))
    },
    PirataOne: {
      label: 'Pirata One',
      family: 'PirataOne',
      css: '220px PirataOne',
      leading: 196,
      track: 8,
      useStrokeTable: false,
      supported: supportedPirataOne
    }
  };
  function selectedFont() {
    var el = document.querySelector('input[name="font"]:checked');
    return (el && fontConfigs[el.value]) ? el.value : 'OldLondon';
  }
  var BOTTONY_TALL = '\u271E';
  var DAGGER_CROSS = '\u2020';
  var LATIN_CROSS = '\u271D';
  var BOTTONY_EQUAL = '\u271A';
  var BOTTONY_DOTTED = '\u2629';
  var CLUB_CROSS = '\u2725';
  function segPoints(x0, y0, x1, y1, step, width) {
    var dist = Math.hypot(x1 - x0, y1 - y0);
    var n = Math.max(2, Math.round(dist / step));
    var pts = [];
    for (var i = 0; i <= n; i++) {
      var t = i / n;
      pts.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, width]);
    }
    return pts;
  }
  function makeBottonyCross(cfg) {
    var cx = cfg.cx, cy = cfg.cy, w = cfg.w;
    var rbSide = cfg.rbSide, rbTip = cfg.rbTip, sOff = cfg.sOff;
    var cornerDist = cfg.cornerDist || 0, cornerR = cfg.cornerR || 0;
    var arms = [
      {ux: 0, uy: -1, len: cfg.up},
      {ux: 0, uy: 1, len: cfg.down},
      {ux: -1, uy: 0, len: cfg.leftArm},
      {ux: 1, uy: 0, len: cfg.rightArm}
    ];
    var spines = [
      segPoints(cx, cy - (cfg.up - rbTip), cx, cy + (cfg.down - rbTip), 3.5, 20),
      segPoints(cx - (cfg.leftArm - rbTip), cy, cx + (cfg.rightArm - rbTip), cy, 3.5, 20)
    ];
    for (var ai = 0; ai < arms.length; ai++) {
      var arm = arms[ai];
      var px = -arm.uy, py = arm.ux;
      var dSide = arm.len - rbTip - sOff * 0.96;
      var sx = cx + arm.ux * dSide, sy = cy + arm.uy * dSide;
      spines.push(segPoints(sx, sy, sx + px * sOff, sy + py * sOff, 3.0, 18));
      spines.push(segPoints(sx, sy, sx - px * sOff, sy - py * sOff, 3.0, 18));
    }
    if (cornerDist && cornerR) {
      var corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
      for (var ci = 0; ci < corners.length; ci++) {
        var dcx = cx + corners[ci][0] * cornerDist, dcy = cy + corners[ci][1] * cornerDist;
        spines.push([[dcx, dcy, cornerR * 2]]);
      }
    }
    return {
      advance: cfg.advance,
      left: cfg.left,
      right: cfg.right,
      ascent: cfg.ascent,
      descent: cfg.descent,
      draw: function (g, ox, oy) {
        var cX = ox + cx, cY = oy + cy;
        g.beginPath();
        g.arc(cX, cY, w * 1.12, 0, Math.PI * 2);
        g.fill();
        for (var i = 0; i < arms.length; i++) {
          var a = arms[i];
          var px = -a.uy, py = a.ux;
          var dTip = a.len - rbTip;
          var dSide = dTip - sOff * 0.96;
          var ex = cX + a.ux * dSide, ey = cY + a.uy * dSide;
          g.beginPath();
          g.moveTo(cX + px * w, cY + py * w);
          g.lineTo(ex + px * w, ey + py * w);
          g.lineTo(ex - px * w, ey - py * w);
          g.lineTo(cX - px * w, cY - py * w);
          g.closePath();
          g.fill();
          g.beginPath();
          g.arc(cX + a.ux * (dSide + sOff * 0.22), cY + a.uy * (dSide + sOff * 0.22), w * 0.95, 0, Math.PI * 2);
          g.fill();
          g.beginPath();
          g.arc(ex + px * sOff, ey + py * sOff, rbSide, 0, Math.PI * 2);
          g.fill();
          g.beginPath();
          g.arc(ex - px * sOff, ey - py * sOff, rbSide, 0, Math.PI * 2);
          g.fill();
          g.beginPath();
          g.arc(cX + a.ux * dTip, cY + a.uy * dTip, rbTip, 0, Math.PI * 2);
          g.fill();
        }
        if (cornerDist && cornerR) {
          var cs = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
          for (var cj = 0; cj < cs.length; cj++) {
            g.beginPath();
            g.arc(cX + cs[cj][0] * cornerDist, cY + cs[cj][1] * cornerDist, cornerR, 0, Math.PI * 2);
            g.fill();
          }
        }
      },
      spines: spines
    };
  }
  function makeDaggerCross() {
    var cx = 56, cy = -104;
    return {
      advance: 112,
      left: -6,
      right: 106,
      ascent: 154,
      descent: 4,
      draw: function (g, ox, oy) {
        var x = ox + cx, y = oy + cy;
        g.beginPath();
        g.moveTo(x, y - 48);
        g.lineTo(x + 11, y - 28);
        g.lineTo(x + 9, y - 9);
        g.lineTo(x + 28, y - 10.5);
        g.lineTo(x + 46, y);
        g.lineTo(x + 28, y + 10.5);
        g.lineTo(x + 9, y + 9);
        g.lineTo(x + 11, y + 54);
        g.lineTo(x, y + 106);
        g.lineTo(x - 11, y + 54);
        g.lineTo(x - 9, y + 9);
        g.lineTo(x - 28, y + 10.5);
        g.lineTo(x - 46, y);
        g.lineTo(x - 28, y - 10.5);
        g.lineTo(x - 9, y - 9);
        g.lineTo(x - 11, y - 28);
        g.closePath();
        g.fill();
      },
      spines: [
        segPoints(cx, cy - 38, cx, cy + 92, 3.5, 20),
        segPoints(cx - 36, cy, cx + 36, cy, 3.5, 18)
      ]
    };
  }
  function makeLatinCross() {
    return {
      advance: 120,
      left: -10,
      right: 110,
      ascent: 152,
      descent: 4,
      draw: function (g, ox, oy) {
        g.beginPath();
        g.moveTo(ox + 47, oy - 152);
        g.lineTo(ox + 73, oy - 152);
        g.quadraticCurveTo(ox + 70, oy - 126, ox + 69.5, oy - 111.5);
        g.quadraticCurveTo(ox + 88, oy - 112, ox + 110, oy - 115);
        g.lineTo(ox + 110, oy - 89);
        g.quadraticCurveTo(ox + 88, oy - 92, ox + 69.5, oy - 92.5);
        g.quadraticCurveTo(ox + 70, oy - 44, ox + 73, oy + 4);
        g.lineTo(ox + 47, oy + 4);
        g.quadraticCurveTo(ox + 50, oy - 44, ox + 50.5, oy - 92.5);
        g.quadraticCurveTo(ox + 32, oy - 92, ox + 10, oy - 89);
        g.lineTo(ox + 10, oy - 115);
        g.quadraticCurveTo(ox + 32, oy - 112, ox + 50.5, oy - 111.5);
        g.quadraticCurveTo(ox + 50, oy - 126, ox + 47, oy - 152);
        g.closePath();
        g.fill();
      },
      spines: [
        segPoints(60, -148, 60, 0, 3.5, 22),
        segPoints(14, -102, 106, -102, 3.5, 22)
      ]
    };
  }
  function makeClubCross() {
    var cx = 74, cy = -74;
    var dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    return {
      advance: 148,
      left: -4,
      right: 144,
      ascent: 144,
      descent: 8,
      draw: function (g, ox, oy) {
        var cX = ox + cx, cY = oy + cy;
        g.beginPath();
        g.arc(cX, cY, 10.6, 0, Math.PI * 2);
        g.fill();
        for (var i = 0; i < dirs.length; i++) {
          var ux = dirs[i][0], uy = dirs[i][1], px = -uy, py = ux;
          function pt(d, s) { return [cX + ux * d + px * s, cY + uy * d + py * s]; }
          var p0 = pt(6, 7.2), p1 = pt(20, 6.0), p2 = pt(34, 16.8), p3 = pt(48, 15.8);
          var tip = pt(66, 0);
          var q3 = pt(48, -15.8), q2 = pt(34, -16.8), q1 = pt(20, -6.0), q0 = pt(6, -7.2);
          g.beginPath();
          g.moveTo(p0[0], p0[1]);
          g.bezierCurveTo(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]);
          g.quadraticCurveTo(cX + ux * 59 + px * 11.5, cY + uy * 59 + py * 11.5, tip[0], tip[1]);
          g.quadraticCurveTo(cX + ux * 59 - px * 11.5, cY + uy * 59 - py * 11.5, q3[0], q3[1]);
          g.bezierCurveTo(q2[0], q2[1], q1[0], q1[1], q0[0], q0[1]);
          g.closePath();
          g.fill();
        }
      },
      spines: [
        segPoints(cx, cy - 54, cx, cy + 54, 3.5, 20),
        segPoints(cx - 54, cy, cx + 54, cy, 3.5, 20)
      ]
    };
  }
  var customGlyphs = {};
  customGlyphs[BOTTONY_TALL] = makeBottonyCross({
    cx: 64, cy: -98, w: 8.2,
    up: 54, down: 100, leftArm: 54, rightArm: 54,
    rbSide: 9.8, rbTip: 10.6, sOff: 10.6,
    advance: 128, left: -8, right: 120, ascent: 154, descent: 4
  });
  customGlyphs[DAGGER_CROSS] = makeDaggerCross();
  customGlyphs[LATIN_CROSS] = makeLatinCross();
  customGlyphs[BOTTONY_EQUAL] = makeBottonyCross({
    cx: 74, cy: -74, w: 8.4,
    up: 68, down: 68, leftArm: 68, rightArm: 68,
    rbSide: 10.2, rbTip: 11.0, sOff: 11.2,
    advance: 148, left: -4, right: 144, ascent: 144, descent: 8
  });
  customGlyphs[BOTTONY_DOTTED] = makeBottonyCross({
    cx: 74, cy: -74, w: 8.4,
    up: 68, down: 68, leftArm: 68, rightArm: 68,
    rbSide: 10.2, rbTip: 11.0, sOff: 11.2,
    cornerDist: 50, cornerR: 8.4,
    advance: 148, left: -4, right: 144, ascent: 144, descent: 8
  });
  customGlyphs[CLUB_CROSS] = makeClubCross();

  var palettes = {
    clear: {
      stops: [[18,20,24],[64,68,76],[156,164,176],[226,232,240],[250,252,255],[255,255,255]],
      fire: [[216,238,255],[255,244,218],[244,228,255]],
      fireAmt: 0.14,
      isClear: true
    },
    blue: {
      stops: [[10,28,68],[26,72,150],[68,144,224],[146,216,252],[232,250,255],[255,255,255]],
      fire: [[154,248,255],[170,198,255],[224,252,255]],
      fireAmt: 0.26
    },
    pink: {
      stops: [[74,34,52],[148,76,108],[216,128,166],[236,152,187],[249,206,224],[255,248,251]],
      fire: [[248,188,214],[255,226,238],[236,196,244]],
      fireAmt: 0.22
    },
    amber: {
      stops: [[48,18,4],[122,52,12],[214,120,30],[252,192,88],[255,244,198],[255,255,255]],
      fire: [[255,242,154],[255,200,130],[255,250,214]],
      fireAmt: 0.24
    }
  };

  var photo = null;
  var layer = null;
  var stoneLayout = null;
  var solidLayout = null;
  var center = [0.5, 0.5];
  var fontSize = 21;
  var SIZE_MIN = 8, SIZE_MAX = 85;
  var turns = 0;
  var drag = null;
  var pinch = null;
  var queued = 0;
  var ready = false;
  var pendingAutoPreview = 'startup';
  var uploadVersion = 0;
  var TAU = Math.PI * 2;

  function selectedColor() {
    var el = document.querySelector('input[name="color"]:checked');
    return el ? el.value : 'clear';
  }
  function selectedFilm() {
    var el = document.querySelector('input[name="film"]:checked');
    return el ? el.value : 'none';
  }

  function stoneHash(x, y, idx) {
    var h = ((Math.round(x * 3) * 374761393) ^ (Math.round(y * 3) * 668265263) ^ (idx * 2147483647)) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
  }

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s /= 100;
    l /= 100;
    var c = (1 - Math.abs(2 * l - 1)) * s;
    var x = c * (1 - Math.abs((h / 60) % 2 - 1));
    var m = l - c / 2;
    var r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; b = 0; }
    else if (h < 120) { r = x; g = c; b = 0; }
    else if (h < 180) { r = 0; g = c; b = x; }
    else if (h < 240) { r = 0; g = x; b = c; }
    else if (h < 300) { r = x; g = 0; b = c; }
    else { r = c; g = 0; b = x; }
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }

  function rainbowPalette(h) {
    return {
      stops: [
        hslToRgb(h - 14, 72, 16),
        hslToRgb(h - 6,  80, 34),
        hslToRgb(h,      90, 58),
        hslToRgb(h + 16, 95, 76),
        hslToRgb(h + 10, 100, 92),
        [255, 255, 255]
      ],
      fire: [
        hslToRgb(h + 54,  98, 70),
        hslToRgb(h - 48,  96, 68),
        hslToRgb(h + 132, 92, 74)
      ],
      fireAmt: 0.62
    };
  }

  function sampleCrystal(pal, v, fireSlot, fireBoost) {
    if (fireSlot === undefined) fireSlot = -1;
    if (fireBoost === undefined) fireBoost = 1;
    var s = pal.stops;
    v = Math.max(0, Math.min(1, v));
    var a, b, t;
    if (v < 0.17)      { a = s[0]; b = s[1]; t = v / 0.17; }
    else if (v < 0.44) { a = s[1]; b = s[2]; t = (v - 0.17) / 0.27; }
    else if (v < 0.72) { a = s[2]; b = s[3]; t = (v - 0.44) / 0.28; }
    else if (v < 0.89) { a = s[3]; b = s[4]; t = (v - 0.72) / 0.17; }
    else               { a = s[4]; b = s[5]; t = (v - 0.89) / 0.11; }
    var r = a[0] + (b[0] - a[0]) * t;
    var g = a[1] + (b[1] - a[1]) * t;
    var bl = a[2] + (b[2] - a[2]) * t;
    if (fireSlot >= 0 && v > 0.26 && v < 0.88) {
      var f = pal.fire[fireSlot % pal.fire.length];
      var amt = pal.fireAmt * fireBoost * Math.sin(((v - 0.26) / 0.62) * Math.PI);
      r += (f[0] - r) * amt;
      g += (f[1] - g) * amt;
      bl += (f[2] - bl) * amt;
    }
    return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (bl | 0) + ')';
  }

  function sampleCrystalAlpha(pal, v, alpha, fireSlot, fireBoost) {
    if (fireSlot === undefined) fireSlot = -1;
    if (fireBoost === undefined) fireBoost = 1;
    var s = pal.stops;
    v = Math.max(0, Math.min(1, v));
    var a, b, t;
    if (v < 0.17)      { a = s[0]; b = s[1]; t = v / 0.17; }
    else if (v < 0.44) { a = s[1]; b = s[2]; t = (v - 0.17) / 0.27; }
    else if (v < 0.72) { a = s[2]; b = s[3]; t = (v - 0.44) / 0.28; }
    else if (v < 0.89) { a = s[3]; b = s[4]; t = (v - 0.72) / 0.17; }
    else               { a = s[4]; b = s[5]; t = (v - 0.89) / 0.11; }
    var r = a[0] + (b[0] - a[0]) * t;
    var g = a[1] + (b[1] - a[1]) * t;
    var bl = a[2] + (b[2] - a[2]) * t;
    if (fireSlot >= 0 && v > 0.26 && v < 0.88) {
      var f = pal.fire[fireSlot % pal.fire.length];
      var amt = pal.fireAmt * fireBoost * Math.sin(((v - 0.26) / 0.62) * Math.PI);
      r += (f[0] - r) * amt;
      g += (f[1] - g) * amt;
      bl += (f[2] - bl) * amt;
    }
    var al = Math.max(0, Math.min(1, alpha));
    return 'rgba(' + (r | 0) + ',' + (g | 0) + ',' + (bl | 0) + ',' + al.toFixed(3) + ')';
  }

  function evalCrystalEnv(nx, ny, nz, bias, bandPhase) {
    var inv = 1 / (Math.hypot(nx, ny, nz) || 1);
    nx *= inv; ny *= inv; nz *= inv;
    var rx = 2 * nz * nx, ry = 2 * nz * ny, rz = 2 * nz * nz - 1;
    var d1 = Math.max(0, rx * -0.56 + ry * -0.62 + rz * 0.55);
    var d2 = Math.max(0, rx *  0.66 + ry *  0.44 + rz * 0.61);
    var d3 = Math.max(0, rx *  0.28 + ry * -0.78 + rz * 0.56);
    var d4 = Math.max(0, rx * -0.24 + ry *  0.66 + rz * 0.71);
    var lobe = Math.pow(d1, 4.2) * 1.24 + Math.pow(d2, 6) * 0.96 + Math.pow(d3, 7) * 0.90 + Math.pow(d4, 6) * 0.64;
    var az = Math.atan2(ry, rx);
    var envWave = Math.sin(az * 3.0 + rz * 4.2 + bandPhase) * 0.55 + Math.cos(az * 5.0 - rz * 2.8 - bandPhase * 0.7) * 0.45;
    var roomContrast = envWave > 0.22 ? 0.38 : envWave < -0.34 ? -0.34 : envWave * 0.26;
    var v = Math.max(0, Math.min(1, lobe * 0.72 + 0.36 + roomContrast + bias));
    return v < 0.5 ? 0.5 * Math.pow(v * 2, 1.38) : 1 - 0.5 * Math.pow((1 - v) * 2, 1.38);
  }

  function smoothstep(edge0, edge1, x) {
    var t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  function drawGem(g, pal, r, opts, buf, lod, isRainbow, volAmt) {
    opts = opts || {};
    if (lod === undefined) lod = 0;
    if (volAmt === undefined) volAmt = 1;
    var isClear = !!(pal && pal.isClear) && !isRainbow;
    var angle = opts.angle || 0;
    var tiltX = opts.tiltX || 0;
    var tiltY = opts.tiltY || 0;
    var lightAng = opts.lightAng === undefined ? 3.88 : opts.lightAng;
    var lightEcc = opts.lightEcc === undefined ? 0.34 : opts.lightEcc;
    var shAng = opts.shAng === undefined ? 0.74 : opts.shAng;
    var shDepth = opts.shDepth === undefined ? 0.48 : opts.shDepth;
    var extAng = opts.extAng === undefined ? 0.74 : opts.extAng;
    var extDist = opts.extDist === undefined ? 0.11 : opts.extDist;
    var secAng = opts.secAng || 0;
    var secAmt = opts.secAmt || 0;
    var bias = opts.bias || 0;
    var scale = opts.scale === undefined ? 1 : opts.scale;
    var glint = !!opts.glint;
    var hasRim = !!opts.hasRim;
    var shConc = opts.shConc === undefined ? 0.60 : opts.shConc;
    var shSpan = opts.shSpan === undefined ? 1.75 : opts.shSpan;
    var vIdx = opts.vIdx || 0;

    var rr = r * scale;
    var cosA = Math.cos(angle), sinA = Math.sin(angle);
    var phase = vIdx * 1.37;
    var useGrad = rr >= 5.5;
    var half = buf ? buf.cell / 2 : rr * 1.8;
    var i, j;

    g.save();
    // 1. Clean tight contact shadow (coherent direction, weakened automatically on small stones)
    g.save();
    g.beginPath();
    g.rect(-half, -half, half * 2, half * 2);
    g.arc(0, 0, rr * 0.97, 0, TAU, true);
    g.clip('evenodd');

    var sxOff = Math.cos(extAng) * rr * extDist;
    var syOff = Math.sin(extAng) * rr * extDist;
    var castA = 0.08 + 0.18 * volAmt;
    var cast = g.createRadialGradient(sxOff, syOff, rr * 0.34, sxOff, syOff, rr * 1.12);
    cast.addColorStop(0, 'rgba(8,10,14,' + castA.toFixed(3) + ')');
    cast.addColorStop(0.62, 'rgba(8,10,14,' + (castA * 0.44).toFixed(3) + ')');
    cast.addColorStop(1, 'rgba(8,10,14,0)');
    g.fillStyle = cast;
    g.beginPath(); g.arc(sxOff, syOff, rr * 1.12, 0, TAU); g.fill();

    var aoA = 0.10 + 0.16 * volAmt;
    var ao = g.createRadialGradient(0, 0, rr * 0.72, 0, 0, rr * 1.05);
    ao.addColorStop(0, 'rgba(8,10,14,' + aoA.toFixed(3) + ')');
    ao.addColorStop(0.75, 'rgba(8,10,14,' + (aoA * 0.40).toFixed(3) + ')');
    ao.addColorStop(1, 'rgba(8,10,14,0)');
    g.fillStyle = ao;
    g.beginPath(); g.arc(0, 0, rr * 1.05, 0, TAU); g.fill();
    g.restore();

    // 2. Render brilliant 3D crystal dome + progressive macro facet refraction
    var c = buf ? buf.bg : g;
    if (buf) {
      c.clearRect(0, 0, buf.cell, buf.cell);
      c.save();
      c.translate(half, half);
    } else {
      c.save();
    }

    var Rg = rr * 1.00;
    var lx = Math.cos(lightAng) * lightEcc * rr;
    var ly = Math.sin(lightAng) * lightEcc * rr;
    var shX = Math.cos(shAng) * 0.44 * rr;
    var shY = Math.sin(shAng) * 0.44 * rr;

    // Clip crystal body to exact 16-sided cut-girdle polygon (matches 2C outer girdle G[0..15] & rim contour)
    c.beginPath();
    for (j = 0; j < 16; j++) {
      var agClip = angle + j * TAU / 16;
      var gxClip = Math.cos(agClip) * Rg, gyClip = Math.sin(agClip) * Rg;
      if (j) c.lineTo(gxClip, gyClip); else c.moveTo(gxClip, gyClip);
    }
    c.closePath();
    c.clip();

    // Always render the single white-crystal optical base, then apply PS Multiply tint on RGB only
    var basePal = palettes.clear;
    var tintStop = isClear ? null : pal.stops[2];

    // 2A. Crystal dome (single white-crystal algorithm; kept sculpted even at small sizes so tiny stones don't turn into flat dots)
    var dome = c.createRadialGradient(lx, ly, rr * 0.04, -lx * 0.30, -ly * 0.30, rr * 1.06);
    var midA = 0.74 + 0.08 * (1 - volAmt);
    var shWinA = 0.32 + 0.12 * (1 - volAmt);
    dome.addColorStop(0.00, 'rgba(255,255,255,1)');
    dome.addColorStop(0.38, sampleCrystalAlpha(basePal, Math.min(0.98, 0.88 + bias * 0.16), midA));
    dome.addColorStop(0.72, sampleCrystalAlpha(basePal, Math.min(0.72, 0.46 + bias * 0.16), shWinA));
    dome.addColorStop(1.00, sampleCrystalAlpha(basePal, 0.14, 0.34 + 0.16 * volAmt));
    c.fillStyle = dome;
    c.fillRect(-rr * 1.05, -rr * 1.05, rr * 2.1, rr * 2.1);

    // Small-scale white-edge suppression (0 when small/zoomed-out -> zero white border; 1 when enlarged -> segmented 16-gon facet contour)
    var rimAmt = smoothstep(0.15, 0.85, lod);

    // 2B. Internal caustic bounce (kept strictly inside crystal body so shadow outer rim never shows a white sliver)
    var bx0 = -lx * 0.64, by0 = -ly * 0.64;
    var bRad = rr * 0.42;
    var bounce = c.createRadialGradient(bx0, by0, 0, bx0, by0, bRad);
    bounce.addColorStop(0, sampleCrystalAlpha(basePal, Math.min(1, 0.88 + bias * 0.16), 0.14 + 0.12 * rimAmt, vIdx % 3, 0.26));
    bounce.addColorStop(0.55, sampleCrystalAlpha(basePal, Math.min(0.82, 0.60 + bias * 0.14), 0.06 + 0.06 * rimAmt, -1, 0.36));
    bounce.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = bounce;
    c.beginPath(); c.arc(bx0, by0, bRad, 0, TAU); c.fill();

    // 2C. Progressive cut-crystal facet refraction as stone enlarges past 100% scale (lod > 0.08)
    if (lod > 0.08) {
      var facetAmt = smoothstep(0.08, 1.0, lod) * volAmt;
      if (facetAmt > 0.02) {
        c.save();
        c.rotate(angle);
        var ox = tiltX * rr * 0.20, oy = tiltY * rr * 0.20;
        var Rt = rr * 0.46, Rm = rr * 0.78, Rfg = rr * 1.00;
        var T = [], M = [], G = [];
        for (i = 0; i < 8; i++) {
          var a = i * TAU / 8, am = (i + 0.5) * TAU / 8;
          T.push([ox + Math.cos(a) * Rt, oy + Math.sin(a) * Rt]);
          M.push([ox * 0.45 + Math.cos(am) * Rm, oy * 0.45 + Math.sin(am) * Rm]);
        }
        for (j = 0; j < 16; j++) {
          var ag = j * TAU / 16;
          G.push([Math.cos(ag) * Rfg, Math.sin(ag) * Rfg]);
        }

        function facetVal(phi, slope, localBias) {
          var lnx = Math.sin(slope) * Math.cos(phi);
          var lny = Math.sin(slope) * Math.sin(phi);
          var lnz = Math.cos(slope);
          var wnx = lnx * cosA - lny * sinA + tiltX * 0.90;
          var wny = lnx * sinA + lny * cosA + tiltY * 0.90;
          var wnz = Math.max(0.16, lnz - (wnx * tiltX + wny * tiltY) * 0.35);
          return evalCrystalEnv(wnx, wny, wnz, bias + (localBias || 0), phase);
        }

        function paintFacet(pts, val, fireSlot) {
          c.beginPath();
          c.moveTo(pts[0][0], pts[0][1]);
          for (var k = 1; k < pts.length; k++) c.lineTo(pts[k][0], pts[k][1]);
          c.closePath();
          var fa = 0.44 + val * 0.54;
          if (useGrad) {
            var p0 = pts[0], p1 = pts[pts.length === 4 ? 2 : 1];
            var grd = c.createLinearGradient(p0[0], p0[1], p1[0], p1[1]);
            grd.addColorStop(0, sampleCrystalAlpha(basePal, Math.min(1, val + 0.08), fa, fireSlot, 0.85));
            grd.addColorStop(1, sampleCrystalAlpha(basePal, Math.max(0, val - 0.08), fa * 0.92, fireSlot, 0.72));
            c.fillStyle = grd;
          } else {
            c.fillStyle = sampleCrystalAlpha(basePal, val, fa, fireSlot, 0.85);
          }
          c.fill();
        }

        c.globalAlpha = facetAmt * 0.76;
        for (i = 0; i < 8; i++) {
          var g0 = G[i * 2], g1 = G[i * 2 + 1], g2 = G[(i * 2 + 2) % 16], m = M[i];
          var vA = facetVal((i + 0.24) * TAU / 8, 0.96, (i % 2 ? 0.05 : -0.05));
          var vB = facetVal((i + 0.76) * TAU / 8, 0.96, (i % 2 ? -0.05 : 0.05));
          paintFacet([m, g0, g1], vA, ((i * 2 + vIdx) % 3 === 0) ? (i + vIdx) : -1);
          paintFacet([m, g1, g2], vB, ((i * 2 + 1 + vIdx) % 3 === 0) ? (i + 1 + vIdx) : -1);
        }
        for (i = 0; i < 8; i++) {
          var vK = facetVal(i * TAU / 8, 0.65, ((i + vIdx) % 2 === 0 ? 0.08 : -0.08));
          paintFacet([T[i], M[(i + 7) % 8], G[i * 2], M[i]], vK, ((i + vIdx) % 2 === 0) ? (i + vIdx * 2) : -1);
        }
        for (i = 0; i < 8; i++) {
          var vS = facetVal((i + 0.5) * TAU / 8, 0.42, ((i + vIdx) % 2 === 1 ? 0.10 : -0.07));
          paintFacet([T[i], M[i], T[(i + 1) % 8]], vS, ((i + vIdx) % 3 === 1) ? (i + 2 + vIdx) : -1);
        }
        var tableV = evalCrystalEnv(tiltX * 1.15, tiltY * 1.15, 1.0, bias * 0.8 + (opts.tableBias || 0), phase + 0.8);
        c.save();
        c.beginPath();
        for (i = 0; i < 8; i++) i ? c.lineTo(T[i][0], T[i][1]) : c.moveTo(T[i][0], T[i][1]);
        c.closePath();
        var tAlpha = 0.48 + tableV * 0.50;
        if (useGrad) {
          var tg = c.createLinearGradient(ox - Rt, oy - Rt, ox + Rt, oy + Rt);
          tg.addColorStop(0, sampleCrystalAlpha(basePal, Math.min(1, tableV + 0.10), tAlpha, vIdx % 3 === 0 ? vIdx : -1, 0.45));
          tg.addColorStop(1, sampleCrystalAlpha(basePal, Math.max(0, tableV - 0.08), tAlpha * 0.90, -1));
          c.fillStyle = tg;
        } else {
          c.fillStyle = sampleCrystalAlpha(basePal, tableV, tAlpha, vIdx % 3 === 0 ? vIdx : -1, 0.45);
        }
        c.fill();
        if (tableV < 0.92 && facetAmt > 0.20) {
          c.clip();
          var cx = -ox * 0.65, cy = -oy * 0.65;
          c.globalAlpha = facetAmt * Math.max(0.18, (0.94 - tableV) * 0.56);
          for (i = 0; i < 8; i++) {
            var pv = facetVal((i + 0.5) * TAU / 8 + Math.PI, 0.78, (i % 2 === 0 ? -0.14 : 0.12));
            c.beginPath();
            c.moveTo(cx, cy); c.lineTo(T[i][0], T[i][1]); c.lineTo(T[(i + 1) % 8][0], T[(i + 1) % 8][1]);
            c.closePath();
            c.fillStyle = sampleCrystalAlpha(basePal, pv, 0.46 + pv * 0.50, (i % 2 === 0) ? (i + vIdx) : -1, 0.72);
            c.fill();
          }
        }
        c.restore();

        var ridgeAmt = smoothstep(0.45, 1.0, facetAmt);
        if (ridgeAmt > 0.02) {
          c.lineJoin = 'round';
          c.globalAlpha = 1;
          c.strokeStyle = 'rgba(0,0,0,' + (0.08 * ridgeAmt).toFixed(3) + ')';
          c.lineWidth = Math.max(0.36, rr * 0.022);
          c.beginPath();
          for (i = 0; i < 8; i++) {
            c.moveTo(T[i][0], T[i][1]); c.lineTo(M[i][0], M[i][1]);
            c.lineTo(T[(i + 1) % 8][0], T[(i + 1) % 8][1]);
          }
          c.stroke();
          c.strokeStyle = 'rgba(255,255,255,' + (0.36 * ridgeAmt).toFixed(3) + ')';
          c.lineWidth = Math.max(0.42, rr * 0.028);
          c.beginPath();
          for (i = 0; i < 8; i++) i ? c.lineTo(T[i][0], T[i][1]) : c.moveTo(T[i][0], T[i][1]);
          c.closePath();
          c.stroke();
        }
        c.restore();
      }
    }

    // 2D. Faceted 3D shadow volume (kept readable even at smallest sizes so tiny stones show faceted shadow contours)
    var fSteps = 4;
    var halfSpan = shSpan * 0.54;
    var coreHalf = shSpan * (0.20 + shConc * 0.24);
    var apexShift = (0.14 - shConc * 0.24) * rr;
    var ax0 = Math.cos(shAng) * apexShift, ay0 = Math.sin(shAng) * apexShift;
    var wrapA = shDepth * (0.26 + 0.14 * volAmt);
    var coreA = shDepth * (0.34 + 0.24 * volAmt) * (0.76 + 0.38 * shConc);

    c.beginPath();
    c.moveTo(ax0, ay0);
    for (i = 0; i <= fSteps; i++) {
      var fa = shAng - halfSpan + (2 * halfSpan * i / fSteps);
      c.lineTo(Math.cos(fa) * Rg * 1.08, Math.sin(fa) * Rg * 1.08);
    }
    c.closePath();
    c.fillStyle = 'rgba(34,38,44,' + (wrapA * 0.78).toFixed(3) + ')';
    c.fill();

    var coreApex = (0.22 - shConc * 0.22) * rr;
    var cx1 = Math.cos(shAng) * coreApex, cy1 = Math.sin(shAng) * coreApex;
    c.beginPath();
    c.moveTo(cx1, cy1);
    for (i = 0; i <= 3; i++) {
      var ca = shAng - coreHalf + (2 * coreHalf * i / 3);
      c.lineTo(Math.cos(ca) * Rg * 1.08, Math.sin(ca) * Rg * 1.08);
    }
    c.closePath();
    c.fillStyle = 'rgba(24,28,34,' + (coreA * 0.78).toFixed(3) + ')';
    c.fill();

    // 2E. Dazzling pure-white specular crown (tightened slightly on tiny stones so shadow facets remain crisp)
    var hx = lx * 0.94, hy = ly * 0.94;
    var hRad = rr * (0.55 + 0.05 * (1 - volAmt) - lod * 0.10);
    var spec = c.createRadialGradient(hx, hy, rr * 0.03, hx * 0.78, hy * 0.78, hRad);
    var peakAlpha = Math.max(0.88, Math.min(1.0, 0.96 + bias * 0.32));
    spec.addColorStop(0.00, 'rgba(255,255,255,' + peakAlpha.toFixed(3) + ')');
    spec.addColorStop(0.36, 'rgba(255,255,255,' + (peakAlpha * 0.92).toFixed(3) + ')');
    spec.addColorStop(0.64, 'rgba(248,251,255,' + (peakAlpha * 0.44).toFixed(3) + ')');
    spec.addColorStop(1.00, 'rgba(248,251,255,0)');
    c.fillStyle = spec;
    c.beginPath(); c.arc(hx * 0.78, hy * 0.78, hRad, 0, TAU); c.fill();

    // Exact Photoshop Multiply on RGB channels only, tapering tint smoothly in near-white speculars
    // so colored diamonds keep the exact same bright-facet shape, area, and sparkle as white crystal.
    if (tintStop && buf) {
      var img = c.getImageData(0, 0, buf.cell, buf.cell);
      var d = img.data;
      var tR = tintStop[0] / 255, tG = tintStop[1] / 255, tB = tintStop[2] / 255;
      for (var pi = 0; pi < d.length; pi += 4) {
        if (!d[pi + 3]) continue;
        var r0 = d[pi], g0 = d[pi + 1], b0 = d[pi + 2];
        var L = (0.299 * r0 + 0.587 * g0 + 0.114 * b0) / 255;
        var hiKeep = smoothstep(0.74, 0.98, L);
        var m = 0.86 * (1 - hiKeep * 0.86);
        d[pi] = (r0 * (1 - m + m * tR)) | 0;
        d[pi + 1] = (g0 * (1 - m + m * tG)) | 0;
        d[pi + 2] = (b0 * (1 - m + m * tB)) | 0;
      }
      c.putImageData(img, 0, 0);
    }

    // Tight pinpoint specular flash
    var px = lx * 1.04, py = ly * 1.04, pRad = rr * (0.28 + 0.08 * (1 - volAmt));
    var pin = c.createRadialGradient(px, py, 0, px, py, pRad);
    pin.addColorStop(0, 'rgba(255,255,255,1)');
    pin.addColorStop(0.55, 'rgba(255,255,255,0.68)');
    pin.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = pin;
    c.beginPath(); c.arc(px, py, pRad, 0, TAU); c.fill();

    // 2F. Subtle secondary internal prism gleam
    if (secAmt > 0.02) {
      var sx2 = Math.cos(secAng) * rr * 0.46;
      var sy2 = Math.sin(secAng) * rr * 0.46;
      var sRad = rr * 0.28;
      var sAlpha = Math.min(0.86, peakAlpha * secAmt);
      var spec2 = c.createRadialGradient(sx2, sy2, 0, sx2, sy2, sRad);
      spec2.addColorStop(0, 'rgba(255,255,255,' + sAlpha.toFixed(3) + ')');
      spec2.addColorStop(0.52, sampleCrystalAlpha(basePal, 0.86, sAlpha * 0.45));
      spec2.addColorStop(1, sampleCrystalAlpha(basePal, 0.80, 0));
      c.fillStyle = spec2;
      c.beginPath(); c.arc(sx2, sy2, sRad, 0, TAU); c.fill();
    }

    c.restore();

    // Optical macro softness when enlarged toward max size (reduces harsh digital polygon edges)
    var macroBlur = smoothstep(0.30, 1.0, lod) * Math.min(2.2, rr * 0.055);
    if (buf) {
      if (macroBlur > 0.12 && 'filter' in g) {
        g.save();
        g.filter = 'blur(' + macroBlur.toFixed(2) + 'px)';
        g.drawImage(buf.canvas, -half, -half);
        g.restore();
      } else {
        g.drawImage(buf.canvas, -half, -half);
      }
    }

    // 3. Segmented 16-gon facet contour highlight matching exact outer girdle G[0..15]
    if (hasRim && rimAmt > 0.02) {
      var Rrim = rr * 0.992;
      var baseLw = Math.max(0.42, rr * 0.062);
      g.save();
      if (macroBlur > 0.20 && 'filter' in g) g.filter = 'blur(' + (macroBlur * 0.50).toFixed(2) + 'px)';
      g.lineCap = 'butt';
      for (j = 0; j < 16; j++) {
        var a0 = angle + j * TAU / 16;
        var a1 = angle + ((j + 1) % 16) * TAU / 16;
        var midA = angle + (j + 0.5) * TAU / 16;
        var dot = Math.cos(midA - lightAng);
        var segVar = ((j * 7 + vIdx * 5 + 3) % 11) / 10;
        var alt = (j % 2 === 0) ? 1.0 : 0.72;
        if (dot > 0.08) {
          if (segVar < 0.18 && dot < 0.78) continue;
          var edgeA = Math.pow(dot, 1.25) * (0.36 + 0.64 * segVar) * alt * rimAmt;
          g.lineWidth = baseLw * (0.55 + 0.75 * segVar);
          g.strokeStyle = isClear
            ? ('rgba(255,255,255,' + (0.84 * edgeA).toFixed(3) + ')')
            : sampleCrystalAlpha(pal, 0.96, 0.72 * edgeA);
        } else if (dot < -0.18) {
          var shEdgeA = (-dot - 0.18) / 0.82 * (0.10 + 0.18 * volAmt) * rimAmt;
          g.lineWidth = baseLw * 0.75;
          g.strokeStyle = 'rgba(18,20,26,' + shEdgeA.toFixed(3) + ')';
        } else {
          continue;
        }
        g.beginPath();
        g.moveTo(Math.cos(a0) * Rrim, Math.sin(a0) * Rrim);
        g.lineTo(Math.cos(a1) * Rrim, Math.sin(a1) * Rrim);
        g.stroke();
      }
      g.restore();
    } else if (volAmt > 0.25 && rimAmt > 0.15) {
      var Rrim2 = rr * 0.992;
      g.save();
      if (macroBlur > 0.20 && 'filter' in g) g.filter = 'blur(' + (macroBlur * 0.50).toFixed(2) + 'px)';
      g.strokeStyle = 'rgba(18,20,26,' + (0.16 * volAmt * rimAmt).toFixed(3) + ')';
      g.lineWidth = Math.max(0.38, rr * 0.055);
      g.beginPath();
      for (j = 0; j < 16; j++) {
        var midA2 = angle + (j + 0.5) * TAU / 16;
        if (Math.cos(midA2 - shAng) > 0.32) {
          var b0 = angle + j * TAU / 16;
          var b1 = angle + ((j + 1) % 16) * TAU / 16;
          g.moveTo(Math.cos(b0) * Rrim2, Math.sin(b0) * Rrim2);
          g.lineTo(Math.cos(b1) * Rrim2, Math.sin(b1) * Rrim2);
        }
      }
      g.stroke();
      g.restore();
    }

    // 4. Sparkling diamond bloom on glint stones
    if (glint) {
      g.save();
      var bloomR = rr * (0.62 + 0.12 * (1 - volAmt));
      var core = g.createRadialGradient(px, py, 0, px, py, bloomR);
      core.addColorStop(0, 'rgba(255,255,255,0.92)');
      core.addColorStop(0.42, 'rgba(255,255,255,0.36)');
      core.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = core;
      g.beginPath(); g.arc(px, py, bloomR, 0, TAU); g.fill();
      g.restore();
    }
    g.restore();
  }

  // 32 coherent stone variants: unified upper-left key light, ~20% random white rim
  var gemVariants = Array.from({length: 32}, function (_, v) {
    var tiers = [
      0,2,3,1, 4,2,3,1,
      3,0,2,4, 2,3,1,2,
      3,4,1,3, 0,2,3,4,
      2,1,3,2, 4,3,0,4
    ];
    var tier = tiers[v];
    var BASE_LIGHT = 3.88; // ~10:30 upper-left coherent key light
    var u1 = (((v * 11 + 5) % 32) / 31) * 2 - 1;
    var u2 = (((v * 7 + 3) % 17) / 16) * 2 - 1;
    var u3 = (((v * 13 + 1) % 19) / 18) * 2 - 1;
    var lightAng = (BASE_LIGHT + u1 * 0.44 + TAU) % TAU;
    var lightEcc = 0.28 + ((v * 7 + 3) % 11) / 10 * 0.16;
    var shAng = (lightAng + Math.PI + u2 * 0.20 + TAU) % TAU;
    var shDepth = 0.42 + ((v * 5 + 1) % 7) * 0.026;
    var shConc = 0.42 + (((v * 11 + 4) % 13) / 12) * 0.36; // non-fixed 42%..78% shadow concentration
    var shSpan = 1.28 + shConc * 1.12; // angular facet span (~73..125 deg)
    var shLift = 0.045 + (((v * 13 + 5) % 11) / 10) * 0.05; // random ~4.5%..9.5% brightness lift (avg ~7%)
    var extAng = (BASE_LIGHT + Math.PI + u3 * 0.22 + TAU) % TAU;
    var extDist = 0.07 + ((v * 5 + 2) % 6) * 0.016;
    var hasSec = (v % 8) < 4;
    var secAng = (lightAng + Math.PI - 0.35 + (v % 5) * 0.18 + TAU) % TAU;
    var secAmt = hasSec ? (0.30 + (v % 4) * 0.08) : 0;
    var tiltMag = 0.08 + ((v * 7 + 3) % 11) / 10 * 0.18;
    var biasMap = [-0.08, -0.02, 0.04, 0.12, 0.22];
    var tableMap = [-0.14, 0.00, 0.12, 0.22, 0.32];
    var hasRim = (v === 1 || v === 6 || v === 12 || v === 17 || v === 23 || v === 29); // 6/32 ≈ 19%
    return {
      vIdx: v,
      angle: (v * 2.399963229728653) % TAU,
      lightAng: lightAng,
      lightEcc: lightEcc,
      shAng: shAng,
      shDepth: shDepth,
      shConc: shConc,
      shSpan: shSpan,
      shLift: shLift,
      extAng: extAng,
      extDist: extDist,
      secAng: secAng,
      secAmt: secAmt,
      bDx: Math.cos(shAng),
      bDy: Math.sin(shAng),
      tiltX: Math.cos(lightAng) * tiltMag,
      tiltY: Math.sin(lightAng) * tiltMag,
      bias: biasMap[tier],
      tableBias: tableMap[tier] + (((v * 5) % 7) - 3) * 0.04,
      scale: 0.95 + ((v * 5 + 2) % 9) * 0.011,
      glint: tier === 4,
      hasRim: hasRim
    };
  });

  function makeGemBuf(cell) {
    var c = document.createElement('canvas');
    c.width = c.height = cell;
    return {canvas: c, bg: c.getContext('2d'), cell: cell};
  }

  function gemSheet(pal, radius, lod) {
    var sheetDpr = radius < 6 ? 2 : 1;
    var sr = radius * sheetDpr;
    var volAmt = smoothstep(2.2, 7.5, radius);
    var cell = Math.ceil(sr * 3.5) + 6;
    var cols = 8, rows = 4;
    var sheet = document.createElement('canvas');
    sheet.width = cell * cols;
    sheet.height = cell * rows;
    var g = sheet.getContext('2d');
    var buf = makeGemBuf(cell);
    gemVariants.forEach(function (opts, v) {
      var col = v % cols, row = (v / cols) | 0;
      g.save();
      g.translate(cell * (col + 0.5), cell * (row + 0.5));
      drawGem(g, pal, sr, opts, buf, lod, false, volAmt);
      g.restore();
    });
    return {sheet: sheet, cell: cell, drawSize: cell / sheetDpr, cols: cols, rows: rows, variants: gemVariants.length};
  }

  function rainbowSheet(radius, lod) {
    var sheetDpr = radius < 6 ? 2 : 1;
    var sr = radius * sheetDpr;
    var volAmt = smoothstep(2.2, 7.5, radius);
    var cell = Math.ceil(sr * 3.5) + 6;
    var steps = Math.min(36, Math.max(18, Math.floor(3840 / cell)));
    var rows = [
      gemVariants[0], gemVariants[3], gemVariants[1], gemVariants[6],
      gemVariants[2], gemVariants[8], gemVariants[4], gemVariants[11]
    ];
    var sheet = document.createElement('canvas');
    sheet.width = cell * steps;
    sheet.height = cell * rows.length;
    var g = sheet.getContext('2d');
    var buf = makeGemBuf(cell);
    for (var k = 0; k < steps; k++) {
      var h = Math.round(k * 360 / steps);
      var pal = rainbowPalette(h);
      for (var rIdx = 0; rIdx < rows.length; rIdx++) {
        var rowOpts = Object.assign({}, rows[rIdx], {
          vIdx: k + rIdx * 5,
          angle: (rows[rIdx].angle + k * 0.53) % TAU
        });
        g.save();
        g.translate(cell * (k + 0.5), cell * (rIdx + 0.5));
        drawGem(g, pal, sr, rowOpts, buf, lod, true, volAmt);
        g.restore();
      }
    }
    return {sheet: sheet, cell: cell, drawSize: cell / sheetDpr, steps: steps, rows: rows.length};
  }

  var stoneSheetCache = new Map();
  function getStoneSheet(colorMode, destR, exact, lod) {
    if (lod === undefined) lod = 0;
    var clamped = Math.max(1.5, Math.min(42, destR));
    var qR = exact
      ? Math.round(clamped * 4) / 4
      : Math.round(Math.pow(1.13, Math.round(Math.log(clamped) / Math.log(1.13))) * 4) / 4;
    var qLod = Math.round(Math.max(0, Math.min(1, lod)) * 8) / 8;
    var key = colorMode + '|' + qR + '|' + qLod;
    var entry = stoneSheetCache.get(key);
    if (entry) return entry;
    entry = colorMode === 'rainbow'
      ? rainbowSheet(qR, qLod)
      : gemSheet(palettes[colorMode] || palettes.clear, qR, qLod);
    entry._r = qR;
    if (stoneSheetCache.size >= 18) stoneSheetCache.delete(stoneSheetCache.keys().next().value);
    stoneSheetCache.set(key, entry);
    return entry;
  }

  var cachedPhotoEnv = null;
  function getPhotoEnv(srcImg) {
    if (!srcImg) return null;
    var key = [
      photo ? (photo.src || photoWidth(photo)) : 0,
      $('ev').value,
      $('hue').value,
      selectedFilm()
    ].join('|');
    if (cachedPhotoEnv && cachedPhotoEnv.image === photo && cachedPhotoEnv.key === key) {
      return cachedPhotoEnv;
    }
    var mid = document.createElement('canvas');
    mid.width = 96; mid.height = 96;
    var mg = mid.getContext('2d');
    mg.imageSmoothingEnabled = true;
    mg.drawImage(srcImg, 0, 0, 96, 96);
    var small = document.createElement('canvas');
    small.width = 48; small.height = 48;
    var sg = small.getContext('2d', {willReadFrequently: true});
    sg.imageSmoothingEnabled = true;
    sg.drawImage(mid, 0, 0, 48, 48);
    var data = sg.getImageData(0, 0, 48, 48).data;
    var sumR = 0, sumG = 0, sumB = 0, sumW = 0;
    for (var i = 0; i < data.length; i += 4) {
      var r = data[i], g = data[i + 1], b = data[i + 2];
      var luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      var w = 0.25 + luma * 0.75;
      sumR += r * w; sumG += g * w; sumB += b * w; sumW += w;
    }
    var ambR = sumW ? sumR / sumW : 128;
    var ambG = sumW ? sumG / sumW : 120;
    var ambB = sumW ? sumB / sumW : 112;
    mid.width = 0; mid.height = 0;
    small.width = 0; small.height = 0;
    cachedPhotoEnv = {image: photo, key: key, size: 48, data: data, amb: [ambR, ambG, ambB]};
    return cachedPhotoEnv;
  }

  function sampleEnvBilinear(data, size, fx, fy) {
    var x = Math.max(0, Math.min(size - 1.001, fx));
    var y = Math.max(0, Math.min(size - 1.001, fy));
    var x0 = x | 0, y0 = y | 0;
    var x1 = Math.min(size - 1, x0 + 1), y1 = Math.min(size - 1, y0 + 1);
    var tx = x - x0, ty = y - y0;
    var i00 = (y0 * size + x0) * 4, i10 = (y0 * size + x1) * 4;
    var i01 = (y1 * size + x0) * 4, i11 = (y1 * size + x1) * 4;
    var w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
    return [
      data[i00] * w00 + data[i10] * w10 + data[i01] * w01 + data[i11] * w11,
      data[i00 + 1] * w00 + data[i10 + 1] * w10 + data[i01 + 1] * w01 + data[i11 + 1] * w11,
      data[i00 + 2] * w00 + data[i10 + 2] * w10 + data[i01 + 2] * w01 + data[i11 + 2] * w11
    ];
  }

  function renderStones(targetCtx, layout, scale, offsetX, offsetY, exact, minDim, sceneCtx, wave, beatAge, drumBeat) {
    if (!layout || !layout.stones.length) return;
    var isRainbow = layout.colorMode === 'rainbow';
    var isClear = layout.colorMode === 'clear';
    var byRadius = new Map();
    for (var i = 0; i < layout.stones.length; i++) {
      var st = layout.stones[i];
      var key = Math.round(st.r * 8);
      var list = byRadius.get(key);
      if (!list) { list = []; byRadius.set(key, list); }
      list.push(st);
    }
    var env = sceneCtx && sceneCtx.env ? sceneCtx.env : null;
    var envData = env ? env.data : null;
    var envSize = env ? env.size : 0;
    var amb = env ? env.amb : null;
    var scx = sceneCtx ? sceneCtx.cx : 0, scy = sceneCtx ? sceneCtx.cy : 0;
    var sturns = sceneCtx ? (sceneCtx.turns % 4) : 0;
    var scw = sceneCtx && sceneCtx.cw ? sceneCtx.cw : 1;
    var sch = sceneCtx && sceneCtx.ch ? sceneCtx.ch : 1;

    targetCtx.save();
    targetCtx.imageSmoothingEnabled = true;
    targetCtx.imageSmoothingQuality = 'high';
    byRadius.forEach(function (list) {
      var destR = list[0].r * scale;
      var volAmt = smoothstep(2.2, 7.5, destR);
      var lod = 0;
      if (minDim && minDim > 0) {
        var relR = destR / minDim;
        lod = Math.min(smoothstep(0.0052, 0.0090, relR), smoothstep(3.0, 5.8, destR));
      }
      var pack = getStoneSheet(layout.colorMode, destR, exact, lod);
      var sheet = pack.sheet, cell = pack.cell, drawSize = pack.drawSize;
      var actualSize = drawSize * (destR / pack._r);
      var half = actualSize / 2;
      for (var k = 0; k < list.length; k++) {
        var s = list[k];
        if (wave !== undefined && wave <= s.appearAt) continue;
        var cx0 = offsetX + (s.gx + s.jx) * scale;
        var cy0 = offsetY + (s.gy + s.jy) * scale;
        var vSlot = (s.hash >>> 10) % gemVariants.length;
        var envSample = null;
        if (envData) {
          var rx = cx0, ry = cy0;
          if (sturns === 1) { rx = cy0; ry = -cx0; }
          else if (sturns === 2) { rx = -cx0; ry = -cy0; }
          else if (sturns === 3) { rx = -cy0; ry = cx0; }
          var fx = ((scx + rx) / scw) * (envSize - 1);
          var fy = ((scy + ry) / sch) * (envSize - 1);
          var rgb = sampleEnvBilinear(envData, envSize, fx, fy);
          // 94% local pixel average so each stone's shadow reflects its exact underlying backdrop patch
          var mr = rgb[0] * 0.94 + amb[0] * 0.06;
          var mg = rgb[1] * 0.94 + amb[1] * 0.06;
          var mb = rgb[2] * 0.94 + amb[2] * 0.06;
          var luma = (0.299 * mr + 0.587 * mg + 0.114 * mb) / 255;
          var vOpt = gemVariants[vSlot];
          var bDx = vOpt.bDx, bDy = vOpt.bDy;
          envSample = {mr: mr, mg: mg, mb: mb, luma: luma, bDx: bDx, bDy: bDy, vOpt: vOpt};

          // Subtle background-tinted separation rim on bright backdrops
          if (luma > 0.36) {
            var sepA = (luma - 0.36) * (0.26 + 0.22 * volAmt);
            var sepR = Math.max(0, Math.min(255, (mr * 0.34) | 0));
            var sepG = Math.max(0, Math.min(255, (mg * 0.32) | 0));
            var sepB = Math.max(0, Math.min(255, (mb * 0.32) | 0));
            targetCtx.fillStyle = 'rgba(' + sepR + ',' + sepG + ',' + sepB + ',' + sepA.toFixed(3) + ')';
            targetCtx.beginPath();
            targetCtx.arc(cx0 + bDx * destR * 0.08, cy0 + bDy * destR * 0.08, destR * 1.03, 0, TAU);
            targetCtx.fill();
          }
        }
        var dx = cx0 - half, dy = cy0 - half;
        if (isRainbow) {
          var slot = Math.floor(s.hue / 360 * pack.steps) % pack.steps;
          var rowSlot = (s.hash >>> 10) % pack.rows;
          targetCtx.drawImage(sheet, slot * cell, rowSlot * cell, cell, cell, dx, dy, actualSize, actualSize);
        } else {
          var col = vSlot % pack.cols, row = (vSlot / pack.cols) | 0;
          targetCtx.drawImage(sheet, col * cell, row * cell, cell, cell, dx, dy, actualSize, actualSize);
        }
        var age = wave === undefined ? -1 : wave-s.sparkleStart;
        if (beatAge !== undefined) {
          // Sweep the highlight across the contours within each musical accent.
          age = drumBeat ? (beatAge + 90)/1500 :
            (beatAge - (s.sparkleStart-.26)*680 + 22)/3100;
        }
        if (age > 0 && age < .12) {
          var gleam = Math.sin(age/.12*Math.PI);
          targetCtx.fillStyle = 'rgba(255,250,245,'+(gleam*.72)+')';
          targetCtx.beginPath();
          targetCtx.arc(cx0,cy0,destR*.85,0,TAU);
          targetCtx.fill();
        }
        if (age > 0 && age < .12 && s.hash%9 === 0) {
          var ray = destR*(1+2*gleam);
          targetCtx.fillStyle = 'rgba(255,248,240,'+(gleam*.9)+')';
          targetCtx.beginPath();
          targetCtx.moveTo(cx0,cy0-ray);
          targetCtx.lineTo(cx0+ray*.2,cy0-ray*.2);
          targetCtx.lineTo(cx0+ray,cy0);
          targetCtx.lineTo(cx0+ray*.2,cy0+ray*.2);
          targetCtx.lineTo(cx0,cy0+ray);
          targetCtx.lineTo(cx0-ray*.2,cy0+ray*.2);
          targetCtx.lineTo(cx0-ray,cy0);
          targetCtx.lineTo(cx0-ray*.2,cy0-ray*.2);
          targetCtx.closePath(); targetCtx.fill();
        }
        // Faceted local-background color overlay strictly onto the shadow wedges
        // (synced across clear & colored diamonds; highlights remain 100% pure).
        if (envSample) {
          var er = envSample.mr, eg = envSample.mg, eb = envSample.mb;
          var el = 0.299 * er + 0.587 * eg + 0.114 * eb;
          var cr0 = Math.max(0, Math.min(255, el + (er - el) * 1.48));
          var cg0 = Math.max(0, Math.min(255, el + (eg - el) * 1.48));
          var cb0 = Math.max(0, Math.min(255, el + (eb - el) * 1.48));
          if (!isClear) {
            var gemTint = isRainbow
              ? hslToRgb(s.hue, 88, 56)
              : (palettes[layout.colorMode] || palettes.clear).stops[2];
            cr0 = cr0 * 0.45 + gemTint[0] * 0.55;
            cg0 = cg0 * 0.45 + gemTint[1] * 0.55;
            cb0 = cb0 * 0.45 + gemTint[2] * 0.55;
          }
          var alphaScale = isClear ? 1 : 0.68;
          var vo = envSample.vOpt;
          var shA = vo.shAng, shC = vo.shConc, shSp = vo.shSpan;
          var lift = (vo.shLift === undefined ? 0.07 : vo.shLift) * (isClear ? 255 : 110); // ~7% clear, ~3% colored
          // Exact stone radius including per-variant vo.scale so shadow covers all the way to the 16-gon outer edge
          var R0 = destR * (vo.scale || 1) * 1.005;
          var halfSp = shSp * 0.54;
          var coreH = shSp * (0.20 + shC * 0.24);
          var apex1 = (0.14 - shC * 0.24) * R0;
          var ax1 = cx0 + envSample.bDx * apex1, ay1 = cy0 + envSample.bDy * apex1;
          var softEdge = smoothstep(0.30, 1.0, lod);

          // Clip shadow wedges to the exact same 16-gon polygon rotated by vo.angle
          targetCtx.save();
          targetCtx.beginPath();
          for (var pj = 0; pj < 16; pj++) {
            var pag = vo.angle + pj * TAU / 16;
            var px0 = cx0 + Math.cos(pag) * R0, py0 = cy0 + Math.sin(pag) * R0;
            if (pj) targetCtx.lineTo(px0, py0); else targetCtx.moveTo(px0, py0);
          }
          targetCtx.closePath();
          targetCtx.clip();

          // 1. Outer shadow-side facet wedge: readable even on smallest stones
          var wR = Math.max(0, Math.min(255, Math.max(cr0 * 0.72 + lift * 0.65, er + lift * 1.05) | 0));
          var wG = Math.max(0, Math.min(255, Math.max(cg0 * 0.72 + lift * 0.65, eg + lift * 1.05) | 0));
          var wB = Math.max(0, Math.min(255, Math.max(cb0 * 0.72 + lift * 0.65, eb + lift * 1.05) | 0));
          var wAlpha = (0.32 + 0.24 * volAmt) * alphaScale;
          if (softEdge > 0.05) {
            var wg = targetCtx.createLinearGradient(ax1, ay1, cx0 + envSample.bDx * R0, cy0 + envSample.bDy * R0);
            wg.addColorStop(0.00, 'rgba(' + wR + ',' + wG + ',' + wB + ',' + (wAlpha * (1 - 0.55 * softEdge)).toFixed(3) + ')');
            wg.addColorStop(0.28, 'rgba(' + wR + ',' + wG + ',' + wB + ',' + wAlpha.toFixed(3) + ')');
            wg.addColorStop(1.00, 'rgba(' + wR + ',' + wG + ',' + wB + ',' + wAlpha.toFixed(3) + ')');
            targetCtx.fillStyle = wg;
          } else {
            targetCtx.fillStyle = 'rgba(' + wR + ',' + wG + ',' + wB + ',' + wAlpha.toFixed(3) + ')';
          }
          targetCtx.beginPath();
          targetCtx.moveTo(ax1, ay1);
          for (var fi = 0; fi <= 4; fi++) {
            var fa = shA - halfSp + (2 * halfSp * fi / 4);
            targetCtx.lineTo(cx0 + Math.cos(fa) * R0 * 1.12, cy0 + Math.sin(fa) * R0 * 1.12);
          }
          targetCtx.closePath();
          targetCtx.fill();

          // 2. Concentrated shadow-core facet wedges (variable 42%..78% per stone)
          var apex2 = (0.22 - shC * 0.22) * R0;
          var ax2 = cx0 + envSample.bDx * apex2, ay2 = cy0 + envSample.bDy * apex2;
          var kR = Math.max(0, Math.min(255, Math.max(cr0 * 0.54 + lift * 0.45, er + lift * 0.85) | 0));
          var kG = Math.max(0, Math.min(255, Math.max(cg0 * 0.54 + lift * 0.45, eg + lift * 0.85) | 0));
          var kB = Math.max(0, Math.min(255, Math.max(cb0 * 0.54 + lift * 0.45, eb + lift * 0.85) | 0));
          var kAlpha = (0.42 + 0.34 * volAmt) * (0.78 + 0.36 * shC) * alphaScale;
          if (softEdge > 0.05) {
            var kg = targetCtx.createLinearGradient(ax2, ay2, cx0 + envSample.bDx * R0, cy0 + envSample.bDy * R0);
            kg.addColorStop(0.00, 'rgba(' + kR + ',' + kG + ',' + kB + ',' + (kAlpha * (1 - 0.50 * softEdge)).toFixed(3) + ')');
            kg.addColorStop(0.28, 'rgba(' + kR + ',' + kG + ',' + kB + ',' + kAlpha.toFixed(3) + ')');
            kg.addColorStop(1.00, 'rgba(' + kR + ',' + kG + ',' + kB + ',' + kAlpha.toFixed(3) + ')');
            targetCtx.fillStyle = kg;
          } else {
            targetCtx.fillStyle = 'rgba(' + kR + ',' + kG + ',' + kB + ',' + kAlpha.toFixed(3) + ')';
          }
          targetCtx.beginPath();
          targetCtx.moveTo(ax2, ay2);
          for (var ci = 0; ci <= 3; ci++) {
            var ca = shA - coreH + (2 * coreH * ci / 3);
            targetCtx.lineTo(cx0 + Math.cos(ca) * R0 * 1.12, cy0 + Math.sin(ca) * R0 * 1.12);
          }
          targetCtx.closePath();
          targetCtx.fill();

          // 3. Lower-girdle lifted local color bounce wedge (kept well inside shadow edge)
          var rimAmt = smoothstep(0.15, 0.85, lod);
          var bLift = 0.52 + 0.38 * rimAmt;
          var bR = Math.min(255, (cr0 + lift * bLift) | 0);
          var bG = Math.min(255, (cg0 + lift * bLift) | 0);
          var bB = Math.min(255, (cb0 + lift * bLift) | 0);
          var bA = ((0.14 + 0.05 * rimAmt) + (0.16 + 0.05 * rimAmt) * envSample.luma) * (0.45 + 0.55 * volAmt) * alphaScale;
          targetCtx.fillStyle = 'rgba(' + bR + ',' + bG + ',' + bB + ',' + bA.toFixed(3) + ')';
          targetCtx.beginPath();
          var ba0 = shA - halfSp * 0.68, ba1 = shA + halfSp * 0.68;
          var Rb = R0 * (0.84 + 0.08 * rimAmt);
          targetCtx.moveTo(cx0 + Math.cos(ba0) * Rb * 0.54, cy0 + Math.sin(ba0) * Rb * 0.54);
          targetCtx.lineTo(cx0 + Math.cos(ba0) * Rb, cy0 + Math.sin(ba0) * Rb);
          targetCtx.lineTo(cx0 + Math.cos(shA) * Rb, cy0 + Math.sin(shA) * Rb);
          targetCtx.lineTo(cx0 + Math.cos(ba1) * Rb, cy0 + Math.sin(ba1) * Rb);
          targetCtx.lineTo(cx0 + Math.cos(ba1) * Rb * 0.54, cy0 + Math.sin(ba1) * Rb * 0.54);
          targetCtx.closePath();
          targetCtx.fill();
          targetCtx.restore();
        }
      }
    });
    targetCtx.restore();
  }

  // Marching squares iso-lines
  function levelLoops(field, w, h, level) {
    var graph = new Map(), coords = new Map();
    function connect(a, b) {
      var pairs = [[a, b], [b, a]];
      for (var p = 0; p < 2; p++) {
        var u = pairs[p][0], v = pairs[p][1];
        if (!graph.has(u)) graph.set(u, []);
        graph.get(u).push(v);
      }
    }
    for (var y = 0; y < h - 1; y++) {
      for (var x = 0; x < w - 1; x++) {
        var idx = y * w + x;
        var corners = [idx, idx + 1, idx + w + 1, idx + w];
        var state = corners.map(function (j) { return field[j] >= level; });
        if (state[0] === state[1] && state[0] === state[2] && state[0] === state[3]) continue;
        var ids = [2 * idx, 2 * (idx + 1) + 1, 2 * (idx + w), 2 * idx + 1];
        var hits = [];
        for (var e = 0; e < 4; e++) {
          var k = (e + 1) % 4;
          if (state[e] === state[k]) continue;
          var key = ids[e];
          hits.push(key);
          if (coords.has(key)) continue;
          var a = corners[e], b = corners[k];
          var t = (level - field[a]) / (field[b] - field[a]);
          coords.set(key, [a % w + 0.5 + t * (b % w - a % w), Math.floor(a / w) + 0.5 + t * (Math.floor(b / w) - Math.floor(a / w))]);
        }
        if (hits.length === 4) {
          var avg = (field[corners[0]] + field[corners[1]] + field[corners[2]] + field[corners[3]]) / 4;
          if ((avg >= level) === state[0]) hits.push(hits.shift());
        }
        for (var hi = 0; hi < hits.length; hi += 2) connect(hits[hi], hits[hi + 1]);
      }
    }
    var loops = [], seen = new Set();
    graph.forEach(function (_, start) {
      if (seen.has(start)) return;
      var prev = -1, node = start, pts = [], arc = [0];
      while (!seen.has(node)) {
        seen.add(node);
        pts.push(coords.get(node));
        var adj = graph.get(node);
        var next = adj.find(function (k) { return k !== prev; });
        prev = node; node = next;
      }
      pts.push(pts[0]);
      for (var i = 1; i < pts.length; i++) {
        arc.push(arc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      }
      loops.push({pts: pts, arc: arc, length: arc[arc.length - 1]});
    });
    return loops.sort(function (a, b) { return b.length - a.length; });
  }

  function orderedSpines(spines, pitch, tolerance) {
    if (tolerance === undefined) tolerance = Math.min(6, pitch * 0.75);
    var paths = spines.map(function (s) { return s.path; });
    var ends = [], mates = new Map();
    function lengthOf(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
    paths.forEach(function (path, id) {
      if (path.length < 2) return;
      for (var side = 0; side <= 1; side++) {
        var arm = side ? path.slice().reverse() : path;
        var length = 0, i = 0;
        while (i + 1 < arm.length && length < pitch * 1.6) { length += lengthOf(arm[i], arm[i + 1]); i++; }
        var a = arm[0], b = arm[i], d = lengthOf(a, b);
        if (d < 2) continue;
        ends.push({id: id * 2 + side, a: a, dx: (b[0] - a[0]) / d, dy: (b[1] - a[1]) / d, width: b[2]});
      }
    });
    var pairs = [];
    for (var i = 0; i < ends.length; i++) {
      for (var j = i + 1; j < ends.length; j++) {
        var ea = ends[i], eb = ends[j], gap = lengthOf(ea.a, eb.a);
        if ((ea.id >> 1) === (eb.id >> 1) || gap > tolerance) continue;
        var straight = -(ea.dx * eb.dx + ea.dy * eb.dy);
        if (straight < 0.48) continue;
        var small = Math.min(ea.width, eb.width), large = Math.max(ea.width, eb.width);
        pairs.push({a: ea.id, b: eb.id, score: small * (small / large) * straight * straight / (1 + gap * 0.12)});
      }
    }
    pairs.sort(function (a, b) { return b.score - a.score; });
    for (var pi = 0; pi < pairs.length; pi++) {
      var pr = pairs[pi];
      if (!mates.has(pr.a) && !mates.has(pr.b)) { mates.set(pr.a, pr.b); mates.set(pr.b, pr.a); }
    }
    var seen = new Set(), chains = [];
    function follow(start) {
      var path = [], junctions = [], e = start;
      while (e !== undefined && !seen.has(e >> 1)) {
        var id = e >> 1;
        seen.add(id);
        var part = e % 2 ? paths[id].slice().reverse() : paths[id];
        if (path.length) junctions.push(path.length);
        for (var k = 0; k < part.length; k++) path.push(part[k]);
        e = mates.get(e ^ 1);
      }
      if (!path.length) return;
      var arcLen = 0;
      for (var al = 1; al < path.length; al++) {
        arcLen += lengthOf(path[al - 1], path[al]);
      }
      var widths = path.map(function (p) { return p[2]; }).sort(function (a, b) { return a - b; });
      var baseWidth = widths[Math.floor((widths.length - 1) * 0.65)] || 0;
      var lenWeight = Math.min(1, arcLen / Math.max(1, pitch * 2.2));
      chains.push(Object.assign({}, spines[start >> 1], {
        path: path,
        junctions: junctions,
        arcLen: arcLen,
        priority: baseWidth * (0.35 + 0.65 * lenWeight)
      }));
    }
    for (var e0 = 0; e0 < 2 * paths.length; e0++) if (!mates.has(e0)) follow(e0);
    for (var p0 = 0; p0 < paths.length; p0++) follow(p0 * 2);
    return chains.sort(function (a, b) { return b.priority - a.priority || b.arcLen - a.arcLen; });
  }

  function routeHit(a, b, c, d) {
    var ux = b[0] - a[0], uy = b[1] - a[1], vx = d[0] - c[0], vy = d[1] - c[1];
    var dx = c[0] - a[0], dy = c[1] - a[1], det = ux * vy - uy * vx;
    var uu = ux * ux + uy * uy, vv = vx * vx + vy * vy;
    if (uu < 1e-9 || vv < 1e-9) return null;
    if (Math.abs(det) < 1e-7) {
      if (Math.abs(dx * uy - dy * ux) > 1e-5) return null;
      var start = (dx * ux + dy * uy) / uu, end = start + (vx * ux + vy * uy) / uu;
      var lo = Math.max(0, Math.min(start, end)), hi = Math.min(1, Math.max(start, end));
      if (lo > hi + 1e-8) return null;
      var t0 = (lo + hi) / 2;
      return [t0, ((t0 * ux - dx) * vx + (t0 * uy - dy) * vy) / vv];
    }
    var t = (dx * vy - dy * vx) / det, u = (dx * uy - dy * ux) / det;
    return t >= -1e-8 && t <= 1 + 1e-8 && u >= -1e-8 && u <= 1 + 1e-8
      ? [Math.min(1, Math.max(0, t)), Math.min(1, Math.max(0, u))]
      : null;
  }

  function extendAndClip(routes, pitch, loops, contains, radius) {
    function mix(a, b, t) { return a.map(function (v, i) { return v + (b[i] - v) * t; }); }
    function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
    function pathArcLen(pts) {
      var s = 0;
      for (var k = 1; k < pts.length; k++) s += dist(pts[k - 1], pts[k]);
      return s;
    }
    var work = routes.map(function (r) { return {path: r.path, priority: r.priority, ends: []}; });
    var tips = [], hits = [];
    var tanLookback = Math.min(pitch * 0.9, 6);
    work.forEach(function (r, id) {
      if (r.path.length < 2 || dist(r.path[0], r.path[r.path.length - 1]) < 0.01) return;
      for (var side = 0; side <= 1; side++) {
        var seq = side ? r.path.slice().reverse() : r.path, a = seq[0];
        var b = seq.find(function (p) { return dist(a, p) >= tanLookback; }) || seq[seq.length - 1];
        var len = dist(a, b);
        if (!len) continue;
        var end = [a[0] + 2 * pitch * (a[0] - b[0]) / len, a[1] + 2 * pitch * (a[1] - b[1]) / len, a[2]];
        var tip = {a: a, end: end, id: id, side: side, limit: 1};
        tips.push(tip);
        r.ends[side] = tip;
      }
    });
    for (var i = 0; i < tips.length; i++) {
      var t = tips[i];
      for (var id = 0; id < work.length; id++) {
        if (id === t.id) continue;
        var rw = work[id];
        for (var j = 1; j < rw.path.length; j++) {
          var hit = routeHit(t.a, t.end, rw.path[j - 1], rw.path[j]);
          if (hit) hits.push({t: t, k: hit[0], r: rw, j: j, u: hit[1], cost: hit[0]});
        }
      }
      for (var oi = i + 1; oi < tips.length; oi++) {
        var other = tips[oi];
        if (other.id === t.id) continue;
        var hit2 = routeHit(t.a, t.end, other.a, other.end);
        if (hit2) hits.push({t: t, k: hit2[0], other: other, u: hit2[1], cost: Math.max(hit2[0], hit2[1])});
      }
    }
    hits.sort(function (a, b) { return a.cost - b.cost; });
    for (var hi = 0; hi < hits.length; hi++) {
      var h = hits[hi];
      if (h.k > h.t.limit + 1e-8 || (h.other && h.u > h.other.limit + 1e-8)) continue;
      // Stop the extending tip at the hit route without splitting the hit main spine
      h.t.limit = h.k;
      if (h.other) h.other.limit = h.u;
    }
    var parts = [];
    for (var wi = 0; wi < work.length; wi++) {
      var wr = work[wi], part = [];
      function addP(p) { if (!part.length || dist(part[part.length - 1], p) > 1e-6) part.push(p); }
      if (wr.ends[0]) addP(mix(wr.ends[0].a, wr.ends[0].end, wr.ends[0].limit));
      for (var wj = 0; wj < wr.path.length; wj++) addP(wr.path[wj]);
      if (wr.ends[1]) addP(mix(wr.ends[1].a, wr.ends[1].end, wr.ends[1].limit));
      if (part.length) parts.push({path: part, left: 0, baseline: 0});
    }
    var merged = orderedSpines(parts, pitch, 0.025);
    var borders = [];
    for (var li = 0; li < loops.length; li++) {
      var lpts = loops[li].pts;
      for (var lj = 1; lj < lpts.length; lj++) borders.push([lpts[lj - 1], lpts[lj]]);
    }
    var minSpurLen = radius ? Math.min(radius * 0.95, pitch * 0.4) : 0;
    var result = [];
    for (var mi = 0; mi < merged.length; mi++) {
      var mr = merged[mi], path = [];
      function flushR() {
        if (!path.length) return;
        var slen = pathArcLen(path);
        if (path.length >= 2 && slen >= minSpurLen) {
          var widths = path.map(function (p) { return p[2] || 0; }).sort(function (a, b) { return a - b; });
          var bw = widths[Math.floor((widths.length - 1) * 0.65)] || 0;
          var lw = Math.min(1, slen / Math.max(1, pitch * 2.2));
          result.push(Object.assign({}, mr, {
            path: path,
            junctions: [],
            arcLen: slen,
            priority: bw * (0.35 + 0.65 * lw)
          }));
        }
        path = [];
      }
      if (mr.path.length === 1 && contains(mr.path[0][0], mr.path[0][1])) path.push(mr.path[0]);
      for (var si = 1; si < mr.path.length; si++) {
        var a0 = mr.path[si - 1], b0 = mr.path[si];
        if (dist(a0, b0) < 1e-7) continue;
        var cuts = [0, 1];
        for (var bi = 0; bi < borders.length; bi++) {
          var c0 = borders[bi][0], d0 = borders[bi][1];
          if (Math.max(a0[0], b0[0]) < Math.min(c0[0], d0[0]) || Math.min(a0[0], b0[0]) > Math.max(c0[0], d0[0]) ||
              Math.max(a0[1], b0[1]) < Math.min(c0[1], d0[1]) || Math.min(a0[1], b0[1]) > Math.max(c0[1], d0[1])) continue;
          var bh = routeHit(a0, b0, c0, d0);
          if (bh) cuts.push(bh[0]);
        }
        cuts.sort(function (x, y) { return x - y; });
        for (var cj = 1; cj < cuts.length; cj++) {
          if (cuts[cj] - cuts[cj - 1] < 1e-8) continue;
          var midPt = mix(a0, b0, (cuts[cj] + cuts[cj - 1]) / 2);
          if (!contains(midPt[0], midPt[1])) { flushR(); continue; }
          if (!path.length) path.push(mix(a0, b0, cuts[cj - 1]));
          path.push(mix(a0, b0, cuts[cj]));
        }
      }
      flushR();
    }
    return result.sort(function (a, b) { return b.priority - a.priority || b.arcLen - a.arcLen; });
  }

  function outerOffset(width, inset, diameter) {
    return width - 2 * inset < diameter * 2 / 3 ? width / 2 : inset;
  }

  function preservedOutlines(alpha, w, h, inset, diameter) {
    var opacity = new Float32Array(w * h);
    for (var i = 0; i < opacity.length; i++) opacity[i] = alpha[i * 4 + 3] / 255;
    var loops = levelLoops(opacity, w, h, 0.5);
    var reach = 2 * inset + diameter * 2 / 3;
    var cell = Math.ceil(reach) + 2;
    var bins = new Map();
    function bKey(x, y) { return Math.floor(y / cell) * w + Math.floor(x / cell); }
    for (var li = 0; li < loops.length; li++) {
      var lpts = loops[li].pts;
      for (var pi = 1; pi < lpts.length; pi++) {
        var a = lpts[pi - 1], b = lpts[pi], edge = [a, b];
        for (var y = Math.floor(Math.min(a[1], b[1]) / cell); y <= Math.floor(Math.max(a[1], b[1]) / cell); y++) {
          for (var x = Math.floor(Math.min(a[0], b[0]) / cell); x <= Math.floor(Math.max(a[0], b[0]) / cell); x++) {
            var k = y * w + x;
            if (!bins.has(k)) bins.set(k, []);
            bins.get(k).push(edge);
          }
        }
      }
    }
    function sample(x, y) {
      x -= 0.5; y -= 0.5;
      var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      var idx = iy * w + ix;
      return (opacity[idx] * (1 - fx) + opacity[idx + 1] * fx) * (1 - fy) +
             (opacity[idx + w] * (1 - fx) + opacity[idx + w + 1] * fx) * fy;
    }
    return loops.map(function (loop) {
      var pts = loop.pts, n = pts.length - 1;
      var span = Math.min(Math.max(1, Math.round(diameter * 0.32)), Math.max(1, Math.floor(n / 4)));
      var centres = [];
      for (var idx = 0; idx < n; idx++) {
        var x = pts[idx][0], y = pts[idx][1];
        var pa = pts[(idx + n - span) % n], pb = pts[(idx + span) % n];
        var dx = pb[0] - pa[0], dy = pb[1] - pa[1], len = Math.hypot(dx, dy) || 1;
        var nx = -dy / len, ny = dx / len;
        if (sample(x + nx * 0.45, y + ny * 0.45) < sample(x - nx * 0.45, y - ny * 0.45)) { nx = -nx; ny = -ny; }
        var width = Infinity, base = bKey(x, y);
        for (var j = -1; j <= 1; j++) {
          for (var k = -1; k <= 1; k++) {
            var bucket = bins.get(base + j * w + k);
            if (!bucket) continue;
            for (var bi = 0; bi < bucket.length; bi++) {
              var p = bucket[bi][0], q = bucket[bi][1];
              var ex = q[0] - p[0], ey = q[1] - p[1], det = nx * ey - ny * ex;
              if (Math.abs(det) < 1e-8) continue;
              var px = p[0] - x, py = p[1] - y;
              var t = (px * ey - py * ex) / det, u = (px * ny - py * nx) / det;
              if (t > 0.01 && t <= reach && u >= -1e-7 && u <= 1 + 1e-7) width = Math.min(width, t);
            }
          }
        }
        var offset = outerOffset(width, inset, diameter);
        centres.push([x + nx * offset, y + ny * offset]);
      }
      centres.push(centres[0]);
      var arc = [0];
      for (var ai = 1; ai < centres.length; ai++) {
        arc.push(arc[ai - 1] + Math.hypot(centres[ai][0] - centres[ai - 1][0], centres[ai][1] - centres[ai - 1][1]));
      }
      return {pts: centres, arc: arc, length: arc[arc.length - 1]};
    });
  }

  function settleOuterSeats(loops, pitch, diameter) {
    var kept = [], pending = [];
    function locate(seat, delta) {
      var arc = seat.loop.arc, pts = seat.loop.pts, length = seat.loop.length;
      var s = ((seat.home + delta) % length + length) % length;
      var lo = 1, hi = arc.length - 1;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (arc[mid] < s) lo = mid + 1; else hi = mid; }
      var a = pts[lo - 1], b = pts[lo], t = (s - arc[lo - 1]) / (arc[lo] - arc[lo - 1] || 1);
      return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
    }
    function distance(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
    function options(seat) {
      var list = [{delta: seat.delta, p: seat.p}];
      for (var i = 0; i <= 12; i++) {
        var signs = i ? [-1, 1] : [1];
        for (var si = 0; si < signs.length; si++) {
          var delta = signs[si] * i * seat.interval * 0.48 / 12;
          list.push({delta: delta, p: locate(seat, delta)});
        }
      }
      return list;
    }
    function single(seat, others) {
      var opts = options(seat);
      return opts.find(function (o) {
        return others.every(function (n) { return distance(o.p, n.p) >= diameter; });
      });
    }
    for (var li = 0; li < loops.length; li++) {
      var loop = loops[li];
      if (loop.length < 1e-6) continue;
      var count = Math.max(1, Math.round(loop.length / pitch)), interval = loop.length / count;
      for (var i = 0; i < count; i++) {
        var seat = {loop: loop, home: (i + 0.5) * interval, interval: interval, delta: 0};
        seat.p = locate(seat, 0);
        var neighbors = kept.filter(function (n) { return distance(n.p, seat.p) < diameter + 0.5 * interval; });
        var best = single(seat, neighbors);
        if (best) { Object.assign(seat, best); kept.push(seat); } else pending.push(seat);
      }
    }
    for (var pi = 0; pi < pending.length; pi++) {
      var original = pending[pi];
      var local = kept.filter(function (n) { return distance(n.p, original.p) <= 2 * diameter; });
      var movable = new Set(local);
      var reach = original.interval;
      for (var ri = 0; ri < local.length; ri++) if (local[ri].interval > reach) reach = local[ri].interval;
      var fixed = kept.filter(function (n) { return !movable.has(n) && distance(n.p, original.p) <= 3 * diameter + reach; });
      var alone = single(original, local.concat(fixed));
      if (alone) { Object.assign(original, alone); kept.push(original); continue; }
      var group = [original].concat(local).map(function (n) { return Object.assign({}, n); });
      var choices = group.map(options);
      var solved = false;
      for (var iter = 0; iter < 12; iter++) {
        var changed = false;
        for (var j = 0; j < group.length; j++) {
          var s = group[j];
          var others = group.filter(function (n) { return n !== s; }).concat(fixed);
          var score = Infinity, bestOpt = null;
          for (var ci = 0; ci < choices[j].length; ci++) {
            var opt = choices[j][ci];
            var loss = 0.000001 * opt.delta * opt.delta;
            for (var oi = 0; oi < others.length; oi++) {
              var overlap = Math.max(0, diameter - distance(others[oi].p, opt.p));
              loss += overlap * overlap;
            }
            if (loss < score) { score = loss; bestOpt = opt; }
          }
          if (s.delta !== bestOpt.delta) changed = true;
          Object.assign(s, bestOpt);
        }
        solved = group.every(function (sg, gi) {
          return group.slice(gi + 1).concat(fixed).every(function (n) { return distance(sg.p, n.p) >= diameter; });
        });
        if (solved || !changed) break;
      }
      if (solved) {
        for (var gi = 1; gi < group.length; gi++) {
          Object.assign(local[gi - 1], {delta: group[gi].delta, p: group[gi].p});
        }
        kept.push(group[0]);
      }
    }
    return kept;
  }

  function extractSpines(alpha, field, w, h) {
    var grid = new Uint8Array(w * h);
    for (var y = 1; y < h - 1; y++) {
      for (var x = 1; x < w - 1; x++) {
        var idx = y * w + x;
        if (alpha[idx * 4 + 3] >= 128) grid[idx] = 1;
      }
    }
    var drop = [];
    for (var pass = 0; pass < 40; pass++) {
      var changed = false;
      for (var step = 0; step < 2; step++) {
        drop.length = 0;
        for (var yy = 1; yy < h - 1; yy++) {
          for (var xx = 1; xx < w - 1; xx++) {
            var i = yy * w + xx;
            if (!grid[i]) continue;
            var p2 = grid[i - w], p3 = grid[i - w + 1], p4 = grid[i + 1], p5 = grid[i + w + 1],
                p6 = grid[i + w], p7 = grid[i + w - 1], p8 = grid[i - 1], p9 = grid[i - w - 1];
            var b = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
            if (b < 2 || b > 6) continue;
            var a = (!p2 && p3) + (!p3 && p4) + (!p4 && p5) + (!p5 && p6) + (!p6 && p7) + (!p7 && p8) + (!p8 && p9) + (!p9 && p2);
            if (a !== 1) continue;
            if (step === 0 ? (p2 * p4 * p6 || p4 * p6 * p8) : (p2 * p4 * p8 || p2 * p6 * p8)) continue;
            drop.push(i);
          }
        }
        if (drop.length) {
          changed = true;
          for (var di = 0; di < drop.length; di++) grid[drop[di]] = 0;
        }
      }
      if (!changed) break;
    }
    var offs = [-w, -w + 1, 1, w + 1, w, w - 1, -1, -w - 1];
    var adj = new Map();
    for (var ay = 1; ay < h - 1; ay++) {
      for (var ax = 1; ax < w - 1; ax++) {
        var ai = ay * w + ax;
        if (!grid[ai]) continue;
        var ns = [];
        for (var oi = 0; oi < offs.length; oi++) if (grid[ai + offs[oi]]) ns.push(ai + offs[oi]);
        adj.set(ai, ns);
      }
    }
    var usedEdge = new Set(), spines = [];
    function edgeKey(a, b) { return a < b ? a * w * h + b : b * w * h + a; }
    function sampleChain(nodes) {
      if (nodes.length < 4) return;
      var path = [];
      for (var k = 0; k < nodes.length; k++) {
        if (k === 0 || k === nodes.length - 1 || k % 3 === 0) {
          var id = nodes[k];
          path.push([id % w + 0.5, Math.floor(id / w) + 0.5, field[id] * 2]);
        }
      }
      if (path.length >= 2) spines.push({path: path, left: 0, baseline: 0});
    }
    function walk(start, first) {
      var nodes = [start, first];
      usedEdge.add(edgeKey(start, first));
      var prev = start, cur = first;
      while (adj.get(cur).length === 2) {
        var next = adj.get(cur).find(function (n) { return n !== prev; });
        if (next === undefined || usedEdge.has(edgeKey(cur, next))) break;
        usedEdge.add(edgeKey(cur, next));
        nodes.push(next);
        prev = cur; cur = next;
        if (cur === start) break;
      }
      sampleChain(nodes);
    }
    adj.forEach(function (ns, node) {
      if (ns.length !== 2) {
        for (var k = 0; k < ns.length; k++) if (!usedEdge.has(edgeKey(node, ns[k]))) walk(node, ns[k]);
      }
    });
    adj.forEach(function (ns, node) {
      for (var k = 0; k < ns.length; k++) if (!usedEdge.has(edgeKey(node, ns[k]))) walk(node, ns[k]);
    });
    return spines;
  }

  function fontContours(alpha, w, h, spacing, spines, scale, paths) {
    if (scale === undefined) scale = 0.95;
    if (!paths) paths = [];
    var field = new Float32Array(w * h);
    for (var i = 0; i < field.length; i++) field[i] = alpha[i * 4 + 3] >= 128 ? 1e5 : 0;
    var diag = Math.SQRT2;
    for (var i1 = w + 1; i1 < field.length - w - 1; i1++) {
      if (field[i1]) field[i1] = Math.min(field[i1], field[i1 - 1] + 1, field[i1 - w] + 1, field[i1 - w - 1] + diag, field[i1 - w + 1] + diag);
    }
    for (var i2 = field.length - w - 2; i2 > w; i2--) {
      if (field[i2]) field[i2] = Math.min(field[i2], field[i2 + 1] + 1, field[i2 + w] + 1, field[i2 + w - 1] + diag, field[i2 + w + 1] + diag);
    }
    var max = 0;
    for (var i3 = 0; i3 < field.length; i3++) {
      field[i3] = Math.max(0, field[i3] - 0.5);
      if (field[i3] > max) max = field[i3];
    }
    if (!max) return [];
    var radius = max / 3.8 * scale, diameter = 2 * radius, pitch = diameter * 1.20 * spacing;
    var seatMin = Math.max(diameter * 0.72, Math.min(diameter, pitch));
    var ridgeOuterMin = seatMin * 0.905;
    var points = [], bins = new Map();
    function checkClear(x, y, outerMin, ridgeMin) {
      var maxRange = Math.max(outerMin, ridgeMin);
      var bx = Math.floor(x / pitch), by = Math.floor(y / pitch);
      var span = Math.max(1, Math.ceil(maxRange / pitch));
      var best = Infinity;
      for (var j = -span; j <= span; j++) {
        for (var ii = -span; ii <= span; ii++) {
          var b = bins.get((by + j) * w + bx + ii);
          if (!b) continue;
          for (var bi = 0; bi < b.length; bi++) {
            var d = Math.hypot(x - b[bi][0], y - b[bi][1]);
            var req = b[bi][3] ? outerMin : ridgeMin;
            if (d < req) return -1;
            if (d < best) best = d;
          }
        }
      }
      return best;
    }
    function place(x, y, r, minimum, clearance, isOuter, outerMin) {
      if (clearance === undefined) clearance = 0.12;
      var oMin = outerMin !== undefined ? outerMin : minimum;
      var bx = Math.floor(x / pitch), by = Math.floor(y / pitch);
      var span = Math.max(1, Math.ceil(Math.max(minimum, oMin, clearance > 0 ? 2 * r + clearance : minimum) / pitch));
      for (var j = -span; j <= span; j++) {
        for (var ii = -span; ii <= span; ii++) {
          var b = bins.get((by + j) * w + bx + ii);
          if (!b) continue;
          for (var bi = 0; bi < b.length; bi++) {
            var req = b[bi][3] ? oMin : (clearance > 0 ? Math.max(minimum, r + b[bi][2] + clearance) : minimum);
            if (Math.hypot(x - b[bi][0], y - b[bi][1]) < req) return false;
          }
        }
      }
      var key = by * w + bx, pt = [x, y, r, isOuter ? 1 : 0];
      if (!bins.has(key)) bins.set(key, []);
      bins.get(key).push(pt);
      points.push(pt);
      return true;
    }
    function inInk(x, y, minField) {
      var ix = Math.floor(x), iy = Math.floor(y);
      if (ix < 0 || ix >= w || iy < 0 || iy >= h) return false;
      var idx = iy * w + ix;
      if (alpha[idx * 4 + 3] < 64) return false;
      return minField ? field[idx] >= minField : true;
    }
    var outerLoops = preservedOutlines(alpha, w, h, radius + 0.25, diameter);
    for (var ol = 0; ol < outerLoops.length; ol++) paths.push({kind: 'edge', pts: outerLoops[ol].pts});
    var outerSeats = settleOuterSeats(outerLoops, pitch, seatMin);
    for (var os = 0; os < outerSeats.length; os++) place(outerSeats[os].p[0], outerSeats[os].p[1], radius, seatMin, 0, true, seatMin);

    var sourceSpines = spines.length ? spines : extractSpines(alpha, field, w, h);
    var routes = orderedSpines(sourceSpines, pitch);
    var aligned = routes.map(function (r) {
      var source = r.path, left = r.left, baseline = r.baseline, junctions = r.junctions;
      var path = source.map(function (pt, idx) {
        var x = pt[0], y = pt[1], width = pt[2];
        if (!idx || idx === source.length - 1 || junctions.indexOf(idx) >= 0) return [x, y, width];
        var a = source[idx - 1], b = source[idx + 1], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
        var best = 0, score = -Infinity;
        for (var t = -2; t <= 2; t += 0.5) {
          var ix = Math.floor(left + x - dy * t / len), iy = Math.floor(baseline + y + dx * t / len);
          var q = (field[iy * w + ix] || 0) - 0.18 * Math.abs(t);
          if (q > score) { score = q; best = t; }
        }
        return [x - dy * best / len, y + dx * best / len, width];
      });
      return {
        path: path.map(function (pt) { return [left + pt[0], baseline + pt[1], pt[2]]; }),
        priority: r.priority
      };
    });
    var silhouette = outerLoops;
    function contains(x, y) {
      var inside = false;
      for (var si = 0; si < silhouette.length; si++) {
        var pts = silhouette[si].pts;
        for (var pi = 1; pi < pts.length; pi++) {
          var a = pts[pi - 1], b = pts[pi];
          if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
        }
      }
      return inside;
    }
    var clipped = extendAndClip(aligned, pitch, silhouette, contains, radius);

    // Direction A: extract feasible arc intervals along each ridge (with subtle normal nudge)
    // and place stones evenly centered inside each feasible interval.
    var nudgeMags = [0.10, 0.20, 0.30, 0.42];
    var ds = Math.max(0.5, Math.min(1.0, radius * 0.25));
    function samplePolyline(pts, arc, s) {
      var lo = 1, hi = arc.length - 1;
      while (lo < hi) {
        var mid = (lo + hi) >> 1;
        if (arc[mid] < s) lo = mid + 1; else hi = mid;
      }
      var a = pts[lo - 1], b = pts[lo];
      var seg = arc[lo] - arc[lo - 1] || 1;
      var t = Math.max(0, Math.min(1, (s - arc[lo - 1]) / seg));
      var dx = b[0] - a[0], dy = b[1] - a[1], dl = Math.hypot(dx, dy) || 1;
      return {
        x: a[0] + t * dx,
        y: a[1] + t * dy,
        nx: -dy / dl,
        ny: dx / dl
      };
    }
    function evalRidgeSample(x, y, nx, ny) {
      if (inInk(x, y, 0)) {
        var d0 = checkClear(x, y, ridgeOuterMin, seatMin);
        if (d0 >= 0) return {x: x, y: y, d: d0, ok: true};
      }
      for (var mi = 0; mi < nudgeMags.length; mi++) {
        var off = nudgeMags[mi] * radius;
        var best = null;
        for (var sgn = -1; sgn <= 1; sgn += 2) {
          var cx = x + nx * off * sgn, cy = y + ny * off * sgn;
          if (!inInk(cx, cy, radius * 0.80) || !contains(cx, cy)) continue;
          var dc = checkClear(cx, cy, ridgeOuterMin, seatMin);
          if (dc >= 0 && (!best || dc > best.d)) best = {x: cx, y: cy, d: dc, ok: true};
        }
        if (best) return best;
      }
      return {x: x, y: y, d: -1, ok: false};
    }
    for (var ci = 0; ci < clipped.length; ci++) {
      var cp = clipped[ci];
      var rPts = cp.path.map(function (pt) { return [cp.left + pt[0], cp.baseline + pt[1]]; });
      paths.push({kind: 'ridge', pts: rPts});
      if (!rPts.length) continue;
      if (rPts.length === 1) {
        if (inInk(rPts[0][0], rPts[0][1], 0)) place(rPts[0][0], rPts[0][1], radius, seatMin, 0, false, ridgeOuterMin);
        continue;
      }
      var rArc = [0];
      for (var ai = 1; ai < rPts.length; ai++) {
        rArc.push(rArc[ai - 1] + Math.hypot(rPts[ai][0] - rPts[ai - 1][0], rPts[ai][1] - rPts[ai - 1][1]));
      }
      var totalArc = rArc[rArc.length - 1];
      if (totalArc < 1e-4) continue;

      var sampleCount = Math.max(2, Math.ceil(totalArc / ds) + 1);
      var samples = [];
      for (var si2 = 0; si2 < sampleCount; si2++) {
        var sVal = si2 === sampleCount - 1 ? totalArc : si2 * totalArc / (sampleCount - 1);
        var gp = samplePolyline(rPts, rArc, sVal);
        var ev = evalRidgeSample(gp.x, gp.y, gp.nx, gp.ny);
        samples.push({s: sVal, x: ev.x, y: ev.y, d: ev.d, ok: ev.ok});
      }

      var idx2 = 0;
      while (idx2 < samples.length) {
        while (idx2 < samples.length && !samples[idx2].ok) idx2++;
        if (idx2 >= samples.length) break;
        var i0 = idx2;
        while (idx2 + 1 < samples.length && samples[idx2 + 1].ok) idx2++;
        var i1 = idx2;
        idx2++;

        // Re-check both ends against stones just placed on earlier islands of this same ridge
        while (i0 <= i1 && checkClear(samples[i0].x, samples[i0].y, ridgeOuterMin, seatMin) < 0) i0++;
        while (i1 >= i0 && checkClear(samples[i1].x, samples[i1].y, ridgeOuterMin, seatMin) < 0) i1--;
        if (i0 > i1) continue;

        var sStart = samples[i0].s, sEnd = samples[i1].s, span = sEnd - sStart;
        var maxK = Math.floor(span / seatMin) + 1;
        var k = span < seatMin ? 1 : Math.max(1, Math.round(span / pitch) + 1);
        if (k > maxK) k = maxK;

        var targets = [];
        if (k === 1) {
          targets.push((sStart + sEnd) * 0.5);
        } else {
          var stepS = span / (k - 1);
          for (var ki = 0; ki < k; ki++) targets.push(sStart + ki * stepS);
        }

        var maxOff = Math.max(4, Math.ceil(seatMin * 0.45 / ds));
        for (var ti = 0; ti < targets.length; ti++) {
          var ts = targets[ti];
          var loS = i0, hiS = i1;
          while (loS < hiS) {
            var midS = (loS + hiS) >> 1;
            if (samples[midS].s < ts) loS = midS + 1; else hiS = midS;
          }
          if (loS > i0 && Math.abs(samples[loS - 1].s - ts) < Math.abs(samples[loS].s - ts)) loS--;
          var placed = place(samples[loS].x, samples[loS].y, radius, seatMin, 0, false, ridgeOuterMin);
          if (!placed) {
            for (var offS = 1; offS <= maxOff && !placed; offS++) {
              if (loS + offS <= i1 && place(samples[loS + offS].x, samples[loS + offS].y, radius, seatMin, 0, false, ridgeOuterMin)) placed = true;
              else if (loS - offS >= i0 && place(samples[loS - offS].x, samples[loS - offS].y, radius, seatMin, 0, false, ridgeOuterMin)) placed = true;
            }
          }
        }
      }
    }
    return points;
  }

  var originalGlyph = null, inspectedLayer = null, pathOverlay = null;
  function newGuide(width, height, fontCss) {
    originalGlyph = document.createElement('canvas');
    originalGlyph.width = width;
    originalGlyph.height = height;
    var guide = originalGlyph.getContext('2d', {willReadFrequently: true});
    guide.font = fontCss || '220px OldLondon';
    guide.fillStyle = '#48cdd5';
    return guide;
  }

  function selectedGlyphMode() {
    var btn = $('glyphMode');
    return btn && btn.getAttribute('data-mode') === 'original' ? 'original' : 'stones';
  }

  function activeViewMode() {
    var chk = $('inspectEnable');
    if (chk && chk.checked) return $('inspect').value;
    return selectedGlyphMode();
  }

  function updateStatusText() {
    var count = stoneLayout ? stoneLayout.stones.length : 0;
    if (!count) return;
    var mode = activeViewMode();
    var box = geometry();
    var sz = Math.round(box ? box.scale * 22000 / Math.min(canvas.width, canvas.height) : fontSize) + '%';
    if (mode === 'original') {
      status.textContent = '原字 · 字号 ' + sz + ' · 拖动/缩放';
    } else if (mode === 'paths') {
      status.textContent = count.toLocaleString('zh-CN') + ' 颗 · 调试：排列路径';
    } else if (mode === 'gaps') {
      status.textContent = count.toLocaleString('zh-CN') + ' 颗 · 调试：漏钻与越界';
    } else {
      status.textContent = count.toLocaleString('zh-CN') + ' 颗 · 字号 ' + sz + ' · 拖动/缩放';
    }
  }

  function setGlyphFill(targetCtx, layout, colorMode) {
    if (colorMode === 'blue') {
      targetCtx.fillStyle = '#8ad2f6';
    } else if (colorMode === 'pink') {
      targetCtx.fillStyle = '#ec98bb';
    } else if (colorMode === 'amber') {
      targetCtx.fillStyle = '#f4b556';
    } else if (colorMode === 'rainbow') {
      var rg = targetCtx.createLinearGradient(layout.pad, layout.h - layout.pad, layout.w - layout.pad, layout.pad);
      rg.addColorStop(0, '#5a28b0');
      rg.addColorStop(0.28, '#c51e84');
      rg.addColorStop(0.56, '#ea4c54');
      rg.addColorStop(0.80, '#f57e32');
      rg.addColorStop(1, '#fde158');
      targetCtx.fillStyle = rg;
    } else {
      targetCtx.fillStyle = '#fbf7eb';
    }
  }

  function coloredRollArt(letter, layout, colorMode) {
    if (letter.coloredArt && letter.artColor === colorMode) return letter.coloredArt;
    var stamp = document.createElement('canvas');
    var image = letter.art.image;
    stamp.width = image.naturalWidth;
    stamp.height = image.naturalHeight;
    var g = stamp.getContext('2d');
    g.drawImage(image,0,0,stamp.width,stamp.height);
    g.globalCompositeOperation = 'source-in';
    var w = letter.width, h = w*letter.art.ratio;
    var x = letter.cx-w/2, y = letter.cy-h/2;
    g.scale(stamp.width/w,stamp.height/h);
    g.translate(-x,-y);
    setGlyphFill(g,layout,colorMode);
    g.fillRect(x,y,w,h);
    letter.coloredArt = stamp;
    letter.artColor = colorMode;
    return stamp;
  }

  function renderSolidGlyph(targetCtx, layout, scale, ox, oy, colorMode, roll) {
    targetCtx.save();
    targetCtx.translate(ox, oy);
    targetCtx.scale(scale, scale);
    setGlyphFill(targetCtx,layout,colorMode);
    targetCtx.font = layout.fontCss;
    targetCtx.textAlign = 'left';
    for (var i = 0; i < layout.items.length; i++) {
      var it = layout.items[i];
      var letter = roll && roll.letters[i];
      var showing = false;
      if (roll && roll.introDuration) {
        if (!roll.finished && (!letter || roll.introProgress < letter.introAt)) continue;
        if (letter && !roll.finished) {
          showing = roll.drumBeat ? roll.activeBeat < letter.restoreBeat ||
            roll.beatAge >= letter.flashDuration : roll.elapsed < letter.restoreAt;
        }
      } else if (letter) {
        var age = roll.progress-letter.start;
        showing = age >= 0 && age < .32;
      }
      if (showing) {
        var artHeight = letter.width*letter.art.ratio;
        targetCtx.drawImage(coloredRollArt(letter,layout,colorMode),letter.cx-letter.width/2,letter.cy-artHeight/2,letter.width,artHeight);
        continue;
      }
      var cg = customGlyphs[it.c];
      if (cg) cg.draw(targetCtx, it.x, it.y);
      else targetCtx.fillText(it.c, it.x, it.y);
    }
    targetCtx.restore();
  }

  function inspectGlyph(pitch) {
    var mode = activeViewMode();
    inspectedLayer = layer;
    if (!layer || mode === 'stones' || mode === 'original') return;
    var w = originalGlyph.width, h = originalGlyph.height;
    var display = document.createElement('canvas');
    display.width = w; display.height = h;
    var g = display.getContext('2d');
    g.globalAlpha = 0.54; g.drawImage(originalGlyph, 0, 0);
    g.globalAlpha = 1; g.drawImage(layer, 0, 0, w, h);
    if (mode === 'paths' && pathOverlay) {
      g.clearRect(0, 0, w, h);
      g.globalAlpha = 0.22; g.drawImage(originalGlyph, 0, 0);
      g.globalAlpha = 1; g.drawImage(pathOverlay, 0, 0);
    }
    if (mode === 'gaps') {
      var glyph = originalGlyph.getContext('2d').getImageData(0, 0, w, h).data;
      var g1 = document.createElement('canvas'); g1.width = w; g1.height = h;
      var g1c = g1.getContext('2d'); g1c.drawImage(layer, 0, 0, w, h);
      var gems = g1c.getImageData(0, 0, w, h).data;
      var ink = g.getImageData(0, 0, w, h);
      var distance = new Uint16Array(w * h);
      for (var i = 0; i < distance.length; i++) distance[i] = gems[4 * i + 3] >= 120 ? 0 : 60000;
      for (var y = 1; y < h - 1; y++) {
        for (var x = 1; x < w - 1; x++) {
          var idx = y * w + x;
          distance[idx] = Math.min(distance[idx], distance[idx - 1] + 10, distance[idx - w] + 10, distance[idx - w - 1] + 14, distance[idx - w + 1] + 14);
        }
      }
      for (var y2 = h - 2; y2 > 0; y2--) {
        for (var x2 = w - 2; x2 > 0; x2--) {
          var idx2 = y2 * w + x2;
          distance[idx2] = Math.min(distance[idx2], distance[idx2 + 1] + 10, distance[idx2 + w] + 10, distance[idx2 + w - 1] + 14, distance[idx2 + w + 1] + 14);
        }
      }
      for (var i2 = 0; i2 < distance.length; i2++) {
        var j = i2 * 4, inside = glyph[j + 3] >= 128;
        if (inside && distance[i2] > pitch * 5.5) ink.data.set([255, 54, 94, 255], j);
        else if (!inside && gems[j + 3] >= 145) ink.data.set([255, 173, 49, 255], j);
      }
      g.putImageData(ink, 0, 0);
    }
    inspectedLayer = display;
  }

  // Chrome 61 safe glyph bounding box measurement (falls back cleanly if actualBoundingBox* is missing)
  function measureGlyphBox(g, c, fontPx) {
    var met = g.measureText(c);
    var hasBox = typeof met.actualBoundingBoxLeft === 'number' && isFinite(met.actualBoundingBoxLeft) &&
                 typeof met.actualBoundingBoxRight === 'number' && isFinite(met.actualBoundingBoxRight) &&
                 typeof met.actualBoundingBoxAscent === 'number' && isFinite(met.actualBoundingBoxAscent) &&
                 typeof met.actualBoundingBoxDescent === 'number' && isFinite(met.actualBoundingBoxDescent);
    if (hasBox) {
      return {
        width: met.width,
        left: met.actualBoundingBoxLeft,
        right: met.actualBoundingBoxRight,
        ascent: met.actualBoundingBoxAscent,
        descent: met.actualBoundingBoxDescent
      };
    }
    var pad = Math.ceil(fontPx * 0.14);
    return {
      width: met.width,
      left: pad,
      right: Math.ceil(met.width + pad),
      ascent: Math.ceil(fontPx * 0.85),
      descent: Math.ceil(fontPx * 0.28)
    };
  }

  // Explicit per-character tracking for consistent Chrome 61+ width measurement
  function measureLineChars(g, line, fontCfg) {
    var TRACK = fontCfg.track;
    g.font = fontCfg.css;
    var chars = Array.from(line);
    var xs = [], bounds = [];
    var minX = Infinity, maxX = -Infinity, maxAsc = 0, maxDesc = 0, curX = 0;
    for (var i = 0; i < chars.length; i++) {
      var c = chars[i];
      var cg = customGlyphs[c];
      if (cg) {
        xs.push(curX);
        bounds.push([cg.left, cg.right]);
        minX = Math.min(minX, curX - cg.left);
        maxX = Math.max(maxX, curX + cg.right);
        maxAsc = Math.max(maxAsc, cg.ascent || 0);
        maxDesc = Math.max(maxDesc, cg.descent || 0);
        curX += cg.advance + TRACK;
        continue;
      }
      xs.push(curX);
      var met = measureGlyphBox(g, c, 220);
      if (/\s/.test(c)) {
        bounds.push(null);
      } else {
        bounds.push([met.left, met.right]);
        minX = Math.min(minX, curX - met.left);
        maxX = Math.max(maxX, curX + met.right);
        maxAsc = Math.max(maxAsc, met.ascent || 0);
        maxDesc = Math.max(maxDesc, met.descent || 0);
      }
      curX += met.width + TRACK;
    }
    var advance = Math.max(0, curX - (chars.length ? TRACK : 0));
    if (!isFinite(minX)) return {chars: chars, xs: xs, bounds: bounds, left: 0, right: 0, width: 0, ascent: 0, descent: 0, advance: advance};
    return {chars: chars, xs: xs, bounds: bounds, left: minX, right: maxX, width: maxX - minX, ascent: maxAsc, descent: maxDesc, advance: advance};
  }

  function formatSignedPct(v) {
    var n = Number(v);
    return (n > 0 ? '+' : '') + n + '%';
  }
  function currentDiamScale() {
    return 0.70 * (1 + Number($('diam').value) / 100);
  }
  function currentPitchSpacing() {
    return Number($('pitch').value) / 1.20;
  }

  function makeLayer() {
    layer = null;
    stoneLayout = null;
    solidLayout = null;
    $('diamValue').value = formatSignedPct($('diam').value);
    $('pitchValue').value = Number($('pitch').value).toFixed(2) + 'd';
    pathOverlay = null;
    var fontCfg = fontConfigs[selectedFont()];
    var upper = $('uppercase').checked;
    var fitWidth = $('fitWidth').checked;
    $('words').setAttribute('autocapitalize', upper ? 'characters' : 'off');
    var raw = $('words').value.trim();
    var input = upper ? raw.toUpperCase() : raw;
    if (!ready || !input) {
      status.textContent = ready ? '输入文字即可生成效果。' : '正在载入字体…';
      return;
    }
    var charsAll = Array.from(input);
    for (var ci = 0; ci < charsAll.length; ci++) {
      if (!/\s/.test(charsAll[ci]) && !supportsRollCharacter(charsAll[ci]) && !fontCfg.supported.has(charsAll[ci].codePointAt(0))) {
        status.textContent = '有字符超出 ' + fontCfg.label + ' 字库，请换成支持的字母、数字或符号。';
        return;
      }
    }
    var lines = input.split(/\r?\n/);
    if (lines.length > maxTextLines) {
      status.textContent = '最多支持 ' + maxTextLines + ' 行文字。';
      return;
    }
    var font = 220, leading = fontCfg.leading, pad = 40;
    var mask = document.createElement('canvas');
    var m = mask.getContext('2d', {willReadFrequently: true});
    var workLines = fitWidth ? lines.map(function (line) { return line.trim(); }) : lines;
    var infos = workLines.map(function (line) { return measureLineChars(m, line, fontCfg); });
    if (fitWidth && infos.filter(function (b) { return b.width > 0; }).length > 1) {
      var targetInkW = 0;
      for (var ti = 0; ti < infos.length; ti++) if (infos[ti].width > targetInkW) targetInkW = infos[ti].width;
      for (var fi = 0; fi < infos.length; fi++) {
        var info = infos[fi];
        if (info.chars.length <= 1 || !info.width || info.width >= targetInkW) continue;
        var delta = (targetInkW - info.width) / (info.chars.length - 1);
        info.xs = info.xs.map(function (x, idx) { return x + idx * delta; });
        var minX = Infinity, maxX = -Infinity;
        info.bounds.forEach(function (b, idx) {
          if (!b) return;
          minX = Math.min(minX, info.xs[idx] - b[0]);
          maxX = Math.max(maxX, info.xs[idx] + b[1]);
        });
        info.left = minX;
        info.right = maxX;
        info.width = maxX - minX;
      }
    }
    var maxWidth = 10;
    for (var mi = 0; mi < infos.length; mi++) {
      var bw = fitWidth ? infos[mi].width : Math.max(infos[mi].width, infos[mi].advance);
      if (bw > maxWidth) maxWidth = bw;
    }
    var logicalW = Math.ceil(maxWidth + pad * 2);
    var logicalH = leading * (lines.length - 1) + font + pad * 2;
    mask.width = logicalW;
    mask.height = logicalH;
    mask.logicalWidth = logicalW;
    mask.logicalHeight = logicalH;
    var guide = newGuide(logicalW, logicalH, fontCfg.css);
    guide.textAlign = 'left';
    pathOverlay = document.createElement('canvas');
    pathOverlay.width = logicalW;
    pathOverlay.height = logicalH;
    var pg = pathOverlay.getContext('2d');
    var colorMode = selectedColor();
    var cache = new Map();
    var spacing = currentPitchSpacing();
    var diamScale = currentDiamScale();
    var spanX = Math.max(1, logicalW - pad * 2), spanY = Math.max(1, logicalH - pad * 2);
    var allStones = [];
    var solidItems = [];

    var inkMinY = Infinity, inkMaxY = -Infinity, sumCharW = 0, sumCharH = 0, nCharW = 0, nCharH = 0;
    for (var ri = 0; ri < infos.length; ri++) {
      if (!infos[ri].width) continue;
      var b0 = pad + font * 0.8 + ri * leading;
      inkMinY = Math.min(inkMinY, b0 - infos[ri].ascent);
      inkMaxY = Math.max(inkMaxY, b0 + infos[ri].descent);
      sumCharH += (infos[ri].ascent + infos[ri].descent);
      nCharH++;
      for (var bi = 0; bi < infos[ri].bounds.length; bi++) {
        var bb = infos[ri].bounds[bi];
        if (bb) { sumCharW += (bb[0] + bb[1]); nCharW++; }
      }
    }
    mask.inkW = Math.max(1, maxWidth);
    mask.inkH = isFinite(inkMinY) ? Math.max(1, inkMaxY - inkMinY) : Math.max(1, logicalH - pad * 2);
    mask.charW = nCharW ? (sumCharW / nCharW) : 120;
    mask.charH = nCharH ? (sumCharH / nCharH) : 176;
    var vShift = isFinite(inkMinY) ? (logicalH / 2 - (inkMinY + inkMaxY) / 2) : 0;

    for (var row = 0; row < infos.length; row++) {
      var rowInfo = infos[row];
      var baseline = pad + font * 0.8 + row * leading + vShift;
      var startX = fitWidth
        ? (logicalW - rowInfo.width) / 2 - rowInfo.left
        : (logicalW - rowInfo.advance) / 2;
      for (var i = 0; i < rowInfo.chars.length; i++) {
        var c = rowInfo.chars[i];
        var left = startX + rowInfo.xs[i];
        var cgGlyph = customGlyphs[c];
        if (cgGlyph) cgGlyph.draw(guide, left, baseline);
        else guide.fillText(c, left, baseline);
        if (/\s/.test(c)) continue;
        solidItems.push({c: c, x: left, y: baseline, column: i});
        if (!cache.has(c)) {
          var glyph = document.createElement('canvas'), gctx = glyph.getContext('2d');
          gctx.font = fontCfg.css;
          var metrics = cgGlyph
            ? {left: cgGlyph.left, right: cgGlyph.right, ascent: cgGlyph.ascent, descent: cgGlyph.descent}
            : measureGlyphBox(gctx, c, font);
          var gx0 = Math.ceil(metrics.left) + 5, gy0 = Math.ceil(metrics.ascent) + 5;
          glyph.width = Math.max(10, gx0 + Math.ceil(metrics.right) + 5);
          glyph.height = Math.max(10, gy0 + Math.ceil(metrics.descent) + 5);
          gctx.font = fontCfg.css;
          if (cgGlyph) cgGlyph.draw(gctx, gx0, gy0);
          else gctx.fillText(c, gx0, gy0);
          var alpha = gctx.getImageData(0, 0, glyph.width, glyph.height).data;
          var sgEntry = fontCfg.useStrokeTable ? strokeGlyphs[c] : null;
          var spineList = cgGlyph ? cgGlyph.spines : (sgEntry && sgEntry[1] ? sgEntry[1] : []);
          var spines = spineList.map(function (path) { return {path: path, left: gx0, baseline: gy0}; });
          var paths = [];
          var stones = fontContours(alpha, glyph.width, glyph.height, spacing, spines, diamScale, paths);
          var overlay = document.createElement('canvas');
          overlay.width = glyph.width; overlay.height = glyph.height;
          var cg = overlay.getContext('2d'); cg.lineWidth = 1.3;
          for (var pIdx = 0; pIdx < paths.length; pIdx++) {
            var pItem = paths[pIdx];
            cg.strokeStyle = pItem.kind === 'edge' ? '#45d6df' : '#ffb947';
            cg.beginPath();
            for (var pk = 0; pk < pItem.pts.length; pk++) {
              if (pk) cg.lineTo(pItem.pts[pk][0], pItem.pts[pk][1]);
              else cg.moveTo(pItem.pts[pk][0], pItem.pts[pk][1]);
            }
            cg.stroke();
          }
          cg.fillStyle = '#fff';
          for (var s0 = 0; s0 < stones.length; s0++) {
            cg.beginPath(); cg.arc(stones[s0][0], stones[s0][1], 1.25, 0, TAU); cg.fill();
          }
          cache.set(c, {overlay: overlay, stones: stones, metrics:metrics, x: gx0, y: gy0, count: stones.length});
        }
        var item = cache.get(c);
        solidItems[solidItems.length-1].metrics = item.metrics;
        var ox = left - item.x, oy = baseline - item.y;
        for (var sIdx = 0; sIdx < item.stones.length; sIdx++) {
          var st = item.stones[sIdx];
          var gx = ox + st[0], gy = oy + st[1], r = st[2];
          var hash = stoneHash(gx, gy, sIdx);
          var jx = ((hash & 31) / 31 - 0.5) * 0.26, jy = (((hash >>> 5) & 31) / 31 - 0.5) * 0.26;
          var tx = Math.max(0, Math.min(1, (gx - pad) / spanX));
          var ty = Math.max(0, Math.min(1, (gy - pad) / spanY));
          var t = Math.max(0, Math.min(1, tx * 0.62 + (1 - ty) * 0.38));
          var hue = ((264 + t * 146) % 360 + 360) % 360;
          var appearAt = (st[3] ? 0 : .12) + .12*(hash/4294967296);
          var front = .90*tx + .10*(1+Math.sin(ty*8))/2;
          var sparkleStart = (st[3] ? .26 : .60) + front*.21;
          allStones.push({gx: gx, gy: gy, r: r, jx: jx, jy: jy, hue: hue, hash: hash, appearAt:appearAt, sparkleStart:sparkleStart});
        }
        pg.drawImage(item.overlay, ox, oy);
      }
    }
    var count = allStones.length;
    if (solidItems.length) {
      solidLayout = {w: logicalW, h: logicalH, fontCss: fontCfg.css, pad: pad, items: solidItems};
    }
    if (count) {
      stoneLayout = {w: logicalW, h: logicalH, stones: allStones, colorMode: colorMode};
      renderStones(m, stoneLayout, 1, 0, 0, false);
      layer = mask;
      updateStatusText();
    } else {
      status.textContent = '当前字符没有可用的笔画。';
    }
  }

  function geometry(w, h) {
    if (!layer) return null;
    if (w === undefined) w = canvas.width;
    if (h === undefined) h = canvas.height;
    var lw = layer.logicalWidth || layer.width, lh = layer.logicalHeight || layer.height;
    var swap = turns % 2 === 1;
    var bw = swap ? lh : lw;
    var bh = swap ? lw : lh;
    var scale = Math.min(w, h) * fontSize / 22000;
    return {x: center[0] * w, y: center[1] * h, w: lw * scale, h: lh * scale,
      bw: bw * scale, bh: bh * scale, scale: scale,
      inkW: (swap ? layer.inkH : layer.inkW) * scale,
      inkH: (swap ? layer.inkW : layer.inkH) * scale};
  }

  function clampCenterPx(cx, cy, w, h) {
    if (w === undefined) w = canvas.width;
    if (h === undefined) h = canvas.height;
    var box = geometry(w, h);
    if (!box || !w || !h) return [Math.max(0, Math.min(1, cx / (w || 1))), Math.max(0, Math.min(1, cy / (h || 1)))];
    var swap = turns % 2 === 1;
    var inkW = (swap ? (layer.inkH || box.h / box.scale) : (layer.inkW || box.w / box.scale)) * box.scale;
    var inkH = (swap ? (layer.inkW || box.w / box.scale) : (layer.inkH || box.h / box.scale)) * box.scale;
    var cw = (swap ? (layer.charH || 176) : (layer.charW || 120)) * box.scale;
    var ch = (swap ? (layer.charW || 120) : (layer.charH || 176)) * box.scale;
    var keepX = Math.min(inkW * 0.5, cw * 0.5);
    var keepY = Math.min(inkH * 0.5, ch * 0.5);
    var minCx = keepX - inkW * 0.5, maxCx = w - keepX + inkW * 0.5;
    var minCy = keepY - inkH * 0.5, maxCy = h - keepY + inkH * 0.5;
    return [
      Math.max(minCx, Math.min(maxCx, cx)) / w,
      Math.max(minCy, Math.min(maxCy, cy)) / h
    ];
  }

  var filmPresets = {
    none:     {grain:0,  bloom:0,  contrast:1.00, lift:0,     whitePt:1.000, rolloff:0,    sat:1.00, wb:[0,0],   sh:[0,0,0],    hi:[0,0,0],     greenDesat:0,    greenShift:[0,0],  chrome:0,    soft:0,    halation:0,    vig:0,    gScale:1.10, tint:[1.00,0.88,0.72]},
    instax:   {grain:68, bloom:22, contrast:1.12, lift:0.032, whitePt:0.985, rolloff:0.14, sat:0.91, wb:[2,-4],  sh:[-4,8,-3],  hi:[10,5,-6],   greenDesat:0.28, greenShift:[4,-4],  chrome:0.25, soft:0.08, halation:0.18, vig:0.30, gScale:1.22, tint:[1.00,0.88,0.68]},
    polaroid: {grain:96, bloom:38, contrast:0.92, lift:0.098, whitePt:0.935, rolloff:0.22, sat:0.78, wb:[5,-9],  sh:[-11,9,7],  hi:[16,10,-15], greenDesat:0.65, greenShift:[8,-6],  chrome:0.20, soft:0.22, halation:0.10, vig:0.36, gScale:1.52, tint:[1.00,0.84,0.58]},
    cinestill:{grain:56, bloom:72, contrast:0.98, lift:0.068, whitePt:0.955, rolloff:0.24, sat:0.86, wb:[8,-12], sh:[6,1,-6],   hi:[20,7,-16],  greenDesat:0.42, greenShift:[10,-8], chrome:0.30, soft:0.16, halation:0.65, vig:0.36, gScale:1.18, tint:[1.00,0.68,0.36]}
  };
  var processedPhoto = null, previewSource = null, exportSource = null, photoFrame = 0;

  function safePhotoDims(w, h, maxEdge, maxPixels) {
    var s = 1;
    var longest = Math.max(w, h);
    if (longest > maxEdge) s = Math.min(s, maxEdge / longest);
    if (w * h * s * s > maxPixels) s = Math.min(s, Math.sqrt(maxPixels / (w * h)));
    return {
      w: Math.max(1, Math.round(w * s)),
      h: Math.max(1, Math.round(h * s))
    };
  }

  function photoBase(exporting) {
    var maxEdge = exporting ? 3072 : 1400;
    var maxPixels = exporting ? 11000000 : 2000000;
    var dims = safePhotoDims(photoWidth(photo), photoHeight(photo), maxEdge, maxPixels);
    if (dims.w === photoWidth(photo) && dims.h === photoHeight(photo)) return photo;
    var slot = exporting ? exportSource : previewSource;
    if (slot && slot.image === photo && slot.w === dims.w && slot.h === dims.h) return slot.canvas;
    var c = document.createElement('canvas');
    c.width = dims.w;
    c.height = dims.h;
    var cg = c.getContext('2d');
    cg.imageSmoothingEnabled = true;
    cg.imageSmoothingQuality = 'high';
    cg.drawImage(photo, 0, 0, dims.w, dims.h);
    var entry = {image: photo, w: dims.w, h: dims.h, canvas: c};
    if (exporting) exportSource = entry;
    else previewSource = entry;
    return c;
  }

  function blurPyramid(input, div) {
    var t1 = document.createElement('canvas');
    t1.width = Math.max(12, Math.round(input.width / div));
    t1.height = Math.max(12, Math.round(input.height / div));
    var g1 = t1.getContext('2d');
    g1.imageSmoothingEnabled = true; g1.imageSmoothingQuality = 'high';
    g1.drawImage(input, 0, 0, t1.width, t1.height);
    var t2 = document.createElement('canvas');
    t2.width = input.width; t2.height = input.height;
    var g2 = t2.getContext('2d');
    g2.imageSmoothingEnabled = true; g2.imageSmoothingQuality = 'high';
    g2.drawImage(t1, 0, 0, t2.width, t2.height);
    return t2;
  }

  function applySoftness(g, src, w, h, amount) {
    if (amount <= 0) return;
    var sw = Math.max(48, Math.round(w / 5)), sh = Math.max(48, Math.round(h / 5));
    var tmp = document.createElement('canvas');
    tmp.width = sw; tmp.height = sh;
    var tg = tmp.getContext('2d');
    tg.imageSmoothingEnabled = true; tg.imageSmoothingQuality = 'high';
    tg.drawImage(src, 0, 0, sw, sh);
    g.save();
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.globalAlpha = amount;
    g.drawImage(tmp, 0, 0, w, h);
    g.restore();
  }

  function applyHalationAndBloom(g, src, w, h, bloomStrength, p) {
    if (bloomStrength <= 0) return;
    var bw = Math.max(48, Math.round(w / 6)), bh = Math.max(48, Math.round(h / 6));
    var hi = document.createElement('canvas');
    hi.width = bw; hi.height = bh;
    var hg = hi.getContext('2d', {willReadFrequently: true});
    hg.drawImage(src, 0, 0, bw, bh);
    var raw = hg.getImageData(0, 0, bw, bh);
    var bloomImg = hg.createImageData(bw, bh), bd = bloomImg.data;
    var halImg = p.halation > 0 ? hg.createImageData(bw, bh) : null;
    var hd = halImg ? halImg.data : null;
    var sd = raw.data, tint = p.tint;
    for (var i = 0; i < sd.length; i += 4) {
      var r = sd[i], gr = sd[i + 1], b = sd[i + 2];
      var luma = (0.299 * r + 0.587 * gr + 0.114 * b) / 255;
      if (luma > 0.50) {
        var k = Math.pow((luma - 0.50) / 0.50, 1.5);
        bd[i]     = Math.min(255, r  * k * tint[0]);
        bd[i + 1] = Math.min(255, gr * k * tint[1]);
        bd[i + 2] = Math.min(255, b  * k * tint[2]);
        bd[i + 3] = 255;
      }
      if (hd && luma > 0.66) {
        var kh = Math.pow((luma - 0.66) / 0.34, 2.0);
        hd[i]     = Math.min(255, r * kh * 1.15);
        hd[i + 1] = Math.min(255, gr * kh * 0.28);
        hd[i + 2] = Math.min(255, b * kh * 0.08);
        hd[i + 3] = 255;
      }
    }
    hg.putImageData(bloomImg, 0, 0);
    var tight = blurPyramid(hi, 2.2);
    var wide = blurPyramid(blurPyramid(hi, 3.2), 2.2);
    g.save();
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = Math.min(0.85, bloomStrength * 0.52);
    g.drawImage(tight, 0, 0, w, h);
    g.globalAlpha = Math.min(0.75, bloomStrength * 0.46);
    g.drawImage(wide, 0, 0, w, h);
    if (halImg) {
      var hc = document.createElement('canvas');
      hc.width = bw; hc.height = bh;
      hc.getContext('2d').putImageData(halImg, 0, 0);
      var halGlow = blurPyramid(hc, 1.8);
      g.globalAlpha = Math.min(0.75, bloomStrength * p.halation * 0.95);
      g.drawImage(halGlow, 0, 0, w, h);
    }
    g.restore();
  }

  function applyFilmGrain(g, src, w, h, strength, gScale) {
    if (strength <= 0) return;
    var step = Math.max(1, Math.min(w, h) / 620) * (gScale || 1.1);
    var gw = Math.max(64, Math.round(w / step)), gh = Math.max(64, Math.round(h / step));
    var gc = document.createElement('canvas');
    gc.width = gw; gc.height = gh;
    var gg = gc.getContext('2d', {willReadFrequently: true});
    gg.drawImage(src, 0, 0, gw, gh);
    var lumData = gg.getImageData(0, 0, gw, gh).data;
    var img = gg.createImageData(gw, gh), d = img.data;
    var amp = 58 * Math.min(1.5, strength);
    var s = (0x9e3779b9 ^ (gw * 73856093) ^ (gh * 19349663)) >>> 0 || 1;
    function next() { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }
    for (var i = 0; i < d.length; i += 4) {
      var l = (0.299 * lumData[i] + 0.587 * lumData[i + 1] + 0.114 * lumData[i + 2]) / 255;
      var wLuma = 0.34 + 0.66 * Math.sin(Math.pow(Math.max(0.02, Math.min(0.98, l)), 0.85) * Math.PI);
      var localAmp = amp * wLuma;
      var n = ((next() + next() + next()) / 3 - 0.5) * 2;
      var cr = (next() - 0.5) * 0.40;
      var cg = (next() - 0.5) * 0.26;
      var cb = (next() - 0.5) * 0.44;
      d[i]     = Math.max(0, Math.min(255, 128 + (n + cr) * localAmp));
      d[i + 1] = Math.max(0, Math.min(255, 128 + (n + cg) * localAmp));
      d[i + 2] = Math.max(0, Math.min(255, 128 + (n + cb) * localAmp));
      d[i + 3] = 255;
    }
    gg.putImageData(img, 0, 0);
    g.save();
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.globalCompositeOperation = 'overlay';
    g.globalAlpha = Math.min(0.84, 0.56 * strength);
    g.drawImage(gc, 0, 0, w, h);
    if (strength > 0.35) {
      g.globalCompositeOperation = 'soft-light';
      g.globalAlpha = Math.min(0.48, 0.26 * strength);
      g.drawImage(gc, 0, 0, w, h);
    }
    g.restore();
  }

  function adjustedPhoto(exporting) {
    var ev = Number($('ev').value), hue = Number($('hue').value);
    var film = selectedFilm(), p = filmPresets[film] || filmPresets.none;
    var grain = p.grain / 100, bloom = p.bloom / 100;
    if (!ev && !hue && film === 'none') return photo;
    var key = [exporting ? 1 : 0, ev, hue, film].join('|');
    if (processedPhoto && processedPhoto.image === photo && processedPhoto.key === key) return processedPhoto.canvas;
    var src = photoBase(exporting);
    var output = (!exporting && processedPhoto && processedPhoto.canvas) ? processedPhoto.canvas : document.createElement('canvas');
    var w = src.naturalWidth || src.width, h = src.naturalHeight || src.height;
    output.width = w; output.height = h;
    var g = output.getContext('2d', {willReadFrequently: true});
    g.drawImage(src, 0, 0, w, h);
    if (p.soft > 0) applySoftness(g, output, w, h, p.soft);
    if (ev || hue || film !== 'none') {
      var frame = g.getImageData(0, 0, w, h), pixels = frame.data;
      var gain = Math.pow(2, ev);
      var lutR = new Uint8ClampedArray(256), lutG = new Uint8ClampedArray(256), lutB = new Uint8ClampedArray(256);
      var span = p.whitePt - p.lift;
      for (var n = 0; n < 256; n++) {
        var v = n / 255;
        var lin = (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)) * gain;
        var s = lin <= 0.0031308 ? 12.92 * lin : 1.055 * Math.pow(Math.max(0, lin), 1 / 2.4) - 0.055;
        s = Math.max(0, Math.min(1, s));
        if (p.contrast !== 1) s = Math.max(0, Math.min(1, (s - 0.5) * p.contrast + 0.5));
        if (p.rolloff > 0 && s > 0.62) {
          var rt = (s - 0.62) / 0.38;
          s = 0.62 + 0.38 * (rt - p.rolloff * rt * rt * (1 - 0.5 * rt));
        }
        var base = (p.lift + s * span) * 255;
        var shW = (1 - s) * (1 - s), midW = 4 * s * (1 - s), hiW = s * s;
        lutR[n] = Math.max(0, Math.min(255, base + p.sh[0] * shW + p.wb[0] * midW + p.hi[0] * hiW));
        lutG[n] = Math.max(0, Math.min(255, base + p.sh[1] * shW + p.hi[1] * hiW));
        lutB[n] = Math.max(0, Math.min(255, base + p.sh[2] * shW + p.wb[1] * midW + p.hi[2] * hiW));
      }
      var sat = p.sat, gDesat = p.greenDesat, gShR = p.greenShift[0], gShB = p.greenShift[1], chrome = p.chrome;
      for (var i = 0; i < pixels.length; i += 4) {
        var r = lutR[pixels[i]], gr = lutG[pixels[i + 1]], b = lutB[pixels[i + 2]];
        if (gDesat > 0 && gr > r && gr > b) {
          var gDom = (gr - Math.max(r, b)) / 255;
          gr -= gDom * gDesat * 95;
          r += gDom * gShR;
          b += gDom * gShB;
        }
        if (chrome > 0) {
          var hi = Math.max(r, gr, b), lo = Math.min(r, gr, b), ch = (hi - lo) / 255;
          if (ch > 0.34) {
            var k = 1 - (ch - 0.34) * chrome * 0.28;
            r *= k; gr *= k; b *= k;
          }
        }
        if (sat !== 1) {
          var luma = 0.299 * r + 0.587 * gr + 0.114 * b;
          r  = luma + (r  - luma) * sat;
          gr = luma + (gr - luma) * sat;
          b  = luma + (b  - luma) * sat;
        }
        if (hue) {
          var high = Math.max(r, gr, b), low = Math.min(r, gr, b), d = high - low;
          if (d > 0.001) {
            var initial = high === r ? (gr - b) / d : high === gr ? 2 + (b - r) / d : 4 + (r - gr) / d;
            var hv = (initial + hue / 60 + 12) % 6, x = d * (1 - Math.abs(hv % 2 - 1)) + low;
            r  = hv < 1 || hv >= 5 ? high : hv < 2 || hv >= 4 ? x : low;
            gr = hv < 1 ? x : hv < 3 ? high : hv < 4 ? x : low;
            b  = hv < 2 ? low : hv < 3 ? x : hv < 5 ? high : x;
          }
        }
        pixels[i] = r; pixels[i + 1] = gr; pixels[i + 2] = b;
      }
      g.putImageData(frame, 0, 0);
    }
    if (p.vig > 0) {
      var cx = w / 2, cy = h / 2, rad = Math.hypot(cx, cy);
      var vg = g.createRadialGradient(cx, cy, rad * 0.38, cx, cy, rad);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(12,8,6,' + p.vig + ')');
      g.fillStyle = vg;
      g.fillRect(0, 0, w, h);
    }
    applyHalationAndBloom(g, output, w, h, bloom, p);
    applyFilmGrain(g, output, w, h, grain, p.gScale);
    if (!exporting) processedPhoto = {image: photo, key: key, canvas: output};
    return output;
  }

  function updatePhotoControls() {
    $('evValue').value = Number($('ev').value).toFixed(1) + ' EV';
    $('hueValue').value = $('hue').value + '°';
    cancelAnimationFrame(photoFrame);
    photoFrame = requestAnimationFrame(function () { draw(false); });
  }

  ['ev', 'hue'].forEach(function (id) { $(id).addEventListener('input', updatePhotoControls); });
  var filmRadios = document.querySelectorAll('input[name="film"]');
  for (var fr = 0; fr < filmRadios.length; fr++) {
    filmRadios[fr].addEventListener('change', updatePhotoControls);
  }

  function draw(exporting) {
    stopAnimation();
    var envSrc = null;
    if (photo) {
      var pDims = exporting
        ? safePhotoDims(photoWidth(photo), photoHeight(photo), 3072, 11000000)
        : safePhotoDims(photoWidth(photo), photoHeight(photo), 1600, 2600000);
      if (canvas.width !== pDims.w || canvas.height !== pDims.h) {
        canvas.width = pDims.w; canvas.height = pDims.h;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      envSrc = adjustedPhoto(exporting);
      ctx.drawImage(envSrc, 0, 0, canvas.width, canvas.height);
    } else {
      canvas.width = 900; canvas.height = 700;
      var bg = ctx.createLinearGradient(0, 0, 900, 700);
      bg.addColorStop(0, '#221d26'); bg.addColorStop(0.6, '#131219'); bg.addColorStop(1, '#09090c');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, 900, 700);
    }
    stickers.paint(ctx, canvas.width, canvas.height, !exporting);
    var box = geometry();
    if (box) {
      ctx.save(); ctx.translate(box.x, box.y);
      if (turns) ctx.rotate(-turns * Math.PI / 2);
      var viewMode = exporting ? selectedGlyphMode() : activeViewMode();
      if (viewMode === 'stones' && stoneLayout) {
        var sceneEnv = envSrc ? {env: getPhotoEnv(envSrc), cx: box.x, cy: box.y, turns: turns, cw: canvas.width, ch: canvas.height} : null;
        renderStones(ctx, stoneLayout, box.scale, -box.w / 2, -box.h / 2, exporting, Math.min(canvas.width, canvas.height), sceneEnv);
      } else if (viewMode === 'original' && solidLayout) {
        renderSolidGlyph(ctx, solidLayout, box.scale, -box.w / 2, -box.h / 2, selectedColor());
      } else {
        ctx.drawImage(exporting ? layer : (inspectedLayer || layer), -box.w / 2, -box.h / 2, box.w, box.h);
      }
      ctx.restore();
    }
    saveBtn.disabled = (!box && !stickers.canDrawWithoutText()) || !stickers.ready();
    updateAnimationControls();
  }

  function schedule() {
    cancelAnimationFrame(queued);
    queued = requestAnimationFrame(function () {
      makeLayer();
      var pitch = 5 * 1.5 * currentPitchSpacing();
      inspectGlyph(pitch);
      draw(false);
      if (pendingAutoPreview && ready && document.readyState === 'complete') {
        var withMusic = pendingAutoPreview === 'upload';
        pendingAutoPreview = null;
        if (document.body.getAttribute('data-tool') === 'animation') previewAnimation(withMusic);
      }
    });
  }

  // Chrome 61 compatible image loader (works with or without image.decode)
  var uploadEdge = 3072;
  var pendingDecode = Promise.resolve();
  function photoWidth(source) { return source.naturalWidth || source.width; }
  function photoHeight(source) { return source.naturalHeight || source.height; }

  function releasePhoto(source) {
    if (!source) return;
    if (typeof source.close === 'function') source.close();
    else if (source.tagName === 'CANVAS') source.width = source.height = 0;
    else if (source.removeAttribute) source.removeAttribute('src');
  }

  // Only inspect a bounded header. Unknown formats still use the browser image loader.
  function readPhotoSize(bytes) {
    var v = new DataView(bytes), n = v.byteLength;
    if (n < 24) return null;
    if (v.getUint32(0) === 0x89504e47 && v.getUint32(12) === 0x49484452) {
      return [v.getUint32(16),v.getUint32(20)];
    }
    if (v.getUint32(0) === 0x52494646 && v.getUint32(8) === 0x57454250 && n >= 30) {
      var type = v.getUint32(12);
      if (type === 0x56503858) return [1+(v.getUint32(24,true)&0xffffff),1+(v.getUint32(26,true)>>>8)];
      if (type === 0x56503820) return [v.getUint16(26,true)&16383,v.getUint16(28,true)&16383];
      if (type === 0x5650384c) {
        var packed = v.getUint32(21,true);
        return [1+(packed&16383),1+((packed>>>14)&16383)];
      }
    }
    if (v.getUint16(0) !== 0xffd8) return null;
    var pos = 2;
    while (pos+9 <= n && v.getUint8(pos) === 255) {
      var marker = v.getUint8(pos+1);
      if (marker === 255) { pos++; continue; }
      if (marker === 0xda || marker === 0xd9) break;
      var len = v.getUint16(pos+2);
      if (len < 2) break;
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return [v.getUint16(pos+7),v.getUint16(pos+5)];
      }
      pos += 2+len;
    }
    return null;
  }

  async function decodePhoto(file,version) {
    if (version !== uploadVersion) return null;
    if (typeof window.createImageBitmap === 'function') {
      var bitmap;
      try {
        var header = await new Promise(function (resolve,reject) {
          var reader = new FileReader();
          reader.onload = function () { resolve(reader.result); };
          reader.onerror = reject;
          reader.readAsArrayBuffer(file.slice(0,256*1024));
        });
        if (version !== uploadVersion) return null;
        var size = readPhotoSize(header);
        if (size && Math.max(size[0],size[1]) > uploadEdge) {
          // Request one axis so EXIF rotation cannot distort the aspect ratio.
          var options = {resizeQuality:'high'};
          options[size[0] >= size[1] ? 'resizeWidth' : 'resizeHeight'] = uploadEdge;
          bitmap = await window.createImageBitmap(file,options);
          if (Math.max(bitmap.width,bitmap.height) === uploadEdge) return bitmap;
        }
      } catch (err) {
        // Older WebViews may reject resize options or the file format.
      }
    }
    // If resize was ignored, reuse the decoded bitmap instead of decoding a second time.
    var original = bitmap, url;
    try {
      if (version !== uploadVersion) return null;
      if (!original) {
        url = URL.createObjectURL(file);
        original = await loadImageFromUrl(url);
      }
      if (version !== uploadVersion) return null;
      var w = photoWidth(original), h = photoHeight(original);
      if (Math.max(w,h) <= uploadEdge) {
        var small = original;
        original = null;
        return small;
      }
      var dims = safePhotoDims(w,h,uploadEdge,uploadEdge*uploadEdge);
      var reduced = document.createElement('canvas');
      reduced.width = dims.w;
      reduced.height = dims.h;
      var context = reduced.getContext('2d');
      if (!context) throw new Error('Canvas 内存不足');
      context.imageSmoothingQuality = 'high';
      context.drawImage(original,0,0,dims.w,dims.h);
      return reduced;
    } finally {
      if (url) URL.revokeObjectURL(url);
      releasePhoto(original);
    }
  }

  function loadImageFromUrl(url) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('Image load failed')); };
      img.src = url;
    });
  }

  $('photo').addEventListener('change', async function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var previewAfterUpload = document.body.getAttribute('data-tool') === 'animation';
    fileStatus.textContent = '';
    var version = ++uploadVersion;
    try {
      // Serialize rapid selections so two full-size decodes cannot overlap.
      var task = pendingDecode.then(function () { return decodePhoto(file,version); });
      pendingDecode = task.then(function () {},function () {});
      var image = await task;
      if (version !== uploadVersion) { releasePhoto(image); return; }
      var oldPhoto = photo;
      photo = image;
      releasePhoto(oldPhoto);
      updateStageAspect();
      processedPhoto = null;
      previewSource = null;
      exportSource = null;
      cachedPhotoEnv = null;
      $('uploadBtn').classList.remove('primary');
      publishVideo.classList.add('primary');
      $('ev').disabled = false;
      $('hue').disabled = false;
      $('ev').value = '0';
      $('hue').value = '0';
      updatePhotoControls();
      if (previewAfterUpload) pendingAutoPreview = 'upload';
      schedule();
    } catch (err) {
      if (version === uploadVersion) fileStatus.textContent = '无法读取此图片，请尝试 JPG、PNG 或 WebP。';
    } finally {
      if (version === uploadVersion) e.target.value = '';
    }
  });

  var wordsEl = $('words');
  var maxTextLines = 8, lastValidWords = wordsEl.value;
  var caret = null;
  function rememberCaret() { caret = [wordsEl.selectionStart, wordsEl.selectionEnd]; }
  ['input', 'click', 'keyup', 'select', 'blur'].forEach(function (ev) { wordsEl.addEventListener(ev, rememberCaret); });

  function bindSymbolInsert(id, sym) {
    var btn = $(id);
    if (!btn) return;
    btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
    btn.addEventListener('click', function () {
      var active = document.activeElement === wordsEl;
      var sel = active ? [wordsEl.selectionStart, wordsEl.selectionEnd] : (caret || [wordsEl.value.length, wordsEl.value.length]);
      var start = sel[0], end = sel[1];
      var maxLen = wordsEl.maxLength > 0 ? wordsEl.maxLength : 100;
      if (wordsEl.value.length - (end - start) + sym.length > maxLen) return;
      wordsEl.value = wordsEl.value.slice(0, start) + sym + wordsEl.value.slice(end);
      lastValidWords = wordsEl.value;
      var pos = start + sym.length;
      caret = [pos, pos];
      if (active) wordsEl.setSelectionRange(pos, pos);
      schedule();
    });
  }
  bindSymbolInsert('insertCrossTall', BOTTONY_TALL);
  bindSymbolInsert('insertCrossDagger', DAGGER_CROSS);
  bindSymbolInsert('insertCrossLatin', LATIN_CROSS);
  bindSymbolInsert('insertCrossEqual', BOTTONY_EQUAL);
  bindSymbolInsert('insertCrossDotted', BOTTONY_DOTTED);
  bindSymbolInsert('insertCrossClub', CLUB_CROSS);

  var punctuation = {'。':'.', '、':',', '“':'"', '”':'"', '‘':"'", '’':"'", '【':'[', '】':']', '《':'<', '》':'>', '—':'-', '　':' '};
  function normalizeWords() {
    if (wordsEl.value.split('\n').length > maxTextLines) {
      wordsEl.value = lastValidWords;
      rememberCaret();
      status.textContent = '最多支持 ' + maxTextLines + ' 行文字。';
      return;
    }
    var value = wordsEl.value.replace(/[！-～]/g, function (c) {
      return String.fromCharCode(c.charCodeAt(0) - 0xFEE0);
    }).replace(/[。、“”‘’【】《》—　]/g, function (c) { return punctuation[c]; });
    if (value !== wordsEl.value) {
      var start = wordsEl.selectionStart, end = wordsEl.selectionEnd, direction = wordsEl.selectionDirection;
      wordsEl.value = value;
      wordsEl.setSelectionRange(start, end, direction);
      rememberCaret();
    }
    lastValidWords = wordsEl.value;
    schedule();
  }
  var composingWords = false;
  wordsEl.addEventListener('compositionstart', function () { composingWords = true; });
  wordsEl.addEventListener('compositionend', function () { composingWords = false; normalizeWords(); });
  wordsEl.addEventListener('input', function (event) {
    if (!composingWords && !event.isComposing) normalizeWords();
  });
  ['diam', 'pitch'].forEach(function (id) { $(id).addEventListener('input', schedule); });
  function refreshViewMode() {
    if (!layer) { draw(false); return; }
    var pitch = 5 * 1.5 * currentPitchSpacing();
    inspectGlyph(pitch);
    updateStatusText();
    draw(false);
  }
  $('glyphMode').addEventListener('click', function () {
    var btn = $('glyphMode');
    var next = btn.getAttribute('data-mode') === 'original' ? 'stones' : 'original';
    btn.setAttribute('data-mode', next);
    btn.setAttribute('aria-pressed', next === 'original' ? 'true' : 'false');
    var isOrig = next === 'original';
    btn.textContent = isOrig ? '原字' : '水钻\n文字';
    var gemCtrl = $('gemControls'), inspCtrl = $('inspectControls');
    if (gemCtrl) gemCtrl.hidden = isOrig;
    if (inspCtrl) inspCtrl.hidden = isOrig;
    if (isOrig && $('inspectEnable').checked) {
      $('inspectEnable').checked = false;
      $('inspect').disabled = true;
    }
    refreshViewMode();
  });
  $('inspectEnable').addEventListener('change', function () {
    $('inspect').disabled = !$('inspectEnable').checked;
    refreshViewMode();
  });
  $('inspect').addEventListener('change', function () {
    if ($('inspectEnable').checked) refreshViewMode();
  });
  function setFontSize(next) {
    var clamped = Math.max(SIZE_MIN, Math.min(SIZE_MAX, next));
    if (Math.abs(clamped - fontSize) < 0.01) return;
    fontSize = clamped;
    updateStatusText();
    draw(false);
  }
  ['uppercase', 'fitWidth'].forEach(function (id) { $(id).addEventListener('change', schedule); });
  var colorRadios = document.querySelectorAll('input[name="color"]');
  for (var cr = 0; cr < colorRadios.length; cr++) colorRadios[cr].addEventListener('change', schedule);
  var fontRadios = document.querySelectorAll('input[name="font"]');
  function changeFont() {
    var useOldLondonDefaults = selectedFont() === 'OldLondon';
    $('uppercase').checked = useOldLondonDefaults;
    $('fitWidth').checked = useOldLondonDefaults;
    schedule();
  }
  for (var fnr = 0; fnr < fontRadios.length; fnr++) fontRadios[fnr].addEventListener('change', changeFont);

  $('center').addEventListener('click', function () { center = [0.5, 0.5]; draw(false); });
  $('rotate').addEventListener('click', function () { turns = (turns + 1) % 4; draw(false); });

  function pointerCoords(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    return [(clientX - rect.left) * canvas.width / rect.width, (clientY - rect.top) * canvas.height / rect.height];
  }
  function startDrag(id, clientX, clientY) {
    var pt = pointerCoords(clientX, clientY);
    if (!drag && !pinch && stickers.editing()) {
      if (!stickers.custom()) return false;
      drag = stickers.grab(pt,canvas.width,canvas.height);
      drag.startX = clientX;
      drag.startY = clientY;
      drag.id = id;
      drag.sticker = true;
      return true;
    }
    if (document.body.getAttribute('data-tool') !== 'text') return false;
    var box = geometry();
    if (!box || drag || pinch) return false;
    var dx = pt[0] - box.x, dy = pt[1] - box.y;
    if (Math.abs(dx) > box.bw / 2 || Math.abs(dy) > box.bh / 2) return false;
    drag = {id: id, dx: dx, dy: dy};
    return true;
  }
  function moveDrag(id, clientX, clientY) {
    if (!drag || drag.id !== id) return;
    var pt = pointerCoords(clientX, clientY);
    if (drag.sticker) {
      if (drag.pending) {
        if (Math.hypot(clientX-drag.startX,clientY-drag.startY)>6) drag.moved = true;
        return;
      }
      stickers.move(pt[0]-drag.dx,pt[1]-drag.dy,canvas.width,canvas.height);
      return;
    }
    center = clampCenterPx(pt[0] - drag.dx, pt[1] - drag.dy);
    draw(false);
  }
  function endDrag(id,x,y,completed) {
    if (!drag || drag.id !== id) return;
    if (completed && drag.pending && !drag.moved && !pinch && Math.hypot(x-drag.startX,y-drag.startY)<=6)
      stickers.place(pointerCoords(x,y),canvas.width,canvas.height);
    drag = null;
  }

  function gestureSize() {
    if (stickers.editing()) return stickers.size();
    return document.body.getAttribute('data-tool') === 'text' && layer ? fontSize : 0;
  }
  function resizeGesture(size) {
    if (stickers.editing()) stickers.resize(size);
    else if (document.body.getAttribute('data-tool') === 'text' && layer) setFontSize(size);
  }
  canvas.addEventListener('wheel', function (e) {
    if (!gestureSize()) return;
    e.preventDefault();
    var dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 16;
    else if (e.deltaMode === 2) dy *= 120;
    dy = Math.max(-180, Math.min(180, dy));
    var rate = e.ctrlKey ? 0.0045 : 0.0012;
    resizeGesture(gestureSize() * Math.exp(-dy * rate));
  }, {passive: false});

  if (window.PointerEvent) {
    var activePointers = {};
    function pointerIds() { return Object.keys(activePointers); }
    function beginPointerPinch() {
      var ids = pointerIds();
      if (ids.length < 2) return;
      var p1 = activePointers[ids[0]], p2 = activePointers[ids[1]];
      var d0 = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      drag = null;
      if (d0 < 1) return;
      pinch = {id1: ids[0], id2: ids[1], d0: d0, size0: gestureSize()};
    }
    function releasePointer(e) {
      var pid = String(e.pointerId);
      delete activePointers[pid];
      endDrag(e.pointerId,e.clientX,e.clientY,e.type === 'pointerup');
      if (pinch && (pinch.id1 === pid || pinch.id2 === pid)) pinch = null;
    }
    canvas.addEventListener('pointerdown', function (e) {
      var pid = String(e.pointerId);
      activePointers[pid] = {x: e.clientX, y: e.clientY};
      var ids = pointerIds();
      if (ids.length === 2) {
        if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
        beginPointerPinch();
      } else if (ids.length === 1) {
        var grabbed = startDrag(e.pointerId, e.clientX, e.clientY);
        if ((grabbed || e.pointerType === 'touch') && canvas.setPointerCapture) {
          canvas.setPointerCapture(e.pointerId);
        }
      }
    });
    canvas.addEventListener('pointermove', function (e) {
      var pid = String(e.pointerId);
      if (activePointers[pid]) activePointers[pid] = {x: e.clientX, y: e.clientY};
      if (pinch) {
        var p1 = activePointers[pinch.id1], p2 = activePointers[pinch.id2];
        if (p1 && p2) {
          var d = Math.hypot(p2.x - p1.x, p2.y - p1.y);
          if (d >= 4) resizeGesture(pinch.size0 * (d / pinch.d0));
        }
        return;
      }
      moveDrag(e.pointerId, e.clientX, e.clientY);
    });
    canvas.addEventListener('pointerup', releasePointer);
    canvas.addEventListener('pointercancel', releasePointer);
    canvas.addEventListener('lostpointercapture', releasePointer);
  } else {
    canvas.addEventListener('touchstart', function (e) {
      if (e.touches.length === 2) {
        e.preventDefault();
        var t1 = e.touches[0], t2 = e.touches[1];
        var d0 = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        drag = null;
        if (d0 >= 8) pinch = {d0: d0, size0: gestureSize()};
      } else if (e.touches.length === 1 && !pinch) {
        var t = e.changedTouches[0];
        if (t && startDrag(t.identifier, t.clientX, t.clientY)) e.preventDefault();
      }
    }, {passive: false});
    canvas.addEventListener('touchmove', function (e) {
      if (pinch && e.touches.length >= 2) {
        e.preventDefault();
        var t1 = e.touches[0], t2 = e.touches[1];
        var d = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        if (d >= 4) resizeGesture(pinch.size0 * (d / pinch.d0));
        return;
      }
      var t = e.changedTouches[0];
      if (t && drag && drag.id === t.identifier) { e.preventDefault(); moveDrag(t.identifier, t.clientX, t.clientY); }
    }, {passive: false});
    function endTouch(e) {
      for (var i=0;i<e.changedTouches.length;i++) {
        var t=e.changedTouches[i];
        endDrag(t.identifier,t.clientX,t.clientY,e.type === 'touchend');
      }
      if (e.touches.length < 2) pinch = null;
      if (e.touches.length === 0) drag = null;
    }
    canvas.addEventListener('touchend', endTouch);
    canvas.addEventListener('touchcancel', endTouch);
  }

  // Export modal + Xiaohongshu MiniTool saveImageToPhotosAlbum / writeTempFile integration
  var exportSheet = $('exportSheet');
  var exportImg = $('exportImage');
  var saveAlbumBtn = $('saveAlbum');
  var exportCanvas = null;
  var exportBlobUrl = '';
  var exportGeneration = 0;
  var publishVideo = $('publishVideo'), exportStatus = $('exportStatus');

  function closeExportModal() {
    exportGeneration++;
    publishVideo.disabled = !saveBtn.hidden && $('playAnimation').disabled;
    saveAlbumBtn.hidden = false;
    saveAlbumBtn.parentNode.classList.remove('video-actions');
    exportStatus.textContent = '';
    exportSheet.hidden = true;
    exportImg.removeAttribute('src');
    exportImg.hidden = false;
    exportImg.alt = '导出的图片';
    if (exportCanvas) {
      exportCanvas.width = 0;
      exportCanvas.height = 0;
      exportCanvas = null;
    }
    saveAlbumBtn.disabled = false;
    saveAlbumBtn.textContent = '保存到相册';
    if (exportBlobUrl) {
      var old = exportBlobUrl;
      exportBlobUrl = '';
      setTimeout(function () { URL.revokeObjectURL(old); }, 1000);
    }
  }

  $('closeExport').addEventListener('click', closeExportModal);
  exportSheet.addEventListener('click', function (e) {
    if (e.target === exportSheet) closeExportModal();
  });

  function encodeCanvasSafe(srcCanvas, preferJpeg, quality, maxEdge) {
    var mime = preferJpeg ? 'image/jpeg' : 'image/png';
    var target = srcCanvas;
    var temp = null;
    if (maxEdge) {
      var longest = Math.max(srcCanvas.width, srcCanvas.height);
      if (longest > maxEdge) {
        var s = maxEdge / longest;
        temp = document.createElement('canvas');
        temp.width = Math.max(1, Math.round(srcCanvas.width * s));
        temp.height = Math.max(1, Math.round(srcCanvas.height * s));
        var tg = temp.getContext('2d');
        tg.imageSmoothingEnabled = true;
        tg.imageSmoothingQuality = 'high';
        tg.drawImage(srcCanvas, 0, 0, temp.width, temp.height);
        target = temp;
      }
    }
    var url = preferJpeg ? target.toDataURL(mime, quality) : target.toDataURL(mime);
    if (temp) { temp.width = 0; temp.height = 0; }
    if (!url || url.indexOf('data:image/') !== 0 || url.length < 64) {
      throw new Error('canvas_encode_empty');
    }
    return url;
  }

  function isPermissionError(err) {
    var msg = String((err && (err.errMsg || err.message)) || '');
    return /auth|deny|denied|permission|unauthorized|reject|权限/i.test(msg);
  }

  function renderStill(maxEdge) {
    var out = document.createElement('canvas');
    if (photo) {
      var outDims = safePhotoDims(photoWidth(photo), photoHeight(photo), maxEdge || 3072, 11000000);
      out.width = outDims.w;
      out.height = outDims.h;
    } else {
      out.width = 900;
      out.height = 700;
    }
    var og = out.getContext('2d');
    if (!og) throw new Error('Canvas 内存不足');
    og.imageSmoothingEnabled = true;
    og.imageSmoothingQuality = 'high';
    var expEnvSrc = null;
    if (photo) {
      expEnvSrc = adjustedPhoto(!maxEdge || maxEdge > 1400);
      og.drawImage(expEnvSrc, 0, 0, out.width, out.height);
    } else {
      var bg = og.createLinearGradient(0, 0, out.width, out.height);
      bg.addColorStop(0, '#221d26'); bg.addColorStop(0.6, '#131219'); bg.addColorStop(1, '#09090c');
      og.fillStyle = bg; og.fillRect(0, 0, out.width, out.height);
    }
    stickers.paint(og, out.width, out.height);
    var box = geometry(out.width, out.height);
    if (box) {
      og.save();
      og.translate(box.x, box.y);
      if (turns) og.rotate(-turns * Math.PI / 2);
      var exportMode = selectedGlyphMode();
      var expScene = expEnvSrc ? {env: getPhotoEnv(expEnvSrc), cx: box.x, cy: box.y, turns: turns, cw: out.width, ch: out.height} : null;
      if (exportMode === 'original' && solidLayout) renderSolidGlyph(og, solidLayout, box.scale, -box.w / 2, -box.h / 2, selectedColor());
      else if (stoneLayout) renderStones(og, stoneLayout, box.scale, -box.w / 2, -box.h / 2, true, Math.min(out.width, out.height), expScene);
      else og.drawImage(layer, -box.w / 2, -box.h / 2, box.w, box.h);
      og.restore();
    }
    return out;
  }

  saveBtn.addEventListener('click', function () {
    fileStatus.textContent = '';
    draw(false);
    closeExportModal();
    var generation = exportGeneration;
    try {
      var out = renderStill();
      exportCanvas = out;
      var previewMime = photo ? 'image/jpeg' : 'image/png';
      var previewQuality = photo ? 0.92 : undefined;
      if (typeof out.toBlob === 'function') {
        out.toBlob(function (blob) {
          if (generation !== exportGeneration) return;
          if (!blob) { fileStatus.textContent = '导出失败，请尝试分辨率较小的图片。'; return; }
          if (exportBlobUrl) URL.revokeObjectURL(exportBlobUrl);
          exportBlobUrl = URL.createObjectURL(blob);
          exportImg.src = exportBlobUrl;
          saveAlbumBtn.disabled = false;
          saveAlbumBtn.textContent = '保存到相册';
          exportSheet.hidden = false;
        }, previewMime, previewQuality);
      } else {
        exportImg.src = encodeCanvasSafe(out, !!photo, 0.92, 0);
        saveAlbumBtn.disabled = false;
        saveAlbumBtn.textContent = '保存到相册';
        exportSheet.hidden = false;
      }
    } catch (err) {
      fileStatus.textContent = '导出失败，请尝试分辨率较小的图片。';
    }
  });

  saveAlbumBtn.addEventListener('click', async function () {
    fileStatus.textContent = '';
    if (saveAlbumBtn.disabled) return;
    var generation = exportGeneration;
    if (!exportCanvas) return;
    var mt = window.xhs && window.xhs.miniTool;
    if (!mt || typeof mt.saveImageToPhotosAlbum !== 'function') {
      saveAlbumBtn.textContent = '请在小红书内保存';
      fileStatus.textContent = '当前非小红书小工具容器环境，请在小红书 App 内保存到相册。';
      return;
    }
    publishVideo.disabled = true;
    saveAlbumBtn.disabled = true;
    var buildVer = await getBuildVersion();
    if (generation !== exportGeneration) return;
    if (buildVer && !isClientVersionAtLeast(buildVer, 9420)) {
      publishVideo.disabled = false;
      saveAlbumBtn.disabled = false;
      saveAlbumBtn.textContent = '请升级小红书版本';
      fileStatus.textContent = '当前小红书版本低于 9.42，请升级后保存到相册。';
      return;
    }
    saveAlbumBtn.textContent = '正在保存…';

    async function trySave(preferJpeg, quality, maxEdge, directFallback) {
      var dataUrl = encodeCanvasSafe(exportCanvas, preferJpeg, quality, maxEdge);
      var filePath = dataUrl;
      if (typeof mt.writeTempFile === 'function') {
        try {
          var tmp = await mt.writeTempFile({data: dataUrl});
          if (tmp && tmp.filePath) filePath = tmp.filePath;
        } catch (writeErr) {
          if (!directFallback) throw writeErr;
        }
      }
      await mt.saveImageToPhotosAlbum({filePath: filePath});
    }

    try {
      try {
        await trySave(!!photo, 0.92, 0, false);
      } catch (firstErr) {
        if (generation !== exportGeneration) return;
        if (isPermissionError(firstErr)) throw firstErr;
        await trySave(true, 0.86, 2048, true);
      }
      if (generation !== exportGeneration) return;
      saveAlbumBtn.textContent = '已保存到相册';
      setTimeout(function () {
        if (generation === exportGeneration && !exportSheet.hidden) {
          saveAlbumBtn.disabled = false;
          saveAlbumBtn.textContent = '保存到相册';
        }
      }, 1800);
    } catch (err) {
      if (generation !== exportGeneration) return;
      saveAlbumBtn.disabled = false;
      if (isPermissionError(err)) {
        saveAlbumBtn.textContent = '请开启相册权限';
        fileStatus.textContent = '未开启相册权限，请在系统设置中允许小红书访问照片后重试。';
      } else {
        var errCode = err && err.errCode != null ? String(err.errCode) : '';
        var errMsg = String((err && (err.errMsg || err.message)) || '').trim();
        var detail = errCode ? '（错误码 ' + errCode + '）' : (errMsg ? '（' + errMsg.slice(0, 36) + '）' : '');
        saveAlbumBtn.textContent = '保存失败，点击重试';
        fileStatus.textContent = '保存失败，请重试' + detail + '。';
      }
      exportStatus.textContent = fileStatus.textContent;
    } finally {
      if (generation === exportGeneration) publishVideo.disabled = false;
    }
  });

  var playback = 0;
  var previewMusic = null;
  var previewAudioContext = null;
  var previewAudioVersion = 0;
  function stopAnimation() {
    previewAudioVersion++;
    if (previewAudioContext) {
      previewAudioContext.close().catch(function () {});
      previewAudioContext = null;
    }
    if (previewMusic) { previewMusic.pause(); previewMusic = null; }
    if (!playback) return;
    cancelAnimationFrame(playback);
    playback = 0;
    $('playAnimation').textContent = '预览动画';
  }

  function supportsRollCharacter(c) {
    return /^[!-~]$/.test(c) || !!customGlyphs[c];
  }

  function isRollGlyph(item) {
    return supportsRollCharacter(item.c);
  }

  function updateAnimationControls() {
    var original = selectedGlyphMode() === 'original';
    $('waveEffect').disabled = original;
    $('rollEffect').disabled = !original;
    var specific = original ? $('rollEffect') : $('waveEffect');
    var rollReady = solidLayout && solidLayout.items.some(isRollGlyph) && stickers.glyphArt().length;
    $('flashEffect').disabled = !stickers.canDrawWithoutText();
    var flash = !$('flashEffect').disabled && $('flashEffect').checked;
    var textReady = specific.checked && (original ? rollReady : stoneLayout && stoneLayout.stones.length);
    var canPlay = selectedMusic() || textReady || (flash && stickers.ready());
    $('playAnimation').disabled = !canPlay;
    publishVideo.disabled = !saveBtn.hidden && !canPlay;
  }

  // Accent positions in milliseconds from the start of each bundled recording.
  var textMusicAccents = {
    1:[60,1040,2070,3100],
    2:[30,720,1450,2170,2880,3610]
  };
  var melodyRollAccents = [1040,1660,2410,3100];
  var rhythmWavePickup = 1110;

  function scheduleMusicGlyphs(glyphRun, items, accents, stickerDuration, drumBeat) {
    var rows = new Map();
    glyphRun.letters.forEach(function (letter,index) {
      var baseline = items[index].y;
      if (!rows.has(baseline)) rows.set(baseline,[]);
      if (letter) rows.get(baseline).push(letter);
    });
    var lines = Array.from(rows.values());
    var groupCount = lines.length >= 5 ? Math.ceil(lines.length/3) : 1;
    var groups = [];
    var firstLine = 0;
    for (var groupIndex=0;groupIndex<groupCount;groupIndex++) {
      var lineCount = Math.ceil((lines.length-firstLine)/(groupCount-groupIndex));
      var endLine = firstLine+lineCount;
      groups.push([].concat.apply([],lines.slice(firstLine,endLine)));
      firstLine = endLine;
    }
    var longest = Math.max.apply(null,groups.map(function (group) { return group.length; }));
    var lastBeat = accents.length-1;
    glyphRun.introDuration = (accents[0]-stickerDuration)*.85;
    glyphRun.drumBeat = drumBeat;
    // Derive the variation from the text so preview and export play the same sequence.
    var seed = items.reduce(function (hash,item) {
      return Math.imul(hash,31)+item.c.charCodeAt(0);
    },0) >>> 0;
    groups.forEach(function (group,groupIndex) {
      var jitter = stoneHash(seed,group.length,groupIndex)%101/100;
      var pace = groupCount > 1 ? (groupIndex/(groupCount-1)-.5)*1.15 + (jitter-.5)*.28 : 0;
      group.forEach(function (letter,index) {
        var fraction = index/Math.max(1,longest-1);
        letter.introAt = (index+1+pace*index*(1-fraction))/longest;
      });
      if (!drumBeat) {
        group.forEach(function (letter,index) {
          var fraction = index/Math.max(1,group.length-1);
          var position = (fraction+pace*fraction*(1-fraction))*lastBeat;
          var beat = Math.floor(position);
          var next = accents[Math.min(beat+1,lastBeat)];
          letter.restoreAt = accents[beat]+(next-accents[beat])*(position-beat);
        });
        return;
      }
      // Start with the group leader, a neighboring pair and a gap when space allows.
      var priority = [0,1].slice(0,group.length);
      if (group.length >= 4) {
        var jump = 3+stoneHash(seed,groupIndex,2)%(group.length-3);
        priority = [0,stoneHash(seed,groupIndex,3)%2 ? 1 : jump-1,jump];
      }
      var rest = group.map(function (_,index) { return index; }).filter(function (index) {
        return priority.indexOf(index) === -1;
      });
      rest.sort(function (a,b) {
        return stoneHash(seed,groupIndex,a+4)-stoneHash(seed,groupIndex,b+4) || a-b;
      });
      var firstCount = Math.min(3,priority.length,Math.max(1,group.length-1));
      var remaining = group.length-firstCount;
      var flashDuration = groupCount > 1 ? 200+groupIndex*40+Math.round(jitter*20) : 240;
      priority.concat(rest).forEach(function (letterIndex,index) {
        var letter = group[letterIndex];
        letter.restoreBeat = index < firstCount ? 1 : 1+Math.ceil((index-firstCount+1)*lastBeat/remaining);
        letter.flashDuration = flashDuration;
      });
    });
  }

  // [long edge, pixel ceiling, encoded MiB budget]. Never enlarge the source.
  var videoSizes = [[2560,3686400,24],[1920,2073600,18],[1280,921600,12]];
  var gifSizes = [[1440,2073600,16],[1080,1166400,12],[720,518400,12]];
  function animationSize(profile, gif) {
    var dims = safePhotoDims(photo ? photoWidth(photo) : canvas.width,
      photo ? photoHeight(photo) : canvas.height,profile[0],profile[1]);
    if (!gif) {
      dims.w = Math.max(2,2*Math.floor(dims.w/2));
      dims.h = Math.max(2,2*Math.floor(dims.h/2));
    }
    return dims;
  }

  function canReduceSize(err) {
    return err && (err.videoBudget || err instanceof RangeError ||
      /memory|allocat|quota|too large|too big|size limit|canvas|内存|过大|超限|超出限制/i.test(
        [err.name,err.message,err.errMsg].join(' ')));
  }

  async function exportAnimation(gif,active,report,consume) {
    var profiles = gif ? gifSizes : videoSizes, previous;
    for (var i=0; i<profiles.length && active(); i++) {
      var profile = profiles[i], dims = animationSize(profile,gif);
      var size = dims.w + '×' + dims.h;
      if (size === previous) continue;
      previous = size;
      var animation = null;
      try {
        var progress = function (percent) { if (active()) report(size,percent); };
        progress(0);
        await new Promise(function (resolve) { setTimeout(resolve,0); });
        if (!active()) return;
        animation = createAnimation(profile,gif);
        var blob = gif ? await encodeGif(animation,active,progress) :
          await window.encodeCompatVideo(animation,active,progress);
        if (!active()) return;
        return await consume(blob,animation);
      } catch (err) {
        if (!active()) return;
        if (!canReduceSize(err)) throw err;
      } finally {
        if (animation) animation.release();
      }
    }
    if (active()) throw new Error(saveBtn.hidden ? '请清理手机内存后重试。' : '请释放电脑内存后重试。');
  }

  function createAnimation(profile,gif) {
    var frame = document.createElement('canvas');
    var dims = animationSize(profile || [480,480*480],gif || !profile);
    var w = frame.width = dims.w, h = frame.height = dims.h;
    var g = frame.getContext('2d',{willReadFrequently:true});
    var back = document.createElement('canvas');
    back.width = w; back.height = h;
    var bg = back.getContext('2d');
    if (!g || !bg) throw new Error('Canvas 内存不足');
    var src = photo && adjustedPhoto(!!profile && Math.max(w,h)>1400);
    if (src) bg.drawImage(src,0,0,w,h);
    else {
      var gradient = bg.createLinearGradient(0,0,w,h);
      gradient.addColorStop(0,'#221d26'); gradient.addColorStop(.6,'#131219'); gradient.addColorStop(1,'#09090c');
      bg.fillStyle = gradient; bg.fillRect(0,0,w,h);
    }
    var original = selectedGlyphMode() === 'original';
    var flash = !$('flashEffect').disabled && $('flashEffect').checked;
    var wave = !original && $('waveEffect').checked, roll = original && $('rollEffect').checked;
    var box = geometry(w,h), items = solidLayout ? solidLayout.items : [];
    var scene = src && box ? {env:getPhotoEnv(src),cx:box.x,cy:box.y,turns:turns,cw:w,ch:h} : null;
    var glyphRun = null;
    if (roll && items.length) {
      var art = stickers.glyphArt();
      glyphRun = {progress:0,letters:items.map(function (it,i) {
        if (!art.length || !isRollGlyph(it)) return null;
        var m = it.metrics;
        return {cx:it.x+(m.right-m.left)/2,cy:it.y+(m.descent-m.ascent)/2,
          width:Math.max(1,m.left+m.right)*1.12,
          inkHeight:Math.max(1,m.ascent+m.descent),start:.12+.36*i/items.length};
      })};
      for (var i=1;i<items.length;i++) {
        var left = glyphRun.letters[i-1], right = glyphRun.letters[i];
        if (!left || !right || items[i].y !== items[i-1].y || items[i].column !== items[i-1].column+1) continue;
        var gap = right.cx-left.cx-(left.width+right.width)/2;
        var extra = Math.max(0,gap+.05*Math.min(left.width,right.width));
        left.width += extra;
        right.width += extra;
      }
      if (art.length) {
        var byShape = art.slice().sort(function (a,b) { return a.ratio-b.ratio; });
        var widthByChar = Object.create(null), heightScale = 1.12;
        glyphRun.letters.forEach(function (letter,i) {
          if (!letter) return;
          var c = items[i].c;
          widthByChar[c] = Math.max(widthByChar[c] || 0,letter.width);
          heightScale = Math.max(heightScale,letter.width*byShape[0].ratio/letter.inkHeight);
        });
        glyphRun.letters.forEach(function (letter,i) {
          if (!letter) return;
          // Preserve the font's relative ink heights and enough width to meet the next sticker.
          var c = items[i].c, targetHeight = letter.inkHeight*heightScale;
          var maxRatio = targetHeight/widthByChar[c];
          var best = byShape[0];
          byShape.forEach(function (shape) {
            if (shape.ratio <= maxRatio) best = shape;
          });
          letter.art = best;
          letter.width = targetHeight/best.ratio;
        });
      }
    }
    var hasWave = wave && box && stoneLayout && stoneLayout.stones.length;
    var hasRoll = glyphRun && glyphRun.letters.some(function (letter) { return !!letter; });
    var textDuration = hasWave || hasRoll ? 2500 : 0;
    var stickerDuration = flash ? 1000 : 0;
    var duration = stickerDuration + textDuration;
    var music = selectedMusic();
    if (music) {
      textDuration = textDuration ? music.duration - stickerDuration : 0;
      duration = music.duration;
    }
    var trackId = music && document.querySelector('input[name="music"]:checked').value;
    var drumBeat = trackId === '2';
    var accents = textDuration && trackId ?
      (hasRoll && trackId === '1' ? melodyRollAccents : textMusicAccents[trackId]) : null;
    if (accents) {
      var introMin = hasRoll ? 400 : 0;
      accents = accents.filter(function (time) { return time >= stickerDuration+introMin; });
      // Use the pickup after the sticker intro instead of waiting for the next kick.
      if (flash && hasWave && drumBeat && rhythmWavePickup >= stickerDuration &&
          rhythmWavePickup < accents[0]) {
        accents.unshift(rhythmWavePickup);
      }
      if (hasRoll && accents.length) {
        scheduleMusicGlyphs(glyphRun,items,accents,stickerDuration,drumBeat);
      }
    }
    // GIF stores centiseconds. Keep audio unchanged and round only the visual endpoint.
    duration = Math.round(duration / 10) * 10;
    if (textDuration) textDuration = duration - stickerDuration;
    var frames = [];
    for (var startMs = 0; startMs < duration; startMs += 100) {
      var remaining = duration - startMs;
      var last = remaining < 150;
      frames.push({delay:last ? remaining : 100, progress:last ? 1 : startMs / duration});
      if (last) break;
    }
    return {canvas:frame,ctx:g,frames:frames,duration:duration,
      byteLimit:profile && profile[2]*1024*1024,
      release:function () { frame.width = back.width = 0; },music:music && music.audio,stickerDuration:stickerDuration,render:function (progress) {
      var elapsed = Math.max(0, Math.min(1, progress)) * duration;
      var textProgress = textDuration ? Math.max(0,Math.min(1,(elapsed-stickerDuration)/textDuration)) : 1;
      var beatAge;
      if (accents && accents.length) {
        beatAge = -1000;
        var beat = 0;
        var lead = drumBeat && hasWave ? 90 : 0;
        while (beat < accents.length && Math.max(stickerDuration,accents[beat]-lead) <= elapsed) beat++;
        if (beat) beatAge = elapsed-accents[beat-1];
        if (glyphRun && glyphRun.introDuration) {
          glyphRun.introProgress = (elapsed-stickerDuration)/glyphRun.introDuration;
          glyphRun.elapsed = elapsed;
          glyphRun.finished = beat === accents.length;
          glyphRun.activeBeat = beat;
          glyphRun.beatAge = beatAge;
        }
        if (drumBeat && hasWave) {
          // Build each contour into the kick so the stones are in place at its peak.
          textProgress = 0;
          if (beat > 2) textProgress = 1;
          else if (beat) {
            var revealStart = Math.max(stickerDuration,accents[beat-1]-lead);
            var revealDuration = Math.max(1,accents[beat-1]-revealStart);
            textProgress = (beat-1)*.12 + .121*Math.min(1,(elapsed-revealStart)/revealDuration);
          }
        }
      }
      var stickerProgress = flash && elapsed < stickerDuration ? elapsed/stickerDuration : undefined;
      g.drawImage(back,0,0);
      stickers.paint(g,w,h,false,stickerProgress,stickerDuration);
      if (box) {
        g.save(); g.translate(box.x,box.y); g.rotate(-turns*Math.PI/2);
        if (glyphRun) glyphRun.progress = textProgress;
        if (original) renderSolidGlyph(g,solidLayout,box.scale,-box.w/2,-box.h/2,selectedColor(),glyphRun);
        else renderStones(g,stoneLayout,box.scale,-box.w/2,-box.h/2,false,Math.min(w,h),scene,
          hasWave ? textProgress : undefined,beatAge,drumBeat);
        g.restore();
      }
    }};
  }

  async function playPreviewMusic(encoded,onStart) {
    var version = previewAudioVersion;
    var AudioEngine = window.AudioContext || window.webkitAudioContext;
    if (AudioEngine) {
      try {
        var engine = previewAudioContext = new AudioEngine();
        await engine.resume();
        var bytes = Uint8Array.from(atob(encoded),function (c) { return c.charCodeAt(0); });
        var track = await new Promise(function (resolve,reject) {
          engine.decodeAudioData(bytes.buffer,resolve,reject);
        });
        if (version !== previewAudioVersion) return;
        if (!playback) {
          previewAudioContext = null;
          engine.close().catch(function () {});
          return;
        }
        var source = engine.createBufferSource();
        source.buffer = track;
        source.onended = function () {
          if (previewAudioContext !== engine) return;
          previewAudioContext = null;
          engine.close().catch(function () {});
        };
        source.connect(engine.destination);
        source.start();
        onStart();
        return;
      } catch (err) {
        if (version !== previewAudioVersion || !playback) return;
      }
    }
    try {
      var music = previewMusic = new Audio('data:audio/mp4;base64,' + encoded);
      music.onended = function () {
        if (previewMusic === music) previewMusic = null;
      };
      await music.play();
      if (version === previewAudioVersion) onStart();
    } catch (err) {
      if (version === previewAudioVersion) $('animationStatus').textContent = '配乐未播放，请点「重新预览」重试。';
    }
  }
  function previewAnimation(withMusic) {
    if (!ready || $('playAnimation').disabled) return;
    pendingAutoPreview = null;
    stopAnimation();
    var animation = createAnimation(), start = performance.now();
    var playMusic = withMusic === true && animation.music;
    $('playAnimation').textContent = '重新预览';
    $('animationStatus').textContent = '';
    function tick(now) {
      var progress = (now-start)/animation.duration;
      if (progress >= 1 && !playMusic) { draw(false); return; }
      if (progress >= 1) progress = 1;
      animation.render(progress);
      ctx.drawImage(animation.canvas,0,0,canvas.width,canvas.height);
      if (progress === 1) {
        playback = 0;
        return;
      }
      playback = requestAnimationFrame(tick);
    }
    playback = requestAnimationFrame(tick);
    if (playMusic) playPreviewMusic(playMusic,function () { start = performance.now(); });
  }
  $('playAnimation').onclick = function () {
    previewAnimation(true);
  };
  document.addEventListener('visibilitychange',function () {
    if (document.hidden) stopAnimation();
  });
  function selectedMusic() {
    var selected = document.querySelector('input[name="music"]:checked');
    return selected && window.animationMusicData[selected.value];
  }
  document.querySelector('.panel-animation').addEventListener('change', function () {
    draw(false);
    previewAnimation(true);
  });

  async function encodeGif(animation,active,progress) {
    var w = animation.canvas.width, h = animation.canvas.height;
    var encoder = window.gifenc.GIFEncoder(), count = animation.frames.length, previous;
    for (var i=0; i<count; i++) {
      if (!active()) return;
      animation.render(animation.frames[i].progress);
      var pixels = animation.ctx.getImageData(0,0,w,h).data;
      var current = new Uint32Array(pixels.buffer,pixels.byteOffset,w*h);
      // Reserve one transparent index after the first frame. Disposal 1 retains the background.
      var palette = window.gifenc.quantize(pixels,previous ? 255 : 256);
      var indices = window.gifenc.applyPalette(pixels,palette);
      var clear = previous ? palette.length : 0;
      if (previous) {
        palette.push([0,0,0]);
        for (var k=0;k<current.length;k++) if (current[k] === previous[k]) indices[k] = clear;
      }
      encoder.writeFrame(indices,w,h,{palette:palette,delay:animation.frames[i].delay,
        repeat:0,dispose:1,transparent:!!previous,transparentIndex:clear});
      if (encoder.bytesView().length > animation.byteLimit) throw new Error('GIF 文件过大');
      previous = current;
      progress(Math.round((i+1)*100/count));
      await new Promise(function (resolve) { setTimeout(resolve,0); });
    }
    encoder.finish();
    return new Blob([encoder.bytesView()],{type:'image/gif'});
  }

  publishVideo.onclick = function () {
    draw(false);
    closeExportModal();
    sheet.hidden = false;
    document.querySelector('main').setAttribute('inert','');
    var thumb = $('bodyThumb');
    thumb.width = 300;
    thumb.height = Math.max(1,Math.round(300*canvas.height/canvas.width));
    thumb.getContext('2d').drawImage(canvas,0,0,thumb.width,thumb.height);
    setBusy(false);
    chooseFormat($('playAnimation').disabled ? 'image' : 'video');
    $('bodyClose').focus();
  };
  var sheet = $('bodySheet'), bodyStatus = $('bodyStatus'), format;
  var formats = $('bodyFormats').querySelectorAll('button');
  publishVideo.parentNode.classList.add('publish-bar');
  function chooseFormat(value) {
    format = value;
    formats.forEach(function (b) { b.setAttribute('aria-pressed',String(b.value === value)); });
    bodyStatus.textContent = value === 'gif' ? 'GIF 无声，部分手机可能只保留首帧。' :
      $('playAnimation').disabled ? '开启动画或配乐后可选视频和实况图。' : '';
  }
  function setBusy(busy) {
    $('bodyPost').disabled = $('bodySave').disabled = $('noteTitle').disabled = $('noteContent').disabled = busy;
    formats.forEach(function (b) {
      b.disabled = busy || (b.value !== 'image' && $('playAnimation').disabled) ||
        (b.value === 'gif' && !['flashEffect','waveEffect','rollEffect'].some(function (id) { return $(id).checked && !$(id).disabled; }));
    });
  }
  formats.forEach(function (b) { b.onclick = function () { chooseFormat(b.value); }; });
  function dismissBody() {
    sheet.hidden = true;
    document.querySelector('main').removeAttribute('inert');
    closeExportModal();
    publishVideo.focus();
  }
  $('bodyClose').onclick = dismissBody;
  sheet.onclick = function (e) { if (e.target === sheet) dismissBody(); };
  document.addEventListener('keydown',function (e) {
    if (!sheet.hidden && e.key === 'Escape') dismissBody();
  });

  async function sendBody(post) {
    var mt = window.xhs && window.xhs.miniTool, generation = exportGeneration;
    var kind = format, live = kind === 'livePhoto', movie = live || kind === 'video';
    if (!mt || (post ? !mt.postNote : !mt.saveMediaToPhotosAlbum && !(kind === 'image' && mt.saveImageToPhotosAlbum))) {
      bodyStatus.textContent = '请在支持此功能的小红书客户端内操作。';
      return;
    }
    async function temp(data) {
      if (generation !== exportGeneration) return;
      if (!mt.writeTempFile) return data;
      var result = await mt.writeTempFile({data:data});
      if (!result || !result.filePath) throw new Error('未取得临时文件');
      return result.filePath;
    }
    setBusy(true);
    bodyStatus.textContent = '正在生成作品…';
    try {
      var path, cover;
      if (movie || kind === 'gif') {
        path = await exportAnimation(!movie,function () { return generation === exportGeneration; },
          function (size,percent) {
            bodyStatus.textContent = '正在生成' + (movie ? '视频 ' : ' GIF ') + size + ' · ' + percent + '%';
          },async function (blob) {
            var data = await new Promise(function (resolve,reject) {
              var reader = new FileReader();
              reader.onload = function () { resolve(reader.result); };
              reader.onerror = function () { reject(reader.error || new Error('读取文件失败')); };
              reader.readAsDataURL(blob);
            });
            return temp(data);
          });
        if (generation !== exportGeneration) return;
      }
      if (live || kind === 'image') {
        var edges = live ? [3072,2048,1280] : [3072,2048];
        for (var i=0; i<edges.length && generation === exportGeneration; i++) {
          var still = null;
          try {
            still = renderStill(edges[i]);
            cover = await temp(encodeCanvasSafe(still,true,0.94,0));
            break;
          } catch (err) {
            if (!canReduceSize(err) || i === edges.length-1) throw err;
          } finally {
            if (still) still.width = still.height = 0;
          }
        }
        if (!live) path = cover;
      }
      if (generation !== exportGeneration) return;
      if (post) {
        bodyStatus.textContent = '正在打开笔记发布页…';
        await mt.postNote({
          title:$('noteTitle').value.trim(),content:$('noteContent').value.trim(),
          pageType:live ? 'slides_edit' : movie ? 'video_publish' : 'photo_publish',
          mediaInfo:live ? {live_photo_resources:[{url:cover,video_url:path}]} :
            movie ? {video_resources:{video_url:path}} : {image_resources:[{url:path}]}
        });
        if (generation === exportGeneration) dismissBody();
      } else {
        bodyStatus.textContent = '正在保存…';
        if (mt.saveMediaToPhotosAlbum) {
          var item = live ? {type:'livePhoto',coverFilePath:cover,videoFilePath:path} :
            {type:movie ? 'video' : 'image',filePath:path};
          var response = await mt.saveMediaToPhotosAlbum({items:[item]});
          var saved = response && response.results && response.results[0];
          if (!saved || saved.errCode !== 0) throw saved || new Error('未收到保存确认');
        } else await mt.saveImageToPhotosAlbum({filePath:path});
        if (generation === exportGeneration) bodyStatus.textContent = kind === 'gif' ?
          '已写入相册，请检查是否保留动画。' : '已保存到相册';
      }
    } catch (err) {
      if (generation === exportGeneration) bodyStatus.textContent = isPermissionError(err) || err.errCode === 20001 ?
        '请允许小红书访问相册后重试。' : err.errCode === 10002 ? '当前设备不支持此格式。' :
        (err.errMsg || err.message || '操作失败，请重试');
    } finally {
      if (generation === exportGeneration) setBusy(false);
    }
  }
  $('bodyPost').onclick = function () { sendBody(true); };
  $('bodySave').onclick = function () { sendBody(false); };
  // Boot: draw initial backdrop, apply capsule safe area, wait for WOFF font cleanly
  var stickers = window.createStickerTool(function () { draw(false); updateStatusText(); });
  draw(false);
  applyCapsuleSafeArea();
  window.addEventListener('load', function () {
    if (ready && pendingAutoPreview) schedule();
  });

  function finishBoot() {
    if (ready) return;
    ready = true;
    schedule();
  }
  if (document.fonts && typeof document.fonts.load === 'function') {
    var timer = setTimeout(finishBoot, 2500);
    Promise.all([
      document.fonts.load('220px OldLondon'),
      document.fonts.load('220px VintageGothicInline'),
      document.fonts.load('220px PirataOne')
    ]).then(function () {
      clearTimeout(timer);
      finishBoot();
    }, function () {
      clearTimeout(timer);
      finishBoot();
    });
  } else {
    setTimeout(finishBoot, 300);
  }
}());
