# Phase 04 - File Serving

This phase implements authenticated file serving through a dynamic API route that securely serves files from S3.

## Dynamic File Route

Create `src/app/api/files/[...key]/route.ts`:

```typescript
import { NextRequest, NextResponse } from "next/server";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedInUser } from "@/features/auth/service";
import { s3Client } from "@/lib/s3-client";
import { S3 } from "@/config";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ key: string[] }> },
) {
  try {
    const user = await getSignedInUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { key: keyParts } = await params;
    const key = keyParts.join("/");

    if (!key) {
      return NextResponse.json({ error: "No key provided" }, { status: 400 });
    }

    const command = new GetObjectCommand({
      Bucket: S3.bucket,
      Key: decodeURIComponent(key),
    });

    const presignedUrl = await getSignedUrl(s3Client, command, {
      expiresIn: 3600,
    });

    return NextResponse.redirect(presignedUrl);
    // Alternative: Stream file content directly (commented out)
    // const response = await s3Client.send(command)

    // if (!response.Body) {
    //   return NextResponse.json({ error: "File not found" }, { status: 404 })
    // }

    // const body = await response.Body.transformToByteArray()
    // const contentType = response.ContentType || "application/octet-stream"

    // return new NextResponse(Buffer.from(body), {
    //   headers: {
    //     "Content-Type": contentType,
    //     "Content-Length": body.length.toString(),
    //     "Cache-Control": "public, max-age=31536000, immutable",
    //   },
    // })
  } catch (error) {
    console.error("File fetch error:", error);
    return NextResponse.json(
      { error: "Failed to fetch file" },
      { status: 500 },
    );
  }
}
```

### Route Details

#### URL Pattern
- **Route**: `/api/files/[...key]`
- **Example**: `/api/files/documents%2Freport.pdf`
- **Catch-all**: Matches any nested path

#### Authentication
- Requires authenticated user
- Returns 401 if not authenticated
- Add authorization checks as needed

#### Key Extraction
- Joins path segments to form complete S3 key
- Decodes URI-encoded key
- Handles nested folder structures

### Two Implementation Approaches

#### Option 1: Presigned URL Redirect (Recommended)

```typescript
const presignedUrl = await getSignedUrl(s3Client, command, {
  expiresIn: 3600,
});

return NextResponse.redirect(presignedUrl);
```

**Pros**:
- Faster (direct S3 access)
- Reduces server load
- Better for large files

**Cons**:
- Exposes S3 endpoint (presigned URL)
- Harder to add custom headers

#### Option 2: Stream Through Server

```typescript
const response = await s3Client.send(command)
const body = await response.Body.transformToByteArray()

return new NextResponse(Buffer.from(body), {
  headers: {
    "Content-Type": response.ContentType || "application/octet-stream",
    "Content-Length": body.length.toString(),
    "Cache-Control": "public, max-age=31536000, immutable",
  },
})
```

**Pros**:
- Complete control over response
- Can add custom headers
- Hides S3 endpoint

**Cons**:
- Higher server load
- Slower for large files
- Uses more bandwidth

### Route Behavior

1. **Request**: `GET /api/files/documents%2Freport.pdf`
2. **Auth Check**: Verify user is authenticated
3. **Key Decode**: Decode `%2F` to `/`
4. **S3 Fetch**: Get file from S3
5. **Response**: Redirect to presigned URL or stream content

## Authentication

### Basic Auth Check

```typescript
const user = await getSignedInUser();
if (!user) {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
```

### Enhanced Authorization

```typescript
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ key: string[] }> },
) {
  const user = await getSignedInUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { key: keyParts } = await params;
  const key = keyParts.join("/");
  
  // Check if user has permission to access this file
  const hasAccess = await checkFileAccess(user.id, key);
  if (!hasAccess) {
    return NextResponse.json({ error: "Access denied" }, { status: 403 });
  }

  // ... rest of the implementation
}

async function checkFileAccess(userId: string, fileKey: string): Promise<boolean> {
  // Check database for file ownership
  const file = await prisma.file.findFirst({
    where: {
      key: fileKey,
      OR: [
        { ownerId: userId },
        { isPublic: true },
        { sharedWith: { some: { id: userId } } }
      ]
    }
  });
  
  return !!file;
}
```

### Role-Based Access

```typescript
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ key: string[] }> },
) {
  const user = await getSignedInUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { key: keyParts } = await params;
  const key = keyParts.join("/");
  
  // Admin has access to everything
  if (user.role === 'admin') {
    return serveFile(key);
  }
  
  // Check folder-based permissions
  if (key.startsWith('admin/') && user.role !== 'admin') {
    return NextResponse.json({ error: "Access denied" }, { status: 403 });
  }
  
  if (key.startsWith('users/') && !key.includes(`users/${user.id}/`)) {
    return NextResponse.json({ error: "Access denied" }, { status: 403 });
  }

  return serveFile(key);
}

async function serveFile(key: string) {
  const command = new GetObjectCommand({
    Bucket: S3.bucket,
    Key: decodeURIComponent(key),
  });

  const presignedUrl = await getSignedUrl(s3Client, command, {
    expiresIn: 3600,
  });

  return NextResponse.redirect(presignedUrl);
}
```

## Utility Function

Create or update `src/lib/utils.ts`:

```typescript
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
```

### getFileUrl Function Details

**Purpose**: Convert S3 URLs/keys to authenticated API URLs

**Parameters**:
- `s3Key`: S3 key or full URL (string or array)

**Returns**: Authenticated file URL(s)

**Behavior**:
1. Handles both full URLs and raw S3 keys
2. Extracts key from full URL if needed
3. Encodes key for URL safety
4. Returns `/api/files/` prefixed URL

**Examples**:

```typescript
// From full URL
const url1 = getFileUrl('http://minio:9000/bucket/documents/report.pdf')
// Returns: "/api/files/documents%2Freport.pdf"

// From S3 key
const url2 = getFileUrl('documents/report.pdf')
// Returns: "/api/files/documents%2Freport.pdf"

// Array of URLs
const urls = getFileUrl(['docs/a.pdf', 'docs/b.pdf'])
// Returns: ["/api/files/docs%2Fa.pdf", "/api/files/docs%2Fb.pdf"]

// Empty handling
const empty = getFileUrl('')
// Returns: ""

const nullUrl = getFileUrl(null)
// Returns: ""
```

## Frontend Usage

### Display Images

```typescript
import { getFileUrl } from '@/lib/utils'

function UserProfile({ user }: { user: User }) {
  return (
    <div>
      <img 
        src={getFileUrl(user.avatar)} 
        alt={user.name}
        className="w-16 h-16 rounded-full"
      />
      <h2>{user.name}</h2>
    </div>
  )
}
```

### Download Links

```typescript
function FileList({ files }: { files: File[] }) {
  return (
    <ul>
      {files.map(file => (
        <li key={file.id}>
          <a 
            href={getFileUrl(file.url)}
            target="_blank"
            rel="noopener noreferrer"
          >
            {file.name}
          </a>
        </li>
      ))}
    </ul>
  )
}
```

### Multiple Images

```typescript
function ImageGallery({ images }: { images: string[] }) {
  const imageUrls = getFileUrl(images)
  
  return (
    <div className="grid grid-cols-3 gap-4">
      {imageUrls.map((url, index) => (
        <img 
          key={index}
          src={url}
          alt={`Image ${index + 1}`}
          className="w-full h-32 object-cover"
        />
      ))}
    </div>
  )
}
```

## Advanced Features

### Image Optimization

```typescript
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ key: string[] }> },
) {
  const user = await getSignedInUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { key: keyParts } = await params;
  const key = keyParts.join("/");
  
  const { searchParams } = new URL(request.url);
  const width = searchParams.get('width');
  const height = searchParams.get('height');

  const command = new GetObjectCommand({
    Bucket: S3.bucket,
    Key: decodeURIComponent(key),
  });

  const response = await s3Client.send(command);
  
  if (!response.Body) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  let buffer = Buffer.from(await response.Body.transformToByteArray());

  // Resize image if dimensions provided
  if (width || height) {
    buffer = await sharp(buffer)
      .resize(
        width ? parseInt(width) : undefined,
        height ? parseInt(height) : undefined
      )
      .toBuffer();
  }

  return new NextResponse(buffer, {
    headers: {
      "Content-Type": response.ContentType || "image/jpeg",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}

// Usage: /api/files/avatar.jpg?width=200&height=200
```

### Caching

```typescript
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ key: string[] }> },
) {
  // ... auth checks

  const command = new GetObjectCommand({
    Bucket: S3.bucket,
    Key: decodeURIComponent(key),
  });

  const response = await s3Client.send(command);
  
  if (!response.Body) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const body = await response.Body.transformToByteArray();
  
  // Generate ETag from content
  const etag = `"${createHash('md5').update(body).digest('hex')}"`;
  
  // Check if client has cached version
  if (request.headers.get('if-none-match') === etag) {
    return new NextResponse(null, { status: 304 });
  }

  return new NextResponse(Buffer.from(body), {
    headers: {
      "Content-Type": response.ContentType || "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
      "ETag": etag,
    },
  });
}
```

## Testing

### Test File Access

```bash
# Should fail without auth
curl http://localhost:3000/api/files/documents%2Freport.pdf

# Should succeed with auth
curl -H "Cookie: your-auth-cookie" \
  http://localhost:3000/api/files/documents%2Freport.pdf
```

### Test Utility Function

```typescript
import { getFileUrl } from '@/lib/utils'

console.log(getFileUrl('docs/report.pdf'))
// Expected: "/api/files/docs%2Freport.pdf"

console.log(getFileUrl('http://minio:9000/bucket/docs/report.pdf'))
// Expected: "/api/files/docs%2Freport.pdf"
```

## Security Best Practices

1. **Always authenticate**: Never serve files without auth check
2. **Authorize access**: Check file ownership or permissions
3. **Validate keys**: Ensure key format is expected
4. **Rate limit**: Prevent abuse of file serving
5. **Log access**: Track file access for audit trails
6. **Use HTTPS**: Ensure all file transfers are encrypted

## Performance Tips

1. **Use presigned URLs**: Reduces server load
2. **Implement caching**: Cache headers and CDN
3. **Lazy load images**: Load images only when needed
4. **Optimize images**: Resize on the fly
5. **Use CDN**: Distribute file serving globally

## Next Steps

After completing this phase:
- Files are served securely through authenticated routes
- Frontend can display files using `getFileUrl()` utility
- Access control is enforced

Proceed to [Phase 05 - Frontend Integration](05-frontend.md) to implement complete frontend integration patterns.
