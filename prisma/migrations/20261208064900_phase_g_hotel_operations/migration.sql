ALTER TABLE `reservations`
    MODIFY COLUMN `status` ENUM('PENDING_PAYMENT','CONFIRMED','EXPIRED','CANCELLED','CHECKED_IN','CHECKED_OUT') NOT NULL DEFAULT 'PENDING_PAYMENT';

ALTER TABLE `reservation_audit_log`
    MODIFY COLUMN `fromStatus` ENUM('PENDING_PAYMENT','CONFIRMED','EXPIRED','CANCELLED','CHECKED_IN','CHECKED_OUT') NULL,
    MODIFY COLUMN `toStatus` ENUM('PENDING_PAYMENT','CONFIRMED','EXPIRED','CANCELLED','CHECKED_IN','CHECKED_OUT') NOT NULL;

ALTER TABLE `rooms`
    ADD COLUMN `floor` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `operationalStatus` ENUM('READY','OCCUPIED','BLOCKED','OUT_OF_SERVICE') NOT NULL DEFAULT 'BLOCKED',
    ADD COLUMN `housekeepingStatus` ENUM('CLEAN','DIRTY','IN_PROGRESS','INSPECTED') NOT NULL DEFAULT 'DIRTY',
    ADD COLUMN `maintenanceStatus` ENUM('NONE','REPORTED','IN_PROGRESS','RESOLVED') NOT NULL DEFAULT 'NONE';

CREATE TABLE `room_status_history` (
    `id` VARCHAR(191) NOT NULL,
    `roomId` VARCHAR(191) NOT NULL,
    `actorUserId` VARCHAR(191) NULL,
    `previousOperational` ENUM('READY','OCCUPIED','BLOCKED','OUT_OF_SERVICE') NULL,
    `newOperational` ENUM('READY','OCCUPIED','BLOCKED','OUT_OF_SERVICE') NOT NULL,
    `previousHousekeeping` ENUM('CLEAN','DIRTY','IN_PROGRESS','INSPECTED') NULL,
    `newHousekeeping` ENUM('CLEAN','DIRTY','IN_PROGRESS','INSPECTED') NOT NULL,
    `previousMaintenance` ENUM('NONE','REPORTED','IN_PROGRESS','RESOLVED') NULL,
    `newMaintenance` ENUM('NONE','REPORTED','IN_PROGRESS','RESOLVED') NOT NULL,
    `action` VARCHAR(64) NOT NULL,
    `reason` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `room_status_history_room_idx`(`roomId`,`createdAt`),
    INDEX `room_status_history_actor_idx`(`actorUserId`,`createdAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `room_status_history_room_fkey` FOREIGN KEY (`roomId`) REFERENCES `rooms`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `room_assignment_history` (
    `id` VARCHAR(191) NOT NULL,
    `reservationRoomId` VARCHAR(191) NOT NULL,
    `roomId` VARCHAR(191) NOT NULL,
    `actorUserId` VARCHAR(191) NULL,
    `action` ENUM('ASSIGNED','REASSIGNED','RELEASED') NOT NULL,
    `reason` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `room_assignment_history_room_idx`(`roomId`,`createdAt`),
    INDEX `room_assignment_history_reservation_idx`(`reservationRoomId`,`createdAt`),
    INDEX `room_assignment_history_actor_idx`(`actorUserId`,`createdAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `room_assignment_history_room_fkey` FOREIGN KEY (`roomId`) REFERENCES `rooms`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `room_assignment_history_reservation_fkey` FOREIGN KEY (`reservationRoomId`) REFERENCES `reservation_rooms`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `stay_records` (
    `id` VARCHAR(191) NOT NULL,
    `reservationId` VARCHAR(191) NOT NULL,
    `checkedInAt` DATETIME(3) NULL,
    `checkedInByUserId` VARCHAR(191) NULL,
    `earlyCheckInApprovedById` VARCHAR(191) NULL,
    `earlyCheckInReason` VARCHAR(500) NULL,
    `checkedOutAt` DATETIME(3) NULL,
    `checkedOutByUserId` VARCHAR(191) NULL,
    `lateCheckOutApprovedById` VARCHAR(191) NULL,
    `lateCheckOutReason` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    UNIQUE INDEX `stay_records_reservationId_key`(`reservationId`),
    INDEX `stay_records_checkedInAt_idx`(`checkedInAt`),
    INDEX `stay_records_checkedOutAt_idx`(`checkedOutAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `stay_records_reservation_fkey` FOREIGN KEY (`reservationId`) REFERENCES `reservations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `housekeeping_tasks` (
    `id` VARCHAR(191) NOT NULL,
    `roomId` VARCHAR(191) NOT NULL,
    `reservationId` VARCHAR(191) NULL,
    `status` ENUM('DIRTY','IN_PROGRESS','CLEAN','INSPECTED','RECLEAN_REQUIRED') NOT NULL DEFAULT 'DIRTY',
    `priority` ENUM('LOW','MEDIUM','HIGH','CRITICAL') NOT NULL DEFAULT 'MEDIUM',
    `assignedToUserId` VARCHAR(191) NULL,
    `notes` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `completedAt` DATETIME(3) NULL,
    INDEX `housekeeping_tasks_room_status_idx`(`roomId`,`status`),
    INDEX `housekeeping_tasks_status_priority_idx`(`status`,`priority`,`createdAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `housekeeping_tasks_room_fkey` FOREIGN KEY (`roomId`) REFERENCES `rooms`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `housekeeping_task_history` (
    `id` VARCHAR(191) NOT NULL,
    `taskId` VARCHAR(191) NOT NULL,
    `actorUserId` VARCHAR(191) NOT NULL,
    `previousStatus` ENUM('DIRTY','IN_PROGRESS','CLEAN','INSPECTED','RECLEAN_REQUIRED') NOT NULL,
    `newStatus` ENUM('DIRTY','IN_PROGRESS','CLEAN','INSPECTED','RECLEAN_REQUIRED') NOT NULL,
    `note` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `housekeeping_history_task_idx`(`taskId`,`createdAt`),
    INDEX `housekeeping_history_actor_idx`(`actorUserId`,`createdAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `housekeeping_history_task_fkey` FOREIGN KEY (`taskId`) REFERENCES `housekeeping_tasks`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `maintenance_reports` (
    `id` VARCHAR(191) NOT NULL,
    `roomId` VARCHAR(191) NOT NULL,
    `category` VARCHAR(32) NOT NULL,
    `description` VARCHAR(500) NOT NULL,
    `priority` ENUM('LOW','MEDIUM','HIGH','CRITICAL') NOT NULL,
    `status` ENUM('NONE','REPORTED','IN_PROGRESS','RESOLVED') NOT NULL DEFAULT 'REPORTED',
    `reportedByUserId` VARCHAR(191) NOT NULL,
    `assignedToUserId` VARCHAR(191) NULL,
    `resolutionNote` VARCHAR(500) NULL,
    `resolvedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    INDEX `maintenance_room_status_idx`(`roomId`,`status`),
    INDEX `maintenance_status_priority_idx`(`status`,`priority`,`createdAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `maintenance_room_fkey` FOREIGN KEY (`roomId`) REFERENCES `rooms`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `maintenance_history` (
    `id` VARCHAR(191) NOT NULL,
    `reportId` VARCHAR(191) NOT NULL,
    `actorUserId` VARCHAR(191) NOT NULL,
    `previousStatus` ENUM('NONE','REPORTED','IN_PROGRESS','RESOLVED') NOT NULL,
    `newStatus` ENUM('NONE','REPORTED','IN_PROGRESS','RESOLVED') NOT NULL,
    `note` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `maintenance_history_report_idx`(`reportId`,`createdAt`),
    INDEX `maintenance_history_actor_idx`(`actorUserId`,`createdAt`),
    PRIMARY KEY (`id`),
    CONSTRAINT `maintenance_history_report_fkey` FOREIGN KEY (`reportId`) REFERENCES `maintenance_reports`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
