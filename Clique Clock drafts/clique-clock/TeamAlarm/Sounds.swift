import Foundation
import AVFoundation

/// The default sounds (same list as web/editor.js) rendered once to WAV files in Library/Sounds,
/// so notifications and AlarmKit can use them too. Custom team sounds are fetched with cc_get_sound.
enum Sounds {
    struct Item: Identifiable, Hashable { let ref, name, genre, sub: String; var id: String { ref } }

    static let list: [Item] = [
        .init(ref: "default:bell", name: "Classic Bell", genre: "Classic", sub: "The original Clique ring"),
        .init(ref: "default:marimba", name: "Marimba Bounce", genre: "Classic", sub: "Warm wooden notes"),
        .init(ref: "default:radar", name: "Radar Ping", genre: "Classic", sub: "Quick bright beeps"),
        .init(ref: "default:buzzer", name: "Buzzer", genre: "Classic", sub: "Old school, hard to ignore"),
        .init(ref: "default:stadium", name: "Stadium Horn", genre: "Hype", sub: "Big and brassy"),
        .init(ref: "default:airhorn", name: "Air Horn", genre: "Hype", sub: "Three loud blasts"),
        .init(ref: "default:chimes", name: "Wind Chimes", genre: "Chill", sub: "Soft and airy"),
        .init(ref: "default:sunrise", name: "Sunrise", genre: "Chill", sub: "A slow rising glow"),
    ]

    static func name(_ ref: String, custom: [TeamSound] = []) -> String {
        if let d = list.first(where: { $0.ref == ref }) { return d.name }
        if ref.hasPrefix("custom:") { return custom.first { "custom:\($0.id)" == ref }?.name ?? "Your sound" }
        return list[0].name
    }

    static let dir: URL = {
        let d = URL.libraryDirectory.appending(path: "Sounds")
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }()

    /// File name inside Library/Sounds (what UNNotificationSound and AlarmKit look up).
    static func fileName(_ ref: String) -> String {
        let id = ref.split(separator: ":").last.map(String.init) ?? "bell"
        return ref.hasPrefix("custom:") ? "cc-custom-\(id).wav" : "cc-\(id).wav"
    }

    /// Local file for a sound, making or downloading it if needed. Falls back to the bell.
    static func file(_ ref: String, team: String?) async -> URL {
        let url = dir.appending(path: fileName(ref))
        if FileManager.default.fileExists(atPath: url.path()) { return url }
        let id = String(ref.split(separator: ":").last ?? "bell")
        if ref.hasPrefix("custom:"), let team {
            if let s = try? await API.rpc("cc_get_sound", ["p_team": team, "p_sound": id], as: String?.self),
               let comma = s.firstIndex(of: ","), let data = Data(base64Encoded: String(s[s.index(after: comma)...])) {
                try? data.write(to: url)
                return url
            }
            return await file("default:bell", team: nil)
        }
        if id == "bell" || synth[id] == nil {
            let bell = dir.appending(path: "cc-bell.wav")
            if !FileManager.default.fileExists(atPath: bell.path()), let src = Bundle.main.url(forResource: "ring", withExtension: "wav") {
                try? FileManager.default.copyItem(at: src, to: bell)
            }
            return bell
        }
        try? render(id).write(to: url)
        return url
    }

    /// Make every default file up front (they are tiny), so scheduling never waits.
    static func prepare() { Task.detached { for s in list { _ = await file(s.ref, team: nil) } } }

    // MARK: synth (the round 3 sounds, same notes as the web)

    private enum Wave { case sine, square, saw, tri }
    private typealias Tone = (t: Double, f: Double, d: Double, w: Wave, v: Double)
    private static let synth: [String: [Tone]] = {
        var s: [String: [Tone]] = [:]
        s["marimba"] = [523, 659, 784, 1047, 784, 659, 784, 1047].enumerated().flatMap { i, f in
            [(Double(i) * 0.15, f, 0.35, .sine, 0.35), (Double(i) * 0.15, f * 4, 0.06, .sine, 0.04)] }
        s["radar"] = (0..<2).flatMap { r in (0..<4).map { i in (Double(r) * 0.9 + Double(i) * 0.14, 1320, 0.09, Wave.square, 0.1) } }
        s["buzzer"] = (0..<3).map { i in (Double(i) * 0.55, 180, 0.38, .saw, 0.16) }
        s["stadium"] = [0, 0.8].flatMap { st in [233.0, 294, 349].map { f in (st, f, 0.62, Wave.saw, 0.08) } }
        s["airhorn"] = [0, 0.3, 0.6].enumerated().flatMap { i, st -> [Tone] in
            let f: Double = i == 2 ? 440 : 466, d = i == 2 ? 0.7 : 0.22
            return [(st, f, d, .square, 0.08), (st, f * 1.5, d, .square, 0.04)] }
        s["chimes"] = [1568, 1760, 2093, 1319, 1760, 2349, 1568].enumerated().map { i, f in (Double(i) * 0.24, f, 1.2, .sine, 0.1) }
        s["sunrise"] = [262, 330, 392, 523, 659, 784].enumerated().map { i, f in (Double(i) * 0.3, f, 0.9, .tri, 0.15) }
        return s
    }()

    /// 3 s of 16-bit mono 22.05 kHz WAV. Envelope: exponential attack (15 ms) and decay, like the Web Audio version.
    private static func render(_ id: String) -> Data {
        let sr = 22050.0, n = Int(sr * 3)
        var buf = [Double](repeating: 0, count: n)
        for tone in synth[id] ?? [] {
            let t0 = tone.t + 0.02, start = Int(t0 * sr), end = min(n, Int((t0 + tone.d + 0.05) * sr))
            guard start < end else { continue }
            for i in start..<end {
                let x = Double(i) / sr - t0
                let env = x < 0.015 ? 0.0001 * pow(tone.v / 0.0001, x / 0.015)
                    : x < tone.d ? tone.v * pow(0.0001 / tone.v, (x - 0.015) / (tone.d - 0.015)) : 0
                let p = (x * tone.f).truncatingRemainder(dividingBy: 1)
                let o: Double = switch tone.w {
                case .sine: sin(2 * .pi * p)
                case .square: p < 0.5 ? 1 : -1
                case .saw: 2 * p - 1
                case .tri: 1 - 4 * abs(p - 0.5)
                }
                buf[i] += o * env
            }
        }
        return wav(buf, Int(sr))
    }

    private static func wav(_ data: [Double], _ sr: Int) -> Data {
        var d = Data()
        func u32(_ v: Int) { withUnsafeBytes(of: UInt32(v).littleEndian) { d.append(contentsOf: $0) } }
        func u16(_ v: Int) { withUnsafeBytes(of: UInt16(v).littleEndian) { d.append(contentsOf: $0) } }
        d.append(contentsOf: Array("RIFF".utf8)); u32(36 + data.count * 2); d.append(contentsOf: Array("WAVEfmt ".utf8))
        u32(16); u16(1); u16(1); u32(sr); u32(sr * 2); u16(2); u16(16)
        d.append(contentsOf: Array("data".utf8)); u32(data.count * 2)
        for v in data { withUnsafeBytes(of: Int16(max(-1, min(1, v)) * 32767).littleEndian) { d.append(contentsOf: $0) } }
        return d
    }
}

/// One player for the app: previews in the editor, the looping alarm while ringing.
@MainActor
final class SoundPlayer {
    static let shared = SoundPlayer()
    private var player: AVAudioPlayer?
    private(set) var playingRef: String?
    private var stopTask: Task<Void, Never>?

    /// Loops until stop(). Plays through the silent switch (.playback).
    func ring(_ ref: String, team: String?) {
        Task {
            let url = await Sounds.file(ref, team: team)
            try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default)
            try? AVAudioSession.sharedInstance().setActive(true)
            start(url, ref: ref, loops: -1)
        }
    }

    /// Plays about 3 s, or stops if the same sound is already previewing.
    func preview(_ ref: String, team: String?) {
        if playingRef == ref { return stop() }
        Task {
            let url = await Sounds.file(ref, team: team)
            try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default)
            start(url, ref: ref, loops: ref == "default:bell" ? 2 : 0)
            stopTask = Task { try? await Task.sleep(for: .seconds(ref.hasPrefix("default:") ? 3 : 30)); if !Task.isCancelled { stop() } }
        }
    }

    private func start(_ url: URL, ref: String, loops: Int) {
        stop()
        player = try? AVAudioPlayer(contentsOf: url)
        player?.numberOfLoops = loops
        player?.play()
        playingRef = ref
    }

    func stop() {
        stopTask?.cancel(); stopTask = nil
        player?.stop(); player = nil; playingRef = nil
    }
}
