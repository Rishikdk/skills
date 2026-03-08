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
  } catch (error) {
    console.error("File fetch error:", error);
    return NextResponse.json(
      { error: "Failed to fetch file" },
      { status: 500 },
    );
  }
}
