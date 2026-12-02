// Included inside the editor closure by build.py for the standalone PC edition.
function vivoVideoInfo(coverFrame) {
  var encoder=new TextEncoder();
  var marker='motionphoto00010000000000000';
  var info=encoder.encode(JSON.stringify({
    'com.android.camera.imageTime':coverFrame,
    'com.android.camera.livePhoto.firstFrame':0,
    'com.android.camera.livephoto':marker
  }));
  function size(value) {
    var bytes=new Uint8Array(4);
    new DataView(bytes.buffer).setUint32(0,value);
    return bytes;
  }
  var footer=new Blob([size(47),marker,new Uint8Array([255,255,255,255,27,42,57,72,87,102,117,132,147,162,179])]);
  var payload=new Blob(['vivoMediaExtInfo','vivo',info,size(info.length),'cameralbum!',footer]);
  return new Blob([size(8+payload.size),'uuid',payload]);
}
function motionPhoto(jpeg, video, timestamp, coverFrame) {
  video=new Blob([video,vivoVideoInfo(coverFrame)],{type:'video/mp4'});
  var xml = '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
    '<rdf:Description rdf:about="" xmlns:GCamera="http://ns.google.com/photos/1.0/camera/" xmlns:VCamera="http://ns.vivo.com/photos/1.0/camera/" ' +
    'xmlns:Container="http://ns.google.com/photos/1.0/container/" xmlns:Item="http://ns.google.com/photos/1.0/container/item/" ' +
    'GCamera:MotionPhoto="1" GCamera:MotionPhotoVersion="1" GCamera:MotionPhotoPresentationTimestampUs="'+timestamp+'" ' +
    'VCamera:VMotionPhotoVersion="1" VCamera:VMotionPhotoSource="1">' +
    '<Container:Directory><rdf:Seq><rdf:li rdf:parseType="Resource"><Container:Item Item:Mime="image/jpeg" Item:Semantic="Primary"/></rdf:li>' +
    '<rdf:li rdf:parseType="Resource"><Container:Item Item:Mime="video/mp4" Item:Semantic="MotionPhoto" Item:Length="'+video.size+'"/></rdf:li>' +
    '</rdf:Seq></Container:Directory></rdf:Description></rdf:RDF></x:xmpmeta>';
  var payload = new TextEncoder().encode('http://ns.adobe.com/xap/1.0/\0'+xml);
  var length = payload.length+2;
  return new Blob([jpeg.slice(0,2),new Uint8Array([255,225,length>>8,length&255]),payload,jpeg.slice(2),video],{type:'image/jpeg'});
}
publishVideo.onclick = async function () {
  draw(false);
  closeExportModal();
  var generation = exportGeneration;
  var active = function () { return generation===exportGeneration; };
  exportSheet.hidden = false;
  exportImg.hidden = saveAlbumBtn.hidden = true;
  saveAlbumBtn.parentNode.classList.add('video-actions');
  publishVideo.disabled = true;
  $('closeExport').focus();
  try {
    var animation=createAnimation('video');
    var progress=function (percent) { exportStatus.textContent='正在生成实况图 '+percent+'%'; };
    var video;
    try { video=await window.encodeCompatVideo(animation,active,progress); }
    catch (err) {
      if (!err.videoBudget || !active()) throw err;
      animation=createAnimation('compactVideo');
      video=await window.encodeCompatVideo(animation,active,progress);
    }
    if (!active()) return;
    // The encoder leaves the exact last video frame on the canvas.
    var jpeg=await new Promise(function (resolve,reject) {
      animation.canvas.toBlob(function (blob) {
        if (blob) resolve(blob); else reject(new Error('生成封面失败'));
      },'image/jpeg',.95);
    });
    if (!active()) return;
    var frames=Math.ceil(animation.duration/100);
    var timestamp=Math.round(animation.duration*1000*(frames-1)/frames);
    var url=URL.createObjectURL(motionPhoto(jpeg,video,timestamp,frames-1));
    var link=document.createElement('a');
    link.href=url;
    link.download='TheBodyStyle_'+Date.now()+'_MP.jpg';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); },60000);
    closeExportModal();
  } catch (err) {
    if (active()) exportStatus.textContent='实况图导出失败：'+err.message;
  } finally {
    if (active()) publishVideo.disabled=false;
  }
};
