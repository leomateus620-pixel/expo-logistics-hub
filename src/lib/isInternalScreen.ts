/** Display boundary only. Each assistant still checks its own authorization. */
export function isInternalScreen(path: string) {
  return (
    /^\/(?:portal|comissoes|equipes|admin|equipe-ia|cronograma-eventos|eventos-restaurante-arena|mapa-comercial|dashboard|vehicles|electric-carts|scooters|transports|guests|agenda|fenasoja-events|checklist|team|ver-escala|km-emissoes|settings|system-report|expenses|mobility-auth)(?:\/|$)/.test(
      path,
    ) && !/(?:^|\/)(?:login|publico|qr|qr-code|qrcode|contagem-oficial)(?:\/|$)/i.test(path)
  );
}
