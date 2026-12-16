import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "내 물건 목록",
  description: "물건을 날짜별로 정리하고 같은 계정으로 여러 기기에서 확인하세요.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ko"><body>{children}</body></html>;
}
