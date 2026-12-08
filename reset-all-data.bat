@echo off
cd /d "%~dp0"
echo This will DELETE all accounts, events and registrations.
pause
call npm run reset
pause
