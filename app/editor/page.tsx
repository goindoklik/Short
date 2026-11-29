"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

type VideoModel = { id: string; name: string; raw: unknown };
type EstimateResult = { payload: any; perVideo?: number; currency?: string };

function findEstimatedAmount(value: any, depth = 0): number | undefined {
  if (!value || typeof value !== "object" || depth > 4) return undefined;
  const preferred = ["estimated_idr", "cost_idr", "price_idr", "total_idr", "amount_idr", "charged_idr", "estimate_idr"];
  for (const key of preferred) {
    const candidate = value[key];
    if (typeof candidate === "number" && Number.isFinite(candidate)) return candidate;
    if (typeof candidate === "string" && candidate.trim() && Number.isFinite(Number(candidate))) return Number(candidate);
  }
  for (const key of ["estimate", "data", "result", "pricing", "cost", "price"]) {
    const nested = value[key];
    if (nested && typeof nested === "object") {
      const found = findEstimatedAmount(nested, depth + 1);
      if (found !== undefined) return found;
    }
  }
  return undefined;
}

function formatRupiah(value: number): string {
  return "Rp " + new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(value);
}

function describeApiError(payload: any, status: number): string {
  const error = payload?.error;
  if (typeof error === "string") return error;
  if (error && typeof error === "object") {
    const message = error.message || error.reason || error.detail || error.code;
    if (message) return String(message);
    return JSON.stringify(error);
  }
  if (payload?.message) return String(payload.message);
  if (payload?.detail) return String(payload.detail);
  return "Permintaan gagal (HTTP " + status + "). Respons: " + JSON.stringify(payload).slice(0, 500);
}
function extractModels(payload: any): VideoModel[] {
  const list = Array.isArray(payload) ? payload :
    Array.isArray(payload?.models) ? payload.models :
    Array.isArray(payload?.data) ? payload.data :
    Array.isArray(payload?.items) ? payload.items : [];
  return list.map((item: any) => {
    const id = String(item?.id ?? item?.model ?? item?.model_id ?? "");
    const name = String(item?.name ?? item?.display_name ?? item?.title ?? id);
    return { id, name, raw: item };
  }).filter((item: VideoModel) => item.id);
}

export default function EditorPage() {
  const [quotes, setQuotes] = useState("");
  const [backgroundFile, setBackgroundFile] = useState<File | null>(null);
  const [backgroundUrl, setBackgroundUrl] = useState("");
  const [backgroundDuration, setBackgroundDuration] = useState(10);
  const [targetDuration, setTargetDuration] = useState(30);

  useEffect(() => {
    if (!backgroundFile) { setBackgroundUrl(""); return; }
    const url = URL.createObjectURL(backgroundFile);
    setBackgroundUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [backgroundFile]);

  const loopCount = backgroundDuration > 0 ? Math.ceil(targetDuration / backgroundDuration) : 0;
  const [models, setModels] = useState<VideoModel[]>([]);
  const [selectedModel, setSelectedModel] = useState("");
  const [connection, setConnection] = useState<"idle" | "loading" | "ok" | "error">("idle");
  const [message, setMessage] = useState("Masukkan kata-kata bijak, satu baris untuk setiap tampilan.");
  const [rawModels, setRawModels] = useState("");
  const [duration, setDuration] = useState("5");
  const [resolution, setResolution] = useState("480p");
  const [estimating, setEstimating] = useState(false);
  const [estimate, setEstimate] = useState<EstimateResult | null>(null);
  const [estimateMessage, setEstimateMessage] = useState("");

  const quoteLines = useMemo(
    () => quotes.split("\n").map(line => line.trim()).filter(Boolean),
    [quotes]
  );

  async function checkConnection() {
    setConnection("loading");
    setMessage("Menghubungkan ke AI Era Studio API…");
    setModels([]);
    setRawModels("");
    try {
      const balanceResponse = await fetch("/api/aiera/balance", { cache: "no-store" });
      const balancePayload = await balanceResponse.json();
      if (!balanceResponse.ok) {
        throw new Error("Pemeriksaan API Key/saldo gagal: " + describeApiError(balancePayload, balanceResponse.status));
      }
      const balanceValue = balancePayload?.balance_idr ?? balancePayload?.balance ?? balancePayload?.available_idr;
      const balanceText = typeof balanceValue === "number" ? " Saldo AI Era: Rp " + new Intl.NumberFormat("id-ID").format(balanceValue) + "." : "";

      const response = await fetch("/api/aiera/models?kind=video", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error("API Key diterima, tetapi daftar model video gagal: " + describeApiError(payload, response.status));
      }
      const found = extractModels(payload);
      setModels(found);
      setRawModels(JSON.stringify(payload, null, 2));
      setSelectedModel(found.find(model => model.id === "wan-3")?.id || found[0]?.id || "");
      setConnection("ok");
      setMessage(found.length
        ? "API Key valid." + balanceText + " " + found.length + " model video tersedia."
        : "API Key valid." + balanceText + " Namun format daftar model belum dikenali. Respons API ditampilkan untuk pemeriksaan.");
    } catch (error) {
      setConnection("error");
      setMessage(error instanceof Error ? error.message : JSON.stringify(error));
    }
  }

  async function checkEstimate() {
    if (!quoteLines.length) {
      setEstimateMessage("Masukkan minimal satu baris kata bijak terlebih dahulu.");
      return;
    }
    if (!selectedModel) {
      setEstimateMessage("Pilih model video terlebih dahulu.");
      return;
    }
    setEstimating(true);
    setEstimate(null);
    setEstimateMessage("Menghitung estimasi biaya dari AI Era…");
    const quote = quoteLines[0];
    const prompt = "Create a cinematic vertical 9:16 moving video background inspired by this quote: " + quote + ". Show a visually rich, naturally moving environment with clear physical motion such as flowing water, moving clouds, wind-blown leaves, ocean waves, rain, or passing light. No text, no captions, no logos, no talking people, no lip sync, no static image, and no camera-only zoom or pan. Beautiful atmospheric cinematic composition suitable behind inspirational quote text. The background must contain visible subject motion throughout the clip.";
    try {
      const response = await fetch("/api/aiera/estimate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ model: selectedModel, prompt, duration: Number(duration), resolution, aspect: "9:16", sound: false }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(describeApiError(payload, response.status));
      const amount = findEstimatedAmount(payload);
      setEstimate({ payload, perVideo: amount, currency: "IDR" });
      setEstimateMessage(amount !== undefined
        ? "Estimasi berhasil dihitung. Ini belum membuat video dan belum memotong saldo."
        : "Estimasi diterima. Rincian biaya dari AI Era ditampilkan di bawah.");
    } catch (error) {
      setEstimateMessage(error instanceof Error ? error.message : "Gagal menghitung estimasi biaya.");
    } finally {
      setEstimating(false);
    }
  }

  return (
    <main className="editorShell">
      <header className="editorHeader">
        <div>
          <Link href="/" className="editorBack">← Kembali ke dashboard</Link>
          <div className="eyebrow">KUBANG KATA · VIDEO CREATOR</div>
          <h1>Buat Video Kata Bijak</h1>
          <p className="sub">Gunakan satu background video, lalu ulang otomatis sesuai durasi konten.</p>
        </div>
        <span className="editorFormat">YOUTUBE SHORTS · 9:16</span>
      </header>

      <div className="editorGrid">
        <section className="panel editorPanel">
          <div className="panelHead">
            <div><h2>1. Teks kata bijak</h2><p>Satu baris untuk setiap tampilan teks.</p></div>
          </div>
          <div className="formGrid editorForm">
            <label className="wide">Daftar kata bijak
              <textarea
                value={quotes}
                onChange={event => setQuotes(event.target.value)}
                placeholder={"Jangan takut berjalan pelan, takutlah jika berhenti melangkah.\nKetenangan datang saat kita berhenti membandingkan diri.\nHidup tidak harus sempurna untuk tetap bermakna."}
                style={{ minHeight: 220, lineHeight: 1.7 }}
              />
            </label>
          </div>
          <p className="editorHint">{quoteLines.length} baris teks terdeteksi. Satu background akan dipakai berulang untuk seluruh video.</p>\n\n          <div className="panelHead" style={{ marginTop: 25 }}>\n            <div><h2>2. Background video</h2><p>Unggah satu klip dari Google Flow, idealnya 10 detik dan vertikal 9:16.</p></div>\n          </div>\n          <div className="formGrid editorForm">\n            <label className="wide">Pilih video background (MP4 atau WebM)\n              <input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={event => { const file = event.target.files?.[0] || null; setBackgroundFile(file); }} />\n            </label>\n            <label>Durasi klip background (detik)\n              <input type="number" min="1" max="120" value={backgroundDuration} onChange={event => setBackgroundDuration(Math.max(1, Number(event.target.value) || 1))} />\n            </label>\n            <label>Durasi video akhir (detik)\n              <select value={targetDuration} onChange={event => setTargetDuration(Number(event.target.value))}>\n                <option value="30">30 detik</option><option value="60">60 detik</option><option value="90">90 detik</option><option value="180">3 menit</option>\n              </select>\n            </label>\n          </div>\n          <p className="editorHint">{backgroundFile ? `File: ${backgroundFile.name}. Klip akan diulang ${loopCount} kali (putaran terakhir dipotong agar pas ${targetDuration} detik).` : "Belum ada background dipilih. Setelah memilih video, pratinjau akan mengulang otomatis."}</p>

          <div className="panelHead" style={{ marginTop: 25 }}>
            <div><h2>2. Hubungkan AI Era</h2><p>Memeriksa API Key yang disimpan sebagai Cloudflare Secret.</p></div>
            <span className={"status " + (connection === "ok" ? "connected" : connection === "error" ? "failed" : "")}>
              {connection === "ok" ? "Terhubung" : connection === "loading" ? "Memeriksa…" : connection === "error" ? "Gagal" : "Belum diperiksa"}
            </span>
          </div>
          <button className="primary renderButton" onClick={checkConnection} disabled={connection === "loading"}>
            {connection === "loading" ? "Memeriksa koneksi…" : "Periksa koneksi AI Era"}
          </button>
          <p className="editorMessage">{message}</p>

          {models.length > 0 && (
            <div className="formGrid editorForm">
              <label className="wide">Model video yang tersedia
                <select value={selectedModel} onChange={event => setSelectedModel(event.target.value)}>
                  {models.map(model => <option key={model.id} value={model.id}>{model.name} ({model.id})</option>)}
                </select>
              </label>
            </div>
          )}
          {models.length > 0 && (
            <div className="formGrid editorForm" style={{ marginTop: 14 }}>
              <label>Durasi video
                <select value={duration} onChange={event => setDuration(event.target.value)}>
                  <option value="5">5 detik</option>
                  <option value="8">8 detik</option>
                  <option value="10">10 detik</option>
                </select>
              </label>
              <label>Resolusi
                <select value={resolution} onChange={event => setResolution(event.target.value)}>
                  <option value="480p">480p (lebih hemat)</option>
                  <option value="720p">720p</option>
                  <option value="1080p">1080p</option>
                </select>
              </label>
              <div className="wide">
                <button className="primary renderButton" onClick={checkEstimate} disabled={estimating || connection !== "ok" || !selectedModel}>
                  {estimating ? "Menghitung biaya…" : "Hitung estimasi biaya"}
                </button>
                <p className="editorMessage">{estimateMessage}</p>
                {estimate && (
                  <div className="exportResult" style={{ marginTop: 12 }}>
                    <b>Hasil estimasi AI Era</b>
                    {estimate.perVideo !== undefined && <small>Biaya perkiraan untuk 1 video: <strong>{formatRupiah(estimate.perVideo)}</strong><br />Perkiraan {quoteLines.length} video: <strong>{formatRupiah(estimate.perVideo * quoteLines.length)}</strong></small>}
                    <small>Rincian respons API:</small>
                    <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: 11, margin: 0 }}>{JSON.stringify(estimate.payload, null, 2)}</pre>
                    <small>Belum ada video yang dibuat dan saldo belum dipotong.</small>
                  </div>
                )}
              </div>
            </div>
          )}
          {rawModels && models.length === 0 && (
            <details className="editorMessage">
              <summary>Lihat respons daftar model</summary>
              <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: 10 }}>{rawModels}</pre>
            </details>
          )}
        </section>

        <section className="panel editorPanel previewPanel">
          <div className="panelHead">
            <div><h2>Pratinjau teks</h2><p>Contoh tampilan kutipan pada video vertikal.</p></div>
          </div>
          <div className="shortPreview quotePreview">
            {backgroundUrl ? <video src={backgroundUrl} autoPlay loop muted playsInline onLoadedMetadata={event => { const d = event.currentTarget.duration; if (Number.isFinite(d) && d > 0) setBackgroundDuration(Math.round(d * 10) / 10); }} /> : null}
            <div className="quotePreviewText">{quoteLines[0] || "Kata bijak pertama akan tampil di sini."}</div>
            <span className="quotePreviewBrand">KUBANG KATA</span>
          </div>
          <div className="fileSelected">
            {quoteLines.length
              ? (backgroundFile ? `Satu background akan di-loop untuk durasi ${targetDuration} detik.` : "Pilih satu video background untuk pratinjau looping.")
              : "Belum ada teks yang dimasukkan."}
          </div>
          <div className="exportResult">
            <b>Sistem background looping</b>
            <small>Pratinjau ini memutar satu klip berulang. Tahap ekspor MP4 final yang menggabungkan background, teks, dan musik belum tersedia di editor saat ini.</small>
          </div>
        </section>
      </div>
      <p className="editorFootnote">API Key tetap berada di server Cloudflare dan tidak dikirim ke browser. Pratinjau looping berjalan lokal di browser; ekspor MP4 final belum diaktifkan.</p>
    </main>
  );
}
