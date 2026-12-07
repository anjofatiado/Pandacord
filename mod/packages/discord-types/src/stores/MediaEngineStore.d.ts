import { FluxStore } from "..";


export type MediaEngineContextType = "default" | "stream";


export type DeviceType = "audioinput" | "audiooutput" | "videoinput";


export type VoiceMode = "PUSH_TO_TALK" | "VOICE_ACTIVITY";


export type ConnectionState =
    | "DISCONNECTED"
    | "CONNECTING"
    | "CONNECTED"
    | "NO_ROUTE"
    | "ICE_CHECKING"
    | "DTLS_CONNECTING";


export type VideoToggleState =
    | "NONE"
    | "video_manual_disable"
    | "video_manual_enable"
    | "video_manual_reenable"
    | "video_auto_disable"
    | "video_auto_enable"
    | "video_auto_downgrade"
    | "video_auto_upgrade";


export type VideoQualityOverride = "no_override" | "high" | "low";


export type AudioSubsystem = "legacy" | "standard" | "experimental" | "automatic";


export type MediaType = "audio" | "video" | "screen" | "test";


export type KeyframeIntervalMode = "fixed" | "source";


export type BandwidthEstimationType = "remb";


export type MediaEngineType = "NATIVE" | "WEBRTC" | "DUMMY";


export type DesktopSourceType = "WINDOW" | "SCREEN";


export type HdrCaptureMode = "never" | "always" | "auto";


export type InputProfile = "DEFAULT" | "CUSTOM";


export type MediaEngineFeature =
    | "AUTO_ENABLE"
    | "ATTENUATION"
    | "AUDIO_INPUT_DEVICE"
    | "AUDIO_OUTPUT_DEVICE"
    | "VOICE_PROCESSING"
    | "QOS"
    | "NATIVE_PING"
    | "LEGACY_AUDIO_SUBSYSTEM"
    | "EXPERIMENTAL_AUDIO_SUBSYSTEM"
    | "AUTOMATIC_AUDIO_SUBSYSTEM"
    | "AUDIO_SUBSYSTEM_DEFERRED_SWITCH"
    | "AUDIO_BYPASS_SYSTEM_INPUT_PROCESSING"
    | "DEBUG_LOGGING"
    | "AUTOMATIC_VAD"
    | "VOICE_PANNING"
    | "DIAGNOSTICS"
    | "VIDEO"
    | "DESKTOP_CAPTURE"
    | "DESKTOP_CAPTURE_FORMAT"
    | "DESKTOP_CAPTURE_APPLICATIONS"
    | "SOUNDSHARE"
    | "LOOPBACK"
    | "VIDEO_HOOK"
    | "EXPERIMENTAL_SOUNDSHARE"
    | "WUMPUS_VIDEO"
    | "ELEVATED_HOOK"
    | "HYBRID_VIDEO"
    | "REMOTE_LOCUS_NETWORK_CONTROL"
    | "SCREEN_PREVIEWS"
    | "WINDOW_PREVIEWS"
    | "AUDIO_DEBUG_STATE"
    | "AEC_DUMP"
    | "DISABLE_VIDEO"
    | "CONNECTION_REPLAY"
    | "SIMULCAST"
    | "RTC_REGION_RANKING"
    | "ELECTRON_VIDEO"
    | "MEDIAPIPE"
    | "FIXED_KEYFRAME_INTERVAL"
    | "SAMPLE_PLAYBACK"
    | "FIRST_FRAME_CALLBACK"
    | "REMOTE_USER_MULTI_STREAM"
    | "NOISE_SUPPRESSION"
    | "NOISE_CANCELLATION"
    | "VOICE_FILTERS"
    | "AUTOMATIC_GAIN_CONTROL"
    | "CLIPS"
    | "SPEED_TEST"
    | "IMAGE_QUALITY_MEASUREMENT"
    | "GO_LIVE_HARDWARE"
    | "SCREEN_CAPTURE_KIT"
    | "SCREEN_SOUNDSHARE"
    | "NATIVE_SCREENSHARE_PICKER"
    | "MLS_PAIRWISE_FINGERPRINTS"
    | "OFFLOAD_ADM_CONTROLS"
    | "SIDECHAIN_COMPRESSION"
    | "VAAPI"
    | "GAMESCOPE_CAPTURE"
    | "ASYNC_VIDEO_INPUT_DEVICE_INIT"
    | "ASYNC_CLIPS_SOURCE_DEINIT"
    | "PORT_AWARE_LATENCY_TESTING";


export type MediaEngineEvent =
    | "Destroy"
    | "Silence"
    | "Connection"
    | "DeviceChange"
    | "VolumeChange"
    | "VoiceActivity"
    | "WatchdogTimeout"
    | "AudioPermission"
    | "VideoPermission"
    | "DesktopSourceEnd"
    | "ConnectionStats"
    | "VideoInputInitialized"
    | "AudioInputInitialized"
    | "ClipsRecordingRestartNeeded"
    | "ClipsInitFailure"
    | "ClipsRecordingEnded"
    | "NativeScreenSharePickerUpdate"
    | "NativeScreenSharePickerCancel"
    | "NativeScreenSharePickerError"
    | "AudioDeviceModuleError"
    | "VoiceFiltersFailed"
    | "VideoCodecError"
    | "VoiceQueueMetrics"
    | "SystemMicrophoneModeChange"
    | "SelectedDeviceChange";


export interface AudioDevice {

    id: string;

    index: number;

    name: string;

    disabled: boolean;

    facing?: string;

    guid: string;

    hardwareId: string;

    containerId: string;

    effects?: string[];
}


export interface VideoDevice {

    id: string;

    index: number;

    name: string;

    disabled: boolean;

    facing?: string;

    guid: string;

    hardwareId?: string;

    containerId?: string;

    effects?: string[];
}


export interface ClipsQuality {

    frameRate: number;

    resolution: number;
}


export interface DesktopDescription {

    id: string;

    soundshareId: number;

    useLoopback: boolean;

    useVideoHook: boolean;

    useGraphicsCapture: boolean;

    useQuartzCapturer: boolean;

    allowScreenCaptureKit: boolean;

    hdrCaptureMode: HdrCaptureMode;
}


export interface ClipsSource {

    quality: ClipsQuality;

    desktopDescription: DesktopDescription;
}


export interface DesktopSource {

    id: string;

    sourcePid: number | null;

    soundshareId: string | null;

    soundshareSession: string | null;
}


export interface GoLiveQuality {

    resolution: number;

    frameRate: number;
}


export interface GoLiveSource {

    desktopSource: DesktopSource;

    quality: GoLiveQuality;
}


export interface VideoStreamParameter {

    rid: string;

    type: MediaType;

    quality: number;
}


export interface LocalPan {

    left: number;

    right: number;
}


export interface ModeOptions {

    threshold: number;

    autoThreshold: boolean;

    vadUseKrisp: boolean;

    vadKrispActivationThreshold: number;

    vadLeading: number;

    vadTrailing: number;

    delay: number;

    shortcut: string[];

    vadDuringPreProcess?: boolean;
}


export interface LoopbackOptions {

    echoCancellation: boolean;

    noiseSuppression: boolean;

    automaticGainControl: boolean;

    noiseCancellation: boolean;
}


export interface ScreenPreview {

    id: string;

    url: string;

    name: string;
}


export interface WindowPreview {

    id: string;

    url: string;

    name: string;
}


export interface NoiseCancellationStats {

    voiceMs: number;

    musicMs: number;

    noiseMs: number;
}


export interface MLSSigningKey {

    key: Uint8Array;

    signature: Uint8Array;
}


export interface CodecInfo {

    name: string;

    encode: boolean;

    decode: boolean;
}


export interface ClipMetadata {

    name?: string;

    description?: string;
}


export interface SavedClip {

    duration: number;

    clipStats: Record<string, unknown>;

    thumbnail?: string;

    metadata?: string;
}


export interface SaveClipOptions {

    filepath: string;

    metadata: string;

    thumbnailMs: number;

    startMs: number;

    endMs: number;

    trimStartMs: number;

    trimEndMs: number;

    userId?: string;
}


export interface ExportedClip {

    filepath: string;

    formattedForUpload: boolean;
}


export interface Screenshot {

    filepath: string;
}


export interface MediaFilterSettings {

    backgroundEnabled: boolean;

    backgroundBlur: number;

    backgroundId: string | null;
}


export interface AudioRecordingOptions {

    echoCancellation: boolean;

    noiseSuppression: boolean;
}


export interface RawSamplesOptions {

    channels: number;

    sampleRate: number;
}


export interface ConnectionOptions {

    selfMute: boolean;

    selfDeaf: boolean;

    selfVideo: boolean;
}


export interface ReplayConnectionOptions {

    filePath: string;
}


export interface VideoInputInitializationInfo {

    description: VideoDevice;

    timeToFirstFrame: number;

    initializationTimerExpired: boolean;

    entropy: number;
}


export interface AudioInputInitializationInfo {

    description: AudioDevice;

    timeToInitialized: number;
}


export interface VideoCodecErrorInfo {

    mode: "encode" | "decode";

    codecStandard: string;

    message: string;

    implName: string;
}


export interface ConnectionCodec {

    name: string;

    payloadType: number;

    priority: number;

    rtxPayloadType?: number;
}


export interface ConnectionTransportOptions {

    address: string;

    port: number;

    ssrc: number;

    modes: string[];

    streamCount?: number;

    audioCodec?: ConnectionCodec;

    videoCodec?: ConnectionCodec;

    rtxCodec?: ConnectionCodec;

    experiments?: string[];
}


export interface InputModeOptions {

    vadThreshold?: number;

    vadAutoThreshold?: boolean;

    vadUseKrisp?: boolean;

    vadKrispActivationThreshold?: number;

    vadLeading?: number;

    vadTrailing?: number;

    pttReleaseDelay?: number;
}


export interface GoLiveSourceOptions {

    quality: GoLiveQuality;

    desktopDescription?: DesktopDescription;

    cameraDescription?: { deviceId: string; };
}


export interface StreamParameter {

    rid: string;

    maxBitrate?: number;

    maxFrameRate?: number;

    maxResolution?: { width: number; height: number; };

    quality?: number;
}


export interface AutomaticGainControlConfig {

    enabled: boolean;

    useAGC2: boolean;

    enableAnalog: boolean;

    enableDigital: boolean;

    headroom_db: number;

    max_gain_db: number;

    initial_gain_db: number;

    max_gain_change_db_per_second: number;

    max_output_noise_level_dbfs: number;

    fixed_gain_db: number;
}


export interface MediaEngineConnection {

    context: MediaEngineContextType;

    mediaEngineConnectionId: string;

    userId: string;

    streamUserId: string | undefined;

    connectionState: ConnectionState;

    selfMute: boolean;

    selfDeaf: boolean;

    selfVideo: boolean;

    destroyed: boolean;

    audioSSRC: number;

    videoSSRC: number;

    localMutes: { [userId: string]: boolean; };

    localVolumes: { [userId: string]: number; };

    localPans: { [userId: string]: LocalPan; };

    disabledLocalVideos: { [userId: string]: boolean; };

    voiceBitrate: number;

    videoSupported: boolean;

    videoStreamParameters: StreamParameter[];

    soundshareId: number | null;

    soundshareActive: boolean;

    echoCancellation: boolean;

    noiseSuppression: boolean;

    automaticGainControl: AutomaticGainControlConfig;

    noiseCancellation: boolean;

    qos: boolean;

    inputMode: VoiceMode;

    vadThreshold: number;

    vadAutoThreshold: boolean;

    pttReleaseDelay: number;

    keyframeInterval: number;

    attenuationFactor: number;

    attenuateWhileSpeakingSelf: boolean;

    attenuateWhileSpeakingOthers: boolean;


    initialize(options: ConnectionTransportOptions): void;

    destroy(): void;

    setCodecs(audioCodec: string, videoCodec: string, rtxCodec: string): void;

    getStats(): Promise<object | null>;

    createUser(userId: string, audioSSRC: number, videoSSRC: number): void;

    destroyUser(userId: string): void;

    setSelfMute(mute: boolean): void;

    getSelfMute(): boolean;

    getSelfDeaf(): boolean;

    setSelfDeaf(deaf: boolean): void;

    setSoundshareSource(soundshareId: number, active: boolean): void;

    setLocalMute(userId: string, muted: boolean): void;

    fastUdpReconnect(): void;

    getNumFastUdpReconnects(): number | null;

    wasRemoteDisconnected(): void;

    setLocalVideoDisabled(userId: string, disabled: boolean): void;

    setMinimumJitterBufferLevel(level: number): void;

    setPostponeDecodeLevel(level: number): void;

    setClipRecordUser(userId: string, type: string, enabled: boolean): void;

    setClipsKeyFrameInterval(interval: number): void;

    setViewerSideClip(enabled: boolean): void;

    setRemoteAudioHistory(durationMs: number): void;

    setQualityDecoupling(enabled: boolean): void;

    getLocalVolume(userId: string): number;

    setLocalVolume(userId: string, volume: number): void;

    setLocalPan(userId: string, left: number, right: number): void;

    isAttenuating(): boolean;

    setAttenuation(factor: number, whileSpeakingSelf: boolean, whileSpeakingOthers: boolean): void;

    setCanHavePriority(userId: string, canHavePriority: boolean): void;

    setBitRate(bitrate: number): void;

    setVoiceBitRate(bitrate: number): void;

    setCameraBitRate(maxBitrate: number, minBitrate: number | null, targetBitrate: number | null): void;

    setEchoCancellation(enabled: boolean): void;

    setNoiseSuppression(enabled: boolean): void;

    setAutomaticGainControl(config: AutomaticGainControlConfig): void;

    setNoiseCancellation(enabled: boolean): void;

    setNoiseCancellationDuringProcessing(enabled: boolean): void;

    setNoiseCancellationAfterProcessing(enabled: boolean): void;

    setVADAfterWebrtc(enabled: boolean): void;

    getNoiseCancellation(): boolean;

    getVoiceFilterId(): string | null;

    setVoiceFilterId(filterId: string | null): void;

    setQoS(enabled: boolean): void;

    setSoundshareDiscardRearChannels(discard: boolean): void;

    setInputMode(mode: string, options: InputModeOptions): void;

    setSilenceThreshold(threshold: number): void;

    setForceAudioInput(force: boolean, playTone?: boolean, isSpeaking?: boolean): void;

    setSpeakingFlags(userId: string, flags: number): void;

    clearAllSpeaking(): void;

    setEncryption(mode: string, secretKey: Uint8Array): void;

    setReconnectInterval(interval: number): void;

    setKeyframeInterval(interval: number): void;

    setVideoQualityMeasurement(enabled: boolean): void;

    setVideoEncoderExperiments(experiments: object): void;

    setVideoBroadcast(broadcast: boolean): void;

    setGoLiveSource(source: GoLiveSourceOptions): void;

    clearGoLiveDevices(): void;

    clearDesktopSource(): void;

    setDesktopSourceStatusCallback(callback: (status: string) => void): void;

    hasDesktopSource(): boolean;

    setDesktopEncodingOptions(width: number, height: number, framerate: number): void;

    setSDP(sdp: string): void;

    setRemoteVideoSinkWants(wants: object): void;

    setLocalVideoSinkWants(wants: object): void;

    startSamplesLocalPlayback(id: string, buffer: AudioBuffer, options: object, callback: (error: number, message: string) => void): void;

    stopAllSamplesLocalPlayback(): void;

    stopSamplesLocalPlayback(id: string): void;

    setBandwidthEstimationExperiments(experiments: object): void;

    updateVideoQualityCore(options: object, reason: string): void;

    setStreamParameters(params: StreamParameter[]): Promise<void>;

    applyVideoTransportOptions(): void;

    chooseEncryptionMode(preferred: string[], available: string[]): string;

    getUserOptions(): object[];

    createInputModeOptions(): InputModeOptions;

    getAttenuationOptions(): object;

    getCodecParams(codec: string, isHardware: boolean): object;

    getCodecOptions(audioCodec: string, videoCodec: string, rtxCodec: string): object;

    getKeyFrameInterval(): number;

    getConnectionTransportOptions(): object;

    setStream(stream: MediaStream): void;

    getUserIdBySsrc(ssrc: number): void;

    prepareSecureFramesTransition(transitionId: number, epoch: number, callback: () => void): void;

    prepareSecureFramesEpoch(epoch: number, data: Uint8Array, callback: () => void): void;

    executeSecureFramesTransition(transitionId: number): void;

    getMLSKeyPackage(callback: (keyPackage: Uint8Array) => void): void;

    updateMLSExternalSender(sender: Uint8Array): void;

    processMLSProposals(proposals: Uint8Array, callback: () => void): void;

    prepareMLSCommitTransition(transitionId: number, commit: Uint8Array, callback: () => void): void;

    processMLSWelcome(transitionId: number, welcome: Uint8Array, callback: () => void): void;

    getMLSPairwiseFingerprint(userId: string, version: number, callback: (fingerprint: Uint8Array) => void): void;

    presentDesktopSourcePicker(options: object): void;

    mergeUsers(users: object[]): void;

    getHasActiveVideoOutputSink(userId: string): boolean;

    setHasActiveVideoOutputSink(userId: string, hasActiveSink: boolean, reason: string): void;

    applyQualityConstraints(constraints?: object, ssrc?: number): object;

    applyVideoQualityMode(mode: number): void;

    configureGoLiveSimulcast(enabled: boolean, options: object): void;

    emitStats(): Promise<object | null>;

    getActiveOutputSinkTrackingEnabled(): boolean;

    getLocalMute(userId: string): boolean;

    getLocalVideoDisabled(userId: string): boolean;

    getLocalWant(ssrc?: number): object;

    getRemoteVideoSinkPixelCount(userId: string): number;

    getRemoteVideoSinkWants(userId: string): object;

    getStreamParameters(): StreamParameter[];

    handleDesktopSourceEnded(reason: string, errorCode: number): void;

    handleFirstFrame(userId: string, ssrc: number, stats: object): void;

    handleFirstFrameEncryptedStats(stats: object): void;

    handleFirstFrameStats(stats: object): void;

    handleMLSFailure(error: string, code: number): void;

    handleNativeMuteChanged(muted: boolean): void;

    handleNativeMuteToggled(): void;

    handleNewListenerNative(event: string): void;

    handleNoInput(hasInput: boolean): void;

    handlePing(latency: number, hostname: string, port: number): void;

    handlePingTimeout(hostname: string, port: number, attempts: number, timeout: number): void;

    handleRTCPMessage(type: string, data: string): void;

    handleSoundshare(attached: boolean): void;

    handleSoundshareEnded(): void;

    handleSoundshareFailed(failureCode: number, failureReason: string, willRetry: boolean): void;

    handleSpeakingFlags(userId: string, flags: number, ssrc: number): void;

    handleSpeakingNative(userId: string, speaking: boolean | number, ssrc: number): void;

    handleSpeakingWhileMuted(): void;

    handleStats(stats: object): void;

    handleVideo(userId: string, ssrc: number, active: boolean, streams: object[]): void;

    handleVideoEncoderFallback(codecName: string): void;

    initializeStreamParameters(parameters: StreamParameter[]): void;

    onDesktopEncodingOptionsSet(width: number, height: number, framerate: number): void;

    overwriteQualityForTesting(quality: number): void;

    setConnectionState(state: ConnectionState): void;

    setExperimentFlag(flag: string, enabled: boolean): void;

    setUseElectronVideo(use: boolean): void;

    updateVideoQuality(ssrc?: number): void;
}


export interface MediaEngine {

    Camera: React.ComponentType<{ disabled?: boolean; deviceId?: string; width?: number; height?: number; }>;

    Video: React.ComponentType & { onContainerResized: () => void; };

    connections: Set<MediaEngineConnection>;

    audioInputDeviceId: string;

    audioOutputDeviceId: string;

    videoInputDeviceId: string;

    audioLayer: string;

    audioSubsystem: AudioSubsystem;

    codecSurvey?: string;


    on(event: "DeviceChange", listener: (inputDevices: AudioDevice[], outputDevices: AudioDevice[], videoDevices: VideoDevice[]) => void): this;

    on(event: "VolumeChange", listener: (inputVolume: number, outputVolume: number) => void): this;

    on(event: "VoiceActivity", listener: (userId: string, voiceActivity: number) => void): this;

    on(event: "DesktopSourceEnd", listener: (reason: string, errorCode: number) => void): this;

    on(event: "AudioPermission", listener: (granted: boolean) => void): this;

    on(event: "VideoPermission", listener: (granted: boolean) => void): this;

    on(event: "VideoInputInitialized", listener: (info: VideoInputInitializationInfo) => void): this;

    on(event: "AudioInputInitialized", listener: (info: AudioInputInitializationInfo) => void): this;

    on(event: "ClipsInitFailure", listener: (errorMessage: string, applicationName: string) => void): this;

    on(event: "ClipsRecordingEnded", listener: (sourceId: string, soundshareId: number) => void): this;

    on(event: "NativeScreenSharePickerUpdate", listener: (existing: boolean, content: string) => void): this;

    on(event: "NativeScreenSharePickerCancel", listener: (existing: boolean) => void): this;

    on(event: "NativeScreenSharePickerError", listener: (error: string) => void): this;

    on(event: "AudioDeviceModuleError", listener: (module: string, code: number, deviceName: string) => void): this;

    on(event: "VideoCodecError", listener: (info: VideoCodecErrorInfo) => void): this;

    on(event: "SystemMicrophoneModeChange", listener: (mode: string) => void): this;

    on(event: "Destroy" | "Silence" | "WatchdogTimeout" | "ClipsRecordingRestartNeeded" | "VoiceFiltersFailed", listener: () => void): this;

    once(event: "DeviceChange", listener: (inputDevices: AudioDevice[], outputDevices: AudioDevice[], videoDevices: VideoDevice[]) => void): this;

    once(event: "VolumeChange", listener: (inputVolume: number, outputVolume: number) => void): this;

    once(event: "Destroy" | "Silence" | "WatchdogTimeout" | "ClipsRecordingRestartNeeded" | "VoiceFiltersFailed", listener: () => void): this;

    off(event: "DeviceChange", listener: (inputDevices: AudioDevice[], outputDevices: AudioDevice[], videoDevices: VideoDevice[]) => void): this;

    off(event: "VolumeChange", listener: (inputVolume: number, outputVolume: number) => void): this;

    off(event: "Destroy" | "Silence" | "WatchdogTimeout" | "ClipsRecordingRestartNeeded" | "VoiceFiltersFailed", listener: () => void): this;

    removeAllListeners(event?: MediaEngineEvent): this;

    listenerCount(event: MediaEngineEvent): number;


    applyMediaFilterSettings(settings: MediaFilterSettings): Promise<void>;

    cancelBatchAudioProcessing(): void;

    connect(userId: string, channelId: string, options: ConnectionOptions): MediaEngineConnection;

    connectionsEmpty(): boolean;

    createReplayConnection(userId: string, options: ReplayConnectionOptions): MediaEngineConnection | null;

    destroy(): void;

    eachConnection(callback: (connection: MediaEngineConnection) => void, context?: MediaEngineContextType): void;

    enable(): Promise<void>;

    exportClipToFile(sourcePath: string, outputPath: string, editMetadata: Record<string, unknown>): Promise<ExportedClip>;

    fetchAsyncResources(options: { fetchDave?: boolean; }): Promise<void>;


    getAudioInputDevices(): Promise<AudioDevice[]>;

    getAudioLayer(): string;

    getAudioOutputDevices(): Promise<AudioDevice[]>;

    getAudioSubsystem(): AudioSubsystem;

    getCodecCapabilities(callback: (capabilities: string) => void): void;

    getCodecSurvey(): Promise<string>;

    getDebugLogging(): boolean;

    getDesktopSource(): Promise<DesktopSource>;

    getDeviceAudioEffects(deviceId: string): Promise<Record<string, unknown>>;

    getDeviceOSMuted(deviceId: string): Promise<boolean | undefined>;

    getDeviceOSVolume(deviceId: string): Promise<number | undefined>;

    getLoopback(): boolean;

    getMLSSigningKey(userId: string, guildId: string): Promise<MLSSigningKey>;

    getNoiseCancellationStats(): Promise<NoiseCancellationStats | null>;

    getScreenPreviews(width: number, height: number, useWgc?: boolean): Promise<ScreenPreview[]>;

    getSingleWindowPreview(windowId: string, width: number, height: number, useWgc?: boolean): Promise<WindowPreview | null>;

    getSupportedBandwidthEstimationExperiments(callback: (experiments: string[]) => void): void;

    getSupportedSecureFramesProtocolVersion(): number;

    getSystemMicrophoneMode(): Promise<string>;

    getSystemSteadyClockNowMs(): number | null;

    getVideoInputDeviceId(): string;

    getVideoInputDevices(): Promise<VideoDevice[]>;

    getWindowPreviews(width: number, height: number, useWgc?: boolean): Promise<WindowPreview[]>;


    hasClipsV3Support(): boolean;

    interact(): void;

    presentNativeScreenSharePicker(options?: string): void;

    processBatchAudioFiles(
        inputDir: string,
        outputDir: string,
        onProgress: (filename: string, current: number, total: number, success: boolean) => void,
        onComplete: (processed: number, failed: number) => void
    ): void;

    queueAudioSubsystem(subsystem: AudioSubsystem): void;

    rankRtcRegions(regions: string[]): Promise<string[]>;

    registerClipsRecordingEventHandler(): void;

    releaseNativeDesktopVideoSourcePickerStream(): void;


    saveClipEx(options: SaveClipOptions): Promise<SavedClip>;

    saveScreenshot(channelId: string, userId: string, width: number | null, height: number | null, options: ClipMetadata): Promise<Screenshot>;


    setAecDump(enabled: boolean): void;

    setAsyncVideoInputDeviceInit(enabled: boolean): void;

    setAudioInputBypassSystemProcessing(bypass: boolean): void;

    setAudioInputDevice(deviceId: string): void;

    setAudioMixerOptions(options: Record<string, unknown>): void;

    setAudioOutputDevice(deviceId: string): void;

    setAudioSubsystem(subsystem: AudioSubsystem): void;

    setClipBufferLength(seconds: number): void;

    setClipsAudioModelOverride(model: string): void;

    setClipsDataPath(path: string): void;

    setClipsModulePath(path: string): void;

    setClipsPerfMonitoring(...args: unknown[]): Promise<{ enabled: boolean; }>;

    setClipsQualitySettings(width: number, height: number, frameRate: number, bitratePercent: number): boolean;

    setClipsRecordingEnabled(enabled: boolean): void;

    setClipsSentryConfig(release: string, dir: string, environment: string): void;

    setClipsSource(source: ClipsSource | null): void;

    setClipsUIActive(active: boolean): void;

    setClipsV3MLEnabled(enabled: boolean): void;

    setDebugLogging(enabled: boolean): void;

    setGoLiveSource(source: GoLiveSource | null, context?: MediaEngineContextType): void;

    setHasFullbandPerformance(has: boolean): void;

    setInputVolume(volume: number): void;

    setLoopback(reason: string, options: LoopbackOptions): void;

    setMaxSyncDelayOverride(delay: number): void;

    setNativeDesktopVideoSourcePickerActive(active: boolean): void;

    setNcModels(models: unknown): void;

    setNoiseCancellationEnableStats(enabled: boolean): void;

    setOffloadAdmControls(offload: boolean): void;

    setOnVideoContainerResized(callback: () => void): void;

    setOutputVolume(volume: number): void;

    setSidechainCompression(enabled: boolean): void;

    setSidechainCompressionStrength(strength: number): void;

    setSoundshareSource(soundshareId: number, active: boolean, context?: MediaEngineContextType): void;

    setVideoInputDevice(deviceId: string): Promise<void>;

    setVoiceChannelCountCap(count: number): void;

    setVoiceSampleRateCap(rate: number): void;


    shouldConnectionBroadcastVideo(connection: MediaEngineConnection): boolean;

    showSystemCaptureConfigurationUI(options: { displayId?: string; }): void;


    startAecDump(): void;

    startLocalAudioRecording(options: AudioRecordingOptions): Promise<void>;

    startRecordingRawSamples(options: RawSamplesOptions): void;

    stopAecDump(): void;

    stopLocalAudioRecording(callback: (success: boolean, filepath: string) => void): void;

    stopRecordingRawSamples(): void;


    supported(): boolean;

    supports(feature: MediaEngineFeature): boolean;

    updateClipMetadata(clipId: string, metadata: ClipMetadata): Promise<void>;

    updateFieldTrial(name: string, value: string): void;

    watchDeviceHardwareMutedChange(deviceId: string): void;

    watchdogTick(): void;

    writeAudioDebugState(): Promise<void>;
}


export interface MediaEngineSettings {

    mode: VoiceMode;

    modeOptions: ModeOptions;

    vadUseKrispSettingVersion: number;

    ncUseKrispSettingVersion: number;

    ncUseKrispjsSettingVersion: number;

    mute: boolean;

    deaf: boolean;

    echoCancellation: boolean;

    noiseSuppression: boolean;

    automaticGainControl: boolean;

    noiseCancellation: boolean;

    bypassSystemInputProcessing: boolean;

    mostRecentlyRequestedVoiceFilter: string | null;

    voiceFilterPlaybackEnabled: boolean;

    hardwareEnabledVersion: number;

    silenceWarning: boolean;

    attenuation: number;

    attenuateWhileSpeakingSelf: boolean;

    attenuateWhileSpeakingOthers: boolean;

    localMutes: { [userId: string]: boolean; };

    disabledLocalVideos: { [userId: string]: boolean; };

    videoToggleStateMap: { [userId: string]: VideoToggleState; };

    localVolumes: { [userId: string]: number; };

    localPans: { [userId: string]: LocalPan; };

    inputVolume: number;

    outputVolume: number;

    inputDeviceId: string;

    outputDeviceId: string;

    videoDeviceId: string;

    qos: boolean;

    qosMigrated: boolean;

    videoHook: boolean;

    experimentalSoundshare2: boolean | null;

    useSystemScreensharePicker: boolean | null;

    h265Enabled: boolean;

    vadThrehsoldMigrated: boolean;

    aecDumpEnabled: boolean;

    sidechainCompression: boolean;

    sidechainCompressionSettingVersion: number;

    sidechainCompressionStrength: number;

    automaticAudioSubsystem: boolean;

    activeInputProfile: InputProfile | null;
}


export interface MediaEngineState {

    settingsByContext: { [context in MediaEngineContextType]: MediaEngineSettings; };

    inputDevices: { [deviceId: string]: AudioDevice; };

    outputDevices: { [deviceId: string]: AudioDevice; };

    appSupported: { [feature in MediaEngineFeature]?: boolean; };

    krispModuleLoaded: boolean;

    krispVersion: string | undefined;

    krispSuppressionLevel: number | undefined;

    goLiveSource: GoLiveSource | undefined;

    goLiveContext: MediaEngineContextType;
}


export interface Shortcut {

    action: string;

    shortcut: string[];
}


export class MediaEngineStore extends FluxStore {

    fetchAsyncResources(): void;

    getActiveInputProfile(): InputProfile;

    getAecDump(): boolean;

    getAttenuateWhileSpeakingOthers(): boolean;

    getAttenuateWhileSpeakingSelf(): boolean;

    getAttenuation(): number;

    getAudioSubsystem(): AudioSubsystem;

    getAutomaticGainControl(): boolean;

    getBypassSystemInputProcessing(): boolean;

    getCameraComponent(): React.ComponentType;

    getDebugLogging(): boolean;

    getEchoCancellation(): boolean;

    getEnableSilenceWarning(): boolean;

    getExperimentalSoundshare(): boolean;

    getGoLiveContext(): MediaEngineContextType;

    getGoLiveSource(): GoLiveSource | null;

    getGpuBrand(): string;

    getH265Enabled(): boolean;

    getHardwareEncoding(): boolean;

    getHasNvidiaGpu(): boolean;

    getInputDetected(): boolean | null;

    getInputDetectedThisConnection(): boolean;

    getInputDeviceHardwareMuted(): boolean | undefined;

    getInputDeviceId(): string;

    getInputDeviceOSMuted(): boolean | undefined;

    getInputDeviceOSVolume(): number | undefined;

    getInputDevices(): { [deviceId: string]: AudioDevice; };

    getInputVolume(): number;

    getKrispEnableStats(): boolean;

    getKrispModelOverride(): string | undefined;

    getKrispModels(): string[];

    getKrispSuppressionLevel(): number;

    getKrispVadActivationThreshold(): number;

    getLastAudioInputDeviceChangeTimestamp(): number;

    getLastInputDetectedUpdateTime(): number;

    getLocalPan(userId: string, context?: MediaEngineContextType): LocalPan;

    getLocalVolume(userId: string, context?: MediaEngineContextType): number;

    getLoopback(): boolean;

    getLoopbackReasons(): Set<string>;

    getMediaEngine(): MediaEngine;

    getMLSSigningKey(userId: string, guildId: string): Promise<MLSSigningKey>;

    getMode(context?: MediaEngineContextType): VoiceMode;

    getModeOptions(context?: MediaEngineContextType): ModeOptions;

    getNoInputDetectedNotice(): boolean;

    getNoiseCancellation(): boolean;

    getNoiseSuppression(): boolean;

    getOpenH264Enabled(): boolean;

    getOutputDeviceId(): string;

    getOutputDevices(): { [deviceId: string]: AudioDevice; };

    getOutputVolume(): number;

    getPacketDelay(): number;

    getQoS(): boolean;

    getSettings(context?: MediaEngineContextType): MediaEngineSettings;

    getShortcuts(): { [action: string]: Shortcut; };

    getSidechainCompression(): boolean;

    getSidechainCompressionStrength(): number;

    getSpeakingWhileMuted(): boolean;

    getState(): MediaEngineState;

    getSupportedSecureFramesProtocolVersion(): number;

    getSystemMicrophoneMode(): string | undefined;

    getUseGamescopeCapture(): boolean;

    getUseSystemScreensharePicker(): boolean;

    getUseVaapiEncoder(): boolean;

    getVideoComponent(): React.ComponentType;

    getVideoDeviceId(): string;

    getVideoDevices(): { [deviceId: string]: VideoDevice; };

    getVideoEncoderExperiments(context: MediaEngineContextType, role?: string): string;

    getVideoHook(): boolean;

    getVideoStreamParameters(context?: MediaEngineContextType): VideoStreamParameter[];

    getVideoToggleState(userId: string, context?: MediaEngineContextType): VideoToggleState;

    hasActiveSystemTelecomCall(): boolean;

    hasClipsSource(): boolean;

    hasContext(context: MediaEngineContextType): boolean;

    hasH265HardwareDecode(): boolean;

    hasVideoDevice(): boolean;

    isAdvancedVoiceActivitySupported(): boolean;

    isAecDumpSupported(): boolean;

    isAnyLocalVideoAutoDisabled(context?: MediaEngineContextType): boolean;

    isAutomaticGainControlSupported(): boolean;

    isClipsRecordingReady(): boolean;

    isClipsRecordingReadySignalSupported(): boolean;

    isDeaf(): boolean;

    isEnabled(): boolean;

    isH264MfDecodeAvailable(): boolean;

    isHardwareMute(context?: MediaEngineContextType): boolean;

    isHardwareMuteNoticeEnabled(): boolean;

    isInputProfileCustom(): boolean;

    isInteractionRequired(): boolean;

    isLocalMute(userId: string, context?: MediaEngineContextType): boolean;

    isLocalVideoAutoDisabled(userId: string, context?: MediaEngineContextType): boolean;

    isLocalVideoDisabled(userId: string, context?: MediaEngineContextType): boolean;

    isMediaFilterSettingLoading(): boolean;

    isMute(): boolean;

    isNativeAudioPermissionReady(): boolean;

    isNoiseCancellationError(): boolean;

    isNoiseCancellationSupported(): boolean;

    isNoiseSuppressionSupported(): boolean;

    isScreenSharing(context?: MediaEngineContextType): boolean;

    isSelfDeaf(context?: MediaEngineContextType): boolean;

    isSelfMute(context?: MediaEngineContextType): boolean;

    isSelfMutedTemporarily(context?: MediaEngineContextType): boolean;

    isServerDeaf(): boolean;

    isServerMute(): boolean;

    isSoundSharing(context?: MediaEngineContextType): boolean;

    isSupported(): boolean;

    isVideoAvailable(): boolean;

    isVideoEnabled(): boolean;

    notifyMuteUnmuteSoundWasSkipped(): void;

    setCanHavePriority(userId: string, canHavePriority: boolean): void;

    setHasActiveSystemTelecomCall(active: boolean): void;

    shouldOfferManualSubsystemSelection(): boolean;

    shouldSkipMuteUnmuteSound(): boolean;

    showBypassSystemInputProcessing(): boolean;

    startDavePreload(): void;

    supports(feature: MediaEngineFeature): boolean;

    supportsDisableLocalVideo(): boolean;

    supportsExperimentalSoundshare(): boolean;

    supportsHookSoundshare(): boolean;

    supportsInApp(appName: string): boolean;

    supportsScreenSoundshare(): boolean;

    supportsSystemScreensharePicker(): boolean;

    supportsVideoHook(): boolean;
}
