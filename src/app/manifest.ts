import type { MetadataRoute } from "next";

/** PWA: cho phép "Thêm vào màn hình chính". Không dùng service worker: dữ liệu riêng tư, không lưu offline. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Hudixink",
    short_name: "Hudixink",
    description: "Quản lý mua hộ từ Nhật Bản về Việt Nam",
    lang: "vi",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f3ec",
    theme_color: "#14243b",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
