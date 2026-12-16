CREATE TABLE `room_types` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(64) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `baseInventory` INTEGER NOT NULL,
    `pricePerNight` BIGINT NOT NULL,
    `maxGuests` INTEGER NOT NULL,
    `breakfastIncludedFor` INTEGER NOT NULL DEFAULT 0,
    `additionalBreakfastPrice` BIGINT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    UNIQUE INDEX `room_types_slug_key`(`slug`),
    PRIMARY KEY (`id`),
    CONSTRAINT `room_types_inventory_nonnegative` CHECK (`baseInventory` >= 0),
    CONSTRAINT `room_types_price_nonnegative` CHECK (`pricePerNight` >= 0),
    CONSTRAINT `room_types_guest_capacity_positive` CHECK (`maxGuests` > 0),
    CONSTRAINT `room_types_breakfast_nonnegative` CHECK (`breakfastIncludedFor` >= 0)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `room_types`
    (`id`, `slug`, `name`, `baseInventory`, `pricePerNight`, `maxGuests`, `breakfastIncludedFor`, `additionalBreakfastPrice`, `isActive`)
VALUES
    ('roomtype-superior', 'superior', 'Superior', 20, 550000, 2, 0, NULL, true),
    ('roomtype-deluxe', 'deluxe', 'Deluxe', 18, 750000, 3, 2, NULL, true),
    ('roomtype-executive', 'executive', 'Executive', 12, 1000000, 3, 2, NULL, true),
    ('roomtype-junior-suite', 'junior-suite', 'Junior Suite', 10, 1500000, 4, 2, NULL, true);

CREATE TABLE `rooms` (
    `id` VARCHAR(191) NOT NULL,
    `roomNumber` VARCHAR(32) NOT NULL,
    `roomTypeId` VARCHAR(191) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    UNIQUE INDEX `rooms_roomNumber_key`(`roomNumber`),
    INDEX `rooms_roomTypeId_isActive_idx`(`roomTypeId`, `isActive`),
    PRIMARY KEY (`id`),
    CONSTRAINT `rooms_roomTypeId_fkey` FOREIGN KEY (`roomTypeId`) REFERENCES `room_types`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `reservations` (
    `id` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(24) NOT NULL,
    `idempotencyKey` VARCHAR(64) NULL,
    `channel` ENUM('WEBSITE', 'WALK_IN', 'PHONE') NOT NULL,
    `status` ENUM('PENDING_PAYMENT', 'CONFIRMED', 'EXPIRED', 'CANCELLED') NOT NULL DEFAULT 'PENDING_PAYMENT',
    `checkIn` DATE NOT NULL,
    `checkOut` DATE NOT NULL,
    `nights` INTEGER NOT NULL,
    `holdExpiresAt` DATETIME(3) NULL,
    `currency` VARCHAR(3) NOT NULL DEFAULT 'IDR',
    `totalAmount` BIGINT NOT NULL,
    `createdByUserId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    UNIQUE INDEX `reservations_reference_key`(`reference`),
    UNIQUE INDEX `reservations_idempotencyKey_key`(`idempotencyKey`),
    INDEX `reservations_status_holdExpiresAt_idx`(`status`, `holdExpiresAt`),
    INDEX `reservations_checkIn_checkOut_idx`(`checkIn`, `checkOut`),
    INDEX `reservations_createdAt_idx`(`createdAt`),
    INDEX `reservations_createdByUserId_idx`(`createdByUserId`),
    PRIMARY KEY (`id`),
    CONSTRAINT `reservations_nights_positive` CHECK (`nights` > 0),
    CONSTRAINT `reservations_total_nonnegative` CHECK (`totalAmount` >= 0),
    CONSTRAINT `reservations_createdByUserId_fkey` FOREIGN KEY (`createdByUserId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `reservation_rooms` (
    `id` VARCHAR(191) NOT NULL,
    `reservationId` VARCHAR(191) NOT NULL,
    `roomTypeId` VARCHAR(191) NOT NULL,
    `assignedRoomId` VARCHAR(191) NULL,
    `roomTypeName` VARCHAR(100) NOT NULL,
    `guestCount` INTEGER NOT NULL,
    `nightlyRate` BIGINT NOT NULL,
    `subtotal` BIGINT NOT NULL,
    `breakfastIncludedFor` INTEGER NOT NULL,
    INDEX `reservation_rooms_reservationId_idx`(`reservationId`),
    INDEX `reservation_rooms_roomTypeId_assignedRoomId_idx`(`roomTypeId`, `assignedRoomId`),
    PRIMARY KEY (`id`),
    CONSTRAINT `reservation_rooms_guest_count_positive` CHECK (`guestCount` > 0),
    CONSTRAINT `reservation_rooms_nightly_rate_nonnegative` CHECK (`nightlyRate` >= 0),
    CONSTRAINT `reservation_rooms_subtotal_nonnegative` CHECK (`subtotal` >= 0),
    CONSTRAINT `reservation_rooms_reservationId_fkey` FOREIGN KEY (`reservationId`) REFERENCES `reservations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `reservation_rooms_roomTypeId_fkey` FOREIGN KEY (`roomTypeId`) REFERENCES `room_types`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `reservation_rooms_assignedRoomId_fkey` FOREIGN KEY (`assignedRoomId`) REFERENCES `rooms`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `reservation_room_guests` (
    `id` VARCHAR(191) NOT NULL,
    `reservationRoomId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `email` VARCHAR(254) NULL,
    `phone` VARCHAR(32) NULL,
    `isPrimary` BOOLEAN NOT NULL DEFAULT false,
    INDEX `reservation_room_guests_reservationRoomId_isPrimary_idx`(`reservationRoomId`, `isPrimary`),
    PRIMARY KEY (`id`),
    CONSTRAINT `reservation_room_guests_reservationRoomId_fkey` FOREIGN KEY (`reservationRoomId`) REFERENCES `reservation_rooms`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `room_type_night_capacity` (
    `id` VARCHAR(191) NOT NULL,
    `roomTypeId` VARCHAR(191) NOT NULL,
    `stayDate` DATE NOT NULL,
    `capacityUnits` INTEGER NOT NULL,
    `blockedUnits` INTEGER NOT NULL DEFAULT 0,
    `reservedUnits` INTEGER NOT NULL DEFAULT 0,
    UNIQUE INDEX `room_type_night_capacity_roomTypeId_stayDate_key`(`roomTypeId`, `stayDate`),
    INDEX `room_type_night_capacity_stayDate_idx`(`stayDate`),
    PRIMARY KEY (`id`),
    CONSTRAINT `room_type_night_capacity_units_valid` CHECK (`capacityUnits` >= 0 AND `blockedUnits` >= 0 AND `reservedUnits` >= 0 AND `blockedUnits` + `reservedUnits` <= `capacityUnits`),
    CONSTRAINT `room_type_night_capacity_roomTypeId_fkey` FOREIGN KEY (`roomTypeId`) REFERENCES `room_types`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `room_type_night_allocations` (
    `id` VARCHAR(191) NOT NULL,
    `reservationRoomId` VARCHAR(191) NOT NULL,
    `roomTypeId` VARCHAR(191) NOT NULL,
    `stayDate` DATE NOT NULL,
    `nightlyRate` BIGINT NOT NULL,
    `releasedAt` DATETIME(3) NULL,
    UNIQUE INDEX `room_type_night_allocations_reservationRoomId_stayDate_key`(`reservationRoomId`, `stayDate`),
    INDEX `room_type_night_allocations_roomTypeId_stayDate_releasedAt_idx`(`roomTypeId`, `stayDate`, `releasedAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `room_type_night_allocations_nightly_rate_nonnegative` CHECK (`nightlyRate` >= 0),
    CONSTRAINT `room_type_night_allocations_reservationRoomId_fkey` FOREIGN KEY (`reservationRoomId`) REFERENCES `reservation_rooms`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `room_type_night_allocations_roomTypeId_fkey` FOREIGN KEY (`roomTypeId`) REFERENCES `room_types`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `room_night_blocks` (
    `id` VARCHAR(191) NOT NULL,
    `roomId` VARCHAR(191) NOT NULL,
    `roomTypeId` VARCHAR(191) NOT NULL,
    `stayDate` DATE NOT NULL,
    `reason` VARCHAR(120) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    UNIQUE INDEX `room_night_blocks_roomId_stayDate_key`(`roomId`, `stayDate`),
    INDEX `room_night_blocks_roomTypeId_stayDate_idx`(`roomTypeId`, `stayDate`),
    PRIMARY KEY (`id`),
    CONSTRAINT `room_night_blocks_roomId_fkey` FOREIGN KEY (`roomId`) REFERENCES `rooms`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `room_night_blocks_roomTypeId_fkey` FOREIGN KEY (`roomTypeId`) REFERENCES `room_types`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `reservation_audit_log` (
    `id` VARCHAR(191) NOT NULL,
    `reservationId` VARCHAR(191) NOT NULL,
    `actorUserId` VARCHAR(191) NULL,
    `action` VARCHAR(64) NOT NULL,
    `fromStatus` ENUM('PENDING_PAYMENT', 'CONFIRMED', 'EXPIRED', 'CANCELLED') NULL,
    `toStatus` ENUM('PENDING_PAYMENT', 'CONFIRMED', 'EXPIRED', 'CANCELLED') NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `reservation_audit_log_reservationId_createdAt_idx`(`reservationId`, `createdAt`),
    INDEX `reservation_audit_log_actorUserId_createdAt_idx`(`actorUserId`, `createdAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `reservation_audit_log_reservationId_fkey` FOREIGN KEY (`reservationId`) REFERENCES `reservations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `public_booking_rate_limits` (
    `keyHash` CHAR(64) NOT NULL,
    `windowStartedAt` DATETIME(3) NOT NULL,
    `attemptCount` INTEGER NOT NULL DEFAULT 0,
    `updatedAt` DATETIME(3) NOT NULL,
    PRIMARY KEY (`keyHash`),
    CONSTRAINT `public_booking_rate_limits_attempts_nonnegative` CHECK (`attemptCount` >= 0)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
