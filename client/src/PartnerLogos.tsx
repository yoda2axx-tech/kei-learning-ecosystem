// Logo 20 perusahaan contoh pengisi carousel partner di bawah testimoni
// (berlabel CONTOH, bukan partner asli KEI). Berkasnya diambil dari
// internet lewat image-search, diunduh, dan dimiliki di client/src/assets;
// dipetakan lewat example_key baris partner_companies. Logo unggahan admin
// (logoUrl) selalu mengalahkan logo contoh bawaan ini.
import logoTelkom from "./assets/partner-contoh-telkom-indonesia.png";
import logoBca from "./assets/partner-contoh-bca.png";
import logoBri from "./assets/partner-contoh-bri.png";
import logoMandiri from "./assets/partner-contoh-bank-mandiri.png";
import logoPertamina from "./assets/partner-contoh-pertamina.png";
import logoPln from "./assets/partner-contoh-pln.png";
import logoGojek from "./assets/partner-contoh-gojek.png";
import logoTokopedia from "./assets/partner-contoh-tokopedia.png";
import logoBukalapak from "./assets/partner-contoh-bukalapak.png";
import logoTraveloka from "./assets/partner-contoh-traveloka.png";
import logoIndosat from "./assets/partner-contoh-indosat.png";
import logoXl from "./assets/partner-contoh-xl-axiata.png";
import logoAstra from "./assets/partner-contoh-astra.png";
import logoUnilever from "./assets/partner-contoh-unilever-indonesia.jpg";
import logoIndofood from "./assets/partner-contoh-indofood.webp";
import logoMayora from "./assets/partner-contoh-mayora.png";
import logoGaruda from "./assets/partner-contoh-garuda-indonesia.png";
import logoLionAir from "./assets/partner-contoh-lion-air.png";
import logoSinarMas from "./assets/partner-contoh-sinar-mas.webp";
import logoDjarum from "./assets/partner-contoh-djarum.png";

const EXAMPLE_PARTNER_LOGOS: Record<string, string> = {
  "contoh-telkom-indonesia": logoTelkom,
  "contoh-bca": logoBca,
  "contoh-bri": logoBri,
  "contoh-bank-mandiri": logoMandiri,
  "contoh-pertamina": logoPertamina,
  "contoh-pln": logoPln,
  "contoh-gojek": logoGojek,
  "contoh-tokopedia": logoTokopedia,
  "contoh-bukalapak": logoBukalapak,
  "contoh-traveloka": logoTraveloka,
  "contoh-indosat": logoIndosat,
  "contoh-xl-axiata": logoXl,
  "contoh-astra": logoAstra,
  "contoh-unilever-indonesia": logoUnilever,
  "contoh-indofood": logoIndofood,
  "contoh-mayora": logoMayora,
  "contoh-garuda-indonesia": logoGaruda,
  "contoh-lion-air": logoLionAir,
  "contoh-sinar-mas": logoSinarMas,
  "contoh-djarum": logoDjarum,
};

export function partnerLogoSrc(
  logoUrl: string | null | undefined,
  exampleKey: string | null | undefined,
): string | null {
  if (logoUrl) return logoUrl;
  if (exampleKey) return EXAMPLE_PARTNER_LOGOS[exampleKey] ?? null;
  return null;
}
