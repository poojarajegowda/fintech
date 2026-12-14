import { S3Client } from "@aws-sdk/client-s3";

const region = process.env.AWS_REGION;
const bucket = process.env.S3_BUCKET;
const client = region && bucket ? new S3Client({ region }) : null;

export const getS3 = () => {
  if (!client || !bucket) {
    const error = new Error("Document storage is not configured.");
    error.code = "S3_NOT_CONFIGURED";
    throw error;
  }
  return { client, bucket };
};
