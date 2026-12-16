const MAX_JSON_BODY_BYTES = 64 * 1024;

export async function readJsonBody(
  request: Request,
): Promise<
  | { success: true; value: unknown }
  | { success: false; status: 400 | 413 }
> {
  if (!request.body) {
    return { success: false, status: 400 };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }

      totalBytes += value.byteLength;
      if (totalBytes > MAX_JSON_BODY_BYTES) {
        await reader.cancel();
        return { success: false, status: 413 };
      }

      chunks.push(value);
    }

    const body = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      body.set(chunk, offset);
      offset += chunk.byteLength;
    }

    return { success: true, value: JSON.parse(new TextDecoder().decode(body)) };
  } catch {
    return { success: false, status: 400 };
  } finally {
    reader.releaseLock();
  }
}
