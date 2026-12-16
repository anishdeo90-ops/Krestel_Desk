import type { MetadataRoute } from "next";

// Lets Chrome/Edge/Safari install Kestrel as a desktop app from its web address.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Kestrel Desk",
    short_name: "Kestrel",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#17694a",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/logo.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
