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
