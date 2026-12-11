import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export default function PersuratanLayout({ children }: LayoutProps<"/persuratan">) {
  return (
    <>
      <SiteHeader aktif="/persuratan" />
      {children}
      <SiteFooter />
    </>
  );
}
