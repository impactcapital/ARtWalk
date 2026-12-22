import type { Metadata } from "next";
import QRCode from "qrcode";
import { STIPEND } from "@/lib/apply/content";
import { applyUrl } from "@/lib/apply/server";

export const metadata: Metadata = { title: "Call for artists poster · ARtWalk Miami", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Printable call-for-artists sheet: open, then use the browser's Print. */
export default async function PosterPage({ searchParams }: { searchParams: { src?: string } }) {
  const url = applyUrl(searchParams.src);
  const svg = await QRCode.toString(url, {
    type: "svg", errorCorrectionLevel: "H", margin: 2, color: { dark: "#080c18", light: "#ffffff" },
  });
  return (
    <main style={{ minHeight: "100svh", background: "#ffffff", color: "#080c18", padding: "48px 24px", textAlign: "center" }}>
      <p style={{ fontSize: 14, letterSpacing: "0.2em", textTransform: "uppercase", marginBottom: 12 }}>MiamiVerse</p>
      <h1 style={{ fontFamily: "'Arial Black', Impact, sans-serif", fontSize: "clamp(36px, 9vw, 68px)", lineHeight: 1, marginBottom: 20 }}>
        <span style={{ color: "#d81f3c" }}>ARt</span>Walk
        <br />
        needs artists
      </h1>
      <p style={{ fontSize: 18, marginBottom: 4 }}>Artists and galleries: scan to join. Selected artists receive {STIPEND.en}.</p>
      <p style={{ fontSize: 16, marginBottom: 4 }} lang="es">Artistas y galerías: escanea para unirte. Los artistas seleccionados reciben {STIPEND.es}.</p>
      <p style={{ fontSize: 16, marginBottom: 28 }} lang="ht">Atis ak galeri: eskane pou antre. Atis yo chwazi yo resevwa {STIPEND.ht}.</p>
      <div style={{ width: "min(340px, 80vw)", margin: "0 auto 16px" }} dangerouslySetInnerHTML={{ __html: svg }} />
      <p style={{ fontSize: 20, fontWeight: 700 }}>{url.replace(/^https?:\/\//, "").split("?")[0]}</p>
      <p style={{ fontSize: 13, color: "#555", marginTop: 8 }}>
        Free to apply. We never ask for payment. / Gratis. Nunca pedimos pago. / Li gratis. Nou pa janm mande lajan.
      </p>
    </main>
  );
}
