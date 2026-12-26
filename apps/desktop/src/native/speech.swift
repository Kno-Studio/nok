// Turns speech into text on this Mac. Sound comes in on stdin, as 16 kHz mono Int16; what was
// said so far goes out on stdout, one JSON line each time it changes. The end of stdin ends it.
import AVFoundation
import Foundation
import Speech

struct Line: Encodable {
  var state: String?
  var text: String?
  var error: String?
}

struct Failure: LocalizedError {
  let errorDescription: String?
}

func say(_ line: Line) {
  guard let json = try? JSONEncoder().encode(line) else { return }
  FileHandle.standardOutput.write(json + Data("\n".utf8))
}

func pickLocale() async throws -> Locale {
  for id in Locale.preferredLanguages {
    if let known = await SpeechTranscriber.supportedLocale(equivalentTo: Locale(identifier: id)) {
      return known
    }
  }
  throw Failure(errorDescription: "Your Mac can't take dictation in your language yet.")
}

func install(_ transcriber: SpeechTranscriber) async throws {
  if await AssetInventory.status(forModules: [transcriber]) == .installed { return }
  say(Line(state: "downloading"))
  if let request = try await AssetInventory.assetInstallationRequest(supporting: [transcriber]) {
    try await request.downloadAndInstall()
  }
}

func buffer(_ data: Data, as format: AVAudioFormat) -> AVAudioPCMBuffer? {
  let frames = AVAudioFrameCount(data.count / 2)
  guard frames > 0, let out = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frames),
    let samples = out.int16ChannelData?[0]
  else { return nil }
  out.frameLength = frames
  data.withUnsafeBytes { raw in
    UnsafeMutableRawPointer(samples).copyMemory(from: raw.baseAddress!, byteCount: Int(frames) * 2)
  }
  return out
}

func listen() async throws {
  guard SpeechTranscriber.isAvailable else {
    throw Failure(errorDescription: "This Mac can't turn speech into text.")
  }
  let transcriber = SpeechTranscriber(
    locale: try await pickLocale(),
    transcriptionOptions: [],
    reportingOptions: [.volatileResults, .fastResults],
    attributeOptions: []
  )
  try await install(transcriber)

  let format = AVAudioFormat(
    commonFormat: .pcmFormatInt16, sampleRate: 16_000, channels: 1, interleaved: true)!
  let best = await SpeechAnalyzer.bestAvailableAudioFormat(
    compatibleWith: [transcriber], considering: format)
  guard best?.sampleRate == format.sampleRate, best?.commonFormat == format.commonFormat else {
    throw Failure(errorDescription: "This Mac's speech engine needs another kind of sound.")
  }

  let analyzer = SpeechAnalyzer(modules: [transcriber])
  try await analyzer.prepareToAnalyze(in: format)

  let (sound, input) = AsyncStream.makeStream(of: AnalyzerInput.self)
  let results = Task {
    var settled = ""
    for try await result in transcriber.results {
      let text = settled + String(result.text.characters)
      if result.isFinal { settled = text }
      say(Line(text: text.trimmingCharacters(in: .whitespacesAndNewlines)))
    }
  }
  try await analyzer.start(inputSequence: sound)
  say(Line(state: "listening"))

  // Reading blocks, so it gets a thread of its own.
  await withCheckedContinuation { ended in
    Thread.detachNewThread {
      var rest = Data()
      while case let chunk = FileHandle.standardInput.availableData, !chunk.isEmpty {
        rest.append(chunk)
        let whole = rest.count - rest.count % 2
        if let piece = buffer(rest.prefix(whole), as: format) {
          input.yield(AnalyzerInput(buffer: piece))
        }
        rest = Data(rest.dropFirst(whole))
      }
      input.finish()
      ended.resume()
    }
  }
  try await analyzer.finalizeAndFinishThroughEndOfInput()
  try await results.value
}

@main
enum Speak {
  static func main() async {
    do {
      try await listen()
    } catch {
      say(Line(error: error.localizedDescription))
      exit(1)
    }
  }
}
