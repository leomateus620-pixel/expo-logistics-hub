import { lazy, Suspense } from "react";
import { Loading } from "../ui";
import type { LetterVersion } from "./letterModel";
const Preview = lazy(() => import("./LetterPreview"));

export function Paper({
  letter,
  archive = false,
}: {
  letter: LetterVersion;
  archive?: boolean;
}) {
  return (
    <Suspense fallback={<Loading>Preparando prévia…</Loading>}>
      <Preview
        source={letter}
        forSignature={!archive && letter.state === "signature"}
      />
    </Suspense>
  );
}
