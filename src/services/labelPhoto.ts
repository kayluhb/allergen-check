import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

const LONG_EDGE = 1600;
const JPEG_QUALITY = 0.8;

export type PreparedPhoto = { path: string; base64: string };

/** Downscales a label photo (never upscales), saves it under documents/photos, and returns it as base64 JPEG. */
export async function prepareLabelPhoto(asset: { uri: string; width: number; height: number }): Promise<PreparedPhoto> {
  const landscape = asset.width >= asset.height;
  const size = landscape ? { width: Math.min(LONG_EDGE, asset.width) } : { height: Math.min(LONG_EDGE, asset.height) };
  const image = await ImageManipulator.manipulate(asset.uri).resize(size).renderAsync();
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
