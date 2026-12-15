const MIMES = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

// يسجّل اللوحة (وصوتاً اختيارياً) ويعيد { done: Promise<Blob>, ext, stop }
export function startRecording(canvas, audioStream, fps = 30) {
  const stream = canvas.captureStream(fps);
  audioStream?.getAudioTracks().forEach(t => stream.addTrack(t));
  const mime = MIMES.find(m => MediaRecorder.isTypeSupported(m)) || '', chunks = [];
  const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: 8e6 });
  rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  const done = new Promise(res => { rec.onstop = () => res(new Blob(chunks, { type: mime || 'video/webm' })); });
  rec.start(500);
  return { done, ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm', stop: () => rec.state !== 'inactive' && rec.stop() };
}
