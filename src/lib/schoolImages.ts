import type { ImagePickerAsset } from 'expo-image-picker';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import { getSupabase } from '@/lib/supabase';

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const allowedImageTypes = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const;

type ImageBucket = 'gestescola-school-logos' | 'gestescola-student-photos';

export async function uploadSchoolImage(
  asset: ImagePickerAsset,
  bucket: ImageBucket,
  pathPrefix: string,
) {
  const image = Platform.OS === 'web'
    ? await fetch(asset.uri).then((response) => {
      if (!response.ok) throw new Error('Não foi possível ler a fotografia selecionada.');
      return response.blob();
    })
    : new File(asset.uri);
  if (image.size > MAX_IMAGE_SIZE_BYTES) {
    throw new Error('A imagem deve ter no máximo 5 MB.');
  }

  const mimeType = asset.mimeType ?? image.type;
  const extension = Object.entries(allowedImageTypes).find(([type]) => type === mimeType)?.[1];
  if (!extension) {
    throw new Error('Use uma imagem nos formatos JPG, PNG ou WEBP.');
  }

  const uniqueName = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}.${extension}`;
  const path = `${pathPrefix}/${uniqueName}`;
  const { error } = await getSupabase().storage.from(bucket).upload(path, image, {
    contentType: mimeType,
    cacheControl: '3600',
    upsert: false,
  });
  if (error) throw error;
  return path;
}
