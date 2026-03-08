# Phase 01 - Setup & Configuration

This phase sets up the foundation for S3/MinIO integration including environment variables, configuration, and the S3 client.

## Environment Variables

Add these to your `.env` file:

```bash
# S3/MinIO Configuration
NEXT_PUBLIC_S3_ENDPOINT=http://localhost:9000
NEXT_PUBLIC_S3_BUCKET=myapp-bucket
S3_REGION=us-east-1
S3_ACCESS_KEY=minioadmin
S3_SECRET_KEY=minioadmin
```

### Variable Breakdown

- **NEXT_PUBLIC_S3_ENDPOINT**: Public endpoint for S3/MinIO (exposed to client for URL generation)
- **NEXT_PUBLIC_S3_BUCKET**: Bucket name (public for URL construction)
- **S3_REGION**: AWS region (default: us-east-1)
- **S3_ACCESS_KEY**: S3 access key (server-side only)
- **S3_SECRET_KEY**: S3 secret key (server-side only)

### Important Notes

- `NEXT_PUBLIC_` prefix makes variables available in browser
- Never expose access keys or secret keys to the client
- For production, use secure secret management (AWS Secrets Manager, etc.)

## S3 Configuration

Create `src/config.ts` if it doesn't exist, or add S3 configuration:

```typescript
export const S3 = {
  endpoint: process.env.NEXT_PUBLIC_S3_ENDPOINT as string,
  bucket: process.env.NEXT_PUBLIC_S3_BUCKET as string,
  region: process.env.S3_REGION || "us-east-1",
  accessKey: process.env.S3_ACCESS_KEY as string,
  secretKey: process.env.S3_SECRET_KEY as string,
};
```

### Configuration Object

This centralizes all S3 settings in one place:
- Easy to import across the application
- Single source of truth for S3 configuration
- Type-safe access to configuration values

## S3 Client

Create `src/lib/s3-client.ts`:

```typescript
import { S3Client, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3"
import { S3 } from "@/config"

export const s3Client = new S3Client({
  region: S3.region,
  endpoint: S3.endpoint,
  credentials: {
    accessKeyId: S3.accessKey,
    secretAccessKey: S3.secretKey,
  },
  forcePathStyle: true,
})

export async function uploadToS3(
  file: Buffer,
  key: string,
  contentType: string
): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: S3.bucket,
    Key: key,
    Body: file,
    ContentType: contentType,
  })

  await s3Client.send(command)

  return `${S3.endpoint}/${S3.bucket}/${key}`
}

export async function deleteFromS3(key: string): Promise<void> {
  const command = new DeleteObjectCommand({
    Bucket: S3.bucket,
    Key: key,
  })

  await s3Client.send(command)
}

export function generateS3Key(folder: string, fileName: string): string {
  const timestamp = Date.now()
  const randomString = Math.random().toString(36).substring(2, 8)
  const extension = fileName.split(".").pop()
  return `${folder}/${timestamp}-${randomString}.${extension}`
}
```

### Key Components

#### S3Client Initialization
- **region**: AWS region or MinIO default
- **endpoint**: S3/MinIO server URL
- **credentials**: Access key and secret key
- **forcePathStyle**: Required for MinIO (uses path-style URLs)

#### uploadToS3 Function
- Accepts file buffer, key, and content type
- Uploads to specified S3 key
- Returns full URL to the uploaded file
- Used by upload route to put files in temp location

#### deleteFromS3 Function
- Accepts S3 key
- Deletes file from bucket
- Used by delete route and cleanup jobs

#### generateS3Key Function
- Generates unique S3 keys
- Format: `folder/timestamp-randomstring.extension`
- Prevents file name collisions
- Example: `opencode/temp/documents/1699876543210-a1b2c3.pdf`

## Install Dependencies

Install required AWS SDK packages:

```bash
npm install @aws-sdk/client-s3 @aws-sdk/s3-request-presigner
```

### Package Purposes

- **@aws-sdk/client-s3**: Core S3 client and commands
- **@aws-sdk/s3-request-presigner**: Generate presigned URLs

## Testing the Setup

### Verify Configuration

```typescript
import { S3 } from '@/config'
import { s3Client } from '@/lib/s3-client'

console.log('S3 Config:', {
  endpoint: S3.endpoint,
  bucket: S3.bucket,
  region: S3.region
})
```

### Test S3 Connection

```typescript
import { ListBucketsCommand } from '@aws-sdk/client-s3'
import { s3Client } from '@/lib/s3-client'

async function testConnection() {
  try {
    const result = await s3Client.send(new ListBucketsCommand({}))
    console.log('Buckets:', result.Buckets)
  } catch (error) {
    console.error('Connection failed:', error)
  }
}
```

## MinIO Setup (Optional)

If using MinIO instead of AWS S3:

### Docker Compose

```yaml
version: '3.8'
services:
  minio:
    image: minio/minio:latest
    ports:
      - "9000:9000"
      - "9001:9001"
    environment:
      MINIO_ROOT_USER: minioadmin
      MINIO_ROOT_PASSWORD: minioadmin
    command: server /data --console-address ":9001"
    volumes:
      - minio_data:/data

volumes:
  minio_data:
```

### Create Bucket

```bash
# Install MinIO client
brew install minio/stable/mc

# Configure client
mc alias set myminio http://localhost:9000 minioadmin minioadmin

# Create bucket
mc mb myminio/myapp-bucket

# Set public policy (if needed)
mc anonymous set download myminio/myapp-bucket
```

## Next Steps

After completing this phase:
- S3 client is ready to use
- Configuration is centralized
- Basic operations (upload, delete) are available

Proceed to [Phase 02 - Upload Routes](02-upload.md) to implement the upload API routes.
