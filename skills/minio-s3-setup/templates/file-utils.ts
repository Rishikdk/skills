export interface UploadResult {
  success: boolean
  url: string
  key: string
  fileName: string
  fileSize: number
  fileType: string
  isTemp: boolean
}

export async function uploadFile(
  file: File,
  folder: string = 'uploads'
): Promise<UploadResult> {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('folder', folder)

  const response = await fetch('/api/s3/upload', {
    method: 'POST',
    body: formData
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.error || 'Upload failed')
  }

  return await response.json()
}

export async function uploadMultipleFiles(
  files: FileList | File[],
  folder: string = 'uploads'
): Promise<UploadResult[]> {
  const results: UploadResult[] = []
  
  for (const file of files) {
    const result = await uploadFile(file, folder)
    results.push(result)
  }
  
  return results
}

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes'
  
  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i]
}

export function validateFileType(file: File, allowedTypes: string[]): boolean {
  return allowedTypes.includes(file.type)
}

export function validateFileSize(file: File, maxSizeMB: number): boolean {
  return file.size <= maxSizeMB * 1024 * 1024
}

export async function getPresignedUrl(key: string): Promise<string> {
  const response = await fetch('/api/s3/presigned-url', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ key })
  })

  if (!response.ok) {
    throw new Error('Failed to get presigned URL')
  }

  const { presignedUrl } = await response.json()
  return presignedUrl
}

export async function downloadFile(key: string, fileName?: string): Promise<void> {
  const presignedUrl = await getPresignedUrl(key)
  
  const response = await fetch(presignedUrl)
  const blob = await response.blob()
  
  const url = window.URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName || key.split('/').pop() || 'download'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  window.URL.revokeObjectURL(url)
}
