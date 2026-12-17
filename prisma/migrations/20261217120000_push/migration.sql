-- CreateTable
CREATE TABLE "PushSub" (
    "endpoint" TEXT NOT NULL,
    "tz" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PushSub_pkey" PRIMARY KEY ("endpoint")
);

-- CreateTable
CREATE TABLE "PushSent" (
    "tz" TEXT NOT NULL,
    "ids" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PushSent_pkey" PRIMARY KEY ("tz")
);

-- CreateTable
CREATE TABLE "ServerKey" (
    "name" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    CONSTRAINT "ServerKey_pkey" PRIMARY KEY ("name")
);

-- CreateIndex
CREATE INDEX "PushSub_tz_idx" ON "PushSub"("tz");
