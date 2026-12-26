import { photoTransformer } from "./photoTransformer";
import { address, mapPath, type Filters } from "../domain";

export interface ParkOrigin {
  menu: string;
  href: string;
}

export function mapOrigin(
  pathname: string,
  params: Filters,
): ParkOrigin | undefined {
  const path = pathname.replace(/\/+$/, "").split("/").slice(3).join("/");
  const menu = path.split("/")[0];
  if (!menu || menu === mapPath || params.origem === "mapa") return;
  return { menu, href: address(path, params) };
}

// The same map target may be a lot, entity, structure or service location.
// Replaying it as a declaration or service point would open a different file.
export function parkReturn(filters: Filters, previous?: ParkOrigin): string {
  const {
    origem,
    tipo,
    id,
    fonte,
    edicao,
    setor,
    de,
    ate,
    estado,
    foco,
    disciplina,
    modo,
  } = filters;
  const common = { edicao, setor, de, ate };
  if (!origem || origem === "mapa") return address("dashboard", common);
  if (previous?.menu === origem) return previous.href;
  if (origem === "energia" || origem === "hidraulica") {
    if (
      origem === "energia" &&
      tipo === "planta" &&
      fonte === photoTransformer.id
    )
      return address(origem, { ...common, estado: "net" });
    if (tipo === "planta" && fonte)
      return address(origem, { ...common, estado: "net", tipo, fonte });
    if (tipo === "rede" && id)
      return address(origem, { ...common, estado: "net", tipo, id });
    return address(origem, { ...common, estado });
  }
  if (origem === "obras" || origem === "avanco-fisico")
    return address(origem, { ...common, estado, disciplina, modo });
  return address(origem, { ...common, estado, foco });
}
