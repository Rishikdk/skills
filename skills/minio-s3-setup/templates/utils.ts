import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { S3 } from '@/config'

function extractS3Key(urlOrKey: string): string {
  if (!urlOrKey) return ''
  
  if (urlOrKey.startsWith('http://') || urlOrKey.startsWith('https://')) {
    try {
      const url = new URL(urlOrKey)
      const bucketPrefix = `/${S3.bucket}/`
      if (url.pathname.startsWith(bucketPrefix)) {
        return url.pathname.slice(bucketPrefix.length)
      }
      return url.pathname.slice(1)
    } catch {
      return urlOrKey
    }
  }
  
  return urlOrKey
}

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function getFileUrl(s3Key: string): string;
export function getFileUrl(s3Key: string[]): string[];
export function getFileUrl(s3Key?: string | string[]): string | string[] {
  if (!s3Key) return "";

  if (Array.isArray(s3Key)) {
    return s3Key
      .filter((key) => key?.trim())
      .map((key) => `/api/files/${encodeURIComponent(extractS3Key(key))}`);
  }

  if (s3Key.trim() === "") return "";

  return `/api/files/${encodeURIComponent(extractS3Key(s3Key))}`;
}
