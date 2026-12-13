CREATE ROLE nightshift_app WITH
    LOGIN
    PASSWORD 'nightshift_app_dev_only'
    NOSUPERUSER
    NOCREATEDB
    NOCREATEROLE
    NOINHERIT
    NOBYPASSRLS;

CREATE DATABASE nightshift_test OWNER nightshift_owner;

GRANT CONNECT ON DATABASE nightshift TO nightshift_app;
GRANT USAGE ON SCHEMA public TO nightshift_app;

\connect nightshift_test
GRANT CONNECT ON DATABASE nightshift_test TO nightshift_app;
GRANT USAGE ON SCHEMA public TO nightshift_app;
