/*
  Yurt Yönetim Sistemi
  Run this script in SSMS using a login allowed to create databases.
  If the database already exists, this script leaves it unchanged.
*/
IF DB_ID(N'YurtYonetimDB') IS NULL
BEGIN
    CREATE DATABASE YurtYonetimDB;
END;
GO

USE YurtYonetimDB;
GO
