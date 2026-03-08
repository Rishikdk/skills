---
name: minio-s3-setup
description: Comprehensive guidance on implementing MinIO S3 file storage in Next.js applications with temp upload workflow, file movement, and secure file serving.
license: Complete terms in LICENSE.txt
---

This skill guides developers through implementing a complete MinIO/S3 file storage system in Next.js applications with a secure temp-to-final upload workflow.

## Overview

Implement production-ready file storage with:
- **Temp Upload Pattern**: Files upload to temporary location first
- **Secure Movement**: Backend moves files to final location on form submission
- **Authenticated Serving**: Files served through authenticated API routes
- **Presigned URLs**: Temporary access for downloads and external sharing

## Architecture

```
┌─────────────┐      ┌──────────────┐      ┌─────────────┐
│   Frontend  │─────▶│  Upload API  │─────▶│  Temp S3    │
│             │      │              │      │  Location   │
└─────────────┘      └──────────────┘      └─────────────┘
                                                   │
                                                   │ Form Submit
                                                   ▼
┌─────────────┐      ┌──────────────┐      ┌─────────────┐
│   Frontend  │◀─────│  Files API   │◀─────│  Final S3   │
│             │      │              │      │  Location   │
└─────────────┘      └──────────────┘      └─────────────┘
```

## Workflow

1. **User uploads file** → Goes to `temp/` folder in S3
2. **User submits form** → Backend moves files from `temp/` to final location
3. **User views file** → Request goes through authenticated `/api/files/` route
4. **User deletes file** → Authenticated delete removes from S3

## Execution Mode

**Sequential** - Phases should be completed in order as each builds upon the previous.

## Prerequisites

- Next.js 14+ with App Router
- MinIO server or AWS S3 access
- AWS SDK v3 installed (`@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`)
- Authentication system in place

## Phases

Complete these phases in order:

### Phase 01 - Setup & Configuration
- [Environment Variables](phases/01-setup.md#environment-variables)
- [S3 Configuration](phases/01-setup.md#s3-configuration)
- [S3 Client Setup](phases/01-setup.md#s3-client)

### Phase 02 - Upload Routes
- [Temp Upload Route](phases/02-upload.md#temp-upload)
- [Presigned URL Generation](phases/02-upload.md#presigned-url)

### Phase 03 - File Management
- [Move Utility](phases/03-management.md#move-utility)
- [Delete Route](phases/03-management.md#delete-route)
- [Move API Route](phases/03-management.md#move-api)

### Phase 04 - File Serving
- [Dynamic File Route](phases/04-serving.md#file-route)
- [Authentication](phases/04-serving.md#authentication)

### Phase 05 - Frontend Integration
- [Utility Functions](phases/05-frontend.md#utilities)
- [Usage Patterns](phases/05-frontend.md#usage)
- [Form Integration](phases/05-frontend.md#form-integration)

## Key Files Structure

```
src/
├── lib/
│   ├── s3-client.ts          # S3 client and basic operations
│   ├── s3-move.ts            # File movement utilities
│   └── utils.ts              # getFileUrl utility
├── app/api/
│   ├── s3/
│   │   ├── upload/route.ts   # Upload to temp location
│   │   ├── move/route.ts     # Move from temp to final
│   │   ├── delete/route.ts   # Delete files
│   │   └── presigned-url/route.ts  # Generate presigned URLs
│   └── files/
│       └── [...key]/route.ts # Serve files with auth
└── config.ts                 # S3 configuration
```

## Best Practices

1. **Always upload to temp first** - Never upload directly to final location
2. **Move files on form submission** - Backend validates and moves files atomically
3. **Serve through authenticated routes** - Never expose S3 URLs directly
4. **Clean up temp files** - Implement cleanup job for abandoned temp uploads
5. **Validate file types** - Whitelist allowed MIME types
6. **Limit file sizes** - Set reasonable size limits (e.g., 10MB)
7. **Use presigned URLs** - For temporary access and downloads
8. **Handle errors gracefully** - Log errors and return appropriate responses

## Common Patterns

### Upload Pattern
```typescript
// 1. Upload to temp
const formData = new FormData()
formData.append('file', file)
formData.append('folder', 'documents')

const response = await fetch('/api/s3/upload', {
  method: 'POST',
  body: formData
})

const { url, key } = await response.json()
// url: http://minio:9000/bucket/temp/documents/123-abc.pdf
```

### Form Submission Pattern
```typescript
// 2. Submit form with temp URL
const formData = {
  name: 'John Doe',
  documentUrl: tempUrl // temp URL from upload
}

// 3. Backend moves files
const finalUrl = await moveFileFromTemp(formData.documentUrl)
// finalUrl: http://minio:9000/bucket/documents/123-abc.pdf

// 4. Save final URL to database
await prisma.user.create({
  data: {
    name: formData.name,
    documentUrl: finalUrl
  }
})
```

### Display Pattern
```typescript
// 5. Display file using authenticated route
import { getFileUrl } from '@/lib/utils'

<img src={getFileUrl(user.documentUrl)} />
// Renders: /api/files/documents%2F123-abc.pdf
```

## Security Considerations

- All file operations require authentication
- Files served through `/api/files/` check user permissions
- Presigned URLs expire after 1 hour
- File types are validated on upload
- File sizes are limited to prevent abuse
- S3 credentials stored in environment variables

## Troubleshooting

### Common Issues

1. **403 Forbidden on file access**
   - Check authentication status
   - Verify S3 credentials
   - Ensure bucket permissions are correct

2. **Files not moving from temp**
   - Check console for errors
   - Verify S3 permissions (CopyObject, DeleteObject)
   - Ensure temp path contains `/temp/`

3. **Presigned URLs expiring**
   - Default expiration is 1 hour
   - Adjust `expiresIn` parameter if needed
   - Max expiration capped at 1 hour for security

4. **File uploads failing**
   - Check file size limits
   - Verify allowed MIME types
   - Check network connectivity to S3/MinIO

## Resources

- [AWS SDK S3 Client Documentation](https://docs.aws.amazon.com/AWSJavaScriptSDK/v3/latest/clients/client-s3/)
- [MinIO Documentation](https://min.io/docs/minio/linux/operations/)
- [S3 Presigned URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html)
