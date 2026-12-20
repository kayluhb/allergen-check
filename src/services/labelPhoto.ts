import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

const LONG_EDGE = 1600;
const JPEG_QUALITY = 0.8;

export type PreparedPhoto = { path: string; base64: string };
export type CropRect = { originX: number; originY: number; width: number; height: number };

/** Crops (when provided) and downscales a label photo (never upscales), saves it under documents/photos, and returns it as base64 JPEG. */
export async function prepareLabelPhoto(
  asset: { uri: string; width: number; height: number },
  crop?: CropRect,
): Promise<PreparedPhoto> {
  let ctx = ImageManipulator.manipulate(asset.uri);
  let sourceWidth = asset.width;
  let sourceHeight = asset.height;
  if (crop) {
    ctx = ctx.crop(crop);
    sourceWidth = crop.width;
    sourceHeight = crop.height;
  }
  const landscape = sourceWidth >= sourceHeight;
  const size = landscape ? { width: Math.min(LONG_EDGE, sourceWidth) } : { height: Math.min(LONG_EDGE, sourceHeight) };
  const image = await ctx.resize(size).renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: JPEG_QUALITY, base64: true });

  const dir = new Directory(Paths.document, 'photos');
  dir.create({ intermediates: true, idempotent: true });
  const dest = new File(dir, `${Date.now()}.jpg`);
  await new File(saved.uri).move(dest);
  return { path: dest.uri, base64: saved.base64 ?? '' };
}

/** Removes a label photo that never made it into a saved check. */
export function discardLabelPhoto(path: string) {
  const file = new File(path);
  if (file.exists) file.delete();
}
