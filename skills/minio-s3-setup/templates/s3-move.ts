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
