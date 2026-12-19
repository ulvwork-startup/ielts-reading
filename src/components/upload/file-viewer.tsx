"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Shows a file passage (feature 35) or an uploaded original: a photo as an image, a PDF drawn page by page with
 * pdf.js (phones, Android Chrome in particular, do not show a PDF inside a page). Everything stays inside the app,
 * so a class reading never needs to open another tab (which would count as leaving the app).
 */
export function FileViewer({ src, type, title }: { src: string; type: string; title: string }) {
  if (type === "application/pdf") return <PdfPages src={src} title={title} />;
  // eslint-disable-next-line @next/next/no-img-element -- private, session-checked file: not for next/image
  return <img src={src} alt={`${title} (uploaded page)`} className="w-full rounded-lg border border-line bg-surface" data-testid="file-image" />;
}

function PdfPages({ src, title }: { src: string; title: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [pages, setPages] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const container = box.current;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        const data = await fetch(src).then((r) => {
          if (!r.ok) throw new Error(String(r.status));
          return r.arrayBuffer();
        });
        const doc = await pdfjs.getDocument({ data }).promise;
        if (cancelled || !container) return;
        setPages(doc.numPages);
        container.replaceChildren();
        const width = container.clientWidth || 800;
        const ratio = Math.min(2, window.devicePixelRatio || 1);
        for (let n = 1; n <= doc.numPages && !cancelled; n++) {
          const page = await doc.getPage(n);
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: (width / base.width) * ratio });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.style.width = "100%";
          canvas.className = "rounded-lg border border-line bg-white";
          canvas.setAttribute("aria-label", `${title}, page ${n}`);
          canvas.setAttribute("role", "img");
          container.append(canvas);
          await page.render({ canvas, viewport }).promise;
          if (n === 1 && !cancelled) setState("ready");
        }
      } catch {
        if (!cancelled) setState("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [src, title]);

  return (
    <div data-testid="file-pdf" data-pages={pages}>
      {state === "loading" && <div className="h-[60vh] animate-pulse rounded-lg bg-surface-2" aria-label="Loading the file" />}
      {state === "error" && (
        <p role="alert" className="rounded-lg border border-line bg-surface p-4 text-sm text-danger">
          The file could not be shown. Reload the page; if it still fails, ask your teacher.
        </p>
      )}
      <div ref={box} className="space-y-3" />
    </div>
  );
}
