import { publicSupabase, supabase } from "@/integrations/supabase/client";
import type { Params, Receipt, ResponseData, Scope } from "./domain";

export class InfraError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly unconfirmed = false,
  ) {
    super(message);
  }
}
export const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "Não foi possível confirmar a operação.";
async function call<T>(
  method: string,
  args: Params,
  external = false,
  signal?: AbortSignal,
) {
  const req = (external ? publicSupabase : supabase).rpc(
    method as never,
    args as never,
  );
  const { data, error, status } = await (signal
    ? req.abortSignal(signal)
    : req);
  if (error) {
    const message =
      error.code === "23505"
        ? "Já existe um registro com essa identificação. Confira a lista."
        : error.code === "23503" ||
            error.code === "23514" ||
            error.code === "23502" ||
            error.code?.startsWith("22")
          ? "Revise os valores e os vínculos dos campos."
          : status === 0
            ? "Sem comunicação com o servidor. Mantenha esta tela aberta e tente novamente."
            : ["42501", "P0001", "PT409", "PT429"].includes(error.code)
              ? error.message
              : "Não foi possível carregar os dados. Tente novamente.";
    throw new InfraError(
      message,
      status === 0 ? "offline" : error.code,
      status === 0 || status === 408 || status >= 500,
    );
  }
  return data as T;
}
export const contexts = (org: string, signal?: AbortSignal) =>
  call<Scope[]>("infra_context", { p_org: org }, false, signal);
export const read = <T>(
  c: string,
  view: string,
  filter: Params = {},
  signal?: AbortSignal,
) =>
  call<ResponseData<T>>(
    "infra_read",
    { p_context: c, p_view: view, p_filter: filter },
    false,
    signal,
  );
export const command = (c: string, action: string, data: Params, key: string) =>
  call<Receipt>("infra_command", {
    p_context: c,
    p_action: action,
    p_key: key,
    p_data: data,
  });
export const external = <T = Receipt>(
  action: string,
  secret: string,
  data: Params = {},
  key: string = crypto.randomUUID(),
) =>
  call<T>(
    "infra_public",
    { p_action: action, p_secret: secret, p_key: key, p_data: data },
    true,
  );
