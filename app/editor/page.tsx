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

  function toSrtTime(seconds: number) {
    const ms = Math.max(0, Math.round(seconds * 1000));
    const hours = Math.floor(ms / 3600000);
    const minutes = Math.floor((ms % 3600000) / 60000);
    const secs = Math.floor((ms % 60000) / 1000);
    const millis = ms % 1000;
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(millis).padStart(3, "0")}`;
  }

  function makeSrt() {
    const total = Number(duration);
    const slot = total / Math.max(1, lyricLines.length);
    return lyricLines.map((line, index) => `${index + 1}\n${toSrtTime(index * slot)} --> ${toSrtTime((index + 1) * slot)}\n${line}`).join("\n\n");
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
    setMessage("Menyiapkan mesin render kompatibel…");
    setResultUrl("");
    try {
      const [{ FFmpeg }, { fetchFile }] = await Promise.all([
        import("@ffmpeg/ffmpeg"),
        import("@ffmpeg/util"),
      ]);
      const ffmpeg = new FFmpeg();
      ffmpeg.on("progress", ({ progress: p }: { progress: number }) => setProgress(Math.max(0, Math.min(100, Math.round(p * 100)))));
      ffmpeg.on("log", ({ message: log }: { message: string }) => {
        if (log.includes("frame=") || log.includes("Output")) setMessage("Sedang merender video…");
      });
      const baseURL = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.11.0/dist/umd";
      const coreResponse = await fetch(baseURL + "/ffmpeg-core.js");
      if (!coreResponse.ok) throw new Error("Gagal mengunduh FFmpeg core JS (" + coreResponse.status + ").");
      const wasmResponse = await fetch(baseURL + "/ffmpeg-core.wasm");
      if (!wasmResponse.ok) throw new Error("Gagal mengunduh FFmpeg WASM (" + wasmResponse.status + ").");
      const wasmBytes = new Uint8Array(await wasmResponse.clone().arrayBuffer());
      if (wasmBytes[0] !== 0x00 || wasmBytes[1] !== 0x61 || wasmBytes[2] !== 0x73 || wasmBytes[3] !== 0x6d) throw new Error("File FFmpeg WASM dari CDN tidak valid.");
      const coreURL = URL.createObjectURL(await coreResponse.blob());
      const wasmURL = URL.createObjectURL(new Blob([wasmBytes], { type: "application/wasm" }));
      try {
        await ffmpeg.load({ coreURL, wasmURL });
      } finally {
        URL.revokeObjectURL(coreURL);
        URL.revokeObjectURL(wasmURL);
      }

      const extension = source.name.split(".").pop()?.toLowerCase() || (sourceIsVideo ? "mp4" : "jpg");
      const sourceName = "source." + extension;
      await ffmpeg.writeFile(sourceName, await fetchFile(source));

      if (music) {
        const audioExt = music.name.split(".").pop()?.toLowerCase() || "mp3";
        await ffmpeg.writeFile("music." + audioExt, await fetchFile(music));
      }
      if (lyricLines.length) await ffmpeg.writeFile("captions.srt", new TextEncoder().encode(makeSrt()));

      const args: string[] = [];
      if (!sourceIsVideo) args.push("-loop", "1", "-framerate", "30", "-t", duration, "-i", sourceName);
      else args.push("-i", sourceName);
      if (music) {
        const audioExt = music.name.split(".").pop()?.toLowerCase() || "mp3";
        args.push("-i", "music." + audioExt);
      }
      const filters = ["scale=1080:1920:force_original_aspect_ratio=increase", "crop=1080:1920"];
      if (lyricLines.length) filters.push("subtitles=captions.srt:force_style='FontName=Arial,FontSize=18,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=2,Shadow=1,Alignment=2,MarginV=150'");
      args.push("-vf", filters.join(","), "-map", "0:v:0");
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
            <label className="wide">Lirik / subtitle (satu baris per kemunculan)
              <textarea value={lyrics} onChange={e => setLyrics(e.target.value)} placeholder={"Masukkan lirik di sini. Pisahkan setiap baris dengan Enter.\n\nContoh:\nKamu membuatku bahagia\nHadirmu begitu berarti\nAku ingin selalu bersamamu"} />
            </label>
          </div>
          <p className="editorHint">Lirik otomatis dibagi rata sepanjang durasi video; setiap baris muncul bergantian dan menyatu permanen ke MP4. {lyricLines.length} baris lirik terdeteksi.</p>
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
          {lyricLines.length > 0 && <div className="fileSelected">CC {lyricLines.length} baris lirik · {duration} detik</div>}
          {resultUrl && <div className="exportResult"><div><b>MP4 selesai dibuat</b><small>{resultName}</small></div><a className="primary downloadButton" href={resultUrl} download={resultName}>Unduh MP4</a></div>}
        </section>
      </div>
      <p className="editorFootnote">Render dilakukan di browser perangkat Anda. File sumber tidak diunggah ke server saat proses editing.</p>
    </main>
  );
}
