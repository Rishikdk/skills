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
