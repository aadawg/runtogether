import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "RunTogether",
    short_name: "RunTogether",
    description: "Live support runs with route tracking and real-time cheers.",
    start_url: "/",
    display: "standalone",
    background_color: "#f4f8f7",
    theme_color: "#0f766e",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
