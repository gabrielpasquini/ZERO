// Legge i QR con la fotocamera.

let library;
function loadReader() {
  library ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = document.getElementById('peer-lib').href.replace('peerjs.min.js', 'jsqr.min.js');
    s.onload = resolve;
    s.onerror = () => {
      library = null;
      reject({ type: 'reader' });
    };
    document.head.append(s);
  });
  return library;
}

// Accende la fotocamera nel video e chiama found(testo) a ogni codice letto, finché non si chiama stop.
export async function startScan(video, found) {
  if (!navigator.mediaDevices?.getUserMedia) throw { type: 'camera' };
  const [stream] = await Promise.all([
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }).catch(() => { throw { type: 'camera' }; }),
    loadReader(),
  ]);
  let stopped = false;
  const stop = () => {
    stopped = true;
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  };
  video.srcObject = stream;
  await video.play().catch(() => {});
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const look = () => {
    if (stopped) return;
    const { videoWidth: w, videoHeight: h } = video;
    if (w) {
      const k = Math.min(1, 720 / Math.max(w, h));
      ctx.canvas.width = w * k;
      ctx.canvas.height = h * k;
      ctx.drawImage(video, 0, 0, ctx.canvas.width, ctx.canvas.height);
      const { data, width, height } = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
      const code = window.jsQR(data, width, height, { inversionAttempts: 'dontInvert' });
      if (code?.data) found(code.data);
    }
    setTimeout(look, 120);
  };
  look();
  return stop;
}
