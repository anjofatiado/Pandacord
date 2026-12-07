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
