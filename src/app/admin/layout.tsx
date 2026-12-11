import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <>
      <SiteHeader />
      <main className="container stack" style={{ paddingTop: 40, gap: 28 }}>{children}</main>
      <SiteFooter />
    </>
  );
}
