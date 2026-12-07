package dev.beefers.vendetta.manager.ui.viewmodel.home

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Environment
import android.provider.Settings
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.paging.Pager
import androidx.paging.PagingConfig
import androidx.paging.cachedIn
import cafe.adriel.voyager.core.model.ScreenModel
import cafe.adriel.voyager.core.model.screenModelScope
import dev.beefers.vendetta.manager.BuildConfig
import dev.beefers.vendetta.manager.R
import dev.beefers.vendetta.manager.domain.manager.DownloadManager
import dev.beefers.vendetta.manager.domain.manager.DownloadResult
import dev.beefers.vendetta.manager.domain.manager.InstallManager
import dev.beefers.vendetta.manager.domain.manager.InstallMethod
import dev.beefers.vendetta.manager.domain.manager.PreferenceManager
import dev.beefers.vendetta.manager.domain.repository.RestRepository
import dev.beefers.vendetta.manager.installer.Installer
import dev.beefers.vendetta.manager.installer.session.SessionInstaller
import dev.beefers.vendetta.manager.installer.shizuku.ShizukuInstaller
import dev.beefers.vendetta.manager.network.dto.Release
import dev.beefers.vendetta.manager.network.utils.CommitsPagingSource
import dev.beefers.vendetta.manager.network.utils.dataOrNull
import dev.beefers.vendetta.manager.network.utils.ifSuccessful
import dev.beefers.vendetta.manager.utils.DiscordVersion
import dev.beefers.vendetta.manager.utils.isMiui
import dev.beefers.vendetta.manager.utils.showToast
import kotlinx.coroutines.launch
import java.io.File

/** Compare two "x.y.z" versions: > 0 if [a] is newer, 0 if equal, < 0 if older. */
fun compareSemver(a: String, b: String): Int {
    val pa = a.split('.').map { it.toIntOrNull() ?: 0 }
    val pb = b.split('.').map { it.toIntOrNull() ?: 0 }
    for (i in 0 until maxOf(pa.size, pb.size)) {
        val diff = (pa.getOrNull(i) ?: 0) - (pb.getOrNull(i) ?: 0)
        if (diff != 0) return diff
    }
    return 0
}

class HomeViewModel(
    private val repo: RestRepository,
    val context: Context,
    val prefs: PreferenceManager,
    val installManager: InstallManager,
    private val downloadManager: DownloadManager
) : ScreenModel {

    private val cacheDir = context.externalCacheDir ?: File(
        Environment.getExternalStorageDirectory(),
        Environment.DIRECTORY_DOWNLOADS
    ).resolve("PandacordManager").also { it.mkdirs() }

    var discordVersions by mutableStateOf<Map<DiscordVersion.Type, DiscordVersion?>?>(null)
        private set

    /** True when the tracker index could not be loaded and [discordVersions] holds the fallback. */
    var versionsLoadFailed by mutableStateOf(false)
        private set

    var release by mutableStateOf<Release?>(null)
        private set

    var showUpdateDialog by mutableStateOf(false)
    var isUpdating by mutableStateOf(false)
    val commits = Pager(PagingConfig(pageSize = 20)) { CommitsPagingSource(repo) }.flow.cachedIn(screenModelScope)

    init {
        getDiscordVersions()
        checkForUpdate()
    }

    fun getDiscordVersions() {
        screenModelScope.launch {
            val loaded = repo.getLatestDiscordVersions().dataOrNull
            if (loaded != null) {
                discordVersions = loaded
                versionsLoadFailed = false
            } else {
                // Never leave the Install button dead because the tracker
                // could not be reached: fall back to the newest Discord
                // version this manager knows how to patch, and let the
                // home screen warn the user instead of failing silently.
                discordVersions = DiscordVersion.Type.entries.associateWith { type ->
                    DiscordVersion.fromVersionCode(type.maxVersionCode.toString())
                }
                versionsLoadFailed = true
                context.showToast(R.string.msg_versions_load_failed, short = false)
            }
            if (prefs.autoClearCache) autoClearCache()
        }
    }

    fun launchVendetta() {
        installManager.current?.let {
            val intent = context.packageManager.getLaunchIntentForPackage(it.packageName)?.apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            try {
                context.startActivity(intent)
            } catch (e: Exception) {
                context.showToast(R.string.msg_launch_failed, short = false)
            }
        }
    }

    fun uninstallVendetta() {
        installManager.uninstall()
    }

    fun launchVendettaInfo() {
        installManager.current?.let {
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                data = Uri.parse("package:${it.packageName}")
                context.startActivity(this)
            }
        }
    }

    private fun autoClearCache() {
        val currentVersion =
            DiscordVersion.fromVersionCode(installManager.current?.longVersionCode.toString()) ?: return
        val latestVersion = when {
            prefs.discordVersion.isBlank() -> discordVersions?.get(prefs.channel)
            else -> DiscordVersion.fromVersionCode(prefs.discordVersion)
        } ?: return

        if (latestVersion > currentVersion) {
            for (file in (context.externalCacheDir ?: context.cacheDir).listFiles()
                ?: emptyArray()) {
                if (file.isDirectory) file.deleteRecursively()
            }
        }
    }

    private fun checkForUpdate() {
        screenModelScope.launch {
            repo.getManagerRelease().ifSuccessful { managerRelease ->
                managerRelease?.let {
                    release = it
                    val latest = it.mobileVersion ?: return@let
                    showUpdateDialog = compareSemver(latest, BuildConfig.VERSION_NAME) > 0
                }
            }
        }
    }

    fun downloadAndInstallUpdate() {
        if (isUpdating) return
        val selectedRelease = release ?: return
        val asset = selectedRelease.managerAsset ?: return
        if (compareSemver(selectedRelease.mobileVersion ?: return, BuildConfig.VERSION_NAME) <= 0) return
        isUpdating = true
        screenModelScope.launch {
            val update = File(cacheDir, "update.apk")
            if (update.exists()) update.delete()
            try {
                if (downloadManager.downloadUpdate(update, asset.downloadUrl) !is DownloadResult.Success) {
                    context.showToast(R.string.msg_download_failed)
                    return@launch
                }
                if (update.length() != asset.size) {
                    context.showToast(R.string.msg_download_failed)
                    return@launch
                }
                @Suppress("DEPRECATION")
                val incoming = context.packageManager.getPackageArchiveInfo(
                    update.absolutePath, PackageManager.GET_SIGNING_CERTIFICATES
                ) ?: run {
                    context.showToast(R.string.msg_download_failed)
                    return@launch
                }
                if (incoming.packageName != BuildConfig.APPLICATION_ID) {
                    context.showToast(R.string.msg_download_failed)
                    return@launch
                }
            } finally {
                isUpdating = false
            }

            val installer: Installer = when (prefs.installMethod) {
                InstallMethod.DEFAULT -> SessionInstaller(context)
                InstallMethod.SHIZUKU -> ShizukuInstaller(context)
            }

            installer.installApks(silent = !isMiui, update)
        }
    }

}
