"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

type MediaFile = File | null;

export default function EditorPage() {
  const [source, setSource] = useState<MediaFile>(null);
  const [music, setMusic] = useState<MediaFile>(null);
  const [lyrics, setLyrics] = useState("");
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
  const lyricLines = useMemo(() => lyrics.split("\n").map(line => line.trim()).filter(Boolean), [lyrics]);

  async function makeCaptionPng(text: string): Promise<Uint8Array> {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1920;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Tidak dapat menyiapkan teks subtitle.");
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.font = "bold 58px Arial";
    context.textAlign = "center";
    context.textBaseline = "middle";
    const maxWidth = 920;
    const words = text.split(/\\s+/);
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const candidate = current ? current + " " + word : word;
      if (current && context.measureText(candidate).width > maxWidth) {
        lines.push(current);
        current = word;
      } else current = candidate;
    }
    if (current) lines.push(current);
    const visibleLines = lines.slice(0, 4);
    const lineHeight = 76;
    const blockHeight = visibleLines.length * lineHeight;
    const firstY = 1590 - blockHeight / 2;
    visibleLines.forEach((line, index) => {
      const y = firstY + index * lineHeight;
      context.lineJoin = "round";
      context.lineWidth = 12;
      context.strokeStyle = "rgba(0,0,0,0.92)";
      context.strokeText(line, 540, y, maxWidth);
      context.fillStyle = "#ffffff";
      context.fillText(line, 540, y, maxWidth);
    });
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(value => value ? resolve(value) : reject(new Error("Gagal membuat gambar subtitle.")), "image/png");
    });
    return new Uint8Array(await blob.arrayBuffer());
  }

  useEffect(() => {
    if (!source) { setPreviewUrl(""); return; }
    const url = URL.createObjectURL(source);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [source]);

  useEffect(() => () => {
    if (resultUrl) URL.revokeObjectURL(resultUrl);
  }, [resultUrl]);

  async function renderVideo() {
    if (!source) return;
    setBusy(true);
    setProgress(0);
    setMessage("Menyiapkan mesin render kompatibel tanpa SIMD…");
    setResultUrl("");
    try {
      const { createFFmpeg, fetchFile } = await import("@ffmpeg/ffmpeg");
      const corePath = "https://unpkg.com/@ffmpeg/core-st@0.11.1/dist/ffmpeg-core.js";
      const ffmpeg = createFFmpeg({ log: true, corePath, mainName: "main" });
      ffmpeg.setProgress(({ ratio }: { ratio: number }) => {
        setProgress(Math.max(0, Math.min(100, Math.round(ratio * 100))));
      });
      ffmpeg.setLogger(({ message: log }: { message: string }) => {
        if (typeof log === "string" && (log.includes("frame=") || log.includes("Output"))) setMessage("Sedang merender video…");
      });
      setMessage("Memuat mesin render kompatibel tanpa SIMD…");
      await ffmpeg.load();

      const extension = source.name.split(".").pop()?.toLowerCase() || (sourceIsVideo ? "mp4" : "jpg");
      const sourceName = "source." + extension;
      ffmpeg.FS("writeFile", sourceName, await fetchFile(source));

      if (music) {
        const audioExt = music.name.split(".").pop()?.toLowerCase() || "mp3";
        ffmpeg.FS("writeFile", "music." + audioExt, await fetchFile(music));
      }
      const args: string[] = [];
      if (!sourceIsVideo) args.push("-loop", "1", "-framerate", "30", "-t", duration, "-i", sourceName);
      else args.push("-i", sourceName);
      if (music) {
        const audioExt = music.name.split(".").pop()?.toLowerCase() || "mp3";
        args.push("-i", "music." + audioExt);
      }

      const sourceInputIndex = 0;
      const musicInputIndex = music ? 1 : -1;
      let nextInputIndex = music ? 2 : 1;
      const filterParts = [
        `[${sourceInputIndex}:v:0]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920[base]`
      ];
      let currentVideo = "base";
      const totalDuration = Number(duration);
      const slotDuration = totalDuration / Math.max(1, lyricLines.length);
      for (let index = 0; index < lyricLines.length; index++) {
        const captionName = `caption-${index}.png`;
        ffmpeg.FS("writeFile", captionName, await makeCaptionPng(lyricLines[index]));
        args.push("-loop", "1", "-framerate", "30", "-t", duration, "-i", captionName);
        const inputIndex = nextInputIndex++;
        const outputLabel = `captioned${index}`;
        const start = (index * slotDuration).toFixed(3);
        const end = ((index + 1) * slotDuration).toFixed(3);
        filterParts.push(`[${inputIndex}:v]format=rgba[overlay${index}]`);
        filterParts.push(`[${currentVideo}][overlay${index}]overlay=0:0:enable='between(t,\\${start},\\${end})'[${outputLabel}]`);
        currentVideo = outputLabel;
      }
      args.push("-filter_complex", filterParts.join(";"), "-map", `[${currentVideo}]`);
      if (musicInputIndex >= 0) args.push("-map", `${musicInputIndex}:a:0?`);
      else args.push("-map", "0:a:0?");
      args.push("-t", duration, "-r", "30", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "short-final.mp4");

      setMessage("Sedang merender video MP4…");
      await ffmpeg.run(...args);
      const data = ffmpeg.FS("readFile", "short-final.mp4");
      const bytes = data instanceof Uint8Array ? data : new TextEncoder().encode(data);
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "video/mp4" });
      const url = URL.createObjectURL(blob);
      setResultUrl(url);
      setResultName((source.name.replace(/\.[^.]+$/, "") || "short") + "-final.mp4");
      setMessage("Selesai. Video MP4 siap diunduh.");
      setProgress(100);
      ffmpeg.exit();
    } catch (err) {
      setMessage("Render gagal: " + (err instanceof Error ? err.message : String(err)) + ". Jika masih gagal, muat ulang halaman lalu coba lagi.");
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
            <label className="wide">Teks kata bijak (satu baris per tampilan)
              <textarea value={lyrics} onChange={e => setLyrics(e.target.value)} placeholder={"Masukkan kata-kata bijak. Pisahkan setiap tampilan dengan Enter.\n\nContoh:\nKamu membuatku bahagia\nHadirmu begitu berarti\nAku ingin selalu bersamamu"} />
            </label>
          </div>
          <p className="editorHint">Setiap baris teks tampil bergantian sepanjang durasi dan menyatu permanen ke MP4. {lyricLines.length} baris teks terdeteksi.</p>
          <button className="primary renderButton" disabled={!canRender} onClick={renderVideo}>{busy ? "Sedang merender…" : "Render video MP4"}</button>
          {busy && <div className="renderProgress"><div><span>Proses render</span><b>{progress}%</b></div><div className="progressTrack"><i style={{ width: progress + "%" }} /></div></div>}
          <p className="editorMessage">{message}</p>
        </section>

        <section className="panel editorPanel previewPanel">
          <div className="panelHead"><div><h2>2. Pratinjau</h2><p>Periksa bahan sebelum diekspor.</p></div></div>
          <div className="shortPreview">
            {previewUrl && sourceIsVideo ? <video src={previewUrl} controls playsInline /> : previewUrl ? <img src={previewUrl} alt="Pratinjau bahan video" /> : <div className="previewEmpty"><span>▶</span><b>Pratinjau 9:16</b><small>Video atau gambar akan tampil di sini</small></div>}
          </div>
          {music && <p className="fileSelected">♫ Audio: {music.name}</p>}
          {lyricLines.length > 0 && <div className="fileSelected">Teks: {lyricLines.length} baris · {duration} detik</div>}
          {resultUrl && <div className="exportResult"><div><b>MP4 selesai dibuat</b><small>{resultName}</small></div><a className="primary downloadButton" href={resultUrl} download={resultName}>Unduh MP4</a></div>}
        </section>
      </div>
      <p className="editorFootnote">Render dilakukan di browser perangkat Anda. File sumber tidak diunggah ke server saat proses editing.</p>
    </main>
  );
}
