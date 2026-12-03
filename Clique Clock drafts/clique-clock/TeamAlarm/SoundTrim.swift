import SwiftUI
import AVFoundation
import UniformTypeIdentifiers

/// "Sound set to “…”": names over 40 characters get an ellipsis so the toast stays 2 lines.
func shortName(_ s: String, _ n: Int = 40) -> String { s.count > n ? String(s.prefix(n)) + "…" : s }

/// Sound drawer: the default sounds and the team's sounds, plus "Your file" (pick a song or video, trim up to 30 s, upload).
struct SoundSheet: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    @Binding var selection: String
    @State private var custom: [TeamSound] = []
    @State private var playing: String?
    @State private var tab = 0
    @State private var clip = Clip()

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                Picker("Source", selection: $tab) { Text("Sounds").tag(0); Text("Your file").tag(1) }
                    .pickerStyle(.segmented).padding(.horizontal, 20).padding(.vertical, 8)
                if tab == 0 { list } else { FilePanel(clip: clip, upload: upload) }
            }
            .navigationTitle("Sound").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                // Save: uploads the loaded clip (same as "Use this sound"), otherwise just closes
                ToolbarItem(placement: .confirmationAction) {
                    Button(clip.busy ? "Saving" : "Save") { if tab == 1 && clip.loaded { upload() } else { dismiss() } }.disabled(clip.busy)
                }
            }
        }
        .presentationDetents([.large])
        .task { if let t = store.teamID { custom = (try? await API.rpc("cc_list_sounds", ["p_team": t], as: [TeamSound].self)) ?? [] } }
        .onChange(of: tab) { SoundPlayer.shared.stop(); playing = nil; clip.stop() }
        .onDisappear { SoundPlayer.shared.stop(); clip.stop() }
    }

    private var list: some View {
        List {
            ForEach(["Classic", "Hype", "Chill"], id: \.self) { g in
                Section(g) { ForEach(Sounds.list.filter { $0.genre == g }) { s in row(s.ref, s.name, s.sub) } }
            }
            if !custom.isEmpty {
                Section("Your team's sounds") { ForEach(custom) { s in row("custom:\(s.id)", s.name, s.set_by.map { "By \($0)" }) } }
            }
        }
    }

    private func upload() {
        guard let team = store.teamID, !clip.busy else { return }
        clip.stop()
        clip.busy = true
        Task {
            defer { clip.busy = false }
            do {
                let data = try await clip.export()
                guard data.count < 1_600_000 else { throw ServerError(message: "That clip is too big to upload. Try a shorter one.") }
                let id = try await API.rpc("cc_add_sound", ["p_team": team, "p_name": clip.name, "p_data": data], as: String.self)
                selection = "custom:\(id)"
                Haptic.success()
                store.show("Sound set to “\(shortName(clip.name))”")
                dismiss()
            } catch {
                Haptic.error()
                clip.error = error is ServerError ? error.localizedDescription : "Couldn't upload that clip. Try again."
            }
        }
    }

    private func row(_ ref: String, _ name: String, _ sub: String?) -> some View {
        HStack(spacing: 14) {
            Button {
                SoundPlayer.shared.preview(ref, team: store.teamID)
                playing = playing == ref ? nil : ref
            } label: {
                Image(systemName: playing == ref ? "pause.fill" : "play.fill").font(.footnote).foregroundStyle(Theme.limeInk)
                    .frame(width: 32, height: 32).background(Theme.lime, in: .circle)
                    .contentTransition(.symbolEffect(.replace))
            }
            .buttonStyle(.borderless).accessibilityLabel("Preview \(name)")
            VStack(alignment: .leading, spacing: 2) {
                Text(name).font(.body.weight(.semibold))
                if let sub { Text(sub).font(.caption).foregroundStyle(Theme.sub) }
            }
            Spacer()
            if selection == ref { Image(systemName: "checkmark").font(.body.weight(.bold)).foregroundStyle(Theme.lime) }
        }
        .contentShape(.rect)
        .onTapGesture { selection = ref; Haptic.tap() }
        .accessibilityAddTraits(selection == ref ? [.isSelected, .isButton] : .isButton)
    }
}

// MARK: - The picked file and its trim

/// Trim math (plan correction 9): the frame shows `len0` = min(30, dur) at a fixed scale. `origin` is the time under the
/// frame's left edge (the waveform scrolls); `a`/`b` trim from the start/end (handles only shorten, min 1 s).
@MainActor @Observable
final class Clip {
    var url: URL?
    var name = ""
    var dur: Double = 0
    var peaks: [Float] = []
    var origin: Double = 0
    var a: Double = 0
    var b: Double = 0
    var loading = false
    var busy = false
    var error = ""
    var playing = false
    @ObservationIgnored private var player: AVPlayer?
    @ObservationIgnored private var momentum: Task<Void, Never>?
    @ObservationIgnored private var stopTask: Task<Void, Never>?

    static let perSec = 8.0         // waveform peaks per second (coarse)
    var loaded: Bool { url != nil && dur > 0 }
    var len0: Double { min(30, dur) }
    var start: Double { origin + a }
    var len: Double { len0 - a - b }
    var originRange: ClosedRange<Double> { -a...max(-a, dur - len0 + b) }   // keeps start in [0, dur - len]

    func setOrigin(_ o: Double) { origin = min(originRange.upperBound, max(originRange.lowerBound, o)) }

    /// Waveform fling: decays each frame, cancelled by the next touch.
    func fling(_ v: Double) {
        momentum?.cancel()
        var v = v
        momentum = Task {
            while abs(v) > 0.2, !Task.isCancelled {
                try? await Task.sleep(for: .milliseconds(16))
                let before = origin
                setOrigin(origin + v * 0.016)
                if origin == before { break }
                v *= 0.93
            }
        }
    }
    func halt() { momentum?.cancel() }

    func load(_ picked: URL) async {
        stop(); error = ""; loading = true
        defer { loading = false }
        // copy out of the security scope so the reader and exporter can open it any time
        let ok = picked.startAccessingSecurityScopedResource()
        defer { if ok { picked.stopAccessingSecurityScopedResource() } }
        let local = FileManager.default.temporaryDirectory.appending(path: "pick-\(UUID().uuidString).\(picked.pathExtension)")
        do { try FileManager.default.copyItem(at: picked, to: local) } catch { self.error = "Couldn't open that file."; return }
        do {
            let (d, p) = try await Task.detached { try await Clip.read(local) }.value
            guard d >= 1 else { self.error = "That clip is too short."; return }
            url = local; dur = d; peaks = p; a = 0; b = 0; origin = 0
            name = String(Names.tidy(picked.deletingPathExtension().lastPathComponent).prefix(40))
            Haptic.tap()
        } catch {
            self.error = (error as? ServerError)?.message ?? "Couldn't read the sound in that file."
        }
    }

    /// Duration and normalised peaks (AVAssetReader, 8 kHz mono, off the main thread).
    nonisolated static func read(_ url: URL) async throws -> (Double, [Float]) {
        let asset = AVURLAsset(url: url)
        guard let track = try await asset.loadTracks(withMediaType: .audio).first else { throw ServerError(message: "That video has no sound.") }
        let dur = try await asset.load(.duration).seconds
        let reader = try AVAssetReader(asset: asset)
        let out = AVAssetReaderTrackOutput(track: track, outputSettings: [
            AVFormatIDKey: kAudioFormatLinearPCM, AVLinearPCMBitDepthKey: 16, AVLinearPCMIsFloatKey: false,
            AVLinearPCMIsBigEndianKey: false, AVLinearPCMIsNonInterleaved: false, AVNumberOfChannelsKey: 1, AVSampleRateKey: 8000,
        ])
        reader.add(out)
        reader.startReading()
        let per = Int(8000 / perSec)
        var peaks: [Float] = [], cur: Int32 = 0, n = 0
        while let sb = out.copyNextSampleBuffer(), let bb = CMSampleBufferGetDataBuffer(sb) {
            let len = CMBlockBufferGetDataLength(bb)
            var buf = [Int16](repeating: 0, count: len / 2)
            _ = buf.withUnsafeMutableBytes { CMBlockBufferCopyDataBytes(bb, atOffset: 0, dataLength: len, destination: $0.baseAddress!) }
            for s in buf {
                cur = max(cur, abs(Int32(s)))
                n += 1
                if n == per { peaks.append(Float(cur) / 32768); cur = 0; n = 0 }
            }
        }
        let mx = max(peaks.max() ?? 1, 0.01)
        return (dur, peaks.map { $0 / mx })
    }

    /// The trimmed range as AAC m4a, as a data URL for cc_add_sound.
    func export() async throws -> String {
        guard let url else { throw ServerError(message: "Pick a file first.") }
        guard let s = AVAssetExportSession(asset: AVURLAsset(url: url), presetName: AVAssetExportPresetAppleM4A) else {
            throw ServerError(message: "Couldn't make a clip from that file.")
        }
        s.timeRange = CMTimeRange(start: CMTime(seconds: start, preferredTimescale: 600), duration: CMTime(seconds: min(30, len), preferredTimescale: 600))
        let out = FileManager.default.temporaryDirectory.appending(path: "clip-\(UUID().uuidString).m4a")
        try await s.export(to: out, as: .m4a)
        defer { try? FileManager.default.removeItem(at: out) }
        return "data:audio/mp4;base64," + (try Data(contentsOf: out)).base64EncodedString()
    }

    // MARK: preview (AVPlayer, so videos play too)

    var time: Double { player?.currentTime().seconds ?? start }

    func toggle() { playing ? stop() : play() }
    func play() {
        guard let url else { return }
        SoundPlayer.shared.stop()
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default)
        if player == nil { player = AVPlayer(url: url) }
        player?.seek(to: CMTime(seconds: start, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero)
        player?.play()
        playing = true
        let n = len
        stopTask?.cancel()
        stopTask = Task { try? await Task.sleep(for: .seconds(n)); if !Task.isCancelled { stop() } }
    }
    func stop() {
        stopTask?.cancel()
        player?.pause()
        playing = false
    }
}

/// "Your file" tab: name + trim strip + readout on top, the two buttons pinned at the bottom.
struct FilePanel: View {
    @Bindable var clip: Clip
    let upload: () -> Void
    @State private var importing = false

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if clip.loaded {
                Text(clip.name).font(.body.weight(.semibold)).lineLimit(1).padding(.horizontal, 20).padding(.top, 16)
                TrimStrip(clip: clip).padding(.top, 18)
                HStack(spacing: 14) {
                    Button { clip.toggle(); Haptic.tap() } label: {
                        Image(systemName: clip.playing ? "pause.fill" : "play.fill").font(.body).foregroundStyle(Theme.limeInk)
                            .frame(width: 48, height: 48).background(Theme.lime, in: .circle)
                            .contentTransition(.symbolEffect(.replace))
                    }
                    .buttonStyle(.press).accessibilityLabel(clip.playing ? "Pause" : "Play clip")
                    VStack(alignment: .leading, spacing: 2) {
                        Text(fmt(clip.len)).font(Theme.display(34)).monospacedDigit().contentTransition(.numericText())
                        Text("Starts at \(fmt(clip.start)) · \(fmt(clip.dur)) song").font(.subheadline).foregroundStyle(Theme.sub).monospacedDigit()
                    }
                    .accessibilityElement(children: .combine)
                }
                .padding(.horizontal, 20).padding(.top, 16)
                Text("Drag the sound to pick the part. Drag the edges to shorten it.").font(.footnote).foregroundStyle(Theme.muted)
                    .padding(.horizontal, 20).padding(.top, 12)
            } else if clip.loading {
                ProgressView().tint(Theme.lime).frame(maxWidth: .infinity).padding(.top, 60)
            } else {
                VStack(spacing: 10) {
                    Image(systemName: "waveform").font(.system(size: 40, weight: .semibold)).foregroundStyle(Theme.lime)
                    Text("Use your own sound").font(Theme.display(22))
                    Text("Pick a song or a video. You choose up to 30 seconds of it.").font(.subheadline).foregroundStyle(Theme.sub).multilineTextAlignment(.center)
                }
                .frame(maxWidth: .infinity).padding(.horizontal, 30).padding(.top, 50)
            }
            if !clip.error.isEmpty {
                Text(clip.error).font(.footnote.weight(.medium)).foregroundStyle(Theme.red).padding(.horizontal, 20).padding(.top, 12)
            }
            Spacer(minLength: 12)
            VStack(spacing: 12) {
                Button(clip.loaded ? "Choose a different file" : "Choose audio or video") { clip.stop(); importing = true }
                    .buttonStyle(.ghost).disabled(clip.busy)
                if clip.loaded {
                    Button(clip.busy ? "Uploading" : "Use this sound", action: upload).buttonStyle(.lime).disabled(clip.busy)
                }
            }
            .padding(.horizontal, 20).padding(.bottom, 12)
        }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.audio, .movie]) { r in
            if case .success(let u) = r { Task { await clip.load(u) } }
        }
    }
}

func fmt(_ s: Double) -> String { let t = Int(s.rounded()); return "\(t / 60):\(String(format: "%02d", t % 60))" }

/// TikTok-style trim: fixed lime frame (~70% wide) in the middle, the waveform scrolls under it with momentum,
/// the frame's handles only shorten the clip. Playhead runs inside the frame.
struct TrimStrip: View {
    @Bindable var clip: Clip
    @State private var o0: Double?
    @State private var h0: Double?
    private let H: CGFloat = 112
    private let bar: CGFloat = 3, gap: CGFloat = 2

    var body: some View {
        GeometryReader { g in
            let W = g.size.width, fw = W * 0.7, x0 = (W - fw) / 2, sc = fw / max(clip.len0, 0.1)
            let xl = x0 + clip.a * sc, xr = x0 + (clip.len0 - clip.b) * sc
            ZStack(alignment: .topLeading) {
                TimelineView(.animation(paused: !clip.playing)) { _ in
                    Canvas { ctx, size in
                        let step = bar + gap, k0 = Int(((clip.origin * sc - x0) / step).rounded(.down)), k1 = k0 + Int(W / step) + 2
                        for k in k0...k1 {
                            let t0 = Double(k) * step / sc, t1 = t0 + Double(step) / sc
                            guard t0 >= 0, t0 < clip.dur else { continue }
                            let i0 = Int(t0 * Clip.perSec), i1 = max(i0 + 1, Int(t1 * Clip.perSec))
                            let p = clip.peaks.isEmpty ? 0 : clip.peaks[min(i0, clip.peaks.count - 1)..<min(i1, clip.peaks.count)].max() ?? 0
                            let x = x0 + CGFloat(k) * step - clip.origin * sc, hh = max(4, CGFloat(p) * (size.height - 20))
                            let inside = x + bar > xl && x < xr
                            ctx.fill(Path(roundedRect: CGRect(x: x, y: (size.height - hh) / 2, width: bar, height: hh), cornerRadius: 1.5),
                                     with: .color(inside ? .white : .white.opacity(0.28)))
                        }
                        if clip.playing {
                            let px = xl + (clip.time - clip.start) * sc
                            ctx.fill(Path(CGRect(x: min(xr - 2, max(xl, px)), y: 4, width: 2, height: size.height - 8)), with: .color(Theme.lime))
                        }
                    }
                }
                .mask(LinearGradient(stops: [.init(color: .clear, location: 0), .init(color: .black, location: 0.1),
                                             .init(color: .black, location: 0.9), .init(color: .clear, location: 1)], startPoint: .leading, endPoint: .trailing))
                // the frame
                RoundedRectangle(cornerRadius: 12).strokeBorder(Theme.lime, lineWidth: 3)
                    .frame(width: max(0, xr - xl), height: H).offset(x: xl).allowsHitTesting(false)
                handle(x: xl, sc: sc, left: true)
                handle(x: xr, sc: sc, left: false)
            }
            .contentShape(.rect)
            .gesture(DragGesture(minimumDistance: 1).onChanged { v in
                if o0 == nil { o0 = clip.origin; clip.halt(); clip.stop() }
                clip.setOrigin(o0! - v.translation.width / sc)
            }.onEnded { v in
                o0 = nil
                clip.fling(-v.velocity.width / sc)
            })
        }
        .frame(height: H)
        .accessibilityElement()
        .accessibilityLabel("Clip start")
        .accessibilityValue("Starts at \(fmt(clip.start)), \(fmt(clip.len)) long")
        .accessibilityAdjustableAction { d in clip.setOrigin(clip.origin + (d == .increment ? 1 : -1)) }
    }

    private func handle(x: CGFloat, sc: CGFloat, left: Bool) -> some View {
        UnevenRoundedRectangle(topLeadingRadius: left ? 12 : 0, bottomLeadingRadius: left ? 12 : 0,
                               bottomTrailingRadius: left ? 0 : 12, topTrailingRadius: left ? 0 : 12)
            .fill(Theme.lime)
            .frame(width: 16, height: H)
            .overlay(Capsule().fill(Theme.limeInk).frame(width: 3, height: 22))
            .frame(width: 40, height: H).contentShape(.rect)   // 40 pt touch target
            .offset(x: left ? x - 28 : x - 12)
            .highPriorityGesture(DragGesture(minimumDistance: 0).onChanged { v in
                if h0 == nil { h0 = left ? clip.a : clip.b; clip.halt(); clip.stop(); Haptic.tap() }
                let d = Double(v.translation.width / sc)
                if left { clip.a = min(clip.len0 - clip.b - 1, max(0, h0! + d)) }   // end stays put, start moves
                else { clip.b = min(clip.len0 - clip.a - 1, max(0, h0! - d)) }
            }.onEnded { _ in h0 = nil; clip.setOrigin(clip.origin) })
            .accessibilityHidden(true)
    }
}
