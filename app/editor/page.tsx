"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

export default function EditorPage() {
  const [quotes, setQuotes] = useState("");
  const [backgroundFile, setBackgroundFile] = useState<File | null>(null);
  const [musicFile, setMusicFile] = useState<File | null>(null);
  const [backgroundUrl, setBackgroundUrl] = useState("");
  const [musicUrl, setMusicUrl] = useState("");
  const [backgroundDuration, setBackgroundDuration] = useState(10);
  const [targetDuration, setTargetDuration] = useState(30);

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

  const quoteLines = useMemo(
    () => quotes.split("\n").map((line) => line.trim()).filter(Boolean),
    [quotes]
  );
  const loopCount = backgroundDuration > 0 ? Math.ceil(targetDuration / backgroundDuration) : 0;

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
                onChange={(event) => setQuotes(event.target.value)}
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
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                onChange={(event) => setBackgroundFile(event.target.files?.[0] || null)}
              />
            </label>
            <label>Durasi klip background (detik)
              <input
                type="number"
                min="1"
                max="120"
                value={backgroundDuration}
                onChange={(event) => setBackgroundDuration(Math.max(1, Number(event.target.value) || 1))}
              />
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
              <h2>3. Musik latar</h2>
              <p>Gunakan musik sendiri agar sesuai dengan suasana kata bijak.</p>
            </div>
          </div>
          <div className="formGrid editorForm">
            <label className="wide">Pilih file musik (MP3, WAV, atau M4A)
              <input
                type="file"
                accept="audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/aac,.mp3,.wav,.m4a,.aac"
                onChange={(event) => setMusicFile(event.target.files?.[0] || null)}
              />
            </label>
          </div>
          <p className="editorHint">
            {musicFile ? `Musik dipilih: ${musicFile.name}` : "Belum ada musik dipilih."}
          </p>
          {musicUrl && (
            <audio controls preload="metadata" src={musicUrl} style={{ width: "100%", marginTop: 8 }} />
          )}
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
                src={backgroundUrl}
                autoPlay
                loop
                muted
                playsInline
                onLoadedMetadata={(event) => {
                  const actualDuration = event.currentTarget.duration;
                  if (Number.isFinite(actualDuration) && actualDuration > 0) {
                    setBackgroundDuration(Math.round(actualDuration * 10) / 10);
                  }
                }}
              />
            ) : (
              <div className="previewEmpty">
                <span>▶</span>
                <b>Pratinjau background</b>
                <small>Unggah video untuk melihat looping.</small>
              </div>
            )}
            <div className="quotePreviewText">{quoteLines[0] || "Kata bijak pertama akan tampil di sini."}</div>
            <span className="quotePreviewBrand">KUBANG KATA</span>
          </div>
          <div className="fileSelected">
            {backgroundFile
              ? `Durasi akhir ${targetDuration} detik · ${loopCount} kali pengulangan.`
              : "Pilih satu video background untuk melihat pratinjau."}
          </div>
          <div className="exportResult">
            <b>Pengaturan video</b>
            <small>Background akan diulang sampai durasi akhir. File musik yang Anda pilih akan digunakan sebagai audio video saat fitur ekspor MP4 diaktifkan.</small>
          </div>
        </section>
      </div>
      <p className="editorFootnote">Pratinjau berjalan langsung di browser. Tidak menggunakan API video berbayar.</p>
    </main>
  );
}
