export const APP = {
  name: process.env.NEXT_PUBLIC_APP_NAME?.trim() || "MyApp",
  env: process.env.NEXT_PUBLIC_APP_ENV?.trim() || "development",
  url: process.env.NEXT_PUBLIC_APP_URL?.trim(),
}

export const S3 = {
  endpoint: process.env.NEXT_PUBLIC_S3_ENDPOINT as string,
  bucket: process.env.NEXT_PUBLIC_S3_BUCKET as string,
  region: process.env.S3_REGION || "us-east-1",
  accessKey: process.env.S3_ACCESS_KEY as string,
  secretKey: process.env.S3_SECRET_KEY as string,
};
