import { useRef, useState } from "react";
import { useOperation } from "../scope";
import { prepareFile } from "../files";
import type { Params } from "../domain";

/** Keep the opaque upload and command keys only for this form's lifetime.
 * Files are never staged again when a subsequent domain command is retried. */
export function useFilePipeline() {
  const cache = useRef(new WeakMap<File, { id: string; linked: boolean }>());
  const stage = useOperation(),
    link = useOperation();
  const [progress, setProgress] = useState(0);
  const upload = async (
    file: File,
    kind: "letter" | "safety" | "loan" | "history",
    caption: string,
    target?: Params,
  ) => {
    let item = cache.current.get(file);
    if (!item) {
      setProgress(0);
      const result = await stage.run(
        "file",
        await prepareFile(file, kind, caption, setProgress),
        { quiet: true },
      );
      if (!result)
        throw Error("Arquivo pendente. Confira a conexão e tente de novo.");
      item = { id: result.id, linked: false };
      cache.current.set(file, item);
    }
    if (target && !item.linked) {
      const result = await link.run(
        "file_commit",
        { ...target, id: item.id },
        { quiet: true },
      );
      if (!result)
        throw Error("O vínculo do arquivo ainda não foi confirmado.");
      item.linked = true;
    }
    return item.id;
  };
  return { upload, progress, error: stage.error || link.error };
}
