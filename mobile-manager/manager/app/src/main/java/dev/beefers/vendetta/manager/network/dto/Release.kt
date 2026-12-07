package dev.beefers.vendetta.manager.network.dto

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class Release(
    @SerialName("tag_name") val tagName: String,
    @SerialName("name") val versionName: String? = null,
    val assets: List<ReleaseAsset> = emptyList(),
) {

    val mobileVersion: String?
        get() = Regex("^mobile-v(\\d+\\.\\d+\\.\\d+)$").matchEntire(tagName)?.groupValues?.get(1)


    val managerAsset: ReleaseAsset?
        get() = assets.singleOrNull {
            val expectedName = "PandacordManager-${mobileVersion}.apk"
            it.name == expectedName &&
                it.downloadUrl == "https://github.com/anjofatiado/Pandacord/releases/download/$tagName/$expectedName"
        }
}

@Serializable
data class ReleaseAsset(
    val name: String,
    @SerialName("browser_download_url") val downloadUrl: String,
    val size: Long,
)
