/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// DO NOT REMOVE UNLESS YOU WISH TO FACE THE WRATH OF THE CIRCULAR DEPENDENCY DEMON!!!!!!!
import "~plugins";
import "./fixWeirdAppRegionBug.css";

import nativeTitleBarStyles from "./nativeTitleBar.css?managed";

export * as Api from "./api";
export * as Plugins from "./api/PluginManager";
export * as Components from "./components";
export * as ProfileEditor from "./components/profileEditor";
export * as Util from "./utils";
export * as Updater from "./utils/updater";
export * as Webpack from "./webpack";
export * as WebpackPatcher from "./webpack/patchWebpack";
export { PlainSettings, Settings };

import { enableStyle, initStyles } from "@api/Styles";
import { initializeProfileEditor } from "@components/profileEditor";
import { debounce } from "@shared/debounce";
import { restoreHomeIcon } from "@shared/iconMaker/homeIcon";
import { StartAt } from "@utils/types";
import { SettingsRouter } from "@webpack/common";

import { get as dsGet } from "./api/datastore";
import { showNotification } from "./api/notifications";
import { initPluginManager, PMLogger, startAllPlugins } from "./api/PluginManager";
import { PlainSettings, Settings, SettingsStore } from "./api/Settings";
import {
  areLocalSettingsDirty,
  getCloudSettings,
  getCloudSyncDirection,
  markLocalSettingsDirty,
  putCloudSettings,
  shouldCloudSync,
} from "./api/SettingsSync/cloudSync";
import { relaunch } from "./utils/native";
import { showUpdateBanner } from "./utils/updateBanner";
import {
  checkForUpdates,
  setUpdateAvailableHandler,
  updateAndRestart,
  UpdateLogger,
} from "./utils/updater";
import { onceReady } from "./webpack";
import { patches } from "./webpack/patchWebpack";

if (IS_REPORTER) {
  require("./debug/runReporter");
}

async function syncSettings() {
  const hasCloudAuth = await dsGet("Vencord_cloudSecret");
  if (!hasCloudAuth) {
    if (Settings.cloud.authenticated) {
      showNotification({
        title: "Cloud Settings",
        body: "Cloud sync was disabled because this account isn't connected to the cloud App. You can enable it again by connecting this account in Cloud Settings. (note: it will store your preferences separately)",
        color: "var(--yellow-360)",
        onClick: () => SettingsRouter.openUserSettings("equicord_cloud_panel"),
      });
      Settings.cloud.authenticated = false;
    }
    return;
  }

  if (
    Settings.cloud.authenticated &&
    !hasCloudAuth
  ) {
    showNotification({
      title: "Cloud Integrations",
      body:
        "We've noticed you have cloud integrations enabled in another client! Due to limitations, you will " +
        "need to re-authenticate to continue using them. Click here to go to the settings page to do so!",
      color: "var(--yellow-360)",
      onClick: () => SettingsRouter.openUserSettings("equicord_cloud_panel"),
      noPersist: true,
    });
    return;
  }

  if (
    Settings.cloud.settingsSync &&
    Settings.cloud.authenticated &&
    getCloudSyncDirection() !== "manual"
  ) {
    if (areLocalSettingsDirty() && shouldCloudSync("push")) {
      await putCloudSettings();
    } else if (shouldCloudSync("pull") && (await getCloudSettings(false))) {
      showNotification({
        title: "Cloud Settings",
        body: "Your settings have been updated! Click here to restart to fully apply changes!",
        color: "var(--green-360)",
        onClick: relaunch,
      });
    }
  }

  const saveSettingsOnFrequentAction = debounce(async () => {
    if (Settings.cloud.settingsSync && Settings.cloud.authenticated && shouldCloudSync("push")) {
      await putCloudSettings();
    }
  }, 60_000);

  SettingsStore.addGlobalChangeListener(() => {
    markLocalSettingsDirty();
    saveSettingsOnFrequentAction();
  });
}

let notifiedForUpdatesThisSession = false;

function showUpdateNotice() {
  if (notifiedForUpdatesThisSession) return;

  try {
    showUpdateBanner(async () => {
      try {
        await updateAndRestart();
      } catch (error) {
        UpdateLogger.error(error);
        throw error;
      }
    });
    notifiedForUpdatesThisSession = true;
  } catch (error) {
    UpdateLogger.error("Failed to show update notice", error);
  }
}

async function runUpdateCheck() {
  if (IS_UPDATER_DISABLED) return;

  try {
    await checkForUpdates();
  } catch (err) {
    UpdateLogger.error("Failed to check for updates", err);
  }
}

async function init() {
  await onceReady;
  startAllPlugins(StartAt.WebpackReady);

  syncSettings();

  if (!IS_DEV && !IS_WEB && !IS_UPDATER_DISABLED) {
    setUpdateAvailableHandler(showUpdateNotice);
    runUpdateCheck();

    setInterval(runUpdateCheck, 1000 * 60 * 5);
  }

  if (IS_DEV) {
    const pendingPatches = patches.filter(p => !p.all && p.predicate?.() !== false);
    if (pendingPatches.length)
      PMLogger.warn(
        "Webpack has finished initialising, but some patches haven't been applied yet.",
        "This might be expected since some Modules are lazy loaded, but please verify",
        "that all plugins are working as intended.",
        "You are seeing this warning because this is a Development build of ByaFlux.",
        "\nThe following patches have not been applied:",
        "\n\n" + pendingPatches.map(p => `${p.plugin}: ${p.find}`).join("\n"),
      );
  }
}

initializeProfileEditor();
initPluginManager();
initStyles();
startAllPlugins(StartAt.Init);
init();

document.addEventListener(
  "DOMContentLoaded",
  () => {
    startAllPlugins(StartAt.DOMContentLoaded);
    void restoreHomeIcon().catch(error =>
      PMLogger.error("Não foi possível restaurar o ícone inicial.", error),
    );

    if (IS_DISCORD_DESKTOP && Settings.nativeTitleBar) {
      enableStyle(nativeTitleBarStyles);
    }
  },
  { once: true },
);
