import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Next Man Up",
    short_name: "Next Man Up",
    description: "Fantasy football with injury subs.",
    start_url: "/",
    display: "standalone",
    background_color: "#F2F5F4",
    theme_color: "#0B2E25",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
