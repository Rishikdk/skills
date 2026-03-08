# Phase 05 - Frontend Integration

This phase covers frontend integration patterns, utility functions, and complete form workflows with file uploads.

## Utility Functions

### File Upload Utility

Create `src/lib/file-utils.ts`:

```typescript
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
```

### Presigned URL Utility

```typescript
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
```

## Usage Patterns

### Simple File Upload Component

```typescript
'use client'

import { useState } from 'react'
import { uploadFile, formatFileSize } from '@/lib/file-utils'

export default function FileUpload() {
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState<any>(null)
  const [error, setError] = useState<string | null>(null)

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setUploading(true)
    setError(null)
    setProgress(0)

    try {
      const uploadResult = await uploadFile(file, 'documents')
      setResult(uploadResult)
      setProgress(100)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <input
          type="file"
          onChange={handleUpload}
          disabled={uploading}
          className="block w-full text-sm text-gray-500
            file:mr-4 file:py-2 file:px-4
            file:rounded-full file:border-0
            file:text-sm file:font-semibold
            file:bg-blue-50 file:text-blue-700
            hover:file:bg-blue-100"
        />
      </div>

      {uploading && (
        <div className="w-full bg-gray-200 rounded-full h-2">
          <div
            className="bg-blue-600 h-2 rounded-full transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
          {error}
        </div>
      )}

      {result && (
        <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
          <p className="font-medium">Upload successful!</p>
          <p className="text-sm text-gray-600">
            Size: {formatFileSize(result.fileSize)}
          </p>
        </div>
      )}
    </div>
  )
}
```

### Image Upload with Preview

```typescript
'use client'

import { useState, useRef } from 'react'
import { uploadFile } from '@/lib/file-utils'
import { getFileUrl } from '@/lib/utils'

interface ImageUploadProps {
  value?: string
  onChange: (url: string) => void
  folder?: string
}

export default function ImageUpload({ 
  value, 
  onChange, 
  folder = 'images' 
}: ImageUploadProps) {
  const [uploading, setUploading] = useState(false)
  const [preview, setPreview] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    // Validate file type
    if (!file.type.startsWith('image/')) {
      alert('Please select an image file')
      return
    }

    // Show preview
    const reader = new FileReader()
    reader.onload = (e) => setPreview(e.target?.result as string)
    reader.readAsDataURL(file)

    setUploading(true)
    try {
      const result = await uploadFile(file, folder)
      onChange(result.url)
    } catch (error) {
      console.error('Upload failed:', error)
      alert('Upload failed')
      setPreview(null)
    } finally {
      setUploading(false)
    }
  }

  const displayUrl = preview || (value ? getFileUrl(value) : null)

  return (
    <div className="space-y-4">
      <div
        onClick={() => inputRef.current?.click()}
        className="relative w-32 h-32 border-2 border-dashed border-gray-300 
          rounded-lg overflow-hidden cursor-pointer hover:border-gray-400 
          transition-colors flex items-center justify-center"
      >
        {displayUrl ? (
          <img
            src={displayUrl}
            alt="Preview"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="text-center text-gray-500">
            <svg className="mx-auto h-8 w-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} 
                d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
            </svg>
            <p className="text-xs mt-1">Upload</p>
          </div>
        )}
        
        {uploading && (
          <div className="absolute inset-0 bg-black bg-opacity-50 
            flex items-center justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white" />
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleUpload}
        disabled={uploading}
        className="hidden"
      />
    </div>
  )
}
```

### Multiple File Upload

```typescript
'use client'

import { useState } from 'react'
import { uploadMultipleFiles, formatFileSize } from '@/lib/file-utils'

export default function MultipleFileUpload() {
  const [uploading, setUploading] = useState(false)
  const [files, setFiles] = useState<any[]>([])

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files
    if (!fileList || fileList.length === 0) return

    setUploading(true)
    try {
      const results = await uploadMultipleFiles(fileList, 'documents')
      setFiles(results)
    } catch (error) {
      console.error('Upload failed:', error)
      alert('Upload failed')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-4">
      <input
        type="file"
        multiple
        onChange={handleUpload}
        disabled={uploading}
        className="block w-full"
      />

      {uploading && <p>Uploading files...</p>}

      {files.length > 0 && (
        <ul className="space-y-2">
          {files.map((file, index) => (
            <li key={index} className="p-3 bg-gray-50 rounded-lg">
              <p className="font-medium">{file.fileName}</p>
              <p className="text-sm text-gray-600">
                {formatFileSize(file.fileSize)} - {file.fileType}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
```

## Form Integration

### Complete Form Example with File Upload

```typescript
'use client'

import { useState } from 'react'
import { uploadFile } from '@/lib/file-utils'
import { getFileUrl } from '@/lib/utils'

interface FormData {
  name: string
  email: string
  avatarUrl?: string
  documentUrl?: string
}

export default function UserForm() {
  const [formData, setFormData] = useState<FormData>({
    name: '',
    email: '',
  })
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [uploadingDocument, setUploadingDocument] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setUploadingAvatar(true)
    try {
      const result = await uploadFile(file, 'avatars')
      setFormData(prev => ({ ...prev, avatarUrl: result.url }))
    } catch (error) {
      console.error('Avatar upload failed:', error)
      alert('Failed to upload avatar')
    } finally {
      setUploadingAvatar(false)
    }
  }

  const handleDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setUploadingDocument(true)
    try {
      const result = await uploadFile(file, 'documents')
      setFormData(prev => ({ ...prev, documentUrl: result.url }))
    } catch (error) {
      console.error('Document upload failed:', error)
      alert('Failed to upload document')
    } finally {
      setUploadingDocument(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)

    try {
      const response = await fetch('/api/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formData),
      })

      if (!response.ok) throw new Error('Failed to create user')

      const user = await response.json()
      console.log('Created user:', user)
      alert('User created successfully!')
      
      // Reset form
      setFormData({ name: '', email: '' })
    } catch (error) {
      console.error('Submit failed:', error)
      alert('Failed to create user')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-md">
      <div>
        <label className="block text-sm font-medium mb-2">Name</label>
        <input
          type="text"
          value={formData.name}
          onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
          required
          className="w-full px-3 py-2 border rounded-lg"
        />
      </div>

      <div>
        <label className="block text-sm font-medium mb-2">Email</label>
        <input
          type="email"
          value={formData.email}
          onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
          required
          className="w-full px-3 py-2 border rounded-lg"
        />
      </div>

      <div>
        <label className="block text-sm font-medium mb-2">Avatar</label>
        <div className="flex items-center gap-4">
          <input
            type="file"
            accept="image/*"
            onChange={handleAvatarUpload}
            disabled={uploadingAvatar}
            className="flex-1"
          />
          {formData.avatarUrl && (
            <img
              src={getFileUrl(formData.avatarUrl)}
              alt="Avatar preview"
              className="w-16 h-16 rounded-full object-cover"
            />
          )}
        </div>
        {uploadingAvatar && <p className="text-sm text-gray-500 mt-1">Uploading...</p>}
      </div>

      <div>
        <label className="block text-sm font-medium mb-2">Document</label>
        <input
          type="file"
          accept=".pdf,.doc,.docx"
          onChange={handleDocumentUpload}
          disabled={uploadingDocument}
          className="w-full"
        />
        {uploadingDocument && <p className="text-sm text-gray-500 mt-1">Uploading...</p>}
        {formData.documentUrl && (
          <p className="text-sm text-green-600 mt-1">✓ Document uploaded</p>
        )}
      </div>

      <button
        type="submit"
        disabled={submitting || uploadingAvatar || uploadingDocument}
        className="w-full py-2 px-4 bg-blue-600 text-white rounded-lg 
          hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {submitting ? 'Creating...' : 'Create User'}
      </button>
    </form>
  )
}
```

### Backend Service Integration

```typescript
// src/features/users/service.ts
import { prisma } from '@/lib/prisma'
import { moveFileFromTemp } from '@/lib/s3-move'
import { CreateUserData, UpdateUserData } from './types'

export async function createUser(data: CreateUserData) {
  // Move uploaded files from temp to final location
  const avatarUrl = data.avatar ? await moveFileFromTemp(data.avatar) : null
  const documentUrl = data.document ? await moveFileFromTemp(data.document) : null

  // Create user with final URLs
  const user = await prisma.user.create({
    data: {
      name: data.name,
      email: data.email,
      avatar: avatarUrl,
      document: documentUrl,
    }
  })

  return user
}

export async function updateUser(id: string, data: UpdateUserData) {
  const currentUser = await prisma.user.findUnique({
    where: { id }
  })

  if (!currentUser) {
    throw new Error('User not found')
  }

  // Move new files if provided
  let avatarUrl = currentUser.avatar
  if (data.avatar) {
    avatarUrl = await moveFileFromTemp(data.avatar)
  }

  let documentUrl = currentUser.document
  if (data.document) {
    documentUrl = await moveFileFromTemp(data.document)
  }

  // Update user
  const user = await prisma.user.update({
    where: { id },
    data: {
      name: data.name,
      email: data.email,
      avatar: avatarUrl,
      document: documentUrl,
    }
  })

  return user
}
```

### API Route for Form Submission

```typescript
// src/app/api/users/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { createUser } from '@/features/users/service'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    
    // Validate input
    if (!body.name || !body.email) {
      return NextResponse.json(
        { error: 'Name and email are required' },
        { status: 400 }
      )
    }

    // Create user (moves files from temp)
    const user = await createUser({
      name: body.name,
      email: body.email,
      avatar: body.avatarUrl,
      document: body.documentUrl,
    })

    return NextResponse.json(user, { status: 201 })
  } catch (error) {
    console.error('Create user error:', error)
    return NextResponse.json(
      { error: 'Failed to create user' },
      { status: 500 }
    )
  }
}
```

## Complete Example: Doctor Registration

Here's a complete example based on the actual implementation:

```typescript
// Frontend Component
'use client'

import { useState } from 'react'
import { uploadFile } from '@/lib/file-utils'

interface DoctorForm {
  name: string
  email: string
  phoneNumber: string
  licenseNumber: string
  specialization: string
  image?: string
  contract?: string
}

export default function DoctorRegistration() {
  const [form, setForm] = useState<DoctorForm>({
    name: '',
    email: '',
    phoneNumber: '',
    licenseNumber: '',
    specialization: '',
  })
  const [uploading, setUploading] = useState({ image: false, contract: false })

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'image' | 'contract'
  ) => {
    const file = e.target.files?.[0]
    if (!file) return

    setUploading(prev => ({ ...prev, [field]: true }))
    try {
      const result = await uploadFile(file, field === 'image' ? 'avatars' : 'contracts')
      setForm(prev => ({ ...prev, [field]: result.url }))
    } catch (error) {
      console.error(`${field} upload failed:`, error)
      alert(`Failed to upload ${field}`)
    } finally {
      setUploading(prev => ({ ...prev, [field]: false }))
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    const response = await fetch('/api/doctors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })

    if (!response.ok) {
      const error = await response.json()
      alert(error.message || 'Failed to create doctor')
      return
    }

    alert('Doctor created successfully!')
    setForm({
      name: '',
      email: '',
      phoneNumber: '',
      licenseNumber: '',
      specialization: '',
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 max-w-2xl mx-auto p-6">
      {/* Text fields */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium mb-2">Name</label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm(prev => ({ ...prev, name: e.target.value }))}
            required
            className="w-full px-3 py-2 border rounded-lg"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-2">Email</label>
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm(prev => ({ ...prev, email: e.target.value }))}
            required
            className="w-full px-3 py-2 border rounded-lg"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-2">Phone</label>
          <input
            type="tel"
            value={form.phoneNumber}
            onChange={(e) => setForm(prev => ({ ...prev, phoneNumber: e.target.value }))}
            required
            className="w-full px-3 py-2 border rounded-lg"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-2">License Number</label>
          <input
            type="text"
            value={form.licenseNumber}
            onChange={(e) => setForm(prev => ({ ...prev, licenseNumber: e.target.value }))}
            required
            className="w-full px-3 py-2 border rounded-lg"
          />
        </div>

        <div className="col-span-2">
          <label className="block text-sm font-medium mb-2">Specialization</label>
          <input
            type="text"
            value={form.specialization}
            onChange={(e) => setForm(prev => ({ ...prev, specialization: e.target.value }))}
            required
            className="w-full px-3 py-2 border rounded-lg"
          />
        </div>
      </div>

      {/* File uploads */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium mb-2">Profile Image</label>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => handleFileUpload(e, 'image')}
            disabled={uploading.image}
            className="w-full"
          />
          {uploading.image && <p className="text-sm text-gray-500 mt-1">Uploading...</p>}
        </div>

        <div>
          <label className="block text-sm font-medium mb-2">Contract</label>
          <input
            type="file"
            accept=".pdf"
            onChange={(e) => handleFileUpload(e, 'contract')}
            disabled={uploading.contract}
            className="w-full"
          />
          {uploading.contract && <p className="text-sm text-gray-500 mt-1">Uploading...</p>}
        </div>
      </div>

      <button
        type="submit"
        disabled={uploading.image || uploading.contract}
        className="w-full py-2 px-4 bg-blue-600 text-white rounded-lg 
          hover:bg-blue-700 disabled:opacity-50"
      >
        Register Doctor
      </button>
    </form>
  )
}
```

```typescript
// Backend Service
// src/features/doctors/service.ts
import { prisma } from '@/lib/prisma'
import { moveFileFromTemp } from '@/lib/s3-move'
import { CreateDoctor } from './validations'
import { validate } from '@/lib/validation'

export async function createDoctor(data: CreateDoctorData) {
  const attributes = validate(CreateDoctor, data);

  // Move files from temp to final location
  const [image, contract] = await Promise.all([
    attributes.image ? moveFileFromTemp(attributes.image) : null,
    attributes.contract ? moveFileFromTemp(attributes.contract) : null,
  ])

  // Check for existing user
  const existingUser = await prisma.user.findUnique({
    where: { email: attributes.email },
  });

  if (existingUser) {
    throw new InvalidDataError({
      email: "Email is already in use",
    });
  }

  // Check for existing doctor
  const existingDoctor = await prisma.doctor.findFirst({
    where: {
      OR: [
        { phoneNumber: attributes.phoneNumber },
        { licenseNumber: attributes.licenseNumber },
      ],
    },
  });

  if (existingDoctor) {
    throw new InvalidDataError({
      phoneNumber: "Phone number or license number already exists",
    });
  }

  // Create doctor with final file URLs
  const doctor = await prisma.doctor.create({
    data: {
      name: attributes.name,
      email: attributes.email,
      phoneNumber: attributes.phoneNumber,
      licenseNumber: attributes.licenseNumber,
      specialization: attributes.specialization,
      image,
      contract,
    },
  });

  return doctor;
}
```

## Best Practices

1. **Validate early**: Check file types and sizes before upload
2. **Show progress**: Indicate upload status to users
3. **Handle errors gracefully**: Provide clear error messages
4. **Clean up temp files**: Implement cleanup for abandoned uploads
5. **Use appropriate folders**: Organize files logically
6. **Optimize images**: Consider client-side image optimization
7. **Secure endpoints**: Always authenticate and authorize
8. **Test edge cases**: Empty files, large files, network failures

## Summary

You now have a complete MinIO/S3 file storage system with:
- ✅ S3 client and configuration
- ✅ Temp upload workflow
- ✅ File movement utilities
- ✅ Authenticated file serving
- ✅ Frontend integration patterns
- ✅ Complete form examples
- ✅ Backend service integration

This pattern ensures files are securely managed throughout their lifecycle while maintaining a clean separation between temporary and permanent storage.
