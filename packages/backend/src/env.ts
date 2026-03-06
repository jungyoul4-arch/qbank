export type Env = {
  Bindings: {
    DB: D1Database;
    BUCKET: R2Bucket;
    JWT_SECRET: string;
    PDF_SERVICE_URL: string;
    R2_PUBLIC_URL: string;
  };
};
