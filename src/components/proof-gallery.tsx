"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, ExternalLink, Image as ImageIcon, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { isProofImage, isTronTxid, parseProofs, proofHref, proofPreviewSrc } from "@/lib/proof-list";

/** Görseller arasında gezilebilen tam ekran önizleme. */
export function ProofLightbox({
  images,
  index,
  onIndexChange,
  onClose,
}: {
  images: string[];
  index: number;
  onIndexChange: (i: number) => void;
  onClose: () => void;
}) {
  const count = images.length;
  const current = images[Math.min(index, count - 1)];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight" && count > 1) onIndexChange((index + 1) % count);
      else if (e.key === "ArrowLeft" && count > 1) onIndexChange((index - 1 + count) % count);
      else return;
      // Alttaki modal da kapanmasın.
      e.stopPropagation();
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [count, index, onClose, onIndexChange]);

  if (!current) return null;
  const nav = "absolute top-1/2 -translate-y-1/2 rounded-full bg-white/15 p-2 text-white hover:bg-white/25";

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kanıt önizleme"
      className="fixed inset-0 z-[200] flex flex-col items-center justify-center gap-3 bg-black/85 p-4 whitespace-normal"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div className="flex w-full max-w-5xl items-center justify-between text-sm text-white" onClick={(e) => e.stopPropagation()}>
        <span className="tabular-nums">{index + 1} / {count}</span>
        <div className="flex items-center gap-3">
          <a href={current} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs hover:underline">
            Yeni sekmede aç <ExternalLink size={12} />
          </a>
          <button type="button" onClick={onClose} aria-label="Kapat" className="rounded-full p-1.5 hover:bg-white/15">
            <X size={18} />
          </button>
        </div>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={proofPreviewSrc(current)}
        alt={`Kanıt ${index + 1}`}
        className="max-h-[78vh] max-w-full object-contain rounded"
        onClick={(e) => e.stopPropagation()}
      />
      {count > 1 && (
        <>
          <button type="button" aria-label="Önceki" className={cn(nav, "left-3")} onClick={(e) => { e.stopPropagation(); onIndexChange((index - 1 + count) % count); }}>
            <ChevronLeft size={22} />
          </button>
          <button type="button" aria-label="Sonraki" className={cn(nav, "right-3")} onClick={(e) => { e.stopPropagation(); onIndexChange((index + 1) % count); }}>
            <ChevronRight size={22} />
          </button>
          <div className="flex max-w-full gap-2 overflow-x-auto" onClick={(e) => e.stopPropagation()}>
            {images.map((img, i) => (
              <button key={img} type="button" onClick={() => onIndexChange(i)} aria-label={`Kanıt ${i + 1}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={proofPreviewSrc(img)} alt="" className={cn("h-12 w-12 rounded object-cover", i === index ? "ring-2 ring-white" : "opacity-50")} />
              </button>
            ))}
          </div>
        </>
      )}
    </div>,
    document.body,
  );
}

/** Tüm kanıtları ızgara olarak gösterir. */
export function ProofGallery({
  value,
  onRemove,
  large,
}: {
  value: string | null | undefined;
  onRemove?: (item: string) => void;
  large?: boolean;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const items = parseProofs(value);
  if (items.length === 0) return null;
  const images = items.filter(isProofImage);
  const others = items.filter((i) => !isProofImage(i));
  const single = large && images.length === 1;

  const removeBtn = (item: string, overlay: boolean) =>
    onRemove && (
      <button
        type="button"
        onClick={() => onRemove(item)}
        aria-label="Kanıtı kaldır"
        title="Kaldır"
        className={overlay
          ? "absolute right-1 top-1 rounded-full bg-black/65 p-1 text-white hover:bg-red-600"
          : "shrink-0 rounded p-1 text-red-600 hover:bg-red-500/10 dark:text-red-400"}
      >
        <X size={13} />
      </button>
    );

  return (
    <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-2">
      {images.length > 0 && (
        <div className={single ? "flex justify-center" : "grid grid-cols-2 gap-2 sm:grid-cols-3"}>
          {images.map((img, i) => (
            <div key={img} className="relative">
              <button type="button" onClick={() => setOpen(i)} className="block w-full cursor-zoom-in" aria-label={`Kanıt ${i + 1} büyüt`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={proofPreviewSrc(img)}
                  alt={`Kanıt ${i + 1}`}
                  className={single ? "max-h-64 object-contain" : cn("w-full rounded-md border border-border bg-background object-contain", large ? "h-40" : "h-28")}
                />
              </button>
              {removeBtn(img, true)}
            </div>
          ))}
        </div>
      )}
      {others.map((item) => {
        const href = proofHref(item);
        return (
          <div key={item} className="flex items-start justify-between gap-2 text-xs">
            <div className="min-w-0 space-y-0.5 break-all">
              {isTronTxid(item) || !href ? <p className="font-mono text-foreground/80">{item}</p> : null}
              {href && (
                <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400">
                  <ImageIcon size={11} className="shrink-0" /> {isTronTxid(item) ? "TronScan'de aç" : item}
                </a>
              )}
            </div>
            {removeBtn(item, false)}
          </div>
        );
      })}
      {open !== null && <ProofLightbox images={images} index={open} onIndexChange={setOpen} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** Liste satırı için küçük önizleme + adet rozeti. Buton içinde de kullanılabilir. */
export function ProofThumb({
  value,
  className,
  fallback,
  zoomable,
}: {
  value: string | null | undefined;
  className?: string;
  fallback: ReactNode;
  zoomable?: boolean;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const items = parseProofs(value);
  const images = items.filter(isProofImage);
  if (images.length === 0) return <>{fallback}</>;
  const inner = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={proofPreviewSrc(images[0])} alt="" className={cn("h-12 w-12 rounded-md border border-border object-cover", className)} />
      {items.length > 1 && (
        <span className="absolute -bottom-1 -right-1 rounded-full bg-foreground px-1.5 text-[10px] font-semibold leading-4 text-background tabular-nums" title={`${items.length} kanıt`}>
          +{items.length - 1}
        </span>
      )}
    </>
  );
  if (!zoomable) return <span className="relative inline-block shrink-0">{inner}</span>;
  return (
    <>
      <button type="button" onClick={() => setOpen(0)} className="relative inline-block shrink-0 cursor-zoom-in" aria-label="Kanıtı aç">
        {inner}
      </button>
      {open !== null && <ProofLightbox images={images} index={open} onIndexChange={setOpen} onClose={() => setOpen(null)} />}
    </>
  );
}

/** Tablo hücresi için ikon + adet. */
export function ProofIconLink({ value }: { value: string | null | undefined }) {
  const [open, setOpen] = useState<number | null>(null);
  const items = parseProofs(value);
  if (items.length === 0) return null;
  const images = items.filter(isProofImage);
  const cls = "inline-flex items-center gap-0.5 text-[11px] text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300";
  const body = (
    <>
      <ImageIcon size={12} />
      {items.length > 1 && <span className="tabular-nums">{items.length}</span>}
    </>
  );
  if (images.length === 0) {
    const href = proofHref(items[0]);
    return href ? (
      <a href={href} target="_blank" rel="noopener noreferrer" className={cls} title="Kanıtı aç">{body}</a>
    ) : (
      <span className={cls} title={items.join("\n")}>{body}</span>
    );
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(0)} className={cls} title={`${items.length} kanıt — aç`} aria-label="Kanıtı aç">
        {body}
      </button>
      {open !== null && <ProofLightbox images={images} index={open} onIndexChange={setOpen} onClose={() => setOpen(null)} />}
    </>
  );
}

/** Satır içi görsel şeridi: ilk birkaç görsel + kalan adet. */
export function ProofStrip({ images, max = 3 }: { images: string[]; max?: number }) {
  const [open, setOpen] = useState<number | null>(null);
  if (images.length === 0) return null;
  const shown = images.slice(0, max);
  const rest = images.length - shown.length;
  return (
    <>
      {shown.map((img, i) => (
        <button key={img} type="button" onClick={() => setOpen(i)} className="relative shrink-0 cursor-zoom-in" aria-label={`Kanıt ${i + 1} büyüt`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={proofPreviewSrc(img)} alt={`Kanıt ${i + 1}`} className="h-10 w-10 rounded border border-border object-cover bg-muted" />
          {rest > 0 && i === shown.length - 1 && (
            <span className="absolute inset-0 flex items-center justify-center rounded bg-black/60 text-xs font-semibold text-white">+{rest}</span>
          )}
        </button>
      ))}
      {open !== null && <ProofLightbox images={images} index={open} onIndexChange={setOpen} onClose={() => setOpen(null)} />}
    </>
  );
}
