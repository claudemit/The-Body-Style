// Offline H.264 Baseline encoder for WebViews without an MP4 recorder.
// An IDR frame carries the photo once. P slices reuse unchanged macroblocks.
(function () {
  'use strict';
  function words(values, size) {
    var bytes = new Uint8Array(values.length*size);
    values.forEach(function (v,i) {
      for (var j=size-1;j>=0;j--) { bytes[i*size+j]=v; v>>>=8; }
    });
    return bytes;
  }
  function text(s) { return Uint8Array.from(s,function (c) { return c.charCodeAt(0); }); }
  function u32() { return words(Array.from(arguments),4); }
  function u16() { return words(Array.from(arguments),2); }
  function box(type) {
    var parts = Array.prototype.slice.call(arguments,1);
    var body = new Blob(parts);
    return new Blob([u32(body.size+8),text(type),body]);
  }
  function bits(capacity) {
    var bytes=new Uint8Array(capacity || 128), length=0, byte=0, used=0;
    function write(v,n) {
      for (var i=n-1;i>=0;i--) {
        byte=byte*2+((v>>>i)&1);
        if (++used===8) { bytes[length++]=byte; used=byte=0; }
      }
    }
    function align() { if (used) write(0,8-used); }
    return {write:write,align:align,append:function (block) {
      bytes.set(block,length); length+=block.length;
    },ue:function (v) {
      var n=Math.floor(Math.log2(v+1)); write(0,n); write(v+1,n+1);
    },nal:function (header) {
      write(1,1); align();
      var out=new Uint8Array(2+Math.ceil(length*1.5)), end=1, zeros=0;
      out[0]=header;
      for (var j=0;j<length;j++) {
        var b=bytes[j];
        if (zeros===2 && b<=3) { out[end++]=3; zeros=0; }
        out[end++]=b; zeros=b===0 ? zeros+1 : 0;
      }
      return out.subarray(0,end);
    }};
  }
  function parameters(w,h) {
    var s=bits(), p=bits(), cols=Math.ceil(w/16), rows=Math.ceil(h/16);
    s.write(66,8); s.write(192,8); s.write(cols*rows>8192 ? 50 : cols*rows>3600 ? 40 : 31,8); s.ue(0);
    s.ue(0); s.ue(2); s.ue(1); s.write(0,1);
    s.ue(cols-1); s.ue(rows-1); s.write(1,1); s.write(1,1);
    s.write(1,1); s.ue(0); s.ue((cols*16-w)/2); s.ue(0); s.ue((rows*16-h)/2);
    s.write(0,1);
    p.ue(0); p.ue(0); p.write(0,2); p.ue(0); p.ue(0); p.ue(0);
    p.write(0,3); p.ue(0); p.ue(0); p.ue(0); p.write(4,3);
    return [s.nal(103),p.nal(104)];
  }
  function unchanged(current,previous,w,h,x,y) {
    var right=Math.min(x+16,w), bottom=Math.min(y+16,h);
    for (var row=y;row<bottom;row++) {
      for (var i=row*w+x,end=row*w+right;i<end;i++) if (current[i]!==previous[i]) return false;
    }
    return true;
  }
  function sample(pixels,current,previous,w,h,index) {
    var slice=bits(Math.ceil(w/16)*Math.ceil(h/16)*390+128), skipped=0;
    slice.ue(0); slice.ue(previous ? 0 : 2); slice.ue(0); slice.write(index%16,4);
    if (previous) slice.write(0,3); // Default reference list and sliding-window marking.
    else { slice.ue(0); slice.write(0,2); }
    slice.ue(0); slice.ue(1); // Disable deblocking so skipped photo blocks stay exact.
    var block=new Uint8Array(384);
    for (var y=0;y<h;y+=16) for (var x=0;x<w;x+=16) {
      if (previous && unchanged(current,previous,w,h,x,y)) { skipped++; continue; }
      if (previous) { slice.ue(skipped); skipped=0; }
      slice.ue(previous ? 30 : 25); slice.align();
      for (var dy=0;dy<16;dy++) for (var dx=0;dx<16;dx++) {
        var offset=4*(Math.min(h-1,y+dy)*w+Math.min(w-1,x+dx));
        var r=pixels[offset], g=pixels[offset+1], b=pixels[offset+2];
        block[dy*16+dx]=16+((66*r+129*g+25*b+128)>>8);
        if (!(dy%2 || dx%2)) {
          var chroma=dy/2*8+dx/2;
          block[256+chroma]=128+((-38*r-74*g+112*b+128)>>8);
          block[320+chroma]=128+((112*r-94*g-18*b+128)>>8);
        }
      }
      slice.append(block);
    }
    if (skipped) slice.ue(skipped);
    var nal=slice.nal(previous ? 65 : 101);
    return new Blob([u32(nal.length),nal]);
  }
  // The bundled AAC clips each have one track and one contiguous media chunk.
  function musicTrack(encoded, offset) {
    var bytes=Uint8Array.from(atob(encoded),function (c) { return c.charCodeAt(0); });
    function child(parent,type) {
      var view=new DataView(parent.buffer,parent.byteOffset,parent.byteLength);
      for (var i=0;i+8<=parent.length;) {
        var size=view.getUint32(i);
        if (size<8 || i+size>parent.length) break;
        if (String.fromCharCode.apply(null,parent.subarray(i+4,i+8))===type) return parent.subarray(i,i+size);
        i+=size;
      }
      throw new Error('配乐数据不完整');
    }
    function inside(parent,type) { return child(parent.subarray(8),type); }
    function view(box) { return new DataView(box.buffer,box.byteOffset,box.byteLength); }
    var track=inside(child(bytes,'moov'),'trak'), data=child(bytes,'mdat');
    view(inside(track,'tkhd')).setUint32(20,2);
    var table=inside(inside(inside(inside(track,'mdia'),'minf'),'stbl'),'stco');
    var chunks=view(table);
    for(var j=0;j<chunks.getUint32(12);j++) {
      var pos=16+j*4;
      chunks.setUint32(pos,offset+chunks.getUint32(pos)-data.byteOffset-8);
    }
    return {track:track,data:data.subarray(8)};
  }
  function movie(frames,w,h,duration,params,music,timeline) {
    var ftyp=box('ftyp',text('isom'),u32(512),text('isomiso2avc1mp41'));
    var sizes=frames.map(function (f) { return f.size; });
    var matrix=u32(65536,0,0,0,65536,0,0,0,1073741824), zero=u32(0);
    var mvhd=box('mvhd',u32(0,0,0,1000,duration,65536),u16(256,0),u32(0,0),matrix,new Uint8Array(24),u32(3));
    var tkhd=box('tkhd',u32(7,0,0,1,0,duration,0,0),u16(0,0,0,0),matrix,u32(w*65536,h*65536));
    // Store the same per-frame delays as GIF in milliseconds.
    var timing=[];
    timeline.forEach(function (frame) { timing.push(1,frame.delay); });
    var mdhd=box('mdhd',u32(0,0,0,1000,duration),u16(21956,0));
    var hdlr=box('hdlr',u32(0,0),text('vide'),new Uint8Array(13));
    var avcc=box('avcC',new Uint8Array([1,66,192,params[0][3],255,225]),u16(params[0].length),params[0],
      new Uint8Array([1]),u16(params[1].length),params[1]);
    var avc1=box('avc1',new Uint8Array(6),u16(1),new Uint8Array(16),u16(w,h),
      u32(4718592,4718592,0),u16(1),new Uint8Array(32),u16(24,65535),avcc);
    var stbl=box('stbl',box('stsd',zero,u32(1),avc1),box('stts',u32(0,frames.length),words(timing,4)),
      box('stsc',u32(0,1,1,frames.length,1)),box('stsz',u32(0,0,frames.length),words(sizes,4)),
      box('stss',u32(0,1,1)),box('stco',u32(0,1,ftyp.size+8)));
    var dinf=box('dinf',box('dref',u32(0,1),box('url ',u32(1))));
    var minf=box('minf',box('vmhd',u32(1,0,0)),dinf,stbl);
    var video=new Blob(frames), videoTrack=box('trak',tkhd,box('mdia',mdhd,hdlr,minf));
    var audio=music && musicTrack(music,ftyp.size+8+video.size);
    var moov=audio ? box('moov',mvhd,videoTrack,audio.track) : box('moov',mvhd,videoTrack);
    return new Blob([ftyp,audio ? box('mdat',video,audio.data) : box('mdat',video),moov],{type:'video/mp4'});
  }
  window.encodeCompatVideo=async function (animation,active,progress) {
    var w=animation.canvas.width,h=animation.canvas.height;
    var count=animation.frames.length,frames=[], previous=null, total=0;
    for (var i=0;i<count;i++) {
      await new Promise(function (resolve) { setTimeout(resolve,0); });
      if (!active()) throw new Error('已取消生成视频');
      animation.render(animation.frames[i].progress);
      var pixels=animation.ctx.getImageData(0,0,w,h).data;
      var current=new Uint32Array(pixels.buffer,pixels.byteOffset,w*h);
      var frame=sample(pixels,current,previous,w,h,i);
      total+=frame.size;
      if (total>animation.byteLimit) {
        var error=new Error('视频数据量超过兼容模式预算');
        error.videoBudget=true;
        throw error;
      }
      frames.push(frame);
      previous=current;
      progress(Math.round(100*(i+1)/count));
    }
    return movie(frames,w,h,animation.duration,parameters(w,h),animation.music,animation.frames);
  };
})();
