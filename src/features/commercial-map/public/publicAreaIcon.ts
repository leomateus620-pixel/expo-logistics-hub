import { CarFront, Factory, MapPin, Sprout, Warehouse } from "lucide-react";

const sectorIcons: Record<
  string,
  { Icon: typeof Warehouse; tone: string } | undefined
> = {
  exporural: { Icon: Sprout, tone: "field" },
  "espaco-automovel": { Icon: CarFront, tone: "auto" },
  "industria-comercio-servicos-externo": { Icon: Factory, tone: "industry" },
};

export function publicAreaIcon(slug: string, pavilion: boolean) {
  return pavilion
    ? { Icon: Warehouse, tone: "pavilion" }
    : (sectorIcons[slug] ?? { Icon: MapPin, tone: "field" });
}
