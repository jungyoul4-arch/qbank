export async function uploadImage(
  bucket: R2Bucket,
  key: string,
  data: ArrayBuffer,
  contentType: string = "image/png"
): Promise<string> {
  await bucket.put(key, data, {
    httpMetadata: { contentType },
  });
  return key;
}

export async function deleteImage(
  bucket: R2Bucket,
  key: string
): Promise<void> {
  await bucket.delete(key);
}

export async function getImageUrl(
  bucket: R2Bucket,
  key: string
): Promise<string | null> {
  const obj = await bucket.head(key);
  if (!obj) return null;
  return key;
}
