# Phase 02 - Upload Routes

This phase implements the upload API routes for handling file uploads to temporary locations and generating presigned URLs.

## Temp Upload Route

Create `src/app/api/s3/upload/route.ts`:

```typescript
import { NextRequest, NextResponse } from "next/server"
import { getSignedInUser } from "@/features/auth/service"
import { uploadToS3, generateS3Key } from "@/lib/s3-client"

export async function POST(request: NextRequest) {
  try {
    const user = await getSignedInUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const formData = await request.formData()
    const file = formData.get("file") as File
    const folder = (formData.get("folder") as string) || "uploads"

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 })
    }

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/gif",
      "image/webp",
      "application/pdf",
      "text/plain",
    ]

    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        { error: "File type not allowed. Allowed types: images, PDF, and text files" },
        { status: 400 }
      )
    }

    const maxSize = 10 * 1024 * 1024 // 10MB
    if (file.size > maxSize) {
      return NextResponse.json(
        { error: "File size exceeds 10MB limit" },
        { status: 400 }
      )
    }

    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)

    // Upload to temporary location
    const key = generateS3Key(`opencode/temp/${folder}`, file.name)
    const url = await uploadToS3(buffer, key, file.type)

    return NextResponse.json({
      success: true,
      url,
      key,
      fileName: file.name,
      fileSize: file.size,
      fileType: file.type,
      isTemp: true,
    })
  } catch (error) {
    console.error("Upload error:", error)
    return NextResponse.json(
      { error: "Failed to upload file" },
      { status: 500 }
    )
  }
}
```

### Route Details

#### Authentication
- Requires authenticated user via `getSignedInUser()`
- Replace with your auth system's method
- Returns 401 if not authenticated

#### Request Format
- **Method**: POST
- **Content-Type**: multipart/form-data
- **Body**:
  - `file`: File object (required)
  - `folder`: Folder name for organization (optional, default: "uploads")

#### Validation
- **File Types**: Whitelist of allowed MIME types
- **File Size**: Maximum 10MB (adjust as needed)
- Customize allowed types based on your requirements

#### Key Generation
- Files uploaded to `opencode/temp/{folder}/` path
- Unique key format: `timestamp-randomstring.extension`
- `isTemp: true` flag indicates temporary location

#### Response Format

```json
{
  "success": true,
  "url": "http://minio:9000/bucket/opencode/temp/documents/1699876543210-abc123.pdf",
  "key": "opencode/temp/documents/1699876543210-abc123.pdf",
  "fileName": "document.pdf",
  "fileSize": 245678,
  "fileType": "application/pdf",
  "isTemp": true
}
```

### Frontend Upload Example

```typescript
async function uploadFile(file: File, folder: string = 'documents') {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('folder', folder)

  const response = await fetch('/api/s3/upload', {
    method: 'POST',
    body: formData
  })

  if (!response.ok) {
    throw new Error('Upload failed')
  }

  return await response.json()
}

// Usage
const file = document.querySelector('input[type="file"]').files[0]
const result = await uploadFile(file, 'documents')
console.log('Uploaded to:', result.url)
```

## Presigned URL Route

Create `src/app/api/s3/presigned-url/route.ts`:

```typescript
import { NextRequest, NextResponse } from "next/server"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import { GetObjectCommand } from "@aws-sdk/client-s3"
import { getSignedInUser } from "@/features/auth/service"
import { s3Client } from "@/lib/s3-client"
import { S3 } from "@/config"

export async function POST(request: NextRequest) {
  try {
    const user = await getSignedInUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const { key, expiresIn = 3600 } = body

    if (!key) {
      return NextResponse.json({ error: "No key provided" }, { status: 400 })
    }

    const command = new GetObjectCommand({
      Bucket: S3.bucket,
      Key: key,
    })

    const presignedUrl = await getSignedUrl(s3Client, command, {
      expiresIn: Math.min(expiresIn, 3600),
    })

    return NextResponse.json({
      success: true,
      presignedUrl,
      expiresIn: Math.min(expiresIn, 3600),
    })
  } catch (error) {
    console.error("Presigned URL error:", error)
    return NextResponse.json(
      { error: "Failed to generate presigned URL" },
      { status: 500 }
    )
  }
}
```

### Presigned URL Details

#### Purpose
- Generate temporary URLs for file access
- Useful for downloads or external sharing
- URL expires after set time

#### Request Format
- **Method**: POST
- **Content-Type**: application/json
- **Body**:
  - `key`: S3 key for the file (required)
  - `expiresIn`: Expiration time in seconds (optional, default: 3600)

#### Security
- Maximum expiration capped at 1 hour (3600 seconds)
- Requires authentication
- URLs are cryptographically signed

#### Response Format

```json
{
  "success": true,
  "presignedUrl": "http://minio:9000/bucket/documents/file.pdf?X-Amz-...",
  "expiresIn": 3600
}
```

### Frontend Usage Example

```typescript
async function getPresignedUrl(key: string) {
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

// Usage - Download file
const url = await getPresignedUrl('documents/report.pdf')
window.open(url, '_blank')
```

## Testing Upload Route

### Using curl

```bash
curl -X POST http://localhost:3000/api/s3/upload \
  -H "Cookie: your-auth-cookie" \
  -F "file=@/path/to/file.pdf" \
  -F "folder=documents"
```

### Using Postman

1. Set method to POST
2. URL: `http://localhost:3000/api/s3/upload`
3. Body type: form-data
4. Add fields:
   - `file`: Select file
   - `folder`: "documents"

### Using Frontend Component

```typescript
'use client'

import { useState } from 'react'

export default function FileUpload() {
  const [uploading, setUploading] = useState(false)
  const [result, setResult] = useState(null)

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('folder', 'documents')

      const response = await fetch('/api/s3/upload', {
        method: 'POST',
        body: formData
      })

      const data = await response.json()
      setResult(data)
    } catch (error) {
      console.error('Upload failed:', error)
    } finally {
      setUploading(false)
    }
  }

  return (
    <div>
      <input 
        type="file" 
        onChange={handleUpload}
        disabled={uploading}
      />
      {uploading && <p>Uploading...</p>}
      {result && (
        <pre>{JSON.stringify(result, null, 2)}</pre>
      )}
    </div>
  )
}
```

## Common Customizations

### Different File Type Restrictions

```typescript
// Images only
const allowedTypes = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/svg+xml"
]

// Documents only
const allowedTypes = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "text/csv"
]

// Videos
const allowedTypes = [
  "video/mp4",
  "video/mpeg",
  "video/quicktime",
  "video/webm"
]
```

### Different Size Limits

```typescript
// Small files (1MB)
const maxSize = 1 * 1024 * 1024

// Medium files (10MB)
const maxSize = 10 * 1024 * 1024

// Large files (100MB)
const maxSize = 100 * 1024 * 1024
```

### Custom Folder Structure

```typescript
// User-specific folders
const folder = `users/${user.id}/${originalFolder}`

// Date-based folders
const date = new Date()
const folder = `${originalFolder}/${date.getFullYear()}/${date.getMonth() + 1}`

// Random folder for extra uniqueness
const randomFolder = Math.random().toString(36).substring(7)
const folder = `${originalFolder}/${randomFolder}`
```

## Error Handling

### Common Errors

1. **401 Unauthorized**
   - User not authenticated
   - Session expired
   - Invalid auth token

2. **400 Bad Request**
   - No file provided
   - Invalid file type
   - File too large

3. **500 Internal Server Error**
   - S3 connection issues
   - Invalid S3 credentials
   - Network problems

### Error Response Format

```json
{
  "error": "File type not allowed. Allowed types: images, PDF, and text files"
}
```

## Next Steps

After completing this phase:
- Files can be uploaded to temp locations
- Presigned URLs can be generated for temporary access

Proceed to [Phase 03 - File Management](03-management.md) to implement file movement and deletion.
