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
