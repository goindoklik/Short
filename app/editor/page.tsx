"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@supabase/supabase-js";

function supabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && key ? createClient(url, key) : null;
}

export default function EditorPage() {
  const [quotes, setQuotes] = useState("");
  const [backgroundFile, setBackgroundFile] = useState<File | null>(null);
  const [musicFile, setMusicFile] = useState<File | null>(null);
  const [backgroundUrl, setBackgroundUrl] = useState("");
  const [musicUrl, setMusicUrl] = useState("");
  const [backgroundDuration, setBackgroundDuration] = useState(10);
  const [targetDuration, setTargetDuration] = useState(30);
  const [rendering, setRendering] = useState(false);
  const [renderStatus, setRenderStatus] = useState("");
  const [renderProgress, setRenderProgress] = useState(0);
  const [downloadUrl, setDownloadUrl] = useState("");
  const [savedShortId, setSavedShortId] = useState("");
  const [saveStatus, setSaveStatus] = useState("");
  const [editorThumbnail, setEditorThumbnail] = useState<Blob | null>(null);
  const [editorThumbnailUrl, setEditorThumbnailUrl] = useState("");
  const [thumbnailGenerating, setThumbnailGenerating] = useState(false);
  const [thumbnailStatus, setThumbnailStatus] = useState("");
  const [playlist, setPlaylist] = useState("Kehidupan");
  const [bankItems, setBankItems] = useState<Array<{id:string;category:string;quote_text:string;background_path:string|null;music_path:string|null;title:string|null;background_name:string|null;music_name:string|null}>>([]);
  const [bankPickerOpen, setBankPickerOpen] = useState(false);
  const [bankLoading, setBankLoading] = useState(false);
  const [bankImporting, setBankImporting] = useState(false);
  const [importedBankItemId, setImportedBankItemId] = useState("");
  const [bankStatus, setBankStatus] = useState("");
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!backgroundFile) {
      setBackgroundUrl("");
      return;
    }
    const url = URL.createObjectURL(backgroundFile);
    setBackgroundUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [backgroundFile]);

  useEffect(() => {
    if (!musicFile) {
      setMusicUrl("");
      return;
    }
    const url = URL.createObjectURL(musicFile);
    setMusicUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [musicFile]);

  useEffect(() => {
    return () => {
      if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    };
  }, [downloadUrl]);

  const quoteLines = useMemo(
    () => quotes.split("\n").map((line) => line.trim()).filter(Boolean),
    [quotes]
  );
  const loopCount = backgroundDuration > 0 ? Math.ceil(targetDuration / backgroundDuration) : 0;

  async function openBankPicker() {
    setBankPickerOpen(true); setBankStatus(""); setBankLoading(true);
    try {
      const supabase = supabaseClient();
      if (!supabase) throw new Error("Koneksi Supabase belum dikonfigurasi.");
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) throw new Error("Silakan masuk terlebih dahulu.");
      const { data, error } = await supabase.from("bank_short_items")
        .select("id,category,quote_text,background_path,music_path,title,background_name,music_name")
        .order("created_at", { ascending: false });
      if (error) throw error;
      setBankItems((data || []) as typeof bankItems);
      if (!data?.length) setBankStatus("Belum ada draft di Bank Short.");
    } catch (error) {
      setBankStatus(error instanceof Error ? error.message : "Gagal memuat Bank Short.");
    } finally { setBankLoading(false); }
  }

  async function importBankItem(item: (typeof bankItems)[number]) {
    setBankImporting(true); setBankStatus("Mengambil bahan dari Bank Short…");
    try {
      const supabase = supabaseClient();
      if (!supabase) throw new Error("Koneksi Supabase belum dikonfigurasi.");
      if (!item.background_path || !item.music_path) throw new Error("Draft belum memiliki background dan musik.");
      const [bg, music] = await Promise.all([
        supabase.storage.from("bank-short-assets").download(item.background_path),
        supabase.storage.from("bank-short-assets").download(item.music_path)
      ]);
      if (bg.error) throw bg.error;
      if (music.error) throw music.error;
      if (!bg.data || !music.data) throw new Error("File background atau musik tidak ditemukan.");
      setImportedBankItemId(item.id);
      setPlaylist(["Kehidupan", "Renungan", "Kata Bijak"].includes(item.category) ? item.category : "Kehidupan");
      setQuotes(item.quote_text || "");
      setBackgroundFile(new File([bg.data], item.background_name || item.background_path.split("/").pop() || "background.mp4", { type: bg.data.type || "video/mp4" }));
      setMusicFile(new File([music.data], item.music_name || item.music_path.split("/").pop() || "musik.mp3", { type: music.data.type || "audio/mpeg" }));
      setBankStatus("Bahan berhasil diambil. Durasi dan pengaturan editor tetap seperti semula. Draft Bank Short tidak dihapus.");
      setBankPickerOpen(false);
    } catch (error) {
      setBankStatus(error instanceof Error ? error.message : "Gagal mengambil draft Bank Short.");
    } finally { setBankImporting(false); }
  }

  async function createEditorThumbnail() {
    if (!quoteLines.length) { setThumbnailStatus("Masukkan teks kata bijak terlebih dahulu."); return; }
    setThumbnailGenerating(true); setThumbnailStatus("AI sedang membuat Thumbnail...");
    try {
      const supabase = supabaseClient();
      if (!supabase) throw new Error("Koneksi Supabase belum dikonfigurasi.");
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session?.access_token) throw new Error("Silakan masuk kembali.");
      const response = await fetch("/api/thumbnail", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + sessionData.session.access_token }, body: JSON.stringify({ text: quoteLines.join("\n"), title: quoteLines[0] || "Kubang Kata" }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "AI gagal membuat Thumbnail.");
      const binary = atob(result.image); const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "image/png" }); const url = URL.createObjectURL(blob);
      setEditorThumbnail(blob); setEditorThumbnailUrl(old => { if (old) URL.revokeObjectURL(old); return url; });
      setThumbnailStatus("Thumbnail berhasil dibuat. Thumbnail akan ikut disimpan bersama hasil editor.");
    } catch (error) { setThumbnailStatus(error instanceof Error ? error.message : "Gagal membuat Thumbnail."); }
    finally { setThumbnailGenerating(false); }
  }

  async function exportVideo() {
    if (!backgroundUrl || !musicUrl || quoteLines.length === 0) {
      setRenderStatus("Lengkapi teks, video background, dan musik terlebih dahulu.");
      return;
    }
    if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) {
      setRenderStatus("Browser ini belum mendukung perekaman video. Gunakan Chrome atau Edge versi terbaru.");
      return;
    }

    setRendering(true);
    setSavedShortId("");
    setSaveStatus("");
    setRenderProgress(0);
    setRenderStatus("Menyiapkan video dan audio...");
    if (downloadUrl) {
      URL.revokeObjectURL(downloadUrl);
      setDownloadUrl("");
    }

    let audioContext: AudioContext | null = null;
    let stream: MediaStream | null = null;
    let recordingWatchdog: number | null = null;
    try {
      const video = previewVideoRef.current;
      if (!video) throw new Error("Video background belum siap. Muat ulang halaman lalu coba lagi.");
      const audio = new Audio(musicUrl);
      audio.preload = "auto";
      audio.loop = true;

      video.pause();
      video.currentTime = 0;
      await new Promise<void>((resolve, reject) => {
        if (video.readyState >= 2) resolve();
        else {
          video.oncanplay = () => resolve();
          video.onerror = () => reject(new Error("Video background tidak dapat dibaca browser."));
        }
      });
      await video.play();

      audio.pause();
      audio.currentTime = 0;
      audio.loop = true;
      audioContext = new AudioContext();
      const audioSource = audioContext.createMediaElementSource(audio);
      const audioDestination = audioContext.createMediaStreamDestination();
      audioSource.connect(audioDestination);
      await audioContext.resume();

      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1920;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas tidak tersedia di browser ini.");

      stream = canvas.captureStream(30);
      audioDestination.stream.getAudioTracks().forEach((track) => stream?.addTrack(track));

      // Prefer native MP4 recording when the browser supports it.
      // This avoids loading FFmpeg WebAssembly for modern Chrome/Edge/Safari.
      const mimeType = [
        "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
        "video/mp4",
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
        "video/webm"
      ].find((type) => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw new Error("Format perekaman tidak didukung browser ini.");

      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5000000 });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      const stopped = new Promise<Blob>((resolve, reject) => {
        recorder.onerror = () => reject(new Error("Perekaman video gagal."));
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      });

      const drawText = (text: string, alpha: number) => {
        const maxWidth = 850;
        const words = text.split(/\s+/);
        const lines: string[] = [];
        let line = "";
        ctx.font = "600 68px Arial, sans-serif";
        words.forEach((word) => {
          const candidate = line ? line + " " + word : word;
          if (ctx.measureText(candidate).width > maxWidth && line) {
            lines.push(line);
            line = word;
          } else line = candidate;
        });
        if (line) lines.push(line);
        const lineHeight = 92;
        const startY = 960 - ((lines.length - 1) * lineHeight) / 2;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "600 68px Arial, sans-serif";
        ctx.shadowColor = "rgba(0,0,0,0.75)";
        ctx.shadowBlur = 22;
        ctx.shadowOffsetY = 5;
        ctx.fillStyle = "#ffffff";
        lines.forEach((item, index) => ctx.fillText(item, 540, startY + index * lineHeight, maxWidth));
        ctx.restore();
      };

      let startedAt = 0;
      const segmentDuration = targetDuration / quoteLines.length;
      let animationFrame = 0;
      let lastProgressUpdate = 0;
      const paint = (now: number) => {
        const elapsed = Math.min((now - startedAt) / 1000, targetDuration);
        const videoWidth = video.videoWidth || 1080;
        const videoHeight = video.videoHeight || 1920;
        const scale = Math.max(1080 / videoWidth, 1920 / videoHeight);
        const drawWidth = videoWidth * scale;
        const drawHeight = videoHeight * scale;
        ctx.fillStyle = "#000000";
        ctx.fillRect(0, 0, 1080, 1920);
        ctx.drawImage(video, (1080 - drawWidth) / 2, (1920 - drawHeight) / 2, drawWidth, drawHeight);
        const shade = ctx.createLinearGradient(0, 0, 0, 1920);
        shade.addColorStop(0, "rgba(0,0,0,0.18)");
        shade.addColorStop(0.35, "rgba(0,0,0,0.34)");
        shade.addColorStop(0.65, "rgba(0,0,0,0.34)");
        shade.addColorStop(1, "rgba(0,0,0,0.55)");
        ctx.fillStyle = shade;
        ctx.fillRect(0, 0, 1080, 1920);

        const quoteIndex = Math.min(Math.floor(elapsed / segmentDuration), quoteLines.length - 1);
        const withinSegment = (elapsed - quoteIndex * segmentDuration) / segmentDuration;
        const fade = Math.min(1, withinSegment * 5, (1 - withinSegment) * 5);
        drawText(quoteLines[quoteIndex], Math.max(0.15, fade));
        ctx.save();
        ctx.font = "600 30px Arial, sans-serif";
        ctx.fillStyle = "rgba(255,255,255,0.8)";
        ctx.textAlign = "center";
        ctx.fillText("KUBANG KATA", 540, 1780);
        ctx.restore();

        if (now - lastProgressUpdate > 300) {
          setRenderProgress(Math.min(35, Math.round((elapsed / targetDuration) * 35)));
          lastProgressUpdate = now;
        }
        if (elapsed < targetDuration) animationFrame = requestAnimationFrame(paint);
        else {
          cancelAnimationFrame(animationFrame);
          recorder.stop();
        }
      };

      recorder.start(1000);
      await audio.play();
      startedAt = performance.now();
      animationFrame = requestAnimationFrame(paint);
      setRenderStatus("Merekam video dan menyelaraskan musik...");
      // Pengaman: perekaman tetap dihentikan meskipun requestAnimationFrame browser tertunda.
      recordingWatchdog = window.setTimeout(() => {
        if (recorder.state === "recording") {
          cancelAnimationFrame(animationFrame);
          recorder.stop();
        }
      }, (targetDuration + 5) * 1000);
      const webmBlob = await stopped;
      if (recordingWatchdog !== null) {
        window.clearTimeout(recordingWatchdog);
        recordingWatchdog = null;
      }
      video.pause();
      audio.pause();
      audio.currentTime = 0;
      stream.getTracks().forEach((track) => track.stop());
      await audioContext.close();
      audioContext = null;

      if (!webmBlob.size) throw new Error("Hasil rekaman kosong. Periksa izin audio/video browser lalu coba lagi.");
      let mp4Blob: Blob;
      if (mimeType.startsWith("video/mp4")) {
        // Browser already produced MP4: keep it as-is and skip the slow conversion.
        setRenderStatus("Rekaman MP4 selesai. Menyiapkan file unduhan...");
        setRenderProgress(96);
        mp4Blob = new Blob([webmBlob], { type: "video/mp4" });
      } else {
        setRenderStatus("Mengubah hasil rekaman menjadi MP4. Memuat mesin konversi...");
        setRenderProgress(40);
        const { createFFmpeg, fetchFile } = await import("@ffmpeg/ffmpeg");
        const ffmpegMessages: string[] = [];
        const ffmpeg = createFFmpeg({
          log: true,
          logger: ({ type, message }: { type: string; message: string }) => {
            if (type === "fferr" || /error|invalid|failed|not found/i.test(message)) {
              ffmpegMessages.push(message);
              if (ffmpegMessages.length > 12) ffmpegMessages.shift();
            }
          },
          progress: ({ ratio }: { ratio: number }) => {
            if (Number.isFinite(ratio)) {
              setRenderProgress(55 + Math.min(1, Math.max(0, ratio)) * 40);
            }
          },
          mainName: "main",
          corePath: "https://unpkg.com/@ffmpeg/core-st@0.11.1/dist/ffmpeg-core.js"
        });
        try {
          setRenderStatus("Menyiapkan mesin konversi MP4...");
          await ffmpeg.load();
          setRenderProgress(55);
          setRenderStatus("Mengonversi video ke MP4...");
          ffmpeg.FS("writeFile", "recording.webm", await fetchFile(webmBlob));
          await ffmpeg.run(
            "-y",
            "-i", "recording.webm",
            "-t", String(targetDuration),
            "-c:v", "libx264",
            "-preset", "ultrafast",
            "-pix_fmt", "yuv420p",
            "-c:a", "aac",
            "-b:a", "192k",
            "-movflags", "+faststart",
            "kubang-kata.mp4"
          );
          setRenderProgress(95);
          let mp4Data: Uint8Array;
          try {
            mp4Data = ffmpeg.FS("readFile", "kubang-kata.mp4");
          } catch {
            const detail = ffmpegMessages.slice(-6).join(" | ");
            throw new Error(detail
              ? "FFmpeg tidak menghasilkan MP4: " + detail
              : "FFmpeg selesai tanpa menghasilkan file MP4. File rekaman sumber: " + Math.round(webmBlob.size / 1024) + " KB.");
          }
          if (!mp4Data.length) throw new Error("File MP4 hasil konversi kosong.");
          mp4Blob = new Blob([new Uint8Array(mp4Data).buffer as ArrayBuffer], { type: "video/mp4" });
        } finally {
          ffmpeg.exit();
        }
      }
      setDownloadUrl(URL.createObjectURL(mp4Blob));
      setRenderProgress(100);
      setRenderStatus("Selesai. Video MP4 siap diunduh.");
      // Simpan hasil MP4 ke Supabase agar otomatis muncul di Daftar Short.
      setSaveStatus("Menyimpan video ke Daftar Short...");
      try {
        const supabase = supabaseClient();
        if (!supabase) throw new Error("Koneksi Supabase belum dikonfigurasi.");
        const { data: authData, error: authError } = await supabase.auth.getUser();
        if (authError || !authData.user) {
          throw new Error("Silakan masuk melalui dashboard terlebih dahulu, lalu buat video kembali agar tersimpan.");
        }
        const userId = authData.user.id;
        const { data: sessionData } = await supabase.auth.getSession();
        const accessToken = sessionData.session?.access_token;
        if (!accessToken) throw new Error("Sesi login tidak ditemukan. Silakan masuk kembali.");

        setSaveStatus("Membuat judul, deskripsi, hashtag, dan tag dengan AI...");
        const metadataResponse = await fetch("/api/short-metadata", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: "Bearer " + accessToken
          },
          body: JSON.stringify({
            text: quoteLines.join("\n"),
            title: quoteLines[0] || "Kubang Kata"
          })
        });
        const metadata = await metadataResponse.json();
        if (!metadataResponse.ok) {
          throw new Error(metadata.error || "AI gagal membuat metadata video.");
        }

        setSaveStatus("Metadata selesai. Menyimpan video dan detail ke Daftar Short...");
        const filePath = `${userId}/${crypto.randomUUID()}.mp4`;
        const { error: uploadError } = await supabase.storage.from("short-videos").upload(filePath, mp4Blob, {
          contentType: "video/mp4",
          cacheControl: "3600",
          upsert: false
        });
        if (uploadError) throw uploadError;
        const { data: row, error: insertError } = await supabase.from("shorts").insert({
          user_id: userId,
          title: metadata.title,
          stage: "Siap Upload",
          video_url: filePath,
          description: metadata.description,
          notes: quoteLines.join("\n"),
          hashtags: metadata.hashtags,
          tags: metadata.tags,
          playlist,
          editor_source: "editor"
        }).select("id").single();
        if (insertError) {
          await supabase.storage.from("short-videos").remove([filePath]);
          throw insertError;
        }
        setSavedShortId(row.id);
        let thumbnailWarning = "";
        if (editorThumbnail) {
          const thumbnailPath = `${userId}/${row.id}-${crypto.randomUUID()}.png`;
          const { error: thumbnailUploadError } = await supabase.storage.from("short-thumbnails").upload(thumbnailPath, editorThumbnail, { contentType: "image/png", cacheControl: "3600", upsert: false });
          if (thumbnailUploadError) thumbnailWarning = "Thumbnail gagal disimpan: " + thumbnailUploadError.message;
          else {
            const { error: thumbnailUpdateError } = await supabase.from("shorts").update({ thumbnail_url: thumbnailPath }).eq("id", row.id);
            if (thumbnailUpdateError) { await supabase.storage.from("short-thumbnails").remove([thumbnailPath]); thumbnailWarning = "Thumbnail gagal ditautkan: " + thumbnailUpdateError.message; }
          }
        }
        let backgroundAssetWarning = "";
        if (backgroundFile) {
          const safeBackgroundName = backgroundFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
          const backgroundPath = `${userId}/${row.id}-${crypto.randomUUID()}-${safeBackgroundName}`;
          const { error: backgroundUploadError } = await supabase.storage.from("bank-short-assets").upload(backgroundPath, backgroundFile, {
            contentType: backgroundFile.type || "video/mp4",
            cacheControl: "3600",
            upsert: false
          });
          if (backgroundUploadError) {
            backgroundAssetWarning = "Background video gagal disimpan: " + backgroundUploadError.message;
          } else {
            const { error: backgroundRecordError } = await supabase.from("assets").insert({
              user_id: userId, short_id: row.id, asset_type: "background_video",
              name: backgroundFile.name, file_url: backgroundPath
            });
            if (backgroundRecordError) {
              await supabase.storage.from("bank-short-assets").remove([backgroundPath]);
              backgroundAssetWarning = "Background video gagal ditautkan: " + backgroundRecordError.message;
            }
          }
        }
        let audioAssetWarning = "";
        if (musicFile) {
          const safeMusicName = musicFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
          const audioPath = `${userId}/${row.id}-${crypto.randomUUID()}-${safeMusicName}`;
          const { error: audioUploadError } = await supabase.storage.from("bank-short-assets").upload(audioPath, musicFile, {
            contentType: musicFile.type || "audio/mpeg",
            cacheControl: "3600",
            upsert: false
          });
          if (audioUploadError) {
            audioAssetWarning = "MP3 asli gagal disimpan: " + audioUploadError.message;
          } else {
            const { error: audioRecordError } = await supabase.from("assets").insert({
              user_id: userId,
              short_id: row.id,
              asset_type: "audio",
              name: musicFile.name,
              file_url: audioPath
            });
            if (audioRecordError) {
              await supabase.storage.from("bank-short-assets").remove([audioPath]);
              audioAssetWarning = "MP3 asli gagal ditautkan: " + audioRecordError.message;
            }
          }
        }
        setSaveStatus([thumbnailWarning, backgroundAssetWarning, audioAssetWarning].filter(Boolean).join(" ") || "Selesai! MP4, detail, background video, dan musik latar tersimpan di Short baru.");
        // Hapus draft asal hanya setelah baris Short berhasil dibuat.
        // Kegagalan penghapusan tidak boleh membatalkan hasil MP4 yang sudah tersimpan.
        if (importedBankItemId) {
          try {
            const { data: deletedItem, error: deleteError } = await supabase
              .from("bank_short_items")
              .delete()
              .eq("id", importedBankItemId)
              .select("id")
              .maybeSingle();
            if (deleteError) throw deleteError;
            if (!deletedItem) {
              setSaveStatus("Video berhasil tersimpan di Daftar Short, tetapi draft asal tidak terhapus. Draft tetap aman di Bank Short.");
            } else {
              setBankItems((items) => items.filter((item) => item.id !== importedBankItemId));
              setSaveStatus("Selesai! MP4 tersimpan di Daftar Short dan draft asal berhasil dihapus dari Bank Short.");
            }
          } catch (deleteError) {
            const deleteMessage = deleteError instanceof Error ? deleteError.message : "Penghapusan draft gagal.";
            setSaveStatus("Video berhasil tersimpan di Daftar Short, tetapi draft asal tetap tersimpan di Bank Short. " + deleteMessage);
          } finally {
            setImportedBankItemId("");
          }
        }
        if (audioAssetWarning) {
          setSaveStatus("MP4 tersimpan di Short baru, tetapi Render Teks ke Video belum bisa memakai MP3 asli. " + audioAssetWarning);
        }
      } catch (saveError) {
        const message = saveError instanceof Error ? saveError.message : "Gagal menyimpan video ke Supabase.";
        setSaveStatus("GAGAL — MP4 sudah siap diunduh, tetapi belum masuk Daftar Short. " + message);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Terjadi kesalahan saat membuat video.";
      setRenderStatus("Render gagal: " + message);
    } finally {
      if (recordingWatchdog !== null) window.clearTimeout(recordingWatchdog);
      if (stream) stream.getTracks().forEach((track) => track.stop());
      if (audioContext && audioContext.state !== "closed") await audioContext.close();
      setRendering(false);
    }
  }

  return (
    <main className="editorShell">
      <header className="editorHeader">
        <div>
          <Link href="/" className="editorBack">← Kembali ke dashboard</Link>
          <div className="eyebrow">KUBANG KATA · VIDEO CREATOR</div>
          <h1>Buat Video Kata Bijak</h1>
          <p className="sub">Masukkan teks, video background, dan musik pilihan Anda.</p>
        </div>
        <span className="editorFormat">YOUTUBE SHORTS · 9:16</span>
      </header>

      <section className="panel editorPanel" style={{ marginBottom: 18 }}>
        <div className="panelHead">
          <div><h2>Ambil bahan dari Bank Short</h2><p>Pilih draft untuk mengisi teks, background, dan musik. Draft asli tetap tersimpan.</p></div>
          <button type="button" className="shortsButton secondary" onClick={openBankPicker} disabled={bankLoading || bankImporting}>{bankLoading ? "Memuat…" : "Pilih dari Bank Short"}</button>
        </div>
        {bankStatus && <p className="editorHint" role="status">{bankStatus}</p>}
        {bankPickerOpen && <div style={{ marginTop: 12, border: "1px solid rgba(128,128,128,.3)", borderRadius: 12, padding: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}><strong>Draft Bank Short</strong><button type="button" className="shortsButton secondary" onClick={() => setBankPickerOpen(false)} disabled={bankImporting}>Tutup</button></div>
          {bankLoading ? <p>Memuat daftar draft…</p> : bankItems.length === 0 ? <p className="editorHint">Tidak ada draft tersedia.</p> : <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
            {bankItems.map((item) => <div key={item.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: 12, borderRadius: 10, background: "rgba(128,128,128,.08)" }}>
              <div style={{ minWidth: 0 }}><strong>{item.title || item.quote_text.split("\n")[0] || "Draft tanpa judul"}</strong><p className="editorHint" style={{ margin: "4px 0 0" }}>{item.category} · {item.background_path && item.music_path ? "Background & musik tersedia" : "Bahan belum lengkap"}</p></div>
              <button type="button" className="primaryButton" onClick={() => importBankItem(item)} disabled={bankImporting || !item.background_path || !item.music_path}>{bankImporting ? "Mengambil…" : "Ambil"}</button>
            </div>)}
          </div>}
        </div>}
      </section>
      <div className="editorGrid">
        <section className="panel editorPanel">
          <div className="panelHead">
            <div>
              <h2>1. Teks kata bijak</h2>
              <p>Satu baris untuk setiap tampilan teks.</p>
            </div>
          </div>
          <div className="formGrid editorForm">
            <label className="wide">Daftar kata bijak
              <textarea
                value={quotes}
                onChange={(event) => { setImportedBankItemId(""); setQuotes(event.target.value); }}
                placeholder={"Jangan takut berjalan pelan, takutlah jika berhenti melangkah.\nKetenangan datang saat kita berhenti membandingkan diri.\nHidup tidak harus sempurna untuk tetap bermakna."}
                style={{ minHeight: 220, lineHeight: 1.7 }}
              />
            </label>
          </div>
          <p className="editorHint">{quoteLines.length} baris teks terdeteksi.</p>

          <div className="panelHead" style={{ marginTop: 25 }}>
            <div>
              <h2>2. Background video</h2>
              <p>Unggah satu klip dari Google Flow. Video akan diulang otomatis.</p>
            </div>
          </div>
          <div className="formGrid editorForm">
            <label className="wide">Pilih video background (MP4, WebM, atau MOV)
              <input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={(event) => { setImportedBankItemId(""); setBackgroundFile(event.target.files?.[0] || null); }} />
            </label>
            <label>Durasi klip background (detik)
              <input type="number" min="1" max="120" value={backgroundDuration} onChange={(event) => setBackgroundDuration(Math.max(1, Number(event.target.value) || 1))} />
            </label>
            <label>Durasi video akhir
              <select value={targetDuration} onChange={(event) => setTargetDuration(Number(event.target.value))}>
                <option value="30">30 detik</option>
                <option value="60">60 detik</option>
                <option value="90">90 detik</option>
                <option value="180">3 menit</option>
              </select>
            </label>
          </div>
          <p className="editorHint">
            {backgroundFile
              ? `Dipilih: ${backgroundFile.name}. Background diulang ${loopCount} kali; putaran terakhir dipotong agar tepat ${targetDuration} detik.`
              : "Belum ada background dipilih."}
          </p>

          <div className="panelHead" style={{ marginTop: 25 }}>
            <div>
              <h2>3. Thumbnail</h2><p>Buat Thumbnail AI 9:16 dari kata bijak yang dimasukkan.</p>
            </div>
          </div>
          <div className="thumbnailTools" style={{ marginBottom: 18 }}><div><b>{editorThumbnail ? "Thumbnail siap disimpan" : "Thumbnail belum dibuat"}</b><small>Thumbnail AI akan disimpan bersama MP4 di menu Short baru.</small></div><button type="button" className="shortsButton secondary" onClick={createEditorThumbnail} disabled={thumbnailGenerating || quoteLines.length === 0}>{thumbnailGenerating ? "Membuat Thumbnail…" : editorThumbnail ? "Buat Ulang Thumbnail" : "✨ Buat Thumbnail AI"}</button></div>
          {thumbnailStatus && <p className="editorHint" role="status">{thumbnailStatus}</p>}
          {editorThumbnailUrl && <img src={editorThumbnailUrl} alt="Preview Thumbnail AI" style={{ display: "block", width: "min(100%, 220px)", aspectRatio: "9 / 16", objectFit: "cover", borderRadius: 12, marginBottom: 18 }} />}
          <div className="panelHead" style={{ marginTop: 25 }}>
            <div>
              <h2>4. Musik latar</h2>
              <p>Gunakan musik sendiri agar sesuai dengan suasana kata bijak.</p>
            </div>
          </div>
          <div className="formGrid editorForm">
            <label className="wide">Pilih file musik (MP3, WAV, atau M4A)
              <input type="file" accept="audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/aac,.mp3,.wav,.m4a,.aac" onChange={(event) => { setImportedBankItemId(""); setMusicFile(event.target.files?.[0] || null); }} />
            </label>
          </div>
          <p className="editorHint">{musicFile ? `Musik dipilih: ${musicFile.name}` : "Belum ada musik dipilih."}</p>
          {musicUrl && <audio ref={audioRef} controls preload="metadata" src={musicUrl} style={{ width: "100%", marginTop: 8 }} />}
        </section>

        <section className="panel editorPanel previewPanel">
          <div className="panelHead">
            <div>
              <h2>Pratinjau</h2>
              <p>Contoh tampilan video vertikal.</p>
            </div>
          </div>
          <div className="shortPreview quotePreview">
            {backgroundUrl ? (
              <video
                ref={previewVideoRef}
                src={backgroundUrl}
                autoPlay loop muted playsInline
                onLoadedMetadata={(event) => {
                  const actualDuration = event.currentTarget.duration;
                  if (Number.isFinite(actualDuration) && actualDuration > 0) setBackgroundDuration(Math.round(actualDuration * 10) / 10);
                }}
              />
            ) : (
              <div className="previewEmpty"><span>▶</span><b>Pratinjau background</b><small>Unggah video untuk melihat looping.</small></div>
            )}
            <div className="quotePreviewText">{quoteLines[0] || "Kata bijak pertama akan tampil di sini."}</div>
            <span className="quotePreviewBrand">KUBANG KATA</span>
          </div>
          <div className="fileSelected">
            {backgroundFile ? `Durasi akhir ${targetDuration} detik · ${loopCount} kali pengulangan.` : "Pilih satu video background untuk melihat pratinjau."}
          </div>
          <div className="exportResult">
            <b>Pengaturan video</b>
            <small>Video vertikal 9:16. Setiap baris kata bijak tampil bergantian dengan musik pilihan Anda.</small>
          </div>
          <button
            type="button"
            onClick={exportVideo}
            disabled={rendering || !backgroundFile || !musicFile || quoteLines.length === 0}
            className="primaryButton"
            style={{ width: "100%", marginTop: 18, opacity: rendering || !backgroundFile || !musicFile || quoteLines.length === 0 ? 0.55 : 1, cursor: rendering ? "wait" : "pointer" }}
          >
            {rendering ? "Sedang membuat video..." : "Buat & Unduh MP4"}
          </button>
          {rendering && (
            <div style={{ marginTop: 14 }}>
              <div style={{ height: 8, background: "rgba(128,128,128,.2)", borderRadius: 20, overflow: "hidden" }}>
                <div style={{ width: `${renderProgress}%`, height: "100%", background: "#16a34a", transition: "width .2s" }} />
              </div>
              <small className="editorHint">{renderProgress}%</small>
            </div>
          )}
          {renderStatus && <p className="editorHint" role="status" style={{ marginTop: 14 }}>{renderStatus}</p>}
          {saveStatus && <div role="status" aria-live="polite" style={{ marginTop: 14, padding: 14, borderRadius: 12, border: `1px solid ${savedShortId ? "#16a34a" : saveStatus.startsWith("GAGAL") ? "#dc2626" : "rgba(128,128,128,.35)"}`, background: savedShortId ? "rgba(22,163,74,.10)" : saveStatus.startsWith("GAGAL") ? "rgba(220,38,38,.08)" : "rgba(128,128,128,.08)", color: "inherit", lineHeight: 1.6 }}><strong style={{ display: "block", marginBottom: 4 }}>{savedShortId ? "✓ Tersimpan di Daftar Short" : saveStatus.startsWith("GAGAL") ? "Penyimpanan gagal" : "Status penyimpanan"}</strong><span>{saveStatus}</span></div>}
          {savedShortId && <Link href="/short-baru" className="primaryButton" style={{ display: "block", textAlign: "center", marginTop: 10, textDecoration: "none" }}>Buka Short baru</Link>}
          {downloadUrl && (
            <a href={downloadUrl} download="kubang-kata.mp4" className="primaryButton" style={{ display: "block", textAlign: "center", marginTop: 12, textDecoration: "none" }}>
              Unduh Video MP4
            </a>
          )}
        </section>
      </div>
      <p className="editorFootnote">Render dilakukan langsung di browser. Tidak menggunakan API video berbayar.</p>
    </main>
  );
}
