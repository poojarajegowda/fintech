import { S3Client } from "@aws-sdk/client-s3";

let client = null;
let configuredRegion = null;

export const getS3 = () => {
  const region = process.env.AWS_REGION;
  const bucket = process.env.S3_BUCKET;
  if (!region || !bucket) {
    const error = new Error("Document storage is not configured.");
    error.code = "S3_NOT_CONFIGURED";
    throw error;
  }
  if (!client || region !== configuredRegion) {
    client = new S3Client({ region });
    configuredRegion = region;
  }
  return { client, bucket };
};
