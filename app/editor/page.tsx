"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

type VideoModel = { id: string; name: string; raw: unknown };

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
  const [models, setModels] = useState<VideoModel[]>([]);
  const [selectedModel, setSelectedModel] = useState("");
  const [connection, setConnection] = useState<"idle" | "loading" | "ok" | "error">("idle");
  const [message, setMessage] = useState("Masukkan kata-kata bijak, satu baris untuk setiap tampilan.");
  const [rawModels, setRawModels] = useState("");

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
      setSelectedModel(found[0]?.id || "");
      setConnection("ok");
      setMessage(found.length
        ? "API Key valid." + balanceText + " " + found.length + " model video tersedia."
        : "API Key valid." + balanceText + " Namun format daftar model belum dikenali. Respons API ditampilkan untuk pemeriksaan.");
    } catch (error) {
      setConnection("error");
      setMessage(error instanceof Error ? error.message : JSON.stringify(error));
    }
  }

  return (
    <main className="editorShell">
      <header className="editorHeader">
        <div>
          <Link href="/" className="editorBack">← Kembali ke dashboard</Link>
          <div className="eyebrow">KUBANG KATA · VIDEO CREATOR</div>
          <h1>Buat Video Kata Bijak</h1>
          <p className="sub">Cukup masukkan teks. Background video akan dibuat melalui AI Era.</p>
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
          <p className="editorHint">{quoteLines.length} baris teks terdeteksi. Setiap baris nantinya dibuatkan background video tersendiri.</p>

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
            <div className="quotePreviewText">{quoteLines[0] || "Kata bijak pertama akan tampil di sini."}</div>
            <span className="quotePreviewBrand">KUBANG KATA</span>
          </div>
          <div className="fileSelected">
            {quoteLines.length
              ? "Video akan dibuat per kutipan agar background tiap tampilan berbeda."
              : "Belum ada teks yang dimasukkan."}
          </div>
          <div className="exportResult">
            <b>Langkah berikutnya</b>
            <small>Setelah koneksi berhasil, kita aktifkan estimasi biaya dan pembuatan video. Biaya baru dipotong saat Anda menekan tombol Generate.</small>
          </div>
        </section>
      </div>
      <p className="editorFootnote">API Key tetap berada di server Cloudflare dan tidak dikirim ke browser. Pembuatan video belum dijalankan pada tahap pemeriksaan koneksi ini.</p>
    </main>
  );
}
