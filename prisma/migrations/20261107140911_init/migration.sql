-- CreateTable
CREATE TABLE "SchoolDoc" (
    "school" TEXT NOT NULL DEFAULT 'main',
    "data" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "SchoolDoc_pkey" PRIMARY KEY ("school")
);

-- CreateTable
CREATE TABLE "StudentFile" (
    "school" TEXT NOT NULL DEFAULT 'main',
    "sid" INTEGER NOT NULL,
    "data" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "StudentFile_pkey" PRIMARY KEY ("school","sid")
);

-- CreateTable
CREATE TABLE "Prefs" (
    "tz" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Prefs_pkey" PRIMARY KEY ("tz")
);

-- CreateTable
CREATE TABLE "Account" (
    "tz" TEXT NOT NULL,
    "passwordHash" TEXT,
    "passwordSetAt" TIMESTAMP(3),
    "codeHash" TEXT,
    "codeExpires" TIMESTAMP(3),
    "failed" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("tz")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "tz" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeen" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" BIGSERIAL NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tz" TEXT,
    "action" TEXT NOT NULL,
    "target" TEXT,
    "ip" TEXT,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StudentFile_school_updatedAt_idx" ON "StudentFile"("school", "updatedAt");

-- CreateIndex
CREATE INDEX "Session_tz_idx" ON "Session"("tz");

-- CreateIndex
CREATE INDEX "AuditLog_at_idx" ON "AuditLog"("at");

-- CreateIndex
CREATE INDEX "AuditLog_tz_idx" ON "AuditLog"("tz");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_tz_fkey" FOREIGN KEY ("tz") REFERENCES "Account"("tz") ON DELETE CASCADE ON UPDATE CASCADE;
