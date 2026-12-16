CREATE TABLE `guest_otp_challenges` (
    `id` VARCHAR(191) NOT NULL,
    `reservationId` VARCHAR(191) NOT NULL,
    `emailHash` CHAR(64) NOT NULL,
    `purpose` ENUM('BOOKING_LOOKUP','CANCELLATION') NOT NULL,
    `codeHash` CHAR(64) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `attemptCount` INTEGER NOT NULL DEFAULT 0,
    `maxAttempts` INTEGER NOT NULL DEFAULT 5,
    `usedAt` DATETIME(3) NULL,
    `invalidatedAt` DATETIME(3) NULL,
    `providerSentAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `guest_otp_lookup_idx`(`reservationId`,`emailHash`,`purpose`,`createdAt`),
    INDEX `guest_otp_email_expiry_idx`(`emailHash`,`purpose`,`expiresAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `guest_otp_challenges_attemptCount_valid` CHECK (`attemptCount` >= 0 AND `attemptCount` <= `maxAttempts`),
    CONSTRAINT `guest_otp_challenges_reservationId_fkey` FOREIGN KEY (`reservationId`) REFERENCES `reservations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `guest_access_sessions` (
    `id` VARCHAR(191) NOT NULL,
    `reservationId` VARCHAR(191) NOT NULL,
    `emailHash` CHAR(64) NOT NULL,
    `tokenHash` CHAR(64) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    UNIQUE INDEX `guest_access_sessions_tokenHash_key`(`tokenHash`),
    INDEX `guest_access_sessions_reservationId_expiresAt_idx`(`reservationId`,`expiresAt`),
    INDEX `guest_access_sessions_emailHash_expiresAt_idx`(`emailHash`,`expiresAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `guest_access_sessions_reservationId_fkey` FOREIGN KEY (`reservationId`) REFERENCES `reservations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `guest_booking_rate_limits` (
    `keyHash` CHAR(64) NOT NULL,
    `windowStartedAt` DATETIME(3) NOT NULL,
    `attemptCount` INTEGER NOT NULL DEFAULT 0,
    `updatedAt` DATETIME(3) NOT NULL,
    PRIMARY KEY (`keyHash`),
    CONSTRAINT `guest_booking_rate_limits_attempts_nonnegative` CHECK (`attemptCount` >= 0)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `cancellation_requests` (
    `id` VARCHAR(191) NOT NULL,
    `reservationId` VARCHAR(191) NOT NULL,
    `reason` VARCHAR(500) NOT NULL,
    `status` ENUM('PENDING_REVIEW','APPROVED','DENIED','CANCELLED') NOT NULL DEFAULT 'PENDING_REVIEW',
    `decision` ENUM('NOT_REVIEWED','FULL_REFUND_ELIGIBLE','NO_REFUND','EXACTLY_24_HOURS','NO_SHOW_MANUAL_REVIEW','MANUAL_REVIEW') NOT NULL DEFAULT 'NOT_REVIEWED',
    `refundEligible` BOOLEAN NOT NULL DEFAULT false,
    `requestedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `requestedByEmail` VARCHAR(254) NOT NULL,
    `decidedAt` DATETIME(3) NULL,
    `decidedByUserId` VARCHAR(191) NULL,
    `decisionNote` VARCHAR(500) NULL,
    `refundRequestId` VARCHAR(191) NULL,
    INDEX `cancellation_requests_reservationId_requestedAt_idx`(`reservationId`,`requestedAt`),
    INDEX `cancellation_requests_status_requestedAt_idx`(`status`,`requestedAt`),
    INDEX `cancellation_requests_decision_requestedAt_idx`(`decision`,`requestedAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `cancellation_requests_reservationId_fkey` FOREIGN KEY (`reservationId`) REFERENCES `reservations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
