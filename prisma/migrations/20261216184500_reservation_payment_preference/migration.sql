ALTER TABLE `reservations`
    ADD COLUMN `paymentPreference` ENUM('CASH', 'BANK_TRANSFER', 'QRIS_MANUAL') NULL;
