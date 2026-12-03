/* Old London lowercase ink heights, ranked against the height of each 256-wide
   SVG. Two pairs with identical glyph heights share a design. */
window.createStickerTool = function (onChange) {
  'use strict';
  var catalog = [
    ['i','cross','十字架',384.31],
    ['r','reclining-devil','恶魔躺平',132.779], ['x','severed-serpent','断头蛇',180.727],
    ['m','chalice','圣杯',184.121], ['j','pierced-heart','插剑心',534.219],
    ['h','serpent-cross','蛇缠十字架',565.728],
    ['a','sacrificial-lamb','献祭羊',161.982],
    ['n','angel-pair','一对天使',185.163],
    ['o','briefs','内裤',193.348],
    ['g','weeping-angel','跪哭天使',236.907], ['q','triangle-hands','三角手',253.156],
    ['y','flower-devil','恶魔抓花',326.248],
    ['ce','angel-halo','天使光环',92.67], ['u','rooster','鸡',193.962],
    ['s','tattooed-hand-devil','手上纹身恶魔',205.432], ['t','axe','斧子',211.592],
    ['z','scissors','剪刀',327.111], ['v','goose','鹅子',280.416],
    ['w','angel-lamb','天使羊',305.498],
    ['p','flaming-heart','燃烧荆棘心',334.591], ['d','praying-madonna','祈祷圣母',358.01],
    ['l','praying-hands','祈祷手',500.736],
    ['bf','mushroom','蘑菇',516.627], ['k','pole-dancing-devil','钢管舞恶魔',522.48],
    ['','pill','药丸',256], ['','pills','三颗线框药丸',256]
  ];
  function design(name) { return catalog.find(function (item) { return item[1] === name; }); }
  var cross = design('cross'), borderSelection = [cross,design('severed-serpent')];
  var freeSelection = [design('chalice'),design('reclining-devil')];
  var customSelection = [design('briefs')], placements = [], active = null;
  var groupScale = {border:1, corners:1};
  var visible = true, visibilityButton = document.getElementById('stickerVisibility');
  visibilityButton.onclick = function () {
    visible = !visible;
    visibilityButton.textContent = visible ? '显示' : '隐藏';
    visibilityButton.setAttribute('aria-pressed', String(visible));
    refresh();
  };
  var remove = document.getElementById('removeSticker');
  var selected = borderSelection, mode = 'border', choices = document.getElementById('stickerChoices');
  var status = document.getElementById('stickerStatus');
  function updateChoices() {
    catalog.forEach(function (item) {
      var index = selected.indexOf(item);
      item.button.setAttribute('aria-pressed', String(index >= 0));
      item.button.setAttribute('data-order', index + 1);
      item.button.disabled = item.failed || (mode === 'border' ? item === cross : selected.length === 2 && index < 0);
    });
    remove.hidden = !visible || mode !== 'custom' || !active;
    if (!visible) {
      status.textContent = '贴纸已隐藏，点「隐藏」可重新显示。';
    } else if (mode === 'border') {
      status.textContent = selected.length > 1 ? '点选更换角贴，再点取消；滚轮或双指缩放。' :
        '十字架铺边，四角可另选一款。';
    } else if (mode === 'corners') {
      status.textContent = '已选 ' + selected.length + '/2 款，对角同款，再点取消。';
    } else if (active) {
      status.textContent = '拖动选中贴纸，滚轮或双指缩放。';
    } else {
      status.textContent = selected.length ? '点图片空白处放置贴纸。' : '先选一款贴纸，再点图片放置。';
    }
  }
  function refresh() {
    updateChoices();
    onChange();
  }
  catalog.forEach(function (item) {
    var btn = document.createElement('button'), img = new Image();
    btn.type = 'button';
    btn.setAttribute('aria-label', item[0] ? item[0].split('').join('/') + ' · ' + item[2] : item[2]);
    btn.setAttribute('aria-pressed','false');
    img.alt = '';
    img.onload = function () { if (selected.indexOf(item) >= 0) refresh(); };
    img.onerror = function () {
      item.failed = true;
      [borderSelection, freeSelection, customSelection].forEach(function (list) {
        var idx = list.indexOf(item);
        if (idx >= 0 && !(list === borderSelection && item === cross)) list.splice(idx, 1);
      });
      refresh();
      status.textContent = item[2] + '加载失败。';
    };
    item.button = btn;
    item.image = img;
    img.src = './assets/stickers/' + item[1] + '.svg';
    btn.appendChild(img);
    btn.onclick = function () {
      var index = selected.indexOf(item);
      if (mode === 'custom') {
        selected.length = 0;
        if (index < 0) selected.push(item);
      } else if (mode === 'border') {
        selected.splice(1, 1);
        if (index < 0) selected.push(item);
      } else if (index >= 0) selected.splice(index, 1);
      else if (selected.length < 2) selected.push(item);
      refresh();
    };
    choices.appendChild(btn);
  });
  Array.prototype.forEach.call(document.querySelectorAll('[name="stickerMode"]'), function (input) {
    input.onchange = function () {
      mode = input.value;
      selected = mode === 'custom' ? customSelection : mode === 'border' ? borderSelection : freeSelection;
      refresh();
    };
  });
  updateChoices();
  remove.onclick = function () {
    if (active) placements.splice(placements.indexOf(active),1);
    active = null;
    refresh();
  };
  function customBox(placement,w,h) {
    var ratio = placement.item[3]/256;
    var width = Math.min(w,h)*placement.size/Math.max(1,ratio);
    var height = width*ratio;
    return {x:Math.max(width/2,Math.min(w-width/2,placement.x*w)),
      y:Math.max(height/2,Math.min(h-height/2,placement.y*h)),width:width,height:height};
  }

  var flashSeed = Math.random()*10000;
  function flashRandom(slot,channel) {
    var value = Math.sin(flashSeed+slot*78.233+channel*37.719)*43758.5453;
    return value-Math.floor(value);
  }
  function paint(g, w, h, showSelection, flashPhase, duration) {
    if (!visible) return;
    var flashing = flashPhase !== undefined && flashPhase < .5;
    var candidates = [];
    var pulseIndex = 0;
    var rotationIndex = 0;
    function drawInPlace(item,x,y,width,height,featured) {
      if (featured && flashPhase >= .5 && flashPhase < 1) {
        var index = rotationIndex++;
        var direction = flashRandom(index,9) < .5 ? -1 : 1;
        var angle = direction*(.3+.45*flashRandom(index,10))*Math.PI;
        var swing = Math.sin((flashPhase-.5)*2*Math.PI);
        g.save();
        g.translate(x+width/2,y+height/2);
        g.rotate(angle*swing*swing);
        drawStamp(item,-width/2,-height/2,width,height);
        g.restore();
        return;
      }
      if (!flashing || featured) {
        drawStamp(item,x,y,width,height);
        return;
      }
      var phase = flashPhase*5 + flashRandom(pulseIndex++,4);
      var fade = Math.min(1,(.5-flashPhase)/.1);
      g.save();
      g.globalAlpha *= 1-.76*fade*(.5+.5*Math.cos(phase*2*Math.PI));
      drawStamp(item,x,y,width,height);
      g.restore();
    }
    function drawStamp(item,x,y,width,height) {
      if (item.image.naturalWidth) g.drawImage(item.image,x,y,width,height);
    }
    function drawFlash() {
      if (!candidates.length) return;
      var time = flashPhase*2*6, slot = Math.floor(time), phase = time-slot;
      var stamp = candidates[Math.floor(flashRandom(slot,1)*candidates.length)];
      var maxScale = Math.min(4,Math.min(w,h)/Math.max(stamp.width,stamp.height));
      var scale = maxScale*(.55+.45*flashRandom(slot,5));
      var width = stamp.width*scale, height = stamp.height*scale;
      // Keep the center visible while allowing up to 35% to cross either edge.
      var x = flashRandom(slot,2)*(w-.3*width)-.35*width;
      var y = flashRandom(slot,3)*(h-.3*height)-.35*height;
      var peakAlpha = .45+.55*flashRandom(slot,6);
      var fadeIn = .12+.20*flashRandom(slot,7);
      var fadeOut = .20+.16*flashRandom(slot,8);
      g.save();
      g.globalAlpha *= peakAlpha*Math.max(0,Math.min(1,phase/fadeIn,(1-phase)/fadeOut));
      drawStamp(stamp.item,x,y,width,height);
      g.restore();
    }
    if (mode === 'custom') {
      var largest = null;
      if (flashPhase !== undefined) {
        var largestArea = 0;
        placements.forEach(function (p) {
          var b = customBox(p,w,h), area = b.width*b.height;
          if (area > largestArea) { largestArea = area; largest = p; }
        });
      }
      placements.forEach(function (p) {
        var b = customBox(p,w,h);
        if (flashing && p === largest) {
          candidates.push({item:p.item,width:b.width,height:b.height});
          return;
        }
        drawInPlace(p.item,b.x-b.width/2,b.y-b.height/2,b.width,b.height,p===largest);
      });
      if (flashing) drawFlash();
      if (active && showSelection && editing()) {
        var b = customBox(active,w,h);
        g.save();
        g.strokeStyle = '#ed99bc'; g.lineWidth = Math.min(w,h)*.003;
        g.setLineDash([3*g.lineWidth,2*g.lineWidth]);
        g.strokeRect(b.x-b.width/2,b.y-b.height/2,b.width,b.height);
        g.restore();
      }
      return;
    }
    if (!selected.length) return;
    eachStamp(w,h,function (item,x,y,width,height,isCorner) {
      if (flashing && isCorner) {
        candidates.push({item:item,width:width,height:height});
        return;
      }
      drawInPlace(item,x-width/2,y-height/2,width,height,isCorner);
    });
    if (flashing) drawFlash();
  }
  function eachStamp(w,h,visit) {
    var first = selected[0], second = selected[1] || first, border = mode === 'border';
    var d = Math.min(w,h), scale = groupScale[mode];
    var gap = d * Math.max(.025, .1125 - .0875 * Math.max(0,scale-1));
    var crossAspect = 256/cross[3];
    function pairSizes(a,b) {
      var ar = 256/a[3], br = 256/b[3];
      var diagonal = Math.max(ar,br) >= 1.8*Math.min(ar,br);
      function size(ratio) {
        var hUnit = diagonal ? Math.hypot(1,crossAspect)/Math.hypot(1,ratio) : 1;
        return {w:hUnit*ratio,h:hUnit};
      }
      return [size(ar),size(br)];
    }
    var longEdge = Math.max(w,h);
    // Six center-to-center intervals give seven stamps, counting both corners.
    var horizontal = Math.max(2,Math.round(6*w/longEdge/scale));
    var vertical = Math.max(2,Math.round(6*h/longEdge/scale));
    var edgeSizes = pairSizes(cross,borderSelection[1] || cross);
    var sizes = border ? edgeSizes : pairSizes(first,second);
    function edgeSpan(key,intervals) {
      var side = edgeSizes[0][key], corner = edgeSizes[1][key];
      var pairMean = (side+corner)/2;
      var step = 1.5*(intervals === 2 ? pairMean : Math.max(side,pairMean));
      return Math.max(side,corner)+intervals*step;
    }
    var height = Math.min(d*.15/crossAspect*scale,d*.30,
      (w-2*gap)/edgeSpan('w',horizontal),(h-2*gap)/edgeSpan('h',vertical));
    var widest = Math.max(sizes[0].w,sizes[1].w), tallest = Math.max(sizes[0].h,sizes[1].h);
    if (!border) {
      height = Math.min(height,(w-2*gap)/(widest+.75*(sizes[0].w+sizes[1].w)),
        (h-2*gap)/(tallest+.75*(sizes[0].h+sizes[1].h)));
    }
    var left = gap + height*widest/2, top = gap + height*tallest/2;
    var right = w-left, bottom = h-top;
    function cornerPair(item,size,leftTop) {
      visit(item,left,leftTop ? top : bottom,height*size.w,height*size.h,true);
      visit(item,right,leftTop ? bottom : top,height*size.w,height*size.h,true);
    }
    cornerPair(border ? second : first,border ? sizes[1] : sizes[0],true);
    cornerPair(second,sizes[1],false);
    if (!border) return;
    var crossWidth = height*crossAspect;
    function fillEdge(start,end,intervals,drawPair) {
      for (var i=1;i<intervals;i++) drawPair(start+(end-start)*i/intervals);
    }
    fillEdge(left,right,horizontal,function (x) {
      visit(first,x,top,crossWidth,height); visit(first,x,bottom,crossWidth,height);
    });
    fillEdge(top,bottom,vertical,function (y) {
      visit(first,left,y,crossWidth,height); visit(first,right,y,crossWidth,height);
    });
  }
  function editing() { return document.body.getAttribute('data-tool') === 'stickers'; }
  return {paint:paint, editing:editing,
    glyphArt:function () {
      return catalog.filter(function (item) { return item.image.naturalWidth; }).map(function (item) {
        return {letters:item[0],image:item.image,ratio:item[3]/256};
      });
    },
    custom:function () { return visible && mode === 'custom'; },
    grab:function (pt,w,h) {
      for (var i=placements.length-1;i>=0;i--) {
        var b = customBox(placements[i],w,h);
        if (Math.abs(pt[0]-b.x)<=b.width/2 && Math.abs(pt[1]-b.y)<=b.height/2) {
          active = placements[i];
          refresh();
          return {dx:pt[0]-b.x,dy:pt[1]-b.y};
        }
      }
      return {pending:true};
    },
    place:function (pt,w,h) {
      if (!selected.length) return;
      active = {item:selected[0],x:pt[0]/w,y:pt[1]/h,size:.20};
      placements.push(active);
      refresh();
    },
    move:function (x,y,w,h) {
      if (!active) return;
      active.x=x/w; active.y=y/h;
      var b = customBox(active,w,h);
      active.x=b.x/w; active.y=b.y/h;
      onChange();
    },
    size:function () { return mode === 'custom' ? (active ? active.size : .2) : groupScale[mode]; },
    resize:function (size) {
      if (!visible) return;
      if (mode === 'custom') {
        if (!active) return;
        active.size = Math.max(.04,Math.min(.85,size));
      } else groupScale[mode] = Math.max(.35,Math.min(2,size));
      onChange();
    },
    ready:function () {
    if (!visible) return true;
    if (mode === 'custom') return placements.every(function (p) { return !!p.item.image.naturalWidth; });
    return selected.every(function (s) { return !!s.image.naturalWidth; });
  }, canDrawWithoutText:function () { return visible && (mode === 'custom' ? placements.length > 0 : selected.length > 0); }};
};
