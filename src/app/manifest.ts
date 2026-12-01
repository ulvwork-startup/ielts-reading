import type { MetadataRoute } from "next";

/** Web app manifest: makes the app installable on phones and desktops (PWA). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "IELTS Reading Trainer",
    short_name: "IELTS Reading",
    description: "Step-by-step, research-based practice for the IELTS Reading test.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f6f4ef",
    theme_color: "#1f4e79",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
