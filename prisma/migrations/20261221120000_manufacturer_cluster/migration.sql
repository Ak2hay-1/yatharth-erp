-- Suppliers can be filed under a Manufacturer cluster. Adds one enum value; existing parties keep their cluster.
ALTER TYPE "BuyerCluster" ADD VALUE IF NOT EXISTS 'MANUFACTURER';
