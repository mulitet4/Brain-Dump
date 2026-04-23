/**
 * macOS notarization script for electron-builder `afterSign` hook.
 *
 * Only runs when APPLE_ID + APPLE_APP_SPECIFIC_PASSWORD + APPLE_TEAM_ID
 * env vars are set (i.e., in CI). Skips silently in local dev builds.
 *
 * To notarize locally:
 *   APPLE_ID=you@email.com \
 *   APPLE_APP_SPECIFIC_PASSWORD=xxxx-xxxx-xxxx-xxxx \
 *   APPLE_TEAM_ID=XXXXXXXXXX \
 *   yarn electron:build:mac
 */

const { notarize } = require("@electron/notarize");
const path = require("path");

module.exports = async function notarizing(context) {
  const { electronPlatformName, appOutDir } = context;

  // Only notarize on Mac
  if (electronPlatformName !== "darwin") return;

  // Skip if Apple credentials not provided (local dev, Windows CI, etc.)
  const appleId = process.env.APPLE_ID;
  const appleIdPassword = process.env.APPLE_APP_SPECIFIC_PASSWORD;
  const teamId = process.env.APPLE_TEAM_ID;

  if (!appleId || !appleIdPassword || !teamId) {
    console.log("Skipping notarization: APPLE_ID / APPLE_APP_SPECIFIC_PASSWORD / APPLE_TEAM_ID not set");
    return;
  }

  const appName = context.packager.appInfo.productFilename;
  const appPath = path.join(appOutDir, `${appName}.app`);

  console.log(`Notarizing ${appPath}…`);

  await notarize({
    tool: "notarytool",
    appPath,
    appleId,
    appleIdPassword,
    teamId,
  });

  console.log(`Notarization complete: ${appPath}`);
};
