import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro, Noto_Serif, Noto_Serif_JP } from "next/font/google";
import "./globals.css";

const beVietnam = Be_Vietnam_Pro({
  variable: "--font-be-vietnam",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const notoSerif = Noto_Serif({
  variable: "--font-noto-serif",
  subsets: ["latin", "vietnamese"],
  weight: ["500", "600", "700"],
  display: "swap",
});

const notoSerifJp = Noto_Serif_JP({
  variable: "--font-noto-serif-jp",
  weight: ["500", "600"],
  preload: false,
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Hudixink", template: "%s · Hudixink" },
  description:
    "Hệ thống quản lý mua hộ mỹ phẩm và thực phẩm chức năng từ Nhật Bản về Việt Nam: đơn bán hàng, báo giá, chuyến hàng, công nợ.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#14243b",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="vi"
      className={`${beVietnam.variable} ${notoSerif.variable} ${notoSerifJp.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
