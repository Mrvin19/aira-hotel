ALTER TABLE `guest_otp_challenges`
    MODIFY `purpose` ENUM('BOOKING_LOOKUP','CANCELLATION','CHECKOUT') NOT NULL;

CREATE TABLE `guest_folios` (
    `id` VARCHAR(191) NOT NULL,
    `reservationId` VARCHAR(191) NOT NULL,
    `currency` VARCHAR(3) NOT NULL DEFAULT 'IDR',
    `status` ENUM('OPEN','CLOSED','VOID') NOT NULL DEFAULT 'OPEN',
    `openedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `closedAt` DATETIME(3) NULL,
    UNIQUE INDEX `guest_folios_reservationId_key`(`reservationId`),
    INDEX `guest_folios_status_openedAt_idx`(`status`,`openedAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `guest_folios_reservationId_fkey` FOREIGN KEY (`reservationId`) REFERENCES `reservations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `guest_folio_charges` (
    `id` VARCHAR(191) NOT NULL,
    `folioId` VARCHAR(191) NOT NULL,
    `type` ENUM('ROOM','ADDITIONAL_BREAKFAST','ADDITIONAL_SERVICE','ADJUSTMENT') NOT NULL,
    `description` VARCHAR(500) NOT NULL,
    `serviceDate` DATE NOT NULL,
    `quantity` INTEGER NOT NULL DEFAULT 1,
    `unitAmount` BIGINT NOT NULL,
    `amount` BIGINT NOT NULL,
    `status` ENUM('POSTED','VOID') NOT NULL DEFAULT 'POSTED',
    `actorUserId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `guest_folio_charges_folioId_serviceDate_status_idx`(`folioId`,`serviceDate`,`status`),
    PRIMARY KEY (`id`),
    CONSTRAINT `guest_folio_charges_quantity_valid` CHECK (`quantity` >= 0),
    CONSTRAINT `guest_folio_charges_amount_valid` CHECK (`amount` >= 0),
    CONSTRAINT `guest_folio_charges_folioId_fkey` FOREIGN KEY (`folioId`) REFERENCES `guest_folios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `guest_folio_payment_allocations` (
    `id` VARCHAR(191) NOT NULL,
    `folioId` VARCHAR(191) NOT NULL,
    `paymentId` VARCHAR(191) NOT NULL,
    `amount` BIGINT NOT NULL,
    `allocatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actorUserId` VARCHAR(191) NULL,
    `externalReference` VARCHAR(191) NULL,
    INDEX `guest_folio_payment_allocations_folioId_allocatedAt_idx`(`folioId`,`allocatedAt`),
    INDEX `guest_folio_payment_allocations_paymentId_idx`(`paymentId`),
    UNIQUE INDEX `guest_folio_payment_allocations_folioId_paymentId_key`(`folioId`,`paymentId`),
    PRIMARY KEY (`id`),
    CONSTRAINT `guest_folio_payment_allocations_amount_valid` CHECK (`amount` >= 0),
    CONSTRAINT `guest_folio_payment_allocations_folioId_fkey` FOREIGN KEY (`folioId`) REFERENCES `guest_folios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `guest_folio_payment_allocations_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `payments`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `guest_folio_audit_log` (
    `id` VARCHAR(191) NOT NULL,
    `folioId` VARCHAR(191) NOT NULL,
    `actorUserId` VARCHAR(191) NULL,
    `action` VARCHAR(64) NOT NULL,
    `detail` VARCHAR(500) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `guest_folio_audit_log_folioId_createdAt_idx`(`folioId`,`createdAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `guest_folio_audit_log_folioId_fkey` FOREIGN KEY (`folioId`) REFERENCES `guest_folios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
