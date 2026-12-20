import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pocket Master — Class 6–10 Maths",
    short_name: "PocketMaster",
    description:
      "Learn Class 6–10 NCERT maths by teaching an AI classmate that makes your exact mistake.",
    start_url: "/student",
    display: "standalone",
    background_color: "#0F172A",
    theme_color: "#0F172A",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
