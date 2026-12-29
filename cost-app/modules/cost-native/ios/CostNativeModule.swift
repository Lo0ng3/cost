import AVFoundation
import ExpoModulesCore
import Foundation
import Speech

// 原生 iOS 语音转文字（SFSpeechRecognizer + AVAudioEngine）+ 文件读写 + 原生视图注册
public class CostNativeModule: Module {
  private let audioEngine = AVAudioEngine()
  private var speechRecognizer: SFSpeechRecognizer?
  private var recognitionRequest: SFSpeechAudioBufferRecognitionRequest?
  private var recognitionTask: SFSpeechRecognitionTask?
  private var isListening = false
  private var lastLevelEmit: TimeInterval = 0

  public func definition() -> ModuleDefinition {
    Name("CostNative")

    // 仅当由 Xcode 26 (macos-26) 编译且运行在 iOS 26+ 时为 true（此时系统原生 UIGlassEffect 与 UISegmentedControl 液态玻璃透镜生效）
    Property("supportsNativeGlass") { () -> Bool in
      #if compiler(>=6.2)
      if #available(iOS 26.0, *) { return true }
      #endif
      return false
    }

    Events("onSpeechResult", "onSpeechState", "onSpeechLevel", "onSpeechError")

    AsyncFunction("requestSpeechPermissions") { (promise: Promise) in
      SFSpeechRecognizer.requestAuthorization { authStatus in
        let speechOk = (authStatus == .authorized)
        AVAudioSession.sharedInstance().requestRecordPermission { micOk in
          promise.resolve([
            "speech": speechOk,
            "microphone": micOk,
            "granted": speechOk && micOk,
          ])
        }
      }
    }

    AsyncFunction("startSpeech") { (localeId: String, promise: Promise) in
      DispatchQueue.main.async {
        self.beginRecognition(localeId: localeId.isEmpty ? "zh-CN" : localeId, promise: promise)
      }
    }

    Function("stopSpeech") {
      DispatchQueue.main.async {
        self.finishRecognition(cancel: false)
      }
    }

    Function("cancelSpeech") {
      DispatchQueue.main.async {
        self.finishRecognition(cancel: true)
      }
    }

    // 读取任意 sandbox/picked 文件为 Base64（供 SheetJS 解析 .xlsx / .csv / .json）
    AsyncFunction("readFileBase64") { (uri: String) -> String in
      let url = self.toFileURL(uri)
      let accessing = url.startAccessingSecurityScopedResource()
      defer { if accessing { url.stopAccessingSecurityScopedResource() } }
      guard let data = try? Data(contentsOf: url) else { return "" }
      return data.base64EncodedString()
    }

    // 写入文件到应用 Documents/exports/ 目录并返回 file:// URI（供分享/导出备份）
    AsyncFunction("writeExportFileBase64") { (filename: String, base64: String) -> String in
      guard let data = Data(base64Encoded: base64, options: .ignoreUnknownCharacters) else {
        return ""
      }
      let fm = FileManager.default
      guard let docs = fm.urls(for: .documentDirectory, in: .userDomainMask).first else {
        return ""
      }
      let dir = docs.appendingPathComponent("exports", isDirectory: true)
      try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
      let safeName = filename.replacingOccurrences(of: "/", with: "_")
      let target = dir.appendingPathComponent(safeName)
      do {
        try data.write(to: target, options: .atomic)
        return target.absoluteString
      } catch {
        return ""
      }
    }

    View(LiquidGlassView.self) {
      Prop("cornerRadius") { (view: LiquidGlassView, value: Double) in
        view.setCornerRadius(value)
      }
      Prop("isDark") { (view: LiquidGlassView, value: Bool) in
        view.setIsDark(value)
      }
      Prop("interactive") { (view: LiquidGlassView, value: Bool) in
        view.setInteractive(value)
      }
    }

    View(NativeSegmentedControlView.self) {
      Events("onValueChange")
      Prop("segments") { (view: NativeSegmentedControlView, value: [String]) in
        view.setSegments(value)
      }
      Prop("selectedIndex") { (view: NativeSegmentedControlView, value: Int) in
        view.setSelectedIndex(value)
      }
      Prop("isDark") { (view: NativeSegmentedControlView, value: Bool) in
        view.setIsDark(value)
      }
    }

    View(NativeTabBarView.self) {
      Events("onValueChange")
      Prop("titles") { (view: NativeTabBarView, value: [String]) in
        view.setTitles(value)
      }
      Prop("icons") { (view: NativeTabBarView, value: [String]) in
        view.setIcons(value)
      }
      Prop("selectedIcons") { (view: NativeTabBarView, value: [String]) in
        view.setSelectedIcons(value)
      }
      Prop("selectedIndex") { (view: NativeTabBarView, value: Int) in
        view.setSelectedIndex(value)
      }
      Prop("isDark") { (view: NativeTabBarView, value: Bool) in
        view.setIsDark(value)
      }
      Prop("activeColor") { (view: NativeTabBarView, value: String) in
        view.setActiveColor(value)
      }
      Prop("inactiveColor") { (view: NativeTabBarView, value: String) in
        view.setInactiveColor(value)
      }
      Prop("inactiveLabelColor") { (view: NativeTabBarView, value: String) in
        view.setInactiveLabelColor(value)
      }
    }

    View(NativeMenuButtonView.self) {
      Events("onSelect")
      Prop("itemsJson") { (view: NativeMenuButtonView, value: String) in
        view.setItemsJson(value)
      }
      Prop("menuTitle") { (view: NativeMenuButtonView, value: String) in
        view.setMenuTitle(value)
      }
      Prop("isDark") { (view: NativeMenuButtonView, value: Bool) in
        view.setIsDark(value)
      }
      Prop("cornerRadius") { (view: NativeMenuButtonView, value: Double) in
        view.setCornerRadius(value)
      }
      Prop("multiSelect") { (view: NativeMenuButtonView, value: Bool) in
        view.setMultiSelect(value)
      }
    }

    View(NativeMonthPickerView.self) {
      Events("onChange")
      Prop("mode") { (view: NativeMonthPickerView, value: String) in
        view.setMode(value)
      }
      Prop("minYear") { (view: NativeMonthPickerView, value: Int) in
        view.setMinYear(value)
      }
      Prop("maxYear") { (view: NativeMonthPickerView, value: Int) in
        view.setMaxYear(value)
      }
      Prop("year") { (view: NativeMonthPickerView, value: Int) in
        view.setYear(value)
      }
      Prop("month") { (view: NativeMonthPickerView, value: Int) in
        view.setMonth(value)
      }
      Prop("isDark") { (view: NativeMonthPickerView, value: Bool) in
        view.setIsDark(value)
      }
    }
  }

  private func beginRecognition(localeId: String, promise: Promise) {
    finishRecognition(cancel: true)

    let recognizer = SFSpeechRecognizer(locale: Locale(identifier: localeId))
    guard let recognizer = recognizer, recognizer.isAvailable else {
      promise.resolve(["ok": false, "reason": "语音识别暂不可用"])
      return
    }
    speechRecognizer = recognizer

    do {
      let session = AVAudioSession.sharedInstance()
      try session.setCategory(.playAndRecord, mode: .measurement, options: [.duckOthers, .defaultToSpeaker])
      try session.setActive(true, options: .notifyOthersOnDeactivation)

      let request = SFSpeechAudioBufferRecognitionRequest()
      request.shouldReportPartialResults = true
      // 不强制 requiresOnDeviceRecognition，避免未预下载离线语音包时报错；系统会在可用时自动端侧优先
      recognitionRequest = request

      let inputNode = audioEngine.inputNode
      let recordingFormat = inputNode.outputFormat(forBus: 0)
      inputNode.removeTap(onBus: 0)
      inputNode.installTap(onBus: 0, bufferSize: 1024, format: recordingFormat) { [weak self] buffer, _ in
        guard let self = self else { return }
        self.recognitionRequest?.append(buffer)
        let now = Date().timeIntervalSince1970
        if now - self.lastLevelEmit > 0.08 {
          self.lastLevelEmit = now
          let level = self.rmsLevel(buffer: buffer)
          DispatchQueue.main.async {
            self.sendEvent("onSpeechLevel", ["level": level])
          }
        }
      }

      audioEngine.prepare()
      try audioEngine.start()
      isListening = true
      sendEvent("onSpeechState", ["listening": true])

      recognitionTask = recognizer.recognitionTask(with: request) { [weak self] result, error in
        guard let self = self else { return }
        if let result = result {
          let text = result.bestTranscription.formattedString
          self.sendEvent("onSpeechResult", ["text": text, "isFinal": result.isFinal])
          if result.isFinal {
            self.finishRecognition(cancel: false)
          }
        }
        if let error = error {
          if self.isListening {
            self.sendEvent("onSpeechError", ["message": error.localizedDescription])
          }
          self.finishRecognition(cancel: true)
        }
      }

      promise.resolve(["ok": true])
    } catch {
      finishRecognition(cancel: true)
      promise.resolve(["ok": false, "reason": error.localizedDescription])
    }
  }

  private func finishRecognition(cancel: Bool) {
    let wasListening = isListening
    isListening = false

    if audioEngine.isRunning {
      audioEngine.stop()
    }
    audioEngine.inputNode.removeTap(onBus: 0)
    recognitionRequest?.endAudio()

    if cancel {
      recognitionTask?.cancel()
    } else {
      recognitionTask?.finish()
    }
    recognitionTask = nil
    recognitionRequest = nil

    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    if wasListening {
      sendEvent("onSpeechState", ["listening": false])
    }
  }

  private func rmsLevel(buffer: AVAudioPCMBuffer) -> Double {
    guard let channelData = buffer.floatChannelData?[0] else { return 0 }
    let count = Int(buffer.frameLength)
    guard count > 0 else { return 0 }
    var sum: Float = 0
    for i in 0..<count {
      let s = channelData[i]
      sum += s * s
    }
    let rms = sqrt(sum / Float(count))
    let normalized = min(1.0, max(0.0, Double(rms) * 8.5))
    return normalized
  }

  private func toFileURL(_ uri: String) -> URL {
    if uri.hasPrefix("file://"), let url = URL(string: uri), url.isFileURL {
      return url
    }
    let raw = uri.hasPrefix("file://") ? String(uri.dropFirst("file://".count)) : uri
    let decoded = raw.removingPercentEncoding ?? raw
    return URL(fileURLWithPath: decoded)
  }
}
