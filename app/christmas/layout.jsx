const SITE_URL = process.env.NEXT_PUBLIC_APP_URL || "https://pickleball.jason1231.com";

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: "🎄 聖誕命運卡挑戰賽｜匹克球限定邀請函",
  description:
    "2026/12/19 (六) 18:00-22:00｜技巧限制卡 × 機會卡聖誕限定趣味球賽！人人有獎、聖誕裝扮現折 $50，點擊拆開專屬邀請函立即線上報名！",
  openGraph: {
    title: "🎄 聖誕命運卡挑戰賽｜匹克球限定邀請函",
    description:
      "2026/12/19 (六) 18:00-22:00｜技巧限制卡 × 機會卡聖誕限定趣味球賽！人人有獎、聖誕裝扮現折 $50，點擊拆開邀請函立即卡位！",
    images: [
      {
        url: "/images/christmas-2026-poster.jpg",
        width: 1024,
        height: 1152,
        alt: "聖誕命運卡挑戰賽 匹克球邀請函海報",
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "🎄 聖誕命運卡挑戰賽｜匹克球限定邀請函",
    description:
      "2026/12/19 (六) 18:00-22:00｜技巧限制卡 × 機會卡聖誕限定趣味球賽，人人有獎！",
    images: ["/images/christmas-2026-poster.jpg"],
  },
};

export default function ChristmasLayout({ children }) {
  return children;
}
