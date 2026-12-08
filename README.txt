CAMPUSCONNECT — UPDATED FOR ONLINE HOSTING (24/7 ACCESS)

IMPORTANT
- The ZIP contains the same CampusConnect workflow and portals.
- localhost is only for your own computer. To share with students anywhere,
  deploy this project and its MySQL database to an online host.
- A public QR code is created from PUBLIC_URL. After deployment, set PUBLIC_URL
  to your real HTTPS domain.
- 24/7 availability depends on the hosting provider and its plan. Choose an
  always-on service; a free plan that sleeps cannot guarantee 24/7 access.

A) RUN LOCALLY IN VS CODE (Windows)
1. Install Node.js 18+ and MySQL Server.
2. Extract this ZIP and open the extracted folder in VS Code.
3. Copy .env.example and rename the copy to .env.
4. Open .env and set DB_PASSWORD to the password for your local MySQL root user.
   Also change SESSION_SECRET, ADMIN_PASSWORD and COORDINATOR_INVITE_CODE.
5. In the VS Code terminal run:
      npm install
      npm run setup
      npm start
6. Open http://localhost:5000
   Do not share localhost with students in other cities/states.

If setup reports ER_ACCESS_DENIED_ERROR:
- Check that MySQL Server is running.
- Check DB_USER, DB_PASSWORD, DB_HOST, DB_PORT in .env.
- DB_PASSWORD must be the actual MySQL password, not the example text.
- Do not paste your password into GitHub or send it to anyone.

B) DEPLOY FOR ACCESS FROM ANY STATE AND WHEN YOUR LAPTOP IS OFF
This ZIP is prepared for Railway-style deployment with a cloud MySQL database.
1. Upload the project files to a GitHub repository. Do NOT upload .env or node_modules.
2. Sign in at https://railway.com/ with GitHub.
3. Create a project and deploy this GitHub repository as a service.
4. Add a MySQL database to the same Railway project.
5. In the app service Variables, ensure the service can read the database variables:
      MYSQLHOST, MYSQLPORT, MYSQLUSER, MYSQLPASSWORD, MYSQLDATABASE
   The app now reads these automatically. If you prefer DB_* names, set DB_HOST,
   DB_PORT, DB_USER, DB_PASSWORD and DB_NAME to the matching MySQL values.
6. Set these app variables:
      NODE_ENV=production
      SESSION_SECRET=<long random secret>
      ADMIN_EMAIL=admin@college.edu
      ADMIN_PASSWORD=<strong unique password, at least 8 characters>
      COORDINATOR_INVITE_CODE=<your private coordinator invite code>
      PUBLIC_URL=https://<your-generated-domain>
7. Deploy the service. The start command is `npm start`; the health endpoint is `/health`.
8. In the service Settings/Networking, generate a public domain and copy its HTTPS URL.
   Put that exact URL in PUBLIC_URL and redeploy.
9. Check https://<your-generated-domain>/health. It should show a small JSON health response.
10. Open the website, register/login, create an event, and test its event link/QR.

DATABASE SETUP ON CLOUD
- The setup script now connects directly to the provisioned database and creates tables.
- Run `npm run setup` once after the first deployment if the host does not run it automatically.
- If your host provides a pre-deploy/release command, use `npm run setup` there.
- Keep the cloud database attached to the same project and do not delete it: it stores accounts,
  events, registrations, results and persistent login sessions.

QR CODES AND EVENT JOINING
- After PUBLIC_URL is set to the deployed HTTPS address, website QR and event QR use that address.
- Students in any state can open the public link or scan the QR.
- Student dashboard > Browse events > enter event code > Find event. After the code is verified,
  the event details show a Join Event button if registration is open.
- Students can also use Scan event QR code. Camera access requires HTTPS and browser permission.
- The scanner library loads from a public CDN, so an internet connection is required for scanning.

SECURITY
- Never upload .env to GitHub.
- Change the default admin password and coordinator invite code before sharing the site.
- Do not share database credentials.
- Back up the online MySQL database regularly.

WHAT 24/7 MEANS
- Once deployed to an always-on cloud service with a persistent database, students can use the
  website while your personal laptop is off and VS Code is closed.
- Availability is subject to the host's plan, outages, billing and database status. No ZIP file
  by itself can make localhost public or guarantee uptime.
