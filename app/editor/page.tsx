"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

type MediaFile = File | null;

export default function EditorPage() {
  const [source, setSource] = useState<MediaFile>(null);
  const [music, setMusic] = useState<MediaFile>(null);
  const [subtitle, setSubtitle] = useState<MediaFile>(null);
  const [headline, setHeadline] = useState("");
  const [duration, setDuration] = useState("30");
  const [previewUrl, setPreviewUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState("Pilih video atau gambar untuk mulai.");
  const [resultUrl, setResultUrl] = useState("");
  const [resultName, setResultName] = useState("");

  const sourceIsVideo = !!source && source.type.startsWith("video/");
  const canRender = !!source && !busy;
  const sourceSize = useMemo(() => source ? (source.size / 1024 / 1024).toFixed(1) + " MB" : "", [source]);

  useEffect(() => {
    if (!source) { setPreviewUrl(""); return; }
    const url = URL.createObjectURL(source);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [source]);

  useEffect(() => () => {
    if (resultUrl) URL.revokeObjectURL(resultUrl);
  }, [resultUrl]);

  function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
      const next = line ? line + " " + word : word;
      if (ctx.measureText(next).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  }

  async function renderVideo() {
    if (!source) return;
    setBusy(true);
    setProgress(0);
    setMessage("Menyiapkan mesin render…");
    setResultUrl("");
    try {
      const [{ FFmpeg }, { fetchFile, toBlobURL }] = await Promise.all([
        import("@ffmpeg/ffmpeg"),
        import("@ffmpeg/util"),
      ]);
      const ffmpeg = new FFmpeg();
      ffmpeg.on("progress", ({ progress: p }: { progress: number }) => setProgress(Math.max(0, Math.min(100, Math.round(p * 100)))));
      ffmpeg.on("log", ({ message: log }: { message: string }) => {
        if (log.includes("frame=") || log.includes("Output")) setMessage("Sedang merender video…");
      });
      const baseURL = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd";
      await ffmpeg.load({
        coreURL: await toBlobURL(baseURL + "/ffmpeg-core.js", "text/javascript"),
        wasmURL: await toBlobURL(baseURL + "/ffmpeg-core.wasm", "application/wasm"),
      });

      const extension = source.name.split(".").pop()?.toLowerCase() || (sourceIsVideo ? "mp4" : "jpg");
      const sourceName = "source." + extension;
      await ffmpeg.writeFile(sourceName, await fetchFile(source));

      if (music) {
        const audioExt = music.name.split(".").pop()?.toLowerCase() || "mp3";
        await ffmpeg.writeFile("music." + audioExt, await fetchFile(music));
      }
      if (subtitle) await ffmpeg.writeFile("captions.srt", await fetchFile(subtitle));

      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1920;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Browser tidak mendukung pembuatan overlay teks.");
      ctx.clearRect(0, 0, 1080, 1920);
      if (headline.trim()) {
        ctx.font = "800 72px Arial";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const lines = wrapText(ctx, headline.trim(), 900);
        const lineHeight = 92;
        const startY = 360 - ((lines.length - 1) * lineHeight) / 2;
        ctx.lineWidth = 10;
        ctx.strokeStyle = "rgba(0,0,0,.82)";
        ctx.fillStyle = "#ffffff";
        lines.forEach((line, i) => {
          ctx.strokeText(line, 540, startY + i * lineHeight);
          ctx.fillText(line, 540, startY + i * lineHeight);
        });
      }
      const overlayBlob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Gagal membuat overlay teks.")), "image/png"));
      await ffmpeg.writeFile("overlay.png", await fetchFile(overlayBlob));

      const args: string[] = [];
      if (!sourceIsVideo) args.push("-loop", "1", "-framerate", "30", "-t", duration, "-i", sourceName);
      else args.push("-i", sourceName);
      if (music) {
        const audioExt = music.name.split(".").pop()?.toLowerCase() || "mp3";
        args.push("-i", "music." + audioExt);
      }
      args.push("-i", "overlay.png");
      const overlayIndex = music ? "2:v" : "1:v";
      const filters = ["scale=1080:1920:force_original_aspect_ratio=increase", "crop=1080:1920"];
      if (subtitle) filters.push("subtitles=captions.srt");
      args.push(
        "-filter_complex",
        "[0:v]" + filters.join(",") + "[base];[base][" + overlayIndex + "]overlay=0:0:format=auto[v]",
        "-map", "[v]",
      );
      if (music) args.push("-map", "1:a:0?");
      else args.push("-map", "0:a:0?");
      args.push("-t", duration, "-r", "30", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "short-final.mp4");

      setMessage("Sedang merender video MP4…");
      await ffmpeg.exec(args);
      const data = await ffmpeg.readFile("short-final.mp4");
      const bytes = data instanceof Uint8Array ? data : new TextEncoder().encode(data);
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "video/mp4" });
      const url = URL.createObjectURL(blob);
      setResultUrl(url);
      setResultName((source.name.replace(/\.[^.]+$/, "") || "short") + "-final.mp4");
      setMessage("Selesai. Video MP4 siap diunduh.");
      setProgress(100);
      ffmpeg.terminate();
    } catch (err) {
      setMessage("Render gagal: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="editorShell">
      <header className="editorHeader">
        <div>
          <Link href="/" className="editorBack">← Kembali ke dashboard</Link>
          <div className="eyebrow">SHORT CREATOR STUDIO</div>
          <h1>Studio Video Shorts</h1>
          <p className="sub">Buat video vertikal 9:16 dan ekspor menjadi MP4.</p>
        </div>
        <span className="editorFormat">9:16 · 1080 × 1920</span>
      </header>

      <div className="editorGrid">
        <section className="panel editorPanel">
          <div className="panelHead"><div><h2>1. Bahan video</h2><p>Unggah satu video atau gambar sebagai latar utama.</p></div></div>
          <label className="uploadDrop">
            <span className="uploadIcon">＋</span>
            <strong>{source ? source.name : "Pilih video atau gambar"}</strong>
            <small>{source ? sourceSize : "MP4, MOV, WEBM, JPG, PNG, atau WEBP"}</small>
            <input type="file" accept="video/*,image/jpeg,image/png,image/webp" onChange={e => setSource(e.target.files?.[0] || null)} />
          </label>
          <div className="formGrid editorForm">
            <label>Durasi output
              <select value={duration} onChange={e => setDuration(e.target.value)}>
                <option value="15">15 detik</option><option value="30">30 detik</option><option value="45">45 detik</option><option value="60">60 detik</option>
              </select>
            </label>
            <label>Musik / audio
              <input type="file" accept="audio/*" onChange={e => setMusic(e.target.files?.[0] || null)} />
            </label>
            <label className="wide">File subtitle (.srt)
              <input type="file" accept=".srt,text/plain" onChange={e => setSubtitle(e.target.files?.[0] || null)} />
            </label>
            <label className="wide">Teks utama di video
              <textarea value={headline} onChange={e => setHeadline(e.target.value)} placeholder="Tulis kalimat utama yang ingin ditampilkan…" />
            </label>
          </div>
          <p className="editorHint">Teks utama ditampilkan di bagian atas video. Subtitle SRT akan dibakar ke dalam video saat render.</p>
          <button className="primary renderButton" disabled={!canRender} onClick={renderVideo}>{busy ? "Sedang merender…" : "Render video MP4"}</button>
          {busy && <div className="renderProgress"><div><span>Proses render</span><b>{progress}%</b></div><div className="progressTrack"><i style={{ width: progress + "%" }} /></div></div>}
          <p className="editorMessage">{message}</p>
        </section>

        <section className="panel editorPanel previewPanel">
          <div className="panelHead"><div><h2>2. Pratinjau</h2><p>Periksa bahan sebelum diekspor.</p></div></div>
          <div className="shortPreview">
            {previewUrl && sourceIsVideo ? <video src={previewUrl} controls playsInline /> : previewUrl ? <img src={previewUrl} alt="Pratinjau bahan video" /> : <div className="previewEmpty"><span>▶</span><b>Pratinjau 9:16</b><small>Video atau gambar akan tampil di sini</small></div>}
            {headline && <div className="previewHeadline">{headline}</div>}
          </div>
          {music && <p className="fileSelected">♫ Audio: {music.name}</p>}
          {subtitle && <p className="fileSelected">CC Subtitle: {subtitle.name}</p>}
          {resultUrl && <div className="exportResult"><div><b>MP4 selesai dibuat</b><small>{resultName}</small></div><a className="primary downloadButton" href={resultUrl} download={resultName}>Unduh MP4</a></div>}
        </section>
      </div>
      <p className="editorFootnote">Render dilakukan di browser perangkat Anda. File sumber tidak diunggah ke server saat proses editing.</p>
    </main>
  );
}
