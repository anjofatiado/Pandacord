package dev.beefers.vendetta.manager.network.dto

import kotlinx.serialization.KSerializer
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.descriptors.PrimitiveKind
import kotlinx.serialization.descriptors.PrimitiveSerialDescriptor
import kotlinx.serialization.descriptors.SerialDescriptor
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder
import kotlinx.serialization.json.JsonDecoder
import kotlinx.serialization.json.JsonPrimitive

/**
 * Decodes a Discord version code that may arrive either as a JSON number
 * (what the tracker returns today, e.g. 356011) or as a quoted string.
 * Without this, a format change on the tracker side would silently break
 * the version lookup and leave the Install button dead on the home screen.
 */
object VersionCodeSerializer : KSerializer<String> {
    override val descriptor: SerialDescriptor =
        PrimitiveSerialDescriptor("VersionCode", PrimitiveKind.STRING)

    override fun deserialize(decoder: Decoder): String {
        val element = (decoder as? JsonDecoder)?.decodeJsonElement()
        if (element is JsonPrimitive) return element.content
        throw SerializationException("Version code must be a number or a string")
    }

    override fun serialize(encoder: Encoder, value: String) {
        encoder.encodeString(value)
    }
}

@Serializable
data class Index(
    val latest: Versions
) {

    @Serializable
    data class Versions(
        @Serializable(VersionCodeSerializer::class) val alpha: String,
        @Serializable(VersionCodeSerializer::class) val beta: String,
        @Serializable(VersionCodeSerializer::class) val stable: String
    )

}
