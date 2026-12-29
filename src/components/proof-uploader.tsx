"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ImagePlus, Loader2, Plus, Upload } from "lucide-react";
import { Input } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { ProofGallery } from "@/components/proof-gallery";
import { MAX_PROOFS, appendProofs, parseProofInput, parseProofs, removeProof } from "@/lib/proof-list";

interface Props {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  folder?: string;
  placeholder?: string;
  disabled?: boolean;
  /** Sadece yükle butonu — tablo / satır içi. */
  compact?: boolean;
  /** compact modda yalnızca ikon. */
  iconOnly?: boolean;
  /** Yalnızca ekleme: mevcut kanıtlar kaldırılamaz. */
  appendOnly?: boolean;
  large?: boolean;
}

const ACCEPT = "image/png,image/jpeg,image/webp,image/gif";
/** Vercel istek gövdesi sınırı ~4.5MB. */
const SHRINK_OVER_BYTES = 3.5 * 1024 * 1024;

async function shrinkIfNeeded(file: File): Promise<File> {
  if (file.size <= SHRINK_OVER_BYTES || file.type === "image/gif") return file;
  try {
    const bmp = await createImageBitmap(file);
    for (const [maxSide, quality] of [[2560, 0.85], [1920, 0.75], [1440, 0.7]] as const) {
      const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bmp.width * scale);
      canvas.height = Math.round(bmp.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
      if (blob && blob.size <= SHRINK_OVER_BYTES) {
        bmp.close();
        return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.jpg`, { type: "image/jpeg" });
      }
    }
    bmp.close();
  } catch {
    /* küçültülemezse orijinali dene */
  }
  return file;
}

async function uploadProof(file: File, folder: string): Promise<string> {
  const fd = new FormData();
  fd.append("file", await shrinkIfNeeded(file));
  fd.append("folder", folder);
  const res = await fetch("/api/upload", { method: "POST", body: fd });
  const data: { url?: string; error?: string } = await res.json().catch(() => ({}));
  if (!res.ok || !data.url) {
    throw new Error(data.error || (res.status === 413 ? "Dosya çok büyük" : "Yükleme başarısız"));
  }
  return data.url;
}

/** Çoklu kanıt: dosya yükleme + URL/TXID. Yeni eklenenler mevcutların yanına eklenir. */
export function ProofUploader({ id, value, onChange, folder = "expense", placeholder, disabled, compact, iconOnly, appendOnly, large }: Props) {
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  // Yükleme sürerken değişen değerlerin üzerine yazmamak için güncel referanslar.
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const draftRef = useRef("");
  const busyRef = useRef(false);
  useEffect(() => {
    valueRef.current = value;
    onChangeRef.current = onChange;
  }, [value, onChange]);

  const items = parseProofs(value);
  const uploading = progress !== null;
  const full = items.length >= MAX_PROOFS;
  const locked = disabled || uploading;

  function emit(next: string) {
    if (next === valueRef.current) return;
    valueRef.current = next;
    onChangeRef.current(next);
  }

  function updateDraft(v: string) {
    draftRef.current = v;
    setDraft(v);
  }

  function commitDraft() {
    const added = parseProofInput(draftRef.current);
    if (added.length === 0) return;
    const current = parseProofs(valueRef.current);
    if (parseProofs(appendProofs(current.join("\n"), added)).length > MAX_PROOFS) {
      setError(`En fazla ${MAX_PROOFS} kanıt eklenebilir`);
      return;
    }
    setError(null);
    updateDraft("");
    emit(appendProofs(valueRef.current, added));
  }
  const commitRef = useRef(commitDraft);
  useEffect(() => {
    commitRef.current = commitDraft;
  });

  // Form gönderilirken: yazılmış ama eklenmemiş metni kaydet, yarım yüklemeyi beklet.
  useEffect(() => {
    const form = rootRef.current?.closest("form");
    if (!form) return;
    const onSubmit = (e: Event) => {
      if (busyRef.current) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setError("Görseller yükleniyor, lütfen bitmesini bekleyin.");
        return;
      }
      if (draftRef.current.trim()) flushSync(() => commitRef.current());
    };
    form.addEventListener("submit", onSubmit, true);
    return () => form.removeEventListener("submit", onSubmit, true);
  }, []);

  async function handleFiles(list: FileList | File[] | null | undefined) {
    const files = Array.from(list ?? []);
    if (inputRef.current) inputRef.current.value = "";
    if (files.length === 0 || disabled || busyRef.current) return;
    commitDraft();
    setError(null);

    const room = Math.max(0, MAX_PROOFS - parseProofs(valueRef.current).length);
    const batch = files.slice(0, room);
    const errors: string[] = [];
    if (files.length > room) errors.push(`En fazla ${MAX_PROOFS} kanıt eklenebilir`);
    if (batch.length === 0) {
      setError(errors.join(" · "));
      return;
    }

    busyRef.current = true;
    setProgress({ done: 0, total: batch.length });
    const urls: string[] = [];
    try {
      for (let i = 0; i < batch.length; i++) {
        try {
          urls.push(await uploadProof(batch[i], folder));
        } catch (e) {
          errors.push(`${batch[i].name}: ${e instanceof Error ? e.message : "Yükleme hatası"}`);
        }
        setProgress({ done: i + 1, total: batch.length });
      }
      if (urls.length > 0) emit(appendProofs(valueRef.current, urls));
    } finally {
      busyRef.current = false;
      setProgress(null);
      setError(errors.length ? errors.join(" · ") : null);
    }
  }

  const fileInput = (
    <input
      ref={inputRef}
      type="file"
      accept={ACCEPT}
      multiple
      disabled={disabled}
      className="hidden"
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => void handleFiles(e.target.files)}
    />
  );
  const progressLabel = progress ? `${Math.min(progress.done + 1, progress.total)}/${progress.total}` : "";

  if (compact) {
    const label = items.length ? "Ek görsel" : "Görsel ekle";
    return (
      <div className="inline-flex items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={(e) => {
            e.stopPropagation();
            inputRef.current?.click();
          }}
          disabled={locked || full}
          className={iconOnly ? "h-7 w-7 p-0" : "h-7 px-2 text-[11px]"}
          title={items.length ? "Ek görsel ekle" : "Görsel ekle"}
          aria-label={items.length ? "Ek görsel ekle" : "Görsel ekle"}
        >
          {uploading ? <Loader2 className="animate-spin" size={12} /> : <ImagePlus size={12} />}
          {!iconOnly && <span className="ml-1 hidden sm:inline">{uploading ? progressLabel : label}</span>}
        </Button>
        {fileInput}
        {error && <span title={error} className="text-[10px] text-red-600 dark:text-red-400 max-w-[8rem] truncate">{error}</span>}
      </div>
    );
  }

  const gallery = (
    <ProofGallery
      value={value}
      large={large}
      onRemove={locked || appendOnly ? undefined : (item) => emit(removeProof(valueRef.current, item))}
    />
  );
  if (disabled) return items.length ? gallery : <p className="text-xs text-muted-foreground">Kanıt eklenmemiş.</p>;

  return (
    <div
      ref={rootRef}
      className={`space-y-2 rounded-lg ${dragging ? "ring-2 ring-blue-500 ring-offset-2 ring-offset-background" : ""}`}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setDragging(false);
        void handleFiles(e.dataTransfer.files);
      }}
    >
      <div className="flex flex-wrap gap-2">
        <Input
          id={id}
          type="text"
          value={draft}
          onChange={(e) => updateDraft(e.target.value)}
          onBlur={commitDraft}
          onKeyDown={(e) => {
            if (e.key === "Enter" && draft.trim()) {
              e.preventDefault();
              commitDraft();
            }
          }}
          onPaste={(e) => {
            const files = Array.from(e.clipboardData.files);
            if (files.length) {
              e.preventDefault();
              void handleFiles(files);
            }
          }}
          placeholder={items.length ? "Ek link veya TXID ekle" : placeholder ?? "TXID, https://... veya dosya yükle"}
          className="font-mono text-xs flex-1 min-w-[10rem]"
          disabled={uploading || full}
        />
        {draft.trim() && (
          <Button type="button" variant="outline" size="sm" onMouseDown={(e) => e.preventDefault()} onClick={commitDraft} className="shrink-0">
            <Plus size={14} />
            <span className="ml-1 text-xs">Ekle</span>
          </Button>
        )}
        <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()} disabled={uploading || full} className="shrink-0">
          {uploading ? <Loader2 className="animate-spin" size={14} /> : <Upload size={14} />}
          <span className="ml-1.5 text-xs">
            {uploading ? `Yükleniyor ${progressLabel}` : items.length ? "Görsel ekle" : "Görsel yükle"}
          </span>
        </Button>
        {fileInput}
      </div>
      <p className="text-[11px] text-muted-foreground">
        {items.length > 0 ? `${items.length} kanıt eklendi · ` : ""}Birden fazla görsel seçebilir, sürükleyip bırakabilir veya yapıştırabilirsiniz.
      </p>
      {error && <p role="alert" className="text-xs text-red-600 dark:text-red-400 break-words">{error}</p>}
      {gallery}
    </div>
  );
}
