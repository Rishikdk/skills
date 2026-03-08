# Phase 03 - File Management

This phase implements file movement utilities and deletion functionality to manage files in S3.

## Move Utility

Create `src/lib/s3-move.ts`:

```typescript
import { CopyObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3"
import { s3Client } from "./s3-client"
import { S3 } from "@/config"

/**
 * Moves a file from temporary location to final location in S3
 * Called by backend services after successful form submission
 * 
 * @param tempUrl - The temporary URL or key
 * @returns The final URL after moving
 */
export async function moveFileFromTemp(tempUrl: string): Promise<string> {
  // If not a temp file, return as-is
  if (!tempUrl || !tempUrl.includes('/temp/')) {
    return tempUrl
  }

  try {
    // Extract the temp key from URL
    const tempKey = tempUrl.includes(S3.endpoint)
      ? tempUrl.split('/').slice(-3).join('/')
      : tempUrl

    // Create final key (remove /temp/ from path)
    const finalKey = tempKey.replace('/temp/', '/')

    // Copy from temp to final location
    const copyCommand = new CopyObjectCommand({
      Bucket: S3.bucket,
      CopySource: `${S3.bucket}/${tempKey}`,
      Key: finalKey,
    })

    await s3Client.send(copyCommand)

    // Delete from temp location
    const deleteCommand = new DeleteObjectCommand({
      Bucket: S3.bucket,
      Key: tempKey,
    })

    await s3Client.send(deleteCommand)

    // Return final URL
    const finalUrl = `${S3.endpoint}/${S3.bucket}/${finalKey}`
    return finalUrl
  } catch (error) {
    console.error('Failed to move file from temp:', error)
    // Return original URL if move fails
    return tempUrl
  }
}

/**
 * Moves multiple files from temporary location to final location in S3
 * 
 * @param tempUrls - Array of temporary URLs
 * @returns Array of final URLs after moving
 */
export async function moveFilesFromTemp(tempUrls: string[]): Promise<string[]> {
  const finalUrls: string[] = []
  
  for (const url of tempUrls) {
    const finalUrl = await moveFileFromTemp(url)
    finalUrls.push(finalUrl)
  }
  
  return finalUrls
}
```

### Move Utility Details

#### moveFileFromTemp Function

**Purpose**: Move single file from temp to final location

**Parameters**:
- `tempUrl`: Full URL or S3 key of temp file

**Returns**: Final URL after successful move

**Logic**:
1. Check if URL contains `/temp/` - skip if not
2. Extract S3 key from full URL if needed
3. Create final key by removing `/temp/` from path
4. Copy file to final location
5. Delete file from temp location
6. Return final URL

**Error Handling**:
- Catches and logs errors
- Returns original URL on failure
- Prevents data loss if move fails

**Example**:

```typescript
// Before: http://minio:9000/bucket/opencode/temp/documents/123-abc.pdf
const finalUrl = await moveFileFromTemp(tempUrl)
// After: http://minio:9000/bucket/opencode/documents/123-abc.pdf
```

#### moveFilesFromTemp Function

**Purpose**: Move multiple files from temp to final locations

**Parameters**:
- `tempUrls`: Array of temp URLs

**Returns**: Array of final URLs

**Note**: Processes files sequentially to avoid rate limiting

### Usage in Services

```typescript
import { moveFileFromTemp } from "@/lib/s3-move"

export async function createUser(data: CreateUserData) {
  const validatedData = validate(CreateUserSchema, data)
  
  // Move uploaded files from temp to final location
  const avatarUrl = validatedData.avatar 
    ? await moveFileFromTemp(validatedData.avatar)
    : null
  
  // Save to database with final URL
  const user = await prisma.user.create({
    data: {
      email: validatedData.email,
      name: validatedData.name,
      avatar: avatarUrl
    }
  })
  
  return user
}
```

### Multiple Files Example

```typescript
import { moveFilesFromTemp } from "@/lib/s3-move"

export async function createReport(data: CreateReportData) {
  const validatedData = validate(CreateReportSchema, data)
  
  // Move multiple files
  const reportUrls = validatedData.reports 
    ? await moveFilesFromTemp(validatedData.reports)
    : []
  
  // Save to database
  const report = await prisma.report.create({
    data: {
      title: validatedData.title,
      files: reportUrls
    }
  })
  
  return report
}
```

## Delete Route

Create `src/app/api/s3/delete/route.ts`:

```typescript
import { NextRequest, NextResponse } from "next/server"
import { getSignedInUser } from "@/features/auth/service"
import { deleteFromS3 } from "@/lib/s3-client"

export async function POST(request: NextRequest) {
  try {
    const user = await getSignedInUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const { key } = body

    if (!key) {
      return NextResponse.json({ error: "No key provided" }, { status: 400 })
    }

    await deleteFromS3(key)

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Delete error:", error)
    return NextResponse.json(
      { error: "Failed to delete file" },
      { status: 500 }
    )
  }
}
```

### Delete Route Details

#### Authentication
- Requires authenticated user
- Add additional authorization checks if needed

#### Request Format
- **Method**: POST
- **Content-Type**: application/json
- **Body**: `{ "key": "documents/file.pdf" }`

#### Response Format

Success:
```json
{
  "success": true
}
```

Error:
```json
{
  "error": "Failed to delete file"
}
```

### Frontend Usage

```typescript
async function deleteFile(key: string) {
  const response = await fetch('/api/s3/delete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ key })
  })

  if (!response.ok) {
    throw new Error('Delete failed')
  }

  return await response.json()
}

// Usage
await deleteFile('documents/old-report.pdf')
```

## Move API Route

Create `src/app/api/s3/move/route.ts`:

```typescript
import { NextRequest, NextResponse } from "next/server"
import { getSignedInUser } from "@/features/auth/service"
import { s3Client } from "@/lib/s3-client"
import { CopyObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3"
import { S3 } from "@/config"

export async function POST(request: NextRequest) {
  try {
    const user = await getSignedInUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const { tempKey } = body

    if (!tempKey) {
      return NextResponse.json({ error: "No temp key provided" }, { status: 400 })
    }

    // Extract the final key (remove /temp/ from path)
    const finalKey = tempKey.replace('/temp/', '/')

    // Copy from temp to final location
    const copyCommand = new CopyObjectCommand({
      Bucket: S3.bucket,
      CopySource: `${S3.bucket}/${tempKey}`,
      Key: finalKey,
    })

    await s3Client.send(copyCommand)

    // Delete from temp location
    const deleteCommand = new DeleteObjectCommand({
      Bucket: S3.bucket,
      Key: tempKey,
    })

    await s3Client.send(deleteCommand)

    const finalUrl = `${S3.endpoint}/${S3.bucket}/${finalKey}`

    return NextResponse.json({
      success: true,
      finalUrl,
      finalKey,
    })
  } catch (error) {
    console.error("Move file error:", error)
    return NextResponse.json(
      { error: "Failed to move file" },
      { status: 500 }
    )
  }
}
```

### Move API Details

#### Purpose
- Expose file movement as API endpoint
- Alternative to using move utility directly in backend
- Useful for client-triggered moves

#### Request Format
- **Method**: POST
- **Content-Type**: application/json
- **Body**: `{ "tempKey": "opencode/temp/documents/file.pdf" }`

#### Response Format

```json
{
  "success": true,
  "finalUrl": "http://minio:9000/bucket/opencode/documents/file.pdf",
  "finalKey": "opencode/documents/file.pdf"
}
```

### Frontend Usage (Optional)

```typescript
async function moveFileFromTemp(tempKey: string) {
  const response = await fetch('/api/s3/move', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ tempKey })
  })

  if (!response.ok) {
    throw new Error('Move failed')
  }

  return await response.json()
}
```

**Note**: Prefer using `moveFileFromTemp` utility in backend services rather than calling this API from frontend for better security.

## Advanced Patterns

### Atomic File Operations

```typescript
export async function updateUserProfile(
  userId: string,
  data: UpdateProfileData
) {
  return await prisma.$transaction(async (tx) => {
    // Get current user data
    const currentUser = await tx.user.findUnique({
      where: { id: userId }
    })
    
    // Move new avatar if provided
    let newAvatarUrl = currentUser?.avatar
    if (data.avatar) {
      newAvatarUrl = await moveFileFromTemp(data.avatar)
    }
    
    // Update user
    const user = await tx.user.update({
      where: { id: userId },
      data: {
        name: data.name,
        avatar: newAvatarUrl
      }
    })
    
    // Delete old avatar if replaced
    if (currentUser?.avatar && currentUser.avatar !== newAvatarUrl) {
      const oldKey = extractS3Key(currentUser.avatar)
      await deleteFromS3(oldKey)
    }
    
    return user
  })
}
```

### Batch Operations

```typescript
export async function cleanupTempFiles(olderThanHours: number = 24) {
  const cutoff = Date.now() - (olderThanHours * 60 * 60 * 1000)
  
  // List all temp files (requires ListObjectsV2 permission)
  const command = new ListObjectsV2Command({
    Bucket: S3.bucket,
    Prefix: 'opencode/temp/'
  })
  
  const response = await s3Client.send(command)
  
  // Delete old files
  for (const object of response.Contents || []) {
    if (object.LastModified && object.LastModified.getTime() < cutoff) {
      await deleteFromS3(object.Key!)
      console.log(`Deleted old temp file: ${object.Key}`)
    }
  }
}
```

### Error Recovery

```typescript
export async function moveFileWithRetry(
  tempUrl: string,
  maxRetries: number = 3
): Promise<string> {
  let lastError: Error | null = null
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await moveFileFromTemp(tempUrl)
    } catch (error) {
      lastError = error as Error
      console.error(`Move attempt ${attempt} failed:`, error)
      
      if (attempt < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, 1000 * attempt))
      }
    }
  }
  
  throw lastError
}
```

## Testing

### Test Move Utility

```typescript
// Test file movement
const tempUrl = 'http://minio:9000/bucket/temp/docs/file.pdf'
const finalUrl = await moveFileFromTemp(tempUrl)
console.log('Final URL:', finalUrl)
// Expected: http://minio:9000/bucket/docs/file.pdf
```

### Test Delete Route

```bash
curl -X POST http://localhost:3000/api/s3/delete \
  -H "Content-Type: application/json" \
  -H "Cookie: your-auth-cookie" \
  -d '{"key": "documents/old-file.pdf"}'
```

## Security Considerations

1. **Authorization**: Add ownership checks before allowing delete
2. **Validation**: Verify key format before operations
3. **Audit**: Log file operations for compliance
4. **Rate Limiting**: Implement rate limits for delete operations

```typescript
// Example authorization check
export async function deleteFile(key: string, userId: string) {
  // Verify user owns the file
  const file = await prisma.file.findFirst({
    where: { key, userId }
  })
  
  if (!file) {
    throw new Error('File not found or access denied')
  }
  
  await deleteFromS3(key)
  await prisma.file.delete({ where: { id: file.id } })
}
```

## Next Steps

After completing this phase:
- Files can be moved from temp to final locations
- Files can be deleted
- Backend services can manage file lifecycle

Proceed to [Phase 04 - File Serving](04-serving.md) to implement authenticated file serving.
