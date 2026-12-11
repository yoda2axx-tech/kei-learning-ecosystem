// Foto pemberi testimoni: foto unggahan member/admin bila ada; untuk 10
// testimoni contoh dipakai potret ilustrasi orang fiktif bawaan (satu per
// orang, sesuai nama contohnya); bila tidak ada foto sama sekali tampil
// lingkaran berisi inisial nama.
import fotoLogistik from "./assets/testimoni-contoh-perusahaan-logistik.webp";
import fotoRetail from "./assets/testimoni-contoh-perusahaan-retail.webp";
import fotoManufaktur from "./assets/testimoni-contoh-perusahaan-manufaktur.webp";
import fotoKonsultan from "./assets/testimoni-contoh-perusahaan-konsultan.webp";
import fotoProperti from "./assets/testimoni-contoh-perusahaan-properti.webp";
import fotoLevel1 from "./assets/testimoni-contoh-perorangan-level-1.webp";
import fotoLevel2 from "./assets/testimoni-contoh-perorangan-level-2.webp";
import fotoHrd from "./assets/testimoni-contoh-perorangan-hrd.webp";
import fotoLevel4 from "./assets/testimoni-contoh-perorangan-level-4.webp";
import fotoLevel5 from "./assets/testimoni-contoh-perorangan-level-5.webp";

const EXAMPLE_PHOTOS: Record<string, string> = {
  "contoh-perusahaan-logistik": fotoLogistik,
  "contoh-perusahaan-retail": fotoRetail,
  "contoh-perusahaan-manufaktur": fotoManufaktur,
  "contoh-perusahaan-konsultan": fotoKonsultan,
  "contoh-perusahaan-properti": fotoProperti,
  "contoh-perorangan-level-1": fotoLevel1,
  "contoh-perorangan-level-2": fotoLevel2,
  "contoh-perorangan-hrd": fotoHrd,
  "contoh-perorangan-level-4": fotoLevel4,
  "contoh-perorangan-level-5": fotoLevel5,
};

export function testimonialPhotoSrc(
  photoUrl: string | null | undefined,
  exampleKey: string | null | undefined,
): string | null {
  if (photoUrl) return photoUrl;
  if (exampleKey) return EXAMPLE_PHOTOS[exampleKey] ?? null;
  return null;
}

const initialsOf = (name: string) =>
  name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "K";

export function TestimonialAvatar({
  displayName,
  photoUrl,
  exampleKey,
  size = 52,
}: {
  displayName: string;
  photoUrl?: string | null;
  exampleKey?: string | null;
  size?: number;
}) {
  const src = testimonialPhotoSrc(photoUrl, exampleKey);
  if (src) {
    return (
      <img
        src={src}
        alt={`Foto ${displayName}`}
        loading="lazy"
        className="testimonial-photo"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="testimonial-photo testimonial-initials"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
      aria-hidden
    >
      {initialsOf(displayName)}
    </span>
  );
}
