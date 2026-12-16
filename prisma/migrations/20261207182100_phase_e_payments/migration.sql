CREATE TABLE `payments` (
    `id` VARCHAR(191) NOT NULL,
    `reservationId` VARCHAR(191) NOT NULL,
    `provider` ENUM('MIDTRANS', 'MANUAL') NOT NULL,
    `method` ENUM('MIDTRANS_SNAP', 'CASH', 'BANK_TRANSFER', 'QRIS_MANUAL') NOT NULL,
    `status` ENUM('PENDING', 'PAID', 'FAILED', 'EXPIRED', 'CANCELLED', 'REFUND_PENDING', 'REFUNDED') NOT NULL DEFAULT 'PENDING',
    `currency` VARCHAR(3) NOT NULL DEFAULT 'IDR',
    `grossAmount` BIGINT NOT NULL,
    `externalReference` VARCHAR(191) NULL,
    `offlineReference` VARCHAR(191) NULL,
    `recordedByUserId` VARCHAR(191) NULL,
    `paidAt` DATETIME(3) NULL,
    `expiresAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    UNIQUE INDEX `payments_reservationId_key`(`reservationId`),
    UNIQUE INDEX `payments_externalReference_key`(`externalReference`),
    INDEX `payments_status_expiresAt_idx`(`status`, `expiresAt`),
    INDEX `payments_provider_status_idx`(`provider`, `status`),
    PRIMARY KEY (`id`),
    CONSTRAINT `payments_gross_nonnegative` CHECK (`grossAmount` >= 0),
    CONSTRAINT `payments_reservationId_fkey` FOREIGN KEY (`reservationId`) REFERENCES `reservations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `payment_attempts` (
    `id` VARCHAR(191) NOT NULL,
    `paymentId` VARCHAR(191) NOT NULL,
    `providerOrderId` VARCHAR(191) NOT NULL,
    `status` ENUM('CREATED', 'PENDING', 'SETTLEMENT', 'EXPIRED', 'FAILED', 'CANCELLED') NOT NULL DEFAULT 'CREATED',
    `redirectUrl` TEXT NULL,
    `expiresAt` DATETIME(3) NULL,
    `providerRequestId` VARCHAR(191) NULL,
    `errorCode` VARCHAR(100) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    UNIQUE INDEX `payment_attempts_providerOrderId_key`(`providerOrderId`),
    INDEX `payment_attempts_paymentId_createdAt_idx`(`paymentId`, `createdAt`),
    INDEX `payment_attempts_status_expiresAt_idx`(`status`, `expiresAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `payment_attempts_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `payments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `payment_webhook_events` (
    `id` VARCHAR(191) NOT NULL,
    `provider` ENUM('MIDTRANS', 'MANUAL') NOT NULL,
    `eventKey` VARCHAR(191) NOT NULL,
    `providerOrderId` VARCHAR(191) NOT NULL,
    `statusCode` VARCHAR(16) NULL,
    `transactionStatus` VARCHAR(64) NULL,
    `fraudStatus` VARCHAR(32) NULL,
    `grossAmount` BIGINT NULL,
    `signatureValid` BOOLEAN NOT NULL,
    `status` ENUM('RECEIVED', 'DUPLICATE', 'IGNORED', 'PROCESSED', 'FAILED') NOT NULL DEFAULT 'RECEIVED',
    `processingError` VARCHAR(500) NULL,
    `receivedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `processedAt` DATETIME(3) NULL,
    `paymentId` VARCHAR(191) NULL,
    UNIQUE INDEX `payment_webhook_events_eventKey_key`(`eventKey`),
    INDEX `payment_webhook_events_providerOrderId_receivedAt_idx`(`providerOrderId`, `receivedAt`),
    INDEX `payment_webhook_events_status_receivedAt_idx`(`status`, `receivedAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `payment_webhook_events_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `payments`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `refunds` (
    `id` VARCHAR(191) NOT NULL,
    `paymentId` VARCHAR(191) NOT NULL,
    `reservationId` VARCHAR(191) NOT NULL,
    `status` ENUM('REQUESTED', 'COMPLETED', 'FAILED', 'CANCELLED') NOT NULL DEFAULT 'REQUESTED',
    `amount` BIGINT NOT NULL,
    `reason` VARCHAR(500) NOT NULL,
    `externalRefundId` VARCHAR(191) NULL,
    `actorUserId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    UNIQUE INDEX `refunds_externalRefundId_key`(`externalRefundId`),
    INDEX `refunds_paymentId_createdAt_idx`(`paymentId`, `createdAt`),
    INDEX `refunds_reservationId_createdAt_idx`(`reservationId`, `createdAt`),
    INDEX `refunds_status_createdAt_idx`(`status`, `createdAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `refunds_amount_nonnegative` CHECK (`amount` >= 0),
    CONSTRAINT `refunds_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `payments`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `refunds_reservationId_fkey` FOREIGN KEY (`reservationId`) REFERENCES `reservations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `payment_audit_log` (
    `id` VARCHAR(191) NOT NULL,
    `paymentId` VARCHAR(191) NOT NULL,
    `actorUserId` VARCHAR(191) NULL,
    `action` VARCHAR(64) NOT NULL,
    `fromStatus` ENUM('PENDING', 'PAID', 'FAILED', 'EXPIRED', 'CANCELLED', 'REFUND_PENDING', 'REFUNDED') NULL,
    `toStatus` ENUM('PENDING', 'PAID', 'FAILED', 'EXPIRED', 'CANCELLED', 'REFUND_PENDING', 'REFUNDED') NOT NULL,
    `detail` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `payment_audit_log_paymentId_createdAt_idx`(`paymentId`, `createdAt`),
    INDEX `payment_audit_log_actorUserId_createdAt_idx`(`actorUserId`, `createdAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `payment_audit_log_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `payments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
