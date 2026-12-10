/**
 * Shrinks a photo of an ID before it is sent. A phone camera's photo is 3–8 MB;
 * coordinators upload from wherever they are, often on a weak signal, and the
 * server takes at most 2.5 MB. About 1600 px on the long side keeps every word
 * on a card readable at a few hundred KB.
 *
 * Re-drawing it also drops the camera's EXIF data — the location the photo was
 * taken at among it — and `imageOrientation: "from-image"` keeps a photo taken
 * sideways the right way up.
 */

const MAX_SIDE = 1600
/** Mirrors MAX_ID_PHOTO_BYTES in upasana-be src/lib/stay-ids.ts, less a margin. */
const MAX_BYTES = 2.3 * 1024 * 1024

async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" })
  } catch {
    // Older Safari: fall back to an <img>, which applies the orientation itself.
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      return img
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

/** Approximate decoded size of a base64 data URL. */
const bytesOf = (dataUrl: string) =>
  Math.floor(((dataUrl.length - dataUrl.indexOf(",") - 1) * 3) / 4)

/** A JPEG data URL, or throws a message the page can show as it is. */
export async function shrinkPhoto(file: File): Promise<string> {
  if (!file.type.startsWith("image/") && file.type !== "") {
    throw new Error("That file is not a photo. Choose a photo of the ID.")
  }
  let image: ImageBitmap | HTMLImageElement
  try {
    image = await decode(file)
  } catch {
    throw new Error(
      "This photo could not be opened. Take it again with the camera, or choose a JPEG."
    )
  }
  const width = "naturalWidth" in image ? image.naturalWidth : image.width
  const height = "naturalHeight" in image ? image.naturalHeight : image.height
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const context = canvas.getContext("2d")
  if (!context) throw new Error("This phone could not prepare the photo.")
  context.fillStyle = "#fff"
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  if ("close" in image) image.close()

  for (const quality of [0.82, 0.7, 0.55]) {
    const dataUrl = canvas.toDataURL("image/jpeg", quality)
    if (bytesOf(dataUrl) <= MAX_BYTES) return dataUrl
  }
  throw new Error(
    "This photo is too large. Take it again, a little further away."
  )
}
