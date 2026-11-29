"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

export default function EditorPage() {
  const [quotes, setQuotes] = useState("");
  const [backgroundFile, setBackgroundFile] = useState<File | null>(null);
  const [backgroundUrl, setBackgroundUrl] = useState("");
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
          <p className="sub">Masukkan teks dan satu video background. Background akan diulang otomatis mengikuti durasi akhir.</p>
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
              <p>Unggah satu klip dari Google Flow, idealnya 10 detik dan vertikal 9:16.</p>
            </div>
          </div>
          <div className="formGrid editorForm">
            <label className="wide">Pilih video background (MP4 atau WebM)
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
            <b>Pengaturan looping</b>
            <small>Satu video background akan diputar berulang sampai durasi akhir yang dipilih. Ekspor MP4 final, animasi teks, dan musik akan menjadi tahap berikutnya.</small>
          </div>
        </section>
      </div>
      <p className="editorFootnote">Pratinjau looping berjalan langsung di browser. Tidak menggunakan API video berbayar.</p>
    </main>
  );
}
