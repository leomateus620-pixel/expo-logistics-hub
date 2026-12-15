import { Failure } from "./domain.ts";

// A stalled weekly series must not hide a verified inventory. Session loss,
// however, invalidates every source, including those that already finished.
export async function limited<T>(
  work: Promise<T>,
  milliseconds = 900,
): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<undefined>((resolve) => {
        timer = setTimeout(() => resolve(undefined), milliseconds);
      }),
    ]);
  } catch (e) {
    if (e instanceof Failure && (e.reason === "auth" || e.reason === "expired"))
      throw e;
    return;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
