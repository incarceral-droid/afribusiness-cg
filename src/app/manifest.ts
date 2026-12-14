import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AFRIBUSINESS AI",
    short_name: "AFRIBUSINESS",
    description: "Votre entreprise, plus intelligente.",
    start_url: "/",
    display: "standalone",
    background_color: "#101B35",
    theme_color: "#101B35",
    orientation: "portrait-primary",
    categories: ["business", "finance", "productivity"],
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
