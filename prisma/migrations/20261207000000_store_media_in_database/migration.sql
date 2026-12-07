-- AlterEnum
ALTER TYPE "StorageProvider" ADD VALUE 'DATABASE';

-- AlterTable
ALTER TABLE "media_assets" ADD COLUMN     "data" BYTEA;
