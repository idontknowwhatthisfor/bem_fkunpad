import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

// Short page: the column fills the screen so the footer stays at the bottom.
export default function Layout({ children }: LayoutProps<"/belum-terdaftar">) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <SiteHeader />
      <div style={{ flex: 1 }}>{children}</div>
      <SiteFooter />
    </div>
  );
}
